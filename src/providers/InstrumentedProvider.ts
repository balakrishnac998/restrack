import type { ZodType } from 'zod';
import type { Logger } from '@/shared/logging/logger';
import type {
  CompletionRequest,
  CompletionResult,
  LLMProvider,
  StructuredResult,
  TokenUsage,
  ToolConversation,
  ToolConversationOptions,
  ToolResultInput,
  ToolTurn,
} from './types';

export interface UsageRecorder {
  record(model: string, purpose: string, usage: TokenUsage): Promise<void>;
}

const AGENT_PURPOSE = 'assistant-chat';

export class InstrumentedProvider implements LLMProvider {
  constructor(
    private readonly inner: LLMProvider,
    private readonly recorder: UsageRecorder,
    private readonly logger: Logger,
  ) {}

  get kind() {
    return this.inner.kind;
  }

  get model() {
    return this.inner.model;
  }

  complete(request: CompletionRequest): Promise<CompletionResult> {
    return this.track(request.purpose, () => this.inner.complete(request));
  }

  completeStructured<T>(
    request: CompletionRequest,
    schema: ZodType<T>,
    schemaName: string,
  ): Promise<StructuredResult<T>> {
    return this.track(request.purpose, () => this.inner.completeStructured(request, schema, schemaName));
  }

  async testConnection(): Promise<void> {
    const startedAt = Date.now();
    await this.inner.testConnection();
    this.logger.info('Provider connection test passed', {
      kind: this.kind,
      model: this.model,
      ms: Date.now() - startedAt,
    });
  }

  openConversation(options: ToolConversationOptions): ToolConversation {
    const conversation = this.inner.openConversation(options);
    const track = <R extends { usage: TokenUsage }>(call: () => Promise<R>) =>
      this.track(AGENT_PURPOSE, call);
    return {
      get history() {
        return conversation.history;
      },
      sendUser: (text: string): Promise<ToolTurn> => track(() => conversation.sendUser(text)),
      sendToolResults: (results: readonly ToolResultInput[]): Promise<ToolTurn> =>
        track(() => conversation.sendToolResults(results)),
    };
  }

  private async track<R extends { usage: TokenUsage }>(purpose: string, call: () => Promise<R>): Promise<R> {
    const startedAt = Date.now();
    this.logger.info('LLM call started', { kind: this.kind, model: this.model, purpose });
    try {
      const result = await call();
      this.logger.info('LLM call finished', {
        kind: this.kind,
        model: this.model,
        purpose,
        ms: Date.now() - startedAt,
        inputTokens: result.usage.inputTokens,
        outputTokens: result.usage.outputTokens,
      });
      await this.recorder.record(this.model, purpose, result.usage);
      return result;
    } catch (error) {
      this.logger.error('LLM call failed', error, {
        kind: this.kind,
        model: this.model,
        purpose,
        ms: Date.now() - startedAt,
      });
      throw error;
    }
  }
}
