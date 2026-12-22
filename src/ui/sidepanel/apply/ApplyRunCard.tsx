import { ApplyActivity, ApplyPauseReason, ApplyReviewKind, ApplyRunStatus } from '@/shared/constants/enums';
import type { ApplyRun } from '@/shared/types/apply';
import {
  Badge,
  Banner,
  Button,
  ButtonVariant,
  Card,
  CopyButton,
  ErrorText,
  Tone,
} from '../../components/primitives';
import type { ApplyRunSession } from './useApplyRun';

const STATUS: Readonly<Record<ApplyRunStatus, { label: string; tone: Tone }>> = {
  [ApplyRunStatus.Running]: { label: 'Working', tone: Tone.Info },
  [ApplyRunStatus.Paused]: { label: 'Waiting for you', tone: Tone.Warning },
  [ApplyRunStatus.ReadyForReview]: { label: 'Ready for you to submit', tone: Tone.Success },
  [ApplyRunStatus.Stopped]: { label: 'Stopped', tone: Tone.Neutral },
  [ApplyRunStatus.Failed]: { label: 'Failed', tone: Tone.Danger },
};

const ACTIVITY: Readonly<Record<ApplyActivity, string>> = {
  [ApplyActivity.Filling]: 'Filling what Restrack knows…',
  [ApplyActivity.Drafting]: 'Drafting answers to open questions…',
  [ApplyActivity.MovingOn]: 'Going to the next step…',
};

const PAUSE: Readonly<Record<ApplyPauseReason, string>> = {
  [ApplyPauseReason.SignIn]:
    'This site wants you to sign in or create an account. Do that, then press Continue.',
  [ApplyPauseReason.Captcha]: 'There is a captcha on the page. Solve it, then press Continue.',
  [ApplyPauseReason.NeedsInput]:
    'Restrack couldn’t fill these required fields. Answer them below or on the page, then press Continue.',
  [ApplyPauseReason.NoNextButton]:
    'Restrack couldn’t find a Next or Submit button. Move to the next step yourself, then press Continue.',
  [ApplyPauseReason.NoProgress]:
    'The form didn’t move on after Next. Check the page for errors, fix them, then press Continue.',
  [ApplyPauseReason.NoForm]:
    'No application form on this page. Open the form (for example Easy Apply), then press Continue.',
  [ApplyPauseReason.StepLimit]: 'This form has a lot of steps. Press Continue to keep going.',
  [ApplyPauseReason.Interrupted]:
    'Chrome paused Restrack in the middle of the run. Press Continue to pick up where it left off.',
};

const REVIEW_KIND: Readonly<Record<ApplyReviewKind, string>> = {
  [ApplyReviewKind.Drafted]: 'AI draft',
  [ApplyReviewKind.Reused]: 'Past answer',
};

const ReviewList = ({ run }: { run: ApplyRun }) => (
  <details open={run.status === ApplyRunStatus.ReadyForReview} className="text-sm">
    <summary className="cursor-pointer select-none font-medium text-brand-700">
      Check these {run.review.length} answer(s) before you submit
    </summary>
    <ul className="mt-2 flex flex-col gap-3">
      {run.review.map((item, index) => (
        <li
          key={`${item.step}-${index}`}
          className="flex flex-col gap-1 border-b border-slate-100 pb-2 last:border-0"
        >
          <div className="flex items-center gap-2">
            <span className="font-medium">{item.label}</span>
            <Badge tone={item.kind === ApplyReviewKind.Drafted ? Tone.Info : Tone.Neutral}>
              {REVIEW_KIND[item.kind]}
            </Badge>
            <span className="text-xs text-slate-500">Step {item.step}</span>
          </div>
          <p className="whitespace-pre-wrap text-xs text-slate-700">{item.text}</p>
          <div>
            <CopyButton text={item.text} />
          </div>
        </li>
      ))}
    </ul>
  </details>
);

export const ApplyRunCard = ({ session }: { session: ApplyRunSession }) => {
  const { run } = session;
  if (!run) return null;
  const status = STATUS[run.status];
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          Apply for me <Badge tone={status.tone}>{status.label}</Badge>
        </span>
      }
      actions={
        run.status === ApplyRunStatus.Running ? (
          <Button
            variant={ButtonVariant.Secondary}
            busy={session.stop.busy}
            onClick={() => void session.stop.run()}
          >
            Stop
          </Button>
        ) : run.status === ApplyRunStatus.Paused ? (
          <Button busy={session.resume.busy} onClick={() => void session.resume.run()}>
            Continue
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-2">
        <p className="text-xs text-slate-500">
          Step {run.step} · {run.filled} field(s) filled
          {run.activity && ` · ${ACTIVITY[run.activity]}`}
        </p>
        {run.status === ApplyRunStatus.Paused && run.pause && (
          <Banner tone={Tone.Warning}>
            {PAUSE[run.pause.reason]}
            {run.pause.fields && run.pause.fields.length > 0 && (
              <ul className="mt-1 list-disc pl-4">
                {run.pause.fields.map((field, index) => (
                  <li key={`${index}-${field}`}>{field || 'Unlabelled field'}</li>
                ))}
              </ul>
            )}
          </Banner>
        )}
        {run.status === ApplyRunStatus.ReadyForReview && (
          <Banner tone={Tone.Success}>
            Every step is filled and Restrack stopped before Submit.{' '}
            {run.review.length > 0
              ? 'Read the answers below, then press Submit on the page yourself.'
              : 'Check the form, then press Submit on the page yourself.'}
          </Banner>
        )}
        {run.status === ApplyRunStatus.Failed && <ErrorText error={run.error} />}
        <ErrorText error={session.start.error ?? session.resume.error ?? session.stop.error} />
        {run.review.length > 0 && <ReviewList run={run} />}
      </div>
    </Card>
  );
};
