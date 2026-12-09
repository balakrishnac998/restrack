import { useState } from 'react';
import { BACKUP_FILE_PREFIX } from '@/shared/constants/app';
import { BACKUP_MIN_PASSPHRASE_LENGTH } from '@/shared/constants/limits';
import { callBackground } from '@/shared/messaging/client';
import {
  Banner,
  Button,
  ButtonVariant,
  Card,
  ErrorText,
  Label,
  TextInput,
  Tone,
} from '../../components/primitives';
import { downloadText, useAction } from '../../lib/hooks';

const BACKUP_MIME = 'application/json';
const BACKUP_EXTENSION = '.restrack.json';

export const BackupSection = () => {
  const [passphrase, setPassphrase] = useState('');
  const [file, setFile] = useState<File>();
  const [message, setMessage] = useState<string>();
  const valid = passphrase.length >= BACKUP_MIN_PASSPHRASE_LENGTH;

  const exportBackup = useAction(async () => {
    const { content } = await callBackground('backup/export', { passphrase });
    downloadText(
      `${BACKUP_FILE_PREFIX}-${new Date().toISOString().slice(0, 10)}${BACKUP_EXTENSION}`,
      content,
      BACKUP_MIME,
    );
    setMessage('Backup downloaded.');
  });

  const importBackup = useAction(async () => {
    if (
      !file ||
      !window.confirm('Importing replaces your current profile, answers and applications. Continue?')
    )
      return;
    await callBackground('backup/import', { passphrase, content: await file.text() });
    setMessage('Backup restored.');
  });

  return (
    <Card title="Backup">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-slate-600">
          Backups are encrypted with your passphrase and include your profile, answers and applications. API
          keys are never included.
        </p>
        <Label
          text="Passphrase"
          hint={`At least ${BACKUP_MIN_PASSPHRASE_LENGTH} characters. Restrack cannot recover it.`}
        >
          <TextInput
            type="password"
            autoComplete="new-password"
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
          />
        </Label>
        <div className="flex flex-wrap items-center gap-2">
          <Button busy={exportBackup.busy} disabled={!valid} onClick={() => void exportBackup.run()}>
            Export backup
          </Button>
          <input
            type="file"
            accept={`${BACKUP_EXTENSION},${BACKUP_MIME}`}
            onChange={(event) => setFile(event.target.files?.[0])}
          />
          <Button
            variant={ButtonVariant.Secondary}
            busy={importBackup.busy}
            disabled={!valid || !file}
            onClick={() => void importBackup.run()}
          >
            Import backup
          </Button>
        </div>
        {message && <Banner tone={Tone.Success}>{message}</Banner>}
        <ErrorText error={exportBackup.error ?? importBackup.error} />
      </div>
    </Card>
  );
};
