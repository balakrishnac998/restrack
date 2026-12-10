import { describe, expect, it } from 'vitest';
import { AnswerSource, PlanItemKind, PlanItemState } from '@/shared/constants/enums';
import type { FieldDescriptor, FillPlanItem } from '@/shared/types/fill';
import {
  differsFromProfile,
  initialState,
  isWaiting,
  mergedState,
  type ItemState,
} from '@/ui/sidepanel/fill/itemState';
import { field } from '../fixtures';

const item = (overrides: Partial<FieldDescriptor>, value = 'ada@example.com'): FillPlanItem => ({
  ref: { frameId: 0, fieldId: 'f1' },
  field: field(overrides),
  kind: PlanItemKind.Fact,
  state: PlanItemState.Ready,
  value,
});

describe('fill item state', () => {
  it('marks a value Restrack just filled as on the page', () => {
    const state = initialState(item({}), { frameId: 0, fieldId: 'f1', ok: true });
    expect(state).toMatchObject({ value: 'ada@example.com', onPage: true });
    expect(isWaiting(state)).toBe(false);
  });

  it('lets the page value win over the profile and offers the profile value', () => {
    const planned = item({ currentValue: 'old@example.com' });
    const state = initialState(planned);
    expect(state).toMatchObject({ value: 'old@example.com', onPage: true, source: AnswerSource.Manual });
    expect(differsFromProfile(planned, state)).toBe(true);
  });

  it('keeps a failed fill waiting with its reason', () => {
    const state = initialState(item({}), {
      frameId: 0,
      fieldId: 'f1',
      ok: false,
      reason: 'No option matches',
    });
    expect(state).toMatchObject({ onPage: false, failure: 'No option matches' });
    expect(isWaiting(state)).toBe(true);
  });

  it('keeps an answer typed in the panel across a rescan until the page shows something else', () => {
    const typed: ItemState = {
      value: 'Because…',
      source: AnswerSource.Manual,
      onPage: false,
      accepted: true,
    };
    expect(mergedState(item({}, ''), typed)).toEqual(typed);
    expect(mergedState(item({ currentValue: 'Because…' }, ''), typed)).toMatchObject({ onPage: true });
    expect(mergedState(item({ currentValue: 'Other' }, ''), typed)).toMatchObject({ value: 'Other' });
  });

  it('never treats an AI draft as waiting until it is accepted', () => {
    const draft: ItemState = { value: 'Draft', source: AnswerSource.AI, onPage: false, accepted: false };
    expect(isWaiting(draft)).toBe(false);
    expect(isWaiting({ ...draft, accepted: true })).toBe(true);
  });
});
