import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import { AppRoute } from '@/shared/constants/app';
import { AiAvailabilityProvider } from '../components/ai';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { navigate } from '../lib/navigation';
import { App } from './App';

const openSettings = (): void => navigate(AppRoute.Settings);

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <ErrorBoundary>
        <AiAvailabilityProvider openSettings={openSettings}>
          <App />
        </AiAvailabilityProvider>
      </ErrorBoundary>
    </StrictMode>,
  );
}
