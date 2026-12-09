import { SKILL_ALIASES } from '@/shared/constants/skills';
import type { Skill } from '@/shared/types/domain';

const SKILL_PUNCTUATION = /[^a-z0-9+#.\s/-]/g;
const WHITESPACE = /\s+/g;
const TRAILING_DOT = /\.$/;
const REGEX_SPECIAL = /[.*+?^${}()|[\]\\]/g;

export const canonicalSkill = (name: string): string => {
  const cleaned = name
    .toLowerCase()
    .replace(SKILL_PUNCTUATION, ' ')
    .replace(WHITESPACE, ' ')
    .trim()
    .replace(TRAILING_DOT, '');
  return SKILL_ALIASES[cleaned] ?? cleaned;
};

const mentionPattern = (canonical: string): RegExp =>
  new RegExp(`(^|[^a-z0-9+#])${canonical.replace(REGEX_SPECIAL, '\\$&')}($|[^a-z0-9+#])`);

const aliasesOf = (canonical: string): string[] => [
  canonical,
  ...Object.entries(SKILL_ALIASES)
    .filter(([, target]) => target === canonical)
    .map(([alias]) => alias),
];

const byYearsThenName = (left: Skill, right: Skill): number =>
  (right.years ?? 0) - (left.years ?? 0) || left.name.localeCompare(right.name);

export class SkillMatcher {
  constructor(private readonly skills: readonly Skill[]) {}

  byName(name: string): Skill | undefined {
    const canonical = canonicalSkill(name);
    return this.skills.find((skill) => canonicalSkill(skill.name) === canonical);
  }

  mentionedIn(text: string): Skill[] {
    const haystack = ` ${text.toLowerCase()} `;
    return this.skills.filter((skill) =>
      aliasesOf(canonicalSkill(skill.name)).some((alias) => mentionPattern(alias).test(haystack)),
    );
  }

  find(subject: string): Skill | undefined {
    return (
      this.byName(subject) ??
      [...this.mentionedIn(subject)].sort((left, right) => right.name.length - left.name.length)[0]
    );
  }

  rankedFor(jobText: string): Skill[] {
    const relevant = new Set(this.mentionedIn(jobText).map((skill) => skill.id));
    const first = this.skills.filter((skill) => relevant.has(skill.id)).sort(byYearsThenName);
    const rest = this.skills.filter((skill) => !relevant.has(skill.id)).sort(byYearsThenName);
    return [...first, ...rest];
  }

  matchingOptions(options: readonly string[]): string[] {
    return options.filter((option) => this.byName(option) !== undefined);
  }
}
