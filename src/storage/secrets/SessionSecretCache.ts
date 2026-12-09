import { StorageKey } from '@/shared/constants/app';
import { SECRET_CACHE_TTL_MS } from '@/shared/constants/limits';

interface CachedSecret {
  readonly value: string;
  readonly expiresAt: number;
}

type CacheRecord = Record<string, CachedSecret>;

export class SessionSecretCache {
  constructor(
    private readonly area: chrome.storage.StorageArea = chrome.storage.session,
    private readonly ttlMs = SECRET_CACHE_TTL_MS,
  ) {}

  async get(account: string): Promise<string | undefined> {
    const record = await this.read();
    const entry = record[account];
    if (!entry) return undefined;
    if (entry.expiresAt > Date.now()) return entry.value;
    await this.remove(account);
    return undefined;
  }

  async put(account: string, value: string): Promise<void> {
    const record = await this.read();
    record[account] = { value, expiresAt: Date.now() + this.ttlMs };
    await this.area.set({ [StorageKey.SessionSecrets]: record });
  }

  async remove(account: string): Promise<void> {
    const record = await this.read();
    delete record[account];
    await this.area.set({ [StorageKey.SessionSecrets]: record });
  }

  async clear(): Promise<void> {
    await this.area.remove(StorageKey.SessionSecrets);
  }

  private async read(): Promise<CacheRecord> {
    return (
      ((await this.area.get(StorageKey.SessionSecrets))[StorageKey.SessionSecrets] as
        CacheRecord | undefined) ?? {}
    );
  }
}
