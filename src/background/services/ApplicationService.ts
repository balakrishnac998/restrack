import { AnswerSource, ApplicationStatus, JobSource, WorkMode } from '@/shared/constants/enums';
import { CHOICE_FIELD_KINDS } from '@/shared/constants/fields';
import { DUPLICATE_LOOKBACK_DAYS, MS_PER_DAY } from '@/shared/constants/limits';
import { AppError, ErrorCode } from '@/shared/errors';
import type { Logger } from '@/shared/logging/logger';
import { DataTopic, type CurrentJobView } from '@/shared/messaging/contracts';
import type { Application, JobDetails, TabJobContext } from '@/shared/types/domain';
import type { CapturedSubmission, DuplicateHit, FieldDescriptor } from '@/shared/types/fill';
import { newId, now } from '@/shared/utils/ids';
import { normalizeCompany } from '@/shared/utils/text';
import { FieldClass, FieldClassifier } from '@/core/classification/FieldClassifier';
import { companyFromUrl } from '@/core/job/companyFromUrl';
import { CsvWriter, type CsvColumn } from '@/core/export/CsvWriter';
import { MoneyFormatter } from '@/core/money/MoneyFormatter';
import type { ApplicationRepository } from '@/storage/repositories';
import type { Broadcaster } from '../infra/Broadcaster';
import type { TabGateway } from '../infra/TabGateway';
import { mergeFields, type WizardDraftStore } from '../infra/WizardDraftStore';
import type { BadgeService } from './BadgeService';
import type { JobService } from './JobService';
import type { ProfileService } from './ProfileService';
import type { QuestionMemoryService } from './QuestionMemoryService';

const CSV_COLUMNS: readonly CsvColumn<Application>[] = [
  { header: 'Company', value: (app) => app.job.company },
  { header: 'Title', value: (app) => app.job.title },
  { header: 'Status', value: (app) => app.status },
  { header: 'Country', value: (app) => app.job.geography.countryCode ?? '' },
  { header: 'City', value: (app) => app.job.geography.city ?? '' },
  { header: 'Work mode', value: (app) => app.job.geography.workMode },
  {
    header: 'Posted salary',
    value: (app) => (app.job.postedSalary ? MoneyFormatter.describe(app.job.postedSalary) : ''),
  },
  { header: 'Applied at', value: (app) => (app.appliedAt ? new Date(app.appliedAt).toISOString() : '') },
  { header: 'Updated at', value: (app) => new Date(app.updatedAt).toISOString() },
  { header: 'URL', value: (app) => app.job.url },
  { header: 'Notes', value: (app) => app.notes },
];

export class ApplicationService {
  private readonly classifier = new FieldClassifier();
  private readonly csv = new CsvWriter();

  constructor(
    private readonly repository: ApplicationRepository,
    private readonly jobs: JobService,
    private readonly memory: QuestionMemoryService,
    private readonly profile: ProfileService,
    private readonly drafts: WizardDraftStore,
    private readonly tabs: TabGateway,
    private readonly broadcaster: Broadcaster,
    private readonly badge: BadgeService,
    private readonly logger: Logger,
  ) {}

  list(): Promise<Application[]> {
    return this.repository.newestFirst();
  }

  async get(id: string): Promise<Application> {
    const application = await this.repository.get(id);
    if (!application) throw new AppError(ErrorCode.NotFound, `Application ${id} not found`);
    return application;
  }

  async currentView(tabId: number): Promise<CurrentJobView> {
    const context = await this.jobs.context(tabId);
    const application = await this.linkedApplication(context);
    const duplicates = await this.duplicates(context.job, application?.id);
    await this.badge.setDuplicates(tabId, duplicates);
    return {
      job: context.job,
      source: context.source,
      duplicates,
      ...(application ? { application } : {}),
    };
  }

  /** Runs when a page loads or its URL changes: flags earlier applications to the same company on the badge, without AI. */
  async checkPage(tabId: number): Promise<void> {
    await this.badge.reset(tabId);
    const context = await this.jobs.peek(tabId).catch((error: unknown) => {
      this.logger.debug('Page not readable yet; skipping duplicate check', { tabId, error: String(error) });
      return undefined;
    });
    if (!context) return;
    const duplicates = await this.duplicatesFor(context);
    this.logger.info('Page checked for earlier applications', { tabId, duplicates: duplicates.length });
    await this.badge.setDuplicates(tabId, duplicates);
  }

  async attachToTab(tabId: number, applicationId: string): Promise<CurrentJobView> {
    await this.jobs.attachApplication(tabId, await this.get(applicationId));
    return this.currentView(tabId);
  }

  async updateTabJob(tabId: number, job: JobDetails): Promise<CurrentJobView> {
    await this.jobs.update(tabId, job);
    return this.currentView(tabId);
  }

  async detachFromTab(tabId: number): Promise<CurrentJobView> {
    await this.jobs.clear(tabId);
    return this.currentView(tabId);
  }

  async duplicatesFor(context: TabJobContext): Promise<DuplicateHit[]> {
    const linked = await this.linkedApplication(context);
    return this.duplicates(context.job, linked?.id);
  }

  async duplicates(job: JobDetails, excludeApplicationId?: string): Promise<DuplicateHit[]> {
    const company = normalizeCompany(job.company);
    if (!company) return [];
    const cutoff = now() - DUPLICATE_LOOKBACK_DAYS * MS_PER_DAY;
    const matches = await this.repository.byCompany(company);
    return matches
      .filter((application) => application.id !== excludeApplicationId)
      .filter((application) => (application.appliedAt ?? application.createdAt) >= cutoff)
      .map((application) => {
        const at = application.appliedAt ?? application.createdAt;
        return {
          applicationId: application.id,
          title: application.job.title,
          company: application.job.company,
          ...(application.appliedAt ? { appliedAt: application.appliedAt } : {}),
          daysAgo: Math.floor((now() - at) / MS_PER_DAY),
        };
      });
  }

  async saveJob(job: JobDetails, tabId?: number): Promise<Application> {
    const linked =
      tabId === undefined ? undefined : await this.linkedApplication(await this.jobs.context(tabId));
    const existing = linked ?? (await this.repository.byUrl(job.url));
    const persona = await this.profile.activePersona();
    const application: Application = existing
      ? { ...existing, job, normalizedCompany: normalizeCompany(job.company), updatedAt: now() }
      : {
          id: newId(),
          job,
          normalizedCompany: normalizeCompany(job.company),
          status: ApplicationStatus.Saved,
          statusHistory: [{ status: ApplicationStatus.Saved, at: now() }],
          submittedFields: [],
          notes: '',
          createdAt: now(),
          updatedAt: now(),
          ...(persona ? { personaId: persona.id } : {}),
        };
    await this.repository.put(application);
    this.logger.info(existing ? 'Application updated' : 'Application saved', {
      id: application.id,
      company: job.company,
    });
    if (tabId !== undefined) await this.jobs.linkApplication(tabId, application);
    this.broadcaster.notify(DataTopic.Applications);
    return application;
  }

  async recordSubmission(
    captured: CapturedSubmission,
    tabId: number | undefined,
  ): Promise<{ applicationId?: string }> {
    const origin = new URL(captured.url).origin;
    if (tabId === undefined) return {};
    if (!captured.isFinal) {
      await this.drafts.append(tabId, origin, captured.fields);
      this.logger.debug('Wizard step captured', { tabId, fields: captured.fields.length });
      return {};
    }
    const fields = mergeFields(await this.drafts.take(tabId, origin), captured.fields);
    const context = await this.contextForSubmission(tabId, captured.url);
    const { job } = context;
    const base = (await this.linkedApplication(context)) ?? (await this.saveJob(job));
    const application: Application = {
      ...base,
      status: ApplicationStatus.Applied,
      statusHistory: [...base.statusHistory, { status: ApplicationStatus.Applied, at: now() }],
      submittedFields: fields.map((field) => ({ label: field.label, value: field.value, kind: field.kind })),
      appliedAt: now(),
      updatedAt: now(),
    };
    await this.repository.put(application);
    await this.jobs.linkApplication(tabId, application);
    await this.rememberAnswers(application, fields);
    this.logger.info('Submission recorded', { id: application.id, fields: fields.length });
    this.broadcaster.notify(DataTopic.Applications);
    await this.tabs.toast(tabId, `Restrack saved this application to ${job.company || 'your tracker'}.`);
    return { applicationId: application.id };
  }

  async changeStatus(id: string, status: ApplicationStatus, note?: string): Promise<Application> {
    const { followUpNotifiedAt: _resetOnStatusChange, ...application } = await this.get(id);
    const updated: Application = {
      ...application,
      status,
      statusHistory: [...application.statusHistory, { status, at: now(), ...(note ? { note } : {}) }],
      updatedAt: now(),
      ...(status === ApplicationStatus.Applied && !application.appliedAt ? { appliedAt: now() } : {}),
    };
    return this.update(updated);
  }

  async update(application: Application): Promise<Application> {
    const saved = await this.repository.put({ ...application, updatedAt: now() });
    this.broadcaster.notify(DataTopic.Applications);
    return saved;
  }

  async delete(id: string): Promise<void> {
    await this.repository.delete(id);
    this.broadcaster.notify(DataTopic.Applications);
  }

  async exportCsv(): Promise<{ csv: string }> {
    return { csv: this.csv.write(await this.list(), CSV_COLUMNS) };
  }

  private async linkedApplication(context: TabJobContext): Promise<Application | undefined> {
    const linked = context.applicationId ? await this.repository.get(context.applicationId) : undefined;
    return linked ?? (await this.repository.byUrl(context.job.url));
  }

  private async contextForSubmission(tabId: number, url: string): Promise<TabJobContext> {
    try {
      return await this.jobs.context(tabId);
    } catch (error) {
      this.logger.warn('Job details unavailable at submission; using URL only', { error: String(error) });
      return {
        source: JobSource.Page,
        job: {
          url,
          title: '',
          company: companyFromUrl(url) ?? new URL(url).hostname,
          location: '',
          description: '',
          geography: { workMode: WorkMode.Unknown },
          sourceSite: new URL(url).hostname,
        },
      };
    }
  }

  private async rememberAnswers(
    application: Application,
    fields: CapturedSubmission['fields'],
  ): Promise<void> {
    for (const field of fields) {
      const descriptor = {
        fieldId: '',
        kind: field.kind,
        label: field.label,
        name: '',
        htmlId: '',
        autocomplete: '',
        placeholder: '',
        options: field.options,
        required: false,
        currentValue: field.value,
      };
      if (!this.shouldRemember(descriptor)) continue;
      await this.memory.record({
        label: field.label,
        fieldKind: field.kind,
        options: field.options,
        text: field.value,
        source: AnswerSource.Manual,
        company: application.job.company,
        geography: application.job.geography,
        applicationId: application.id,
      });
    }
  }

  private shouldRemember(field: FieldDescriptor): boolean {
    const kind = this.classifier.classify(field).kind;
    return kind === FieldClass.Question || (kind === FieldClass.Fact && CHOICE_FIELD_KINDS.has(field.kind));
  }
}
