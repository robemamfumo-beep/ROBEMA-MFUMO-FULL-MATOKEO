import React from 'react';
import { Palette, Contrast } from 'lucide-react';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { PrintColorMode } from '../utils/analyticsFormat';

interface PrintColorToggleProps {
  lang: Lang;
  value: PrintColorMode;
  onChange: (mode: PrintColorMode) => void;
  compact?: boolean;
}

export const PrintColorToggle: React.FC<PrintColorToggleProps> = ({
  lang,
  value,
  onChange,
  compact = false,
}) => {
  const t = TRANSLATIONS[lang];

  return (
    <div
      role="group"
      aria-label={t.context.printColorLabel}
      className={`inline-flex items-center rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#071B17] p-0.5 shadow-xs ${
        compact ? 'h-9' : 'h-9.5 sm:h-10'
      }`}
    >
      <button
        type="button"
        onClick={() => onChange('color')}
        aria-pressed={value === 'color'}
        className={`h-full inline-flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition-all cursor-pointer ${
          value === 'color'
            ? 'bg-gradient-to-r from-[#025C47] to-[#0B6E68] text-white shadow-xs'
            : 'text-slate-600 dark:text-emerald-100/75 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <Palette className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t.context.colorOption}</span>
      </button>
      <button
        type="button"
        onClick={() => onChange('black')}
        aria-pressed={value === 'black'}
        className={`h-full inline-flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition-all cursor-pointer ${
          value === 'black'
            ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 shadow-xs'
            : 'text-slate-600 dark:text-emerald-100/75 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <Contrast className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{t.context.blackOption}</span>
      </button>
    </div>
  );
};
