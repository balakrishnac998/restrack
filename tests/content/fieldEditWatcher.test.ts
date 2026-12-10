import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FIELD_ID_ATTRIBUTE } from '@/shared/constants/app';
import { FIELD_EDIT_DEBOUNCE_MS } from '@/shared/constants/limits';
import { Logger } from '@/shared/logging/logger';
import { createFieldHandlers } from '@/content/handlers/handlers';
import type { BackgroundLink } from '@/content/runtime/BackgroundLink';
import { FieldScanner } from '@/content/scanner/FieldScanner';
import { FieldEditWatcher } from '@/content/sync/FieldEditWatcher';

const USER_FLAG = 'fromUser';
const isUserEdit = (event: Event): boolean => (event as Event & Record<string, unknown>)[USER_FLAG] === true;

const edit = (element: HTMLElement, fromUser: boolean): void => {
  const event = Object.assign(new Event('input', { bubbles: true }), { [USER_FLAG]: fromUser });
  element.dispatchEvent(event);
};

describe('FieldEditWatcher', () => {
  const send = vi.fn().mockResolvedValue(undefined);
  let watcher: FieldEditWatcher;

  beforeEach(() => {
    vi.useFakeTimers();
    send.mockClear();
    document.body.innerHTML = `
      <label for="city">City</label><input id="city" />
      <fieldset><legend>Open to relocation?</legend>
        <label><input type="radio" name="move" /> Yes</label>
        <label><input type="radio" name="move" /> No</label>
      </fieldset>`;
    const scanner = new FieldScanner(createFieldHandlers());
    watcher = new FieldEditWatcher(
      scanner,
      { send } as unknown as BackgroundLink,
      new Logger('test', []),
      isUserEdit,
    );
    scanner.scan();
    watcher.start();
  });

  afterEach(() => {
    watcher.stop();
    vi.useRealTimers();
  });

  it('reports what the user typed, once the typing settles', () => {
    const city = document.getElementById('city') as HTMLInputElement;
    city.value = 'Ber';
    edit(city, true);
    city.value = 'Berlin';
    edit(city, true);
    vi.advanceTimersByTime(FIELD_EDIT_DEBOUNCE_MS);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('form/field-edited', {
      fieldId: city.getAttribute(FIELD_ID_ATTRIBUTE),
      value: 'Berlin',
    });
  });

  it('reports a radio pick under the group even when another option was clicked', () => {
    const radios = document.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    radios[1]!.checked = true;
    edit(radios[1]!, true);
    vi.advanceTimersByTime(FIELD_EDIT_DEBOUNCE_MS);
    expect(send).toHaveBeenCalledWith('form/field-edited', expect.objectContaining({ value: 'No' }));
  });

  it('ignores Restrack’s own fills', () => {
    const city = document.getElementById('city') as HTMLInputElement;
    city.value = 'Paris';
    edit(city, false);
    vi.advanceTimersByTime(FIELD_EDIT_DEBOUNCE_MS);
    expect(send).not.toHaveBeenCalled();
  });

  it('stays quiet after stop', () => {
    watcher.stop();
    const city = document.getElementById('city') as HTMLInputElement;
    city.value = 'Rome';
    edit(city, true);
    vi.advanceTimersByTime(FIELD_EDIT_DEBOUNCE_MS);
    expect(send).not.toHaveBeenCalled();
  });
});
