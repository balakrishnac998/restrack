import { CONTENT_LOADED_FLAG } from '@/shared/constants/app';
import { createConsoleLogger } from '@/shared/logging/logger';
import type { ContentContracts } from '@/shared/messaging/contracts';
import { MessageRouter } from '@/shared/messaging/router';
import { JobPageExtractor } from './extractor/JobPageExtractor';
import { FieldFiller } from './filler/FieldFiller';
import { FillHistory } from './filler/FillHistory';
import { FieldMarker } from './marker/FieldMarker';
import { ContextFieldTracker } from './menu/ContextFieldTracker';
import { createFieldHandlers } from './handlers/handlers';
import { StepNavigator } from './navigation/StepNavigator';
import { Overlay } from './overlay/Overlay';
import { BackgroundLink } from './runtime/BackgroundLink';
import { ExtensionLifetime } from './runtime/ExtensionLifetime';
import { FieldScanner } from './scanner/FieldScanner';
import { FormStepWatcher } from './steps/FormStepWatcher';
import { SubmissionWatcher } from './submission/SubmissionWatcher';
import { FieldEditWatcher } from './sync/FieldEditWatcher';

const globalScope = globalThis as Record<string, unknown>;

const bootstrap = (lifetime: ExtensionLifetime): void => {
  const logger = createConsoleLogger('content');
  const background = new BackgroundLink(lifetime);
  const scanner = new FieldScanner(createFieldHandlers());
  const filler = new FieldFiller(scanner, new FillHistory(), logger);
  const marker = new FieldMarker(scanner);
  const contextField = new ContextFieldTracker(scanner);
  const extractor = new JobPageExtractor();
  const isTopFrame = window.top === window;
  const overlay = new Overlay(background);
  const submissions = new SubmissionWatcher(scanner, background, logger);
  const steps = new FormStepWatcher(scanner, background, logger);
  const edits = new FieldEditWatcher(scanner, background, logger);
  const stepNavigator = new StepNavigator(scanner, logger);

  const router = new MessageRouter<ContentContracts>(logger);
  router.registerAll({
    'content/scan': () => scanner.scan().map(({ descriptor }) => descriptor),
    'content/fill': ({ batchId, instructions }) => filler.fillAll(batchId, instructions),
    'content/undo': ({ batchId }) => filler.undo(batchId),
    'content/mark': (marks) => marker.apply(marks),
    'content/reveal': ({ fieldId }) => marker.reveal(fieldId),
    'content/context-field': () => {
      const fieldId = contextField.fieldId();
      return fieldId ? { fieldId } : {};
    },
    'content/snapshot-job': () => extractor.snapshot(),
    'content/toast': ({ text }) => (isTopFrame ? overlay.toast(text) : undefined),
    'content/step-state': () => stepNavigator.state(),
    'content/click-next': ({ buttonId }) => stepNavigator.clickNext(buttonId),
  });
  router.listen();

  submissions.start();
  steps.start();
  edits.start();
  contextField.start();
  lifetime.onEnd(() => {
    submissions.stop();
    steps.stop();
    edits.stop();
    contextField.stop();
    marker.clear();
    overlay.unmount();
    logger.debug('Extension reloaded or removed; this copy has stopped');
  });
  if (isTopFrame) {
    overlay.mount();
    background
      .send('page/loaded')
      .catch((error: unknown) => logger.debug('Page check skipped', { error: String(error) }));
  }
  logger.debug('Content script ready', { url: location.href, isTopFrame });
};

type LivenessCheck = () => boolean;

/**
 * Called by the CRXJS loader on every injection. Module top-level code runs only once per page, so a
 * re-injection after an extension reload would otherwise reuse the cached module and never start.
 * The flag is a liveness check, not a boolean: the old script stays in the page with a dead runtime
 * (its `runtime.id` turns undefined), and the new one must take over rather than defer to it.
 */
export const onExecute = (): void => {
  const previous = globalScope[CONTENT_LOADED_FLAG] as LivenessCheck | undefined;
  if (typeof previous === 'function' && previous()) return;
  const lifetime = new ExtensionLifetime();
  const isAlive: LivenessCheck = () => lifetime.isAlive();
  globalScope[CONTENT_LOADED_FLAG] = isAlive;
  bootstrap(lifetime);
};
