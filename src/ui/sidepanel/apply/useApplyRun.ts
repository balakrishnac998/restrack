import { useCallback, useEffect, useRef, useState } from 'react';
import { ApplyRunStatus } from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import type { ApplyRun } from '@/shared/types/apply';
import { useAction, useDataChanged } from '../../lib/hooks';

const APPLY_TOPICS = [DataTopic.Apply] as const;

/** The apply run on this tab, kept current by `DataTopic.Apply`, plus the actions that drive it. */
export const useApplyRun = (tabId: number, onSettled: () => void) => {
  const [run, setRun] = useState<ApplyRun>();
  const settled = useRef(onSettled);
  settled.current = onSettled;
  const lastStatus = useRef<ApplyRunStatus | undefined>(undefined);

  const reload = useCallback(() => {
    void callBackground('apply/get', { tabId })
      .then(setRun)
      .catch(() => setRun(undefined));
  }, [tabId]);
  useEffect(reload, [reload]);
  useDataChanged(APPLY_TOPICS, reload);

  /** Rescan whenever a run stops working, including one found paused when the panel opens. */
  useEffect(() => {
    const status = run?.status;
    if (status && status !== ApplyRunStatus.Running && status !== lastStatus.current) settled.current();
    lastStatus.current = status;
  }, [run?.status]);

  const start = useAction(async () => setRun(await callBackground('apply/start', { tabId })));
  const resume = useAction(async () => setRun(await callBackground('apply/continue', { tabId })));
  const stop = useAction(async () => setRun(await callBackground('apply/stop', { tabId })));

  return { run, running: run?.status === ApplyRunStatus.Running, start, resume, stop };
};

export type ApplyRunSession = ReturnType<typeof useApplyRun>;
