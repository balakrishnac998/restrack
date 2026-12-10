import { describe, expect, it } from 'vitest';
import { FactKey, FactScope, FieldKind } from '@/shared/constants/enums';
import type { Address, Fact } from '@/shared/types/domain';
import { FieldClass, FieldClassifier } from '@/core/classification/FieldClassifier';
import { ProfileFieldMatcher } from '@/core/classification/ProfileFieldMatcher';
import { ScopedFactResolver } from '@/core/profile/ScopedFactResolver';
import { field } from '../fixtures';

const fact = (key: FactKey, value: string, customLabel?: string): Fact => ({
  id: `${key}-${customLabel ?? ''}`,
  key,
  value,
  scope: FactScope.Global,
  updatedAt: 0,
  ...(customLabel ? { customLabel } : {}),
});

const home: Address = {
  id: 'home',
  label: 'Home',
  countryCode: 'IN',
  line1: '12 MG Road',
  city: 'Bengaluru',
  state: 'Karnataka',
  postalCode: '560001',
  phone: '+91 98450 00000',
  isDefault: true,
  updatedAt: 0,
};

const FACTS: Fact[] = [
  fact(FactKey.Email, 'me@example.com'),
  fact(FactKey.CurrentCompany, 'Acme'),
  fact(FactKey.CurrentTitle, 'Senior Engineer'),
  fact(FactKey.TotalExperienceYears, '6'),
  fact(FactKey.HighestEducation, 'B.Tech'),
  fact(FactKey.University, 'IIT Madras'),
  fact(FactKey.GraduationYear, '2018'),
  fact(FactKey.Gender, 'Prefer not to say'),
  fact(FactKey.Custom, 'Indian', 'Nationality'),
  fact(FactKey.Custom, '1995-04-12', 'Date of birth'),
  fact(FactKey.Custom, '@ada', 'Twitter handle'),
];

const matcher = ProfileFieldMatcher.forProfile(FACTS, new ScopedFactResolver(FACTS, [], undefined, [home]));
const classifier = new FieldClassifier();

const matchOf = (label: string, kind = FieldKind.Text) => matcher.match(field({ label, kind }));

describe('ProfileFieldMatcher', () => {
  it.each([
    ['Mobile number', FactKey.Phone],
    ['WhatsApp number', FactKey.Phone],
    ['Cell phone', FactKey.Phone],
    ['Employer name', FactKey.CurrentCompany],
    ['Organisation', FactKey.CurrentCompany],
    ['Job title', FactKey.CurrentTitle],
    ['Designation', FactKey.CurrentTitle],
    ['Overall experience', FactKey.TotalExperienceYears],
    ['Highest degree', FactKey.HighestEducation],
    ['Qualification', FactKey.HighestEducation],
    ['College', FactKey.University],
    ['Alma mater', FactKey.University],
    ['Year of graduation', FactKey.GraduationYear],
    ['Passing year', FactKey.GraduationYear],
    ['Please enter your mail id', FactKey.Email],
  ])('reads "%s" as a saved detail', (label, key) => {
    expect(matchOf(label)).toEqual({ key });
  });

  it('matches custom facts by their own label, including small wording changes', () => {
    expect(matchOf('Nationality')).toEqual({ key: FactKey.Custom, customLabel: 'Nationality' });
    expect(matchOf('Your nationality *')).toEqual({ key: FactKey.Custom, customLabel: 'Nationality' });
    expect(matchOf('Date of birth')).toEqual({ key: FactKey.Custom, customLabel: 'Date of birth' });
    expect(matchOf('Twitter handles')).toEqual({ key: FactKey.Custom, customLabel: 'Twitter handle' });
  });

  it('covers wordings the field rules miss', () => {
    for (const label of [
      'WhatsApp number',
      'Employer name',
      'Designation',
      'Overall experience',
      'Year of graduation',
      'Please enter your mail id',
      'Nationality',
    ]) {
      expect(classifier.classify(field({ label })).kind).toBe(FieldClass.Question);
      expect(matchOf(label)).toBeDefined();
    }
  });

  it('only offers details the user has saved', () => {
    expect(matchOf('GitHub profile')).toBeUndefined();
    expect(matchOf('Portfolio link')).toBeUndefined();
  });

  it('never matches sensitive facts, even when saved', () => {
    expect(matchOf('Gender identity')).toBeUndefined();
  });

  it('leaves real questions alone', () => {
    for (const label of [
      'Tell us about a project where your designation changed',
      'Why do you want to work at our company and what excites you about this organisation?',
      'Describe how you would improve our mobile app',
      'Title',
    ]) {
      expect(matchOf(label, FieldKind.TextArea)).toBeUndefined();
    }
  });

  it('refuses to guess between two equally good details', () => {
    expect(matchOf('Country / location')).toBeUndefined();
  });
});
