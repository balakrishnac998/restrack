import { useEffect, useState } from 'react';
import { AnswerSource, PlanItemKind } from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import type { FillPlan, FillPlanItem } from '@/shared/types/fill';
import { Button, ButtonVariant, CopyButton, ErrorText, TextInput } from '../../components/primitives';
import { AiButton, useAiAvailable } from '../../components/ai';
import { useAction } from '../../lib/hooks';
import { keyOf } from './itemState';
import { ItemHeader, PendingAction, ValueEditor, revealOnPage } from './ItemViews';
import type { FillSession } from './useFillSession';

export const QuestionItem = ({
  item,
  plan,
  tabId,
  session,
  className,
  draftToken,
}: {
  item: FillPlanItem;
  plan: FillPlan;
  tabId: number;
  session: FillSession;
  className?: string;
  draftToken?: number;
}) => {
  const [instruction, setInstruction] = useState('');
  const [prompt, setPrompt] = useState<string>();
  const [remembered, setRemembered] = useState(false);
  const state = session.stateOf(item);
  const value = state?.value ?? '';
  const editSource = state && state.source === AnswerSource.AI ? AnswerSource.AIEdited : AnswerSource.Manual;
  const request = { tabId, item, job: plan.job, ...(instruction ? { instruction } : {}) };

  const draft = useAction(async () => {
    const { text } = await callBackground('fill/draft', request);
    session.draftArrived(item, text);
  });
  const preview = useAction(async () =>
    setPrompt((await callBackground('fill/preview-prompt', request)).prompt),
  );
  const remember = useAction(async () => {
    await callBackground('memory/remember', {
      field: item.field,
      text: value,
      source: state?.source ?? AnswerSource.Manual,
      job: plan.job,
    });
    setRemembered(true);
  });

  const runDraft = draft.run;
  const aiAvailable = useAiAvailable();
  const needsDraft = aiAvailable && item.kind === PlanItemKind.OpenQuestion && !value;
  useEffect(() => {
    if (draftToken !== undefined && needsDraft) void runDraft();
    // Only a new right-click request starts a draft; later edits to the answer must not.
  }, [draftToken, runDraft]);

  return (
    <div
      data-item-key={keyOf(item)}
      className={`flex flex-col gap-1.5 border-b border-slate-100 pb-3 last:border-0 ${className ?? ''}`}
    >
      <ItemHeader item={item} tabId={tabId} state={state} />
      {item.kind === PlanItemKind.KnownQuestion && (
        <p className="text-xs text-slate-500">From your answer memory. {item.note}</p>
      )}
      {state && !state.accepted && (
        <p className="text-xs text-brand-700">Edit the draft if you like, then click Use this answer.</p>
      )}
      <ValueEditor
        item={item}
        value={value}
        onChange={(next) => session.change(item, next, editSource)}
        onCommit={(next) => session.commit(item, next, editSource)}
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <PendingAction
          state={state}
          busy={session.isSyncing(item)}
          onFill={() => void session.sync.run([{ item, value }])}
          onAccept={() => session.accept(item)}
          onReveal={() => revealOnPage(tabId, item)}
        />
        <AiButton variant={ButtonVariant.Secondary} busy={draft.busy} onClick={() => void draft.run()}>
          {value ? 'Redraft' : 'Draft with AI'}
        </AiButton>
        <Button
          variant={ButtonVariant.Ghost}
          busy={remember.busy}
          disabled={!value || remembered}
          onClick={() => void remember.run()}
        >
          {remembered ? 'Remembered' : 'Remember answer'}
        </Button>
        <CopyButton text={value} />
      </div>
      <details className="text-xs text-slate-500">
        <summary className="cursor-pointer select-none">More AI options</summary>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <TextInput
            className="max-w-56 flex-1"
            placeholder="Guidance for the draft (optional)"
            value={instruction}
            onChange={(event) => setInstruction(event.target.value)}
          />
          <Button
            variant={ButtonVariant.Ghost}
            busy={preview.busy}
            onClick={() => (prompt ? setPrompt(undefined) : void preview.run())}
          >
            {prompt ? 'Hide prompt' : 'What is sent?'}
          </Button>
        </div>
        {prompt && (
          <pre className="mt-1.5 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-slate-900 p-2 text-xs text-slate-100">
            {prompt}
          </pre>
        )}
      </details>
      <ErrorText error={draft.error ?? preview.error ?? remember.error} />
    </div>
  );
};
