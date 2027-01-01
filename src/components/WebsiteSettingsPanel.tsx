import React, { useCallback, useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Check,
  Cloud,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Lang } from '../i18n/translations';
import {
  auth as firebaseAuth,
  onAuthStateChanged,
  signInWithGoogleForCloudSync,
  type FirebaseUser,
} from '../firebase';
import {
  DEFAULT_WEBSITE_SETTINGS,
  WebsiteLibraryItem,
  WebsiteLibraryLevel,
  WebsiteLibrarySectionType,
  WebsiteResultCategory,
  WebsiteResultLink,
  WebsiteSettings,
  resolveLibrarySectionType,
} from '../types/website';
import {
  loadPublicWebsiteSettingsWithMeta,
  savePublicWebsiteSettings,
} from '../utils/websiteSettingsCloud';

interface ServerAnnouncementSummary {
  id: string;
  title: string;
  body: string;
  audience: 'parents' | 'teachers' | 'all';
  priority: 'normal' | 'important' | 'breaking';
  schoolId: string | null;
  schoolName?: string;
  imageUrl?: string;
  active: boolean;
  createdAt: string;
}

interface WebsiteSettingsPanelProps {
  lang: Lang;
  authToken: string;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type PanelTab = 'results' | 'notices' | 'images' | 'contact' | 'library';

async function compressImageFile(file: File, maxWidth = 1120, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      reject(new Error('Tumia picha ya PNG, JPG au WEBP pekee.'));
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      reject(new Error('Ukubwa wa picha usizidi 8MB.'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Imeshindikana kusoma faili la picha.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Picha hii haijasomeka.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Kivinjari kimeshindwa kuchakata picha.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const out = canvas.toDataURL('image/jpeg', quality);
        resolve(out);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

const EMPTY_BOOK: WebsiteLibraryItem = {
  id: '',
  sectionType: 'vitabu',
  level: 'primary',
  className: '',
  titleSw: '',
  titleEn: '',
  categorySw: 'Kitabu',
  categoryEn: 'Book',
  descSw: '',
  descEn: '',
  contentSw: '',
  contentEn: '',
  url: '',
  imageUrl: '',
};

const PRIMARY_CLASS_OPTIONS = [
  'Awali',
  'Darasa la I',
  'Darasa la II',
  'Darasa la III',
  'Darasa la IV',
  'Darasa la V',
  'Darasa la VI',
  'Darasa la VII',
];

const SECONDARY_CLASS_OPTIONS = [
  'Kidato cha I',
  'Kidato cha II',
  'Kidato cha III',
  'Kidato cha IV',
  'Kidato cha V',
  'Kidato cha VI',
];

const LIBRARY_SECTION_LABELS: Record<WebsiteLibrarySectionType, { sw: string; en: string }> = {
  vitabu: { sw: 'VITABU', en: 'BOOKS' },
  makala: { sw: 'MAKALA MBALIMBALI', en: 'ARTICLES' },
  miongozo: { sw: 'MIONGOZO MBALIMBALI', en: 'GUIDES' },
};

const LIBRARY_LEVEL_LABELS: Record<WebsiteLibraryLevel, { sw: string; en: string }> = {
  primary: { sw: 'Shule ya Msingi', en: 'Primary School' },
  secondary: { sw: 'Sekondari', en: 'Secondary School' },
  general: { sw: 'Nyingine / Jumla', en: 'General / Other' },
};

const LIBRARY_FILE_ACCEPT =
  '.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.rtf,.txt,.csv,.epub,.png,.jpg,.jpeg,.webp';
const LIBRARY_MAX_UPLOAD_BYTES = 400 * 1024 * 1024;
const LIBRARY_UPLOAD_CHUNK_BYTES = 4 * 1024 * 1024;

function formatFileSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const EMPTY_RESULT_LINK: WebsiteResultLink = {
  id: '',
  category: 'primary',
  titleSw: '',
  titleEn: '',
  subtitleSw: '',
  subtitleEn: '',
  year: String(new Date().getFullYear()),
  url: '',
};

const RESULT_CATEGORY_OPTIONS: {
  id: WebsiteResultCategory;
  labelSw: string;
  labelEn: string;
  badgeClass: string;
}[] = [
  {
    id: 'primary',
    labelSw: 'Shule ya Msingi',
    labelEn: 'Primary School',
    badgeClass:
      'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  },
  {
    id: 'secondary',
    labelSw: 'Sekondari',
    labelEn: 'Secondary School',
    badgeClass:
      'bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200',
  },
  {
    id: 'region',
    labelSw: 'Mkoa',
    labelEn: 'Region',
    badgeClass:
      'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-200',
  },
  {
    id: 'district',
    labelSw: 'Wilaya',
    labelEn: 'District',
    badgeClass:
      'bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200',
  },
  {
    id: 'other',
    labelSw: 'Nyingine',
    labelEn: 'Other',
    badgeClass:
      'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
  },
];

function normalizeResultUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return '';
  }
  return '';
}

function appendYearIfMissing(title: string, year: string): string {
  const cleanTitle = title.trim();
  const cleanYear = year.trim();
  if (!cleanTitle || !cleanYear) return cleanTitle;
  if (cleanTitle.includes(cleanYear) || /\b20\d{2}\b/.test(cleanTitle)) {
    return cleanTitle;
  }
  return `${cleanTitle} ${cleanYear}`;
}

export const WebsiteSettingsPanel: React.FC<WebsiteSettingsPanelProps> = ({
  lang,
  authToken,
  onNotify,
}) => {
  const [tab, setTab] = useState<PanelTab>('notices');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState<WebsiteSettings>(DEFAULT_WEBSITE_SETTINGS);

  // Global announcements manager
  const [announcements, setAnnouncements] = useState<ServerAnnouncementSummary[]>([]);
  const [loadingAnns, setLoadingAnns] = useState(false);
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPriority, setAnnPriority] = useState<'normal' | 'important' | 'breaking'>('important');
  const [annImageUrl, setAnnImageUrl] = useState('');
  const [uploadingAnnImage, setUploadingAnnImage] = useState(false);
  const [postingAnn, setPostingAnn] = useState(false);

  // Library item editor
  const [bookDraft, setBookDraft] = useState<WebsiteLibraryItem>(EMPTY_BOOK);
  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [uploadingBookFile, setUploadingBookFile] = useState(false);
  const [uploadingBookImage, setUploadingBookImage] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    percent: number;
    uploadedBytes: number;
    totalBytes: number;
  } | null>(null);
  const uploadAbortRef = React.useRef<AbortController | null>(null);
  const activeUploadIdRef = React.useRef<string | null>(null);

  // Results link editor
  const [resultDraft, setResultDraft] = useState<WebsiteResultLink>(EMPTY_RESULT_LINK);
  const [editingResultId, setEditingResultId] = useState<string | null>(null);
  const [cloudUser, setCloudUser] = useState<FirebaseUser | null>(
    () => firebaseAuth.currentUser
  );
  const [connectingCloud, setConnectingCloud] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, (user) => {
      setCloudUser(user);
    });
    return () => unsub();
  }, []);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await loadPublicWebsiteSettingsWithMeta({ forceRefresh: true });
      setSettings(res.settings);
      setQuotaExceeded(res.quotaExceeded);
    } catch {
      // Keep defaults
    } finally {
      setLoading(false);
    }
  }, []);

  const loadAnnouncements = useCallback(async () => {
    setLoadingAnns(true);
    try {
      const res = await fetch('/api/announcements', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { announcements?: ServerAnnouncementSummary[] };
        if (Array.isArray(data.announcements)) {
          setAnnouncements(data.announcements);
        }
      }
    } catch {
      // Ignore transient error
    } finally {
      setLoadingAnns(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadSettings();
    void loadAnnouncements();
  }, [loadSettings, loadAnnouncements]);

  const persistSettings = async (nextSettings: WebsiteSettings, successMsg?: string) => {
    setSaving(true);
    try {
      const result = await savePublicWebsiteSettings(nextSettings, authToken);
      if (!result.ok || !result.settings) {
        onNotify(
          result.error ||
            (lang === 'sw'
              ? 'Imeshindikana kuhifadhi mipangilio ya tovuti.'
              : 'Could not save website settings.'),
          'error'
        );
        return false;
      }
      setSettings(result.settings);
      if (result.savedToServer) {
        if (result.savedToCloud) {
          setQuotaExceeded(false);
        }
        onNotify(
          successMsg ||
            (lang === 'sw'
              ? result.savedToCloud
                ? 'Imehifadhiwa kwenye seva ya Netfasta na nakala ya Firebase.'
                : 'Imehifadhiwa kwenye seva ya Netfasta.'
              : result.savedToCloud
                ? 'Saved to Netfasta server and backed up to Firebase.'
                : 'Saved to Netfasta server.'),
          'success'
        );
      } else if (result.savedToCloud) {
        setQuotaExceeded(false);
        onNotify(
          successMsg ||
            (lang === 'sw'
              ? 'Imehifadhiwa kwenye nakala ya Firebase (seva ya Netfasta haikufikiwa).'
              : 'Saved to Firebase backup (Netfasta server unreachable).'),
          'success'
        );
      } else if (result.error) {
        onNotify(result.error, 'error');
      }
      return true;
    } catch {
      onNotify(
        lang === 'sw'
          ? 'Hitilafu ya mtandao wakati wa kuhifadhi.'
          : 'Network error while saving.',
        'error'
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleConnectCloud = async () => {
    setConnectingCloud(true);
    try {
      await signInWithGoogleForCloudSync();
      onNotify(
        lang === 'sw'
          ? 'Google Cloud imeunganishwa! Sasa hifadhi link zako zidumu kwenye tovuti.'
          : 'Google Cloud connected! Save your links now to persist them permanently.',
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onNotify(
        lang === 'sw'
          ? `Imeshindikana kuunganisha Google Cloud: ${msg}`
          : `Failed to connect Google Cloud: ${msg}`,
        'error'
      );
    } finally {
      setConnectingCloud(false);
    }
  };

  const handleImageUpload = async (
    target: 'heroImage' | 'aboutImage',
    file: File | undefined
  ) => {
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file);
      setSettings((prev) => ({
        ...prev,
        images: { ...prev.images, [target]: dataUrl },
      }));
      onNotify(
        lang === 'sw'
          ? 'Picha imepakiwa. Bonyeza "Hifadhi Picha" kukamilisha.'
          : 'Image ready. Click "Save Images" to apply.',
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : lang === 'sw'
            ? 'Imeshindikana kupakia picha.'
            : 'Failed to load image.',
        'error'
      );
    }
  };

  const uploadOptionalImage = async (file: File): Promise<string> => {
    const dataUrl = await compressImageFile(file, 1280, 0.8);
    const res = await fetch('/api/media/upload-image', {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ fileName: file.name || 'image.jpg', dataBase64: dataUrl }),
    });
    const data = (await res.json().catch(() => ({}))) as { imageUrl?: string; error?: string };
    if (!res.ok || !data.imageUrl) {
      throw new Error(
        data.error ||
          (lang === 'sw' ? 'Imeshindikana kupakia picha kwenye seva.' : 'Failed to upload image.')
      );
    }
    return data.imageUrl;
  };

  const handleUploadAnnImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAnnImage(true);
    try {
      const url = await uploadOptionalImage(file);
      setAnnImageUrl(url);
      onNotify(
        lang === 'sw' ? 'Picha ya tangazo imepakiwa.' : 'Announcement image uploaded.',
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : lang === 'sw'
            ? 'Imeshindikana kupakia picha.'
            : 'Failed to upload image.',
        'error'
      );
    } finally {
      setUploadingAnnImage(false);
    }
  };

  const handleUploadBookImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingBookImage(true);
    try {
      const url = await uploadOptionalImage(file);
      setBookDraft((p) => ({ ...p, imageUrl: url }));
      onNotify(
        lang === 'sw' ? 'Picha imepakiwa.' : 'Image uploaded.',
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : lang === 'sw'
            ? 'Imeshindikana kupakia picha.'
            : 'Failed to upload image.',
        'error'
      );
    } finally {
      setUploadingBookImage(false);
    }
  };

  const handlePostAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = annTitle.trim();
    const body = annBody.trim();
    if (title.length < 3 || body.length < 3) {
      onNotify(
        lang === 'sw'
          ? 'Weka kichwa cha tangazo na ujumbe kamili.'
          : 'Enter both announcement title and message.',
        'error'
      );
      return;
    }
    const rawAnnImg = annImageUrl.trim();
    const normalizedAnnImg = rawAnnImg ? normalizeResultUrl(rawAnnImg) : '';
    if (rawAnnImg && !normalizedAnnImg) {
      onNotify(
        lang === 'sw'
          ? 'Kiungo cha picha si sahihi. Tumia https://... au pakia picha.'
          : 'Invalid image URL. Use https://... or upload an image.',
        'error'
      );
      return;
    }
    setPostingAnn(true);
    try {
      const res = await fetch('/api/announcements', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          title,
          body,
          audience: 'all',
          priority: annPriority,
          schoolId: 'ALL',
          imageUrl: normalizedAnnImg,
          active: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        onNotify(
          data.error ||
            (lang === 'sw' ? 'Imeshindikana kutuma tangazo.' : 'Failed to publish announcement.'),
          'error'
        );
        return;
      }
      setAnnTitle('');
      setAnnBody('');
      setAnnImageUrl('');
      onNotify(
        lang === 'sw'
          ? 'Tangazo la mfumo mzima limechapishwa kwenye tovuti.'
          : 'System-wide announcement published to the website.',
        'success'
      );
      await loadAnnouncements();
    } catch {
      onNotify(
        lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.',
        'error'
      );
    } finally {
      setPostingAnn(false);
    }
  };

  const handleToggleAnnouncement = async (ann: ServerAnnouncementSummary) => {
    try {
      const res = await fetch(`/api/announcements/${encodeURIComponent(ann.id)}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ active: !ann.active }),
      });
      if (res.ok) {
        await loadAnnouncements();
      }
    } catch {
      // Ignore error
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    try {
      const res = await fetch(`/api/announcements/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
      if (res.ok) {
        onNotify(
          lang === 'sw' ? 'Tangazo limefutwa.' : 'Announcement deleted.',
          'success'
        );
        await loadAnnouncements();
      }
    } catch {
      onNotify(lang === 'sw' ? 'Imeshindikana kufuta.' : 'Delete failed.', 'error');
    }
  };

  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    const isSw = lang === 'sw';
    const activeTitle = (isSw ? bookDraft.titleSw : bookDraft.titleEn).trim();
    if (!activeTitle) {
      onNotify(
        isSw
          ? 'Weka kichwa cha kitabu au makala.'
          : 'Enter a book or article title.',
        'error'
      );
      return;
    }

    const rawBookUrl = bookDraft.url.trim();
    const normalizedBookUrl = rawBookUrl ? normalizeResultUrl(rawBookUrl) : '';
    if (rawBookUrl && !normalizedBookUrl) {
      onNotify(
        isSw
          ? 'Kiungo cha kitabu si sahihi. Weka URL sahihi (mfano: https://drive.google.com/...).'
          : 'Invalid book link. Please enter a valid URL (e.g. https://drive.google.com/...).',
        'error'
      );
      return;
    }

    const sectionType: WebsiteLibrarySectionType =
      bookDraft.sectionType || resolveLibrarySectionType(bookDraft);
    const level: WebsiteLibraryLevel | undefined =
      sectionType === 'vitabu' ? bookDraft.level || 'primary' : undefined;
    const className = sectionType === 'vitabu' ? (bookDraft.className || '').trim() : '';

    const activeCategory = (isSw ? bookDraft.categorySw : bookDraft.categoryEn).trim();
    const activeDesc = (isSw ? bookDraft.descSw : bookDraft.descEn).trim();
    const activeContent = (isSw ? bookDraft.contentSw : bookDraft.contentEn).trim();
    const defaultCat =
      sectionType === 'vitabu'
        ? isSw
          ? 'Kitabu'
          : 'Book'
        : sectionType === 'miongozo'
          ? isSw
            ? 'Mwongozo'
            : 'Guide'
          : isSw
            ? 'Makala'
            : 'Article';

    const rawBookImg = (bookDraft.imageUrl || '').trim();
    const normalizedBookImg = rawBookImg ? normalizeResultUrl(rawBookImg) : '';
    if (rawBookImg && !normalizedBookImg) {
      onNotify(
        isSw
          ? 'Kiungo cha picha si sahihi. Tumia https://... au pakia picha.'
          : 'Invalid image link. Use https://... or upload an image.',
        'error'
      );
      return;
    }

    const item: WebsiteLibraryItem = {
      id: editingBookId || `lib_${Date.now()}`,
      sectionType,
      ...(level ? { level } : {}),
      ...(className ? { className } : {}),
      titleSw: isSw ? activeTitle : bookDraft.titleSw.trim() || activeTitle,
      titleEn: isSw ? bookDraft.titleEn.trim() || activeTitle : activeTitle,
      categorySw: isSw
        ? activeCategory || defaultCat
        : bookDraft.categorySw.trim() || activeCategory || defaultCat,
      categoryEn: isSw
        ? bookDraft.categoryEn.trim() || activeCategory || defaultCat
        : activeCategory || defaultCat,
      descSw: isSw ? activeDesc : bookDraft.descSw.trim() || activeDesc,
      descEn: isSw ? bookDraft.descEn.trim() || activeDesc : activeDesc,
      contentSw: isSw ? activeContent : bookDraft.contentSw.trim() || activeContent,
      contentEn: isSw ? bookDraft.contentEn.trim() || activeContent : activeContent,
      url: normalizedBookUrl,
      ...(normalizedBookImg ? { imageUrl: normalizedBookImg } : {}),
      ...(bookDraft.fileId && bookDraft.fileUrl
        ? {
            fileId: bookDraft.fileId,
            fileName: bookDraft.fileName || 'document',
            fileSize: bookDraft.fileSize || 0,
            fileUrl: bookDraft.fileUrl,
            fileType: bookDraft.fileType || '',
          }
        : {}),
    };

    const nextLibrary = editingBookId
      ? settings.library.map((b) => (b.id === editingBookId ? item : b))
      : [item, ...settings.library];

    const ok = await persistSettings(
      { ...settings, library: nextLibrary },
      editingBookId
        ? lang === 'sw'
          ? 'Makala imesasishwa.'
          : 'Library item updated.'
        : lang === 'sw'
          ? 'Kitabu / makala imeongezwa kwenye Maktaba.'
          : 'Book / article added to Library.'
    );
    if (ok) {
      setBookDraft(EMPTY_BOOK);
      setEditingBookId(null);
    }
  };

  const handleCancelLibraryUpload = () => {
    uploadAbortRef.current?.abort();
    const pendingId = activeUploadIdRef.current;
    activeUploadIdRef.current = null;
    if (pendingId) {
      void fetch(`/api/admin/library-files/upload/${encodeURIComponent(pendingId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
      }).catch(() => {});
    }
  };

  const handleUploadLibraryFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size <= 0) {
      onNotify(lang === 'sw' ? 'Faili ni tupu.' : 'Selected file is empty.', 'error');
      return;
    }
    if (file.size > LIBRARY_MAX_UPLOAD_BYTES) {
      onNotify(
        lang === 'sw'
          ? 'Ukubwa wa faili usizidi 400 MB.'
          : 'File size must not exceed 400 MB.',
        'error'
      );
      return;
    }

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setUploadingBookFile(true);
    setUploadProgress({ percent: 0, uploadedBytes: 0, totalBytes: file.size });
    let createdUploadId: string | null = null;

    try {
      // 1. Initialize chunked upload session on Netfasta server
      const initRes = await fetch('/api/admin/library-files/init', {
        method: 'POST',
        credentials: 'include',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          fileName: file.name,
          totalSize: file.size,
        }),
      });
      const initJson = (await initRes.json().catch(() => ({}))) as {
        error?: string;
        uploadId?: string;
        chunkSize?: number;
      };
      if (!initRes.ok || !initJson.uploadId) {
        onNotify(
          initJson.error ||
            (lang === 'sw'
              ? 'Imeshindikana kuanzisha upakiaji wa faili kwenye seva ya Netfasta.'
              : 'Failed to start file upload on Netfasta server.'),
          'error'
        );
        return;
      }

      createdUploadId = initJson.uploadId;
      activeUploadIdRef.current = createdUploadId;
      const chunkSize =
        typeof initJson.chunkSize === 'number' && initJson.chunkSize >= 256 * 1024
          ? Math.min(initJson.chunkSize, 8 * 1024 * 1024)
          : LIBRARY_UPLOAD_CHUNK_BYTES;

      // 2. Stream binary chunks sequentially with automatic retry
      let offset = 0;
      while (offset < file.size) {
        if (controller.signal.aborted) {
          throw new DOMException('Aborted', 'AbortError');
        }
        const end = Math.min(offset + chunkSize, file.size);
        const blob = file.slice(offset, end);
        let chunkOk = false;
        let lastErr = '';

        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const chunkRes = await fetch(
              `/api/admin/library-files/chunk/${encodeURIComponent(createdUploadId)}?offset=${offset}`,
              {
                method: 'PUT',
                credentials: 'include',
                signal: controller.signal,
                headers: {
                  'Content-Type': 'application/octet-stream',
                  Authorization: `Bearer ${authToken}`,
                  'X-Requested-With': 'XMLHttpRequest',
                },
                body: blob,
              }
            );
            const chunkJson = (await chunkRes.json().catch(() => ({}))) as {
              error?: string;
              receivedBytes?: number;
            };
            if (chunkRes.ok) {
              offset = typeof chunkJson.receivedBytes === 'number' ? chunkJson.receivedBytes : end;
              chunkOk = true;
              break;
            }
            if (chunkRes.status === 409 && typeof chunkJson.receivedBytes === 'number') {
              offset = chunkJson.receivedBytes;
              chunkOk = true;
              break;
            }
            lastErr = chunkJson.error || `HTTP ${chunkRes.status}`;
            if (chunkRes.status >= 400 && chunkRes.status < 500 && chunkRes.status !== 408 && chunkRes.status !== 429) {
              break;
            }
          } catch (err) {
            if (controller.signal.aborted) throw err;
            lastErr = err instanceof Error ? err.message : String(err);
          }
          await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
        }

        if (!chunkOk) {
          throw new Error(lastErr || 'Chunk upload failed');
        }

        const pct = Math.min(99, Math.round((offset / file.size) * 100));
        setUploadProgress({
          percent: pct,
          uploadedBytes: offset,
          totalBytes: file.size,
        });
      }

      // 3. Finalize upload on Netfasta SSD
      const doneRes = await fetch(
        `/api/admin/library-files/complete/${encodeURIComponent(createdUploadId)}`,
        {
          method: 'POST',
          credentials: 'include',
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${authToken}`,
            'X-Requested-With': 'XMLHttpRequest',
          },
        }
      );
      const doneJson = (await doneRes.json().catch(() => ({}))) as {
        error?: string;
        file?: {
          fileId: string;
          fileName: string;
          fileSize: number;
          fileType: string;
          fileUrl: string;
        };
      };
      if (!doneRes.ok || !doneJson.file) {
        throw new Error(
          doneJson.error ||
            (lang === 'sw'
              ? 'Imeshindikana kukamilisha uhifadhi wa faili.'
              : 'Failed to finalize uploaded file.')
        );
      }

      const uploaded = doneJson.file;
      activeUploadIdRef.current = null;
      createdUploadId = null;
      setUploadProgress({ percent: 100, uploadedBytes: file.size, totalBytes: file.size });
      setBookDraft((p) => {
        const nextTitle = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        return {
          ...p,
          titleSw: p.titleSw || (lang === 'sw' ? nextTitle : ''),
          titleEn: p.titleEn || (lang === 'en' ? nextTitle : ''),
          fileId: uploaded.fileId,
          fileName: uploaded.fileName,
          fileSize: uploaded.fileSize,
          fileUrl: uploaded.fileUrl,
          fileType: uploaded.fileType,
        };
      });
      onNotify(
        lang === 'sw'
          ? `Faili limepakiwa kwenye Netfasta: ${uploaded.fileName} (${formatFileSize(uploaded.fileSize)}). Bonyeza "Ongeza kwenye Maktaba" au "Hifadhi Mabadiliko" kulichapisha.`
          : `File uploaded to Netfasta: ${uploaded.fileName} (${formatFileSize(uploaded.fileSize)}). Click "Add to Library" or "Update Item" to publish it.`,
        'success'
      );
    } catch (err) {
      if (createdUploadId) {
        void fetch(`/api/admin/library-files/upload/${encodeURIComponent(createdUploadId)}`, {
          method: 'DELETE',
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${authToken}`,
            'X-Requested-With': 'XMLHttpRequest',
          },
        }).catch(() => {});
      }
      if (controller.signal.aborted) {
        onNotify(lang === 'sw' ? 'Upakiaji umeghairiwa.' : 'Upload cancelled.', 'error');
      } else {
        onNotify(
          (err instanceof Error && err.message) ||
            (lang === 'sw'
              ? 'Hitilafu wakati wa kupakia faili.'
              : 'Error uploading file.'),
          'error'
        );
      }
    } finally {
      uploadAbortRef.current = null;
      activeUploadIdRef.current = null;
      setUploadingBookFile(false);
      setUploadProgress(null);
    }
  };

  const handleRemoveDraftFile = async () => {
    const prevId = bookDraft.fileId;
    const isSavedOnServer = prevId && !settings.library.some((b) => b.fileId === prevId);
    setBookDraft((p) => ({
      ...p,
      fileId: undefined,
      fileName: undefined,
      fileSize: undefined,
      fileUrl: undefined,
      fileType: undefined,
    }));
    if (isSavedOnServer && prevId) {
      void fetch(`/api/admin/library-files/${encodeURIComponent(prevId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
      }).catch(() => {});
    }
  };

  const handleDeleteBook = async (id: string) => {
    const target = settings.library.find((b) => b.id === id);
    const nextLibrary = settings.library.filter((b) => b.id !== id);
    const ok = await persistSettings(
      { ...settings, library: nextLibrary },
      lang === 'sw' ? 'Imeondolewa kwenye Maktaba.' : 'Removed from Library.'
    );
    if (ok && target?.fileId) {
      void fetch(`/api/admin/library-files/${encodeURIComponent(target.fileId)}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
      }).catch(() => {});
    }
    if (editingBookId === id) {
      setEditingBookId(null);
      setBookDraft(EMPTY_BOOK);
    }
  };

  const handleSaveResultLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const isSw = lang === 'sw';
    const activeTitle = (isSw ? resultDraft.titleSw : resultDraft.titleEn).trim();
    if (!activeTitle) {
      onNotify(
        isSw
          ? 'Andika kichwa cha link ya matokeo.'
          : 'Please enter a title for the results link.',
        'error'
      );
      return;
    }
    const cleanUrl = normalizeResultUrl(resultDraft.url);
    if (!cleanUrl) {
      onNotify(
        isSw
          ? 'Weka link sahihi (mfano: https://matokeo.necta.go.tz/... au /?parent=1).'
          : 'Please enter a valid URL (e.g. https://matokeo.necta.go.tz/... or /?parent=1).',
        'error'
      );
      return;
    }

    const resolvedYear =
      resultDraft.year.trim().replace(/[^0-9/\- ]/g, '').slice(0, 16) ||
      String(new Date().getFullYear());
    const finalActiveTitle = appendYearIfMissing(activeTitle, resolvedYear);
    const otherTitleRaw = (isSw ? resultDraft.titleEn : resultDraft.titleSw).trim();
    const finalOtherTitle = otherTitleRaw
      ? appendYearIfMissing(otherTitleRaw, resolvedYear)
      : finalActiveTitle;

    const activeSubtitle = (isSw ? resultDraft.subtitleSw : resultDraft.subtitleEn).trim();
    const otherSubtitleRaw = (isSw ? resultDraft.subtitleEn : resultDraft.subtitleSw).trim();

    const item: WebsiteResultLink = {
      id: editingResultId || `res_${Date.now()}`,
      category: resultDraft.category,
      titleSw: isSw ? finalActiveTitle : finalOtherTitle,
      titleEn: isSw ? finalOtherTitle : finalActiveTitle,
      subtitleSw: isSw ? activeSubtitle : otherSubtitleRaw || activeSubtitle,
      subtitleEn: isSw ? otherSubtitleRaw || activeSubtitle : activeSubtitle,
      year: resolvedYear,
      url: cleanUrl,
    };

    const currentLinks = Array.isArray(settings.resultLinks) ? settings.resultLinks : [];
    const nextLinks = editingResultId
      ? currentLinks.map((r) => (r.id === editingResultId ? item : r))
      : [item, ...currentLinks];

    const ok = await persistSettings(
      { ...settings, resultLinks: nextLinks },
      editingResultId
        ? lang === 'sw'
          ? 'Link ya matokeo imesasishwa.'
          : 'Results link updated.'
        : lang === 'sw'
          ? 'Link ya matokeo imeongezwa kwenye tovuti.'
          : 'Results link added to website.'
    );
    if (ok) {
      setResultDraft(EMPTY_RESULT_LINK);
      setEditingResultId(null);
    }
  };

  const handleDeleteResultLink = async (id: string) => {
    const currentLinks = Array.isArray(settings.resultLinks) ? settings.resultLinks : [];
    const nextLinks = currentLinks.filter((r) => r.id !== id);
    await persistSettings(
      { ...settings, resultLinks: nextLinks },
      lang === 'sw' ? 'Link ya matokeo imeondolewa.' : 'Results link removed.'
    );
    if (editingResultId === id) {
      setEditingResultId(null);
      setResultDraft(EMPTY_RESULT_LINK);
    }
  };

  const tabs: { id: PanelTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    {
      id: 'results',
      label: lang === 'sw' ? 'Link za Matokeo' : 'Results Links',
      icon: Award,
    },
    {
      id: 'notices',
      label: lang === 'sw' ? 'Matangazo & Notice' : 'Announcements & Notice',
      icon: Megaphone,
    },
    {
      id: 'images',
      label: lang === 'sw' ? 'Picha za Tovuti' : 'Website Images',
      icon: ImageIcon,
    },
    {
      id: 'contact',
      label: lang === 'sw' ? 'Mawasiliano' : 'Contact Info',
      icon: Phone,
    },
    {
      id: 'library',
      label: lang === 'sw' ? 'Maktaba / Vitabu' : 'Library / Books',
      icon: BookOpen,
    },
  ];

  if (loading) {
    return (
      <div className="flex items-center gap-2 py-6 text-sm text-slate-600 dark:text-slate-300">
        <Loader2 className="h-4 w-4 animate-spin" />
        <span>{lang === 'sw' ? 'Inapakia mipangilio ya tovuti...' : 'Loading website settings...'}</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
        {lang === 'sw'
          ? 'Dhibiti matangazo ya mfumo mzima, notice maalum, picha za ukurasa wa mbele, mawasiliano na vitabu/makala za Maktaba ya tovuti ya umma.'
          : 'Manage system-wide announcements, special notice banner, homepage images, contact details, and public Library books/articles.'}
      </p>

      {quotaExceeded && (
        <div className="rounded-xl border border-red-300 dark:border-red-500/40 bg-red-50 dark:bg-red-950/30 px-4 py-3 text-xs text-red-900 dark:text-red-100 leading-relaxed space-y-1">
          <div className="font-bold">
            {lang === 'sw'
              ? 'Kikomo cha bure cha Firebase Firestore kwa siku kimeisha (Quota exceeded)'
              : 'Daily free Firebase Firestore read quota exceeded'}
          </div>
          <p>
            {lang === 'sw'
              ? 'Data zako zilizohifadhiwa kwenye Cloud hazijafutwa — hazisomeki kwa muda hadi kikomo kiwekewe upya usiku wa manane (Saa za Pacific), au uboreshe mpango wako kwenye Firebase Console.'
              : 'Your saved Cloud data is not deleted — it is temporarily unreadable until the daily quota resets at midnight Pacific, or you upgrade the database plan in Firebase Console.'}
          </p>
          <a
            href="https://console.firebase.google.com/project/thin-exchange-s14dk/firestore/databases/ai-studio-mfumowamatokeoya-cbdcae15-270c-45db-8d0f-6213c60d97f4/data?openUpgradeDialog=true"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-bold underline text-red-800 dark:text-red-200 hover:opacity-80"
          >
            <span>{lang === 'sw' ? 'Fungua Firebase Console' : 'Open Firebase Console'}</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      )}

      <div className="rounded-xl border border-emerald-300/70 dark:border-emerald-500/35 bg-emerald-50/80 dark:bg-emerald-950/25 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-emerald-950 dark:text-emerald-100 leading-relaxed max-w-2xl">
          <span className="font-bold">
            {lang === 'sw' ? 'Hifadhi Kuu: Seva ya Netfasta.' : 'Primary Storage: Netfasta Server.'}
          </span>{' '}
          {lang === 'sw'
            ? 'Vitabu, faili kubwa (hadi 400 MB), link na mipangilio ya tovuti vinahifadhiwa moja kwa moja kwenye Netfasta. Firebase inatumika kwa barua pepe za Google (Sign-In) na nakala ya akiba (backup).'
            : 'Books, large files (up to 400 MB), links, and website settings are saved directly on Netfasta. Firebase handles Google email sign-in and optional backup.'}
        </div>
        {!cloudUser && (
          <button
            type="button"
            onClick={() => void handleConnectCloud()}
            disabled={connectingCloud}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-[#025C47] hover:bg-[#024838] text-white text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
          >
            {connectingCloud ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Cloud className="h-3.5 w-3.5" />
            )}
            <span>{lang === 'sw' ? 'Unganisha Google (Hiari)' : 'Connect Google (Optional)'}</span>
          </button>
        )}
      </div>

      {/* Segmented Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-[#061A16] border border-slate-200 dark:border-teal-500/25">
        {tabs.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-white dark:bg-[#0D3B32] text-[#025C47] dark:text-emerald-200 shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 0: Results Links (Matokeo) */}
      {tab === 'results' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSaveResultLink}
            className="rounded-xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/60 dark:bg-[#061A16]/70 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingResultId
                  ? lang === 'sw'
                    ? 'Hariri Link ya Matokeo'
                    : 'Edit Results Link'
                  : lang === 'sw'
                    ? 'Ongeza Link ya Matokeo (Msingi, Sekondari, Mkoa, Wilaya)'
                    : 'Add Results Link (Primary, Secondary, Region, District)'}
              </h4>
              {editingResultId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingResultId(null);
                    setResultDraft(EMPTY_RESULT_LINK);
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-300 cursor-pointer"
                >
                  {lang === 'sw' ? 'Ghairi' : 'Cancel'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {lang === 'sw' ? 'Aina ya Matokeo' : 'Results Category'}
                </label>
                <select
                  value={resultDraft.category}
                  onChange={(e) =>
                    setResultDraft((prev) => ({
                      ...prev,
                      category: e.target.value as WebsiteResultCategory,
                    }))
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-teal-500/30 bg-white dark:bg-[#0B2420] text-xs text-slate-900 dark:text-white"
                >
                  {RESULT_CATEGORY_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {lang === 'sw' ? opt.labelSw : opt.labelEn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {lang === 'sw' ? 'Mwaka (Hiari)' : 'Year (Optional)'}
                </label>
                <input
                  type="text"
                  value={resultDraft.year}
                  onChange={(e) =>
                    setResultDraft((prev) => ({ ...prev, year: e.target.value }))
                  }
                  placeholder="2026"
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-teal-500/30 bg-white dark:bg-[#0B2420] text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {lang === 'sw' ? 'Kichwa cha Matokeo *' : 'Results Title *'}
                </label>
                <input
                  type="text"
                  value={lang === 'sw' ? resultDraft.titleSw : resultDraft.titleEn}
                  onChange={(e) => {
                    const value = e.target.value;
                    setResultDraft((prev) =>
                      lang === 'sw' ? { ...prev, titleSw: value } : { ...prev, titleEn: value }
                    );
                  }}
                  placeholder={
                    lang === 'sw'
                      ? 'Mfano: Matokeo ya Darasa la VII (PSLE)'
                      : 'e.g. Standard VII Results (PSLE)'
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-teal-500/30 bg-white dark:bg-[#0B2420] text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                  {lang === 'sw' ? 'Maelezo Mafupi' : 'Short Description'}
                </label>
                <input
                  type="text"
                  value={lang === 'sw' ? resultDraft.subtitleSw : resultDraft.subtitleEn}
                  onChange={(e) => {
                    const value = e.target.value;
                    setResultDraft((prev) =>
                      lang === 'sw'
                        ? { ...prev, subtitleSw: value }
                        : { ...prev, subtitleEn: value }
                    );
                  }}
                  placeholder={
                    lang === 'sw'
                      ? 'Mfano: NECTA / Mock Mkoa wa Mwanza'
                      : 'e.g. NECTA / Mwanza Region Mock'
                  }
                  className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-teal-500/30 bg-white dark:bg-[#0B2420] text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {lang === 'sw' ? 'Link (URL) ya Matokeo *' : 'Results URL *'}
              </label>
              <input
                type="text"
                value={resultDraft.url}
                onChange={(e) =>
                  setResultDraft((prev) => ({ ...prev, url: e.target.value }))
                }
                placeholder="https://matokeo.necta.go.tz/... au /?parent=1"
                className="w-full h-9 px-3 rounded-lg border border-slate-300 dark:border-teal-500/30 bg-white dark:bg-[#0B2420] text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#025C47] hover:bg-[#024838] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : editingResultId ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>
                  {editingResultId
                    ? lang === 'sw'
                      ? 'Sasisha Link'
                      : 'Update Link'
                    : lang === 'sw'
                      ? 'Ongeza Link ya Matokeo'
                      : 'Add Results Link'}
                </span>
              </button>
            </div>
          </form>

          <div className="space-y-2">
            <h5 className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {lang === 'sw'
                ? `Link za Matokeo Zilizohifadhiwa (${(settings.resultLinks || []).length})`
                : `Saved Results Links (${(settings.resultLinks || []).length})`}
            </h5>
            {(settings.resultLinks || []).length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-300 dark:border-teal-500/30 bg-white/60 dark:bg-[#0B2420]/50 px-4 py-5 text-center text-xs text-slate-500 dark:text-slate-400">
                {lang === 'sw'
                  ? 'Hakuna link ya matokeo iliyoongezwa bado. Tumia fomu ya juu kuongeza link ya Msingi, Sekondari, Mkoa au Wilaya.'
                  : 'No results links added yet. Use the form above to add Primary, Secondary, Region, or District links.'}
              </div>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {(settings.resultLinks || []).map((item) => {
                  const cat =
                    RESULT_CATEGORY_OPTIONS.find((c) => c.id === item.category) ||
                    RESULT_CATEGORY_OPTIONS[4];
                  return (
                    <div
                      key={item.id}
                      className="rounded-lg border border-slate-200 dark:border-teal-500/20 bg-white dark:bg-[#0B2420] px-3 py-2.5 flex items-start justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-bold ${cat.badgeClass}`}
                          >
                            {lang === 'sw' ? cat.labelSw : cat.labelEn}
                          </span>
                          {item.year && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                              {item.year}
                            </span>
                          )}
                        </div>
                        <a
                          href={item.url}
                          target={item.url.startsWith('/') ? '_self' : '_blank'}
                          rel="noopener noreferrer"
                          className="block text-xs font-bold text-blue-700 dark:text-blue-400 hover:underline truncate"
                        >
                          {appendYearIfMissing(
                            lang === 'sw'
                              ? item.titleSw || item.titleEn
                              : item.titleEn || item.titleSw,
                            item.year || String(new Date().getFullYear())
                          )}
                        </a>
                        {(item.subtitleSw || item.subtitleEn) && (
                          <div className="robema-result-blink text-[11px] font-bold text-red-600 dark:text-red-400 line-clamp-1">
                            {lang === 'sw'
                              ? item.subtitleSw || item.subtitleEn
                              : item.subtitleEn || item.subtitleSw}
                          </div>
                        )}
                        <div className="text-[10.5px] text-blue-600 dark:text-blue-400/90 truncate font-mono">
                          {item.url}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <a
                          href={item.url}
                          target={item.url.startsWith('/') ? '_self' : '_blank'}
                          rel="noopener noreferrer"
                          aria-label={lang === 'sw' ? 'Fungua link' : 'Open link'}
                          className="p-1.5 rounded-md text-[#025C47] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingResultId(item.id);
                            setResultDraft({
                              ...item,
                              titleSw: item.titleSw || item.titleEn,
                              titleEn: item.titleEn || item.titleSw,
                              subtitleSw: item.subtitleSw || item.subtitleEn,
                              subtitleEn: item.subtitleEn || item.subtitleSw,
                            });
                          }}
                          aria-label={lang === 'sw' ? 'Hariri' : 'Edit'}
                          className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0F2E29] cursor-pointer"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteResultLink(item.id)}
                          aria-label={lang === 'sw' ? 'Futa' : 'Delete'}
                          className="p-1.5 rounded-md text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 1: Announcements & Special Notice */}
      {tab === 'notices' && (
        <div className="space-y-6">
          {/* Special Notice Banner */}
          <div className="rounded-xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/60 dark:bg-[#061A16]/70 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                {lang === 'sw' ? 'Notice Maalum ya Juu ya Tovuti' : 'Featured Website Notice Banner'}
              </h4>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-emerald-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.noticeBanner.enabled}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      noticeBanner: { ...prev.noticeBanner, enabled: e.target.checked },
                    }))
                  }
                  className="h-4 w-4 rounded accent-[#026C52]"
                />
                <span>{lang === 'sw' ? 'Onyesha kwenye tovuti' : 'Show on website'}</span>
              </label>
            </div>

            <div className="space-y-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>{lang === 'sw' ? 'Kichwa' : 'Title'}</span>
                <input
                  type="text"
                  value={
                    lang === 'sw'
                      ? settings.noticeBanner.titleSw
                      : settings.noticeBanner.titleEn
                  }
                  onChange={(e) => {
                    const value = e.target.value;
                    setSettings((prev) => ({
                      ...prev,
                      noticeBanner:
                        lang === 'sw'
                          ? { ...prev.noticeBanner, titleSw: value }
                          : { ...prev.noticeBanner, titleEn: value },
                    }));
                  }}
                  placeholder={
                    lang === 'sw'
                      ? 'Mfano: Usajili wa shule mpya umeanza'
                      : 'e.g. New school registration is open'
                  }
                  className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>{lang === 'sw' ? 'Maelezo' : 'Message'}</span>
                <textarea
                  rows={2}
                  value={
                    lang === 'sw'
                      ? settings.noticeBanner.bodySw
                      : settings.noticeBanner.bodyEn
                  }
                  onChange={(e) => {
                    const value = e.target.value;
                    setSettings((prev) => ({
                      ...prev,
                      noticeBanner:
                        lang === 'sw'
                          ? { ...prev.noticeBanner, bodySw: value }
                          : { ...prev.noticeBanner, bodyEn: value },
                    }));
                  }}
                  placeholder={
                    lang === 'sw'
                      ? 'Andika maelezo mafupi ya notice yatakayotembea juu ya tovuti...'
                      : 'Write the notice message to display and scroll on the website...'
                  }
                  className="rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  const isSw = lang === 'sw';
                  const activeTitle = (isSw
                    ? settings.noticeBanner.titleSw
                    : settings.noticeBanner.titleEn
                  ).trim();
                  const activeBody = (isSw
                    ? settings.noticeBanner.bodySw
                    : settings.noticeBanner.bodyEn
                  ).trim();
                  const nextSettings: WebsiteSettings = {
                    ...settings,
                    noticeBanner: {
                      ...settings.noticeBanner,
                      titleSw: isSw
                        ? activeTitle
                        : settings.noticeBanner.titleSw.trim() || activeTitle,
                      titleEn: isSw
                        ? settings.noticeBanner.titleEn.trim() || activeTitle
                        : activeTitle,
                      bodySw: isSw
                        ? activeBody
                        : settings.noticeBanner.bodySw.trim() || activeBody,
                      bodyEn: isSw
                        ? settings.noticeBanner.bodyEn.trim() || activeBody
                        : activeBody,
                    },
                  };
                  void persistSettings(nextSettings);
                }}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-gradient-to-r from-[#026C52] to-[#0D9488] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                <span>{lang === 'sw' ? 'Hifadhi Notice' : 'Save Notice'}</span>
              </button>
            </div>
          </div>

          {/* System-Wide Announcements Writer */}
          <form
            onSubmit={handlePostAnnouncement}
            className="rounded-xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/60 dark:bg-[#061A16]/70 p-4 space-y-3"
          >
            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
              {lang === 'sw'
                ? 'Andika Tangazo la Mfumo Mzima (TAARIFA MUHIMU)'
                : 'Post System-Wide Announcement'}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder={lang === 'sw' ? 'Kichwa cha tangazo...' : 'Announcement title...'}
                className="sm:col-span-2 h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
              />
              <select
                value={annPriority}
                onChange={(e) =>
                  setAnnPriority(e.target.value as 'normal' | 'important' | 'breaking')
                }
                className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
              >
                <option value="important">{lang === 'sw' ? 'Muhimu' : 'Important'}</option>
                <option value="breaking">{lang === 'sw' ? 'Dharura / Breaking' : 'Breaking'}</option>
                <option value="normal">{lang === 'sw' ? 'Kawaida' : 'Normal'}</option>
              </select>
            </div>
            <textarea
              rows={3}
              value={annBody}
              onChange={(e) => setAnnBody(e.target.value)}
              placeholder={
                lang === 'sw'
                  ? 'Andika ujumbe wa tangazo utakaonekana kwenye tovuti na ubao wa wazazi...'
                  : 'Write the announcement message for the website ticker and notice board...'
              }
              className="w-full rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />
            {/* Optional announcement image */}
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-teal-500/35 bg-white/80 dark:bg-[#0B2420]/60 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5 text-[#026C52] dark:text-emerald-300" />
                  <span>
                    {lang === 'sw' ? 'Picha ya Tangazo (Hiari)' : 'Announcement Image (Optional)'}
                  </span>
                </div>
                <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-semibold cursor-pointer">
                  {uploadingAnnImage ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {uploadingAnnImage
                      ? lang === 'sw'
                        ? 'Inapakia...'
                        : 'Uploading...'
                      : lang === 'sw'
                        ? 'Pakia Picha'
                        : 'Upload Image'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingAnnImage}
                    onChange={(e) => void handleUploadAnnImage(e)}
                    className="hidden"
                  />
                </label>
              </div>
              <input
                type="text"
                inputMode="url"
                value={annImageUrl}
                onChange={(e) => setAnnImageUrl(e.target.value)}
                placeholder={
                  lang === 'sw'
                    ? 'Au weka kiungo cha picha (hiari, mf. https://...)'
                    : 'Or paste image URL (optional, e.g. https://...)'
                }
                className="w-full h-8 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-2.5 text-[11.5px] text-slate-900 dark:text-white"
              />
              {annImageUrl.trim() && (
                <div className="flex items-center gap-3 pt-1">
                  <img
                    src={annImageUrl.trim()}
                    alt=""
                    className="h-14 w-20 rounded-lg object-cover border border-slate-200 dark:border-teal-500/30 bg-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setAnnImageUrl('')}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{lang === 'sw' ? 'Ondoa Picha' : 'Remove Image'}</span>
                  </button>
                </div>
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={postingAnn || uploadingAnnImage}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-[#DC2626] hover:bg-[#b91c1c] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {postingAnn ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plus className="h-3.5 w-3.5" />
                )}
                <span>{lang === 'sw' ? 'Chapisha Tangazo' : 'Publish Announcement'}</span>
              </button>
            </div>
          </form>

          {/* Existing Announcements List */}
          <div className="space-y-2">
            <h5 className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {lang === 'sw'
                ? `Matangazo Yaliyopo (${announcements.length})`
                : `Published Announcements (${announcements.length})`}
            </h5>
            {loadingAnns ? (
              <p className="text-xs text-slate-500">
                {lang === 'sw' ? 'Inapakia...' : 'Loading...'}
              </p>
            ) : announcements.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'sw'
                  ? 'Hakuna tangazo bado. Andika tangazo la kwanza hapo juu.'
                  : 'No announcements yet. Publish your first notice above.'}
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {announcements.map((ann) => (
                  <div
                    key={ann.id}
                    className="rounded-lg border border-slate-200 dark:border-teal-500/20 bg-white dark:bg-[#0B2420] px-3 py-2.5 flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {ann.imageUrl && (
                        <img
                          src={ann.imageUrl}
                          alt=""
                          className="h-11 w-14 rounded-md object-cover border border-slate-200 dark:border-teal-500/25 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {ann.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                          {ann.body}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleAnnouncement(ann)}
                        className={`px-2 py-1 rounded-md text-[11px] font-semibold cursor-pointer ${
                          ann.active
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200'
                            : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {ann.active ? (lang === 'sw' ? 'Wazi' : 'Live') : lang === 'sw' ? 'Zimwa' : 'Hidden'}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteAnnouncement(ann.id)}
                        aria-label={lang === 'sw' ? 'Futa tangazo' : 'Delete announcement'}
                        className="p-1.5 rounded-md text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: Website Images */}
      {tab === 'images' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(
              [
                {
                  key: 'heroImage' as const,
                  title: lang === 'sw' ? 'Picha ya Hero (Sehemu ya Juu)' : 'Hero Backdrop Image',
                  hint: lang === 'sw' ? 'Uwiano mzuri: 16:9 (PNG/JPG/WEBP)' : 'Best ratio: 16:9 (PNG/JPG/WEBP)',
                },
                {
                  key: 'aboutImage' as const,
                  title: lang === 'sw' ? 'Picha ya Kuhusu Sisi' : 'About Section Image',
                  hint: lang === 'sw' ? 'Uwiano mzuri: 4:3 (PNG/JPG/WEBP)' : 'Best ratio: 4:3 (PNG/JPG/WEBP)',
                },
              ]
            ).map((slot) => {
              const current = settings.images[slot.key];
              return (
                <div
                  key={slot.key}
                  className="rounded-xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/60 dark:bg-[#061A16]/70 p-4 space-y-3"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{slot.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{slot.hint}</div>
                  </div>
                  <div className="h-36 rounded-xl border border-dashed border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] overflow-hidden flex items-center justify-center">
                    {current ? (
                      <img
                        src={current}
                        alt={slot.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {lang === 'sw' ? 'Picha ya msingi ya mfumo inatumika' : 'Using default built-in image'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#09292B] hover:bg-[#0d3b3e] text-white text-xs font-semibold cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{lang === 'sw' ? 'Pakia Picha' : 'Upload Image'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          void handleImageUpload(slot.key, f);
                        }}
                      />
                    </label>
                    {current && (
                      <button
                        type="button"
                        onClick={() =>
                          setSettings((prev) => ({
                            ...prev,
                            images: { ...prev.images, [slot.key]: '' },
                          }))
                        }
                        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-300 dark:border-teal-500/35 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#0B2420] cursor-pointer"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        <span>{lang === 'sw' ? 'Rudisha ya Msingi' : 'Reset Default'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void persistSettings(
                  settings,
                  lang === 'sw' ? 'Picha za tovuti zimehifadhiwa.' : 'Website images saved.'
                )
              }
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-gradient-to-r from-[#026C52] to-[#0D9488] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              <span>{lang === 'sw' ? 'Hifadhi Picha' : 'Save Images'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: Contact Info */}
      {tab === 'contact' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void persistSettings(
              settings,
              lang === 'sw' ? 'Mawasiliano ya tovuti yamehifadhiwa.' : 'Website contact info saved.'
            );
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>{lang === 'sw' ? 'Simu ya Kwanza' : 'Primary Phone'}</span>
              <input
                type="tel"
                value={settings.contact.phone1}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    contact: { ...prev.contact, phone1: e.target.value },
                  }))
                }
                placeholder="0676625503"
                className="h-10 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>{lang === 'sw' ? 'Simu ya Pili' : 'Secondary Phone'}</span>
              <input
                type="tel"
                value={settings.contact.phone2}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    contact: { ...prev.contact, phone2: e.target.value },
                  }))
                }
                placeholder="0783432534"
                className="h-10 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>{lang === 'sw' ? 'Namba ya WhatsApp' : 'WhatsApp Number'}</span>
              <input
                type="tel"
                value={settings.contact.whatsapp}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    contact: { ...prev.contact, whatsapp: e.target.value },
                  }))
                }
                placeholder="0783432534"
                className="h-10 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>{lang === 'sw' ? 'Barua Pepe (hiari)' : 'Email (optional)'}</span>
              <input
                type="email"
                value={settings.contact.email}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    contact: { ...prev.contact, email: e.target.value },
                  }))
                }
                placeholder="info@robemamfumo.site"
                className="h-10 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-sm text-slate-900 dark:text-white"
              />
            </label>
            <label className="sm:col-span-2 flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>{lang === 'sw' ? 'Anwani / Mahali (hiari)' : 'Location / Address (optional)'}</span>
              <input
                type="text"
                value={settings.contact.address}
                onChange={(e) =>
                  setSettings((prev) => ({
                    ...prev,
                    contact: { ...prev.contact, address: e.target.value },
                  }))
                }
                placeholder={lang === 'sw' ? 'Mfano: Dar es Salaam, Tanzania' : 'e.g. Dar es Salaam, Tanzania'}
                className="h-10 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-sm text-slate-900 dark:text-white"
              />
            </label>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 h-10 px-5 rounded-xl bg-gradient-to-r from-[#026C52] to-[#0D9488] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              <span>{lang === 'sw' ? 'Hifadhi Mawasiliano' : 'Save Contact Info'}</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: Library / Books & Articles */}
      {tab === 'library' && (
        <div className="space-y-5">
          <form
            onSubmit={handleSaveBook}
            className="rounded-xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/60 dark:bg-[#061A16]/70 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingBookId
                  ? lang === 'sw'
                    ? 'Hariri Kitabu / Makala'
                    : 'Edit Book / Article'
                  : lang === 'sw'
                    ? 'Ongeza Kitabu au Makala kwenye Maktaba'
                    : 'Add Book or Article to Library'}
              </h4>
              {editingBookId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingBookId(null);
                    setBookDraft(EMPTY_BOOK);
                  }}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                >
                  {lang === 'sw' ? 'Ghairi' : 'Cancel'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                <span>{lang === 'sw' ? 'Kundi la Maktaba *' : 'Library Section *'}</span>
                <select
                  value={bookDraft.sectionType || 'vitabu'}
                  onChange={(e) => {
                    const nextType = e.target.value as WebsiteLibrarySectionType;
                    setBookDraft((p) => ({
                      ...p,
                      sectionType: nextType,
                      level: nextType === 'vitabu' ? p.level || 'primary' : undefined,
                      className: nextType === 'vitabu' ? p.className || '' : '',
                      categorySw:
                        nextType === 'vitabu'
                          ? 'Kitabu'
                          : nextType === 'miongozo'
                            ? 'Mwongozo'
                            : 'Makala',
                      categoryEn:
                        nextType === 'vitabu'
                          ? 'Book'
                          : nextType === 'miongozo'
                            ? 'Guide'
                            : 'Article',
                    }));
                  }}
                  className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-2.5 text-xs text-slate-900 dark:text-white"
                >
                  <option value="vitabu">{lang === 'sw' ? 'VITABU' : 'BOOKS'}</option>
                  <option value="makala">
                    {lang === 'sw' ? 'MAKALA MBALIMBALI' : 'ARTICLES'}
                  </option>
                  <option value="miongozo">
                    {lang === 'sw' ? 'MIONGOZO MBALIMBALI' : 'GUIDES'}
                  </option>
                </select>
              </label>

              {(bookDraft.sectionType || 'vitabu') === 'vitabu' && (
                <>
                  <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    <span>{lang === 'sw' ? 'Ngazi ya Shule' : 'School Level'}</span>
                    <select
                      value={bookDraft.level || 'primary'}
                      onChange={(e) => {
                        const nextLevel = e.target.value as WebsiteLibraryLevel;
                        setBookDraft((p) => ({
                          ...p,
                          level: nextLevel,
                          className: '',
                        }));
                      }}
                      className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-2.5 text-xs text-slate-900 dark:text-white"
                    >
                      <option value="primary">
                        {lang === 'sw' ? 'Vitabu vya Shule ya Msingi' : 'Primary School Books'}
                      </option>
                      <option value="secondary">
                        {lang === 'sw' ? 'Vitabu vya Sekondari' : 'Secondary School Books'}
                      </option>
                      <option value="general">
                        {lang === 'sw' ? 'Vitabu Vingine / Jumla' : 'Other / General Books'}
                      </option>
                    </select>
                  </label>

                  <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    <span>{lang === 'sw' ? 'Darasa / Kidato (hiari)' : 'Class / Form (optional)'}</span>
                    <input
                      type="text"
                      list="robema-library-class-list"
                      value={bookDraft.className || ''}
                      onChange={(e) => setBookDraft((p) => ({ ...p, className: e.target.value }))}
                      placeholder={
                        (bookDraft.level || 'primary') === 'secondary'
                          ? lang === 'sw'
                            ? 'Mfano: Kidato cha IV'
                            : 'e.g. Form IV'
                          : lang === 'sw'
                            ? 'Mfano: Darasa la IV'
                            : 'e.g. Standard IV'
                      }
                      className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-2.5 text-xs text-slate-900 dark:text-white"
                    />
                    <datalist id="robema-library-class-list">
                      {((bookDraft.level || 'primary') === 'secondary'
                        ? SECONDARY_CLASS_OPTIONS
                        : (bookDraft.level || 'primary') === 'primary'
                          ? PRIMARY_CLASS_OPTIONS
                          : [...PRIMARY_CLASS_OPTIONS, ...SECONDARY_CLASS_OPTIONS]
                      ).map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                  </label>
                </>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={lang === 'sw' ? bookDraft.titleSw : bookDraft.titleEn}
                onChange={(e) => {
                  const value = e.target.value;
                  setBookDraft((p) =>
                    lang === 'sw' ? { ...p, titleSw: value } : { ...p, titleEn: value }
                  );
                }}
                placeholder={
                  lang === 'sw' ? 'Kichwa cha Kitabu / Makala *' : 'Book / Article Title *'
                }
                className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={lang === 'sw' ? bookDraft.categorySw : bookDraft.categoryEn}
                onChange={(e) => {
                  const value = e.target.value;
                  setBookDraft((p) =>
                    lang === 'sw' ? { ...p, categorySw: value } : { ...p, categoryEn: value }
                  );
                }}
                placeholder={
                  lang === 'sw'
                    ? 'Lebo ndogo / Somo (mfano: Hisabati, Mwongozo 01)'
                    : 'Label / Subject (e.g. Mathematics, Guide 01)'
                }
                className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <input
              type="text"
              value={lang === 'sw' ? bookDraft.descSw : bookDraft.descEn}
              onChange={(e) => {
                const value = e.target.value;
                setBookDraft((p) =>
                  lang === 'sw' ? { ...p, descSw: value } : { ...p, descEn: value }
                );
              }}
              placeholder={lang === 'sw' ? 'Maelezo mafupi' : 'Short description'}
              className="w-full h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
            />

            <textarea
              rows={3}
              value={lang === 'sw' ? bookDraft.contentSw : bookDraft.contentEn}
              onChange={(e) => {
                const value = e.target.value;
                setBookDraft((p) =>
                  lang === 'sw' ? { ...p, contentSw: value } : { ...p, contentEn: value }
                );
              }}
              placeholder={
                lang === 'sw'
                  ? 'Maudhui kamili ya makala / kitabu...'
                  : 'Full content of article / book...'
              }
              className="w-full rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 py-2 text-xs text-slate-900 dark:text-white"
            />

            {/* Upload real file (Books, Articles, Guides) */}
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-teal-500/40 bg-white/80 dark:bg-[#0B2420]/70 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Upload className="h-3.5 w-3.5 text-[#026C52] dark:text-emerald-300" />
                  <span>
                    {lang === 'sw'
                      ? 'Pakia Faili la Kitabu / Makala / Mwongozo (hadi 400 MB — Netfasta)'
                      : 'Upload Book / Article / Guide File (max 400 MB — Netfasta)'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {uploadingBookFile && (
                    <button
                      type="button"
                      onClick={handleCancelLibraryUpload}
                      className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-red-300 dark:border-red-500/40 text-red-700 dark:text-red-300 text-[11px] font-semibold hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{lang === 'sw' ? 'Ghairi' : 'Cancel'}</span>
                    </button>
                  )}
                  <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#026C52] hover:bg-[#015540] text-white text-[11px] font-bold cursor-pointer">
                    {uploadingBookFile ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {uploadingBookFile
                        ? lang === 'sw'
                          ? `Inapakia ${uploadProgress?.percent ?? 0}%`
                          : `Uploading ${uploadProgress?.percent ?? 0}%`
                        : lang === 'sw'
                          ? 'Chagua Faili'
                          : 'Choose File'}
                    </span>
                    <input
                      type="file"
                      accept={LIBRARY_FILE_ACCEPT}
                      disabled={uploadingBookFile}
                      onChange={(e) => void handleUploadLibraryFile(e)}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
              {uploadingBookFile && uploadProgress && (
                <div className="space-y-1">
                  <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-[#026C52] transition-all duration-200"
                      style={{ width: `${uploadProgress.percent}%` }}
                    />
                  </div>
                  <div className="text-[10.5px] text-slate-600 dark:text-slate-300 tabular-nums">
                    {formatFileSize(uploadProgress.uploadedBytes)} / {formatFileSize(uploadProgress.totalBytes)} ({uploadProgress.percent}%)
                  </div>
                </div>
              )}
              <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
                {lang === 'sw'
                  ? 'Aina zinazokubaliwa: PDF, Word (.doc/.docx), Excel (.xls/.xlsx), PowerPoint (.ppt/.pptx), ODT, RTF, TXT, CSV, EPUB, PNG/JPG/WEBP hadi 400 MB. Faili linapakiwa kwa vipande salama moja kwa moja kwenye seva yako ya Netfasta.'
                  : 'Accepted: PDF, Word, Excel, PowerPoint, ODT, RTF, TXT, CSV, EPUB, PNG/JPG/WEBP up to 400 MB. Uploaded safely in chunks directly to your Netfasta server.'}
              </p>

              {bookDraft.fileUrl && bookDraft.fileName && (
                <div className="flex items-center justify-between gap-2 rounded-md border border-emerald-200 dark:border-emerald-700/50 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="h-4 w-4 text-[#026C52] dark:text-emerald-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                        {bookDraft.fileName}
                      </div>
                      <div className="text-[10px] text-slate-600 dark:text-slate-300">
                        {(bookDraft.fileType || 'FILE').toUpperCase()}
                        {bookDraft.fileSize ? ` · ${formatFileSize(bookDraft.fileSize)}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <a
                      href={bookDraft.fileUrl}
                      download={bookDraft.fileName}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded text-[10.5px] font-semibold text-[#026C52] dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
                    >
                      <Download className="h-3 w-3" />
                      <span>{lang === 'sw' ? 'Pakua' : 'Download'}</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => void handleRemoveDraftFile()}
                      aria-label={lang === 'sw' ? 'Ondoa faili' : 'Remove file'}
                      className="p-1 rounded text-red-600 hover:bg-red-100 dark:hover:bg-red-950/50 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Optional image for books, articles & guides */}
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-teal-500/40 bg-white/80 dark:bg-[#0B2420]/70 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5 text-[#026C52] dark:text-emerald-300" />
                  <span>
                    {lang === 'sw'
                      ? 'Picha ya Kitabu / Makala / Mwongozo (Hiari)'
                      : 'Cover / Article Image (Optional)'}
                  </span>
                </div>
                <label className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-[11px] font-semibold cursor-pointer">
                  {uploadingBookImage ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {uploadingBookImage
                      ? lang === 'sw'
                        ? 'Inapakia...'
                        : 'Uploading...'
                      : lang === 'sw'
                        ? 'Pakia Picha'
                        : 'Upload Image'}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    disabled={uploadingBookImage}
                    onChange={(e) => void handleUploadBookImage(e)}
                    className="hidden"
                  />
                </label>
              </div>
              <input
                type="text"
                inputMode="url"
                value={bookDraft.imageUrl || ''}
                onChange={(e) => setBookDraft((p) => ({ ...p, imageUrl: e.target.value }))}
                placeholder={
                  lang === 'sw'
                    ? 'Au weka kiungo cha picha (hiari, mf. https://...)'
                    : 'Or paste image URL (optional, e.g. https://...)'
                }
                className="w-full h-8 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-2.5 text-[11.5px] text-slate-900 dark:text-white"
              />
              {bookDraft.imageUrl && (
                <div className="flex items-center gap-3 pt-1">
                  <img
                    src={bookDraft.imageUrl}
                    alt=""
                    className="h-14 w-20 rounded-lg object-cover border border-slate-200 dark:border-teal-500/30 bg-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => setBookDraft((p) => ({ ...p, imageUrl: '' }))}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{lang === 'sw' ? 'Ondoa Picha' : 'Remove Image'}</span>
                  </button>
                </div>
              )}
            </div>

            <input
              type="text"
              inputMode="url"
              value={bookDraft.url}
              onChange={(e) => setBookDraft((p) => ({ ...p, url: e.target.value }))}
              placeholder={
                lang === 'sw'
                  ? 'Kiungo cha nje cha PDF / Google Drive (hiari, mfano: https://drive.google.com/...)'
                  : 'External PDF / Drive link (optional, e.g. https://drive.google.com/...)'
              }
              className="w-full h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving || uploadingBookFile || uploadingBookImage}
                className="inline-flex items-center gap-2 h-9 px-4 rounded-xl bg-gradient-to-r from-[#026C52] to-[#0D9488] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                <span>
                  {editingBookId
                    ? lang === 'sw'
                      ? 'Hifadhi Mabadiliko'
                      : 'Update Item'
                    : lang === 'sw'
                      ? 'Ongeza kwenye Maktaba'
                      : 'Add to Library'}
                </span>
              </button>
            </div>
          </form>

          <div className="space-y-2">
            <h5 className="text-xs font-bold text-slate-600 dark:text-slate-300">
              {lang === 'sw'
                ? `Vitu Vilivyomo kwenye Maktaba (${settings.library.length})`
                : `Library Items (${settings.library.length})`}
            </h5>
            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {settings.library.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-slate-200 dark:border-teal-500/20 bg-white dark:bg-[#0B2420] px-3 py-2.5 flex items-start justify-between gap-3"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    {item.imageUrl && (
                      <img
                        src={item.imageUrl}
                        alt=""
                        className="h-12 w-16 rounded-md object-cover border border-slate-200 dark:border-teal-500/25 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                    {(() => {
                      const sec = resolveLibrarySectionType(item);
                      const secLabel = lang === 'sw' ? LIBRARY_SECTION_LABELS[sec].sw : LIBRARY_SECTION_LABELS[sec].en;
                      const lvlLabel =
                        sec === 'vitabu' && item.level
                          ? lang === 'sw'
                            ? LIBRARY_LEVEL_LABELS[item.level].sw
                            : LIBRARY_LEVEL_LABELS[item.level].en
                          : '';
                      const subLabel =
                        lang === 'sw'
                          ? item.categorySw || item.categoryEn
                          : item.categoryEn || item.categorySw;
                      return (
                        <div className="text-[11px] font-semibold text-[#025C47] dark:text-emerald-300">
                          {secLabel}
                          {lvlLabel ? ` · ${lvlLabel}` : ''}
                          {sec === 'vitabu' && item.className ? ` · ${item.className}` : ''}
                          {subLabel ? ` · ${subLabel}` : ''}
                        </div>
                      );
                    })()}
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {lang === 'sw'
                        ? item.titleSw || item.titleEn
                        : item.titleEn || item.titleSw}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                      {lang === 'sw'
                        ? item.descSw || item.descEn
                        : item.descEn || item.descSw}
                    </div>
                    {item.fileUrl && item.fileName && (
                      <div className="mt-1 inline-flex items-center gap-1.5 text-[10.5px] font-semibold text-[#026C52] dark:text-emerald-300">
                        <FileText className="h-3 w-3 shrink-0" />
                        <span className="truncate max-w-[200px]">{item.fileName}</span>
                        {item.fileSize ? (
                          <span className="text-slate-500 dark:text-slate-400 font-normal">
                            ({formatFileSize(item.fileSize)})
                          </span>
                        ) : null}
                      </div>
                    )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {item.fileUrl && (
                      <a
                        href={item.fileUrl}
                        download={item.fileName || undefined}
                        aria-label={lang === 'sw' ? 'Pakua faili' : 'Download file'}
                        className="p-1.5 rounded-md text-[#026C52] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        const sec = resolveLibrarySectionType(item);
                        setEditingBookId(item.id);
                        setBookDraft({
                          ...item,
                          sectionType: sec,
                          level: sec === 'vitabu' ? item.level || 'primary' : undefined,
                          className: sec === 'vitabu' ? item.className || '' : '',
                          titleSw: item.titleSw || item.titleEn,
                          titleEn: item.titleEn || item.titleSw,
                          categorySw: item.categorySw || item.categoryEn,
                          categoryEn: item.categoryEn || item.categorySw,
                          descSw: item.descSw || item.descEn,
                          descEn: item.descEn || item.descSw,
                          contentSw: item.contentSw || item.contentEn,
                          contentEn: item.contentEn || item.contentSw,
                          imageUrl: item.imageUrl || '',
                        });
                      }}
                      aria-label={lang === 'sw' ? 'Hariri' : 'Edit'}
                      className="p-1.5 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#0F2E29] cursor-pointer"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteBook(item.id)}
                      aria-label={lang === 'sw' ? 'Futa' : 'Delete'}
                      className="p-1.5 rounded-md text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
