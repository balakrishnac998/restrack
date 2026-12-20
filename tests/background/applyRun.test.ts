import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageKey } from '@/shared/constants/app';
import {
  ApplyPauseReason,
  ApplyReviewKind,
  ApplyRunStatus,
  FieldKind,
  JobSource,
  PlanItemKind,
  PlanItemState,
} from '@/shared/constants/enums';
import { Logger } from '@/shared/logging/logger';
import type { ApplyRun, StepPageState } from '@/shared/types/apply';
import type { FillPlan, FillPlanItem, FrameField } from '@/shared/types/fill';
import type { JobDetails } from '@/shared/types/domain';
import { TabSessionStore } from '@/background/infra/TabSessionStore';
import type { Broadcaster } from '@/background/infra/Broadcaster';
import type { TabGateway } from '@/background/infra/TabGateway';
import { ApplyRunService } from '@/background/services/ApplyRunService';
import type { AnswerService } from '@/background/services/AnswerService';
import type { FillService } from '@/background/services/FillService';
import type { ProviderService } from '@/background/services/ProviderService';
import { field } from '../fixtures';

vi.mock('@/shared/utils/async', () => ({
  delay: async (ms: number) => {
    vi.setSystemTime(Date.now() + ms);
  },
}));

const TAB = 3;
const FRAME = 0;
const JOB = { title: 'Engineer', company: 'Acme' } as JobDetails;
const DRAFT = 'I like how Acme ships small changes often.';

const memoryArea = (): chrome.storage.StorageArea => {
  const data: Record<string, unknown> = {};
  return {
    get: async (key: string) => (key in data ? { [key]: data[key] } : {}),
    set: async (items: Record<string, unknown>) => {
      Object.assign(data, items);
    },
  } as unknown as chrome.storage.StorageArea;
};

const openQuestion = (fieldId: string, label: string): FillPlanItem => ({
  ref: { frameId: FRAME, fieldId },
  field: field({ fieldId, label, kind: FieldKind.TextArea }),
  kind: PlanItemKind.OpenQuestion,
  state: PlanItemState.NeedsDraft,
  value: '',
});

const planOf = (items: FillPlanItem[]): FillPlan => ({
  tabId: TAB,
  job: JOB,
  jobSource: JobSource.Page,
  items,
  duplicates: [],
});

interface PageStep {
  readonly items: FillPlanItem[];
  readonly state: Omit<StepPageState, 'signature'>;
  readonly missing?: FrameField[];
}

const setup = (steps: PageStep[], { ai = true } = {}) => {
  let current = 0;
  const page = () => steps[Math.min(current, steps.length - 1)] as PageStep;
  const fill = {
    autoFill: vi.fn(async () => ({ plan: planOf(page().items), outcomes: [] })),
    apply: vi.fn(async (_tabId: number, instructions: { ref: { frameId: number; fieldId: string } }[]) =>
      instructions.map((instruction) => ({ ...instruction.ref, ok: true })),
    ),
    instructionFor: (item: FillPlanItem) => ({ ref: item.ref, value: item.value }),
  };
  const answers = { draft: vi.fn(async () => ({ text: DRAFT })) };
  const providers = { hasActive: async () => ai };
  const tabs = {
    framesWithContentScript: async () => [FRAME],
    url: async () => 'https://jobs.example.com/apply',
    scanFields: async () => page().missing ?? [],
    toast: vi.fn(async () => undefined),
    call: vi.fn(async (_tabId: number, _frameId: number, type: string) => {
      if (type === 'content/step-state') return { ...page().state, signature: `step-${current}` };
      if (type === 'content/click-next') current += 1;
      return undefined;
    }),
  };
  const runs = new TabSessionStore<ApplyRun>(StorageKey.ApplyRuns, memoryArea());
  const service = new ApplyRunService(
    fill as unknown as FillService,
    answers as unknown as AnswerService,
    providers as unknown as ProviderService,
    tabs as unknown as TabGateway,
    runs,
    { notify: () => undefined } as unknown as Broadcaster,
    new Logger('test', []),
  );
  const settled = () =>
    vi.waitFor(async () => {
      const run = await runs.get(TAB);
      expect(run?.status).not.toBe(ApplyRunStatus.Running);
      return run as ApplyRun;
    });
  return { service, fill, answers, tabs, runs, settled };
};

const NEXT = {
  next: { buttonId: 'b1', label: 'Next' },
  hasSubmit: false,
  signInRequired: false,
  captcha: false,
};
const SUBMIT = { hasSubmit: true, signInRequired: false, captcha: false };

describe('ApplyRunService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['Date'] });
  });
  afterEach(() => vi.useRealTimers());

  it('fills each step, presses Next and stops at Submit with drafts listed for review', async () => {
    const { service, answers, tabs, settled } = setup([
      {
        items: [openQuestion('why', 'Why Acme?'), openQuestion('visa', 'Do you require visa sponsorship?')],
        state: NEXT,
      },
      { items: [], state: SUBMIT },
    ]);

    await service.start(TAB);
    const run = await settled();

    expect(run.status).toBe(ApplyRunStatus.ReadyForReview);
    expect(run.step).toBe(2);
    expect(answers.draft).toHaveBeenCalledOnce();
    expect(run.review).toEqual([{ step: 1, label: 'Why Acme?', text: DRAFT, kind: ApplyReviewKind.Drafted }]);
    expect(tabs.call).toHaveBeenCalledWith(TAB, FRAME, 'content/click-next', { buttonId: 'b1' });
    expect(tabs.toast).toHaveBeenCalledOnce();
  });

  it('pauses on required fields it could not fill, naming them', async () => {
    const { service, tabs, settled } = setup([
      {
        items: [],
        state: NEXT,
        missing: [{ ...field({ label: 'Expected salary', required: true }), frameId: FRAME }],
      },
    ]);

    await service.start(TAB);
    const run = await settled();

    expect(run.status).toBe(ApplyRunStatus.Paused);
    expect(run.pause).toEqual({ reason: ApplyPauseReason.NeedsInput, fields: ['Expected salary'] });
    expect(tabs.call).not.toHaveBeenCalledWith(TAB, FRAME, 'content/click-next', expect.anything());
  });

  it('pauses for sign-in before filling anything', async () => {
    const { service, fill, settled } = setup([{ items: [], state: { ...NEXT, signInRequired: true } }]);

    await service.start(TAB);
    const run = await settled();

    expect(run.pause?.reason).toBe(ApplyPauseReason.SignIn);
    expect(fill.autoFill).not.toHaveBeenCalled();
  });

  it('pauses when Next does not move the form on', async () => {
    const { service, tabs, settled } = setup([{ items: [], state: NEXT }]);
    tabs.call.mockImplementation(async (_tabId: number, _frameId: number, type: string) =>
      type === 'content/step-state' ? { ...NEXT, signature: 'same' } : undefined,
    );

    await service.start(TAB);

    expect((await settled()).pause?.reason).toBe(ApplyPauseReason.NoProgress);
  });

  it('leaves open questions alone without an AI provider', async () => {
    const { service, answers, settled } = setup(
      [{ items: [openQuestion('why', 'Why Acme?')], state: SUBMIT }],
      { ai: false },
    );

    await service.start(TAB);

    expect((await settled()).status).toBe(ApplyRunStatus.ReadyForReview);
    expect(answers.draft).not.toHaveBeenCalled();
  });

  it('reports a run the worker lost as interrupted', async () => {
    const { service, runs } = setup([]);
    await runs.set(TAB, {
      tabId: TAB,
      status: ApplyRunStatus.Running,
      step: 2,
      startedAt: 0,
      updatedAt: 0,
      filled: 4,
      review: [],
    });

    const run = await service.get(TAB);

    expect(run?.status).toBe(ApplyRunStatus.Paused);
    expect(run?.pause?.reason).toBe(ApplyPauseReason.Interrupted);
    expect(run?.filled).toBe(4);
  });
});
