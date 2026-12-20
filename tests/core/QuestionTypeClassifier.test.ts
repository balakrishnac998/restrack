import { describe, expect, it } from 'vitest';
import { QuestionType } from '@/shared/constants/enums';
import { QuestionTypeClassifier } from '@/core/questions/QuestionTypeClassifier';

const classifier = new QuestionTypeClassifier();

describe('QuestionTypeClassifier', () => {
  it.each([
    'Why Initech Systems?',
    'Why do you want to work here?',
    'Why do you want to join Acme?',
    'Why are you interested in working at Globex?',
    'Why this team?',
  ])('treats "%s" as a why-company question', (text) => {
    expect(classifier.classify(text)).toBe(QuestionType.WhyCompany);
  });

  it.each(['Why this role?', 'Why are you interested in this position?'])(
    'treats "%s" as a why-role question',
    (text) => {
      expect(classifier.classify(text)).toBe(QuestionType.WhyRole);
    },
  );

  it('leaves unrelated questions alone', () => {
    expect(classifier.classify('Describe a production incident you owned.')).toBe(QuestionType.Other);
  });
});
