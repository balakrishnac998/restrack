import { useEffect, useState } from 'react';
import { APP_NAME, AppRoute } from '@/shared/constants/app';
import { KeychainStatus } from '@/shared/constants/enums';
import { DataTopic } from '@/shared/messaging/contracts';
import { Banner, Button, ButtonVariant, Empty, Tabs, Tone } from '../components/primitives';
import { SIDE_PANEL_KEPT_TABS } from '@/shared/constants/limits';
import { useActiveTabId, useBackground, useDataChanged, useOpenTabsSeen } from '../lib/hooks';
import { openAppPage } from '../lib/navigation';
import { AiOffNote, useAiAvailable } from '../components/ai';
import { AssistantTab } from './AssistantTab';
import { FillTab } from './FillTab';
import { JobTab } from './JobTab';

enum PanelTab {
  Fill = 'fill',
  Job = 'job',
  Assistant = 'assistant',
}

const TABS = [
  { id: PanelTab.Fill, label: 'Fill' },
  { id: PanelTab.Job, label: 'Job' },
  { id: PanelTab.Assistant, label: 'Assistant' },
];

export const SidePanelApp = () => {
  const [tab, setTab] = useState(PanelTab.Fill);
  const tabId = useActiveTabId();
  const seenTabIds = useOpenTabsSeen(tabId, SIDE_PANEL_KEPT_TABS);
  const [visitedJobTabs, setVisitedJobTabs] = useState<ReadonlySet<number>>(new Set());
  useEffect(() => {
    if (tab === PanelTab.Job && tabId !== undefined && !visitedJobTabs.has(tabId)) {
      setVisitedJobTabs(new Set([...visitedJobTabs, tabId]));
    }
  }, [tab, tabId, visitedJobTabs]);
  useDataChanged([DataTopic.FieldRequest], () => setTab(PanelTab.Fill));
  const aiAvailable = useAiAvailable();
  const keychain = useBackground('keychain/status', [DataTopic.Providers]);
  const helperMissing = keychain.data?.status === KeychainStatus.HelperMissing;

  return (
    <div className="flex h-screen flex-col gap-3 p-3">
      <header className="flex items-center justify-between">
        <h1 className="text-lg font-bold text-brand-700">{APP_NAME}</h1>
        <div className="flex gap-1">
          <Button variant={ButtonVariant.Ghost} onClick={() => openAppPage(AppRoute.Dashboard)}>
            Tracker
          </Button>
          <Button variant={ButtonVariant.Ghost} onClick={() => openAppPage(AppRoute.Profile)}>
            Profile
          </Button>
          <Button variant={ButtonVariant.Ghost} onClick={() => openAppPage(AppRoute.Settings)}>
            Settings
          </Button>
        </div>
      </header>
      {aiAvailable && helperMissing && (
        <Banner tone={Tone.Warning}>
          The Keychain helper is not installed, so API keys can’t be stored.{' '}
          <a className="underline" href="#" onClick={() => openAppPage(AppRoute.Settings)}>
            Set it up
          </a>
          .
        </Banner>
      )}
      <AiOffNote>AI drafting is off. Filling, tracking and everything else still work.</AiOffNote>
      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      <main className="flex-1 overflow-y-auto pb-4">
        {tabId === undefined ? (
          <Empty>Open a job page to get started.</Empty>
        ) : (
          <>
            {seenTabIds.map((seenTabId) => (
              <div key={seenTabId} hidden={seenTabId !== tabId}>
                <div hidden={tab !== PanelTab.Fill}>
                  <FillTab tabId={seenTabId} />
                </div>
                {visitedJobTabs.has(seenTabId) && (
                  <div hidden={tab !== PanelTab.Job}>
                    <JobTab tabId={seenTabId} />
                  </div>
                )}
              </div>
            ))}
            {tab === PanelTab.Assistant && <AssistantTab tabId={tabId} />}
          </>
        )}
      </main>
    </div>
  );
};
