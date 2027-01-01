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
  const CSS_RECOVERY_KEY = 'robema_css_recovery_done';

  const recoverBrokenStylesheet = async () => {
    try {
      if (window.sessionStorage.getItem(CSS_RECOVERY_KEY) === '1') return;
      window.sessionStorage.setItem(CSS_RECOVERY_KEY, '1');
    } catch {
      return;
    }
    try {
      if ('caches' in window) {
        const names = await window.caches.keys();
        await Promise.all(
          names
            .filter((n) => /workbox|precache/i.test(n))
            .map((n) => window.caches.delete(n).catch(() => false))
        );
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister().catch(() => false)));
      }
    } catch {
      // Proceed to reload even if cache/SW cleanup is restricted
    }
    window.location.reload();
  };

  window.addEventListener(
    'error',
    (event) => {
      const target = event.target as HTMLLinkElement | null;
      if (
        target &&
        target.tagName === 'LINK' &&
        target.rel === 'stylesheet' &&
        target.href &&
        target.href.includes('/assets/')
      ) {
        void recoverBrokenStylesheet();
      }
    },
    true
  );

  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    void recoverBrokenStylesheet();
  });

  window.addEventListener('load', () => {
    const appCssLinks = Array.from(
      document.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"][href*="/assets/"]')
    );
    if (appCssLinks.length === 0) return;
    const anyLoaded = appCssLinks.some((link) => {
      try {
        return Boolean(link.sheet);
      } catch {
        return true;
      }
    });
    if (anyLoaded) {
      try {
        window.sessionStorage.removeItem(CSS_RECOVERY_KEY);
      } catch {
        // ignore
      }
    } else {
      void recoverBrokenStylesheet();
    }
  });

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
