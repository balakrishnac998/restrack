import type { Restorer } from '../handlers/FieldHandler';

/** Restorers for the most recent fill batch in this frame. Older batches are dropped. */
export class FillHistory {
  private batchId?: string;
  private restorers = new Map<string, Restorer>();

  record(batchId: string, fieldId: string, restorer: Restorer): void {
    if (this.batchId !== batchId) {
      this.batchId = batchId;
      this.restorers = new Map();
    }
    if (!this.restorers.has(fieldId)) this.restorers.set(fieldId, restorer);
  }

  take(batchId: string): ReadonlyMap<string, Restorer> {
    if (this.batchId !== batchId) return new Map();
    const taken = this.restorers;
    this.batchId = undefined;
    this.restorers = new Map();
    return taken;
  }
}
