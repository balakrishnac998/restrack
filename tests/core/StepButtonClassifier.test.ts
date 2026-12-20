import { describe, expect, it } from 'vitest';
import { StepButtonKind } from '@/shared/constants/enums';
import { StepButtonClassifier } from '@/core/navigation/StepButtonClassifier';

describe('StepButtonClassifier', () => {
  const classifier = new StepButtonClassifier();

  it.each(['Next', 'Continue', 'Save and continue', 'Review your application', 'Continue to next step'])(
    'treats "%s" as Next',
    (label) => expect(classifier.classify(label)).toBe(StepButtonKind.Next),
  );

  it.each(['Submit application', 'Submit', 'Send application', 'Apply now', 'Finish'])(
    'treats "%s" as Submit',
    (label) => expect(classifier.classify(label)).toBe(StepButtonKind.Submit),
  );

  it.each([
    'Continue with Google',
    'Sign in to continue',
    'Next page',
    'Create an account and continue',
    'Back',
    'Cancel',
  ])('never treats "%s" as a form step', (label) =>
    expect(classifier.classify(label)).toBe(StepButtonKind.Other),
  );

  it('prefers Submit when a button says both', () => {
    expect(classifier.classify('Review and submit')).toBe(StepButtonKind.Submit);
  });
});
