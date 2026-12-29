import React, { useMemo } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  ClipboardList,
  Cloud,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Info,
  KeyRound,
  PauseCircle,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  AuthUser,
  ExamLifecycleStatus,
  ExamType,
  PageId,
  SchoolClass,
  SchoolState,
  SchoolSummary,
} from '../types/school';
import {
  computeClassResults,
  computeSchoolOverview,
  getGrade,
  getSchoolLogo,
} from '../utils/grading';
import { GradeBadge } from '../components/GradeBadge';
import { DefaultSystemEmblem, DEFAULT_SYSTEM_LOGO } from '../components/LogoUploader';
import { canTeacherOpenReports } from '../utils/assignments';
import { Lang, TRANSLATIONS } from '../i18n/translations';

interface DashboardPageProps {
  lang: Lang;
  state: SchoolState;
  user: AuthUser;
  allowedPages?: PageId[];
  examStatus?: ExamLifecycleStatus;
  schools?: SchoolSummary[];
  activeSchoolId?: string | null;
  globalLogo?: string;
  cloudConnected?: boolean;
  cloudUserEmail?: string | null;
  cloudSyncing?: boolean;
  lastCloudSyncAt?: string | null;
  onConnectCloudSync?: () => Promise<void> | void;
  onSyncCloudNow?: () => Promise<void> | void;
  onSelectSchoolWorkspace?: (schoolId: string) => void;
  onOpenAdminCredentials?: () => void;
  onNavigate: (page: PageId) => void;
  onSelectClassAndNavigate: (cls: SchoolClass, page: PageId) => void;
  onSelectSavedExam: (mwaka: number, exam: ExamType, kipindi: string, cls: SchoolClass) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  lang,
  state,
  user,
  allowedPages,
  examStatus = 'Draft',
  schools = [],
  activeSchoolId = null,
  globalLogo,
  cloudConnected = false,
  cloudUserEmail = null,
  cloudSyncing = false,
  lastCloudSyncAt = null,
  onConnectCloudSync,
  onSyncCloudNow,
  onSelectSchoolWorkspace,
  onOpenAdminCredentials,
  onNavigate,
  onSelectClassAndNavigate,
  onSelectSavedExam,
}) => {
  const t = TRANSLATIONS[lang];
  const isSuperAdmin = user.role === 'super_admin';
  const canEnterMarks = isSuperAdmin || Boolean(user.canEnterMarks);
  const canOpenReports = canTeacherOpenReports(user);
  const canViewRegistry = isSuperAdmin || user.role === 'head_teacher';
  const isClassScoped = user.role === 'class_teacher' || user.role === 'subject_teacher';
  const allowedClassSet = useMemo(() => new Set(user.assignedClasses), [user.assignedClasses]);
  const allowedPageSet = useMemo(
    () => (allowedPages && allowedPages.length > 0 ? new Set(allowedPages) : null),
    [allowedPages]
  );
  const displayUser = user.fullName?.trim() || user.username;

  const rawOverview = useMemo(() => computeSchoolOverview(state), [state]);
  const overview = useMemo(
    () =>
      isClassScoped
        ? rawOverview.filter((item) => allowedClassSet.has(item.className))
        : rawOverview,
    [rawOverview, isClassScoped, allowedClassSet]
  );

  const currentClassResults = useMemo(
    () => computeClassResults(state).filter((r) => r.n > 0),
    [state]
  );

  const totalStudents = state.stu.length;
  const totalGradedCurrentExam = overview.reduce((acc, item) => acc + item.graded, 0);
  const totalPassedCurrentExam = overview.reduce((acc, item) => acc + item.passCount, 0);

  const schoolAvg = useMemo(() => {
    const valid = overview.filter((o) => o.avg !== null && o.graded > 0);
    if (valid.length === 0) return null;
    const sumWeighted = valid.reduce((acc, o) => acc + (o.avg ?? 0) * o.graded, 0);
    const totalW = valid.reduce((acc, o) => acc + o.graded, 0);
    return totalW > 0 ? sumWeighted / totalW : null;
  }, [overview]);

  const schoolPassRate =
    totalGradedCurrentExam > 0 ? (totalPassedCurrentExam / totalGradedCurrentExam) * 100 : null;

  const savedExamRecords = useMemo(() => {
    const list: {
      key: string;
      mwaka: number;
      exam: ExamType;
      kipindi: string;
      cls: SchoolClass;
      gradedStudents: number;
    }[] = [];

    for (const [key, stuMap] of Object.entries(state.marks)) {
      const parts = key.split('|');
      if (parts.length !== 4) continue;
      const [mwakaStr, examStr, kipindi, clsStr] = parts;
      if (isClassScoped && !allowedClassSet.has(clsStr as SchoolClass)) continue;
      const gradedStudents = Object.values(stuMap).filter(
        (m) => Object.keys(m).length > 0
      ).length;
      if (gradedStudents === 0) continue;
      list.push({
        key,
        mwaka: Number(mwakaStr) || state.set.mwaka,
        exam: examStr as ExamType,
        kipindi,
        cls: clsStr as SchoolClass,
        gradedStudents,
      });
    }
    return list.sort((a, b) => b.mwaka - a.mwaka || a.cls.localeCompare(b.cls));
  }, [state.marks, state.set.mwaka, isClassScoped, allowedClassSet]);

  const isFresh = state.stu.length === 0 && state.subj.length === 0;

  const cloudSyncCard = isSuperAdmin && (onConnectCloudSync || onSyncCloudNow) ? (
    <div
      className={`rounded-2xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
        cloudConnected
          ? 'border-emerald-300/80 dark:border-emerald-400/40 bg-emerald-50/75 dark:bg-[#07261E]/85'
          : 'border-amber-300 dark:border-amber-400/45 bg-amber-50/85 dark:bg-[#231B0B]/85'
      }`}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <span
          className={`h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 ${
            cloudConnected
              ? 'border-emerald-300 dark:border-emerald-400/40 bg-white dark:bg-emerald-500/15 text-[#025C47] dark:text-emerald-300'
              : 'border-amber-300 dark:border-amber-400/40 bg-white dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
          }`}
        >
          <Cloud className="h-4.5 w-4.5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <div className="text-xs sm:text-sm font-bold text-[#0C2B23] dark:text-white">
            {cloudConnected
              ? lang === 'sw'
                ? 'Google Firestore Live Sync Imewashwa'
                : 'Google Firestore Live Sync Active'
              : lang === 'sw'
                ? 'Unganisha Google Firestore Ili Simu na Google AI Zisawazishwe Moja kwa Moja'
                : 'Connect Google Firestore to Sync Phone App and Google AI Live'}
          </div>
          <p className="text-xs text-slate-600 dark:text-emerald-100/75 mt-0.5 truncate">
            {cloudConnected
              ? lang === 'sw'
                ? `Akaunti: ${cloudUserEmail || 'Google'}${
                    lastCloudSyncAt
                      ? ` · Imesawazishwa: ${new Date(lastCloudSyncAt).toLocaleTimeString()}`
                      : ''
                  }`
                : `Account: ${cloudUserEmail || 'Google'}${
                    lastCloudSyncAt
                      ? ` · Synced: ${new Date(lastCloudSyncAt).toLocaleTimeString()}`
                      : ''
                  }`
              : lang === 'sw'
                ? 'Tumia akaunti ileile ya Google kwenye simu na kompyuta ili alama na wanafunzi waonekane kila mahali muda halisi.'
                : 'Sign in with the same Google account on phone and desktop so marks and students appear everywhere in real time.'}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {!cloudConnected && onConnectCloudSync ? (
          <button
            type="button"
            disabled={cloudSyncing}
            onClick={() => void onConnectCloudSync()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#025C47] hover:bg-[#014737] dark:bg-[#10B981] dark:hover:bg-[#34D399] px-3.5 py-2 text-xs font-bold text-white dark:text-[#032018] transition-colors cursor-pointer disabled:opacity-60"
          >
            <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {cloudSyncing
                ? lang === 'sw'
                  ? 'Inaunganisha...'
                  : 'Connecting...'
                : lang === 'sw'
                  ? 'Unganisha Firestore'
                  : 'Connect Firestore'}
            </span>
          </button>
        ) : (
          onSyncCloudNow && (
            <button
              type="button"
              disabled={cloudSyncing}
              onClick={() => void onSyncCloudNow()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-white dark:bg-[#0D2E26] hover:bg-emerald-50 dark:hover:bg-[#133D33] px-3 py-1.5 text-xs font-semibold text-[#025C47] dark:text-emerald-200 transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${cloudSyncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>
                {cloudSyncing
                  ? lang === 'sw'
                    ? 'Inasawazisha...'
                    : 'Syncing...'
                  : lang === 'sw'
                    ? 'Sawazisha Sasa'
                    : 'Sync Now'}
              </span>
            </button>
          )
        )}
      </div>
    </div>
  ) : null;

  const schoolQuickTasks = useMemo(() => {
    const tasks: {
      id: PageId;
      title: string;
      icon: React.ComponentType<{ className?: string }>;
    }[] = [];

    if (canViewRegistry) {
      tasks.push({
        id: 'stu',
        title: t.dash.taskRegisterStudent,
        icon: Users,
      });
    }
    if (canEnterMarks) {
      tasks.push({
        id: 'ent',
        title: t.dash.taskEnterMarks,
        icon: FileSpreadsheet,
      });
    }
    tasks.push({
      id: 'res',
      title: t.dash.taskViewResults,
      icon: ClipboardList,
    });
    if (canOpenReports) {
      tasks.push({
        id: 'rep',
        title: t.dash.taskReports,
        icon: FileText,
      });
    }
    if (tasks.length < 4 && canViewRegistry) {
      tasks.push({
        id: 'subj',
        title: t.dash.taskSubjects,
        icon: BookOpen,
      });
    }
    if (tasks.length < 4) {
      tasks.push({
        id: 'set',
        title: t.dash.taskSettings,
        icon: Settings,
      });
    }
    const filtered = allowedPageSet
      ? tasks.filter((item) => allowedPageSet.has(item.id))
      : tasks;
    return filtered.slice(0, 4);
  }, [canViewRegistry, canEnterMarks, canOpenReports, allowedPageSet, isSuperAdmin, user.role, t]);

  const kpiBadgeClass = {
    rose: 'border-rose-300 dark:border-rose-400/45 bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 dark:shadow-[0_0_16px_-2px_rgba(244,63,94,0.45)]',
    emerald:
      'border-emerald-300 dark:border-emerald-400/45 bg-emerald-50 dark:bg-emerald-500/15 text-[#025C47] dark:text-[#34D399] dark:shadow-[0_0_16px_-2px_rgba(52,211,153,0.45)]',
    cyan: 'border-cyan-300 dark:border-cyan-400/45 bg-cyan-50 dark:bg-cyan-500/15 text-[#0B6E68] dark:text-cyan-300 dark:shadow-[0_0_16px_-2px_rgba(34,211,238,0.42)]',
    coral:
      'border-pink-300 dark:border-pink-400/45 bg-pink-50 dark:bg-pink-500/15 text-pink-600 dark:text-pink-300 dark:shadow-[0_0_16px_-2px_rgba(244,114,182,0.42)]',
  };

  // ============================================================================
  // 1. SUPER ADMIN SYSTEM HOME
  // ============================================================================
  if (isSuperAdmin && !activeSchoolId) {
    const totalSchools = schools.length;
    const activeSchools = schools.filter((s) => s.active).length;
    const totalUsersAll = schools.reduce((acc, s) => acc + s.userCount, 0);
    const totalStudentsAll = schools.reduce((acc, s) => acc + s.studentCount, 0);

    const adminQuickTasks: {
      id: PageId;
      title: string;
      icon: React.ComponentType<{ className?: string }>;
    }[] = [
      {
        id: 'schools',
        title: t.adminHub.registerSchoolBtn,
        icon: Building2,
      },
      {
        id: 'ent',
        title: t.dash.taskEnterMarks,
        icon: FileSpreadsheet,
      },
      {
        id: 'rep',
        title: t.dash.taskReports,
        icon: FileText,
      },
      {
        id: 'set',
        title: t.dash.taskSettings,
        icon: Settings,
      },
    ];

    return (
      <div className="space-y-6 robema-page-enter">
        {/* Welcome Hero Banner */}
        <section className="relative overflow-hidden rounded-2xl border border-teal-400/35 bg-gradient-to-r from-[#052925] via-[#0B5C58] to-[#128983] text-white shadow-[0_14px_38px_-12px_rgba(20,184,166,0.42)]">
          {/* Decorative circular lines on right */}
          <svg
            aria-hidden="true"
            className="pointer-events-none select-none hidden md:block absolute right-0 top-0 h-full w-80 text-white/15 robema-flow-line"
            viewBox="0 0 320 180"
            fill="none"
          >
            <circle cx="255" cy="54" r="56" stroke="currentColor" strokeWidth="1.2" />
            <circle cx="290" cy="128" r="36" stroke="#F5C451" strokeOpacity="0.38" strokeWidth="1.2" />
            <path
              d="M120 165 C 185 110, 240 140, 315 72"
              stroke="currentColor"
              strokeWidth="1.2"
              strokeLinecap="round"
            />
          </svg>

          <div className="relative z-10 p-6 sm:p-7 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
            <div className="flex items-start sm:items-center gap-4 min-w-0">
              <div
                className={`h-14 w-14 flex items-center justify-center shrink-0 overflow-hidden ${
                  globalLogo && globalLogo !== DEFAULT_SYSTEM_LOGO
                    ? 'rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-[#F5C451]/65'
                    : 'rounded-full bg-[#09121C] ring-1 ring-[#38BDF8]/65 shadow-[0_0_20px_rgba(56,189,248,0.32)]'
                }`}
              >
                {globalLogo && globalLogo !== DEFAULT_SYSTEM_LOGO ? (
                  <img src={globalLogo} alt={t.brand} className="h-full w-full object-contain" />
                ) : (
                  <DefaultSystemEmblem className="h-full w-full" />
                )}
              </div>

              <div className="min-w-0">
                <h1 className="font-display text-2xl sm:text-[1.75rem] font-extrabold tracking-tight text-white">
                  {t.dash.welcomeGreeting}, {displayUser}
                </h1>
                <p className="mt-1.5 text-sm text-emerald-50/90 max-w-2xl leading-relaxed">
                  {t.dash.welcomeSystemSub}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              {onOpenAdminCredentials && (
                <button
                  type="button"
                  onClick={onOpenAdminCredentials}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/30 bg-white/10 hover:bg-white/20 active:scale-[0.985] px-3.5 py-2.5 text-xs sm:text-sm font-bold text-white transition-all duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <KeyRound className="h-4 w-4 text-[#F5C451]" aria-hidden="true" />
                  <span>ADMIN_USERNAME &amp; PASSWORD</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigate('schools')}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#F5C451] hover:bg-[#e5b33d] active:scale-[0.985] px-4 py-2.5 text-sm font-bold text-[#041C16] shadow-[0_8px_22px_-6px_rgba(245,196,81,0.5)] transition-all duration-150 whitespace-nowrap cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t.adminHub.registerSchoolBtn}</span>
              </button>
            </div>
          </div>

          <div
            aria-hidden="true"
            className="h-[2px] w-full bg-gradient-to-r from-emerald-400/25 via-[#F5C451]/75 to-teal-300/35"
          />
        </section>

        {cloudSyncCard}

        {/* System-wide 4 KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="robema-card robema-card-interactive p-5">
            <span
              className={`h-10 w-10 rounded-full border flex items-center justify-center ${kpiBadgeClass.rose}`}
            >
              <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="mt-3.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-[#A4C5BE]">
              {t.adminHub.kpiSchools}
            </div>
            <div className="mt-1.5 font-display text-2xl sm:text-[2rem] font-extrabold text-[#0C2B23] dark:text-white tabular-nums leading-none">
              {totalSchools}
            </div>
          </div>

          <div className="robema-card robema-card-interactive p-5">
            <span
              className={`h-10 w-10 rounded-full border flex items-center justify-center ${kpiBadgeClass.emerald}`}
            >
              <ShieldCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="mt-3.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-[#A4C5BE]">
              {t.adminHub.kpiActiveSchools}
            </div>
            <div className="mt-1.5 font-display text-2xl sm:text-[2rem] font-extrabold text-[#025C47] dark:text-[#34D399] tabular-nums leading-none">
              {activeSchools}
            </div>
          </div>

          <div className="robema-card robema-card-interactive p-5">
            <span
              className={`h-10 w-10 rounded-full border flex items-center justify-center ${kpiBadgeClass.cyan}`}
            >
              <UserCheck className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="mt-3.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-[#A4C5BE]">
              {t.adminHub.kpiTotalUsers}
            </div>
            <div className="mt-1.5 font-display text-2xl sm:text-[2rem] font-extrabold text-[#0C2B23] dark:text-white tabular-nums leading-none">
              {totalUsersAll}
            </div>
          </div>

          <div className="robema-card robema-card-interactive p-5">
            <span
              className={`h-10 w-10 rounded-full border flex items-center justify-center ${kpiBadgeClass.coral}`}
            >
              <Users className="h-4.5 w-4.5" aria-hidden="true" />
            </span>
            <div className="mt-3.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-[#A4C5BE]">
              {t.adminHub.kpiTotalStudents}
            </div>
            <div className="mt-1.5 font-display text-2xl sm:text-[2rem] font-extrabold text-[#0C2B23] dark:text-white tabular-nums leading-none">
              {totalStudentsAll}
            </div>
          </div>
        </div>

        {/* Common Tasks Strip */}
        <section className="space-y-3">
          <h2 className="font-display text-base font-bold text-[#0C2B23] dark:text-white tracking-tight">
            {t.dash.quickTasksTitle}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {adminQuickTasks.map((task, idx) => {
              const Icon = task.icon;
              const isPrimary = idx === 0;
              return (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => onNavigate(task.id)}
                  className={`group rounded-2xl border px-4 py-3.5 text-left flex items-center gap-3.5 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 ${
                    isPrimary
                      ? 'bg-white border-[#025C47]/35 shadow-sm hover:border-[#025C47] dark:bg-[#071D19]/90 dark:border-emerald-400/55 dark:shadow-[0_0_24px_-6px_rgba(16,185,129,0.4)] hover:dark:border-emerald-300'
                      : 'bg-white border-[#DCE4DF] shadow-sm hover:border-[#025C47] dark:bg-[#071917]/85 dark:border-teal-400/35 dark:shadow-[0_0_20px_-6px_rgba(20,184,166,0.28)] hover:dark:border-teal-300/75'
                  }`}
                >
                  <span
                    className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 ${
                      isPrimary
                        ? 'border-[#025C47]/20 bg-[#025C47]/10 text-[#025C47] dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : 'border-[#0B6E68]/20 bg-[#0B6E68]/10 text-[#0B6E68] dark:border-teal-400/35 dark:bg-teal-500/12 dark:text-teal-300'
                    }`}
                  >
                    <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                  </span>
                  <span className="font-semibold text-sm text-[#0C2B23] dark:text-white leading-snug">
                    {task.title}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Registered Schools Grid */}
        <section className="space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[#0C2B23] dark:text-white tracking-tight">
              {t.dash.chooseSchoolTitle}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('schools')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#025C47] dark:text-[#5EEAD4] hover:underline cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#025C47] rounded"
            >
              <span>{t.nav.schools}</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          {schools.length === 0 ? (
            <div className="robema-card border-dashed p-8 text-center space-y-3">
              <Building2 className="h-10 w-10 text-slate-300 dark:text-teal-700 mx-auto" aria-hidden="true" />
              <p className="text-sm text-slate-600 dark:text-emerald-100/75">{t.adminHub.noSchools}</p>
              <button
                type="button"
                onClick={() => onNavigate('schools')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#025C47] hover:bg-[#014737] dark:bg-[#0D9488] dark:hover:bg-[#0F766E] px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{t.dash.registerFirstSchool}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {schools.map((sch) => (
                <div
                  key={sch.id}
                  className="rounded-2xl border border-[#DCE4DF] dark:border-teal-400/30 bg-white dark:bg-gradient-to-br dark:from-[#0C3B36]/85 dark:via-[#07211E]/92 dark:to-[#051513]/95 p-5 flex flex-col justify-between gap-4 shadow-sm dark:shadow-[0_10px_28px_-10px_rgba(20,184,166,0.3)] hover:border-[#025C47] dark:hover:border-teal-300/60 transition-all duration-150"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="font-display font-extrabold text-base uppercase tracking-tight text-[#0C2B23] dark:text-white leading-snug">
                        {sch.name}
                      </h3>
                      <span
                        className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${
                          sch.active
                            ? 'text-[#025C47] dark:text-[#34D399]'
                            : 'text-red-700 dark:text-red-300'
                        }`}
                      >
                        {sch.active ? (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <PauseCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>{sch.active ? t.adminHub.activeStatus : t.adminHub.suspendedStatus}</span>
                      </span>
                    </div>
                    <p className="text-xs uppercase tracking-wide text-slate-500 dark:text-[#9BC4BC] mt-1">
                      {[sch.council, sch.region].filter(Boolean).join(' · ') || '—'}
                    </p>
                    <p className="text-xs font-mono tabular-nums text-slate-600 dark:text-emerald-200/70 mt-2">
                      {sch.studentCount} {t.dash.studentsWord} · {sch.userCount} users
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectSchoolWorkspace?.(sch.id)}
                    className="w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#025C47] bg-[#025C47] hover:bg-[#014737] text-white dark:border-teal-400/55 dark:bg-[#082924]/85 dark:hover:bg-[#0C3C35] dark:text-emerald-100 dark:shadow-[0_0_16px_-4px_rgba(45,212,191,0.35)] active:scale-[0.985] px-3 py-2 text-xs font-semibold transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F5C451]"
                  >
                    <span>{t.adminHub.openWorkspace}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    );
  }

  // ============================================================================
  // 2. SCHOOL WORKSPACE HOME
  // ============================================================================
  const activeSchoolLabel = state.set.shule.trim() || t.dash.schoolDefault;

  return (
    <div className="space-y-6 robema-page-enter">
      {/* Welcome Banner Crest */}
      <section className="relative overflow-hidden rounded-2xl border border-teal-400/35 bg-gradient-to-r from-[#052925] via-[#0B5C58] to-[#128983] text-white shadow-[0_14px_38px_-12px_rgba(20,184,166,0.42)]">
        <svg
          aria-hidden="true"
          className="pointer-events-none select-none hidden md:block absolute right-0 top-0 h-full w-80 text-white/15 robema-flow-line"
          viewBox="0 0 320 180"
          fill="none"
        >
          <circle cx="255" cy="54" r="56" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="290" cy="128" r="36" stroke="#F5C451" strokeOpacity="0.38" strokeWidth="1.2" />
          <path
            d="M120 165 C 185 110, 240 140, 315 72"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
        </svg>

        <div className="relative z-10 p-6 sm:p-7 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            {(() => {
              const schoolLogo = getSchoolLogo(state.set);
              return (
                <div
                  className={`h-14 w-14 flex items-center justify-center shrink-0 overflow-hidden ${
                    schoolLogo
                      ? 'rounded-xl bg-white p-1.5 shadow-sm ring-1 ring-[#F5C451]/65'
                      : 'rounded-xl bg-white/10 text-emerald-100 ring-1 ring-white/25 shadow-sm'
                  }`}
                >
                  {schoolLogo ? (
                    <img
                      src={schoolLogo}
                      alt={state.set.shule || t.brand}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <GraduationCap className="h-7 w-7 text-[#F5C451]" />
                  )}
                </div>
              );
            })()}

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-emerald-100/90">
                <span className="font-semibold text-[#F5C451]">{t.roles[user.role]}</span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{activeSchoolLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {t.dash.year} {state.set.mwaka}
                </span>
              </div>
              <h1 className="mt-1 font-display text-2xl sm:text-[1.75rem] font-extrabold tracking-tight text-white">
                {t.dash.welcomeGreeting}, {displayUser}
              </h1>
              <p className="mt-1 text-sm text-emerald-50/90 flex flex-wrap items-center gap-2">
                <span>
                  {t.dash.viewingExam}:{' '}
                  <span className="font-semibold text-white">{t.exams[state.ui.e]}</span>
                  {state.ui.k ? ` (${state.ui.k})` : ''} · {t.context.classPrefix} {state.ui.c}
                </span>
                <span className="inline-flex items-center rounded-full border border-white/25 bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  {t.examLifecycle[examStatus]}
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {canEnterMarks ? (
              <button
                type="button"
                onClick={() => onNavigate('ent')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#F5C451] hover:bg-[#e5b33d] active:scale-[0.985] px-4 py-2.5 text-sm font-bold text-[#041C16] shadow-[0_8px_22px_-6px_rgba(245,196,81,0.5)] transition-all duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                <span>{t.dash.enterMarks}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('res')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#F5C451] hover:bg-[#e5b33d] active:scale-[0.985] px-4 py-2.5 text-sm font-bold text-[#041C16] shadow-[0_8px_22px_-6px_rgba(245,196,81,0.5)] transition-all duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <ClipboardList className="h-4 w-4" aria-hidden="true" />
                <span>{t.dash.actionResults}</span>
              </button>
            )}
          </div>
        </div>

        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-emerald-400/25 via-[#F5C451]/75 to-teal-300/35"
        />
      </section>

      {cloudSyncCard}

      {!canEnterMarks && (
        <div className="flex items-center gap-2.5 rounded-xl border border-teal-200 dark:border-teal-500/35 bg-teal-50/70 dark:bg-teal-950/35 px-4 py-3 text-xs font-medium text-teal-950 dark:text-teal-200">
          <Info className="h-4 w-4 shrink-0 text-[#0B6E68] dark:text-[#5EEAD4]" aria-hidden="true" />
          <span>{t.common.readOnlyNotice}</span>
        </div>
      )}

      {/* Onboarding Quick Setup when fresh (Super Admin only) */}
      {isSuperAdmin && isFresh && (
        <section className="robema-card p-6">
          <h2 className="font-display text-base font-bold text-[#0C2B23] dark:text-white">
            {t.dash.quickStartTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-[#A4C5BE]">{t.dash.quickStartDesc}</p>
          <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={() => onNavigate('set')}
              className="text-left p-4 rounded-xl border border-[#DCE4DF] dark:border-teal-500/25 hover:border-[#025C47] dark:hover:border-teal-300/60 hover:bg-[#F7FAF8] dark:hover:bg-[#0B231E] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#025C47]"
            >
              <div className="text-xs font-semibold text-[#025C47] dark:text-[#5EEAD4]">{t.dash.step1}</div>
              <div className="mt-1 font-bold text-slate-900 dark:text-white">{t.dash.step1Title}</div>
              <p className="mt-1 text-xs text-slate-600 dark:text-[#94BCB3]">{t.dash.step1Desc}</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('subj')}
              className="text-left p-4 rounded-xl border border-[#DCE4DF] dark:border-teal-500/25 hover:border-[#025C47] dark:hover:border-teal-300/60 hover:bg-[#F7FAF8] dark:hover:bg-[#0B231E] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#025C47]"
            >
              <div className="text-xs font-semibold text-[#025C47] dark:text-[#5EEAD4]">{t.dash.step2}</div>
              <div className="mt-1 font-bold text-slate-900 dark:text-white">{t.dash.step2Title}</div>
              <p className="mt-1 text-xs text-slate-600 dark:text-[#94BCB3]">{t.dash.step2Desc}</p>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('stu')}
              className="text-left p-4 rounded-xl border border-[#DCE4DF] dark:border-teal-500/25 hover:border-[#025C47] dark:hover:border-teal-300/60 hover:bg-[#F7FAF8] dark:hover:bg-[#0B231E] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#025C47]"
            >
              <div className="text-xs font-semibold text-[#025C47] dark:text-[#5EEAD4]">{t.dash.step3}</div>
              <div className="mt-1 font-bold text-slate-900 dark:text-white">{t.dash.step3Title}</div>
              <p className="mt-1 text-xs text-slate-600 dark:text-[#94BCB3]">{t.dash.step3Desc}</p>
            </button>
          </div>
        </section>
      )}

      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="robema-card robema-card-interactive p-5">
          <span
            className={`h-10 w-10 rounded-full border flex items-center justify-center ${kpiBadgeClass.rose}`}
          >
            <Users className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="mt-3.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-[#A4C5BE]">
            {t.dash.kpiTotalStudents}
          </div>
          <div className="mt-1.5 font-display text-2xl sm:text-[2rem] font-extrabold text-[#0C2B23] dark:text-white tabular-nums leading-none">
            {totalStudents}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-[#88AFA6] tabular-nums">
            {state.subj.length} · {t.dash.kpiSubjectsCount}
          </p>
        </div>

        <div className="robema-card robema-card-interactive p-5">
          <span
            className={`h-10 w-10 rounded-full border flex items-center justify-center ${kpiBadgeClass.cyan}`}
          >
            <GraduationCap className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="mt-3.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-[#A4C5BE]">
            {t.dash.kpiGraded}
          </div>
          <div className="mt-1.5 font-display text-2xl sm:text-[2rem] font-extrabold text-[#0C2B23] dark:text-white tabular-nums leading-none">
            {totalGradedCurrentExam}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-[#88AFA6] tabular-nums">
            {t.context.classPrefix} {state.ui.c}: {currentClassResults.length} {t.dash.kpiGradedInClass}
          </p>
        </div>

        <div className="robema-card robema-card-interactive p-5">
          <span
            className={`h-10 w-10 rounded-full border flex items-center justify-center ${kpiBadgeClass.coral}`}
          >
            <BookOpen className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="mt-3.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-[#A4C5BE]">
            {t.dash.kpiSchoolAvg}
          </div>
          <div className="mt-1.5 flex items-center gap-2.5">
            <span className="font-display text-2xl sm:text-[2rem] font-extrabold text-[#0C2B23] dark:text-white tabular-nums leading-none">
              {schoolAvg !== null ? schoolAvg.toFixed(1) : '—'}
            </span>
            {schoolAvg !== null && (
              <GradeBadge
                grade={getGrade(
                  schoolAvg,
                  state.set.thresholds,
                  state.set.gradeSystem || 'A-E'
                )}
                size="md"
              />
            )}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-[#88AFA6] tabular-nums">
            {t.dash.kpiOutOf} {state.set.maxMark}
          </p>
        </div>

        <div className="robema-card robema-card-interactive p-5">
          <span
            className={`h-10 w-10 rounded-full border flex items-center justify-center ${kpiBadgeClass.emerald}`}
          >
            <BarChart3 className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="mt-3.5 text-xs sm:text-sm font-medium text-slate-600 dark:text-[#A4C5BE]">
            {t.dash.kpiPassRate}
          </div>
          <div className="mt-1.5 font-display text-2xl sm:text-[2rem] font-extrabold text-[#025C47] dark:text-[#34D399] tabular-nums leading-none">
            {schoolPassRate !== null ? `${schoolPassRate.toFixed(1)}%` : '—'}
          </div>
          <p className="mt-2 text-xs text-slate-500 dark:text-[#88AFA6] tabular-nums">
            {totalPassedCurrentExam} {t.dash.kpiPassedOf} {totalGradedCurrentExam}
          </p>
        </div>
      </div>

      {/* Common Tasks Strip */}
      <section className="space-y-3">
        <h2 className="font-display text-base font-bold text-[#0C2B23] dark:text-white tracking-tight">
          {t.dash.quickTasksTitle}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {schoolQuickTasks.map((task, idx) => {
            const Icon = task.icon;
            const isPrimary = idx === 0;
            return (
              <button
                key={task.id}
                type="button"
                onClick={() => onNavigate(task.id)}
                className={`group rounded-2xl border px-4 py-3.5 text-left flex items-center gap-3.5 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 ${
                  isPrimary
                    ? 'bg-white border-[#025C47]/35 shadow-sm hover:border-[#025C47] dark:bg-[#071D19]/90 dark:border-emerald-400/55 dark:shadow-[0_0_24px_-6px_rgba(16,185,129,0.4)] hover:dark:border-emerald-300'
                    : 'bg-white border-[#DCE4DF] shadow-sm hover:border-[#025C47] dark:bg-[#071917]/85 dark:border-teal-400/35 dark:shadow-[0_0_20px_-6px_rgba(20,184,166,0.28)] hover:dark:border-teal-300/75'
                }`}
              >
                <span
                  className={`h-10 w-10 rounded-xl border flex items-center justify-center shrink-0 ${
                    isPrimary
                      ? 'border-[#025C47]/20 bg-[#025C47]/10 text-[#025C47] dark:border-emerald-400/40 dark:bg-emerald-500/15 dark:text-emerald-300'
                      : 'border-[#0B6E68]/20 bg-[#0B6E68]/10 text-[#0B6E68] dark:border-teal-400/35 dark:bg-teal-500/12 dark:text-teal-300'
                  }`}
                >
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span className="font-semibold text-sm text-[#0C2B23] dark:text-white leading-snug">
                  {task.title}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Class Overview Table + Saved Exams */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-2 robema-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0C2B23] dark:text-white">
                {t.dash.classOverviewTitle} — {t.exams[state.ui.e]}
                {state.ui.k ? ` (${state.ui.k})` : ''}
              </h2>
              <p className="text-xs text-slate-500 dark:text-[#88AFA6] mt-0.5">
                {t.dash.classOverviewSub}
              </p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4 text-left">{t.dash.colClass}</th>
                  <th className="py-2.5 px-3 text-right">{t.dash.colEnrolled}</th>
                  <th className="py-2.5 px-3 text-right">{t.dash.colGraded}</th>
                  <th className="py-2.5 px-3 text-right">{t.dash.colAvg}</th>
                  <th className="py-2.5 px-3 text-center">{t.dash.colGrade}</th>
                  <th className="py-2.5 px-3 text-right">{t.dash.colPassRate}</th>
                  <th className="py-2.5 px-4 text-right">{t.dash.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overview.map((row) => (
                  <tr key={row.className} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {t.context.classPrefix} {row.className}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.enrolled}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                      {row.graded}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-slate-900">
                      {row.avg !== null ? row.avg.toFixed(1) : '—'}
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      {row.avg !== null ? (
                        <GradeBadge
                          grade={getGrade(
                            row.avg,
                            state.set.thresholds,
                            state.set.gradeSystem || 'A-E'
                          )}
                        />
                      ) : (
                        <span className="text-slate-300 dark:text-teal-700">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {row.passRate !== null ? `${row.passRate.toFixed(1)}%` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <div className="inline-flex items-center gap-2">
                        {canEnterMarks && (
                          <>
                            <button
                              type="button"
                              onClick={() => onSelectClassAndNavigate(row.className, 'ent')}
                              className="text-xs font-semibold text-[#025C47] dark:text-[#5EEAD4] hover:underline whitespace-nowrap cursor-pointer"
                            >
                              {t.dash.actionMarks}
                            </button>
                            <span className="text-slate-300 dark:text-teal-700" aria-hidden="true">·</span>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectClassAndNavigate(row.className, 'res')}
                          className="text-xs font-semibold text-[#0C2B23] dark:text-emerald-100 hover:underline whitespace-nowrap cursor-pointer"
                        >
                          {t.dash.actionResults}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Saved Exams History */}
        <div className="robema-card overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="font-display text-base font-bold text-[#0C2B23] dark:text-white">
              {t.dash.savedExamsTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-[#88AFA6] mt-0.5">
              {t.dash.savedExamsSub}
            </p>
          </div>
          <div className="flex-1 divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
            {savedExamRecords.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500 dark:text-[#88AFA6]">
                <ClipboardList className="h-8 w-8 mx-auto text-slate-300 dark:text-teal-700 mb-2" aria-hidden="true" />
                {t.dash.noSavedExams}
              </div>
            ) : (
              savedExamRecords.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() =>
                    onSelectSavedExam(item.mwaka, item.exam, item.kipindi, item.cls)
                  }
                  className="group w-full px-5 py-3 text-left hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#025C47]"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {t.context.classPrefix} {item.cls} · {t.exams[item.exam] || item.exam}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {item.kipindi ? `${item.kipindi} · ` : ''}
                      {t.dash.year} {item.mwaka} ·{' '}
                      <span className="font-mono tabular-nums">{item.gradedStudents}</span>{' '}
                      {t.dash.studentsWord}
                    </div>
                  </div>
                  <ArrowRight
                    aria-hidden="true"
                    className="h-4 w-4 text-slate-400 group-hover:text-[#025C47] dark:group-hover:text-[#5EEAD4] transition-transform duration-150 group-hover:translate-x-0.5 shrink-0"
                  />
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
