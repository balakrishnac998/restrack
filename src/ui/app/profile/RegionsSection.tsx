import { useState } from 'react';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import type { Region } from '@/shared/types/domain';
import { newId } from '@/shared/utils/ids';
import {
  Badge,
  Button,
  ButtonVariant,
  Card,
  ErrorText,
  Label,
  Select,
  TextArea,
  TextInput,
} from '../../components/primitives';
import { COUNTRY_CHOICES, countryName } from '../../components/domain';
import { useAction, useBackground } from '../../lib/hooks';

const PICK_COUNTRY = '';

export const RegionsSection = () => {
  const regions = useBackground('regions/list', [DataTopic.Profile]);
  const add = useAction(() =>
    callBackground('regions/save', { id: newId(), name: 'New region', countryCodes: [] }),
  );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <p className="text-sm text-slate-600">
          Regions group countries so one salary or eligibility answer can cover several of them. Instructions
          here are given to the assistant for jobs in the region.
        </p>
        <Button busy={add.busy} onClick={() => void add.run()}>
          Add region
        </Button>
      </div>
      <ErrorText error={regions.error ?? add.error} />
      <div className="grid gap-3 md:grid-cols-2">
        {regions.data?.map((region) => (
          <RegionCard key={region.id} region={region} />
        ))}
      </div>
    </div>
  );
};

const RegionCard = ({ region }: { region: Region }) => {
  const [draft, setDraft] = useState(region);
  const save = useAction(() => callBackground('regions/save', draft));
  const remove = useAction(() => callBackground('regions/delete', { id: region.id }));
  const available = COUNTRY_CHOICES.filter(
    (choice) => choice.value && !draft.countryCodes.includes(choice.value),
  );

  return (
    <Card title={region.name}>
      <div className="flex flex-col gap-2">
        <Label text="Name">
          <TextInput
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
        </Label>
        <div className="flex flex-wrap gap-1">
          {draft.countryCodes.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() =>
                setDraft({
                  ...draft,
                  countryCodes: draft.countryCodes.filter((candidate) => candidate !== code),
                })
              }
            >
              <Badge>{countryName(code)} ✕</Badge>
            </button>
          ))}
        </div>
        <Select
          value={PICK_COUNTRY}
          choices={[{ value: PICK_COUNTRY, label: 'Add a country…' }, ...available]}
          onChange={(code) => code && setDraft({ ...draft, countryCodes: [...draft.countryCodes, code] })}
        />
        <Label
          text="Instructions for the assistant"
          hint="e.g. “Mention I can start within 30 days; use British spelling”"
        >
          <TextArea
            value={draft.instructions ?? ''}
            onChange={(event) => {
              const { instructions: _previous, ...rest } = draft;
              setDraft(event.target.value ? { ...rest, instructions: event.target.value } : rest);
            }}
          />
        </Label>
        <ErrorText error={save.error ?? remove.error} />
        <div className="flex gap-2">
          <Button busy={save.busy} onClick={() => void save.run()}>
            Save
          </Button>
          <Button variant={ButtonVariant.Danger} busy={remove.busy} onClick={() => void remove.run()}>
            Delete
          </Button>
        </div>
      </div>
    </Card>
  );
};
