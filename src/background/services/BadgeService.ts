import { APP_NAME } from '@/shared/constants/app';
import type { Logger } from '@/shared/logging/logger';
import type { DuplicateHit } from '@/shared/types/fill';
import type { TabSessionStore } from '../infra/TabSessionStore';

export interface BadgeState {
  readonly duplicates: readonly DuplicateHit[];
  readonly requiredLeft: number;
}

const EMPTY_STATE: BadgeState = { duplicates: [], requiredLeft: 0 };
const DUPLICATE_TEXT = '!';
const DUPLICATE_COLOR = '#dc2626';
const REQUIRED_COLOR = '#d97706';
const DEFAULT_TITLE = `Open ${APP_NAME}`;

/** The toolbar badge per tab: "!" when you applied to this company before, else the required fields left. */
export class BadgeService {
  constructor(
    private readonly store: TabSessionStore<BadgeState>,
    private readonly logger: Logger,
  ) {}

  async setDuplicates(tabId: number, duplicates: readonly DuplicateHit[]): Promise<void> {
    await this.update(tabId, { duplicates });
  }

  async setRequiredLeft(tabId: number, requiredLeft: number): Promise<void> {
    await this.update(tabId, { requiredLeft });
  }

  async reset(tabId: number): Promise<void> {
    await this.store.clear(tabId);
    await this.render(tabId, EMPTY_STATE);
  }

  forgetTab(tabId: number): Promise<void> {
    return this.store.clear(tabId);
  }

  private async update(tabId: number, patch: Partial<BadgeState>): Promise<void> {
    const next = { ...EMPTY_STATE, ...(await this.store.get(tabId)), ...patch };
    await this.store.set(tabId, next);
    await this.render(tabId, next);
  }

  private async render(tabId: number, state: BadgeState): Promise<void> {
    const [duplicate] = state.duplicates;
    const lines = [
      DEFAULT_TITLE,
      ...(duplicate
        ? [
            `You applied to ${duplicate.company} ${duplicate.daysAgo} days ago (${duplicate.title || 'another role'}).`,
          ]
        : []),
      ...(state.requiredLeft > 0 ? [`${state.requiredLeft} required field(s) still empty.`] : []),
    ];
    const text = duplicate ? DUPLICATE_TEXT : state.requiredLeft > 0 ? String(state.requiredLeft) : '';
    try {
      await Promise.all([
        chrome.action.setBadgeText({ tabId, text }),
        chrome.action.setBadgeBackgroundColor({ tabId, color: duplicate ? DUPLICATE_COLOR : REQUIRED_COLOR }),
        chrome.action.setTitle({ tabId, title: lines.join('\n') }),
      ]);
      this.logger.debug('Badge updated', { tabId, text });
    } catch (error) {
      this.logger.debug('Badge not updated; tab is gone', { tabId, error: String(error) });
    }
  }
}
