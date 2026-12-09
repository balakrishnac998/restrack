import type { ZodType } from 'zod';
import type { Logger } from '@/shared/logging/logger';

export class ChromeStorageStore<T> {
  constructor(
    private readonly area: chrome.storage.StorageArea,
    private readonly key: string,
    private readonly schema: ZodType<T>,
    private readonly createDefault: () => T,
    private readonly logger: Logger,
  ) {}

  async read(): Promise<T> {
    const stored = (await this.area.get(this.key))[this.key];
    if (stored === undefined) return this.createDefault();
    const parsed = this.schema.safeParse(stored);
    if (parsed.success) return parsed.data;
    this.logger.warn('Stored value failed validation; using defaults', {
      key: this.key,
      issues: parsed.error.issues.length,
    });
    return this.createDefault();
  }

  async write(value: T): Promise<T> {
    const validated = this.schema.parse(value);
    await this.area.set({ [this.key]: validated });
    return validated;
  }

  async update(mutate: (current: T) => T): Promise<T> {
    return this.write(mutate(await this.read()));
  }
}
