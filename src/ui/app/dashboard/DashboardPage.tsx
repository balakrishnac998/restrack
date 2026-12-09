import { useMemo, useState } from 'react';
import { CSV_EXPORT_FILE_PREFIX } from '@/shared/constants/app';
import { ApplicationStatus, WorkMode } from '@/shared/constants/enums';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import type { Application, Region } from '@/shared/types/domain';
import { normalizeText } from '@/shared/utils/text';
import {
  Badge,
  Button,
  ButtonVariant,
  Card,
  Empty,
  ErrorText,
  Select,
  Tabs,
  TextInput,
  enumChoices,
} from '../../components/primitives';
import { COUNTRY_CHOICES, STATUS_TONE, countryName } from '../../components/domain';
import { downloadText, formatDate, useAction, useBackground } from '../../lib/hooks';
import { ApplicationDrawer } from './ApplicationDrawer';
import { GettingStarted } from './GettingStarted';

const ALL = '';
const APPLICATION_PARAM = 'application';
const CSV_MIME = 'text/csv';

enum DashboardView {
  Table = 'table',
  Board = 'board',
}

const VIEW_TABS = [
  { id: DashboardView.Table, label: 'Table' },
  { id: DashboardView.Board, label: 'Board' },
];

const ACTIVE_STATUSES: ReadonlySet<ApplicationStatus> = new Set([
  ApplicationStatus.Applied,
  ApplicationStatus.Assessment,
  ApplicationStatus.Interviewing,
]);

interface Filters {
  readonly status: ApplicationStatus | typeof ALL;
  readonly country: string;
  readonly regionId: string;
  readonly workMode: WorkMode | typeof ALL;
  readonly search: string;
}

const EMPTY_FILTERS: Filters = { status: ALL, country: ALL, regionId: ALL, workMode: ALL, search: '' };

const matchesFilters = (application: Application, filters: Filters, regions: readonly Region[]): boolean => {
  const { job } = application;
  if (filters.status && application.status !== filters.status) return false;
  if (filters.country && job.geography.countryCode !== filters.country) return false;
  if (filters.workMode && job.geography.workMode !== filters.workMode) return false;
  if (filters.regionId) {
    const region = regions.find((candidate) => candidate.id === filters.regionId);
    const inRegion =
      job.geography.regionId === filters.regionId ||
      (!!job.geography.countryCode && !!region?.countryCodes.includes(job.geography.countryCode));
    if (!inRegion) return false;
  }
  if (filters.search) {
    const haystack = normalizeText(`${job.title} ${job.company} ${job.location} ${application.notes}`);
    if (!haystack.includes(normalizeText(filters.search))) return false;
  }
  return true;
};

export const DashboardPage = ({ params }: { params: URLSearchParams }) => {
  const applications = useBackground('applications/list', [DataTopic.Applications]);
  const regions = useBackground('regions/list', [DataTopic.Profile]);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [view, setView] = useState(DashboardView.Table);
  const [openId, setOpenId] = useState<string | undefined>(params.get(APPLICATION_PARAM) ?? undefined);

  const all = applications.data ?? [];
  const visible = useMemo(
    () => all.filter((application) => matchesFilters(application, filters, regions.data ?? [])),
    [all, filters, regions.data],
  );
  const open = all.find((application) => application.id === openId);

  const exportCsv = useAction(async () => {
    const { csv } = await callBackground('applications/export-csv');
    downloadText(`${CSV_EXPORT_FILE_PREFIX}-${new Date().toISOString().slice(0, 10)}.csv`, csv, CSV_MIME);
  });

  return (
    <div className="flex flex-col gap-4">
      <GettingStarted />
      <Stats applications={all} />
      <Card
        title="Applications"
        actions={
          <>
            <Tabs tabs={VIEW_TABS} active={view} onChange={setView} />
            <Button
              variant={ButtonVariant.Secondary}
              busy={exportCsv.busy}
              onClick={() => void exportCsv.run()}
            >
              Export CSV
            </Button>
          </>
        }
      >
        <div className="mb-4 grid grid-cols-2 gap-2 md:grid-cols-5">
          <TextInput
            placeholder="Search title, company, notes"
            value={filters.search}
            onChange={(event) => setFilters({ ...filters, search: event.target.value })}
          />
          <Select
            value={filters.status}
            choices={[{ value: ALL, label: 'All statuses' }, ...enumChoices(ApplicationStatus)]}
            onChange={(status) => setFilters({ ...filters, status })}
          />
          <Select
            value={filters.country}
            choices={[{ value: ALL, label: 'All countries' }, ...COUNTRY_CHOICES.slice(1)]}
            onChange={(country) => setFilters({ ...filters, country })}
          />
          <Select
            value={filters.regionId}
            choices={[
              { value: ALL, label: 'All regions' },
              ...(regions.data ?? []).map((region) => ({ value: region.id, label: region.name })),
            ]}
            onChange={(regionId) => setFilters({ ...filters, regionId })}
          />
          <Select
            value={filters.workMode}
            choices={[{ value: ALL, label: 'Any work mode' }, ...enumChoices(WorkMode)]}
            onChange={(workMode) => setFilters({ ...filters, workMode })}
          />
        </div>
        <ErrorText error={applications.error ?? exportCsv.error} />
        {visible.length === 0 ? (
          <Empty>
            {all.length === 0
              ? 'No applications yet. Save a job from the side panel or submit an application on an enabled site.'
              : 'Nothing matches these filters.'}
          </Empty>
        ) : view === DashboardView.Table ? (
          <ApplicationTable applications={visible} onOpen={setOpenId} />
        ) : (
          <ApplicationBoard applications={visible} onOpen={setOpenId} />
        )}
      </Card>
      {open && <ApplicationDrawer application={open} onClose={() => setOpenId(undefined)} />}
    </div>
  );
};

const Stats = ({ applications }: { applications: readonly Application[] }) => {
  const count = (predicate: (application: Application) => boolean) => applications.filter(predicate).length;
  const applied = count((application) => application.status !== ApplicationStatus.Saved);
  const responded = count((application) =>
    [
      ApplicationStatus.Assessment,
      ApplicationStatus.Interviewing,
      ApplicationStatus.Offer,
      ApplicationStatus.Rejected,
    ].includes(application.status),
  );
  const items = [
    { label: 'Tracked', value: applications.length },
    { label: 'Applied', value: applied },
    { label: 'In progress', value: count((application) => ACTIVE_STATUSES.has(application.status)) },
    { label: 'Offers', value: count((application) => application.status === ApplicationStatus.Offer) },
    { label: 'Response rate', value: applied ? `${Math.round((responded / applied) * 100)}%` : '—' },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      {items.map((item) => (
        <div key={item.label} className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-xs text-slate-500">{item.label}</div>
          <div className="text-xl font-semibold">{item.value}</div>
        </div>
      ))}
    </div>
  );
};

const ApplicationTable = ({
  applications,
  onOpen,
}: {
  applications: readonly Application[];
  onOpen: (id: string) => void;
}) => (
  <table className="w-full text-left text-sm">
    <thead className="text-xs uppercase text-slate-500">
      <tr>
        <th className="py-2">Role</th>
        <th>Company</th>
        <th>Country</th>
        <th>Mode</th>
        <th>Status</th>
        <th>Applied</th>
        <th>Follow up</th>
      </tr>
    </thead>
    <tbody>
      {applications.map((application) => (
        <tr
          key={application.id}
          className="cursor-pointer border-t border-slate-100 hover:bg-slate-50"
          onClick={() => onOpen(application.id)}
        >
          <td className="py-2 font-medium">{application.job.title || 'Untitled role'}</td>
          <td>{application.job.company}</td>
          <td>{countryName(application.job.geography.countryCode)}</td>
          <td>{application.job.geography.workMode}</td>
          <td>
            <Badge tone={STATUS_TONE[application.status]}>{application.status}</Badge>
          </td>
          <td>{formatDate(application.appliedAt)}</td>
          <td>{formatDate(application.followUpAt)}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

const ApplicationBoard = ({
  applications,
  onOpen,
}: {
  applications: readonly Application[];
  onOpen: (id: string) => void;
}) => (
  <div className="flex gap-3 overflow-x-auto pb-2">
    {Object.values(ApplicationStatus).map((status) => {
      const column = applications.filter((application) => application.status === status);
      return (
        <div key={status} className="flex w-56 shrink-0 flex-col gap-2 rounded-lg bg-slate-50 p-2">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-500">
            {status}
            <span>{column.length}</span>
          </div>
          {column.map((application) => (
            <button
              key={application.id}
              type="button"
              onClick={() => onOpen(application.id)}
              className="rounded-md border border-slate-200 bg-white p-2 text-left text-sm shadow-sm hover:border-brand-500"
            >
              <div className="font-medium">{application.job.title || 'Untitled role'}</div>
              <div className="text-xs text-slate-500">{application.job.company}</div>
            </button>
          ))}
        </div>
      );
    })}
  </div>
);
