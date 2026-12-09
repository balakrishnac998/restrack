import { normalizeText } from '@/shared/utils/text';

const AFFIRMATIVE = /^(yes|y|true|i am|i do|i will|i have|authori[sz]ed|willing|open to)\b/;
const NEGATIVE = /^(no|n|false|i am not|i do not|i don t|i will not|not)\b/;
const DECLINE = /\b(decline|prefer not|do not wish|don t wish|not to (say|answer|disclose)|choose not)\b/;
const PLACEHOLDER_OPTION = /^(select|choose|please select|--|—|none selected)/;

const containsWords = (text: string, phrase: string): boolean =>
  phrase.length > 0 && ` ${text} `.includes(` ${phrase} `);

enum Polarity {
  Yes = 'yes',
  No = 'no',
  Decline = 'decline',
  None = 'none',
}

const polarityOf = (text: string): Polarity => {
  const normalized = normalizeText(text);
  if (DECLINE.test(normalized)) return Polarity.Decline;
  if (NEGATIVE.test(normalized)) return Polarity.No;
  if (AFFIRMATIVE.test(normalized)) return Polarity.Yes;
  return Polarity.None;
};

export class OptionMatcher {
  static selectable(options: readonly string[]): string[] {
    return options.filter((option) => option.trim() && !PLACEHOLDER_OPTION.test(normalizeText(option)));
  }

  match(value: string, options: readonly string[]): string | undefined {
    const candidates = OptionMatcher.selectable(options);
    if (!value.trim() || candidates.length === 0) return undefined;
    const normalizedValue = normalizeText(value);

    const exact = candidates.find((option) => normalizeText(option) === normalizedValue);
    if (exact) return exact;

    const valuePolarity = polarityOf(value);
    if (valuePolarity !== Polarity.None) {
      const samePolarity = candidates.filter((option) => polarityOf(option) === valuePolarity);
      if (samePolarity.length === 1) return samePolarity[0];
      return this.single(
        samePolarity.filter((option) => containsWords(normalizeText(option), normalizedValue)),
      );
    }

    return this.single(
      candidates.filter((option) => {
        const normalizedOption = normalizeText(option);
        return (
          containsWords(normalizedOption, normalizedValue) || containsWords(normalizedValue, normalizedOption)
        );
      }),
    );
  }

  private single(options: readonly string[]): string | undefined {
    return options.length === 1 ? options[0] : undefined;
  }
}
