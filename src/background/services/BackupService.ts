import { z } from 'zod';
import { APP_NAME, BACKUP_FORMAT_VERSION } from '@/shared/constants/app';
import {
  BACKUP_IV_BYTES,
  BACKUP_MIN_PASSPHRASE_LENGTH,
  BACKUP_PBKDF2_ITERATIONS,
  BACKUP_SALT_BYTES,
} from '@/shared/constants/limits';
import { LEGACY_SKILL_NARRATIVE_TYPE } from '@/shared/constants/skills';
import { AppError, ErrorCode } from '@/shared/errors';
import { isLegacySkillNarrative, skillsFromNarratives } from '@/core/skills/skillsFromNarratives';
import type { Logger } from '@/shared/logging/logger';
import {
  AnswerSchema,
  ApplicationSchema,
  AddressSchema,
  FactSchema,
  NarrativeSchema,
  PersonaSchema,
  ProviderProfileSchema,
  QuestionSchema,
  RegionSchema,
  SkillSchema,
  SettingsSchema,
  StoredFileSchema,
  UsageRecordSchema,
  type Narrative,
  type ProviderProfile,
  type Settings,
} from '@/shared/types/domain';
import { base64ToBytes, bytesToBase64 } from '@/shared/utils/encoding';
import type { RestrackDb } from '@/storage/db';
import type { ChromeStorageStore } from '@/storage/settings/ChromeStorageStore';
import type { SettingsService } from './SettingsService';

const BackupNarrativeSchema = NarrativeSchema.extend({
  type: z.union([NarrativeSchema.shape.type, z.literal(LEGACY_SKILL_NARRATIVE_TYPE)]),
});

const BackupDataSchema = z.object({
  settings: SettingsSchema,
  providerProfiles: z.array(ProviderProfileSchema),
  facts: z.array(FactSchema),
  addresses: z.array(AddressSchema).default([]),
  narratives: z.array(BackupNarrativeSchema),
  skills: z.array(SkillSchema).default([]),
  personas: z.array(PersonaSchema),
  regions: z.array(RegionSchema),
  files: z.array(StoredFileSchema),
  questions: z.array(QuestionSchema),
  answers: z.array(AnswerSchema),
  applications: z.array(ApplicationSchema),
  usage: z.array(UsageRecordSchema),
});
type BackupData = z.infer<typeof BackupDataSchema>;

const EnvelopeSchema = z.object({
  app: z.literal(APP_NAME),
  version: z.literal(BACKUP_FORMAT_VERSION),
  salt: z.string(),
  iv: z.string(),
  ciphertext: z.string(),
});

const KEY_LENGTH_BITS = 256;

export class BackupService {
  constructor(
    private readonly db: RestrackDb,
    private readonly settingsStore: ChromeStorageStore<Settings>,
    private readonly providerProfiles: ChromeStorageStore<ProviderProfile[]>,
    private readonly settings: SettingsService,
    private readonly logger: Logger,
  ) {}

  async export(passphrase: string): Promise<{ content: string }> {
    this.assertPassphrase(passphrase);
    const data: BackupData = {
      settings: await this.settingsStore.read(),
      providerProfiles: await this.providerProfiles.read(),
      facts: await this.db.facts.toArray(),
      addresses: await this.db.addresses.toArray(),
      narratives: await this.db.narratives.toArray(),
      skills: await this.db.skills.toArray(),
      personas: await this.db.personas.toArray(),
      regions: await this.db.regions.toArray(),
      files: await this.db.files.toArray(),
      questions: await this.db.questions.toArray(),
      answers: await this.db.answers.toArray(),
      applications: await this.db.applications.toArray(),
      usage: await this.db.usage.toArray(),
    };
    const salt = crypto.getRandomValues(new Uint8Array(BACKUP_SALT_BYTES));
    const iv = crypto.getRandomValues(new Uint8Array(BACKUP_IV_BYTES));
    const key = await this.deriveKey(passphrase, salt);
    const plaintext = new TextEncoder().encode(JSON.stringify(data));
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext));
    this.logger.info('Backup exported', { applications: data.applications.length, facts: data.facts.length });
    return {
      content: JSON.stringify({
        app: APP_NAME,
        version: BACKUP_FORMAT_VERSION,
        salt: bytesToBase64(salt),
        iv: bytesToBase64(iv),
        ciphertext: bytesToBase64(ciphertext),
      }),
    };
  }

  async import(passphrase: string, content: string): Promise<void> {
    const envelope = EnvelopeSchema.safeParse(JSON.parse(content));
    if (!envelope.success) throw new AppError(ErrorCode.Validation, 'This file is not a Restrack backup');
    const key = await this.deriveKey(passphrase, base64ToBytes(envelope.data.salt));
    let plaintext: ArrayBuffer;
    try {
      plaintext = await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: base64ToBytes(envelope.data.iv) },
        key,
        base64ToBytes(envelope.data.ciphertext),
      );
    } catch {
      throw new AppError(ErrorCode.BackupDecrypt);
    }
    const data = BackupDataSchema.parse(JSON.parse(new TextDecoder().decode(plaintext)));
    const converted = skillsFromNarratives(data.narratives, data.skills);
    const narratives = data.narratives.filter(
      (narrative): narrative is Narrative => !isLegacySkillNarrative(narrative),
    );
    const skills = [...data.skills, ...converted.skills];
    await this.db.transaction(
      'rw',
      [
        this.db.facts,
        this.db.addresses,
        this.db.narratives,
        this.db.skills,
        this.db.personas,
        this.db.regions,
        this.db.files,
        this.db.questions,
        this.db.answers,
        this.db.applications,
        this.db.usage,
      ],
      async () => {
        await Promise.all([
          this.replace(this.db.facts, data.facts),
          this.replace(this.db.addresses, data.addresses),
          this.replace(this.db.narratives, narratives),
          this.replace(this.db.skills, skills),
          this.replace(this.db.personas, data.personas),
          this.replace(this.db.regions, data.regions),
          this.replace(this.db.files, data.files),
          this.replace(this.db.questions, data.questions),
          this.replace(this.db.answers, data.answers),
          this.replace(this.db.applications, data.applications),
          this.replace(this.db.usage, data.usage),
        ]);
      },
    );
    await this.providerProfiles.write(data.providerProfiles);
    await this.settings.update(data.settings);
    this.logger.info('Backup imported', { applications: data.applications.length, facts: data.facts.length });
  }

  private async replace<T>(
    table: { clear(): Promise<void>; bulkPut(items: T[]): Promise<unknown> },
    items: T[],
  ): Promise<void> {
    await table.clear();
    await table.bulkPut(items);
  }

  private assertPassphrase(passphrase: string): void {
    if (passphrase.length < BACKUP_MIN_PASSPHRASE_LENGTH) {
      throw new AppError(
        ErrorCode.Validation,
        `Use a passphrase of at least ${BACKUP_MIN_PASSPHRASE_LENGTH} characters`,
      );
    }
  }

  private async deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>): Promise<CryptoKey> {
    const material = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(passphrase),
      'PBKDF2',
      false,
      ['deriveKey'],
    );
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: BACKUP_PBKDF2_ITERATIONS, hash: 'SHA-256' },
      material,
      { name: 'AES-GCM', length: KEY_LENGTH_BITS },
      false,
      ['encrypt', 'decrypt'],
    );
  }
}
