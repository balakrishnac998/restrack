const STOP_WORDS = new Set([
  'a',
  'an',
  'the',
  'and',
  'or',
  'but',
  'of',
  'to',
  'in',
  'on',
  'for',
  'with',
  'at',
  'by',
  'from',
  'as',
  'is',
  'are',
  'was',
  'were',
  'be',
  'been',
  'being',
  'this',
  'that',
  'these',
  'those',
  'it',
  'its',
  'you',
  'your',
  'we',
  'our',
  'us',
  'they',
  'their',
  'i',
  'me',
  'my',
  'he',
  'she',
  'his',
  'her',
  'will',
  'would',
  'should',
  'can',
  'could',
  'do',
  'does',
  'did',
  'have',
  'has',
  'had',
  'not',
  'no',
  'yes',
  'if',
  'so',
  'than',
  'then',
  'there',
  'here',
  'what',
  'which',
  'who',
  'whom',
  'why',
  'how',
  'when',
  'where',
  'please',
  'any',
  'all',
  'about',
  'into',
  'over',
  'such',
  'also',
  'more',
  'most',
  'other',
  'some',
  'very',
  'just',
  'may',
  'must',
  'etc',
  'per',
  'via',
  'within',
  'across',
  'including',
  'work',
  'team',
  'role',
  'company',
  'job',
  'experience',
  'position',
  'opportunity',
  'organisation',
  'organization',
  'employer',
  'firm',
]);

export const normalizeWhitespace = (value: string): string => value.replace(/\s+/g, ' ').trim();

export const normalizeText = (value: string): string =>
  normalizeWhitespace(
    value
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[*:?!.,;()[\]{}"'’‘“”/\\|_-]+/g, ' '),
  );

export const tokenize = (value: string, minLength = 2): string[] =>
  normalizeText(value)
    .split(' ')
    .filter((token) => token.length >= minLength && !STOP_WORDS.has(token));

export const jaccard = (a: ReadonlySet<string>, b: ReadonlySet<string>): number => {
  if (a.size === 0 && b.size === 0) return 1;
  let intersection = 0;
  for (const item of a) if (b.has(item)) intersection += 1;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
};

const TRIGRAM_SIZE = 3;

export const trigrams = (value: string): Set<string> => {
  const padded = `  ${normalizeText(value)} `;
  const grams = new Set<string>();
  for (let index = 0; index <= padded.length - TRIGRAM_SIZE; index += 1) {
    grams.add(padded.slice(index, index + TRIGRAM_SIZE));
  }
  return grams;
};

const TOKEN_WEIGHT = 0.6;
const TRIGRAM_WEIGHT = 0.4;

export const textSimilarity = (a: string, b: string): number =>
  TOKEN_WEIGHT * jaccard(new Set(tokenize(a)), new Set(tokenize(b))) +
  TRIGRAM_WEIGHT * jaccard(trigrams(a), trigrams(b));

export const truncate = (value: string, maxChars: number): string =>
  value.length <= maxChars ? value : `${value.slice(0, maxChars)}…`;

export const countWords = (value: string): number =>
  normalizeWhitespace(value).split(' ').filter(Boolean).length;

export const normalizeCompany = (value: string): string =>
  normalizeText(value)
    .replace(
      /\b(inc|llc|ltd|limited|gmbh|pvt|private|corp|corporation|co|plc|ag|bv|sa|technologies|labs)\b/g,
      '',
    )
    .replace(/\s+/g, ' ')
    .trim();
