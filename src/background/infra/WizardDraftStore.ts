import { StorageKey } from '@/shared/constants/app';
import type { CapturedField } from '@/shared/types/fill';

interface WizardDraft {
  readonly origin: string;
  readonly fields: readonly CapturedField[];
}

type DraftRecord = Record<string, WizardDraft>;

export class WizardDraftStore {
  constructor(private readonly area: chrome.storage.StorageArea = chrome.storage.session) {}

  async append(tabId: number, origin: string, fields: readonly CapturedField[]): Promise<void> {
    const record = await this.read();
    const existing = record[tabId];
    const previous = existing && existing.origin === origin ? existing.fields : [];
    record[tabId] = { origin, fields: mergeFields(previous, fields) };
    await this.area.set({ [StorageKey.WizardDrafts]: record });
  }

  async take(tabId: number, origin: string): Promise<CapturedField[]> {
    const record = await this.read();
    const draft = record[tabId];
    delete record[tabId];
    await this.area.set({ [StorageKey.WizardDrafts]: record });
    return draft && draft.origin === origin ? [...draft.fields] : [];
  }

  private async read(): Promise<DraftRecord> {
    return (
      ((await this.area.get(StorageKey.WizardDrafts))[StorageKey.WizardDrafts] as DraftRecord | undefined) ??
      {}
    );
  }
}

export const mergeFields = (
  earlier: readonly CapturedField[],
  later: readonly CapturedField[],
): CapturedField[] => {
  const byLabel = new Map<string, CapturedField>();
  for (const field of [...earlier, ...later]) if (field.label.trim()) byLabel.set(field.label, field);
  return [...byLabel.values()];
};
