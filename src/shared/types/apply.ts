import type { ApplyActivity, ApplyPauseReason, ApplyReviewKind, ApplyRunStatus } from '../constants/enums';

export interface ApplyPause {
  readonly reason: ApplyPauseReason;
  /** Labels of the fields that still need the user, for `NeedsInput`. */
  readonly fields?: readonly string[];
}

/** An answer the run put on the page that the user should read before submitting. */
export interface ApplyReviewItem {
  readonly step: number;
  readonly label: string;
  readonly text: string;
  readonly kind: ApplyReviewKind;
}

export interface ApplyRun {
  readonly tabId: number;
  readonly status: ApplyRunStatus;
  readonly step: number;
  readonly startedAt: number;
  readonly updatedAt: number;
  readonly activity?: ApplyActivity;
  readonly pause?: ApplyPause;
  readonly filled: number;
  readonly review: readonly ApplyReviewItem[];
  readonly error?: string;
}

export interface StepButton {
  readonly buttonId: string;
  readonly label: string;
}

/** What one frame shows about moving through a multi-step form. */
export interface StepPageState {
  readonly signature: string;
  readonly next?: StepButton;
  readonly hasSubmit: boolean;
  readonly signInRequired: boolean;
  readonly captcha: boolean;
}
