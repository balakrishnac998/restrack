import {
  BROADCAST_DATA_CHANGED,
  BROADCAST_FIELD_EDITED,
  BROADCAST_FORM_CHANGED,
  type DataChangedBroadcast,
  type DataTopic,
  type FieldEditedBroadcast,
  type FormChangedBroadcast,
} from '@/shared/messaging/contracts';
import type { FieldEdit } from '@/shared/types/fill';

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

  fieldEdited(tabId: number | undefined, frameId: number | undefined, edit: FieldEdit): void {
    if (tabId === undefined || frameId === undefined) return;
    const message: FieldEditedBroadcast = { type: BROADCAST_FIELD_EDITED, tabId, frameId, ...edit };
    chrome.runtime.sendMessage(message).catch(() => undefined);
  }
}
