import { useState } from 'react';
import { FactKey } from '@/shared/constants/enums';
import { FACT_DEFINITIONS, FactCategory, factDefinitionFor } from '@/shared/constants/facts';
import { callBackground } from '@/shared/messaging/client';
import { DataTopic } from '@/shared/messaging/contracts';
import type { Fact, Region } from '@/shared/types/domain';
import { MoneyFormatter } from '@/core/money/MoneyFormatter';
import { Badge, Button, ButtonVariant, Card, ErrorText, humanize } from '../../components/primitives';
import { QuickFactForm, describeScope } from '../../components/domain';
import { useBackground } from '../../lib/hooks';

const NEW_FACT = 'new';

const describeValue = (fact: Fact): string =>
  typeof fact.value === 'string' ? fact.value : MoneyFormatter.describe(fact.value);

export const FactsSection = () => {
  const facts = useBackground('facts/list', [DataTopic.Profile]);
  const regions = useBackground('regions/list', [DataTopic.Profile]);
  const all = facts.data ?? [];
  const categories = Object.values(FactCategory).filter((category) => category !== FactCategory.Address);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-slate-600">
        Facts are exact values filled as-is. Values that change by location (salary, work authorization) can
        have one entry per country or region; the most specific one for the job’s country is used. Your
        address and phone live in Addresses.
      </p>
      <ErrorText error={facts.error ?? regions.error} />
      {categories.map((category) => {
        const definitions =
          category === FactCategory.Custom
            ? [factDefinitionFor(FactKey.Custom)]
            : FACT_DEFINITIONS.filter(
                (definition) => definition.category === category && definition.key !== FactKey.Custom,
              );
        return (
          <Card key={category} title={humanize(category)}>
            <div className="flex flex-col divide-y divide-slate-100">
              {definitions.map((definition) => (
                <FactKeyRow
                  key={definition.key}
                  factKey={definition.key}
                  label={category === FactCategory.Custom ? 'Custom facts' : definition.label}
                  geographySensitive={definition.geographySensitive}
                  facts={all.filter((fact) => fact.key === definition.key)}
                  regions={regions.data ?? []}
                  onChanged={facts.reload}
                />
              ))}
            </div>
          </Card>
        );
      })}
    </div>
  );
};

const FactKeyRow = ({
  factKey,
  label,
  geographySensitive,
  facts,
  regions,
  onChanged,
}: {
  factKey: FactKey;
  label: string;
  geographySensitive: boolean;
  facts: readonly Fact[];
  regions: readonly Region[];
  onChanged: () => void;
}) => {
  const [editing, setEditing] = useState<string>();
  const close = () => {
    setEditing(undefined);
    onChanged();
  };
  return (
    <div className="py-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-medium">
          {label}
          {geographySensitive && <Badge>varies by country</Badge>}
        </div>
        {(facts.length === 0 || geographySensitive || factKey === FactKey.Custom) && editing !== NEW_FACT && (
          <Button variant={ButtonVariant.Ghost} onClick={() => setEditing(NEW_FACT)}>
            {facts.length === 0 ? 'Add' : 'Add another'}
          </Button>
        )}
      </div>
      {facts.map((fact) =>
        editing === fact.id ? (
          <QuickFactForm
            key={fact.id}
            factKey={factKey}
            initial={fact}
            regions={regions}
            onSaved={close}
            onDelete={() => void callBackground('facts/delete', { id: fact.id }).then(close)}
          />
        ) : (
          <button
            key={fact.id}
            type="button"
            onClick={() => setEditing(fact.id)}
            className="mt-1 flex w-full items-center justify-between gap-2 rounded px-2 py-1 text-left text-sm hover:bg-slate-50"
          >
            <span>
              {fact.customLabel && <span className="font-medium">{fact.customLabel}: </span>}
              {describeValue(fact)}
            </span>
            <Badge>{describeScope(fact.scope, fact.scopeRef, regions)}</Badge>
          </button>
        ),
      )}
      {editing === NEW_FACT && <QuickFactForm factKey={factKey} regions={regions} onSaved={close} />}
    </div>
  );
};
