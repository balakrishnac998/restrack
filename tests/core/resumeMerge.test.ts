import { describe, expect, it } from 'vitest';
import {
  FactKey,
  FactScope,
  NarrativeType,
  SectionImportChoice,
  ValueImportChoice,
} from '@/shared/constants/enums';
import type { Fact, Narrative } from '@/shared/types/domain';
import { planFactImport, planNarrativeImport } from '@/core/profile/resumeMerge';

const narrative = (id: string, type: NarrativeType, personaId?: string): Narrative => ({
  id,
  type,
  title: id,
  body: '',
  tags: [],
  updatedAt: 0,
  ...(personaId ? { personaId } : {}),
});

const fact = (id: string, key: FactKey, value: string, scope = FactScope.Global): Fact => ({
  id,
  key,
  value,
  scope,
  updatedAt: 0,
});

describe('planNarrativeImport', () => {
  const saved = [
    narrative('old-exp', NarrativeType.Experience),
    narrative('old-project', NarrativeType.Project),
  ];
  const imported = [
    narrative('new-exp', NarrativeType.Experience),
    narrative('new-project', NarrativeType.Project),
    narrative('new-edu', NarrativeType.Education),
  ];

  it('keeps saved sections by default and adds sections that are empty', () => {
    const plan = planNarrativeImport(imported, saved, {}, undefined);
    expect(plan.save.map((item) => item.id)).toEqual(['new-edu']);
    expect(plan.remove).toEqual([]);
  });

  it('replaces or adds per section', () => {
    const plan = planNarrativeImport(
      imported,
      saved,
      {
        [NarrativeType.Experience]: SectionImportChoice.Replace,
        [NarrativeType.Project]: SectionImportChoice.Add,
      },
      undefined,
    );
    expect(plan.save.map((item) => item.id).sort()).toEqual(['new-edu', 'new-exp', 'new-project']);
    expect(plan.remove).toEqual(['old-exp']);
  });

  it('ignores entries that belong to another persona', () => {
    const plan = planNarrativeImport(
      imported,
      [narrative('other', NarrativeType.Experience, 'p2')],
      { [NarrativeType.Experience]: SectionImportChoice.Replace },
      'p1',
    );
    expect(plan.remove).toEqual([]);
    expect(plan.save.map((item) => item.id)).toContain('new-exp');
  });
});

describe('planFactImport', () => {
  const saved = [fact('s-email', FactKey.Email, 'me@old.com'), fact('s-name', FactKey.FullName, 'Sam Doe')];

  it('adds new facts, skips identical ones and keeps saved values by default', () => {
    const imported = [
      fact('i-email', FactKey.Email, 'me@new.com'),
      fact('i-name', FactKey.FullName, 'sam  doe'),
      fact('i-linkedin', FactKey.LinkedInUrl, 'https://linkedin.com/in/sam'),
    ];
    expect(planFactImport(imported, saved, {}).map((item) => item.id)).toEqual(['i-linkedin']);
  });

  it('overwrites the saved fact when the imported value is chosen', () => {
    const imported = [fact('i-email', FactKey.Email, 'me@new.com')];
    const plan = planFactImport(imported, saved, { 'i-email': ValueImportChoice.Imported });
    expect(plan).toEqual([{ ...imported[0], id: 's-email' }]);
  });
});
