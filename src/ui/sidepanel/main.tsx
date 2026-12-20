import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import { AppRoute } from '@/shared/constants/app';
import { AiAvailabilityProvider } from '../components/ai';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { openAppPage } from '../lib/navigation';
import { SidePanelApp } from './SidePanelApp';

const openSettings = (): void => openAppPage(AppRoute.Settings);

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <AiAvailabilityProvider openSettings={openSettings}>
          <SidePanelApp />
        </AiAvailabilityProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}
