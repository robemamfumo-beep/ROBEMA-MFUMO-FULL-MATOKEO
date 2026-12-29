import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Laptop,
  MessageCircle,
  Monitor,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import {
  InstallIconType,
  usePWAInstall,
  usePWAInstallBanner,
} from '../hooks/usePWAInstall';

interface ShareInstallProps {
  lang: Lang;
  systemName?: string;
  schoolName?: string;
  systemLogo?: string;
  logoHash?: string;
  embedded?: boolean;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
}

function resolveAppDisplayName(systemName?: string): string {
  const cleaned = (systemName || '').replace(/\s+/g, ' ').trim().slice(0, 40);
  return cleaned || 'ROBEMA MFUMO';
}

function resolveAppIconSrc(systemLogo?: string, logoHash?: string): string {
  if (systemLogo) return systemLogo;
  if (logoHash) return `/api/pwa-icon/192.png?v=${encodeURIComponent(logoHash)}`;
  return '/pwa-192x192.png';
}

function buildShareUrl(): string {
  if (typeof window === 'undefined') return '';
  return window.location.origin;
}

function buildInstallLaunchUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const url = new URL(window.location.href);
    url.searchParams.set('install', '1');
    return url.toString();
  } catch {
    return window.location.origin;
  }
}

function buildAndroidChromeIntentHref(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const url = new URL(window.location.href);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!url.host) return null;
    url.searchParams.set('install', '1');
    const fallbackUrl = url.toString();
    const scheme = url.protocol.replace(':', '');
    const hostAndPath = `${url.host}${url.pathname}${url.search}${url.hash}`;
    return `intent://${hostAndPath}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(
      fallbackUrl
    )};end`;
  } catch {
    return null;
  }
}

function buildWhatsAppHref(
  lang: Lang,
  url: string,
  schoolName?: string,
  systemName?: string
): string {
  const t = TRANSLATIONS[lang];
  const appName = resolveAppDisplayName(systemName);
  const header = schoolName?.trim()
    ? `*${appName} — ${schoolName.trim()}*`
    : `*${appName}*`;
  const body = `${header}\n\n${t.pwa.whatsappTextPrefix}\n${url}\n\n${t.pwa.whatsappTextSuffix}`;
  return `https://wa.me/?text=${encodeURIComponent(body)}`;
}

const PlatformInstallIcon: React.FC<{
  type: InstallIconType;
  className?: string;
}> = ({ type, className = 'h-4 w-4 shrink-0' }) => {
  if (type === 'monitor') {
    return <Monitor className={className} aria-hidden="true" />;
  }
  if (type === 'share') {
    return <Share className={className} aria-hidden="true" />;
  }
  return <Smartphone className={className} aria-hidden="true" />;
};

export const IOSInstallBottomSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  lang?: Lang;
}> = ({ open, onClose, lang = 'sw' }) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="no-print fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-[2px] p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'en' ? 'Install on iPhone / iPad' : 'Weka kwenye Simu (iPhone)'}
      onClick={onClose}
    >
      <div
        className="robema-sheet-enter w-full max-w-md rounded-2xl border border-teal-400/35 bg-[#0B2420] text-[#ECFDF5] shadow-[0_-12px_40px_rgba(0,0,0,0.65)] p-4 sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              aria-hidden="true"
              className="h-11 w-11 rounded-xl border border-sky-400/40 bg-sky-500/15 flex items-center justify-center shrink-0"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                className="h-6 w-6 text-sky-300"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M12 3v12" />
                <path d="m7 8 5-5 5 5" />
                <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
              </svg>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                {lang === 'en' ? 'Install on iPhone / iPad' : 'Weka kwenye Simu (iPhone)'}
              </p>
              <p className="mt-1 text-sm font-medium text-white leading-snug">
                {lang === 'en'
                  ? "Tap Share (↑) at the bottom/top of Safari, then select 'Add to Home Screen'."
                  : "Bonyeza Share (↑), kisha chagua 'Add to Home Screen'."}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'en' ? 'Close' : 'Funga'}
            className="h-8 w-8 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 inline-flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8972B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

export const QuickInstallModal: React.FC<{
  open: boolean;
  onClose: () => void;
  lang?: Lang;
  systemName?: string;
  systemLogo?: string;
  logoHash?: string;
}> = ({ open, onClose, lang = 'sw', systemName, systemLogo, logoHash }) => {
  const appName = resolveAppDisplayName(systemName);
  const { canInstall, inIframe, platform, install } = usePWAInstall();
  const isMobileDefault = platform.deviceType === 'mobile' || platform.deviceType === 'tablet';
  const [tab, setTab] = useState<'phone' | 'computer'>(() =>
    isMobileDefault ? 'phone' : 'computer'
  );
  const [copied, setCopied] = useState(false);
  const [installNotice, setInstallNotice] = useState<string | null>(null);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTab(isMobileDefault ? 'phone' : 'computer');
    setInstallNotice(null);
    setInstalling(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, isMobileDefault]);

  if (!open || typeof document === 'undefined') return null;

  const appUrl = buildShareUrl();
  const launchUrl = buildInstallLaunchUrl();
  const chromeIntentHref =
    platform.os === 'android' ? buildAndroidChromeIntentHref() : null;
  const isAndroidNonChrome =
    platform.os === 'android' && platform.browser !== 'chrome' && !canInstall && !inIframe;
  const iconSrc = resolveAppIconSrc(systemLogo, logoHash);

  const handleNativeInstall = async () => {
    if (installing) return;
    setInstallNotice(null);
    setInstalling(true);
    try {
      const outcome = await install();
      if (outcome === 'accepted') {
        onClose();
        return;
      }
      if (outcome === 'dismissed') {
        setInstallNotice(
          lang === 'en'
            ? 'Install cancelled. Tap the button again anytime to install.'
            : 'Umesitisha ku-install. Gusa tena kitufe hapo juu muda wowote ili kuweka app.'
        );
      } else {
        setInstallNotice(
          lang === 'en'
            ? 'Use the browser menu (⋮) → "Install app" or "Add to Home screen" below.'
            : 'Tumia menyu ya kivinjari (⋮) → "Install app" au "Add to Home screen" hapa chini.'
        );
      }
    } finally {
      setInstalling(false);
    }
  };

  const handlePhoneButtonTap = () => {
    setTab('phone');
    setInstallNotice(null);
    if (canInstall) {
      void handleNativeInstall();
      return;
    }
    if (platform.os === 'ios') {
      setInstallNotice(
        platform.browser === 'safari'
          ? lang === 'en'
            ? "On iPhone, tap Safari's Share (↑) button below → 'Add to Home Screen'."
            : "Kwenye iPhone, bofya kitufe cha Share (↑) cha Safari → 'Add to Home Screen'."
          : lang === 'en'
            ? 'On iPhone/iPad, copy the link below and open it in Safari to add the app icon.'
            : 'Kwenye iPhone/iPad, nakili link hapa chini kisha uifungue kwenye Safari ili kuweka app.'
      );
    } else if (platform.os === 'android' && platform.browser === 'chrome' && !inIframe) {
      setInstallNotice(
        lang === 'en'
          ? 'If the popup does not appear automatically, tap Chrome menu (⋮) at top-right → "Install app" / "Add to Home screen".'
          : 'Kama kidirisha hakijatokea chenyewe, bofya menyu ya Chrome (⋮) juu kulia → "Install app" au "Add to Home screen".'
      );
    }
  };

  const handleComputerButtonTap = () => {
    setTab('computer');
    setInstallNotice(null);
    if (canInstall && !isMobileDefault) {
      void handleNativeInstall();
    }
  };

  const handleCopy = async () => {
    if (!appUrl) return;
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const phoneTabButtonClass = `inline-flex items-center justify-center gap-2 rounded-lg py-2.5 px-3 text-xs font-bold transition-all cursor-pointer ${
    tab === 'phone'
      ? 'bg-[#059669] text-white shadow-sm ring-1 ring-emerald-300/40'
      : 'text-emerald-200/75 hover:text-white'
  }`;

  return createPortal(
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={
        lang === 'en'
          ? `Install ${appName} on Phone or Computer`
          : `Pakua / Install ${appName} (Simu & Kompyuta)`
      }
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[92vh] overflow-y-auto rounded-2xl border border-teal-400/35 bg-[#071D19] text-[#ECFDF5] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#0A2621] px-4 sm:px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src={iconSrc}
              alt={appName}
              className="h-11 w-11 rounded-xl border border-teal-400/35 bg-[#061816] object-contain shrink-0"
            />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">
                {lang === 'en'
                  ? `Install ${appName} App`
                  : `Pakua / Install ${appName}`}
              </h2>
              <p className="text-[11px] sm:text-xs text-emerald-200/80 truncate">
                {lang === 'en'
                  ? 'Fast app icon on Phone & Computer (Windows / Mac / Android / iPhone)'
                  : 'Weka app moja kwa moja kwenye Simu na Kompyuta yako'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'en' ? 'Close' : 'Funga'}
            className="h-8 w-8 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 inline-flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4">
          {/* Device Tabs / Quick Trigger: Phone vs Computer */}
          <div
            role="tablist"
            aria-label={lang === 'en' ? 'Choose device' : 'Chagua kifaa'}
            className="grid grid-cols-2 gap-2 rounded-xl border border-white/10 bg-[#041310] p-1"
          >
            {inIframe && isMobileDefault && launchUrl ? (
              <a
                href={launchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={phoneTabButtonClass}
              >
                <Smartphone className="h-4 w-4" aria-hidden="true" />
                <span>{lang === 'en' ? 'Phone (Tap to Install)' : 'Simu (Gusa Ku-install)'}</span>
              </a>
            ) : isAndroidNonChrome && tab === 'phone' && chromeIntentHref ? (
              <a
                href={chromeIntentHref}
                className={phoneTabButtonClass}
              >
                <Smartphone className="h-4 w-4" aria-hidden="true" />
                <span>
                  {lang === 'en' ? 'Simu (Install via Chrome)' : 'Simu (Gusa Ku-install)'}
                </span>
              </a>
            ) : (
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'phone'}
                onClick={handlePhoneButtonTap}
                className={phoneTabButtonClass}
              >
                <Smartphone className="h-4 w-4" aria-hidden="true" />
                <span>
                  {canInstall && isMobileDefault
                    ? lang === 'en'
                      ? 'Phone (Tap to Install)'
                      : 'Simu (Gusa Ku-install)'
                    : lang === 'en'
                      ? 'Phone (Android / iPhone)'
                      : 'Simu (Android & iPhone)'}
                </span>
              </button>
            )}

            <button
              type="button"
              role="tab"
              aria-selected={tab === 'computer'}
              onClick={handleComputerButtonTap}
              className={`inline-flex items-center justify-center gap-2 rounded-lg py-2.5 px-3 text-xs font-bold transition-all cursor-pointer ${
                tab === 'computer'
                  ? 'bg-[#059669] text-white shadow-sm ring-1 ring-emerald-300/40'
                  : 'text-emerald-200/75 hover:text-white'
              }`}
            >
              <Laptop className="h-4 w-4" aria-hidden="true" />
              <span>{lang === 'en' ? 'Computer (PC / Mac)' : 'Kompyuta (Windows / Mac)'}</span>
            </button>
          </div>

          {/* 1-Tap Native Install CTA when browser install prompt is ready */}
          {canInstall && (
            <button
              type="button"
              disabled={installing}
              onClick={handleNativeInstall}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-110 active:scale-[0.99] disabled:opacity-70 px-4 py-3 text-sm font-bold text-white shadow-[0_6px_22px_rgba(16,185,129,0.4)] transition-all cursor-pointer"
            >
              <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {installing
                  ? lang === 'en'
                    ? 'Opening Installer...'
                    : 'Inafungua Kidirisha cha Install...'
                  : lang === 'en'
                    ? 'Install App Now (One Tap)'
                    : 'Install App Sasa (Gusa Hapa)'}
              </span>
            </button>
          )}

          {/* Direct full-window open if viewed inside AI Studio iframe */}
          {inIframe && launchUrl && (
            <div className="rounded-xl border border-sky-400/35 bg-sky-950/45 p-3 space-y-2">
              <p className="text-xs text-sky-100 leading-relaxed">
                {lang === 'en'
                  ? 'You are viewing inside the preview frame. Open in a full browser tab to trigger one-click install on your phone or computer:'
                  : 'Unatazama ndani ya dirisha la hakiki (preview). Fungua kwenye kivinjari kamili ili uweze ku-install kwa kubofya mara moja:'}
              </p>
              <a
                href={launchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0284C7] hover:bg-[#0369A1] px-3.5 py-2.5 text-xs font-bold text-white transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? 'Open Full Browser & Install'
                    : 'Fungua Dirisha Kamili (Install)'}
                </span>
              </a>
            </div>
          )}

          {/* Direct 1-tap Chrome switch on Android Firefox / non-Chrome browsers */}
          {tab === 'phone' && isAndroidNonChrome && chromeIntentHref && (
            <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/45 p-3.5 space-y-2.5">
              <div className="space-y-1">
                <p className="text-xs font-bold text-emerald-300">
                  {platform.browser === 'firefox'
                    ? lang === 'en'
                      ? 'Firefox on Android detected'
                      : 'Unatumia Firefox kwenye Simu'
                    : lang === 'en'
                      ? 'One-Tap Install via Chrome'
                      : 'Install Haraka Kwenye Simu'}
                </p>
                <p className="text-[11px] text-emerald-100/90 leading-relaxed">
                  {lang === 'en'
                    ? 'Firefox blocks automatic 1-tap install prompts. Tap below to open directly in Google Chrome for instant install, or use Firefox menu (⋮) → "Install" / "Add app to Home screen".'
                    : 'Kivinjari cha Firefox hakiruhusu app ku-install yenyewe kwa mguso mmoja. Gusa kitufe hiki kufungua kwenye Google Chrome ili i-install haraka, AU tumia menyu ya Firefox (⋮) → "Install" / "Add app to Home screen".'}
                </p>
              </div>
              <a
                href={chromeIntentHref}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#10B981] to-[#059669] hover:brightness-110 px-4 py-2.5 text-xs font-bold text-white shadow-[0_4px_18px_rgba(16,185,129,0.35)] transition-all"
              >
                <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  {lang === 'en'
                    ? 'Open in Chrome & Install (1-Tap)'
                    : 'Fungua kwa Chrome & Install (Gusa Hapa)'}
                </span>
              </a>
            </div>
          )}

          {installNotice && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-950/40 px-3 py-2 text-xs text-amber-100 leading-relaxed">
              {installNotice}
            </div>
          )}

          {tab === 'phone' ? (
            <div className="space-y-2.5 text-xs text-emerald-50/90">
              {platform.os === 'android' && platform.browser === 'firefox' && (
                <div className="rounded-xl border border-emerald-400/25 bg-white/[0.04] p-3 space-y-1">
                  <p className="font-bold text-emerald-300">
                    Android (Firefox — Menyu ya Simu)
                  </p>
                  <p className="leading-relaxed">
                    {lang === 'en'
                      ? '1. Tap the Firefox menu (⋮) → 2. Select "Install" or "Add app to Home screen" → 3. Confirm Install.'
                      : '1. Bofya menyu ya Firefox (⋮) kulia → 2. Chagua "Install" au "Add app to Home screen" → 3. Thibitisha.'}
                  </p>
                </div>
              )}

              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-1">
                <p className="font-bold text-emerald-300">
                  Android (Chrome / Edge / Samsung Internet)
                </p>
                <p className="leading-relaxed">
                  {lang === 'en'
                    ? '1. Tap "Install App Now" above (or browser menu ⋮ at top-right) → 2. Tap "Install app" or "Add to Home screen" → 3. Confirm Install.'
                    : '1. Gusa "Install App Sasa" hapo juu (au menyu ⋮ juu kulia) → 2. Chagua "Install app" au "Add to Home screen" → 3. Thibitisha Install.'}
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-1">
                <p className="font-bold text-sky-300">iPhone / iPad (Safari)</p>
                <p className="leading-relaxed">
                  {lang === 'en'
                    ? '1. Open this link in Safari → 2. Tap the Share button (↑) → 3. Select "Add to Home Screen" → Tap "Add".'
                    : '1. Fungua link hii kwenye Safari → 2. Bofya kitufe cha Share (↑) → 3. Chagua "Add to Home Screen" → Bofya "Add".'}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 text-xs text-emerald-50/90">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 space-y-1">
                <p className="font-bold text-emerald-300">
                  Windows / Mac (Google Chrome / Microsoft Edge)
                </p>
                <p className="leading-relaxed">
                  {lang === 'en'
                    ? `1. Look at the right side of the address bar for the Install icon (⊕ or App+) → 2. Click "Install ${appName}" (or open ⋮ Menu → Cast, save, and share → Install page as app).`
                    : `1. Angalia upande wa kulia wa upau wa anwani juu (Address bar) utaona aikoni ya Install (⊕ au App+) → 2. Bofya "Install" (au Menyu ⋮ → Install ${appName}). App itawekwa kwenye Desktop na Start Menu.`}
                </p>
              </div>
            </div>
          )}

          {/* Direct Link Copy & Share */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
              )}
              <span>
                {copied
                  ? lang === 'en'
                    ? 'Link Copied'
                    : 'Link Imenakiliwa'
                  : lang === 'en'
                    ? 'Copy App Link'
                    : 'Nakili Link ya App'}
              </span>
            </button>

            <a
              href={buildWhatsAppHref(lang, appUrl, undefined, appName)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#10B981]/20 border border-emerald-400/40 hover:bg-[#10B981]/30 px-3 py-2 text-xs font-bold text-emerald-200 transition-colors"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{lang === 'en' ? 'Send to Phone via WhatsApp' : 'Tuma Simuni (WhatsApp)'}</span>
            </a>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export const PWAHeaderActions: React.FC<{
  lang: Lang;
  systemName?: string;
  systemLogo?: string;
  logoHash?: string;
}> = ({ lang, systemName, systemLogo, logoHash }) => {
  const { isInstalled, canInstall, install, instructions } = usePWAInstall();
  const [iosSheetOpen, setIosSheetOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  if (isInstalled) return null;

  const handlePress = () => {
    if (canInstall || instructions.mode === 'native') {
      void install();
    } else if (instructions.mode === 'ios-sheet') {
      setIosSheetOpen(true);
    } else {
      setModalOpen(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handlePress}
        title={instructions.buttonLabel}
        aria-label={`${instructions.sectionTitle}: ${instructions.buttonLabel}`}
        className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#026C52] to-[#059669] hover:from-[#01543f] hover:to-[#047857] active:scale-[0.985] px-3 py-1.5 min-h-[34px] text-xs font-bold text-white shadow-[0_4px_14px_-3px_rgba(2,108,82,0.55)] transition-all cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8972B]"
      >
        <PlatformInstallIcon type={instructions.iconType} className="h-3.5 w-3.5 shrink-0" />
        <span className="hidden sm:inline">{instructions.buttonLabel}</span>
        <span className="sm:hidden">{lang === 'en' ? 'Install' : 'Install App'}</span>
      </button>

      <IOSInstallBottomSheet
        open={iosSheetOpen}
        onClose={() => setIosSheetOpen(false)}
        lang={lang}
      />
      <QuickInstallModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        lang={lang}
        systemName={systemName}
        systemLogo={systemLogo}
        logoHash={logoHash}
      />
    </>
  );
};

export const PWALoginDownloadSection: React.FC<{
  lang?: Lang;
  systemName?: string;
  systemLogo?: string;
  logoHash?: string;
}> = ({ lang = 'sw', systemName, systemLogo, logoHash }) => {
  const { isInstalled, canInstall, install, instructions } = usePWAInstall();
  const [iosSheetOpen, setIosSheetOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  if (isInstalled) return null;

  const appName = resolveAppDisplayName(systemName);
  const iconSrc = resolveAppIconSrc(systemLogo, logoHash);

  const handlePrimaryPress = () => {
    if (canInstall || instructions.mode === 'native') {
      void install();
    } else if (instructions.mode === 'ios-sheet') {
      setIosSheetOpen(true);
    } else {
      setModalOpen(true);
    }
  };

  return (
    <>
      <section
        aria-label={
          lang === 'en'
            ? 'Install App on Phone and Computer'
            : 'Pakua / Install App (Simu & Kompyuta)'
        }
        className="pt-3 border-t border-white/10 space-y-2.5"
      >
        <div className="rounded-xl border border-[#1E90FF]/40 bg-[#0A1A33]/75 px-3 py-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src={iconSrc}
              alt={appName}
              className="h-9 w-9 rounded-lg border border-white/15 bg-[#061816] object-contain shrink-0"
            />
            <div className="min-w-0">
              <p className="text-xs font-bold text-white truncate">
                {lang === 'en'
                  ? 'Install on Phone & Computer'
                  : 'Pakua Kwenye Simu & Kompyuta'}
              </p>
              <p className="text-[11px] text-slate-300/85 truncate">
                {lang === 'en'
                  ? 'Quick offline & home screen access'
                  : 'Fungua haraka kama app kamili'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryPress}
              aria-label={instructions.buttonLabel}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#1E90FF] hover:brightness-110 active:scale-[0.985] px-3 py-1.5 text-xs font-bold text-white shadow-[0_0_18px_rgba(30,144,255,0.35)] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#38BDF8]"
            >
              <Download className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {canInstall
                  ? lang === 'en'
                    ? 'Install Now'
                    : 'Install Sasa'
                  : lang === 'en'
                    ? 'Install Guide'
                    : 'Install App'}
              </span>
            </button>

            {canInstall && (
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                title={lang === 'en' ? 'Phone & Computer Options' : 'Maelekezo ya Simu & Kompyuta'}
                aria-label={
                  lang === 'en' ? 'Phone & Computer Options' : 'Maelekezo ya Simu & Kompyuta'
                }
                className="inline-flex items-center justify-center rounded-xl border border-white/15 bg-white/5 hover:bg-white/15 h-8 w-8 text-slate-200 hover:text-white transition-colors cursor-pointer"
              >
                <Monitor className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </section>

      <IOSInstallBottomSheet
        open={iosSheetOpen}
        onClose={() => setIosSheetOpen(false)}
        lang={lang}
      />
      <QuickInstallModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        lang={lang}
        systemName={appName}
        systemLogo={systemLogo}
        logoHash={logoHash}
      />
    </>
  );
};

export const PWAInstallBanner: React.FC<{
  lang?: Lang;
  systemName?: string;
  systemLogo?: string;
  logoHash?: string;
}> = ({ lang = 'sw', systemName, systemLogo, logoHash }) => {
  const {
    isInstalled,
    canInstall,
    autoOpenInstall,
    clearAutoOpenInstall,
    install,
    instructions,
  } = usePWAInstall();
  const { visible, dismiss } = usePWAInstallBanner();
  const [iosSheetOpen, setIosSheetOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    if (!autoOpenInstall || isInstalled) return;
    if (instructions.mode === 'ios-sheet') {
      setIosSheetOpen(true);
    } else {
      setModalOpen(true);
    }
    clearAutoOpenInstall();
  }, [autoOpenInstall, isInstalled, instructions.mode, clearAutoOpenInstall]);

  if (isInstalled || (!visible && !modalOpen && !iosSheetOpen)) {
    return null;
  }

  const appName = resolveAppDisplayName(systemName);
  const iconSrc = resolveAppIconSrc(systemLogo, logoHash);

  const handleAction = () => {
    if (canInstall || instructions.mode === 'native') {
      void install();
    } else if (instructions.mode === 'ios-sheet') {
      setIosSheetOpen(true);
    } else {
      setModalOpen(true);
    }
  };

  return (
    <>
      {visible && (
        <aside
          role="region"
          aria-label="Download App"
          className="no-print robema-banner-enter fixed bottom-4 inset-x-3 sm:left-auto sm:right-5 sm:max-w-md z-40 rounded-2xl border border-teal-400/40 bg-[#0B2420]/95 text-[#ECFDF5] shadow-[0_14px_36px_rgba(0,0,0,0.6),0_0_24px_-8px_rgba(45,212,191,0.38)] backdrop-blur-md p-3.5 sm:p-4"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={iconSrc}
                alt={appName}
                className="h-10 w-10 rounded-xl bg-[#061816] object-contain shrink-0 ring-1 ring-teal-400/35"
              />
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">{appName}</p>
                <p className="text-[11px] text-emerald-100/80 leading-snug">
                  {lang === 'en'
                    ? 'Install fast on Phone or Computer.'
                    : 'Weka kwenye Simu au Kompyuta kwa matumizi ya haraka.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleAction}
                aria-label={instructions.buttonLabel}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#026C52] to-[#059669] hover:brightness-110 active:scale-[0.985] px-3 py-1.5 text-xs font-bold text-white shadow-sm transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8972B]"
              >
                <PlatformInstallIcon type={instructions.iconType} className="h-3.5 w-3.5" />
                <span className="whitespace-nowrap">
                  {canInstall
                    ? lang === 'en'
                      ? 'Install Now'
                      : 'Install Sasa'
                    : lang === 'en'
                      ? 'Install App'
                      : 'Install App'}
                </span>
              </button>

              <button
                type="button"
                onClick={dismiss}
                aria-label={lang === 'en' ? 'Dismiss install banner' : 'Funga tangazo la kuweka app'}
                className="h-8 w-8 rounded-lg border border-white/15 bg-white/5 hover:bg-white/15 inline-flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8972B]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </aside>
      )}

      <IOSInstallBottomSheet
        open={iosSheetOpen}
        onClose={() => setIosSheetOpen(false)}
        lang={lang}
      />
      <QuickInstallModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        lang={lang}
        systemName={appName}
        systemLogo={systemLogo}
        logoHash={logoHash}
      />
    </>
  );
};

export const PWAInstallShareCard: React.FC<ShareInstallProps> = ({
  lang,
  systemName,
  schoolName,
  systemLogo,
  logoHash,
  embedded = false,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const { isInstalled, canInstall, install, instructions } = usePWAInstall();
  const [iosSheetOpen, setIosSheetOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const appName = resolveAppDisplayName(systemName);
  const shareUrl = useMemo(() => buildShareUrl(), []);
  const waHref = useMemo(
    () => buildWhatsAppHref(lang, shareUrl, schoolName, appName),
    [lang, shareUrl, schoolName, appName]
  );
  const iconSrc = resolveAppIconSrc(systemLogo, logoHash);

  const handleInstallPress = () => {
    if (canInstall || instructions.mode === 'native') {
      void install();
    } else if (instructions.mode === 'ios-sheet') {
      setIosSheetOpen(true);
    } else {
      setModalOpen(true);
    }
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      onNotify?.(t.pwa.linkCopied, 'success');
    } catch {
      // ignore
    }
  };

  const innerContent = (
    <>
      {!embedded && (
        <div>
          <h2 className="text-lg font-bold text-[#0C2B23] dark:text-white">
            Download App &amp; {t.pwa.shareBtn}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{t.pwa.shareCardSub}</p>
        </div>
      )}

      {embedded && (
        <p className="text-sm text-slate-600 dark:text-slate-300">{t.pwa.shareCardSub}</p>
      )}

      {/* Live App Icon & Quick Device Install Row */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 dark:border-teal-500/30 bg-slate-50/70 dark:bg-[#071917]/80 p-3">
        <img
          src={iconSrc}
          alt={`${appName} App Icon`}
          className="h-12 w-12 rounded-xl border border-slate-200 dark:border-teal-400/35 bg-[#061816] object-contain shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-slate-900 dark:text-white">
            {lang === 'en'
              ? `App Preview: ${appName}`
              : `Mwonekano wa App: ${appName}`}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            {lang === 'en'
              ? 'Matches your current system name and logo automatically.'
              : 'Inaendana moja kwa moja na jina na logo ya mfumo iliyowekwa.'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {isInstalled ? (
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 dark:border-emerald-700 bg-emerald-50 dark:bg-emerald-950/60 px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {t.pwa.installedBadge}
          </span>
        ) : (
          <button
            type="button"
            onClick={handleInstallPress}
            aria-label={instructions.buttonLabel}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#06B6D4] to-[#22D3EE] px-4 py-2 text-xs sm:text-sm font-bold text-[#032026] shadow-[0_0_18px_-4px_rgba(34,211,238,0.55)] hover:brightness-110 active:scale-[0.985] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8972B]"
          >
            <PlatformInstallIcon type={instructions.iconType} className="h-4 w-4" />
            <span>
              {canInstall
                ? instructions.buttonLabel
                : lang === 'en'
                  ? 'Install on Phone / Computer'
                  : 'Install (Simu & Kompyuta)'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#071917] px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-emerald-100 hover:bg-slate-50 dark:hover:bg-[#0B2A24] transition-colors cursor-pointer"
        >
          <Laptop className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{lang === 'en' ? 'Phone & PC Guide' : 'Maelekezo ya Simu / PC'}</span>
        </button>

        <button
          type="button"
          onClick={handleCopyLink}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#071917] px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-emerald-100 hover:bg-slate-50 dark:hover:bg-[#0B2A24] transition-colors cursor-pointer"
        >
          {copied ? (
            <Check className="h-4 w-4 text-emerald-500 shrink-0" aria-hidden="true" />
          ) : (
            <Copy className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{copied ? (lang === 'en' ? 'Copied' : 'Imenakiliwa') : t.pwa.copyLink}</span>
        </button>

        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#10B981] to-[#22C55E] px-4 py-2 text-xs sm:text-sm font-bold text-[#031B15] shadow-[0_0_18px_-4px_rgba(34,197,94,0.55)] hover:brightness-110 transition-all"
        >
          <MessageCircle className="h-4 w-4" aria-hidden="true" />
          <span>{t.pwa.openWhatsApp}</span>
        </a>
      </div>

      <IOSInstallBottomSheet
        open={iosSheetOpen}
        onClose={() => setIosSheetOpen(false)}
        lang={lang}
      />
      <QuickInstallModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        lang={lang}
        systemName={appName}
        systemLogo={systemLogo}
        logoHash={logoHash}
      />
    </>
  );

  if (embedded) {
    return <div className="space-y-4">{innerContent}</div>;
  }

  return (
    <section className="rounded-2xl border border-emerald-300 dark:border-emerald-400/45 bg-white dark:bg-[#0B2420] p-6 space-y-4 shadow-sm dark:shadow-[0_0_26px_-10px_rgba(16,185,129,0.45)]">
      {innerContent}
    </section>
  );
};
