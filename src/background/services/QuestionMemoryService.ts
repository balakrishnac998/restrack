import type { AnswerSource, FieldKind } from '@/shared/constants/enums';
import { WRITING_SAMPLE_SCAN_LIMIT } from '@/shared/constants/limits';
import type { Logger } from '@/shared/logging/logger';
import { DataTopic, type QuestionWithAnswers } from '@/shared/messaging/contracts';
import type { Answer, JobGeography, Question } from '@/shared/types/domain';
import { newId, now } from '@/shared/utils/ids';
import { QuestionMatcher } from '@/core/questions/QuestionMatcher';
import type { QuestionTypeClassifier } from '@/core/questions/QuestionTypeClassifier';
import type { AnswerRepository, QuestionRepository } from '@/storage/repositories';
import type { Broadcaster } from '../infra/Broadcaster';

export interface RecallResult {
  readonly question: Question;
  readonly answers: readonly Answer[];
}

export interface RecordAnswerInput {
  readonly label: string;
  readonly fieldKind: FieldKind;
  readonly options: readonly string[];
  readonly text: string;
  readonly source: AnswerSource;
  readonly company?: string;
  readonly geography?: JobGeography;
  readonly applicationId?: string;
}

export class QuestionMemoryService {
  private readonly matcher = new QuestionMatcher();

  constructor(
    private readonly questions: QuestionRepository,
    private readonly answers: AnswerRepository,
    private readonly classifier: QuestionTypeClassifier,
    private readonly broadcaster: Broadcaster,
    private readonly logger: Logger,
  ) {}

  recentAnswers(): Promise<Answer[]> {
    return this.answers.newest(WRITING_SAMPLE_SCAN_LIMIT);
  }

  async recall(
    label: string,
    company: string | undefined,
    geography: JobGeography | undefined,
  ): Promise<RecallResult | undefined> {
    const normalized = QuestionMatcher.normalize(label, company);
    const match = this.matcher.best(normalized, await this.questions.list());
    if (!match) return undefined;
    const groupQuestions = await this.questions.byGroup(match.question.groupId);
    const answers = await this.answers.byQuestionIds(groupQuestions.map((question) => question.id));
    const ranked = this.matcher.rankAnswers(answers, {
      ...(geography?.countryCode ? { countryCode: geography.countryCode } : {}),
      ...(geography?.regionId ? { regionId: geography.regionId } : {}),
    });
    this.logger.debug('Question recalled', { score: match.score, answers: ranked.length });
    return { question: match.question, answers: ranked };
  }

  async record(input: RecordAnswerInput): Promise<Answer | undefined> {
    if (!input.text.trim() || !input.label.trim()) return undefined;
    const question = await this.upsertQuestion(input);
    const answer: Answer = {
      id: newId(),
      questionId: question.id,
      text: input.text.trim(),
      source: input.source,
      pinned: false,
      createdAt: now(),
      ...(input.applicationId ? { applicationId: input.applicationId } : {}),
      ...(input.company ? { company: input.company } : {}),
      ...(input.geography?.countryCode ? { countryCode: input.geography.countryCode } : {}),
      ...(input.geography?.regionId ? { regionId: input.geography.regionId } : {}),
    };
    await this.answers.put(answer);
    this.broadcaster.notify(DataTopic.Questions);
    return answer;
  }

  async list(): Promise<QuestionWithAnswers[]> {
    const [questions, answers] = await Promise.all([this.questions.list(), this.answers.list()]);
    const byQuestion = new Map<string, Answer[]>();
    for (const answer of answers)
      byQuestion.set(answer.questionId, [...(byQuestion.get(answer.questionId) ?? []), answer]);
    return questions
      .map((question) => ({
        question,
        answers: (byQuestion.get(question.id) ?? []).sort(
          (a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt - a.createdAt,
        ),
      }))
      .sort((a, b) => b.question.lastSeenAt - a.question.lastSeenAt);
  }

  async saveAnswer(answer: Answer): Promise<Answer> {
    await this.answers.put(answer);
    this.broadcaster.notify(DataTopic.Questions);
    return answer;
  }

  async deleteAnswer(id: string): Promise<void> {
    await this.answers.delete(id);
    this.broadcaster.notify(DataTopic.Questions);
  }

  async deleteQuestion(id: string): Promise<void> {
    await this.answers.deleteByQuestion(id);
    await this.questions.delete(id);
    this.broadcaster.notify(DataTopic.Questions);
  }

  async search(query: string, limit: number): Promise<QuestionWithAnswers[]> {
    const normalized = QuestionMatcher.normalize(query);
    const all = await this.list();
    return all
      .map((entry) => ({ entry, score: this.matcher.best(normalized, [entry.question], 0)?.score ?? 0 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(({ entry }) => entry);
  }

  private async upsertQuestion(input: RecordAnswerInput): Promise<Question> {
    const normalized = QuestionMatcher.normalize(input.label, input.company);
    const existing = await this.questions.list();
    const exact = existing.find((question) => question.normalizedText === normalized);
    if (exact) {
      const updated: Question = { ...exact, lastSeenAt: now(), timesSeen: exact.timesSeen + 1 };
      await this.questions.put(updated);
      return updated;
    }
    const question: Question = {
      id: newId(),
      normalizedText: normalized,
      rawText: input.label.trim(),
      type: this.classifier.classify(input.label),
      fieldKind: input.fieldKind,
      options: [...input.options],
      groupId: this.matcher.groupFor(normalized, existing) ?? newId(),
      firstSeenAt: now(),
      lastSeenAt: now(),
      timesSeen: 1,
    };
    await this.questions.put(question);
    return question;
  }
}
