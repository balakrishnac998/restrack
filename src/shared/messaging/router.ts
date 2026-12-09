import { toAppError } from '../errors';
import type { Logger } from '../logging/logger';
import type { Contract, Envelope, Result } from './contracts';

export type Handler<C extends Contract<unknown, unknown>> = (
  payload: C['request'],
  sender: chrome.runtime.MessageSender,
) => Promise<C['response']> | C['response'];

export type ContractMap<T> = { [K in keyof T]: Contract<unknown, unknown> };

export type HandlerMap<T extends ContractMap<T>> = { [K in keyof T]?: Handler<T[K]> };

export class MessageRouter<T extends ContractMap<T>> {
  private readonly handlers = new Map<string, Handler<Contract<unknown, unknown>>>();

  constructor(private readonly logger: Logger) {}

  registerAll(map: HandlerMap<T>): void {
    for (const [type, handler] of Object.entries(map)) {
      if (handler) this.handlers.set(type, handler as Handler<Contract<unknown, unknown>>);
    }
  }

  canHandle(message: unknown): message is Envelope<string, unknown> {
    return (
      typeof message === 'object' &&
      message !== null &&
      'type' in message &&
      typeof (message as { type: unknown }).type === 'string' &&
      this.handlers.has((message as { type: string }).type)
    );
  }

  listen(): void {
    chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
      if (!this.canHandle(message)) return false;
      void this.dispatch(message, sender).then(sendResponse);
      return true;
    });
  }

  async dispatch(
    message: Envelope<string, unknown>,
    sender: chrome.runtime.MessageSender,
  ): Promise<Result<unknown>> {
    const handler = this.handlers.get(message.type);
    if (!handler)
      return { ok: false, error: { code: 'notFound', message: `No handler for ${message.type}` } };
    try {
      const data = await handler(message.payload, sender);
      return { ok: true, data };
    } catch (error) {
      const appError = toAppError(error);
      this.logger.error('Message handler failed', error, { type: message.type, code: appError.code });
      return { ok: false, error: { code: appError.code, message: appError.message } };
    }
  }
}
