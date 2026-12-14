import { useState } from 'react';
import { addressLabelsFor } from '@/shared/constants/geography';
import { callBackground } from '@/shared/messaging/client';
import type { Address } from '@/shared/types/domain';
import { newId, now } from '@/shared/utils/ids';
import { addressLines } from '@/core/profile/AddressBook';
import { DataTopic } from '@/shared/messaging/contracts';
import { useAction, useBackground } from '../lib/hooks';
import { COUNTRY_CHOICES, countryName } from './domain';
import {
  Badge,
  Button,
  ButtonVariant,
  ErrorText,
  Label,
  MultiChoiceButtons,
  Select,
  TextInput,
} from './primitives';

const DEFAULT_LABEL = 'Home';
const CHOOSE_COUNTRY = { value: '', label: 'Choose a country' };

type OptionalAddressField = 'line2' | 'state' | 'postalCode' | 'phone';

export const blankAddress = (countryCode = '', isDefault = false): Address => ({
  id: newId(),
  label: DEFAULT_LABEL,
  countryCode,
  line1: '',
  city: '',
  isDefault,
  updatedAt: now(),
});

const withOptional = (address: Address, field: OptionalAddressField, value: string): Address => {
  const { [field]: _previous, ...rest } = address;
  return value ? { ...rest, [field]: value } : rest;
};

export const AddressEditor = ({
  initial,
  onSaved,
  onCancel,
  saveLabel = 'Save address',
}: {
  initial: Address;
  onSaved: (address: Address) => void;
  onCancel?: () => void;
  saveLabel?: string;
}) => {
  const [draft, setDraft] = useState(initial);
  const labels = addressLabelsFor(draft.countryCode);
  const save = useAction(async () => onSaved(await callBackground('addresses/save', draft)));
  const complete = Boolean(draft.countryCode && draft.line1.trim() && draft.city.trim());
  const text = (field: 'label' | 'line1' | 'city', value: string) => setDraft({ ...draft, [field]: value });
  const optional = (field: OptionalAddressField, value: string) =>
    setDraft(withOptional(draft, field, value));
  const regions = useBackground('regions/list', [DataTopic.Profile]);
  const regionChoices = (regions.data ?? []).map((region) => ({ value: region.id, label: region.name }));
  const setRegionIds = (regionIds: string[]) => {
    const { regionIds: _previous, ...rest } = draft;
    setDraft(regionIds.length > 0 ? { ...rest, regionIds } : rest);
  };

  return (
    <div className="flex flex-col gap-2 rounded-md bg-slate-50 p-3">
      <div className="grid grid-cols-2 gap-2">
        <Label text="Country">
          <Select
            value={draft.countryCode}
            choices={[CHOOSE_COUNTRY, ...COUNTRY_CHOICES.slice(1)]}
            onChange={(countryCode) => setDraft({ ...draft, countryCode })}
          />
        </Label>
        <Label text="Name this address">
          <TextInput value={draft.label} onChange={(event) => text('label', event.target.value)} />
        </Label>
      </div>
      <Label text="Address line 1">
        <TextInput
          autoComplete="address-line1"
          placeholder="Street address or PO box"
          value={draft.line1}
          onChange={(event) => text('line1', event.target.value)}
        />
      </Label>
      <Label text="Address line 2 (optional)">
        <TextInput
          autoComplete="address-line2"
          placeholder="Apartment, suite, unit, building"
          value={draft.line2 ?? ''}
          onChange={(event) => optional('line2', event.target.value)}
        />
      </Label>
      <div className="grid grid-cols-3 gap-2">
        <Label text="City">
          <TextInput value={draft.city} onChange={(event) => text('city', event.target.value)} />
        </Label>
        <Label text={labels.state}>
          <TextInput value={draft.state ?? ''} onChange={(event) => optional('state', event.target.value)} />
        </Label>
        <Label text={labels.postalCode}>
          <TextInput
            value={draft.postalCode ?? ''}
            onChange={(event) => optional('postalCode', event.target.value)}
          />
        </Label>
      </div>
      <Label text="Phone for this country" hint="Include the country code, e.g. +1 415 555 0100">
        <TextInput
          type="tel"
          value={draft.phone ?? ''}
          onChange={(event) => optional('phone', event.target.value)}
        />
      </Label>
      {regionChoices.length > 0 && (
        <Label
          text="Also use this address for jobs in"
          hint="Used when a job's country has no address of its own"
        >
          <MultiChoiceButtons
            label="Regions this address covers"
            values={draft.regionIds ?? []}
            choices={regionChoices}
            onChange={setRegionIds}
          />
        </Label>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.isDefault}
          onChange={(event) => setDraft({ ...draft, isDefault: event.target.checked })}
        />
        Default address (where you live now; used when a job’s country has no address of its own)
      </label>
      <ErrorText error={save.error} />
      <div className="flex gap-2">
        <Button busy={save.busy} disabled={!complete} onClick={() => void save.run()}>
          {saveLabel}
        </Button>
        {onCancel && (
          <Button variant={ButtonVariant.Secondary} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
};

export const AddressSummary = ({ address }: { address: Address }) => (
  <div className="text-sm">
    <div className="mb-1 flex items-center gap-2">
      <span className="font-medium">{address.label || countryName(address.countryCode)}</span>
      {address.isDefault && <Badge>default</Badge>}
    </div>
    {addressLines(address).map((line) => (
      <div key={line} className="text-slate-700">
        {line}
      </div>
    ))}
    {address.phone && <div className="text-slate-500">{address.phone}</div>}
    {address.regionIds && address.regionIds.length > 0 && <CoveredRegions regionIds={address.regionIds} />}
  </div>
);

const CoveredRegions = ({ regionIds }: { regionIds: readonly string[] }) => {
  const regions = useBackground('regions/list', [DataTopic.Profile]);
  const names = (regions.data ?? [])
    .filter((region) => regionIds.includes(region.id))
    .map((region) => region.name);
  if (names.length === 0) return null;
  return <div className="text-slate-500">Also used for jobs in: {names.join(', ')}</div>;
};
