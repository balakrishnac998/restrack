import { DataTopic } from '@/shared/messaging/contracts';
import type { Settings } from '@/shared/types/domain';
import type { ChromeStorageStore } from '@/storage/settings/ChromeStorageStore';
import type { Broadcaster } from '../infra/Broadcaster';
import type { ContextMenuRegistry } from '../infra/ContextMenuRegistry';
import type { SiteAccessService } from './SiteAccessService';

export class SettingsService {
  constructor(
    private readonly store: ChromeStorageStore<Settings>,
    private readonly siteAccess: SiteAccessService,
    private readonly broadcaster: Broadcaster,
    private readonly menus: ContextMenuRegistry,
  ) {}

  get(): Promise<Settings> {
    return this.store.read();
  }

  async update(patch: Partial<Settings>): Promise<Settings> {
    const before = await this.store.read();
    const next = await this.store.write({ ...before, ...patch });
    if (patch.sites) await this.syncAccess(next);
    this.broadcaster.notify(DataTopic.Settings);
    return next;
  }

  async syncSites(): Promise<Settings> {
    const settings = await this.store.read();
    await this.syncAccess(settings);
    return settings;
  }

  private async syncAccess(settings: Settings): Promise<void> {
    await this.menus.sync(await this.siteAccess.sync(settings));
  }
}
