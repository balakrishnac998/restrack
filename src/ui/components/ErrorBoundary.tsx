import { Component, type ErrorInfo, type ReactNode } from 'react';
import { createConsoleLogger } from '@/shared/logging/logger';
import { Banner, Button, Tone } from './primitives';

const logger = createConsoleLogger('ui');

interface State {
  readonly message?: string;
}

/** Shows what broke and a reload button instead of leaving the page blank after a render error. */
export class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  override state: State = {};

  static getDerivedStateFromError(error: unknown): State {
    return { message: error instanceof Error ? error.message : String(error) };
  }

  override componentDidCatch(error: unknown, info: ErrorInfo): void {
    logger.error('Page crashed while rendering', error, { componentStack: info.componentStack ?? '' });
  }

  override render(): ReactNode {
    if (this.state.message === undefined) return this.props.children;
    return (
      <div className="flex flex-col gap-3 p-4">
        <Banner tone={Tone.Danger}>
          Restrack hit an error and couldn’t show this page: {this.state.message}
        </Banner>
        <div>
          <Button onClick={() => location.reload()}>Reload</Button>
        </div>
      </div>
    );
  }
}
