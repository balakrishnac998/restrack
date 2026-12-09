import { beforeEach, describe, expect, it } from 'vitest';
import { FieldKind } from '@/shared/constants/enums';
import { Logger } from '@/shared/logging/logger';
import { FieldFiller } from '@/content/filler/FieldFiller';
import { FillHistory } from '@/content/filler/FillHistory';
import { createFieldHandlers } from '@/content/handlers/handlers';
import { FieldScanner } from '@/content/scanner/FieldScanner';

const FORM = `
  <form>
    <label for="first">First name *</label>
    <input id="first" name="first_name" />
    <label>Email <input type="email" name="email" /></label>
    <input type="hidden" name="csrf" value="x" />
    <label for="country">Country</label>
    <select id="country"><option value="">Select…</option><option>India</option><option>Germany</option></select>
    <fieldset>
      <legend>Do you require sponsorship?</legend>
      <label><input type="radio" name="sponsor" value="yes" /> Yes</label>
      <label><input type="radio" name="sponsor" value="no" /> No</label>
    </fieldset>
    <label for="why">Why do you want to join us?</label>
    <textarea id="why"></textarea>
  </form>`;

const BATCH = 'batch-1';

describe('content scan and fill', () => {
  const scanner = new FieldScanner(createFieldHandlers());
  const filler = new FieldFiller(scanner, new FillHistory(), new Logger('test', []));

  beforeEach(() => {
    document.body.innerHTML = FORM;
  });

  it('treats an asterisk in the label as required', () => {
    const fields = scanner.scan().map((scanned) => scanned.descriptor);
    expect(fields.map((descriptor) => descriptor.required)).toEqual([true, false, false, false, false]);
  });

  it('skips read-only text inputs such as share links', () => {
    document.body.innerHTML =
      '<label for="link">Link to This Job</label><input id="link" readonly value="https://x" />';
    expect(scanner.scan()).toEqual([]);
  });

  it('describes visible fields with labels and groups radios', () => {
    const fields = scanner.scan().map((scanned) => scanned.descriptor);
    expect(fields.map((descriptor) => [descriptor.kind, descriptor.label])).toEqual([
      [FieldKind.Text, 'First name'],
      [FieldKind.Email, 'Email'],
      [FieldKind.Select, 'Country'],
      [FieldKind.RadioGroup, 'Do you require sponsorship?'],
      [FieldKind.TextArea, 'Why do you want to join us?'],
    ]);
    expect(fields[2]?.options).toEqual(['Select…', 'India', 'Germany']);
    expect(fields[3]?.options).toEqual(['Yes', 'No']);
  });

  it('leaves a select alone when no option matches, and uses a remembered fallback', async () => {
    const country = scanner.scan().find((scanned) => scanned.descriptor.label === 'Country');
    const ref = { frameId: 0, fieldId: country?.descriptor.fieldId ?? '' };
    const select = document.getElementById('country') as HTMLSelectElement;

    const [missed] = await filler.fillAll(BATCH, [{ ref, value: 'Deutschland' }]);
    expect(missed?.ok).toBe(false);
    expect(select.value).toBe('');

    const [learned] = await filler.fillAll(BATCH, [{ ref, value: 'Deutschland', fallbacks: ['Germany'] }]);
    expect(learned?.ok).toBe(true);
    expect(select.value).toBe('Germany');
  });

  it('fills text, select, radio and textarea fields and fires input events', async () => {
    const fields = scanner.scan().map((scanned) => scanned.descriptor);
    const values = ['Asha', 'asha@example.com', 'Germany', 'No', 'Because of the mission.'];
    let inputEvents = 0;
    document.addEventListener('input', () => (inputEvents += 1), true);

    const outcomes = await filler.fillAll(
      BATCH,
      fields.map((descriptor, index) => ({
        ref: { frameId: 0, fieldId: descriptor.fieldId },
        value: values[index] ?? '',
      })),
    );

    expect(outcomes.every((outcome) => outcome.ok)).toBe(true);
    expect((document.getElementById('first') as HTMLInputElement).value).toBe('Asha');
    expect((document.getElementById('country') as HTMLSelectElement).value).toBe('Germany');
    expect((document.querySelector('input[value="no"]') as HTMLInputElement).checked).toBe(true);
    expect((document.getElementById('why') as HTMLTextAreaElement).value).toBe('Because of the mission.');
    expect(inputEvents).toBeGreaterThan(0);
  });

  it('reports fields that disappeared', async () => {
    const [first] = scanner.scan();
    document.body.innerHTML = '';
    const [outcome] = await filler.fillAll(BATCH, [
      { ref: { frameId: 0, fieldId: first?.descriptor.fieldId ?? '' }, value: 'x' },
    ]);
    expect(outcome?.ok).toBe(false);
  });
});
