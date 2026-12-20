import { StepButtonKind } from '@/shared/constants/enums';
import { normalizeText } from '@/shared/utils/text';

const SUBMIT_TEXT = /\b(submit|send application|apply now|finish|complete application)\b/;
const NEXT_TEXT = /\b(next|continue|save and continue|review)\b/;
/** Wording that sounds like "next" but signs in, opens an account or pages through search results. */
const NOT_A_STEP_TEXT =
  /\b(sign in|sign up|log in|login|register|create (an )?account|with (google|apple|linkedin|facebook|microsoft|github)|page|results)\b/;

/** Tells a form's Submit button from its Next-step button by the words on it. */
export class StepButtonClassifier {
  classify(label: string): StepButtonKind {
    const text = normalizeText(label);
    if (SUBMIT_TEXT.test(text)) return StepButtonKind.Submit;
    if (NEXT_TEXT.test(text) && !NOT_A_STEP_TEXT.test(text)) return StepButtonKind.Next;
    return StepButtonKind.Other;
  }
}
