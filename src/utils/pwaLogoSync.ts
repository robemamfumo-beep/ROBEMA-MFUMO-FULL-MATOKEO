import { DEFAULT_SYSTEM_LOGO } from '../components/LogoUploader';
import { refreshPWACaches } from './pwaCache';

let latestSyncId = 0;

export interface RenderedPwaIconSet {
  logoHash: string;
  pwaIcon192: string;
  pwaIcon512: string;
  pwaMaskable512: string;
  appleTouch180: string;
}

function ensureHeadLink(
  rel: string,
  extraSelector?: string
): HTMLLinkElement {
  const selector = extraSelector || `link[rel="${rel}"]`;
  const existing = document.head.querySelector<HTMLLinkElement>(selector);
  if (existing) return existing;
  const link = document.createElement('link');
  link.rel = rel;
  document.head.appendChild(link);
  return link;
}

function appendCacheBust(url: string, tag: string): string {
  if (url.startsWith('data:') || url.startsWith('blob:')) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}v=${encodeURIComponent(tag)}`;
}

export async function computeLogoHashClient(dataUrl: string): Promise<string> {
  if (!dataUrl) return '';
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoded = new TextEncoder().encode(dataUrl);
      const digest = await crypto.subtle.digest('SHA-256', encoded);
      return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 12);
    }
  } catch {
    // Fallback below if subtle crypto is unavailable
  }
  let h = 2166136261;
  for (let i = 0; i < dataUrl.length; i++) {
    h ^= dataUrl.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load logo image'));
    img.src = src;
  });
}

function renderIconToPng(
  img: HTMLImageElement,
  size: number,
  options?: { background?: string; paddingRatio?: number }
): string {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context unavailable');
  }

  ctx.clearRect(0, 0, size, size);
  if (options?.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, size, size);
  }

  const padding = Math.round(size * (options?.paddingRatio ?? 0.04));
  const maxBox = Math.max(1, size - padding * 2);
  const srcW = img.naturalWidth || img.width || size;
  const srcH = img.naturalHeight || img.height || size;
  const scale = Math.min(maxBox / srcW, maxBox / srcH);
  const drawW = Math.round(srcW * scale);
  const drawH = Math.round(srcH * scale);
  const drawX = Math.round((size - drawW) / 2);
  const drawY = Math.round((size - drawH) / 2);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, drawX, drawY, drawW, drawH);

  return canvas.toDataURL('image/png');
}

export async function renderPwaIconSet(logoSrc: string): Promise<RenderedPwaIconSet | null> {
  if (typeof document === 'undefined' || !logoSrc || logoSrc === DEFAULT_SYSTEM_LOGO) {
    return null;
  }
  try {
    const [logoHash, img] = await Promise.all([
      computeLogoHashClient(logoSrc),
      loadImage(logoSrc),
    ]);
    return {
      logoHash,
      pwaIcon192: renderIconToPng(img, 192, { paddingRatio: 0.04 }),
      pwaIcon512: renderIconToPng(img, 512, { paddingRatio: 0.04 }),
      pwaMaskable512: renderIconToPng(img, 512, {
        background: '#061816',
        paddingRatio: 0.14,
      }),
      appleTouch180: renderIconToPng(img, 180, {
        background: '#FFFFFF',
        paddingRatio: 0.08,
      }),
    };
  } catch {
    return null;
  }
}

/**
 * Dynamically updates <link rel="icon">, <link rel="alternate icon">,
 * <link rel="apple-touch-icon">, and points <link rel="manifest"> to the real
 * HTTPS server manifest endpoint (?v=hash) so Chrome & Android WebAPK can fetch
 * and apply custom app icons cleanly.
 */
export async function syncDynamicPwaIcons(
  logoSrc: string | undefined,
  options?: {
    systemName?: string;
    schoolName?: string;
    purgeSwCache?: boolean;
    logoHash?: string;
  }
): Promise<RenderedPwaIconSet | null> {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;

  const syncId = ++latestSyncId;
  const origin = window.location.origin;
  const isCustomLogo = Boolean(logoSrc && logoSrc.trim() && logoSrc !== DEFAULT_SYSTEM_LOGO);
  const cleanSystemName =
    (options?.systemName || '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'ROBEMA MFUMO';

  let rendered: RenderedPwaIconSet | null = null;
  let versionTag = options?.logoHash || '';

  if (isCustomLogo && logoSrc) {
    rendered = await renderPwaIconSet(logoSrc);
    if (syncId !== latestSyncId) return null;
    if (rendered?.logoHash) {
      versionTag = rendered.logoHash;
    } else if (!versionTag) {
      versionTag = await computeLogoHashClient(logoSrc);
      if (syncId !== latestSyncId) return null;
    }
  }

  const nameTag = await computeLogoHashClient(cleanSystemName);
  if (syncId !== latestSyncId) return null;

  const cacheBust = versionTag || String(Date.now());
  const faviconSrc = rendered?.pwaIcon192 || `${origin}/pwa-192x192.png?v=${cacheBust}`;
  const alternateFaviconSrc =
    rendered?.pwaIcon192 || `${origin}/favicon.ico?v=${cacheBust}`;
  const appleTouchSrc = isCustomLogo
    ? rendered?.appleTouch180 || appendCacheBust(`${origin}/api/pwa-icon/apple-touch-180.png`, cacheBust)
    : `${origin}/apple-touch-icon.png?v=${cacheBust}`;

  const primaryIconLink = ensureHeadLink('icon', 'link[rel="icon"]');
  primaryIconLink.type = 'image/png';
  primaryIconLink.sizes.value = '192x192';
  primaryIconLink.href = faviconSrc;

  const altIconLink = document.head.querySelector<HTMLLinkElement>('link[rel="alternate icon"]');
  if (altIconLink) {
    altIconLink.type = isCustomLogo ? 'image/png' : 'image/x-icon';
    altIconLink.href = alternateFaviconSrc;
  }

  const appleIconLink = ensureHeadLink('apple-touch-icon');
  appleIconLink.sizes.value = '180x180';
  appleIconLink.href = appleTouchSrc;

  let appleTitleMeta = document.head.querySelector<HTMLMetaElement>(
    'meta[name="apple-mobile-web-app-title"]'
  );
  if (!appleTitleMeta) {
    appleTitleMeta = document.createElement('meta');
    appleTitleMeta.name = 'apple-mobile-web-app-title';
    document.head.appendChild(appleTitleMeta);
  }
  appleTitleMeta.content = cleanSystemName;

  const manifestLink = ensureHeadLink('manifest');
  const manifestVersion = isCustomLogo && versionTag ? `${versionTag}-${nameTag}` : `default-${nameTag}`;
  manifestLink.href = `/manifest.webmanifest?v=${encodeURIComponent(manifestVersion)}`;

  if (options?.purgeSwCache) {
    await refreshPWACaches();
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistration()
        .then((reg) => reg?.update())
        .catch(() => {
          // ignore
        });
    }
  }

  return rendered;
}
