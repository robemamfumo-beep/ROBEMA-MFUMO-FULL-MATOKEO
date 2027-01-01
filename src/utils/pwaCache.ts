const ASSET_CACHE_TOKENS = [
  'pwa-192x192',
  'pwa-512x512',
  'pwa-maskable',
  'apple-touch-icon',
  'favicon.ico',
  'icon.svg',
  'manifest.webmanifest',
  'manifest.json',
  '/api/branding',
];

let swRegistration: ServiceWorkerRegistration | null = null;

export function setSwRegistration(registration: ServiceWorkerRegistration | null): void {
  swRegistration = registration;
}

/**
 * Purges cached icon/manifest/branding responses and forces the active
 * service worker to check for updated assets immediately.
 */
export async function refreshPWACaches(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    if ('caches' in window) {
      const cacheNames = await window.caches.keys();
      await Promise.all(
        cacheNames.map(async (cacheName) => {
          const cache = await window.caches.open(cacheName);
          const requests = await cache.keys();
          await Promise.all(
            requests.map((req) => {
              const url = req.url;
              if (ASSET_CACHE_TOKENS.some((token) => url.includes(token))) {
                return cache.delete(req);
              }
              return Promise.resolve(false);
            })
          );
        })
      );
    }
  } catch {
    // Ignore cache API restrictions in private browsing / unsupported contexts
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = swRegistration || (await navigator.serviceWorker.getRegistration());
      if (reg) {
        swRegistration = reg;
        await reg.update();
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }
    }
  } catch {
    // Ignore transient SW update errors
  }
}

/**
 * In development mode, unregisters any stale dev service workers and deletes
 * precache entries so Vite previews never serve cached/broken frames or loop-reload.
 */
export async function cleanupDevServiceWorkers(): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister().catch(() => false)));
    }
  } catch {
    // Ignore restricted environments
  }

  try {
    if ('caches' in window) {
      const cacheNames = await window.caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => /workbox|precache/i.test(name))
          .map((name) => window.caches.delete(name).catch(() => false))
      );
    }
  } catch {
    // Ignore cache API restrictions
  }
}

const RELOADED_VERSION_KEY = 'robema_reloaded_build_ver';
let watcherStarted = false;

/**
 * In production builds, actively checks for new deployments on focus,
 * visibility change, reconnect, and every 45s so users receive updates
 * immediately instead of staying stuck on an old cached version.
 */
export function startAppUpdateWatcher(): void {
  if (typeof window === 'undefined' || watcherStarted) return;
  watcherStarted = true;

  let currentVersion: string | null = null;
  let reloading = false;
  let checkInFlight = false;

  const triggerSafeReload = async (nextVersion: string) => {
    if (reloading) return;
    try {
      if (window.sessionStorage.getItem(RELOADED_VERSION_KEY) === nextVersion) {
        return;
      }
      window.sessionStorage.setItem(RELOADED_VERSION_KEY, nextVersion);
    } catch {
      // Ignore storage errors
    }
    reloading = true;
    await refreshPWACaches();
    window.location.reload();
  };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading || !currentVersion) return;
      void triggerSafeReload(`sw-${currentVersion}`);
    });
  }

  const checkForUpdates = async () => {
    if (checkInFlight || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    checkInFlight = true;
    try {
      const reg = swRegistration || (await navigator.serviceWorker?.getRegistration?.().catch(() => null));
      if (reg) {
        swRegistration = reg;
        await reg.update().catch(() => undefined);
        if (reg.waiting) {
          reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        }
      }

      const res = await fetch(`/api/version?t=${Date.now()}`, {
        cache: 'no-store',
        headers: { 'Cache-Control': 'no-cache' },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { version?: string; mode?: string };
      if (!data.version || data.mode !== 'production' || data.version === 'unknown') return;

      if (currentVersion === null) {
        currentVersion = data.version;
        try {
          window.sessionStorage.removeItem(RELOADED_VERSION_KEY);
        } catch {
          // ignore
        }
        return;
      }

      if (data.version !== currentVersion) {
        if (reg) {
          await reg.update().catch(() => undefined);
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            return;
          }
        }
        await triggerSafeReload(data.version);
      }
    } catch {
      // Ignore transient network errors
    } finally {
      checkInFlight = false;
    }
  };

  void checkForUpdates();

  window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkForUpdates();
    }
  }, 45_000);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdates();
    }
  });
  window.addEventListener('focus', () => {
    void checkForUpdates();
  });
  window.addEventListener('online', () => {
    void checkForUpdates();
  });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      void checkForUpdates();
    }
  });
}
