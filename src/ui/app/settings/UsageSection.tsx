import { useMemo } from 'react';
import { DataTopic } from '@/shared/messaging/contracts';
import type { UsageRecord } from '@/shared/types/domain';
import { Card, Empty, ErrorText } from '../../components/primitives';
import { useBackground } from '../../lib/hooks';

const COST_DECIMALS = 4;

interface UsageRow {
  readonly model: string;
  readonly calls: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cost?: number;
}

const summarize = (records: readonly UsageRecord[]): UsageRow[] => {
  const byModel = new Map<string, UsageRow>();
  for (const record of records) {
    const current = byModel.get(record.model) ?? {
      model: record.model,
      calls: 0,
      inputTokens: 0,
      outputTokens: 0,
    };
    const cost =
      record.estimatedCostUsd === undefined ? current.cost : (current.cost ?? 0) + record.estimatedCostUsd;
    byModel.set(record.model, {
      model: record.model,
      calls: current.calls + 1,
      inputTokens: current.inputTokens + record.inputTokens,
      outputTokens: current.outputTokens + record.outputTokens,
      ...(cost === undefined ? {} : { cost }),
    });
  }
  return [...byModel.values()].sort((left, right) => right.calls - left.calls);
};

const formatCost = (cost: number | undefined): string =>
  cost === undefined ? 'unknown' : `$${cost.toFixed(COST_DECIMALS)}`;

export const UsageSection = () => {
  const usage = useBackground('usage/list', [DataTopic.Usage]);
  const rows = useMemo(() => summarize(usage.data ?? []), [usage.data]);
  const total = rows.reduce<number | undefined>(
    (sum, row) => (row.cost === undefined ? sum : (sum ?? 0) + row.cost),
    undefined,
  );

  return (
    <Card
      title="Usage"
      actions={<span className="text-sm text-slate-600">Estimated total: {formatCost(total)}</span>}
    >
      <ErrorText error={usage.error} />
      {rows.length === 0 ? (
        <Empty>No AI calls yet.</Empty>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-slate-500">
            <tr>
              <th className="py-1">Model</th>
              <th>Calls</th>
              <th>Input tokens</th>
              <th>Output tokens</th>
              <th>Estimated cost</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.model} className="border-t border-slate-100">
                <td className="py-1">{row.model}</td>
                <td>{row.calls}</td>
                <td>{row.inputTokens.toLocaleString()}</td>
                <td>{row.outputTokens.toLocaleString()}</td>
                <td>{formatCost(row.cost)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-2 text-xs text-slate-500">
        Costs are estimates from list prices for known models. Your provider’s bill is the source of truth.
      </p>
    </Card>
  );
};
