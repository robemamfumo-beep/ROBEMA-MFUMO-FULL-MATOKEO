import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  FileDown,
  FileSearch,
  MessageSquareText,
  Printer,
  Scissors,
  User,
  Users,
} from 'lucide-react';
import {
  ExamLifecycleStatus,
  GradeLetter,
  NextSmsStatus,
  ReportRemark,
  SchoolSettings,
  SchoolState,
  SmsSendPayloadItem,
  SmsSendResponse,
  UserRole,
} from '../types/school';
import {
  GRADE_COMMENTS,
  GRADE_LONG_COMMENTS,
  computeClassResults,
  getActiveSubjectsForClass,
  getAutomatedGeneralProgress,
  getAutomatedReportComment,
  getGrade,
  getSchoolLogo,
  makeExamKey,
  translateSubjectName,
} from '../utils/grading';
import {
  CONDUCT_OPTIONS,
  computePreviousExamTrend,
  formatAttendanceText,
  getConductLabel,
} from '../utils/academics';
import { GeneratedPdfFile, exportReportsPdf } from '../utils/pdf';
import { buildVerifyReportUrl, generateQrDataUrl } from '../utils/qr';
import {
  AnalyticsFormatConfig,
  DEFAULT_REPORTS_FORMAT,
  PrintColorMode,
  getAnalyticsFontOption,
  getAnalyticsPaperOption,
} from '../utils/analyticsFormat';
import { PdfReadyBanner } from '../components/PdfReadyBanner';
import { PrintColorToggle } from '../components/PrintColorToggle';
import { SendSmsModal } from '../components/SendSmsModal';
import {
  formatCouncilHeader,
  formatCurrentDateDDMMYYYY,
  formatResultsHeading,
  formatSchoolNameHeader,
} from '../utils/text';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { buildClassRegNoMap } from '../utils/studentNumbering';

interface ReportsPageProps {
  lang: Lang;
  state: SchoolState;
  userRole: UserRole;
  schoolId?: string | null;
  authToken?: string;
  examStatus?: ExamLifecycleStatus;
  examDeadlineAt?: string;
  isDeadlineExpired?: boolean;
  reportFormat?: AnalyticsFormatConfig;
  canSendSms?: boolean;
  smsStatus?: NextSmsStatus;
  onSendSms?: (messages: SmsSendPayloadItem[]) => Promise<SmsSendResponse>;
  onChangeExamStatus?: (status: ExamLifecycleStatus) => void;
  onChangeReportFormat?: (next: AnalyticsFormatConfig) => void;
  onToggleAllReports: (all: boolean) => void;
  onSelectStudent: (studentId: number) => void;
  onUpdateSettings: (next: SchoolSettings) => void;
  onUpdateRemark: <K extends keyof ReportRemark>(
    studentId: number,
    field: K,
    value: ReportRemark[K]
  ) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const GRADE_COMMENTS_EN: Record<GradeLetter, string> = {
  A: 'Excellent',
  B: 'Very Good',
  C: 'Good',
  D: 'Satisfactory',
  E: 'Needs Improvement',
  F: 'Fail',
};

const GRADE_LONG_COMMENTS_EN: Record<GradeLetter, string> = {
  A: 'Outstanding academic performance. Keep up the excellent effort.',
  B: 'Very good performance. A little more focus will reach Grade A.',
  C: 'Good progress. Continue practicing in challenging subjects.',
  D: 'Satisfactory work. Closer follow-up and extra revision are advised.',
  E: 'Below expectations. Urgent collaboration between teacher and parent is needed.',
  F: 'Critically below expectations. Immediate intervention by teacher and parent is required.',
};

export const ReportsPage: React.FC<ReportsPageProps> = ({
  lang,
  state,
  userRole,
  schoolId,
  authToken,
  examStatus = 'Draft',
  examDeadlineAt,
  isDeadlineExpired = false,
  reportFormat = DEFAULT_REPORTS_FORMAT,
  canSendSms,
  smsStatus,
  onSendSms,
  onChangeExamStatus,
  onChangeReportFormat,
  onToggleAllReports,
  onSelectStudent,
  onUpdateRemark,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const [previewOpen, setPreviewOpen] = useState(false);
  const [smsModalOpen, setSmsModalOpen] = useState(false);
  const [readyPdf, setReadyPdf] = useState<GeneratedPdfFile | null>(null);
  const [verifyCodes, setVerifyCodes] = useState<Record<number, string>>({});
  const [qrDataUrls, setQrDataUrls] = useState<Record<number, string>>({});
  const [todayDateText, setTodayDateText] = useState<string>(() => formatCurrentDateDDMMYYYY());
  useEffect(() => {
    const refreshDate = () => {
      const next = formatCurrentDateDDMMYYYY();
      setTodayDateText((prev) => (prev === next ? prev : next));
    };
    const interval = window.setInterval(refreshDate, 60_000);
    return () => window.clearInterval(interval);
  }, []);
  const [localColorMode, setLocalColorMode] = useState<PrintColorMode>(
    reportFormat.colorMode || 'color'
  );
  const activeColorMode: PrintColorMode = onChangeReportFormat
    ? reportFormat.colorMode || 'color'
    : localColorMode;
  const resolvedFormat: AnalyticsFormatConfig = useMemo(
    () => ({ ...reportFormat, colorMode: activeColorMode }),
    [reportFormat, activeColorMode]
  );
  const handleColorModeChange = (mode: PrintColorMode) => {
    if (onChangeReportFormat) {
      onChangeReportFormat({ ...reportFormat, colorMode: mode });
    } else {
      setLocalColorMode(mode);
    }
  };

  const fontOption = useMemo(
    () => getAnalyticsFontOption(reportFormat.fontFamily),
    [reportFormat.fontFamily]
  );
  const paperOption = useMemo(
    () => getAnalyticsPaperOption(reportFormat.paperSize),
    [reportFormat.paperSize]
  );

  useEffect(() => {
    const styleId = 'robema-reports-print-page';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@media print { @page { size: ${paperOption.cssPageSize}; margin: 4mm 5mm; } }`;
    return () => {
      styleEl?.remove();
    };
  }, [paperOption.cssPageSize]);

  useEffect(() => {
    return () => {
      if (readyPdf?.url) {
        URL.revokeObjectURL(readyPdf.url);
      }
    };
  }, [readyPdf]);

  const canEditHeadTeacher = userRole === 'super_admin' || userRole === 'head_teacher';
  const allowSmsAction = Boolean(onSendSms) && (canSendSms ?? userRole === 'super_admin');

  const activeSubjects = useMemo(
    () => getActiveSubjectsForClass(state.subj, state.ui.c),
    [state.subj, state.ui.c]
  );

  const allResults = useMemo(() => computeClassResults(state), [state]);
  const graded = useMemo(() => {
    const filtered = allResults.filter((r) => r.n > 0);
    if (state.ui.c !== 'IV') return filtered;
    return filtered.map((r) => ({
      ...r,
      passed: r.g === 'A' || r.g === 'B' || r.g === 'C' || r.g === 'D',
    }));
  }, [allResults, state.ui.c]);

  const examKey = makeExamKey(state.set.mwaka, state.ui.e, state.ui.k, state.ui.c);
  const examRemarks = state.remarks[examKey] || {};
  const trendSummary = useMemo(
    () => computePreviousExamTrend(state, state.ui.c, examKey, graded, lang),
    [state, examKey, graded, lang]
  );
  const canEditRemarks = examStatus === 'Draft' && !isDeadlineExpired;

  const gradedIdsKey = useMemo(
    () => graded.map((r) => r.s.id).join(','),
    [graded]
  );

  useEffect(() => {
    if (!schoolId || !authToken || graded.length === 0) {
      setVerifyCodes({});
      setQrDataUrls({});
      return;
    }
    let cancelled = false;
    const studentIds = graded.map((r) => r.s.id);
    fetch(`/api/schools/${schoolId}/reports/verify-codes`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ examKey, studentIds }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then(async (data: { codes?: Record<number, string> } | null) => {
        if (cancelled || !data?.codes) return;
        setVerifyCodes(data.codes);
        const entries = await Promise.all(
          Object.entries(data.codes).map(async ([sid, code]) => {
            try {
              const url = await generateQrDataUrl(buildVerifyReportUrl(code, lang), 480);
              return [Number(sid), url] as const;
            } catch {
              return null;
            }
          })
        );
        if (cancelled) return;
        const map: Record<number, string> = {};
        for (const item of entries) {
          if (item) map[item[0]] = item[1];
        }
        setQrDataUrls(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [schoolId, authToken, examKey, gradedIdsKey, lang]);

  const targetReports = useMemo(() => {
    if (state.ui.all) return graded;
    const match = graded.find((r) => r.s.id === state.ui.s);
    return match ? [match] : graded.slice(0, 1);
  }, [graded, state.ui.all, state.ui.s]);

  const activeStudentResult = targetReports[0] || null;
  const activeStudentIndex = activeStudentResult
    ? graded.findIndex((r) => r.s.id === activeStudentResult.s.id)
    : -1;

  const currentClassTeacherName = state.set.teacherNames?.[state.ui.c] || '';
  const currentClassTeacherSignature = state.set.teacherSignatures?.[state.ui.c];

  const stepStudent = (delta: number) => {
    if (graded.length === 0 || activeStudentIndex < 0) return;
    const nextIndex = (activeStudentIndex + delta + graded.length) % graded.length;
    onSelectStudent(graded[nextIndex].s.id);
  };

  const termDisplay = state.ui.k
    ? `${t.exams[state.ui.e]} (${state.ui.k})`
    : t.exams[state.ui.e];

  const regionHeaderText = formatCouncilHeader(
    state.set.hal,
    state.set.mkoa,
    '',
    state.set.councilType,
    lang
  );

  const isDenseSubjects = activeSubjects.length >= 9;

  return (
    <div className="space-y-4">

      {/* Top Action & Navigation Toolbar */}
      <div className="no-print robema-card px-4 py-3.5 space-y-3">
        {/* Row 1: Single/All Toggle + Student Stepper */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-100 dark:bg-[#051C16] p-1 gap-1">
            <button
              type="button"
              onClick={() => onToggleAllReports(false)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                !state.ui.all
                  ? 'bg-gradient-to-r from-[#0F766E] to-[#10B981] text-white shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              {t.reports.singleStudent}
            </button>
            <button
              type="button"
              onClick={() => onToggleAllReports(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                state.ui.all
                  ? 'bg-gradient-to-r from-[#0F766E] to-[#10B981] text-white shadow-[0_0_16px_rgba(16,185,129,0.35)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              {t.reports.allReports} ({graded.length})
            </button>
          </div>

          {!state.ui.all && graded.length > 1 && (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => stepStudent(-1)}
                className="h-8 inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/10 dark:bg-[#2B200B] px-3 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer"
                title={t.reports.prevStudent}
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>{t.reports.prevStudent}</span>
              </button>
              <button
                type="button"
                onClick={() => stepStudent(1)}
                className="h-8 inline-flex items-center gap-1 rounded-lg border border-amber-500/50 bg-amber-500/10 dark:bg-[#2B200B] px-3 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-500/20 transition-colors cursor-pointer"
                title={t.reports.nextStudent}
              >
                <span>{t.reports.nextStudent}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Row 2: A5 Hint + Edit / PDF / Print Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2.5 border-t border-slate-200/70 dark:border-emerald-950/60">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            {t.reports.printA5Hint}
          </span>

          <div className="flex flex-wrap items-center gap-2">
            <PrintColorToggle
              lang={lang}
              compact
              value={activeColorMode}
              onChange={handleColorModeChange}
            />

            <button
              type="button"
              onClick={() => {
                if (targetReports.length === 0) return;
                try {
                  const file = exportReportsPdf(
                    lang,
                    state,
                    targetReports,
                    graded.length,
                    resolvedFormat,
                    qrDataUrls
                  );
                  if (file) {
                    setReadyPdf(file);
                    onNotify(
                      lang === 'sw'
                        ? `Faili la PDF la ripoti ${targetReports.length} (${paperOption.id}) lipo tayari.`
                        : `Exported ${targetReports.length} ${paperOption.id} report card(s) to PDF.`,
                      'success'
                    );
                  }
                } catch {
                  onNotify(
                    lang === 'sw'
                      ? 'Imeshindikana kutengeneza faili la PDF.'
                      : 'Could not generate PDF file.',
                    'error'
                  );
                }
              }}
              disabled={targetReports.length === 0}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-[#026C52] dark:bg-[#053528] px-3.5 text-xs font-semibold text-white dark:text-emerald-200 hover:bg-[#01543f] dark:hover:bg-[#074736] shadow-[0_0_16px_-4px_rgba(16,185,129,0.45)] disabled:opacity-40 transition-colors cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" />
              {t.reports.printA5Btn}
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={targetReports.length === 0}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#B78B28] to-[#D4A438] px-3.5 text-xs font-bold text-[#14110A] hover:brightness-110 shadow-[0_0_16px_-4px_rgba(212,164,56,0.45)] disabled:opacity-40 transition-all cursor-pointer"
              title={t.reports.printBrowserBtn}
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{t.reports.printBrowserBtn}</span>
            </button>

            {allowSmsAction && (
              <button
                type="button"
                onClick={() => setSmsModalOpen(true)}
                disabled={targetReports.length === 0}
                className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/70 bg-amber-500/15 hover:bg-amber-500/25 px-3 text-xs font-bold text-amber-800 dark:text-amber-200 disabled:opacity-40 transition-colors cursor-pointer"
                title={t.sms.sendBtn}
              >
                <MessageSquareText className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
                <span>{state.ui.all ? t.sms.sendBtn : t.sms.sendSingleBtn}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-teal-500/30 bg-white/80 dark:bg-[#071917] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`font-bold ${
              examStatus === 'Published'
                ? 'text-[#026C52] dark:text-emerald-300'
                : examStatus === 'Locked'
                  ? 'text-amber-700 dark:text-amber-300'
                  : 'text-sky-700 dark:text-sky-300'
            }`}
          >
            {t.examLifecycle.statusLabel}: {t.examLifecycle[examStatus]}
          </span>
          <span aria-hidden="true" className="text-slate-400">
            ·
          </span>
          <span className="text-slate-600 dark:text-slate-300">
            {examStatus === 'Published'
              ? t.examLifecycle.publishedDesc
              : isDeadlineExpired
                ? t.examLifecycle.deadlineExpiredDesc
                : lang === 'sw'
                  ? 'Tahadhari: Mtihani huu bado haujatangazwa (Published). Hakikisha Mwalimu Mkuu ameutangaza kabla ya kusambaza ripoti.'
                  : 'Notice: This exam is not Published yet. Ensure the Head Teacher publishes results before distributing report cards.'}
          </span>
          {examDeadlineAt && (
            <>
              <span aria-hidden="true" className="text-slate-400">
                ·
              </span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                {isDeadlineExpired
                  ? t.examLifecycle.deadlineExpiredPrefix
                  : t.examLifecycle.deadlineActivePrefix}{' '}
                {new Date(examDeadlineAt).toLocaleString(lang === 'sw' ? 'sw-TZ' : 'en-GB', {
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </>
          )}
        </div>

        {canEditHeadTeacher && onChangeExamStatus && (
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {(['Draft', 'Locked', 'Published'] as const).map((nextStatus) => {
              const active = examStatus === nextStatus;
              const label =
                nextStatus === 'Draft'
                  ? t.examLifecycle.setDraft
                  : nextStatus === 'Locked'
                    ? t.examLifecycle.setLocked
                    : t.examLifecycle.setPublished;
              return (
                <button
                  key={nextStatus}
                  type="button"
                  onClick={() => onChangeExamStatus(nextStatus)}
                  disabled={active}
                  className={`h-8 rounded-lg border px-2.5 text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer disabled:cursor-default ${
                    active
                      ? nextStatus === 'Published'
                        ? 'border-emerald-500 bg-[#026C52] text-white'
                        : nextStatus === 'Locked'
                          ? 'border-amber-500 bg-amber-500 text-slate-950'
                          : 'border-sky-500 bg-sky-600 text-white'
                      : 'border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#071917] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0D2C27]'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <PdfReadyBanner
        lang={lang}
        pdfFile={readyPdf}
        onDismiss={() => setReadyPdf(null)}
      />

      {!state.ui.all && activeStudentResult && canEditRemarks && (
        <div className="no-print robema-card px-4 py-3 flex flex-wrap items-end gap-3 text-xs">
          <div className="min-w-0 mr-auto">
            <div className="font-bold text-[#0F2942] dark:text-white">
              {lang === 'sw' ? 'Mahudhurio & Tabia' : 'Attendance & Conduct'} —{' '}
              <span className="text-[#026C52] dark:text-emerald-300">
                {activeStudentResult.s.n}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'sw'
                ? 'Hujitokeza moja kwa moja kwenye ripoti ya mwanafunzi (skrini, PDF na QR).'
                : 'Appears automatically on the report card (screen, PDF and QR).'}
            </p>
          </div>
          <label className="flex flex-col gap-1 font-semibold text-slate-700 dark:text-slate-200">
            <span>{lang === 'sw' ? 'Siku Alizohudhuria' : 'Days Present'}</span>
            <input
              type="text"
              inputMode="numeric"
              placeholder="42"
              value={examRemarks[activeStudentResult.s.id]?.attendanceDays || ''}
              onChange={(e) => {
                const v = e.target.value.replace(/[^\d]/g, '').slice(0, 3);
                onUpdateRemark(activeStudentResult.s.id, 'attendanceDays', v || undefined);
              }}
              className="h-8.5 w-24 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#061814] px-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 font-semibold text-slate-700 dark:text-slate-200">
            <span>{lang === 'sw' ? 'Jumla ya Siku' : 'Total Days'}</span>
            <input
              type="text"
              inputMode="numeric"
              placeholder="45"
              value={examRemarks[activeStudentResult.s.id]?.attendanceTotal || ''}
              onChange={(e) => {
                const v = e.target.value.replace(/[^\d]/g, '').slice(0, 3);
                onUpdateRemark(activeStudentResult.s.id, 'attendanceTotal', v || undefined);
              }}
              className="h-8.5 w-24 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#061814] px-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-1 font-semibold text-slate-700 dark:text-slate-200">
            <span>{lang === 'sw' ? 'Tabia / Nidhamu' : 'Conduct / Discipline'}</span>
            <select
              value={examRemarks[activeStudentResult.s.id]?.conduct || ''}
              onChange={(e) =>
                onUpdateRemark(
                  activeStudentResult.s.id,
                  'conduct',
                  e.target.value || undefined
                )
              }
              className="h-8.5 min-w-[155px] rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#061814] px-2.5 text-xs font-semibold text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
            >
              <option value="">{lang === 'sw' ? '— Chagua —' : '— Select —'}</option>
              {CONDUCT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {lang === 'sw' ? opt.sw : opt.en}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {targetReports.length === 0 ? (
        <div className="robema-card p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {t.reports.noReports}
        </div>
      ) : (
        <div className="space-y-4">
          {/* FUNGUA RIPOTI (PREVIEW & PRINT) Collapsible Accordion */}
          <section className="space-y-4">
            <button
              type="button"
              onClick={() => setPreviewOpen((v) => !v)}
              aria-expanded={previewOpen}
              className="no-print w-full flex items-center justify-between gap-4 rounded-2xl bg-gradient-to-r from-[#064E3B] via-[#0F766E] via-55% to-[#B78B28] text-white shadow-[0_12px_30px_-8px_rgba(200,151,43,0.42)] px-5 py-4 text-left transition-all hover:brightness-105 cursor-pointer"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="h-10 w-10 rounded-xl bg-[#04241E]/65 border border-white/15 flex items-center justify-center shrink-0">
                  <FileSearch className="h-5 w-5 text-emerald-200" />
                </span>
                <span className="text-sm sm:text-base font-extrabold uppercase tracking-wide text-white truncate">
                  {lang === 'sw' ? 'FUNGUA RIPOTI (PREVIEW & PRINT)' : 'OPEN REPORT (PREVIEW & PRINT)'}
                </span>
              </div>
              <span className="shrink-0 text-white/90">
                {previewOpen ? (
                  <ChevronUp className="h-5 w-5" />
                ) : (
                  <ChevronDown className="h-5 w-5" />
                )}
              </span>
            </button>

            {/* Live A5 Report Card Sheet(s) — hidden on screen when collapsed, always visible on print */}
            <div className={previewOpen ? 'print-container space-y-6' : 'hidden print:block print-container space-y-6'}>
              {targetReports.map((r) => {
              const stuRemark = examRemarks[r.s.id] || {};
              const gradeWordMap = lang === 'sw' ? GRADE_COMMENTS : GRADE_COMMENTS_EN;

              const defaultTeacherRemark = r.g
                ? getAutomatedReportComment(r.g, state.set.teacherCommentTemplates, lang)
                : '';
              const defaultHeadRemark = r.g
                ? getAutomatedReportComment(r.g, state.set.headCommentTemplates, lang)
                : r.passed
                ? lang === 'sw'
                  ? 'Hongera kwa matokeo mazuri. Endelea kujitahidi zaidi.'
                  : 'Congratulations on good results. Keep working hard.'
                : lang === 'sw'
                ? 'Ongeza juhudi katika masomo yako na fanya mazoezi ya kutosha.'
                : 'Put more effort into your studies and practice regularly.';

              const teacherCommentText = defaultTeacherRemark;
              const headCommentText = defaultHeadRemark;
              const generalProgressText = getAutomatedGeneralProgress(r.g, lang, {
                scores: r.sc,
                subjects: activeSubjects,
                thresholds: state.set.thresholds,
                gradeSystem: state.set.gradeSystem || 'A-E',
              });
              const overallPerfText = r.g
                ? `${gradeWordMap[r.g]} (${r.g} · ${r.a !== null ? r.a.toFixed(1) : '—'})`
                : '—';

              const parentPhoneText = stuRemark.parentPhone ?? r.s.phone ?? '';
              const classRegMap = buildClassRegNoMap(
                state.stu.filter((s) => s.c === state.ui.c),
                state.set.regNo
              );
              const admissionNo =
                (classRegMap.get(r.s.id) && classRegMap.get(r.s.id) !== '-'
                  ? classRegMap.get(r.s.id)
                  : '') ||
                r.s.regNo ||
                `PS-${String(r.s.id).padStart(3, '0')}`;
              const reopeningNoteText =
                state.set.reopeningNote !== undefined && state.set.reopeningNote !== ''
                  ? state.set.reopeningNote
                  : t.reports.defaultReopeningNote;

              return (
                <article
                  key={r.s.id}
                  className={`report-card-a5 robema-report-sheet mx-auto flex flex-col justify-between ${
                    activeColorMode === 'black' ? 'robema-print-bw' : ''
                  }`}
                  style={
                    {
                      width: `${paperOption.widthMm}mm`,
                      maxWidth: '100%',
                      minHeight: `${paperOption.heightMm}mm`,
                      '--report-font-family': fontOption.cssFamily,
                      '--report-font-size': `${reportFormat.fontSize}px`,
                      '--report-paper-height': `${Math.max(120, paperOption.heightMm - 9)}mm`,
                    } as React.CSSProperties
                  }
                >
                  {/* Top & Middle Academic Body */}
                  <div>
                    {/* 1. MODERN INSTITUTIONAL HEADER */}
                    <header className="border-t-2 border-[#C8972B] pt-1.5 pb-1.5 mb-2 border-b border-slate-300">
                      <div className="flex items-center justify-between gap-2.5">
                        {getSchoolLogo(state.set) ? (
                          <div className="h-10 w-10 rounded border border-slate-200 bg-white p-0.5 flex items-center justify-center shrink-0">
                            <img
                              src={getSchoolLogo(state.set)}
                              alt={state.set.shule || t.brand}
                              className="h-full w-full object-contain"
                            />
                          </div>
                        ) : null}
                        <div className="flex-1 text-center min-w-0">
                          <div className="report-txt-region text-[9.5px] font-bold tracking-wider uppercase text-slate-600 leading-tight">
                            {regionHeaderText ||
                              (lang === 'sw'
                                ? '[WEKA MKOA / HALMASHAURI KWENYE MIPANGILIO]'
                                : '[SET REGION & COUNCIL IN SETTINGS]')}
                          </div>
                          <div className="report-txt-title text-[12.5px] font-extrabold uppercase tracking-wide text-[#0C2B23] mt-0.5 leading-tight">
                            {state.set.shule
                              ? formatSchoolNameHeader(
                                  state.set.shule,
                                  lang === 'sw' ? 'SHULE YA MSINGI' : 'PRIMARY SCHOOL',
                                  lang
                                )
                              : lang === 'sw'
                              ? '[WEKA JINA LA SHULE]'
                              : '[SET SCHOOL NAME]'}
                          </div>
                          <div className="report-txt-region mt-1 inline-block rounded-sm bg-[#0C2B23] px-3 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-white leading-tight">
                            {t.reports.reportTitle}
                          </div>
                          <div className="report-txt-xs mt-1 text-[8.3px] font-bold uppercase tracking-wide text-[#0C2B23] leading-tight">
                            {formatResultsHeading(
                              t.exams[state.ui.e],
                              state.ui.k,
                              state.ui.c,
                              state.set.mwaka,
                              lang,
                              state.ui.e
                            )}
                          </div>
                        </div>
                        {getSchoolLogo(state.set) ? (
                          <div className="w-10 shrink-0" aria-hidden="true" />
                        ) : null}
                      </div>
                      <div className="report-txt-base mt-1.5 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-0.5 text-[8.8px] text-slate-700">
                        <span>
                          {t.reports.academicYearLabel}:{' '}
                          <strong className="font-mono tabular-nums text-[#0C2B23]">
                            {state.set.mwaka}
                          </strong>
                        </span>
                        <span className="text-slate-400">·</span>
                        <span>
                          {t.reports.termLabel}:{' '}
                          <strong className="text-[#0C2B23] uppercase">{termDisplay}</strong>
                        </span>
                        {state.set.tareheYaRipoti && (
                          <>
                            <span className="text-slate-400">·</span>
                            <span>
                              {t.reports.reportDateLabel}:{' '}
                              <strong className="uppercase text-[#0C2B23]">
                                {state.set.tareheYaRipoti}
                              </strong>
                            </span>
                          </>
                        )}
                      </div>
                    </header>

                    {/* 2. STRUCTURED STUDENT IDENTITY CARD */}
                    <div className="report-txt-base mb-2 rounded border border-slate-300 bg-slate-50/80 px-2.5 py-1.5 text-[9px] leading-snug space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex-1 min-w-0 flex items-baseline gap-1.5">
                          <span className="font-bold uppercase text-slate-600 shrink-0">
                            {lang === 'sw' ? 'JINA LA MWANAFUNZI:' : 'STUDENT NAME:'}
                          </span>
                          <span className="flex-1 font-extrabold uppercase text-[#0C2B23] truncate">
                            {r.s.n}
                          </span>
                        </div>
                        <div className="shrink-0 flex items-baseline gap-1">
                          <span className="font-bold uppercase text-slate-600 shrink-0">
                            {lang === 'sw' ? 'USAJILI:' : 'ADM NO:'}
                          </span>
                          <span className="font-bold text-[#0C2B23] [font-family:'Times_New_Roman',Times,Georgia,serif]">
                            {admissionNo}
                          </span>
                        </div>
                      </div>

                      <div className="report-txt-sm flex items-baseline justify-between gap-3 border-t border-slate-200 pt-1 text-[8.5px]">
                        <div>
                          <span className="font-bold uppercase text-slate-600">
                            {lang === 'sw' ? 'DARASA: ' : 'CLASS: '}
                          </span>
                          <span className="font-bold text-[#0C2B23]">{state.ui.c}</span>
                        </div>
                        <div>
                          <span className="font-bold uppercase text-slate-600">
                            {lang === 'sw' ? 'MWAKA: ' : 'YEAR: '}
                          </span>
                          <span className="font-mono font-bold text-[#0C2B23]">{state.set.mwaka}</span>
                        </div>
                        <div className="truncate">
                          <span className="font-bold uppercase text-slate-600">
                            {lang === 'sw' ? 'MTIHANI: ' : 'EXAM: '}
                          </span>
                          <span className="font-bold uppercase text-[#0C2B23]">{termDisplay}</span>
                        </div>
                      </div>
                    </div>

                    {/* 3. DYNAMIC SUBJECTS TABLE */}
                    <table
                      className={`w-full border-collapse report-card-a5-table report-txt-table ${
                        isDenseSubjects ? 'text-[8.3px]' : 'text-[9.2px]'
                      }`}
                    >
                      <thead>
                        <tr className="bg-[#0C2B23] text-white font-bold uppercase tracking-wide">
                          <th
                            className={`text-left px-2 ${
                              isDenseSubjects ? 'py-0.5' : 'py-1'
                            }`}
                          >
                            {t.reports.subject}
                          </th>
                          <th
                            className={`text-center px-1.5 w-[20%] ${
                              isDenseSubjects ? 'py-0.5' : 'py-1'
                            }`}
                          >
                            {t.reports.marksCol}
                          </th>
                          <th
                            className={`text-center px-1.5 w-[16%] ${
                              isDenseSubjects ? 'py-0.5' : 'py-1'
                            }`}
                          >
                            {t.reports.gradeCol}
                          </th>
                          <th
                            className={`text-center px-1.5 w-[18%] ${
                              isDenseSubjects ? 'py-0.5' : 'py-1'
                            }`}
                          >
                            {t.reports.positionCol}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {activeSubjects.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-2 py-2 text-center italic text-slate-600">
                              {t.markEntry.noSubjectsTitle}
                            </td>
                          </tr>
                        ) : (
                          activeSubjects.map((sub, sIdx) => {
                            const val = r.sc[sub.id];
                            const g =
                              val != null
                                ? getGrade(
                                    val,
                                    state.set.thresholds,
                                    state.set.gradeSystem || 'A-E'
                                  )
                                : '';
                            return (
                              <tr key={sub.id} className={sIdx % 2 === 1 ? 'bg-slate-50/75' : 'bg-white'}>
                                <td
                                  className={`px-2 font-semibold uppercase text-slate-900 ${
                                    isDenseSubjects ? 'py-[1.5px]' : 'py-[2.5px]'
                                  }`}
                                >
                                  {translateSubjectName(sub.name, lang)}
                                </td>
                                <td
                                  className={`px-1.5 text-center font-mono tabular-nums font-semibold ${
                                    isDenseSubjects ? 'py-[1.5px]' : 'py-[2.5px]'
                                  }`}
                                >
                                  {val ?? '—'}
                                </td>
                                <td
                                  className={`px-1.5 text-center font-extrabold text-[#0C2B23] ${
                                    isDenseSubjects ? 'py-[1.5px]' : 'py-[2.5px]'
                                  }`}
                                >
                                  {g || '—'}
                                </td>
                                <td
                                  className={`px-1.5 text-center font-mono tabular-nums text-slate-700 ${
                                    isDenseSubjects ? 'py-[1.5px]' : 'py-[2.5px]'
                                  }`}
                                >
                                  {r.sp[sub.id] || '—'}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                      <tfoot>
                        <tr className="bg-[#EEF5F1] font-bold">
                          <td className="px-2 py-[2.5px] uppercase text-[#0C2B23]">{t.reports.totalMarks}</td>
                          <td className="px-1.5 py-[2.5px] text-center font-mono tabular-nums text-[#0C2B23]">
                            {r.n > 0 ? r.t : '—'}
                          </td>
                          <td
                            colSpan={2}
                            className="px-2 py-[2.5px] text-[8.2px] font-medium text-center text-slate-700"
                          >
                            {t.reports.subjectsTaken}: {r.n} {t.reports.of} {activeSubjects.length}
                          </td>
                        </tr>
                        <tr className="bg-white font-bold">
                          <td className="px-2 py-[2.5px] uppercase text-[#0C2B23]">{t.reports.averageMarks}</td>
                          <td className="px-1.5 py-[2.5px] text-center font-mono tabular-nums text-[#0C2B23]">
                            {r.a !== null ? r.a.toFixed(1) : '—'}
                          </td>
                          <td
                            colSpan={2}
                            className="px-2 py-[2.5px] text-[8.2px] font-medium text-center text-slate-700"
                          >
                            {t.reports.scaleLabel}: 0 – {state.set.maxMark}
                          </td>
                        </tr>
                        <tr className="bg-slate-50/75 font-bold">
                          <td className="px-2 py-[2.5px] uppercase text-[#0C2B23]">{t.reports.overallGrade}</td>
                          <td className="px-1.5 py-[2.5px] text-center text-[8.3px] font-semibold">
                            {r.g ? gradeWordMap[r.g] : '—'}
                          </td>
                          <td
                            colSpan={2}
                            className="px-1.5 py-[2.5px] text-center font-extrabold text-[#0C2B23]"
                          >
                            {r.g || '—'}
                          </td>
                        </tr>
                        <tr className="bg-[#EEF5F1] font-bold">
                          <td className="px-2 py-[2.5px] uppercase text-[#0C2B23]">
                            {t.reports.overallPosition}
                          </td>
                          <td
                            colSpan={2}
                            className="px-2 py-[2.5px] text-[8.2px] font-medium text-center text-slate-700"
                          >
                            {t.reports.outOfStudents}: {graded.length}
                          </td>
                          <td className="px-1.5 py-[2.5px] text-center font-mono tabular-nums text-[#0C2B23]">
                            {r.p || '—'}
                          </td>
                        </tr>
                      </tfoot>
                    </table>

                    {/* 4. GENERAL STUDENT PERFORMANCE SUMMARY */}
                    <section className="report-txt-base mt-2 rounded border border-slate-200 bg-slate-50/60 px-2.5 py-1.5 text-[9px] leading-snug space-y-1">
                      <div>
                        <span>{t.reports.rankLinePrefix} </span>
                        <span className="inline-block min-w-[24px] border-b border-dotted border-slate-600 text-center font-bold font-mono tabular-nums text-[#0C2B23]">
                          {r.p || '—'}
                        </span>
                        <span> {t.reports.rankLineMid} </span>
                        <span className="inline-block min-w-[24px] border-b border-dotted border-slate-600 text-center font-bold font-mono tabular-nums text-[#0C2B23]">
                          {graded.length}
                        </span>
                        <span> {t.reports.rankLineSuffix}</span>
                      </div>

                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-slate-700">{t.reports.overallPerfLabel}</span>
                        <span className="font-bold text-[#0C2B23]">{overallPerfText}</span>
                        {(() => {
                          const tr = trendSummary?.byStudentId[r.s.id];
                          if (!tr) return null;
                          const up = tr.deltaAvg > 0;
                          const down = tr.deltaAvg < 0;
                          return (
                            <span
                              className={`text-[7.8px] font-bold font-mono tabular-nums ${
                                up
                                  ? 'text-emerald-700'
                                  : down
                                    ? 'text-rose-700'
                                    : 'text-slate-600'
                              }`}
                            >
                              ({up ? '↑ +' : down ? '↓ ' : '→ '}
                              {tr.deltaAvg.toFixed(1)}{' '}
                              {lang === 'sw' ? `kutoka ${tr.prevLabel}` : `vs ${tr.prevLabel}`})
                            </span>
                          );
                        })()}
                      </div>

                      {(() => {
                        const attTxt = formatAttendanceText(
                          stuRemark.attendanceDays,
                          stuRemark.attendanceTotal,
                          lang
                        );
                        const conTxt = getConductLabel(stuRemark.conduct, lang);
                        if (!attTxt && !conTxt) return null;
                        return (
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-[8.4px] text-slate-800">
                            {attTxt && (
                              <span>
                                <strong className="text-slate-700">
                                  {lang === 'sw' ? 'Mahudhurio:' : 'Attendance:'}
                                </strong>{' '}
                                <span className="font-bold font-mono tabular-nums text-[#0C2B23]">
                                  {attTxt}
                                </span>
                              </span>
                            )}
                            {conTxt && (
                              <span>
                                <strong className="text-slate-700">
                                  {lang === 'sw' ? 'Tabia / Nidhamu:' : 'Conduct:'}
                                </strong>{' '}
                                <span className="font-bold uppercase text-[#0C2B23]">{conTxt}</span>
                              </span>
                            )}
                          </div>
                        );
                      })()}

                      <div className="flex items-baseline gap-1">
                        <span className="font-semibold text-slate-700 shrink-0">
                          {t.reports.generalProgressLabel}
                        </span>
                        <span className="flex-1 min-w-0 break-words border-b border-dotted border-slate-600 min-h-[12px] uppercase font-medium text-[#0C2B23]">
                          {generalProgressText}
                        </span>
                      </div>
                    </section>

                    {/* 5. CLASS TEACHER'S COMMENTS & SIGNATURE */}
                    <section className="report-txt-base mt-2 text-[8.8px] leading-snug space-y-1">
                      <div className="flex items-baseline gap-1">
                        <span className="font-bold text-[#0C2B23] shrink-0">{t.reports.teacherRemark}</span>
                        <span className="flex-1 min-w-0 break-words border-b border-dotted border-slate-600 uppercase font-medium">
                          {teacherCommentText}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-baseline gap-x-1.5 text-slate-800">
                        <span>{t.reports.closedOnLabel}</span>
                        <span className="inline-block min-w-[66px] border-b border-dotted border-slate-600 text-center font-semibold">
                          {state.set.tareheKufunga || ''}
                        </span>
                        <span>{t.reports.reopensOnLabel}</span>
                        <span className="inline-block min-w-[66px] border-b border-dotted border-slate-600 text-center font-semibold">
                          {state.set.tareheKufungua || t.reports.toBeAnnounced}
                        </span>
                      </div>

                      <div className="flex items-end justify-between gap-3 pt-0.5">
                        <div className="flex items-baseline gap-1 flex-1 min-w-0">
                          <span className="font-semibold text-slate-700 shrink-0">
                            {t.reports.classTeacher}:
                          </span>
                          <span className="flex-1 border-b border-dotted border-slate-600 font-semibold truncate">
                            {currentClassTeacherName}
                          </span>
                        </div>
                        <div className="flex items-end gap-1.5 w-[44%] shrink-0">
                          <span className="font-semibold text-slate-700 shrink-0">
                            {t.reports.teacherSignLabel}
                          </span>
                          <div className="flex-1 border-b border-dotted border-slate-600 h-6 flex items-end justify-center pb-[1px]">
                            {currentClassTeacherSignature && (
                              <img
                                src={currentClassTeacherSignature}
                                alt={t.reports.teacherSignLabel}
                                className="max-h-6 max-w-full object-contain"
                              />
                            )}
                          </div>
                        </div>
                      </div>

                      {reopeningNoteText && (
                        <div className="report-txt-sm text-center italic text-[8.2px] text-slate-700 font-medium pt-0.5">
                          {reopeningNoteText}
                        </div>
                      )}
                    </section>

                    {/* 6. HEAD TEACHER'S COMMENTS & SIGNATURE */}
                    <section className="report-txt-base mt-1.5 text-[8.8px] leading-snug space-y-1 pt-1 border-t border-slate-200">
                      <div className="flex items-baseline gap-1">
                        <span className="font-bold text-[#0C2B23] shrink-0">{t.reports.headRemark}</span>
                        <span className="flex-1 border-b border-dotted border-slate-600">
                          {headCommentText}
                        </span>
                      </div>

                      <div className="flex items-end gap-2.5 pt-0.5 pr-[11%]">
                        <div className="flex-1 min-w-0 space-y-1">
                          <div className="flex items-baseline gap-1">
                            <span className="font-semibold text-slate-700 shrink-0">
                              {t.reports.headTeacher}:
                            </span>
                            <span className="flex-1 border-b border-dotted border-slate-600 font-semibold truncate">
                              {state.set.mkuu}
                            </span>
                          </div>
                          <div className="flex items-end gap-2.5">
                            <div className="flex items-end gap-1 flex-1 min-w-0">
                              <span className="font-semibold text-slate-700 shrink-0">
                                {t.reports.headSignLabel}
                              </span>
                              <div className="flex-1 border-b border-dotted border-slate-600 h-6 flex items-end justify-center pb-[1px]">
                                {state.set.headSignature && (
                                  <img
                                    src={state.set.headSignature}
                                    alt={t.reports.headSignLabel}
                                    className="max-h-6 max-w-full object-contain"
                                  />
                                )}
                              </div>
                            </div>
                            <div className="flex items-baseline gap-1 shrink-0">
                              <span className="font-semibold text-slate-700 shrink-0">
                                {lang === 'sw' ? 'Tarehe:' : 'Date:'}
                              </span>
                              <span className="border-b border-dotted border-slate-600 px-1 text-[8px] font-semibold font-mono tabular-nums text-[#0C2B23] whitespace-nowrap">
                                {todayDateText}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Official Stamp Box (uploaded image or physical ink stamp box) */}
                        <div
                          className={`w-[64px] h-[52px] shrink-0 rounded flex flex-col items-center justify-center overflow-hidden ${
                            state.set.schoolStamp
                              ? 'border border-transparent'
                              : 'border border-dashed border-slate-500 bg-slate-50/50'
                          }`}
                        >
                          {state.set.schoolStamp ? (
                            <img
                              src={state.set.schoolStamp}
                              alt={t.settings.schoolStampLabel}
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <span className="text-[6.5px] font-bold uppercase tracking-wider text-slate-500 text-center leading-tight px-1">
                              {lang === 'sw' ? 'MUHURI WA SHULE' : 'OFFICIAL STAMP'}
                            </span>
                          )}
                        </div>
                      </div>
                    </section>
                  </div>

                  {/* 7. TEAR-OFF DIVIDER & HARD-COPY PARENT COMMENTS SECTION */}
                  <footer className="mt-2 pt-1">
                    <div className="relative flex items-center my-1">
                      <Scissors className="h-3.5 w-3.5 text-slate-700 shrink-0 mr-1" />
                      <div className="flex-1 border-t border-dashed border-slate-500" />
                    </div>

                    <div className="flex items-start gap-2.5">
                      <div className="flex-1 min-w-0">
                        <div className="text-center">
                          <div className="report-txt-region text-[9.5px] font-extrabold uppercase tracking-wider text-[#0C2B23]">
                            {t.reports.parentSectionTitle}
                          </div>
                          <p className="report-txt-xs text-[8px] text-slate-600 leading-tight mt-0.5">
                            {t.reports.parentSectionInstruction}
                          </p>
                        </div>

                        <div className="report-txt-base mt-1.5 text-[8.8px] leading-snug space-y-1">
                          <div className="font-extrabold uppercase text-[#0C2B23]">
                            {t.reports.parentCommentsQ}
                          </div>
                          <div className="border-b border-dotted border-slate-600 h-3.5" />
                        </div>
                      </div>

                      {/* QR Code for tamper-proof report verification */}
                      {qrDataUrls[r.s.id] && (
                        <div className="w-[68px] shrink-0 flex flex-col items-center justify-center pt-0.5">
                          <img
                            src={qrDataUrls[r.s.id]}
                            alt={lang === 'sw' ? 'QR ya kuthibitisha ripoti' : 'Report verification QR'}
                            style={{ imageRendering: 'pixelated' }}
                            className="w-[66px] h-[66px] bg-white"
                          />
                          <span className="text-[6px] font-bold uppercase tracking-wider text-slate-900 leading-none mt-[1px]">
                            {lang === 'sw' ? 'SCAN HAKIKI' : 'SCAN VERIFY'}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="report-txt-base text-[8.8px] leading-snug space-y-1.5 mt-1">
                      <div className="border-b border-dotted border-slate-600 h-3.5" />

                      <div className="flex items-end justify-between gap-2 pt-0.5">
                        <div className="flex items-baseline gap-1 flex-1 min-w-0">
                          <span className="report-txt-sm font-bold uppercase text-[8.2px] text-slate-700 shrink-0">
                            {t.reports.parentNameLabel}
                          </span>
                          <span className="flex-1 border-b border-dotted border-slate-600 min-h-[12px]" />
                        </div>
                        <div className="flex items-end gap-1 w-[40%] shrink-0">
                          <span className="report-txt-sm font-bold uppercase text-[8.2px] text-slate-700 shrink-0">
                            {t.reports.parentSignLabel}
                          </span>
                          <span className="flex-1 border-b border-dotted border-slate-600 min-h-[12px]" />
                        </div>
                      </div>

                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-1 w-[46%]">
                          <span className="report-txt-sm font-bold text-[8.2px] text-slate-700 shrink-0">
                            {t.reports.parentPhoneLabel}
                          </span>
                          <span className="flex-1 border-b border-dotted border-slate-600 font-mono truncate min-h-[12px]">
                            {parentPhoneText}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1 flex-1 min-w-0">
                          <span className="report-txt-sm font-bold text-[8.2px] text-slate-700 shrink-0">
                            {t.reports.parentEmailLabel}
                          </span>
                          <span className="flex-1 border-b border-dotted border-slate-600 min-h-[12px]" />
                        </div>
                      </div>
                    </div>
                  </footer>
                </article>
              );
            })}
            </div>
          </section>
        </div>
      )}

      {allowSmsAction && onSendSms && (
        <SendSmsModal
          open={smsModalOpen}
          lang={lang}
          schoolName={state.set.shule}
          state={state}
          rows={graded}
          subjects={activeSubjects}
          initialSelectedIds={
            !state.ui.all && activeStudentResult
              ? [activeStudentResult.s.id]
              : undefined
          }
          smsStatus={smsStatus || { configured: false, senderId: 'NEXTSMS' }}
          verifyCodes={verifyCodes}
          onSendSms={onSendSms}
          onClose={() => setSmsModalOpen(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
