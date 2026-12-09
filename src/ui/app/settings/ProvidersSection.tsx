import { useState } from 'react';
import { ProviderKind } from '@/shared/constants/enums';
import { PROVIDERS } from '@/shared/constants/providers';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic, type ProviderProfileView, type ProviderTestResult } from '@/shared/messaging/contracts';
import type { ProviderProfile } from '@/shared/types/domain';
import { newId } from '@/shared/utils/ids';
import {
  Badge,
  Banner,
  Button,
  ButtonVariant,
  Card,
  Empty,
  ErrorText,
  Label,
  Select,
  TextInput,
  Tone,
} from '../../components/primitives';
import { useAction, useBackground } from '../../lib/hooks';

type OptionalField = 'baseUrl' | 'azureEndpoint' | 'azureDeployment' | 'azureApiVersion' | 'foundryResource';

const blankProfile = (kind = ProviderKind.Anthropic): ProviderProfile => ({
  id: newId(),
  name: PROVIDERS[kind].label,
  kind,
  model: PROVIDERS[kind].suggestedModel,
});

const withoutEmptyOptionals = (profile: ProviderProfile): ProviderProfile =>
  Object.fromEntries(Object.entries(profile).filter(([, value]) => value !== '')) as ProviderProfile;

export const ProvidersSection = () => {
  const providers = useBackground('providers/list', [DataTopic.Providers]);
  const settings = useBackground('settings/get', [DataTopic.Settings]);
  const [editing, setEditing] = useState<{ profile: ProviderProfile; isNew: boolean }>();

  return (
    <Card
      title="AI providers"
      actions={
        <Button onClick={() => setEditing({ profile: blankProfile(), isNew: true })}>Add provider</Button>
      }
    >
      <div className="flex flex-col gap-3">
        <ErrorText error={providers.error} />
        {editing && (
          <ProviderForm
            key={editing.profile.id}
            initial={editing.profile}
            isNew={editing.isNew}
            onDone={() => setEditing(undefined)}
          />
        )}
        {providers.data?.length === 0 && !editing && (
          <Empty>No providers yet. Add your OpenAI, Anthropic or Azure key.</Empty>
        )}
        {providers.data?.map((provider) => (
          <ProviderRow
            key={provider.id}
            provider={provider}
            active={settings.data?.activeProviderProfileId === provider.id}
            onEdit={() => setEditing({ profile: provider, isNew: false })}
          />
        ))}
      </div>
    </Card>
  );
};

const ProviderRow = ({
  provider,
  active,
  onEdit,
}: {
  provider: ProviderProfileView;
  active: boolean;
  onEdit: () => void;
}) => {
  const [result, setResult] = useState<ProviderTestResult>();
  const test = useAction(async () => setResult(await callBackground('providers/test', { id: provider.id })));
  const activate = useAction(() =>
    callBackground('settings/update', { activeProviderProfileId: provider.id }),
  );
  const remove = useAction(async () => {
    if (window.confirm(`Delete ${provider.name} and its stored key?`))
      await callBackground('providers/delete', { id: provider.id });
  });
  return (
    <div className="rounded-md border border-slate-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm">
          <span className="font-medium">{provider.name}</span>
          <span className="text-slate-500">{provider.model}</span>
          {active && <Badge tone={Tone.Success}>active</Badge>}
          {!provider.hasKey && <Badge tone={Tone.Warning}>no key</Badge>}
        </div>
        <div className="flex gap-1">
          {!active && (
            <Button variant={ButtonVariant.Ghost} busy={activate.busy} onClick={() => void activate.run()}>
              Use
            </Button>
          )}
          <Button variant={ButtonVariant.Ghost} busy={test.busy} onClick={() => void test.run()}>
            Test
          </Button>
          <Button variant={ButtonVariant.Ghost} onClick={onEdit}>
            Edit
          </Button>
          <Button variant={ButtonVariant.Ghost} busy={remove.busy} onClick={() => void remove.run()}>
            Delete
          </Button>
        </div>
      </div>
      {result && (
        <div className="mt-2">
          <Banner tone={result.ok ? Tone.Success : Tone.Danger}>{result.message}</Banner>
        </div>
      )}
      <ErrorText error={test.error ?? activate.error ?? remove.error} />
    </div>
  );
};

const ProviderForm = ({
  initial,
  isNew,
  onDone,
}: {
  initial: ProviderProfile;
  isNew: boolean;
  onDone: () => void;
}) => {
  const [profile, setProfile] = useState(initial);
  const [apiKey, setApiKey] = useState('');
  const descriptor = PROVIDERS[profile.kind];
  const save = useAction(async () => {
    await callBackground('providers/save', {
      profile: withoutEmptyOptionals(profile),
      ...(apiKey ? { apiKey } : {}),
    });
    onDone();
  });
  const field = (name: OptionalField, label: string, placeholder: string, hint?: string) => (
    <Label text={label} {...(hint ? { hint } : {})}>
      <TextInput
        placeholder={placeholder}
        value={profile[name] ?? ''}
        onChange={(event) => setProfile({ ...profile, [name]: event.target.value })}
      />
    </Label>
  );

  return (
    <div className="flex flex-col gap-3 rounded-md bg-slate-50 p-3">
      <div className="grid grid-cols-2 gap-3">
        <Label text="Provider">
          <Select
            value={profile.kind}
            disabled={!isNew}
            choices={Object.values(PROVIDERS).map((entry) => ({ value: entry.kind, label: entry.label }))}
            onChange={(kind) => setProfile({ ...blankProfile(kind), id: profile.id })}
          />
        </Label>
        <Label text="Display name">
          <TextInput
            value={profile.name}
            onChange={(event) => setProfile({ ...profile, name: event.target.value })}
          />
        </Label>
        <Label
          text={descriptor.needsAzureFields ? 'Model name (for cost tracking)' : 'Model'}
          hint={
            descriptor.suggestedModel
              ? `Suggested: ${descriptor.suggestedModel}`
              : 'Use the exact model id from your provider'
          }
        >
          <TextInput
            value={profile.model}
            onChange={(event) => setProfile({ ...profile, model: event.target.value })}
          />
        </Label>
        <Label
          text="API key"
          hint={isNew ? 'Saved to your macOS Keychain' : 'Leave blank to keep the stored key'}
        >
          <TextInput
            type="password"
            autoComplete="off"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </Label>
        {descriptor.needsBaseUrl && field('baseUrl', 'Base URL', 'https://openrouter.ai/api/v1')}
        {descriptor.needsAzureFields &&
          field('azureEndpoint', 'Endpoint', 'https://<resource>.openai.azure.com')}
        {descriptor.needsAzureFields && field('azureDeployment', 'Deployment name', 'my-deployment')}
        {descriptor.needsAzureFields && field('azureApiVersion', 'API version', '2025-04-01-preview')}
        {descriptor.needsFoundryResource &&
          field(
            'foundryResource',
            'Foundry resource name',
            'my-foundry-resource',
            'The <resource> part of https://<resource>.services.ai.azure.com',
          )}
      </div>
      <ErrorText error={save.error} />
      <div className="flex gap-2">
        <Button
          busy={save.busy}
          disabled={!profile.name.trim() || !profile.model.trim() || (isNew && !apiKey)}
          onClick={() => void save.run()}
        >
          Save
        </Button>
        <Button variant={ButtonVariant.Secondary} onClick={onDone}>
          Cancel
        </Button>
      </div>
    </div>
  );
};
