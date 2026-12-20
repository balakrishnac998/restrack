import { describe, expect, it } from 'vitest';
import { DraftCleaner } from '@/core/drafts/DraftCleaner';

const cleaner = new DraftCleaner();

describe('DraftCleaner', () => {
  it('drops tips and notes the model adds after the answer', () => {
    const text = 'I built the payments flow.\n\nTip: Be ready to explain the outbox.\nNote: Mention retries.';
    expect(cleaner.clean(text)).toBe('I built the payments flow.');
  });

  it('keeps a first line that happens to start like a note', () => {
    expect(cleaner.clean('Note: this is the whole answer.')).toBe('Note: this is the whole answer.');
  });

  it('removes wrapping quotes, bold markers and headings', () => {
    expect(cleaner.clean('"I **led** the migration."')).toBe('I led the migration.');
    expect(cleaner.clean('## Answer\nI led it.')).toBe('Answer\nI led it.');
  });

  it('cuts an over-long answer at the last full sentence', () => {
    const text = 'First sentence is here. Second sentence is longer and runs past the limit.';
    expect(cleaner.clean(text, 40)).toBe('First sentence is here.');
  });

  it('falls back to a word boundary when no sentence ends late enough', () => {
    expect(cleaner.clean('One. Then a very long sentence without any end in sight', 30)).toBe(
      'One. Then a very long sentence',
    );
  });

  it('leaves answers within the limit alone', () => {
    expect(cleaner.clean('Short answer.', 100)).toBe('Short answer.');
  });
});
