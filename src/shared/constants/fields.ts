import { FieldKind } from './enums';

export const CHOICE_FIELD_KINDS: ReadonlySet<FieldKind> = new Set([
  FieldKind.Select,
  FieldKind.RadioGroup,
  FieldKind.Combobox,
  FieldKind.Checkbox,
]);

/** Shown wherever Restrack can't pick an option itself, so the panel and the page say the same thing. */
export const PICK_IT_YOURSELF =
  'Pick one here or on the page. Restrack remembers your choice after you submit.';
