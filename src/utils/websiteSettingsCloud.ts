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
  WebsiteLibraryLevel,
  WebsiteLibrarySectionType,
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

const DEFAULT_LIBRARY_IDS = new Set(['marks-entry', 'a5-reports', 'qr-verification', 'parent-portal']);

function hasCustomLibraryData(s: WebsiteSettings): boolean {
  if (!Array.isArray(s.library)) return false;
  if (s.library.length !== DEFAULT_WEBSITE_SETTINGS.library.length) return true;
  return s.library.some(
    (item) =>
      Boolean(item.url && item.url.trim()) ||
      Boolean(item.imageUrl && item.imageUrl.trim()) ||
      Boolean(item.fileUrl && item.fileUrl.trim()) ||
      Boolean(item.className && item.className.trim()) ||
      (item.sectionType && item.sectionType !== 'miongozo') ||
      !DEFAULT_LIBRARY_IDS.has(item.id)
  );
}

function hasCustomWebsiteData(s: WebsiteSettings): boolean {
  return (
    (Array.isArray(s.resultLinks) && s.resultLinks.length > 0) ||
    hasCustomLibraryData(s) ||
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
  const raw = cleanStr(val, 2000);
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
          const rawSection = cleanStr(r.sectionType, 20).toLowerCase();
          const sectionType: WebsiteLibrarySectionType | undefined =
            rawSection === 'vitabu' || rawSection === 'makala' || rawSection === 'miongozo'
              ? rawSection
              : undefined;
          const rawLevel = cleanStr(r.level, 20).toLowerCase();
          const level: WebsiteLibraryLevel | undefined =
            rawLevel === 'primary' || rawLevel === 'secondary' || rawLevel === 'general'
              ? rawLevel
              : undefined;
          const className = cleanStr(r.className, 60);
          return {
            id,
            ...(sectionType ? { sectionType } : {}),
            ...(level ? { level } : {}),
            ...(className ? { className } : {}),
            titleSw: titleSw || titleEn,
            titleEn: titleEn || titleSw,
            categorySw: cleanStr(r.categorySw, 60) || 'Makala',
            categoryEn: cleanStr(r.categoryEn, 60) || 'Article',
            descSw: cleanStr(r.descSw, 320),
            descEn: cleanStr(r.descEn, 320),
            contentSw: cleanStr(r.contentSw, 6000),
            contentEn: cleanStr(r.contentEn, 6000),
            url: cleanUrl(r.url),
            ...(cleanUrl(r.imageUrl) ? { imageUrl: cleanUrl(r.imageUrl) } : {}),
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
      email: cleanStr(contactRaw.email, 160) || 'info@robemamfumo.site',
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
  source?: 'netfasta' | 'firebase' | 'cache' | 'default';
}

function parseIsoTime(val?: string): number {
  if (!val) return 0;
  const ms = Date.parse(val);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Loads public website settings with **Netfasta Server** as primary storage so books,
 * uploaded files, links, and notices persist reliably without hitting Firestore quota.
 * Falls back to (or rescues older custom library/link items from) Firebase Firestore
 * and local cache if the server copy is missing or empty.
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
    return { settings: cached.settings, quotaExceeded: false, fromCache: true, source: 'cache' };
  }

  // 1. PRIMARY: Netfasta Server API (/api/public/website-settings)
  let serverSettings: WebsiteSettings | null = null;
  try {
    const res = await fetch('/api/public/website-settings', {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    });
    const ct = res.headers.get('content-type') || '';
    if (res.ok && ct.toLowerCase().includes('application/json')) {
      const data = (await res.json()) as { settings?: WebsiteSettings };
      if (data.settings) {
        serverSettings = normalizeWebsiteSettings(data.settings);
      }
    }
  } catch {
    // Fall through to Firestore backup / cache
  }

  // If Netfasta already has custom data and we aren't forcing a rescue merge, return immediately!
  if (serverSettings && hasCustomWebsiteData(serverSettings) && hasCustomLibraryData(serverSettings)) {
    writeCachedSettings(serverSettings);
    return { settings: serverSettings, quotaExceeded: false, fromCache: false, source: 'netfasta' };
  }

  // 2. SECONDARY: Firebase Firestore backup (only read when Netfasta is unreachable or missing custom library/data)
  let quotaExceeded = false;
  let cloudSettings: WebsiteSettings | null = null;
  try {
    const snap = await getDoc(doc(db, PUBLIC_WEBSITE_COLLECTION, PUBLIC_WEBSITE_DOC_ID));
    if (snap.exists()) {
      cloudSettings = normalizeWebsiteSettings(snap.data());
    }
  } catch (err) {
    if (isFirestoreQuotaError(err)) {
      quotaExceeded = true;
    } else if (!isTransientFirestoreOfflineError(err)) {
      console.warn('Firestore backup read skipped:', err);
    }
  }

  if (serverSettings && cloudSettings) {
    const serverTime = parseIsoTime(serverSettings.updatedAt);
    const cloudTime = parseIsoTime(cloudSettings.updatedAt);
    // Preserve custom library items / result links / images from whichever store holds them
    const merged: WebsiteSettings = {
      ...(cloudTime > serverTime && !hasCustomWebsiteData(serverSettings)
        ? cloudSettings
        : serverSettings),
      contact:
        serverSettings.contact.email || serverSettings.contact.address || serverTime >= cloudTime
          ? serverSettings.contact
          : cloudSettings.contact,
      images: {
        heroImage: serverSettings.images.heroImage || cloudSettings.images.heroImage,
        aboutImage: serverSettings.images.aboutImage || cloudSettings.images.aboutImage,
      },
      noticeBanner:
        serverSettings.noticeBanner.titleSw || serverSettings.noticeBanner.bodySw
          ? serverSettings.noticeBanner
          : cloudSettings.noticeBanner,
      library: hasCustomLibraryData(serverSettings)
        ? serverSettings.library
        : hasCustomLibraryData(cloudSettings)
          ? cloudSettings.library
          : serverSettings.library,
      resultLinks:
        serverSettings.resultLinks.length > 0
          ? serverSettings.resultLinks
          : cloudSettings.resultLinks,
      updatedAt: serverTime >= cloudTime ? serverSettings.updatedAt : cloudSettings.updatedAt,
    };
    writeCachedSettings(merged);
    return {
      settings: merged,
      quotaExceeded,
      fromCache: false,
      source: hasCustomWebsiteData(serverSettings) ? 'netfasta' : 'firebase',
    };
  }

  if (serverSettings) {
    if (
      cached &&
      !hasCustomWebsiteData(serverSettings) &&
      hasCustomWebsiteData(cached.settings)
    ) {
      return { settings: cached.settings, quotaExceeded, fromCache: true, source: 'cache' };
    }
    writeCachedSettings(serverSettings);
    return { settings: serverSettings, quotaExceeded, fromCache: false, source: 'netfasta' };
  }

  if (cloudSettings) {
    writeCachedSettings(cloudSettings);
    return { settings: cloudSettings, quotaExceeded: false, fromCache: false, source: 'firebase' };
  }

  if (cached) {
    return { settings: cached.settings, quotaExceeded, fromCache: true, source: 'cache' };
  }

  return {
    settings: DEFAULT_WEBSITE_SETTINGS,
    quotaExceeded,
    fromCache: false,
    source: 'default',
  };
}

/**
 * Loads public website settings from Netfasta server first, falling back to Firestore backup
 * and local cache if needed.
 */
export async function loadPublicWebsiteSettings(): Promise<WebsiteSettings> {
  const result = await loadPublicWebsiteSettingsWithMeta();
  return result.settings;
}

export interface SaveWebsiteSettingsResult {
  ok: boolean;
  settings?: WebsiteSettings;
  savedToServer: boolean;
  savedToCloud: boolean;
  error?: string;
}

/**
 * Saves public website settings durably to **Netfasta Server** (/api/admin/website-settings)
 * as the primary store, and mirrors metadata to Firebase Firestore as a best-effort backup
 * when a verified Google email is connected.
 */
export async function savePublicWebsiteSettings(
  nextSettings: WebsiteSettings,
  authToken: string
): Promise<SaveWebsiteSettingsResult> {
  const normalized = normalizeWebsiteSettings(nextSettings);

  // 1. PRIMARY: Save directly to Netfasta Server SSD
  let savedToServer = false;
  let serverSettings: WebsiteSettings | undefined;
  let serverError = '';
  try {
    const res = await fetch('/api/admin/website-settings', {
      method: 'PUT',
      credentials: 'include',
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
      savedToServer = true;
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

  // 2. SECONDARY BACKUP: Mirror metadata to Firebase Firestore (only if verified Google account connected)
  const currentUser = firebaseAuth.currentUser;
  let savedToCloud = false;
  let cloudError = '';
  if (currentUser && currentUser.emailVerified) {
    try {
      const ref = doc(db, PUBLIC_WEBSITE_COLLECTION, PUBLIC_WEBSITE_DOC_ID);
      const existingSnap = await getDoc(ref);
      const payloadToMirror = serverSettings || normalized;
      const payloadBase = {
        id: PUBLIC_WEBSITE_DOC_ID,
        ownerUid: existingSnap.exists()
          ? String(existingSnap.data().ownerUid || currentUser.uid)
          : currentUser.uid,
        contact: payloadToMirror.contact,
        images: payloadToMirror.images,
        noticeBanner: payloadToMirror.noticeBanner,
        library: payloadToMirror.library,
        resultLinks: payloadToMirror.resultLinks,
        createdAt: existingSnap.exists()
          ? existingSnap.data().createdAt || serverTimestamp()
          : serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, payloadBase);
      savedToCloud = true;
    } catch (err) {
      if (isFirestoreQuotaError(err)) {
        cloudError =
          'Hifadhi ya akiba ya Firebase imefikia kikomo cha bure kwa siku — data zote zimehifadhiwa salama kwenye Netfasta.';
      } else {
        cloudError = err instanceof Error ? err.message : String(err);
      }
      console.warn('Firestore backup mirror skipped:', cloudError);
    }
  }

  if (savedToServer) {
    const updated = serverSettings || {
      ...normalized,
      updatedAt: new Date().toISOString(),
    };
    writeCachedSettings(updated);
    return {
      ok: true,
      settings: updated,
      savedToServer: true,
      savedToCloud,
    };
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
      savedToServer: false,
      savedToCloud: true,
      error: serverError || undefined,
    };
  }

  return {
    ok: false,
    savedToServer: false,
    savedToCloud: false,
    error: serverError || cloudError || 'Imeshindikana kuhifadhi mipangilio ya tovuti.',
  };
}
