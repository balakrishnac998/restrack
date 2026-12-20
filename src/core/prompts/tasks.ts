import { z } from 'zod';
import { CHOICE_FIELD_KINDS } from '@/shared/constants/fields';
import type { FactKey } from '@/shared/constants/enums';
import { CompPeriod, FieldKind, NarrativeType, WorkMode } from '@/shared/constants/enums';
import { FACT_DEFINITIONS } from '@/shared/constants/facts';
import type { FieldDescriptor } from '@/shared/types/fill';
import { OptionMatcher } from '../options/OptionMatcher';
import { wrapUntrusted } from './sections';

const fieldConstraints = (field: FieldDescriptor): string[] => {
  const lines: string[] = [];
  const options = OptionMatcher.selectable(field.options);
  if (CHOICE_FIELD_KINDS.has(field.kind) && options.length > 0) {
    lines.push(
      `- This is a choice field. Reply with exactly one of these options, copied verbatim: ${options.map((option) => `"${option}"`).join(', ')}`,
    );
  }
  if (field.maxLength) lines.push(`- Hard limit: ${field.maxLength} characters.`);
  if (field.kind === FieldKind.Text)
    lines.push('- This is a single-line field: one or two sentences at most.');
  return lines;
};

export const draftAnswerTask = (field: FieldDescriptor, instruction?: string): string =>
  [
    "Write the applicant's answer to this application question.",
    '',
    `Question: ${wrapUntrusted(field.label || field.placeholder || field.name)}`,
    ...fieldConstraints(field),
    ...(instruction?.trim() ? [`- Applicant's request for this answer: ${instruction.trim()}`] : []),
    '',
    'Output only the text that goes into the field: no tips, notes, headings, markdown or alternatives.',
  ].join('\n');

export const coverLetterTask = (): string =>
  [
    'Write a cover letter from the applicant for this job.',
    '- 3 short paragraphs, under 300 words.',
    '- Open with the specific reason for applying, taken from the job description. Never open with "I am writing to apply".',
    '- Connect one or two concrete pieces of experience to what the job needs, told plainly rather than as résumé bullets.',
    '- End with one plain sentence. No "I look forward to the opportunity" or similar stock closings.',
    '- Sign off with the applicant’s name if it is in the profile.',
  ].join('\n');

export const explainGapsTask = (missing: readonly string[]): string =>
  [
    'The job description emphasises these keywords that do not appear in the applicant profile:',
    missing.join(', '),
    '',
    'In at most 6 bullet points: say which gaps matter most for this role, and for each one either point to related experience already in the profile or suggest what the applicant could add to the profile if it is true. Do not invent experience.',
  ].join('\n');

const nullableString = z.string().nullable();

export const JobExtractionSchema = z.strictObject({
  title: nullableString,
  company: nullableString,
  location: nullableString,
  countryCode: nullableString.describe(
    'ISO 3166-1 alpha-2 country code of the job location, or null if unclear',
  ),
  workMode: z.enum(WorkMode),
  salaryMin: z.number().nullable(),
  salaryMax: z.number().nullable(),
  salaryCurrency: nullableString.describe('ISO 4217 code'),
  salaryPeriod: z.enum(CompPeriod).nullable(),
});
export type JobExtraction = z.infer<typeof JobExtractionSchema>;

export const extractJobTask = (pageText: string): string =>
  [
    'Extract the job posting details from this page text. Use null for anything not stated.',
    wrapUntrusted(pageText),
  ].join('\n\n');

const RESUME_FACT_KEYS = FACT_DEFINITIONS.filter((definition) => !definition.neverAiAnswered).map(
  (definition) => definition.key,
);

export const ResumeExtractionSchema = z.strictObject({
  facts: z.array(
    z.strictObject({
      key: z.enum(RESUME_FACT_KEYS as [FactKey, ...FactKey[]]),
      value: z.string(),
    }),
  ),
  narratives: z.array(
    z.strictObject({
      type: z.enum(NarrativeType),
      title: z.string(),
      body: z.string(),
      tags: z.array(z.string()),
    }),
  ),
  skills: z.array(
    z.strictObject({
      name: z.string(),
      group: z.string(),
    }),
  ),
});
export type ResumeExtraction = z.infer<typeof ResumeExtractionSchema>;

export const extractResumeTask = (resumeText: string): string =>
  [
    'Extract profile data from this resume. Cover every section of the resume; skip nothing.',
    '- facts: only values explicitly present (name, contact details, address, links, current company and title, total years of experience, highest education, university, graduation year).',
    '- narratives, one entry each:',
    '  - about: the summary or objective, as written. If there is none, omit it.',
    '  - experience: every role, title "Title — Company, Location (start – end)", body with every bullet as written, one per line.',
    '  - project: every project listed in its own section, title "Name (dates)", body with what was built, the stack and the results.',
    '  - education: every degree, title "Degree, Field — Institution (years)", body with grade, honours and coursework if listed.',
    '  - achievement: every certification, award, publication, patent or talk, title the name and issuer, body the date and details.',
    '- skills: every individual skill, tool, language, framework, platform and competency, one entry each (for example "Kafka", "Spring Boot", "PostgreSQL"). Group is the heading it appears under in the resume (for example "Cloud & DevOps"), or "" if none. Spoken languages use the group "Spoken languages". Split "Django / DRF" into separate skills only when they are separate technologies.',
    '- Keep wording faithful. Do not embellish, merge or summarise away details.',
    '- tags: 3–8 lowercase keywords per narrative (technologies, domains).',
    wrapUntrusted(resumeText),
  ].join('\n\n');
