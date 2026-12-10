import type {
  FactKey,
  FieldKind,
  JobSource,
  PlanItemKind,
  PlanItemState,
  QuestionType,
} from '../constants/enums';
import type { JobDetails } from './domain';

export interface FieldDescriptor {
  readonly fieldId: string;
  readonly kind: FieldKind;
  readonly label: string;
  readonly name: string;
  readonly htmlId: string;
  readonly autocomplete: string;
  readonly placeholder: string;
  readonly options: readonly string[];
  readonly required: boolean;
  readonly maxLength?: number;
  readonly currentValue: string;
  readonly accept?: string;
}

export interface FrameField extends FieldDescriptor {
  readonly frameId: number;
}

export interface FieldRef {
  readonly frameId: number;
  readonly fieldId: string;
}

export interface FillPlanItem {
  readonly ref: FieldRef;
  readonly field: FieldDescriptor;
  readonly kind: PlanItemKind;
  readonly state: PlanItemState;
  readonly value: string;
  readonly factKey?: FactKey;
  readonly questionId?: string;
  readonly questionType?: QuestionType;
  readonly fileId?: string;
  readonly skillName?: string;
  readonly fallbacks?: readonly string[];
  readonly note?: string;
}

export interface FillPlan {
  readonly tabId: number;
  readonly job: JobDetails;
  readonly jobSource: JobSource;
  readonly items: readonly FillPlanItem[];
  readonly duplicates: readonly DuplicateHit[];
}

/** A fresh plan plus the outcomes of the profile values Restrack wrote straight away. */
export interface FillScan {
  readonly plan: FillPlan;
  readonly outcomes: readonly FrameOutcome[];
}

/** A value the user typed or picked on the page itself, reported so the side panel can follow it. */
export interface FieldEdit {
  readonly fieldId: string;
  readonly value: string;
}

export interface FillInstruction {
  readonly ref: FieldRef;
  readonly value: string;
  readonly fileId?: string;
  readonly fallbacks?: readonly string[];
}

export interface FieldMarks {
  readonly filled: readonly string[];
  readonly attention: readonly string[];
  readonly cleared: readonly string[];
}

export interface FillOutcome {
  readonly fieldId: string;
  readonly ok: boolean;
  readonly reason?: string;
}

/** A field outcome as the background reports it, with the frame the field lives in. */
export interface FrameOutcome extends FillOutcome {
  readonly frameId: number;
}

export interface DuplicateHit {
  readonly applicationId: string;
  readonly title: string;
  readonly company: string;
  readonly appliedAt?: number;
  readonly daysAgo: number;
}

export interface FilePayload {
  readonly name: string;
  readonly mime: string;
  readonly dataBase64: string;
}

export interface PageJobSnapshot {
  readonly url: string;
  readonly hostname: string;
  readonly jsonLd: readonly unknown[];
  readonly title: string;
  readonly ogTitle: string;
  readonly ogSiteName: string;
  readonly headings: readonly string[];
  readonly text: string;
}

export interface CapturedSubmission {
  readonly url: string;
  readonly fields: readonly CapturedField[];
  readonly isFinal: boolean;
}

export interface CapturedField {
  readonly label: string;
  readonly value: string;
  readonly kind: FieldKind;
  readonly options: readonly string[];
}
