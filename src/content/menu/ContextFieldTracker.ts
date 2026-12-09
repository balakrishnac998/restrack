import { ensureFieldId } from '../dom/domUtils';
import type { FieldScanner } from '../scanner/FieldScanner';

const CONTROL_SELECTOR = 'input, select, textarea';

/** Remembers the field the user last right-clicked, so a context-menu action can target it. */
export class ContextFieldTracker {
  private target?: WeakRef<Element>;
  private readonly listening = new AbortController();

  constructor(private readonly scanner: FieldScanner) {}

  start(): void {
    document.addEventListener(
      'contextmenu',
      (event) => {
        const [origin] = event.composedPath();
        this.target = origin instanceof Element ? new WeakRef(origin) : undefined;
      },
      { capture: true, signal: this.listening.signal },
    );
  }

  stop(): void {
    this.listening.abort();
  }

  fieldId(): string | undefined {
    const control = this.target?.deref()?.closest(CONTROL_SELECTOR);
    if (!control || !this.scanner.handlerFor(control)) return undefined;
    return ensureFieldId(control);
  }
}
