import React, { useMemo, useState } from 'react';
import { BellRing, Calendar, Megaphone, Radio, School, X } from 'lucide-react';
import type { AnnouncementRecord } from '../types/school';
import type { Lang } from '../i18n/translations';

interface BreakingNewsTickerProps {
  lang: Lang;
  items: AnnouncementRecord[];
}

function formatDateShort(iso: string, lang: Lang): string {
  try {
    return new Date(iso).toLocaleString(lang === 'sw' ? 'sw-TZ' : 'en-GB', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const BreakingNewsTicker: React.FC<BreakingNewsTickerProps> = ({ lang, items }) => {
  const [dismissedSignature, setDismissedSignature] = useState<string>('');
  const [selected, setSelected] = useState<AnnouncementRecord | null>(null);

  const signature = useMemo(
    () => items.map((a) => `${a.id}:${a.updatedAt}`).join('|'),
    [items]
  );

  const hasBreaking = useMemo(
    () => items.some((a) => a.priority === 'breaking'),
    [items]
  );

  if (!items || items.length === 0) return null;
  if (dismissedSignature === signature && !selected) return null;

  const durationSeconds = Math.max(22, Math.min(90, items.length * 16));
  const repeatedItems = items.length === 1 ? [items[0], items[0]] : [...items, ...items];

  const getPriorityBadge = (item: AnnouncementRecord) => {
    if (item.priority === 'breaking') {
      return {
        label: lang === 'sw' ? 'BREAKING' : 'BREAKING',
        cls: 'bg-rose-600 text-white border-rose-400/50',
      };
    }
    if (item.priority === 'important') {
      return {
        label: lang === 'sw' ? 'MUHIMU' : 'IMPORTANT',
        cls: 'bg-amber-500 text-slate-950 border-amber-300/60',
      };
    }
    return {
      label: lang === 'sw' ? 'TANGAZO' : 'NOTICE',
      cls: 'bg-sky-600 text-white border-sky-400/50',
    };
  };

  return (
    <>
      {dismissedSignature !== signature && (
        <div
          role="region"
          aria-label={lang === 'sw' ? 'Taarifa za dharura na matangazo' : 'Breaking news and notices'}
          className={`no-print mb-3 flex items-center gap-0 overflow-hidden rounded-xl border shadow-sm ${
            hasBreaking
              ? 'border-rose-500/45 bg-gradient-to-r from-rose-950 via-slate-900 to-rose-950 text-white'
              : 'border-sky-500/40 bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white'
          }`}
        >
          {/* Left fixed badge */}
          <div
            className={`flex shrink-0 items-center gap-1.5 px-3 py-2 text-[10px] font-black uppercase tracking-wider sm:px-3.5 sm:text-[11px] ${
              hasBreaking ? 'bg-rose-600 text-white' : 'bg-blue-600 text-white'
            }`}
          >
            {hasBreaking ? (
              <Radio className="h-3.5 w-3.5 animate-pulse" />
            ) : (
              <Megaphone className="h-3.5 w-3.5" />
            )}
            <span className="whitespace-nowrap">
              {hasBreaking
                ? lang === 'sw'
                  ? 'BREAKING NEWS'
                  : 'BREAKING NEWS'
                : lang === 'sw'
                  ? 'MATANGAZO'
                  : 'NOTICES'}
            </span>
          </div>

          {/* Scrolling headline area */}
          <div className="robema-ticker-wrap flex-1 py-1.5">
            <div
              className="robema-ticker-track items-center gap-6 px-4 text-xs sm:text-[13px]"
              style={{ animationDuration: `${durationSeconds}s` }}
            >
              {repeatedItems.map((item, idx) => {
                const badge = getPriorityBadge(item);
                return (
                  <button
                    key={`${item.id}-${idx}`}
                    type="button"
                    onClick={() => setSelected(item)}
                    className="inline-flex shrink-0 items-center gap-2 rounded-md px-1.5 py-0.5 text-left transition hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    title={lang === 'sw' ? 'Bofya kusoma tangazo kamili' : 'Click to read full notice'}
                  >
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[9px] font-black uppercase leading-none tracking-wide ${badge.cls}`}
                    >
                      {badge.label}
                    </span>
                    <span className="font-bold text-white">{item.title}</span>
                    {item.schoolName && (
                      <span className="text-[11px] font-medium text-sky-200/90">
                        ({item.schoolName})
                      </span>
                    )}
                    <span className="text-slate-400">—</span>
                    <span className="max-w-[360px] truncate text-slate-200">{item.body}</span>
                    <span className="ml-2 text-rose-400/70">•</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dismiss button for current announcement set */}
          <button
            type="button"
            onClick={() => setDismissedSignature(signature)}
            className="flex shrink-0 items-center justify-center px-2.5 py-2 text-slate-300 transition hover:bg-white/10 hover:text-white"
            title={lang === 'sw' ? 'Ficha kwa muda' : 'Hide temporarily'}
            aria-label={lang === 'sw' ? 'Ficha matangazo kwa muda' : 'Hide notices temporarily'}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Full Announcement Detail Modal */}
      {selected && (
        <div
          className="no-print fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`flex items-start justify-between gap-3 px-5 py-4 text-white ${
                selected.priority === 'breaking'
                  ? 'bg-gradient-to-r from-rose-700 to-rose-600'
                  : selected.priority === 'important'
                    ? 'bg-gradient-to-r from-amber-600 to-amber-500'
                    : 'bg-gradient-to-r from-blue-700 to-sky-600'
              }`}
            >
              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded bg-white/20 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider">
                    <BellRing className="h-3 w-3" />
                    {selected.priority === 'breaking'
                      ? 'BREAKING NEWS'
                      : selected.priority === 'important'
                        ? lang === 'sw'
                          ? 'MUHIMU'
                          : 'IMPORTANT'
                        : lang === 'sw'
                          ? 'TANGAZO'
                          : 'NOTICE'}
                  </span>
                  {selected.autoGenerated && (
                    <span className="rounded bg-black/25 px-2 py-0.5 text-[10px] font-bold">
                      {lang === 'sw' ? 'Otomatiki' : 'Auto'}
                    </span>
                  )}
                </div>
                <h3 className="text-base font-extrabold leading-snug">{selected.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg bg-white/15 p-1.5 text-white transition hover:bg-white/25"
                aria-label={lang === 'sw' ? 'Funga' : 'Close'}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm leading-relaxed text-slate-800 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100">
                {selected.body}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <School className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                  {selected.schoolName || (lang === 'sw' ? 'Shule Zote' : 'All Schools')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  {formatDateShort(selected.createdAt, lang)}
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-700">
                <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {lang === 'sw' ? 'Imetumwa na:' : 'Posted by:'}{' '}
                  <strong className="text-slate-700 dark:text-slate-200">
                    {selected.createdByName || selected.createdBy}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="rounded-lg bg-slate-900 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500"
                >
                  {lang === 'sw' ? 'Funga' : 'Close'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
