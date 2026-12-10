import { FIELD_MARK_ATTRIBUTE } from '@/shared/constants/app';
import { FieldMark } from '@/shared/constants/enums';
import { FIELD_REVEAL_FLASH_MS } from '@/shared/constants/limits';
import type { FieldMarks } from '@/shared/types/fill';
import { findByFieldId, isVisible } from '../dom/domUtils';
import type { FieldScanner } from '../scanner/FieldScanner';

const OUTLINE = 'outline';
const OUTLINE_OFFSET = 'outline-offset';
const IMPORTANT = 'important';
const MARK_OFFSET = '2px';
const MAX_ANCESTOR_STEPS = 3;
const EDIT_EVENTS = ['input', 'change'] as const;

const OUTLINE_BY_MARK: Readonly<Record<FieldMark, string>> = {
  [FieldMark.Filled]: '2px solid #16a34a',
  [FieldMark.Attention]: '2px dashed #f59e0b',
};
const REVEAL_OUTLINE = '3px solid #4f46e5';

interface SavedStyle {
  readonly outline: string;
  readonly outlinePriority: string;
  readonly offset: string;
  readonly offsetPriority: string;
}

interface MarkedField {
  readonly target: HTMLElement;
  readonly saved: SavedStyle;
  readonly onEdit: (event: Event) => void;
  mark: FieldMark;
}

/** Outlines fields on the page: green once filled, amber while a required field is empty or failed. */
export class FieldMarker {
  private readonly marked = new Map<string, MarkedField>();

  constructor(private readonly scanner: FieldScanner) {}

  apply(marks: FieldMarks): void {
    const attention = new Set(marks.attention);
    for (const fieldId of marks.cleared) this.unmark(fieldId);
    for (const [fieldId, field] of this.marked) {
      if (field.mark === FieldMark.Attention && !attention.has(fieldId)) this.unmark(fieldId);
    }
    for (const fieldId of marks.attention) this.mark(fieldId, FieldMark.Attention);
    for (const fieldId of marks.filled) this.mark(fieldId, FieldMark.Filled);
  }

  clear(): void {
    for (const fieldId of [...this.marked.keys()]) this.unmark(fieldId);
  }

  reveal(fieldId: string): void {
    const element = findByFieldId(fieldId);
    const target = element && this.targetFor(element);
    if (!element || !target) return;
    target.scrollIntoView({ block: 'center', behavior: 'smooth' });
    element.focus({ preventScroll: true });
    const restore = this.marked.get(fieldId)?.mark;
    target.style.setProperty(OUTLINE, REVEAL_OUTLINE, IMPORTANT);
    setTimeout(() => {
      if (restore) target.style.setProperty(OUTLINE, OUTLINE_BY_MARK[restore], IMPORTANT);
      else if (!this.marked.has(fieldId)) target.style.removeProperty(OUTLINE);
    }, FIELD_REVEAL_FLASH_MS);
  }

  private mark(fieldId: string, mark: FieldMark): void {
    const existing = this.marked.get(fieldId);
    if (existing?.target.isConnected) {
      existing.mark = mark;
      this.paint(existing);
      return;
    }
    if (existing) this.marked.delete(fieldId);
    const element = findByFieldId(fieldId);
    const target = element && this.targetFor(element);
    if (!target) return;
    const style = target.style;
    const field: MarkedField = {
      target,
      mark,
      saved: {
        outline: style.getPropertyValue(OUTLINE),
        outlinePriority: style.getPropertyPriority(OUTLINE),
        offset: style.getPropertyValue(OUTLINE_OFFSET),
        offsetPriority: style.getPropertyPriority(OUTLINE_OFFSET),
      },
      onEdit: (event) => {
        if (event.isTrusted) this.unmark(fieldId);
      },
    };
    for (const type of EDIT_EVENTS) target.addEventListener(type, field.onEdit);
    this.marked.set(fieldId, field);
    this.paint(field);
  }

  private unmark(fieldId: string): void {
    const field = this.marked.get(fieldId);
    if (!field) return;
    const { target, saved } = field;
    for (const type of EDIT_EVENTS) target.removeEventListener(type, field.onEdit);
    target.style.setProperty(OUTLINE, saved.outline, saved.outlinePriority);
    target.style.setProperty(OUTLINE_OFFSET, saved.offset, saved.offsetPriority);
    target.removeAttribute(FIELD_MARK_ATTRIBUTE);
    this.marked.delete(fieldId);
  }

  private paint({ target, mark }: MarkedField): void {
    target.style.setProperty(OUTLINE, OUTLINE_BY_MARK[mark], IMPORTANT);
    target.style.setProperty(OUTLINE_OFFSET, MARK_OFFSET, IMPORTANT);
    target.setAttribute(FIELD_MARK_ATTRIBUTE, mark);
  }

  private targetFor(element: HTMLElement): HTMLElement | undefined {
    const group = this.scanner.handlerFor(element)?.groupContainer?.(element);
    let candidate: HTMLElement | null = group instanceof HTMLElement ? group : element;
    for (let step = 0; candidate && step <= MAX_ANCESTOR_STEPS; step += 1) {
      if (isVisible(candidate)) return candidate;
      candidate = candidate.parentElement;
    }
    return undefined;
  }
}
