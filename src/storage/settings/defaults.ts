import { AnswerLength, EffortLevel, LanguageVariant, Tone } from '@/shared/constants/enums';
import { DEFAULT_SITES } from '@/shared/constants/sites';
import type { BehaviourProfile, Settings } from '@/shared/types/domain';

export const DEFAULT_BEHAVIOUR: BehaviourProfile = {
  customInstructions: '',
  tone: Tone.Professional,
  defaultLength: AnswerLength.Medium,
  languageVariant: LanguageVariant.AutoFromJob,
  avoidList: [],
  effort: EffortLevel.Default,
  perQuestionType: {},
};

export const createDefaultSettings = (): Settings => ({
  sites: DEFAULT_SITES.map((site) => ({
    pattern: site.pattern,
    label: site.label,
    enabled: true,
    isDefault: true,
  })),
  behaviour: DEFAULT_BEHAVIOUR,
  onboardingCompleted: false,
});
