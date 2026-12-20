import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Logger } from '@/shared/logging/logger';
import { createFieldHandlers } from '@/content/handlers/handlers';
import { StepNavigator } from '@/content/navigation/StepNavigator';
import { FieldScanner } from '@/content/scanner/FieldScanner';

describe('StepNavigator', () => {
  const scanner = new FieldScanner(createFieldHandlers());
  const navigator = new StepNavigator(scanner, new Logger('test', []));

  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('finds the Next button that belongs to the form, not page-level ones', () => {
    document.body.innerHTML = `
      <button id="outside">Continue</button>
      <div role="dialog">
        <label for="email">Email</label><input id="email" />
        <button id="inside">Next</button>
      </div>`;
    const state = navigator.state();
    expect(state.next?.label).toBe('Next');
    expect(state.hasSubmit).toBe(false);
  });

  it('reports Submit without offering it as the next step', () => {
    document.body.innerHTML = `<form><label for="a">Phone</label><input id="a" /><button>Submit application</button></form>`;
    const state = navigator.state();
    expect(state.next).toBeUndefined();
    expect(state.hasSubmit).toBe(true);
  });

  it('skips disabled buttons', () => {
    document.body.innerHTML = `<form><label for="a">Phone</label><input id="a" /><button disabled>Next</button></form>`;
    expect(navigator.state().next).toBeUndefined();
  });

  it('spots sign-in pages and visible captchas', () => {
    document.body.innerHTML = `
      <input type="password" />
      <iframe src="https://www.google.com/recaptcha/api2/anchor?k=x&size=normal"></iframe>`;
    const state = navigator.state();
    expect(state.signInRequired).toBe(true);
    expect(state.captcha).toBe(true);
  });

  it('ignores invisible reCAPTCHA badges', () => {
    document.body.innerHTML = `<iframe src="https://www.google.com/recaptcha/api2/anchor?k=x&size=invisible"></iframe>`;
    expect(navigator.state().captcha).toBe(false);
  });

  it('presses Next', () => {
    document.body.innerHTML = `<form><label for="a">Phone</label><input id="a" /><button type="button">Next</button></form>`;
    const onClick = vi.fn();
    document.querySelector('button')?.addEventListener('click', onClick);
    const { next } = navigator.state();
    navigator.clickNext(next?.buttonId ?? '');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('refuses to press a button that turned into Submit', () => {
    document.body.innerHTML = `<form><label for="a">Phone</label><input id="a" /><button type="button">Next</button></form>`;
    const { next } = navigator.state();
    const button = document.querySelector('button');
    if (button) button.textContent = 'Submit';
    const onClick = vi.fn();
    button?.addEventListener('click', onClick);
    expect(() => navigator.clickNext(next?.buttonId ?? '')).toThrow();
    expect(onClick).not.toHaveBeenCalled();
  });
});
