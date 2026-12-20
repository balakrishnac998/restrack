import type { FieldDescriptor } from '@/shared/types/fill';
import { ensureFieldId, isVisible, queryAllDeep } from '../dom/domUtils';
import type { FieldHandler } from '../handlers/FieldHandler';
import { LabelResolver } from './LabelResolver';

const CONTROL_SELECTOR = 'input, select, textarea';
const EXCLUDED_INPUT_TYPES = new Set([
  'hidden',
  'password',
  'submit',
  'button',
  'reset',
  'image',
  'range',
  'color',
]);

export const FIELD_SIGNATURE_SEPARATOR = '|';

export interface ScannedField {
  readonly element: HTMLElement;
  readonly handler: FieldHandler;
  readonly descriptor: FieldDescriptor;
}

export class FieldScanner {
  private readonly labels = new LabelResolver();

  constructor(private readonly handlers: readonly FieldHandler[]) {}

  /** The ids of the visible fields, which change whenever a form moves to another step. */
  signature(): string {
    return this.scan()
      .map(({ descriptor }) => descriptor.fieldId)
      .sort()
      .join(FIELD_SIGNATURE_SEPARATOR);
  }

  scan(): ScannedField[] {
    const seenGroups = new Set<string>();
    const fields: ScannedField[] = [];
    for (const element of queryAllDeep<HTMLElement>(CONTROL_SELECTOR)) {
      if (!this.isCandidate(element)) continue;
      const handler = this.handlers.find((candidate) => candidate.matches(element));
      if (!handler) continue;
      const groupKey = handler.groupKey?.(element);
      if (groupKey) {
        if (seenGroups.has(groupKey)) continue;
        seenGroups.add(groupKey);
      }
      fields.push({ element, handler, descriptor: this.describe(element, handler) });
    }
    return fields;
  }

  handlerFor(element: Element): FieldHandler | undefined {
    return this.handlers.find((candidate) => candidate.matches(element));
  }

  private isCandidate(element: HTMLElement): boolean {
    if (element instanceof HTMLInputElement && EXCLUDED_INPUT_TYPES.has(element.type)) return false;
    if ((element as HTMLInputElement).disabled || element.getAttribute('aria-disabled') === 'true')
      return false;
    if (this.isReadOnlyText(element)) return false;
    if (element instanceof HTMLInputElement && element.type === 'file') return true;
    return isVisible(element);
  }

  private isReadOnlyText(element: HTMLElement): boolean {
    const readOnly =
      (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) && element.readOnly;
    return readOnly && element.getAttribute('role') !== 'combobox' && !element.hasAttribute('aria-haspopup');
  }

  private describe(element: HTMLElement, handler: FieldHandler): FieldDescriptor {
    const container = handler.groupContainer?.(element);
    const traits = handler.traits(element);
    const label = this.labels.resolve(element, container);
    return {
      fieldId: ensureFieldId(element),
      label: label.text,
      name: element.getAttribute('name') ?? '',
      htmlId: element.id,
      autocomplete: element.getAttribute('autocomplete') ?? '',
      placeholder: element.getAttribute('placeholder') ?? '',
      required:
        label.markedRequired ||
        (element as HTMLInputElement).required ||
        element.getAttribute('aria-required') === 'true',
      ...traits,
    };
  }
}
