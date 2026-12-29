import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { detectPlatform, PlatformInfo } from '../utils/platform';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type InstallMode = 'native' | 'ios-sheet' | 'unsupported-hint';
export type InstallIconType = 'phone' | 'monitor' | 'share';

export interface InstallInstructions {
  mode: InstallMode;
  buttonLabel: string;
  iconType: InstallIconType;
  hint: string;
  sectionTitle: string;
}

export interface UsePWAInstallOptions {
  onInstalled?: (message: string) => void;
}

export interface UsePWAInstallResult {
  canInstall: boolean;
  isInstalled: boolean;
  inIframe: boolean;
  autoOpenInstall: boolean;
  clearAutoOpenInstall: () => void;
  platform: PlatformInfo;
  install: () => Promise<'accepted' | 'dismissed' | 'unavailable'>;
  instructions: InstallInstructions;
}

export const PWA_INSTALLED_TOAST_MESSAGE = 'ROBEMA MFUMO imewekwa kikamilifu.';

const BANNER_SUPPRESS_MS = 7 * 24 * 60 * 60 * 1000;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let globalIsInstalled = false;
let globalAutoOpenInstall = false;
let inMemoryBannerDismissedAt = 0;
const stateListeners = new Set<() => void>();
const appInstalledCallbacks = new Set<() => void>();

function checkIsStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function checkInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

function notifyStateListeners(): void {
  stateListeners.forEach((cb) => cb());
}

function isBannerSuppressed(): boolean {
  if (!inMemoryBannerDismissedAt) return false;
  return Date.now() - inMemoryBannerDismissedAt < BANNER_SUPPRESS_MS;
}

function consumeInstallQueryParam(): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get('install') === '1') {
      globalAutoOpenInstall = true;
      url.searchParams.delete('install');
      const cleaned = `${url.pathname}${url.search}${url.hash}` || '/';
      window.history.replaceState(window.history.state, '', cleaned);
    }
  } catch {
    // Ignore malformed URLs
  }
}

function buildInstallInstructions(
  platform: PlatformInfo,
  canInstall: boolean
): InstallInstructions {
  const isMobileOrTablet =
    platform.deviceType === 'mobile' || platform.deviceType === 'tablet';

  if (canInstall) {
    return {
      mode: 'native',
      buttonLabel: isMobileOrTablet ? 'Install App kwenye Simu' : 'Install App kwenye Kompyuta',
      iconType: isMobileOrTablet ? 'phone' : 'monitor',
      hint: '',
      sectionTitle: 'Download App',
    };
  }

  if (platform.os === 'ios') {
    return {
      mode: 'ios-sheet',
      buttonLabel: 'Weka kwenye Simu',
      iconType: 'phone',
      hint: "Bonyeza Share, kisha chagua 'Add to Home Screen'.",
      sectionTitle: 'Download App',
    };
  }

  if (isMobileOrTablet) {
    const hint =
      platform.os === 'android' && platform.browser === 'firefox'
        ? "Fungua kwenye Chrome kwa 1-tap Install, au bofya menyu ya Firefox (⋮) → 'Install' / 'Add app to Home screen'."
        : "Fungua menyu ya kivinjari (⋮), kisha chagua 'Install app' au 'Add to Home screen'.";
    return {
      mode: 'unsupported-hint',
      buttonLabel: 'Install App (Simu)',
      iconType: 'phone',
      hint,
      sectionTitle: 'Download App',
    };
  }

  return {
    mode: 'unsupported-hint',
    buttonLabel: 'Install App (Kompyuta)',
    iconType: 'monitor',
    hint: "Bofya aikoni ya Install (⊕) kwenye upau wa anwani juu, au menyu (⋮) → 'Install ROBEMA MFUMO'.",
    sectionTitle: 'Download App',
  };
}

/**
 * Attach global beforeinstallprompt / appinstalled listeners once at app startup
 * so the browser's install prompt event is captured reliably before React mounts.
 */
export function initPWAInstallCapture(): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as { __robemaPwaBound?: boolean };
  if (w.__robemaPwaBound) return;
  w.__robemaPwaBound = true;

  globalIsInstalled = checkIsStandalone();
  consumeInstallQueryParam();

  window.addEventListener('beforeinstallprompt', (event: Event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notifyStateListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    globalIsInstalled = true;
    globalAutoOpenInstall = false;
    notifyStateListeners();
    appInstalledCallbacks.forEach((cb) => cb());
  });
}

export function usePWAInstall(options?: UsePWAInstallOptions): UsePWAInstallResult {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(
    () => deferredPrompt
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(
    () => globalIsInstalled || checkIsStandalone()
  );
  const [autoOpenInstall, setAutoOpenInstall] = useState<boolean>(
    () => globalAutoOpenInstall
  );
  const inIframe = useMemo<boolean>(() => checkInIframe(), []);
  const platform = useMemo<PlatformInfo>(() => detectPlatform(), []);

  const onInstalledRef = useRef(options?.onInstalled);
  onInstalledRef.current = options?.onInstalled;

  useEffect(() => {
    initPWAInstallCapture();

    const syncState = () => {
      setPromptEvent(deferredPrompt);
      setIsInstalled(globalIsInstalled || checkIsStandalone());
      setAutoOpenInstall(globalAutoOpenInstall);
    };

    syncState();
    stateListeners.add(syncState);

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const onDisplayModeChange = () => {
      if (checkIsStandalone()) {
        globalIsInstalled = true;
        deferredPrompt = null;
        globalAutoOpenInstall = false;
      }
      syncState();
    };
    mediaQuery.addEventListener?.('change', onDisplayModeChange);

    const handleInstalledEvent = () => {
      onInstalledRef.current?.(PWA_INSTALLED_TOAST_MESSAGE);
    };
    appInstalledCallbacks.add(handleInstalledEvent);

    return () => {
      stateListeners.delete(syncState);
      mediaQuery.removeEventListener?.('change', onDisplayModeChange);
      appInstalledCallbacks.delete(handleInstalledEvent);
    };
  }, []);

  const clearAutoOpenInstall = useCallback(() => {
    globalAutoOpenInstall = false;
    setAutoOpenInstall(false);
    notifyStateListeners();
  }, []);

  const install = useCallback(async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const activePrompt = deferredPrompt || promptEvent;
    if (!activePrompt) return 'unavailable';

    try {
      await activePrompt.prompt();
      const { outcome } = await activePrompt.userChoice;
      deferredPrompt = null;
      setPromptEvent(null);
      if (outcome === 'accepted') {
        globalIsInstalled = true;
        globalAutoOpenInstall = false;
        setIsInstalled(true);
        setAutoOpenInstall(false);
      }
      notifyStateListeners();
      return outcome;
    } catch {
      deferredPrompt = null;
      setPromptEvent(null);
      notifyStateListeners();
      return 'unavailable';
    }
  }, [promptEvent]);

  const canInstall = Boolean(promptEvent) && !isInstalled;

  const instructions = useMemo(
    () => buildInstallInstructions(platform, canInstall),
    [platform, canInstall]
  );

  return {
    canInstall,
    isInstalled,
    inIframe,
    autoOpenInstall,
    clearAutoOpenInstall,
    platform,
    install,
    instructions,
  };
}

export function usePWAInstallBanner(): {
  visible: boolean;
  dismiss: () => void;
} {
  const { isInstalled } = usePWAInstall();
  const [dismissed, setDismissed] = useState<boolean>(() => isBannerSuppressed());

  const dismiss = useCallback(() => {
    setDismissed(true);
    inMemoryBannerDismissedAt = Date.now();
  }, []);

  return {
    visible: !isInstalled && !dismissed,
    dismiss,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return isOnline;
}
