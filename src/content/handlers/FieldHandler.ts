import type { FieldKind } from '@/shared/constants/enums';
import type { FieldDescriptor, FilePayload } from '@/shared/types/fill';

export type FieldTraits = Pick<FieldDescriptor, 'kind' | 'options' | 'currentValue'> &
  Partial<Pick<FieldDescriptor, 'maxLength' | 'accept'>>;

/** Puts a field back the way it was when the restorer was captured. */
export type Restorer = () => Promise<void>;

export interface FieldHandler {
  readonly kind: FieldKind;
  matches(element: Element): boolean;
  groupKey?(element: Element): string | undefined;
  groupContainer?(element: Element): Element | undefined;
  traits(element: Element): FieldTraits;
  fill(element: Element, value: string, file?: FilePayload, fallbacks?: readonly string[]): Promise<void>;
  capture(element: Element): Restorer;
}

export class FillError extends Error {}
