import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff, KeyRound, Loader2, Phone, ShieldCheck, X } from 'lucide-react';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { AuthUser } from '../types/school';
import {
  canonicalizePhoneDigits,
  isValidAdminUsername,
  isValidCapitalStartPassword,
  isValidPhoneNumber,
  normalizeEmailInput,
  normalizePhoneInput,
} from '../utils/text';

interface AdminCredentialsModalProps {
  open: boolean;
  lang: Lang;
  authToken: string;
  user: AuthUser;
  onClose: () => void;
  onAuthUpdated: (
    token: string,
    username: string,
    updatedPassword?: string,
    updatedPhone?: string
  ) => void;
  onNotify: (message: string, type?: 'success' | 'error') => void;
}

export const AdminCredentialsModal: React.FC<AdminCredentialsModalProps> = ({
  open,
  lang,
  authToken,
  user,
  onClose,
  onAuthUpdated,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const [newUsername, setNewUsername] = useState(user.username);
  const [newPhone, setNewPhone] = useState(user.phone || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurr, setShowCurr] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setNewUsername(user.username);
      setNewPhone(user.phone || '');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setFormError(null);
    }
  }, [open, user.username, user.phone]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedNewUser = normalizeEmailInput(newUsername);
    const normalizedPhone = normalizePhoneInput(newPhone);
    const cleanNewPass = newPassword.trim();
    const cleanConfirmPass = confirmNewPassword.trim();
    const usernameChanged = trimmedNewUser !== normalizeEmailInput(user.username);
    const phoneChanged =
      canonicalizePhoneDigits(normalizedPhone) !== canonicalizePhoneDigits(user.phone || '');

    if (!currentPassword) {
      setFormError(
        lang === 'sw'
          ? 'Weka nenosiri la sasa ili kuthibitisha mabadiliko.'
          : 'Enter your current password to confirm changes.'
      );
      return;
    }

    if (!trimmedNewUser || !isValidAdminUsername(trimmedNewUser)) {
      setFormError(
        lang === 'sw'
          ? 'ADMIN_USERNAME si sahihi (weka barua pepe au jina lenye herufi ≥ 3, bila nafasi).'
          : 'Enter a valid ADMIN_USERNAME (email or username with at least 3 characters, no spaces).'
      );
      return;
    }

    if (normalizedPhone && !isValidPhoneNumber(normalizedPhone)) {
      setFormError(
        lang === 'sw'
          ? 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).'
          : 'Phone number must be exactly 10 digits (e.g. 0712345678).'
      );
      return;
    }

    if (cleanNewPass && !isValidCapitalStartPassword(cleanNewPass)) {
      setFormError(
        lang === 'sw'
          ? 'ADMIN_PASSWORD mpya lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.'
          : 'New ADMIN_PASSWORD must start with a capital letter (A–Z) and be at least 6 characters.'
      );
      return;
    }

    if (!cleanNewPass && !usernameChanged && !phoneChanged) {
      setFormError(
        lang === 'sw'
          ? 'Hariri ADMIN_USERNAME, namba ya simu au weka ADMIN_PASSWORD jipya kisha uhifadhi.'
          : 'Edit ADMIN_USERNAME, phone number, or enter a new ADMIN_PASSWORD to save.'
      );
      return;
    }

    if (cleanNewPass && cleanNewPass !== cleanConfirmPass) {
      setFormError(
        lang === 'sw'
          ? 'ADMIN_PASSWORD jipya na uthibitisho wake havilingani.'
          : 'New ADMIN_PASSWORD and confirmation do not match.'
      );
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          currentPassword,
          newUsername: trimmedNewUser,
          newPhone: normalizedPhone,
          newPassword: cleanNewPass,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        username?: string;
        phone?: string;
        error?: string;
      };

      if (!res.ok || !data.token || !data.username) {
        setFormError(
          data.error ||
            (lang === 'sw'
              ? 'Imeshindikana kuhifadhi ADMIN_USERNAME & ADMIN_PASSWORD.'
              : 'Failed to save ADMIN_USERNAME & ADMIN_PASSWORD.')
        );
        return;
      }

      onAuthUpdated(data.token, data.username, cleanNewPass || currentPassword, data.phone);
      onNotify(
        lang === 'sw'
          ? 'Taarifa za Admin Mkuu zimehifadhiwa kikamilifu.'
          : 'Super Admin credentials updated successfully.',
        'success'
      );
      onClose();
    } catch {
      setFormError(
        lang === 'sw'
          ? 'Hitilafu ya mtandao. Jaribu tena.'
          : 'Network error. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-creds-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-emerald-400/35 bg-white dark:bg-[#081C18] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-teal-500/20 px-5 py-4 bg-gradient-to-r from-emerald-50 to-cyan-50/70 dark:from-[#0A2923] dark:to-[#071B17]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="h-9 w-9 rounded-xl bg-[#025C47]/15 dark:bg-emerald-400/15 border border-[#025C47]/25 dark:border-emerald-400/30 flex items-center justify-center text-[#025C47] dark:text-emerald-300 shrink-0">
              <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="admin-creds-modal-title"
                className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate"
              >
                ADMIN_USERNAME &amp; ADMIN_PASSWORD
              </h2>
              <p className="text-[11px] text-slate-600 dark:text-emerald-200/80 truncate">
                {lang === 'sw'
                  ? `Akaunti ya Admin Mkuu ya sasa: ${user.username}`
                  : `Current Super Admin account: ${user.username}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.common.closeMenu}
            className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-200/60 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed space-y-1 ${
              user.viaEnv
                ? 'border-amber-400/45 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-100'
                : 'border-emerald-400/35 bg-emerald-50/75 dark:bg-emerald-950/25 text-emerald-900 dark:text-emerald-100'
            }`}
          >
            <p className="font-bold">
              {lang === 'sw'
                ? 'Mwenye Mfumo & Admin Mkuu: gmkolokoti2016@gmail.com'
                : 'System Owner & Super Admin: gmkolokoti2016@gmail.com'}
            </p>
            <p>
              {user.viaEnv
                ? lang === 'sw'
                  ? 'Secrets za seva zinatumika kwa sasa. Hariri ADMIN_USERNAME na/au ADMIN_PASSWORD hapa chini ili kuhifadhi taarifa zako.'
                  : 'Server environment defaults are active. Edit ADMIN_USERNAME and/or ADMIN_PASSWORD below to save your custom credentials.'
                : lang === 'sw'
                  ? 'Unaweza kubadilisha ADMIN_USERNAME pekee, ADMIN_PASSWORD pekee, au vyote viwili hapa.'
                  : 'You can update ADMIN_USERNAME alone, ADMIN_PASSWORD alone, or both below.'}
            </p>
          </div>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span>
              {lang === 'sw'
                ? 'ADMIN_USERNAME (Barua Pepe / Jina)'
                : 'ADMIN_USERNAME (Email / Username)'}
            </span>
            <input
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={newUsername}
              onChange={(e) => {
                if (formError) setFormError(null);
                setNewUsername(e.target.value);
              }}
              placeholder="Mfano: gmkolokoti2016@gmail.com au admin"
              className="h-10 rounded-xl border border-slate-300 dark:border-amber-400/45 bg-white dark:bg-[#14170E] px-3 text-sm text-slate-900 dark:text-amber-50 focus:border-[#026C52] dark:focus:border-amber-300 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-[#026C52] dark:text-emerald-300" />
              <span>
                {lang === 'sw'
                  ? 'Namba ya Simu ya Kuingia (hiari)'
                  : 'Admin Login Phone (optional)'}
              </span>
            </span>
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={newPhone}
              onChange={(e) => {
                if (formError) setFormError(null);
                setNewPhone(e.target.value);
              }}
              placeholder="Mfano: 0712345678 (tarakimu 10)"
              className="h-10 rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B171D] px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#026C52] dark:focus:border-cyan-400 focus:outline-none"
            />
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span>
              {lang === 'sw'
                ? 'Nenosiri la Sasa (Thibitisha)'
                : 'Current Password (Verify)'}
            </span>
            <div className="relative">
              <input
                type={showCurr ? 'text' : 'password'}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => {
                  if (formError) setFormError(null);
                  setCurrentPassword(e.target.value);
                }}
                placeholder={
                  lang === 'sw' ? 'Weka nenosiri unalotumia sasa' : 'Enter current password'
                }
                className="h-10 w-full rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B171D] pl-3 pr-9 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#026C52] dark:focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCurr((v) => !v)}
                aria-label={showCurr ? t.hidePassword : t.showPassword}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                {showCurr ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>
                {lang === 'sw'
                  ? 'ADMIN_PASSWORD Jipya (hiari)'
                  : 'New ADMIN_PASSWORD (optional)'}
              </span>
              <div className="relative">
                <input
                  type={showNew ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    if (formError) setFormError(null);
                    setNewPassword(e.target.value);
                  }}
                  placeholder={lang === 'sw' ? 'Acha wazi kama hubadilishi' : 'Leave blank to keep'}
                  className="h-10 w-full rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B171D] pl-3 pr-9 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#026C52] dark:focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  aria-label={showNew ? t.hidePassword : t.showPassword}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>

            <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>
                {lang === 'sw'
                  ? 'Thibitisha ADMIN_PASSWORD'
                  : 'Confirm ADMIN_PASSWORD'}
              </span>
              <div className="relative">
                <input
                  type={showConfirm ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmNewPassword}
                  onChange={(e) => {
                    if (formError) setFormError(null);
                    setConfirmNewPassword(e.target.value);
                  }}
                  placeholder={lang === 'sw' ? 'Andika tena nenosiri jipya' : 'Re-enter new password'}
                  className="h-10 w-full rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B171D] pl-3 pr-9 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#026C52] dark:focus:border-cyan-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((v) => !v)}
                  aria-label={showConfirm ? t.hidePassword : t.showPassword}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </label>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {lang === 'sw'
              ? 'Nenosiri jipya likijazwa lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.'
              : 'If changing password, it must start with a capital letter (A–Z) and be at least 6 characters.'}
          </p>

          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-400/50 bg-rose-50 dark:bg-rose-950/35 px-3.5 py-2.5 text-xs font-medium text-rose-800 dark:text-rose-200"
            >
              {formError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-slate-200 dark:border-teal-500/20">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-xl border border-slate-300 dark:border-teal-500/25 px-4 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/5 cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#10B981] to-[#06B6D4] px-4 text-xs sm:text-sm font-bold text-[#031D18] shadow-[0_0_18px_-4px_rgba(16,185,129,0.55)] hover:brightness-110 disabled:opacity-50 transition-all cursor-pointer"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <KeyRound className="h-3.5 w-3.5" />
              )}
              <span>
                {lang === 'sw'
                  ? 'Hifadhi ADMIN_USERNAME & ADMIN_PASSWORD'
                  : 'Save ADMIN_USERNAME & ADMIN_PASSWORD'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
};
