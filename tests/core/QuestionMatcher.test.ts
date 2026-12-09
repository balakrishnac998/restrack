import { describe, expect, it } from 'vitest';
import { AnswerSource } from '@/shared/constants/enums';
import type { Answer } from '@/shared/types/domain';
import { QuestionMatcher } from '@/core/questions/QuestionMatcher';
import { question } from '../fixtures';

const matcher = new QuestionMatcher();

const answer = (id: string, overrides: Partial<Answer>): Answer => ({
  id,
  questionId: 'q',
  text: id,
  source: AnswerSource.Manual,
  pinned: false,
  createdAt: 0,
  ...overrides,
});

describe('QuestionMatcher', () => {
  it('masks the company so the same question matches across employers', () => {
    const acme = QuestionMatcher.normalize('Why do you want to work at Acme?', 'Acme Inc.');
    const globex = QuestionMatcher.normalize('Why do you want to work at Globex?', 'Globex');
    expect(acme).toBe(globex);
  });

  it('finds a close earlier question', () => {
    const known = [
      question('q1', QuestionMatcher.normalize('Why are you interested in this role?')),
      question('q2', 'what is your notice period'),
    ];
    const result = matcher.best(QuestionMatcher.normalize('Why are you interested in this position?'), known);
    expect(result?.question.id).toBe('q1');
  });

  it('ignores unrelated questions', () => {
    const known = [question('q1', 'what is your notice period')];
    expect(
      matcher.best(QuestionMatcher.normalize('Describe a difficult bug you fixed'), known),
    ).toBeUndefined();
  });

  it('ranks pinned and same-country answers first', () => {
    const ranked = matcher.rankAnswers(
      [
        answer('old', { createdAt: 1 }),
        answer('in', { countryCode: 'IN', createdAt: 2 }),
        answer('pinned', { pinned: true }),
      ],
      { countryCode: 'IN' },
    );
    expect(ranked.map((entry) => entry.id)).toEqual(['pinned', 'in', 'old']);
  });
});
