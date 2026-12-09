import { useState } from 'react';
import {
  ApplicationStatus,
  CompBasis,
  CompPeriod,
  FactKey,
  FactScope,
  FactValueKind,
} from '@/shared/constants/enums';
import { factDefinitionFor } from '@/shared/constants/facts';
import { COUNTRIES } from '@/shared/constants/geography';
import { callBackground } from '@/shared/messaging/client';
import type { Fact, FactValue, JobGeography, MoneyValue, Region } from '@/shared/types/domain';
import { newId, now } from '@/shared/utils/ids';
import { GeographyResolver } from '@/core/geography/GeographyResolver';
import { useAction } from '../lib/hooks';
import {
  Button,
  ButtonVariant,
  ErrorText,
  Select,
  TextInput,
  Tone,
  enumChoices,
  type Choice,
} from './primitives';

export const STATUS_TONE: Readonly<Record<ApplicationStatus, Tone>> = {
  [ApplicationStatus.Saved]: Tone.Neutral,
  [ApplicationStatus.Applied]: Tone.Info,
  [ApplicationStatus.Assessment]: Tone.Info,
  [ApplicationStatus.Interviewing]: Tone.Warning,
  [ApplicationStatus.Offer]: Tone.Success,
  [ApplicationStatus.Rejected]: Tone.Danger,
  [ApplicationStatus.Withdrawn]: Tone.Neutral,
  [ApplicationStatus.Ghosted]: Tone.Neutral,
};

export const COUNTRY_CHOICES: readonly Choice<string>[] = [
  { value: '', label: 'Unknown country' },
  ...COUNTRIES.map((country) => ({ value: country.code, label: country.name })),
];

export const countryName = (code: string | undefined): string =>
  GeographyResolver.country(code)?.name ?? code ?? 'Unknown';

const DEFAULT_CURRENCY = 'USD';

export const emptyMoney = (currency = DEFAULT_CURRENCY): MoneyValue => ({
  min: 0,
  currency,
  period: CompPeriod.Annual,
  basis: CompBasis.Base,
});

export const MoneyEditor = ({
  value,
  onChange,
}: {
  value: MoneyValue;
  onChange: (value: MoneyValue) => void;
}) => {
  const currencies = [...new Set(COUNTRIES.map((country) => country.currency))].sort();
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
      <TextInput
        type="number"
        aria-label="Minimum"
        placeholder="Min"
        value={value.min || ''}
        onChange={(event) => onChange({ ...value, min: Number(event.target.value) })}
      />
      <TextInput
        type="number"
        aria-label="Maximum"
        placeholder="Max (optional)"
        value={value.max ?? ''}
        onChange={(event) => {
          const { max: _previous, ...rest } = value;
          onChange(event.target.value ? { ...rest, max: Number(event.target.value) } : rest);
        }}
      />
      <Select
        value={value.currency}
        choices={currencies.map((code) => ({ value: code, label: code }))}
        onChange={(currency) => onChange({ ...value, currency })}
      />
      <Select
        value={value.period}
        choices={enumChoices(CompPeriod)}
        onChange={(period) => onChange({ ...value, period })}
      />
      <Select
        value={value.basis}
        choices={enumChoices(CompBasis, { [CompBasis.CTC]: 'CTC', [CompBasis.TotalComp]: 'Total comp' })}
        onChange={(basis) => onChange({ ...value, basis })}
      />
    </div>
  );
};

export interface ScopeValue {
  readonly scope: FactScope;
  readonly scopeRef?: string;
}

export const ScopeEditor = ({
  value,
  regions,
  onChange,
}: {
  value: ScopeValue;
  regions: readonly Region[];
  onChange: (value: ScopeValue) => void;
}) => (
  <div className="flex gap-2">
    <Select
      value={value.scope}
      choices={[
        { value: FactScope.Global, label: 'Everywhere' },
        { value: FactScope.Region, label: 'Region' },
        { value: FactScope.Country, label: 'Country' },
      ]}
      onChange={(scope) => {
        const firstRef =
          scope === FactScope.Region
            ? regions[0]?.id
            : scope === FactScope.Country
              ? COUNTRIES[0]?.code
              : undefined;
        onChange(firstRef ? { scope, scopeRef: firstRef } : { scope });
      }}
    />
    {value.scope === FactScope.Region && (
      <Select
        value={value.scopeRef ?? ''}
        choices={regions.map((region) => ({ value: region.id, label: region.name }))}
        onChange={(scopeRef) => onChange({ ...value, scopeRef })}
      />
    )}
    {value.scope === FactScope.Country && (
      <Select
        value={value.scopeRef ?? ''}
        choices={COUNTRY_CHOICES.slice(1)}
        onChange={(scopeRef) => onChange({ ...value, scopeRef })}
      />
    )}
  </div>
);

export const describeScope = (
  scope: FactScope,
  scopeRef: string | undefined,
  regions: readonly Region[],
): string => {
  if (scope === FactScope.Global) return 'Everywhere';
  if (scope === FactScope.Region)
    return regions.find((region) => region.id === scopeRef)?.name ?? 'Unknown region';
  return countryName(scopeRef);
};

export const FactValueEditor = ({
  factKey,
  value,
  onChange,
}: {
  factKey: FactKey;
  value: FactValue;
  onChange: (value: FactValue) => void;
}) =>
  factDefinitionFor(factKey).valueKind === FactValueKind.Money ? (
    <MoneyEditor value={typeof value === 'string' ? emptyMoney() : value} onChange={onChange} />
  ) : (
    <TextInput
      value={typeof value === 'string' ? value : ''}
      onChange={(event) => onChange(event.target.value)}
    />
  );

const defaultScopeFor = (factKey: FactKey, geography: JobGeography | undefined): ScopeValue => {
  if (!factDefinitionFor(factKey).geographySensitive || !geography?.countryCode)
    return { scope: FactScope.Global };
  return { scope: FactScope.Country, scopeRef: geography.countryCode };
};

export const QuickFactForm = ({
  factKey,
  initial,
  geography,
  regions,
  onSaved,
  onDelete,
}: {
  factKey: FactKey;
  initial?: Fact;
  geography?: JobGeography;
  regions: readonly Region[];
  onSaved: () => void;
  onDelete?: () => void;
}) => {
  const definition = factDefinitionFor(factKey);
  const currency = GeographyResolver.country(geography?.countryCode)?.currency;
  const [value, setValue] = useState<FactValue>(
    initial?.value ?? (definition.valueKind === FactValueKind.Money ? emptyMoney(currency) : ''),
  );
  const [customLabel, setCustomLabel] = useState(initial?.customLabel ?? '');
  const [scope, setScope] = useState<ScopeValue>(
    initial
      ? { scope: initial.scope, ...(initial.scopeRef ? { scopeRef: initial.scopeRef } : {}) }
      : defaultScopeFor(factKey, geography),
  );
  const isCustom = factKey === FactKey.Custom;
  const save = useAction(async () => {
    const fact: Fact = {
      id: initial?.id ?? newId(),
      key: factKey,
      value,
      scope: scope.scope,
      updatedAt: now(),
      ...(scope.scopeRef ? { scopeRef: scope.scopeRef } : {}),
      ...(isCustom && customLabel.trim() ? { customLabel: customLabel.trim() } : {}),
    };
    await callBackground('facts/save', fact);
    onSaved();
  });
  return (
    <div className="mt-2 flex flex-col gap-2 rounded-md bg-slate-50 p-2">
      {isCustom && (
        <TextInput
          placeholder="Label, e.g. Security clearance"
          value={customLabel}
          onChange={(event) => setCustomLabel(event.target.value)}
        />
      )}
      <FactValueEditor factKey={factKey} value={value} onChange={setValue} />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-slate-500">Use for</span>
        <ScopeEditor value={scope} regions={regions} onChange={setScope} />
        <Button busy={save.busy} disabled={isCustom && !customLabel.trim()} onClick={() => void save.run()}>
          {initial ? 'Save' : 'Save to profile'}
        </Button>
        {onDelete && (
          <Button variant={ButtonVariant.Danger} onClick={onDelete}>
            Delete
          </Button>
        )}
      </div>
      <ErrorText error={save.error} />
    </div>
  );
};
