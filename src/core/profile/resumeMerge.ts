import { FactScope, NarrativeType, SectionImportChoice, ValueImportChoice } from '@/shared/constants/enums';
import type { Fact, Narrative, Skill } from '@/shared/types/domain';
import { normalizeWhitespace } from '@/shared/utils/text';
import { SkillMatcher } from '../skills/SkillMatcher';
import { mergeSkills } from '../skills/skillsFromText';

export interface ProfileChanges {
  readonly save: readonly Narrative[];
  readonly remove: readonly string[];
}

export type SectionChoices = Readonly<Partial<Record<NarrativeType, SectionImportChoice>>>;

export const savedInSection = (
  saved: readonly Narrative[],
  type: NarrativeType,
  personaId: string | undefined,
): Narrative[] =>
  saved.filter(
    (narrative) => narrative.type === type && (!narrative.personaId || narrative.personaId === personaId),
  );

export const sectionChoice = (
  choices: SectionChoices,
  type: NarrativeType,
  savedCount: number,
): SectionImportChoice => resolveChoice(choices[type], savedCount);

export const resolveChoice = (
  choice: SectionImportChoice | undefined,
  savedCount: number,
): SectionImportChoice =>
  savedCount === 0 ? SectionImportChoice.Add : (choice ?? SectionImportChoice.KeepMine);

export const planNarrativeImport = (
  imported: readonly Narrative[],
  saved: readonly Narrative[],
  choices: SectionChoices,
  personaId: string | undefined,
): ProfileChanges => {
  const changes = Object.values(NarrativeType).map((type) => {
    const existing = savedInSection(saved, type, personaId);
    const incoming = imported.filter((narrative) => narrative.type === type);
    switch (sectionChoice(choices, type, existing.length)) {
      case SectionImportChoice.KeepMine:
        return { save: [], remove: [] };
      case SectionImportChoice.Replace:
        return { save: incoming, remove: existing.map((narrative) => narrative.id) };
      case SectionImportChoice.Add:
        return { save: incoming, remove: [] };
    }
  });
  return {
    save: changes.flatMap((change) => change.save),
    remove: changes.flatMap((change) => change.remove),
  };
};

const sameValue = (left: Fact, right: Fact): boolean =>
  typeof left.value === 'string' &&
  typeof right.value === 'string' &&
  normalizeWhitespace(left.value).toLowerCase() === normalizeWhitespace(right.value).toLowerCase();

export const savedFactFor = (imported: Fact, saved: readonly Fact[]): Fact | undefined =>
  saved.find(
    (fact) =>
      fact.key === imported.key &&
      fact.scope === FactScope.Global &&
      fact.customLabel === imported.customLabel,
  );

export const isAlreadySaved = (imported: Fact, saved: readonly Fact[]): boolean => {
  const match = savedFactFor(imported, saved);
  return match !== undefined && sameValue(match, imported);
};

export const planFactImport = (
  imported: readonly Fact[],
  saved: readonly Fact[],
  choices: Readonly<Record<string, ValueImportChoice>>,
): Fact[] =>
  imported.flatMap((fact) => {
    const match = savedFactFor(fact, saved);
    if (!match) return [fact];
    if (sameValue(match, fact)) return [];
    return choices[fact.id] === ValueImportChoice.Imported ? [{ ...fact, id: match.id }] : [];
  });

export interface SkillChanges {
  readonly save: readonly Skill[];
  readonly remove: readonly string[];
}

export const planSkillImport = (
  imported: readonly Skill[],
  saved: readonly Skill[],
  choice: SectionImportChoice | undefined,
): SkillChanges => {
  switch (resolveChoice(choice, saved.length)) {
    case SectionImportChoice.KeepMine:
      return { save: [], remove: [] };
    case SectionImportChoice.Add:
      return { save: mergeSkills(saved, imported), remove: [] };
    case SectionImportChoice.Replace: {
      const savedMatcher = new SkillMatcher(saved);
      const importedMatcher = new SkillMatcher(imported);
      return {
        save: imported.map((skill) => {
          const existing = savedMatcher.byName(skill.name);
          return existing ? { ...existing, ...(skill.group ? { group: skill.group } : {}) } : skill;
        }),
        remove: saved.filter((skill) => !importedMatcher.byName(skill.name)).map((skill) => skill.id),
      };
    }
  }
};
