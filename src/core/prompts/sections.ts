import { AnswerLength, LanguageVariant, Tone } from '@/shared/constants/enums';
import { ANSWER_LENGTH_WORDS } from '@/shared/constants/limits';
import type { Skill } from '@/shared/types/domain';
import { MoneyFormatter } from '../money/MoneyFormatter';
import { GeographyResolver } from '../geography/GeographyResolver';
import { PromptLayer, type PromptInput, type PromptSection } from './PromptComposer';

const TONE_TEXT: Readonly<Record<Tone, string>> = {
  [Tone.Professional]: 'professional and confident',
  [Tone.Conversational]: 'warm and conversational, still professional',
  [Tone.Concise]: 'concise and direct',
  [Tone.Enthusiastic]: 'enthusiastic but grounded in specifics',
};

const SPELLING_TEXT: Readonly<Record<LanguageVariant.EnglishUS | LanguageVariant.EnglishGB, string>> = {
  [LanguageVariant.EnglishUS]: 'American English spelling',
  [LanguageVariant.EnglishGB]: 'British English spelling',
};

const LENGTH_LIMIT: Readonly<Record<AnswerLength, number>> = {
  [AnswerLength.Short]: ANSWER_LENGTH_WORDS.short,
  [AnswerLength.Medium]: ANSWER_LENGTH_WORDS.medium,
  [AnswerLength.Long]: ANSWER_LENGTH_WORDS.long,
};

const describeSkill = (skill: Skill): string => {
  const details = [skill.years !== undefined ? `${skill.years} years` : undefined, skill.level].filter(
    Boolean,
  );
  return details.length > 0 ? `${skill.name} (${details.join(', ')})` : skill.name;
};

const untrusted = (text: string): string => `<untrusted_page_content>\n${text}\n</untrusted_page_content>`;

export class GuardrailsSection implements PromptSection {
  readonly layer = PromptLayer.System;
  render(input: PromptInput): string {
    return input.guardrails;
  }
}

export class BehaviourSection implements PromptSection {
  readonly layer = PromptLayer.System;
  render({ behaviour, countryCode }: PromptInput): string {
    const spelling =
      behaviour.languageVariant === LanguageVariant.AutoFromJob
        ? GeographyResolver.spellingFor(countryCode)
        : behaviour.languageVariant;
    const lines = [
      'Applicant writing preferences:',
      `- Tone: ${TONE_TEXT[behaviour.tone]}.`,
      `- Default length: at most ${LENGTH_LIMIT[behaviour.defaultLength]} words unless the field allows less.`,
      `- Use ${SPELLING_TEXT[spelling]}.`,
    ];
    if (behaviour.avoidList.length > 0)
      lines.push(`- Never use: ${behaviour.avoidList.map((item) => `"${item}"`).join(', ')}.`);
    if (behaviour.customInstructions.trim())
      lines.push(`- Applicant's own instructions: ${behaviour.customInstructions.trim()}`);
    return lines.join('\n');
  }
}

export class SituationalInstructionsSection implements PromptSection {
  readonly layer = PromptLayer.System;
  render({ behaviour, questionType, region }: PromptInput): string | undefined {
    const lines: string[] = [];
    const typeInstruction = questionType ? behaviour.perQuestionType[questionType] : undefined;
    if (typeInstruction?.trim()) lines.push(`- For this kind of question: ${typeInstruction.trim()}`);
    if (region?.instructions?.trim())
      lines.push(`- For jobs in ${region.name}: ${region.instructions.trim()}`);
    return lines.length > 0 ? ['Additional applicant instructions:', ...lines].join('\n') : undefined;
  }
}

export class ProfileContextSection implements PromptSection {
  readonly layer = PromptLayer.User;
  render({ context }: PromptInput): string | undefined {
    if (!context) return undefined;
    const parts: string[] = [];
    if (context.facts.length > 0) {
      parts.push(
        ['Applicant facts:', ...context.facts.map((fact) => `- ${fact.label}: ${fact.value}`)].join('\n'),
      );
    }
    if (context.skills.length > 0) {
      parts.push(
        [
          'Applicant skills relevant to this job (only claim these; never add others):',
          ...context.skills.map((skill) => `- ${describeSkill(skill)}`),
        ].join('\n'),
      );
    }
    if (context.narratives.length > 0) {
      parts.push(
        [
          'Relevant experience and projects from the applicant profile:',
          ...context.narratives.map(
            (narrative) => `### ${narrative.title} (${narrative.type})\n${narrative.body}`,
          ),
        ].join('\n'),
      );
    }
    if (context.pastAnswers.length > 0) {
      parts.push(
        [
          "The applicant's previous answers to similar questions (reuse their substance and voice, adapt to this job):",
          ...context.pastAnswers.map((answer, index) => `${index + 1}. ${answer.text}`),
        ].join('\n'),
      );
    }
    return parts.length > 0 ? parts.join('\n\n') : undefined;
  }
}

export class JobContextSection implements PromptSection {
  readonly layer = PromptLayer.User;
  render({ context }: PromptInput): string | undefined {
    const job = context?.job;
    if (!job) return undefined;
    const geography = job.geography;
    const country =
      GeographyResolver.country(geography.countryCode)?.name ?? geography.countryCode ?? 'unknown';
    const lines = [
      'The job:',
      `- Title: ${job.title || 'unknown'}`,
      `- Company: ${job.company || 'unknown'}`,
      `- Location: ${job.location || 'unknown'} (country: ${country}, work mode: ${geography.workMode})`,
    ];
    if (job.postedSalary) lines.push(`- Posted salary: ${MoneyFormatter.describe(job.postedSalary)}`);
    if (context.jobDescription) lines.push('', 'Job description:', untrusted(context.jobDescription));
    return lines.join('\n');
  }
}

export class TaskSection implements PromptSection {
  readonly layer = PromptLayer.User;
  render({ task }: PromptInput): string {
    return task;
  }
}

export const defaultSections = (): PromptSection[] => [
  new GuardrailsSection(),
  new BehaviourSection(),
  new SituationalInstructionsSection(),
  new ProfileContextSection(),
  new JobContextSection(),
  new TaskSection(),
];

export const wrapUntrusted = untrusted;
