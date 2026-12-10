import { describe, expect, it } from 'vitest';
import { FieldKind, PlanItemState, SectionImportChoice } from '@/shared/constants/enums';
import { MULTI_VALUE_SEPARATOR } from '@/shared/constants/skills';
import type { Skill } from '@/shared/types/domain';
import { NumericOptionMatcher } from '@/core/options/NumericOptionMatcher';
import { planSkillImport } from '@/core/profile/resumeMerge';
import { SkillFieldPlanner } from '@/core/skills/SkillFieldPlanner';
import { SkillMatcher } from '@/core/skills/SkillMatcher';
import { skillsFromNarratives } from '@/core/skills/skillsFromNarratives';
import { skillsFromText } from '@/core/skills/skillsFromText';
import { field } from '../fixtures';

const skill = (name: string, years?: number, group?: string): Skill => ({
  id: name,
  name,
  updatedAt: 0,
  ...(years !== undefined ? { years } : {}),
  ...(group ? { group } : {}),
});

const SKILLS = [
  skill('Kafka', 4),
  skill('PostgreSQL', 6),
  skill('Java'),
  skill('JavaScript', 5),
  skill('C++', 2),
];

describe('skillsFromText', () => {
  it('splits grouped lines into individual skills, keeping parentheses together', () => {
    const skills = skillsFromText(
      'Programming Languages: Java, Python, JavaScript (Node.js), C++\nStorage: PostgreSQL, Redis',
      'Skills',
      0,
    );
    expect(skills.map((item) => [item.name, item.group])).toEqual([
      ['Java', 'Programming Languages'],
      ['Python', 'Programming Languages'],
      ['JavaScript (Node.js)', 'Programming Languages'],
      ['C++', 'Programming Languages'],
      ['PostgreSQL', 'Storage'],
      ['Redis', 'Storage'],
    ]);
  });

  it('converts legacy skill stories and leaves other stories alone', () => {
    const { skills, narrativeIds } = skillsFromNarratives(
      [
        { id: 'n1', type: 'skill', title: 'Cloud', body: 'AWS, Azure' },
        { id: 'n2', type: 'experience', title: 'Engineer', body: 'Built things' },
      ],
      [skill('AWS')],
    );
    expect(skills.map((item) => [item.name, item.group])).toEqual([['Azure', 'Cloud']]);
    expect([...narrativeIds]).toEqual(['n1']);
  });
});

describe('SkillMatcher', () => {
  const matcher = new SkillMatcher(SKILLS);

  it('matches aliases and whole words only', () => {
    expect(matcher.byName('postgres')?.name).toBe('PostgreSQL');
    expect(matcher.mentionedIn('We use Java and Kafka').map((item) => item.name)).toEqual(['Kafka', 'Java']);
    expect(matcher.mentionedIn('Strong JavaScript skills').map((item) => item.name)).toEqual(['JavaScript']);
    expect(matcher.mentionedIn('Modern C++ codebase').map((item) => item.name)).toEqual(['C++']);
  });

  it('ranks skills the job mentions first', () => {
    expect(matcher.rankedFor('Kafka and C++').map((item) => item.name)).toEqual([
      'Kafka',
      'C++',
      'PostgreSQL',
      'JavaScript',
      'Java',
    ]);
  });
});

describe('NumericOptionMatcher', () => {
  const matcher = new NumericOptionMatcher();
  const options = ['Less than 1 year', '1-3 years', '3-5 years', '5+ years'];

  it('picks the bucket containing the value', () => {
    expect(matcher.match(0, options)).toBe('Less than 1 year');
    expect(matcher.match(3, options)).toBe('3-5 years');
    expect(matcher.match(4, options)).toBe('3-5 years');
    expect(matcher.match(8, options)).toBe('5+ years');
  });
});

describe('SkillFieldPlanner', () => {
  const planner = new SkillFieldPlanner();
  const jobText = 'We need Kafka and PostgreSQL';

  it('answers years questions from the saved skill', () => {
    const plan = planner.plan(
      field({ kind: FieldKind.Number, label: 'How many years of experience do you have with Kafka?' }),
      SKILLS,
      jobText,
    );
    expect(plan).toMatchObject({ state: PlanItemState.Ready, value: '4' });
  });

  it('picks the matching bucket for years selects', () => {
    const plan = planner.plan(
      field({
        kind: FieldKind.Select,
        label: 'Years of experience with Postgres',
        options: ['Select', '0-2', '2-5', '5+'],
      }),
      SKILLS,
      jobText,
    );
    expect(plan?.value).toBe('5+');
  });

  it('asks instead of guessing when years or the skill are missing', () => {
    expect(
      planner.plan(field({ kind: FieldKind.Text, label: 'Years of experience in Java' }), SKILLS, jobText),
    ).toMatchObject({ state: PlanItemState.NeedsInput, skillName: 'Java' });
    expect(
      planner.plan(field({ kind: FieldKind.Text, label: 'Years of experience with Rust?' }), SKILLS, jobText),
    ).toMatchObject({ state: PlanItemState.NeedsInput, skillName: 'rust' });
  });

  it('leaves total experience to the profile fact', () => {
    expect(
      planner.plan(field({ kind: FieldKind.Number, label: 'Years of experience' }), SKILLS, jobText),
    ).toBeUndefined();
    expect(
      planner.plan(
        field({ kind: FieldKind.Number, label: 'Years of experience in software development' }),
        SKILLS,
        jobText,
      ),
    ).toBeUndefined();
  });

  it('answers yes when the skill is saved and asks when it is not', () => {
    const options = ['Yes', 'No'];
    expect(
      planner.plan(
        field({ kind: FieldKind.RadioGroup, label: 'Do you have experience with Kafka?', options }),
        SKILLS,
        jobText,
      ),
    ).toMatchObject({ state: PlanItemState.Ready, value: 'Yes' });
    expect(
      planner.plan(
        field({ kind: FieldKind.RadioGroup, label: 'Do you have experience with Terraform?', options }),
        SKILLS,
        jobText,
      ),
    ).toMatchObject({ state: PlanItemState.NeedsInput });
  });

  it('does not mistake possessive or long phrases for a skill', () => {
    const options = ['Yes', 'No'];
    for (const label of [
      'Do you use AI coding tools (e.g. Claude Code, Cursor, Codex) in your daily development work?',
      'Have you worked on customer-facing products at a product or SaaS company for several years?',
    ]) {
      expect(
        planner.plan(field({ kind: FieldKind.RadioGroup, label, options }), SKILLS, jobText),
      ).toBeUndefined();
    }
  });

  it('fills skills lists with job-relevant skills first', () => {
    expect(planner.plan(field({ kind: FieldKind.Text, label: 'Skills' }), SKILLS, jobText)?.value).toBe(
      'PostgreSQL, Kafka, JavaScript, C++, Java',
    );
    expect(
      planner.plan(
        field({
          kind: FieldKind.MultiSelect,
          label: 'Technical skills',
          options: ['Go', 'Kafka', 'Postgres'],
        }),
        SKILLS,
        jobText,
      )?.value,
    ).toBe(['Kafka', 'Postgres'].join(MULTI_VALUE_SEPARATOR));
  });
});

describe('planSkillImport', () => {
  const saved = [skill('Kafka', 4, 'Messaging'), skill('Perl', 1)];
  const imported = [skill('kafka', undefined, 'Event & Messaging'), skill('Redis')];

  it('keeps saved skills by default', () => {
    expect(planSkillImport(imported, saved, undefined)).toEqual({ save: [], remove: [] });
  });

  it('adds only new skills', () => {
    expect(planSkillImport(imported, saved, SectionImportChoice.Add).save.map((item) => item.name)).toEqual([
      'Redis',
    ]);
  });

  it('replaces but keeps saved years', () => {
    const plan = planSkillImport(imported, saved, SectionImportChoice.Replace);
    expect(plan.save).toEqual([{ ...saved[0], group: 'Event & Messaging' }, imported[1]]);
    expect(plan.remove).toEqual(['Perl']);
  });
});
