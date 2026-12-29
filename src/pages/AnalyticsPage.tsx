import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  ChevronDown,
  ChevronUp,
  Download,
  FileBarChart2,
  FileDown,
  Printer,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { GradeLetter, SchoolClass, SchoolState, UserRole } from '../types/school';
import { getAssignedSubjectsForClass, isSubjectScopedForClass } from '../utils/assignments';
import {
  computeClassResults,
  computeGenderStats,
  computeSubjectAnalytics,
  getActiveGrades,
  getActiveSubjectsForClass,
  getGrade,
  getPassingGrades,
  listAvailableExamKeysForClass,
  makeExamKey,
  translateSubjectName,
} from '../utils/grading';
import {
  RemedialCutoffMode,
  computePreviousExamTrend,
  computeRemedialList,
  exportRemedialListCsv,
} from '../utils/academics';
import { GeneratedPdfFile, exportAnalyticsPdf } from '../utils/pdf';
import {
  AnalyticsFormatConfig,
  DEFAULT_ANALYTICS_FORMAT,
  PrintColorMode,
  getAnalyticsFontOption,
  getAnalyticsPaperOption,
} from '../utils/analyticsFormat';
import { GradeBadge } from '../components/GradeBadge';
import { PdfReadyBanner } from '../components/PdfReadyBanner';
import { PrintColorToggle } from '../components/PrintColorToggle';
import { SchoolBanner } from '../components/SchoolBanner';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { formatResultsHeading } from '../utils/text';

interface AnalyticsPageProps {
  lang: Lang;
  state: SchoolState;
  userRole: UserRole;
  assignedClasses?: SchoolClass[];
  assignedSubjects?: string[];
  subjectAssignments?: Partial<Record<SchoolClass, string[]>>;
  homeroomClasses?: SchoolClass[];
  analyticsFormat?: AnalyticsFormatConfig;
  onChangeAnalyticsFormat?: (next: AnalyticsFormatConfig) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const AnalyticsPage: React.FC<AnalyticsPageProps> = ({
  lang,
  state,
  userRole,
  assignedClasses,
  assignedSubjects,
  subjectAssignments,
  homeroomClasses,
  analyticsFormat = DEFAULT_ANALYTICS_FORMAT,
  onChangeAnalyticsFormat,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const [readyPdf, setReadyPdf] = useState<GeneratedPdfFile | null>(null);
  const [showFullAnalytics, setShowFullAnalytics] = useState(false);
  const [localColorMode, setLocalColorMode] = useState<PrintColorMode>(
    analyticsFormat.colorMode || 'color'
  );
  const activeColorMode: PrintColorMode = onChangeAnalyticsFormat
    ? analyticsFormat.colorMode || 'color'
    : localColorMode;
  const resolvedFormat: AnalyticsFormatConfig = useMemo(
    () => ({ ...analyticsFormat, colorMode: activeColorMode }),
    [analyticsFormat, activeColorMode]
  );
  const handleColorModeChange = (mode: PrintColorMode) => {
    if (onChangeAnalyticsFormat) {
      onChangeAnalyticsFormat({ ...analyticsFormat, colorMode: mode });
    } else {
      setLocalColorMode(mode);
    }
  };
  const GRADES = useMemo(
    () => getActiveGrades(state.set.gradeSystem || 'A-E'),
    [state.set.gradeSystem]
  );

  const fontOption = useMemo(
    () => getAnalyticsFontOption(analyticsFormat.fontFamily),
    [analyticsFormat.fontFamily]
  );
  const paperOption = useMemo(
    () => getAnalyticsPaperOption(analyticsFormat.paperSize),
    [analyticsFormat.paperSize]
  );

  useEffect(() => {
    const styleId = 'robema-analytics-print-page';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@media print { @page { size: ${paperOption.cssPageSize}; margin: 8mm; } }`;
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

  const passGrades: GradeLetter[] = useMemo(
    () =>
      state.ui.c === 'IV'
        ? ['A', 'B', 'C', 'D']
        : getPassingGrades(state.ui.e, state.ui.c, state.set.dM),
    [state.ui.c, state.ui.e, state.set.dM]
  );
  const passLabel = `${passGrades[0]}–${passGrades[passGrades.length - 1]}`;

  const results = useMemo(() => computeClassResults(state), [state]);
  const graded = useMemo(() => {
    const filtered = results.filter((r) => r.n > 0);
    if (state.ui.c !== 'IV') return filtered;
    return filtered.map((r) => ({
      ...r,
      passed: r.g !== '' && passGrades.includes(r.g),
    }));
  }, [results, state.ui.c, passGrades]);

  const overallStats = useMemo(() => computeGenderStats(graded), [graded]);
  const boysStats = useMemo(() => computeGenderStats(graded, 'M'), [graded]);
  const girlsStats = useMemo(() => computeGenderStats(graded, 'K'), [graded]);

  const subjectAnalytics = useMemo(() => {
    const list = computeSubjectAnalytics(state, graded, state.ui.c, state.ui.e, passGrades);
    if (!isSubjectScopedForClass(userRole, homeroomClasses, state.ui.c)) return list;
    const allowed = new Set(
      getAssignedSubjectsForClass(
        { assignedClasses, assignedSubjects, subjectAssignments },
        state.ui.c
      )
    );
    return list.filter((sa) => allowed.has(sa.subject.id));
  }, [state, graded, passGrades, userRole, assignedClasses, assignedSubjects, subjectAssignments, homeroomClasses]);

  const subjectInsights = useMemo(() => {
    const valid = subjectAnalytics.filter((s) => s.avg !== null);
    if (valid.length === 0) return { best: null, weakest: null };
    const sorted = [...valid].sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
    return {
      best: sorted[0],
      weakest: sorted[sorted.length - 1],
    };
  }, [subjectAnalytics]);

  const histogram = useMemo(() => {
    const step = state.set.maxMark / 10;
    const bins = Array.from({ length: 10 }, (_, idx) => ({
      label: `${Math.round(idx * step)}–${Math.round((idx + 1) * step)}`,
      count: 0,
    }));
    for (const r of graded) {
      if (r.a === null) continue;
      const idx = Math.min(9, Math.max(0, Math.floor(r.a / step)));
      bins[idx].count++;
    }
    const maxCount = Math.max(1, ...bins.map((b) => b.count));
    return { bins, maxCount };
  }, [graded, state.set.maxMark]);

  const availableExams = useMemo(
    () => listAvailableExamKeysForClass(state, state.ui.c),
    [state, state.ui.c]
  );
  const [compareKey, setCompareKey] = useState<string>('');

  useEffect(() => {
    if (compareKey && !availableExams.some((e) => e.key === compareKey)) {
      setCompareKey('');
    }
  }, [availableExams, compareKey]);

  const comparisonData = useMemo(() => {
    if (!compareKey) return null;
    const selected = availableExams.find((e) => e.key === compareKey);
    if (!selected) return null;
    const prevResults = computeClassResults(
      state,
      state.ui.c,
      selected.exam,
      selected.kipindi
    ).filter((r) => r.n > 0);
    const prevMap = new Map(prevResults.map((r) => [r.s.id, r]));

    const diffs = graded
      .map((curr) => {
        const prev = prevMap.get(curr.s.id);
        if (!prev || curr.a === null || prev.a === null) return null;
        return {
          student: curr.s,
          currAvg: curr.a,
          prevAvg: prev.a,
          delta: curr.a - prev.a,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.delta - a.delta);

    const prevClassAvg =
      prevResults.length > 0
        ? prevResults.reduce((acc, r) => acc + (r.a ?? 0), 0) / prevResults.length
        : null;

    return {
      label: `${t.exams[selected.exam] || selected.exam}${selected.kipindi ? ` (${selected.kipindi})` : ''} · ${selected.mwaka}`,
      prevClassAvg,
      classDelta:
        overallStats.avg !== null && prevClassAvg !== null
          ? overallStats.avg - prevClassAvg
          : null,
      mostImproved: diffs.slice(0, 5),
      mostDeclined: [...diffs].reverse().slice(0, 5),
    };
  }, [compareKey, availableExams, state, graded, overallStats.avg, t.exams]);

  const currentExamKey = useMemo(
    () => makeExamKey(state.set.mwaka, state.ui.e, state.ui.k, state.ui.c),
    [state.set.mwaka, state.ui.e, state.ui.k, state.ui.c]
  );

  const autoTrend = useMemo(
    () => computePreviousExamTrend(state, state.ui.c, currentExamKey, graded, lang),
    [state, currentExamKey, graded, lang]
  );

  const [remedialCutoff, setRemedialCutoff] = useState<RemedialCutoffMode>('below50');
  const [remedialSubjectId, setRemedialSubjectId] = useState<string>('ALL');

  const classSubjectsForRemedial = useMemo(() => {
    const base = getActiveSubjectsForClass(state.subj, state.ui.c);
    if (!isSubjectScopedForClass(userRole, homeroomClasses, state.ui.c)) return base;
    const allowed = new Set(
      getAssignedSubjectsForClass(
        { assignedClasses, assignedSubjects, subjectAssignments },
        state.ui.c
      )
    );
    return base.filter((s) => allowed.has(s.id));
  }, [
    state.subj,
    state.ui.c,
    userRole,
    homeroomClasses,
    assignedClasses,
    assignedSubjects,
    subjectAssignments,
  ]);

  const remedialData = useMemo(
    () => computeRemedialList(state, graded, classSubjectsForRemedial, remedialCutoff),
    [state, graded, classSubjectsForRemedial, remedialCutoff]
  );

  const filteredRemedialEntries = useMemo(() => {
    if (remedialSubjectId === 'ALL') return remedialData.entries;
    return remedialData.entries.filter((e) => e.subjectId === remedialSubjectId);
  }, [remedialData.entries, remedialSubjectId]);

  const topTen = graded.slice(0, 10);
  const bottomTen = graded.length > 10 ? [...graded].slice(-10).reverse() : [...graded].reverse();

  return (
    <div className="space-y-4 robema-page-enter">
      {/* Criteria & Print/PDF Action Bar */}
      <div className="no-print robema-card px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="text-xs sm:text-sm text-slate-600 dark:text-emerald-100/80">
          {t.analytics.passCriteria}:{' '}
          <b className="text-[#0C2B23] dark:text-white font-bold">{passLabel}</b>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <PrintColorToggle
            lang={lang}
            value={activeColorMode}
            onChange={handleColorModeChange}
          />

          <button
            type="button"
            onClick={() => {
              if (graded.length === 0) {
                onNotify(
                  lang === 'sw' ? 'Hakuna data za tathmini za kuchapisha.' : 'No analytics data to export.',
                  'error'
                );
                return;
              }
              try {
                const file = exportAnalyticsPdf(lang, state, {
                  graded,
                  overallStats,
                  boysStats,
                  girlsStats,
                  subjectAnalytics,
                  passLabel,
                  format: resolvedFormat,
                  histogram,
                  subjectInsights,
                  comparisonData,
                });
                if (file) {
                  setReadyPdf(file);
                  onNotify(
                    lang === 'sw'
                      ? 'Faili la PDF la Tathmini ya Ufaulu lipo tayari.'
                      : 'Performance analytics PDF ready.',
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
            disabled={graded.length === 0}
            className="h-9.5 inline-flex items-center gap-2 rounded-xl border border-emerald-400/70 bg-emerald-500/15 hover:bg-emerald-500/25 text-[#025C47] dark:text-emerald-100 px-3.5 text-xs font-bold disabled:opacity-40 transition-all cursor-pointer"
          >
            <FileDown className="h-4 w-4 text-[#025C47] dark:text-emerald-300" />
            <span>{t.analytics.printAnalytics}</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={graded.length === 0}
            className="h-9.5 inline-flex items-center gap-2 rounded-xl border border-[#C8972B]/70 dark:border-[#F5C451]/65 bg-amber-500/10 hover:bg-amber-500/20 text-[#9A6F10] dark:text-[#FEF08A] px-3.5 text-xs font-bold disabled:opacity-40 transition-all cursor-pointer"
          >
            <Printer className="h-4 w-4 text-[#9A6F10] dark:text-[#F5C451]" />
            <span>{t.analytics.printBrowser}</span>
          </button>
        </div>
      </div>

      <PdfReadyBanner
        lang={lang}
        pdfFile={readyPdf}
        onDismiss={() => setReadyPdf(null)}
      />

      {userRole !== 'super_admin' && (
        <div className="no-print rounded-xl border border-teal-200 dark:border-teal-500/35 bg-teal-50/80 dark:bg-teal-950/35 px-4 py-2.5 text-xs font-medium text-teal-900 dark:text-teal-200">
          {t.common.readOnlyNotice}
        </div>
      )}

      {/* Main Analytics Container */}
      <div className="robema-card p-5 sm:p-6 dark:border-teal-400/30 print-container space-y-5">
        {graded.length === 0 ? (
          <div className="space-y-5">
            <SchoolBanner
              lang={lang}
              settings={state.set}
              classNameValue={state.ui.c}
              examType={state.ui.e}
              kipindi={state.ui.k}
              subtitleOverride={
                lang === 'sw'
                  ? `TATHMINI YA ${formatResultsHeading(
                      t.exams[state.ui.e],
                      state.ui.k,
                      state.ui.c,
                      state.set.mwaka,
                      lang,
                      state.ui.e
                    ).replace(/^MATOKEO YA\s+/i, '')}`
                  : `ASSESSMENT — ${formatResultsHeading(
                      t.exams[state.ui.e],
                      state.ui.k,
                      state.ui.c,
                      state.set.mwaka,
                      lang,
                      state.ui.e
                    )}`
              }
            />
            <div className="py-10 text-center text-sm text-slate-500 dark:text-[#88AFA6]">
              {t.analytics.noData}
            </div>
          </div>
        ) : (
          <>
            {/* Prominent Toggle Bar: FUNGUA TATHMINI KAMILI */}
            <button
              type="button"
              onClick={() => setShowFullAnalytics((v) => !v)}
              aria-expanded={showFullAnalytics}
              className="no-print w-full rounded-2xl border-2 border-[#025C47]/60 dark:border-emerald-400/75 bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-[#08352E] dark:via-[#0B4A42] dark:to-[#072B27] hover:brightness-105 active:scale-[0.995] px-4 py-3.5 flex items-center justify-between gap-3 shadow-sm dark:shadow-[0_0_26px_-4px_rgba(16,185,129,0.5)] transition-all duration-150 cursor-pointer"
            >
              <div className="flex items-center gap-3.5">
                <span className="h-10 w-10 rounded-xl bg-white dark:bg-emerald-50 text-[#025C47] flex items-center justify-center shrink-0 shadow-xs">
                  <FileBarChart2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-[#0C2B23] dark:text-white">
                  {showFullAnalytics
                    ? lang === 'sw'
                      ? 'FUNGA TATHMINI KAMILI'
                      : 'HIDE FULL ANALYTICS'
                    : lang === 'sw'
                    ? 'FUNGUA TATHMINI KAMILI'
                    : 'OPEN FULL ANALYTICS'}
                </span>
              </div>
              {showFullAnalytics ? (
                <ChevronUp className="h-5 w-5 text-[#025C47] dark:text-emerald-200 shrink-0" />
              ) : (
                <ChevronDown className="h-5 w-5 text-[#025C47] dark:text-emerald-200 shrink-0" />
              )}
            </button>

            {/* Full Analytics Breakdown (Always visible in Print mode, toggled on screen) */}
            <div
              className={`robema-analytics-sheet mx-auto w-full ${
                activeColorMode === 'black' ? 'robema-print-bw robema-bw-surface rounded-xl p-3 sm:p-4' : ''
              } ${
                showFullAnalytics ? 'block space-y-6 pt-1' : 'hidden print:block space-y-6'
              }`}
              style={
                {
                  maxWidth: `${paperOption.widthMm}mm`,
                  '--analytics-font-family': fontOption.cssFamily,
                  '--analytics-font-size': `${analyticsFormat.fontSize}px`,
                } as React.CSSProperties
              }
            >
              <SchoolBanner
                lang={lang}
                settings={state.set}
                classNameValue={state.ui.c}
                examType={state.ui.e}
                kipindi={state.ui.k}
                subtitleOverride={
                  lang === 'sw'
                    ? `TATHMINI YA ${formatResultsHeading(
                        t.exams[state.ui.e],
                        state.ui.k,
                        state.ui.c,
                        state.set.mwaka,
                        lang,
                        state.ui.e
                      ).replace(/^MATOKEO YA\s+/i, '')}`
                    : `ASSESSMENT — ${formatResultsHeading(
                        t.exams[state.ui.e],
                        state.ui.k,
                        state.ui.c,
                        state.set.mwaka,
                        lang,
                        state.ui.e
                      )}`
                }
              />

              {/* 4 Centered KPI Cards (2x2 Grid) */}
              <div className="grid grid-cols-2 gap-4 print-avoid-break">
                <div className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/70 dark:bg-[#081F1C]/90 p-4 sm:p-5 text-center print:bg-slate-50 print:border-slate-300">
                  <div className="analytics-scale-sm text-xs font-semibold text-slate-500 dark:text-[#9BC4BC] print:text-slate-600">
                    {t.analytics.satExam}
                  </div>
                  <div className="analytics-kpi-value mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-[#0F2942] dark:text-white tabular-nums print:text-black">
                    {overallStats.total}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/70 dark:bg-[#081F1C]/90 p-4 sm:p-5 text-center print:bg-slate-50 print:border-slate-300">
                  <div className="analytics-scale-sm text-xs font-semibold text-slate-500 dark:text-[#9BC4BC] print:text-slate-600">
                    {t.analytics.classAvg} (/{state.set.maxMark})
                  </div>
                  <div className="mt-1.5 flex items-center justify-center gap-2">
                    <span className="analytics-kpi-value font-display text-2xl sm:text-3xl font-extrabold text-[#0F2942] dark:text-white tabular-nums print:text-black">
                      {overallStats.avg !== null ? overallStats.avg.toFixed(1) : '—'}
                    </span>
                    {overallStats.avg !== null && (
                      <GradeBadge
                        grade={getGrade(
                          overallStats.avg,
                          state.set.thresholds,
                          state.set.gradeSystem || 'A-E'
                        )}
                        size="md"
                      />
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/70 dark:bg-[#081F1C]/90 p-4 sm:p-5 text-center print:bg-slate-50 print:border-slate-300">
                  <div className="analytics-scale-sm text-xs font-semibold text-slate-500 dark:text-[#9BC4BC] print:text-slate-600">
                    {t.analytics.passed} ({passLabel})
                  </div>
                  <div className="analytics-kpi-value mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-[#0F2942] dark:text-white tabular-nums print:text-black">
                    {overallStats.passCount}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/70 dark:bg-[#081F1C]/90 p-4 sm:p-5 text-center print:bg-slate-50 print:border-slate-300">
                  <div className="analytics-scale-sm text-xs font-semibold text-slate-500 dark:text-[#9BC4BC] print:text-slate-600">
                    {t.analytics.passPct}
                  </div>
                  <div className="analytics-kpi-value mt-1.5 font-display text-2xl sm:text-3xl font-extrabold text-[#026C52] dark:text-[#2DD4BF] tabular-nums print:text-black">
                    {overallStats.passRate.toFixed(1)}%
                  </div>
                </div>
              </div>

              {/* Auto Class Trend Strip (when previous exam exists for this class) */}
              {autoTrend && autoTrend.classDelta !== null && (
                <div className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/75 dark:bg-[#081F1C] px-4 py-3 flex flex-wrap items-center justify-between gap-3 print-avoid-break">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`h-9 w-9 rounded-xl flex items-center justify-center shrink-0 ${
                        autoTrend.classDelta > 0
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : autoTrend.classDelta < 0
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {autoTrend.classDelta >= 0 ? (
                        <TrendingUp className="h-4.5 w-4.5" />
                      ) : (
                        <TrendingDown className="h-4.5 w-4.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#0F2942] dark:text-white">
                        {lang === 'sw'
                          ? `Mwelekeo wa Darasa (ukilinganisha na ${autoTrend.prevLabel})`
                          : `Class Trend (vs ${autoTrend.prevLabel})`}
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                        {lang === 'sw' ? 'Wastani wa awali:' : 'Previous avg:'}{' '}
                        <strong>{autoTrend.prevClassAvg?.toFixed(1) ?? '—'}</strong> →{' '}
                        {lang === 'sw' ? 'Sasa:' : 'Current:'}{' '}
                        <strong>{autoTrend.currClassAvg?.toFixed(1) ?? '—'}</strong>
                        {autoTrend.passRateDelta !== null && (
                          <span className="ml-2">
                            · {lang === 'sw' ? 'Ufaulu:' : 'Pass rate:'}{' '}
                            <strong>
                              {autoTrend.passRateDelta >= 0 ? '+' : ''}
                              {autoTrend.passRateDelta.toFixed(1)}%
                            </strong>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div
                    className={`font-mono text-base font-extrabold tabular-nums ${
                      autoTrend.classDelta > 0
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : autoTrend.classDelta < 0
                          ? 'text-rose-700 dark:text-rose-300'
                          : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {autoTrend.classDelta > 0 ? '↑ +' : autoTrend.classDelta < 0 ? '↓ ' : '→ '}
                    {autoTrend.classDelta.toFixed(1)}
                  </div>
                </div>
              )}

              {/* Best & Weakest Subject Insight Cards */}
              {subjectInsights.best && subjectInsights.weakest && (
                <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-4 print-avoid-break">
                  <div className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#081C1A]/90 p-4 flex items-center justify-between gap-3 print:bg-white print:border-slate-300">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-50 text-[#025C47] print:border print:border-emerald-600/30 flex items-center justify-center shrink-0">
                        <Award className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="analytics-scale-sm text-xs font-medium text-slate-500 dark:text-[#9BC4BC] print:text-slate-600">
                          {t.analytics.bestSubject}
                        </div>
                        <div className="analytics-scale-body font-display font-extrabold uppercase text-sm sm:text-base text-slate-900 dark:text-white leading-tight print:text-black">
                          {translateSubjectName(subjectInsights.best.subject.name, lang)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <span className="analytics-scale-heading text-xl font-extrabold text-[#025C47] dark:text-[#34D399] print:text-black">
                        {subjectInsights.best.avg?.toFixed(1)}
                      </span>
                      <div className="analytics-scale-sm text-xs text-slate-500 dark:text-[#88AFA6] print:text-slate-600">
                        {subjectInsights.best.passRate?.toFixed(0)}%
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#081C1A]/90 p-4 flex items-center justify-between gap-3 print:bg-white print:border-slate-300">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="h-10 w-10 rounded-xl bg-amber-50 dark:bg-orange-50 text-orange-600 print:border print:border-orange-500/30 flex items-center justify-center shrink-0">
                        <TrendingDown className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="analytics-scale-sm text-xs font-medium text-slate-500 dark:text-[#9BC4BC] print:text-slate-600">
                          {t.analytics.weakestSubject}
                        </div>
                        <div className="analytics-scale-body font-display font-extrabold uppercase text-sm sm:text-base text-slate-900 dark:text-white leading-tight print:text-black">
                          {translateSubjectName(subjectInsights.weakest.subject.name, lang)}
                        </div>
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums shrink-0">
                      <span className="analytics-scale-heading text-xl font-extrabold text-amber-600 dark:text-[#FB923C] print:text-black">
                        {subjectInsights.weakest.avg?.toFixed(1)}
                      </span>
                      <div className="analytics-scale-sm text-xs text-slate-500 dark:text-[#88AFA6] print:text-slate-600">
                        {subjectInsights.weakest.passRate?.toFixed(0)}%
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="print-avoid-break">
                <h3 className="analytics-scale-heading text-sm font-bold text-[#0F2942] dark:text-white mb-2 print:text-black">
                  {t.analytics.genderTitle}
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-300 dark:border-teal-500/25 print:border-none print:rounded-none">
                  <table className="w-full border-collapse text-xs print-table">
                    <thead>
                      <tr className="bg-[#0F2942] dark:bg-[#0C2E35] text-white print:bg-[#0F2942]">
                        <th className="border border-slate-700 dark:border-teal-500/25 px-3 py-2 text-left">
                          {t.results.colGender}
                        </th>
                        <th className="border border-slate-700 dark:border-teal-500/25 px-2.5 py-2 text-center">
                          {t.dash.colEnrolled}
                        </th>
                        <th className="border border-slate-700 dark:border-teal-500/25 px-2.5 py-2 text-center">
                          {t.dash.colAvg}
                        </th>
                        {GRADES.map((g) => (
                          <th key={g} className="border border-slate-700 dark:border-teal-500/25 px-2.5 py-2 text-center">
                            {g}
                          </th>
                        ))}
                        <th className="border border-slate-700 dark:border-teal-500/25 px-2.5 py-2 text-center">
                          {t.analytics.passed}
                        </th>
                        <th className="border border-slate-700 dark:border-teal-500/25 px-2.5 py-2 text-center">
                          %
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        { label: t.analytics.boys, data: boysStats },
                        { label: t.analytics.girls, data: girlsStats },
                        { label: t.analytics.classTotal, data: overallStats, bold: true },
                      ].map((row) => (
                        <tr
                          key={row.label}
                          className={
                            row.bold
                              ? 'bg-slate-100 dark:bg-[#0D262B] font-bold text-slate-900 dark:text-white print:bg-slate-100 print:text-black'
                              : 'bg-white dark:bg-[#07151A] text-slate-800 dark:text-slate-200 print:bg-white print:text-black'
                          }
                        >
                          <td className="border border-slate-300 dark:border-teal-500/20 px-3 py-2 text-left font-semibold">
                            {row.label}
                          </td>
                          <td className="border border-slate-300 dark:border-teal-500/20 px-2.5 py-2 text-center font-mono tabular-nums">
                            {row.data.total}
                          </td>
                          <td className="border border-slate-300 dark:border-teal-500/20 px-2.5 py-2 text-center font-mono tabular-nums">
                            {row.data.avg !== null ? row.data.avg.toFixed(1) : '—'}
                          </td>
                          {GRADES.map((g) => (
                            <td
                              key={g}
                              className="border border-slate-300 dark:border-teal-500/20 px-2.5 py-2 text-center font-mono tabular-nums"
                            >
                              {row.data.counts[g]}
                            </td>
                          ))}
                          <td className="border border-slate-300 dark:border-teal-500/20 px-2.5 py-2 text-center font-mono tabular-nums">
                            {row.data.passCount}
                          </td>
                          <td className="border border-slate-300 dark:border-teal-500/20 px-2.5 py-2 text-center font-mono tabular-nums text-[#026C52] dark:text-[#34D399] font-semibold print:text-black">
                            {row.data.total > 0 ? `${row.data.passRate.toFixed(1)}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <h3 className="analytics-scale-heading text-sm font-bold text-[#0F2942] dark:text-white mb-2 print:text-black">
                  {t.analytics.subjectTitle}
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-300 dark:border-teal-500/25 print:border-none print:rounded-none">
                  <table className="w-full border-collapse text-xs print-table">
                    <thead>
                      <tr className="bg-[#0F2942] dark:bg-[#0C2E35] text-white print:bg-[#0F2942]">
                        <th className="border border-slate-700 dark:border-teal-500/25 px-3 py-2 text-left">
                          {t.reports.subject}
                        </th>
                        <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-2 text-center">
                          {t.dash.colGraded}
                        </th>
                        <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-2 text-center">
                          {t.dash.colAvg}
                        </th>
                        <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-2 text-center">
                          {t.results.gradeLabel}
                        </th>
                        <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-2 text-center">
                          {t.analytics.highest}
                        </th>
                        <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-2 text-center">
                          {t.analytics.lowest}
                        </th>
                        {GRADES.map((g) => (
                          <th key={g} className="border border-slate-700 dark:border-teal-500/25 px-2 py-2 text-center">
                            {g}
                          </th>
                        ))}
                        <th className="border border-slate-700 dark:border-teal-500/25 px-2.5 py-2 text-center">
                          %
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {subjectAnalytics.map((sa, idx) => (
                        <tr
                          key={sa.subject.id}
                          className={
                            idx % 2 === 1
                              ? 'bg-slate-50/70 dark:bg-[#0B1E26] text-slate-800 dark:text-slate-200 print:bg-slate-50 print:text-black'
                              : 'bg-white dark:bg-[#07151A] text-slate-800 dark:text-slate-200 print:bg-white print:text-black'
                          }
                        >
                          <td className="border border-slate-300 dark:border-teal-500/20 px-3 py-2 text-left font-medium uppercase text-slate-900 dark:text-white print:text-black">
                            {translateSubjectName(sa.subject.name, lang)}
                          </td>
                          <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-2 text-center font-mono tabular-nums">
                            {sa.count}
                          </td>
                          <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-2 text-center font-mono font-semibold tabular-nums">
                            {sa.avg !== null ? sa.avg.toFixed(1) : '—'}
                          </td>
                          <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-2 text-center">
                            <GradeBadge grade={sa.grade} />
                          </td>
                          <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-2 text-center font-mono tabular-nums text-emerald-700 dark:text-emerald-300 print:text-black">
                            {sa.highest ?? '—'}
                          </td>
                          <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-2 text-center font-mono tabular-nums text-red-700 dark:text-rose-300 print:text-black">
                            {sa.lowest ?? '—'}
                          </td>
                          {GRADES.map((g) => (
                            <td
                              key={g}
                              className="border border-slate-300 dark:border-teal-500/20 px-2 py-2 text-center font-mono tabular-nums"
                            >
                              {sa.counts[g]}
                            </td>
                          ))}
                          <td className="border border-slate-300 dark:border-teal-500/20 px-2.5 py-2 text-center font-mono font-semibold tabular-nums text-[#026C52] dark:text-[#34D399] print:text-black">
                            {sa.passRate !== null ? `${sa.passRate.toFixed(1)}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 print:grid-cols-2 gap-6 print:gap-4 print-avoid-break">
                <div className="border border-slate-200 dark:border-teal-500/25 rounded-2xl p-4 bg-white dark:bg-[#071916] print:bg-white print:border-slate-300 print-avoid-break">
                  <h4 className="analytics-scale-heading text-sm font-bold text-[#0F2942] dark:text-white mb-3 print:text-black">
                    {t.analytics.histogramTitle}
                  </h4>
                  <svg
                    viewBox="0 0 540 205"
                    className="w-full h-48 overflow-visible"
                    role="img"
                    aria-label={t.analytics.histogramTitle}
                  >
                    {/* Subtle horizontal gridlines */}
                    {[0, 0.5, 1].map((ratio) => {
                      const yLine = 165 - ratio * 136;
                      return (
                        <line
                          key={ratio}
                          x1={10}
                          y1={yLine}
                          x2={530}
                          y2={yLine}
                          stroke="currentColor"
                          strokeWidth={ratio === 0 ? 1.5 : 0.75}
                          strokeDasharray={ratio === 0 ? undefined : '3 3'}
                          className={
                            ratio === 0
                              ? 'text-slate-700 dark:text-teal-400/60 print:text-slate-800'
                              : 'text-slate-200 dark:text-teal-500/20 print:text-slate-300'
                          }
                        />
                      );
                    })}

                    {histogram.bins.map((b, idx) => {
                      const colW = 52;
                      const barW = 34;
                      const x = 10 + idx * colW + (colW - barW) / 2;
                      const maxBarH = 136;
                      const barH = b.count > 0 ? Math.max(10, (b.count / histogram.maxCount) * maxBarH) : 0;
                      const y = 165 - barH;
                      return (
                        <g key={b.label}>
                          {b.count > 0 && (
                            <>
                              <rect
                                x={x}
                                y={y}
                                width={barW}
                                height={barH}
                                rx={4}
                                className="fill-[#026C52] dark:fill-[#14B8A6] print:fill-[#026C52]"
                              />
                              <text
                                x={x + barW / 2}
                                y={y - 5}
                                textAnchor="middle"
                                fontSize="11"
                                fontWeight="700"
                                className="fill-slate-800 dark:fill-emerald-200 print:fill-black font-mono"
                              >
                                {b.count}
                              </text>
                            </>
                          )}
                          <text
                            x={x + barW / 2}
                            y={184}
                            textAnchor="middle"
                            fontSize="9.5"
                            fontWeight="600"
                            className="fill-slate-600 dark:fill-[#9BC4BC] print:fill-slate-800 font-mono"
                          >
                            {b.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                <div className="border border-slate-200 dark:border-teal-500/25 rounded-2xl p-4 bg-white dark:bg-[#071916] print:bg-white print:border-slate-300 print-avoid-break">
                  <h4 className="analytics-scale-heading text-sm font-bold text-[#0F2942] dark:text-white mb-3 print:text-black">
                    {t.analytics.gradeDistTitle}
                  </h4>
                  <div className="space-y-3 mt-4">
                    {GRADES.map((g) => {
                      const count = overallStats.counts[g];
                      const pct = overallStats.total > 0 ? (count / overallStats.total) * 100 : 0;
                      const fillClass =
                        g === 'A'
                          ? 'fill-[#047857] dark:fill-[#10B981] print:fill-[#047857]'
                          : g === 'B'
                            ? 'fill-[#10B981] dark:fill-[#34D399] print:fill-[#10B981]'
                            : g === 'C'
                              ? 'fill-[#F59E0B] dark:fill-[#FBBF24] print:fill-[#D97706]'
                              : g === 'D'
                                ? 'fill-[#F97316] dark:fill-[#FB923C] print:fill-[#EA580C]'
                                : 'fill-[#DC2626] dark:fill-[#F87171] print:fill-[#DC2626]';
                      return (
                        <div key={g} className="flex items-center gap-3">
                          <div className="w-8 shrink-0">
                            <GradeBadge grade={g} size="md" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <svg
                              viewBox="0 0 240 22"
                              preserveAspectRatio="none"
                              className="w-full h-6 block"
                              role="img"
                              aria-label={`${g}: ${count} (${pct.toFixed(0)}%)`}
                            >
                              <rect
                                x={0}
                                y={1}
                                width={240}
                                height={20}
                                rx={5}
                                className="fill-slate-100 dark:fill-[#0C2622] print:fill-slate-100"
                                stroke="#cbd5e1"
                                strokeWidth="1"
                              />
                              {pct > 0 && (
                                <rect
                                  x={1}
                                  y={2}
                                  width={Math.max(4, (238 * pct) / 100)}
                                  height={18}
                                  rx={4}
                                  className={fillClass}
                                />
                              )}
                            </svg>
                          </div>
                          <div className="w-24 text-right font-mono text-xs text-slate-700 dark:text-emerald-100 tabular-nums print:text-black shrink-0">
                            {count} ({pct.toFixed(0)}%)
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 print:grid-cols-2 gap-6 print:gap-4 print-avoid-break">
                <div>
                  <h4 className="analytics-scale-heading text-sm font-bold text-[#0F2942] dark:text-white mb-2 print:text-black">
                    {t.analytics.top10}
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-300 dark:border-teal-500/25 print:border-none print:rounded-none">
                    <table className="w-full border-collapse text-xs print-table">
                      <thead>
                        <tr className="bg-[#0F2942] dark:bg-[#0C2E35] text-white print:bg-[#0F2942]">
                          <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-1.5 text-center">
                            {t.results.colPosShort}
                          </th>
                          <th className="border border-slate-700 dark:border-teal-500/25 px-2.5 py-1.5 text-left">
                            {t.markEntry.colName}
                          </th>
                          <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-1.5 text-center">
                            {t.results.colGender}
                          </th>
                          <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-1.5 text-right">
                            {t.markEntry.colTotal}
                          </th>
                          <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-1.5 text-right">
                            {t.markEntry.colAvg}
                          </th>
                          <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-1.5 text-center">
                            {t.results.gradeLabel}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {topTen.map((r) => (
                          <tr
                            key={r.s.id}
                            className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-[#07151A] dark:even:bg-[#0B1E26] text-slate-900 dark:text-slate-100 print:odd:bg-white print:even:bg-slate-50 print:text-black"
                          >
                            <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-center font-mono font-bold tabular-nums">
                              {r.p}
                            </td>
                            <td className="border border-slate-300 dark:border-teal-500/20 px-2.5 py-1.5 text-left font-medium">
                              {r.s.n}
                            </td>
                            <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-center font-mono">
                              {lang === 'sw' ? (r.s.x === 'M' ? 'ME' : 'KE') : r.s.x === 'M' ? 'M' : 'F'}
                            </td>
                            <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-right font-mono tabular-nums">
                              {r.t}
                            </td>
                            <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-right font-mono font-semibold tabular-nums">
                              {r.a?.toFixed(1)}
                            </td>
                            <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-center">
                              <GradeBadge grade={r.g} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h4 className="analytics-scale-heading text-sm font-bold text-[#0F2942] dark:text-white mb-2 print:text-black">
                    {t.analytics.bottom10}
                  </h4>
                  <div className="overflow-x-auto rounded-xl border border-slate-300 dark:border-teal-500/25 print:border-none print:rounded-none">
                    <table className="w-full border-collapse text-xs print-table">
                      <thead>
                        <tr className="bg-[#0F2942] dark:bg-[#0C2E35] text-white print:bg-[#0F2942]">
                          <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-1.5 text-center">
                            {t.results.colPosShort}
                          </th>
                          <th className="border border-slate-700 dark:border-teal-500/25 px-2.5 py-1.5 text-left">
                            {t.markEntry.colName}
                          </th>
                          <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-1.5 text-center">
                            {t.results.colGender}
                          </th>
                          <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-1.5 text-right">
                            {t.markEntry.colTotal}
                          </th>
                          <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-1.5 text-right">
                            {t.markEntry.colAvg}
                          </th>
                          <th className="border border-slate-700 dark:border-teal-500/25 px-2 py-1.5 text-center">
                            {t.results.gradeLabel}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {bottomTen.map((r) => (
                          <tr
                            key={r.s.id}
                            className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-[#07151A] dark:even:bg-[#0B1E26] text-slate-900 dark:text-slate-100 print:odd:bg-white print:even:bg-slate-50 print:text-black"
                          >
                            <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-center font-mono font-bold tabular-nums">
                              {r.p}
                            </td>
                            <td className="border border-slate-300 dark:border-teal-500/20 px-2.5 py-1.5 text-left font-medium">
                              {r.s.n}
                            </td>
                            <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-center font-mono">
                              {lang === 'sw' ? (r.s.x === 'M' ? 'ME' : 'KE') : r.s.x === 'M' ? 'M' : 'F'}
                            </td>
                            <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-right font-mono tabular-nums">
                              {r.t}
                            </td>
                            <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-right font-mono font-semibold tabular-nums">
                              {r.a?.toFixed(1)}
                            </td>
                            <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-center">
                              <GradeBadge grade={r.g} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {availableExams.length > 1 && (
                <div
                  className={`border-t border-slate-200 dark:border-teal-500/20 pt-5 ${
                    comparisonData ? 'print-avoid-break' : 'no-print'
                  }`}
                >
                  <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
                    <div>
                      <h4 className="analytics-scale-heading text-sm font-bold text-[#0F2942] dark:text-white">
                        {t.analytics.compareTitle}
                      </h4>
                      <p className="text-xs text-slate-500 dark:text-[#88AFA6]">
                        {t.analytics.compareSub}
                      </p>
                    </div>
                    <select
                      value={compareKey}
                      onChange={(e) => setCompareKey(e.target.value)}
                      className="h-9.5 rounded-xl border border-slate-300 dark:border-teal-500/30 bg-white dark:bg-[#071916] px-3 text-xs font-semibold text-slate-700 dark:text-emerald-100 focus:border-[#026C52] focus:outline-none"
                    >
                      <option value="">{t.analytics.chooseExam}</option>
                      {availableExams.map((ex) => (
                        <option key={ex.key} value={ex.key}>
                          {t.exams[ex.exam] || ex.exam}
                          {ex.kipindi ? ` (${ex.kipindi})` : ''} · {ex.mwaka}
                        </option>
                      ))}
                    </select>
                  </div>

                  {comparisonData && (
                    <div className="space-y-4">
                      <h4 className="hidden print:block analytics-scale-heading text-sm font-bold text-black">
                        {t.analytics.compareTitle} — {comparisonData.label}
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-4">
                        <div className="border border-slate-200 dark:border-teal-500/20 print:border-slate-300 rounded-xl p-3 bg-slate-50/70 dark:bg-[#081F1C] print:bg-white">
                          <div className="text-xs text-slate-500 dark:text-[#88AFA6] print:text-slate-700">
                            {t.analytics.prevAvg} ({comparisonData.label})
                          </div>
                          <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white print:text-black tabular-nums">
                            {comparisonData.prevClassAvg !== null
                              ? comparisonData.prevClassAvg.toFixed(1)
                              : '—'}
                          </div>
                        </div>
                        <div className="border border-slate-200 dark:border-teal-500/20 print:border-slate-300 rounded-xl p-3 bg-slate-50/70 dark:bg-[#081F1C] print:bg-white">
                          <div className="text-xs text-slate-500 dark:text-[#88AFA6] print:text-slate-700">
                            {t.analytics.currAvg}
                          </div>
                          <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white print:text-black tabular-nums">
                            {overallStats.avg !== null ? overallStats.avg.toFixed(1) : '—'}
                          </div>
                        </div>
                        <div className="border border-slate-200 dark:border-teal-500/20 print:border-slate-300 rounded-xl p-3 bg-slate-50/70 dark:bg-[#081F1C] print:bg-white">
                          <div className="text-xs text-slate-500 dark:text-[#88AFA6] print:text-slate-700">
                            {t.analytics.classDelta}
                          </div>
                          <div
                            className={`mt-1 font-mono text-lg font-bold tabular-nums flex items-center gap-1.5 print:text-black ${
                              (comparisonData.classDelta ?? 0) >= 0
                                ? 'text-emerald-700 dark:text-[#34D399]'
                                : 'text-red-700 dark:text-rose-400'
                            }`}
                          >
                            {(comparisonData.classDelta ?? 0) >= 0 ? (
                              <TrendingUp className="h-4 w-4" />
                            ) : (
                              <TrendingDown className="h-4 w-4" />
                            )}
                            {comparisonData.classDelta !== null
                              ? `${comparisonData.classDelta >= 0 ? '+' : ''}${comparisonData.classDelta.toFixed(1)}`
                              : '—'}
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 print:grid-cols-2 gap-4">
                        <div className="border border-slate-200 dark:border-teal-500/20 print:border-slate-300 rounded-xl p-3 bg-white dark:bg-[#071916] print:bg-white">
                          <div className="text-xs font-bold text-emerald-700 dark:text-[#34D399] print:text-black mb-2">
                            {t.analytics.mostImproved}
                          </div>
                          <div className="divide-y divide-slate-100 dark:divide-teal-500/15 text-xs">
                            {comparisonData.mostImproved.map((d) => (
                              <div key={d.student.id} className="py-1.5 flex items-center justify-between">
                                <span className="font-medium text-slate-800 dark:text-slate-100 print:text-black">
                                  {d.student.n}
                                </span>
                                <span className="font-mono tabular-nums text-emerald-700 dark:text-[#34D399] print:text-black font-semibold">
                                  {d.prevAvg.toFixed(1)} → {d.currAvg.toFixed(1)} ({d.delta >= 0 ? '+' : ''}
                                  {d.delta.toFixed(1)})
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="border border-slate-200 dark:border-teal-500/20 print:border-slate-300 rounded-xl p-3 bg-white dark:bg-[#071916] print:bg-white">
                          <div className="text-xs font-bold text-red-700 dark:text-rose-400 print:text-black mb-2">
                            {t.analytics.mostDeclined}
                          </div>
                          <div className="divide-y divide-slate-100 dark:divide-teal-500/15 text-xs">
                            {comparisonData.mostDeclined.map((d) => (
                              <div key={d.student.id} className="py-1.5 flex items-center justify-between">
                                <span className="font-medium text-slate-800 dark:text-slate-100 print:text-black">
                                  {d.student.n}
                                </span>
                                <span className="font-mono tabular-nums text-red-700 dark:text-rose-400 print:text-black font-semibold">
                                  {d.prevAvg.toFixed(1)} → {d.currAvg.toFixed(1)} ({d.delta >= 0 ? '+' : ''}
                                  {d.delta.toFixed(1)})
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Remedial List — Students Needing Academic Support */}
              {classSubjectsForRemedial.length > 0 && (
                <div className="border-t border-slate-200 dark:border-teal-500/20 pt-5 space-y-3 print-avoid-break">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <div className="h-9 w-9 rounded-xl bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0">
                        <AlertCircle className="h-4.5 w-4.5" />
                      </div>
                      <div>
                        <h4 className="analytics-scale-heading text-sm font-bold text-[#0F2942] dark:text-white print:text-black">
                          {lang === 'sw'
                            ? 'Orodha ya Wanafunzi Wanaohitaji Msaada (Remedial List)'
                            : 'Remedial Support List'}
                        </h4>
                        <p className="text-xs text-slate-500 dark:text-[#88AFA6]">
                          {lang === 'sw'
                            ? `Wanafunzi ${remedialData.uniqueStudentsCount} wana rekodi ${remedialData.entries.length} chini ya kigezo (lengo: alama ${remedialData.targetMark}+).`
                            : `${remedialData.uniqueStudentsCount} student(s) with ${remedialData.entries.length} subject entries below cutoff (target: ${remedialData.targetMark}+).`}
                        </p>
                      </div>
                    </div>

                    <div className="no-print flex flex-wrap items-center gap-2">
                      <select
                        value={remedialCutoff}
                        onChange={(e) => setRemedialCutoff(e.target.value as RemedialCutoffMode)}
                        className="h-8.5 rounded-lg border border-slate-300 dark:border-teal-500/30 bg-white dark:bg-[#071916] px-2.5 text-xs font-semibold text-slate-700 dark:text-emerald-100"
                      >
                        <option value="below50">
                          {lang === 'sw' ? 'Chini ya 50% ya alama' : 'Below 50%'}
                        </option>
                        <option value="def">
                          {lang === 'sw' ? 'Daraja D / E / F' : 'Grades D / E / F'}
                        </option>
                        <option value="ef">
                          {lang === 'sw' ? 'Daraja E / F pekee' : 'Grades E / F only'}
                        </option>
                      </select>

                      <select
                        value={remedialSubjectId}
                        onChange={(e) => setRemedialSubjectId(e.target.value)}
                        className="h-8.5 rounded-lg border border-slate-300 dark:border-teal-500/30 bg-white dark:bg-[#071916] px-2.5 text-xs font-semibold text-slate-700 dark:text-emerald-100"
                      >
                        <option value="ALL">
                          {lang === 'sw' ? 'Masomo yote' : 'All Subjects'}
                        </option>
                        {classSubjectsForRemedial.map((sub) => (
                          <option key={sub.id} value={sub.id}>
                            {translateSubjectName(sub.name, lang)}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={filteredRemedialEntries.length === 0}
                        onClick={() => {
                          exportRemedialListCsv(filteredRemedialEntries, state.ui.c, lang);
                          onNotify(
                            lang === 'sw'
                              ? 'Orodha ya Remedial imepakuliwa (CSV).'
                              : 'Remedial list exported (CSV).',
                            'success'
                          );
                        }}
                        className="h-8.5 inline-flex items-center gap-1.5 rounded-lg border border-amber-400/70 bg-amber-500/10 hover:bg-amber-500/20 px-3 text-xs font-bold text-amber-800 dark:text-amber-200 disabled:opacity-40 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>CSV</span>
                      </button>
                    </div>
                  </div>

                  {filteredRemedialEntries.length === 0 ? (
                    <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/50 bg-emerald-50/70 dark:bg-emerald-950/30 px-4 py-3 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                      {lang === 'sw'
                        ? 'Hongera! Hakuna mwanafunzi aliye chini ya kigezo kilichochaguliwa.'
                        : 'Great job! No students fall below the selected threshold.'}
                    </div>
                  ) : (
                    <div className="overflow-x-auto max-h-80 overflow-y-auto rounded-xl border border-slate-300 dark:border-teal-500/25 print:max-h-none">
                      <table className="w-full border-collapse text-xs print-table">
                        <thead className="sticky top-0 bg-[#0F2942] dark:bg-[#0C2E35] text-white print:bg-[#0F2942]">
                          <tr>
                            <th className="border border-slate-700 px-2 py-1.5 text-center w-10">#</th>
                            <th className="border border-slate-700 px-3 py-1.5 text-left">
                              {t.markEntry.colName}
                            </th>
                            <th className="border border-slate-700 px-3 py-1.5 text-left">
                              {t.reports.subject}
                            </th>
                            <th className="border border-slate-700 px-2 py-1.5 text-center">
                              {t.reports.marksCol}
                            </th>
                            <th className="border border-slate-700 px-2 py-1.5 text-center">
                              {t.results.gradeLabel}
                            </th>
                            <th className="border border-slate-700 px-2 py-1.5 text-center">
                              {lang === 'sw' ? 'Upungufu' : 'Gap'}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredRemedialEntries.map((item, idx) => (
                            <tr
                              key={`${item.student.id}-${item.subjectId}`}
                              className={
                                idx % 2 === 1
                                  ? 'bg-slate-50/70 dark:bg-[#0B1E26]'
                                  : 'bg-white dark:bg-[#07151A]'
                              }
                            >
                              <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-center font-mono">
                                {idx + 1}
                              </td>
                              <td className="border border-slate-300 dark:border-teal-500/20 px-3 py-1.5 font-semibold text-slate-900 dark:text-white">
                                {item.student.n}
                              </td>
                              <td className="border border-slate-300 dark:border-teal-500/20 px-3 py-1.5 uppercase text-slate-700 dark:text-slate-200">
                                {item.subjectName}
                              </td>
                              <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-center font-mono font-bold text-rose-700 dark:text-rose-300">
                                {item.score}
                              </td>
                              <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-center">
                                <GradeBadge grade={item.grade} />
                              </td>
                              <td className="border border-slate-300 dark:border-teal-500/20 px-2 py-1.5 text-center font-mono text-amber-700 dark:text-amber-300 font-semibold">
                                {item.deficit > 0 ? `-${item.deficit}` : '0'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
