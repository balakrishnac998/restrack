import { FieldKind, SkillQuestionKind } from '@/shared/constants/enums';
import {
  GENERIC_EXPERIENCE_SUBJECT,
  NON_SKILL_SUBJECT,
  SKILL_HAS_PATTERN,
  SKILL_SUBJECT_PATTERN,
  SKILL_YEARS_PATTERN,
  SKILLS_LIST_PATTERN,
} from '@/shared/constants/skills';
import { SKILL_SUBJECT_MAX_WORDS } from '@/shared/constants/limits';
import type { FieldDescriptor } from '@/shared/types/fill';
import { countWords, normalizeWhitespace } from '@/shared/utils/text';
import { QUESTION_MIN_WORDS } from '../classification/fieldRules';
import type { SkillMatcher } from './SkillMatcher';

export type SkillQuestion =
  | { readonly kind: SkillQuestionKind.List }
  | { readonly kind: SkillQuestionKind.Years | SkillQuestionKind.Has; readonly subject: string };

const LIST_KINDS: ReadonlySet<FieldKind> = new Set([
  FieldKind.Text,
  FieldKind.TextArea,
  FieldKind.Combobox,
  FieldKind.MultiSelect,
]);

const YES_NO_KINDS: ReadonlySet<FieldKind> = new Set([
  FieldKind.RadioGroup,
  FieldKind.Select,
  FieldKind.Combobox,
  FieldKind.Checkbox,
]);

export class SkillQuestionClassifier {
  classify(field: FieldDescriptor, skills: SkillMatcher): SkillQuestion | undefined {
    const label = normalizeWhitespace(field.label.toLowerCase());
    if (!label) return undefined;
    if (field.kind !== FieldKind.TextArea && SKILL_YEARS_PATTERN.test(label)) {
      const subject = this.subject(label, skills);
      return subject ? { kind: SkillQuestionKind.Years, subject } : undefined;
    }
    if (YES_NO_KINDS.has(field.kind) && SKILL_HAS_PATTERN.test(label)) {
      const subject = this.subject(label, skills);
      return subject ? { kind: SkillQuestionKind.Has, subject } : undefined;
    }
    if (
      LIST_KINDS.has(field.kind) &&
      SKILLS_LIST_PATTERN.test(label) &&
      countWords(label) < QUESTION_MIN_WORDS
    ) {
      return { kind: SkillQuestionKind.List };
    }
    return undefined;
  }

  private subject(label: string, skills: SkillMatcher): string | undefined {
    const known = skills.mentionedIn(label).sort((left, right) => right.name.length - left.name.length)[0];
    if (known) return known.name;
    const phrase = SKILL_SUBJECT_PATTERN.exec(label)?.[1]?.trim();
    if (!phrase || GENERIC_EXPERIENCE_SUBJECT.test(phrase) || NON_SKILL_SUBJECT.test(phrase))
      return undefined;
    return countWords(phrase) <= SKILL_SUBJECT_MAX_WORDS ? phrase : undefined;
  }
}
