import { APP_NAME, ContextMenuItem } from '@/shared/constants/app';
import type { Logger } from '@/shared/logging/logger';

const MENU_TITLES: Readonly<Record<ContextMenuItem, string>> = {
  [ContextMenuItem.DraftAnswer]: `${APP_NAME}: draft answer for this field`,
  [ContextMenuItem.FillFacts]: `${APP_NAME}: fill known details`,
};

/** Shows the right-click items on editable fields, only on the sites where the content script runs. */
export class ContextMenuRegistry {
  private syncQueue: Promise<void> = Promise.resolve();

  constructor(private readonly logger: Logger) {}

  sync(patterns: readonly string[]): Promise<void> {
    const run = this.syncQueue.then(() => this.rebuild(patterns));
    this.syncQueue = run.catch(() => undefined);
    return run;
  }

  private async rebuild(patterns: readonly string[]): Promise<void> {
    await chrome.contextMenus.removeAll();
    this.logger.info('Syncing context menu', { sites: patterns.length });
    if (patterns.length === 0) return;
    for (const [id, title] of Object.entries(MENU_TITLES)) {
      chrome.contextMenus.create({ id, title, contexts: ['editable'], documentUrlPatterns: [...patterns] });
    }
  }
}
