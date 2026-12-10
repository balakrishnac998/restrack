import { FieldKind } from '@/shared/constants/enums';
import { COMBOBOX_OPTION_WAIT_MS, COMBOBOX_POLL_MS } from '@/shared/constants/limits';
import { PICK_IT_YOURSELF } from '@/shared/constants/fields';
import { MULTI_VALUE_SEPARATOR } from '@/shared/constants/skills';
import type { FilePayload } from '@/shared/types/fill';
import { base64ToBytes } from '@/shared/utils/encoding';
import { OptionMatcher } from '@/core/options/OptionMatcher';
import { delay } from '@/shared/utils/async';
import { ensureFieldId, isVisible, queryAllDeep, setNativeValue, textOf } from '../dom/domUtils';
import { FillError, type FieldHandler, type FieldTraits, type Restorer } from './FieldHandler';
import { radioOptionLabel } from './radioOptionLabel';

const optionMatcher = new OptionMatcher();

const TEXT_INPUT_KINDS: Readonly<Record<string, FieldKind>> = {
  text: FieldKind.Text,
  search: FieldKind.Text,
  email: FieldKind.Email,
  tel: FieldKind.Phone,
  url: FieldKind.Url,
  number: FieldKind.Number,
  date: FieldKind.Date,
  month: FieldKind.Date,
  '': FieldKind.Text,
};

const splitValues = (value: string): string[] =>
  value
    .split(MULTI_VALUE_SEPARATOR)
    .map((item) => item.trim())
    .filter(Boolean);

const ESCAPE_KEY = 'Escape';

const dispatchChange = (element: Element): void => {
  element.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  element.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
};

const NO_RESUME = 'No resume in your persona. Add one in Profile, or attach it on the page.';

const noMatchReason = (value: string): string => `None of the options match “${value}”. ${PICK_IT_YOURSELF}`;

const firstMatch = (candidates: readonly string[], options: readonly string[]): string | undefined => {
  for (const candidate of candidates) {
    const choice = optionMatcher.match(candidate, options);
    if (choice) return choice;
  }
  return undefined;
};

const TRUTHY = /^(yes|true|checked|1|y|on)$/i;
const RADIO_SELECTOR = 'input[type="radio"]';
const RADIO_GROUP_SELECTOR = '[role="radiogroup"], fieldset';

const maxLengthOf = (element: HTMLInputElement | HTMLTextAreaElement): number | undefined =>
  element.maxLength > 0 ? element.maxLength : undefined;

export class TextFieldHandler implements FieldHandler {
  readonly kind = FieldKind.Text;

  matches(element: Element): boolean {
    if (element instanceof HTMLTextAreaElement) return true;
    return (
      element instanceof HTMLInputElement &&
      element.type in TEXT_INPUT_KINDS &&
      element.getAttribute('role') !== 'combobox' &&
      !element.hasAttribute('aria-autocomplete')
    );
  }

  traits(element: Element): FieldTraits {
    const input = element as HTMLInputElement | HTMLTextAreaElement;
    const kind =
      input instanceof HTMLTextAreaElement
        ? FieldKind.TextArea
        : (TEXT_INPUT_KINDS[input.type] ?? FieldKind.Text);
    const maxLength = maxLengthOf(input);
    return { kind, options: [], currentValue: input.value, ...(maxLength ? { maxLength } : {}) };
  }

  async fill(element: Element, value: string): Promise<void> {
    const input = element as HTMLInputElement | HTMLTextAreaElement;
    input.focus();
    setNativeValue(input, value);
    input.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
  }

  capture(element: Element): Restorer {
    const previous = (element as HTMLInputElement | HTMLTextAreaElement).value;
    return () => this.fill(element, previous);
  }
}

export class SelectHandler implements FieldHandler {
  readonly kind = FieldKind.Select;

  matches(element: Element): boolean {
    return element instanceof HTMLSelectElement && !element.multiple;
  }

  traits(element: Element): FieldTraits {
    const select = element as HTMLSelectElement;
    const selected = select.selectedOptions[0];
    return {
      kind: this.kind,
      options: [...select.options].map((option) => option.text.trim()),
      currentValue: selected && selected.value ? selected.text.trim() : '',
    };
  }

  async fill(
    element: Element,
    value: string,
    _file?: FilePayload,
    fallbacks?: readonly string[],
  ): Promise<void> {
    const select = element as HTMLSelectElement;
    const choice = firstMatch(
      [value, ...(fallbacks ?? [])],
      [...select.options].map((option) => option.text.trim()),
    );
    const option = [...select.options].find((candidate) => candidate.text.trim() === choice);
    if (!option) throw new FillError(noMatchReason(value));
    setNativeValue(select, option.value);
  }

  capture(element: Element): Restorer {
    const select = element as HTMLSelectElement;
    const previous = select.value;
    return async () => setNativeValue(select, previous);
  }
}

export class MultiSelectHandler implements FieldHandler {
  readonly kind = FieldKind.MultiSelect;

  matches(element: Element): boolean {
    return element instanceof HTMLSelectElement && element.multiple;
  }

  traits(element: Element): FieldTraits {
    const select = element as HTMLSelectElement;
    return {
      kind: this.kind,
      options: [...select.options].map((option) => option.text.trim()),
      currentValue: [...select.selectedOptions]
        .map((option) => option.text.trim())
        .join(MULTI_VALUE_SEPARATOR),
    };
  }

  async fill(element: Element, value: string): Promise<void> {
    const select = element as HTMLSelectElement;
    const texts = [...select.options].map((option) => option.text.trim());
    const wanted = new Set(
      splitValues(value).flatMap((item) => {
        const choice = optionMatcher.match(item, texts);
        return choice ? [choice] : [];
      }),
    );
    if (wanted.size === 0) throw new FillError(noMatchReason(value));
    for (const option of select.options) option.selected = wanted.has(option.text.trim());
    dispatchChange(select);
  }

  capture(element: Element): Restorer {
    const select = element as HTMLSelectElement;
    const previous = [...select.options].map((option) => option.selected);
    return async () => {
      [...select.options].forEach((option, index) => {
        option.selected = previous[index] ?? false;
      });
      dispatchChange(select);
    };
  }
}

export class RadioGroupHandler implements FieldHandler {
  readonly kind = FieldKind.RadioGroup;

  matches(element: Element): boolean {
    return element instanceof HTMLInputElement && element.type === 'radio';
  }

  groupKey(element: Element): string | undefined {
    const radio = element as HTMLInputElement;
    if (radio.name) return `radio:${radio.form?.id ?? ''}:${radio.name}`;
    const group = radio.closest(RADIO_GROUP_SELECTOR);
    return group ? `radio-group:${ensureFieldId(group)}` : undefined;
  }

  groupContainer(element: Element): Element | undefined {
    return element.closest(RADIO_GROUP_SELECTOR) ?? element.parentElement?.parentElement ?? undefined;
  }

  traits(element: Element): FieldTraits {
    const radios = this.radios(element as HTMLInputElement);
    const label = this.labeler(element);
    const checked = radios.find((radio) => radio.checked);
    return {
      kind: this.kind,
      options: radios.map(label),
      currentValue: checked ? label(checked) : '',
    };
  }

  async fill(
    element: Element,
    value: string,
    _file?: FilePayload,
    fallbacks?: readonly string[],
  ): Promise<void> {
    const radios = this.radios(element as HTMLInputElement);
    const label = this.labeler(element);
    const choice = firstMatch([value, ...(fallbacks ?? [])], radios.map(label));
    const target = radios.find((radio) => label(radio) === choice);
    if (!target) throw new FillError(noMatchReason(value));
    target.click();
  }

  capture(element: Element): Restorer {
    const radios = this.radios(element as HTMLInputElement);
    const previous = radios.find((radio) => radio.checked);
    return async () => {
      if (previous) {
        if (!previous.checked) previous.click();
        return;
      }
      for (const radio of radios.filter((candidate) => candidate.checked)) {
        radio.checked = false;
        dispatchChange(radio);
      }
    };
  }

  private labeler(element: Element): (radio: HTMLInputElement) => string {
    const container = this.groupContainer(element);
    const question = textOf(container?.querySelector('legend'));
    return (radio) => radioOptionLabel(radio, question);
  }

  private radios(radio: HTMLInputElement): HTMLInputElement[] {
    if (!radio.name) {
      const group = radio.closest(RADIO_GROUP_SELECTOR);
      return group ? [...group.querySelectorAll<HTMLInputElement>(RADIO_SELECTOR)] : [radio];
    }
    const root = radio.form ?? (radio.getRootNode() as Document | ShadowRoot);
    return [
      ...root.querySelectorAll<HTMLInputElement>(`${RADIO_SELECTOR}[name="${CSS.escape(radio.name)}"]`),
    ];
  }
}

export class CheckboxHandler implements FieldHandler {
  readonly kind = FieldKind.Checkbox;

  matches(element: Element): boolean {
    return element instanceof HTMLInputElement && element.type === 'checkbox';
  }

  traits(element: Element): FieldTraits {
    const checkbox = element as HTMLInputElement;
    return { kind: this.kind, options: ['Yes', 'No'], currentValue: checkbox.checked ? 'Yes' : '' };
  }

  async fill(element: Element, value: string): Promise<void> {
    const checkbox = element as HTMLInputElement;
    if (checkbox.checked !== TRUTHY.test(value.trim())) checkbox.click();
  }

  capture(element: Element): Restorer {
    const checkbox = element as HTMLInputElement;
    const previous = checkbox.checked;
    return async () => {
      if (checkbox.checked !== previous) checkbox.click();
    };
  }
}

export class FileHandler implements FieldHandler {
  readonly kind = FieldKind.File;

  matches(element: Element): boolean {
    return element instanceof HTMLInputElement && element.type === 'file';
  }

  traits(element: Element): FieldTraits {
    const input = element as HTMLInputElement;
    return {
      kind: this.kind,
      options: [],
      currentValue: input.files?.[0]?.name ?? '',
      ...(input.accept ? { accept: input.accept } : {}),
    };
  }

  async fill(element: Element, _value: string, file?: FilePayload): Promise<void> {
    if (!file) throw new FillError(NO_RESUME);
    const input = element as HTMLInputElement;
    const transfer = new DataTransfer();
    transfer.items.add(new File([base64ToBytes(file.dataBase64)], file.name, { type: file.mime }));
    input.files = transfer.files;
    dispatchChange(input);
  }

  capture(element: Element): Restorer {
    const input = element as HTMLInputElement;
    const previous = input.files;
    return async () => {
      if (previous && previous.length > 0) input.files = previous;
      else input.value = '';
      dispatchChange(input);
    };
  }
}

export class ComboboxHandler implements FieldHandler {
  readonly kind = FieldKind.Combobox;

  matches(element: Element): boolean {
    return (
      element instanceof HTMLInputElement &&
      (element.getAttribute('role') === 'combobox' || element.hasAttribute('aria-autocomplete'))
    );
  }

  traits(element: Element): FieldTraits {
    const input = element as HTMLInputElement;
    return { kind: this.kind, options: this.visibleOptions().map(textOf), currentValue: input.value };
  }

  async fill(
    element: Element,
    value: string,
    _file?: FilePayload,
    fallbacks?: readonly string[],
  ): Promise<void> {
    const input = element as HTMLInputElement;
    const items = splitValues(value);
    if (items.length > 1) {
      let chosen = 0;
      for (const item of items) if (await this.choose(input, [item])) chosen += 1;
      if (chosen === 0) throw new FillError(noMatchReason(value));
      return;
    }
    if (!(await this.choose(input, [value, ...(fallbacks ?? [])]))) throw new FillError(noMatchReason(value));
  }

  capture(element: Element): Restorer {
    const input = element as HTMLInputElement;
    const previous = input.value;
    return async () => {
      if (previous && (await this.choose(input, [previous]))) return;
      setNativeValue(input, previous);
      input.dispatchEvent(new KeyboardEvent('keydown', { key: ESCAPE_KEY, bubbles: true }));
    };
  }

  private async choose(input: HTMLInputElement, candidates: readonly string[]): Promise<boolean> {
    for (const candidate of candidates) {
      input.focus();
      input.click();
      setNativeValue(input, candidate);
      const option = await this.waitForOption(candidate);
      if (option) {
        (option as HTMLElement).click();
        return true;
      }
    }
    setNativeValue(input, '');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: ESCAPE_KEY, bubbles: true }));
    return false;
  }

  private async waitForOption(value: string): Promise<Element | undefined> {
    const deadline = Date.now() + COMBOBOX_OPTION_WAIT_MS;
    while (Date.now() < deadline) {
      const options = this.visibleOptions();
      const choice = optionMatcher.match(value, options.map(textOf));
      const match = options.find((option) => textOf(option) === choice);
      if (match) return match;
      await delay(COMBOBOX_POLL_MS);
    }
    return undefined;
  }

  private visibleOptions(): Element[] {
    return queryAllDeep('[role="option"]').filter(isVisible);
  }
}

export const createFieldHandlers = (): FieldHandler[] => [
  new FileHandler(),
  new RadioGroupHandler(),
  new CheckboxHandler(),
  new SelectHandler(),
  new MultiSelectHandler(),
  new ComboboxHandler(),
  new TextFieldHandler(),
];
