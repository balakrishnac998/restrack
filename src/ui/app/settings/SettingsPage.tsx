import { BackupSection } from './BackupSection';
import { KeychainSection } from './KeychainSection';
import { LogsSection } from './LogsSection';
import { ProvidersSection } from './ProvidersSection';
import { ShortcutsSection } from './ShortcutsSection';
import { SitesSection } from './SitesSection';
import { UsageSection } from './UsageSection';

export const SettingsPage = () => (
  <div className="flex flex-col gap-4">
    <KeychainSection />
    <ProvidersSection />
    <SitesSection />
    <UsageSection />
    <BackupSection />
    <ShortcutsSection />
    <LogsSection />
  </div>
);
