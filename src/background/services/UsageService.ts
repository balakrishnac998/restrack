import { KNOWN_MODEL_PRICES_USD } from '@/shared/constants/providers';
import { DataTopic } from '@/shared/messaging/contracts';
import type { UsageRecord } from '@/shared/types/domain';
import { newId, now } from '@/shared/utils/ids';
import type { TokenUsage } from '@/providers/types';
import type { UsageRecorder } from '@/providers/InstrumentedProvider';
import type { UsageRepository } from '@/storage/repositories';
import type { Broadcaster } from '../infra/Broadcaster';

const TOKENS_PER_MILLION = 1_000_000;

const estimateCost = (model: string, usage: TokenUsage): number | undefined => {
  const price =
    KNOWN_MODEL_PRICES_USD[model] ??
    Object.entries(KNOWN_MODEL_PRICES_USD).find(([known]) => model.startsWith(known))?.[1];
  if (!price) return undefined;
  return (
    (usage.inputTokens * price.inputPerMillion + usage.outputTokens * price.outputPerMillion) /
    TOKENS_PER_MILLION
  );
};

export class UsageService {
  constructor(
    private readonly repository: UsageRepository,
    private readonly broadcaster: Broadcaster,
  ) {}

  recorderFor(providerProfileId: string): UsageRecorder {
    return {
      record: async (model, purpose, usage) => {
        const cost = estimateCost(model, usage);
        const record: UsageRecord = {
          id: newId(),
          providerProfileId,
          model,
          purpose,
          inputTokens: usage.inputTokens,
          outputTokens: usage.outputTokens,
          ...(cost !== undefined ? { estimatedCostUsd: cost } : {}),
          at: now(),
        };
        await this.repository.put(record);
        this.broadcaster.notify(DataTopic.Usage);
      },
    };
  }

  list(): Promise<UsageRecord[]> {
    return this.repository.newestFirst();
  }
}
