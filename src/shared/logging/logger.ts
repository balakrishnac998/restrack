import { LogLevel } from '../constants/enums';
import { LOG_BUFFER_SIZE } from '../constants/limits';
import type { LogContext, LogEntry, LogSink } from './types';

const SECRET_PATTERNS: readonly RegExp[] = [
  /sk-[A-Za-z0-9_-]{8,}/g,
  /sk-ant-[A-Za-z0-9_-]{8,}/g,
  /Bearer\s+[A-Za-z0-9._-]{8,}/gi,
  /[A-Fa-f0-9]{32,}/g,
];
const REDACTED = '[redacted]';
const SECRET_KEY_NAMES = /key|secret|token|password|passphrase|authorization/i;

const redactString = (value: string): string =>
  SECRET_PATTERNS.reduce((text, pattern) => text.replace(pattern, REDACTED), value);

const redact = (value: unknown, keyName = ''): unknown => {
  if (SECRET_KEY_NAMES.test(keyName) && value !== undefined) return REDACTED;
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.map((item) => redact(item));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, redact(inner, key)]));
  }
  return value;
};

export class ConsoleSink implements LogSink {
  write(entry: LogEntry): void {
    const line = `[restrack:${entry.scope}] ${entry.message}`;
    const method = entry.level === LogLevel.Error ? 'error' : entry.level === LogLevel.Warn ? 'warn' : 'log';
    if (entry.context) console[method](`${line} ${JSON.stringify(entry.context)}`);
    else console[method](line);
  }
}

export class RingBufferSink implements LogSink {
  private readonly entries: LogEntry[] = [];

  write(entry: LogEntry): void {
    this.entries.push(entry);
    if (this.entries.length > LOG_BUFFER_SIZE) this.entries.shift();
  }

  snapshot(): LogEntry[] {
    return [...this.entries];
  }
}

export class Logger {
  constructor(
    private readonly scope: string,
    private readonly sinks: readonly LogSink[],
  ) {}

  child(scope: string): Logger {
    return new Logger(`${this.scope}:${scope}`, this.sinks);
  }

  debug(message: string, context?: LogContext): void {
    this.log(LogLevel.Debug, message, context);
  }

  info(message: string, context?: LogContext): void {
    this.log(LogLevel.Info, message, context);
  }

  warn(message: string, context?: LogContext): void {
    this.log(LogLevel.Warn, message, context);
  }

  error(message: string, error?: unknown, context?: LogContext): void {
    const errorContext =
      error instanceof Error
        ? { error: error.message, errorName: error.name, stack: error.stack }
        : { error };
    this.log(LogLevel.Error, message, { ...context, ...errorContext });
  }

  private log(level: LogLevel, message: string, context?: LogContext): void {
    const entry: LogEntry = {
      at: Date.now(),
      level,
      scope: this.scope,
      message: redactString(message),
      ...(context ? { context: redact(context) as LogContext } : {}),
    };
    for (const sink of this.sinks) sink.write(entry);
  }
}

export const createConsoleLogger = (scope: string): Logger => new Logger(scope, [new ConsoleSink()]);
