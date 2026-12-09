import {
  BROADCAST_DATA_CHANGED,
  BROADCAST_FORM_CHANGED,
  type DataChangedBroadcast,
  type DataTopic,
  type FormChangedBroadcast,
} from '@/shared/messaging/contracts';

export class Broadcaster {
  notify(topic: DataTopic): void {
    const message: DataChangedBroadcast = { type: BROADCAST_DATA_CHANGED, topic };
    chrome.runtime.sendMessage(message).catch(() => undefined);
  }

  formChanged(tabId: number | undefined): void {
    if (tabId === undefined) return;
    const message: FormChangedBroadcast = { type: BROADCAST_FORM_CHANGED, tabId };
    chrome.runtime.sendMessage(message).catch(() => undefined);
  }
}
