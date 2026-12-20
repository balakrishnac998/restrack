import { z } from 'zod';
import type { JobSource } from '../constants/enums';
import {
  AnswerLength,
  AnswerSource,
  ApplicationStatus,
  CompBasis,
  CompPeriod,
  EffortLevel,
  FactKey,
  FactScope,
  FieldKind,
  LanguageVariant,
  NarrativeType,
  ProviderKind,
  QuestionType,
  SkillLevel,
  Tone,
  WorkMode,
} from '../constants/enums';

export const MoneyValueSchema = z.object({
  min: z.number(),
  max: z.number().optional(),
  currency: z.string().length(3),
  period: z.enum(CompPeriod),
  basis: z.enum(CompBasis),
});
export type MoneyValue = z.infer<typeof MoneyValueSchema>;

export const FactValueSchema = z.union([z.string(), MoneyValueSchema]);
export type FactValue = z.infer<typeof FactValueSchema>;

export const FactSchema = z.object({
  id: z.string(),
  key: z.enum(FactKey),
  customLabel: z.string().optional(),
  value: FactValueSchema,
  scope: z.enum(FactScope),
  scopeRef: z.string().optional(),
  updatedAt: z.number(),
});
export type Fact = z.infer<typeof FactSchema>;

export const NarrativeSchema = z.object({
  id: z.string(),
  type: z.enum(NarrativeType),
  title: z.string(),
  body: z.string(),
  tags: z.array(z.string()),
  personaId: z.string().optional(),
  updatedAt: z.number(),
});
export type Narrative = z.infer<typeof NarrativeSchema>;

export const SkillSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  group: z.string().optional(),
  years: z.number().nonnegative().optional(),
  level: z.enum(SkillLevel).optional(),
  updatedAt: z.number(),
});
export type Skill = z.infer<typeof SkillSchema>;

export const PersonaResumeSchema = z.object({
  fileId: z.string(),
  countryCode: z.string().length(2),
  regionIds: z.array(z.string()).optional(),
});
export type PersonaResume = z.infer<typeof PersonaResumeSchema>;

export const PersonaSchema = z.object({
  id: z.string(),
  name: z.string(),
  headline: z.string(),
  resumeFileId: z.string().optional(),
  countryResumes: z.array(PersonaResumeSchema).optional(),
  isDefault: z.boolean(),
});
export type Persona = z.infer<typeof PersonaSchema>;

export const RegionSchema = z.object({
  id: z.string(),
  name: z.string(),
  countryCodes: z.array(z.string()),
  instructions: z.string().optional(),
});
export type Region = z.infer<typeof RegionSchema>;

export const AddressSchema = z.object({
  id: z.string(),
  label: z.string(),
  countryCode: z.string().length(2),
  line1: z.string(),
  line2: z.string().optional(),
  city: z.string(),
  state: z.string().optional(),
  postalCode: z.string().optional(),
  phone: z.string().optional(),
  regionIds: z.array(z.string()).optional(),
  isDefault: z.boolean(),
  updatedAt: z.number(),
});
export type Address = z.infer<typeof AddressSchema>;

export const StoredFileSchema = z.object({
  id: z.string(),
  name: z.string(),
  mime: z.string(),
  dataBase64: z.string(),
  createdAt: z.number(),
});
export type StoredFile = z.infer<typeof StoredFileSchema>;

export const QuestionSchema = z.object({
  id: z.string(),
  normalizedText: z.string(),
  rawText: z.string(),
  type: z.enum(QuestionType),
  fieldKind: z.enum(FieldKind),
  options: z.array(z.string()),
  groupId: z.string(),
  firstSeenAt: z.number(),
  lastSeenAt: z.number(),
  timesSeen: z.number(),
});
export type Question = z.infer<typeof QuestionSchema>;

export const AnswerSchema = z.object({
  id: z.string(),
  questionId: z.string(),
  applicationId: z.string().optional(),
  text: z.string(),
  source: z.enum(AnswerSource),
  countryCode: z.string().optional(),
  regionId: z.string().optional(),
  company: z.string().optional(),
  pinned: z.boolean(),
  createdAt: z.number(),
});
export type Answer = z.infer<typeof AnswerSchema>;

export const SubmittedFieldSchema = z.object({
  label: z.string(),
  value: z.string(),
  kind: z.enum(FieldKind),
});
export type SubmittedField = z.infer<typeof SubmittedFieldSchema>;

export const StatusChangeSchema = z.object({
  status: z.enum(ApplicationStatus),
  at: z.number(),
  note: z.string().optional(),
});
export type StatusChange = z.infer<typeof StatusChangeSchema>;

export const JobGeographySchema = z.object({
  countryCode: z.string().optional(),
  city: z.string().optional(),
  regionId: z.string().optional(),
  workMode: z.enum(WorkMode),
});
export type JobGeography = z.infer<typeof JobGeographySchema>;

export const JobDetailsSchema = z.object({
  url: z.string(),
  title: z.string(),
  company: z.string(),
  location: z.string(),
  description: z.string(),
  geography: JobGeographySchema,
  postedSalary: MoneyValueSchema.optional(),
  sourceSite: z.string(),
});
export type JobDetails = z.infer<typeof JobDetailsSchema>;

export const ApplicationSchema = z.object({
  id: z.string(),
  job: JobDetailsSchema,
  normalizedCompany: z.string(),
  status: z.enum(ApplicationStatus),
  statusHistory: z.array(StatusChangeSchema),
  submittedFields: z.array(SubmittedFieldSchema),
  submittedCompensation: MoneyValueSchema.optional(),
  personaId: z.string().optional(),
  coverLetter: z.string().optional(),
  matchScore: z.number().optional(),
  notes: z.string(),
  createdAt: z.number(),
  appliedAt: z.number().optional(),
  updatedAt: z.number(),
  followUpAt: z.number().optional(),
  followUpNotifiedAt: z.number().optional(),
});
export type Application = z.infer<typeof ApplicationSchema>;

export const UsageRecordSchema = z.object({
  id: z.string(),
  providerProfileId: z.string(),
  model: z.string(),
  purpose: z.string(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  estimatedCostUsd: z.number().optional(),
  at: z.number(),
});
export type UsageRecord = z.infer<typeof UsageRecordSchema>;

export const BehaviourProfileSchema = z.object({
  customInstructions: z.string(),
  tone: z.enum(Tone),
  defaultLength: z.enum(AnswerLength),
  languageVariant: z.enum(LanguageVariant),
  avoidList: z.array(z.string()),
  effort: z.enum(EffortLevel),
  perQuestionType: z.partialRecord(z.enum(QuestionType), z.string()),
});
export type BehaviourProfile = z.infer<typeof BehaviourProfileSchema>;

export const ProviderProfileSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(ProviderKind),
  model: z.string(),
  baseUrl: z.string().optional(),
  azureEndpoint: z.string().optional(),
  azureDeployment: z.string().optional(),
  azureApiVersion: z.string().optional(),
  foundryResource: z.string().optional(),
});
export type ProviderProfile = z.infer<typeof ProviderProfileSchema>;

export const SiteEntrySchema = z.object({
  pattern: z.string(),
  label: z.string(),
  enabled: z.boolean(),
  isDefault: z.boolean(),
});
export type SiteEntry = z.infer<typeof SiteEntrySchema>;

export const SettingsSchema = z.object({
  activeProviderProfileId: z.string().optional(),
  activePersonaId: z.string().optional(),
  sites: z.array(SiteEntrySchema),
  behaviour: BehaviourProfileSchema,
  onboardingCompleted: z.boolean(),
});
export type Settings = z.infer<typeof SettingsSchema>;

export interface TabJobContext {
  readonly job: JobDetails;
  readonly source: JobSource;
  readonly applicationId?: string;
  readonly attachedOnUrl?: string;
  readonly editedOnUrl?: string;
}
