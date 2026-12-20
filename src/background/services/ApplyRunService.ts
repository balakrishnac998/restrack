import {
  ApplyActivity,
  ApplyPauseReason,
  ApplyReviewKind,
  ApplyRunStatus,
  PlanItemKind,
} from '@/shared/constants/enums';
import { CHOICE_FIELD_KINDS } from '@/shared/constants/fields';
import {
  APPLY_MAX_STEPS,
  APPLY_STEP_POLL_MS,
  APPLY_STEP_SETTLE_MS,
  APPLY_STEP_WAIT_MS,
} from '@/shared/constants/limits';
import { DataTopic } from '@/shared/messaging/contracts';
import { toAppError } from '@/shared/errors';
import type { Logger } from '@/shared/logging/logger';
import type { ApplyPause, ApplyReviewItem, ApplyRun, StepPageState } from '@/shared/types/apply';
import type { FieldDescriptor, FillPlan, FillPlanItem, FrameOutcome } from '@/shared/types/fill';
import { delay } from '@/shared/utils/async';
import { SensitiveFieldGuard } from '@/core/classification/SensitiveFieldGuard';
import type { Broadcaster } from '../infra/Broadcaster';
import type { TabGateway } from '../infra/TabGateway';
import type { TabSessionStore } from '../infra/TabSessionStore';
import type { AnswerService } from './AnswerService';
import type { FillService } from './FillService';
import type { ProviderService } from './ProviderService';

const DRAFTABLE_KINDS: ReadonlySet<PlanItemKind> = new Set([
  PlanItemKind.OpenQuestion,
  PlanItemKind.ChoiceQuestion,
]);

const FINISHED_TOAST =
  'Restrack filled this application. Review it in the side panel, then press Submit yourself.';

enum StepResult {
  Advanced = 'advanced',
  Paused = 'paused',
  Done = 'done',
  Stopped = 'stopped',
}

type StepOutcome =
  | { readonly result: StepResult.Advanced | StepResult.Done | StepResult.Stopped }
  | { readonly result: StepResult.Paused; readonly pause: ApplyPause };

interface FrameStepState {
  readonly frameId: number;
  readonly state: StepPageState;
}

type RunPatch = Partial<ApplyRun> | ((run: ApplyRun) => Partial<ApplyRun>);

const labelOf = (field: FieldDescriptor): string => field.label || field.placeholder || field.name;
const refKey = (frameId: number, fieldId: string): string => `${frameId}:${fieldId}`;
const paused = (reason: ApplyPauseReason, fields?: readonly string[]): StepOutcome => ({
  result: StepResult.Paused,
  pause: fields ? { reason, fields } : { reason },
});

/**
 * Walks a multi-step application on one tab: fill what Restrack knows, draft the open questions,
 * press Next, repeat. It stops for sign-in pages, captchas and anything it can't fill, and it stops
 * for good once only Submit is left, because the user always submits. The loop is driven by code;
 * the model only drafts answers, and never for fields that ask about authorisation, pay or
 * demographics.
 *
 * Runs live in the service worker. If Chrome stops the worker mid-run, `active` is empty on the
 * next start, so a stored Running run is reported as interrupted and the user can continue it.
 */
export class ApplyRunService {
  private readonly active = new Set<number>();
  private readonly guard = new SensitiveFieldGuard();

  constructor(
    private readonly fill: FillService,
    private readonly answers: AnswerService,
    private readonly providers: ProviderService,
    private readonly tabs: TabGateway,
    private readonly runs: TabSessionStore<ApplyRun>,
    private readonly broadcaster: Broadcaster,
    private readonly logger: Logger,
  ) {}

  async get(tabId: number): Promise<ApplyRun | undefined> {
    const run = await this.runs.get(tabId);
    if (run?.status !== ApplyRunStatus.Running || this.active.has(tabId)) return run;
    this.logger.warn('Apply run was interrupted', { tabId, step: run.step });
    return this.save({
      ...run,
      status: ApplyRunStatus.Paused,
      activity: undefined,
      pause: { reason: ApplyPauseReason.Interrupted },
    });
  }

  async start(tabId: number): Promise<ApplyRun> {
    const current = await this.runs.get(tabId);
    if (current && this.active.has(tabId)) return current;
    const now = Date.now();
    const run = await this.save({
      tabId,
      status: ApplyRunStatus.Running,
      step: 1,
      startedAt: now,
      updatedAt: now,
      filled: 0,
      review: [],
    });
    this.launch(tabId);
    return run;
  }

  /** Picks a paused run back up, keeping its review list, once the user has dealt with the pause. */
  async resume(tabId: number): Promise<ApplyRun> {
    const run = await this.get(tabId);
    if (!run || run.status !== ApplyRunStatus.Paused) return this.start(tabId);
    this.logger.info('Apply run continued', { tabId, step: run.step, after: run.pause?.reason });
    const resumed = await this.save({ ...run, status: ApplyRunStatus.Running, pause: undefined });
    this.launch(tabId);
    return resumed;
  }

  async stop(tabId: number): Promise<ApplyRun | undefined> {
    const run = await this.runs.get(tabId);
    if (!run) return undefined;
    this.logger.info('Apply run stopped by the user', { tabId, step: run.step });
    return this.save({ ...run, status: ApplyRunStatus.Stopped, activity: undefined, pause: undefined });
  }

  forgetTab(tabId: number): Promise<void> {
    return this.runs.clear(tabId);
  }

  private launch(tabId: number): void {
    this.active.add(tabId);
    void this.loop(tabId)
      .catch(async (error: unknown) => {
        this.logger.error('Apply run failed', error, { tabId });
        await this.update(tabId, {
          status: ApplyRunStatus.Failed,
          activity: undefined,
          error: toAppError(error).message,
        });
      })
      .finally(() => this.active.delete(tabId));
  }

  private async loop(tabId: number): Promise<void> {
    this.logger.info('Apply run started', { tabId });
    for (let steps = 0; steps < APPLY_MAX_STEPS; steps += 1) {
      if (!(await this.isRunning(tabId))) return;
      const outcome = await this.runStep(tabId);
      switch (outcome.result) {
        case StepResult.Stopped:
          return;
        case StepResult.Paused:
          return this.pause(tabId, outcome.pause);
        case StepResult.Done:
          return this.finish(tabId);
        case StepResult.Advanced:
          await this.update(tabId, (run) => ({ step: run.step + 1 }));
      }
    }
    await this.pause(tabId, { reason: ApplyPauseReason.StepLimit });
  }

  private async runStep(tabId: number): Promise<StepOutcome> {
    const wall = this.wallIn(await this.frameStates(tabId));
    if (wall) return wall;

    await this.update(tabId, { activity: ApplyActivity.Filling });
    const { plan, outcomes } = await this.fill.autoFill(tabId);
    const reused = this.reusedAnswers(plan, outcomes);
    const drafted = await this.draftOpenQuestions(tabId, plan);
    const filled = outcomes.filter((outcome) => outcome.ok).length + drafted.length;
    await this.update(tabId, (run) => ({
      filled: run.filled + filled,
      review: [...run.review, ...[...reused, ...drafted].map((item) => ({ ...item, step: run.step }))],
    }));
    if (!(await this.isRunning(tabId))) return { result: StepResult.Stopped };

    const missing = await this.missingRequired(tabId);
    if (missing.length > 0) {
      this.logger.info('Apply run needs the user', { tabId, missing: missing.length });
      return paused(ApplyPauseReason.NeedsInput, missing);
    }
    await this.update(tabId, { activity: ApplyActivity.MovingOn });
    return this.moveOn(tabId, plan.items.length === 0);
  }

  private reusedAnswers(plan: FillPlan, outcomes: readonly FrameOutcome[]): Omit<ApplyReviewItem, 'step'>[] {
    const ok = new Set(outcomes.filter((outcome) => outcome.ok).map((o) => refKey(o.frameId, o.fieldId)));
    return plan.items
      .filter(
        (item) =>
          item.kind === PlanItemKind.KnownQuestion &&
          !CHOICE_FIELD_KINDS.has(item.field.kind) &&
          ok.has(refKey(item.ref.frameId, item.ref.fieldId)),
      )
      .map((item) => ({ label: labelOf(item.field), text: item.value, kind: ApplyReviewKind.Reused }));
  }

  private async draftOpenQuestions(tabId: number, plan: FillPlan): Promise<Omit<ApplyReviewItem, 'step'>[]> {
    const open = plan.items.filter((item) => DRAFTABLE_KINDS.has(item.kind) && !item.field.currentValue);
    const candidates = open.filter((item) => !this.guard.isSensitive(item.field, item.factKey));
    if (candidates.length < open.length)
      this.logger.info('Left sensitive questions for the user', {
        tabId,
        skipped: open.length - candidates.length,
      });
    if (candidates.length === 0) return [];
    if (!(await this.providers.hasActive())) {
      this.logger.info('No AI provider, so open questions are left for the user', { tabId });
      return [];
    }

    await this.update(tabId, { activity: ApplyActivity.Drafting });
    const drafts: Array<{ item: FillPlanItem; text: string }> = [];
    for (const item of candidates) {
      if (!(await this.isRunning(tabId))) break;
      try {
        const { text } = await this.answers.draft({ tabId, item, job: plan.job });
        if (text.trim()) drafts.push({ item, text });
      } catch (error) {
        this.logger.warn('Could not draft an answer', {
          tabId,
          kind: item.kind,
          code: toAppError(error).code,
        });
      }
    }
    if (drafts.length === 0) return [];

    const outcomes = await this.fill.apply(
      tabId,
      drafts.map(({ item, text }) => this.fill.instructionFor({ ...item, value: text })),
    );
    const ok = new Set(outcomes.filter((outcome) => outcome.ok).map((o) => refKey(o.frameId, o.fieldId)));
    const placed = drafts.filter(({ item }) => ok.has(refKey(item.ref.frameId, item.ref.fieldId)));
    this.logger.info('Apply run drafted answers', { tabId, drafted: drafts.length, placed: placed.length });
    return placed.map(({ item, text }) => ({
      label: labelOf(item.field),
      text,
      kind: ApplyReviewKind.Drafted,
    }));
  }

  private async missingRequired(tabId: number): Promise<string[]> {
    const fields = await this.tabs.scanFields(tabId);
    return fields.filter((field) => field.required && !field.currentValue).map(labelOf);
  }

  private async moveOn(tabId: number, emptyForm: boolean): Promise<StepOutcome> {
    const frames = await this.frameStates(tabId);
    const wall = this.wallIn(frames);
    if (wall) return wall;
    const withNext = frames.find((frame) => frame.state.next);
    if (withNext?.state.next) {
      const before = await this.signature(tabId, frames);
      this.logger.info('Apply run pressing Next', { tabId, frameId: withNext.frameId });
      await this.tabs.call(tabId, withNext.frameId, 'content/click-next', {
        buttonId: withNext.state.next.buttonId,
      });
      if (await this.waitForNewStep(tabId, before)) return { result: StepResult.Advanced };
      this.logger.info('The form did not move on after Next', { tabId });
      return paused(ApplyPauseReason.NoProgress);
    }
    if (frames.some((frame) => frame.state.hasSubmit)) return { result: StepResult.Done };
    this.logger.info('No Next or Submit button found', { tabId, emptyForm });
    return paused(emptyForm ? ApplyPauseReason.NoForm : ApplyPauseReason.NoNextButton);
  }

  private wallIn(frames: readonly FrameStepState[]): StepOutcome | undefined {
    if (frames.some((frame) => frame.state.signInRequired)) return paused(ApplyPauseReason.SignIn);
    if (frames.some((frame) => frame.state.captcha)) return paused(ApplyPauseReason.Captcha);
    return undefined;
  }

  private async frameStates(tabId: number): Promise<FrameStepState[]> {
    const frameIds = await this.tabs.framesWithContentScript(tabId);
    const states = await Promise.all(
      frameIds.map(async (frameId) => ({
        frameId,
        state: await this.tabs.call(tabId, frameId, 'content/step-state').catch((error: unknown) => {
          this.logger.debug('Frame step state unavailable', { tabId, frameId, error: String(error) });
          return undefined;
        }),
      })),
    );
    return states.flatMap(({ frameId, state }) => (state ? [{ frameId, state }] : []));
  }

  private async signature(tabId: number, frames?: readonly FrameStepState[]): Promise<string> {
    const current = frames ?? (await this.frameStates(tabId));
    const fields = current.map(({ frameId, state }) => `${frameId}:${state.signature}`).join(',');
    return `${(await this.tabs.url(tabId)) ?? ''}#${fields}`;
  }

  /** A new step shows different fields or a different URL; a page that only shows errors shows neither. */
  private async waitForNewStep(tabId: number, before: string): Promise<boolean> {
    const deadline = Date.now() + APPLY_STEP_WAIT_MS;
    while (Date.now() < deadline) {
      await delay(APPLY_STEP_POLL_MS);
      if ((await this.signature(tabId)) !== before) {
        await delay(APPLY_STEP_SETTLE_MS);
        return true;
      }
    }
    return false;
  }

  private async pause(tabId: number, pause: ApplyPause): Promise<void> {
    this.logger.info('Apply run paused', { tabId, reason: pause.reason });
    await this.update(tabId, { status: ApplyRunStatus.Paused, activity: undefined, pause });
  }

  private async finish(tabId: number): Promise<void> {
    const run = await this.update(tabId, { status: ApplyRunStatus.ReadyForReview, activity: undefined });
    this.logger.info('Apply run reached Submit', { tabId, steps: run?.step, review: run?.review.length });
    await this.tabs.toast(tabId, FINISHED_TOAST);
  }

  private async isRunning(tabId: number): Promise<boolean> {
    return (await this.runs.get(tabId))?.status === ApplyRunStatus.Running;
  }

  /** Changes made by the loop; once the user stops a run, the loop's late writes are dropped. */
  private async update(tabId: number, patch: RunPatch): Promise<ApplyRun | undefined> {
    const run = await this.runs.get(tabId);
    if (!run || run.status === ApplyRunStatus.Stopped) return run;
    const changes = typeof patch === 'function' ? patch(run) : patch;
    return this.save({ ...run, ...changes });
  }

  private async save(run: ApplyRun): Promise<ApplyRun> {
    const saved = { ...run, updatedAt: Date.now() };
    await this.runs.set(run.tabId, saved);
    this.broadcaster.notify(DataTopic.Apply);
    return saved;
  }
}
