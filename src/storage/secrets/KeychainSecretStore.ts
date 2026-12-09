import { NATIVE_HOST_NAME } from '@/shared/constants/app';
import { NATIVE_HOST_TIMEOUT_MS } from '@/shared/constants/limits';
import { AppError, ErrorCode } from '@/shared/errors';
import type { Logger } from '@/shared/logging/logger';
import { newId } from '@/shared/utils/ids';
import type { SecretStore } from './SecretStore';

enum HostOp {
  Ping = 'ping',
  Has = 'has',
  Get = 'get',
  Set = 'set',
  Delete = 'delete',
}

interface HostResponse {
  readonly id: string;
  readonly ok: boolean;
  readonly value?: unknown;
  readonly error?: { readonly code: string; readonly message: string };
}

const HOST_ERROR_CODES: Readonly<Record<string, ErrorCode>> = {
  notFound: ErrorCode.MissingApiKey,
  denied: ErrorCode.KeychainDenied,
  badRequest: ErrorCode.Validation,
  failure: ErrorCode.KeychainFailure,
};

const HOST_MISSING_PATTERN =
  /native messaging host not found|access to the specified native messaging host is forbidden/i;

export class KeychainSecretStore implements SecretStore {
  constructor(private readonly logger: Logger) {}

  async ping(): Promise<void> {
    await this.send({ op: HostOp.Ping });
  }

  async has(account: string): Promise<boolean> {
    return (await this.send({ op: HostOp.Has, account })) === true;
  }

  async get(account: string, reason: string): Promise<string> {
    const value = await this.send({ op: HostOp.Get, account, reason });
    if (typeof value !== 'string')
      throw new AppError(ErrorCode.KeychainFailure, 'Unexpected Keychain response');
    return value;
  }

  async set(account: string, secret: string, label: string): Promise<void> {
    await this.send({ op: HostOp.Set, account, secret, label });
  }

  async delete(account: string): Promise<void> {
    await this.send({ op: HostOp.Delete, account });
  }

  private async send(request: Record<string, unknown>): Promise<unknown> {
    const id = newId();
    const startedAt = Date.now();
    this.logger.debug('Keychain request', { op: request.op, account: request.account });
    const response = await this.withTimeout(this.sendNative({ ...request, id }));
    this.logger.debug('Keychain response', { op: request.op, ok: response.ok, ms: Date.now() - startedAt });
    if (!response.ok) {
      const code = HOST_ERROR_CODES[response.error?.code ?? ''] ?? ErrorCode.KeychainFailure;
      throw new AppError(code, response.error?.message);
    }
    return response.value;
  }

  private sendNative(message: Record<string, unknown>): Promise<HostResponse> {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, message, (response: HostResponse | undefined) => {
        const lastError = chrome.runtime.lastError;
        if (lastError) {
          const missing = HOST_MISSING_PATTERN.test(lastError.message ?? '');
          reject(
            new AppError(
              missing ? ErrorCode.KeychainHelperMissing : ErrorCode.KeychainFailure,
              lastError.message,
            ),
          );
          return;
        }
        if (!response) {
          reject(new AppError(ErrorCode.KeychainFailure, 'Empty response from Keychain helper'));
          return;
        }
        resolve(response);
      });
    });
  }

  private withTimeout<T>(promise: Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new AppError(ErrorCode.KeychainFailure, 'Keychain helper timed out')),
        NATIVE_HOST_TIMEOUT_MS,
      );
      promise.then(
        (value) => {
          clearTimeout(timer);
          resolve(value);
        },
        (error: unknown) => {
          clearTimeout(timer);
          reject(error);
        },
      );
    });
  }
}
