import { CONTENT_LOADED_FLAG } from '@/shared/constants/app';
import { CONTENT_READY_POLL_MS, CONTENT_READY_TIMEOUT_MS } from '@/shared/constants/limits';
import { callFrame } from '@/shared/messaging/client';
import type { ContentContracts, ContentMessageType } from '@/shared/messaging/contracts';
import type { Logger } from '@/shared/logging/logger';
import type { FrameField } from '@/shared/types/fill';
import { delay } from '@/shared/utils/async';

export const TOP_FRAME_ID = 0;

export class TabGateway {
  constructor(private readonly logger: Logger) {}

  async framesWithContentScript(tabId: number): Promise<number[]> {
    try {
      const results = await chrome.scripting.executeScript({
        target: { tabId, allFrames: true },
        func: (flag: string) => {
          const isAlive = (globalThis as Record<string, unknown>)[flag];
          return typeof isAlive === 'function' && (isAlive as () => boolean)() === true;
        },
        args: [CONTENT_LOADED_FLAG],
      });
      const frames = results.filter((result) => result.result === true).map((result) => result.frameId);
      this.logger.debug('Frames with content script', { tabId, frames });
      return frames;
    } catch (error) {
      this.logger.warn('Could not inspect frames', {
        tabId,
        error: error instanceof Error ? error.message : String(error),
      });
      return [];
    }
  }

  async scanFields(tabId: number): Promise<FrameField[]> {
    const frames = await this.framesWithContentScript(tabId);
    const perFrame = await Promise.all(
      frames.map(async (frameId) => {
        const fields = await this.call(tabId, frameId, 'content/scan').catch((error: unknown) => {
          this.logger.warn('Frame scan failed', { tabId, frameId, error: String(error) });
          return [];
        });
        return fields.map((field) => ({ ...field, frameId }));
      }),
    );
    return perFrame.flat();
  }

  call<K extends ContentMessageType>(
    tabId: number,
    frameId: number,
    type: K,
    ...payload: ContentContracts[K]['request'] extends void ? [] : [ContentContracts[K]['request']]
  ): Promise<ContentContracts[K]['response']> {
    return callFrame(tabId, frameId, type, ...payload);
  }

  async hasTopFrameScript(tabId: number): Promise<boolean> {
    return (await this.framesWithContentScript(tabId)).includes(TOP_FRAME_ID);
  }

  /** Injected scripts load asynchronously, so poll until the top frame's script is listening. */
  async waitForTopFrame(tabId: number): Promise<boolean> {
    const deadline = Date.now() + CONTENT_READY_TIMEOUT_MS;
    while (Date.now() < deadline) {
      if (await this.hasTopFrameScript(tabId)) return true;
      await delay(CONTENT_READY_POLL_MS);
    }
    return false;
  }

  async openTabs(): Promise<Array<{ id: number; url: string }>> {
    const tabs = await chrome.tabs.query({});
    return tabs.flatMap((tab) => (tab.id !== undefined && tab.url ? [{ id: tab.id, url: tab.url }] : []));
  }

  async url(tabId: number): Promise<string | undefined> {
    try {
      return (await chrome.tabs.get(tabId)).url;
    } catch (error) {
      this.logger.warn('Could not read tab', {
        tabId,
        error: error instanceof Error ? error.message : String(error),
      });
      return undefined;
    }
  }

  async activeTabId(): Promise<number | undefined> {
    const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
    return tab?.id;
  }

  async toast(tabId: number, text: string): Promise<void> {
    await this.call(tabId, TOP_FRAME_ID, 'content/toast', { text }).catch(() => undefined);
  }
}
