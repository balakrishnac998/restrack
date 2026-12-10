import { beforeEach, describe, expect, it } from 'vitest';
import { FieldKind } from '@/shared/constants/enums';
import { createFieldHandlers } from '@/content/handlers/handlers';
import { FieldScanner } from '@/content/scanner/FieldScanner';

const QUESTION = 'Have you written design documents for systems you designed?';

const scanFirst = () => new FieldScanner(createFieldHandlers()).scan()[0]?.descriptor;

describe('radio option labels', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('reads options from for-labels when one label wraps the whole group', () => {
    document.body.innerHTML = `
      <label class="group">
        <fieldset>
          <legend>${QUESTION}</legend>
          <div><input type="radio" id="q-yes" name="q" value="urn:1" /><label for="q-yes">Yes</label></div>
          <div><input type="radio" id="q-no" name="q" value="urn:2" /><label for="q-no">No</label></div>
        </fieldset>
      </label>`;
    const field = scanFirst();
    expect(field?.kind).toBe(FieldKind.RadioGroup);
    expect(field?.label).toBe(QUESTION);
    expect(field?.options).toEqual(['Yes', 'No']);
  });

  it('skips option labels that repeat the question', () => {
    document.body.innerHTML = `
      <fieldset>
        <legend>${QUESTION}</legend>
        <span><input type="radio" name="q" value="Yes" aria-label="${QUESTION} Yes" /><span>Yes</span></span>
        <span><input type="radio" name="q" value="No" aria-label="${QUESTION} No" /><span>No</span></span>
      </fieldset>`;
    expect(scanFirst()?.options).toEqual(['Yes', 'No']);
  });

  it('groups radios without a name by their fieldset', () => {
    document.body.innerHTML = `
      <fieldset>
        <legend>${QUESTION}</legend>
        <label><input type="radio" /> Yes</label>
        <label><input type="radio" /> No</label>
      </fieldset>`;
    const fields = new FieldScanner(createFieldHandlers()).scan();
    expect(fields).toHaveLength(1);
    expect(fields[0]?.descriptor.options).toEqual(['Yes', 'No']);
  });

  it('fills the option whose label matches and reports it as the current value', async () => {
    document.body.innerHTML = `
      <fieldset>
        <legend>${QUESTION}</legend>
        <div><input type="radio" id="a" name="q" value="urn:1" /><label for="a">Yes</label></div>
        <div><input type="radio" id="b" name="q" value="urn:2" /><label for="b">No</label></div>
      </fieldset>`;
    const scanned = new FieldScanner(createFieldHandlers()).scan()[0];
    await scanned?.handler.fill(scanned.element, 'No');
    expect((document.getElementById('b') as HTMLInputElement).checked).toBe(true);
    expect(scanned?.handler.traits(scanned.element).currentValue).toBe('No');
  });
});
