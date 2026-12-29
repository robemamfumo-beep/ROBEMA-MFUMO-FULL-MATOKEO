import React, { useEffect, useMemo, useState } from 'react';
import { ChevronUp, FileDown, FolderOpen, Megaphone, Printer, RefreshCw, Search } from 'lucide-react';
import {
  EXAM_TYPES,
  ExamType,
  GradeLetter,
  SchoolClass,
  SchoolState,
  UserRole,
} from '../types/school';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import {
  GRADE_COMMENTS,
  computeClassResults,
  computeGenderStats,
  computeSubjectAnalytics,
  createEmptyGradeCounts,
  getActiveGrades,
  getActiveSubjectsForClass,
  getGrade,
  getPassingGrades,
  translateSubjectName,
  translateSubjectShortName,
} from '../utils/grading';
import {
  formatCouncilHeader,
  formatResultsHeading,
  formatSchoolNameHeader,
} from '../utils/text';
import { buildClassRegNoMap, compareCandidatesInSeries } from '../utils/studentNumbering';
import {
  WardSchoolDataset,
  formatSchoolFilterLabel,
} from '../utils/wardAnalytics';
import {
  GeneratedPdfFile,
  PublishedNectaPdfStudentRow,
  PublishedNectaSubjectRow,
  exportPublishedNectaPdf,
} from '../utils/pdf';
import { PdfReadyBanner } from '../components/PdfReadyBanner';

interface PrintResultsPageProps {
  lang: Lang;
  state: SchoolState;
  activeSchoolId: string | null;
  systemName: string;
  userRole: UserRole;
  userSchoolId: string | null;
  wardDatasets: WardSchoolDataset[];
  loading?: boolean;
  onRefreshData?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface PublishedExamOption {
  id: string;
  schoolId: string;
  schoolName: string;
  examKey: string;
  year: number;
  examType: ExamType;
  kipindi: string;
  className: SchoolClass;
  publishedAt: string;
  sourceState: SchoolState;
}

const GRADE_COMMENTS_EN: Record<GradeLetter, string> = {
  A: 'Excellent',
  B: 'Very Good',
  C: 'Good',
  D: 'Satisfactory',
  E: 'Needs Improvement',
  F: 'Fail',
};

function getBadgeStyleClass(grade: GradeLetter | ''): string {
  if (!grade) return '';
  return `daraja-badge-${grade.toLowerCase()}`;
}

export const PrintResultsPage: React.FC<PrintResultsPageProps> = ({
  lang,
  state,
  activeSchoolId,
  systemName,
  userRole,
  userSchoolId,
  wardDatasets,
  loading = false,
  onRefreshData,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const isSuperAdmin = userRole === 'super_admin';

  // Collect ONLY Published exams across allowed schools
  const availableSchools = useMemo(() => {
    const map = new Map<string, { id: string; name: string; state: SchoolState }>();

    if (isSuperAdmin) {
      for (const ds of wardDatasets) {
        map.set(ds.school.id, {
          id: ds.school.id,
          name: ds.state.set?.shule || ds.school.name,
          state: ds.state,
        });
      }
      if (activeSchoolId) {
        map.set(activeSchoolId, {
          id: activeSchoolId,
          name: state.set?.shule || map.get(activeSchoolId)?.name || 'SHULE',
          state,
        });
      }
    } else {
      const ownId = userSchoolId || activeSchoolId || 'own';
      map.set(ownId, {
        id: ownId,
        name: state.set?.shule || '',
        state,
      });
    }

    return Array.from(map.values()).sort((a, b) =>
      a.name.localeCompare(b.name, 'sw')
    );
  }, [isSuperAdmin, wardDatasets, activeSchoolId, state, userSchoolId]);

  const allPublishedExams = useMemo<PublishedExamOption[]>(() => {
    const validTypes = Object.keys(EXAM_TYPES) as ExamType[];
    const list: PublishedExamOption[] = [];

    for (const sch of availableSchools) {
      const statuses = sch.state.examStatuses || {};
      for (const [examKey, rec] of Object.entries(statuses)) {
        if (rec?.status !== 'Published') continue;
        const parts = examKey.split('|');
        const year = Number(parts[0]) || sch.state.set?.mwaka || new Date().getFullYear();
        const rawType = (parts[1] || 'mwezi') as ExamType;
        const examType: ExamType = validTypes.includes(rawType) ? rawType : 'mwezi';
        const kipindi = (parts[2] || '').trim();
        const className = (parts[3] || 'VII') as SchoolClass;

        // Only include published exams that actually have at least 1 graded student
        const scopedCheck: SchoolState = {
          ...sch.state,
          set: { ...sch.state.set, mwaka: year },
        };
        const computedCheck = computeClassResults(scopedCheck, className, examType, kipindi);
        const satCount = computedCheck.filter((r) => r.n > 0).length;
        if (satCount === 0) continue;

        list.push({
          id: `${sch.id}::${examKey}`,
          schoolId: sch.id,
          schoolName: sch.name || sch.state.set?.shule || 'SHULE',
          examKey,
          year,
          examType,
          kipindi,
          className,
          publishedAt: rec.updatedAt || '',
          sourceState: sch.state,
        });
      }
    }

    return list.sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
  }, [availableSchools]);

  const schoolsWithPublished = useMemo(() => {
    const seen = new Map<string, { id: string; name: string; count: number }>();
    for (const ex of allPublishedExams) {
      const existing = seen.get(ex.schoolId);
      if (existing) {
        existing.count++;
      } else {
        seen.set(ex.schoolId, {
          id: ex.schoolId,
          name: ex.schoolName,
          count: 1,
        });
      }
    }
    return Array.from(seen.values()).sort((a, b) => a.name.localeCompare(b.name, 'sw'));
  }, [allPublishedExams]);

  const [selectedSchoolFilter, setSelectedSchoolFilter] = useState<string>(
    activeSchoolId || ''
  );
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isResultsOpen, setIsResultsOpen] = useState<boolean>(false);
  const [readyPdf, setReadyPdf] = useState<GeneratedPdfFile | null>(null);

  useEffect(() => {
    return () => {
      if (readyPdf?.url) URL.revokeObjectURL(readyPdf.url);
    };
  }, [readyPdf]);

  // Keep school filter valid
  useEffect(() => {
    if (!isSuperAdmin) return;
    if (
      selectedSchoolFilter &&
      !schoolsWithPublished.some((s) => s.id === selectedSchoolFilter)
    ) {
      setSelectedSchoolFilter(schoolsWithPublished[0]?.id || '');
    } else if (!selectedSchoolFilter && schoolsWithPublished.length > 0) {
      const prefer = activeSchoolId && schoolsWithPublished.some((s) => s.id === activeSchoolId)
        ? activeSchoolId
        : schoolsWithPublished[0].id;
      setSelectedSchoolFilter(prefer);
    }
  }, [isSuperAdmin, schoolsWithPublished, selectedSchoolFilter, activeSchoolId]);

  const filteredPublishedExams = useMemo(() => {
    if (!isSuperAdmin || !selectedSchoolFilter) return allPublishedExams;
    return allPublishedExams.filter((ex) => ex.schoolId === selectedSchoolFilter);
  }, [allPublishedExams, isSuperAdmin, selectedSchoolFilter]);

  useEffect(() => {
    if (
      selectedExamId &&
      filteredPublishedExams.some((ex) => ex.id === selectedExamId)
    ) {
      return;
    }
    setSelectedExamId(filteredPublishedExams[0]?.id || '');
  }, [filteredPublishedExams, selectedExamId]);

  const activeExam = useMemo(
    () => filteredPublishedExams.find((ex) => ex.id === selectedExamId) || null,
    [filteredPublishedExams, selectedExamId]
  );

  // Build NECTA-style sheet data strictly from the selected published exam
  const sheetData = useMemo(() => {
    if (!activeExam) return null;

    const baseState = activeExam.sourceState;
    const scopedState: SchoolState = {
      ...baseState,
      set: {
        ...baseState.set,
        mwaka: activeExam.year,
      },
    };
    const gradeSystem = scopedState.set.gradeSystem || 'A-E';
    const gradeColumns = getActiveGrades(gradeSystem);
    const activeSubjects = getActiveSubjectsForClass(scopedState.subj, activeExam.className);
    const computed = computeClassResults(
      scopedState,
      activeExam.className,
      activeExam.examType,
      activeExam.kipindi
    );

    const gradedRows = computed.filter((r) => r.n > 0);
    const boysStats = computeGenderStats(gradedRows, 'M');
    const girlsStats = computeGenderStats(gradedRows, 'K');
    const totalCounts = createEmptyGradeCounts();
    for (const g of gradeColumns) {
      totalCounts[g] = (boysStats.counts[g] || 0) + (girlsStats.counts[g] || 0);
    }

    const schoolAvg =
      gradedRows.length > 0
        ? gradedRows.reduce((sum, r) => sum + (r.a ?? 0), 0) / gradedRows.length
        : null;
    const schoolGrade: GradeLetter | '' =
      schoolAvg != null
        ? getGrade(schoolAvg, scopedState.set.thresholds, gradeSystem)
        : '';
    const schoolRemark = schoolGrade
      ? lang === 'sw'
        ? GRADE_COMMENTS[schoolGrade]
        : GRADE_COMMENTS_EN[schoolGrade]
      : '';

    const councilHeader = formatCouncilHeader(
      scopedState.set.hal || '',
      scopedState.set.mkoa || '',
      systemName || t.brand,
      scopedState.set.councilType,
      lang
    );
    const examHeading = formatResultsHeading(
      t.exams[activeExam.examType],
      activeExam.kipindi,
      activeExam.className,
      activeExam.year,
      lang,
      activeExam.examType
    );
    const schoolNameHeader = formatSchoolNameHeader(
      scopedState.set.shule || activeExam.schoolName,
      undefined,
      lang
    );
    const regNoClean = (scopedState.set.regNo || '').trim().toUpperCase();
    const schoolLine = regNoClean
      ? `${schoolNameHeader} - ${regNoClean}`
      : schoolNameHeader;

    // Resolve effective student numbers (automatic schoolRegNo-0001 for blank/legacy; preserve custom PREM)
    const regNoMap = buildClassRegNoMap(
      computed.map((r) => r.s),
      regNoClean
    );

    // Sort candidates in sequential series order starting with Boys (M) then Girls (K)
    const sortedRows = [...computed].sort((a, b) =>
      compareCandidatesInSeries(
        {
          id: a.s.id,
          n: a.s.n,
          x: a.s.x,
          regNo: regNoMap.get(a.s.id) || a.s.regNo,
        },
        {
          id: b.s.id,
          n: b.s.n,
          x: b.s.x,
          regNo: regNoMap.get(b.s.id) || b.s.regNo,
        }
      )
    );

    const allPdfRows: PublishedNectaPdfStudentRow[] = sortedRows.map((r) => {
      const candNo = regNoMap.get(r.s.id) || (r.s.regNo || '').trim().toUpperCase() || '-';
      const sex: 'M' | 'F' = r.s.x === 'K' ? 'F' : 'M';
      const name = (r.s.n || '').trim().toUpperCase();

      if (r.n === 0) {
        return {
          candNo,
          sex,
          name,
          subjectsText: lang === 'sw' ? 'HAYUPO' : 'ABSENT',
        };
      }

      const subjParts: string[] = [];
      for (const subj of activeSubjects) {
        const val = r.sc[subj.id];
        if (typeof val !== 'number' || Number.isNaN(val)) continue;
        const g = getGrade(val, scopedState.set.thresholds, gradeSystem);
        const translatedFull = translateSubjectName(subj.name, lang);
        const labelSource =
          translatedFull.length <= 12
            ? translatedFull
            : translateSubjectShortName(subj.shortName, subj.name, lang);
        subjParts.push(`${labelSource.toUpperCase()} - ${g || '-'}`);
      }
      if (r.g) {
        subjParts.push(`${lang === 'sw' ? 'WASTANI' : 'AVERAGE GRADE'} - ${r.g}`);
      }

      return {
        candNo,
        sex,
        name,
        subjectsText: subjParts.join('  '),
      };
    });

    // Compute subject performance in competency bands using existing analytics helper
    const passGrades = getPassingGrades(
      activeExam.examType,
      activeExam.className,
      scopedState.set.dM || []
    );
    const passRangeLabel =
      passGrades.length > 1
        ? `${passGrades[0]}-${passGrades[passGrades.length - 1]}`
        : passGrades[0] || 'A-C';
    const subjectAnalytics = computeSubjectAnalytics(
      scopedState,
      gradedRows,
      activeExam.className,
      activeExam.examType,
      passGrades
    );
    const enrolledCount = computed.length;
    const subjectRows: PublishedNectaSubjectRow[] = subjectAnalytics.map((sa, idx) => {
      const remarkText = sa.grade
        ? (lang === 'sw' ? GRADE_COMMENTS[sa.grade] : GRADE_COMMENTS_EN[sa.grade]).toUpperCase()
        : '';
      const bandLabel = sa.grade
        ? lang === 'sw'
          ? `DARAJA ${sa.grade} (${remarkText})`
          : `GRADE ${sa.grade} (${remarkText})`
        : '-';
      return {
        code: String(idx + 1).padStart(2, '0'),
        name: translateSubjectName(sa.subject.name, lang),
        registered: enrolledCount,
        sat: sa.count,
        withheld: 0,
        withResults: sa.count,
        passed: sa.passCount,
        avg: sa.avg,
        grade: sa.grade,
        bandLabel,
      };
    });

    return {
      councilHeader,
      examHeading,
      schoolLine,
      className: activeExam.className,
      year: activeExam.year,
      period: activeExam.kipindi,
      maxMark: scopedState.set.maxMark || 50,
      passRangeLabel,
      satCount: gradedRows.length,
      schoolAvg,
      schoolGrade,
      schoolRemark,
      gradeColumns,
      boysCounts: boysStats.counts,
      girlsCounts: girlsStats.counts,
      totalCounts,
      rows: allPdfRows,
      subjectRows,
    };
  }, [activeExam, lang, systemName, t]);

  const visibleRows = useMemo(() => {
    if (!sheetData) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return sheetData.rows;
    return sheetData.rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.candNo.toLowerCase().includes(q)
    );
  }, [sheetData, searchQuery]);

  const handleDownloadPdf = () => {
    if (!sheetData) return;
    const file = exportPublishedNectaPdf(lang, sheetData);
    setReadyPdf(file);
    onNotify(
      lang === 'sw'
        ? 'Faili la PDF limeandaliwa na kupakuliwa.'
        : 'PDF file generated and downloaded.',
      'success'
    );
  };

  return (
    <div className="space-y-4 robema-page-enter">
      {/* Control Toolbar (hidden on print) */}
      <div className="no-print robema-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold text-[#0C2B23] dark:text-white tracking-tight flex items-center gap-2">
              <Printer className="h-5 w-5 text-[#025C47] dark:text-emerald-300 shrink-0" />
              <span>{t.nav.print_results}</span>
            </h1>
            <p className="text-xs sm:text-sm text-[#475F56] dark:text-slate-300 mt-1">
              {lang === 'sw'
                ? 'Hapa yanaonekana matokeo yaliyotangazwa rasmi (Published) pekee, tayari kwa kuchapisha au kupakua PDF.'
                : 'Displays officially published results only, ready to print or export as PDF.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onRefreshData && (
              <button
                type="button"
                onClick={onRefreshData}
                disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 py-2 text-xs font-semibold text-[#0C2B23] dark:text-emerald-100 hover:bg-[#F1F5F2] dark:hover:bg-[#0B2A24] transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>{lang === 'sw' ? 'Sasisha' : 'Refresh'}</span>
              </button>
            )}
            {sheetData && (
              <>
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#025C47] hover:bg-[#014737] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                >
                  <FileDown className="h-4 w-4" />
                  <span>{lang === 'sw' ? 'Pakua PDF' : 'Download PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3.5 py-2 text-xs font-bold text-[#0C2B23] dark:text-emerald-100 hover:bg-[#F1F5F2] dark:hover:bg-[#0B2A24] transition-colors cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  <span>{lang === 'sw' ? 'Chapisha' : 'Print'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {allPublishedExams.length > 0 && (
          <div
            className={`grid grid-cols-1 gap-3 ${
              isSuperAdmin && schoolsWithPublished.length > 1
                ? 'sm:grid-cols-3'
                : 'sm:grid-cols-2'
            }`}
          >
            {isSuperAdmin && schoolsWithPublished.length > 1 && (
              <div>
                <label className="block text-[11px] font-semibold text-[#475F56] dark:text-emerald-200/80 mb-1">
                  {lang === 'sw' ? 'Chagua Shule' : 'Select School'}
                </label>
                <select
                  value={selectedSchoolFilter}
                  onChange={(e) => {
                    setSelectedSchoolFilter(e.target.value);
                    setIsResultsOpen(false);
                    setReadyPdf(null);
                  }}
                  className="w-full h-10 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 text-xs sm:text-sm font-semibold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
                >
                  {schoolsWithPublished.map((sch) => (
                    <option key={sch.id} value={sch.id}>
                      {formatSchoolFilterLabel(sch.name)} ({sch.count})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-[#475F56] dark:text-emerald-200/80 mb-1">
                {lang === 'sw' ? 'Matokeo Yaliyotangazwa' : 'Published Exam'}
              </label>
              <select
                value={selectedExamId}
                onChange={(e) => {
                  setSelectedExamId(e.target.value);
                  setIsResultsOpen(false);
                  setReadyPdf(null);
                }}
                className="w-full h-10 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 text-xs sm:text-sm font-semibold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
              >
                {filteredPublishedExams.map((ex) => {
                  const clsLabel =
                    ex.className === 'Awali'
                      ? 'Awali'
                      : `${t.context.classPrefix} ${ex.className}`;
                  const periodPart = ex.kipindi ? ` (${ex.kipindi})` : '';
                  return (
                    <option key={ex.id} value={ex.id}>
                      {clsLabel} · {t.exams[ex.examType]}
                      {periodPart} · {ex.year}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#475F56] dark:text-emerald-200/80 mb-1">
                {lang === 'sw' ? 'Tafuta Mwanafunzi' : 'Filter Candidate'}
              </label>
              <div className="relative">
                <Search className="h-4 w-4 text-[#526960] dark:text-emerald-200/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    lang === 'sw'
                      ? 'Jina au namba ya mtahiniwa...'
                      : 'Name or candidate number...'
                  }
                  className="w-full h-10 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] pl-9 pr-3 text-xs sm:text-sm font-medium text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
                />
              </div>
            </div>
          </div>
        )}

        {readyPdf && (
          <PdfReadyBanner
            lang={lang}
            pdfFile={readyPdf}
            onDismiss={() => {
              if (readyPdf.url) URL.revokeObjectURL(readyPdf.url);
              setReadyPdf(null);
            }}
          />
        )}
      </div>

      {/* Empty State when no published exams with actual marks exist yet */}
      {!sheetData || sheetData.satCount === 0 ? (
        <div className="robema-card p-8 sm:p-12 text-center space-y-3">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-[#025C47] dark:text-emerald-300">
            <Megaphone className="h-6 w-6" />
          </div>
          <h2 className="text-base sm:text-lg font-extrabold text-[#0C2B23] dark:text-white">
            {lang === 'sw'
              ? 'Hakuna Matokeo Yaliyotangazwa Yenye Alama Bado'
              : 'No Published Results with Marks Yet'}
          </h2>
          <p className="text-xs sm:text-sm text-[#475F56] dark:text-slate-300 max-w-md mx-auto">
            {lang === 'sw'
              ? 'Sehemu hii ya Chapa Matokeo inaonekana tu pale mtihani unapokuwa na alama za wanafunzi na umetangazwa rasmi (Published).'
              : 'Print Results only becomes available once an exam has student marks entered and is officially set to Published.'}
          </p>
        </div>
      ) : (
        <>
          {!isResultsOpen && (
            <div className="no-print robema-card py-8 px-4 flex flex-col items-center justify-center gap-5">
              <p className="text-sm text-center text-[#475F56] dark:text-emerald-100/80 max-w-md">
                {lang === 'sw'
                  ? 'Matokeo yaliyotangazwa yapo tayari. Bofya "FUNGUA MATOKEO" kuyatazama, kuchapisha au kupakua PDF.'
                  : 'Published results are ready. Tap "OPEN RESULTS" to preview, print, or download as PDF.'}
              </p>
              <button
                type="button"
                onClick={() => setIsResultsOpen(true)}
                className="inline-flex items-center justify-center gap-3 rounded-2xl border-2 border-[#C8972B] dark:border-[#F5C451] bg-gradient-to-r from-[#025C47] via-[#0B6E68] to-[#025C47] hover:brightness-110 active:scale-[0.985] px-7 py-4 text-sm sm:text-base font-extrabold uppercase tracking-wide text-[#FEF08A] shadow-[0_8px_28px_-6px_rgba(245,196,81,0.45),0_0_24px_-4px_rgba(20,184,166,0.5)] transition-all duration-150 cursor-pointer"
              >
                <FolderOpen className="h-5 w-5 text-[#F5C451] shrink-0" aria-hidden="true" />
                <span>{lang === 'sw' ? 'FUNGUA MATOKEO' : 'OPEN RESULTS'}</span>
              </button>
            </div>
          )}

          {isResultsOpen && (
            <div className="no-print flex items-center justify-end">
              <button
                type="button"
                onClick={() => setIsResultsOpen(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3.5 py-2 text-xs font-semibold text-[#0C2B23] dark:text-emerald-100 hover:bg-[#F1F5F2] dark:hover:bg-[#0B2A24] transition-colors cursor-pointer"
              >
                <ChevronUp className="h-4 w-4" aria-hidden="true" />
                <span>{lang === 'sw' ? 'Funga / Kunja Matokeo' : 'Hide / Collapse Results'}</span>
              </button>
            </div>
          )}

          {/* Classic NECTA-Style Light-Blue Results Sheet with Dynamic System Header */}
          <div
            className={`${isResultsOpen ? 'block' : 'hidden print:block'} print-container overflow-x-auto border border-[#8CBCD0] shadow-md p-4 sm:p-6 bg-[#ADD8E6] text-[#5A1878] font-serif [font-family:'Times_New_Roman',Times,Georgia,serif] [print-color-adjust:exact] [-webkit-print-color-adjust:exact]`}
          >
          {/* Dynamic System Header (NO hardcoded NECTA/SFNA titles) */}
          <div className="space-y-2 mb-5">
            <div className="text-base sm:text-xl font-bold uppercase tracking-wide text-[#5A1878] leading-snug">
              {sheetData.councilHeader}
            </div>
            <h2 className="text-xl sm:text-3xl font-bold uppercase tracking-wide text-[#5A1878] leading-tight">
              {sheetData.examHeading}
            </h2>
            <div className="text-sm sm:text-lg font-bold uppercase text-[#5A1878]">
              {sheetData.schoolLine}
            </div>
          </div>

          {/* Summary lines */}
          <div className="text-xs sm:text-sm text-[#5A1878] space-y-1 mb-4">
            <div>
              {lang === 'sw' ? 'WALIOFANYA MTIHANI' : 'CANDIDATES SAT'} : {sheetData.satCount}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span>
                {lang === 'sw' ? 'WASTANI WA SHULE' : 'SCHOOL AVERAGE'} :{' '}
                {sheetData.schoolAvg != null ? sheetData.schoolAvg.toFixed(2) : '-'}
              </span>
              {sheetData.schoolGrade && (
                <span
                  className={`inline-block px-2 py-0.5 text-xs sm:text-sm font-extrabold uppercase ${getBadgeStyleClass(sheetData.schoolGrade)}`}
                >
                  {lang === 'sw'
                    ? `DARAJA ${sheetData.schoolGrade} (${sheetData.schoolRemark.toUpperCase()})`
                    : `GRADE ${sheetData.schoolGrade} (${sheetData.schoolRemark.toUpperCase()})`}
                </span>
              )}
            </div>
          </div>

          {/* MADARAJA YA UFAULU WA JUMLA */}
          <div className="mb-5">
            <div className="text-xs sm:text-sm uppercase text-[#5A1878] mb-0.5">
              {lang === 'sw' ? 'MADARAJA YA UFAULU WA JUMLA' : 'OVERALL PERFORMANCE GRADES'}
            </div>
            <table className="border-separate border-spacing-[1px] border border-[#B83B92] bg-white text-xs sm:text-sm text-[#5A1878]">
              <thead>
                <tr>
                  <th className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-0.5 font-bold uppercase text-center">
                    {lang === 'sw' ? 'JINSI' : 'SEX'}
                  </th>
                  {sheetData.gradeColumns.map((g) => (
                    <th
                      key={g}
                      className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-0.5 font-bold text-center min-w-[34px]"
                    >
                      {g}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-0.5 font-bold text-center">
                    {lang === 'sw' ? 'WAS' : 'BOYS'}
                  </td>
                  {sheetData.gradeColumns.map((g) => (
                    <td
                      key={g}
                      className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-0.5 text-center tabular-nums"
                    >
                      {sheetData.boysCounts[g] ?? 0}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-0.5 font-bold text-center">
                    {lang === 'sw' ? 'WAV' : 'GIRLS'}
                  </td>
                  {sheetData.gradeColumns.map((g) => (
                    <td
                      key={g}
                      className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-0.5 text-center tabular-nums"
                    >
                      {sheetData.girlsCounts[g] ?? 0}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-0.5 font-bold text-center">
                    {lang === 'sw' ? 'JUMLA' : 'TOTAL'}
                  </td>
                  {sheetData.gradeColumns.map((g) => (
                    <td
                      key={g}
                      className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-0.5 font-semibold text-center tabular-nums"
                    >
                      {sheetData.totalCounts[g] ?? 0}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>

          {/* Main Candidates Results Table */}
          <table className="w-full min-w-[780px] border-separate border-spacing-[1px] border border-[#B83B92] bg-white text-[11px] sm:text-xs text-[#5A1878]">
            <thead>
              <tr>
                <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap w-[130px]">
                  CAND. NO
                </th>
                <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap w-[44px]">
                  SEX
                </th>
                <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap w-[240px]">
                  CANDIDATE NAME
                </th>
                <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-left">
                  SUBJECTS
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={4}
                    className="border border-[#B83B92] bg-[#FFFDE8] px-3 py-4 text-center italic"
                  >
                    {lang === 'sw'
                      ? 'Hakuna mwanafunzi anayelingana na utafutaji wako.'
                      : 'No candidate matches your search.'}
                  </td>
                </tr>
              ) : (
                visibleRows.map((row, idx) => (
                  <tr key={`${row.candNo}-${row.name}-${idx}`}>
                    <td className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-0.5 text-center whitespace-nowrap [font-family:'Times_New_Roman',Times,Georgia,serif]">
                      {row.candNo}
                    </td>
                    <td className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-0.5 text-center whitespace-nowrap">
                      {row.sex}
                    </td>
                    <td className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-0.5 text-left whitespace-nowrap">
                      {row.name}
                    </td>
                    <td className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-0.5 text-left leading-snug">
                      {row.subjectsText}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>

          {/* Subject Performance in Competency Bands Table (matching attached template) */}
          {sheetData.subjectRows.length > 0 && (
            <div className="mt-6">
              <table className="w-full min-w-[820px] border-separate border-spacing-[2px] border border-[#B83B92] bg-white text-[11px] sm:text-xs text-[#5A1878]">
                <thead>
                  <tr>
                    <th
                      colSpan={9}
                      className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-1.5 text-left font-normal text-xs sm:text-sm uppercase tracking-wide"
                    >
                      {lang === 'sw'
                        ? 'UFAULU WA MASOMO KATIKA MAKUNDI YA UMAHIRI'
                        : 'SUBJECT PERFORMANCE IN COMPETENCY BANDS'}
                    </th>
                  </tr>
                  <tr>
                    <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap">
                      {lang === 'sw' ? 'NAMBA' : 'CODE'}
                    </th>
                    <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap">
                      {lang === 'sw' ? 'SOMO' : 'SUBJECT'}
                    </th>
                    <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap">
                      {lang === 'sw' ? 'WALIOSAJILIWA' : 'REGISTERED'}
                    </th>
                    <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap">
                      {lang === 'sw' ? 'WALIOFANYA' : 'SAT'}
                    </th>
                    <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap">
                      {lang === 'sw' ? 'WALIOFUTIWA/SITISHIWA' : 'WITHHELD/CANCELLED'}
                    </th>
                    <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap">
                      {lang === 'sw' ? 'WENYE MATOKEO' : 'WITH RESULTS'}
                    </th>
                    <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap">
                      {lang === 'sw'
                        ? `WALIOFAULU (GREDI ${sheetData.passRangeLabel})`
                        : `PASSED (GRADE ${sheetData.passRangeLabel})`}
                    </th>
                    <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap">
                      {lang === 'sw'
                        ? `WASTANI WA ALAMA (/${sheetData.maxMark})`
                        : `AVERAGE SCORE (/${sheetData.maxMark})`}
                    </th>
                    <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap">
                      {lang === 'sw' ? 'KUNDI LA UMAHIRI' : 'COMPETENCY BAND'}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sheetData.subjectRows.map((sr, idx) => (
                    <tr key={`${sr.code}-${sr.name}-${idx}`}>
                      <td className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-0.5 text-center whitespace-nowrap tabular-nums">
                        {sr.code}
                      </td>
                      <td className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-0.5 text-left whitespace-nowrap">
                        {sr.name}
                      </td>
                      <td className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-0.5 text-left tabular-nums">
                        {sr.registered}
                      </td>
                      <td className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-0.5 text-left tabular-nums">
                        {sr.sat}
                      </td>
                      <td className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-0.5 text-left tabular-nums">
                        {sr.withheld}
                      </td>
                      <td className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-0.5 text-left tabular-nums">
                        {sr.withResults}
                      </td>
                      <td className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-0.5 text-left tabular-nums">
                        {sr.passed}
                      </td>
                      <td className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-0.5 text-left tabular-nums">
                        {sr.avg != null ? sr.avg.toFixed(2) : '-'}
                      </td>
                      <td className="border border-[#B83B92] bg-[#FFFDE8] px-1.5 py-0.5 text-center whitespace-nowrap">
                        {sr.grade ? (
                          <span
                            className={`inline-block w-full px-1.5 py-0.5 text-center ${getBadgeStyleClass(sr.grade)}`}
                          >
                            {sr.bandLabel}
                          </span>
                        ) : (
                          '-'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          </div>
        </>
      )}
    </div>
  );
};
