import { ProviderKind } from './enums';

export interface ProviderDescriptor {
  readonly kind: ProviderKind;
  readonly label: string;
  readonly suggestedModel: string;
  readonly needsBaseUrl: boolean;
  readonly needsAzureFields: boolean;
  readonly needsFoundryResource: boolean;
}

export const PROVIDERS: Readonly<Record<ProviderKind, ProviderDescriptor>> = {
  [ProviderKind.Anthropic]: {
    kind: ProviderKind.Anthropic,
    label: 'Anthropic (Claude)',
    suggestedModel: 'claude-opus-5-5',
    needsBaseUrl: false,
    needsAzureFields: false,
    needsFoundryResource: false,
  },
  [ProviderKind.OpenAI]: {
    kind: ProviderKind.OpenAI,
    label: 'OpenAI',
    suggestedModel: '',
    needsBaseUrl: false,
    needsAzureFields: false,
    needsFoundryResource: false,
  },
  [ProviderKind.AzureOpenAI]: {
    kind: ProviderKind.AzureOpenAI,
    label: 'Azure OpenAI / Foundry (OpenAI models)',
    suggestedModel: '',
    needsBaseUrl: false,
    needsAzureFields: true,
    needsFoundryResource: false,
  },
  [ProviderKind.AzureFoundryClaude]: {
    kind: ProviderKind.AzureFoundryClaude,
    label: 'Azure Foundry (Claude models)',
    suggestedModel: 'claude-opus-5-5',
    needsBaseUrl: false,
    needsAzureFields: false,
    needsFoundryResource: true,
  },
  [ProviderKind.OpenAICompatible]: {
    kind: ProviderKind.OpenAICompatible,
    label: 'OpenAI-compatible (OpenRouter, Ollama, LM Studio…)',
    suggestedModel: '',
    needsBaseUrl: true,
    needsAzureFields: false,
    needsFoundryResource: false,
  },
};

export const ANTHROPIC_EFFORT_CAPABLE_PREFIXES: readonly string[] = [
  'claude-opus-4-5',
  'claude-opus-4-6',
  'claude-opus-4-7',
  'claude-opus-4-8',
  'claude-opus-5',
  'claude-sonnet-4-6',
  'claude-sonnet-5',
  'claude-haiku-5',
  'claude-fable-5',
  'claude-mythos-5',
];

export interface ModelPrice {
  readonly inputPerMillion: number;
  readonly outputPerMillion: number;
}

export const KNOWN_MODEL_PRICES_USD: Readonly<Record<string, ModelPrice>> = {
  'claude-fable-5-2': { inputPerMillion: 8, outputPerMillion: 40 },
  'claude-opus-5-5': { inputPerMillion: 4, outputPerMillion: 20 },
  'claude-opus-5': { inputPerMillion: 5, outputPerMillion: 25 },
  'claude-opus-4-8': { inputPerMillion: 5, outputPerMillion: 25 },
  'claude-sonnet-5-5': { inputPerMillion: 2, outputPerMillion: 10 },
  'claude-sonnet-5': { inputPerMillion: 2, outputPerMillion: 10 },
  'claude-sonnet-4-6': { inputPerMillion: 3, outputPerMillion: 15 },
  'claude-haiku-5-5': { inputPerMillion: 0.1, outputPerMillion: 0.5 },
  'claude-haiku-4-5': { inputPerMillion: 1, outputPerMillion: 5 },
};
