import { MATCH_TOP_KEYWORDS, MIN_KEYWORD_LENGTH } from '@/shared/constants/limits';
import { tokenize } from '@/shared/utils/text';

export interface KeywordMatch {
  readonly score: number;
  readonly matched: string[];
  readonly missing: string[];
}

const PERCENT = 100;

export class KeywordMatcher {
  topKeywords(text: string, limit = MATCH_TOP_KEYWORDS): string[] {
    const counts = new Map<string, number>();
    for (const token of tokenize(text, MIN_KEYWORD_LENGTH)) {
      if (/^\d+$/.test(token)) continue;
      counts.set(token, (counts.get(token) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, limit)
      .map(([token]) => token);
  }

  match(jobDescription: string, profileText: string): KeywordMatch {
    const keywords = this.topKeywords(jobDescription);
    const profileTokens = new Set(tokenize(profileText, MIN_KEYWORD_LENGTH));
    const matched = keywords.filter((keyword) => profileTokens.has(keyword));
    const missing = keywords.filter((keyword) => !profileTokens.has(keyword));
    const score = keywords.length === 0 ? 0 : Math.round((matched.length / keywords.length) * PERCENT);
    return { score, matched, missing };
  }
}
