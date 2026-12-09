import Anthropic from '@anthropic-ai/sdk';
import type { ZodType } from 'zod';
import { ANTHROPIC_EFFORT_CAPABLE_PREFIXES } from '@/shared/constants/providers';
import { EffortLevel, type ProviderKind } from '@/shared/constants/enums';
import { LLM_MAX_OUTPUT_TOKENS } from '@/shared/constants/limits';
import { AppError, ErrorCode } from '@/shared/errors';
import { appErrorFromStatus, parseJsonOutput } from '../errors';
import { toProviderJsonSchema } from '../jsonSchema';
import type {
  CompletionRequest,
  CompletionResult,
  LLMProvider,
  StructuredResult,
  TokenUsage,
  ToolConversation,
  ToolConversationOptions,
  ToolDefinition,
  ToolResultInput,
  ToolTurn,
} from '../types';

export interface AnthropicMessagesClient {
  readonly messages: {
    create(body: Anthropic.MessageCreateParamsNonStreaming): PromiseLike<Anthropic.Message>;
  };
}

const CONNECTION_TEST_PROMPT = 'Reply with the single word OK.';
const CONNECTION_TEST_MAX_TOKENS = 512;

const usageOf = (message: Anthropic.Message): TokenUsage => ({
  inputTokens: message.usage.input_tokens + (message.usage.cache_read_input_tokens ?? 0),
  outputTokens: message.usage.output_tokens,
});

const textOf = (message: Anthropic.Message): string =>
  message.content
    .filter((block): block is Anthropic.TextBlock => block.type === 'text')
    .map((block) => block.text)
    .join('')
    .trim();

const assertUsable = (message: Anthropic.Message): void => {
  if (message.stop_reason === 'refusal') {
    throw new AppError(ErrorCode.ProviderRefusal, message.stop_details?.explanation ?? undefined);
  }
  if (message.stop_reason === 'max_tokens') throw new AppError(ErrorCode.ProviderTruncated);
};

const systemBlocks = (system: readonly string[]): Anthropic.TextBlockParam[] =>
  system.map((text, index) => ({
    type: 'text',
    text,
    ...(index === system.length - 1 ? { cache_control: { type: 'ephemeral' as const } } : {}),
  }));

export class AnthropicMessagesProvider implements LLMProvider {
  constructor(
    readonly kind: ProviderKind,
    readonly model: string,
    private readonly client: AnthropicMessagesClient,
  ) {}

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const message = await this.create({
      system: systemBlocks(request.system),
      messages: [{ role: 'user', content: request.user }],
      ...this.outputConfig(request.effort),
    });
    assertUsable(message);
    return { text: textOf(message), usage: usageOf(message) };
  }

  async completeStructured<T>(
    request: CompletionRequest,
    schema: ZodType<T>,
    _schemaName: string,
  ): Promise<StructuredResult<T>> {
    const effort = this.effortFor(request.effort);
    const message = await this.create({
      system: systemBlocks(request.system),
      messages: [{ role: 'user', content: request.user }],
      output_config: {
        ...(effort ? { effort } : {}),
        format: { type: 'json_schema', schema: toProviderJsonSchema(schema) },
      },
    });
    assertUsable(message);
    const parsed = schema.safeParse(parseJsonOutput(textOf(message)));
    if (!parsed.success) throw new AppError(ErrorCode.ProviderInvalidOutput, parsed.error.message);
    return { data: parsed.data, usage: usageOf(message) };
  }

  async testConnection(): Promise<void> {
    await this.create({
      max_tokens: CONNECTION_TEST_MAX_TOKENS,
      messages: [{ role: 'user', content: CONNECTION_TEST_PROMPT }],
    });
  }

  openConversation(options: ToolConversationOptions): ToolConversation {
    return new AnthropicToolConversation(this, options);
  }

  async create(
    params: Omit<Anthropic.MessageCreateParamsNonStreaming, 'model' | 'max_tokens'> & { max_tokens?: number },
  ): Promise<Anthropic.Message> {
    try {
      return await this.client.messages.create({
        model: this.model,
        max_tokens: LLM_MAX_OUTPUT_TOKENS,
        ...params,
      });
    } catch (error) {
      if (error instanceof Anthropic.APIConnectionError)
        throw new AppError(ErrorCode.ProviderNetwork, error.message);
      if (error instanceof Anthropic.APIError) throw appErrorFromStatus(error.status, error.message);
      throw error;
    }
  }

  outputConfig(effort: EffortLevel): Pick<Anthropic.MessageCreateParamsNonStreaming, 'output_config'> {
    const level = this.effortFor(effort);
    return level ? { output_config: { effort: level } } : {};
  }

  private effortFor(effort: EffortLevel): Anthropic.OutputConfig['effort'] | undefined {
    if (effort === EffortLevel.Default) return undefined;
    const supported = ANTHROPIC_EFFORT_CAPABLE_PREFIXES.some((prefix) => this.model.startsWith(prefix));
    return supported ? effort : undefined;
  }
}

const toAnthropicTool = (tool: ToolDefinition): Anthropic.Tool => ({
  name: tool.name,
  description: tool.description,
  input_schema: tool.inputSchema as Anthropic.Tool.InputSchema,
});

class AnthropicToolConversation implements ToolConversation {
  private readonly messages: Anthropic.MessageParam[];

  constructor(
    private readonly provider: AnthropicMessagesProvider,
    private readonly options: ToolConversationOptions,
  ) {
    this.messages = Array.isArray(options.history) ? [...(options.history as Anthropic.MessageParam[])] : [];
  }

  get history(): unknown {
    return this.messages;
  }

  sendUser(text: string): Promise<ToolTurn> {
    this.messages.push({ role: 'user', content: text });
    return this.run();
  }

  sendToolResults(results: readonly ToolResultInput[]): Promise<ToolTurn> {
    this.messages.push({
      role: 'user',
      content: results.map((result) => ({
        type: 'tool_result' as const,
        tool_use_id: result.id,
        content: result.content,
        is_error: result.isError,
      })),
    });
    return this.run();
  }

  private async run(): Promise<ToolTurn> {
    const message = await this.provider.create({
      system: systemBlocks(this.options.system),
      tools: this.options.tools.map(toAnthropicTool),
      messages: this.messages,
      ...this.provider.outputConfig(this.options.effort),
    });
    assertUsable(message);
    this.messages.push({ role: 'assistant', content: message.content });
    const toolCalls = message.content
      .filter((block): block is Anthropic.ToolUseBlock => block.type === 'tool_use')
      .map((block) => ({
        id: block.id,
        name: block.name,
        input: (block.input ?? {}) as Record<string, unknown>,
      }));
    return { text: textOf(message), toolCalls, usage: usageOf(message) };
  }
}
