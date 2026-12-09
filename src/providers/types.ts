import type { ZodType } from 'zod';
import type { EffortLevel, ProviderKind } from '@/shared/constants/enums';

export interface CompletionRequest {
  readonly system: readonly string[];
  readonly user: string;
  readonly effort: EffortLevel;
  readonly purpose: string;
}

export interface TokenUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export interface CompletionResult {
  readonly text: string;
  readonly usage: TokenUsage;
}

export interface StructuredResult<T> {
  readonly data: T;
  readonly usage: TokenUsage;
}

export interface ToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
}

export interface ToolCallRequest {
  readonly id: string;
  readonly name: string;
  readonly input: Record<string, unknown>;
}

export interface ToolResultInput {
  readonly id: string;
  readonly content: string;
  readonly isError: boolean;
}

export interface ToolTurn {
  readonly text: string;
  readonly toolCalls: readonly ToolCallRequest[];
  readonly usage: TokenUsage;
}

export interface ToolConversation {
  readonly history: unknown;
  sendUser(text: string): Promise<ToolTurn>;
  sendToolResults(results: readonly ToolResultInput[]): Promise<ToolTurn>;
}

export interface ToolConversationOptions {
  readonly system: readonly string[];
  readonly tools: readonly ToolDefinition[];
  readonly effort: EffortLevel;
  readonly history?: unknown;
}

export interface TextCompleter {
  complete(request: CompletionRequest): Promise<CompletionResult>;
}

export interface StructuredCompleter {
  completeStructured<T>(
    request: CompletionRequest,
    schema: ZodType<T>,
    schemaName: string,
  ): Promise<StructuredResult<T>>;
}

export interface ConnectionTester {
  testConnection(): Promise<void>;
}

export interface ToolCallingCompleter {
  openConversation(options: ToolConversationOptions): ToolConversation;
}

export interface LLMProvider
  extends TextCompleter, StructuredCompleter, ConnectionTester, ToolCallingCompleter {
  readonly kind: ProviderKind;
  readonly model: string;
}
