import type { ChatRole, ToolCallStatus } from '../constants/enums';

export interface ToolCallView {
  readonly id: string;
  readonly name: string;
  readonly input: Record<string, unknown>;
  readonly status: ToolCallStatus;
  readonly summary: string;
}

export interface ChatEntry {
  readonly id: string;
  readonly role: ChatRole;
  readonly text: string;
  readonly toolCall?: ToolCallView;
  readonly at: number;
}

export interface ChatToolResult {
  readonly id: string;
  readonly content: string;
  readonly isError: boolean;
}

export interface ChatSession {
  readonly id: string;
  readonly title: string;
  readonly providerProfileId: string;
  readonly tabId?: number;
  readonly entries: readonly ChatEntry[];
  readonly nativeHistory: unknown;
  readonly pendingToolCallIds: readonly string[];
  readonly completedToolResults: readonly ChatToolResult[];
  readonly createdAt: number;
  readonly updatedAt: number;
}
