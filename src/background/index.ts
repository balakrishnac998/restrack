import contentScriptPath from '@/content/index.ts?script';
import { Alarm, Command } from '@/shared/constants/app';
import { MessageRouter } from '@/shared/messaging/router';
import type { BackgroundContracts } from '@/shared/messaging/contracts';
import { toAppError } from '@/shared/errors';
import { createContainer } from './container';
import { createHandlers } from './handlers';
import { TOP_FRAME_ID } from './infra/TabGateway';

const container = createContainer(contentScriptPath);
const { logger } = container;

const router = new MessageRouter<BackgroundContracts>(logger.child('router'));
router.registerAll(createHandlers(container));
router.listen();

const runSafely = (flow: string, task: () => Promise<unknown>): void => {
  task().catch((error: unknown) => logger.error(`${flow} failed`, error, { code: toAppError(error).code }));
};

// Set on every service-worker start, independent of the install steps below: if it only ran
// after them, any failure there (e.g. injecting into an open tab) left the toolbar icon inert.
runSafely('panel behavior', () => chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }));

chrome.runtime.onInstalled.addListener((details) => {
  logger.info('Extension installed or updated', { reason: details.reason });
  runSafely('install setup', async () => {
    await container.profile.seedDefaults();
    await container.settings.syncSites();
    await container.pageAccess.activateOpenTabs();
    await container.reminders.schedule();
  });
});

chrome.runtime.onStartup.addListener(() => {
  runSafely('startup', async () => {
    await container.settings.syncSites();
    await container.reminders.schedule();
  });
});

chrome.commands.onCommand.addListener((command) => {
  logger.info('Keyboard command', { command });
  runSafely(`command ${command}`, async () => {
    const tabId = await container.tabs.activeTabId();
    if (tabId === undefined) return;
    if (command === Command.FillFacts) await container.fill.quickFacts(tabId);
    if (command === Command.SaveJob) {
      const { job } = await container.applications.currentView(tabId);
      await container.applications.saveJob(job, tabId);
      await container.tabs.toast(
        tabId,
        `Saved ${job.title || 'this job'} at ${job.company || 'this company'}.`,
      );
    }
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === Alarm.FollowUpCheck) runSafely('follow-up check', () => container.reminders.check());
});

chrome.notifications.onClicked.addListener((notificationId) => {
  runSafely('open notification', () => container.reminders.openFromNotification(notificationId));
});

chrome.permissions.onAdded.addListener(() =>
  runSafely('permission sync', () => container.settings.syncSites()),
);
chrome.permissions.onRemoved.addListener(() =>
  runSafely('permission sync', () => container.settings.syncSites()),
);

chrome.tabs.onCreated.addListener((tab) => {
  if (tab.id === undefined || tab.openerTabId === undefined) return;
  const { id, openerTabId } = tab;
  runSafely('inherit tab job', () => container.jobs.inheritFromOpener(openerTabId, id));
});

chrome.tabs.onRemoved.addListener((tabId) =>
  runSafely('forget tab', () =>
    Promise.all([
      container.jobs.forgetTab(tabId),
      container.fill.forgetTab(tabId),
      container.badge.forgetTab(tabId),
      container.menus.forgetTab(tabId),
      container.applyRuns.forgetTab(tabId),
    ]),
  ),
);

chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.url !== undefined) runSafely('page check', () => container.applications.checkPage(tabId));
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (tab?.id === undefined) return;
  const { id: tabId } = tab;
  runSafely(`context menu ${info.menuItemId}`, () =>
    container.menus.handle(info.menuItemId, tabId, info.frameId ?? TOP_FRAME_ID),
  );
});
