import type { KeyboardEvent } from 'react';
import { FieldKind, PlanItemKind } from '@/shared/constants/enums';
import { CHOICE_BUTTONS_MAX_OPTIONS } from '@/shared/constants/limits';
import { callBackground } from '@/shared/messaging/client';
import type { FillPlanItem } from '@/shared/types/fill';
import { OptionMatcher } from '@/core/options/OptionMatcher';
import {
  Badge,
  Button,
  ButtonVariant,
  ChoiceButtons,
  TextArea,
  TextInput,
  Tone,
} from '../../components/primitives';
import { fieldTitle, isWaiting, type ItemState } from './itemState';

const ENTER_KEY = 'Enter';
const MULTILINE_KINDS: ReadonlySet<FieldKind> = new Set([FieldKind.TextArea]);

export const revealOnPage = (tabId: number, item: FillPlanItem): void =>
  void callBackground('fill/reveal', { tabId, ref: item.ref }).catch(() => undefined);

export const ItemHeader = ({
  item,
  tabId,
  state,
}: {
  item: FillPlanItem;
  tabId: number;
  state?: ItemState;
}) => (
  <div className="flex flex-col gap-0.5">
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        title="Show this field on the page"
        aria-label={`${fieldTitle(item)}. Show on the page`}
        className="rounded-sm text-left text-sm font-medium hover:text-brand-700 hover:underline focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:outline-none"
        onClick={(event) => {
          event.preventDefault();
          revealOnPage(tabId, item);
        }}
      >
        {fieldTitle(item)}{' '}
        <span aria-hidden="true" className="text-xs text-slate-400">
          ⌖
        </span>
      </button>
      {item.field.required && <Badge tone={Tone.Warning}>required</Badge>}
      {state?.onPage && state.value && <Badge tone={Tone.Success}>✓ on page</Badge>}
      {isWaiting(state) && !state?.failure && <Badge>not on page yet</Badge>}
      {state && !state.accepted && <Badge tone={Tone.Info}>AI draft</Badge>}
    </div>
    {state?.failure && <p className="text-xs text-red-700">Couldn’t fill: {state.failure}</p>}
  </div>
);

export const ValueEditor = ({
  item,
  value,
  onChange,
  onCommit,
}: {
  item: FillPlanItem;
  value: string;
  onChange: (value: string) => void;
  onCommit: (value: string) => void;
}) => {
  const options = OptionMatcher.selectable(item.field.options);
  if (options.length > 0 && item.field.kind !== FieldKind.Combobox) {
    if (options.length <= CHOICE_BUTTONS_MAX_OPTIONS)
      return <ChoiceButtons label={fieldTitle(item)} value={value} options={options} onChange={onCommit} />;
    return (
      <select
        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        aria-label={fieldTitle(item)}
        value={value}
        onChange={(event) => onCommit(event.target.value)}
      >
        <option value="">Choose…</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    );
  }
  if (MULTILINE_KINDS.has(item.field.kind) || item.kind === PlanItemKind.OpenQuestion) {
    return (
      <TextArea
        aria-label={fieldTitle(item)}
        value={value}
        maxLength={item.field.maxLength}
        onChange={(event) => onChange(event.target.value)}
        onBlur={(event) => onCommit(event.target.value)}
      />
    );
  }
  return (
    <TextInput
      aria-label={fieldTitle(item)}
      value={value}
      maxLength={item.field.maxLength}
      onChange={(event) => onChange(event.target.value)}
      onBlur={(event) => onCommit(event.target.value)}
      onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === ENTER_KEY) event.currentTarget.blur();
      }}
    />
  );
};

/** The one action an item needs next, if any: put a waiting value on the page or accept a draft. */
export const PendingAction = ({
  state,
  busy,
  onFill,
  onAccept,
  onReveal,
}: {
  state?: ItemState;
  busy: boolean;
  onFill: () => void;
  onAccept: () => void;
  onReveal: () => void;
}) => {
  if (!state?.value || state.onPage) return null;
  if (!state.accepted)
    return (
      <Button busy={busy} onClick={onAccept}>
        Use this answer
      </Button>
    );
  if (!isWaiting(state)) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Button variant={ButtonVariant.Secondary} busy={busy} onClick={onFill}>
        {state.failure ? 'Try again' : 'Put on page'}
      </Button>
      {state.failure && (
        <Button variant={ButtonVariant.Ghost} onClick={onReveal}>
          Show on page
        </Button>
      )}
    </div>
  );
};

export const ProfileHint = ({ item, onUse }: { item: FillPlanItem; onUse: () => void }) => (
  <p className="text-xs text-slate-500">
    Your profile says “{item.value}”.{' '}
    <button type="button" className="font-medium text-brand-700 hover:underline" onClick={onUse}>
      Use that instead
    </button>
  </p>
);
