import type { LogLevel } from '../constants/enums';

export type LogContext = Readonly<Record<string, unknown>>;

export interface LogEntry {
  readonly at: number;
  readonly level: LogLevel;
  readonly scope: string;
  readonly message: string;
  readonly context?: LogContext;
}

export interface LogSink {
  write(entry: LogEntry): void;
}
