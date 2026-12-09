import { KeychainStatus } from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import { Badge, Button, ButtonVariant, Card, ErrorText, Tone } from '../../components/primitives';
import { useAction, useBackground } from '../../lib/hooks';

const STATUS_TONE: Readonly<Record<KeychainStatus, Tone>> = {
  [KeychainStatus.Ready]: Tone.Success,
  [KeychainStatus.HelperMissing]: Tone.Warning,
  [KeychainStatus.Error]: Tone.Danger,
};

const INSTALL_COMMAND = 'bash native-host/install.sh';

export const KeychainSection = () => {
  const status = useBackground('keychain/status', [DataTopic.Providers]);
  const lock = useAction(() => callBackground('keychain/lock'));
  const current = status.data?.status;

  return (
    <Card
      title="API key storage (macOS Keychain)"
      actions={
        <>
          {current && <Badge tone={STATUS_TONE[current]}>{current}</Badge>}
          <Button variant={ButtonVariant.Ghost} onClick={status.reload}>
            Recheck
          </Button>
          <Button variant={ButtonVariant.Secondary} busy={lock.busy} onClick={() => void lock.run()}>
            Lock now
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-slate-600">
          Keys are stored in your login Keychain, never in the browser. Restrack asks for Touch ID or your
          password the first time it needs a key in a browser session, then keeps it in memory until the
          browser closes or you lock it.
        </p>
        {status.data && <p>{status.data.message}</p>}
        {current === KeychainStatus.HelperMissing && (
          <div className="rounded-md bg-slate-50 p-3">
            <p className="mb-1 font-medium">Install the Keychain helper</p>
            <ol className="list-decimal pl-5 text-slate-700">
              <li>Open Terminal in the folder you unzipped Restrack into.</li>
              <li>
                Run <code className="rounded bg-white px-1">{INSTALL_COMMAND}</code>
              </li>
              <li>Restart the browser, then press Recheck.</li>
            </ol>
          </div>
        )}
        <ErrorText error={status.error ?? lock.error} />
      </div>
    </Card>
  );
};
