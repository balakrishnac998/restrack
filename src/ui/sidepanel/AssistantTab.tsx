import { useEffect, useRef, useState } from 'react';
import { ChatRole, ToolCallStatus } from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import type { ChatEntry, ChatSession } from '@/shared/types/chat';
import {
  Badge,
  Button,
  ButtonVariant,
  Empty,
  ErrorText,
  Select,
  TextArea,
  Tone,
} from '../components/primitives';
import { AiButton, AiOffNote, useAiAvailable } from '../components/ai';
import { useAction, useBackground } from '../lib/hooks';

const NEW_CHAT = '';

const STATUS_TONE: Readonly<Record<ToolCallStatus, Tone>> = {
  [ToolCallStatus.Done]: Tone.Neutral,
  [ToolCallStatus.PendingApproval]: Tone.Warning,
  [ToolCallStatus.Approved]: Tone.Success,
  [ToolCallStatus.Rejected]: Tone.Neutral,
  [ToolCallStatus.Failed]: Tone.Danger,
};

const STARTERS = [
  'What details am I missing for this application?',
  'Draft the open questions on this form using my projects.',
  'Which applications have had no update for 2 weeks?',
];

export const AssistantTab = ({ tabId }: { tabId: number }) => {
  const sessions = useBackground('chat/list', [DataTopic.Chat]);
  const [sessionId, setSessionId] = useState(NEW_CHAT);
  const [text, setText] = useState('');
  const session = sessions.data?.find((candidate) => candidate.id === sessionId);
  const bottom = useRef<HTMLDivElement>(null);

  useEffect(() => bottom.current?.scrollIntoView({ behavior: 'smooth' }), [session?.entries.length]);

  const aiAvailable = useAiAvailable();
  const send = useAction(async (message: string) => {
    const updated = await callBackground('chat/send', {
      ...(sessionId ? { sessionId } : {}),
      text: message,
      tabId,
    });
    setSessionId(updated.id);
    setText('');
    sessions.reload();
  });

  const approve = useAction(async (current: ChatSession, toolCallId: string, approved: boolean) => {
    await callBackground('chat/approve', { sessionId: current.id, toolCallId, approved });
    sessions.reload();
  });

  const pending = (session?.pendingToolCallIds.length ?? 0) > 0;
  const choices = [
    { value: NEW_CHAT, label: 'New conversation' },
    ...(sessions.data ?? []).map((candidate) => ({ value: candidate.id, label: candidate.title })),
  ];

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex gap-2">
        <Select className="flex-1" value={sessionId} choices={choices} onChange={setSessionId} />
        {session && (
          <Button
            variant={ButtonVariant.Ghost}
            onClick={() =>
              void callBackground('chat/delete', { id: session.id }).then(() => setSessionId(NEW_CHAT))
            }
          >
            Delete
          </Button>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-2 overflow-y-auto">
        {!session && (
          <div className="flex flex-col gap-2">
            <Empty>
              Ask about this job, your profile or your applications. Changes to your data or the page always
              need your approval.
            </Empty>
            <AiOffNote>The assistant runs on AI.</AiOffNote>
            {STARTERS.map((starter) => (
              <AiButton
                key={starter}
                variant={ButtonVariant.Secondary}
                className="justify-start text-left"
                onClick={() => void send.run(starter)}
              >
                {starter}
              </AiButton>
            ))}
          </div>
        )}
        {session?.entries.map((entry) => (
          <Entry
            key={entry.id}
            entry={entry}
            busy={approve.busy}
            onDecision={(approved) =>
              entry.toolCall && void approve.run(session, entry.toolCall.id, approved)
            }
          />
        ))}
        <div ref={bottom} />
      </div>

      <ErrorText error={send.error ?? approve.error ?? sessions.error} />
      <div className="flex flex-col gap-1">
        <TextArea
          placeholder={pending ? 'Approve or reject the pending action first' : 'Message Restrack…'}
          disabled={!aiAvailable || pending || send.busy}
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey && text.trim() && aiAvailable) {
              event.preventDefault();
              void send.run(text.trim());
            }
          }}
        />
        <AiButton
          busy={send.busy}
          disabled={pending || !text.trim()}
          onClick={() => void send.run(text.trim())}
        >
          Send
        </AiButton>
      </div>
    </div>
  );
};

const Entry = ({
  entry,
  busy,
  onDecision,
}: {
  entry: ChatEntry;
  busy: boolean;
  onDecision: (approved: boolean) => void;
}) => {
  if (entry.role === ChatRole.Tool && entry.toolCall) {
    const call = entry.toolCall;
    return (
      <div className="rounded-md border border-slate-200 bg-white p-2 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-slate-600">{entry.text}</span>
          <Badge tone={STATUS_TONE[call.status]}>
            {call.status === ToolCallStatus.PendingApproval ? 'needs approval' : call.status}
          </Badge>
        </div>
        {call.status === ToolCallStatus.PendingApproval && (
          <div className="mt-2 flex gap-2">
            <Button busy={busy} onClick={() => onDecision(true)}>
              Approve
            </Button>
            <Button variant={ButtonVariant.Secondary} busy={busy} onClick={() => onDecision(false)}>
              Reject
            </Button>
          </div>
        )}
      </div>
    );
  }
  const mine = entry.role === ChatRole.User;
  return (
    <div
      className={`max-w-[90%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${mine ? 'self-end bg-brand-600 text-white' : 'self-start bg-white shadow-sm'}`}
    >
      {entry.text}
    </div>
  );
};
