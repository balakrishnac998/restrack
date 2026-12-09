import { AppRoute } from '@/shared/constants/app';
import { KeychainStatus } from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import { Button, ButtonVariant, Card } from '../../components/primitives';
import { useBackground } from '../../lib/hooks';
import { navigate } from '../../lib/navigation';
import { ProfileSection } from '../profile/sections';

interface Step {
  readonly label: string;
  readonly done: boolean;
  readonly go: () => void;
  /** Shown as a reason the step can be skipped. */
  readonly optionalBecause?: string;
}

const AI_ONLY = 'optional, only for AI drafting';

export const GettingStarted = () => {
  const settings = useBackground('settings/get', [DataTopic.Settings]);
  const keychain = useBackground('keychain/status', [DataTopic.Providers]);
  const providers = useBackground('providers/list', [DataTopic.Providers]);
  const facts = useBackground('facts/list', [DataTopic.Profile]);
  const narratives = useBackground('narratives/list', [DataTopic.Profile]);

  if (!settings.data || settings.data.onboardingCompleted) return null;

  const steps: Step[] = [
    {
      label: 'Install the Keychain helper',
      done: keychain.data?.status === KeychainStatus.Ready,
      go: () => navigate(AppRoute.Settings),
      optionalBecause: AI_ONLY,
    },
    {
      label: 'Add an AI provider key',
      done: (providers.data?.length ?? 0) > 0,
      go: () => navigate(AppRoute.Settings),
      optionalBecause: AI_ONLY,
    },
    {
      label: 'Import your resume or add facts',
      done: (facts.data?.length ?? 0) > 0,
      go: () => navigate(AppRoute.Profile, `section=${ProfileSection.Resume}`),
    },
    {
      label: 'Add a project or experience story',
      done: (narratives.data?.length ?? 0) > 0,
      go: () => navigate(AppRoute.Profile, `section=${ProfileSection.Narratives}`),
    },
  ];

  return (
    <Card
      title="Getting started"
      actions={
        <Button
          variant={ButtonVariant.Ghost}
          onClick={() => void callBackground('settings/update', { onboardingCompleted: true })}
        >
          Dismiss
        </Button>
      }
    >
      <ol className="flex flex-col gap-2 text-sm">
        {steps.map((step) => (
          <li key={step.label} className="flex items-center justify-between gap-2">
            <span className={step.done ? 'text-slate-400 line-through' : ''}>
              {step.done ? '✓' : '○'} {step.label}
              {step.optionalBecause && !step.done && (
                <span className="ml-1 text-xs text-slate-500">({step.optionalBecause})</span>
              )}
            </span>
            {!step.done && (
              <Button variant={ButtonVariant.Secondary} onClick={step.go}>
                Go
              </Button>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
};
