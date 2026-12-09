import { useState } from 'react';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import type { SiteEntry } from '@/shared/types/domain';
import { hostFromInput, sitePatternForHost } from '@/core/sites/sitePattern';
import { Badge, Button, ButtonVariant, Card, ErrorText, TextInput } from '../../components/primitives';
import { useAction, useBackground } from '../../lib/hooks';

export const SitesSection = () => {
  const settings = useBackground('settings/get', [DataTopic.Settings]);
  const [input, setInput] = useState('');
  const sites = settings.data?.sites ?? [];
  const host = hostFromInput(input);

  const saveSites = (next: SiteEntry[]) => callBackground('settings/update', { sites: next });

  const toggle = useAction(async (site: SiteEntry) => {
    const enabled = !site.enabled;
    if (enabled && !site.isDefault && !(await chrome.permissions.request({ origins: [site.pattern] })))
      return;
    await saveSites(
      sites.map((candidate) => (candidate.pattern === site.pattern ? { ...candidate, enabled } : candidate)),
    );
  });

  const add = useAction(async () => {
    if (!host) return;
    const pattern = sitePatternForHost(host);
    if (sites.some((site) => site.pattern === pattern)) return;
    if (!(await chrome.permissions.request({ origins: [pattern] }))) return;
    await saveSites([...sites, { pattern, label: host, enabled: true, isDefault: false }]);
    setInput('');
  });

  const remove = useAction(async (site: SiteEntry) => {
    await saveSites(sites.filter((candidate) => candidate.pattern !== site.pattern));
    await chrome.permissions.remove({ origins: [site.pattern] });
  });

  return (
    <Card title="Sites">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-slate-600">
          Restrack only runs on the sites enabled here. Adding a site asks the browser for permission to read
          and fill pages on it.
        </p>
        <div className="flex gap-2">
          <TextInput
            placeholder="careers.example.com"
            value={input}
            onChange={(event) => setInput(event.target.value)}
          />
          <Button busy={add.busy} disabled={!host} onClick={() => void add.run()}>
            Add site
          </Button>
        </div>
        <ErrorText error={settings.error ?? toggle.error ?? add.error ?? remove.error} />
        <ul className="grid gap-1 md:grid-cols-2">
          {sites.map((site) => (
            <li
              key={site.pattern}
              className="flex items-center justify-between gap-2 rounded-md border border-slate-200 px-3 py-1.5 text-sm"
            >
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={site.enabled} onChange={() => void toggle.run(site)} />
                <span>{site.label}</span>
                {site.isDefault && <Badge>built in</Badge>}
              </label>
              {!site.isDefault && (
                <Button variant={ButtonVariant.Ghost} onClick={() => void remove.run(site)}>
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
};
