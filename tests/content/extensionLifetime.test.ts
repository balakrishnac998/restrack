import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Logger } from '@/shared/logging/logger';
import { createFieldHandlers } from '@/content/handlers/handlers';
import { BackgroundLink } from '@/content/runtime/BackgroundLink';
import { ExtensionLifetime } from '@/content/runtime/ExtensionLifetime';
import { FieldScanner } from '@/content/scanner/FieldScanner';
import { SubmissionWatcher } from '@/content/submission/SubmissionWatcher';

const EXTENSION_ID = 'restrack-test';
const OK_RESULT = { ok: true, data: undefined };
const INVALIDATED = new Error('Extension context invalidated.');

describe('content script lifetime', () => {
  let runtime: { id: string | undefined; sendMessage: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    runtime = { id: EXTENSION_ID, sendMessage: vi.fn(async () => OK_RESULT) };
    vi.stubGlobal('chrome', { runtime });
  });

  afterEach(() => vi.unstubAllGlobals());

  const reloadExtension = () => {
    runtime.id = undefined;
  };

  it('stops every registered part exactly once after the extension goes away', () => {
    const lifetime = new ExtensionLifetime();
    const stop = vi.fn();
    lifetime.onEnd(stop);

    expect(lifetime.ensureAlive()).toBe(true);
    reloadExtension();
    expect(lifetime.ensureAlive()).toBe(false);
    expect(lifetime.ensureAlive()).toBe(false);
    expect(stop).toHaveBeenCalledTimes(1);
    expect(lifetime.isAlive()).toBe(false);
  });

  it('sends while alive, and resolves quietly without sending once the extension is gone', async () => {
    const link = new BackgroundLink(new ExtensionLifetime());
    await link.send('page/loaded');
    expect(runtime.sendMessage).toHaveBeenCalledTimes(1);

    reloadExtension();
    await expect(link.send('page/loaded')).resolves.toBeUndefined();
    expect(runtime.sendMessage).toHaveBeenCalledTimes(1);
  });

  it('swallows the invalidated error when the extension dies mid-call, but rethrows real errors', async () => {
    const link = new BackgroundLink(new ExtensionLifetime());
    runtime.sendMessage.mockRejectedValueOnce(new Error('handler failed'));
    await expect(link.send('page/loaded')).rejects.toThrow('handler failed');

    runtime.sendMessage.mockImplementationOnce(async () => {
      reloadExtension();
      throw INVALIDATED;
    });
    await expect(link.send('page/loaded')).resolves.toBeUndefined();
  });

  it('a submission watcher records submits until it is stopped', () => {
    document.body.innerHTML =
      '<form><label for="n">Name</label><input id="n" value="Asha" /><button type="submit">Submit</button></form>';
    const watcher = new SubmissionWatcher(
      new FieldScanner(createFieldHandlers()),
      new BackgroundLink(new ExtensionLifetime()),
      new Logger('test', []),
    );
    watcher.start();
    document.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true }));
    expect(runtime.sendMessage).toHaveBeenCalledTimes(1);

    watcher.stop();
    vi.useFakeTimers({ now: Date.now() + 60_000 });
    document.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true }));
    vi.useRealTimers();
    expect(runtime.sendMessage).toHaveBeenCalledTimes(1);
  });
});
