import { useEffect, useState } from 'react';
import { AppRoute } from '@/shared/constants/app';
import { ApplicationStatus, WorkMode } from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import type { CurrentJobView, MatchReport } from '@/shared/messaging/contracts';
import type { JobDetails } from '@/shared/types/domain';
import { countWords } from '@/shared/utils/text';
import { MoneyFormatter } from '@/core/money/MoneyFormatter';
import {
  Badge,
  Banner,
  Button,
  ButtonVariant,
  Card,
  ErrorText,
  Label,
  Select,
  TextArea,
  CopyButton,
  TextInput,
  Tone,
  enumChoices,
} from '../components/primitives';
import { AiButton } from '../components/ai';
import { COUNTRY_CHOICES, STATUS_TONE } from '../components/domain';
import { useAction } from '../lib/hooks';
import { openAppPage } from '../lib/navigation';
import { JobSourceBar } from './JobSourceBar';

export const JobTab = ({ tabId }: { tabId: number }) => {
  const [view, setView] = useState<CurrentJobView>();
  const [job, setJob] = useState<JobDetails>();
  const [match, setMatch] = useState<MatchReport>();

  const load = useAction(async () => {
    const next = await callBackground('job/current', { tabId });
    setView(next);
    setJob(next.job);
    setMatch(undefined);
  });
  useEffect(() => {
    void load.run();
  }, [tabId]);

  const save = useAction(async () => {
    if (!job) return;
    if (view && JSON.stringify(job) !== JSON.stringify(view.job))
      await callBackground('job/update', { tabId, job });
    const application = await callBackground('job/save', { tabId, job });
    setView((current) => (current ? { ...current, application } : current));
  });
  const apply = useAction(async () => {
    if (!job) return;
    const next = await callBackground('job/update', { tabId, job });
    setView(next);
    setJob(next.job);
  });
  const changeStatus = useAction(async (status: ApplicationStatus) => {
    if (!view?.application) return;
    const application = await callBackground('applications/status', { id: view.application.id, status });
    setView({ ...view, application });
  });
  const computeMatch = useAction(async () => {
    if (view?.application) setMatch(await callBackground('applications/match', { id: view.application.id }));
  });
  const coverLetter = useAction(async () => {
    if (!view?.application) return;
    const application = await callBackground('applications/cover-letter', { id: view.application.id });
    setView({ ...view, application });
  });

  if (!job) {
    return (
      <div className="flex flex-col gap-2">
        <Button busy={load.busy} onClick={() => void load.run()}>
          Detect job on this page
        </Button>
        <ErrorText error={load.error} />
      </div>
    );
  }

  const application = view?.application;
  const edited = view !== undefined && JSON.stringify(job) !== JSON.stringify(view.job);
  return (
    <div className="flex flex-col gap-3">
      {view && (
        <JobSourceBar
          tabId={tabId}
          view={view}
          onChange={(next) => {
            setView(next);
            setJob(next.job);
            setMatch(undefined);
          }}
        />
      )}
      {view && view.duplicates.filter((hit) => hit.applicationId !== application?.id).length > 0 && (
        <Banner tone={Tone.Warning}>
          Earlier applications to this company:{' '}
          {view.duplicates
            .filter((hit) => hit.applicationId !== application?.id)
            .map((hit) => `${hit.title || 'a role'} (${hit.daysAgo} days ago)`)
            .join(', ')}
        </Banner>
      )}
      <Card
        title="Job details"
        actions={
          application ? <Badge tone={STATUS_TONE[application.status]}>{application.status}</Badge> : undefined
        }
      >
        <div className="flex flex-col gap-2">
          <Label text="Title">
            <TextInput
              value={job.title}
              onChange={(event) => setJob({ ...job, title: event.target.value })}
            />
          </Label>
          <Label text="Company">
            <TextInput
              value={job.company}
              onChange={(event) => setJob({ ...job, company: event.target.value })}
            />
          </Label>
          <div className="grid grid-cols-2 gap-2">
            <Label text="Country" hint="Decides which salary and eligibility answers are used">
              <Select
                value={job.geography.countryCode ?? ''}
                choices={COUNTRY_CHOICES}
                onChange={(countryCode) => {
                  const { countryCode: _previous, ...rest } = job.geography;
                  setJob({ ...job, geography: countryCode ? { ...rest, countryCode } : rest });
                }}
              />
            </Label>
            <Label text="Work mode">
              <Select
                value={job.geography.workMode}
                choices={enumChoices(WorkMode)}
                onChange={(workMode) => setJob({ ...job, geography: { ...job.geography, workMode } })}
              />
            </Label>
          </div>
          {job.location && <p className="text-xs text-slate-500">Location on page: {job.location}</p>}
          <Label
            text={`Job description (${countWords(job.description)} words)`}
            hint="Drafts and cover letters are written against this. Paste or trim it if the page missed a section."
          >
            <TextArea
              className="min-h-40 text-xs"
              value={job.description}
              onChange={(event) => setJob({ ...job, description: event.target.value })}
            />
          </Label>
          {job.postedSalary && (
            <p className="text-xs text-slate-500">
              Posted salary: {MoneyFormatter.describe(job.postedSalary)}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {edited && (
              <Button busy={apply.busy} onClick={() => void apply.run()}>
                Apply changes
              </Button>
            )}
            <Button
              variant={edited ? ButtonVariant.Secondary : ButtonVariant.Primary}
              busy={save.busy}
              onClick={() => void save.run()}
            >
              {application ? 'Update tracked job' : 'Save to tracker'}
            </Button>
            <Button
              variant={ButtonVariant.Ghost}
              onClick={() =>
                openAppPage(AppRoute.Dashboard, application ? `application=${application.id}` : '')
              }
            >
              Open dashboard
            </Button>
          </div>
          {edited && (
            <p className="text-xs text-amber-700">Changes are not used by drafts until you apply them.</p>
          )}
          <ErrorText error={apply.error ?? save.error ?? load.error} />
        </div>
      </Card>

      {application && (
        <Card title="Application">
          <div className="flex flex-col gap-3">
            <Label text="Status">
              <Select
                value={application.status}
                choices={enumChoices(ApplicationStatus)}
                onChange={(status) => void changeStatus.run(status)}
              />
            </Label>
            <div className="flex flex-wrap gap-2">
              <Button
                variant={ButtonVariant.Secondary}
                busy={computeMatch.busy}
                onClick={() => void computeMatch.run()}
              >
                Match score
              </Button>
              <AiButton
                variant={ButtonVariant.Secondary}
                busy={coverLetter.busy}
                onClick={() => void coverLetter.run()}
              >
                {application.coverLetter ? 'Regenerate cover letter' : 'Cover letter'}
              </AiButton>
            </div>
            {match && (
              <div className="text-sm">
                <div className="font-medium">{match.score}% keyword match</div>
                {match.missing.length > 0 && (
                  <div className="text-xs text-slate-500">
                    Not in your profile: {match.missing.slice(0, 12).join(', ')}
                  </div>
                )}
              </div>
            )}
            {application.coverLetter && (
              <div className="flex flex-col gap-1">
                <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded bg-slate-50 p-2 text-xs">
                  {application.coverLetter}
                </pre>
                <CopyButton text={application.coverLetter ?? ''} />
              </div>
            )}
            <ErrorText error={changeStatus.error ?? computeMatch.error ?? coverLetter.error} />
          </div>
        </Card>
      )}
    </div>
  );
};
