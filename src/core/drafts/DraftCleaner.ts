const WRAPPING_QUOTES = /^["“'](?<body>[\s\S]*)["”']$/;
const TRAILING_NOTE_LINE = /^\s*(tips?|notes?|p\.?s\.?)\s*[:-]/i;
const MARKDOWN_EMPHASIS = /(\*\*|__)(?<body>.+?)\1/g;
const MARKDOWN_HEADING = /^#{1,6}\s+/gm;
const SENTENCE_END = /[.!?](?=\s|$)/g;
const MIN_SENTENCE_CUT_RATIO = 0.5;
const WHITESPACE = /\s/;

/** Makes a model draft safe to paste: no wrapping quotes, markdown or trailing tips, and within the field limit. */
export class DraftCleaner {
  clean(text: string, maxLength?: number): string {
    const cleaned = this.dropTrailingNotes(this.unwrap(text.trim()))
      .replace(MARKDOWN_EMPHASIS, '$<body>')
      .replace(MARKDOWN_HEADING, '')
      .trim();
    return maxLength ? this.fit(cleaned, maxLength) : cleaned;
  }

  private unwrap(text: string): string {
    return WRAPPING_QUOTES.exec(text)?.groups?.body?.trim() ?? text;
  }

  private dropTrailingNotes(text: string): string {
    const lines = text.split('\n');
    const firstNote = lines.findIndex((line, index) => index > 0 && TRAILING_NOTE_LINE.test(line));
    return firstNote === -1 ? text : lines.slice(0, firstNote).join('\n').trim();
  }

  private fit(text: string, maxLength: number): string {
    if (text.length <= maxLength) return text;
    const window = text.slice(0, maxLength);
    const sentenceEnds = [...window.matchAll(SENTENCE_END)].map((match) => match.index + 1);
    const lastSentenceEnd = sentenceEnds.at(-1);
    if (lastSentenceEnd !== undefined && lastSentenceEnd >= maxLength * MIN_SENTENCE_CUT_RATIO) {
      return window.slice(0, lastSentenceEnd).trim();
    }
    if (WHITESPACE.test(text.charAt(maxLength))) return window.trim();
    const lastSpace = window.lastIndexOf(' ');
    return (lastSpace > 0 ? window.slice(0, lastSpace) : window).trim();
  }
}
