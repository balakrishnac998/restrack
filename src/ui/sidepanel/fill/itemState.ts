import { AnswerSource, PlanItemKind } from '@/shared/constants/enums';
import { normalizeText } from '@/shared/utils/text';
import type { FieldRef, FillPlanItem, FrameOutcome } from '@/shared/types/fill';

export interface ItemState {
  readonly value: string;
  readonly source: AnswerSource;
  /** The page shows this value. */
  readonly onPage: boolean;
  /** AI drafts wait for "Use this answer"; everything else may go to the page as soon as it's set. */
  readonly accepted: boolean;
  readonly failure?: string;
}

export const UNLABELLED_FIELD = 'Unlabelled field';

export const fieldTitle = (item: FillPlanItem): string =>
  item.field.label || item.field.placeholder || item.field.name || UNLABELLED_FIELD;

export const refKey = (ref: FieldRef): string => `${ref.frameId}:${ref.fieldId}`;
export const keyOf = (item: FillPlanItem): string => refKey(item.ref);
export const outcomeKey = (outcome: FrameOutcome): string => refKey(outcome);

const AI_SOURCES: ReadonlySet<AnswerSource> = new Set([AnswerSource.AI, AnswerSource.AIEdited]);
const USER_SOURCES: ReadonlySet<AnswerSource> = new Set([...AI_SOURCES, AnswerSource.Manual]);

export const isAiSource = (source: AnswerSource): boolean => AI_SOURCES.has(source);

const sameValue = (left: string, right: string): boolean => normalizeText(left) === normalizeText(right);

const planSource = (item: FillPlanItem): AnswerSource =>
  item.kind === PlanItemKind.KnownQuestion ? AnswerSource.Reused : AnswerSource.Fact;

/** The page is the source of truth: a value already on the page wins over the plan's suggestion. */
export const initialState = (item: FillPlanItem, outcome?: FrameOutcome): ItemState => {
  const pageValue = item.field.currentValue;
  if (outcome?.ok) return { value: item.value, source: planSource(item), onPage: true, accepted: true };
  const failure = outcome?.reason ? { failure: outcome.reason } : {};
  if (pageValue)
    return { value: pageValue, source: AnswerSource.Manual, onPage: true, accepted: true, ...failure };
  return { value: item.value, source: planSource(item), onPage: false, accepted: true, ...failure };
};

/** On a rescan, keep what the user typed or drafted unless the page now shows something else. */
export const mergedState = (
  item: FillPlanItem,
  previous: ItemState | undefined,
  outcome?: FrameOutcome,
): ItemState => {
  const fresh = initialState(item, outcome);
  if (!previous || !USER_SOURCES.has(previous.source) || !previous.value) return fresh;
  const pageValue = item.field.currentValue;
  if (pageValue && !sameValue(pageValue, previous.value)) return fresh;
  return { ...previous, onPage: Boolean(pageValue) };
};

export const isWaiting = (state: ItemState | undefined): boolean =>
  Boolean(state && state.value && !state.onPage && state.accepted);

const PROFILE_KINDS: ReadonlySet<PlanItemKind> = new Set([PlanItemKind.Fact, PlanItemKind.Skill]);

/** The page shows something other than the profile value, for example a site's own prefill. */
export const differsFromProfile = (item: FillPlanItem, state: ItemState | undefined): boolean =>
  PROFILE_KINDS.has(item.kind) &&
  Boolean(state && item.value && state.onPage && !sameValue(item.value, state.value));
