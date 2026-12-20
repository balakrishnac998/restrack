import { QuestionType } from '@/shared/constants/enums';

const ONE_STORY =
  "Tell one story: the situation in a sentence, what the applicant personally did and decided, and how it turned out. Include one concrete detail from the profile, such as a constraint, a decision or a trade-off. Don't end with a lesson or a summary.";

/** Built-in guidance per question type. The applicant's own per-type instructions are added after these. */
export const DEFAULT_QUESTION_GUIDANCE: Readonly<Partial<Record<QuestionType, string>>> = {
  [QuestionType.WhyCompany]:
    "Start from one specific thing in the job description (a product, a customer problem, a technical challenge) and say plainly why it interests the applicant. Then connect one piece of their experience to it. Pick the experience that fits this job, not their best-known achievement. Don't praise the company, and don't end with what the applicant wants to do or would bring.",
  [QuestionType.WhyRole]:
    "Name what this role actually involves, from the job description, and why the applicant wants that work now. Connect one piece of their experience to it. Don't end with what the applicant would bring.",
  [QuestionType.AboutYou]:
    'Say what the applicant does and is best at in a sentence, then back it with one example. No career history walk-through.',
  [QuestionType.Strengths]: 'Make one claim and back it with one example.',
  [QuestionType.Weakness]:
    "Name a real, specific weakness and what the applicant does about it. Don't disguise a strength as a weakness.",
  [QuestionType.Conflict]: ONE_STORY,
  [QuestionType.Project]: ONE_STORY,
  [QuestionType.Leadership]: ONE_STORY,
};
