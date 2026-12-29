import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, Plus, Search, X } from 'lucide-react';
import { Lang } from '../i18n/translations';

interface SearchableSelectProps {
  label: string;
  required?: boolean;
  value: string;
  onChange: (nextVal: string) => void;
  options: string[];
  /** Optional secondary badge per uppercase option key (e.g. NECTA PS code for schools). */
  optionMeta?: Record<string, string>;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  allowCustom?: boolean;
  disabled?: boolean;
  loading?: boolean;
  maxVisible?: number;
  lang: Lang;
  helperText?: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  label,
  required = false,
  value,
  onChange,
  options,
  optionMeta,
  placeholder,
  searchPlaceholder,
  emptyText,
  allowCustom = true,
  disabled = false,
  loading = false,
  maxVisible = 120,
  lang,
  helperText,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const normalizedOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const opt of options) {
      const clean = (opt || '').trim().toUpperCase();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        list.push(clean);
      }
    }
    return list;
  }, [options]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toUpperCase();
    if (!q) return normalizedOptions;
    return normalizedOptions.filter((opt) => {
      if (opt.includes(q)) return true;
      const meta = optionMeta?.[opt];
      return meta ? meta.toUpperCase().includes(q) : false;
    });
  }, [normalizedOptions, optionMeta, query]);

  const visibleOptions = useMemo(
    () => filteredOptions.slice(0, maxVisible),
    [filteredOptions, maxVisible]
  );

  const trimmedQueryUpper = query.trim().toUpperCase();
  const canUseCustom =
    allowCustom &&
    trimmedQueryUpper.length > 0 &&
    !normalizedOptions.includes(trimmedQueryUpper);

  useEffect(() => {
    if (!open) return;
    setHighlightIdx(0);
    const timer = window.setTimeout(() => {
      searchRef.current?.focus();
    }, 30);
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, [open]);

  const selectValue = (nextVal: string) => {
    onChange(nextVal.trim().toUpperCase());
    setOpen(false);
    setQuery('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const total = visibleOptions.length + (canUseCustom ? 1 : 0);
    if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      setQuery('');
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (total > 0) setHighlightIdx((prev) => (prev + 1) % total);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (total > 0) setHighlightIdx((prev) => (prev - 1 + total) % total);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (canUseCustom && highlightIdx === 0) {
        selectValue(trimmedQueryUpper);
      } else {
        const optIdx = canUseCustom ? highlightIdx - 1 : highlightIdx;
        if (visibleOptions[optIdx]) {
          selectValue(visibleOptions[optIdx]);
        } else if (canUseCustom) {
          selectValue(trimmedQueryUpper);
        }
      }
    }
  };

  const displayValue = (value || '').trim().toUpperCase();

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
      <div className="flex items-center justify-between gap-2">
        <span className="truncate">
          {label}
          {required ? ' *' : ''}
        </span>
        {!loading && normalizedOptions.length > 0 && (
          <span className="text-[10px] font-medium text-slate-400 dark:text-emerald-400/70 tabular-nums shrink-0">
            {normalizedOptions.length.toLocaleString()}
          </span>
        )}
      </div>

      {/* Hidden native input for browser required validation when needed */}
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={displayValue}
          onChange={() => {}}
          className="sr-only"
        />
      )}

      <div
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        tabIndex={disabled ? -1 : 0}
        onClick={() => {
          if (disabled) return;
          setOpen((v) => !v);
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen((v) => !v);
          }
        }}
        className={`h-10 w-full rounded-lg border px-3 flex items-center justify-between gap-2 text-sm transition-all select-none ${
          disabled
            ? 'border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900/60 text-slate-400 cursor-not-allowed'
            : open
              ? 'border-[#026C52] dark:border-[#10B981] bg-white dark:bg-[#051412] ring-2 ring-[#10B981]/25 cursor-pointer'
              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051412] text-slate-900 dark:text-white hover:border-[#026C52] cursor-pointer'
        }`}
      >
        <span
          className={`truncate uppercase ${
            displayValue
              ? 'font-semibold text-slate-900 dark:text-white'
              : 'font-normal normal-case text-slate-400 dark:text-slate-500'
          }`}
        >
          {displayValue ||
            placeholder ||
            (lang === 'sw' ? 'Chagua au tafuta...' : 'Select or search...')}
        </span>

        <div className="flex items-center gap-1 shrink-0">
          {loading && (
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#026C52] dark:text-emerald-400" />
          )}
          {displayValue && !disabled && (
            <button
              type="button"
              aria-label={lang === 'sw' ? 'Futa' : 'Clear'}
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="p-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <ChevronDown
            className={`h-4 w-4 text-slate-500 dark:text-emerald-300 transition-transform duration-150 ${
              open ? 'rotate-180' : ''
            }`}
          />
        </div>
      </div>

      {helperText && (
        <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
          {helperText}
        </span>
      )}

      {open && !disabled && (
        <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 rounded-xl border border-emerald-200 dark:border-emerald-700/70 bg-white dark:bg-[#061C18] shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#041411]">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHighlightIdx(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder={
                  searchPlaceholder ||
                  (lang === 'sw' ? 'Tafuta au andika...' : 'Search or type...')
                }
                className="w-full h-9 rounded-lg border border-slate-300 dark:border-emerald-800 bg-white dark:bg-[#07201C] pl-8 pr-7 text-xs uppercase placeholder:normal-case text-slate-900 dark:text-white focus:border-[#026C52] dark:focus:border-[#10B981] focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <ul
            role="listbox"
            className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-emerald-900/30"
          >
            {canUseCustom && (
              <li>
                <button
                  type="button"
                  onClick={() => selectValue(trimmedQueryUpper)}
                  className={`w-full px-3 py-2.5 text-left text-xs font-bold flex items-center gap-2 transition-colors cursor-pointer ${
                    highlightIdx === 0
                      ? 'bg-emerald-50 dark:bg-emerald-900/40 text-[#026C52] dark:text-emerald-300'
                      : 'text-[#026C52] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30'
                  }`}
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {lang === 'sw'
                      ? `Tumia: "${trimmedQueryUpper}"`
                      : `Use: "${trimmedQueryUpper}"`}
                  </span>
                </button>
              </li>
            )}

            {loading && visibleOptions.length === 0 && (
              <li className="px-3 py-4 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#026C52] dark:text-emerald-400" />
                <span>{lang === 'sw' ? 'Inapakia orodha...' : 'Loading list...'}</span>
              </li>
            )}

            {visibleOptions.map((opt, idx) => {
              const rowIdx = canUseCustom ? idx + 1 : idx;
              const isSelected = displayValue === opt;
              const isHighlighted = highlightIdx === rowIdx;
              const meta = optionMeta?.[opt];
              return (
                <li key={opt}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => selectValue(opt)}
                    className={`w-full px-3 py-2 text-left text-xs uppercase flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#026C52]/10 dark:bg-emerald-800/40 font-bold text-[#026C52] dark:text-emerald-200'
                        : isHighlighted
                          ? 'bg-slate-100 dark:bg-[#0A2923] text-slate-900 dark:text-white'
                          : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0A2923]'
                    }`}
                  >
                    <span className="truncate">{opt}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {meta && (
                        <span className="text-[10px] font-mono font-medium text-slate-400 dark:text-emerald-400/80">
                          {meta}
                        </span>
                      )}
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 shrink-0 text-[#026C52] dark:text-emerald-300" />
                      )}
                    </div>
                  </button>
                </li>
              );
            })}

            {filteredOptions.length > maxVisible && (
              <li className="px-3 py-2 text-center text-[11px] text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#041411]">
                {lang === 'sw'
                  ? `Inaonyesha ${visibleOptions.length} kati ya ${filteredOptions.length.toLocaleString()} — andika kutafuta zaidi.`
                  : `Showing ${visibleOptions.length} of ${filteredOptions.length.toLocaleString()} — type to narrow down.`}
              </li>
            )}

            {!loading && filteredOptions.length === 0 && !canUseCustom && (
              <li className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                {emptyText ||
                  (lang === 'sw' ? 'Hakuna matokeo yaliyopatikana.' : 'No matches found.')}
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
