import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Clock,
  RefreshCw,
  Search,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import type { AuditCategory, AuditLogEntry } from '../types/audit';
import type { SchoolSummary } from '../types/school';
import type { Lang } from '../i18n/translations';

interface AuditLogPanelProps {
  token: string;
  lang: Lang;
  isSuperAdmin: boolean;
  activeSchoolId?: string | null;
  schools?: SchoolSummary[];
}

const ROLE_LABELS_SW: Record<string, string> = {
  super_admin: 'Admin Mkuu',
  head_teacher: 'Mkuu wa Shule',
  class_teacher: 'Mwalimu wa Darasa',
  subject_teacher: 'Mwalimu wa Somo',
};

const ROLE_LABELS_EN: Record<string, string> = {
  super_admin: 'Super Admin',
  head_teacher: 'Head Teacher',
  class_teacher: 'Class Teacher',
  subject_teacher: 'Subject Teacher',
};

const CATEGORY_COLORS: Record<AuditCategory, string> = {
  marks: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/30',
  students: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-sky-200 dark:border-sky-500/30',
  exams: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-200 dark:border-amber-500/30',
  users: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-200 dark:border-violet-500/30',
  schools: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-500/15 dark:text-teal-200 dark:border-teal-500/30',
  settings: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-700/40 dark:text-slate-200 dark:border-slate-600',
};

export const AuditLogPanel: React.FC<AuditLogPanelProps> = ({
  token,
  lang,
  isSuperAdmin,
  activeSchoolId,
  schools = [],
}) => {
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [category, setCategory] = useState<'all' | AuditCategory>('all');
  const [schoolFilter, setSchoolFilter] = useState<string>(activeSchoolId || '');
  const [search, setSearch] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    if (!isSuperAdmin && activeSchoolId) {
      setSchoolFilter(activeSchoolId);
    }
  }, [isSuperAdmin, activeSchoolId]);

  const fetchLogs = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      params.set('limit', '120');
      if (isSuperAdmin && schoolFilter) params.set('schoolId', schoolFilter);
      if (category !== 'all') params.set('category', category);
      if (search.trim()) params.set('q', search.trim());

      const res = await fetch(`/api/audit-logs?${params.toString()}`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(
          body.error ||
            (lang === 'sw'
              ? 'Imeshindikana kupakia kumbukumbu za mabadiliko.'
              : 'Failed to load audit logs.')
        );
        return;
      }
      const data = (await res.json()) as { entries?: AuditLogEntry[] };
      setEntries(Array.isArray(data.entries) ? data.entries : []);
    } catch {
      setError(
        lang === 'sw'
          ? 'Hakuna muunganisho wa mtandao wa kupakia kumbukumbu.'
          : 'Network error while loading audit logs.'
      );
    } finally {
      setLoading(false);
    }
  }, [token, isSuperAdmin, schoolFilter, category, search, lang]);

  useEffect(() => {
    const t = setTimeout(() => {
      void fetchLogs();
    }, 150);
    return () => clearTimeout(t);
  }, [fetchLogs]);

  const categories: { key: 'all' | AuditCategory; label: string }[] =
    lang === 'sw'
      ? [
          { key: 'all', label: 'Zote' },
          { key: 'marks', label: 'Alama' },
          { key: 'students', label: 'Wanafunzi' },
          { key: 'users', label: 'Watumiaji' },
          { key: 'exams', label: 'Mitihani' },
          { key: 'schools', label: 'Shule' },
          { key: 'settings', label: 'Mipangilio' },
        ]
      : [
          { key: 'all', label: 'All' },
          { key: 'marks', label: 'Marks' },
          { key: 'students', label: 'Students' },
          { key: 'users', label: 'Users' },
          { key: 'exams', label: 'Exams' },
          { key: 'schools', label: 'Schools' },
          { key: 'settings', label: 'Settings' },
        ];

  const roleMap = lang === 'sw' ? ROLE_LABELS_SW : ROLE_LABELS_EN;

  const formatTime = (iso: string) => {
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
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          {lang === 'sw'
            ? 'Rekodi ya usalama inayoonyesha nani aliingiza au kubadilisha alama, wanafunzi, watumiaji au mipangilio na muda husika.'
            : 'Security history showing who entered or updated marks, students, users, or settings and when.'}
        </p>
        <button
          type="button"
          onClick={() => void fetchLogs()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-700/70 bg-white dark:bg-[#081E1A] px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-[#0C2924] transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          {lang === 'sw' ? 'Onyesha Upya' : 'Refresh'}
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              lang === 'sw'
                ? 'Tafuta mwalimu, mwanafunzi, somo au tukio...'
                : 'Search teacher, student, subject, or action...'
            }
            className="w-full rounded-xl border border-slate-300 dark:border-emerald-800/70 bg-white dark:bg-[#071A16] pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          />
        </div>
        {isSuperAdmin && schools.length > 0 && (
          <select
            value={schoolFilter}
            onChange={(e) => setSchoolFilter(e.target.value)}
            className="rounded-xl border border-slate-300 dark:border-emerald-800/70 bg-white dark:bg-[#071A16] px-3 py-2 text-sm text-slate-900 dark:text-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
          >
            <option value="">
              {lang === 'sw' ? 'Shule zote + Mfumo' : 'All schools + System'}
            </option>
            {schools.map((sch) => (
              <option key={sch.id} value={sch.id}>
                {sch.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {categories.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => setCategory(cat.key)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition-colors cursor-pointer ${
              category === cat.key
                ? 'bg-[#025C47] text-white border-[#025C47] dark:bg-emerald-500 dark:text-[#042119] dark:border-emerald-400'
                : 'bg-white dark:bg-[#071A16] text-slate-600 dark:text-emerald-200/80 border-slate-200 dark:border-emerald-800/60 hover:bg-slate-50 dark:hover:bg-[#0C2924]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-200">
          {error}
        </div>
      )}

      {!loading && entries.length === 0 && !error ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-emerald-800/70 px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
          <ShieldCheck className="h-7 w-7 mx-auto mb-2 opacity-50" />
          {lang === 'sw'
            ? 'Hakuna rekodi za mabadiliko zilizopatikana bado.'
            : 'No audit log entries found yet.'}
        </div>
      ) : (
        <div className="max-h-[420px] overflow-y-auto space-y-2 pr-1">
          {entries.map((entry) => {
            const hasDetails = Array.isArray(entry.details) && entry.details.length > 0;
            const isOpen = expandedId === entry.id;
            const catClass = CATEGORY_COLORS[entry.category] || CATEGORY_COLORS.settings;
            return (
              <div
                key={entry.id}
                className="rounded-xl border border-slate-200/90 dark:border-emerald-800/60 bg-white dark:bg-[#071B17] p-3 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className={`inline-flex items-center rounded-md border px-1.5 py-0.5 font-semibold ${catClass}`}>
                        {categories.find((c) => c.key === entry.category)?.label || entry.category}
                      </span>
                      <span className="font-bold text-slate-800 dark:text-emerald-100">
                        {entry.actorName}
                      </span>
                      <span className="text-slate-500 dark:text-emerald-300/70">
                        ({roleMap[entry.actorRole] || entry.actorRole})
                      </span>
                      {isSuperAdmin && entry.schoolName && (
                        <span className="rounded-md bg-slate-100 dark:bg-emerald-950/80 px-1.5 py-0.5 text-slate-600 dark:text-emerald-200/80 font-medium">
                          {entry.schoolName}
                        </span>
                      )}
                      {entry.offlineSynced && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/35 px-1.5 py-0.5 text-amber-800 dark:text-amber-200 font-semibold">
                          <WifiOff className="h-3 w-3" />
                          Offline Sync
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 break-words">
                      {entry.summary}
                    </p>
                    <p className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <Clock className="h-3 w-3 shrink-0" />
                      {formatTime(entry.timestamp)}
                    </p>
                  </div>
                  {hasDetails && (
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : entry.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-emerald-800/70 px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-emerald-200 hover:bg-slate-50 dark:hover:bg-[#0C2924] cursor-pointer shrink-0"
                    >
                      {lang === 'sw' ? 'Maelezo' : 'Details'}
                      {isOpen ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </button>
                  )}
                </div>
                {hasDetails && isOpen && (
                  <ul className="mt-2.5 pt-2 border-t border-slate-100 dark:border-emerald-900/60 space-y-1 text-xs text-slate-600 dark:text-emerald-100/85 font-mono">
                    {entry.details!.map((line, i) => (
                      <li key={i} className="truncate">
                        • {line}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
