import { Alarm, APP_NAME, APP_PAGE_PATH, AppRoute } from '@/shared/constants/app';
import { ApplicationStatus } from '@/shared/constants/enums';
import { FOLLOW_UP_AFTER_DAYS, FOLLOW_UP_CHECK_PERIOD_MINUTES, MS_PER_DAY } from '@/shared/constants/limits';
import type { Logger } from '@/shared/logging/logger';
import type { Application } from '@/shared/types/domain';
import { now } from '@/shared/utils/ids';
import type { ApplicationService } from './ApplicationService';

const ACTIVE_STATUSES: ReadonlySet<ApplicationStatus> = new Set([
  ApplicationStatus.Applied,
  ApplicationStatus.Assessment,
  ApplicationStatus.Interviewing,
]);

const NOTIFICATION_PREFIX = 'follow-up:';
const NOTIFICATION_ICON = 'icons/icon-128.png';

export class ReminderService {
  constructor(
    private readonly applications: ApplicationService,
    private readonly logger: Logger,
  ) {}

  async schedule(): Promise<void> {
    await chrome.alarms.create(Alarm.FollowUpCheck, {
      periodInMinutes: FOLLOW_UP_CHECK_PERIOD_MINUTES,
      delayInMinutes: 1,
    });
  }

  async check(): Promise<void> {
    const due = (await this.applications.list()).filter((application) => this.isDue(application));
    this.logger.info('Follow-up check', { due: due.length });
    for (const application of due) {
      await chrome.notifications.create(`${NOTIFICATION_PREFIX}${application.id}`, {
        type: 'basic',
        iconUrl: chrome.runtime.getURL(NOTIFICATION_ICON),
        title: `${APP_NAME}: follow up with ${application.job.company || 'this company'}?`,
        message: `${application.job.title || 'Your application'} has had no update for a while.`,
      });
      await this.applications.update({ ...application, followUpNotifiedAt: now() });
    }
  }

  async openFromNotification(notificationId: string): Promise<void> {
    if (!notificationId.startsWith(NOTIFICATION_PREFIX)) return;
    const id = notificationId.slice(NOTIFICATION_PREFIX.length);
    await chrome.tabs.create({
      url: chrome.runtime.getURL(`${APP_PAGE_PATH}#/${AppRoute.Dashboard}?application=${id}`),
    });
    await chrome.notifications.clear(notificationId);
  }

  private isDue(application: Application): boolean {
    if (!ACTIVE_STATUSES.has(application.status) || application.followUpNotifiedAt) return false;
    if (application.followUpAt) return application.followUpAt <= now();
    return now() - application.updatedAt >= FOLLOW_UP_AFTER_DAYS * MS_PER_DAY;
  }
}
