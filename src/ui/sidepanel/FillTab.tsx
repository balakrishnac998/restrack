import { useEffect, useMemo, useState } from 'react';
import { AnswerSource, JobSource, PlanItemKind, PlanItemState } from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import { AppError, ErrorCode } from '@/shared/errors';
import { isUrlEnabled, siteEntryForUrl } from '@/core/sites/sitePattern';
import { ADDRESS_FACT_KEYS } from '@/shared/constants/facts';
import { DataTopic } from '@/shared/messaging/contracts';
import type { FillPlan, FillPlanItem } from '@/shared/types/fill';
import { MoneyFormatter } from '@/core/money/MoneyFormatter';
import { SkillMatcher } from '@/core/skills/SkillMatcher';
import {
  Banner,
  Button,
  ButtonVariant,
  Card,
  CopyButton,
  Empty,
  ErrorText,
  Tone,
} from '../components/primitives';
import { MissingAddressCard } from './MissingAddressCard';
import { SkillEditor, blankSkill } from '../components/skills';
import { QuickFactForm, countryName } from '../components/domain';
import { useAction, useBackground, useDataChanged, useFormChanged, useTabUrl } from '../lib/hooks';
import { differsFromProfile, fieldTitle, keyOf } from './fill/itemState';
import { ItemHeader, PendingAction, ProfileHint, ValueEditor, revealOnPage } from './fill/ItemViews';
import { QuestionItem } from './fill/QuestionItem';
import { useFillSession, type AutoFilled } from './fill/useFillSession';
import { ApplyRunCard } from './apply/ApplyRunCard';
import { useApplyRun } from './apply/useApplyRun';

const DETAIL_KINDS: ReadonlySet<PlanItemKind> = new Set([
  PlanItemKind.Fact,
  PlanItemKind.Resume,
  PlanItemKind.Skill,
]);

const isRequired = (item: FillPlanItem): boolean => item.field.required;
const isAddressGap = (item: FillPlanItem): boolean =>
  item.state === PlanItemState.NeedsInput && Boolean(item.factKey && ADDRESS_FACT_KEYS.has(item.factKey));

const FOCUS_RING = 'rounded-md ring-2 ring-brand-500 ring-offset-2';

interface FocusRequest {
  readonly key: string;
  readonly token: number;
}

const NOTICES = {
  notFound: 'Restrack didn’t find that field in this form. Open the step that shows it, then try again.',
  fromProfile: 'This field is filled from your profile, so there is nothing to draft.',
  newStep: 'New questions appeared on the page, so Restrack scanned again. Your answers are kept.',
  nothingRestored: 'Nothing to put back: those fields are no longer on the page.',
} as const;

export const FillTab = ({ tabId }: { tabId: number }) => {
  const session = useFillSession(tabId);
  const { plan, stateOf } = session;
  const [showOptional, setShowOptional] = useState(false);
  const [focus, setFocus] = useState<FocusRequest>();
  const [notice, setNotice] = useState<string>();
  const regions = useBackground('regions/list', [DataTopic.Profile]);
  const skills = useBackground('skills/list', [DataTopic.Profile]);
  const skillMatcher = new SkillMatcher(skills.data ?? []);
  const settings = useBackground('settings/get', [DataTopic.Settings]);
  const url = useTabUrl(tabId);
  const sites = settings.data?.sites;
  const siteToEnable = url && sites && !isUrlEnabled(sites, url) ? siteEntryForUrl(sites, url) : undefined;

  const scan = async () => {
    setNotice(undefined);
    setShowOptional(false);
    return session.scan.run();
  };

  const fieldRequest = useAction(async () => {
    const { ref } = await callBackground('fill/take-field-request', { tabId });
    if (!ref) return;
    const next = await scan();
    const item = next?.items.find(
      (candidate) => candidate.ref.frameId === ref.frameId && candidate.ref.fieldId === ref.fieldId,
    );
    if (!item) {
      setNotice(NOTICES.notFound);
      return;
    }
    if (DETAIL_KINDS.has(item.kind)) setNotice(NOTICES.fromProfile);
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

  const undo = async () => {
    const restored = await session.undo.run();
    if (restored === undefined) return;
    setNotice(restored.length > 0 ? `Put back: ${restored.join(', ')}.` : NOTICES.nothingRestored);
  };

  const enableSite = async () => {
    if (!siteToEnable) return;
    if (!(await chrome.permissions.request({ origins: [siteToEnable.pattern] })))
      throw new AppError(ErrorCode.PermissionDenied);
    await callBackground('sites/enable-tab', { tabId });
  };

  const enableAndScan = useAction(async () => {
    await enableSite();
    await scan();
  });

  const applyRun = useApplyRun(tabId, () => void scan());
  const startApplyRun = useAction(async () => {
    await enableSite();
    setNotice(undefined);
    await applyRun.start.run();
  });

  useFormChanged(tabId, () => {
    if (!plan || session.scan.busy || applyRun.running) return;
    void scan().then(() => setNotice(NOTICES.newStep));
  });

  const focusClass = (item: FillPlanItem): string => (focus?.key === keyOf(item) ? FOCUS_RING : '');

  const groups = useMemo(() => {
    const items = plan?.items ?? [];
    return {
      address: items.filter(isAddressGap),
      needsInput: items.filter((item) => item.state === PlanItemState.NeedsInput && !isAddressGap(item)),
      questions: items.filter(
        (item) => item.state !== PlanItemState.NeedsInput && !DETAIL_KINDS.has(item.kind),
      ),
      details: items.filter((item) => item.state === PlanItemState.Ready && DETAIL_KINDS.has(item.kind)),
    };
  }, [plan]);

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
  const optionalFilled = [...optional.needsInput, ...optional.questions].filter(
    (item) => stateOf(item)?.onPage,
  ).length;
  const requiredOpen = [
    ...required.needsInput,
    ...required.questions,
    ...groups.details.filter(isRequired),
    ...groups.address.filter(isRequired),
  ].filter((item) => !stateOf(item)?.onPage);

  const sectionTitle = (name: string, items: readonly FillPlanItem[]): string => {
    const open = items.filter((item) => !stateOf(item)?.onPage).length;
    return open > 0 ? `${name} (${open} left)` : `${name} (all done)`;
  };

  const editorFor = (item: FillPlanItem) => (
    <div className="flex items-start gap-1">
      <ValueEditor
        item={item}
        value={stateOf(item)?.value ?? ''}
        onChange={(value) => session.change(item, value, AnswerSource.Manual)}
        onCommit={(value) => session.commit(item, value, AnswerSource.Manual)}
      />
      <CopyButton text={stateOf(item)?.value ?? ''} />
    </div>
  );

  const pendingFor = (item: FillPlanItem) => (
    <PendingAction
      state={stateOf(item)}
      busy={session.isSyncing(item)}
      onFill={() => void session.sync.run([{ item, value: stateOf(item)?.value ?? '' }])}
      onAccept={() => session.accept(item)}
      onReveal={() => revealOnPage(tabId, item)}
    />
  );

  const saveForLater = (item: FillPlanItem) => {
    if (item.factKey && plan)
      return (
        <QuickFactForm
          factKey={item.factKey}
          geography={plan.job.geography}
          regions={regions.data ?? []}
          onSaved={() => void scan()}
        />
      );
    if (item.kind === PlanItemKind.Skill)
      return (
        <SkillEditor
          key={item.skillName}
          initial={skillMatcher.byName(item.skillName ?? '') ?? blankSkill(item.skillName)}
          saveLabel="Save to my skills"
          onSaved={() => void scan()}
        />
      );
    return undefined;
  };

  const renderNeedsInput = (item: FillPlanItem) => {
    const later = saveForLater(item);
    return (
      <div
        key={keyOf(item)}
        data-item-key={keyOf(item)}
        className={`flex flex-col gap-1.5 border-b border-slate-100 pb-3 last:border-0 ${focusClass(item)}`}
      >
        <ItemHeader item={item} tabId={tabId} state={stateOf(item)} />
        {item.note && !stateOf(item)?.onPage && <p className="text-xs text-amber-700">{item.note}</p>}
        {editorFor(item)}
        {pendingFor(item)}
        {later && (
          <details className="text-xs text-slate-600">
            <summary className="cursor-pointer select-none font-medium text-brand-700">
              Save to your {item.factKey ? 'profile' : 'skills'} so Restrack fills it next time
            </summary>
            <div className="mt-1.5">{later}</div>
          </details>
        )}
      </div>
    );
  };

  const renderQuestion = (item: FillPlanItem) =>
    plan && (
      <QuestionItem
        key={keyOf(item)}
        item={item}
        plan={plan}
        tabId={tabId}
        session={session}
        className={focusClass(item)}
        draftToken={focus?.key === keyOf(item) ? focus.token : undefined}
      />
    );

  const renderDetail = (item: FillPlanItem) => (
    <div key={keyOf(item)} data-item-key={keyOf(item)} className={`flex flex-col gap-1 ${focusClass(item)}`}>
      <ItemHeader item={item} tabId={tabId} state={stateOf(item)} />
      {item.kind === PlanItemKind.Resume ? (
        <p className="text-xs text-slate-500">Resume from persona “{item.value}”</p>
      ) : (
        editorFor(item)
      )}
      {differsFromProfile(item, stateOf(item)) && (
        <ProfileHint item={item} onUse={() => session.applyProfileValue(item)} />
      )}
      <div>{pendingFor(item)}</div>
    </div>
  );

  const failed = (plan?.items ?? []).filter((item) => stateOf(item)?.failure);
  const busyScanning = session.scan.busy || session.refresh.busy || enableAndScan.busy;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Button busy={busyScanning} onClick={() => void (siteToEnable ? enableAndScan.run() : scan())}>
          {plan ? 'Rescan page' : 'Scan this application'}
        </Button>
        <Button
          variant={ButtonVariant.Secondary}
          busy={startApplyRun.busy || applyRun.running}
          title="Fills every step and presses Next for you. It stops before Submit."
          onClick={() => void startApplyRun.run()}
        >
          Apply for me
        </Button>
        {session.waiting.length > 0 && (
          <Button
            variant={ButtonVariant.Secondary}
            busy={session.fillWaiting.busy}
            onClick={() => void session.fillWaiting.run()}
          >
            Put {session.waiting.length} answer(s) on the page
          </Button>
        )}
        {plan && (
          <Button
            variant={ButtonVariant.Ghost}
            busy={session.undo.busy}
            title="Put back the fields Restrack changed most recently"
            onClick={() => void undo()}
          >
            Undo last change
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
        error={
          enableAndScan.error ??
          session.scan.error ??
          session.refresh.error ??
          session.sync.error ??
          session.fillWaiting.error ??
          session.undo.error ??
          fieldRequest.error ??
          startApplyRun.error
        }
      />
      <ApplyRunCard session={applyRun} />
      {notice && <Banner tone={Tone.Info}>{notice}</Banner>}
      <div aria-live="polite">
        {failed.length > 0 && (
          <Banner tone={Tone.Warning}>
            Couldn’t fill {failed.map(fieldTitle).join(', ')}. Each one says why below.
          </Banner>
        )}
      </div>
      {!plan && !busyScanning && (
        <Empty>
          Open an application form and scan it. Restrack fills your profile details straight away, then lists
          what still needs you. What you change here updates the page, and what you type on the page shows up
          here.
        </Empty>
      )}
      {plan && <JobSummary plan={plan} />}
      {plan && plan.items.length === 0 && (
        <Empty>No fillable fields found. If the form is inside a popup, open it first and rescan.</Empty>
      )}
      {plan && plan.items.length > 0 && (
        <ProgressLine autoFilled={session.autoFilled} requiredOpen={requiredOpen.length} />
      )}

      {plan && groups.address.some(isRequired) && (
        <MissingAddressCard
          items={groups.address}
          countryCode={plan.job.geography.countryCode}
          onSaved={() => void scan()}
        />
      )}

      {required.needsInput.length > 0 && (
        <Card title={sectionTitle('Answer these', required.needsInput)}>
          <div className="flex flex-col gap-3">{required.needsInput.map(renderNeedsInput)}</div>
        </Card>
      )}

      {required.questions.length > 0 && (
        <Card title={sectionTitle('Saved and drafted answers', required.questions)}>
          <div className="flex flex-col gap-4">{required.questions.map(renderQuestion)}</div>
        </Card>
      )}

      {groups.details.length > 0 && (
        <Card title={`From your profile (${groups.details.length})`}>
          <div className="flex flex-col gap-3">{groups.details.map(renderDetail)}</div>
        </Card>
      )}

      {optionalCount > 0 && plan && (
        <Card
          title={
            optionalFilled > 0
              ? `Optional (${optionalCount}, ${optionalFilled} filled)`
              : `Optional (${optionalCount})`
          }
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
                  onSaved={() => void scan()}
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

const autoFilledText = ({ fromProfile, fromMemory }: AutoFilled): string => {
  const parts = [
    fromProfile > 0 ? `${fromProfile} from your profile` : '',
    fromMemory > 0 ? `${fromMemory} from past answers` : '',
  ].filter(Boolean);
  return parts.length > 0 ? `Filled ${parts.join(' and ')}. ` : '';
};

const ProgressLine = ({ autoFilled, requiredOpen }: { autoFilled: AutoFilled; requiredOpen: number }) => (
  <p className="text-sm text-slate-600">
    <span>{autoFilledText(autoFilled)}</span>
    {requiredOpen > 0 ? (
      <span className="font-medium text-amber-700">{requiredOpen} required left.</span>
    ) : (
      <span className="font-medium text-emerald-700">All required answers are on the page.</span>
    )}
  </p>
);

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
