import { QUESTION_GROUP_THRESHOLD, QUESTION_MATCH_THRESHOLD } from '@/shared/constants/limits';
import type { Answer, Question } from '@/shared/types/domain';
import { normalizeCompany, normalizeText, textSimilarity } from '@/shared/utils/text';

export interface QuestionMatch {
  readonly question: Question;
  readonly score: number;
}

export interface AnswerRankingContext {
  readonly countryCode?: string;
  readonly regionId?: string;
}

const COMPANY_PLACEHOLDER = 'the company';
const PINNED_BONUS = 1;
const SAME_COUNTRY_BONUS = 0.5;
const SAME_REGION_BONUS = 0.3;
const RECENCY_WEIGHT = 1e-13;

export class QuestionMatcher {
  static normalize(text: string, company?: string): string {
    const normalized = normalizeText(text);
    const normalizedCompany = company ? normalizeCompany(company) : '';
    return normalizedCompany ? normalized.replaceAll(normalizedCompany, COMPANY_PLACEHOLDER) : normalized;
  }

  best(
    normalized: string,
    questions: readonly Question[],
    threshold = QUESTION_MATCH_THRESHOLD,
  ): QuestionMatch | undefined {
    let best: QuestionMatch | undefined;
    for (const question of questions) {
      if (question.normalizedText === normalized) return { question, score: 1 };
      const score = textSimilarity(normalized, question.normalizedText);
      if (score >= threshold && (!best || score > best.score)) best = { question, score };
    }
    return best;
  }

  groupFor(normalized: string, questions: readonly Question[]): string | undefined {
    return this.best(normalized, questions, QUESTION_GROUP_THRESHOLD)?.question.groupId;
  }

  rankAnswers(answers: readonly Answer[], context: AnswerRankingContext): Answer[] {
    const score = (answer: Answer): number =>
      (answer.pinned ? PINNED_BONUS : 0) +
      (context.countryCode && answer.countryCode === context.countryCode ? SAME_COUNTRY_BONUS : 0) +
      (context.regionId && answer.regionId === context.regionId ? SAME_REGION_BONUS : 0) +
      answer.createdAt * RECENCY_WEIGHT;
    return [...answers].sort((a, b) => score(b) - score(a));
  }
}
