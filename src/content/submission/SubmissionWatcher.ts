import { FieldKind } from '@/shared/constants/enums';
import type { Logger } from '@/shared/logging/logger';
import { callBackground } from '@/shared/messaging/client';
import type { CapturedField } from '@/shared/types/fill';
import { normalizeText } from '@/shared/utils/text';
import { textOf } from '../dom/domUtils';
import type { FieldScanner } from '../scanner/FieldScanner';

const SUBMIT_TEXT = /\b(submit|send application|apply now|finish|complete application)\b/;
const NEXT_TEXT = /\b(next|continue|save and continue|review)\b/;
const BUTTON_SELECTOR =
  'button, [role="button"], input[type="submit"], input[type="button"], a[role="button"]';
const FINAL_CAPTURE_COOLDOWN_MS = 5_000;

enum CaptureKind {
  Step = 'step',
  Final = 'final',
}

export class SubmissionWatcher {
  private lastFinalAt = 0;

  constructor(
    private readonly scanner: FieldScanner,
    private readonly logger: Logger,
  ) {}

  start(): void {
    document.addEventListener('click', (event) => this.onClick(event), { capture: true });
    document.addEventListener('submit', () => this.capture(CaptureKind.Final), { capture: true });
  }

  private onClick(event: MouseEvent): void {
    const target = event.target instanceof Element ? event.target.closest(BUTTON_SELECTOR) : null;
    if (!target) return;
    const label = normalizeText(
      `${textOf(target)} ${target.getAttribute('aria-label') ?? ''} ${(target as HTMLInputElement).value ?? ''}`,
    );
    if (SUBMIT_TEXT.test(label)) this.capture(CaptureKind.Final);
    else if (NEXT_TEXT.test(label)) this.capture(CaptureKind.Step);
  }

  private capture(kind: CaptureKind): void {
    if (kind === CaptureKind.Final) {
      if (Date.now() - this.lastFinalAt < FINAL_CAPTURE_COOLDOWN_MS) return;
      this.lastFinalAt = Date.now();
    }
    const fields = this.collect();
    if (fields.length === 0) return;
    this.logger.info('Captured form values', { kind, fields: fields.length });
    callBackground('submission/record', {
      url: location.href,
      fields,
      isFinal: kind === CaptureKind.Final,
    }).catch((error: unknown) => this.logger.warn('Could not record submission', { error: String(error) }));
  }

  private collect(): CapturedField[] {
    return this.scanner
      .scan()
      .map(({ descriptor }) => descriptor)
      .filter((field) => field.label && field.currentValue && field.kind !== FieldKind.File)
      .map((field) => ({
        label: field.label,
        value: field.currentValue,
        kind: field.kind,
        options: field.options,
      }));
  }
}
