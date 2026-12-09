import { beforeEach, describe, expect, it } from 'vitest';
import { FIELD_MARK_ATTRIBUTE } from '@/shared/constants/app';
import { FieldMark } from '@/shared/constants/enums';
import { Logger } from '@/shared/logging/logger';
import { FieldFiller } from '@/content/filler/FieldFiller';
import { FillHistory } from '@/content/filler/FillHistory';
import { createFieldHandlers } from '@/content/handlers/handlers';
import { FieldMarker } from '@/content/marker/FieldMarker';
import { FieldScanner } from '@/content/scanner/FieldScanner';

const FORM = `
  <form>
    <label for="first">First name</label>
    <input id="first" value="Old" />
    <label for="country">Country</label>
    <select id="country"><option value="">Select…</option><option>India</option><option>Germany</option></select>
    <fieldset>
      <legend>Sponsorship?</legend>
      <label><input type="radio" name="sponsor" value="yes" /> Yes</label>
      <label><input type="radio" name="sponsor" value="no" /> No</label>
    </fieldset>
    <label><input id="terms" type="checkbox" /> Remote ok</label>
  </form>`;

const FIRST_BATCH = 'batch-1';
const SECOND_BATCH = 'batch-2';

describe('undo last fill', () => {
  const scanner = new FieldScanner(createFieldHandlers());
  let filler: FieldFiller;

  const refs = () => scanner.scan().map((scanned) => ({ frameId: 0, fieldId: scanned.descriptor.fieldId }));
  const value = (id: string) => (document.getElementById(id) as HTMLInputElement).value;
  const radio = (option: string) =>
    document.querySelector<HTMLInputElement>(`input[value="${option}"]`)?.checked;

  beforeEach(() => {
    document.body.innerHTML = FORM;
    filler = new FieldFiller(scanner, new FillHistory(), new Logger('test', []));
  });

  it('restores text, select, radio and checkbox fields to their previous state', async () => {
    const [first, country, sponsor, terms] = refs();
    if (!first || !country || !sponsor || !terms) throw new Error('form not scanned');
    await filler.fillAll(FIRST_BATCH, [
      { ref: first, value: 'Asha' },
      { ref: country, value: 'Germany' },
      { ref: sponsor, value: 'No' },
      { ref: terms, value: 'Yes' },
    ]);
    expect([
      value('first'),
      value('country'),
      radio('no'),
      (document.getElementById('terms') as HTMLInputElement).checked,
    ]).toEqual(['Asha', 'Germany', true, true]);

    const restored = await filler.undo(FIRST_BATCH);

    expect(restored.every((outcome) => outcome.ok)).toBe(true);
    expect(value('first')).toBe('Old');
    expect(value('country')).toBe('');
    expect(radio('no')).toBe(false);
    expect((document.getElementById('terms') as HTMLInputElement).checked).toBe(false);
  });

  it('only undoes the most recent batch, and only once', async () => {
    const [first, country] = refs();
    if (!first || !country) throw new Error('form not scanned');
    await filler.fillAll(FIRST_BATCH, [{ ref: first, value: 'Asha' }]);
    await filler.fillAll(SECOND_BATCH, [{ ref: country, value: 'India' }]);

    expect(await filler.undo(FIRST_BATCH)).toEqual([]);
    expect(await filler.undo(SECOND_BATCH)).toHaveLength(1);
    expect(await filler.undo(SECOND_BATCH)).toEqual([]);
    expect(value('first')).toBe('Asha');
    expect(value('country')).toBe('');
  });
});

describe('field marks', () => {
  const scanner = new FieldScanner(createFieldHandlers());

  beforeEach(() => {
    document.body.innerHTML = FORM;
  });

  it('marks fields, replaces the attention set, and restores the page style when cleared', () => {
    const [first, country] = scanner.scan().map((scanned) => scanned.descriptor.fieldId);
    if (!first || !country) throw new Error('form not scanned');
    const firstInput = document.getElementById('first') as HTMLInputElement;
    const select = document.getElementById('country') as HTMLSelectElement;
    firstInput.style.outline = '1px dotted red';
    const marker = new FieldMarker(scanner);

    marker.apply({ filled: [first], attention: [country], cleared: [] });
    expect(firstInput.getAttribute(FIELD_MARK_ATTRIBUTE)).toBe(FieldMark.Filled);
    expect(select.getAttribute(FIELD_MARK_ATTRIBUTE)).toBe(FieldMark.Attention);

    marker.apply({ filled: [], attention: [], cleared: [] });
    expect(select.hasAttribute(FIELD_MARK_ATTRIBUTE)).toBe(false);
    expect(firstInput.getAttribute(FIELD_MARK_ATTRIBUTE)).toBe(FieldMark.Filled);

    marker.apply({ filled: [], attention: [], cleared: [first] });
    expect(firstInput.hasAttribute(FIELD_MARK_ATTRIBUTE)).toBe(false);
    expect(firstInput.style.outline).toBe('1px dotted red');
  });

  it('keeps marks when the page itself fires input events', () => {
    const [first] = scanner.scan().map((scanned) => scanned.descriptor.fieldId);
    if (!first) throw new Error('form not scanned');
    const marker = new FieldMarker(scanner);
    marker.apply({ filled: [first], attention: [], cleared: [] });
    const input = document.getElementById('first') as HTMLInputElement;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    expect(input.getAttribute(FIELD_MARK_ATTRIBUTE)).toBe(FieldMark.Filled);
  });
});
