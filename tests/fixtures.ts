import { FieldKind, QuestionType } from '@/shared/constants/enums';
import type { Question } from '@/shared/types/domain';
import type { FieldDescriptor, PageJobSnapshot } from '@/shared/types/fill';

export const field = (overrides: Partial<FieldDescriptor>): FieldDescriptor => ({
  fieldId: 'f1',
  kind: FieldKind.Text,
  label: '',
  name: '',
  htmlId: '',
  autocomplete: '',
  placeholder: '',
  options: [],
  required: false,
  currentValue: '',
  ...overrides,
});

export const question = (id: string, normalizedText: string): Question => ({
  id,
  normalizedText,
  rawText: normalizedText,
  type: QuestionType.Other,
  fieldKind: FieldKind.TextArea,
  options: [],
  groupId: id,
  firstSeenAt: 0,
  lastSeenAt: 0,
  timesSeen: 1,
});

export const snapshot = (overrides: Partial<PageJobSnapshot>): PageJobSnapshot => ({
  url: 'https://boards.greenhouse.io/acme/jobs/1',
  hostname: 'boards.greenhouse.io',
  jsonLd: [],
  title: '',
  ogTitle: '',
  ogSiteName: '',
  headings: [],
  text: '',
  ...overrides,
});
