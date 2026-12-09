import { CompBasis, EffortLevel, JobSource, WorkMode } from '@/shared/constants/enums';
import {
  APPLICATION_FORM_MIN_FIELDS,
  JOB_PAGE_MIN_TEXT_CHARS,
  PAGE_TEXT_MAX_CHARS,
} from '@/shared/constants/limits';
import type { Logger } from '@/shared/logging/logger';
import type { Application, JobDetails, MoneyValue, TabJobContext } from '@/shared/types/domain';
import type { PageJobSnapshot } from '@/shared/types/fill';
import { truncate } from '@/shared/utils/text';
import { FieldClass, FieldClassifier } from '@/core/classification/FieldClassifier';
import { GeographyResolver } from '@/core/geography/GeographyResolver';
import { JobContextPolicy, type PageJobSignals } from '@/core/job/JobContextPolicy';
import { JobPostingParser, type ParsedJob } from '@/core/job/JobPostingParser';
import { GENERATION_GUARDRAILS } from '@/core/prompts/guardrails';
import { extractJobTask, JobExtractionSchema, type JobExtraction } from '@/core/prompts/tasks';
import { TOP_FRAME_ID, type TabGateway } from '../infra/TabGateway';
import type { TabJobStore } from '../infra/TabJobStore';
import type { PageAccessService } from './PageAccessService';
import type { ProfileService } from './ProfileService';
import type { ProviderService } from './ProviderService';

const JOB_CACHE_KEY_PREFIX = 'job:';
const EXTRACTION_PURPOSE = 'job-extraction';
enum JobLookup {
  Full = 'full',
  PageOnly = 'pageOnly',
}

const APPLICANT_FIELD_CLASSES: ReadonlySet<FieldClass> = new Set([FieldClass.Fact, FieldClass.Resume]);

const salaryFrom = (extraction: JobExtraction): MoneyValue | undefined => {
  if (extraction.salaryMin === null || !extraction.salaryCurrency || !extraction.salaryPeriod)
    return undefined;
  return {
    min: extraction.salaryMin,
    ...(extraction.salaryMax !== null ? { max: extraction.salaryMax } : {}),
    currency: extraction.salaryCurrency.toUpperCase(),
    period: extraction.salaryPeriod,
    basis: CompBasis.Base,
  };
};

export class JobService {
  private readonly parser = new JobPostingParser();
  private readonly policy = new JobContextPolicy();
  private readonly classifier = new FieldClassifier();

  constructor(
    private readonly tabs: TabGateway,
    private readonly pageAccess: PageAccessService,
    private readonly tabJobs: TabJobStore,
    private readonly providers: ProviderService,
    private readonly profile: ProfileService,
    private readonly logger: Logger,
  ) {}

  async current(tabId: number): Promise<JobDetails> {
    return (await this.context(tabId)).job;
  }

  async context(tabId: number): Promise<TabJobContext> {
    return this.resolve(tabId, JobLookup.Full);
  }

  /** The tab's job from page data only: no AI call, and nothing cached or stored. */
  peek(tabId: number): Promise<TabJobContext> {
    return this.resolve(tabId, JobLookup.PageOnly);
  }

  private async resolve(tabId: number, lookup: JobLookup): Promise<TabJobContext> {
    const full = lookup === JobLookup.Full;
    if (full) await this.pageAccess.ensureActive(tabId);
    const snapshot = await this.tabs.call(tabId, TOP_FRAME_ID, 'content/snapshot-job');
    const carried = await this.tabJobs.get(tabId);
    const pinnedHere =
      (carried?.source === JobSource.Manual && carried.attachedOnUrl === snapshot.url) ||
      carried?.editedOnUrl === snapshot.url;
    const fromThisPage = carried?.source === JobSource.Page && carried.job.url === snapshot.url;
    if (
      carried &&
      (pinnedHere || (!fromThisPage && this.policy.keepCarriedJob(await this.signals(tabId, snapshot))))
    ) {
      const kept =
        carried.source === JobSource.Page && carried.job.url !== snapshot.url
          ? { ...carried, source: JobSource.Carried }
          : carried;
      if (kept !== carried && full) await this.tabJobs.set(tabId, kept);
      this.logger.info('Using carried job for this page', {
        tabId,
        source: kept.source,
        from: kept.job.sourceSite,
      });
      return kept;
    }
    const job = await this.pageJob(snapshot, full);
    const linkedApplicationId =
      carried?.applicationId && this.policy.isSameJob(carried.job, job) ? carried.applicationId : undefined;
    const context: TabJobContext = {
      job,
      source: JobSource.Page,
      ...(linkedApplicationId ? { applicationId: linkedApplicationId } : {}),
    };
    if (!full) return context;
    await this.tabJobs.set(tabId, context);
    if (carried) this.logger.info('Page shows its own job; replaced carried job', { tabId });
    return context;
  }

  async update(tabId: number, job: JobDetails): Promise<void> {
    const snapshot = await this.tabs.call(tabId, TOP_FRAME_ID, 'content/snapshot-job');
    const current = await this.tabJobs.get(tabId);
    await this.tabJobs.set(tabId, {
      ...current,
      job: await this.withGeography(job),
      source: current?.source ?? JobSource.Page,
      editedOnUrl: snapshot.url,
    });
    this.logger.info('Tab job edited', { tabId, descriptionChars: job.description.length });
  }

  async attachApplication(tabId: number, application: Application): Promise<void> {
    const snapshot = await this.tabs.call(tabId, TOP_FRAME_ID, 'content/snapshot-job');
    await this.tabJobs.set(tabId, {
      job: application.job,
      source: JobSource.Manual,
      applicationId: application.id,
      attachedOnUrl: snapshot.url,
    });
    this.logger.info('Tracked job attached to tab', { tabId, applicationId: application.id });
  }

  async linkApplication(tabId: number, application: Application): Promise<void> {
    const current = await this.tabJobs.get(tabId);
    await this.tabJobs.set(tabId, {
      ...current,
      job: application.job,
      source: current?.source ?? JobSource.Page,
      applicationId: application.id,
    });
  }

  async clear(tabId: number): Promise<void> {
    await this.tabJobs.clear(tabId);
    this.logger.info('Tab job cleared', { tabId });
  }

  async inheritFromOpener(openerTabId: number, tabId: number): Promise<void> {
    if (await this.tabJobs.copy(openerTabId, tabId)) {
      this.logger.info('New tab inherited job from opener', { openerTabId, tabId });
    }
  }

  forgetTab(tabId: number): Promise<void> {
    return this.tabJobs.clear(tabId);
  }

  private async signals(tabId: number, snapshot: PageJobSnapshot): Promise<PageJobSignals> {
    const hasStructuredPosting = this.parser.hasStructuredPosting(snapshot);
    const hasApplicationForm = !hasStructuredPosting && (await this.hasApplicationForm(tabId));
    return { hasStructuredPosting, hasApplicationForm, textLength: snapshot.text.length };
  }

  private async hasApplicationForm(tabId: number): Promise<boolean> {
    const fields = await this.tabs.scanFields(tabId);
    const applicantFields = fields.filter((field) =>
      APPLICANT_FIELD_CLASSES.has(this.classifier.classify(field).kind),
    );
    return applicantFields.length >= APPLICATION_FORM_MIN_FIELDS;
  }

  private async pageJob(snapshot: PageJobSnapshot, full: boolean): Promise<JobDetails> {
    const cached = await this.cached(snapshot.url);
    if (cached) return cached;

    let parsed = this.parser.parse(snapshot);
    if (!full) return this.toJobDetails(parsed, snapshot);
    if (!this.parser.isComplete(parsed) && (await this.providers.hasActive())) {
      parsed = await this.enrichWithAi(parsed, snapshot).catch((error: unknown) => {
        this.logger.warn('AI job extraction failed; using page data only', { error: String(error) });
        return parsed;
      });
    }
    const job = await this.toJobDetails(parsed, snapshot);
    if (job.description.length >= JOB_PAGE_MIN_TEXT_CHARS) {
      await chrome.storage.session.set({ [`${JOB_CACHE_KEY_PREFIX}${snapshot.url}`]: job });
    } else {
      this.logger.info('Job description too short to cache; will read the page again', {
        chars: job.description.length,
      });
    }
    this.logger.info('Job detected', {
      company: job.company,
      country: job.geography.countryCode,
      mode: job.geography.workMode,
    });
    return job;
  }

  async withGeography(job: JobDetails): Promise<JobDetails> {
    const resolver = new GeographyResolver(await this.profile.listRegions());
    const region = resolver.regionFor(job.geography.countryCode);
    return {
      ...job,
      geography: { ...job.geography, ...(region ? { regionId: region.id } : { regionId: undefined }) },
    };
  }

  private async cached(url: string): Promise<JobDetails | undefined> {
    const key = `${JOB_CACHE_KEY_PREFIX}${url}`;
    return (await chrome.storage.session.get(key))[key] as JobDetails | undefined;
  }

  private async enrichWithAi(parsed: ParsedJob, snapshot: PageJobSnapshot): Promise<ParsedJob> {
    const { provider } = await this.providers.active();
    const { data } = await provider.completeStructured(
      {
        system: [GENERATION_GUARDRAILS],
        user: extractJobTask(truncate(snapshot.text, PAGE_TEXT_MAX_CHARS)),
        effort: EffortLevel.Low,
        purpose: EXTRACTION_PURPOSE,
      },
      JobExtractionSchema,
      'job_posting',
    );
    const salary = parsed.postedSalary ?? salaryFrom(data);
    const countryCode = parsed.countryCode ?? data.countryCode?.toUpperCase();
    return {
      title: parsed.title || data.title || '',
      company: parsed.company || data.company || '',
      location: parsed.location || data.location || '',
      description: parsed.description,
      workMode: parsed.workMode === WorkMode.Unknown ? data.workMode : parsed.workMode,
      ...(countryCode ? { countryCode } : {}),
      ...(salary ? { postedSalary: salary } : {}),
    };
  }

  private async toJobDetails(parsed: ParsedJob, snapshot: PageJobSnapshot): Promise<JobDetails> {
    const resolver = new GeographyResolver(await this.profile.listRegions());
    const geography = resolver.resolve(parsed.location, parsed.title, parsed.countryCode);
    return {
      url: snapshot.url,
      title: parsed.title,
      company: parsed.company,
      location: parsed.location,
      description: parsed.description,
      geography:
        parsed.workMode !== WorkMode.Unknown ? { ...geography, workMode: parsed.workMode } : geography,
      sourceSite: snapshot.hostname,
      ...(parsed.postedSalary ? { postedSalary: parsed.postedSalary } : {}),
    };
  }
}
