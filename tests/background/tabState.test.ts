import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StorageKey } from '@/shared/constants/app';
import { Logger } from '@/shared/logging/logger';
import type { DuplicateHit } from '@/shared/types/fill';
import { TabSessionStore } from '@/background/infra/TabSessionStore';
import { BadgeService, type BadgeState } from '@/background/services/BadgeService';

const memoryArea = (): chrome.storage.StorageArea => {
  const data: Record<string, unknown> = {};
  return {
    get: async (key: string) => (key in data ? { [key]: data[key] } : {}),
    set: async (items: Record<string, unknown>) => {
      Object.assign(data, items);
    },
  } as unknown as chrome.storage.StorageArea;
};

const TAB = 7;
const OTHER_TAB = 8;
const DUPLICATE: DuplicateHit = {
  applicationId: 'a1',
  title: 'Backend Engineer',
  company: 'Acme',
  daysAgo: 12,
};

describe('TabSessionStore', () => {
  it('keeps one value per tab and hands it out once on take', async () => {
    const store = new TabSessionStore<string>(StorageKey.FillBatches, memoryArea());
    await store.set(TAB, 'first');
    await store.set(OTHER_TAB, 'other');

    expect(await store.take(TAB)).toBe('first');
    expect(await store.take(TAB)).toBeUndefined();
    expect(await store.get(OTHER_TAB)).toBe('other');
  });

  it('copies a value to another tab', async () => {
    const store = new TabSessionStore<string>(StorageKey.FillBatches, memoryArea());
    expect(await store.copy(TAB, OTHER_TAB)).toBe(false);
    await store.set(TAB, 'job');
    expect(await store.copy(TAB, OTHER_TAB)).toBe(true);
    expect(await store.get(OTHER_TAB)).toBe('job');
  });
});

describe('BadgeService', () => {
  const setBadgeText = vi.fn(async () => undefined);
  let badge: BadgeService;

  beforeEach(() => {
    setBadgeText.mockClear();
    vi.stubGlobal('chrome', {
      action: {
        setBadgeText,
        setBadgeBackgroundColor: vi.fn(async () => undefined),
        setTitle: vi.fn(async () => undefined),
      },
    });
    badge = new BadgeService(
      new TabSessionStore<BadgeState>(StorageKey.BadgeStates, memoryArea()),
      new Logger('test', []),
    );
  });

  afterEach(() => vi.unstubAllGlobals());

  const lastText = () => (setBadgeText.mock.calls.at(-1) as unknown as [{ text: string }])[0].text;

  it('shows the required count, and "!" over it when there is an earlier application', async () => {
    await badge.setRequiredLeft(TAB, 3);
    expect(lastText()).toBe('3');
    await badge.setDuplicates(TAB, [DUPLICATE]);
    expect(lastText()).toBe('!');
    await badge.setDuplicates(TAB, []);
    expect(lastText()).toBe('3');
  });

  it('clears everything on reset', async () => {
    await badge.setDuplicates(TAB, [DUPLICATE]);
    await badge.reset(TAB);
    expect(lastText()).toBe('');
    await badge.setRequiredLeft(TAB, 0);
    expect(lastText()).toBe('');
  });
});
