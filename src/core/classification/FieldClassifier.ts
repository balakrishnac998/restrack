import type { FactKey } from '@/shared/constants/enums';
import { FieldKind } from '@/shared/constants/enums';
import type { FieldDescriptor } from '@/shared/types/fill';
import { countWords, normalizeText } from '@/shared/utils/text';
import {
  CONSENT_PATTERN,
  COVER_LETTER_PATTERN,
  FACT_RULES,
  LONG_QUESTION_FACT_KEYS,
  QUESTION_MIN_WORDS,
  RESUME_FILE_PATTERN,
  SKIP_PATTERN,
  type FieldRule,
} from './fieldRules';

export enum FieldClass {
  Fact = 'fact',
  Question = 'question',
  Resume = 'resume',
  Skip = 'skip',
}

export type Classification =
  | { readonly kind: FieldClass.Fact; readonly key: FactKey }
  | { readonly kind: FieldClass.Question }
  | { readonly kind: FieldClass.Resume }
  | { readonly kind: FieldClass.Skip; readonly reason: string };

export class FieldClassifier {
  constructor(private readonly rules: readonly FieldRule[] = FACT_RULES) {}

  classify(field: FieldDescriptor): Classification {
    const label = normalizeText(field.label);
    const hints = normalizeText(`${field.label} ${field.name} ${field.htmlId} ${field.placeholder}`);

    if (SKIP_PATTERN.test(hints))
      return { kind: FieldClass.Skip, reason: 'Search, captcha or honeypot field' };
    if (field.kind === FieldKind.File) {
      if (RESUME_FILE_PATTERN.test(hints)) return { kind: FieldClass.Resume };
      return { kind: FieldClass.Skip, reason: 'File upload other than resume' };
    }
    if (field.kind === FieldKind.Checkbox && CONSENT_PATTERN.test(hints)) {
      return { kind: FieldClass.Skip, reason: 'Consent checkboxes are left for you to tick' };
    }

    if (COVER_LETTER_PATTERN.test(label)) return { kind: FieldClass.Question };

    const isLongQuestion = countWords(label) >= QUESTION_MIN_WORDS || field.kind === FieldKind.TextArea;
    const allowed = isLongQuestion ? LONG_QUESTION_FACT_KEYS : undefined;
    const key =
      this.matchPattern(label, allowed) ??
      this.matchAutocomplete(field.autocomplete) ??
      (isLongQuestion ? undefined : this.matchPattern(hints));
    if (key) return { kind: FieldClass.Fact, key };

    if (!label && !field.name) return { kind: FieldClass.Skip, reason: 'Field has no label' };
    return { kind: FieldClass.Question };
  }

  private matchAutocomplete(autocomplete: string): FactKey | undefined {
    const tokens = autocomplete.toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return undefined;
    return this.rules.find((rule) => rule.autocomplete?.some((token) => tokens.includes(token)))?.key;
  }

  private matchPattern(text: string, allowed?: ReadonlySet<FactKey>): FactKey | undefined {
    if (!text) return undefined;
    return this.rules.find((rule) => (!allowed || allowed.has(rule.key)) && rule.pattern.test(text))?.key;
  }
}
