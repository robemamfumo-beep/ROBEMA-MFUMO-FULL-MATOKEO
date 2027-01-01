import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Loader2,
  Megaphone,
  Plus,
  Radio,
  RefreshCw,
  School,
  Send,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  AnnouncementAudience,
  AnnouncementPriority,
  AnnouncementRecord,
  AuthUser,
  SchoolSummary,
} from '../types/school';
import type { Lang } from '../i18n/translations';

interface AnnouncementsPageProps {
  lang: Lang;
  authUser: AuthUser;
  schools: SchoolSummary[];
  onRefreshFeed?: () => void;
}

type FilterTab = 'all' | 'parents' | 'teachers' | 'breaking';

function formatDate(iso: string, lang: Lang): string {
  try {
    return new Date(iso).toLocaleString(lang === 'sw' ? 'sw-TZ' : 'en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const AnnouncementsPage: React.FC<AnnouncementsPageProps> = ({
  lang,
  authUser,
  schools,
  onRefreshFeed,
}) => {
  const isSuperAdmin = authUser.role === 'super_admin';
  const [items, setItems] = useState<AnnouncementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<AnnouncementAudience>('all');
  const [priority, setPriority] = useState<AnnouncementPriority>('important');
  const [schoolId, setSchoolId] = useState<string>(isSuperAdmin ? 'ALL' : authUser.schoolId || '');
  const [imageUrl, setImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [active, setActive] = useState(true);

  const loadAnnouncements = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/announcements?mode=manage', {
        credentials: 'include',
        cache: 'no-store',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({
          type: 'err',
          text:
            data?.error ||
            (lang === 'sw'
              ? 'Imeshindikana kupakia matangazo.'
              : 'Failed to load announcements.'),
        });
        setItems([]);
      } else {
        setItems(Array.isArray(data?.announcements) ? data.announcements : []);
      }
    } catch {
      setNotice({
        type: 'err',
        text:
          lang === 'sw'
            ? 'Hitilafu ya mtandao wakati wa kupakia matangazo.'
            : 'Network error while loading announcements.',
      });
    } finally {
      setLoading(false);
    }
  }, [lang]);

  useEffect(() => {
    void loadAnnouncements();
  }, [loadAnnouncements]);

  useEffect(() => {
    const handler = () => {
      void loadAnnouncements();
    };
    window.addEventListener('robema-announcements-updated', handler);
    return () => window.removeEventListener('robema-announcements-updated', handler);
  }, [loadAnnouncements]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setBody('');
    setAudience('all');
    setPriority('important');
    setSchoolId(isSuperAdmin ? 'ALL' : authUser.schoolId || '');
    setImageUrl('');
    setActive(true);
  };

  const handleEdit = (item: AnnouncementRecord) => {
    setEditingId(item.id);
    setTitle(item.title);
    setBody(item.body);
    setAudience(item.audience);
    setPriority(item.priority);
    setSchoolId(isSuperAdmin ? item.schoolId || 'ALL' : authUser.schoolId || '');
    setImageUrl(item.imageUrl || '');
    setActive(item.active);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      setNotice({
        type: 'err',
        text: lang === 'sw' ? 'Tumia picha ya PNG, JPG au WEBP pekee.' : 'Use PNG, JPG, or WEBP only.',
      });
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setNotice({
        type: 'err',
        text: lang === 'sw' ? 'Ukubwa wa picha usizidi 8 MB.' : 'Image must be 8 MB or smaller.',
      });
      return;
    }
    setUploadingImage(true);
    setNotice(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error(lang === 'sw' ? 'Imeshindikana kusoma picha.' : 'Failed to read image.'));
        reader.onload = () => {
          const img = new Image();
          img.onerror = () => reject(new Error(lang === 'sw' ? 'Picha haijasomeka.' : 'Invalid image file.'));
          img.onload = () => {
            const maxWidth = 1280;
            const scale = img.width > maxWidth ? maxWidth / img.width : 1;
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * scale));
            canvas.height = Math.max(1, Math.round(img.height * scale));
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              reject(new Error('Canvas error'));
              return;
            }
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            resolve(canvas.toDataURL('image/jpeg', 0.8));
          };
          img.src = String(reader.result || '');
        };
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/media/upload-image', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ fileName: file.name || 'notice.jpg', dataBase64: dataUrl }),
      });
      const data = (await res.json().catch(() => ({}))) as { imageUrl?: string; error?: string };
      if (!res.ok || !data.imageUrl) {
        setNotice({
          type: 'err',
          text: data.error || (lang === 'sw' ? 'Imeshindikana kupakia picha.' : 'Failed to upload image.'),
        });
        return;
      }
      setImageUrl(data.imageUrl);
      setNotice({
        type: 'ok',
        text: lang === 'sw' ? 'Picha imepakiwa kikamilifu.' : 'Image uploaded successfully.',
      });
    } catch (err) {
      setNotice({
        type: 'err',
        text: err instanceof Error ? err.message : lang === 'sw' ? 'Hitilafu ya kupakia picha.' : 'Image upload error.',
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const trimmedTitle = title.trim();
    const trimmedBody = body.trim();
    if (trimmedTitle.length < 3 || trimmedBody.length < 3) {
      setNotice({
        type: 'err',
        text:
          lang === 'sw'
            ? 'Tafadhali weka kichwa cha tangazo na maelezo kamili (angalau herufi 3).'
            : 'Please enter a valid title and message (at least 3 characters).',
      });
      return;
    }

    setSaving(true);
    try {
      const url = editingId ? `/api/announcements/${encodeURIComponent(editingId)}` : '/api/announcements';
      const method = editingId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: trimmedTitle,
          body: trimmedBody,
          audience,
          priority,
          active,
          imageUrl: imageUrl.trim(),
          ...(isSuperAdmin ? { schoolId } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({
          type: 'err',
          text:
            data?.error ||
            (lang === 'sw' ? 'Imeshindikana kuhifadhi tangazo.' : 'Failed to save announcement.'),
        });
        return;
      }

      setNotice({
        type: 'ok',
        text: editingId
          ? lang === 'sw'
            ? 'Tangazo limesasishwa kikamilifu.'
            : 'Announcement updated successfully.'
          : lang === 'sw'
            ? 'Tangazo limechapishwa kikamilifu!'
            : 'Announcement published successfully!',
      });
      resetForm();
      await loadAnnouncements();
      onRefreshFeed?.();
    } catch {
      setNotice({
        type: 'err',
        text: lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item: AnnouncementRecord) => {
    setBusyId(item.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/announcements/${encodeURIComponent(item.id)}`, {
        method: 'PUT',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: !item.active }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({
          type: 'err',
          text: data?.error || (lang === 'sw' ? 'Imeshindikana kubadili hali.' : 'Failed to update status.'),
        });
        return;
      }
      await loadAnnouncements();
      onRefreshFeed?.();
    } catch {
      setNotice({
        type: 'err',
        text: lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/announcements/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setNotice({
          type: 'err',
          text: data?.error || (lang === 'sw' ? 'Imeshindikana kufuta tangazo.' : 'Failed to delete announcement.'),
        });
        return;
      }
      if (editingId === id) resetForm();
      setConfirmDeleteId(null);
      setNotice({
        type: 'ok',
        text: lang === 'sw' ? 'Tangazo limefutwa.' : 'Announcement deleted.',
      });
      await loadAnnouncements();
      onRefreshFeed?.();
    } catch {
      setNotice({
        type: 'err',
        text: lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (filterTab === 'parents') return item.audience === 'parents' || item.audience === 'all';
      if (filterTab === 'teachers') return item.audience === 'teachers' || item.audience === 'all';
      if (filterTab === 'breaking') return item.priority === 'breaking';
      return true;
    });
  }, [items, filterTab]);

  const stats = useMemo(() => {
    return {
      total: items.length,
      activeCount: items.filter((a) => a.active).length,
      breakingCount: items.filter((a) => a.active && a.priority === 'breaking').length,
      parentsCount: items.filter((a) => a.active && (a.audience === 'parents' || a.audience === 'all')).length,
    };
  }, [items]);

  const audienceLabel = (aud: AnnouncementAudience) => {
    if (aud === 'parents') return lang === 'sw' ? 'Wazazi' : 'Parents';
    if (aud === 'teachers') return lang === 'sw' ? 'Walimu' : 'Teachers';
    return lang === 'sw' ? 'Wazazi & Walimu' : 'Parents & Teachers';
  };

  const priorityLabel = (prio: AnnouncementPriority) => {
    if (prio === 'breaking') return 'BREAKING NEWS';
    if (prio === 'important') return lang === 'sw' ? 'Muhimu' : 'Important';
    return lang === 'sw' ? 'Kawaida' : 'Normal';
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="overflow-hidden rounded-2xl border border-blue-500/30 bg-gradient-to-r from-[#0A192F] via-[#0F2A4D] to-[#0A192F] p-5 text-white shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-400/30 bg-sky-500/15 px-3 py-1 text-[11px] font-bold text-sky-200">
              <Megaphone className="h-3.5 w-3.5" />
              {isSuperAdmin
                ? lang === 'sw'
                  ? 'Usimamizi wa Matangazo — Admin Mkuu'
                  : 'Announcements Center — Super Admin'
                : lang === 'sw'
                  ? `Matangazo ya Shule — ${authUser.schoolName || ''}`
                  : `School Announcements — ${authUser.schoolName || ''}`}
            </div>
            <h1 className="text-xl font-extrabold tracking-tight sm:text-2xl">
              {lang === 'sw' ? 'Ubao wa Matangazo & Breaking News' : 'Notice Board & Breaking News'}
            </h1>
            <p className="max-w-2xl text-xs text-sky-100/85 sm:text-sm">
              {lang === 'sw'
                ? 'Chapisha matangazo yanayoonekana moja kwa moja kwenye ukurasa wa Wazazi na kama mstari unaotembea juu (Breaking News) kwa Walimu.'
                : 'Publish notices that appear directly on the Parent Portal notice board and as a scrolling Breaking News ticker for teachers.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAnnouncements()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-white/20"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {lang === 'sw' ? 'Onyesha Upya' : 'Refresh'}
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-200/80">
              {lang === 'sw' ? 'Jumla ya Matangazo' : 'Total Notices'}
            </div>
            <div className="mt-0.5 text-lg font-black text-white">{stats.total}</div>
          </div>
          <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
              {lang === 'sw' ? 'Yanayoonekana Sasa' : 'Currently Active'}
            </div>
            <div className="mt-0.5 text-lg font-black text-emerald-300">{stats.activeCount}</div>
          </div>
          <div className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-rose-200">
              {lang === 'sw' ? 'Breaking News' : 'Breaking News'}
            </div>
            <div className="mt-0.5 text-lg font-black text-rose-300">{stats.breakingCount}</div>
          </div>
          <div className="rounded-xl border border-sky-400/25 bg-sky-500/10 px-3.5 py-2.5">
            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-200">
              {lang === 'sw' ? 'Kwa Wazazi' : 'For Parents'}
            </div>
            <div className="mt-0.5 text-lg font-black text-sky-300">{stats.parentsCount}</div>
          </div>
        </div>
      </div>

      {/* Status Notice */}
      {notice && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-semibold ${
            notice.type === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/40 dark:bg-rose-950/40 dark:text-rose-200'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" />
            )}
            {notice.text}
          </span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="rounded-lg p-1 hover:bg-black/10"
            aria-label={lang === 'sw' ? 'Funga' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Compose / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-900 dark:text-white">
            {editingId ? (
              <>
                <Edit3 className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                {lang === 'sw' ? 'Hariri Tangazo' : 'Edit Announcement'}
              </>
            ) : (
              <>
                <Plus className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                {lang === 'sw' ? 'Andika Tangazo Jipya' : 'Write New Announcement'}
              </>
            )}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {lang === 'sw' ? 'Ghairi Kuhariri' : 'Cancel Edit'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
            <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
              {lang === 'sw' ? 'Kichwa cha Tangazo' : 'Announcement Title'}
            </label>
            <input
              type="text"
              maxLength={160}
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                lang === 'sw'
                  ? 'Mfano: Matokeo ya Muhula wa Kwanza Yametangazwa Rasmi'
                  : 'Example: Term 1 Results Have Been Officially Published'
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="md:col-span-2">
            <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
              {lang === 'sw' ? 'Ujumbe Kamili wa Tangazo' : 'Full Announcement Message'}
            </label>
            <textarea
              rows={3}
              maxLength={1500}
              required
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={
                lang === 'sw'
                  ? 'Andika maelezo yote ya tangazo kwa uwazi hapa...'
                  : 'Write the full notice details clearly here...'
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            <div className="mt-1 text-right text-[11px] text-slate-400">
              {body.length} / 1500
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
              {lang === 'sw' ? 'Walengwa (Nani Aone?)' : 'Audience'}
            </label>
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="all">
                {lang === 'sw' ? 'Wazazi na Walimu Wote' : 'Parents & Teachers (All)'}
              </option>
              <option value="parents">
                {lang === 'sw' ? 'Wazazi Pekee (Ubao wa Matangazo)' : 'Parents Only (Notice Board)'}
              </option>
              <option value="teachers">
                {lang === 'sw' ? 'Walimu Pekee (Mstari wa Juu)' : 'Teachers Only (Top Ticker)'}
              </option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
              {lang === 'sw' ? 'Kipaumbele / Aina' : 'Priority'}
            </label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as AnnouncementPriority)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="breaking">
                {lang === 'sw' ? 'Breaking News (Inatembea Juu)' : 'Breaking News (Scrolling Top)'}
              </option>
              <option value="important">{lang === 'sw' ? 'Muhimu' : 'Important'}</option>
              <option value="normal">{lang === 'sw' ? 'Kawaida' : 'Normal'}</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-300">
              {lang === 'sw' ? 'Shule Husika' : 'Target School'}
            </label>
            {isSuperAdmin ? (
              <select
                value={schoolId}
                onChange={(e) => setSchoolId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="ALL">
                  {lang === 'sw' ? 'Shule Zote (Tangazo la Jumla)' : 'All Schools (Global)'}
                </option>
                {schools.map((sch) => (
                  <option key={sch.id} value={sch.id}>
                    {sch.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <School className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                {authUser.schoolName || authUser.schoolId}
              </div>
            )}
          </div>

          <div className="flex items-end">
            <label className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-700 dark:bg-slate-800/60">
              <div>
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {lang === 'sw' ? 'Onyesha Tangazo Sasa' : 'Publish Immediately'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {active
                    ? lang === 'sw'
                      ? 'Litaonekana mara moja'
                      : 'Visible right away'
                    : lang === 'sw'
                      ? 'Litahifadhiwa kama rasimu'
                      : 'Saved as paused'}
                </div>
              </div>
              <input
                type="checkbox"
                checked={active}
                onChange={(e) => setActive(e.target.checked)}
                className="h-4 w-4 accent-blue-600"
              />
            </label>
          </div>
          {/* Optional Announcement Image */}
          <div className="md:col-span-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5 space-y-2.5 dark:border-slate-700 dark:bg-slate-950/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                <ImageIcon className="h-4 w-4 text-blue-600 dark:text-sky-400" />
                <span>
                  {lang === 'sw' ? 'Picha ya Tangazo (Hiari)' : 'Announcement Image (Optional)'}
                </span>
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-slate-700">
                {uploadingImage ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5" />
                )}
                <span>
                  {uploadingImage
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
                  disabled={uploadingImage}
                  onChange={(e) => void handleUploadImage(e)}
                  className="hidden"
                />
              </label>
            </div>
            <input
              type="text"
              inputMode="url"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              placeholder={
                lang === 'sw'
                  ? 'Au weka kiungo cha picha (hiari, mfano: https://...)'
                  : 'Or paste image URL (optional, e.g. https://...)'
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            {imageUrl.trim() && (
              <div className="flex items-center gap-3 pt-1">
                <img
                  src={imageUrl.trim()}
                  alt=""
                  className="h-16 w-24 rounded-lg border border-slate-200 object-cover dark:border-slate-700"
                />
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>{lang === 'sw' ? 'Ondoa Picha' : 'Remove Image'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button
            type="submit"
            disabled={saving || uploadingImage}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-500 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {editingId
              ? lang === 'sw'
                ? 'Hifadhi Mabadiliko'
                : 'Save Changes'
              : lang === 'sw'
                ? 'Chapisha Tangazo'
                : 'Publish Announcement'}
          </button>
        </div>
      </form>

      {/* Filter Tabs & Posted List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
            {lang === 'sw' ? 'Matangazo Yaliyochapishwa' : 'Posted Announcements'}
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: lang === 'sw' ? 'Yote' : 'All' },
                { id: 'parents', label: lang === 'sw' ? 'Wazazi' : 'Parents' },
                { id: 'teachers', label: lang === 'sw' ? 'Walimu' : 'Teachers' },
                { id: 'breaking', label: 'Breaking News' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  filterTab === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
            {lang === 'sw' ? 'Inapakia matangazo...' : 'Loading announcements...'}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-6 py-10 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
            {lang === 'sw'
              ? 'Hakuna matangazo kwenye kundi hili bado. Tumia fomu hapo juu kuandika tangazo jipya.'
              : 'No announcements in this filter yet. Use the form above to post one.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => {
              const isBusy = busyId === item.id;
              return (
                <div
                  key={item.id}
                  className={`rounded-xl border p-4 transition ${
                    !item.active
                      ? 'border-slate-200 bg-slate-50 opacity-75 dark:border-slate-800 dark:bg-slate-950/50'
                      : item.priority === 'breaking'
                        ? 'border-rose-300 bg-rose-50/40 dark:border-rose-500/40 dark:bg-rose-950/20'
                        : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-black uppercase ${
                            item.priority === 'breaking'
                              ? 'bg-rose-600 text-white'
                              : item.priority === 'important'
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-sky-600 text-white'
                          }`}
                        >
                          {item.priority === 'breaking' && <Radio className="h-3 w-3" />}
                          {priorityLabel(item.priority)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                          <Users className="h-3 w-3" />
                          {audienceLabel(item.audience)}
                        </span>
                        <span className="inline-flex items-center gap-1 rounded bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800 dark:bg-blue-950/60 dark:text-sky-300">
                          <School className="h-3 w-3" />
                          {item.schoolName || (lang === 'sw' ? 'Shule Zote' : 'All Schools')}
                        </span>
                        {item.autoGenerated && (
                          <span className="rounded bg-indigo-100 px-2 py-0.5 text-[10px] font-bold text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300">
                            {lang === 'sw' ? 'Otomatiki' : 'Auto'}
                          </span>
                        )}
                        <span
                          className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                            item.active
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-slate-300 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
                          }`}
                        >
                          {item.active
                            ? lang === 'sw'
                              ? 'Linaonekana'
                              : 'Active'
                            : lang === 'sw'
                              ? 'Limesimamishwa'
                              : 'Paused'}
                        </span>
                      </div>

                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {item.title}
                      </h3>
                      {item.imageUrl && (
                        <img
                          src={item.imageUrl}
                          alt={item.title}
                          className="mt-2 max-h-48 w-full max-w-sm rounded-xl border border-slate-200 object-cover dark:border-slate-700"
                        />
                      )}
                      <p className="whitespace-pre-wrap text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                        {item.body}
                      </p>
                      <div className="text-[11px] text-slate-400">
                        {formatDate(item.createdAt, lang)} •{' '}
                        {lang === 'sw' ? 'Na:' : 'By:'} {item.createdByName || item.createdBy}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleActive(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                        title={
                          item.active
                            ? lang === 'sw'
                              ? 'Simamisha kuonekana'
                              : 'Pause visibility'
                            : lang === 'sw'
                              ? 'Washa lionekane'
                              : 'Activate'
                        }
                      >
                        {item.active ? (
                          <EyeOff className="h-3.5 w-3.5" />
                        ) : (
                          <Eye className="h-3.5 w-3.5" />
                        )}
                        {item.active
                          ? lang === 'sw'
                            ? 'Sitisha'
                            : 'Pause'
                          : lang === 'sw'
                            ? 'Washa'
                            : 'Show'}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleEdit(item)}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-300 bg-blue-50 px-2.5 py-1.5 text-[11px] font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-50 dark:border-blue-500/40 dark:bg-blue-950/40 dark:text-sky-300"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        {lang === 'sw' ? 'Hariri' : 'Edit'}
                      </button>

                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(item.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-rose-500 disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Trash2 className="h-3 w-3" />
                            )}
                            {lang === 'sw' ? 'Thibitisha' : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-lg border border-slate-300 px-2 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                          >
                            {lang === 'sw' ? 'Hapana' : 'No'}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-500/40 dark:bg-rose-950/30 dark:text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {lang === 'sw' ? 'Futa' : 'Delete'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
