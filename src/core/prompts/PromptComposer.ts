import type { QuestionType } from '@/shared/constants/enums';
import type { BehaviourProfile, Region } from '@/shared/types/domain';
import type { SelectedContext } from '../context/ContextBuilder';

export enum PromptLayer {
  System = 'system',
  User = 'user',
}

export interface PromptInput {
  readonly guardrails: string;
  readonly behaviour: BehaviourProfile;
  readonly task: string;
  readonly questionType?: QuestionType;
  readonly region?: Region;
  readonly countryCode?: string;
  readonly context?: SelectedContext;
}

export interface ComposedPrompt {
  readonly system: readonly string[];
  readonly user: string;
}

export interface PromptSection {
  readonly layer: PromptLayer;
  render(input: PromptInput): string | undefined;
}

const SECTION_SEPARATOR = '\n\n';

export class PromptComposer {
  constructor(private readonly sections: readonly PromptSection[]) {}

  compose(input: PromptInput): ComposedPrompt {
    const render = (layer: PromptLayer): string[] =>
      this.sections
        .filter((section) => section.layer === layer)
        .map((section) => section.render(input))
        .filter((text): text is string => Boolean(text?.trim()));
    return { system: render(PromptLayer.System), user: render(PromptLayer.User).join(SECTION_SEPARATOR) };
  }

  static flatten(prompt: ComposedPrompt): string {
    return [...prompt.system, prompt.user].join(`${SECTION_SEPARATOR}---${SECTION_SEPARATOR}`);
  }
}
