import { describe, expect, it } from 'vitest';
import type { Persona } from '@/shared/types/domain';
import { personaFileIds, resumeFileFor } from '@/core/profile/ResumePicker';

const persona: Persona = {
  id: 'backend',
  name: 'Backend',
  headline: '',
  isDefault: true,
  resumeFileId: 'main',
  countryResumes: [
    { fileId: 'india', countryCode: 'IN' },
    { fileId: 'europe', countryCode: 'DE', regionIds: ['eu'] },
  ],
};

describe('resumeFileFor', () => {
  it('uses the resume set for the job country', () => {
    expect(resumeFileFor(persona, 'IN', new Set())).toBe('india');
  });

  it('uses a resume that covers the job region when the country has none', () => {
    expect(resumeFileFor(persona, 'FR', new Set(['eu']))).toBe('europe');
  });

  it('falls back to the main resume', () => {
    expect(resumeFileFor(persona, 'AE', new Set(['gulf']))).toBe('main');
    expect(resumeFileFor(persona, undefined, new Set())).toBe('main');
  });

  it('handles personas without extra resumes or without a persona', () => {
    expect(resumeFileFor({ ...persona, countryResumes: undefined }, 'IN', new Set())).toBe('main');
    expect(resumeFileFor(undefined, 'IN', new Set())).toBeUndefined();
  });
});

describe('personaFileIds', () => {
  it('lists every file a persona uses', () => {
    expect(personaFileIds(persona)).toEqual(['main', 'india', 'europe']);
    expect(personaFileIds(undefined)).toEqual([]);
  });
});
