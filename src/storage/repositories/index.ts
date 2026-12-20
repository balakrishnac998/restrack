import type { Answer, Application, Question, UsageRecord } from '@/shared/types/domain';
import type { ChatSession } from '@/shared/types/chat';
import type { RestrackDb } from '../db';
import { DexieRepository } from './Repository';

export class AnswerRepository extends DexieRepository<Answer> {
  byQuestionIds(questionIds: readonly string[]): Promise<Answer[]> {
    return this.table
      .where('questionId')
      .anyOf([...questionIds])
      .toArray();
  }

  newest(limit: number): Promise<Answer[]> {
    return this.table.orderBy('createdAt').reverse().limit(limit).toArray();
  }

  byApplication(applicationId: string): Promise<Answer[]> {
    return this.table.where('applicationId').equals(applicationId).toArray();
  }

  async deleteByQuestion(questionId: string): Promise<void> {
    await this.table.where('questionId').equals(questionId).delete();
  }
}

export class QuestionRepository extends DexieRepository<Question> {
  byGroup(groupId: string): Promise<Question[]> {
    return this.table.where('groupId').equals(groupId).toArray();
  }
}

export class ApplicationRepository extends DexieRepository<Application> {
  byCompany(normalizedCompany: string): Promise<Application[]> {
    return this.table.where('normalizedCompany').equals(normalizedCompany).toArray();
  }

  async byUrl(url: string): Promise<Application | undefined> {
    return this.table.filter((application) => application.job.url === url).first();
  }

  newestFirst(): Promise<Application[]> {
    return this.table.orderBy('updatedAt').reverse().toArray();
  }
}

export class UsageRepository extends DexieRepository<UsageRecord> {
  newestFirst(): Promise<UsageRecord[]> {
    return this.table.orderBy('at').reverse().toArray();
  }
}

export class ChatSessionRepository extends DexieRepository<ChatSession> {
  newestFirst(): Promise<ChatSession[]> {
    return this.table.orderBy('updatedAt').reverse().toArray();
  }
}

export const createRepositories = (db: RestrackDb) => ({
  facts: new DexieRepository(db.facts),
  addresses: new DexieRepository(db.addresses),
  narratives: new DexieRepository(db.narratives),
  skills: new DexieRepository(db.skills),
  personas: new DexieRepository(db.personas),
  regions: new DexieRepository(db.regions),
  files: new DexieRepository(db.files),
  questions: new QuestionRepository(db.questions),
  answers: new AnswerRepository(db.answers),
  applications: new ApplicationRepository(db.applications),
  usage: new UsageRepository(db.usage),
  chatSessions: new ChatSessionRepository(db.chatSessions),
});

export type Repositories = ReturnType<typeof createRepositories>;
