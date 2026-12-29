import { Lang, TRANSLATIONS } from '../i18n/translations';
import {
  EXAM_TYPES,
  ExamType,
  Gender,
  GradeLetter,
  GradeThresholds,
  SchoolClass,
  SchoolState,
  SchoolSummary,
  Student,
  SubjectItem,
} from '../types/school';
import {
  DEFAULT_THRESHOLDS_100,
  DEFAULT_THRESHOLDS_50,
  getActiveSubjectsForClass,
  getGrade,
  makeShortName,
} from './grading';
import { formatCouncilHeader } from './text';

export const WARD_PASS_GRADES: GradeLetter[] = ['A', 'B', 'C'];
export const UNASSIGNED_WARD_KEY = '__UNASSIGNED__';

export interface WardSchoolDataset {
  school: SchoolSummary;
  state: SchoolState;
}

export interface NormalizedWardInfo {
  wardKey: string;
  wardName: string;
  wardHeaderLabel: string;
  isUnassigned: boolean;
}

export interface WardDatasetGroup extends NormalizedWardInfo {
  datasets: WardSchoolDataset[];
}

export interface WardOfficialHeaderLines {
  councilLine: string;
  titleLine: string;
  classYearLine: string;
  examPeriodLine: string;
}

export interface WardSubjectColumn {
  key: string;
  name: string;
  shortName: string;
}

export interface WardStudentRow {
  schoolId: string;
  schoolName: string;
  student: Student;
  /** Keyed by canonical subject key; null means ABS (absent) */
  scores: Record<string, number | null>;
  satCount: number;
  total: number | null;
  avg: number | null;
  grade: GradeLetter | 'ABS';
  passed: boolean;
  schoolRank: number | null;
  wardRank: number | null;
}

export interface WardGenderRow {
  key: Gender | 'TOTAL';
  registered: number;
  sat: number;
  absent: number;
  passed: number;
  failed: number;
  passPct: number | null;
  failPct: number | null;
  avg: number | null;
}

export interface WardSubjectStat {
  subject: WardSubjectColumn;
  satCount: number;
  absentCount: number;
  counts: Record<GradeLetter, number>;
  avg: number | null;
  grade: GradeLetter | '';
  passCount: number;
  passRate: number | null;
  rank: number | null;
}

export interface WardAchiever {
  schoolId: string;
  schoolName: string;
  student: Student;
  total: number;
  avg: number;
  grade: GradeLetter;
  schoolRank: number | null;
  wardRank: number | null;
}

export interface WardSchoolRankingRow {
  schoolId: string;
  schoolName: string;
  council: string;
  region: string;
  rank: number | null;
  registered: number;
  sat: number;
  absent: number;
  subjectAverages: Record<string, number | null>;
  gradeCounts: Record<GradeLetter, number>;
  overallAvg: number | null;
  overallGrade: GradeLetter | '';
  passedCount: number;
  passPct: number | null;
}

export interface WardSchoolAnalysisResult {
  school: SchoolSummary;
  state: SchoolState;
  className: SchoolClass;
  examType: ExamType;
  resolvedYear: number;
  resolvedKipindi: string;
  maxMark: 50 | 100;
  thresholds: GradeThresholds;
  subjects: WardSubjectColumn[];
  students: WardStudentRow[];
  genderBreakdown: WardGenderRow[];
  subjectBreakdown: WardSubjectStat[];
  bestOverall: WardAchiever | null;
  bestBoy: WardAchiever | null;
  bestGirl: WardAchiever | null;
  overallAvg: number | null;
  overallGrade: GradeLetter | '';
}

export interface WardOverallAnalysisResult {
  wardKey: string;
  wardName: string;
  wardHeaderLabel: string;
  isUnassigned: boolean;
  totalSchoolsInWard: number;
  className: SchoolClass;
  examType: ExamType;
  resolvedYear: number;
  resolvedKipindi: string;
  maxMark: 50 | 100;
  thresholds: GradeThresholds;
  councilName: string;
  regionName: string;
  subjects: WardSubjectColumn[];
  masterStudents: WardStudentRow[];
  schoolRankings: WardSchoolRankingRow[];
  wardGenderBreakdown: WardGenderRow[];
  wardSubjectPerformance: WardSubjectStat[];
  bestOverall: WardAchiever | null;
  bestBoy: WardAchiever | null;
  bestGirl: WardAchiever | null;
  top10: WardAchiever[];
  participatingSchoolsCount: number;
  totalRegistered: number;
  totalSat: number;
  totalAbsent: number;
  wardAvg: number | null;
  wardPassPct: number | null;
}

function toTitleCaseWard(raw: string): string {
  return raw
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

/**
 * Normalize ward names regardless of uppercase/lowercase or leading "Kata ya" / "Ward of" prefixes.
 */
export function normalizeWardName(
  raw: string | undefined | null,
  lang: Lang = 'sw'
): NormalizedWardInfo {
  let cleaned = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');

  const prefixRegex = /^(?:kata\s+ya|kata|ward\s+of|ward)\b[\s:.\-]*/i;
  while (prefixRegex.test(cleaned)) {
    cleaned = cleaned.replace(prefixRegex, '').trim();
  }

  cleaned = cleaned.replace(/^[\s,.;:\-]+|[\s,.;:\-]+$/g, '').replace(/\s+/g, ' ');

  if (!cleaned) {
    return {
      wardKey: UNASSIGNED_WARD_KEY,
      wardName: lang === 'sw' ? 'Kata Haijawekwa' : 'Unassigned Ward',
      wardHeaderLabel: lang === 'sw' ? 'KATA HAIJAWEKWA' : 'UNASSIGNED WARD',
      isUnassigned: true,
    };
  }

  const wardKey = cleaned.toUpperCase();
  const wardName = toTitleCaseWard(cleaned);
  return {
    wardKey,
    wardName,
    wardHeaderLabel: lang === 'sw' ? `KATA YA ${wardKey}` : `WARD OF ${wardKey}`,
    isUnassigned: false,
  };
}

export function extractSchoolWard(ds: WardSchoolDataset): string {
  return String(ds.school.ward || ds.state.set?.kata || '').trim();
}

/**
 * Formats a school name specifically for filter/switcher dropdowns so it does not
 * start with "SHULE ..." or carry verbose level descriptors (e.g.,
 * "SHULE YA MSINGI KINOLE" -> "KINOLE", "SHULE YA MSINI AMINI" -> "AMINI").
 */
export function formatSchoolFilterLabel(rawName: unknown): string {
  const original = String(rawName || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!original) return '';

  let cleaned = original;
  // Strip leading "SHULE ..." prefixes (including common typos like MSINI/MSING)
  const leadingSchoolPrefix =
    /^(?:shule\b[\s:.\-\/]*(?:(?:ya|wa|za|na|&)\b[\s:.\-\/]*)*(?:(?:msingi|msini|msing|awali|chekechea|sekondari|upili|primary|secondary|nursery|pre[\s-]*primary)\b[\s:.\-\/]*(?:(?:ya|wa|za|na|&)\b[\s:.\-\/]*)*)*)/i;

  if (/^shule\b/i.test(cleaned)) {
    cleaned = cleaned.replace(leadingSchoolPrefix, '').trim();
  }

  // Strip trailing school descriptors if anything meaningful precedes them
  const trailingDescriptors = [
    /\s+shule(?:\s+(?:ya|wa))?(?:\s+(?:msingi|msini|msing|awali|chekechea|sekondari|upili))?$/i,
    /\s+(?:pre[\s-]*primary|primary|secondary|nursery|high)\s+school$/i,
    /\s+school$/i,
  ];
  for (const rx of trailingDescriptors) {
    const candidate = cleaned.replace(rx, '').trim();
    if (candidate) {
      cleaned = candidate;
    }
  }

  cleaned = cleaned.replace(/^[\s,.;:\-\/]+|[\s,.;:\-\/]+$/g, '').replace(/\s+/g, ' ');
  return cleaned || original;
}

export function formatCandidateNo(row: Pick<WardStudentRow, 'student'>): string {
  const reg = typeof row.student.regNo === 'string' ? row.student.regNo.trim().toUpperCase() : '';
  if (reg) return reg;
  return `PS-${String(row.student.id).padStart(3, '0')}`;
}

export function groupDatasetsByWard(
  datasets: WardSchoolDataset[],
  lang: Lang = 'sw'
): WardDatasetGroup[] {
  const groupsMap = new Map<string, WardDatasetGroup>();

  for (const ds of datasets) {
    const info = normalizeWardName(extractSchoolWard(ds), lang);
    let group = groupsMap.get(info.wardKey);
    if (!group) {
      group = {
        ...info,
        datasets: [],
      };
      groupsMap.set(info.wardKey, group);
    }
    group.datasets.push(ds);
  }

  const groups = Array.from(groupsMap.values());
  groups.forEach((g) => {
    g.datasets.sort((a, b) =>
      (a.state.set?.shule || a.school.name || '').localeCompare(
        b.state.set?.shule || b.school.name || '',
        'sw'
      )
    );
  });

  return groups.sort((a, b) => {
    if (a.isUnassigned !== b.isUnassigned) return a.isUnassigned ? 1 : -1;
    return a.wardName.localeCompare(b.wardName, 'sw');
  });
}

const WARD_HEADER_STORAGE_PREFIX = 'robema_ward_header_override_v1::';

export function makeWardHeaderStorageKey(
  wardKey: string,
  className: string,
  examType: string,
  resolvedYear: number,
  resolvedKipindi: string
): string {
  const normKipindi = (resolvedKipindi || '').trim().toUpperCase();
  return `${WARD_HEADER_STORAGE_PREFIX}${wardKey}::${className}::${examType}::${resolvedYear}::${normKipindi}`;
}

export function loadWardHeaderOverride(
  storageKey: string
): Partial<WardOfficialHeaderLines> | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<WardOfficialHeaderLines>;
    if (!parsed || typeof parsed !== 'object') return null;
    const out: Partial<WardOfficialHeaderLines> = {};
    if (typeof parsed.councilLine === 'string' && parsed.councilLine.trim()) {
      out.councilLine = parsed.councilLine.trim();
    }
    if (typeof parsed.titleLine === 'string' && parsed.titleLine.trim()) {
      out.titleLine = parsed.titleLine.trim();
    }
    if (typeof parsed.classYearLine === 'string' && parsed.classYearLine.trim()) {
      out.classYearLine = parsed.classYearLine.trim();
    }
    if (typeof parsed.examPeriodLine === 'string' && parsed.examPeriodLine.trim()) {
      out.examPeriodLine = parsed.examPeriodLine.trim();
    }
    return Object.keys(out).length > 0 ? out : null;
  } catch {
    return null;
  }
}

export function saveWardHeaderOverride(
  storageKey: string,
  override: Partial<WardOfficialHeaderLines>
): void {
  if (typeof window === 'undefined') return;
  try {
    const cleaned: Partial<WardOfficialHeaderLines> = {};
    if (typeof override.councilLine === 'string' && override.councilLine.trim()) {
      cleaned.councilLine = override.councilLine.trim();
    }
    if (typeof override.titleLine === 'string' && override.titleLine.trim()) {
      cleaned.titleLine = override.titleLine.trim();
    }
    if (typeof override.classYearLine === 'string' && override.classYearLine.trim()) {
      cleaned.classYearLine = override.classYearLine.trim();
    }
    if (typeof override.examPeriodLine === 'string' && override.examPeriodLine.trim()) {
      cleaned.examPeriodLine = override.examPeriodLine.trim();
    }
    if (Object.keys(cleaned).length === 0) {
      window.localStorage.removeItem(storageKey);
    } else {
      window.localStorage.setItem(storageKey, JSON.stringify(cleaned));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function clearWardHeaderOverride(storageKey: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(storageKey);
  } catch {
    // ignore
  }
}

export function buildWardOfficialHeader(
  ward: WardOverallAnalysisResult,
  lang: Lang = 'sw',
  reportTitleOverride?: string,
  headerOverride?: Partial<WardOfficialHeaderLines> | null
): WardOfficialHeaderLines {
  const t = TRANSLATIONS[lang];
  const councilRaw = (ward.councilName || '').trim();
  const council = councilRaw ? formatCouncilHeader(councilRaw, '', '', undefined, lang) : '';
  const regionRaw = (ward.regionName || '').trim().toUpperCase();
  const regionFormatted = regionRaw
    ? lang === 'sw'
      ? /^MKOA\b/i.test(regionRaw)
        ? regionRaw
        : `MKOA WA ${regionRaw.replace(/\s+REGION$/i, '').trim()}`
      : /\bREGION$/i.test(regionRaw)
        ? regionRaw
        : `${regionRaw.replace(/^MKOA\s+(?:WA\s+)?/i, '').trim()} REGION`
    : '';

  const councilParts = [council, regionFormatted].filter(Boolean);
  const councilLine =
    councilParts.length > 0
      ? councilParts.join(' · ')
      : lang === 'sw'
        ? 'OFISI YA ELIMU KATA'
        : 'WARD EDUCATION OFFICE';

  const baseTitle = (
    reportTitleOverride || (lang === 'sw' ? 'MATOKEO YA KATA' : 'WARD RESULTS')
  )
    .trim()
    .toUpperCase();
  const wardPhrase = ward.isUnassigned
    ? lang === 'sw'
      ? 'KATA HAIJAWEKWA'
      : 'UNASSIGNED WARD'
    : lang === 'sw'
      ? `KATA YA ${ward.wardKey}`
      : `${ward.wardKey} WARD`;

  const titleLine = `${baseTitle}, ${wardPhrase}`;

  const classLabel =
    ward.className === 'Awali'
      ? lang === 'sw'
        ? 'DARASA LA AWALI'
        : 'PRE-PRIMARY'
      : lang === 'sw'
        ? `DARASA LA ${ward.className}`
        : `STANDARD ${ward.className}`;

  const classYearLine =
    lang === 'sw'
      ? `KWA WANAFUNZI WA ${classLabel} - ${ward.resolvedYear}`
      : `FOR ${classLabel} PUPILS - ${ward.resolvedYear}`;

  const examName = (t.exams[ward.examType] || EXAM_TYPES[ward.examType] || '').toUpperCase();
  const periodClean = (ward.resolvedKipindi || '').trim();
  const examPeriodLine = periodClean
    ? lang === 'sw'
      ? `${examName} · MWEZI / KIPINDI: ${periodClean.toUpperCase()}`
      : `${examName} · MONTH / PERIOD: ${periodClean.toUpperCase()}`
    : examName;

  const customCouncil = headerOverride?.councilLine?.trim();
  const customTitle = headerOverride?.titleLine?.trim();
  const customClassYear = headerOverride?.classYearLine?.trim();
  const customExamPeriod = headerOverride?.examPeriodLine?.trim();

  return {
    councilLine: customCouncil || councilLine,
    titleLine: customTitle && !reportTitleOverride ? customTitle : customTitle && reportTitleOverride ? titleLine : titleLine,
    classYearLine: customClassYear || classYearLine,
    examPeriodLine: customExamPeriod || examPeriodLine,
  };
}

export function canonicalSubjectKey(name: string): string {
  return String(name || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
}

/**
 * Parse a raw mark cell while strictly distinguishing numeric 0 from absent (ABS / null / undefined).
 * Returns null for absent entries so ABS is excluded from subject & school averages.
 */
export function parseValidScore(raw: unknown): number | null {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return null;
    return raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed || /^abs/i.test(trimmed) || trimmed === '-' || trimmed === '—') {
      return null;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) return null;
    return parsed;
  }
  return null;
}

function computeCompetitionRanks<T>(items: T[], getVal: (item: T) => number): number[] {
  return items.map((item) => {
    const score = getVal(item);
    let higher = 0;
    for (const other of items) {
      if (getVal(other) > score + 1e-9) {
        higher++;
      }
    }
    return 1 + higher;
  });
}

function getExamKeyCount(studentMap: Record<number, Record<string, unknown>> | undefined): number {
  if (!studentMap || typeof studentMap !== 'object') return 0;
  let count = 0;
  for (const subjScores of Object.values(studentMap)) {
    if (!subjScores || typeof subjScores !== 'object') continue;
    for (const val of Object.values(subjScores)) {
      if (parseValidScore(val) !== null) {
        count++;
      }
    }
  }
  return count;
}

export function collectAvailableWardPeriods(
  datasets: WardSchoolDataset[],
  className: SchoolClass,
  examType: ExamType
): { years: number[]; periods: string[] } {
  const yearsSet = new Set<number>();
  const periodsSet = new Set<string>();

  for (const ds of datasets) {
    if (ds.state.set?.mwaka) yearsSet.add(Number(ds.state.set.mwaka));
    for (const [key, studentMap] of Object.entries(ds.state.marks || {})) {
      const parts = key.split('|');
      if (parts.length !== 4) continue;
      const [mwakaStr, ex, kipindi, cls] = parts;
      if (ex !== examType || cls !== className) continue;
      if (getExamKeyCount(studentMap as Record<number, Record<string, unknown>>) === 0) continue;
      const yr = Number(mwakaStr);
      if (Number.isFinite(yr) && yr > 2000) yearsSet.add(yr);
      periodsSet.add(kipindi.trim());
    }
  }

  const years = Array.from(yearsSet).sort((a, b) => b - a);
  if (years.length === 0) years.push(new Date().getFullYear());
  const periods = Array.from(periodsSet).sort((a, b) => a.localeCompare(b, 'sw'));
  return { years, periods };
}

export interface SchoolSavedExamSummary {
  key: string;
  year: number;
  examType: ExamType;
  kipindi: string;
  className: SchoolClass;
  markCount: number;
}

export function listSchoolSavedExams(state: SchoolState): SchoolSavedExamSummary[] {
  const out: SchoolSavedExamSummary[] = [];
  for (const [key, studentMap] of Object.entries(state.marks || {})) {
    const parts = key.split('|');
    if (parts.length !== 4) continue;
    const [mwakaStr, ex, kipindi, cls] = parts;
    const typedMap = studentMap as Record<number, Record<string, unknown>>;
    const markCount = getExamKeyCount(typedMap);
    if (markCount === 0) continue;
    const yr = Number(mwakaStr) || state.set.mwaka;
    out.push({
      key,
      year: yr,
      examType: ex as ExamType,
      kipindi: kipindi.trim(),
      className: cls as SchoolClass,
      markCount,
    });
  }
  return out.sort((a, b) => b.year - a.year || b.markCount - a.markCount);
}

export function resolveSchoolExamEntry(
  state: SchoolState,
  className: SchoolClass,
  examType: ExamType,
  yearFilter: number,
  periodFilter: string
): {
  examMarks: Record<number, Record<string, unknown>>;
  resolvedYear: number;
  resolvedKipindi: string;
} {
  const marksObj = state.marks || {};
  const candidates: {
    key: string;
    year: number;
    kipindi: string;
    count: number;
    studentMap: Record<number, Record<string, unknown>>;
  }[] = [];

  for (const [key, studentMap] of Object.entries(marksObj)) {
    const parts = key.split('|');
    if (parts.length !== 4) continue;
    const [mwakaStr, ex, kipindi, cls] = parts;
    if (ex !== examType || cls !== className) continue;
    const yr = Number(mwakaStr) || state.set.mwaka;
    if (yearFilter > 0 && yr !== yearFilter) continue;
    const typedMap = studentMap as Record<number, Record<string, unknown>>;
    const count = getExamKeyCount(typedMap);
    if (count > 0) {
      candidates.push({
        key,
        year: yr,
        kipindi: kipindi.trim(),
        count,
        studentMap: typedMap,
      });
    }
  }

  if (candidates.length === 0) {
    return {
      examMarks: {},
      resolvedYear: yearFilter > 0 ? yearFilter : state.set.mwaka,
      resolvedKipindi: periodFilter === '__LATEST__' ? '' : periodFilter,
    };
  }

  if (periodFilter !== '__LATEST__') {
    const cleanTarget = periodFilter.trim().toLowerCase();
    const matched = candidates.filter((c) => c.kipindi.toLowerCase() === cleanTarget);
    if (matched.length > 0) {
      matched.sort((a, b) => b.year - a.year || b.count - a.count);
      return {
        examMarks: matched[0].studentMap,
        resolvedYear: matched[0].year,
        resolvedKipindi: matched[0].kipindi,
      };
    }
    return {
      examMarks: {},
      resolvedYear: yearFilter > 0 ? yearFilter : state.set.mwaka,
      resolvedKipindi: periodFilter,
    };
  }

  // Automatic latest/richest exam entry for this class & exam type
  candidates.sort((a, b) => b.year - a.year || b.count - a.count || b.kipindi.localeCompare(a.kipindi, 'sw'));
  return {
    examMarks: candidates[0].studentMap,
    resolvedYear: candidates[0].year,
    resolvedKipindi: candidates[0].kipindi,
  };
}

function buildSubjectColumnsForSchool(subjects: SubjectItem[], className: SchoolClass): {
  columns: WardSubjectColumn[];
  idToCanonical: Map<string, string>;
} {
  const active = getActiveSubjectsForClass(subjects, className);
  const columns: WardSubjectColumn[] = [];
  const seen = new Set<string>();
  const idToCanonical = new Map<string, string>();

  for (const subj of active) {
    const canon = canonicalSubjectKey(subj.name);
    if (!canon) continue;
    idToCanonical.set(subj.id, canon);
    if (!seen.has(canon)) {
      seen.add(canon);
      columns.push({
        key: canon,
        name: canon,
        shortName: (subj.shortName || makeShortName(canon)).trim().toUpperCase(),
      });
    }
  }

  return { columns, idToCanonical };
}

function buildGenderRows(rows: WardStudentRow[]): WardGenderRow[] {
  const makeRow = (key: Gender | 'TOTAL', subset: WardStudentRow[]): WardGenderRow => {
    const registered = subset.length;
    const satRows = subset.filter((r) => r.satCount > 0 && r.avg !== null);
    const sat = satRows.length;
    const absent = registered - sat;
    const passed = satRows.filter((r) => r.passed).length;
    const failed = sat - passed;
    const avg = sat > 0 ? satRows.reduce((sum, r) => sum + (r.avg ?? 0), 0) / sat : null;

    return {
      key,
      registered,
      sat,
      absent,
      passed,
      failed,
      passPct: sat > 0 ? (passed / sat) * 100 : null,
      failPct: sat > 0 ? (failed / sat) * 100 : null,
      avg,
    };
  };

  return [
    makeRow('M', rows.filter((r) => r.student.x === 'M')),
    makeRow('K', rows.filter((r) => r.student.x === 'K')),
    makeRow('TOTAL', rows),
  ];
}

function buildSubjectStats(
  columns: WardSubjectColumn[],
  rows: WardStudentRow[],
  thresholds: GradeThresholds
): WardSubjectStat[] {
  const totalRegistered = rows.length;
  const rawStats = columns.map((subject) => {
    const counts: Record<GradeLetter, number> = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };
    let sum = 0;
    let satCount = 0;
    let passCount = 0;

    for (const row of rows) {
      const val = row.scores[subject.key];
      if (val === null || val === undefined) continue; // ABS excluded from averages & counts
      satCount++;
      sum += val;
      const g = getGrade(val, thresholds);
      if (g) {
        counts[g]++;
        if (WARD_PASS_GRADES.includes(g)) passCount++;
      }
    }

    const avg = satCount > 0 ? sum / satCount : null;
    const grade = avg !== null ? getGrade(avg, thresholds) : '';
    const passRate = satCount > 0 ? (passCount / satCount) * 100 : null;

    return {
      subject,
      satCount,
      absentCount: Math.max(0, totalRegistered - satCount),
      counts,
      avg,
      grade,
      passCount,
      passRate,
      rank: null as number | null,
    };
  });

  const rankedItems = rawStats.filter((s) => s.avg !== null && s.satCount > 0);
  const ranks = computeCompetitionRanks(rankedItems, (s) => s.avg ?? 0);
  rankedItems.forEach((item, idx) => {
    item.rank = ranks[idx];
  });

  return rawStats;
}

function toAchiever(row: WardStudentRow | undefined): WardAchiever | null {
  if (!row || row.avg === null || row.total === null || row.grade === 'ABS') return null;
  return {
    schoolId: row.schoolId,
    schoolName: row.schoolName,
    student: row.student,
    total: row.total,
    avg: row.avg,
    grade: row.grade,
    schoolRank: row.schoolRank,
    wardRank: row.wardRank,
  };
}

function sortAndRankStudents(rows: WardStudentRow[], mode: 'school' | 'ward'): WardStudentRow[] {
  const satRows = rows.filter((r) => r.satCount > 0 && r.avg !== null);
  const ranks = computeCompetitionRanks(satRows, (r) => r.avg ?? 0);
  satRows.forEach((r, idx) => {
    if (mode === 'school') {
      r.schoolRank = ranks[idx];
    } else {
      r.wardRank = ranks[idx];
    }
  });

  return [...rows].sort((a, b) => {
    const aAbs = a.satCount === 0 ? 1 : 0;
    const bAbs = b.satCount === 0 ? 1 : 0;
    if (aAbs !== bAbs) return aAbs - bAbs;
    if (aAbs === 0 && bAbs === 0) {
      const avgDiff = (b.avg ?? 0) - (a.avg ?? 0);
      if (Math.abs(avgDiff) > 1e-9) return avgDiff;
      const totDiff = (b.total ?? 0) - (a.total ?? 0);
      if (Math.abs(totDiff) > 1e-9) return totDiff;
    }
    return a.student.n.localeCompare(b.student.n, 'sw');
  });
}

export function computeWardSchoolAnalysis(
  dataset: WardSchoolDataset,
  className: SchoolClass,
  examType: ExamType,
  yearFilter = 0,
  periodFilter = '__LATEST__'
): WardSchoolAnalysisResult {
  const { school, state } = dataset;
  const maxMark: 50 | 100 = state.set?.maxMark === 100 ? 100 : 50;
  const thresholds: GradeThresholds =
    state.set?.thresholds || (maxMark === 100 ? DEFAULT_THRESHOLDS_100 : DEFAULT_THRESHOLDS_50);
  const { columns, idToCanonical } = buildSubjectColumnsForSchool(state.subj || [], className);
  const { examMarks, resolvedYear, resolvedKipindi } = resolveSchoolExamEntry(
    state,
    className,
    examType,
    yearFilter,
    periodFilter
  );

  const classStudents = (state.stu || []).filter((s) => s.c === className);
  const rows: WardStudentRow[] = classStudents.map((stu) => {
    const rawStuMarks = examMarks[stu.id] || {};
    const scores: Record<string, number | null> = {};
    let total = 0;
    let satCount = 0;

    for (const col of columns) {
      scores[col.key] = null;
    }

    for (const [subjId, rawVal] of Object.entries(rawStuMarks)) {
      const canon = idToCanonical.get(subjId);
      if (!canon) continue;
      const parsed = parseValidScore(rawVal);
      if (parsed !== null && parsed >= 0 && parsed <= maxMark) {
        scores[canon] = parsed;
        total += parsed;
        satCount++;
      }
    }

    const avg = satCount > 0 ? total / satCount : null;
    const grade: GradeLetter | 'ABS' =
      avg !== null ? (getGrade(avg, thresholds) as GradeLetter) : 'ABS';
    const passed = grade !== 'ABS' && WARD_PASS_GRADES.includes(grade);

    return {
      schoolId: school.id,
      schoolName: state.set?.shule || school.name,
      student: stu,
      scores,
      satCount,
      total: satCount > 0 ? Math.round(total * 10) / 10 : null,
      avg,
      grade,
      passed,
      schoolRank: null,
      wardRank: null,
    };
  });

  const sortedStudents = sortAndRankStudents(rows, 'school');
  const genderBreakdown = buildGenderRows(sortedStudents);
  const subjectBreakdown = buildSubjectStats(columns, sortedStudents, thresholds);
  const totalRow = genderBreakdown.find((g) => g.key === 'TOTAL');
  const satStudents = sortedStudents.filter((r) => r.satCount > 0 && r.avg !== null);

  return {
    school,
    state,
    className,
    examType,
    resolvedYear,
    resolvedKipindi,
    maxMark,
    thresholds,
    subjects: columns,
    students: sortedStudents,
    genderBreakdown,
    subjectBreakdown,
    bestOverall: toAchiever(satStudents[0]),
    bestBoy: toAchiever(satStudents.find((r) => r.student.x === 'M')),
    bestGirl: toAchiever(satStudents.find((r) => r.student.x === 'K')),
    overallAvg: totalRow?.avg ?? null,
    overallGrade:
      totalRow?.avg !== null && totalRow?.avg !== undefined
        ? getGrade(totalRow.avg, thresholds)
        : '',
  };
}

export function computeWardOverallAnalysis(
  datasets: WardSchoolDataset[],
  className: SchoolClass,
  examType: ExamType,
  yearFilter = 0,
  periodFilter = '__LATEST__',
  wardMeta?: NormalizedWardInfo,
  lang: Lang = 'sw'
): WardOverallAnalysisResult {
  const firstNamedWard = datasets
    .map((ds) => extractSchoolWard(ds))
    .find((w) => w.length > 0);
  const resolvedWardMeta = wardMeta || normalizeWardName(firstNamedWard || '', lang);

  // Determine dominant scale/thresholds across schools in the ward
  let count100 = 0;
  let count50 = 0;
  let firstThresholds50: GradeThresholds | null = null;
  let firstThresholds100: GradeThresholds | null = null;
  let councilName = '';
  let regionName = '';

  const schoolAnalyses = datasets.map((ds) => {
    const analysis = computeWardSchoolAnalysis(ds, className, examType, yearFilter, periodFilter);
    if (!councilName && (ds.state.set?.hal || ds.school.council)) {
      councilName = ds.state.set?.hal || ds.school.council;
    }
    if (!regionName && (ds.state.set?.mkoa || ds.school.region)) {
      regionName = ds.state.set?.mkoa || ds.school.region;
    }
    if (analysis.maxMark === 100) {
      count100++;
      if (!firstThresholds100) firstThresholds100 = analysis.thresholds;
    } else {
      count50++;
      if (!firstThresholds50) firstThresholds50 = analysis.thresholds;
    }
    return analysis;
  });

  const maxMark: 50 | 100 = count100 > count50 ? 100 : 50;
  const wardThresholds: GradeThresholds =
    maxMark === 100
      ? firstThresholds100 || DEFAULT_THRESHOLDS_100
      : firstThresholds50 || DEFAULT_THRESHOLDS_50;

  // Build unified canonical subject list across all schools in this ward for this class
  const columnMap = new Map<string, WardSubjectColumn>();
  for (const sa of schoolAnalyses) {
    for (const col of sa.subjects) {
      if (!columnMap.has(col.key)) {
        columnMap.set(col.key, col);
      }
    }
  }
  const wardColumns = Array.from(columnMap.values());

  // Re-evaluate all student rows under unified wardColumns & wardThresholds while preserving schoolRank
  const combinedRows: WardStudentRow[] = [];
  for (const sa of schoolAnalyses) {
    for (const row of sa.students) {
      const normalizedScores: Record<string, number | null> = {};
      for (const col of wardColumns) {
        normalizedScores[col.key] = row.scores[col.key] ?? null;
      }
      const grade: GradeLetter | 'ABS' =
        row.avg !== null ? (getGrade(row.avg, wardThresholds) as GradeLetter) : 'ABS';
      const passed = grade !== 'ABS' && WARD_PASS_GRADES.includes(grade);
      combinedRows.push({
        ...row,
        scores: normalizedScores,
        grade,
        passed,
      });
    }
  }

  const masterStudents = sortAndRankStudents(combinedRows, 'ward');

  // Comparative school rankings (1st to last by Overall School Average within this ward, excluding ABS)
  const rawSchoolRankings: WardSchoolRankingRow[] = schoolAnalyses.map((sa) => {
    const schoolStudents = masterStudents.filter((r) => r.schoolId === sa.school.id);
    const satRows = schoolStudents.filter((r) => r.satCount > 0 && r.avg !== null);
    const registered = schoolStudents.length;
    const sat = satRows.length;
    const absent = registered - sat;
    const gradeCounts: Record<GradeLetter, number> = { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };
    let passedCount = 0;

    for (const r of satRows) {
      if (r.grade !== 'ABS') {
        gradeCounts[r.grade]++;
        if (WARD_PASS_GRADES.includes(r.grade)) passedCount++;
      }
    }

    const subjectAverages: Record<string, number | null> = {};
    for (const col of wardColumns) {
      let sum = 0;
      let count = 0;
      for (const r of schoolStudents) {
        const v = r.scores[col.key];
        if (v !== null && v !== undefined) {
          sum += v;
          count++;
        }
      }
      subjectAverages[col.key] = count > 0 ? sum / count : null;
    }

    const overallAvg = sat > 0 ? satRows.reduce((acc, r) => acc + (r.avg ?? 0), 0) / sat : null;

    return {
      schoolId: sa.school.id,
      schoolName: sa.state.set?.shule || sa.school.name,
      council: sa.state.set?.hal || sa.school.council,
      region: sa.state.set?.mkoa || sa.school.region,
      rank: null,
      registered,
      sat,
      absent,
      subjectAverages,
      gradeCounts,
      overallAvg,
      overallGrade: overallAvg !== null ? getGrade(overallAvg, wardThresholds) : '',
      passedCount,
      passPct: sat > 0 ? (passedCount / sat) * 100 : null,
    };
  });

  const activeSchools = rawSchoolRankings.filter((s) => s.sat > 0 && s.overallAvg !== null);
  const schoolRanks = computeCompetitionRanks(activeSchools, (s) => s.overallAvg ?? 0);
  activeSchools.forEach((s, idx) => {
    s.rank = schoolRanks[idx];
  });

  const schoolRankings = [...rawSchoolRankings].sort((a, b) => {
    const aHas = a.sat > 0 ? 0 : 1;
    const bHas = b.sat > 0 ? 0 : 1;
    if (aHas !== bHas) return aHas - bHas;
    if (aHas === 0 && bHas === 0) {
      const avgDiff = (b.overallAvg ?? 0) - (a.overallAvg ?? 0);
      if (Math.abs(avgDiff) > 1e-9) return avgDiff;
      const passDiff = (b.passPct ?? 0) - (a.passPct ?? 0);
      if (Math.abs(passDiff) > 1e-9) return passDiff;
    }
    return a.schoolName.localeCompare(b.schoolName, 'sw');
  });

  const wardGenderBreakdown = buildGenderRows(masterStudents);
  const wardSubjectPerformance = buildSubjectStats(wardColumns, masterStudents, wardThresholds);
  const satMaster = masterStudents.filter((r) => r.satCount > 0 && r.avg !== null);
  const totalSummary = wardGenderBreakdown.find((g) => g.key === 'TOTAL');

  const resolvedYear =
    schoolAnalyses.find((sa) => sa.students.some((r) => r.satCount > 0))?.resolvedYear ||
    (yearFilter > 0 ? yearFilter : new Date().getFullYear());
  const resolvedKipindi =
    schoolAnalyses.find((sa) => sa.students.some((r) => r.satCount > 0))?.resolvedKipindi ||
    (periodFilter === '__LATEST__' ? '' : periodFilter);

  return {
    wardKey: resolvedWardMeta.wardKey,
    wardName: resolvedWardMeta.wardName,
    wardHeaderLabel: resolvedWardMeta.wardHeaderLabel,
    isUnassigned: resolvedWardMeta.isUnassigned,
    totalSchoolsInWard: datasets.length,
    className,
    examType,
    resolvedYear,
    resolvedKipindi,
    maxMark,
    thresholds: wardThresholds,
    councilName,
    regionName,
    subjects: wardColumns,
    masterStudents,
    schoolRankings,
    wardGenderBreakdown,
    wardSubjectPerformance,
    bestOverall: toAchiever(satMaster[0]),
    bestBoy: toAchiever(satMaster.find((r) => r.student.x === 'M')),
    bestGirl: toAchiever(satMaster.find((r) => r.student.x === 'K')),
    top10: satMaster
      .slice(0, 10)
      .map((r) => toAchiever(r))
      .filter((x): x is WardAchiever => Boolean(x)),
    participatingSchoolsCount: activeSchools.length,
    totalRegistered: totalSummary?.registered ?? 0,
    totalSat: totalSummary?.sat ?? 0,
    totalAbsent: totalSummary?.absent ?? 0,
    wardAvg: totalSummary?.avg ?? null,
    wardPassPct: totalSummary?.passPct ?? null,
  };
}

/**
 * Compute strictly separated per-ward results grouped by normalized ward name.
 */
export function computeAllWardsOverallAnalysis(
  datasets: WardSchoolDataset[],
  className: SchoolClass,
  examType: ExamType,
  yearFilter = 0,
  periodFilter = '__LATEST__',
  lang: Lang = 'sw'
): WardOverallAnalysisResult[] {
  const groups = groupDatasetsByWard(datasets, lang);
  return groups.map((group) =>
    computeWardOverallAnalysis(
      group.datasets,
      className,
      examType,
      yearFilter,
      periodFilter,
      {
        wardKey: group.wardKey,
        wardName: group.wardName,
        wardHeaderLabel: group.wardHeaderLabel,
        isUnassigned: group.isUnassigned,
      },
      lang
    )
  );
}
