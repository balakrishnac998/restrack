export const APP_NAME = 'Restrack';
export const NATIVE_HOST_NAME = 'dev.restrack.keychain';
export const DB_NAME = 'restrack';
export const BACKUP_FILE_PREFIX = 'restrack-backup';
export const BACKUP_FORMAT_VERSION = 1;
export const CSV_EXPORT_FILE_PREFIX = 'restrack-applications';

export const StorageKey = {
  Settings: 'settings',
  ProviderProfiles: 'providerProfiles',
  SessionSecrets: 'sessionSecrets',
  WizardDrafts: 'wizardDrafts',
  TabJobs: 'tabJobs',
  FillBatches: 'fillBatches',
  FieldRequests: 'fieldRequests',
  BadgeStates: 'badgeStates',
  ApplyRuns: 'applyRuns',
} as const;

export const Command = {
  FillFacts: 'fill-facts',
  SaveJob: 'save-job',
} as const;

export const ContextMenuItem = {
  DraftAnswer: 'draft-answer',
  FillFacts: 'fill-facts',
} as const;
export type ContextMenuItem = (typeof ContextMenuItem)[keyof typeof ContextMenuItem];

export const Alarm = {
  FollowUpCheck: 'follow-up-check',
} as const;

export const AppRoute = {
  Dashboard: 'dashboard',
  Profile: 'profile',
  Settings: 'settings',
} as const;
export type AppRoute = (typeof AppRoute)[keyof typeof AppRoute];

export const APP_PAGE_PATH = 'src/ui/app/index.html';
export const SIDE_PANEL_PATH = 'src/ui/sidepanel/index.html';

export const CONTENT_SCRIPT_ID = 'restrack-content';
export const CONTENT_LOADED_FLAG = '__restrackContentLoaded';
export const FIELD_ID_ATTRIBUTE = 'data-restrack-id';
export const OVERLAY_HOST_ID = 'restrack-overlay-host';
export const FIELD_MARK_ATTRIBUTE = 'data-restrack-mark';
