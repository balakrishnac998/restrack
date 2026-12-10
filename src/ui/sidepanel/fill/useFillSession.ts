import { useState } from 'react';
import { AnswerSource, PlanItemKind } from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import type { FillPlan, FillPlanItem, FrameOutcome } from '@/shared/types/fill';
import { useAction, useFieldEdited } from '../../lib/hooks';
import {
  fieldTitle,
  isAiSource,
  isWaiting,
  keyOf,
  mergedState,
  outcomeKey,
  refKey,
  type ItemState,
  UNLABELLED_FIELD,
} from './itemState';

export interface AutoFilled {
  readonly fromProfile: number;
  readonly fromMemory: number;
}

const NOTHING_AUTO_FILLED: AutoFilled = { fromProfile: 0, fromMemory: 0 };

interface SyncEntry {
  readonly item: FillPlanItem;
  readonly value: string;
}

const instructionFor = ({ item, value }: SyncEntry) => ({
  ref: item.ref,
  value,
  ...(item.fileId ? { fileId: item.fileId } : {}),
  ...(item.fallbacks ? { fallbacks: item.fallbacks } : {}),
});

/** An AI draft becomes accepted only through `accept`; edits to an accepted answer stay accepted. */
const acceptedFor = (previous: ItemState | undefined, source: AnswerSource): boolean =>
  !isAiSource(source) || Boolean(previous?.accepted && previous.source !== AnswerSource.AI);

const settled = (state: ItemState, outcome: FrameOutcome): ItemState => {
  const { failure: _previous, ...rest } = state;
  return outcome.ok ? { ...rest, onPage: true } : { ...rest, onPage: false, failure: outcome.reason ?? '' };
};

/**
 * Keeps the side panel and the page in step. Edits made here go to the page as soon as they are
 * committed (a pick, or leaving a text box); edits made on the page arrive through `useFieldEdited`.
 * AI drafts are the exception: they stay in the panel until the user accepts them.
 */
export const useFillSession = (tabId: number) => {
  const [plan, setPlan] = useState<FillPlan>();
  const [states, setStates] = useState<Record<string, ItemState>>({});
  const [autoFilled, setAutoFilled] = useState<AutoFilled>(NOTHING_AUTO_FILLED);
  const [syncing, setSyncing] = useState<ReadonlySet<string>>(new Set());

  const markSyncing = (keys: readonly string[], active: boolean) =>
    setSyncing((current) => {
      const next = new Set(current);
      for (const key of keys) {
        if (active) next.add(key);
        else next.delete(key);
      }
      return next;
    });

  const load = (next: FillPlan, outcomes: readonly FrameOutcome[]) => {
    const byKey = new Map(outcomes.map((outcome) => [outcomeKey(outcome), outcome]));
    setPlan(next);
    setStates((previous) =>
      Object.fromEntries(
        next.items.map((item) => [
          keyOf(item),
          mergedState(item, previous[keyOf(item)], byKey.get(keyOf(item))),
        ]),
      ),
    );
  };

  const scan = useAction(async () => {
    const result = await callBackground('fill/scan', { tabId });
    load(result.plan, result.outcomes);
    const filled = new Set(result.outcomes.filter((outcome) => outcome.ok).map(outcomeKey));
    const items = result.plan.items.filter((item) => filled.has(keyOf(item)));
    setAutoFilled({
      fromMemory: items.filter((item) => item.kind === PlanItemKind.KnownQuestion).length,
      fromProfile: items.filter((item) => item.kind !== PlanItemKind.KnownQuestion).length,
    });
    return result.plan;
  });

  const refresh = useAction(async () => {
    const next = await callBackground('fill/plan', { tabId });
    load(next, []);
    return next;
  });

  const sync = useAction(async (entries: readonly SyncEntry[]) => {
    const wanted = entries.filter((entry) => entry.value);
    if (wanted.length === 0) return;
    const keys = wanted.map(({ item }) => keyOf(item));
    markSyncing(keys, true);
    const results = await callBackground('fill/apply', {
      tabId,
      instructions: wanted.map(instructionFor),
    }).finally(() => markSyncing(keys, false));
    const byKey = new Map(results.map((outcome) => [outcomeKey(outcome), outcome]));
    setStates((current) => {
      const next = { ...current };
      for (const { item, value } of wanted) {
        const state = current[keyOf(item)];
        const outcome = byKey.get(keyOf(item));
        if (state && outcome && state.value === value) next[keyOf(item)] = settled(state, outcome);
      }
      return next;
    });
  });

  const stateOf = (item: FillPlanItem): ItemState | undefined => states[keyOf(item)];
  const isSyncing = (item: FillPlanItem): boolean => syncing.has(keyOf(item));

  const put = (item: FillPlanItem, state: ItemState) =>
    setStates((current) => ({ ...current, [keyOf(item)]: state }));

  /** Typing in the panel: remember the value, don't touch the page yet. */
  const change = (item: FillPlanItem, value: string, source: AnswerSource) => {
    put(item, { value, source, onPage: false, accepted: acceptedFor(stateOf(item), source) });
  };

  /** A finished edit in the panel: write it to the page unless it is an AI draft not yet accepted. */
  const commit = (item: FillPlanItem, value: string, source: AnswerSource) => {
    const previous = stateOf(item);
    if (previous?.onPage && previous.value === value) return;
    change(item, value, source);
    if (acceptedFor(previous, source)) void sync.run([{ item, value }]);
  };

  const draftArrived = (item: FillPlanItem, value: string) =>
    put(item, { value, source: AnswerSource.AI, onPage: false, accepted: false });

  const accept = (item: FillPlanItem) => {
    const state = stateOf(item);
    if (!state?.value) return;
    put(item, { ...state, accepted: true });
    void sync.run([{ item, value: state.value }]);
  };

  const applyProfileValue = (item: FillPlanItem) => commit(item, item.value, AnswerSource.Fact);

  useFieldEdited(tabId, (edit) => {
    const key = refKey(edit);
    setStates((current) =>
      current[key]
        ? {
            ...current,
            [key]: { value: edit.value, source: AnswerSource.Manual, onPage: true, accepted: true },
          }
        : current,
    );
  });

  const waiting = (plan?.items ?? []).filter((item) => isWaiting(stateOf(item)));
  const fillWaiting = useAction(async () => {
    await sync.run(waiting.map((item) => ({ item, value: stateOf(item)?.value ?? '' })));
  });

  const undo = useAction(async () => {
    const restored = await callBackground('fill/undo', { tabId });
    const titles = new Map((plan?.items ?? []).map((item) => [keyOf(item), fieldTitle(item)]));
    setAutoFilled(NOTHING_AUTO_FILLED);
    await refresh.run();
    return restored
      .filter((outcome) => outcome.ok)
      .map((outcome) => titles.get(outcomeKey(outcome)) ?? UNLABELLED_FIELD);
  });

  return {
    plan,
    stateOf,
    isSyncing,
    autoFilled,
    waiting,
    scan,
    refresh,
    sync,
    undo,
    change,
    commit,
    draftArrived,
    accept,
    applyProfileValue,
    fillWaiting,
  };
};

export type FillSession = ReturnType<typeof useFillSession>;
