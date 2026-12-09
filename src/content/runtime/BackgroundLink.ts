import { callBackground } from '@/shared/messaging/client';
import type { BackgroundContracts, BackgroundMessageType } from '@/shared/messaging/contracts';
import type { ExtensionLifetime } from './ExtensionLifetime';

/**
 * The content script's only way to message the background. Resolves to undefined, without throwing,
 * when the extension has been reloaded or removed, since there is nobody left to answer.
 */
export class BackgroundLink {
  constructor(private readonly lifetime: ExtensionLifetime) {}

  async send<K extends BackgroundMessageType>(
    type: K,
    ...payload: BackgroundContracts[K]['request'] extends void ? [] : [BackgroundContracts[K]['request']]
  ): Promise<BackgroundContracts[K]['response'] | undefined> {
    if (!this.lifetime.ensureAlive()) return undefined;
    try {
      return await callBackground(type, ...payload);
    } catch (error) {
      if (!this.lifetime.ensureAlive()) return undefined;
      throw error;
    }
  }
}
