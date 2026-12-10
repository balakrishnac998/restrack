import { FIELD_EDIT_DEBOUNCE_MS } from '@/shared/constants/limits';
import type { Logger } from '@/shared/logging/logger';
import type { BackgroundLink } from '../runtime/BackgroundLink';
import type { FieldScanner } from '../scanner/FieldScanner';

const EDIT_EVENTS = ['input', 'change'] as const;

export type UserEditCheck = (event: Event) => boolean;
const isTrustedEvent: UserEditCheck = (event) => event.isTrusted;

/**
 * Reports values the user types or picks on the page so the side panel can mirror them. Only trusted
 * events count, so Restrack's own fills never echo back. A rescan-and-diff finds the edited field,
 * which also covers radio groups whose clicked option isn't the element the scanner tagged.
 */
export class FieldEditWatcher {
  private readonly known = new Map<string, string>();
  private readonly controller = new AbortController();
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    private readonly scanner: FieldScanner,
    private readonly background: BackgroundLink,
    private readonly logger: Logger,
    private readonly isUserEdit: UserEditCheck = isTrustedEvent,
  ) {}

  start(): void {
    this.snapshot();
    for (const type of EDIT_EVENTS) {
      document.addEventListener(type, (event) => this.onEdit(event), {
        capture: true,
        signal: this.controller.signal,
      });
    }
  }

  stop(): void {
    this.controller.abort();
    clearTimeout(this.timer);
  }

  private onEdit(event: Event): void {
    if (!this.isUserEdit(event)) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.report(), FIELD_EDIT_DEBOUNCE_MS);
  }

  private report(): void {
    const changed = this.snapshot();
    if (changed.length === 0) return;
    this.logger.debug('User edited fields on the page', { fields: changed.length });
    for (const fieldId of changed) {
      this.background
        .send('form/field-edited', { fieldId, value: this.known.get(fieldId) ?? '' })
        .catch((error: unknown) =>
          this.logger.warn('Could not report a field edit', { error: String(error) }),
        );
    }
  }

  private snapshot(): string[] {
    const changed: string[] = [];
    for (const { descriptor } of this.scanner.scan()) {
      if ((this.known.get(descriptor.fieldId) ?? '') !== descriptor.currentValue)
        changed.push(descriptor.fieldId);
      this.known.set(descriptor.fieldId, descriptor.currentValue);
    }
    return changed;
  }
}
