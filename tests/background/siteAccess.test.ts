import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ErrorCode } from '@/shared/errors';
import { Logger } from '@/shared/logging/logger';
import type { Settings } from '@/shared/types/domain';
import { SiteAccessService } from '@/background/services/SiteAccessService';

const SCRIPT = 'assets/index.ts-loader-old.js';
const TAB = 3;
const SETTINGS = {
  sites: [{ pattern: 'https://*.ashbyhq.com/*', label: 'Ashby', enabled: true, isDefault: true }],
} as Settings;

describe('SiteAccessService when the extension folder changed on disk', () => {
  const scripting = {
    executeScript: vi.fn(),
    getRegisteredContentScripts: vi.fn(async () => []),
    unregisterContentScripts: vi.fn(async () => undefined),
    registerContentScripts: vi.fn(async () => undefined),
  };
  let service: SiteAccessService;

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubGlobal('chrome', { scripting, permissions: { contains: vi.fn(async () => true) } });
    service = new SiteAccessService(SCRIPT, new Logger('test', []));
  });

  afterEach(() => vi.unstubAllGlobals());

  it('reports a missing script file on injection as ExtensionFilesChanged', async () => {
    scripting.executeScript.mockRejectedValueOnce(new Error(`Could not load file: '${SCRIPT}'.`));
    await expect(service.inject(TAB)).rejects.toMatchObject({ code: ErrorCode.ExtensionFilesChanged });
  });

  it('still tolerates other injection failures, such as frames without access', async () => {
    scripting.executeScript.mockRejectedValueOnce(new Error('Cannot access contents of the page.'));
    await expect(service.inject(TAB)).resolves.toBeUndefined();
  });

  it('reports a missing script file on registration as ExtensionFilesChanged, and recovers after', async () => {
    scripting.registerContentScripts.mockRejectedValueOnce(
      new Error(`Could not load javascript '${SCRIPT}' for script.`),
    );
    await expect(service.sync(SETTINGS)).rejects.toMatchObject({ code: ErrorCode.ExtensionFilesChanged });
    await expect(service.sync(SETTINGS)).resolves.toEqual([SETTINGS.sites[0]?.pattern]);
  });
});
