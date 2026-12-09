import { useEffect, useState } from 'react';
import { ApplicationStatus } from '@/shared/constants/enums';
import { MS_PER_DAY } from '@/shared/constants/limits';
import { callBackground } from '@/shared/messaging/client';
import type { MatchReport } from '@/shared/messaging/contracts';
import type { Application } from '@/shared/types/domain';
import { now } from '@/shared/utils/ids';
import { MoneyFormatter } from '@/core/money/MoneyFormatter';
import {
  Badge,
  Button,
  ButtonVariant,
  Card,
  ErrorText,
  Label,
  Select,
  CopyButton,
  TextArea,
  TextInput,
  enumChoices,
} from '../../components/primitives';
import { AiButton } from '../../components/ai';
import { STATUS_TONE, countryName } from '../../components/domain';
import { downloadText, formatDate, useAction } from '../../lib/hooks';

const TEXT_MIME = 'text/plain';
const DATE_INPUT_LENGTH = 10;

const toDateInput = (timestamp: number | undefined): string =>
  timestamp ? new Date(timestamp).toISOString().slice(0, DATE_INPUT_LENGTH) : '';
const fromDateInput = (value: string): number | undefined => (value ? new Date(value).getTime() : undefined);

export const ApplicationDrawer = ({
  application,
  onClose,
}: {
  application: Application;
  onClose: () => void;
}) => {
  const [notes, setNotes] = useState(application.notes);
  const [statusNote, setStatusNote] = useState('');
  const [match, setMatch] = useState<MatchReport>();
  const [gaps, setGaps] = useState<string>();

  useEffect(() => {
    setNotes(application.notes);
    setMatch(undefined);
    setGaps(undefined);
  }, [application.id]);

  const update = useAction((patch: Partial<Application>) =>
    callBackground('applications/update', { ...application, ...patch }),
  );
  const changeStatus = useAction(async (status: ApplicationStatus) => {
    await callBackground('applications/status', {
      id: application.id,
      status,
      ...(statusNote ? { note: statusNote } : {}),
    });
    setStatusNote('');
  });
  const coverLetter = useAction(() => callBackground('applications/cover-letter', { id: application.id }));
  const computeMatch = useAction(async () =>
    setMatch(await callBackground('applications/match', { id: application.id })),
  );
  const explainGaps = useAction(async () =>
    setGaps((await callBackground('applications/explain-gaps', { id: application.id })).text),
  );
  const remove = useAction(async () => {
    if (!window.confirm('Delete this application and its history?')) return;
    await callBackground('applications/delete', { id: application.id });
    onClose();
  });

  const { job } = application;
  const error =
    update.error ??
    changeStatus.error ??
    coverLetter.error ??
    computeMatch.error ??
    explainGaps.error ??
    remove.error;

  return (
    <div className="fixed inset-0 z-10 flex justify-end bg-slate-900/30" onClick={onClose}>
      <aside
        className="flex h-full w-full max-w-xl flex-col gap-4 overflow-y-auto bg-slate-50 p-5 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold">{job.title || 'Untitled role'}</h2>
            <div className="text-sm text-slate-600">
              {job.company} · {countryName(job.geography.countryCode)} · {job.geography.workMode}
            </div>
            <a className="text-xs text-brand-700 underline" href={job.url} target="_blank" rel="noreferrer">
              Open job posting
            </a>
          </div>
          <Button variant={ButtonVariant.Ghost} onClick={onClose}>
            Close
          </Button>
        </header>
        <ErrorText error={error} />

        <Card
          title="Status"
          actions={<Badge tone={STATUS_TONE[application.status]}>{application.status}</Badge>}
        >
          <div className="flex flex-col gap-2">
            <div className="grid grid-cols-2 gap-2">
              <TextInput
                placeholder="Note for this change (optional)"
                value={statusNote}
                onChange={(event) => setStatusNote(event.target.value)}
              />
              <Select
                value={application.status}
                choices={enumChoices(ApplicationStatus)}
                onChange={(status) => void changeStatus.run(status)}
              />
            </div>
            <Label text="Follow up on" hint="You get a reminder notification on this date">
              <TextInput
                type="date"
                value={toDateInput(application.followUpAt)}
                onChange={(event) => {
                  const followUpAt = fromDateInput(event.target.value);
                  const { followUpAt: _previous, followUpNotifiedAt: _notified, ...rest } = application;
                  void callBackground('applications/update', followUpAt ? { ...rest, followUpAt } : rest);
                }}
              />
            </Label>
            <ul className="text-xs text-slate-500">
              {[...application.statusHistory].reverse().map((change) => (
                <li key={`${change.status}-${change.at}`}>
                  {formatDate(change.at)} — {change.status}
                  {change.note ? `: ${change.note}` : ''}
                </li>
              ))}
            </ul>
          </div>
        </Card>

        <Card title="Notes">
          <TextArea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            onBlur={() => notes !== application.notes && void update.run({ notes })}
          />
        </Card>

        <Card title="What you submitted">
          {application.submittedCompensation && (
            <p className="mb-2 text-sm">
              Compensation asked: {MoneyFormatter.describe(application.submittedCompensation)}
            </p>
          )}
          {application.submittedFields.length === 0 ? (
            <p className="text-sm text-slate-500">
              Nothing captured yet. Restrack records values when you submit on an enabled site.
            </p>
          ) : (
            <dl className="flex flex-col gap-2 text-sm">
              {application.submittedFields.map((field, index) => (
                <div key={`${field.label}-${index}`}>
                  <dt className="text-xs font-medium text-slate-500">{field.label}</dt>
                  <dd className="whitespace-pre-wrap">{field.value}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>

        <Card
          title="Insights"
          actions={
            <>
              <Button
                variant={ButtonVariant.Secondary}
                busy={computeMatch.busy}
                onClick={() => void computeMatch.run()}
              >
                Match
              </Button>
              <AiButton
                variant={ButtonVariant.Secondary}
                busy={explainGaps.busy}
                onClick={() => void explainGaps.run()}
              >
                Explain gaps
              </AiButton>
            </>
          }
        >
          {match && (
            <div className="mb-2 text-sm">
              <div className="font-medium">{match.score}% keyword match</div>
              {match.missing.length > 0 && (
                <div className="text-xs text-slate-500">Missing: {match.missing.join(', ')}</div>
              )}
            </div>
          )}
          {gaps && <p className="whitespace-pre-wrap text-sm">{gaps}</p>}
          {!match && !gaps && (
            <p className="text-sm text-slate-500">Compare this job description with your profile.</p>
          )}
        </Card>

        <Card
          title="Cover letter"
          actions={
            <AiButton
              variant={ButtonVariant.Secondary}
              busy={coverLetter.busy}
              onClick={() => void coverLetter.run()}
            >
              {application.coverLetter ? 'Regenerate' : 'Generate'}
            </AiButton>
          }
        >
          {application.coverLetter ? (
            <div className="flex flex-col gap-2">
              <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded bg-white p-2 text-sm">
                {application.coverLetter}
              </pre>
              <div className="flex gap-2">
                <CopyButton text={application.coverLetter ?? ''} />
                <Button
                  variant={ButtonVariant.Ghost}
                  onClick={() =>
                    downloadText(
                      `cover-letter-${application.normalizedCompany || application.id}.txt`,
                      application.coverLetter ?? '',
                      TEXT_MIME,
                    )
                  }
                >
                  Download
                </Button>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">No cover letter yet.</p>
          )}
        </Card>

        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>
            Tracked {formatDate(application.createdAt)}
            {application.appliedAt
              ? ` · applied ${Math.floor((now() - application.appliedAt) / MS_PER_DAY)} days ago`
              : ''}
          </span>
          <Button variant={ButtonVariant.Danger} busy={remove.busy} onClick={() => void remove.run()}>
            Delete
          </Button>
        </div>
      </aside>
    </div>
  );
};
