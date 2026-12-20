import type { FactKey } from '@/shared/constants/enums';
import { factDefinitionFor } from '@/shared/constants/facts';
import type { FieldDescriptor } from '@/shared/types/fill';
import { normalizeText } from '@/shared/utils/text';
import { FACT_RULES } from './fieldRules';

const NEVER_AI_RULES = FACT_RULES.filter((rule) => factDefinitionFor(rule.key).neverAiAnswered);
/** Topics the fact rules don't phrase as questions but that still must come from the user. */
const SENSITIVE_TOPICS =
  /\b(salary|ctc|compensation|visa|citizen(ship)?|immigration|criminal|convict(ion|ed)?|religio(n|us))\b/;

/**
 * Decides whether a field asks for something a model must never answer (work authorisation,
 * demographics, pay). It checks the matched fact first, then the field's own wording, so a question
 * the classifier filed as open-ended is still caught.
 */
export class SensitiveFieldGuard {
  isSensitive(field: FieldDescriptor, factKey?: FactKey): boolean {
    if (factKey && factDefinitionFor(factKey).neverAiAnswered) return true;
    const text = normalizeText(`${field.label} ${field.name} ${field.placeholder}`);
    return SENSITIVE_TOPICS.test(text) || NEVER_AI_RULES.some((rule) => rule.pattern.test(text));
  }
}
