import type { Skill } from '@/shared/types/domain';
import { newId } from '@/shared/utils/ids';
import { canonicalSkill } from './SkillMatcher';

const GROUP_SEPARATOR = ':';
const ITEM_SEPARATOR = /[,;•·|]/;
const LINE_SEPARATOR = /\r?\n/;
const BULLET_PREFIX = /^[-*•·\s]+/;
const GENERIC_GROUP = /^(skills?|technical skills|key skills|core skills)$/i;

const outsideParentheses = (line: string): string[] => {
  const parts: string[] = [];
  let depth = 0;
  let current = '';
  for (const character of line) {
    if (character === '(') depth += 1;
    if (character === ')') depth = Math.max(0, depth - 1);
    if (depth === 0 && ITEM_SEPARATOR.test(character)) {
      parts.push(current);
      current = '';
    } else {
      current += character;
    }
  }
  return [...parts, current];
};

export const skillsFromText = (
  text: string,
  fallbackGroup: string | undefined,
  updatedAt: number,
): Skill[] => {
  const seen = new Set<string>();
  const skills: Skill[] = [];
  const defaultGroup =
    fallbackGroup && !GENERIC_GROUP.test(fallbackGroup.trim()) ? fallbackGroup.trim() : undefined;
  for (const rawLine of text.split(LINE_SEPARATOR)) {
    const line = rawLine.replace(BULLET_PREFIX, '').trim();
    if (!line) continue;
    const separatorIndex = line.indexOf(GROUP_SEPARATOR);
    const group = separatorIndex > 0 ? line.slice(0, separatorIndex).trim() : defaultGroup;
    const items = separatorIndex > 0 ? line.slice(separatorIndex + 1) : line;
    for (const item of outsideParentheses(items)) {
      const name = item.trim();
      const canonical = canonicalSkill(name);
      if (!canonical || seen.has(canonical)) continue;
      seen.add(canonical);
      skills.push({ id: newId(), name, ...(group ? { group } : {}), updatedAt });
    }
  }
  return skills;
};

export const mergeSkills = (existing: readonly Skill[], incoming: readonly Skill[]): Skill[] => {
  const known = new Set(existing.map((skill) => canonicalSkill(skill.name)));
  return incoming.filter((skill) => {
    const canonical = canonicalSkill(skill.name);
    if (known.has(canonical)) return false;
    known.add(canonical);
    return true;
  });
};
