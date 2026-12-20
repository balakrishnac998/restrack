import { StorageKey } from '@/shared/constants/app';
import type { ApplyRun } from '@/shared/types/apply';
import type { FieldRef } from '@/shared/types/fill';
import { ConsoleSink, Logger, RingBufferSink } from '@/shared/logging/logger';
import { ProviderProfileSchema, SettingsSchema, type ProviderProfile } from '@/shared/types/domain';
import { z } from 'zod';
import { QuestionTypeClassifier } from '@/core/questions/QuestionTypeClassifier';
import { ProviderFactory } from '@/providers/ProviderFactory';
import { RestrackDb } from '@/storage/db';
import { createRepositories } from '@/storage/repositories';
import { KeychainSecretStore } from '@/storage/secrets/KeychainSecretStore';
import { SessionSecretCache } from '@/storage/secrets/SessionSecretCache';
import { ChromeStorageStore } from '@/storage/settings/ChromeStorageStore';
import { createDefaultSettings } from '@/storage/settings/defaults';
import { AgentService } from './agent/AgentService';
import { ToolRegistry } from './agent/ToolRegistry';
import {
  GetCurrentJobTool,
  GetFormFieldsTool,
  ListApplicationsTool,
  SearchAnswersTool,
  SearchProfileTool,
} from './agent/tools/readTools';
import {
  DraftFieldValueTool,
  FillFieldTool,
  SaveAnswerTool,
  SaveAddressTool,
  SaveFactTool,
  SaveNarrativeTool,
  SaveSkillTool,
  UpdateApplicationStatusTool,
} from './agent/tools/writeTools';
import type { AnyAgentTool } from './agent/AgentTool';
import { Broadcaster } from './infra/Broadcaster';
import { ContextMenuRegistry } from './infra/ContextMenuRegistry';
import { TabGateway } from './infra/TabGateway';
import { TabJobStore } from './infra/TabJobStore';
import { TabSessionStore } from './infra/TabSessionStore';
import { WizardDraftStore } from './infra/WizardDraftStore';
import { AnswerService } from './services/AnswerService';
import { ApplyRunService } from './services/ApplyRunService';
import { ApplicationService } from './services/ApplicationService';
import { BackupService } from './services/BackupService';
import { BadgeService, type BadgeState } from './services/BadgeService';
import { ContextMenuService } from './services/ContextMenuService';
import { FieldMarkerService } from './services/FieldMarkerService';
import { FillService, type FillBatch } from './services/FillService';
import { InsightsService } from './services/InsightsService';
import { JobService } from './services/JobService';
import { ProfileService } from './services/ProfileService';
import { PromptService } from './services/PromptService';
import { ProviderService } from './services/ProviderService';
import { QuestionMemoryService } from './services/QuestionMemoryService';
import { ReminderService } from './services/ReminderService';
import { ResumeService } from './services/ResumeService';
import { SettingsService } from './services/SettingsService';
import { SiteAccessService } from './services/SiteAccessService';
import { PageAccessService } from './services/PageAccessService';
import { UsageService } from './services/UsageService';

export const createContainer = (contentScriptPath: string) => {
  const logBuffer = new RingBufferSink();
  const logger = new Logger('bg', [new ConsoleSink(), logBuffer]);

  const db = new RestrackDb();
  const repos = createRepositories(db);
  const broadcaster = new Broadcaster();
  const tabs = new TabGateway(logger.child('tabs'));

  const settingsStore = new ChromeStorageStore(
    chrome.storage.local,
    StorageKey.Settings,
    SettingsSchema,
    createDefaultSettings,
    logger,
  );
  const providerProfilesStore = new ChromeStorageStore<ProviderProfile[]>(
    chrome.storage.local,
    StorageKey.ProviderProfiles,
    z.array(ProviderProfileSchema),
    () => [],
    logger,
  );

  const siteAccess = new SiteAccessService(contentScriptPath, logger.child('sites'));
  const settings = new SettingsService(
    settingsStore,
    siteAccess,
    broadcaster,
    new ContextMenuRegistry(logger.child('menus')),
  );
  const badge = new BadgeService(
    new TabSessionStore<BadgeState>(StorageKey.BadgeStates),
    logger.child('badge'),
  );
  const markers = new FieldMarkerService(tabs, badge, logger.child('markers'));
  const pageAccess = new PageAccessService(settings, siteAccess, tabs, logger.child('page-access'));
  const usage = new UsageService(repos.usage, broadcaster);
  const providers = new ProviderService(
    providerProfilesStore,
    new KeychainSecretStore(logger.child('keychain')),
    new SessionSecretCache(),
    new ProviderFactory(),
    settings,
    usage,
    broadcaster,
    logger.child('providers'),
  );
  const profile = new ProfileService(repos, settings, broadcaster, logger.child('profile'));
  const memory = new QuestionMemoryService(
    repos.questions,
    repos.answers,
    new QuestionTypeClassifier(),
    broadcaster,
    logger.child('memory'),
  );
  const prompts = new PromptService(profile, settings, memory);
  const jobs = new JobService(tabs, pageAccess, new TabJobStore(), providers, profile, logger.child('jobs'));
  const applications = new ApplicationService(
    repos.applications,
    jobs,
    memory,
    profile,
    new WizardDraftStore(),
    tabs,
    broadcaster,
    badge,
    logger.child('applications'),
  );
  const fill = new FillService(
    tabs,
    jobs,
    profile,
    memory,
    applications,
    pageAccess,
    markers,
    badge,
    new TabSessionStore<FillBatch>(StorageKey.FillBatches),
    logger.child('fill'),
  );
  const menus = new ContextMenuService(
    fill,
    tabs,
    new TabSessionStore<FieldRef>(StorageKey.FieldRequests),
    broadcaster,
    logger.child('menus'),
  );
  const answers = new AnswerService(prompts, providers, memory, logger.child('answers'));
  const applyRuns = new ApplyRunService(
    fill,
    answers,
    providers,
    tabs,
    new TabSessionStore<ApplyRun>(StorageKey.ApplyRuns),
    broadcaster,
    logger.child('apply'),
  );
  const insights = new InsightsService(applications, profile, prompts, providers, logger.child('insights'));
  const resume = new ResumeService(providers, logger.child('resume'));
  const reminders = new ReminderService(applications, logger.child('reminders'));
  const backup = new BackupService(
    db,
    settingsStore,
    providerProfilesStore,
    settings,
    logger.child('backup'),
  );

  const tools: AnyAgentTool[] = [
    new SearchProfileTool(profile),
    new SearchAnswersTool(memory),
    new ListApplicationsTool(applications),
    new GetCurrentJobTool(applications),
    new GetFormFieldsTool(fill),
    new DraftFieldValueTool(fill, answers, applications),
    new SaveFactTool(profile),
    new SaveAddressTool(profile),
    new SaveNarrativeTool(profile),
    new SaveSkillTool(profile),
    new SaveAnswerTool(memory, applications),
    new UpdateApplicationStatusTool(applications),
    new FillFieldTool(fill),
  ] as AnyAgentTool[];
  const agent = new AgentService(
    repos.chatSessions,
    new ToolRegistry(tools),
    providers,
    prompts,
    broadcaster,
    logger.child('agent'),
  );

  return {
    logger,
    logBuffer,
    broadcaster,
    tabs,
    settings,
    pageAccess,
    badge,
    markers,
    menus,
    providers,
    usage,
    profile,
    memory,
    jobs,
    applications,
    fill,
    answers,
    applyRuns,
    insights,
    resume,
    reminders,
    backup,
    agent,
  };
};

export type Container = ReturnType<typeof createContainer>;
