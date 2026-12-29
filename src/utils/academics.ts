import {
  ComputedStudentResult,
  EXAM_TYPES,
  ExamType,
  ExamWeightingConfig,
  GradeLetter,
  SchoolClass,
  SchoolState,
  Student,
  SubjectItem,
} from '../types/school';
import {
  computeClassResults,
  getActiveSubjectsForClass,
  getGrade,
  getPassingGrades,
  listAvailableExamKeysForClass,
  makeExamKey,
} from './grading';
import type { Lang } from '../i18n/translations';

export const CONDUCT_OPTIONS = [
  { value: 'Nzuri Sana', sw: 'Nzuri Sana', en: 'Excellent' },
  { value: 'Nzuri', sw: 'Nzuri', en: 'Good' },
  { value: 'Wastani', sw: 'Wastani', en: 'Satisfactory' },
  { value: 'Inahitaji Uangalizi', sw: 'Inahitaji Uangalizi', en: 'Needs Attention' },
] as const;

export function getConductLabel(value: string | undefined, lang: Lang): string {
  if (!value) return '';
  const match = CONDUCT_OPTIONS.find((opt) => opt.value === value);
  if (!match) return value;
  return lang === 'sw' ? match.sw : match.en;
}

export function formatAttendanceText(
  days: string | undefined,
  total: string | undefined,
  lang: Lang
): string {
  const d = (days || '').trim();
  const tot = (total || '').trim();
  if (!d && !tot) return '';
  if (d && tot) return lang === 'sw' ? `${d}/${tot} siku` : `${d}/${tot} days`;
  if (d) return lang === 'sw' ? `Siku ${d}` : `${d} days`;
  return lang === 'sw' ? `—/${tot} siku` : `—/${tot} days`;
}

const MONTH_ORDER: Record<string, number> = {
  januari: 1, january: 1, jan: 1,
  februari: 2, february: 2, feb: 2,
  machi: 3, march: 3, mar: 3,
  aprili: 4, april: 4, apr: 4,
  mei: 5, may: 5,
  juni: 6, june: 6, jun: 6,
  julai: 7, july: 7, jul: 7,
  agosti: 8, august: 8, aug: 8,
  septemba: 9, september: 9, sep: 9, sept: 9,
  oktoba: 10, october: 10, oct: 10,
  novemba: 11, november: 11, nov: 11,
  desemba: 12, december: 12, dec: 12,
};

const EXAM_TYPE_ORDER: Record<string, number> = {
  wiki: 1,
  mwezi: 2,
  nusu: 3,
  m1: 4,
  mock: 5,
  m2: 6,
};

function getPeriodSortValue(kipindi: string): number {
  const clean = (kipindi || '').trim().toLowerCase();
  if (!clean) return 0;
  for (const [token, order] of Object.entries(MONTH_ORDER)) {
    if (clean.includes(token)) return order * 10;
  }
  const numMatch = clean.match(/(\d+)/);
  if (numMatch) {
    return Number(numMatch[1]);
  }
  return 0;
}

export interface ExamKeyMeta {
  key: string;
  label: string;
  exam: ExamType;
  kipindi: string;
  mwaka: number;
}

export function sortExamsChronologically(items: ExamKeyMeta[]): ExamKeyMeta[] {
  return [...items].sort((a, b) => {
    if (a.mwaka !== b.mwaka) return a.mwaka - b.mwaka;
    const pA = getPeriodSortValue(a.kipindi);
    const pB = getPeriodSortValue(b.kipindi);
    if (a.exam === b.exam && pA !== pB) return pA - pB;
    const tA = EXAM_TYPE_ORDER[a.exam] ?? 9;
    const tB = EXAM_TYPE_ORDER[b.exam] ?? 9;
    if (tA !== tB) return tA - tB;
    if (pA !== pB) return pA - pB;
    return a.kipindi.localeCompare(b.kipindi, 'sw');
  });
}

export function formatShortExamLabel(
  exam: ExamType,
  kipindi: string,
  mwaka: number,
  lang: Lang
): string {
  const cleanK = (kipindi || '').trim();
  if (cleanK) {
    return `${cleanK} ${mwaka}`;
  }
  const typeLabel =
    lang === 'sw'
      ? EXAM_TYPES[exam] || exam
      : exam === 'wiki'
        ? 'Weekly'
        : exam === 'mwezi'
          ? 'Monthly'
          : exam === 'nusu'
            ? 'Midterm'
            : exam === 'm1'
              ? 'Term 1'
              : exam === 'm2'
                ? 'Term 2'
                : 'Mock';
  return `${typeLabel} ${mwaka}`;
}

export interface StudentTrendInfo {
  prevAvg: number;
  currAvg: number;
  deltaAvg: number;
  prevRank: number | null;
  currRank: number | null;
  deltaRank: number | null; // Positive means improved rank (e.g. 5 -> 2 => +3)
  prevLabel: string;
}

export interface ClassTrendSummary {
  prevExam: ExamKeyMeta;
  prevLabel: string;
  prevClassAvg: number | null;
  currClassAvg: number | null;
  classDelta: number | null;
  prevPassRate: number | null;
  currPassRate: number | null;
  passRateDelta: number | null;
  byStudentId: Record<number, StudentTrendInfo>;
}

export function computePreviousExamTrend(
  state: SchoolState,
  className: SchoolClass,
  currentExamKey: string,
  currentGradedRows: ComputedStudentResult[],
  lang: Lang
): ClassTrendSummary | null {
  const allExams = sortExamsChronologically(listAvailableExamKeysForClass(state, className));
  if (allExams.length < 2) return null;

  const currIdx = allExams.findIndex((e) => e.key === currentExamKey);
  let prevExam: ExamKeyMeta | undefined;
  if (currIdx > 0) {
    prevExam = allExams[currIdx - 1];
  } else if (currIdx === -1) {
    // Current exam may not be in the list if unsaved; pick latest previous one
    const candidates = allExams.filter((e) => e.key !== currentExamKey);
    prevExam = candidates[candidates.length - 1];
  }
  if (!prevExam) return null;

  // Compute results for previous exam using its own year safely
  const prevState: SchoolState =
    prevExam.mwaka === state.set.mwaka
      ? state
      : { ...state, set: { ...state.set, mwaka: prevExam.mwaka } };
  const prevRows = computeClassResults(prevState, className, prevExam.exam, prevExam.kipindi).filter(
    (r) => r.n > 0
  );
  if (prevRows.length === 0) return null;

  const prevMap = new Map(prevRows.map((r) => [r.s.id, r]));
  const prevLabel = formatShortExamLabel(prevExam.exam, prevExam.kipindi, prevExam.mwaka, lang);

  const byStudentId: Record<number, StudentTrendInfo> = {};
  for (const curr of currentGradedRows) {
    const prev = prevMap.get(curr.s.id);
    if (!prev || curr.a === null || prev.a === null) continue;
    const prevRank = typeof prev.p === 'number' ? prev.p : null;
    const currRank = typeof curr.p === 'number' ? curr.p : null;
    byStudentId[curr.s.id] = {
      prevAvg: prev.a,
      currAvg: curr.a,
      deltaAvg: Number((curr.a - prev.a).toFixed(1)),
      prevRank,
      currRank,
      deltaRank: prevRank !== null && currRank !== null ? prevRank - currRank : null,
      prevLabel,
    };
  }

  const prevClassAvg =
    prevRows.reduce((acc, r) => acc + (r.a ?? 0), 0) / prevRows.length;
  const currClassAvg =
    currentGradedRows.length > 0
      ? currentGradedRows.reduce((acc, r) => acc + (r.a ?? 0), 0) / currentGradedRows.length
      : null;

  const prevPassRate =
    (prevRows.filter((r) => r.passed).length / prevRows.length) * 100;
  const currPassRate =
    currentGradedRows.length > 0
      ? (currentGradedRows.filter((r) => r.passed).length / currentGradedRows.length) * 100
      : null;

  return {
    prevExam,
    prevLabel,
    prevClassAvg,
    currClassAvg,
    classDelta: currClassAvg !== null ? Number((currClassAvg - prevClassAvg).toFixed(1)) : null,
    prevPassRate,
    currPassRate,
    passRateDelta: currPassRate !== null ? Number((currPassRate - prevPassRate).toFixed(1)) : null,
    byStudentId,
  };
}

export type RemedialCutoffMode = 'below50' | 'def' | 'ef';

export interface RemedialEntry {
  student: Student;
  subjectId: string;
  subjectName: string;
  score: number;
  grade: GradeLetter;
  targetMark: number;
  deficit: number;
}

export function computeRemedialList(
  state: SchoolState,
  gradedRows: ComputedStudentResult[],
  subjects: SubjectItem[],
  cutoffMode: RemedialCutoffMode
): { entries: RemedialEntry[]; uniqueStudentsCount: number; targetMark: number } {
  const maxMark = state.set.maxMark || 50;
  const thresholds = state.set.thresholds;
  const gradeSystem = state.set.gradeSystem || 'A-E';
  const targetMark =
    cutoffMode === 'below50'
      ? Math.round(maxMark * 0.5)
      : cutoffMode === 'def'
        ? thresholds.C
        : thresholds.D;

  const entries: RemedialEntry[] = [];
  const studentIds = new Set<number>();

  for (const row of gradedRows) {
    for (const sub of subjects) {
      const score = row.sc[sub.id];
      if (typeof score !== 'number' || Number.isNaN(score)) continue;
      const grade = getGrade(score, thresholds, gradeSystem);
      if (!grade) continue;

      const needsHelp =
        cutoffMode === 'below50'
          ? score < targetMark
          : cutoffMode === 'def'
            ? grade === 'D' || grade === 'E' || grade === 'F'
            : grade === 'E' || grade === 'F';

      if (needsHelp) {
        studentIds.add(row.s.id);
        entries.push({
          student: row.s,
          subjectId: sub.id,
          subjectName: sub.name,
          score,
          grade,
          targetMark,
          deficit: Number((targetMark - score).toFixed(1)),
        });
      }
    }
  }

  entries.sort((a, b) => a.score - b.score || a.student.n.localeCompare(b.student.n, 'sw'));
  return {
    entries,
    uniqueStudentsCount: studentIds.size,
    targetMark,
  };
}

export interface WeightedStudentRow {
  student: Student;
  componentAvgs: Record<string, number | null>;
  componentScores: Record<string, number | undefined>;
  weightedScore: number | null; // Out of maxMark
  grade: GradeLetter | '';
  rank: number | '';
  passed: boolean;
  examsSatCount: number;
  totalExamsCount: number;
}

export function computeWeightedTermResults(
  state: SchoolState,
  className: SchoolClass,
  config: ExamWeightingConfig
): WeightedStudentRow[] {
  const validComponents = config.components.filter((c) => c.weight > 0);
  if (validComponents.length === 0) return [];

  const activeSubjects = getActiveSubjectsForClass(state.subj, className);
  const classStudents = state.stu.filter((s) => s.c === className);
  const thresholds = state.set.thresholds;
  const gradeSystem = state.set.gradeSystem || 'A-E';
  const passGrades = getPassingGrades('m1', className, state.set.dM);

  const compKey = (c: { examType: ExamType; kipindi: string }) =>
    makeExamKey(state.set.mwaka, c.examType, c.kipindi, className);

  const perCompRows = new Map<string, Map<number, ComputedStudentResult>>();
  for (const comp of validComponents) {
    const key = compKey(comp);
    const list = computeClassResults(state, className, comp.examType, comp.kipindi);
    perCompRows.set(key, new Map(list.map((r) => [r.s.id, r])));
  }

  const rows: WeightedStudentRow[] = classStudents.map((student) => {
    const componentAvgs: Record<string, number | null> = {};
    const componentScores: Record<string, number | undefined> = {};
    let weightedSum = 0;
    let weightUsed = 0;
    let examsSatCount = 0;

    for (const comp of validComponents) {
      const key = compKey(comp);
      const stuRes = perCompRows.get(key)?.get(student.id);
      const avg = stuRes && stuRes.n > 0 && stuRes.a !== null ? stuRes.a : null;
      componentAvgs[key] = avg;
      if (avg !== null) {
        weightedSum += avg * comp.weight;
        weightUsed += comp.weight;
        examsSatCount += 1;
      } else if (config.missingPolicy === 'zero') {
        weightUsed += comp.weight;
      }
    }

    // Weighted per-subject scores for transparency
    for (const sub of activeSubjects) {
      let subSum = 0;
      let subWeight = 0;
      let hasAny = false;
      for (const comp of validComponents) {
        const key = compKey(comp);
        const val = perCompRows.get(key)?.get(student.id)?.sc[sub.id];
        if (typeof val === 'number' && !Number.isNaN(val)) {
          subSum += val * comp.weight;
          subWeight += comp.weight;
          hasAny = true;
        } else if (config.missingPolicy === 'zero') {
          subWeight += comp.weight;
        }
      }
      if (hasAny && subWeight > 0) {
        componentScores[sub.id] = Number((subSum / subWeight).toFixed(1));
      }
    }

    const weightedScore =
      examsSatCount > 0 && weightUsed > 0
        ? Number((weightedSum / weightUsed).toFixed(1))
        : null;
    const grade =
      weightedScore !== null ? getGrade(weightedScore, thresholds, gradeSystem) : '';
    const passed = grade !== '' && passGrades.includes(grade);

    return {
      student,
      componentAvgs,
      componentScores,
      weightedScore,
      grade,
      rank: '',
      passed,
      examsSatCount,
      totalExamsCount: validComponents.length,
    };
  });

  // Rank students with weighted scores
  const scored = rows.filter((r) => r.weightedScore !== null);
  for (const r of scored) {
    let higher = 0;
    for (const o of scored) {
      if ((o.weightedScore ?? 0) > (r.weightedScore ?? 0)) higher += 1;
    }
    r.rank = 1 + higher;
  }

  return rows.sort((a, b) => {
    const aHas = a.weightedScore !== null ? 0 : 1;
    const bHas = b.weightedScore !== null ? 0 : 1;
    if (aHas !== bHas) return aHas - bHas;
    const aP = typeof a.rank === 'number' ? a.rank : 999999;
    const bP = typeof b.rank === 'number' ? b.rank : 999999;
    if (aP !== bP) return aP - bP;
    return a.student.n.localeCompare(b.student.n, 'sw');
  });
}

function downloadCsvFile(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\n'
  );
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportRemedialListCsv(
  entries: RemedialEntry[],
  className: SchoolClass,
  lang: Lang
) {
  const headers =
    lang === 'sw'
      ? ['Na.', 'Mwanafunzi', 'Usajili', 'Somo', 'Alama', 'Daraja', 'Lengo', 'Upungufu']
      : ['No.', 'Student', 'Reg No', 'Subject', 'Score', 'Grade', 'Target', 'Deficit'];
  const rows = entries.map((e, i) => [
    i + 1,
    e.student.n,
    e.student.regNo || '',
    e.subjectName,
    e.score,
    e.grade,
    e.targetMark,
    e.deficit > 0 ? `-${e.deficit}` : 0,
  ]);
  downloadCsvFile(`remedial_darasa_${className}.csv`, headers, rows);
}

export function exportWeightedResultsCsv(
  rows: WeightedStudentRow[],
  components: { examType: ExamType; kipindi: string; weight: number }[],
  className: SchoolClass,
  mwaka: number,
  lang: Lang
) {
  const compHeaders = components.map(
    (c) => `${EXAM_TYPES[c.examType] || c.examType}${c.kipindi ? ` (${c.kipindi})` : ''} (${c.weight}%)`
  );
  const headers =
    lang === 'sw'
      ? ['Nafasi', 'Mwanafunzi', 'Usajili', 'Jinsia', ...compHeaders, 'Wastani wa Asilimia', 'Daraja']
      : ['Rank', 'Student', 'Reg No', 'Gender', ...compHeaders, 'Weighted Average', 'Grade'];
  const csvRows = rows.map((r) => [
    r.rank || '',
    r.student.n,
    r.student.regNo || '',
    r.student.x === 'M' ? 'ME' : 'KE',
    ...components.map((c) => {
      const val = r.componentAvgs[makeExamKey(mwaka, c.examType, c.kipindi, className)];
      return val !== null && val !== undefined ? val.toFixed(1) : '';
    }),
    r.weightedScore !== null ? r.weightedScore.toFixed(1) : '',
    r.grade || '',
  ]);
  downloadCsvFile(`wastani_asilimia_${className}_${mwaka}.csv`, headers, csvRows);
}
