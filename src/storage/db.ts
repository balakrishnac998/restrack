import Dexie, { type EntityTable } from 'dexie';
import { DB_NAME } from '@/shared/constants/app';
import type {
  Address,
  Answer,
  Application,
  Fact,
  Narrative,
  Persona,
  Question,
  Region,
  Skill,
  StoredFile,
  UsageRecord,
} from '@/shared/types/domain';
import type { ChatSession } from '@/shared/types/chat';
import { addressFromFacts } from '@/core/profile/addressFromFacts';
import { skillsFromNarratives } from '@/core/skills/skillsFromNarratives';

export class RestrackDb extends Dexie {
  facts!: EntityTable<Fact, 'id'>;
  addresses!: EntityTable<Address, 'id'>;
  narratives!: EntityTable<Narrative, 'id'>;
  skills!: EntityTable<Skill, 'id'>;
  personas!: EntityTable<Persona, 'id'>;
  regions!: EntityTable<Region, 'id'>;
  files!: EntityTable<StoredFile, 'id'>;
  questions!: EntityTable<Question, 'id'>;
  answers!: EntityTable<Answer, 'id'>;
  applications!: EntityTable<Application, 'id'>;
  usage!: EntityTable<UsageRecord, 'id'>;
  chatSessions!: EntityTable<ChatSession, 'id'>;

  constructor(name = DB_NAME) {
    super(name);
    this.version(1).stores({
      facts: 'id, key, scope, scopeRef',
      narratives: 'id, type, personaId',
      personas: 'id',
      regions: 'id',
      files: 'id',
      questions: 'id, normalizedText, groupId, type',
      answers: 'id, questionId, applicationId, createdAt',
      applications: 'id, normalizedCompany, status, createdAt, updatedAt',
      usage: 'id, at, providerProfileId',
      chatSessions: 'id, updatedAt',
    });
    this.version(2)
      .stores({ addresses: 'id, countryCode' })
      .upgrade(async (transaction) => {
        const facts = transaction.table<Fact, string>('facts');
        const { address, addressFactIds } = addressFromFacts(await facts.toArray());
        if (!address?.countryCode) return;
        await transaction.table<Address, string>('addresses').put(address);
        await facts.bulkDelete([...addressFactIds]);
      });
    this.version(3)
      .stores({ skills: 'id, name' })
      .upgrade(async (transaction) => {
        const narratives = transaction.table<Narrative, string>('narratives');
        const { skills, narrativeIds } = skillsFromNarratives(await narratives.toArray(), []);
        await transaction.table<Skill, string>('skills').bulkPut(skills);
        await narratives.bulkDelete([...narrativeIds]);
      });
  }
}

export type TableName =
  | 'facts'
  | 'addresses'
  | 'narratives'
  | 'skills'
  | 'personas'
  | 'regions'
  | 'files'
  | 'questions'
  | 'answers'
  | 'applications'
  | 'usage'
  | 'chatSessions';

export const ALL_TABLES: readonly TableName[] = [
  'facts',
  'addresses',
  'narratives',
  'skills',
  'personas',
  'regions',
  'files',
  'questions',
  'answers',
  'applications',
  'usage',
  'chatSessions',
];
