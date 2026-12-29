import React from 'react';
import { Download, ExternalLink, FileText, X } from 'lucide-react';
import { GeneratedPdfFile } from '../utils/pdf';
import { Lang } from '../i18n/translations';

interface PdfReadyBannerProps {
  lang: Lang;
  pdfFile: GeneratedPdfFile | null;
  onDismiss: () => void;
}

export const PdfReadyBanner: React.FC<PdfReadyBannerProps> = ({
  lang,
  pdfFile,
  onDismiss,
}) => {
  if (!pdfFile) return null;

  return (
    <div className="no-print rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/90 dark:bg-emerald-950/40 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="rounded-lg bg-emerald-100 dark:bg-emerald-900/70 p-2 text-[#026C52] dark:text-emerald-300 shrink-0">
          <FileText className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-[#014F3B] dark:text-emerald-200 truncate">
            {lang === 'sw' ? 'Faili la PDF Lipo Tayari' : 'PDF File Ready'} — {pdfFile.filename}
          </p>
          <p className="text-[11px] text-slate-600 dark:text-slate-300">
            {lang === 'sw'
              ? 'Kama upakuaji haukuanza moja kwa moja, gusa "Pakua PDF" au "Fungua PDF" hapa.'
              : 'If the download did not start automatically, tap "Download PDF" or "Open PDF".'}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <a
          href={pdfFile.url}
          download={pdfFile.filename}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#026C52] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#01543f] transition-colors"
        >
          <Download className="h-3.5 w-3.5" />
          <span>{lang === 'sw' ? 'Pakua PDF' : 'Download PDF'}</span>
        </a>
        <a
          href={pdfFile.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-[#026C52] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-slate-700 transition-colors"
        >
          <ExternalLink className="h-3.5 w-3.5" />
          <span>{lang === 'sw' ? 'Fungua PDF' : 'Open PDF'}</span>
        </a>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={lang === 'sw' ? 'Funga' : 'Close'}
          className="p-1.5 rounded-md text-slate-500 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
};
