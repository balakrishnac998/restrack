import { QuestionType } from '@/shared/constants/enums';
import { normalizeText } from '@/shared/utils/text';

const TYPE_PATTERNS: ReadonlyArray<readonly [QuestionType, RegExp]> = [
  [QuestionType.CoverLetter, /\bcover letter\b/],
  [
    QuestionType.WhyCompany,
    /\bwhy\b.*\b(join|work (at|for|with|here)|interested in (joining|working)|us|company|team)\b|\bwhat (excites|attracts|interests) you about (us|our|the company)\b|^why (?!.*\b(role|position|job)\b)[\w .&'-]{1,40}$/,
  ],
  [
    QuestionType.WhyRole,
    /\bwhy\b.*\b(role|position|this job|apply|applying)\b|\binterest(ed)? in (this|the) (role|position)\b/,
  ],
  [
    QuestionType.AboutYou,
    /\b(tell us about yourself|about you|introduce yourself|summary|describe yourself)\b/,
  ],
  [QuestionType.Strengths, /\bstrength/],
  [QuestionType.Weakness, /\bweakness|area(s)? (of|for) (improvement|growth)\b/],
  [QuestionType.Conflict, /\b(conflict|disagree|disagreement|difficult (colleague|stakeholder|situation))\b/],
  [QuestionType.Leadership, /\b(lead|leadership|led|mentor|managed a team)\b/],
  [QuestionType.Project, /\b(project|built|proudest|accomplishment|achievement|challenging problem)\b/],
  [QuestionType.Salary, /\b(salary|compensation|ctc|pay expectation)\b/],
  [QuestionType.Availability, /\b(notice period|start date|availability|when can you (start|join))\b/],
];

export class QuestionTypeClassifier {
  classify(text: string): QuestionType {
    const normalized = normalizeText(text);
    for (const [type, pattern] of TYPE_PATTERNS) if (pattern.test(normalized)) return type;
    return QuestionType.Other;
  }
}
