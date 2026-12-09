import { CHOICE_FIELD_KINDS } from '@/shared/constants/fields';
import type { Logger } from '@/shared/logging/logger';
import type { DraftRequest } from '@/shared/messaging/contracts';
import { OptionMatcher } from '@/core/options/OptionMatcher';
import { GENERATION_GUARDRAILS } from '@/core/prompts/guardrails';
import { PromptComposer, type ComposedPrompt } from '@/core/prompts/PromptComposer';
import { QuestionTypeClassifier } from '@/core/questions/QuestionTypeClassifier';
import { draftAnswerTask } from '@/core/prompts/tasks';
import type { PromptService } from './PromptService';
import type { ProviderService } from './ProviderService';
import type { QuestionMemoryService } from './QuestionMemoryService';

const DRAFT_PURPOSE = 'answer-draft';
export class AnswerService {
  private readonly typeClassifier = new QuestionTypeClassifier();
  private readonly optionMatcher = new OptionMatcher();

  constructor(
    private readonly prompts: PromptService,
    private readonly providers: ProviderService,
    private readonly memory: QuestionMemoryService,
    private readonly logger: Logger,
  ) {}

  async draft(request: DraftRequest): Promise<{ text: string }> {
    const prompt = await this.buildPrompt(request);
    const { provider } = await this.providers.active();
    const { text } = await provider.complete({
      system: prompt.system,
      user: prompt.user,
      effort: await this.prompts.effort(),
      purpose: DRAFT_PURPOSE,
    });
    const field = request.item.field;
    if (CHOICE_FIELD_KINDS.has(field.kind) && field.options.length > 0) {
      const option = this.optionMatcher.match(text, field.options);
      this.logger.info('Choice drafted', { matched: Boolean(option) });
      return { text: option ?? text };
    }
    const limited = field.maxLength ? text.slice(0, field.maxLength) : text;
    return { text: limited };
  }

  async previewPrompt(request: DraftRequest): Promise<{ prompt: string }> {
    return { prompt: PromptComposer.flatten(await this.buildPrompt(request)) };
  }

  private async buildPrompt(request: DraftRequest): Promise<ComposedPrompt> {
    const field = request.item.field;
    const label = field.label || field.placeholder || field.name;
    const recalled = await this.memory.recall(label, request.job.company, request.job.geography);
    return this.prompts.compose({
      guardrails: GENERATION_GUARDRAILS,
      task: draftAnswerTask(field, request.instruction),
      query: label,
      job: request.job,
      questionType: recalled?.question.type ?? this.typeClassifier.classify(label),
      pastAnswers: recalled?.answers ?? [],
      includeContext: true,
    });
  }
}
