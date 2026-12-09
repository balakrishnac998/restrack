import { normalizeWhitespace } from '@/shared/utils/text';
import { textOf } from '../dom/domUtils';

const MAX_LABEL_CHARS = 300;
const MAX_ANCESTOR_DEPTH = 4;
const REQUIRED_MARKER = /\s*(\*+|\(required\))\s*$/i;

export interface ResolvedLabel {
  readonly text: string;
  readonly markedRequired: boolean;
}

const clean = (text: string): ResolvedLabel => {
  const normalized = normalizeWhitespace(text);
  return {
    text: normalized.replace(REQUIRED_MARKER, '').slice(0, MAX_LABEL_CHARS),
    markedRequired: REQUIRED_MARKER.test(normalized),
  };
};

const NO_LABEL: ResolvedLabel = { text: '', markedRequired: false };

const byIds = (element: Element, attribute: string): string => {
  const ids = element.getAttribute(attribute)?.split(/\s+/).filter(Boolean) ?? [];
  const root = element.getRootNode() as Document | ShadowRoot;
  return ids.map((id) => textOf(root.getElementById?.(id) ?? document.getElementById(id))).join(' ');
};

export class LabelResolver {
  resolve(element: Element, groupContainer?: Element): ResolvedLabel {
    const candidates = groupContainer
      ? [
          () => byIds(groupContainer, 'aria-labelledby'),
          () => groupContainer.getAttribute('aria-label') ?? '',
          () =>
            textOf(
              groupContainer.querySelector('legend') ??
                groupContainer.closest('fieldset')?.querySelector('legend'),
            ),
          () => this.nearbyText(groupContainer),
        ]
      : [
          () => byIds(element, 'aria-labelledby'),
          () => element.getAttribute('aria-label') ?? '',
          () => this.forLabel(element),
          () => textOf(element.closest('label')),
          () => this.nearbyText(element),
        ];
    for (const candidate of candidates) {
      const label = clean(candidate());
      if (label.text) return label;
    }
    return NO_LABEL;
  }

  private forLabel(element: Element): string {
    if (!element.id) return '';
    const root = element.getRootNode() as Document | ShadowRoot;
    return textOf(root.querySelector(`label[for="${CSS.escape(element.id)}"]`));
  }

  private nearbyText(element: Element): string {
    let current: Element | null = element;
    for (let depth = 0; depth < MAX_ANCESTOR_DEPTH && current; depth += 1) {
      let sibling = current.previousElementSibling;
      while (sibling) {
        const text = textOf(sibling);
        if (text && !sibling.querySelector('input, select, textarea')) return text;
        sibling = sibling.previousElementSibling;
      }
      current = current.parentElement;
    }
    return '';
  }
}
