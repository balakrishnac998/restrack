import { AppError, ErrorCode } from '../errors';
import type {
  BackgroundContracts,
  BackgroundMessageType,
  ContentContracts,
  ContentMessageType,
  Envelope,
  Result,
} from './contracts';

const unwrap = <T>(result: Result<T> | undefined): T => {
  if (!result) throw new AppError(ErrorCode.ContentScriptUnavailable);
  if (result.ok) return result.data;
  throw new AppError(result.error.code as ErrorCode, result.error.message);
};

export const callBackground = async <K extends BackgroundMessageType>(
  type: K,
  ...payload: BackgroundContracts[K]['request'] extends void ? [] : [BackgroundContracts[K]['request']]
): Promise<BackgroundContracts[K]['response']> => {
  const envelope: Envelope<K, unknown> = { type, payload: payload[0] };
  const result = (await chrome.runtime.sendMessage(envelope)) as Result<BackgroundContracts[K]['response']>;
  return unwrap(result);
};

export const callFrame = async <K extends ContentMessageType>(
  tabId: number,
  frameId: number,
  type: K,
  ...payload: ContentContracts[K]['request'] extends void ? [] : [ContentContracts[K]['request']]
): Promise<ContentContracts[K]['response']> => {
  const envelope: Envelope<K, unknown> = { type, payload: payload[0] };
  try {
    const result = (await chrome.tabs.sendMessage(tabId, envelope, { frameId })) as
      Result<ContentContracts[K]['response']> | undefined;
    return unwrap(result);
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(
      ErrorCode.ContentScriptUnavailable,
      error instanceof Error ? error.message : undefined,
    );
  }
};
