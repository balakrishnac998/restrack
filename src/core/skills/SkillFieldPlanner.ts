import { FieldKind, PlanItemState, SkillQuestionKind } from '@/shared/constants/enums';
import { CHOICE_FIELD_KINDS } from '@/shared/constants/fields';
import { SKILL_TAGS_MAX_ITEMS, SKILLS_FIELD_MAX_ITEMS } from '@/shared/constants/limits';
import { MULTI_VALUE_SEPARATOR } from '@/shared/constants/skills';
import type { Skill } from '@/shared/types/domain';
import type { FieldDescriptor } from '@/shared/types/fill';
import { NumericOptionMatcher } from '../options/NumericOptionMatcher';
import { OptionMatcher } from '../options/OptionMatcher';
import { SkillMatcher } from './SkillMatcher';
import { SkillQuestionClassifier, type SkillQuestion } from './SkillQuestionClassifier';

export interface SkillFieldPlan {
  readonly state: PlanItemState;
  readonly value: string;
  readonly skillName?: string;
  readonly note?: string;
}

const AFFIRMATIVE_ANSWER = 'Yes';
const LIST_JOINER = ', ';

const hasOptions = (field: FieldDescriptor): boolean =>
  CHOICE_FIELD_KINDS.has(field.kind) && OptionMatcher.selectable(field.options).length > 0;

const needsInput = (note: string, skillName?: string): SkillFieldPlan => ({
  state: PlanItemState.NeedsInput,
  value: '',
  note,
  ...(skillName ? { skillName } : {}),
});

export class SkillFieldPlanner {
  private readonly classifier = new SkillQuestionClassifier();
  private readonly options = new OptionMatcher();
  private readonly numbers = new NumericOptionMatcher();

  plan(field: FieldDescriptor, skills: readonly Skill[], jobText: string): SkillFieldPlan | undefined {
    const matcher = new SkillMatcher(skills);
    const question = this.classifier.classify(field, matcher);
    if (!question) return undefined;
    return this.answer(question, field, matcher, jobText);
  }

  private answer(
    question: SkillQuestion,
    field: FieldDescriptor,
    matcher: SkillMatcher,
    jobText: string,
  ): SkillFieldPlan {
    switch (question.kind) {
      case SkillQuestionKind.List:
        return this.list(field, matcher, jobText);
      case SkillQuestionKind.Years:
        return this.years(field, matcher.find(question.subject), question.subject);
      case SkillQuestionKind.Has:
        return this.has(field, matcher.find(question.subject), question.subject);
    }
  }

  private list(field: FieldDescriptor, matcher: SkillMatcher, jobText: string): SkillFieldPlan {
    const ranked = matcher.rankedFor(jobText).map((skill) => skill.name);
    if (ranked.length === 0) return needsInput('Add your skills in Profile → Skills.');
    if (field.kind === FieldKind.MultiSelect) {
      const chosen = matcher.matchingOptions(field.options);
      return chosen.length > 0
        ? { state: PlanItemState.Ready, value: chosen.join(MULTI_VALUE_SEPARATOR) }
        : needsInput('None of the options match your skills.');
    }
    if (field.kind === FieldKind.Combobox) {
      return {
        state: PlanItemState.Ready,
        value: ranked.slice(0, SKILL_TAGS_MAX_ITEMS).join(MULTI_VALUE_SEPARATOR),
      };
    }
    return {
      state: PlanItemState.Ready,
      value: this.fitList(ranked.slice(0, SKILLS_FIELD_MAX_ITEMS), field.maxLength),
    };
  }

  private years(field: FieldDescriptor, skill: Skill | undefined, subject: string): SkillFieldPlan {
    if (!skill)
      return needsInput(`${subject} is not in your skills. Add it with your years of experience.`, subject);
    if (skill.years === undefined)
      return needsInput(`Add your years of experience with ${skill.name}.`, skill.name);
    const value = hasOptions(field) ? this.numbers.match(skill.years, field.options) : String(skill.years);
    return value
      ? { state: PlanItemState.Ready, value, skillName: skill.name }
      : needsInput(`None of the options match your ${skill.years} years with ${skill.name}.`, skill.name);
  }

  private has(field: FieldDescriptor, skill: Skill | undefined, subject: string): SkillFieldPlan {
    if (!skill)
      return needsInput(
        `${subject} is not in your skills. Add it if you have it, or answer yourself.`,
        subject,
      );
    const value =
      field.kind !== FieldKind.Checkbox && hasOptions(field)
        ? this.options.match(AFFIRMATIVE_ANSWER, field.options)
        : AFFIRMATIVE_ANSWER;
    return value
      ? { state: PlanItemState.Ready, value, skillName: skill.name }
      : needsInput(`No "yes" option found for ${skill.name}.`, skill.name);
  }

  private fitList(names: readonly string[], maxLength: number | undefined): string {
    if (!maxLength) return names.join(LIST_JOINER);
    const kept: string[] = [];
    for (const name of names) {
      if ([...kept, name].join(LIST_JOINER).length > maxLength) break;
      kept.push(name);
    }
    return kept.join(LIST_JOINER);
  }
}
