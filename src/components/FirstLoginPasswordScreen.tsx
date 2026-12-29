import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  ShieldCheck,
} from 'lucide-react';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { AuthUser } from '../types/school';
import { isValidCapitalStartPassword } from '../utils/text';
import { DEFAULT_SYSTEM_LOGO } from './LogoUploader';
import { isRememberEnabled, saveRememberedCredentials } from '../utils/rememberCredentials';

interface FirstLoginPasswordScreenProps {
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  authToken: string;
  user: AuthUser;
  initialPassword: string;
  systemName?: string;
  systemLogo?: string;
  onPasswordChanged: (token: string, user: AuthUser) => void;
  onLogout: () => void;
}

export const FirstLoginPasswordScreen: React.FC<FirstLoginPasswordScreenProps> = ({
  lang,
  onChangeLang,
  authToken,
  user,
  initialPassword,
  systemName,
  systemLogo,
  onPasswordChanged,
  onLogout,
}) => {
  const t = TRANSLATIONS[lang];
  const activeBrandName = (systemName || '').trim() || t.brand;
  const logoSrc = systemLogo || DEFAULT_SYSTEM_LOGO;

  const [currentPassword, setCurrentPassword] = useState(initialPassword || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const roleLabel =
    t.roles[user.role] ||
    (user.role === 'head_teacher'
      ? lang === 'sw'
        ? 'Mkuu wa Shule'
        : 'Head Teacher'
      : lang === 'sw'
        ? 'Mwalimu'
        : 'Teacher');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const effectiveCurrent = (initialPassword || currentPassword).trim();
    const cleanNew = newPassword.trim();
    const cleanConfirm = confirmPassword.trim();

    if (!effectiveCurrent) {
      setError(
        lang === 'sw'
          ? 'Tafadhali weka nenosiri la awali ulilopewa.'
          : 'Please enter the initial password you were given.'
      );
      return;
    }

    if (!isValidCapitalStartPassword(cleanNew)) {
      setError(
        lang === 'sw'
          ? 'Nenosiri jipya lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.'
          : 'New password must start with a capital letter (A–Z) and be at least 6 characters.'
      );
      return;
    }

    if (cleanNew === effectiveCurrent) {
      setError(
        lang === 'sw'
          ? 'Nenosiri jipya haliwezi kufanana na nenosiri la awali. Weka nenosiri jipya kabisa.'
          : 'Your new password cannot match the initial password. Please choose a different password.'
      );
      return;
    }

    if (cleanNew !== cleanConfirm) {
      setError(
        lang === 'sw'
          ? 'Nenosiri jipya na uthibitisho havilingani.'
          : 'New password and confirmation do not match.'
      );
      return;
    }

    setSubmitting(true);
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
          currentPassword: effectiveCurrent,
          newPassword: cleanNew,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        token?: string;
        user?: AuthUser;
        error?: string;
      };

      if (!res.ok || !data.token || !data.user) {
        setError(
          data.error ||
            (lang === 'sw'
              ? 'Imeshindikana kuhifadhi nenosiri jipya. Jaribu tena.'
              : 'Failed to save new password. Please try again.')
        );
        return;
      }

      if (isRememberEnabled()) {
        await saveRememberedCredentials(data.user.username, cleanNew, true);
      }

      onPasswordChanged(data.token, data.user);
    } catch {
      setError(
        lang === 'sw'
          ? 'Hitilafu ya mtandao. Hakikisha seva inafanya kazi.'
          : 'Network error. Please make sure the server is running.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#050C18] text-white flex flex-col items-center justify-center px-3.5 py-8 sm:p-6">
      {/* Subtle architectural background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 opacity-25"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(30,144,255,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,144,255,0.12) 1px, transparent 1px)',
          backgroundSize: '46px 46px',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-28 -left-24 h-80 w-80 rounded-full bg-[#1E90FF]/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-28 -right-24 h-80 w-80 rounded-full bg-[#C0143C]/20 blur-3xl"
      />

      <main className="relative z-10 w-full max-w-[468px] robema-login-card-enter">
        <div className="relative rounded-[24px] p-[2px] overflow-hidden bg-[#1E90FF]/70 shadow-[0_0_32px_rgba(30,144,255,0.28),0_24px_60px_rgba(0,0,0,0.72)]">
          <div className="relative rounded-[22px] bg-[#071224] p-[3px]">
            <div className="relative rounded-[19px] border-[1.5px] border-[#C0143C]/90 bg-gradient-to-b from-[#0D1E38]/95 via-[#09162B]/96 to-[#071223]/98 backdrop-blur-xl overflow-hidden px-5 sm:px-7 pt-5 pb-6">
              {/* Top Bar: Language & Sign Out */}
              <div className="flex items-center justify-between gap-2 mb-5">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="h-10 w-10 rounded-full border border-[#C0143C] bg-[#08172E] flex items-center justify-center overflow-hidden shrink-0">
                    <img
                      src={logoSrc}
                      alt={activeBrandName}
                      className={
                        logoSrc === DEFAULT_SYSTEM_LOGO
                          ? 'h-full w-full rounded-full object-cover scale-[1.12]'
                          : 'h-7 w-7 object-contain'
                      }
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold tracking-wide text-white truncate">
                      {activeBrandName}
                    </p>
                    <p className="text-[11px] font-semibold text-sky-300 truncate">
                      {user.schoolName || t.brandSub}
                    </p>
                  </div>
                </div>

                <div
                  className="inline-flex items-center rounded-xl border border-white/10 bg-[#2C3A4E]/75 p-1 text-xs font-bold backdrop-blur-md shrink-0"
                  role="group"
                  aria-label={lang === 'sw' ? 'Chagua lugha' : 'Language selector'}
                >
                  <button
                    type="button"
                    onClick={() => onChangeLang('sw')}
                    aria-pressed={lang === 'sw'}
                    className={`min-w-[40px] py-1 px-2.5 rounded-lg transition-all cursor-pointer ${
                      lang === 'sw'
                        ? 'bg-[#C0143C] text-white shadow-[0_2px_10px_rgba(192,20,60,0.5)]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    SW
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeLang('en')}
                    aria-pressed={lang === 'en'}
                    className={`min-w-[40px] py-1 px-2.5 rounded-lg transition-all cursor-pointer ${
                      lang === 'en'
                        ? 'bg-[#C0143C] text-white shadow-[0_2px_10px_rgba(192,20,60,0.5)]'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    EN
                  </button>
                </div>
              </div>

              {/* Security Setup Notice Banner */}
              <div className="rounded-2xl border border-[#1E90FF]/45 bg-[#0E2240]/80 px-4 py-3.5 space-y-1.5">
                <div className="flex items-center gap-2 text-sky-300">
                  <ShieldCheck className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
                  <h1 className="text-base font-extrabold text-white">
                    {lang === 'sw' ? 'Weka Nenosiri Jipya' : 'Set Your New Password'}
                  </h1>
                </div>
                <p className="text-xs text-sky-100/90 leading-relaxed">
                  {lang === 'sw'
                    ? 'Hii ni mara yako ya kwanza kuingia. Kwa usalama wa akaunti yako, weka namba ya siri (nenosiri) mpya kabla ya kuendelea.'
                    : 'This is your first sign-in. For your account security, please set a new personal password before entering.'}
                </p>
                <div className="pt-1 text-[11px] text-slate-300 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="font-bold text-white">{user.fullName}</span>
                  <span>·</span>
                  <span>{roleLabel}</span>
                  <span>·</span>
                  <span className="font-mono text-sky-300">{user.username}</span>
                </div>
              </div>

              {/* Password Form */}
              <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
                {!initialPassword && (
                  <div>
                    <label
                      htmlFor="first-login-current-pw"
                      className="block text-sm font-medium text-white mb-1.5"
                    >
                      {lang === 'sw'
                        ? 'Nenosiri la Awali (Ulilopewa)'
                        : 'Initial Password (Provided to You)'}
                    </label>
                    <div className="robema-neon-input relative rounded-2xl border-[1.5px] border-[#1E90FF] bg-[#0B182E]/85 p-[2px]">
                      <KeyRound
                        aria-hidden="true"
                        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-sky-400"
                      />
                      <input
                        id="first-login-current-pw"
                        type={showCurrent ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={currentPassword}
                        onChange={(e) => {
                          if (error) setError(null);
                          setCurrentPassword(e.target.value);
                        }}
                        placeholder={
                          lang === 'sw' ? 'Weka nenosiri la awali' : 'Enter initial password'
                        }
                        className="h-11 w-full rounded-[13px] bg-transparent pl-11 pr-12 text-sm text-white placeholder:text-slate-400/70 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCurrent((v) => !v)}
                        aria-label={showCurrent ? t.hidePassword : t.showPassword}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-sky-300 hover:text-white cursor-pointer"
                      >
                        {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="first-login-new-pw"
                    className="block text-sm font-medium text-white mb-1.5"
                  >
                    {lang === 'sw' ? 'Nenosiri Jipya' : 'New Password'}
                  </label>
                  <div className="robema-neon-input relative rounded-2xl border-[1.5px] border-[#1E90FF] bg-[#0B182E]/85 p-[2px]">
                    <Lock
                      aria-hidden="true"
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#C0143C]"
                    />
                    <input
                      id="first-login-new-pw"
                      type={showNew ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => {
                        if (error) setError(null);
                        setNewPassword(e.target.value);
                      }}
                      placeholder={
                        lang === 'sw'
                          ? 'Mfano: Shule@2026 (anza na herufi kubwa)'
                          : 'e.g. Shule@2026 (start with capital letter)'
                      }
                      className="h-11 w-full rounded-[13px] bg-transparent pl-11 pr-12 text-sm text-white placeholder:text-slate-400/70 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((v) => !v)}
                      aria-label={showNew ? t.hidePassword : t.showPassword}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#C0143C] hover:text-rose-400 cursor-pointer"
                    >
                      {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="mt-1.5 text-[11px] text-slate-300/80">
                    {lang === 'sw'
                      ? 'Lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.'
                      : 'Must start with a capital letter (A–Z) and be at least 6 characters.'}
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="first-login-confirm-pw"
                    className="block text-sm font-medium text-white mb-1.5"
                  >
                    {lang === 'sw' ? 'Thibitisha Nenosiri Jipya' : 'Confirm New Password'}
                  </label>
                  <div className="robema-neon-input relative rounded-2xl border-[1.5px] border-[#1E90FF] bg-[#0B182E]/85 p-[2px]">
                    <Lock
                      aria-hidden="true"
                      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#1E90FF]"
                    />
                    <input
                      id="first-login-confirm-pw"
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        if (error) setError(null);
                        setConfirmPassword(e.target.value);
                      }}
                      placeholder={
                        lang === 'sw' ? 'Andika tena nenosiri jipya' : 'Re-enter new password'
                      }
                      className="h-11 w-full rounded-[13px] bg-transparent pl-11 pr-12 text-sm text-white placeholder:text-slate-400/70 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((v) => !v)}
                      aria-label={showConfirm ? t.hidePassword : t.showPassword}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-sky-300 hover:text-white cursor-pointer"
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-[#C0143C]/70 bg-[#C0143C]/15 px-3.5 py-2.5 text-xs font-medium text-rose-100 flex items-start gap-2.5"
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" aria-hidden="true" />
                    <span>{error}</span>
                  </div>
                )}

                <div className="pt-1">
                  <div className="rounded-full p-[2px] border-[1.5px] border-[#1E90FF] shadow-[0_0_20px_rgba(30,144,255,0.28)]">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="robema-btn-shine group h-12 w-full rounded-full bg-gradient-to-r from-[#C0143C] via-[#CC1741] to-[#B51238] hover:brightness-110 active:scale-[0.985] text-white font-semibold text-sm sm:text-base shadow-[0_8px_22px_rgba(192,20,60,0.45)] transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {submitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                      <span>
                        {lang === 'sw'
                          ? 'Hifadhi Nenosiri & Ingia Mfumo'
                          : 'Save Password & Enter Workspace'}
                      </span>
                      {!submitting && (
                        <ArrowRight
                          className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </div>
                </div>
              </form>

              {/* Sign Out Link */}
              <div className="mt-5 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                <span className="text-slate-400">{activeBrandName}</span>
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex items-center gap-1.5 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{lang === 'sw' ? 'Toka' : 'Sign Out'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
