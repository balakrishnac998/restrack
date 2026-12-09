import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../styles.css';
import { AppRoute } from '@/shared/constants/app';
import { AiAvailabilityProvider } from '../components/ai';
import { navigate } from '../lib/navigation';
import { App } from './App';

const openSettings = (): void => navigate(AppRoute.Settings);

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <AiAvailabilityProvider openSettings={openSettings}>
        <App />
      </AiAvailabilityProvider>
    </StrictMode>,
  );
}
