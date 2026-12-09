import { STEP_RESCAN_DEBOUNCE_MS } from '@/shared/constants/limits';
import type { Logger } from '@/shared/logging/logger';
import { callBackground } from '@/shared/messaging/client';
import type { FieldScanner } from '../scanner/FieldScanner';

const SIGNATURE_SEPARATOR = '|';

export class FormStepWatcher {
  private signature = '';
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly scanner: FieldScanner,
    private readonly logger: Logger,
  ) {}

  start(): void {
    this.signature = this.currentSignature();
    new MutationObserver(() => this.schedule()).observe(document.body, { childList: true, subtree: true });
  }

  private schedule(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.check(), STEP_RESCAN_DEBOUNCE_MS);
  }

  private check(): void {
    const next = this.currentSignature();
    if (next === this.signature) return;
    const hadFields = this.signature !== '';
    this.signature = next;
    if (!hadFields && !next) return;
    const fields = next ? next.split(SIGNATURE_SEPARATOR).length : 0;
    this.logger.debug('Form fields changed', { fields });
    callBackground('form/changed', { fields }).catch((error: unknown) =>
      this.logger.warn('Could not report form change', { error: String(error) }),
    );
  }

  private currentSignature(): string {
    return this.scanner
      .scan()
      .map(({ descriptor }) => descriptor.fieldId)
      .sort()
      .join(SIGNATURE_SEPARATOR);
  }
}
