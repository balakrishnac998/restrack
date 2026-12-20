import type { AnswerSource, ApplicationStatus, JobSource, KeychainStatus } from '../constants/enums';
import type {
  Address,
  Answer,
  Application,
  Fact,
  JobDetails,
  Narrative,
  Skill,
  Persona,
  ProviderProfile,
  Question,
  Region,
  Settings,
  UsageRecord,
} from '../types/domain';
import type {
  CapturedSubmission,
  DuplicateHit,
  FieldDescriptor,
  FieldEdit,
  FieldMarks,
  FieldRef,
  FillInstruction,
  FillOutcome,
  FillPlan,
  FillPlanItem,
  FillScan,
  FilePayload,
  FrameOutcome,
  PageJobSnapshot,
} from '../types/fill';
import type { ApplyRun, StepPageState } from '../types/apply';
import type { ChatSession } from '../types/chat';
import type { LogEntry } from '../logging/types';

export interface ResumeProposal {
  readonly facts: readonly Fact[];
  readonly address?: Address;
  readonly narratives: readonly Narrative[];
  readonly skills: readonly Skill[];
}

export interface MatchReport {
  readonly score: number;
  readonly matched: readonly string[];
  readonly missing: readonly string[];
}

export interface CurrentJobView {
  readonly job: JobDetails;
  readonly source: JobSource;
  readonly application?: Application;
  readonly duplicates: readonly DuplicateHit[];
}

export interface QuestionWithAnswers {
  readonly question: Question;
  readonly answers: readonly Answer[];
}

export interface ProviderTestResult {
  readonly ok: boolean;
  readonly message: string;
}

export interface KeychainStatusView {
  readonly status: KeychainStatus;
  readonly message: string;
}

export interface ProviderProfileView extends ProviderProfile {
  readonly hasKey: boolean;
}

export interface DraftRequest {
  readonly tabId: number;
  readonly item: FillPlanItem;
  readonly job: JobDetails;
  readonly instruction?: string;
}

export interface RememberRequest {
  readonly field: FieldDescriptor;
  readonly text: string;
  readonly source: AnswerSource;
  readonly job: JobDetails;
}

export interface Contract<Req, Res> {
  readonly request: Req;
  readonly response: Res;
}

export interface BackgroundContracts {
  'settings/get': Contract<void, Settings>;
  'settings/update': Contract<Partial<Settings>, Settings>;
  'sites/sync': Contract<void, Settings>;
  'sites/enable-tab': Contract<{ tabId: number }, Settings>;
  'providers/list': Contract<void, ProviderProfileView[]>;
  'providers/has-active': Contract<void, boolean>;
  'providers/save': Contract<{ profile: ProviderProfile; apiKey?: string }, ProviderProfileView>;
  'providers/delete': Contract<{ id: string }, void>;
  'providers/test': Contract<{ id: string }, ProviderTestResult>;
  'keychain/status': Contract<void, KeychainStatusView>;
  'keychain/lock': Contract<void, void>;
  'facts/list': Contract<void, Fact[]>;
  'facts/save': Contract<Fact, Fact>;
  'facts/delete': Contract<{ id: string }, void>;
  'addresses/list': Contract<void, Address[]>;
  'addresses/save': Contract<Address, Address>;
  'addresses/delete': Contract<{ id: string }, void>;
  'skills/list': Contract<void, Skill[]>;
  'skills/save': Contract<Skill, Skill>;
  'skills/delete': Contract<{ id: string }, void>;
  'narratives/list': Contract<void, Narrative[]>;
  'narratives/save': Contract<Narrative, Narrative>;
  'narratives/delete': Contract<{ id: string }, void>;
  'personas/list': Contract<void, Persona[]>;
  'personas/save': Contract<Persona, Persona>;
  'personas/delete': Contract<{ id: string }, void>;
  'regions/list': Contract<void, Region[]>;
  'regions/save': Contract<Region, Region>;
  'regions/delete': Contract<{ id: string }, void>;
  'files/save': Contract<FilePayload, { id: string }>;
  'files/get': Contract<{ id: string }, FilePayload | undefined>;
  'resume/extract': Contract<{ text: string; personaId?: string }, ResumeProposal>;
  'questions/list': Contract<void, QuestionWithAnswers[]>;
  'questions/delete': Contract<{ id: string }, void>;
  'answers/save': Contract<Answer, Answer>;
  'answers/delete': Contract<{ id: string }, void>;
  'memory/remember': Contract<RememberRequest, void>;
  'fill/plan': Contract<{ tabId: number }, FillPlan>;
  'fill/scan': Contract<{ tabId: number }, FillScan>;
  'fill/draft': Contract<DraftRequest, { text: string }>;
  'fill/preview-prompt': Contract<DraftRequest, { prompt: string }>;
  'fill/apply': Contract<{ tabId: number; instructions: FillInstruction[] }, FrameOutcome[]>;
  'fill/quick-facts': Contract<{ tabId: number }, { filled: number; pending: number }>;
  'fill/undo': Contract<{ tabId: number }, FrameOutcome[]>;
  'fill/reveal': Contract<{ tabId: number; ref: FieldRef }, void>;
  'fill/take-field-request': Contract<{ tabId: number }, { ref?: FieldRef }>;
  'page/loaded': Contract<void, void>;
  'apply/get': Contract<{ tabId: number }, ApplyRun | undefined>;
  'apply/start': Contract<{ tabId: number }, ApplyRun>;
  'apply/continue': Contract<{ tabId: number }, ApplyRun>;
  'apply/stop': Contract<{ tabId: number }, ApplyRun | undefined>;
  'job/current': Contract<{ tabId: number }, CurrentJobView>;
  'job/save': Contract<{ tabId: number; job: JobDetails }, Application>;
  'job/attach': Contract<{ tabId: number; applicationId: string }, CurrentJobView>;
  'job/clear': Contract<{ tabId: number }, CurrentJobView>;
  'job/update': Contract<{ tabId: number; job: JobDetails }, CurrentJobView>;
  'applications/list': Contract<void, Application[]>;
  'applications/update': Contract<Application, Application>;
  'applications/status': Contract<{ id: string; status: ApplicationStatus; note?: string }, Application>;
  'applications/delete': Contract<{ id: string }, void>;
  'applications/export-csv': Contract<void, { csv: string }>;
  'applications/cover-letter': Contract<{ id: string }, Application>;
  'applications/match': Contract<{ id: string }, MatchReport>;
  'applications/explain-gaps': Contract<{ id: string }, { text: string }>;
  'submission/record': Contract<CapturedSubmission, { applicationId?: string }>;
  'form/changed': Contract<{ fields: number }, void>;
  'form/field-edited': Contract<FieldEdit, void>;
  'usage/list': Contract<void, UsageRecord[]>;
  'logs/list': Contract<void, LogEntry[]>;
  'backup/export': Contract<{ passphrase: string }, { content: string }>;
  'backup/import': Contract<{ passphrase: string; content: string }, void>;
  'chat/list': Contract<void, ChatSession[]>;
  'chat/get': Contract<{ id: string }, ChatSession | undefined>;
  'chat/send': Contract<{ sessionId?: string; text: string; tabId?: number }, ChatSession>;
  'chat/approve': Contract<{ sessionId: string; toolCallId: string; approved: boolean }, ChatSession>;
  'chat/delete': Contract<{ id: string }, void>;
  'ui/open-side-panel': Contract<void, void>;
}

export interface ContentContracts {
  'content/scan': Contract<void, FieldDescriptor[]>;
  'content/fill': Contract<
    { batchId: string; instructions: Array<FillInstruction & { file?: FilePayload }> },
    FillOutcome[]
  >;
  'content/undo': Contract<{ batchId: string }, FillOutcome[]>;
  'content/mark': Contract<FieldMarks, void>;
  'content/reveal': Contract<{ fieldId: string }, void>;
  'content/context-field': Contract<void, { fieldId?: string }>;
  'content/snapshot-job': Contract<void, PageJobSnapshot>;
  'content/toast': Contract<{ text: string }, void>;
  'content/step-state': Contract<void, StepPageState>;
  'content/click-next': Contract<{ buttonId: string }, void>;
}

export type BackgroundMessageType = keyof BackgroundContracts;
export type ContentMessageType = keyof ContentContracts;

export interface Envelope<T extends string, P> {
  readonly type: T;
  readonly payload: P;
}

export interface ErrorPayload {
  readonly code: string;
  readonly message: string;
}

export type Result<T> =
  { readonly ok: true; readonly data: T } | { readonly ok: false; readonly error: ErrorPayload };

export const BROADCAST_DATA_CHANGED = 'broadcast/data-changed';
export const BROADCAST_FORM_CHANGED = 'broadcast/form-changed';

export const BROADCAST_FIELD_EDITED = 'broadcast/field-edited';

export interface FormChangedBroadcast {
  readonly type: typeof BROADCAST_FORM_CHANGED;
  readonly tabId: number;
}

export interface FieldEditedBroadcast extends FieldEdit {
  readonly type: typeof BROADCAST_FIELD_EDITED;
  readonly tabId: number;
  readonly frameId: number;
}

export enum DataTopic {
  Settings = 'settings',
  Providers = 'providers',
  Profile = 'profile',
  Questions = 'questions',
  Applications = 'applications',
  Chat = 'chat',
  Usage = 'usage',
  FieldRequest = 'fieldRequest',
  Apply = 'apply',
}

export interface DataChangedBroadcast {
  readonly type: typeof BROADCAST_DATA_CHANGED;
  readonly topic: DataTopic;
}
