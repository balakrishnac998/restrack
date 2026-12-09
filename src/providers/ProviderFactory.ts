import Anthropic from '@anthropic-ai/sdk';
import AnthropicFoundry from '@anthropic-ai/foundry-sdk';
import OpenAI, { AzureOpenAI } from 'openai';
import { ProviderKind } from '@/shared/constants/enums';
import { LLM_MAX_RETRIES, LLM_REQUEST_TIMEOUT_MS } from '@/shared/constants/limits';
import { AppError, ErrorCode } from '@/shared/errors';
import type { ProviderProfile } from '@/shared/types/domain';
import { AnthropicMessagesProvider } from './anthropic/AnthropicMessagesProvider';
import { OpenAIChatProvider } from './openai/OpenAIChatProvider';
import type { LLMProvider } from './types';

export type ProviderCreator = (profile: ProviderProfile, apiKey: string) => LLMProvider;

const COMMON_OPTIONS = {
  dangerouslyAllowBrowser: true,
  maxRetries: LLM_MAX_RETRIES,
  timeout: LLM_REQUEST_TIMEOUT_MS,
} as const;

const required = (value: string | undefined, field: string): string => {
  if (!value?.trim()) throw new AppError(ErrorCode.Validation, `Provider setting "${field}" is required`);
  return value.trim();
};

const DEFAULT_CREATORS: Readonly<Record<ProviderKind, ProviderCreator>> = {
  [ProviderKind.Anthropic]: (profile, apiKey) =>
    new AnthropicMessagesProvider(profile.kind, profile.model, new Anthropic({ apiKey, ...COMMON_OPTIONS })),
  [ProviderKind.AzureFoundryClaude]: (profile, apiKey) =>
    new AnthropicMessagesProvider(
      profile.kind,
      profile.model,
      new AnthropicFoundry({
        apiKey,
        resource: required(profile.foundryResource, 'Foundry resource'),
        ...COMMON_OPTIONS,
      }),
    ),
  [ProviderKind.OpenAI]: (profile, apiKey) =>
    new OpenAIChatProvider(profile.kind, profile.model, new OpenAI({ apiKey, ...COMMON_OPTIONS }), {
      jsonSchemaOutput: true,
      reasoningEffort: true,
    }),
  [ProviderKind.AzureOpenAI]: (profile, apiKey) => {
    const deployment = required(profile.azureDeployment, 'Deployment');
    const client = new AzureOpenAI({
      apiKey,
      endpoint: required(profile.azureEndpoint, 'Endpoint'),
      deployment,
      apiVersion: required(profile.azureApiVersion, 'API version'),
      ...COMMON_OPTIONS,
    });
    return new OpenAIChatProvider(profile.kind, profile.model || deployment, client, {
      jsonSchemaOutput: true,
      reasoningEffort: true,
    });
  },
  [ProviderKind.OpenAICompatible]: (profile, apiKey) =>
    new OpenAIChatProvider(
      profile.kind,
      profile.model,
      new OpenAI({ apiKey, baseURL: required(profile.baseUrl, 'Base URL'), ...COMMON_OPTIONS }),
      { jsonSchemaOutput: false, reasoningEffort: false },
    ),
};

export class ProviderFactory {
  constructor(
    private readonly creators: Readonly<Record<ProviderKind, ProviderCreator>> = DEFAULT_CREATORS,
  ) {}

  create(profile: ProviderProfile, apiKey: string): LLMProvider {
    if (!profile.model.trim() && profile.kind !== ProviderKind.AzureOpenAI) {
      throw new AppError(ErrorCode.Validation, 'Choose a model for this provider');
    }
    return this.creators[profile.kind](profile, apiKey);
  }
}
