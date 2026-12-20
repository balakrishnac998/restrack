import { describe, expect, it } from 'vitest';
import { FactKey, FieldKind } from '@/shared/constants/enums';
import { SensitiveFieldGuard } from '@/core/classification/SensitiveFieldGuard';
import { field } from '../fixtures';

const question = (label: string) => field({ label, kind: FieldKind.TextArea });

describe('SensitiveFieldGuard', () => {
  const guard = new SensitiveFieldGuard();

  it.each([
    'Will you now or in the future require visa sponsorship?',
    'Are you legally authorized to work in the UAE?',
    'What are your salary expectations for this role?',
    'What is your current CTC?',
    'Please describe your gender identity',
    'Which race or ethnicity best describes you?',
    'Are you a protected veteran?',
    'Do you have a disability?',
    'What are your pronouns?',
    'What is your citizenship?',
  ])('keeps the model away from "%s"', (label) => {
    expect(guard.isSensitive(question(label))).toBe(true);
  });

  it.each([
    'Why do you want to work at Acme?',
    'Describe a project you are proud of',
    'Tell us about a time you disagreed with a teammate',
  ])('lets the model draft "%s"', (label) => {
    expect(guard.isSensitive(question(label))).toBe(false);
  });

  it('trusts a never-AI fact key even when the wording is unusual', () => {
    expect(guard.isSensitive(question('Anything else we should know?'), FactKey.VeteranStatus)).toBe(true);
  });
});
