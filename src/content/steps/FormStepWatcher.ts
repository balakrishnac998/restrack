import { STEP_RESCAN_DEBOUNCE_MS } from '@/shared/constants/limits';
import type { Logger } from '@/shared/logging/logger';
import type { BackgroundLink } from '../runtime/BackgroundLink';
import type { FieldScanner } from '../scanner/FieldScanner';

const SIGNATURE_SEPARATOR = '|';

export class FormStepWatcher {
  private signature = '';
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly observer = new MutationObserver(() => this.schedule());

  constructor(
    private readonly scanner: FieldScanner,
    private readonly background: BackgroundLink,
    private readonly logger: Logger,
  ) {}

  start(): void {
    this.signature = this.currentSignature();
    this.observer.observe(document.body, { childList: true, subtree: true });
  }

  stop(): void {
    this.observer.disconnect();
    clearTimeout(this.timer);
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
    this.background
      .send('form/changed', { fields })
      .catch((error: unknown) => this.logger.warn('Could not report form change', { error: String(error) }));
  }

  private currentSignature(): string {
    return this.scanner
      .scan()
      .map(({ descriptor }) => descriptor.fieldId)
      .sort()
      .join(SIGNATURE_SEPARATOR);
  }
}
