import { FieldKind } from './enums';

export const CHOICE_FIELD_KINDS: ReadonlySet<FieldKind> = new Set([
  FieldKind.Select,
  FieldKind.RadioGroup,
  FieldKind.Combobox,
  FieldKind.Checkbox,
]);
