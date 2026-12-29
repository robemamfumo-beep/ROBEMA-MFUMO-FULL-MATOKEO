import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  Building2,
  Check,
  ChevronUp,
  ClipboardList,
  FileDown,
  FileSpreadsheet,
  FolderOpen,
  MapPin,
  Pencil,
  Printer,
  RefreshCw,
  RotateCcw,
  Search,
  Trophy,
  UserCheck,
  X,
} from 'lucide-react';
import {
  CLASSES,
  EXAM_TYPES,
  ExamType,
  GradeLetter,
  SchoolClass,
  UserRole,
} from '../types/school';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { translateSubjectName, translateSubjectShortName } from '../utils/grading';
import {
  WardOfficialHeaderLines,
  WardOverallAnalysisResult,
  WardSchoolDataset,
  buildWardOfficialHeader,
  clearWardHeaderOverride,
  collectAvailableWardPeriods,
  computeAllWardsOverallAnalysis,
  extractSchoolWard,
  formatCandidateNo,
  formatSchoolFilterLabel,
  loadWardHeaderOverride,
  makeWardHeaderStorageKey,
  normalizeWardName,
  saveWardHeaderOverride,
} from '../utils/wardAnalytics';
import {
  exportWardEvaluationExcel,
  exportWardEvaluationPdf,
  exportWardMasterResultsExcel,
  exportWardMasterResultsPdf,
  exportWardSchoolRankingExcel,
  exportWardSchoolRankingPdf,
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

interface WardOverallResultsPageProps {
  lang: Lang;
  datasets: WardSchoolDataset[];
  userRole?: UserRole;
  userSchoolId?: string | null;
  initialClass?: SchoolClass;
  initialExam?: ExamType;
  loading?: boolean;
  onRefreshData?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type WardTab = 'all' | 'schools' | 'evaluation';

interface WardSectionPanelProps {
  lang: Lang;
  ward: WardOverallAnalysisResult;
  activeTab: WardTab;
  colorMode: PrintColorMode;
  onChangeColorMode: (mode: PrintColorMode) => void;
  onPdfGenerated: (file: GeneratedPdfFile) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  isSubsequentSection?: boolean;
}

const WardSectionPanel: React.FC<WardSectionPanelProps> = ({
  lang,
  ward,
  activeTab,
  colorMode,
  onChangeColorMode,
  onPdfGenerated,
  onNotify,
  isSubsequentSection = false,
}) => {
  const t = TRANSLATIONS[lang];
  const [search, setSearch] = useState('');
  const [schoolFilter, setSchoolFilter] = useState<string>('ALL');
  const [gradeFilter, setGradeFilter] = useState<'ALL' | GradeLetter | 'ABS'>('ALL');

  const headerStorageKey = useMemo(
    () =>
      makeWardHeaderStorageKey(
        ward.wardKey,
        ward.className,
        ward.examType,
        ward.resolvedYear,
        ward.resolvedKipindi
      ),
    [ward.wardKey, ward.className, ward.examType, ward.resolvedYear, ward.resolvedKipindi]
  );

  const [headerOverride, setHeaderOverride] = useState<Partial<WardOfficialHeaderLines> | null>(() =>
    loadWardHeaderOverride(
      makeWardHeaderStorageKey(
        ward.wardKey,
        ward.className,
        ward.examType,
        ward.resolvedYear,
        ward.resolvedKipindi
      )
    )
  );
  const [editingHeader, setEditingHeader] = useState(false);

  useEffect(() => {
    setHeaderOverride(loadWardHeaderOverride(headerStorageKey));
    setEditingHeader(false);
  }, [headerStorageKey]);

  const official = useMemo(
    () => buildWardOfficialHeader(ward, lang, undefined, headerOverride),
    [ward, lang, headerOverride]
  );

  const [draftHeader, setDraftHeader] = useState<WardOfficialHeaderLines>(official);

  useEffect(() => {
    if (!editingHeader) {
      setDraftHeader(official);
    }
  }, [official, editingHeader]);

  const filteredMasterStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ward.masterStudents.filter((r) => {
      if (schoolFilter !== 'ALL' && r.schoolId !== schoolFilter) return false;
      if (gradeFilter !== 'ALL' && r.grade !== gradeFilter) return false;
      if (
        q &&
        !r.student.n.toLowerCase().includes(q) &&
        !r.schoolName.toLowerCase().includes(q) &&
        !(r.student.regNo && r.student.regNo.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });
  }, [ward.masterStudents, schoolFilter, gradeFilter, search]);

  const handleSaveHeader = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: Partial<WardOfficialHeaderLines> = {
      councilLine: draftHeader.councilLine.trim(),
      titleLine: draftHeader.titleLine.trim(),
      classYearLine: draftHeader.classYearLine.trim(),
      examPeriodLine: draftHeader.examPeriodLine.trim(),
    };
    saveWardHeaderOverride(headerStorageKey, cleaned);
    setHeaderOverride(loadWardHeaderOverride(headerStorageKey));
    setEditingHeader(false);
    onNotify(
      lang === 'sw' ? 'Kichwa cha ripoti ya kata kimehifadhiwa.' : 'Ward report header saved.',
      'success'
    );
  };

  const handleResetHeader = () => {
    clearWardHeaderOverride(headerStorageKey);
    setHeaderOverride(null);
    setEditingHeader(false);
    onNotify(
      lang === 'sw' ? 'Kichwa kimerejeshwa kwa mpangilio wa awali.' : 'Header reset to default.',
      'success'
    );
  };

  const handleExportExcel = () => {
    if (ward.masterStudents.length === 0) {
      onNotify(
        lang === 'sw'
          ? `Hakuna data za ${ward.wardName} kwa darasa/mtihani huu.`
          : `No results found for ${ward.wardName} for the selected class and exam.`,
        'error'
      );
      return;
    }
    if (activeTab === 'all') {
      exportWardMasterResultsExcel(lang, ward, filteredMasterStudents, headerOverride);
    } else if (activeTab === 'schools') {
      exportWardSchoolRankingExcel(lang, ward, headerOverride);
    } else {
      exportWardEvaluationExcel(lang, ward, headerOverride);
    }
    onNotify(
      lang === 'sw'
        ? `Faili la Excel (${ward.wardName}) limepakuliwa.`
        : `Excel spreadsheet (${ward.wardName}) downloaded.`,
      'success'
    );
  };

  const handleExportPdf = () => {
    if (ward.masterStudents.length === 0) {
      onNotify(
        lang === 'sw'
          ? `Hakuna matokeo ya kuchapisha PDF kwa ${ward.wardName}.`
          : `No results available to export as PDF for ${ward.wardName}.`,
        'error'
      );
      return;
    }
    const file =
      activeTab === 'all'
        ? exportWardMasterResultsPdf(lang, ward, filteredMasterStudents, headerOverride, colorMode)
        : activeTab === 'schools'
          ? exportWardSchoolRankingPdf(lang, ward, headerOverride, colorMode)
          : exportWardEvaluationPdf(lang, ward, headerOverride, colorMode);
    onPdfGenerated(file);
    onNotify(
      lang === 'sw'
        ? `Faili la PDF (${ward.wardName}) limeandaliwa na kupakuliwa.`
        : `PDF report (${ward.wardName}) generated and downloaded.`,
      'success'
    );
  };

  return (
    <section
      aria-label={ward.wardHeaderLabel}
      className={`space-y-4 print-container ${colorMode === 'black' ? 'robema-print-bw' : ''} ${
        isSubsequentSection
          ? 'pt-4 border-t-2 border-dashed border-[#CBD5D0] dark:border-teal-500/25 print:break-before-page print:border-0 print:pt-0'
          : ''
      }`}
    >
      {/* Official Ward Header & Ward Summary */}
      <div className="robema-card p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          {!editingHeader ? (
            <div className="space-y-1 flex-1 min-w-[240px]">
              <div className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-[#526960] dark:text-emerald-200/80">
                {official.councilLine}
              </div>
              <h2 className="text-lg sm:text-xl font-extrabold text-[#0C2B23] dark:text-white tracking-tight">
                {official.titleLine}
              </h2>
              <div className="text-xs sm:text-sm font-bold text-[#025C47] dark:text-emerald-300">
                {official.classYearLine}
              </div>
              <div className="text-xs font-semibold text-[#475F56] dark:text-slate-300">
                {official.examPeriodLine}
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSaveHeader}
              className="no-print flex-1 min-w-[280px] rounded-xl border border-[#025C47]/35 dark:border-emerald-500/35 bg-[#F4F8F6] dark:bg-[#071B17] p-3.5 space-y-2.5"
            >
              <div className="text-xs font-bold text-[#0C2B23] dark:text-emerald-200">
                {lang === 'sw' ? 'Hariri Kichwa cha Ripoti ya Kata' : 'Edit Ward Report Header'}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#475F56] dark:text-emerald-200/80">
                  <span>{lang === 'sw' ? 'Mstari wa 1 (Halmashauri / Mkoa)' : 'Line 1 (Council / Region)'}</span>
                  <input
                    type="text"
                    value={draftHeader.councilLine}
                    onChange={(e) => setDraftHeader((prev) => ({ ...prev, councilLine: e.target.value }))}
                    className="h-9 rounded-lg border border-[#CBD5D0] dark:border-teal-500/30 bg-white dark:bg-[#051513] px-2.5 text-xs font-bold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#475F56] dark:text-emerald-200/80">
                  <span>{lang === 'sw' ? 'Mstari wa 2 (Kichwa Kikuu)' : 'Line 2 (Main Title)'}</span>
                  <input
                    type="text"
                    value={draftHeader.titleLine}
                    onChange={(e) => setDraftHeader((prev) => ({ ...prev, titleLine: e.target.value }))}
                    className="h-9 rounded-lg border border-[#CBD5D0] dark:border-teal-500/30 bg-white dark:bg-[#051513] px-2.5 text-xs font-bold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#475F56] dark:text-emerald-200/80">
                  <span>{lang === 'sw' ? 'Mstari wa 3 (Darasa & Mwaka)' : 'Line 3 (Class & Year)'}</span>
                  <input
                    type="text"
                    value={draftHeader.classYearLine}
                    onChange={(e) => setDraftHeader((prev) => ({ ...prev, classYearLine: e.target.value }))}
                    className="h-9 rounded-lg border border-[#CBD5D0] dark:border-teal-500/30 bg-white dark:bg-[#051513] px-2.5 text-xs font-bold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[11px] font-semibold text-[#475F56] dark:text-emerald-200/80">
                  <span>{lang === 'sw' ? 'Mstari wa 4 (Mtihani & Kipindi)' : 'Line 4 (Exam & Period)'}</span>
                  <input
                    type="text"
                    value={draftHeader.examPeriodLine}
                    onChange={(e) => setDraftHeader((prev) => ({ ...prev, examPeriodLine: e.target.value }))}
                    className="h-9 rounded-lg border border-[#CBD5D0] dark:border-teal-500/30 bg-white dark:bg-[#051513] px-2.5 text-xs font-bold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {headerOverride && (
                  <button
                    type="button"
                    onClick={handleResetHeader}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-teal-500/25 bg-white dark:bg-[#051513] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>{lang === 'sw' ? 'Rejesha Chaguo-msingi' : 'Reset Default'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setDraftHeader(official);
                    setEditingHeader(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-teal-500/25 bg-white dark:bg-[#051513] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  <span>{t.common.cancel}</span>
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#025C47] hover:bg-[#014737] px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer"
                >
                  <Check className="h-3 w-3" />
                  <span>{t.common.save}</span>
                </button>
              </div>
            </form>
          )}

          <div className="no-print flex flex-wrap items-center gap-2 rounded-xl bg-slate-100/80 dark:bg-[#071C18] p-1.5 border border-slate-200/80 dark:border-teal-500/25">
            <PrintColorToggle
              lang={lang}
              compact
              value={colorMode}
              onChange={onChangeColorMode}
            />
            {!editingHeader && (
              <button
                type="button"
                onClick={() => {
                  setDraftHeader(official);
                  setEditingHeader(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-50 dark:bg-amber-500/15 px-3 py-2 text-xs font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-500/25 transition-colors cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>{lang === 'sw' ? 'Hariri Kichwa' : 'Edit Header'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportExcel}
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/30 bg-emerald-50 dark:bg-emerald-500/15 px-3 py-2 text-xs font-bold text-[#025C47] dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition-colors cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{t.results.exportExcel}</span>
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#025C47] hover:bg-[#014737] px-3 py-2 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
            >
              <FileDown className="h-3.5 w-3.5" />
              <span>{lang === 'sw' ? 'Hifadhi PDF' : 'Save PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 py-2 text-xs font-bold text-[#0C2B23] dark:text-emerald-100 hover:bg-[#F1F5F2] dark:hover:bg-[#0B2A24] transition-colors cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{t.results.printBrowser}</span>
            </button>
          </div>
        </div>

        {/* Ward Summary Metrics (Required above every ward's results) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-4 border-t border-[#DCE4DF] dark:border-teal-500/15">
          <div className="rounded-xl bg-[#F4F8F6] dark:bg-[#071B17] border border-[#DCE4DF] dark:border-teal-500/20 px-3.5 py-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#526960] dark:text-emerald-200/75">
              {lang === 'sw' ? 'JINA LA KATA' : 'WARD NAME'}
            </div>
            <div className="text-sm sm:text-base font-extrabold text-[#0C2B23] dark:text-white mt-0.5 truncate">
              {ward.wardName}
            </div>
          </div>

          <div className="rounded-xl bg-[#F4F8F6] dark:bg-[#071B17] border border-[#DCE4DF] dark:border-teal-500/20 px-3.5 py-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#526960] dark:text-emerald-200/75">
              {lang === 'sw' ? 'JUMLA YA SHULE KWENYE KATA' : 'SCHOOLS IN WARD'}
            </div>
            <div className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-[#0C2B23] dark:text-white mt-0.5">
              {ward.participatingSchoolsCount} / {ward.totalSchoolsInWard}
            </div>
          </div>

          <div className="rounded-xl bg-[#F4F8F6] dark:bg-[#071B17] border border-[#DCE4DF] dark:border-teal-500/20 px-3.5 py-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#526960] dark:text-emerald-200/75">
              {lang === 'sw' ? 'WALIOFANYA MTIHANI' : 'CANDIDATES SAT'}
            </div>
            <div className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-[#0C2B23] dark:text-white mt-0.5">
              {ward.totalSat}{' '}
              <span className="text-xs font-semibold text-[#526960] dark:text-slate-400">
                / {ward.totalRegistered}
              </span>
            </div>
          </div>

          <div className="rounded-xl bg-[#F4F8F6] dark:bg-[#071B17] border border-[#DCE4DF] dark:border-teal-500/20 px-3.5 py-3">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#526960] dark:text-emerald-200/75">
              {lang === 'sw' ? 'WASTANI WA KATA' : 'WARD AVERAGE'}
            </div>
            <div className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-[#025C47] dark:text-emerald-300 mt-0.5">
              {ward.wardAvg !== null ? ward.wardAvg.toFixed(1) : '—'}
            </div>
          </div>

          <div className="rounded-xl bg-[#F4F8F6] dark:bg-[#071B17] border border-[#DCE4DF] dark:border-teal-500/20 px-3.5 py-3 col-span-2 sm:col-span-1">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#526960] dark:text-emerald-200/75">
              {lang === 'sw' ? 'ASILIMIA (%) YA UFAULU' : 'WARD PASS RATE (%)'}
            </div>
            <div className="text-sm sm:text-base font-extrabold font-mono tabular-nums text-[#025C47] dark:text-emerald-300 mt-0.5">
              {ward.wardPassPct !== null ? `${ward.wardPassPct.toFixed(1)}%` : '—'}
            </div>
          </div>
        </div>

        {/* Within-Ward School Rank Strip (visible above results on every tab except when full ranking table is already open) */}
        {activeTab !== 'schools' && ward.schoolRankings.length > 0 && (
          <div className="pt-3 border-t border-[#DCE4DF] dark:border-teal-500/15 space-y-2">
            <div className="text-xs font-bold uppercase tracking-wide text-[#0C2B23] dark:text-emerald-100">
              {lang === 'sw'
                ? `MSIMAMO WA SHULE NDANI YA ${ward.isUnassigned ? ward.wardName.toUpperCase() : `KATA YA ${ward.wardName.toUpperCase()}`} (1 → MWISHO)`
                : `SCHOOL RANKING WITHIN ${ward.wardName.toUpperCase()} (1ST → LAST)`}
            </div>
            <div className="overflow-x-auto rounded-xl border border-[#DCE4DF] dark:border-teal-500/20">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-[#EEF5F1] dark:bg-[#071B17] text-[#3B524A] dark:text-emerald-200/85 text-left uppercase">
                    <th className="px-3 py-2 font-bold">{lang === 'sw' ? 'NAFASI' : 'RANK'}</th>
                    <th className="px-3 py-2 font-bold">{lang === 'sw' ? 'SHULE' : 'SCHOOL'}</th>
                    <th className="px-3 py-2 font-bold text-right">{lang === 'sw' ? 'WALIOFANYA' : 'SAT'}</th>
                    <th className="px-3 py-2 font-bold text-right">{lang === 'sw' ? 'WASTANI' : 'AVG'}</th>
                    <th className="px-3 py-2 font-bold text-right">{lang === 'sw' ? 'UFAULU %' : 'PASS %'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4ECE7] dark:divide-teal-500/15">
                  {ward.schoolRankings.map((sr) => (
                    <tr key={sr.schoolId} className="hover:bg-[#F7FAF8] dark:hover:bg-teal-500/10">
                      <td className="px-3 py-1.5 font-mono tabular-nums font-extrabold text-[#025C47] dark:text-emerald-300">
                        {sr.rank ?? '—'}
                      </td>
                      <td className="px-3 py-1.5 font-semibold text-[#0C2B23] dark:text-white">
                        {sr.schoolName}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums">
                        {sr.sat}/{sr.registered}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums font-bold text-[#025C47] dark:text-emerald-300">
                        {sr.overallAvg !== null ? sr.overallAvg.toFixed(1) : '—'}
                      </td>
                      <td className="px-3 py-1.5 text-right font-mono tabular-nums font-bold">
                        {sr.passPct !== null ? `${sr.passPct.toFixed(1)}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* TAB A: ALL WARD RESULTS (STRICTLY FOR THIS WARD) */}
      {activeTab === 'all' && (
        <div className="robema-card overflow-hidden">
          <div className="no-print px-4 py-3.5 border-b border-[#DCE4DF] dark:border-teal-500/20 bg-slate-50/70 dark:bg-[#071C18] flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[210px] max-w-xs">
              <Search className="h-4 w-4 text-[#526960] dark:text-emerald-200/70 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={
                  lang === 'sw'
                    ? `Tafuta mwanafunzi au shule (${ward.wardName})...`
                    : `Search student or school (${ward.wardName})...`
                }
                className="w-full h-9 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] pl-9 pr-3 text-xs font-medium text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={schoolFilter}
                onChange={(e) => setSchoolFilter(e.target.value)}
                aria-label={lang === 'sw' ? 'Chuja kwa Shule' : 'Filter by School'}
                className="h-9 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 text-xs font-semibold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none max-w-[220px]"
              >
                <option value="ALL">
                  {lang === 'sw' ? `Shule Zote za ${ward.wardName}` : `All Schools in ${ward.wardName}`}
                </option>
                {ward.schoolRankings.map((sr) => (
                  <option key={sr.schoolId} value={sr.schoolId}>
                    {formatSchoolFilterLabel(sr.schoolName)}
                  </option>
                ))}
              </select>

              <select
                value={gradeFilter}
                onChange={(e) =>
                  setGradeFilter(e.target.value as 'ALL' | GradeLetter | 'ABS')
                }
                aria-label={t.results.gradeLabel}
                className="h-9 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 text-xs font-semibold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
              >
                <option value="ALL">{t.results.allGrades}</option>
                {(['A', 'B', 'C', 'D', 'E'] as GradeLetter[]).map((g) => (
                  <option key={g} value={g}>
                    {t.results.gradeLabel} {g}
                  </option>
                ))}
                <option value="ABS">ABS</option>
              </select>
            </div>
          </div>

          {filteredMasterStudents.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#475F56] dark:text-slate-300">
              {t.results.emptyMsg}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-[13px] border-collapse">
                <thead>
                  <tr className="bg-[#025C47] text-white text-left uppercase">
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">
                      {lang === 'sw' ? 'NAMBA YA MTAHINIWA' : 'CAND. NO.'}
                    </th>
                    <th className="px-2.5 py-2.5 font-bold text-center whitespace-nowrap">
                      {lang === 'sw' ? 'JINSI' : 'SEX'}
                    </th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">
                      {lang === 'sw' ? 'JINA LA MWANAFUNZI' : 'STUDENT NAME'}
                    </th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">
                      {lang === 'sw' ? 'SHULE' : 'SCHOOL NAME'}
                    </th>
                    {ward.subjects.map((sub) => (
                      <th
                        key={sub.key}
                        title={translateSubjectName(sub.name, lang)}
                        className="px-2.5 py-2.5 font-bold text-center whitespace-nowrap"
                      >
                        {translateSubjectShortName(sub.shortName, sub.name, lang).toUpperCase()}
                      </th>
                    ))}
                    <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap">
                      {lang === 'sw' ? 'JUMLA' : 'TOTAL'}
                    </th>
                    <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap">
                      {lang === 'sw' ? 'WASTANI' : 'AVG'}
                    </th>
                    <th className="px-3 py-2.5 font-bold text-center whitespace-nowrap">
                      {t.results.gradeLabel.toUpperCase()}
                    </th>
                    <th className="px-3 py-2.5 font-bold text-center whitespace-nowrap">
                      {lang === 'sw' ? 'NAFASI' : 'RANK'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4ECE7] dark:divide-teal-500/15">
                  {filteredMasterStudents.map((row) => (
                    <tr
                      key={`${row.schoolId}-${row.student.id}`}
                      className="hover:bg-[#F4F8F6] dark:hover:bg-teal-500/10 transition-colors"
                    >
                      <td className="px-3 py-2 font-mono tabular-nums font-bold text-[#0C2B23] dark:text-emerald-200 whitespace-nowrap">
                        {formatCandidateNo(row)}
                      </td>
                      <td className="px-2.5 py-2 text-center font-semibold text-[#3B524A] dark:text-slate-200">
                        {row.student.x === 'M' ? 'ME' : 'KE'}
                      </td>
                      <td className="px-3 py-2 font-semibold text-[#0C2B23] dark:text-white whitespace-nowrap">
                        {row.student.n}
                      </td>
                      <td
                        title={row.schoolName}
                        className="px-3 py-2 text-[#3B524A] dark:text-slate-200 whitespace-nowrap"
                      >
                        {formatSchoolFilterLabel(row.schoolName)}
                      </td>
                      {ward.subjects.map((sub) => {
                        const val = row.scores[sub.key];
                        return (
                          <td
                            key={sub.key}
                            className="px-2.5 py-2 text-center font-mono tabular-nums"
                          >
                            {val === null || val === undefined ? (
                              <span className="text-slate-400 dark:text-slate-500 text-[11px]">
                                ABS
                              </span>
                            ) : (
                              <span>{val}</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-bold">
                        {row.total !== null ? row.total : 'ABS'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-bold text-[#025C47] dark:text-emerald-300">
                        {row.avg !== null ? row.avg.toFixed(1) : 'ABS'}
                      </td>
                      <td className="px-3 py-2 text-center">
                        {row.grade === 'ABS' ? (
                          <span className="text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                            ABS
                          </span>
                        ) : (
                          <GradeBadge grade={row.grade} />
                        )}
                      </td>
                      <td className="px-3 py-2 text-center font-mono tabular-nums font-extrabold text-[#025C47] dark:text-emerald-300">
                        {row.wardRank ?? (
                          <span className="text-slate-400 dark:text-slate-500 font-semibold">
                            ABS
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB B: SCHOOL RANKING (STRICTLY FOR THIS WARD) */}
      {activeTab === 'schools' && (
        <div className="robema-card overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#DCE4DF] dark:border-teal-500/15">
            <h3 className="text-sm sm:text-base font-bold uppercase tracking-wide text-[#0C2B23] dark:text-white">
              {lang === 'sw'
                ? `MSIMAMO WA SHULE KATIKA ${ward.isUnassigned ? ward.wardName.toUpperCase() : `KATA YA ${ward.wardName.toUpperCase()}`} (KWA WASTANI WA JUMLA)`
                : `COMPARATIVE SCHOOL RANKING IN ${ward.wardName.toUpperCase()} (BY OVERALL SCHOOL AVERAGE)`}
            </h3>
          </div>
          {ward.schoolRankings.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#475F56] dark:text-slate-300">
              {t.results.emptyMsg}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-[13px] border-collapse">
                <thead>
                  <tr className="bg-[#025C47] text-white text-left uppercase">
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">
                      {lang === 'sw' ? 'NAFASI' : 'RANK'}
                    </th>
                    <th className="px-3 py-2.5 font-bold whitespace-nowrap">
                      {lang === 'sw' ? 'JINA LA SHULE' : 'SCHOOL NAME'}
                    </th>
                    <th className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap">
                      {lang === 'sw' ? 'FANYA' : 'SAT'}
                    </th>
                    <th className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap">ABS</th>
                    {ward.subjects.map((sub) => (
                      <th
                        key={sub.key}
                        title={translateSubjectName(sub.name, lang)}
                        className="px-2.5 py-2.5 font-bold text-right whitespace-nowrap"
                      >
                        {translateSubjectShortName(sub.shortName, sub.name, lang).toUpperCase()}
                      </th>
                    ))}
                    <th className="px-2 py-2.5 font-bold text-center">A</th>
                    <th className="px-2 py-2.5 font-bold text-center">B</th>
                    <th className="px-2 py-2.5 font-bold text-center">C</th>
                    <th className="px-2 py-2.5 font-bold text-center">D</th>
                    <th className="px-2 py-2.5 font-bold text-center">E</th>
                    <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap">
                      {lang === 'sw' ? 'WASTANI' : 'AVG'}
                    </th>
                    <th className="px-3 py-2.5 font-bold text-right whitespace-nowrap">
                      {lang === 'sw' ? 'UFAULU %' : 'PASS %'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4ECE7] dark:divide-teal-500/15">
                  {ward.schoolRankings.map((sr) => (
                    <tr
                      key={sr.schoolId}
                      className="hover:bg-[#F4F8F6] dark:hover:bg-teal-500/10 transition-colors"
                    >
                      <td className="px-3 py-2.5 font-mono tabular-nums font-extrabold text-[#025C47] dark:text-emerald-300">
                        {sr.rank ?? '—'}
                      </td>
                      <td className="px-3 py-2.5 font-bold text-[#0C2B23] dark:text-white whitespace-nowrap">
                        {sr.schoolName}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums">
                        {sr.sat}/{sr.registered}
                      </td>
                      <td className="px-2.5 py-2.5 text-right font-mono tabular-nums text-slate-500">
                        {sr.absent}
                      </td>
                      {ward.subjects.map((sub) => {
                        const av = sr.subjectAverages[sub.key];
                        return (
                          <td
                            key={sub.key}
                            className="px-2.5 py-2.5 text-right font-mono tabular-nums"
                          >
                            {av !== null && av !== undefined ? av.toFixed(1) : '—'}
                          </td>
                        );
                      })}
                      <td className="px-2 py-2.5 text-center font-mono tabular-nums">
                        {sr.gradeCounts.A}
                      </td>
                      <td className="px-2 py-2.5 text-center font-mono tabular-nums">
                        {sr.gradeCounts.B}
                      </td>
                      <td className="px-2 py-2.5 text-center font-mono tabular-nums">
                        {sr.gradeCounts.C}
                      </td>
                      <td className="px-2 py-2.5 text-center font-mono tabular-nums">
                        {sr.gradeCounts.D}
                      </td>
                      <td className="px-2 py-2.5 text-center font-mono tabular-nums">
                        {sr.gradeCounts.E}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-extrabold text-[#025C47] dark:text-emerald-300">
                        {sr.overallAvg !== null ? sr.overallAvg.toFixed(1) : '—'}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums font-bold">
                        {sr.passPct !== null ? `${sr.passPct.toFixed(1)}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB C: WARD EVALUATION (STRICTLY FOR THIS WARD) */}
      {activeTab === 'evaluation' && (
        <div className="space-y-5">
          {/* Ward Top Achievers Spotlight Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                title:
                  lang === 'sw'
                    ? 'MWANAFUNZI WA KWANZA WA KATA'
                    : '1ST OVERALL STUDENT IN THE WARD',
                icon: Trophy,
                accent: 'text-amber-600 dark:text-amber-300',
                data: ward.bestOverall,
              },
              {
                title: lang === 'sw' ? 'MVULANA WA KWANZA WA KATA' : '1ST BOY IN THE WARD',
                icon: Award,
                accent: 'text-emerald-700 dark:text-emerald-300',
                data: ward.bestBoy,
              },
              {
                title: lang === 'sw' ? 'MSICHANA WA KWANZA WA KATA' : '1ST GIRL IN THE WARD',
                icon: UserCheck,
                accent: 'text-teal-700 dark:text-teal-300',
                data: ward.bestGirl,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.title} className="robema-card p-5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-[#475F56] dark:text-emerald-200/80">
                      {card.title}
                    </span>
                    <Icon className={`h-4 w-4 shrink-0 ${card.accent}`} aria-hidden="true" />
                  </div>
                  {card.data ? (
                    <>
                      <div className="text-base font-extrabold text-[#0C2B23] dark:text-white truncate">
                        {card.data.student.n}
                      </div>
                      <div className="text-xs font-semibold text-[#025C47] dark:text-emerald-300 truncate">
                        {card.data.schoolName}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#475F56] dark:text-slate-300 font-mono tabular-nums">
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

          {/* Ward Top 10 Table */}
          <div className="robema-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE4DF] dark:border-teal-500/15">
              <h3 className="text-sm sm:text-base font-bold uppercase tracking-wide text-[#0C2B23] dark:text-white">
                {lang === 'sw'
                  ? `KUMI BORA WA ${ward.isUnassigned ? ward.wardName.toUpperCase() : `KATA YA ${ward.wardName.toUpperCase()}`} (TOP 10)`
                  : `TOP 10 STUDENTS IN ${ward.wardName.toUpperCase()}`}
              </h3>
            </div>
            {ward.top10.length === 0 ? (
              <div className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
                {t.results.emptyMsg}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs sm:text-sm border-collapse">
                  <thead>
                    <tr className="bg-[#025C47] text-white text-left uppercase">
                      <th className="px-4 py-2.5 font-bold">
                        {lang === 'sw' ? 'NAFASI' : 'RANK'}
                      </th>
                      <th className="px-4 py-2.5 font-bold">
                        {lang === 'sw' ? 'JINA LA MWANAFUNZI' : 'STUDENT NAME'}
                      </th>
                      <th className="px-4 py-2.5 font-bold">
                        {lang === 'sw' ? 'SHULE' : 'SCHOOL NAME'}
                      </th>
                      <th className="px-3 py-2.5 font-bold text-center">
                        {lang === 'sw' ? 'JINSI' : 'SEX'}
                      </th>
                      <th className="px-4 py-2.5 font-bold text-right">
                        {lang === 'sw' ? 'JUMLA' : 'TOTAL'}
                      </th>
                      <th className="px-4 py-2.5 font-bold text-right">
                        {lang === 'sw' ? 'WASTANI' : 'AVG'}
                      </th>
                      <th className="px-4 py-2.5 font-bold text-center">
                        {t.results.gradeLabel.toUpperCase()}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4ECE7] dark:divide-teal-500/15">
                    {ward.top10.map((st) => (
                      <tr
                        key={`${st.schoolId}-${st.student.id}`}
                        className="hover:bg-[#F4F8F6] dark:hover:bg-teal-500/10"
                      >
                        <td className="px-4 py-2 font-mono tabular-nums font-extrabold text-[#025C47] dark:text-emerald-300">
                          {st.wardRank}
                        </td>
                        <td className="px-4 py-2 font-semibold text-[#0C2B23] dark:text-white">
                          {st.student.n}
                        </td>
                        <td className="px-4 py-2 text-[#3B524A] dark:text-slate-200">
                          {st.schoolName}
                        </td>
                        <td className="px-3 py-2 text-center font-semibold">
                          {st.student.x === 'M' ? 'ME' : 'KE'}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums font-bold">
                          {st.total}
                        </td>
                        <td className="px-4 py-2 text-right font-mono tabular-nums font-bold text-[#025C47] dark:text-emerald-300">
                          {st.avg.toFixed(1)}
                        </td>
                        <td className="px-4 py-2 text-center">
                          <GradeBadge grade={st.grade} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Ward Gender Analysis */}
          <div className="robema-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE4DF] dark:border-teal-500/15">
              <h3 className="text-sm sm:text-base font-bold uppercase tracking-wide text-[#0C2B23] dark:text-white">
                {lang === 'sw'
                  ? `UCHAMBUZI WA JINSI — ${ward.wardName.toUpperCase()} (ME / KE)`
                  : `GENDER ANALYSIS — ${ward.wardName.toUpperCase()} (ME / KE)`}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-[#F4F8F6] dark:bg-[#071B17] text-[#3B524A] dark:text-emerald-200/85 text-left uppercase">
                    <th className="px-4 py-2.5 font-bold">
                      {lang === 'sw' ? 'JINSI' : 'GENDER'}
                    </th>
                    <th className="px-4 py-2.5 font-bold text-right">
                      {lang === 'sw' ? 'WALIOSAJILIWA' : 'REGISTERED'}
                    </th>
                    <th className="px-4 py-2.5 font-bold text-right">
                      {lang === 'sw' ? 'WALIOFANYA' : 'SAT'}
                    </th>
                    <th className="px-4 py-2.5 font-bold text-right">ABS</th>
                    <th className="px-4 py-2.5 font-bold text-right">
                      {lang === 'sw' ? 'WALIOFAULU (A–C)' : 'PASSED (A–C)'}
                    </th>
                    <th className="px-4 py-2.5 font-bold text-right">
                      {lang === 'sw' ? 'UFAULU %' : 'PASS %'}
                    </th>
                    <th className="px-4 py-2.5 font-bold text-right">
                      {lang === 'sw' ? 'WALIOFELI (D–E)' : 'FAILED (D–E)'}
                    </th>
                    <th className="px-4 py-2.5 font-bold text-right">
                      {lang === 'sw' ? 'WASTANI' : 'AVG'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4ECE7] dark:divide-teal-500/15">
                  {ward.wardGenderBreakdown.map((g) => (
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
                              ? 'Jumla ya Kata'
                              : 'Ward Total'}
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
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-bold">
                        {g.passPct !== null ? `${g.passPct.toFixed(1)}%` : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-red-600 dark:text-red-300">
                        {g.failed}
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

          {/* Ward Subject Performance */}
          <div className="robema-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#DCE4DF] dark:border-teal-500/15">
              <h3 className="text-sm sm:text-base font-bold uppercase tracking-wide text-[#0C2B23] dark:text-white">
                {lang === 'sw'
                  ? `UFANISI WA MASOMO — ${ward.wardName.toUpperCase()} (A–E, WASTANI NA NAFASI)`
                  : `SUBJECT PERFORMANCE — ${ward.wardName.toUpperCase()} (GRADES, AVERAGE & RANK)`}
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm border-collapse">
                <thead>
                  <tr className="bg-[#025C47] text-white text-left uppercase">
                    <th className="px-4 py-2.5 font-bold">
                      {lang === 'sw' ? 'SOMO' : 'SUBJECT'}
                    </th>
                    <th className="px-3 py-2.5 font-bold text-right">
                      {lang === 'sw' ? 'WALIOFANYA' : 'SAT'}
                    </th>
                    <th className="px-3 py-2.5 font-bold text-right">ABS</th>
                    <th className="px-3 py-2.5 font-bold text-center">A</th>
                    <th className="px-3 py-2.5 font-bold text-center">B</th>
                    <th className="px-3 py-2.5 font-bold text-center">C</th>
                    <th className="px-3 py-2.5 font-bold text-center">D</th>
                    <th className="px-3 py-2.5 font-bold text-center">E</th>
                    <th className="px-3 py-2.5 font-bold text-right">
                      {lang === 'sw' ? 'WASTANI WA KATA' : 'WARD AVG'}
                    </th>
                    <th className="px-3 py-2.5 font-bold text-center">
                      {t.results.gradeLabel.toUpperCase()}
                    </th>
                    <th className="px-3 py-2.5 font-bold text-center">
                      {lang === 'sw' ? 'NAFASI' : 'RANK'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4ECE7] dark:divide-teal-500/15">
                  {ward.wardSubjectPerformance.map((sub) => (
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
      )}
    </section>
  );
};

export const WardOverallResultsPage: React.FC<WardOverallResultsPageProps> = ({
  lang,
  datasets,
  userRole = 'class_teacher',
  userSchoolId,
  initialClass = 'VII',
  initialExam = 'mwezi',
  loading = false,
  onRefreshData,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const isSuperAdmin = userRole === 'super_admin';
  const [selectedClass, setSelectedClass] = useState<SchoolClass>(initialClass);
  const [selectedExam, setSelectedExam] = useState<ExamType>(initialExam);
  const [selectedYear, setSelectedYear] = useState<number>(0);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('__LATEST__');
  const [selectedWardKey, setSelectedWardKey] = useState<string>('__ALL__');
  const [activeTab, setActiveTab] = useState<WardTab>('all');
  const [isResultsOpen, setIsResultsOpen] = useState(false);
  const [readyPdf, setReadyPdf] = useState<GeneratedPdfFile | null>(null);
  const [colorMode, setColorMode] = useState<PrintColorMode>(() => loadWardPrintColor());

  const handleChangeColorMode = (mode: PrintColorMode) => {
    setColorMode(mode);
    saveWardPrintColor(mode);
  };

  useEffect(() => {
    return () => {
      if (readyPdf?.url) URL.revokeObjectURL(readyPdf.url);
    };
  }, [readyPdf]);

  // Defensive RBAC scoping: only Admin Mkuu can see all wards; Head Teachers and Teachers see ONLY their ward
  const scopedDatasets = useMemo(() => {
    if (isSuperAdmin) return datasets;
    if (!userSchoolId) return [];
    const ownDs = datasets.find((d) => d.school.id === userSchoolId);
    if (!ownDs) return [];
    const ownWard = normalizeWardName(extractSchoolWard(ownDs), lang);
    return datasets.filter((d) => {
      if (d.school.id === userSchoolId) return true;
      if (ownWard.isUnassigned) return false;
      const w = normalizeWardName(extractSchoolWard(d), lang);
      return !w.isUnassigned && w.wardKey === ownWard.wardKey;
    });
  }, [datasets, isSuperAdmin, userSchoolId, lang]);

  const availablePeriods = useMemo(
    () => collectAvailableWardPeriods(scopedDatasets, selectedClass, selectedExam),
    [scopedDatasets, selectedClass, selectedExam]
  );

  // Strictly separated per-ward results grouped by normalized ward name
  const wardResults = useMemo(
    () =>
      computeAllWardsOverallAnalysis(
        scopedDatasets,
        selectedClass,
        selectedExam,
        selectedYear,
        selectedPeriod,
        lang
      ),
    [scopedDatasets, selectedClass, selectedExam, selectedYear, selectedPeriod, lang]
  );

  useEffect(() => {
    if (!isSuperAdmin) {
      const ownWardKey = wardResults[0]?.wardKey || '__ALL__';
      if (selectedWardKey !== ownWardKey) {
        setSelectedWardKey(ownWardKey);
      }
      return;
    }
    if (
      selectedWardKey !== '__ALL__' &&
      !wardResults.some((w) => w.wardKey === selectedWardKey)
    ) {
      setSelectedWardKey('__ALL__');
    }
  }, [isSuperAdmin, wardResults, selectedWardKey]);

  const visibleWards = useMemo(() => {
    if (!isSuperAdmin) return wardResults.slice(0, 1);
    if (selectedWardKey === '__ALL__') return wardResults;
    return wardResults.filter((w) => w.wardKey === selectedWardKey);
  }, [isSuperAdmin, wardResults, selectedWardKey]);

  const examKeys = Object.keys(EXAM_TYPES) as ExamType[];

  return (
    <div className="space-y-5 robema-page-enter">
      {/* Header & Top Filters */}
      <div className="no-print robema-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold uppercase text-[#0C2B23] dark:text-white tracking-tight">
              {t.nav.ward_overall.toUpperCase()}
            </h1>
            <p className="text-xs sm:text-sm text-[#475F56] dark:text-slate-300 mt-1">
              {isSuperAdmin
                ? lang === 'sw'
                  ? 'Uchambuzi wa matokeo uliotenganishwa kwa kila kata. Tumia kichujio cha Kata kuchagua kata husika au kuona Kata Zote.'
                  : 'Ward-by-ward analysis separated strictly by normalized ward name. Use the Ward Filter to inspect all wards or a single ward.'
                : lang === 'sw'
                  ? 'Matokeo ya kata yaliyofungwa kwa kata yako husika pekee kutoka kwenye alama ghafi za shule za kata hiyo.'
                  : 'Ward results scoped strictly to your assigned ward from raw marks of schools in that ward.'}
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
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            isSuperAdmin ? 'lg:grid-cols-5' : 'lg:grid-cols-4'
          } gap-3`}
        >
          {isSuperAdmin && (
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475F56] dark:text-emerald-200/80 mb-1">
                {lang === 'sw' ? 'Chuja kwa Kata' : 'Filter by Ward'}
              </label>
              <select
                value={selectedWardKey}
                onChange={(e) => setSelectedWardKey(e.target.value)}
                aria-label={lang === 'sw' ? 'Chuja kwa Kata' : 'Filter by Ward'}
                className="w-full h-10 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 text-sm font-semibold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
              >
                <option value="__ALL__">
                  {lang === 'sw'
                    ? `Kata Zote (${wardResults.length})`
                    : `All Wards (${wardResults.length})`}
                </option>
                {wardResults.map((w) => (
                  <option key={w.wardKey} value={w.wardKey}>
                    {w.isUnassigned
                      ? w.wardName
                      : lang === 'sw'
                        ? `Kata ya ${w.wardName}`
                        : `${w.wardName} Ward`}{' '}
                    ({w.totalSchoolsInWard})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475F56] dark:text-emerald-200/80 mb-1">
              {t.context.classLabel}
            </label>
            <select
              value={selectedClass}
              onChange={(e) => setSelectedClass(e.target.value as SchoolClass)}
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
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475F56] dark:text-emerald-200/80 mb-1">
              {t.context.examLabel}
            </label>
            <select
              value={selectedExam}
              onChange={(e) => {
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
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475F56] dark:text-emerald-200/80 mb-1">
              {t.dash.year}
            </label>
            <select
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="w-full h-10 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 text-sm font-semibold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
            >
              <option value={0}>
                {lang === 'sw' ? 'Mwaka wa Hivi Karibuni' : 'Latest Year'}
              </option>
              {availablePeriods.years.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475F56] dark:text-emerald-200/80 mb-1">
              {lang === 'sw' ? 'Kipindi / Mwezi' : 'Period / Month'}
            </label>
            <select
              value={selectedPeriod}
              onChange={(e) => setSelectedPeriod(e.target.value)}
              className="w-full h-10 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17] px-3 text-sm font-semibold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none"
            >
              <option value="__LATEST__">
                {lang === 'sw' ? 'Kipindi cha Hivi Karibuni (Kiotomatiki)' : 'Auto Latest Period'}
              </option>
              {availablePeriods.periods.map((p) => (
                <option key={p} value={p}>
                  {p || (lang === 'sw' ? 'Kipindi cha Kawaida' : 'Standard Period')}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* NECTA-Style 3-Column Color-Coded Ward Selector for Admin Mkuu / Locked Single-Ward Notice for Staff */}
        {wardResults.length > 0 && (
          <div className="pt-3 border-t border-[#DCE4DF] dark:border-teal-500/15 space-y-2.5">
            {isSuperAdmin ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#475F56] dark:text-emerald-200/80">
                    <MapPin className="h-3.5 w-3.5 text-[#025C47] dark:text-emerald-300" />
                    <span>
                      {lang === 'sw'
                        ? `Chagua Kata (${wardResults.length})`
                        : `Select Ward (${wardResults.length})`}
                    </span>
                  </div>
                  {wardResults.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedWardKey('__ALL__');
                        setIsResultsOpen(true);
                      }}
                      className={`text-xs font-bold underline underline-offset-2 cursor-pointer transition-colors ${
                        selectedWardKey === '__ALL__'
                          ? 'text-[#025C47] dark:text-[#F5C451]'
                          : 'text-[#0000EE] dark:text-sky-300 hover:text-[#990000] dark:hover:text-[#F5C451]'
                      }`}
                    >
                      {lang === 'sw'
                        ? 'Kata Zote (Sehemu Tofauti)'
                        : 'All Wards (Separate Sections)'}
                    </button>
                  )}
                </div>

                <div className="bg-[#FFFDE8] p-1 border border-[#94a3b8]">
                  <div
                    className={`grid ${
                      wardResults.length <= 1
                        ? 'grid-cols-1'
                        : wardResults.length === 2
                          ? 'grid-cols-1 sm:grid-cols-2'
                          : 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
                    } gap-[2px] border-2 border-[#000080] bg-white p-[2px]`}
                  >
                    {wardResults.map((w, idx) => {
                      const colColors = [
                        { cell: 'bg-[#ADD8E6]', hover: 'hover:bg-[#93CBE0]' },
                        { cell: 'bg-[#FFB6C1]', hover: 'hover:bg-[#FF9FAD]' },
                        { cell: 'bg-[#90EE90]', hover: 'hover:bg-[#75E475]' },
                      ];
                      const palette = colColors[idx % 3];
                      const isSelected =
                        selectedWardKey === w.wardKey ||
                        (wardResults.length === 1 && selectedWardKey === '__ALL__');
                      return (
                        <button
                          key={w.wardKey}
                          type="button"
                          onClick={() => {
                            setSelectedWardKey(w.wardKey);
                            setIsResultsOpen(true);
                          }}
                          className={`w-full border px-2.5 py-2 text-left text-xs sm:text-[13px] uppercase tracking-wide underline underline-offset-2 transition-colors cursor-pointer leading-snug ${palette.cell} ${palette.hover} ${
                            isSelected
                              ? 'border-2 border-[#000080] ring-1 ring-inset ring-[#000080] font-extrabold text-[#000080]'
                              : 'border-[#0000CC] font-semibold text-[#0000EE] hover:text-[#990000]'
                          }`}
                        >
                          {w.wardName}{' '}
                          <span className="no-underline inline-block text-[11px] font-mono text-[#000080]">
                            ({w.totalSchoolsInWard})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#0C2B23] dark:text-emerald-100">
                <MapPin className="h-4 w-4 text-[#025C47] dark:text-emerald-300 shrink-0" />
                <span>
                  {wardResults[0].isUnassigned
                    ? lang === 'sw'
                      ? 'Shule yako haijapangiwa kata bado — unaona shule yako pekee.'
                      : 'Your school does not have an assigned ward yet — showing your school only.'
                    : lang === 'sw'
                      ? `Kata Husika: Kata ya ${wardResults[0].wardName} (Shule ${wardResults[0].totalSchoolsInWard}) — Unaona matokeo ya kata yako pekee.`
                      : `Assigned Ward: ${wardResults[0].wardName} Ward (${wardResults[0].totalSchoolsInWard} schools) — Showing your ward only.`}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#DCE4DF] dark:border-teal-500/15">
          <div className="inline-flex flex-wrap rounded-xl border border-[#DCE4DF] dark:border-teal-500/25 bg-[#F1F5F2] dark:bg-[#071B17] p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('all')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-[#025C47] text-white shadow-xs'
                  : 'text-[#3B524A] dark:text-emerald-200/80 hover:text-[#0C2B23] dark:hover:text-white'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>{lang === 'sw' ? 'Matokeo Yote ya Kata' : 'All Ward Results'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('schools')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'schools'
                  ? 'bg-[#025C47] text-white shadow-xs'
                  : 'text-[#3B524A] dark:text-emerald-200/80 hover:text-[#0C2B23] dark:hover:text-white'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>{lang === 'sw' ? 'Msimamo wa Shule' : 'School Ranking'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('evaluation')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'evaluation'
                  ? 'bg-[#025C47] text-white shadow-xs'
                  : 'text-[#3B524A] dark:text-emerald-200/80 hover:text-[#0C2B23] dark:hover:text-white'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>
                {lang === 'sw' ? 'Tathmini ya Matokeo ya Kata' : 'Ward Evaluation'}
              </span>
            </button>
          </div>
        </div>
      </div>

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

      {/* Separated Per-Ward Sections */}
      {visibleWards.length === 0 ? (
        <div className="robema-card p-8 text-center text-sm text-[#475F56] dark:text-slate-300">
          {t.results.emptyMsg}
        </div>
      ) : (
        <>
          {!isResultsOpen && (
            <div className="no-print robema-card py-8 px-4 flex flex-col items-center justify-center gap-5">
              <p className="text-sm text-center text-[#475F56] dark:text-emerald-100/80 max-w-md">
                {lang === 'sw'
                  ? 'Matokeo ya kata yamefichwa kwa sasa. Bofya kitufe hapa chini kufungua au kuchapisha.'
                  : 'Ward results are currently hidden. Click below to open or print.'}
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

          <div className={isResultsOpen ? 'space-y-8' : 'hidden print:block space-y-8'}>
            {visibleWards.map((ward, idx) => (
              <WardSectionPanel
                key={ward.wardKey}
                lang={lang}
                ward={ward}
                activeTab={activeTab}
                colorMode={colorMode}
                onChangeColorMode={handleChangeColorMode}
                onPdfGenerated={(file) => setReadyPdf(file)}
                onNotify={onNotify}
                isSubsequentSection={idx > 0}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
};
