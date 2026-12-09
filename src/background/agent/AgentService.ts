import { ChatRole, ToolCallStatus, ToolEffect } from '@/shared/constants/enums';
import { AGENT_MAX_TOOL_CALLS_PER_TURN, CHAT_TITLE_MAX_CHARS } from '@/shared/constants/limits';
import { AppError, ErrorCode, toAppError } from '@/shared/errors';
import type { Logger } from '@/shared/logging/logger';
import { DataTopic } from '@/shared/messaging/contracts';
import type { ChatEntry, ChatSession, ChatToolResult, ToolCallView } from '@/shared/types/chat';
import { newId, now } from '@/shared/utils/ids';
import { truncate } from '@/shared/utils/text';
import { AGENT_GUARDRAILS } from '@/core/prompts/guardrails';
import type { ToolCallRequest, ToolConversation, ToolTurn } from '@/providers/types';
import type { ChatSessionRepository } from '@/storage/repositories';
import type { Broadcaster } from '../infra/Broadcaster';
import type { PromptService } from '../services/PromptService';
import type { ProviderService } from '../services/ProviderService';
import type { ToolRegistry } from './ToolRegistry';

const TOOL_LIMIT_MESSAGE =
  'I stopped after several tool calls in a row. Tell me how you would like to continue.';

interface TurnState {
  session: ChatSession;
  conversation: ToolConversation;
}

export class AgentService {
  constructor(
    private readonly sessions: ChatSessionRepository,
    private readonly tools: ToolRegistry,
    private readonly providers: ProviderService,
    private readonly prompts: PromptService,
    private readonly broadcaster: Broadcaster,
    private readonly logger: Logger,
  ) {}

  list(): Promise<ChatSession[]> {
    return this.sessions.newestFirst();
  }

  get(id: string): Promise<ChatSession | undefined> {
    return this.sessions.get(id);
  }

  async delete(id: string): Promise<void> {
    await this.sessions.delete(id);
    this.broadcaster.notify(DataTopic.Chat);
  }

  async send(sessionId: string | undefined, text: string, tabId: number | undefined): Promise<ChatSession> {
    const base = sessionId ? await this.sessions.get(sessionId) : undefined;
    if (base && base.pendingToolCallIds.length > 0) {
      throw new AppError(ErrorCode.Validation, 'Approve or reject the pending action first.');
    }
    const { conversation, profileId } = await this.open(base);
    let session: ChatSession = base
      ? { ...base, providerProfileId: profileId, ...(tabId !== undefined ? { tabId } : {}) }
      : {
          id: newId(),
          title: truncate(text, CHAT_TITLE_MAX_CHARS),
          providerProfileId: profileId,
          entries: [],
          nativeHistory: [],
          pendingToolCallIds: [],
          completedToolResults: [],
          createdAt: now(),
          updatedAt: now(),
          ...(tabId !== undefined ? { tabId } : {}),
        };
    session = this.append(session, { role: ChatRole.User, text });
    this.logger.info('Chat message sent', { sessionId: session.id });
    return this.runSafely({ session, conversation }, () => conversation.sendUser(text));
  }

  async resolveApproval(sessionId: string, toolCallId: string, approved: boolean): Promise<ChatSession> {
    const stored = await this.sessions.get(sessionId);
    if (!stored) throw new AppError(ErrorCode.NotFound, 'Chat not found');
    const entry = stored.entries.find((candidate) => candidate.toolCall?.id === toolCallId);
    const toolCall = entry?.toolCall;
    if (!toolCall || !stored.pendingToolCallIds.includes(toolCallId)) {
      throw new AppError(ErrorCode.NotFound, 'That action is no longer pending');
    }
    const result = approved
      ? await this.execute(toolCall, stored.tabId)
      : { id: toolCallId, content: 'The applicant rejected this action.', isError: false };
    const status = !approved
      ? ToolCallStatus.Rejected
      : result.isError
        ? ToolCallStatus.Failed
        : ToolCallStatus.Approved;
    this.logger.info('Tool approval resolved', { sessionId, tool: toolCall.name, approved });

    let session: ChatSession = {
      ...stored,
      entries: stored.entries.map((candidate) =>
        candidate.toolCall?.id === toolCallId
          ? { ...candidate, toolCall: { ...toolCall, status } }
          : candidate,
      ),
      pendingToolCallIds: stored.pendingToolCallIds.filter((id) => id !== toolCallId),
      completedToolResults: [...stored.completedToolResults, result],
    };
    if (session.pendingToolCallIds.length > 0) return this.save(session);

    const results = session.completedToolResults;
    session = { ...session, completedToolResults: [] };
    const { conversation } = await this.open(session);
    return this.runSafely({ session, conversation }, () => conversation.sendToolResults(results));
  }

  private async runSafely(state: TurnState, first: () => Promise<ToolTurn>): Promise<ChatSession> {
    try {
      return await this.loop(state, await first());
    } catch (error) {
      const appError = toAppError(error);
      this.logger.error('Chat turn failed', error, { sessionId: state.session.id });
      const session = this.append(
        { ...state.session, nativeHistory: state.conversation.history },
        { role: ChatRole.Assistant, text: `⚠️ ${appError.userMessage}` },
      );
      return this.save(session);
    }
  }

  private async loop(state: TurnState, firstTurn: ToolTurn): Promise<ChatSession> {
    let turn = firstTurn;
    let session = state.session;
    for (let calls = 0; ; calls += turn.toolCalls.length) {
      if (turn.text) session = this.append(session, { role: ChatRole.Assistant, text: turn.text });
      if (turn.toolCalls.length === 0) break;
      if (calls >= AGENT_MAX_TOOL_CALLS_PER_TURN) {
        session = this.append(session, { role: ChatRole.Assistant, text: TOOL_LIMIT_MESSAGE });
        break;
      }
      const { session: withCalls, results, pending } = await this.handleCalls(session, turn.toolCalls);
      session = withCalls;
      if (pending.length > 0) {
        return this.save({
          ...session,
          nativeHistory: state.conversation.history,
          pendingToolCallIds: pending,
          completedToolResults: results,
        });
      }
      turn = await state.conversation.sendToolResults(results);
    }
    return this.save({ ...session, nativeHistory: state.conversation.history });
  }

  private async handleCalls(
    session: ChatSession,
    calls: readonly ToolCallRequest[],
  ): Promise<{ session: ChatSession; results: ChatToolResult[]; pending: string[] }> {
    let next = session;
    const results: ChatToolResult[] = [];
    const pending: string[] = [];
    for (const call of calls) {
      const tool = this.tools.get(call.name);
      const parsed = tool?.schema.safeParse(call.input);
      const view: ToolCallView = {
        id: call.id,
        name: call.name,
        input: call.input,
        status: ToolCallStatus.Done,
        summary: tool && parsed?.success ? tool.summarize(parsed.data) : call.name,
      };
      if (tool?.effect === ToolEffect.Write && parsed?.success) {
        pending.push(call.id);
        next = this.append(next, {
          role: ChatRole.Tool,
          text: view.summary,
          toolCall: { ...view, status: ToolCallStatus.PendingApproval },
        });
        continue;
      }
      const result = await this.execute(view, session.tabId);
      results.push(result);
      next = this.append(next, {
        role: ChatRole.Tool,
        text: view.summary,
        toolCall: { ...view, status: result.isError ? ToolCallStatus.Failed : ToolCallStatus.Done },
      });
    }
    return { session: next, results, pending };
  }

  private async execute(
    call: Pick<ToolCallView, 'id' | 'name' | 'input'>,
    tabId: number | undefined,
  ): Promise<ChatToolResult> {
    const tool = this.tools.get(call.name);
    if (!tool) return { id: call.id, content: `Unknown tool ${call.name}`, isError: true };
    const parsed = tool.schema.safeParse(call.input);
    if (!parsed.success)
      return { id: call.id, content: `Invalid input: ${parsed.error.message}`, isError: true };
    try {
      const content = await tool.execute(parsed.data, tabId !== undefined ? { tabId } : {});
      this.logger.info('Tool executed', { tool: call.name });
      return { id: call.id, content, isError: false };
    } catch (error) {
      const appError = toAppError(error);
      this.logger.warn('Tool failed', { tool: call.name, code: appError.code });
      return { id: call.id, content: appError.message, isError: true };
    }
  }

  private async open(
    session: ChatSession | undefined,
  ): Promise<{ conversation: ToolConversation; profileId: string }> {
    const { provider, profile } = await this.providers.active();
    const prompt = await this.prompts.compose({
      guardrails: AGENT_GUARDRAILS,
      task: '',
      query: '',
      includeContext: false,
    });
    const sameProvider = session?.providerProfileId === profile.id;
    const conversation = provider.openConversation({
      system: prompt.system,
      tools: this.tools.definitions(),
      effort: await this.prompts.effort(),
      ...(sameProvider ? { history: session?.nativeHistory } : {}),
    });
    return { conversation, profileId: profile.id };
  }

  private append(session: ChatSession, entry: Omit<ChatEntry, 'id' | 'at'>): ChatSession {
    return {
      ...session,
      entries: [...session.entries, { ...entry, id: newId(), at: now() }],
      updatedAt: now(),
    };
  }

  private async save(session: ChatSession): Promise<ChatSession> {
    await this.sessions.put(session);
    this.broadcaster.notify(DataTopic.Chat);
    return session;
  }
}
