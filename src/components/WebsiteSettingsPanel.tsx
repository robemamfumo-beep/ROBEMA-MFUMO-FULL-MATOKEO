import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { Lang } from '../i18n/translations';
import {
  DEFAULT_WEBSITE_SETTINGS,
  WebsiteLibraryItem,
  WebsiteSettings,
} from '../types/website';

interface ServerAnnouncementSummary {
  id: string;
  title: string;
  body: string;
  audience: 'parents' | 'teachers' | 'all';
  priority: 'normal' | 'important' | 'breaking';
  schoolId: string | null;
  schoolName?: string;
  active: boolean;
  createdAt: string;
}

interface WebsiteSettingsPanelProps {
  lang: Lang;
  authToken: string;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type PanelTab = 'notices' | 'images' | 'contact' | 'library';

async function compressImageFile(file: File, maxWidth = 1440, quality = 0.82): Promise<string> {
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
  titleSw: '',
  titleEn: '',
  categorySw: 'Makala',
  categoryEn: 'Article',
  descSw: '',
  descEn: '',
  contentSw: '',
  contentEn: '',
  url: '',
};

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
  const [postingAnn, setPostingAnn] = useState(false);

  // Library item editor
  const [bookDraft, setBookDraft] = useState<WebsiteLibraryItem>(EMPTY_BOOK);
  const [editingBookId, setEditingBookId] = useState<string | null>(null);

  const loadSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/public/website-settings', {
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const data = (await res.json()) as { settings?: WebsiteSettings };
        if (data.settings) setSettings(data.settings);
      }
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
      const res = await fetch('/api/admin/website-settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(nextSettings),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        settings?: WebsiteSettings;
        error?: string;
      };
      if (!res.ok || !data.settings) {
        onNotify(
          data.error ||
            (lang === 'sw'
              ? 'Imeshindikana kuhifadhi mipangilio ya tovuti.'
              : 'Could not save website settings.'),
          'error'
        );
        return false;
      }
      setSettings(data.settings);
      onNotify(
        successMsg ||
          (lang === 'sw'
            ? 'Mipangilio ya tovuti imehifadhiwa.'
            : 'Website settings saved successfully.'),
        'success'
      );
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
    const titleSw = bookDraft.titleSw.trim();
    const titleEn = bookDraft.titleEn.trim() || titleSw;
    if (!titleSw && !titleEn) {
      onNotify(
        lang === 'sw'
          ? 'Weka kichwa cha kitabu au makala.'
          : 'Enter a book or article title.',
        'error'
      );
      return;
    }

    const item: WebsiteLibraryItem = {
      id: editingBookId || `lib_${Date.now()}`,
      titleSw: titleSw || titleEn,
      titleEn,
      categorySw: bookDraft.categorySw.trim() || 'Makala',
      categoryEn: bookDraft.categoryEn.trim() || 'Article',
      descSw: bookDraft.descSw.trim(),
      descEn: bookDraft.descEn.trim(),
      contentSw: bookDraft.contentSw.trim(),
      contentEn: bookDraft.contentEn.trim(),
      url: bookDraft.url.trim(),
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

  const handleDeleteBook = async (id: string) => {
    const nextLibrary = settings.library.filter((b) => b.id !== id);
    await persistSettings(
      { ...settings, library: nextLibrary },
      lang === 'sw' ? 'Imeondolewa kwenye Maktaba.' : 'Removed from Library.'
    );
    if (editingBookId === id) {
      setEditingBookId(null);
      setBookDraft(EMPTY_BOOK);
    }
  };

  const tabs: { id: PanelTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>{lang === 'sw' ? 'Kichwa (Kiswahili)' : 'Title (Kiswahili)'}</span>
                <input
                  type="text"
                  value={settings.noticeBanner.titleSw}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      noticeBanner: { ...prev.noticeBanner, titleSw: e.target.value },
                    }))
                  }
                  placeholder="Mfano: Usajili wa shule mpya umeanza"
                  className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>{lang === 'sw' ? 'Kichwa (English)' : 'Title (English)'}</span>
                <input
                  type="text"
                  value={settings.noticeBanner.titleEn}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      noticeBanner: { ...prev.noticeBanner, titleEn: e.target.value },
                    }))
                  }
                  placeholder="e.g. New school registration is open"
                  className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>{lang === 'sw' ? 'Maelezo (Kiswahili)' : 'Message (Kiswahili)'}</span>
                <textarea
                  rows={2}
                  value={settings.noticeBanner.bodySw}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      noticeBanner: { ...prev.noticeBanner, bodySw: e.target.value },
                    }))
                  }
                  className="rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </label>
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>{lang === 'sw' ? 'Maelezo (English)' : 'Message (English)'}</span>
                <textarea
                  rows={2}
                  value={settings.noticeBanner.bodyEn}
                  onChange={(e) =>
                    setSettings((prev) => ({
                      ...prev,
                      noticeBanner: { ...prev.noticeBanner, bodyEn: e.target.value },
                    }))
                  }
                  className="rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => void persistSettings(settings)}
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
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={postingAnn}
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
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {ann.title}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                        {ann.body}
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={bookDraft.titleSw}
                onChange={(e) => setBookDraft((p) => ({ ...p, titleSw: e.target.value }))}
                placeholder={lang === 'sw' ? 'Kichwa (Kiswahili) *' : 'Title (Kiswahili) *'}
                className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={bookDraft.titleEn}
                onChange={(e) => setBookDraft((p) => ({ ...p, titleEn: e.target.value }))}
                placeholder={lang === 'sw' ? 'Kichwa (English)' : 'Title (English)'}
                className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={bookDraft.categorySw}
                onChange={(e) => setBookDraft((p) => ({ ...p, categorySw: e.target.value }))}
                placeholder={lang === 'sw' ? 'Aina (mfano: Kitabu, Makala, Mwongozo)' : 'Category (Swahili)'}
                className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={bookDraft.categoryEn}
                onChange={(e) => setBookDraft((p) => ({ ...p, categoryEn: e.target.value }))}
                placeholder={lang === 'sw' ? 'Aina (English, e.g. Book, Guide)' : 'Category (English)'}
                className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={bookDraft.descSw}
                onChange={(e) => setBookDraft((p) => ({ ...p, descSw: e.target.value }))}
                placeholder={lang === 'sw' ? 'Maelezo mafupi (Kiswahili)' : 'Short description (Swahili)'}
                className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={bookDraft.descEn}
                onChange={(e) => setBookDraft((p) => ({ ...p, descEn: e.target.value }))}
                placeholder={lang === 'sw' ? 'Maelezo mafupi (English)' : 'Short description (English)'}
                className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <textarea
                rows={3}
                value={bookDraft.contentSw}
                onChange={(e) => setBookDraft((p) => ({ ...p, contentSw: e.target.value }))}
                placeholder={
                  lang === 'sw' ? 'Maudhui kamili ya makala / kitabu (Kiswahili)...' : 'Full content (Swahili)...'
                }
                className="rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <textarea
                rows={3}
                value={bookDraft.contentEn}
                onChange={(e) => setBookDraft((p) => ({ ...p, contentEn: e.target.value }))}
                placeholder={
                  lang === 'sw' ? 'Maudhui kamili (English)...' : 'Full content (English)...'
                }
                className="rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <input
              type="url"
              value={bookDraft.url}
              onChange={(e) => setBookDraft((p) => ({ ...p, url: e.target.value }))}
              placeholder={
                lang === 'sw'
                  ? 'Kiungo cha PDF / Google Drive (hiari, https://...)'
                  : 'External PDF / Drive link (optional, https://...)'
              }
              className="w-full h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] px-3 text-xs text-slate-900 dark:text-white"
            />

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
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
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-[#025C47] dark:text-emerald-300">
                      {lang === 'sw' ? item.categorySw : item.categoryEn}
                    </div>
                    <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {lang === 'sw' ? item.titleSw : item.titleEn}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">
                      {lang === 'sw' ? item.descSw : item.descEn}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBookId(item.id);
                        setBookDraft(item);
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
