import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { initPWAInstallCapture } from './hooks/usePWAInstall.ts';
import {
  cleanupDevServiceWorkers,
  refreshPWACaches,
  setSwRegistration,
  startAppUpdateWatcher,
} from './utils/pwaCache.ts';
import './index.css';

export { refreshPWACaches };

initPWAInstallCapture();

if (import.meta.env.PROD) {
  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (registration) {
        setSwRegistration(registration);
      }
    },
  });
  startAppUpdateWatcher();
} else {
  void cleanupDevServiceWorkers();
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
