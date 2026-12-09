import { APP_NAME } from '@/shared/constants/app';
import { KeychainStatus } from '@/shared/constants/enums';
import { PROVIDERS } from '@/shared/constants/providers';
import { AppError, ErrorCode, toAppError } from '@/shared/errors';
import type { Logger } from '@/shared/logging/logger';
import {
  DataTopic,
  type KeychainStatusView,
  type ProviderProfileView,
  type ProviderTestResult,
} from '@/shared/messaging/contracts';
import type { ProviderProfile } from '@/shared/types/domain';
import { InstrumentedProvider } from '@/providers/InstrumentedProvider';
import type { ProviderFactory } from '@/providers/ProviderFactory';
import type { LLMProvider } from '@/providers/types';
import type { SecretStore } from '@/storage/secrets/SecretStore';
import type { SessionSecretCache } from '@/storage/secrets/SessionSecretCache';
import type { ChromeStorageStore } from '@/storage/settings/ChromeStorageStore';
import type { Broadcaster } from '../infra/Broadcaster';
import type { SettingsService } from './SettingsService';
import type { UsageService } from './UsageService';

const KEYCHAIN_REASON = `unlock your ${APP_NAME} AI provider key`;

export class ProviderService {
  constructor(
    private readonly profiles: ChromeStorageStore<ProviderProfile[]>,
    private readonly secrets: SecretStore,
    private readonly cache: SessionSecretCache,
    private readonly factory: ProviderFactory,
    private readonly settings: SettingsService,
    private readonly usage: UsageService,
    private readonly broadcaster: Broadcaster,
    private readonly logger: Logger,
  ) {}

  async list(): Promise<ProviderProfileView[]> {
    const profiles = await this.profiles.read();
    return Promise.all(
      profiles.map(async (profile) => ({ ...profile, hasKey: await this.hasKey(profile.id) })),
    );
  }

  async save(profile: ProviderProfile, apiKey?: string): Promise<ProviderProfileView> {
    if (apiKey?.trim()) {
      await this.secrets.set(
        profile.id,
        apiKey.trim(),
        `${APP_NAME} — ${profile.name} (${PROVIDERS[profile.kind].label})`,
      );
      await this.cache.put(profile.id, apiKey.trim());
      this.logger.info('Stored provider key in Keychain', { profileId: profile.id, kind: profile.kind });
    }
    await this.profiles.update((current) => [...current.filter((item) => item.id !== profile.id), profile]);
    const settings = await this.settings.get();
    if (!settings.activeProviderProfileId)
      await this.settings.update({ activeProviderProfileId: profile.id });
    this.broadcaster.notify(DataTopic.Providers);
    return { ...profile, hasKey: await this.hasKey(profile.id) };
  }

  async delete(id: string): Promise<void> {
    await this.secrets
      .delete(id)
      .catch((error: unknown) => this.logger.warn('Keychain delete failed', { id, error: String(error) }));
    await this.cache.remove(id);
    await this.profiles.update((current) => current.filter((profile) => profile.id !== id));
    const settings = await this.settings.get();
    if (settings.activeProviderProfileId === id) {
      const [next] = await this.profiles.read();
      await this.settings.update({ activeProviderProfileId: next?.id });
    }
    this.broadcaster.notify(DataTopic.Providers);
  }

  async test(id: string): Promise<ProviderTestResult> {
    try {
      const provider = await this.providerFor(await this.profileById(id));
      await provider.testConnection();
      return { ok: true, message: `Connected to ${provider.model}.` };
    } catch (error) {
      const appError = toAppError(error);
      return { ok: false, message: `${appError.userMessage} (${appError.message})` };
    }
  }

  async keychainStatus(): Promise<KeychainStatusView> {
    try {
      await this.secrets.ping();
      return { status: KeychainStatus.Ready, message: 'The Keychain helper is installed and responding.' };
    } catch (error) {
      const appError = toAppError(error);
      const status =
        appError.code === ErrorCode.KeychainHelperMissing
          ? KeychainStatus.HelperMissing
          : KeychainStatus.Error;
      return { status, message: appError.message };
    }
  }

  async lock(): Promise<void> {
    await this.cache.clear();
    this.logger.info('Cleared unlocked provider keys from session memory');
  }

  async active(): Promise<{ provider: LLMProvider; profile: ProviderProfile }> {
    const { activeProviderProfileId } = await this.settings.get();
    if (!activeProviderProfileId) throw new AppError(ErrorCode.NoActiveProvider);
    const profile = await this.profileById(activeProviderProfileId);
    return { provider: await this.providerFor(profile), profile };
  }

  async hasActive(): Promise<boolean> {
    const { activeProviderProfileId } = await this.settings.get();
    if (!activeProviderProfileId) return false;
    return (await this.profiles.read()).some((profile) => profile.id === activeProviderProfileId);
  }

  private async providerFor(profile: ProviderProfile): Promise<LLMProvider> {
    const apiKey = await this.apiKey(profile.id);
    const inner = this.factory.create(profile, apiKey);
    return new InstrumentedProvider(inner, this.usage.recorderFor(profile.id), this.logger.child('llm'));
  }

  private async apiKey(profileId: string): Promise<string> {
    const cached = await this.cache.get(profileId);
    if (cached) return cached;
    this.logger.info('Unlocking provider key from Keychain', { profileId });
    const key = await this.secrets.get(profileId, KEYCHAIN_REASON);
    await this.cache.put(profileId, key);
    return key;
  }

  private async hasKey(profileId: string): Promise<boolean> {
    if (await this.cache.get(profileId)) return true;
    return this.secrets.has(profileId).catch(() => false);
  }

  private async profileById(id: string): Promise<ProviderProfile> {
    const profile = (await this.profiles.read()).find((item) => item.id === id);
    if (!profile) throw new AppError(ErrorCode.NotFound, `Provider profile ${id} not found`);
    return profile;
  }
}
