export enum ErrorCode {
  Unknown = 'unknown',
  Validation = 'validation',
  NotFound = 'notFound',
  NoActiveProvider = 'noActiveProvider',
  MissingApiKey = 'missingApiKey',
  KeychainHelperMissing = 'keychainHelperMissing',
  KeychainDenied = 'keychainDenied',
  KeychainFailure = 'keychainFailure',
  ProviderAuth = 'providerAuth',
  ProviderRateLimit = 'providerRateLimit',
  ProviderNotFound = 'providerNotFound',
  ProviderBadRequest = 'providerBadRequest',
  ProviderNetwork = 'providerNetwork',
  ProviderRefusal = 'providerRefusal',
  ProviderTruncated = 'providerTruncated',
  ProviderInvalidOutput = 'providerInvalidOutput',
  ProviderUnavailable = 'providerUnavailable',
  ContentScriptUnavailable = 'contentScriptUnavailable',
  UnsupportedPage = 'unsupportedPage',
  SiteNotEnabled = 'siteNotEnabled',
  ExtensionFilesChanged = 'extensionFilesChanged',
  NothingToUndo = 'nothingToUndo',
  UnsupportedField = 'unsupportedField',
  FieldFill = 'fieldFill',
  BackupDecrypt = 'backupDecrypt',
  PermissionDenied = 'permissionDenied',
}

const USER_MESSAGES: Readonly<Record<ErrorCode, string>> = {
  [ErrorCode.Unknown]: 'Something went wrong. Check Settings → Logs for details.',
  [ErrorCode.Validation]: 'Some data was not in the expected format.',
  [ErrorCode.NotFound]: 'That item no longer exists.',
  [ErrorCode.NoActiveProvider]: 'Add an AI provider in Settings → Providers and mark it active.',
  [ErrorCode.MissingApiKey]: 'No API key is stored for this provider. Add one in Settings → Providers.',
  [ErrorCode.KeychainHelperMissing]:
    'The Restrack Keychain helper is not installed. Run native-host/install.sh (see Settings → Keychain).',
  [ErrorCode.KeychainDenied]: 'Keychain access was cancelled.',
  [ErrorCode.KeychainFailure]: 'The macOS Keychain returned an error. Check Settings → Logs.',
  [ErrorCode.ProviderAuth]: 'The provider rejected the API key. Check the key and its permissions.',
  [ErrorCode.ProviderRateLimit]: 'The provider is rate-limiting requests. Try again in a moment.',
  [ErrorCode.ProviderNotFound]:
    'The provider could not find that model or deployment. Check the provider settings.',
  [ErrorCode.ProviderBadRequest]:
    'The provider rejected the request. The model may not support a selected option (for example effort).',
  [ErrorCode.ProviderNetwork]: 'Could not reach the provider. Check your connection and the endpoint URL.',
  [ErrorCode.ProviderRefusal]: 'The model declined to answer this request.',
  [ErrorCode.ProviderTruncated]: 'The model ran out of output space before finishing.',
  [ErrorCode.ProviderInvalidOutput]: 'The model returned data in an unexpected format. Try again.',
  [ErrorCode.ProviderUnavailable]: 'The provider is temporarily unavailable.',
  [ErrorCode.ContentScriptUnavailable]: 'Restrack could not reach this page. Reload the page and scan again.',
  [ErrorCode.UnsupportedPage]: 'Restrack can only run on https:// web pages.',
  [ErrorCode.ExtensionFilesChanged]:
    'Restrack’s files changed on disk (for example after an update). Click the reload icon on Restrack in chrome://extensions.',
  [ErrorCode.SiteNotEnabled]:
    'Restrack isn’t enabled on this site. Click Scan in the Fill tab to enable it, or add it in Settings → Sites.',
  [ErrorCode.NothingToUndo]: 'There is no recent fill to undo on this page.',
  [ErrorCode.UnsupportedField]:
    'Restrack can’t read this field. Draft the answer in the side panel and paste it with Copy.',
  [ErrorCode.FieldFill]: 'Some fields could not be filled.',
  [ErrorCode.BackupDecrypt]: 'Could not decrypt the backup. Check the passphrase.',
  [ErrorCode.PermissionDenied]: 'Permission was not granted.',
};

export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    detail?: string,
  ) {
    super(detail ?? USER_MESSAGES[code]);
    this.name = 'AppError';
  }

  get userMessage(): string {
    return USER_MESSAGES[this.code];
  }
}

export const toAppError = (error: unknown): AppError => {
  if (error instanceof AppError) return error;
  const message = error instanceof Error ? error.message : String(error);
  return new AppError(ErrorCode.Unknown, message);
};

export const userMessageFor = (code: string, fallback: string): string =>
  code in USER_MESSAGES ? USER_MESSAGES[code as ErrorCode] : fallback;
