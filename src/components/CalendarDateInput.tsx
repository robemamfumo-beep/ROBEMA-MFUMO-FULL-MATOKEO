import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Lang } from '../i18n/translations';
import { withUppercaseTarget } from '../utils/text';

const SW_MONTHS = [
  'JANUARI',
  'FEBRUARI',
  'MACHI',
  'APRILI',
  'MEI',
  'JUNI',
  'JULAI',
  'AGOSTI',
  'SEPTEMBA',
  'OKTOBA',
  'NOVEMBA',
  'DESEMBA',
];

const EN_MONTHS = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
];

const SW_WEEKDAYS = ['Jt', 'Jn', 'Jt', 'Al', 'Ij', 'Jm', 'Jp'];
const EN_WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function matchMonthIndex(token: string): number {
  const clean = token.trim().toUpperCase().replace(/[^A-Z]/g, '');
  if (!clean) return -1;
  for (let i = 0; i < 12; i++) {
    if (SW_MONTHS[i] === clean || EN_MONTHS[i] === clean) return i;
  }
  for (let i = 0; i < 12; i++) {
    if (
      clean.length >= 3 &&
      (SW_MONTHS[i].startsWith(clean) || EN_MONTHS[i].startsWith(clean))
    ) {
      return i;
    }
  }
  return -1;
}

function parseFlexibleDate(raw: string): { year: number; month: number; day?: number } | null {
  const text = (raw || '').trim().toUpperCase();
  if (!text) return null;

  // YYYY-MM-DD
  const isoMatch = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    if (month >= 0 && month < 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]) - 1;
    const year = Number(dmyMatch[3]);
    if (month >= 0 && month < 12 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // DD MONTH YYYY (e.g. "04 JUNI 2026")
  const textDateMatch = /^(\d{1,2})\s+([A-Z]+)[,\s]+(\d{4})$/.exec(text);
  if (textDateMatch) {
    const day = Number(textDateMatch[1]);
    const month = matchMonthIndex(textDateMatch[2]);
    const year = Number(textDateMatch[3]);
    if (month >= 0 && day >= 1 && day <= 31) {
      return { year, month, day };
    }
  }

  // MONTH, YYYY (e.g. "MEI, 2026")
  const monthYearMatch = /^([A-Z]+)[,\s]+(\d{4})$/.exec(text);
  if (monthYearMatch) {
    const month = matchMonthIndex(monthYearMatch[1]);
    const year = Number(monthYearMatch[2]);
    if (month >= 0) {
      return { year, month };
    }
  }

  return null;
}

function formatCalendarDate(year: number, month: number, day: number, lang: Lang): string {
  const dd = String(day).padStart(2, '0');
  const monthName = (lang === 'sw' ? SW_MONTHS : EN_MONTHS)[month];
  return `${dd} ${monthName} ${year}`;
}

interface CalendarDateInputProps {
  lang: Lang;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  compact?: boolean;
  className?: string;
}

export const CalendarDateInput: React.FC<CalendarDateInputProps> = ({
  lang,
  label,
  value,
  onChange,
  placeholder,
  compact = false,
  className = '',
}) => {
  const inputId = useId();
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const parsedSelected = useMemo(() => parseFlexibleDate(value), [value]);
  const today = useMemo(() => new Date(), []);

  const [viewYear, setViewYear] = useState<number>(
    () => parsedSelected?.year ?? today.getFullYear()
  );
  const [viewMonth, setViewMonth] = useState<number>(
    () => parsedSelected?.month ?? today.getMonth()
  );

  useEffect(() => {
    if (!open) return;
    if (parsedSelected) {
      setViewYear(parsedSelected.year);
      setViewMonth(parsedSelected.month);
    }
  }, [open, parsedSelected]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  const months = lang === 'sw' ? SW_MONTHS : EN_MONTHS;
  const weekdays = lang === 'sw' ? SW_WEEKDAYS : EN_WEEKDAYS;

  const yearOptions = useMemo(() => {
    const base = today.getFullYear();
    const minY = Math.min(base - 2, viewYear);
    const maxY = Math.max(base + 5, viewYear);
    const list: number[] = [];
    for (let y = minY; y <= maxY; y++) list.push(y);
    return list;
  }, [today, viewYear]);

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<number | null> = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [viewYear, viewMonth]);

  const stepMonth = (delta: number) => {
    let nextM = viewMonth + delta;
    let nextY = viewYear;
    if (nextM < 0) {
      nextM = 11;
      nextY -= 1;
    } else if (nextM > 11) {
      nextM = 0;
      nextY += 1;
    }
    setViewMonth(nextM);
    setViewYear(nextY);
  };

  const handleSelectDay = (day: number) => {
    onChange(formatCalendarDate(viewYear, viewMonth, day, lang));
    setOpen(false);
  };

  const handleSelectToday = () => {
    const y = today.getFullYear();
    const m = today.getMonth();
    const d = today.getDate();
    setViewYear(y);
    setViewMonth(m);
    onChange(formatCalendarDate(y, m, d, lang));
    setOpen(false);
  };

  return (
    <div ref={wrapperRef} className={`relative flex flex-col gap-1.5 ${className}`}>
      <label
        htmlFor={inputId}
        className={`${compact ? 'text-xs' : 'text-xs'} font-semibold text-slate-700 dark:text-slate-300`}
      >
        {label}
      </label>

      <div className="flex items-stretch gap-1.5">
        <div className="relative flex-1 min-w-0">
          <input
            id={inputId}
            type="text"
            value={value}
            onChange={(e) => onChange(withUppercaseTarget(e))}
            placeholder={placeholder}
            className={`w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 ${
              compact ? 'h-9 text-xs' : 'h-10 text-sm'
            } pl-3 ${
              value ? 'pr-8' : 'pr-3'
            } uppercase placeholder:normal-case text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none`}
          />
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label={lang === 'sw' ? 'Futa tarehe' : 'Clear date'}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label={lang === 'sw' ? 'Chagua tarehe kwenye kalenda' : 'Pick date from calendar'}
          title={lang === 'sw' ? 'Chagua tarehe kwenye kalenda' : 'Pick date from calendar'}
          className={`inline-flex items-center justify-center gap-1 rounded-md border px-2.5 font-semibold transition-colors shrink-0 cursor-pointer ${
            compact ? 'h-9 text-xs' : 'h-10 text-xs'
          } ${
            open
              ? 'border-[#026C52] bg-[#026C52] text-white'
              : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-[#0F2942] dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-700 hover:border-[#026C52]'
          }`}
        >
          <Calendar className="h-4 w-4" />
          <span className="hidden sm:inline">{lang === 'sw' ? 'Kalenda' : 'Calendar'}</span>
        </button>
      </div>

      {open && (
        <div
          className={`${
            compact
              ? 'mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-md'
              : 'absolute left-0 top-full mt-1.5 z-40 w-[280px] max-w-[calc(100vw-2.5rem)] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-xl'
          }`}
        >
          {/* Month / Year Navigation */}
          <div className="flex items-center justify-between gap-1.5 mb-2.5">
            <button
              type="button"
              onClick={() => stepMonth(-1)}
              aria-label={lang === 'sw' ? 'Mwezi uliopita' : 'Previous month'}
              className="h-7 w-7 inline-flex items-center justify-center rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-1 flex-1 justify-center">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                aria-label={lang === 'sw' ? 'Mwezi' : 'Month'}
                className="h-7 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 text-[11px] font-bold text-[#0F2942] dark:text-white focus:border-[#026C52] focus:outline-none"
              >
                {months.map((mName, idx) => (
                  <option key={mName} value={idx}>
                    {mName}
                  </option>
                ))}
              </select>

              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                aria-label={lang === 'sw' ? 'Mwaka' : 'Year'}
                className="h-7 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 text-[11px] font-bold font-mono text-[#0F2942] dark:text-white focus:border-[#026C52] focus:outline-none"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => stepMonth(1)}
              aria-label={lang === 'sw' ? 'Mwezi ujao' : 'Next month'}
              className="h-7 w-7 inline-flex items-center justify-center rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1">
            {weekdays.map((wd, idx) => (
              <div key={`${wd}-${idx}`} className="py-1">
                {wd}
              </div>
            ))}
          </div>

          {/* Day Grid */}
          <div className="grid grid-cols-7 gap-1">
            {calendarCells.map((day, idx) => {
              if (!day) {
                return <div key={`empty-${idx}`} className="h-7" />;
              }
              const isSelected =
                parsedSelected?.year === viewYear &&
                parsedSelected?.month === viewMonth &&
                parsedSelected?.day === day;
              const isToday =
                today.getFullYear() === viewYear &&
                today.getMonth() === viewMonth &&
                today.getDate() === day;

              return (
                <button
                  key={`day-${day}`}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  className={`h-7 rounded text-xs font-mono tabular-nums transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#026C52] text-white font-bold shadow-sm'
                      : isToday
                      ? 'border border-[#026C52] text-[#026C52] dark:text-emerald-400 font-bold hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Footer Quick Actions */}
          <div className="mt-2.5 pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 text-[11px]">
            <button
              type="button"
              onClick={handleSelectToday}
              className="font-semibold text-[#026C52] dark:text-emerald-400 hover:underline cursor-pointer"
            >
              {lang === 'sw' ? 'Chagua Leo' : 'Today'}
            </button>
            <div className="flex items-center gap-3">
              {value && (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    setOpen(false);
                  }}
                  className="font-semibold text-red-600 hover:underline cursor-pointer"
                >
                  {lang === 'sw' ? 'Futa' : 'Clear'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                {lang === 'sw' ? 'Funga' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
