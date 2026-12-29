import React, { useRef, useState } from 'react';
import { GraduationCap, ImagePlus, RotateCcw, ShieldCheck, Upload } from 'lucide-react';
import { Lang, TRANSLATIONS } from '../i18n/translations';

export const DEFAULT_SYSTEM_LOGO = '/assets/aistudio/1796471275654_cb5ad8e0.jpg';

interface LogoUploaderProps {
  lang: Lang;
  value?: string;
  onChange: (dataUrl: string | undefined) => void;
  compact?: boolean;
  onNotify?: (msg: string, type?: 'success' | 'error') => void;
  fallbackMode?: 'system' | 'school';
  title?: string;
  hint?: string;
  uploadLabel?: string;
  resetLabel?: string;
  savedMessage?: string;
}

const ALLOWED_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/svg+xml',
]);

function normalizeLogoImageToPng(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read logo file.'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Invalid logo file.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid logo image.'));
      img.onload = () => {
        const maxSide = 512;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
        const targetW = Math.max(64, Math.round((img.width || 512) * scale));
        const targetH = Math.max(64, Math.round((img.height || 512) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/png'));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export const DefaultSystemEmblem: React.FC<{ className?: string }> = ({
  className = 'w-6 h-6',
}) => (
  <img
    src={DEFAULT_SYSTEM_LOGO}
    alt="ROBEMA MFUMO"
    className={`${className} rounded-full object-cover scale-[1.14]`}
  />
);

export const LogoUploader: React.FC<LogoUploaderProps> = ({
  lang,
  value,
  onChange,
  compact = false,
  onNotify,
  fallbackMode = 'system',
  title,
  hint,
  uploadLabel,
  resetLabel,
  savedMessage,
}) => {
  const t = TRANSLATIONS[lang];
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  const effectiveTitle = title || t.settings.logoTitle;
  const effectiveHint = hint || t.settings.logoHint;
  const effectiveUploadLabel = uploadLabel || t.settings.uploadLogo;
  const effectiveResetLabel = resetLabel || t.settings.removeLogo;
  const effectiveSavedMsg = savedMessage || t.settings.logoSaved;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (
      !ALLOWED_MIME.has(file.type) &&
      !['png', 'jpg', 'jpeg', 'webp', 'svg'].includes(ext)
    ) {
      const msg = t.settings.logoInvalid;
      setError(msg);
      onNotify?.(msg, 'error');
      if (fileRef.current) fileRef.current.value = '';
      return;
    }

    try {
      const pngUrl = await normalizeLogoImageToPng(file);
      onChange(pngUrl);
      onNotify?.(effectiveSavedMsg, 'success');
    } catch {
      const msg = t.settings.logoInvalid;
      setError(msg);
      onNotify?.(msg, 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  if (compact) {
    return (
      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {effectiveTitle}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1 rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
            >
              <Upload className="h-3 w-3" />
              <span>{effectiveUploadLabel}</span>
            </button>
            {value && (
              <button
                type="button"
                onClick={() => onChange(undefined)}
                className="inline-flex items-center gap-1 rounded border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-2 py-1 text-[11px] font-semibold text-red-700 dark:text-red-300 hover:bg-red-100 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="h-11 w-11 rounded-lg border border-slate-200 bg-white flex items-center justify-center p-1 shrink-0 overflow-hidden">
            {value ? (
              <img src={value} alt={effectiveTitle} className="h-full w-full object-contain" />
            ) : fallbackMode === 'school' ? (
              <div className="h-full w-full rounded-md bg-emerald-50 text-[#026C52] flex items-center justify-center">
                <GraduationCap className="h-5 w-5" />
              </div>
            ) : (
              <div className="h-full w-full rounded-full bg-[#09121C] flex items-center justify-center overflow-hidden">
                <DefaultSystemEmblem className="h-full w-full" />
              </div>
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
            {effectiveHint}
          </p>
        </div>
        {error && <p className="text-[11px] font-medium text-red-600">{error}</p>}
        <input
          ref={fileRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        {/* Live Preview Badges */}
        <div className="flex items-center gap-3 shrink-0">
          <div
            className="h-20 w-20 rounded-2xl border border-emerald-300 dark:border-emerald-400/50 bg-white dark:bg-[#07251F] p-2 flex items-center justify-center shadow-sm dark:shadow-[0_0_20px_-6px_rgba(16,185,129,0.45)] overflow-hidden"
            title={t.common.lightMode}
          >
            {value ? (
              <img
                src={value}
                alt={effectiveTitle}
                className={
                  value === DEFAULT_SYSTEM_LOGO
                    ? 'h-full w-full rounded-full object-cover scale-[1.12]'
                    : 'h-full w-full object-contain'
                }
              />
            ) : fallbackMode === 'school' ? (
              <div className="h-full w-full rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-500/25 flex flex-col items-center justify-center text-[#026C52] dark:text-emerald-300 gap-1">
                <GraduationCap className="h-7 w-7" />
              </div>
            ) : (
              <div className="h-full w-full rounded-full bg-[#09121C] flex items-center justify-center overflow-hidden">
                <DefaultSystemEmblem className="h-full w-full" />
              </div>
            )}
          </div>

          <div
            className="h-20 w-20 rounded-2xl border border-slate-700 dark:border-cyan-400/35 bg-[#0F2942] dark:bg-[#071822] p-2 flex items-center justify-center shadow-sm overflow-hidden"
            title={t.common.darkMode}
          >
            {value ? (
              <div
                className={`h-full w-full flex items-center justify-center overflow-hidden ${
                  value === DEFAULT_SYSTEM_LOGO
                    ? 'rounded-full bg-[#09121C]'
                    : 'rounded-xl bg-white/95 p-1'
                }`}
              >
                <img
                  src={value}
                  alt={effectiveTitle}
                  className={
                    value === DEFAULT_SYSTEM_LOGO
                      ? 'h-full w-full rounded-full object-cover scale-[1.12]'
                      : 'h-full w-full object-contain'
                  }
                />
              </div>
            ) : fallbackMode === 'school' ? (
              <div className="h-full w-full rounded-xl border border-cyan-400/30 bg-[#0A2533] flex items-center justify-center text-cyan-200">
                <GraduationCap className="h-7 w-7" />
              </div>
            ) : (
              <div className="h-full w-full rounded-full border border-cyan-400/35 bg-[#09121C] flex items-center justify-center overflow-hidden">
                <DefaultSystemEmblem className="h-full w-full" />
              </div>
            )}
          </div>
        </div>

        {/* Upload / Reset Actions */}
        <div className="flex-1 min-w-[220px] space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#06B6D4] to-[#22D3EE] px-4 py-2 text-xs sm:text-sm font-bold text-[#032026] shadow-[0_0_18px_-4px_rgba(34,211,238,0.55)] hover:brightness-110 transition-all cursor-pointer"
            >
              <ImagePlus className="h-4 w-4" />
              <span>{effectiveUploadLabel}</span>
            </button>

            {value && (
              <button
                type="button"
                onClick={() => {
                  onChange(undefined);
                  setError(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-rose-400/50 bg-white dark:bg-rose-950/40 px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-rose-200 hover:bg-slate-50 dark:hover:bg-rose-900/50 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{effectiveResetLabel}</span>
              </button>
            )}
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#026C52] dark:text-emerald-400 shrink-0" />
            <span>{effectiveHint}</span>
          </p>

          {error && <p className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>}
        </div>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept=".png,.jpg,.jpeg,.webp,.svg,image/png,image/jpeg,image/webp,image/svg+xml"
        onChange={handleFileChange}
        className="hidden"
      />
    </div>
  );
};
