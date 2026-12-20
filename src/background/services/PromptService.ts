import type { QuestionType } from '@/shared/constants/enums';
import type { JobDetails } from '@/shared/types/domain';
import { ContextBuilder, type SelectedContext } from '@/core/context/ContextBuilder';
import { PromptComposer, type ComposedPrompt } from '@/core/prompts/PromptComposer';
import { defaultSections } from '@/core/prompts/sections';
import type { Answer } from '@/shared/types/domain';
import type { ProfileService } from './ProfileService';
import type { QuestionMemoryService } from './QuestionMemoryService';
import type { SettingsService } from './SettingsService';

export interface PromptRequest {
  readonly guardrails: string;
  readonly task: string;
  readonly query: string;
  readonly job?: JobDetails;
  readonly questionType?: QuestionType;
  readonly pastAnswers?: readonly Answer[];
  readonly includeContext: boolean;
}

export class PromptService {
  private readonly composer = new PromptComposer(defaultSections());
  private readonly contextBuilder = new ContextBuilder();

  constructor(
    private readonly profile: ProfileService,
    private readonly settings: SettingsService,
    private readonly memory: QuestionMemoryService,
  ) {}

  async compose(request: PromptRequest): Promise<ComposedPrompt> {
    const [{ behaviour }, snapshot, recentAnswers] = await Promise.all([
      this.settings.get(),
      this.profile.snapshot(),
      request.includeContext ? this.memory.recentAnswers() : [],
    ]);
    const region = snapshot.regions.find((candidate) => candidate.id === request.job?.geography.regionId);
    const context: SelectedContext | undefined = request.includeContext
      ? this.contextBuilder.build(request.query, request.job, {
          facts: snapshot.facts,
          addresses: snapshot.addresses,
          narratives: snapshot.narratives,
          skills: snapshot.skills,
          regions: snapshot.regions,
          pastAnswers: request.pastAnswers ?? [],
          recentAnswers,
          ...(snapshot.persona ? { personaId: snapshot.persona.id } : {}),
        })
      : undefined;
    return this.composer.compose({
      guardrails: request.guardrails,
      behaviour,
      task: request.task,
      ...(request.questionType ? { questionType: request.questionType } : {}),
      ...(region ? { region } : {}),
      ...(request.job?.geography.countryCode ? { countryCode: request.job.geography.countryCode } : {}),
      ...(context ? { context } : {}),
    });
  }

  async effort() {
    return (await this.settings.get()).behaviour.effort;
  }
}
