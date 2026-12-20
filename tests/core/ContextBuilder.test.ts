import { describe, expect, it } from 'vitest';
import { AnswerSource } from '@/shared/constants/enums';
import { WRITING_SAMPLE_MAX_CHARS, WRITING_SAMPLE_MIN_CHARS } from '@/shared/constants/limits';
import type { Answer } from '@/shared/types/domain';
import { ContextBuilder } from '@/core/context/ContextBuilder';

const longText = (seed: string) => `${seed} ${'detail '.repeat(WRITING_SAMPLE_MIN_CHARS / 7 + 1)}`.trim();

const answer = (id: string, text: string, source: AnswerSource, createdAt: number): Answer => ({
  id,
  questionId: `q-${id}`,
  text,
  source,
  pinned: false,
  createdAt,
});

const build = (recentAnswers: readonly Answer[], pastAnswers: readonly Answer[] = []) =>
  new ContextBuilder().build('Why us?', undefined, {
    facts: [],
    addresses: [],
    narratives: [],
    skills: [],
    regions: [],
    pastAnswers,
    recentAnswers,
  });

describe('ContextBuilder writing samples', () => {
  it('uses only longer answers the applicant wrote or edited, newest first', () => {
    const samples = build([
      answer('old', longText('old'), AnswerSource.Manual, 1),
      answer('ai', longText('ai'), AnswerSource.AI, 5),
      answer('short', 'Too short.', AnswerSource.Manual, 6),
      answer('edited', longText('edited'), AnswerSource.AIEdited, 4),
      answer('new', longText('new'), AnswerSource.Manual, 3),
    ]).writingSamples;
    expect(samples.map((sample) => sample.id)).toEqual(['edited', 'new', 'old']);
  });

  it('skips duplicates and answers already shown as past answers', () => {
    const shared = longText('shared');
    const samples = build(
      [
        answer('a', shared, AnswerSource.Manual, 3),
        answer('b', longText('other'), AnswerSource.Manual, 2),
        answer('c', longText('other'), AnswerSource.Manual, 1),
      ],
      [answer('past', shared, AnswerSource.Manual, 0)],
    ).writingSamples;
    expect(samples.map((sample) => sample.id)).toEqual(['b']);
  });

  it('shortens very long samples', () => {
    const [sample] = build([
      answer('long', 'word '.repeat(WRITING_SAMPLE_MAX_CHARS), AnswerSource.Manual, 1),
    ]).writingSamples;
    expect(sample?.text.length).toBeLessThanOrEqual(WRITING_SAMPLE_MAX_CHARS + 1);
  });
});
