import type { StorageKey } from '@/shared/constants/app';

type StorageKeyName = (typeof StorageKey)[keyof typeof StorageKey];
type TabRecord<T> = Record<string, T>;

/** One value per tab in `storage.session`, so it survives service-worker restarts but not the browser. */
export class TabSessionStore<T> {
  constructor(
    private readonly key: StorageKeyName,
    private readonly area: chrome.storage.StorageArea = chrome.storage.session,
  ) {}

  async get(tabId: number): Promise<T | undefined> {
    return (await this.read())[tabId];
  }

  async set(tabId: number, value: T): Promise<void> {
    const record = await this.read();
    await this.write({ ...record, [tabId]: value });
  }

  async take(tabId: number): Promise<T | undefined> {
    const { [tabId]: taken, ...rest } = await this.read();
    if (taken !== undefined) await this.write(rest);
    return taken;
  }

  async copy(fromTabId: number, toTabId: number): Promise<boolean> {
    const record = await this.read();
    const value = record[fromTabId];
    if (value === undefined) return false;
    await this.write({ ...record, [toTabId]: value });
    return true;
  }

  async clear(tabId: number): Promise<void> {
    await this.take(tabId);
  }

  private async read(): Promise<TabRecord<T>> {
    const stored = await this.area.get(this.key);
    return (stored[this.key] as TabRecord<T> | undefined) ?? {};
  }

  private write(record: TabRecord<T>): Promise<void> {
    return this.area.set({ [this.key]: record });
  }
}
