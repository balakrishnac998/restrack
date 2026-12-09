import OpenAI from 'openai';
import type { ZodType } from 'zod';
import { EffortLevel, type ProviderKind } from '@/shared/constants/enums';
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

type ChatParams = OpenAI.Chat.ChatCompletionCreateParamsNonStreaming;
type ChatMessage = OpenAI.Chat.ChatCompletionMessageParam;

export interface OpenAIChatCapabilities {
  readonly jsonSchemaOutput: boolean;
  readonly reasoningEffort: boolean;
}

const SYSTEM_SEPARATOR = '\n\n';
const CONNECTION_TEST_PROMPT = 'Reply with the single word OK.';
const JSON_ONLY_INSTRUCTION =
  'Respond with a single JSON object that matches this JSON Schema, and nothing else:';

const usageOf = (completion: OpenAI.Chat.ChatCompletion): TokenUsage => ({
  inputTokens: completion.usage?.prompt_tokens ?? 0,
  outputTokens: completion.usage?.completion_tokens ?? 0,
});

const firstChoice = (completion: OpenAI.Chat.ChatCompletion): OpenAI.Chat.ChatCompletion.Choice => {
  const choice = completion.choices[0];
  if (!choice) throw new AppError(ErrorCode.ProviderInvalidOutput, 'The provider returned no choices');
  if (choice.message.refusal) throw new AppError(ErrorCode.ProviderRefusal, choice.message.refusal);
  if (choice.finish_reason === 'content_filter') throw new AppError(ErrorCode.ProviderRefusal);
  if (choice.finish_reason === 'length') throw new AppError(ErrorCode.ProviderTruncated);
  return choice;
};

const systemMessage = (system: readonly string[]): ChatMessage => ({
  role: 'system',
  content: system.join(SYSTEM_SEPARATOR),
});

export class OpenAIChatProvider implements LLMProvider {
  constructor(
    readonly kind: ProviderKind,
    readonly model: string,
    private readonly client: Pick<OpenAI, 'chat'>,
    private readonly capabilities: OpenAIChatCapabilities,
  ) {}

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const completion = await this.create({
      messages: [systemMessage(request.system), { role: 'user', content: request.user }],
      ...this.effortParams(request.effort),
    });
    const choice = firstChoice(completion);
    return { text: (choice.message.content ?? '').trim(), usage: usageOf(completion) };
  }

  async completeStructured<T>(
    request: CompletionRequest,
    schema: ZodType<T>,
    schemaName: string,
  ): Promise<StructuredResult<T>> {
    const jsonSchema = toProviderJsonSchema(schema);
    const user = this.capabilities.jsonSchemaOutput
      ? request.user
      : `${request.user}${SYSTEM_SEPARATOR}${JSON_ONLY_INSTRUCTION}\n${JSON.stringify(jsonSchema)}`;
    const completion = await this.create({
      messages: [systemMessage(request.system), { role: 'user', content: user }],
      response_format: this.capabilities.jsonSchemaOutput
        ? { type: 'json_schema', json_schema: { name: schemaName, schema: jsonSchema, strict: false } }
        : { type: 'json_object' },
      ...this.effortParams(request.effort),
    });
    const choice = firstChoice(completion);
    const parsed = schema.safeParse(parseJsonOutput(choice.message.content ?? ''));
    if (!parsed.success) throw new AppError(ErrorCode.ProviderInvalidOutput, parsed.error.message);
    return { data: parsed.data, usage: usageOf(completion) };
  }

  async testConnection(): Promise<void> {
    await this.create({ messages: [{ role: 'user', content: CONNECTION_TEST_PROMPT }] });
  }

  openConversation(options: ToolConversationOptions): ToolConversation {
    return new OpenAIToolConversation(this, options);
  }

  async create(params: Omit<ChatParams, 'model'>): Promise<OpenAI.Chat.ChatCompletion> {
    try {
      return await this.client.chat.completions.create({ model: this.model, ...params });
    } catch (error) {
      if (error instanceof OpenAI.APIConnectionError)
        throw new AppError(ErrorCode.ProviderNetwork, error.message);
      if (error instanceof OpenAI.APIError) throw appErrorFromStatus(error.status, error.message);
      throw error;
    }
  }

  effortParams(effort: EffortLevel): Pick<ChatParams, 'reasoning_effort'> {
    if (effort === EffortLevel.Default || !this.capabilities.reasoningEffort) return {};
    return { reasoning_effort: effort };
  }
}

const toOpenAITool = (tool: ToolDefinition): OpenAI.Chat.ChatCompletionTool => ({
  type: 'function',
  function: { name: tool.name, description: tool.description, parameters: tool.inputSchema },
});

const parseArguments = (raw: string): Record<string, unknown> => {
  try {
    const value: unknown = JSON.parse(raw || '{}');
    return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};

class OpenAIToolConversation implements ToolConversation {
  private readonly messages: ChatMessage[];

  constructor(
    private readonly provider: OpenAIChatProvider,
    private readonly options: ToolConversationOptions,
  ) {
    this.messages = Array.isArray(options.history) ? [...(options.history as ChatMessage[])] : [];
  }

  get history(): unknown {
    return this.messages;
  }

  sendUser(text: string): Promise<ToolTurn> {
    this.messages.push({ role: 'user', content: text });
    return this.run();
  }

  sendToolResults(results: readonly ToolResultInput[]): Promise<ToolTurn> {
    for (const result of results) {
      this.messages.push({ role: 'tool', tool_call_id: result.id, content: result.content });
    }
    return this.run();
  }

  private async run(): Promise<ToolTurn> {
    const completion = await this.provider.create({
      messages: [systemMessage(this.options.system), ...this.messages],
      tools: this.options.tools.map(toOpenAITool),
      ...this.provider.effortParams(this.options.effort),
    });
    const choice = firstChoice(completion);
    const functionCalls = (choice.message.tool_calls ?? []).filter(
      (call): call is OpenAI.Chat.ChatCompletionMessageFunctionToolCall => call.type === 'function',
    );
    this.messages.push({
      role: 'assistant',
      content: choice.message.content ?? '',
      ...(functionCalls.length > 0 ? { tool_calls: functionCalls } : {}),
    });
    return {
      text: (choice.message.content ?? '').trim(),
      toolCalls: functionCalls.map((call) => ({
        id: call.id,
        name: call.function.name,
        input: parseArguments(call.function.arguments),
      })),
      usage: usageOf(completion),
    };
  }
}
