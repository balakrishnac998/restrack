import { FactKey } from '@/shared/constants/enums';
import { FACT_DEFINITIONS, FACT_LABEL_ALIASES } from '@/shared/constants/facts';
import { PROFILE_MATCH_MIN_PRECISION } from '@/shared/constants/limits';
import type { Fact } from '@/shared/types/domain';
import type { FieldDescriptor } from '@/shared/types/fill';
import { normalizeText } from '@/shared/utils/text';
import type { ScopedFactResolver } from '../profile/ScopedFactResolver';

export interface ProfileMatch {
  readonly key: FactKey;
  readonly customLabel?: string;
}

interface Candidate extends ProfileMatch {
  readonly phrases: ReadonlyArray<ReadonlySet<string>>;
}

interface Scored {
  readonly candidate: Candidate;
  readonly precision: number;
  readonly size: number;
}

const FILLER_WORDS = new Set([
  'a',
  'an',
  'the',
  'your',
  'you',
  'please',
  'enter',
  'provide',
  'share',
  'add',
  'type',
  'here',
  'what',
  'is',
  'are',
  'do',
  'have',
  'of',
  'in',
  'for',
  'to',
  'our',
  'my',
  'optional',
  'required',
  'if',
  'any',
]);
const PLURAL_SUFFIX = 's';
const MIN_STEMMED_LENGTH = 4;

const stem = (token: string): string =>
  token.length >= MIN_STEMMED_LENGTH && token.endsWith(PLURAL_SUFFIX) ? token.slice(0, -1) : token;

const wordsOf = (text: string): Set<string> =>
  new Set(
    normalizeText(text)
      .split(' ')
      .filter((token) => token && !FILLER_WORDS.has(token))
      .map(stem),
  );

/**
 * Finds the saved detail a field asks for when the field rules don't recognise its wording, for
 * example "Mobile number" for Phone or a custom fact such as "Nationality". Only details the user
 * actually has are candidates, so a match always fills the user's own exact value. Every word of a
 * known phrase must appear in the label, and the phrase must make up enough of the label; a tie
 * between two different details is treated as no match.
 */
export class ProfileFieldMatcher {
  private constructor(private readonly candidates: readonly Candidate[]) {}

  static forProfile(facts: readonly Fact[], resolver: ScopedFactResolver): ProfileFieldMatcher {
    const standard = FACT_DEFINITIONS.filter(
      (definition) => !definition.neverAiAnswered && resolver.resolve(definition.key).value !== undefined,
    ).map((definition) => ({
      key: definition.key,
      phrases: [definition.label, ...(FACT_LABEL_ALIASES[definition.key] ?? [])].map(wordsOf),
    }));
    const customLabels = new Set(
      facts
        .filter((fact) => fact.key === FactKey.Custom && fact.customLabel)
        .map((fact) => fact.customLabel ?? ''),
    );
    const custom = [...customLabels].map((customLabel) => ({
      key: FactKey.Custom,
      customLabel,
      phrases: [wordsOf(customLabel)],
    }));
    return new ProfileFieldMatcher(
      [...standard, ...custom].map((candidate) => ({
        ...candidate,
        phrases: candidate.phrases.filter((phrase) => phrase.size > 0),
      })),
    );
  }

  match(field: FieldDescriptor): ProfileMatch | undefined {
    const label = wordsOf(field.label || field.placeholder);
    if (label.size === 0) return undefined;
    const scored = this.candidates
      .map((candidate) => this.score(candidate, label))
      .filter((entry): entry is Scored => entry !== undefined)
      .sort((left, right) => right.precision - left.precision || right.size - left.size);
    const [best, runnerUp] = scored;
    if (!best) return undefined;
    if (runnerUp && runnerUp.precision === best.precision && runnerUp.size === best.size) return undefined;
    const { key, customLabel } = best.candidate;
    return customLabel ? { key, customLabel } : { key };
  }

  private score(candidate: Candidate, label: ReadonlySet<string>): Scored | undefined {
    let best: Scored | undefined;
    for (const phrase of candidate.phrases) {
      if (![...phrase].every((word) => label.has(word))) continue;
      const precision = phrase.size / label.size;
      if (precision < PROFILE_MATCH_MIN_PRECISION) continue;
      if (!best || precision > best.precision) best = { candidate, precision, size: phrase.size };
    }
    return best;
  }
}
