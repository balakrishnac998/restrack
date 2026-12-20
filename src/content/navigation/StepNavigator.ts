import { StepButtonKind } from '@/shared/constants/enums';
import { AppError, ErrorCode } from '@/shared/errors';
import type { Logger } from '@/shared/logging/logger';
import type { StepButton, StepPageState } from '@/shared/types/apply';
import { StepButtonClassifier } from '@/core/navigation/StepButtonClassifier';
import {
  BUTTON_SELECTOR,
  buttonLabel,
  ensureFieldId,
  findByFieldId,
  isVisible,
  queryAllDeep,
} from '../dom/domUtils';
import type { FieldScanner } from '../scanner/FieldScanner';

const FORM_CONTAINER_SELECTOR = 'form, dialog, [role="dialog"]';
const PASSWORD_SELECTOR = 'input[type="password"]';
const CAPTCHA_FRAME_PATTERN = /recaptcha\/api2\/(anchor|bframe)|hcaptcha\.com|challenges\.cloudflare\.com/;
const INVISIBLE_CAPTCHA_PATTERN = /size=invisible/;

interface FoundButton {
  readonly element: HTMLElement;
  readonly label: string;
  readonly kind: StepButtonKind;
}

/**
 * Reads where a multi-step form stands (its Next and Submit buttons, sign-in and captcha walls) and
 * presses Next for an apply run. It never presses anything that reads as Submit, so the user always
 * submits.
 */
export class StepNavigator {
  private readonly classifier = new StepButtonClassifier();

  constructor(
    private readonly scanner: FieldScanner,
    private readonly logger: Logger,
  ) {}

  state(): StepPageState {
    const buttons = this.buttons();
    const next = this.nextButton(buttons);
    return {
      signature: this.scanner.signature(),
      ...(next ? { next } : {}),
      hasSubmit: buttons.some((button) => button.kind === StepButtonKind.Submit),
      signInRequired: queryAllDeep(PASSWORD_SELECTOR).some(isVisible),
      captcha: this.hasCaptcha(),
    };
  }

  clickNext(buttonId: string): void {
    const element = findByFieldId(buttonId);
    if (!element || !isVisible(element) || this.isDisabled(element))
      throw new AppError(ErrorCode.NotFound, 'The Next button is no longer on the page');
    const kind = this.classifier.classify(buttonLabel(element));
    if (kind !== StepButtonKind.Next) {
      this.logger.warn('Refused to press a button that is not Next', { kind });
      throw new AppError(ErrorCode.Validation, 'Restrack only presses Next. You press Submit.');
    }
    this.logger.info('Pressing Next for an apply run');
    element.click();
  }

  private buttons(): FoundButton[] {
    return queryAllDeep<HTMLElement>(BUTTON_SELECTOR)
      .filter((element) => isVisible(element) && !this.isDisabled(element))
      .map((element) => {
        const label = buttonLabel(element);
        return { element, label, kind: this.classifier.classify(label) };
      });
  }

  /** Prefers a Next button in the same form or dialog as the fields, over page-level ones. */
  private nextButton(buttons: readonly FoundButton[]): StepButton | undefined {
    const candidates = buttons.filter((button) => button.kind === StepButtonKind.Next);
    const fields = this.scanner.scan().map(({ element }) => element);
    const withFields = candidates.find((button) => {
      const container = button.element.closest(FORM_CONTAINER_SELECTOR);
      return container !== null && fields.some((field) => container.contains(field));
    });
    const chosen = withFields ?? candidates[0];
    return chosen ? { buttonId: ensureFieldId(chosen.element), label: chosen.label } : undefined;
  }

  private hasCaptcha(): boolean {
    return queryAllDeep<HTMLIFrameElement>('iframe').some(
      (frame) =>
        CAPTCHA_FRAME_PATTERN.test(frame.src) &&
        !INVISIBLE_CAPTCHA_PATTERN.test(frame.src) &&
        isVisible(frame),
    );
  }

  private isDisabled(element: HTMLElement): boolean {
    return (
      (element as HTMLButtonElement).disabled === true || element.getAttribute('aria-disabled') === 'true'
    );
  }
}
