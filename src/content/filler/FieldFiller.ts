import type { FillInstruction, FillOutcome, FilePayload } from '@/shared/types/fill';
import type { Logger } from '@/shared/logging/logger';
import { findByFieldId } from '../dom/domUtils';
import type { FieldScanner } from '../scanner/FieldScanner';
import type { FillHistory } from './FillHistory';

const errorReason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

export class FieldFiller {
  constructor(
    private readonly scanner: FieldScanner,
    private readonly history: FillHistory,
    private readonly logger: Logger,
  ) {}

  async fillAll(
    batchId: string,
    instructions: ReadonlyArray<FillInstruction & { file?: FilePayload }>,
  ): Promise<FillOutcome[]> {
    const outcomes: FillOutcome[] = [];
    for (const instruction of instructions) outcomes.push(await this.fillOne(batchId, instruction));
    return outcomes;
  }

  async undo(batchId: string): Promise<FillOutcome[]> {
    const restorers = this.history.take(batchId);
    this.logger.info('Undoing fill', { batchId, fields: restorers.size });
    const outcomes: FillOutcome[] = [];
    for (const [fieldId, restore] of restorers) {
      try {
        await restore();
        outcomes.push({ fieldId, ok: true });
      } catch (error) {
        const reason = errorReason(error);
        this.logger.warn('Field restore failed', { fieldId, reason });
        outcomes.push({ fieldId, ok: false, reason });
      }
    }
    return outcomes;
  }

  private async fillOne(
    batchId: string,
    instruction: FillInstruction & { file?: FilePayload },
  ): Promise<FillOutcome> {
    const fieldId = instruction.ref.fieldId;
    const element = findByFieldId(fieldId);
    if (!element) return { fieldId, ok: false, reason: 'Field is no longer on the page' };
    const handler = this.scanner.handlerFor(element);
    if (!handler) return { fieldId, ok: false, reason: 'Unsupported field type' };
    this.history.record(batchId, fieldId, handler.capture(element));
    try {
      await handler.fill(element, instruction.value, instruction.file, instruction.fallbacks);
      return { fieldId, ok: true };
    } catch (error) {
      const reason = errorReason(error);
      this.logger.warn('Field fill failed', { fieldId, kind: handler.kind, reason });
      return { fieldId, ok: false, reason };
    }
  }
}
