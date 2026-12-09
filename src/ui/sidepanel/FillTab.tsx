import { useEffect, useMemo, useState } from 'react';
import { AnswerSource, FieldKind, JobSource, PlanItemKind, PlanItemState } from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import { AppError, ErrorCode } from '@/shared/errors';
import { isUrlEnabled, siteEntryForUrl } from '@/core/sites/sitePattern';
import { ADDRESS_FACT_KEYS } from '@/shared/constants/facts';
import { DataTopic } from '@/shared/messaging/contracts';
import type { FillOutcome, FillPlan, FillPlanItem } from '@/shared/types/fill';
import { OptionMatcher } from '@/core/options/OptionMatcher';
import { MoneyFormatter } from '@/core/money/MoneyFormatter';
import { SkillMatcher } from '@/core/skills/SkillMatcher';
import {
  Badge,
  Banner,
  Button,
  ButtonVariant,
  Card,
  CopyButton,
  Empty,
  ErrorText,
  TextArea,
  TextInput,
  Tone,
} from '../components/primitives';
import { AiButton, useAiAvailable } from '../components/ai';
import { MissingAddressCard } from './MissingAddressCard';
import { SkillEditor, blankSkill } from '../components/skills';
import { QuickFactForm, countryName } from '../components/domain';
import { useAction, useBackground, useDataChanged, useFormChanged, useTabUrl } from '../lib/hooks';

const keyOf = (item: FillPlanItem): string => `${item.ref.frameId}:${item.ref.fieldId}`;

const DETAIL_KINDS: ReadonlySet<PlanItemKind> = new Set([
  PlanItemKind.Fact,
  PlanItemKind.Resume,
  PlanItemKind.Skill,
]);

const MULTILINE_KINDS: ReadonlySet<FieldKind> = new Set([FieldKind.TextArea]);

interface ItemState {
  readonly value: string;
  readonly include: boolean;
  readonly source: AnswerSource;
}

const initialState = (item: FillPlanItem): ItemState => ({
  value: item.value,
  include: item.state === PlanItemState.Ready && !item.field.currentValue,
  source: item.kind === PlanItemKind.KnownQuestion ? AnswerSource.Reused : AnswerSource.Fact,
});

const USER_ANSWER_SOURCES: ReadonlySet<AnswerSource> = new Set([
  AnswerSource.Manual,
  AnswerSource.AI,
  AnswerSource.AIEdited,
]);

const isUserAnswer = (state: ItemState): boolean =>
  USER_ANSWER_SOURCES.has(state.source) && Boolean(state.value);

const isRequired = (item: FillPlanItem): boolean => item.field.required;

const FOCUS_RING = 'rounded-md ring-2 ring-brand-500 ring-offset-2';

interface FocusRequest {
  readonly key: string;
  readonly token: number;
}

const FIELD_REQUEST_NOTICES = {
  notFound: 'Restrack didn’t find that field in this form. Open the step that shows it, then try again.',
  fromProfile: 'This field is filled from your profile, so there is nothing to draft.',
} as const;

export const FillTab = ({ tabId }: { tabId: number }) => {
  const [plan, setPlan] = useState<FillPlan>();
  const [states, setStates] = useState<Record<string, ItemState>>({});
  const [outcomes, setOutcomes] = useState<Record<string, FillOutcome>>({});
  const [showOptional, setShowOptional] = useState(false);
  const [newStep, setNewStep] = useState(false);
  const [focus, setFocus] = useState<FocusRequest>();
  const [notice, setNotice] = useState<string>();
  const regions = useBackground('regions/list', [DataTopic.Profile]);
  const skills = useBackground('skills/list', [DataTopic.Profile]);
  const skillMatcher = new SkillMatcher(skills.data ?? []);
  const settings = useBackground('settings/get', [DataTopic.Settings]);
  const url = useTabUrl(tabId);
  const sites = settings.data?.sites;
  const siteToEnable = url && sites && !isUrlEnabled(sites, url) ? siteEntryForUrl(sites, url) : undefined;

  const scan = useAction(async () => {
    const next = await callBackground('fill/plan', { tabId });
    setPlan(next);
    setStates((previous) =>
      Object.fromEntries(
        next.items.map((item) => {
          const kept = previous[keyOf(item)];
          return [keyOf(item), kept && isUserAnswer(kept) ? kept : initialState(item)];
        }),
      ),
    );
    setOutcomes({});
    setShowOptional(false);
    return next;
  });

  const fieldRequest = useAction(async () => {
    const { ref } = await callBackground('fill/take-field-request', { tabId });
    if (!ref) return;
    setNotice(undefined);
    const next = await scan.run();
    const item = next?.items.find(
      (candidate) => candidate.ref.frameId === ref.frameId && candidate.ref.fieldId === ref.fieldId,
    );
    if (!item) {
      setNotice(FIELD_REQUEST_NOTICES.notFound);
      return;
    }
    if (DETAIL_KINDS.has(item.kind)) setNotice(FIELD_REQUEST_NOTICES.fromProfile);
    if (!isRequired(item)) setShowOptional(true);
    setFocus({ key: keyOf(item), token: Date.now() });
  });
  const takeFieldRequest = fieldRequest.run;
  useEffect(() => void takeFieldRequest(), [takeFieldRequest]);
  useDataChanged([DataTopic.FieldRequest], () => void takeFieldRequest());

  useEffect(() => {
    if (!focus) return;
    document
      .querySelector(`[data-item-key="${CSS.escape(focus.key)}"]`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [focus]);

  const undo = useAction(async () => {
    const restored = await callBackground('fill/undo', { tabId });
    setOutcomes({});
    setNotice(`Restored ${restored.filter((outcome) => outcome.ok).length} field(s) to how they were.`);
    await scan.run();
  });

  const focusClass = (item: FillPlanItem): string => (focus?.key === keyOf(item) ? FOCUS_RING : '');

  const enableAndScan = useAction(async () => {
    if (!siteToEnable) return;
    if (!(await chrome.permissions.request({ origins: [siteToEnable.pattern] })))
      throw new AppError(ErrorCode.PermissionDenied);
    await callBackground('sites/enable-tab', { tabId });
    await scan.run();
  });

  useFormChanged(tabId, () => {
    if (!plan || scan.busy) return;
    setNewStep(true);
    void scan.run();
  });

  const update = (item: FillPlanItem, patch: Partial<ItemState>) =>
    setStates((current) => ({
      ...current,
      [keyOf(item)]: { ...(current[keyOf(item)] ?? initialState(item)), ...patch },
    }));

  const apply = useAction(async () => {
    if (!plan) return;
    const instructions = plan.items
      .filter((item) => states[keyOf(item)]?.include)
      .map((item) => ({
        ref: item.ref,
        value: states[keyOf(item)]?.value ?? '',
        ...(item.fileId ? { fileId: item.fileId } : {}),
        ...(item.fallbacks ? { fallbacks: item.fallbacks } : {}),
      }));
    const results = await callBackground('fill/apply', { tabId, instructions });
    setOutcomes(Object.fromEntries(results.map((outcome) => [outcome.fieldId, outcome])));
    setNotice(undefined);
  });

  const groups = useMemo(() => {
    const items = plan?.items ?? [];
    return {
      address: items.filter(
        (item) =>
          item.state === PlanItemState.NeedsInput && item.factKey && ADDRESS_FACT_KEYS.has(item.factKey),
      ),
      needsInput: items.filter(
        (item) =>
          item.state === PlanItemState.NeedsInput && !(item.factKey && ADDRESS_FACT_KEYS.has(item.factKey)),
      ),
      questions: items.filter(
        (item) => item.state !== PlanItemState.NeedsInput && !DETAIL_KINDS.has(item.kind),
      ),
      details: items.filter((item) => item.state === PlanItemState.Ready && DETAIL_KINDS.has(item.kind)),
    };
  }, [plan]);

  const includedCount = Object.values(states).filter((state) => state.include).length;
  const required = {
    needsInput: groups.needsInput.filter(isRequired),
    questions: groups.questions.filter(isRequired),
  };
  const optional = {
    needsInput: groups.needsInput.filter((item) => !isRequired(item)),
    questions: groups.questions.filter((item) => !isRequired(item)),
  };
  const optionalAddressCount = groups.address.some(isRequired) ? 0 : groups.address.length;
  const optionalCount = optional.needsInput.length + optional.questions.length + optionalAddressCount;

  const renderNeedsInput = (item: FillPlanItem) => (
    <div
      key={keyOf(item)}
      data-item-key={keyOf(item)}
      className={`border-b border-slate-100 pb-2 last:border-0 ${focusClass(item)}`}
    >
      <ItemHeader item={item} tabId={tabId} outcome={outcomes[item.ref.fieldId]} />
      {item.note && <p className="text-xs text-amber-700">{item.note}</p>}
      {item.factKey && plan && (
        <QuickFactForm
          factKey={item.factKey}
          geography={plan.job.geography}
          regions={regions.data ?? []}
          onSaved={() => void scan.run()}
        />
      )}
      {item.kind === PlanItemKind.Skill && (
        <SkillEditor
          key={item.skillName}
          initial={skillMatcher.byName(item.skillName ?? '') ?? blankSkill(item.skillName)}
          saveLabel="Save to my skills"
          onSaved={() => void scan.run()}
        />
      )}
      {!item.factKey && (
        <div className="flex items-start gap-1">
          <ValueEditor
            item={item}
            state={states[keyOf(item)]}
            onChange={(value) =>
              update(item, { value, include: Boolean(value), source: AnswerSource.Manual })
            }
          />
          <CopyButton text={states[keyOf(item)]?.value ?? item.value} />
        </div>
      )}
    </div>
  );

  const renderQuestion = (item: FillPlanItem) =>
    plan && (
      <QuestionItem
        key={keyOf(item)}
        item={item}
        plan={plan}
        tabId={tabId}
        state={states[keyOf(item)] ?? initialState(item)}
        outcome={outcomes[item.ref.fieldId]}
        onChange={(patch) => update(item, patch)}
        className={focusClass(item)}
        draftToken={focus?.key === keyOf(item) ? focus.token : undefined}
      />
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Button
          busy={scan.busy || enableAndScan.busy}
          onClick={() => {
            setNewStep(false);
            void (siteToEnable ? enableAndScan.run() : scan.run());
          }}
        >
          {plan ? 'Rescan page' : 'Scan this application'}
        </Button>
        {plan && (
          <Button
            variant={ButtonVariant.Secondary}
            busy={apply.busy}
            disabled={includedCount === 0}
            onClick={() => void apply.run()}
          >
            Fill {includedCount} selected
          </Button>
        )}
        {plan && (
          <Button
            variant={ButtonVariant.Ghost}
            busy={undo.busy}
            title="Put the fields changed by the last Fill back the way they were"
            onClick={() => void undo.run()}
          >
            Undo last fill
          </Button>
        )}
      </div>
      {siteToEnable && (
        <p className="text-xs text-slate-500">
          Restrack isn’t enabled on {siteToEnable.label} yet. Scanning asks Chrome for access and adds it to
          Settings → Sites, so it runs there on later visits.
        </p>
      )}
      <ErrorText
        error={enableAndScan.error ?? scan.error ?? apply.error ?? undo.error ?? fieldRequest.error}
      />
      {notice && <Banner tone={Tone.Info}>{notice}</Banner>}
      {!plan && !scan.busy && (
        <Empty>
          Open an application form, then scan it. Nothing is filled until you review and click Fill.
        </Empty>
      )}
      {plan && newStep && (
        <Banner tone={Tone.Info}>
          The form changed (new step or new questions), so it was scanned again. Your answers are kept.
        </Banner>
      )}
      {plan && <JobSummary plan={plan} />}
      {plan && plan.items.length === 0 && (
        <Empty>No fillable fields found. If the form is inside a popup, open it first and rescan.</Empty>
      )}

      {plan && groups.address.some(isRequired) && (
        <MissingAddressCard
          items={groups.address}
          countryCode={plan.job.geography.countryCode}
          onSaved={() => void scan.run()}
        />
      )}

      {required.needsInput.length > 0 && (
        <Card title={`Needs your input (${required.needsInput.length})`}>
          <div className="flex flex-col gap-3">{required.needsInput.map(renderNeedsInput)}</div>
        </Card>
      )}

      {required.questions.length > 0 && (
        <Card title={`Questions (${required.questions.length})`}>
          <div className="flex flex-col gap-4">{required.questions.map(renderQuestion)}</div>
        </Card>
      )}

      {groups.details.length > 0 && (
        <Card title={`Profile details (${groups.details.length})`}>
          <div className="flex flex-col gap-2">
            {groups.details.map((item) => (
              <div
                key={keyOf(item)}
                data-item-key={keyOf(item)}
                className={`flex flex-col gap-1 ${focusClass(item)}`}
              >
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={states[keyOf(item)]?.include ?? false}
                    onChange={(event) => update(item, { include: event.target.checked })}
                  />
                  <ItemHeader item={item} tabId={tabId} outcome={outcomes[item.ref.fieldId]} />
                </label>
                {item.kind === PlanItemKind.Resume ? (
                  <p className="pl-6 text-xs text-slate-500">Attach resume from persona “{item.value}”</p>
                ) : (
                  <div className="flex items-start gap-1 pl-6">
                    <ValueEditor
                      item={item}
                      state={states[keyOf(item)]}
                      onChange={(value) => update(item, { value, source: AnswerSource.Manual })}
                    />
                    <CopyButton text={states[keyOf(item)]?.value ?? item.value} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </Card>
      )}
      {optionalCount > 0 && plan && (
        <Card
          title={`Optional (${optionalCount})`}
          actions={
            <Button variant={ButtonVariant.Ghost} onClick={() => setShowOptional(!showOptional)}>
              {showOptional ? 'Hide' : 'Show'}
            </Button>
          }
        >
          {showOptional ? (
            <div className="flex flex-col gap-3">
              {groups.address.length > 0 && !groups.address.some(isRequired) && (
                <MissingAddressCard
                  items={groups.address}
                  countryCode={plan.job.geography.countryCode}
                  onSaved={() => void scan.run()}
                />
              )}
              {optional.needsInput.map(renderNeedsInput)}
              {optional.questions.map(renderQuestion)}
            </div>
          ) : (
            <p className="text-xs text-slate-500">
              The form doesn’t require these. Answer them if you want to.
            </p>
          )}
        </Card>
      )}
    </div>
  );
};

const JobSummary = ({ plan }: { plan: FillPlan }) => (
  <div className="flex flex-col gap-2">
    <div className="rounded-md bg-white p-3 text-sm shadow-sm">
      <div className="font-semibold">{plan.job.title || 'Untitled role'}</div>
      <div className="text-slate-600">
        {plan.job.company || 'Unknown company'} · {countryName(plan.job.geography.countryCode)} ·{' '}
        {plan.job.geography.workMode}
      </div>
      {plan.job.postedSalary && (
        <div className="text-xs text-slate-500">Posted: {MoneyFormatter.describe(plan.job.postedSalary)}</div>
      )}
      {plan.jobSource !== JobSource.Page && (
        <div className="mt-1 text-xs text-brand-700">
          Job description from {plan.job.sourceSite}. Change it in the Job tab.
        </div>
      )}
    </div>
    {plan.duplicates.length > 0 && (
      <Banner tone={Tone.Warning}>
        You applied to {plan.duplicates[0]?.company} {plan.duplicates[0]?.daysAgo} days ago (
        {plan.duplicates[0]?.title || 'another role'})
        {plan.duplicates.length > 1 ? ` and ${plan.duplicates.length - 1} more time(s)` : ''}.
      </Banner>
    )}
  </div>
);

const ItemHeader = ({
  item,
  tabId,
  outcome,
}: {
  item: FillPlanItem;
  tabId: number;
  outcome?: FillOutcome;
}) => (
  <div className="flex flex-wrap items-center gap-1.5">
    <button
      type="button"
      title="Show this field on the page"
      className="text-left text-sm font-medium hover:text-brand-700 hover:underline"
      onClick={(event) => {
        event.preventDefault();
        void callBackground('fill/reveal', { tabId, ref: item.ref }).catch(() => undefined);
      }}
    >
      {item.field.label || item.field.placeholder || item.field.name || 'Unlabelled field'}
    </button>
    {item.field.required && <Badge tone={Tone.Warning}>required</Badge>}
    {item.field.currentValue && <Badge>already filled</Badge>}
    {outcome && (
      <Badge tone={outcome.ok ? Tone.Success : Tone.Danger}>
        {outcome.ok ? 'filled' : (outcome.reason ?? 'failed')}
      </Badge>
    )}
  </div>
);

const ValueEditor = ({
  item,
  state,
  onChange,
}: {
  item: FillPlanItem;
  state?: ItemState;
  onChange: (value: string) => void;
}) => {
  const value = state?.value ?? item.value;
  const options = OptionMatcher.selectable(item.field.options);
  if (options.length > 0 && item.field.kind !== FieldKind.Combobox) {
    return (
      <select
        className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm"
        value={value}
        onChange={(event) => onChange(event.target.value)}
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
        value={value}
        maxLength={item.field.maxLength}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  return (
    <TextInput
      value={value}
      maxLength={item.field.maxLength}
      onChange={(event) => onChange(event.target.value)}
    />
  );
};

const QuestionItem = ({
  item,
  plan,
  tabId,
  state,
  outcome,
  onChange,
  className,
  draftToken,
}: {
  item: FillPlanItem;
  plan: FillPlan;
  tabId: number;
  state: ItemState;
  outcome?: FillOutcome;
  onChange: (patch: Partial<ItemState>) => void;
  className?: string;
  draftToken?: number;
}) => {
  const [instruction, setInstruction] = useState('');
  const [prompt, setPrompt] = useState<string>();
  const [remembered, setRemembered] = useState(false);
  const request = { tabId, item, job: plan.job, ...(instruction ? { instruction } : {}) };

  const draft = useAction(async () => {
    const { text } = await callBackground('fill/draft', request);
    onChange({ value: text, include: true, source: AnswerSource.AI });
  });
  const preview = useAction(async () =>
    setPrompt((await callBackground('fill/preview-prompt', request)).prompt),
  );
  const remember = useAction(async () => {
    await callBackground('memory/remember', {
      field: item.field,
      text: state.value,
      source: state.source,
      job: plan.job,
    });
    setRemembered(true);
  });

  const runDraft = draft.run;
  const aiAvailable = useAiAvailable();
  const needsDraft = aiAvailable && item.kind === PlanItemKind.OpenQuestion && !state.value;
  useEffect(() => {
    if (draftToken !== undefined && needsDraft) void runDraft();
    // Only a new right-click request starts a draft; later edits to the answer must not.
  }, [draftToken, runDraft]);

  return (
    <div
      data-item-key={keyOf(item)}
      className={`flex flex-col gap-1.5 border-b border-slate-100 pb-3 last:border-0 ${className ?? ''}`}
    >
      <label className="flex items-start gap-2">
        <input
          type="checkbox"
          className="mt-1"
          checked={state.include}
          onChange={(event) => onChange({ include: event.target.checked })}
        />
        <ItemHeader item={item} tabId={tabId} outcome={outcome} />
      </label>
      {item.kind === PlanItemKind.KnownQuestion && (
        <p className="text-xs text-slate-500">From your answer memory. {item.note}</p>
      )}
      <ValueEditor
        item={item}
        state={state}
        onChange={(value) =>
          onChange({
            value,
            include: Boolean(value),
            source: state.source === AnswerSource.AI ? AnswerSource.AIEdited : AnswerSource.Manual,
          })
        }
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <TextInput
          className="max-w-56 flex-1"
          placeholder="Guidance (optional)"
          value={instruction}
          onChange={(event) => setInstruction(event.target.value)}
        />
        <AiButton variant={ButtonVariant.Secondary} busy={draft.busy} onClick={() => void draft.run()}>
          {state.value ? 'Redraft' : 'Draft with AI'}
        </AiButton>
        <Button
          variant={ButtonVariant.Ghost}
          busy={preview.busy}
          onClick={() => (prompt ? setPrompt(undefined) : void preview.run())}
        >
          {prompt ? 'Hide prompt' : 'What is sent?'}
        </Button>
        <Button
          variant={ButtonVariant.Ghost}
          busy={remember.busy}
          disabled={!state.value || remembered}
          onClick={() => void remember.run()}
        >
          {remembered ? 'Remembered' : 'Remember answer'}
        </Button>
        <CopyButton text={state.value} />
      </div>
      {prompt && (
        <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded bg-slate-900 p-2 text-xs text-slate-100">
          {prompt}
        </pre>
      )}
      <ErrorText error={draft.error ?? preview.error ?? remember.error} />
    </div>
  );
};
