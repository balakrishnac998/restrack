import { LEGACY_SKILL_NARRATIVE_TYPE } from '@/shared/constants/skills';
import type { Skill } from '@/shared/types/domain';
import { now } from '@/shared/utils/ids';
import { mergeSkills, skillsFromText } from './skillsFromText';

interface NarrativeLike {
  readonly id: string;
  readonly type: string;
  readonly title: string;
  readonly body: string;
}

export interface SkillsFromNarratives {
  readonly skills: Skill[];
  readonly narrativeIds: ReadonlySet<string>;
}

export const isLegacySkillNarrative = (narrative: NarrativeLike): boolean =>
  narrative.type === LEGACY_SKILL_NARRATIVE_TYPE;

export const skillsFromNarratives = (
  narratives: readonly NarrativeLike[],
  existing: readonly Skill[],
): SkillsFromNarratives => {
  const legacy = narratives.filter(isLegacySkillNarrative);
  const timestamp = now();
  const parsed = legacy.flatMap((narrative) => skillsFromText(narrative.body, narrative.title, timestamp));
  return {
    skills: mergeSkills(existing, parsed),
    narrativeIds: new Set(legacy.map((narrative) => narrative.id)),
  };
};
