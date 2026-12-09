import { StorageKey } from '@/shared/constants/app';
import type { TabJobContext } from '@/shared/types/domain';
import { TabSessionStore } from './TabSessionStore';

export class TabJobStore extends TabSessionStore<TabJobContext> {
  constructor(area: chrome.storage.StorageArea = chrome.storage.session) {
    super(StorageKey.TabJobs, area);
  }
}
