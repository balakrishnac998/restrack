import { ContextMenuItem } from '@/shared/constants/app';
import { ErrorCode, userMessageFor } from '@/shared/errors';
import type { Logger } from '@/shared/logging/logger';
import { DataTopic } from '@/shared/messaging/contracts';
import type { FieldRef } from '@/shared/types/fill';
import type { Broadcaster } from '../infra/Broadcaster';
import type { TabGateway } from '../infra/TabGateway';
import type { TabSessionStore } from '../infra/TabSessionStore';
import type { FillService } from './FillService';

type MenuAction = (tabId: number, frameId: number) => Promise<void>;

const isMenuItem = (id: string | number): id is ContextMenuItem =>
  (Object.values(ContextMenuItem) as Array<string | number>).includes(id);

/**
 * Right-click actions. "Draft answer" hands the clicked field to the side panel through a per-tab
 * request that the panel takes once it has scanned the form.
 */
export class ContextMenuService {
  private readonly actions: Readonly<Record<ContextMenuItem, MenuAction>> = {
    [ContextMenuItem.DraftAnswer]: (tabId, frameId) => this.requestDraft(tabId, frameId),
    [ContextMenuItem.FillFacts]: async (tabId) => {
      await this.fill.quickFacts(tabId);
    },
  };

  constructor(
    private readonly fill: FillService,
    private readonly tabs: TabGateway,
    private readonly requests: TabSessionStore<FieldRef>,
    private readonly broadcaster: Broadcaster,
    private readonly logger: Logger,
  ) {}

  /** Must be called straight from the click listener: opening the side panel needs the user gesture. */
  handle(menuItemId: string | number, tabId: number, frameId: number): Promise<void> {
    if (!isMenuItem(menuItemId)) return Promise.resolve();
    this.logger.info('Context menu action', { item: menuItemId, tabId, frameId });
    return this.actions[menuItemId](tabId, frameId);
  }

  async takeFieldRequest(tabId: number): Promise<{ ref?: FieldRef }> {
    const ref = await this.requests.take(tabId);
    return ref ? { ref } : {};
  }

  forgetTab(tabId: number): Promise<void> {
    return this.requests.clear(tabId);
  }

  private async requestDraft(tabId: number, frameId: number): Promise<void> {
    const opening = chrome.sidePanel.open({ tabId });
    const { fieldId } = await this.tabs.call(tabId, frameId, 'content/context-field');
    await opening;
    if (!fieldId) {
      await this.tabs.toast(tabId, userMessageFor(ErrorCode.UnsupportedField, ''));
      return;
    }
    await this.requests.set(tabId, { frameId, fieldId });
    this.broadcaster.notify(DataTopic.FieldRequest);
  }
}
