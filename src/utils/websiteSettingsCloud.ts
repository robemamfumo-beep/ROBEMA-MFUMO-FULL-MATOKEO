import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import {
  auth as firebaseAuth,
  db,
  isTransientFirestoreOfflineError,
} from '../firebase';
import {
  DEFAULT_WEBSITE_SETTINGS,
  WebsiteLibraryItem,
  WebsiteResultCategory,
  WebsiteResultLink,
  WebsiteSettings,
} from '../types/website';

const PUBLIC_WEBSITE_COLLECTION = 'publicWebsite';
const PUBLIC_WEBSITE_DOC_ID = 'main';
const WEBSITE_SETTINGS_CACHE_KEY = 'robema_public_website_settings_v1';
const WEBSITE_SETTINGS_CACHE_TTL_MS = 5 * 60 * 1000;

interface CachedWebsiteSettings {
  settings: WebsiteSettings;
  savedAt: number;
}

export function isFirestoreQuotaError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === 'object' && err !== null && 'code' in err
        ? `${String((err as { code?: unknown }).code)} ${String((err as { message?: unknown }).message || '')}`
        : String(err || '');
  const lower = msg.toLowerCase();
  return (
    lower.includes('resource-exhausted') ||
    lower.includes('resource_exhausted') ||
    lower.includes('quota exceeded') ||
    lower.includes('quota limit') ||
    lower.includes('free daily')
  );
}

function readCachedSettings(): CachedWebsiteSettings | null {
  try {
    const raw = window.localStorage.getItem(WEBSITE_SETTINGS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedWebsiteSettings>;
    if (!parsed || !parsed.settings || typeof parsed.savedAt !== 'number') return null;
    return {
      settings: normalizeWebsiteSettings(parsed.settings),
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

function writeCachedSettings(settings: WebsiteSettings): void {
  try {
    const payload: CachedWebsiteSettings = {
      settings: normalizeWebsiteSettings(settings),
      savedAt: Date.now(),
    };
    window.localStorage.setItem(WEBSITE_SETTINGS_CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
}

function hasCustomWebsiteData(s: WebsiteSettings): boolean {
  return (
    (Array.isArray(s.resultLinks) && s.resultLinks.length > 0) ||
    Boolean(s.noticeBanner.titleSw.trim() || s.noticeBanner.titleEn.trim()) ||
    Boolean(s.noticeBanner.bodySw.trim() || s.noticeBanner.bodyEn.trim()) ||
    Boolean(s.images.heroImage || s.images.aboutImage)
  );
}
const ALLOWED_RESULT_CATEGORIES = new Set<WebsiteResultCategory>([
  'primary',
  'secondary',
  'region',
  'district',
  'other',
]);

function cleanStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.replace(/\u0000/g, '').trim().slice(0, maxLen);
}

function cleanUrl(val: unknown): string {
  const raw = cleanStr(val, 500);
  if (!raw) return '';
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function cleanImageForCloud(val: unknown): string {
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  if (trimmed.length > 345_000) return '';
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return trimmed.replace(/\s+/g, '');
  }
  return cleanUrl(trimmed);
}

function normalizeWebsiteSettings(raw: unknown): WebsiteSettings {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const contactRaw =
    obj.contact && typeof obj.contact === 'object'
      ? (obj.contact as Record<string, unknown>)
      : {};
  const imagesRaw =
    obj.images && typeof obj.images === 'object'
      ? (obj.images as Record<string, unknown>)
      : {};
  const noticeRaw =
    obj.noticeBanner && typeof obj.noticeBanner === 'object'
      ? (obj.noticeBanner as Record<string, unknown>)
      : {};

  const library: WebsiteLibraryItem[] = Array.isArray(obj.library)
    ? obj.library
        .slice(0, 40)
        .map((item, idx) => {
          const r = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          const titleSw = cleanStr(r.titleSw, 140);
          const titleEn = cleanStr(r.titleEn, 140) || titleSw;
          if (!titleSw && !titleEn) return null;
          const id = cleanStr(r.id, 64).replace(/[^a-zA-Z0-9_-]/g, '') || `lib_${Date.now()}_${idx}`;
          const fileId = cleanStr(r.fileId, 64).replace(/[^a-zA-Z0-9_-]/g, '');
          const fileName = cleanStr(r.fileName, 180);
          const fileSize =
            typeof r.fileSize === 'number' && Number.isFinite(r.fileSize) && r.fileSize >= 0
              ? Math.round(r.fileSize)
              : 0;
          const fileUrl = cleanUrl(r.fileUrl);
          const fileType = cleanStr(r.fileType, 16).replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
          return {
            id,
            titleSw: titleSw || titleEn,
            titleEn: titleEn || titleSw,
            categorySw: cleanStr(r.categorySw, 60) || 'Makala',
            categoryEn: cleanStr(r.categoryEn, 60) || 'Article',
            descSw: cleanStr(r.descSw, 320),
            descEn: cleanStr(r.descEn, 320),
            contentSw: cleanStr(r.contentSw, 6000),
            contentEn: cleanStr(r.contentEn, 6000),
            url: cleanUrl(r.url),
            ...(fileId && fileUrl
              ? {
                  fileId,
                  fileName: fileName || 'document',
                  fileSize,
                  fileUrl,
                  fileType,
                }
              : {}),
          };
        })
        .filter((v): v is WebsiteLibraryItem => v !== null)
    : DEFAULT_WEBSITE_SETTINGS.library;

  const resultLinks: WebsiteResultLink[] = Array.isArray(obj.resultLinks)
    ? obj.resultLinks
        .slice(0, 80)
        .map((item, idx) => {
          const r = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
          const titleSw = cleanStr(r.titleSw, 140);
          const titleEn = cleanStr(r.titleEn, 140) || titleSw;
          const url = cleanUrl(r.url);
          if ((!titleSw && !titleEn) || !url) return null;
          const rawCategory = cleanStr(r.category, 24).toLowerCase() as WebsiteResultCategory;
          const category: WebsiteResultCategory = ALLOWED_RESULT_CATEGORIES.has(rawCategory)
            ? rawCategory
            : 'other';
          const id = cleanStr(r.id, 64).replace(/[^a-zA-Z0-9_-]/g, '') || `res_${Date.now()}_${idx}`;
          return {
            id,
            category,
            titleSw: titleSw || titleEn,
            titleEn: titleEn || titleSw,
            subtitleSw: cleanStr(r.subtitleSw, 220),
            subtitleEn: cleanStr(r.subtitleEn, 220),
            year:
              cleanStr(r.year, 16).replace(/[^0-9/\- ]/g, '').trim() ||
              String(new Date().getFullYear()),
            url,
          };
        })
        .filter((v): v is WebsiteResultLink => v !== null)
    : [];

  let updatedAt = '';
  if (obj.updatedAt instanceof Timestamp) {
    updatedAt = obj.updatedAt.toDate().toISOString();
  } else if (typeof obj.updatedAt === 'string') {
    updatedAt = obj.updatedAt;
  }

  return {
    contact: {
      phone1: cleanStr(contactRaw.phone1, 24) || '0676625503',
      phone2: cleanStr(contactRaw.phone2, 24) || '0783432534',
      whatsapp: cleanStr(contactRaw.whatsapp, 24) || '0783432534',
      email: cleanStr(contactRaw.email, 160),
      address: cleanStr(contactRaw.address, 220),
    },
    images: {
      heroImage: cleanImageForCloud(imagesRaw.heroImage),
      aboutImage: cleanImageForCloud(imagesRaw.aboutImage),
    },
    noticeBanner: {
      enabled: Boolean(noticeRaw.enabled),
      labelSw: cleanStr(noticeRaw.labelSw, 40) || 'TAARIFA MAALUM',
      labelEn: cleanStr(noticeRaw.labelEn, 40) || 'SPECIAL NOTICE',
      titleSw: cleanStr(noticeRaw.titleSw, 180) || cleanStr(noticeRaw.titleEn, 180),
      titleEn: cleanStr(noticeRaw.titleEn, 180) || cleanStr(noticeRaw.titleSw, 180),
      bodySw: cleanStr(noticeRaw.bodySw, 1500) || cleanStr(noticeRaw.bodyEn, 1500),
      bodyEn: cleanStr(noticeRaw.bodyEn, 1500) || cleanStr(noticeRaw.bodySw, 1500),
    },
    library,
    resultLinks,
    updatedAt,
  };
}

export interface LoadWebsiteSettingsResult {
  settings: WebsiteSettings;
  quotaExceeded: boolean;
  fromCache: boolean;
}

/**
 * Loads public website settings with a 5-minute browser cache to protect Firestore free-tier
 * read quota, falling back to /api/public/website-settings and stale cache if Firestore hits 429.
 */
export async function loadPublicWebsiteSettingsWithMeta(options?: {
  forceRefresh?: boolean;
}): Promise<LoadWebsiteSettingsResult> {
  const cached = readCachedSettings();
  if (
    !options?.forceRefresh &&
    cached &&
    Date.now() - cached.savedAt < WEBSITE_SETTINGS_CACHE_TTL_MS
  ) {
    return { settings: cached.settings, quotaExceeded: false, fromCache: true };
  }

  let quotaExceeded = false;
  try {
    const snap = await getDoc(doc(db, PUBLIC_WEBSITE_COLLECTION, PUBLIC_WEBSITE_DOC_ID));
    if (snap.exists()) {
      const normalized = normalizeWebsiteSettings(snap.data());
      writeCachedSettings(normalized);
      return { settings: normalized, quotaExceeded: false, fromCache: false };
    }
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      quotaExceeded = true;
    } else if (!isTransientFirestoreOfflineError(err)) {
      console.warn('Firestore publicWebsite read skipped, falling back to API:', err);
    }
  }

  try {
    const res = await fetch('/api/public/website-settings', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.toLowerCase().includes('application/json')) {
      const data = (await res.json()) as { settings?: WebsiteSettings };
      if (data.settings) {
        const apiSettings = normalizeWebsiteSettings(data.settings);
        // Never overwrite richer cached cloud data with empty ephemeral API defaults on quota error
        if (quotaExceeded && cached && hasCustomWebsiteData(cached.settings) && !hasCustomWebsiteData(apiSettings)) {
          return { settings: cached.settings, quotaExceeded: true, fromCache: true };
        }
        if (hasCustomWebsiteData(apiSettings)) {
          writeCachedSettings(apiSettings);
        }
        return { settings: apiSettings, quotaExceeded, fromCache: false };
      }
    }
  } catch {
    // Fallback below
  }

  if (cached) {
    return { settings: cached.settings, quotaExceeded, fromCache: true };
  }

  return { settings: DEFAULT_WEBSITE_SETTINGS, quotaExceeded, fromCache: false };
}

/**
 * Loads public website settings from Firestore first (persistent across Vercel cold starts),
 * falling back to /api/public/website-settings and cached local copy if quota is exceeded.
 */
export async function loadPublicWebsiteSettings(): Promise<WebsiteSettings> {
  const result = await loadPublicWebsiteSettingsWithMeta();
  return result.settings;
}

export interface SaveWebsiteSettingsResult {
  ok: boolean;
  settings?: WebsiteSettings;
  savedToCloud: boolean;
  error?: string;
}

/**
 * Saves public website settings durably to Firestore (publicWebsite/main) and mirrors
 * to /api/admin/website-settings (best-effort for local/dev servers).
 */
export async function savePublicWebsiteSettings(
  nextSettings: WebsiteSettings,
  authToken: string
): Promise<SaveWebsiteSettingsResult> {
  const normalized = normalizeWebsiteSettings(nextSettings);
  const currentUser = firebaseAuth.currentUser;
  let savedToCloud = false;
  let cloudError = '';

  let quotaExceeded = false;
  if (currentUser && currentUser.emailVerified) {
    try {
      const ref = doc(db, PUBLIC_WEBSITE_COLLECTION, PUBLIC_WEBSITE_DOC_ID);
      const existingSnap = await getDoc(ref);
      const payloadBase = {
        id: PUBLIC_WEBSITE_DOC_ID,
        ownerUid: existingSnap.exists()
          ? String(existingSnap.data().ownerUid || currentUser.uid)
          : currentUser.uid,
        contact: normalized.contact,
        images: normalized.images,
        noticeBanner: normalized.noticeBanner,
        library: normalized.library,
        resultLinks: normalized.resultLinks,
        createdAt: existingSnap.exists()
          ? existingSnap.data().createdAt || serverTimestamp()
          : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payloadBase);
      savedToCloud = true;
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        quotaExceeded = true;
        cloudError =
          'Kikomo cha bure cha kusoma/kuandika cha Firebase Firestore kwa siku kimeisha (Quota exceeded). Jaribu tena kesho au boresha mpango wa Firebase.';
      } else {
        cloudError = err instanceof Error ? err.message : String(err);
      }
      console.error('Failed to save publicWebsite to Firestore:', cloudError);
    }
  }

  // Also mirror to server API (non-blocking if Firestore succeeded)
  let serverOk = false;
  let serverSettings: WebsiteSettings | undefined;
  let serverError = '';
  try {
    const res = await fetch('/api/admin/website-settings', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify(normalized),
    });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.toLowerCase().includes('application/json')) {
      const data = (await res.json()) as { settings?: WebsiteSettings };
      serverOk = true;
      if (data.settings) {
        serverSettings = normalizeWebsiteSettings(data.settings);
      }
    } else if (ct.toLowerCase().includes('application/json')) {
      const data = (await res.json()) as { error?: string };
      serverError = data.error || `HTTP ${res.status}`;
    } else {
      serverError = `HTTP ${res.status}`;
    }
  } catch (err) {
    serverError = err instanceof Error ? err.message : String(err);
  }

  if (savedToCloud) {
    const updated = {
      ...normalized,
      updatedAt: new Date().toISOString(),
    };
    writeCachedSettings(updated);
    return {
      ok: true,
      settings: updated,
      savedToCloud: true,
    };
  }

  if (serverOk && (!currentUser || quotaExceeded)) {
    const updated = serverSettings || normalized;
    writeCachedSettings(updated);
    return {
      ok: true,
      settings: updated,
      savedToCloud: false,
      error: cloudError || undefined,
    };
  }

  return {
    ok: false,
    savedToCloud: false,
    error: cloudError || serverError || 'Imeshindikana kuhifadhi mipangilio ya tovuti.',
  };
}
