import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BarChart3,
  Building2,
  ChevronRight,
  ChevronUp,
  ClipboardList,
  FileDown,
  FileSpreadsheet,
  FolderOpen,
  Printer,
  RefreshCw,
  Search,
  Trophy,
  UserCheck,
} from 'lucide-react';
import {
  CLASSES,
  EXAM_TYPES,
  ExamType,
  SchoolClass,
  SchoolState,
  UserRole,
} from '../types/school';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { makeExamKey, translateSubjectName } from '../utils/grading';
import {
  WardSchoolDataset,
  collectAvailableWardPeriods,
  computeWardSchoolAnalysis,
  extractSchoolWard,
  formatSchoolFilterLabel,
  groupDatasetsByWard,
  listSchoolSavedExams,
  normalizeWardName,
  parseValidScore,
  resolveSchoolExamEntry,
} from '../utils/wardAnalytics';
import {
  exportWardSchoolEvaluationExcel,
  exportWardSchoolEvaluationPdf,
} from '../utils/wardExports';
import { GeneratedPdfFile } from '../utils/pdf';
import {
  PrintColorMode,
  loadWardPrintColor,
  saveWardPrintColor,
} from '../utils/analyticsFormat';
import { GradeBadge } from '../components/GradeBadge';
import { PdfReadyBanner } from '../components/PdfReadyBanner';
import { PrintColorToggle } from '../components/PrintColorToggle';
import { ResultsPage } from './ResultsPage';

interface WardSchoolResultsPageProps {
  lang: Lang;
  datasets: WardSchoolDataset[];
  userRole?: UserRole;
  userSchoolId?: string | null;
  initialSchoolId?: string | null;
  initialClass?: SchoolClass;
  initialExam?: ExamType;
  loading?: boolean;
  onRefreshData?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type SchoolTab = 'results' | 'evaluation';

export const WardSchoolResultsPage: React.FC<WardSchoolResultsPageProps> = ({
  lang,
  datasets,
  userRole = 'class_teacher',
  userSchoolId,
  initialSchoolId,
  initialClass = 'VII',
  initialExam = 'mwezi',
  loading = false,
  onRefreshData,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const isSuperAdmin = userRole === 'super_admin';
  const targetSchoolId = userSchoolId ?? initialSchoolId ?? null;

  const scopedDatasets = useMemo(() => {
    if (isSuperAdmin) return datasets;
    if (!targetSchoolId) return [];
    const ownDs = datasets.find((d) => d.school.id === targetSchoolId);
    if (!ownDs) return [];
    const ownWard = normalizeWardName(extractSchoolWard(ownDs), lang);
    return datasets.filter((d) => {
      if (d.school.id === targetSchoolId) return true;
      if (d.school.active === false || ownWard.isUnassigned) return false;
      const w = normalizeWardName(extractSchoolWard(d), lang);
      return !w.isUnassigned && w.wardKey === ownWard.wardKey;
    });
  }, [datasets, isSuperAdmin, targetSchoolId, lang]);

  const [openedSchoolId, setOpenedSchoolId] = useState<string>('');
  const [openedWardKey, setOpenedWardKey] = useState<string>('');
  const [schoolListSearch, setSchoolListSearch] = useState('');
  const [selectedWardFilter, setSelectedWardFilter] = useState<string>('__ALL__');
  const [selectedClass, setSelectedClass] = useState<SchoolClass>(initialClass);
  const [selectedExam, setSelectedExam] = useState<ExamType>(initialExam);
  const [selectedYear, setSelectedYear] = useState<number>(0);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('__LATEST__');
  const [hasCustomFilter, setHasCustomFilter] = useState(false);
  const [activeTab, setActiveTab] = useState<SchoolTab>('results');
  const [isEvalOpen, setIsEvalOpen] = useState(false);
  const [readyPdf, setReadyPdf] = useState<GeneratedPdfFile | null>(null);
  const [colorMode, setColorMode] = useState<PrintColorMode>(() => loadWardPrintColor());

  const handleChangeColorMode = (mode: PrintColorMode) => {
    setColorMode(mode);
    saveWardPrintColor(mode);
  };

  useEffect(() => {
    if (openedSchoolId && !scopedDatasets.some((d) => d.school.id === openedSchoolId)) {
      setOpenedSchoolId('');
    }
  }, [scopedDatasets, openedSchoolId]);

  useEffect(() => {
    return () => {
      if (readyPdf?.url) URL.revokeObjectURL(readyPdf.url);
    };
  }, [readyPdf]);

  const activeDataset = useMemo(
    () =>
      openedSchoolId
        ? scopedDatasets.find((d) => d.school.id === openedSchoolId) || null
        : null,
    [scopedDatasets, openedSchoolId]
  );

  const availablePeriods = useMemo(
    () =>
      collectAvailableWardPeriods(
        activeDataset ? [activeDataset] : scopedDatasets,
        selectedClass,
        selectedExam
      ),
    [activeDataset, scopedDatasets, selectedClass, selectedExam]
  );

  const availableWardGroups = useMemo(
    () => groupDatasetsByWard(scopedDatasets, lang),
    [scopedDatasets, lang]
  );

  useEffect(() => {
    if (!isSuperAdmin) {
      if (selectedWardFilter !== '__ALL__') setSelectedWardFilter('__ALL__');
      return;
    }
    if (
      selectedWardFilter !== '__ALL__' &&
      !availableWardGroups.some((g) => g.wardKey === selectedWardFilter)
    ) {
      setSelectedWardFilter('__ALL__');
    }
    if (
      openedWardKey &&
      !availableWardGroups.some((g) => g.wardKey === openedWardKey)
    ) {
      setOpenedWardKey('');
    }
  }, [isSuperAdmin, availableWardGroups, selectedWardFilter, openedWardKey]);

  // Clean directory rows grouped by normalized Ward (Kata)
  const effectiveWardKey =
    openedWardKey || (selectedWardFilter !== '__ALL__' ? selectedWardFilter : '');

  const groupedSchoolDirectory = useMemo(() => {
    const q = schoolListSearch.trim().toLowerCase();
    const filtered = scopedDatasets.filter((ds) => {
      const rawWard = extractSchoolWard(ds);
      const wardInfo = normalizeWardName(rawWard, lang);
      if (effectiveWardKey && wardInfo.wardKey !== effectiveWardKey) {
        return false;
      }
      if (!q) return true;
      const name = (ds.state.set?.shule || ds.school.name || '').toLowerCase();
      const wardNorm = wardInfo.wardName.toLowerCase();
      const council = (ds.state.set?.hal || ds.school.council || '').toLowerCase();
      const region = (ds.state.set?.mkoa || ds.school.region || '').toLowerCase();
      return (
        name.includes(q) ||
        rawWard.toLowerCase().includes(q) ||
        wardNorm.includes(q) ||
        council.includes(q) ||
        region.includes(q)
      );
    });

    return groupDatasetsByWard(filtered, lang).map((group) => {
      const councils = Array.from(
        new Set(
          group.datasets
            .map((ds) => (ds.state.set?.hal || ds.school.council || '').trim())
            .filter(Boolean)
        )
      );
      const regions = Array.from(
        new Set(
          group.datasets
            .map((ds) => (ds.state.set?.mkoa || ds.school.region || '').trim())
            .filter(Boolean)
        )
      );
      const subtitle = [...councils.slice(0, 1), ...regions.slice(0, 1)].join(' · ');
      return {
        ...group,
        subtitle,
        rows: group.datasets.map((ds) => ({
          dataset: ds,
          schoolName: formatSchoolFilterLabel(ds.state.set?.shule || ds.school.name),
        })),
      };
    });
  }, [scopedDatasets, schoolListSearch, effectiveWardKey, lang]);

  // All Ward cards for the landing directory view
  const wardCardsList = useMemo(() => {
    return availableWardGroups.map((group) => {
      const councils = Array.from(
        new Set(
          group.datasets
            .map((ds) => (ds.state.set?.hal || ds.school.council || '').trim())
            .filter(Boolean)
        )
      );
      const regions = Array.from(
        new Set(
          group.datasets
            .map((ds) => (ds.state.set?.mkoa || ds.school.region || '').trim())
            .filter(Boolean)
        )
      );
      return {
        ...group,
        subtitle: [...councils.slice(0, 1), ...regions.slice(0, 1)].join(' · '),
      };
    });
  }, [availableWardGroups]);

  // Saved exams list for the currently opened school
  const activeSavedExams = useMemo(
    () => (activeDataset ? listSchoolSavedExams(activeDataset.state) : []),
    [activeDataset]
  );

  // Resolve exact state scoped to selected Class/Exam/Year/Period for "Matokeo ya Jumla" (ResultsPage)
  const scopedResultsState = useMemo<SchoolState | null>(() => {
    if (!activeDataset) return null;
    const baseState = activeDataset.state;
    const resolved = resolveSchoolExamEntry(
      baseState,
      selectedClass,
      selectedExam,
      selectedYear,
      selectedPeriod
    );
    const targetKey = makeExamKey(
      resolved.resolvedYear,
      selectedExam,
      resolved.resolvedKipindi,
      selectedClass
    );

    const cleanExamMarks: Record<number, Record<string, number>> = {};
    for (const [stuIdStr, subjMap] of Object.entries(resolved.examMarks || {})) {
      const stuId = Number(stuIdStr);
      if (!Number.isFinite(stuId) || !subjMap || typeof subjMap !== 'object') continue;
      const cleanSubj: Record<string, number> = {};
      for (const [subjId, rawVal] of Object.entries(subjMap)) {
        const parsed = parseValidScore(rawVal);
        if (parsed !== null) {
          cleanSubj[subjId] = parsed;
        }
      }
      cleanExamMarks[stuId] = cleanSubj;
    }

    return {
      ...baseState,
      set: {
        ...baseState.set,
        shule: baseState.set?.shule || activeDataset.school.name,
        hal: baseState.set?.hal || activeDataset.school.council,
        mkoa: baseState.set?.mkoa || activeDataset.school.region,
        regNo: baseState.set?.regNo || activeDataset.school.regNo,
        mwaka: resolved.resolvedYear,
      },
      marks: {
        ...baseState.marks,
        [targetKey]: cleanExamMarks,
      },
      ui: {
        ...baseState.ui,
        c: selectedClass,
        e: selectedExam,
        k: resolved.resolvedKipindi,
      },
    };
  }, [activeDataset, selectedClass, selectedExam, selectedYear, selectedPeriod]);

  // Evaluation analysis for Tab B ("Tathmini ya Shule")
  const evaluationAnalysis = useMemo(() => {
    if (!activeDataset) return null;
    return computeWardSchoolAnalysis(
      activeDataset,
      selectedClass,
      selectedExam,
      selectedYear,
      selectedPeriod
    );
  }, [activeDataset, selectedClass, selectedExam, selectedYear, selectedPeriod]);

  const handleOpenSchool = (ds: WardSchoolDataset) => {
    setReadyPdf(null);
    setActiveTab('results');
    setIsEvalOpen(false);
    setOpenedSchoolId(ds.school.id);

    // If the user has not locked a custom Class/Exam filter and the default filter has 0 marks
    // for this school, jump directly to its latest saved exam so results display immediately.
    if (!hasCustomFilter) {
      const currentCheck = resolveSchoolExamEntry(
        ds.state,
        selectedClass,
        selectedExam,
        selectedYear,
        selectedPeriod
      );
      if (Object.keys(currentCheck.examMarks || {}).length === 0) {
        const saved = listSchoolSavedExams(ds.state);
        if (saved.length > 0) {
          setSelectedClass(saved[0].className);
          setSelectedExam(saved[0].examType);
          setSelectedYear(saved[0].year);
          setSelectedPeriod(saved[0].kipindi || '__LATEST__');
        }
      }
    }
  };

  const handleExportEvalExcel = () => {
    if (!evaluationAnalysis || evaluationAnalysis.students.length === 0) {
      onNotify(
        lang === 'sw'
          ? 'Hakuna matokeo ya shule hii kwa darasa/mtihani uliochaguliwa.'
          : 'No results available for the selected school, class, and exam.',
        'error'
      );
      return;
    }
    exportWardSchoolEvaluationExcel(lang, evaluationAnalysis);
    onNotify(
      lang === 'sw' ? 'Faili la Excel limepakuliwa.' : 'Excel spreadsheet downloaded.',
      'success'
    );
  };

  const handleExportEvalPdf = () => {
    if (!evaluationAnalysis || evaluationAnalysis.students.length === 0) {
      onNotify(
        lang === 'sw'
          ? 'Hakuna matokeo ya kuchapisha PDF.'
          : 'No results available to export as PDF.',
        'error'
      );
      return;
    }
    const file = exportWardSchoolEvaluationPdf(lang, evaluationAnalysis, colorMode);
    setReadyPdf(file);
    onNotify(
      lang === 'sw'
        ? 'Faili la PDF limeandaliwa na kupakuliwa.'
        : 'PDF report generated and downloaded.',
      'success'
    );
  };

  const examKeys = Object.keys(EXAM_TYPES) as ExamType[];

  // =========================================================================
  // VIEW 1: SCHOOL DIRECTORY LIST (Ziorodheshwe shule — ukigusa unaona Matokeo ya Jumla)
  // =========================================================================
  if (!activeDataset || !scopedResultsState) {
    return (
      <div className="space-y-5 robema-page-enter">
        <div className="no-print robema-card p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-[#0C2B23] dark:text-white tracking-tight">
                {t.nav.ward_school}
              </h1>
              <p className="text-xs sm:text-sm text-[#475F56] dark:text-slate-300 mt-1">
                {effectiveWardKey
                  ? lang === 'sw'
                    ? 'Orodha ya shule zote za kata hii. Gusa jina la shule kuona Matokeo ya Jumla na kuchapisha.'
                    : 'All schools in this ward. Tap any school to open Overall Results and print.'
                  : isSuperAdmin
                    ? lang === 'sw'
                      ? 'Chagua kata kuona shule zote zilizo ndani yake na matokeo ya jumla ya kila shule.'
                      : 'Select a ward to view all schools inside it and open each school’s results.'
                    : availableWardGroups[0]?.isUnassigned
                      ? lang === 'sw'
                        ? 'Shule yako pekee (kata haijawekwa bado). Gusa jina la shule kuona Matokeo ya Jumla na kuchapisha.'
                        : 'Your assigned school only (ward not assigned yet). Tap to open Overall Results and print.'
                      : lang === 'sw'
                        ? `Gusa Kata ya ${availableWardGroups[0]?.wardName || ''} kuona shule zote za kata yako.`
                        : `Tap ${availableWardGroups[0]?.wardName || 'your'} Ward to view all schools in your ward.`}
              </p>
            </div>
            {onRefreshData && (
              <button
                type="button"
                onClick={onRefreshData}
                disabled={loading}
                className="inline-flex items-center gap-2 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3.5 py-2 text-xs font-semibold text-[#0C2B23] dark:text-emerald-100 hover:bg-[#F1F5F2] dark:hover:bg-[#0B2A24] transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>{lang === 'sw' ? 'Sasisha Data' : 'Refresh Data'}</span>
              </button>
            )}
          </div>

          <div
            className={`grid grid-cols-1 gap-3 ${
              isSuperAdmin && availableWardGroups.length > 0 ? 'sm:grid-cols-2 max-w-2xl' : 'max-w-md'
            }`}
          >
            <div>
              <label className="block text-[11px] font-semibold text-[#475F56] dark:text-emerald-200/80 mb-1">
                {lang === 'sw' ? 'Tafuta Shule' : 'Search School'}
              </label>
              <div className="relative">
                <Search className="h-4 w-4 text-[#526960] dark:text-emerald-200/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={schoolListSearch}
                  onChange={(e) => setSchoolListSearch(e.target.value)}
                  placeholder={
                    isSuperAdmin
                      ? lang === 'sw'
                        ? 'Andika jina la shule, kata au halmashauri...'
                        : 'Type school name, ward, or council...'
                      : lang === 'sw'
                        ? 'Andika jina la shule ya kata yako...'
                        : 'Type school name in your ward...'
                  }
                  className="w-full h-10 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] pl-9 pr-3 text-sm font-medium text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
                />
              </div>
            </div>

            {isSuperAdmin && availableWardGroups.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold text-[#475F56] dark:text-emerald-200/80 mb-1">
                  {lang === 'sw' ? 'Chuja kwa Kata' : 'Filter by Ward'}
                </label>
                <select
                  value={effectiveWardKey || '__ALL__'}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedWardFilter(val);
                    setOpenedWardKey(val === '__ALL__' ? '' : val);
                    setSchoolListSearch('');
                  }}
                  aria-label={lang === 'sw' ? 'Chuja kwa Kata' : 'Filter by Ward'}
                  className="w-full h-10 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 text-sm font-semibold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
                >
                  <option value="__ALL__">
                    {lang === 'sw'
                      ? `Kata Zote (${availableWardGroups.length})`
                      : `All Wards (${availableWardGroups.length})`}
                  </option>
                  {availableWardGroups.map((g) => (
                    <option key={g.wardKey} value={g.wardKey}>
                      {g.isUnassigned
                        ? g.wardName
                        : lang === 'sw'
                          ? `Kata ya ${g.wardName}`
                          : `${g.wardName} Ward`}{' '}
                      ({g.datasets.length})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>

        {/* NECTA-Style 3-Column Color-Coded Directory: Wards first -> Click Ward to view all its schools */}
        {scopedDatasets.length === 0 ? (
          <div className="robema-card p-8 text-center text-sm text-[#475F56] dark:text-slate-300">
            {lang === 'sw'
              ? 'Hakuna shule zilizosajiliwa bado kwenye mfumo.'
              : 'No registered schools found yet.'}
          </div>
        ) : !effectiveWardKey && !schoolListSearch.trim() ? (
          <div className="robema-card p-3 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-2">
                <FolderOpen className="h-4 w-4 text-[#025C47] dark:text-emerald-300" />
                <h2 className="text-sm font-bold uppercase tracking-wide text-[#0C2B23] dark:text-emerald-100">
                  {lang === 'sw'
                    ? `Orodha ya Kata (${wardCardsList.length})`
                    : `Wards List (${wardCardsList.length})`}
                </h2>
              </div>
              <span className="text-xs font-mono font-semibold text-[#526960] dark:text-emerald-200/75">
                {scopedDatasets.length} {lang === 'sw' ? 'shule zote' : 'total schools'}
              </span>
            </div>

            <div className="bg-[#FFFDE8] p-1 border border-[#94a3b8]">
              <div
                className={`grid ${
                  wardCardsList.length <= 1
                    ? 'grid-cols-1'
                    : wardCardsList.length === 2
                      ? 'grid-cols-1 sm:grid-cols-2'
                      : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
                } gap-[2px] border-2 border-[#000080] bg-white p-[2px]`}
              >
                {wardCardsList.map((item, idx) => {
                  const colColors = [
                    { cell: 'bg-[#ADD8E6]', hover: 'hover:bg-[#93CBE0]' },
                    { cell: 'bg-[#FFB6C1]', hover: 'hover:bg-[#FF9FAD]' },
                    { cell: 'bg-[#90EE90]', hover: 'hover:bg-[#75E475]' },
                  ];
                  const palette = colColors[idx % 3];
                  return (
                    <button
                      key={item.wardKey}
                      type="button"
                      onClick={() => {
                        setOpenedWardKey(item.wardKey);
                        if (isSuperAdmin) setSelectedWardFilter(item.wardKey);
                      }}
                      className={`w-full border border-[#0000CC] ${palette.cell} ${palette.hover} px-2.5 py-2 text-left text-xs sm:text-[13px] font-semibold uppercase tracking-wide text-[#0000EE] underline underline-offset-2 hover:text-[#990000] transition-colors cursor-pointer leading-snug`}
                      title={
                        item.subtitle
                          ? `${item.wardName} — ${item.subtitle}`
                          : item.wardName
                      }
                    >
                      {item.wardName}{' '}
                      <span className="no-underline inline-block text-[11px] font-mono text-[#000080]">
                        ({item.datasets.length})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : groupedSchoolDirectory.length === 0 ? (
          <div className="robema-card p-8 text-center space-y-3">
            <p className="text-sm text-[#475F56] dark:text-slate-300">
              {lang === 'sw'
                ? 'Hakuna shule inayolingana na utafutaji wako.'
                : 'No schools match your search.'}
            </p>
            {effectiveWardKey && (
              <button
                type="button"
                onClick={() => {
                  setOpenedWardKey('');
                  setSelectedWardFilter('__ALL__');
                  setSchoolListSearch('');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-4 py-2 text-xs font-bold text-[#0C2B23] dark:text-emerald-100 hover:bg-[#F1F5F2] dark:hover:bg-[#0B2A24] cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>{lang === 'sw' ? 'Rudi kwenye Majina ya Kata' : 'Back to Wards'}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {effectiveWardKey && (
              <div className="no-print flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOpenedWardKey('');
                    setSelectedWardFilter('__ALL__');
                    setSchoolListSearch('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3.5 py-2 text-xs font-bold text-[#0C2B23] dark:text-emerald-100 hover:bg-[#F1F5F2] dark:hover:bg-[#0B2A24] transition-colors cursor-pointer"
                >
                  <ArrowLeft className="h-4 w-4" />
                  <span>{lang === 'sw' ? 'Majina ya Kata' : 'All Wards'}</span>
                </button>
              </div>
            )}

            {groupedSchoolDirectory.map((group) => (
              <div key={group.wardKey} className="robema-card p-3 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <Building2 className="h-4 w-4 text-[#025C47] dark:text-emerald-300 shrink-0" />
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-bold uppercase text-[#0C2B23] dark:text-white truncate">
                        {group.isUnassigned
                          ? group.wardName
                          : lang === 'sw'
                            ? `Kata ya ${group.wardName}`
                            : `${group.wardName} Ward`}
                      </h2>
                      {group.subtitle && (
                        <p className="text-[11px] text-[#526960] dark:text-emerald-200/70 truncate">
                          {group.subtitle}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="text-xs text-[#526960] dark:text-emerald-200/75 font-mono tabular-nums font-semibold">
                    {group.rows.length}{' '}
                    {lang === 'sw' ? 'shule' : group.rows.length === 1 ? 'school' : 'schools'}
                  </div>
                </div>

                <div className="bg-[#FFFDE8] p-1 border border-[#94a3b8]">
                  <div
                    className={`grid ${
                      group.rows.length <= 1
                        ? 'grid-cols-1'
                        : group.rows.length === 2
                          ? 'grid-cols-1 sm:grid-cols-2'
                          : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
                    } gap-[2px] border-2 border-[#000080] bg-white p-[2px]`}
                  >
                    {group.rows.map((row, idx) => {
                      const colColors = [
                        { cell: 'bg-[#ADD8E6]', hover: 'hover:bg-[#93CBE0]' },
                        { cell: 'bg-[#FFB6C1]', hover: 'hover:bg-[#FF9FAD]' },
                        { cell: 'bg-[#90EE90]', hover: 'hover:bg-[#75E475]' },
                      ];
                      const palette = colColors[idx % 3];
                      return (
                        <button
                          key={row.dataset.school.id}
                          type="button"
                          onClick={() => handleOpenSchool(row.dataset)}
                          className={`w-full border border-[#0000CC] ${palette.cell} ${palette.hover} px-2.5 py-2 text-left text-xs sm:text-[13px] font-semibold uppercase tracking-wide text-[#0000EE] underline underline-offset-2 hover:text-[#990000] transition-colors cursor-pointer leading-snug`}
                          title={
                            lang === 'sw'
                              ? `Fungua Matokeo ya Jumla — ${row.schoolName}`
                              : `Open Overall Results — ${row.schoolName}`
                          }
                        >
                          {row.schoolName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // VIEW 2: OPENED SCHOOL -> MATOKEO YA JUMLA (Direct ResultsPage) + TATHMINI YA SHULE
  // =========================================================================
  return (
    <div className="space-y-4 robema-page-enter">
      {/* Top School Navigation, Filters & View Switcher (hidden on print) */}
      <div className="no-print robema-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setOpenedSchoolId('');
                setReadyPdf(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3.5 py-2 text-xs font-bold text-[#0C2B23] dark:text-emerald-100 hover:bg-[#F1F5F2] dark:hover:bg-[#0B2A24] transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>{lang === 'sw' ? 'Orodha ya Shule' : 'Schools List'}</span>
            </button>

            <div className="min-w-0">
              <h1 className="text-base sm:text-xl font-extrabold text-[#0C2B23] dark:text-white truncate">
                {activeDataset.state.set?.shule || activeDataset.school.name}
              </h1>
              <div className="text-xs text-[#526960] dark:text-emerald-200/75 truncate">
                {[
                  (() => {
                    const info = normalizeWardName(extractSchoolWard(activeDataset), lang);
                    return info.isUnassigned ? '' : lang === 'sw' ? `Kata ya ${info.wardName}` : `${info.wardName} Ward`;
                  })(),
                  activeDataset.state.set?.hal || activeDataset.school.council,
                  activeDataset.state.set?.mkoa || activeDataset.school.region,
                ]
                  .filter(Boolean)
                  .join(' · ') || t.nav.ward_school}
              </div>
            </div>
          </div>

          {onRefreshData && (
            <button
              type="button"
              onClick={onRefreshData}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3.5 py-2 text-xs font-semibold text-[#0C2B23] dark:text-emerald-100 hover:bg-[#F1F5F2] dark:hover:bg-[#0B2A24] transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{lang === 'sw' ? 'Sasisha Data' : 'Refresh Data'}</span>
            </button>
          )}
        </div>

        {/* School Switcher (when >1 school in scope) + Class + Exam + Period/Year */}
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            scopedDatasets.length > 1 ? 'lg:grid-cols-5' : 'lg:grid-cols-3'
          } gap-3`}
        >
          {scopedDatasets.length > 1 && (
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-semibold text-[#475F56] dark:text-emerald-200/80 mb-1">
                {lang === 'sw' ? 'Badili Shule' : 'Switch School'}
              </label>
              <select
                value={activeDataset.school.id}
                onChange={(e) => {
                  const nextDs = scopedDatasets.find((d) => d.school.id === e.target.value);
                  if (nextDs) handleOpenSchool(nextDs);
                }}
                className="w-full h-10 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 text-sm font-semibold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
              >
                {scopedDatasets.map((ds) => (
                  <option key={ds.school.id} value={ds.school.id}>
                    {formatSchoolFilterLabel(ds.state.set?.shule || ds.school.name)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-[#475F56] dark:text-emerald-200/80 mb-1">
              {t.context.classLabel}
            </label>
            <select
              value={selectedClass}
              onChange={(e) => {
                setHasCustomFilter(true);
                setSelectedClass(e.target.value as SchoolClass);
              }}
              className="w-full h-10 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 text-sm font-semibold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
            >
              {CLASSES.map((c) => (
                <option key={c} value={c}>
                  {c === 'Awali' ? 'Awali' : `${t.context.classPrefix} ${c}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#475F56] dark:text-emerald-200/80 mb-1">
              {t.context.examLabel}
            </label>
            <select
              value={selectedExam}
              onChange={(e) => {
                setHasCustomFilter(true);
                setSelectedExam(e.target.value as ExamType);
                setSelectedPeriod('__LATEST__');
              }}
              className="w-full h-10 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 text-sm font-semibold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
            >
              {examKeys.map((ek) => (
                <option key={ek} value={ek}>
                  {t.exams[ek]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#475F56] dark:text-emerald-200/80 mb-1">
              {lang === 'sw' ? 'Kipindi / Mwaka' : 'Period / Year'}
            </label>
            <div className="flex gap-2">
              <select
                value={selectedYear}
                onChange={(e) => {
                  setHasCustomFilter(true);
                  setSelectedYear(Number(e.target.value));
                }}
                aria-label={t.dash.year}
                className="w-24 h-10 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-2 text-xs font-semibold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
              >
                <option value={0}>{lang === 'sw' ? 'Karibuni' : 'Latest'}</option>
                {availablePeriods.years.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
              <select
                value={selectedPeriod}
                onChange={(e) => {
                  setHasCustomFilter(true);
                  setSelectedPeriod(e.target.value);
                }}
                aria-label={lang === 'sw' ? 'Kipindi' : 'Period'}
                className="flex-1 min-w-0 h-10 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-2 text-xs font-semibold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
              >
                <option value="__LATEST__">
                  {lang === 'sw' ? 'Kiotomatiki' : 'Auto Latest'}
                </option>
                {availablePeriods.periods.map((p) => (
                  <option key={p} value={p}>
                    {p || (lang === 'sw' ? 'Kawaida' : 'Standard')}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Saved Exams Quick Selector for this school */}
        {activeSavedExams.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs pt-1">
            <span className="font-semibold text-[#526960] dark:text-emerald-200/75">
              {lang === 'sw' ? 'Mitihani iliyopo shuleni:' : 'Saved exams in this school:'}
            </span>
            {activeSavedExams.map((ex) => {
              const isSelected =
                ex.className === selectedClass &&
                ex.examType === selectedExam &&
                ex.year === (scopedResultsState.set.mwaka || ex.year) &&
                ex.kipindi === (scopedResultsState.ui.k || '');
              return (
                <button
                  key={ex.key}
                  type="button"
                  onClick={() => {
                    setHasCustomFilter(true);
                    setSelectedClass(ex.className);
                    setSelectedExam(ex.examType);
                    setSelectedYear(ex.year);
                    setSelectedPeriod(ex.kipindi || '__LATEST__');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#025C47] text-white'
                      : 'border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] text-[#1B3A31] dark:text-emerald-100 hover:bg-[#EAF1EC] dark:hover:bg-[#0B2A24]'
                  }`}
                >
                  {ex.className === 'Awali' ? 'Awali' : `${t.context.classPrefix} ${ex.className}`}
                  {' · '}
                  {t.exams[ex.examType]}
                  {ex.kipindi ? ` (${ex.kipindi})` : ''}
                  {' · '}
                  {ex.year}
                </button>
              );
            })}
          </div>
        )}

        {/* Sub-Tabs & Evaluation Export Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#DCE4DF] dark:border-teal-500/15">
          <div className="inline-flex rounded-xl border border-[#DCE4DF] dark:border-teal-500/25 bg-[#F1F5F2] dark:bg-[#071B17] p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('results')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'results'
                  ? 'bg-[#025C47] text-white shadow-xs'
                  : 'text-[#3B524A] dark:text-emerald-200/80 hover:text-[#0C2B23] dark:hover:text-white'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>{t.nav.res}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('evaluation')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'evaluation'
                  ? 'bg-[#025C47] text-white shadow-xs'
                  : 'text-[#3B524A] dark:text-emerald-200/80 hover:text-[#0C2B23] dark:hover:text-white'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>{lang === 'sw' ? 'Tathmini ya Shule' : 'School Evaluation'}</span>
            </button>
          </div>

          {activeTab === 'evaluation' && (
            <div className="flex flex-wrap items-center gap-2">
              <PrintColorToggle
                lang={lang}
                compact
                value={colorMode}
                onChange={handleChangeColorMode}
              />
              <button
                type="button"
                onClick={handleExportEvalExcel}
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/30 bg-emerald-50 dark:bg-emerald-500/15 px-3.5 py-2 text-xs font-bold text-[#025C47] dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition-colors cursor-pointer"
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>{t.results.exportExcel}</span>
              </button>
              <button
                type="button"
                onClick={handleExportEvalPdf}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#025C47] hover:bg-[#014737] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
              >
                <FileDown className="h-4 w-4" />
                <span>{lang === 'sw' ? 'Hifadhi PDF' : 'Save PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3.5 py-2 text-xs font-bold text-[#0C2B23] dark:text-emerald-100 hover:bg-[#F1F5F2] dark:hover:bg-[#0B2A24] transition-colors cursor-pointer"
              >
                <Printer className="h-4 w-4" />
                <span>{t.results.printBrowser}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {activeTab === 'results' ? (
        /* TAB A: Direct "MATOKEO YA JUMLA" (ResultsPage) for the selected school — collapsed behind Fungua Matokeo */
        <ResultsPage
          key={`${activeDataset.school.id}-${selectedClass}-${selectedExam}-${scopedResultsState.set.mwaka}-${scopedResultsState.ui.k}`}
          lang={lang}
          state={scopedResultsState}
          userRole={userRole}
          wardView={true}
          canOpenReports={false}
          defaultOpen={false}
          onOpenStudentReport={() => {}}
          onNotify={onNotify}
        />
      ) : (
        /* TAB B: Tathmini ya Shule — also collapsed behind Fungua Matokeo by default */
        evaluationAnalysis && (
          <>
            {!isEvalOpen && (
              <div className="no-print robema-card py-8 px-4 flex flex-col items-center justify-center gap-5">
                <p className="text-sm text-center text-[#475F56] dark:text-emerald-100/80 max-w-md">
                  {lang === 'sw'
                    ? 'Tathmini na matokeo ya shule hii yamefichwa kwa sasa. Bofya kufungua au kuchapisha.'
                    : 'School evaluation and results are currently hidden. Click to open or print.'}
                </p>
                <button
                  type="button"
                  onClick={() => setIsEvalOpen(true)}
                  className="inline-flex items-center justify-center gap-3 rounded-2xl border-2 border-[#C8972B] dark:border-[#F5C451] bg-gradient-to-r from-[#025C47] via-[#0B6E68] to-[#025C47] hover:brightness-110 active:scale-[0.985] px-7 py-4 text-sm sm:text-base font-extrabold uppercase tracking-wide text-[#FEF08A] shadow-[0_8px_28px_-6px_rgba(245,196,81,0.45),0_0_24px_-4px_rgba(20,184,166,0.5)] transition-all duration-150 cursor-pointer"
                >
                  <FolderOpen className="h-5 w-5 text-[#F5C451] shrink-0" aria-hidden="true" />
                  <span>{lang === 'sw' ? 'FUNGUA MATOKEO' : 'OPEN RESULTS'}</span>
                </button>
              </div>
            )}

            {isEvalOpen && (
              <div className="no-print flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => setIsEvalOpen(false)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3.5 py-2 text-xs font-semibold text-[#0C2B23] dark:text-emerald-100 hover:bg-[#F1F5F2] dark:hover:bg-[#0B2A24] transition-colors cursor-pointer"
                >
                  <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  <span>{lang === 'sw' ? 'Funga / Kunja Matokeo' : 'Hide / Collapse Results'}</span>
                </button>
              </div>
            )}

            <div
              className={`${isEvalOpen ? 'space-y-5' : 'hidden print:block space-y-5'} print-container ${
                colorMode === 'black' ? 'robema-print-bw' : ''
              }`}
            >
            {readyPdf && (
              <div className="no-print">
                <PdfReadyBanner
                  lang={lang}
                  pdfFile={readyPdf}
                  onDismiss={() => {
                    if (readyPdf.url) URL.revokeObjectURL(readyPdf.url);
                    setReadyPdf(null);
                  }}
                />
              </div>
            )}

            <div className="robema-card p-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-[#526960] dark:text-emerald-200/75 uppercase tracking-wide">
                    {[
                      evaluationAnalysis.state.set?.hal || evaluationAnalysis.school.council,
                      evaluationAnalysis.state.set?.mkoa || evaluationAnalysis.school.region,
                    ]
                      .filter(Boolean)
                      .join(' · ') || 'ROBEMA MFUMO'}
                  </div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-[#0C2B23] dark:text-white mt-0.5">
                    {evaluationAnalysis.state.set?.shule || evaluationAnalysis.school.name}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#475F56] dark:text-slate-300 mt-1">
                    <span>
                      {evaluationAnalysis.className === 'Awali'
                        ? 'Awali'
                        : `${t.context.classPrefix} ${evaluationAnalysis.className}`}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{t.exams[evaluationAnalysis.examType]}</span>
                    {evaluationAnalysis.resolvedKipindi && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{evaluationAnalysis.resolvedKipindi}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{evaluationAnalysis.resolvedYear}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-6 text-right">
                  <div>
                    <div className="text-[11px] text-[#526960] dark:text-emerald-200/70">
                      {lang === 'sw' ? 'Waliosajiliwa / Waliofanya' : 'Registered / Sat'}
                    </div>
                    <div className="text-lg font-extrabold font-mono tabular-nums text-[#0C2B23] dark:text-white">
                      {evaluationAnalysis.genderBreakdown[2]?.sat ?? 0} /{' '}
                      {evaluationAnalysis.genderBreakdown[2]?.registered ?? 0}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#526960] dark:text-emerald-200/70">
                      {lang === 'sw' ? 'Wastani wa Shule' : 'School Average'}
                    </div>
                    <div className="text-lg font-extrabold font-mono tabular-nums text-[#025C47] dark:text-emerald-300">
                      {evaluationAnalysis.overallAvg !== null
                        ? evaluationAnalysis.overallAvg.toFixed(1)
                        : '—'}
                      {evaluationAnalysis.overallGrade
                        ? ` (${evaluationAnalysis.overallGrade})`
                        : ''}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[#526960] dark:text-emerald-200/70">
                      {lang === 'sw' ? 'Ufaulu (A–C)' : 'Pass Rate (A–C)'}
                    </div>
                    <div className="text-lg font-extrabold font-mono tabular-nums text-[#0C2B23] dark:text-white">
                      {evaluationAnalysis.genderBreakdown[2]?.passPct !== null &&
                      evaluationAnalysis.genderBreakdown[2]?.passPct !== undefined
                        ? `${evaluationAnalysis.genderBreakdown[2].passPct.toFixed(1)}%`
                        : '—'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {[
                {
                  title: lang === 'sw' ? 'Mwanafunzi Bora wa Jumla' : 'Overall Best Student',
                  icon: Trophy,
                  accent: 'text-amber-600 dark:text-amber-300',
                  data: evaluationAnalysis.bestOverall,
                },
                {
                  title: lang === 'sw' ? 'Mvulana Bora (Me)' : 'Best Boy (Me)',
                  icon: Award,
                  accent: 'text-emerald-700 dark:text-emerald-300',
                  data: evaluationAnalysis.bestBoy,
                },
                {
                  title: lang === 'sw' ? 'Msichana Bora (Ke)' : 'Best Girl (Ke)',
                  icon: UserCheck,
                  accent: 'text-teal-700 dark:text-teal-300',
                  data: evaluationAnalysis.bestGirl,
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div key={card.title} className="robema-card p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#475F56] dark:text-emerald-200/80">
                        {card.title}
                      </span>
                      <Icon className={`h-4 w-4 shrink-0 ${card.accent}`} aria-hidden="true" />
                    </div>
                    {card.data ? (
                      <>
                        <div className="text-base font-extrabold text-[#0C2B23] dark:text-white truncate">
                          {card.data.student.n}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#475F56] dark:text-slate-300 font-mono tabular-nums">
                          <span>{card.data.student.x === 'M' ? 'Me' : 'Ke'}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {lang === 'sw' ? 'Jumla' : 'Total'}: {card.data.total}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {lang === 'sw' ? 'Wastani' : 'Avg'}: {card.data.avg.toFixed(1)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <GradeBadge grade={card.data.grade} />
                        </div>
                      </>
                    ) : (
                      <div className="text-sm text-slate-500 dark:text-slate-400">
                        {lang === 'sw' ? 'Hakuna matokeo bado.' : 'No graded candidate yet.'}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="robema-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#DCE4DF] dark:border-teal-500/15">
                <h3 className="text-sm sm:text-base font-bold text-[#0C2B23] dark:text-white">
                  {lang === 'sw'
                    ? 'Uchambuzi wa Ufaulu kwa Jinsia (Me / Ke)'
                    : 'Gender Performance Breakdown (Me / Ke)'}
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#F4F8F6] dark:bg-[#071B17] text-[#3B524A] dark:text-emerald-200/85 text-left">
                      <th className="px-4 py-2.5 font-bold">
                        {lang === 'sw' ? 'Jinsia' : 'Gender'}
                      </th>
                      <th className="px-4 py-2.5 font-bold text-right">
                        {lang === 'sw' ? 'Waliosajiliwa' : 'Registered'}
                      </th>
                      <th className="px-4 py-2.5 font-bold text-right">
                        {lang === 'sw' ? 'Waliofanya' : 'Sat'}
                      </th>
                      <th className="px-4 py-2.5 font-bold text-right">ABS</th>
                      <th className="px-4 py-2.5 font-bold text-right">
                        {lang === 'sw' ? 'Waliofaulu (A–C)' : 'Passed (A–C)'}
                      </th>
                      <th className="px-4 py-2.5 font-bold text-right">
                        {lang === 'sw' ? 'Waliofeli (D–E)' : 'Failed (D–E)'}
                      </th>
                      <th className="px-4 py-2.5 font-bold text-right">
                        {lang === 'sw' ? 'Ufaulu %' : 'Pass %'}
                      </th>
                      <th className="px-4 py-2.5 font-bold text-right">
                        {lang === 'sw' ? 'Wastani' : 'Avg'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4ECE7] dark:divide-teal-500/15">
                    {evaluationAnalysis.genderBreakdown.map((g) => (
                      <tr
                        key={g.key}
                        className={
                          g.key === 'TOTAL'
                            ? 'bg-[#EEF5F1]/70 dark:bg-teal-500/10 font-bold'
                            : ''
                        }
                      >
                        <td className="px-4 py-2.5 font-semibold text-[#0C2B23] dark:text-white">
                          {g.key === 'M'
                            ? lang === 'sw'
                              ? 'Wavulana (Me)'
                              : 'Boys (Me)'
                            : g.key === 'K'
                              ? lang === 'sw'
                                ? 'Wasichana (Ke)'
                                : 'Girls (Ke)'
                              : lang === 'sw'
                                ? 'Jumla'
                                : 'Total'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">
                          {g.registered}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{g.sat}</td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500">
                          {g.absent}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-300">
                          {g.passed}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-red-600 dark:text-red-300">
                          {g.failed}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold">
                          {g.passPct !== null ? `${g.passPct.toFixed(1)}%` : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold">
                          {g.avg !== null ? g.avg.toFixed(1) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="robema-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-[#DCE4DF] dark:border-teal-500/15">
                <h3 className="text-sm sm:text-base font-bold text-[#0C2B23] dark:text-white">
                  {lang === 'sw'
                    ? 'Mgawanyo wa Madaraja na Msimamo wa Masomo Shuleni'
                    : 'Subject Grade Distribution & School Subject Ranking'}
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#025C47] text-white text-left">
                      <th className="px-4 py-2.5 font-bold">
                        {lang === 'sw' ? 'Somo' : 'Subject'}
                      </th>
                      <th className="px-3 py-2.5 font-bold text-right">
                        {lang === 'sw' ? 'Waliofanya' : 'Sat'}
                      </th>
                      <th className="px-3 py-2.5 font-bold text-right">ABS</th>
                      <th className="px-3 py-2.5 font-bold text-center">A</th>
                      <th className="px-3 py-2.5 font-bold text-center">B</th>
                      <th className="px-3 py-2.5 font-bold text-center">C</th>
                      <th className="px-3 py-2.5 font-bold text-center">D</th>
                      <th className="px-3 py-2.5 font-bold text-center">E</th>
                      <th className="px-3 py-2.5 font-bold text-right">
                        {lang === 'sw' ? 'Wastani' : 'Avg'}
                      </th>
                      <th className="px-3 py-2.5 font-bold text-center">
                        {t.results.gradeLabel}
                      </th>
                      <th className="px-3 py-2.5 font-bold text-center">
                        {lang === 'sw' ? 'Nafasi' : 'Rank'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4ECE7] dark:divide-teal-500/15">
                    {evaluationAnalysis.subjectBreakdown.map((sub) => (
                      <tr
                        key={sub.subject.key}
                        className="hover:bg-[#F4F8F6] dark:hover:bg-teal-500/10"
                      >
                        <td className="px-4 py-2.5 font-semibold text-[#0C2B23] dark:text-white">
                          {translateSubjectName(sub.subject.name, lang)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {sub.satCount}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-500">
                          {sub.absentCount}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                          {sub.counts.A}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                          {sub.counts.B}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                          {sub.counts.C}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                          {sub.counts.D}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums">
                          {sub.counts.E}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums font-bold text-[#025C47] dark:text-emerald-300">
                          {sub.avg !== null ? sub.avg.toFixed(1) : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          {sub.grade ? <GradeBadge grade={sub.grade} /> : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-center font-mono tabular-nums font-extrabold text-[#0C2B23] dark:text-white">
                          {sub.rank ?? '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            </div>
          </>
        )
      )}
    </div>
  );
};
