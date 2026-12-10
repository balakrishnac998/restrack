import { useCallback, useEffect, useRef, useState } from 'react';
import { AppError, toAppError, userMessageFor } from '@/shared/errors';
import { callBackground } from '@/shared/messaging/client';
import {
  BROADCAST_DATA_CHANGED,
  BROADCAST_FIELD_EDITED,
  BROADCAST_FORM_CHANGED,
  type BackgroundContracts,
  type BackgroundMessageType,
  type DataChangedBroadcast,
  type DataTopic,
  type FieldEditedBroadcast,
  type FormChangedBroadcast,
} from '@/shared/messaging/contracts';

export const describeError = (error: unknown): string => {
  const appError = error instanceof AppError ? error : toAppError(error);
  const friendly = userMessageFor(appError.code, appError.message);
  return friendly === appError.message ? friendly : `${friendly} (${appError.message})`;
};

export interface Loaded<T> {
  readonly data: T | undefined;
  readonly error: string | undefined;
  readonly loading: boolean;
  readonly reload: () => void;
}

type NoPayload<K extends BackgroundMessageType> = BackgroundContracts[K]['request'] extends void ? K : never;

export const useBackground = <K extends BackgroundMessageType>(
  type: NoPayload<K>,
  topics: readonly DataTopic[],
): Loaded<BackgroundContracts[K]['response']> => {
  const [data, setData] = useState<BackgroundContracts[K]['response']>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(true);
  const topicsKey = topics.join(',');

  const reload = useCallback(() => {
    setLoading(true);
    (callBackground as (type: K) => Promise<BackgroundContracts[K]['response']>)(type)
      .then((result) => {
        setData(result);
        setError(undefined);
      })
      .catch((caught: unknown) => setError(describeError(caught)))
      .finally(() => setLoading(false));
  }, [type]);

  useEffect(reload, [reload]);
  useDataChanged(topicsKey ? (topicsKey.split(',') as DataTopic[]) : [], reload);
  return { data, error, loading, reload };
};

export const useDataChanged = (topics: readonly DataTopic[], onChange: () => void): void => {
  const callback = useRef(onChange);
  callback.current = onChange;
  const topicsKey = topics.join(',');
  useEffect(() => {
    const wanted = new Set(topicsKey.split(','));
    const listener = (message: unknown) => {
      const broadcast = message as DataChangedBroadcast;
      if (broadcast?.type === BROADCAST_DATA_CHANGED && wanted.has(broadcast.topic)) callback.current();
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, [topicsKey]);
};

export interface Action<A extends unknown[], R> {
  readonly run: (...args: A) => Promise<R | undefined>;
  readonly busy: boolean;
  readonly error: string | undefined;
  readonly clearError: () => void;
}

export const useAction = <A extends unknown[], R>(task: (...args: A) => Promise<R>): Action<A, R> => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const taskRef = useRef(task);
  taskRef.current = task;
  const run = useCallback(async (...args: A) => {
    setBusy(true);
    setError(undefined);
    try {
      return await taskRef.current(...args);
    } catch (caught) {
      setError(describeError(caught));
      return undefined;
    } finally {
      setBusy(false);
    }
  }, []);
  return { run, busy, error, clearError: () => setError(undefined) };
};

export const useActiveTabId = (): number | undefined => {
  const [tabId, setTabId] = useState<number>();
  useEffect(() => {
    let windowId: number | undefined;
    const onActivated = (info: chrome.tabs.OnActivatedInfo) => {
      if (info.windowId === windowId) setTabId(info.tabId);
    };
    void chrome.windows.getCurrent().then(async (window) => {
      windowId = window.id;
      const [tab] = await chrome.tabs.query({ active: true, windowId });
      setTabId(tab?.id);
    });
    chrome.tabs.onActivated.addListener(onActivated);
    return () => chrome.tabs.onActivated.removeListener(onActivated);
  }, []);
  return tabId;
};

export const useOpenTabsSeen = (activeTabId: number | undefined, limit: number): number[] => {
  const [seen, setSeen] = useState<number[]>([]);
  useEffect(() => {
    if (activeTabId === undefined) return;
    setSeen((current) => [activeTabId, ...current.filter((id) => id !== activeTabId)].slice(0, limit));
  }, [activeTabId, limit]);
  useEffect(() => {
    const onRemoved = (removedTabId: number) =>
      setSeen((current) => current.filter((id) => id !== removedTabId));
    chrome.tabs.onRemoved.addListener(onRemoved);
    return () => chrome.tabs.onRemoved.removeListener(onRemoved);
  }, []);
  return seen;
};

export const useTabUrl = (tabId: number): string | undefined => {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    void chrome.tabs
      .get(tabId)
      .then((tab) => setUrl(tab.url))
      .catch(() => setUrl(undefined));
    const onUpdated = (updatedTabId: number, change: chrome.tabs.OnUpdatedInfo) => {
      if (updatedTabId === tabId && change.url !== undefined) setUrl(change.url);
    };
    chrome.tabs.onUpdated.addListener(onUpdated);
    return () => chrome.tabs.onUpdated.removeListener(onUpdated);
  }, [tabId]);
  return url;
};

export const downloadText = (filename: string, content: string, mime: string): void => {
  const url = URL.createObjectURL(new Blob([content], { type: mime }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

export const formatDate = (timestamp: number | undefined): string =>
  timestamp
    ? new Date(timestamp).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    : '—';

type TabBroadcast = FormChangedBroadcast | FieldEditedBroadcast;

const useTabBroadcast = <B extends TabBroadcast>(
  type: B['type'],
  tabId: number,
  onMessage: (broadcast: B) => void,
): void => {
  const callback = useRef(onMessage);
  callback.current = onMessage;
  useEffect(() => {
    const listener = (message: unknown) => {
      const broadcast = message as B;
      if (broadcast?.type === type && broadcast.tabId === tabId) callback.current(broadcast);
    };
    chrome.runtime.onMessage.addListener(listener);
    return () => chrome.runtime.onMessage.removeListener(listener);
  }, [type, tabId]);
};

export const useFormChanged = (tabId: number, onChange: () => void): void =>
  useTabBroadcast<FormChangedBroadcast>(BROADCAST_FORM_CHANGED, tabId, () => onChange());

export const useFieldEdited = (tabId: number, onEdit: (edit: FieldEditedBroadcast) => void): void =>
  useTabBroadcast<FieldEditedBroadcast>(BROADCAST_FIELD_EDITED, tabId, onEdit);
