import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronUp,
  FileDown,
  FileSpreadsheet,
  FolderOpen,
  MessageSquareText,
  Printer,
  Search,
} from 'lucide-react';
import {
  ExamLifecycleStatus,
  GradeLetter,
  NextSmsStatus,
  SchoolClass,
  SchoolSettings,
  SchoolState,
  SmsSendPayloadItem,
  SmsSendResponse,
  UserRole,
} from '../types/school';
import { getAssignedSubjectsForClass, isSubjectScopedForClass } from '../utils/assignments';
import {
  GRADE_COMMENTS,
  GRADE_COMMENTS_EN,
  computeClassResults,
  computeGenderStats,
  computeSubjectAnalytics,
  getActiveGrades,
  getActiveSubjectsForClass,
  getGrade,
  getPassingGrades,
  translateSubjectName,
} from '../utils/grading';
import { exportBroadsheetToExcel, exportSubjectMarksheetExcel } from '../utils/excel';
import { GeneratedPdfFile, exportResultsPdf } from '../utils/pdf';
import {
  ANALYTICS_FONT_OPTIONS,
  ANALYTICS_FONT_SIZES,
  ANALYTICS_PAPER_OPTIONS,
  AnalyticsFormatConfig,
  AnalyticsPaperSizeId,
  DEFAULT_RESULTS_FORMAT,
  PaperOrientation,
  getAnalyticsFontOption,
  getAnalyticsPaperOption,
  loadResultsFormat,
  saveResultsFormat,
  toLandscapeCssPageSize,
} from '../utils/analyticsFormat';
import { GradeBadge } from '../components/GradeBadge';
import { PdfReadyBanner } from '../components/PdfReadyBanner';
import { PrintColorToggle } from '../components/PrintColorToggle';
import { SchoolBanner } from '../components/SchoolBanner';
import { SendSmsModal } from '../components/SendSmsModal';
import { MarkCompletionModal } from '../components/MarkCompletionModal';
import { ExamWeightingModal } from '../components/ExamWeightingModal';
import { ClipboardCheck, Scale } from 'lucide-react';
import { Lang, TRANSLATIONS } from '../i18n/translations';

interface ResultsPageProps {
  lang: Lang;
  state: SchoolState;
  userRole: UserRole;
  schoolId?: string | null;
  authToken?: string;
  examStatus?: ExamLifecycleStatus;
  examDeadlineAt?: string;
  isDeadlineExpired?: boolean;
  assignedClasses?: SchoolClass[];
  assignedSubjects?: string[];
  subjectAssignments?: Partial<Record<SchoolClass, string[]>>;
  homeroomClasses?: SchoolClass[];
  teacherName?: string;
  canOpenReports: boolean;
  defaultOpen?: boolean;
  wardView?: boolean;
  resultsFormat?: AnalyticsFormatConfig;
  canSendSms?: boolean;
  smsStatus?: NextSmsStatus;
  onSendSms?: (messages: SmsSendPayloadItem[]) => Promise<SmsSendResponse>;
  canUseExamWeighting?: boolean;
  allowHeadTeacherWeighting?: boolean;
  onToggleHeadTeacherWeighting?: (allow: boolean) => Promise<void>;
  onChangeExamStatus?: (status: ExamLifecycleStatus) => void;
  onUpdateSettings?: (next: SchoolSettings) => void;
  onChangeResultsFormat?: (next: AnalyticsFormatConfig) => void;
  onOpenStudentReport: (studentId: number) => void;
  onOpenMarkEntry?: (cls: SchoolClass) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type SortKey = 'rank' | 'name' | 'total' | 'avg' | string;

export const ResultsPage: React.FC<ResultsPageProps> = ({
  lang,
  state,
  userRole,
  schoolId,
  authToken,
  examStatus = 'Draft',
  examDeadlineAt,
  isDeadlineExpired = false,
  assignedClasses,
  assignedSubjects,
  subjectAssignments,
  homeroomClasses,
  teacherName,
  canOpenReports,
  defaultOpen = false,
  wardView = false,
  resultsFormat,
  canSendSms,
  smsStatus,
  onSendSms,
  canUseExamWeighting,
  allowHeadTeacherWeighting = false,
  onToggleHeadTeacherWeighting,
  onChangeExamStatus,
  onUpdateSettings,
  onChangeResultsFormat,
  onOpenStudentReport,
  onOpenMarkEntry,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const weightingAllowed =
    typeof canUseExamWeighting === 'boolean'
      ? canUseExamWeighting
      : userRole === 'super_admin';
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState<'ALL' | GradeLetter>('ALL');
  const [passFilter, setPassFilter] = useState<'ALL' | 'PASS' | 'FAIL'>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('rank');
  const [sortAsc, setSortAsc] = useState(true);
  const [isResultsOpen, setIsResultsOpen] = useState(Boolean(defaultOpen));
  const [smsModalOpen, setSmsModalOpen] = useState(false);
  const [completionModalOpen, setCompletionModalOpen] = useState(false);
  const [weightingModalOpen, setWeightingModalOpen] = useState(false);
  useEffect(() => {
    if (!weightingAllowed && weightingModalOpen) {
      setWeightingModalOpen(false);
    }
  }, [weightingAllowed, weightingModalOpen]);
  const [readyPdf, setReadyPdf] = useState<GeneratedPdfFile | null>(null);
  const [localFormat, setLocalFormat] = useState<AnalyticsFormatConfig>(() =>
    resultsFormat || loadResultsFormat()
  );
  const activeFormat = resultsFormat || localFormat || DEFAULT_RESULTS_FORMAT;
  const activeColorMode = activeFormat.colorMode || 'color';
  const activeOrientation: PaperOrientation =
    activeFormat.orientation === 'portrait' ? 'portrait' : 'landscape';

  const updateFormat = (next: AnalyticsFormatConfig) => {
    if (onChangeResultsFormat) {
      onChangeResultsFormat(next);
    } else {
      setLocalFormat(next);
      saveResultsFormat(next);
    }
  };

  const fontOption = useMemo(
    () => getAnalyticsFontOption(activeFormat.fontFamily),
    [activeFormat.fontFamily]
  );
  const paperOption = useMemo(
    () => getAnalyticsPaperOption(activeFormat.paperSize),
    [activeFormat.paperSize]
  );

  useEffect(() => {
    const styleId = 'robema-results-print-page';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    const pageCss =
      activeOrientation === 'portrait'
        ? paperOption.cssPageSize
        : toLandscapeCssPageSize(paperOption);
    styleEl.textContent = `@media print { @page { size: ${pageCss}; margin: 5mm 5mm 0.3in 5mm; margin-bottom: 0.3in; } }`;
    return () => {
      styleEl?.remove();
    };
  }, [paperOption, activeOrientation]);

  useEffect(() => {
    return () => {
      if (readyPdf?.url) {
        URL.revokeObjectURL(readyPdf.url);
      }
    };
  }, [readyPdf]);

  const isSubjectScoped = !wardView && isSubjectScopedForClass(userRole, homeroomClasses, state.ui.c);
  const allowSmsAction = !wardView && Boolean(onSendSms) && (canSendSms ?? userRole === 'super_admin');

  const classAllowedSubjects = useMemo(() => {
    if (!isSubjectScoped) return null;
    return new Set(
      getAssignedSubjectsForClass(
        { assignedClasses, assignedSubjects, subjectAssignments },
        state.ui.c
      )
    );
  }, [isSubjectScoped, assignedClasses, assignedSubjects, subjectAssignments, state.ui.c]);

  const activeSubjects = useMemo(() => {
    const base = getActiveSubjectsForClass(state.subj, state.ui.c);
    if (!isSubjectScoped || !classAllowedSubjects) return base;
    return base.filter((sub) => classAllowedSubjects.has(sub.id));
  }, [state.subj, state.ui.c, isSubjectScoped, classAllowedSubjects]);

  const baseResults = useMemo(() => computeClassResults(state), [state]);
  const gradedRows = useMemo(() => baseResults.filter((r) => r.n > 0), [baseResults]);
  const subjectAnalytics = useMemo(() => {
    const list = computeSubjectAnalytics(state, gradedRows);
    if (!isSubjectScoped || !classAllowedSubjects) return list;
    return list.filter((sa) => classAllowedSubjects.has(sa.subject.id));
  }, [state, gradedRows, isSubjectScoped, classAllowedSubjects]);

  const passLabel = getPassingGrades(state.ui.e, state.ui.c, state.set.dM).join('–');

  const overallSummary = useMemo(() => {
    const satCount = gradedRows.length;
    const girlsStats = computeGenderStats(gradedRows, 'K');
    const boysStats = computeGenderStats(gradedRows, 'M');
    const allStats = computeGenderStats(gradedRows);
    const totalSum = gradedRows.reduce((sum, r) => sum + r.t, 0);
    const schoolTotalAvg = satCount > 0 ? totalSum / satCount : null;
    const schoolGrade =
      allStats.avg != null ? getGrade(allStats.avg, state.set.thresholds, state.set.gradeSystem || 'A-E') : '';
    return {
      satCount,
      girlsStats,
      boysStats,
      allStats,
      schoolTotalAvg,
      schoolGrade,
    };
  }, [gradedRows, state.set.thresholds, state.set.gradeSystem]);

  const activeGrades = useMemo(
    () => getActiveGrades(state.set.gradeSystem || 'A-E'),
    [state.set.gradeSystem]
  );

  const gradeCommentEn: Record<GradeLetter, string> = {
    A: 'EXCELLENT',
    B: 'VERY GOOD',
    C: 'GOOD',
    D: 'SATISFACTORY',
    E: 'NEEDS IMPROVEMENT',
    F: 'FAIL',
  };

  const displayedResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = baseResults.filter((r) => {
      if (q && !r.s.n.toLowerCase().includes(q) && !(r.s.regNo && r.s.regNo.toLowerCase().includes(q))) {
        return false;
      }
      if (gradeFilter !== 'ALL' && r.g !== gradeFilter) return false;
      if (passFilter === 'PASS' && !r.passed) return false;
      if (passFilter === 'FAIL' && (r.n === 0 || r.passed)) return false;
      return true;
    });

    return [...filtered].sort((a, b) => {
      const dir = sortAsc ? 1 : -1;
      if (sortKey === 'rank') {
        const aP = typeof a.p === 'number' ? a.p : 99999;
        const bP = typeof b.p === 'number' ? b.p : 99999;
        return (aP - bP) * dir || a.s.n.localeCompare(b.s.n, 'sw');
      }
      if (sortKey === 'name') {
        return a.s.n.localeCompare(b.s.n, 'sw') * dir;
      }
      if (sortKey === 'total') {
        return (b.t - a.t) * dir;
      }
      if (sortKey === 'avg') {
        return ((b.a ?? -1) - (a.a ?? -1)) * dir;
      }
      const sa = a.sc[sortKey] ?? -1;
      const sb = b.sc[sortKey] ?? -1;
      return (sb - sa) * dir;
    });
  }, [baseResults, search, gradeFilter, passFilter, sortKey, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc(!sortAsc);
    } else {
      setSortKey(key);
      setSortAsc(key === 'rank' || key === 'name');
    }
  };

  const handleGeneratePdf = () => {
    if (displayedResults.length === 0) {
      onNotify(
        lang === 'sw' ? 'Hakuna matokeo ya kuchapisha.' : 'No results available to export.',
        'error'
      );
      return;
    }
    try {
      const file = exportResultsPdf(
        lang,
        state,
        displayedResults,
        activeSubjects,
        gradedRows,
        activeFormat
      );
      if (file) {
        setReadyPdf(file);
        const orientLabel =
          activeOrientation === 'portrait'
            ? lang === 'sw'
              ? 'Portrait (Wima)'
              : 'Portrait'
            : lang === 'sw'
              ? 'Landscape (Mlalo)'
              : 'Landscape';
        onNotify(
          lang === 'sw'
            ? `Faili la PDF la Matokeo ya Jumla (${orientLabel}) lipo tayari.`
            : `Results broadsheet PDF (${orientLabel}) ready.`,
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
  };

  const handleExcelExport = () => {
    if (baseResults.length === 0) {
      onNotify(
        lang === 'sw' ? 'Hakuna matokeo ya kupakua.' : 'No results available to export.',
        'error'
      );
      return;
    }
    if (isSubjectScoped) {
      exportSubjectMarksheetExcel(state, baseResults, activeSubjects, teacherName);
      onNotify(
        lang === 'sw'
          ? 'Karatasi ya alama za somo (.xlsx) imepakuliwa.'
          : 'Subject marksheet (.xlsx) downloaded.',
        'success'
      );
      return;
    }
    exportBroadsheetToExcel(state, baseResults, subjectAnalytics, activeSubjects, lang);
    onNotify(
      lang === 'sw'
        ? 'Faili la Excel (Matokeo ya Jumla na Tathmini) limepakuliwa.'
        : 'Excel workbook exported successfully.',
      'success'
    );
  };

  const handlePrintBrowser = () => {
    if (displayedResults.length === 0) {
      onNotify(
        lang === 'sw' ? 'Hakuna matokeo ya kuchapisha.' : 'No results available to print.',
        'error'
      );
      return;
    }
    window.print();
  };

  const actionButtons = (
    <>
      <PrintColorToggle
        lang={lang}
        value={activeColorMode}
        onChange={(mode) => updateFormat({ ...activeFormat, colorMode: mode })}
      />

      <button
        type="button"
        onClick={handlePrintBrowser}
        disabled={displayedResults.length === 0}
        className="w-full sm:w-auto h-10 inline-flex items-center justify-start sm:justify-center gap-2.5 rounded-xl border border-sky-400/55 bg-sky-500/12 hover:bg-sky-500/22 dark:text-sky-100 text-sky-800 px-3.5 text-xs font-bold transition-all disabled:opacity-40 cursor-pointer"
      >
        <Printer className="h-4 w-4 text-sky-600 dark:text-sky-300 shrink-0" />
        <span>{lang === 'sw' ? 'Printi / Chapa' : t.results.printBrowser}</span>
      </button>

      <label
        className="w-full sm:w-auto h-10 inline-flex items-center gap-2 rounded-xl border border-indigo-400/60 bg-indigo-500/10 hover:bg-indigo-500/18 px-3 text-xs font-bold text-indigo-900 dark:text-indigo-100 cursor-pointer"
        title={lang === 'sw' ? 'Mwelekeo wa Karatasi (Portrait / Landscape)' : 'Paper Orientation'}
      >
        <svg
          className="h-4 w-4 shrink-0 text-indigo-700 dark:text-indigo-300"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M5 3h7l3 3v10H5z" fill="currentColor" fillOpacity="0.12" />
          <path d="M10 11h11v10H10z" fill="currentColor" fillOpacity="0.22" />
          <path d="M18 11l3 3h-3z" />
        </svg>
        <span className="shrink-0">
          {lang === 'sw' ? 'Orientation:' : 'Orientation:'}
        </span>
        <select
          value={activeOrientation}
          onChange={(e) =>
            updateFormat({
              ...activeFormat,
              orientation: e.target.value as PaperOrientation,
            })
          }
          aria-label={lang === 'sw' ? 'Mwelekeo wa Karatasi' : 'Paper Orientation'}
          className="bg-transparent text-xs font-extrabold text-indigo-950 dark:text-white focus:outline-none cursor-pointer pr-1"
        >
          <option value="portrait" className="bg-white text-slate-900 dark:bg-[#092420] dark:text-white">
            {lang === 'sw' ? 'Portrait (Wima)' : 'Portrait'}
          </option>
          <option value="landscape" className="bg-white text-slate-900 dark:bg-[#092420] dark:text-white">
            {lang === 'sw' ? 'Landscape (Mlalo)' : 'Landscape'}
          </option>
        </select>
      </label>

      <button
        type="button"
        onClick={handleGeneratePdf}
        className="w-full sm:w-auto h-10 inline-flex items-center justify-start sm:justify-center gap-2.5 rounded-xl border border-emerald-400/70 bg-emerald-500/15 hover:bg-emerald-500/25 dark:text-emerald-100 text-[#025C47] px-3.5 text-xs font-bold transition-all cursor-pointer"
      >
        <FileDown className="h-4 w-4 text-[#025C47] dark:text-emerald-300 shrink-0" />
        <span>{t.results.printPdf}</span>
      </button>

      <button
        type="button"
        onClick={handleExcelExport}
        className="w-full sm:w-auto h-10 inline-flex items-center justify-start sm:justify-center gap-2.5 rounded-xl border border-rose-400/65 bg-rose-500/14 hover:bg-rose-500/24 dark:text-rose-100 text-rose-700 px-3.5 text-xs font-bold transition-all cursor-pointer"
      >
        <FileSpreadsheet className="h-4 w-4 text-rose-600 dark:text-rose-300 shrink-0" />
        <span>
          {isSubjectScoped
            ? t.examLifecycle.downloadSubjectMarksheet
            : t.results.exportExcel}
        </span>
      </button>

      {allowSmsAction && (
        <button
          type="button"
          onClick={() => setSmsModalOpen(true)}
          disabled={baseResults.length === 0}
          className="w-full sm:w-auto h-10 inline-flex items-center justify-start sm:justify-center gap-2.5 rounded-xl border border-amber-400/70 bg-amber-500/15 hover:bg-amber-500/25 dark:text-amber-100 text-amber-800 px-3.5 text-xs font-bold transition-all disabled:opacity-40 cursor-pointer"
        >
          <MessageSquareText className="h-4 w-4 text-amber-600 dark:text-amber-300 shrink-0" />
          <span>{t.sms.sendBtn}</span>
        </button>
      )}
    </>
  );

  return (
    <div className="space-y-4 print:space-y-0 robema-page-enter">
      {/* Search & Grades Card */}
      <div className="no-print robema-card p-4 sm:p-5 dark:border-blue-400/25 space-y-3">
        <div className="text-xs sm:text-sm font-semibold text-[#0C2B23] dark:text-slate-100">
          {lang === 'sw' ? 'Utafutaji na Madaraja' : 'Search & Grades'}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[210px]">
            <Search className="h-4 w-4 text-sky-600 dark:text-sky-300 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                if (e.target.value.trim()) setIsResultsOpen(true);
              }}
              placeholder={t.markEntry.searchPlaceholder}
              className="h-10.5 w-full pl-10 pr-3.5 rounded-xl border border-sky-300 dark:border-sky-400/60 bg-white dark:!bg-[#071B2A]/85 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-300/75 dark:shadow-[0_0_16px_-4px_rgba(56,189,248,0.42)] focus:border-sky-500 dark:focus:border-sky-300 focus:outline-none"
            />
          </div>

          <select
            value={gradeFilter}
            onChange={(e) => {
              setGradeFilter(e.target.value as 'ALL' | GradeLetter);
              setIsResultsOpen(true);
            }}
            className="h-10.5 min-w-[155px] rounded-xl border border-[#025C47]/40 dark:border-emerald-400/55 bg-white dark:!bg-[#092620] px-3.5 text-xs sm:text-sm font-semibold text-[#0C2B23] dark:text-white focus:border-[#026C52] dark:focus:border-emerald-300 focus:outline-none"
          >
            <option value="ALL" className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
              {t.results.allGrades}
            </option>
            {activeGrades.map((g) => (
              <option
                key={g}
                value={g}
                className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white"
              >
                {t.results.gradeLabel} {g}
              </option>
            ))}
          </select>

          <select
            value={passFilter}
            onChange={(e) => {
              setPassFilter(e.target.value as 'ALL' | 'PASS' | 'FAIL');
              setIsResultsOpen(true);
            }}
            className="h-10.5 min-w-[155px] rounded-xl border border-purple-300 dark:border-purple-400/55 bg-white dark:!bg-[#191632] px-3.5 text-xs sm:text-sm font-semibold text-[#0C2B23] dark:text-white focus:border-[#026C52] dark:focus:border-purple-300 focus:outline-none"
          >
            <option value="ALL" className="bg-white text-[#0C2B23] dark:bg-[#191632] dark:text-white">
              {t.results.allStatuses}
            </option>
            <option value="PASS" className="bg-white text-[#0C2B23] dark:bg-[#191632] dark:text-white">
              {t.results.passedOnly} ({passLabel})
            </option>
            <option value="FAIL" className="bg-white text-[#0C2B23] dark:bg-[#191632] dark:text-white">
              {t.results.failedOnly}
            </option>
          </select>
        </div>
      </div>

      <PdfReadyBanner
        lang={lang}
        pdfFile={readyPdf}
        onDismiss={() => setReadyPdf(null)}
      />

      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 dark:border-teal-500/35 bg-teal-50/80 dark:bg-teal-950/35 px-4 py-2.5 text-xs font-medium text-teal-900 dark:text-teal-200">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span
            className={`font-bold ${
              examStatus === 'Published'
                ? 'text-[#026C52] dark:text-emerald-300'
                : examStatus === 'Locked'
                  ? 'text-amber-800 dark:text-amber-300'
                  : 'text-sky-800 dark:text-sky-300'
            }`}
          >
            {t.examLifecycle.statusLabel}: {t.examLifecycle[examStatus]}
          </span>
          <span aria-hidden="true" className="opacity-50">
            ·
          </span>
          <span>
            {wardView
              ? lang === 'sw'
                ? 'Muonekano wa Matokeo ya Shule katika Kata yako (Kusoma na Kuchapisha pekee).'
                : 'Ward school results view (read and print only).'
              : isSubjectScoped
                ? t.examLifecycle.subjectReadOnlyScope
                : isDeadlineExpired
                  ? t.examLifecycle.deadlineExpiredDesc
                  : examStatus === 'Published'
                    ? t.examLifecycle.publishedDesc
                    : examStatus === 'Locked'
                      ? t.examLifecycle.lockedDesc
                      : userRole !== 'super_admin' && userRole !== 'head_teacher'
                        ? t.common.readOnlyNotice
                        : t.examLifecycle.draftDesc}
          </span>
          {examDeadlineAt && (
            <>
              <span aria-hidden="true" className="opacity-50">
                ·
              </span>
              <span className="font-mono tabular-nums">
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

        {(userRole === 'super_admin' || userRole === 'head_teacher') && onChangeExamStatus && (
          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {!wardView && (
              <>
                <button
                  type="button"
                  onClick={() => setCompletionModalOpen(true)}
                  className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-teal-400/70 bg-white dark:bg-[#071D18] px-2.5 text-xs font-bold text-teal-800 dark:text-teal-200 hover:bg-teal-50 dark:hover:bg-[#0D2F29] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>{lang === 'sw' ? 'Orodha ya Ukamili' : 'Completion'}</span>
                </button>
                {weightingAllowed && (
                  <button
                    type="button"
                    onClick={() => setWeightingModalOpen(true)}
                    className={`h-8 inline-flex items-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      state.set.weighting?.enabled
                        ? 'border-amber-400 bg-amber-500/15 text-amber-900 dark:text-amber-200'
                        : 'border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#071D18] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0D2F29]'
                    }`}
                  >
                    <Scale className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      {lang === 'sw' ? 'Wastani wa Asilimia' : 'Weighting'}
                      {state.set.weighting?.enabled ? ' • ON' : ''}
                    </span>
                  </button>
                )}
              </>
            )}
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
      <MarkCompletionModal
        open={completionModalOpen}
        onClose={() => setCompletionModalOpen(false)}
        lang={lang}
        state={state}
        schoolId={schoolId}
        authToken={authToken}
        onJumpToMarkEntry={onOpenMarkEntry}
      />

      {/* Main Results Container */}
      <div
        className="robema-card p-4 sm:p-5 dark:border-teal-400/30 print-container robema-results-sheet"
        style={
          {
            '--results-font-family': fontOption.cssFamily,
            '--results-font-size': `${activeFormat.fontSize}px`,
          } as React.CSSProperties
        }
      >
        {/* Embedded Format Controls when ContextBar is not present (e.g. Ward School Results) */}
        {!onChangeResultsFormat && (
          <div className="no-print mb-3 rounded-xl border border-[#DCE4DF] dark:border-emerald-400/30 bg-slate-50/75 dark:bg-[#061D19] p-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#1E3A34] dark:text-emerald-100 min-w-0">
              <span className="truncate">{t.context.fontLabel}</span>
              <select
                value={activeFormat.fontFamily}
                onChange={(e) =>
                  updateFormat({ ...activeFormat, fontFamily: e.target.value })
                }
                className="h-9.5 w-full rounded-xl border border-[#025C47]/45 bg-white px-3 text-xs font-semibold text-[#0C2B23] focus:border-[#025C47] focus:outline-none dark:border-emerald-400/60 dark:bg-[#092620] dark:text-white"
              >
                {ANALYTICS_FONT_OPTIONS.map((font) => (
                  <option
                    key={font.id}
                    value={font.id}
                    className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white"
                  >
                    {font.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#1E3A34] dark:text-emerald-100">
              <span>{t.context.fontSizeLabel}</span>
              <select
                value={activeFormat.fontSize}
                onChange={(e) =>
                  updateFormat({ ...activeFormat, fontSize: Number(e.target.value) })
                }
                className="h-9.5 w-full rounded-xl border border-[#025C47]/45 bg-white px-3 text-xs font-mono font-semibold text-[#0C2B23] focus:border-[#025C47] focus:outline-none dark:border-emerald-400/60 dark:bg-[#092620] dark:text-white"
              >
                {ANALYTICS_FONT_SIZES.map((sz) => (
                  <option
                    key={sz}
                    value={sz}
                    className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white"
                  >
                    {sz}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#1E3A34] dark:text-emerald-100 min-w-0">
              <span className="truncate">{t.context.paperSizeLabel}</span>
              <select
                value={activeFormat.paperSize}
                onChange={(e) =>
                  updateFormat({
                    ...activeFormat,
                    paperSize: e.target.value as AnalyticsPaperSizeId,
                  })
                }
                className="h-9.5 w-full rounded-xl border border-[#025C47]/45 bg-white px-3 text-xs font-semibold text-[#0C2B23] focus:border-[#025C47] focus:outline-none dark:border-emerald-400/60 dark:bg-[#092620] dark:text-white"
              >
                {ANALYTICS_PAPER_OPTIONS.map((paper) => (
                  <option
                    key={paper.id}
                    value={paper.id}
                    className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white"
                  >
                    {paper.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs font-semibold text-[#1E3A34] dark:text-emerald-100 min-w-0">
              <span className="truncate">{lang === 'sw' ? 'Mwelekeo (Orientation)' : 'Orientation'}</span>
              <select
                value={activeOrientation}
                onChange={(e) =>
                  updateFormat({
                    ...activeFormat,
                    orientation: e.target.value as PaperOrientation,
                  })
                }
                className="h-9.5 w-full rounded-xl border border-[#025C47]/45 bg-white px-3 text-xs font-semibold text-[#0C2B23] focus:border-[#025C47] focus:outline-none dark:border-emerald-400/60 dark:bg-[#092620] dark:text-white"
              >
                <option value="portrait" className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
                  {lang === 'sw' ? 'Portrait (Wima)' : 'Portrait'}
                </option>
                <option value="landscape" className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
                  {lang === 'sw' ? 'Landscape (Mlalo)' : 'Landscape'}
                </option>
              </select>
            </label>
          </div>
        )}

        {/* Launcher View when collapsed */}
        {!isResultsOpen && (
          <div className="no-print py-6 sm:py-8 px-3 flex flex-col items-center justify-center gap-6">
            <p className="text-sm text-center text-slate-600 dark:text-emerald-100/80">
              {lang === 'sw'
                ? 'Bofya kufungua au kuchapisha matokeo ya wanafunzi.'
                : 'Click to open or print student results.'}
            </p>

            <button
              type="button"
              onClick={() => setIsResultsOpen(true)}
              className="inline-flex items-center justify-center gap-3 rounded-2xl border-2 border-[#C8972B] dark:border-[#F5C451] bg-gradient-to-r from-[#025C47] via-[#0B6E68] to-[#025C47] hover:brightness-110 active:scale-[0.985] px-7 py-4 text-sm sm:text-base font-extrabold uppercase tracking-wide text-[#FEF08A] shadow-[0_8px_28px_-6px_rgba(245,196,81,0.45),0_0_24px_-4px_rgba(20,184,166,0.5)] transition-all duration-150 cursor-pointer"
            >
              <FolderOpen className="h-5 w-5 text-[#F5C451] shrink-0" aria-hidden="true" />
              <span>
                {wardView
                  ? lang === 'sw'
                    ? 'FUNGUA MATOKEO'
                    : 'OPEN RESULTS'
                  : lang === 'sw'
                    ? 'OPEN MATOKEO YA JUMLA'
                    : 'OPEN OVERALL RESULTS'}
              </span>
            </button>

            <div className="w-full sm:w-auto max-w-2xl rounded-2xl border border-slate-300 dark:border-white/15 bg-slate-50/90 dark:bg-[#0D1626]/95 p-3 flex flex-wrap items-center justify-center gap-2 shadow-lg">
              {actionButtons}
            </div>
          </div>
        )}

        {/* Expanded Action Toolbar when open */}
        {isResultsOpen && (
          <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setIsResultsOpen(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-emerald-100 hover:bg-slate-50 dark:hover:bg-[#0D2B27] cursor-pointer"
            >
              <ChevronUp className="h-4 w-4" />
              <span>{lang === 'sw' ? 'Kunja Muonekano' : 'Collapse View'}</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">{actionButtons}</div>
          </div>
        )}

        {/* Broadsheet Content (Always visible in Print mode, toggled on screen) */}
        <div
          className={`${
            isResultsOpen ? 'block space-y-5' : 'hidden print:block space-y-4'
          } ${activeColorMode === 'black' ? 'robema-print-bw robema-bw-surface rounded-xl p-3 sm:p-4 print:p-0 print:rounded-none' : ''}`}
        >
          <SchoolBanner
            lang={lang}
            settings={state.set}
            classNameValue={state.ui.c}
            examType={state.ui.e}
            kipindi={state.ui.k}
          />
          {overallSummary.satCount > 0 && (
            <div className="rounded-xl border border-slate-300 dark:border-teal-400/25 bg-slate-50/70 dark:bg-[#071A18]/90 p-3.5 sm:p-4 space-y-3 print:flex print:flex-row print:items-center print:justify-between print:gap-4 print:border-slate-800 print:bg-white print:p-1.5 print:mb-1.5 print:space-y-0">
              <div className="space-y-1 text-xs sm:text-sm font-bold tracking-wide text-[#0F2942] dark:text-slate-100 print:text-black print:text-[10px] print:space-y-0.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>
                    {lang === 'sw' ? 'WALIOFANYA MTIHANI :' : 'CANDIDATES SAT :'}
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white print:text-black">
                    {overallSummary.satCount}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span>
                    {lang === 'sw' ? 'WASTANI WA SHULE :' : 'SCHOOL AVERAGE :'}
                  </span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white print:text-black">
                    {overallSummary.schoolTotalAvg !== null
                      ? overallSummary.schoolTotalAvg.toFixed(4)
                      : '—'}
                  </span>
                  {overallSummary.schoolGrade && (
                    <span
                      className={`inline-block rounded px-2.5 py-0.5 text-[11px] sm:text-xs font-extrabold uppercase tracking-wide daraja-badge-${overallSummary.schoolGrade.toLowerCase()}`}
                    >
                      {lang === 'sw'
                        ? `DARAJA ${overallSummary.schoolGrade} (${GRADE_COMMENTS[overallSummary.schoolGrade].toUpperCase()})`
                        : `GRADE ${overallSummary.schoolGrade} (${gradeCommentEn[overallSummary.schoolGrade]})`}
                    </span>
                  )}
                  {overallSummary.allStats.avg !== null && (
                    <span className="text-[11px] font-medium font-mono text-slate-500 dark:text-[#88AFA6] print:text-slate-700">
                      ({lang === 'sw' ? 'Wastani/Somo' : 'Subj Avg'}:{' '}
                      {overallSummary.allStats.avg.toFixed(1)}/{state.set.maxMark})
                    </span>
                  )}
                </div>
              </div>

              <div>
                <h3 className="text-xs sm:text-sm font-bold uppercase tracking-wide text-[#0F2942] dark:text-slate-100 mb-1.5 print:text-black print:text-[11px]">
                  {lang === 'sw'
                    ? 'MADARAJA YA UFAULU WA UJUMLA'
                    : 'OVERALL PERFORMANCE GRADES'}
                </h3>
                <div className="overflow-x-auto max-w-md">
                  <table className="w-full border-collapse text-xs print-table">
                    <thead>
                      <tr className="bg-slate-200/80 dark:bg-[#0C2E35] text-[#0F2942] dark:text-white print:bg-slate-100 print:text-black">
                        <th className="border border-slate-400 dark:border-teal-500/30 px-3 py-1.5 text-center font-bold">
                          {lang === 'sw' ? 'JINSI' : 'GENDER'}
                        </th>
                        {activeGrades.map((g) => (
                          <th
                            key={g}
                            className="border border-slate-400 dark:border-teal-500/30 px-3 py-1.5 text-center font-bold w-12"
                          >
                            {g}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        {
                          label: lang === 'sw' ? 'WASICHANA' : 'GIRLS',
                          stats: overallSummary.girlsStats,
                          isTotal: false,
                        },
                        {
                          label: lang === 'sw' ? 'WAVULANA' : 'BOYS',
                          stats: overallSummary.boysStats,
                          isTotal: false,
                        },
                        {
                          label: lang === 'sw' ? 'JUMLA' : 'TOTAL',
                          stats: overallSummary.allStats,
                          isTotal: true,
                        },
                      ].map((row) => (
                        <tr
                          key={row.label}
                          className={
                            row.isTotal
                              ? 'bg-slate-100 dark:bg-[#0D262B] font-bold text-slate-900 dark:text-white print:bg-slate-100 print:text-black'
                              : 'bg-white dark:bg-[#07151A] text-slate-800 dark:text-slate-200 print:bg-white print:text-black'
                          }
                        >
                          <td className="border border-slate-400 dark:border-teal-500/25 px-3 py-1.5 text-left font-semibold">
                            {row.label}
                          </td>
                          {activeGrades.map((g) => (
                            <td
                              key={g}
                              className="border border-slate-400 dark:border-teal-500/25 px-3 py-1.5 text-center font-mono tabular-nums"
                            >
                              {row.stats.counts[g]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {displayedResults.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-[#88AFA6]">
              {t.results.emptyMsg}
            </div>
          ) : (
            <div className="overflow-x-auto data-scroll rounded-xl border border-slate-300 dark:border-teal-500/25 print:border-none print:rounded-none">
              <table className="w-full border-collapse text-xs print-table">
                <thead>
                  <tr className="bg-[#0F2942] dark:bg-[#0C2E35] text-white print:bg-[#0F2942]">
                    <th
                      rowSpan={2}
                      className="border border-slate-700 dark:border-teal-500/25 px-2 py-2 text-center w-9 sticky left-0 bg-[#0F2942] dark:bg-[#0C2E35] z-10"
                    >
                      {t.markEntry.colNo}
                    </th>
                    <th
                      rowSpan={2}
                      onClick={() => toggleSort('name')}
                      className="border border-slate-700 dark:border-teal-500/25 px-2.5 py-2 text-left min-w-[175px] sticky left-9 bg-[#0F2942] dark:bg-[#0C2E35] z-10 cursor-pointer hover:bg-slate-800 dark:hover:bg-[#113D45]"
                    >
                      <span className="inline-flex items-center gap-1">
                        {t.markEntry.colName}
                        <ArrowUpDown className="h-3 w-3 opacity-70 no-print" />
                      </span>
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-700 dark:border-teal-500/25 px-1.5 py-2 text-center w-11"
                    >
                      {t.results.colGender}
                    </th>
                    {activeSubjects.map((sub) => (
                      <th
                        key={sub.id}
                        colSpan={3}
                        onClick={() => toggleSort(sub.id)}
                        className="border border-slate-700 dark:border-teal-500/25 px-1.5 py-1.5 text-center uppercase cursor-pointer hover:bg-slate-800 dark:hover:bg-[#113D45]"
                      >
                        {translateSubjectName(sub.name, lang)}
                      </th>
                    ))}
                    <th
                      rowSpan={2}
                      onClick={() => toggleSort('total')}
                      className="border border-slate-700 dark:border-teal-500/25 px-2 py-2 text-right cursor-pointer hover:bg-slate-800 dark:hover:bg-[#113D45]"
                    >
                      {t.markEntry.colTotal}
                    </th>
                    <th
                      rowSpan={2}
                      onClick={() => toggleSort('avg')}
                      className="border border-slate-700 dark:border-teal-500/25 px-2 py-2 text-right cursor-pointer hover:bg-slate-800 dark:hover:bg-[#113D45]"
                    >
                      {t.markEntry.colAvg}
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-700 dark:border-teal-500/25 px-2 py-2 text-center"
                    >
                      {t.results.gradeLabel}
                    </th>
                    <th
                      rowSpan={2}
                      onClick={() => toggleSort('rank')}
                      className="border border-slate-700 dark:border-teal-500/25 px-2 py-2 text-center cursor-pointer hover:bg-slate-800 dark:hover:bg-[#113D45]"
                    >
                      {t.results.colPos}
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-slate-700 dark:border-teal-500/25 px-2.5 py-2 text-left min-w-[95px]"
                    >
                      {t.results.colRemarks}
                    </th>
                  </tr>
                  <tr className="bg-slate-800 dark:bg-[#082228] text-slate-200 text-[10px]">
                    {activeSubjects.map((sub) => (
                      <React.Fragment key={`${sub.id}-sub`}>
                        <th className="border border-slate-700 dark:border-teal-500/25 px-1.5 py-1 text-center">
                          {t.results.colMark}
                        </th>
                        <th className="border border-slate-700 dark:border-teal-500/25 px-1.5 py-1 text-center">
                          {t.results.colGradeShort}
                        </th>
                        <th className="border border-slate-700 dark:border-teal-500/25 px-1.5 py-1 text-center">
                          {t.results.colPosShort}
                        </th>
                      </React.Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {displayedResults.map((r, idx) => (
                    <tr
                      key={r.s.id}
                      className={
                        idx % 2 === 1
                          ? 'bg-slate-50/70 dark:bg-[#0B1E26] hover:bg-emerald-50/40 dark:hover:bg-[#102C34] print:bg-slate-50'
                          : 'bg-white dark:bg-[#07151A] hover:bg-emerald-50/40 dark:hover:bg-[#102C34] print:bg-white'
                      }
                    >
                      <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-center font-mono text-slate-500 dark:text-teal-200/70 sticky left-0 bg-inherit tabular-nums">
                        {idx + 1}
                      </td>
                      <td className="border border-slate-300 dark:border-teal-500/20 px-2.5 py-1.5 text-left font-medium text-slate-900 dark:text-white sticky left-9 bg-inherit print:text-black">
                        {canOpenReports ? (
                          <button
                            type="button"
                            onClick={() => onOpenStudentReport(r.s.id)}
                            className="text-left hover:text-[#026C52] dark:hover:text-emerald-300 hover:underline truncate max-w-[180px] block cursor-pointer"
                          >
                            {r.s.n}
                          </button>
                        ) : (
                          <span className="truncate max-w-[180px] block">{r.s.n}</span>
                        )}
                      </td>
                      <td className="border border-slate-300 dark:border-teal-500/20 px-1.5 py-1.5 text-center font-mono text-slate-700 dark:text-slate-200 print:text-black">
                        {lang === 'sw' ? (r.s.x === 'M' ? 'ME' : 'KE') : r.s.x === 'M' ? 'M' : 'F'}
                      </td>
                      {activeSubjects.map((sub) => {
                        const val = r.sc[sub.id];
                        const g =
                          val != null
                            ? getGrade(val, state.set.thresholds, state.set.gradeSystem || 'A-E')
                            : '';
                        return (
                          <React.Fragment key={`${r.s.id}-${sub.id}`}>
                            <td className="border border-slate-300 dark:border-teal-500/20 px-1.5 py-1.5 text-center font-mono tabular-nums text-slate-800 dark:text-slate-100 print:text-black">
                              {val ?? '—'}
                            </td>
                            <td className="border border-slate-300 dark:border-teal-500/20 px-1 py-1.5 text-center">
                              <GradeBadge grade={g} />
                            </td>
                            <td className="border border-slate-300 dark:border-teal-500/20 px-1.5 py-1.5 text-center font-mono tabular-nums text-slate-500 dark:text-teal-200/75 print:text-slate-700">
                              {r.sp[sub.id] || '—'}
                            </td>
                          </React.Fragment>
                        );
                      })}
                      <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums print:text-black">
                        {r.n > 0 ? r.t : '—'}
                      </td>
                      <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-right font-mono font-semibold text-slate-900 dark:text-white tabular-nums print:text-black">
                        {r.a !== null ? r.a.toFixed(1) : '—'}
                      </td>
                      <td className="border border-slate-300 dark:border-teal-500/20 px-1.5 py-1.5 text-center">
                        <GradeBadge grade={r.g} />
                      </td>
                      <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-center font-mono font-bold text-[#0F2942] dark:text-emerald-300 tabular-nums print:text-black">
                        {r.p || '—'}
                      </td>
                      <td className="border border-slate-300 dark:border-teal-500/20 px-2.5 py-1.5 text-left text-slate-700 dark:text-slate-200 whitespace-nowrap print:text-black">
                        {r.g ? (lang === 'sw' ? GRADE_COMMENTS[r.g] : GRADE_COMMENTS_EN[r.g]) : ''}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {overallSummary.satCount > 0 && subjectAnalytics.length > 0 && (
            <div className="mt-8 sm:mt-10 rounded-xl border border-slate-300 dark:border-teal-400/25 bg-slate-50/70 dark:bg-[#071A18]/90 p-3.5 sm:p-4 print:border-0 print:bg-white print:p-0 print:mt-6 print:mb-0 print:break-inside-avoid">
              <div className="overflow-x-auto data-scroll">
                <table className="competency-band-table w-full border-collapse text-xs print-table">
                  <thead>
                    <tr className="bg-[#0F2942]/10 dark:bg-[#0C2E35] text-[#0F2942] dark:text-white print:bg-slate-100 print:text-black">
                      <th
                        colSpan={9}
                        className="border border-slate-400 dark:border-teal-500/30 px-3 py-2 text-left text-xs sm:text-sm font-bold uppercase tracking-wide print:text-black print:text-[9.5px]"
                      >
                        {lang === 'sw'
                          ? 'UFAULU WA MASOMO KATIKA MAKUNDI YA UMAHIRI'
                          : 'SUBJECT PERFORMANCE IN COMPETENCY BANDS'}
                      </th>
                    </tr>
                    <tr className="bg-[#0F2942]/10 dark:bg-[#0C2E35] text-[#0F2942] dark:text-white print:bg-slate-100 print:text-black">
                      <th className="border border-slate-400 dark:border-teal-500/30 px-2 py-2 text-center font-bold w-12">
                        {lang === 'sw' ? 'NAMBA' : 'NO.'}
                      </th>
                      <th className="border border-slate-400 dark:border-teal-500/30 px-3 py-2 text-left font-bold min-w-[160px]">
                        {lang === 'sw' ? 'SOMO' : 'SUBJECT'}
                      </th>
                      <th className="border border-slate-400 dark:border-teal-500/30 px-2.5 py-2 text-center font-bold">
                        {lang === 'sw' ? 'WALIOSAJILIWA' : 'REGISTERED'}
                      </th>
                      <th className="border border-slate-400 dark:border-teal-500/30 px-2.5 py-2 text-center font-bold">
                        {lang === 'sw' ? 'WALIOFANYA' : 'SAT'}
                      </th>
                      <th className="border border-slate-400 dark:border-teal-500/30 px-2.5 py-2 text-center font-bold">
                        {lang === 'sw' ? 'WALIOFUTIWA/SITISHIWA' : 'WITHHELD/CANCELLED'}
                      </th>
                      <th className="border border-slate-400 dark:border-teal-500/30 px-2.5 py-2 text-center font-bold">
                        {lang === 'sw' ? 'WENYE MATOKEO' : 'WITH RESULTS'}
                      </th>
                      <th className="border border-slate-400 dark:border-teal-500/30 px-2.5 py-2 text-center font-bold">
                        {lang === 'sw'
                          ? `WALIOFAULU (GREDI ${passLabel})`
                          : `PASSED (GRADE ${passLabel})`}
                      </th>
                      <th className="border border-slate-400 dark:border-teal-500/30 px-2.5 py-2 text-center font-bold">
                        {lang === 'sw'
                          ? `WASTANI WA ALAMA (/${state.set.maxMark})`
                          : `AVERAGE SCORE (/${state.set.maxMark})`}
                      </th>
                      <th className="border border-slate-400 dark:border-teal-500/30 px-3 py-2 text-center font-bold min-w-[140px]">
                        {lang === 'sw' ? 'KUNDI LA UMAHIRI' : 'COMPETENCY BAND'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {subjectAnalytics.map((sa, idx) => {
                      const registeredCount = baseResults.length;
                      const bandClass = sa.grade
                        ? `daraja-badge-${sa.grade.toLowerCase()}`
                        : 'bg-slate-100 dark:bg-[#0D262B] text-slate-500';
                      const bandText = sa.grade
                        ? lang === 'sw'
                          ? `DARAJA ${sa.grade} (${GRADE_COMMENTS[sa.grade].toUpperCase()})`
                          : `GRADE ${sa.grade} (${gradeCommentEn[sa.grade]})`
                        : '—';

                      return (
                        <tr
                          key={sa.subject.id}
                          className="bg-white dark:bg-[#07151A] text-slate-800 dark:text-slate-200 print:bg-white print:text-black"
                        >
                          <td className="border border-slate-400 dark:border-teal-500/25 px-2 py-2 text-center align-middle font-mono tabular-nums">
                            {String(idx + 1).padStart(2, '0')}
                          </td>
                          <td className="border border-slate-400 dark:border-teal-500/25 px-3 py-2 text-left align-middle font-semibold uppercase">
                            {translateSubjectName(sa.subject.name, lang)}
                          </td>
                          <td className="border border-slate-400 dark:border-teal-500/25 px-2.5 py-2 text-center align-middle font-mono tabular-nums">
                            {registeredCount}
                          </td>
                          <td className="border border-slate-400 dark:border-teal-500/25 px-2.5 py-2 text-center align-middle font-mono tabular-nums">
                            {sa.count}
                          </td>
                          <td className="border border-slate-400 dark:border-teal-500/25 px-2.5 py-2 text-center align-middle font-mono tabular-nums">
                            0
                          </td>
                          <td className="border border-slate-400 dark:border-teal-500/25 px-2.5 py-2 text-center align-middle font-mono tabular-nums">
                            {sa.count}
                          </td>
                          <td className="border border-slate-400 dark:border-teal-500/25 px-2.5 py-2 text-center align-middle font-mono font-semibold tabular-nums">
                            {sa.passCount}
                          </td>
                          <td className="border border-slate-400 dark:border-teal-500/25 px-2.5 py-2 text-center align-middle font-mono font-semibold tabular-nums">
                            {sa.avg !== null ? sa.avg.toFixed(4) : '—'}
                          </td>
                          <td
                            className={`border border-slate-400 dark:border-teal-500/25 px-3 py-2 text-center align-middle font-extrabold uppercase whitespace-nowrap ${bandClass}`}
                          >
                            {bandText}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <p className="no-print text-xs text-slate-500 dark:text-[#88AFA6]">{t.results.printTip}</p>
        </div>
      </div>

      {allowSmsAction && onSendSms && (
        <SendSmsModal
          open={smsModalOpen}
          lang={lang}
          schoolName={state.set.shule}
          state={state}
          rows={displayedResults.length > 0 ? displayedResults : baseResults}
          subjects={activeSubjects}
          smsStatus={smsStatus || { configured: false, senderId: 'NEXTSMS' }}
          onSendSms={onSendSms}
          onClose={() => setSmsModalOpen(false)}
          onNotify={onNotify}
        />
      )}
      {weightingAllowed && (
        <ExamWeightingModal
          open={weightingModalOpen}
          lang={lang}
          state={state}
          className={state.ui.c}
          userRole={userRole}
          allowHeadTeacherWeighting={allowHeadTeacherWeighting}
          onToggleHeadTeacherWeighting={onToggleHeadTeacherWeighting}
          onUpdateSettings={onUpdateSettings}
          onClose={() => setWeightingModalOpen(false)}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
