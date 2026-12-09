import type { MatchReport } from '@/shared/messaging/contracts';
import type { Application } from '@/shared/types/domain';
import { KeywordMatcher } from '@/core/matching/KeywordMatcher';
import { GENERATION_GUARDRAILS } from '@/core/prompts/guardrails';
import { coverLetterTask, explainGapsTask } from '@/core/prompts/tasks';
import type { Logger } from '@/shared/logging/logger';
import type { ApplicationService } from './ApplicationService';
import type { ProfileService } from './ProfileService';
import type { PromptService } from './PromptService';
import type { ProviderService } from './ProviderService';

const COVER_LETTER_PURPOSE = 'cover-letter';
const GAPS_PURPOSE = 'match-gaps';

export class InsightsService {
  private readonly matcher = new KeywordMatcher();

  constructor(
    private readonly applications: ApplicationService,
    private readonly profile: ProfileService,
    private readonly prompts: PromptService,
    private readonly providers: ProviderService,
    private readonly logger: Logger,
  ) {}

  async coverLetter(id: string): Promise<Application> {
    const application = await this.applications.get(id);
    const prompt = await this.prompts.compose({
      guardrails: GENERATION_GUARDRAILS,
      task: coverLetterTask(),
      query: `${application.job.title} ${application.job.description}`,
      job: application.job,
      includeContext: true,
    });
    const { provider } = await this.providers.active();
    const { text } = await provider.complete({
      system: prompt.system,
      user: prompt.user,
      effort: await this.prompts.effort(),
      purpose: COVER_LETTER_PURPOSE,
    });
    this.logger.info('Cover letter generated', { applicationId: id, words: text.split(/\s+/).length });
    return this.applications.update({ ...application, coverLetter: text });
  }

  async match(id: string): Promise<MatchReport> {
    const application = await this.applications.get(id);
    const report = this.matcher.match(application.job.description, await this.profileText());
    await this.applications.update({ ...application, matchScore: report.score });
    return report;
  }

  async explainGaps(id: string): Promise<{ text: string }> {
    const application = await this.applications.get(id);
    const report = this.matcher.match(application.job.description, await this.profileText());
    const prompt = await this.prompts.compose({
      guardrails: GENERATION_GUARDRAILS,
      task: explainGapsTask(report.missing),
      query: report.missing.join(' '),
      job: application.job,
      includeContext: true,
    });
    const { provider } = await this.providers.active();
    const { text } = await provider.complete({
      system: prompt.system,
      user: prompt.user,
      effort: await this.prompts.effort(),
      purpose: GAPS_PURPOSE,
    });
    return { text };
  }

  private async profileText(): Promise<string> {
    const snapshot = await this.profile.snapshot();
    const narratives = snapshot.narratives
      .filter((narrative) => !narrative.personaId || narrative.personaId === snapshot.persona?.id)
      .map((narrative) => `${narrative.title} ${narrative.body} ${narrative.tags.join(' ')}`);
    const facts = snapshot.facts.map((fact) => (typeof fact.value === 'string' ? fact.value : ''));
    const skills = snapshot.skills.map((skill) => skill.name);
    return [...narratives, ...skills, ...facts, snapshot.persona?.headline ?? ''].join('\n');
  }
}
