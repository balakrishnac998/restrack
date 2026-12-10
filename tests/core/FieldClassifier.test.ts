import { describe, expect, it } from 'vitest';
import { FactKey, FieldKind } from '@/shared/constants/enums';
import { FieldClass, FieldClassifier } from '@/core/classification/FieldClassifier';
import { field } from '../fixtures';

const classifier = new FieldClassifier();

describe('FieldClassifier', () => {
  it.each([
    ['First name', FactKey.FirstName],
    ['Email address', FactKey.Email],
    ['Phone number', FactKey.Phone],
    ['LinkedIn profile', FactKey.LinkedInUrl],
  ])('maps "%s" to a fact', (label, key) => {
    expect(classifier.classify(field({ label }))).toEqual({ kind: FieldClass.Fact, key });
  });

  it('tells address line 1 and line 2 apart', () => {
    expect(classifier.classify(field({ label: 'Address line 1' }))).toEqual({
      kind: FieldClass.Fact,
      key: FactKey.AddressLine,
    });
    expect(classifier.classify(field({ label: 'Address line 2' }))).toEqual({
      kind: FieldClass.Fact,
      key: FactKey.AddressLine2,
    });
    expect(classifier.classify(field({ label: 'Apartment, suite, etc.' }))).toEqual({
      kind: FieldClass.Fact,
      key: FactKey.AddressLine2,
    });
  });

  it('uses autocomplete when the label is unhelpful', () => {
    expect(classifier.classify(field({ label: 'Field 3', autocomplete: 'email' }))).toEqual({
      kind: FieldClass.Fact,
      key: FactKey.Email,
    });
  });

  it('treats long free-text prompts as questions even when they mention a fact word', () => {
    const result = classifier.classify(
      field({
        label: 'Tell us about a time your email communication changed an outcome',
        kind: FieldKind.TextArea,
      }),
    );
    expect(result.kind).toBe(FieldClass.Question);
  });

  it('still recognises sponsorship asked as a long sentence', () => {
    const result = classifier.classify(
      field({
        label: 'Will you now or in the future require visa sponsorship to work here?',
        kind: FieldKind.RadioGroup,
      }),
    );
    expect(result).toEqual({ kind: FieldClass.Fact, key: FactKey.RequiresSponsorship });
  });

  it('treats a residency question about work authorization as the fact', () => {
    const result = classifier.classify(
      field({
        label: 'Are you currently a resident of one of the EU countries with valid work authorization?',
        kind: FieldKind.Select,
      }),
    );
    expect(result).toEqual({ kind: FieldClass.Fact, key: FactKey.WorkAuthorization });
  });

  it('routes cover letters to questions', () => {
    expect(classifier.classify(field({ label: 'Cover letter', kind: FieldKind.TextArea })).kind).toBe(
      FieldClass.Question,
    );
  });

  it('recognises resume uploads and skips other files', () => {
    expect(classifier.classify(field({ label: 'Resume/CV', kind: FieldKind.File })).kind).toBe(
      FieldClass.Resume,
    );
    expect(classifier.classify(field({ label: 'Transcript', kind: FieldKind.File })).kind).toBe(
      FieldClass.Skip,
    );
  });

  it('never ticks consent boxes', () => {
    expect(
      classifier.classify(field({ label: 'I agree to the privacy policy', kind: FieldKind.Checkbox })).kind,
    ).toBe(FieldClass.Skip);
  });

  it('skips unlabeled fields', () => {
    expect(classifier.classify(field({})).kind).toBe(FieldClass.Skip);
  });
});
