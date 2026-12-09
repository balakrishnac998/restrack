import { useState } from 'react';
import { LogLevel } from '@/shared/constants/enums';
import {
  Badge,
  Button,
  ButtonVariant,
  Card,
  Empty,
  ErrorText,
  Select,
  Tone,
  enumChoices,
} from '../../components/primitives';
import { downloadText, useBackground } from '../../lib/hooks';

const ALL = '';
const LOG_MIME = 'application/json';
const LOG_FILE = 'restrack-logs.json';
const JSON_INDENT = 2;

const LEVEL_TONE: Readonly<Record<LogLevel, Tone>> = {
  [LogLevel.Debug]: Tone.Neutral,
  [LogLevel.Info]: Tone.Info,
  [LogLevel.Warn]: Tone.Warning,
  [LogLevel.Error]: Tone.Danger,
};

export const LogsSection = () => {
  const logs = useBackground('logs/list', []);
  const [level, setLevel] = useState<LogLevel | typeof ALL>(ALL);
  const entries = [...(logs.data ?? [])].reverse().filter((entry) => !level || entry.level === level);

  return (
    <Card
      title="Logs"
      actions={
        <>
          <Select
            value={level}
            choices={[{ value: ALL, label: 'All levels' }, ...enumChoices(LogLevel)]}
            onChange={setLevel}
          />
          <Button variant={ButtonVariant.Ghost} onClick={logs.reload}>
            Refresh
          </Button>
          <Button
            variant={ButtonVariant.Ghost}
            onClick={() =>
              downloadText(LOG_FILE, JSON.stringify(logs.data ?? [], null, JSON_INDENT), LOG_MIME)
            }
          >
            Download
          </Button>
        </>
      }
    >
      <p className="mb-2 text-xs text-slate-500">
        Recent activity for troubleshooting. API keys and personal values are redacted.
      </p>
      <ErrorText error={logs.error} />
      {entries.length === 0 ? (
        <Empty>No log entries.</Empty>
      ) : (
        <div className="max-h-96 overflow-auto font-mono text-xs">
          {entries.map((entry, index) => (
            <div key={`${entry.at}-${index}`} className="flex gap-2 border-t border-slate-100 py-1">
              <span className="shrink-0 text-slate-400">{new Date(entry.at).toLocaleTimeString()}</span>
              <Badge tone={LEVEL_TONE[entry.level]}>{entry.level}</Badge>
              <span className="shrink-0 text-slate-500">{entry.scope}</span>
              <span>
                {entry.message}
                {entry.context && <span className="text-slate-400"> {JSON.stringify(entry.context)}</span>}
              </span>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
