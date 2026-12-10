import { RADIO_OPTION_LABEL_MAX_CHARS } from '@/shared/constants/limits';
import { normalizeText } from '@/shared/utils/text';
import { textOf } from '../dom/domUtils';

const RADIO_SELECTOR = 'input[type="radio"]';
const DEFAULT_RADIO_VALUE = 'on';

const holdsOnlyThis = (container: Element | null | undefined, radio: HTMLInputElement): boolean =>
  Boolean(container) &&
  [...(container as Element).querySelectorAll(RADIO_SELECTOR)].every((other) => other === radio);

const byIds = (radio: HTMLInputElement): string => {
  const ids = radio.getAttribute('aria-labelledby')?.split(/\s+/).filter(Boolean) ?? [];
  const root = radio.getRootNode() as Document | ShadowRoot;
  return ids.map((id) => textOf(root.getElementById?.(id))).join(' ');
};

const forLabel = (radio: HTMLInputElement): string => {
  if (!radio.id) return '';
  const root = radio.getRootNode() as Document | ShadowRoot;
  return textOf(root.querySelector(`label[for="${CSS.escape(radio.id)}"]`));
};

const wrappingLabel = (radio: HTMLInputElement): string => {
  const label = radio.closest('label');
  return holdsOnlyThis(label, radio) ? textOf(label) : '';
};

const siblingText = (radio: HTMLInputElement): string =>
  holdsOnlyThis(radio.parentElement, radio) ? textOf(radio.parentElement) : '';

const valueText = (radio: HTMLInputElement): string =>
  radio.value === DEFAULT_RADIO_VALUE ? '' : radio.value;

/**
 * The visible name of one radio option. Job sites (LinkedIn especially) wrap whole groups in a
 * `<label>` or repeat the question next to each option, so a candidate that covers other radios, runs
 * long, or contains the group's question is skipped in favour of the next one.
 */
export const radioOptionLabel = (radio: HTMLInputElement, question = ''): string => {
  const normalizedQuestion = normalizeText(question);
  const candidates = [
    forLabel,
    wrappingLabel,
    byIds,
    () => radio.getAttribute('aria-label') ?? '',
    siblingText,
  ];
  for (const candidate of candidates) {
    const text = candidate(radio).trim();
    if (!text || text.length > RADIO_OPTION_LABEL_MAX_CHARS) continue;
    if (normalizedQuestion && normalizeText(text).includes(normalizedQuestion)) continue;
    return text;
  }
  return valueText(radio);
};
