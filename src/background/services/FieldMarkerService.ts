import type { Logger } from '@/shared/logging/logger';
import type { FieldRef, FrameField } from '@/shared/types/fill';
import type { TabGateway } from '../infra/TabGateway';
import type { BadgeService } from './BadgeService';

export interface MarkChanges {
  readonly filled?: readonly FieldRef[];
  readonly cleared?: readonly FieldRef[];
}

const idsInFrame = (refs: readonly FieldRef[] | undefined, frameId: number): string[] =>
  (refs ?? []).filter((ref) => ref.frameId === frameId).map((ref) => ref.fieldId);

/** Keeps the on-page field outlines and the required-fields badge in step with the form. */
export class FieldMarkerService {
  constructor(
    private readonly tabs: TabGateway,
    private readonly badge: BadgeService,
    private readonly logger: Logger,
  ) {}

  async refresh(tabId: number, changes: MarkChanges = {}, scanned?: readonly FrameField[]): Promise<void> {
    const fields = scanned ?? (await this.tabs.scanFields(tabId));
    const attention = fields.filter((field) => field.required && !field.currentValue);
    const frames = new Set([
      ...fields.map((field) => field.frameId),
      ...(changes.filled ?? []).map((ref) => ref.frameId),
      ...(changes.cleared ?? []).map((ref) => ref.frameId),
    ]);
    this.logger.info('Refreshing field marks', {
      tabId,
      attention: attention.length,
      filled: changes.filled?.length ?? 0,
      cleared: changes.cleared?.length ?? 0,
    });
    await Promise.all(
      [...frames].map((frameId) =>
        this.tabs
          .call(tabId, frameId, 'content/mark', {
            filled: idsInFrame(changes.filled, frameId),
            attention: idsInFrame(attention, frameId),
            cleared: idsInFrame(changes.cleared, frameId),
          })
          .catch((error: unknown) =>
            this.logger.warn('Could not mark fields in frame', { tabId, frameId, error: String(error) }),
          ),
      ),
    );
    await this.badge.setRequiredLeft(tabId, attention.length);
  }

  async reveal(tabId: number, ref: FieldRef): Promise<void> {
    this.logger.debug('Revealing field', { tabId, frameId: ref.frameId });
    await this.tabs.call(tabId, ref.frameId, 'content/reveal', { fieldId: ref.fieldId });
  }
}
