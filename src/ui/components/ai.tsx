import { createContext, useContext, useMemo, type ComponentProps, type ReactNode } from 'react';
import { DataTopic } from '@/shared/messaging/contracts';
import { useBackground } from '../lib/hooks';
import { Button } from './primitives';

export const AI_UNAVAILABLE_HINT = 'Needs an AI provider key. Add one in Settings → Providers.';

interface AiAvailability {
  /** Undefined while loading; treated as available so AI buttons don't flicker disabled on open. */
  readonly active: boolean | undefined;
  readonly openSettings: () => void;
}

const AiAvailabilityContext = createContext<AiAvailability>({
  active: undefined,
  openSettings: () => undefined,
});

/** Each entry point passes how it opens Settings: a new tab from the side panel, a route change in the app. */
export const AiAvailabilityProvider = ({
  openSettings,
  children,
}: {
  openSettings: () => void;
  children: ReactNode;
}) => {
  const { data: active } = useBackground('providers/has-active', [DataTopic.Providers, DataTopic.Settings]);
  const value = useMemo(() => ({ active, openSettings }), [active, openSettings]);
  return <AiAvailabilityContext.Provider value={value}>{children}</AiAvailabilityContext.Provider>;
};

export const useAiAvailable = (): boolean => useContext(AiAvailabilityContext).active !== false;

/** A button for an action that calls the AI provider. Disabled, with the reason as a tooltip, when there is none. */
export const AiButton = ({ disabled, title, ...rest }: ComponentProps<typeof Button>) => {
  const available = useAiAvailable();
  return (
    <Button {...rest} disabled={disabled || !available} title={available ? title : AI_UNAVAILABLE_HINT} />
  );
};

/** One quiet line saying a feature is off until a provider key is added. Renders nothing when AI is available. */
export const AiOffNote = ({ children }: { children: ReactNode }) => {
  const { active, openSettings } = useContext(AiAvailabilityContext);
  if (active !== false) return null;
  return (
    <p className="text-xs text-slate-500">
      {children}{' '}
      <a
        className="underline"
        href="#"
        onClick={(event) => {
          event.preventDefault();
          openSettings();
        }}
      >
        Add a provider key
      </a>{' '}
      to turn it on.
    </p>
  );
};
