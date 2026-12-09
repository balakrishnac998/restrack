import { useMemo, useState } from 'react';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic, type QuestionWithAnswers } from '@/shared/messaging/contracts';
import type { Answer } from '@/shared/types/domain';
import { normalizeText } from '@/shared/utils/text';
import {
  Badge,
  Button,
  ButtonVariant,
  Card,
  Empty,
  ErrorText,
  TextArea,
  TextInput,
} from '../../components/primitives';
import { countryName } from '../../components/domain';
import { formatDate, useAction, useBackground } from '../../lib/hooks';

export const AnswersSection = () => {
  const questions = useBackground('questions/list', [DataTopic.Questions]);
  const [search, setSearch] = useState('');
  const visible = useMemo(() => {
    const needle = normalizeText(search);
    return (questions.data ?? []).filter(
      (entry) =>
        !needle ||
        normalizeText(entry.question.rawText).includes(needle) ||
        entry.answers.some((answer) => normalizeText(answer.text).includes(needle)),
    );
  }, [questions.data, search]);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-600">
        Every question you answer is remembered. Pinned answers are offered first the next time a similar
        question appears.
      </p>
      <TextInput
        placeholder="Search questions and answers"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      <ErrorText error={questions.error} />
      {visible.length === 0 && <Empty>No remembered questions yet.</Empty>}
      {visible.map((entry) => (
        <QuestionCard key={entry.question.id} entry={entry} onChanged={questions.reload} />
      ))}
    </div>
  );
};

const QuestionCard = ({ entry, onChanged }: { entry: QuestionWithAnswers; onChanged: () => void }) => {
  const remove = useAction(async () => {
    if (!window.confirm('Forget this question and all its answers?')) return;
    await callBackground('questions/delete', { id: entry.question.id });
    onChanged();
  });
  return (
    <Card
      title={entry.question.rawText}
      actions={
        <Button variant={ButtonVariant.Ghost} busy={remove.busy} onClick={() => void remove.run()}>
          Forget
        </Button>
      }
    >
      <div className="mb-2 text-xs text-slate-500">
        Seen {entry.question.timesSeen} times · last {formatDate(entry.question.lastSeenAt)}
      </div>
      <div className="flex flex-col gap-2">
        {entry.answers.map((answer) => (
          <AnswerRow key={answer.id} answer={answer} onChanged={onChanged} />
        ))}
      </div>
      <ErrorText error={remove.error} />
    </Card>
  );
};

const AnswerRow = ({ answer, onChanged }: { answer: Answer; onChanged: () => void }) => {
  const [text, setText] = useState(answer.text);
  const save = useAction(async (next: Answer) => {
    await callBackground('answers/save', next);
    onChanged();
  });
  const remove = useAction(async () => {
    await callBackground('answers/delete', { id: answer.id });
    onChanged();
  });
  return (
    <div className="rounded-md border border-slate-200 p-2">
      <div className="mb-1 flex flex-wrap items-center gap-1">
        {answer.pinned && <Badge>pinned</Badge>}
        <Badge>{answer.source}</Badge>
        {answer.company && <Badge>{answer.company}</Badge>}
        {answer.countryCode && <Badge>{countryName(answer.countryCode)}</Badge>}
        <span className="text-xs text-slate-500">{formatDate(answer.createdAt)}</span>
      </div>
      <TextArea value={text} onChange={(event) => setText(event.target.value)} />
      <div className="mt-1 flex gap-2">
        <Button
          variant={ButtonVariant.Secondary}
          disabled={text === answer.text}
          busy={save.busy}
          onClick={() => void save.run({ ...answer, text })}
        >
          Save
        </Button>
        <Button
          variant={ButtonVariant.Ghost}
          onClick={() => void save.run({ ...answer, pinned: !answer.pinned })}
        >
          {answer.pinned ? 'Unpin' : 'Pin'}
        </Button>
        <Button variant={ButtonVariant.Ghost} busy={remove.busy} onClick={() => void remove.run()}>
          Delete
        </Button>
      </div>
      <ErrorText error={save.error ?? remove.error} />
    </div>
  );
};
