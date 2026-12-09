import { AppError, ErrorCode } from '@/shared/errors';
import type { Logger } from '@/shared/logging/logger';
import type { Settings } from '@/shared/types/domain';
import { isUrlEnabled, siteEntryForUrl } from '@/core/sites/sitePattern';
import type { TabGateway } from '../infra/TabGateway';
import type { SettingsService } from './SettingsService';
import type { SiteAccessService } from './SiteAccessService';

/**
 * Makes sure Restrack runs in a given tab. Registered content scripts only reach pages loaded after
 * registration, so tabs opened earlier get the script injected on demand.
 */
export class PageAccessService {
  constructor(
    private readonly settings: SettingsService,
    private readonly siteAccess: SiteAccessService,
    private readonly tabs: TabGateway,
    private readonly logger: Logger,
  ) {}

  /** Throws when the tab can't have a working content script, so callers fail with the real reason. */
  async ensureActive(tabId: number): Promise<void> {
    const [url, settings] = await Promise.all([this.tabs.url(tabId), this.settings.get()]);
    if (!url || !isUrlEnabled(settings.sites, url)) {
      this.logger.info('Tab is not on an enabled site', { tabId });
      throw new AppError(ErrorCode.SiteNotEnabled);
    }
    if (await this.tabs.hasTopFrameScript(tabId)) return;
    await this.siteAccess.inject(tabId);
    if (await this.tabs.waitForTopFrame(tabId)) {
      this.logger.info('Content script injected into open tab', { tabId });
      return;
    }
    this.logger.warn('Content script did not start after injection', { tabId });
    throw new AppError(ErrorCode.ContentScriptUnavailable, 'Content script did not start after injection');
  }

  /**
   * Registered content scripts only reach pages loaded later, so after an install, update or reload,
   * open tabs on enabled sites get a fresh copy. Old copies there notice they are stale and stop.
   */
  async activateOpenTabs(): Promise<void> {
    const [tabs, settings] = await Promise.all([this.tabs.openTabs(), this.settings.get()]);
    const enabled = tabs.filter((tab) => isUrlEnabled(settings.sites, tab.url));
    const stale = await Promise.all(
      enabled.map(async (tab) => ((await this.tabs.hasTopFrameScript(tab.id)) ? undefined : tab.id)),
    );
    const targets = stale.filter((tabId): tabId is number => tabId !== undefined);
    this.logger.info('Activating open tabs', {
      open: tabs.length,
      enabled: enabled.length,
      injected: targets.length,
    });
    await Promise.all(targets.map((tabId) => this.siteAccess.inject(tabId)));
  }

  /** The caller must already hold the host permission; only extension pages can prompt for it. */
  async enableTab(tabId: number): Promise<Settings> {
    const [url, settings] = await Promise.all([this.tabs.url(tabId), this.settings.get()]);
    const site = url ? siteEntryForUrl(settings.sites, url) : undefined;
    if (!site) throw new AppError(ErrorCode.UnsupportedPage);
    if (!(await chrome.permissions.contains({ origins: [site.pattern] })))
      throw new AppError(ErrorCode.PermissionDenied, `No host permission for ${site.pattern}`);

    const enabled = { ...site, enabled: true };
    const known = settings.sites.some((candidate) => candidate.pattern === site.pattern);
    const sites = known
      ? settings.sites.map((candidate) => (candidate.pattern === site.pattern ? enabled : candidate))
      : [...settings.sites, enabled];
    this.logger.info('Enabling site from tab', { tabId, pattern: site.pattern, added: !known });
    const next = await this.settings.update({ sites });
    await this.ensureActive(tabId);
    return next;
  }
}
