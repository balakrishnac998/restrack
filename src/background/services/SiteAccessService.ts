import { CONTENT_SCRIPT_ID } from '@/shared/constants/app';
import type { Logger } from '@/shared/logging/logger';
import type { Settings } from '@/shared/types/domain';

export class SiteAccessService {
  private syncQueue: Promise<void> = Promise.resolve();

  constructor(
    private readonly contentScriptPath: string,
    private readonly logger: Logger,
  ) {}

  /** Resolves to the enabled site patterns that have host permission, which is where the script runs. */
  sync(settings: Settings): Promise<string[]> {
    const run = this.syncQueue.then(() => this.register(settings));
    this.syncQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async inject(tabId: number): Promise<void> {
    this.logger.info('Injecting content script into open tab', { tabId });
    try {
      await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        files: [this.contentScriptPath],
      });
    } catch (error) {
      this.logger.warn('Content script injection failed', {
        tabId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  private async register(settings: Settings): Promise<string[]> {
    const wanted = settings.sites.filter((site) => site.enabled).map((site) => site.pattern);
    const granted = await this.grantedPatterns(wanted);
    this.logger.info('Syncing content script registration', {
      wanted: wanted.length,
      granted: granted.length,
    });

    const existing = await chrome.scripting.getRegisteredContentScripts({ ids: [CONTENT_SCRIPT_ID] });
    if (existing.length > 0) await chrome.scripting.unregisterContentScripts({ ids: [CONTENT_SCRIPT_ID] });
    if (granted.length === 0) return granted;

    await chrome.scripting.registerContentScripts([
      {
        id: CONTENT_SCRIPT_ID,
        js: [this.contentScriptPath],
        matches: granted,
        allFrames: true,
        runAt: 'document_idle',
        persistAcrossSessions: true,
      },
    ]);
    return granted;
  }

  private async grantedPatterns(patterns: readonly string[]): Promise<string[]> {
    const checks = await Promise.all(
      patterns.map(async (pattern) => ({
        pattern,
        granted: await chrome.permissions.contains({ origins: [pattern] }),
      })),
    );
    const missing = checks.filter((check) => !check.granted).map((check) => check.pattern);
    if (missing.length > 0) this.logger.warn('Sites enabled without host permission', { missing });
    return checks.filter((check) => check.granted).map((check) => check.pattern);
  }
}
