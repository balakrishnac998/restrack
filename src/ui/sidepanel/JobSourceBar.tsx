import { useState } from 'react';
import { JobSource } from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic, type CurrentJobView } from '@/shared/messaging/contracts';
import { Banner, Button, ButtonVariant, ErrorText, Select, Tone } from '../components/primitives';
import { useAction, useBackground } from '../lib/hooks';

const PICK_JOB = '';

const SOURCE_TEXT: Readonly<Record<Exclude<JobSource, JobSource.Page>, (site: string) => string>> = {
  [JobSource.Carried]: (site) => `Using the job you opened on ${site}`,
  [JobSource.Manual]: () => 'Using the tracked job you attached',
};

export const JobSourceBar = ({
  tabId,
  view,
  onChange,
}: {
  tabId: number;
  view: CurrentJobView;
  onChange: (view: CurrentJobView) => void;
}) => {
  const applications = useBackground('applications/list', [DataTopic.Applications]);
  const [picking, setPicking] = useState(false);
  const attach = useAction(async (applicationId: string) => {
    onChange(await callBackground('job/attach', { tabId, applicationId }));
    setPicking(false);
  });
  const clear = useAction(async () => onChange(await callBackground('job/clear', { tabId })));
  const { job } = view;
  const choices = [
    { value: PICK_JOB, label: 'Choose a tracked job…' },
    ...(applications.data ?? [])
      .filter((application) => application.id !== view.application?.id)
      .map((application) => ({
        value: application.id,
        label: `${application.job.title || 'Untitled role'} · ${application.job.company}`,
      })),
  ];

  return (
    <div className="flex flex-col gap-2">
      {view.source !== JobSource.Page && (
        <Banner tone={Tone.Info}>
          {SOURCE_TEXT[view.source](job.sourceSite)}: <strong>{job.title || 'Untitled role'}</strong> at{' '}
          {job.company}. Answers on this page use its description.{' '}
          <button type="button" className="underline" onClick={() => void clear.run()}>
            Use this page instead
          </button>
        </Banner>
      )}
      {picking ? (
        <Select value={PICK_JOB} choices={choices} onChange={(id) => id && void attach.run(id)} />
      ) : (
        <Button variant={ButtonVariant.Ghost} className="self-start" onClick={() => setPicking(true)}>
          {view.source === JobSource.Page ? 'Wrong job? Attach a tracked one' : 'Change job'}
        </Button>
      )}
      <ErrorText error={attach.error ?? clear.error ?? applications.error} />
    </div>
  );
};
