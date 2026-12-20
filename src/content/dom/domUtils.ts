import { FIELD_ID_ATTRIBUTE } from '@/shared/constants/app';
import { normalizeWhitespace } from '@/shared/utils/text';

let fieldCounter = 0;

export const BUTTON_SELECTOR =
  'button, [role="button"], input[type="submit"], input[type="button"], a[role="button"]';

export const allRoots = (root: Document | ShadowRoot = document): Array<Document | ShadowRoot> => {
  const roots: Array<Document | ShadowRoot> = [root];
  for (const element of root.querySelectorAll('*')) {
    if (element.shadowRoot) roots.push(...allRoots(element.shadowRoot));
  }
  return roots;
};

export const queryAllDeep = <T extends Element>(
  selector: string,
  root: Document | ShadowRoot = document,
): T[] => allRoots(root).flatMap((candidate) => [...candidate.querySelectorAll<T>(selector)]);

export const ensureFieldId = (element: Element): string => {
  const existing = element.getAttribute(FIELD_ID_ATTRIBUTE);
  if (existing) return existing;
  fieldCounter += 1;
  const id = `f${fieldCounter}`;
  element.setAttribute(FIELD_ID_ATTRIBUTE, id);
  return id;
};

export const findByFieldId = (fieldId: string): HTMLElement | undefined =>
  queryAllDeep<HTMLElement>(`[${FIELD_ID_ATTRIBUTE}="${CSS.escape(fieldId)}"]`)[0];

export const isVisible = (element: Element): boolean => {
  if (!(element instanceof HTMLElement)) return false;
  if (element.hidden || element.closest('[aria-hidden="true"]')) return false;
  const style = getComputedStyle(element);
  if (style.visibility === 'hidden' || style.display === 'none') return false;
  return element.getClientRects().length > 0;
};

export const textOf = (element: Element | null | undefined): string =>
  normalizeWhitespace((element as HTMLElement | null)?.innerText ?? element?.textContent ?? '');

export const setNativeValue = (
  element: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
  value: string,
): void => {
  const prototype = Object.getPrototypeOf(element) as object;
  const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;
  if (setter) setter.call(element, value);
  else element.value = value;
  element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  element.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
};

/** What a button says, from its text, ARIA label or `value`, so icon-only and input buttons count too. */
export const buttonLabel = (button: Element): string =>
  normalizeWhitespace(
    `${textOf(button)} ${button.getAttribute('aria-label') ?? ''} ${(button as HTMLInputElement).value ?? ''}`,
  );
