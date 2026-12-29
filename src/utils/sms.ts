import {
  ComputedStudentResult,
  EXAM_TYPES,
  ExamType,
  GradeScaleMode,
  GradeThresholds,
  SchoolClass,
  SubjectItem,
} from '../types/school';
import { Lang } from '../i18n/translations';
import { getGrade, makeShortName } from './grading';

/**
 * Normalize a Tanzanian or international phone number to NextSMS format (e.g., 255712345678 without '+').
 */
export function normalizeNextSmsPhoneClient(raw: string | undefined | null): string {
  const cleaned = String(raw || '').replace(/[^\d+]/g, '');
  if (!cleaned) return '';
  const digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
  if (/^0[67]\d{8}$/.test(digits)) {
    return `255${digits.slice(1)}`;
  }
  if (/^[67]\d{8}$/.test(digits)) {
    return `255${digits}`;
  }
  if (/^255[67]\d{8}$/.test(digits)) {
    return digits;
  }
  if (/^[1-9]\d{9,14}$/.test(digits)) {
    return digits;
  }
  return '';
}

export function countSmsSegments(text: string): { chars: number; parts: number } {
  const chars = text.length;
  if (chars === 0) return { chars: 0, parts: 0 };
  const hasUnicode = /[^\x20-\x7E\n\r]/.test(text);
  const singleLimit = hasUnicode ? 70 : 160;
  const multiLimit = hasUnicode ? 67 : 153;
  if (chars <= singleLimit) return { chars, parts: 1 };
  return { chars, parts: Math.ceil(chars / multiLimit) };
}

function toAsciiClean(val: string): string {
  return String(val || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface BuildStudentSmsParams {
  lang: Lang;
  schoolName: string;
  className: SchoolClass;
  examType: ExamType;
  periodLabel: string;
  year: number;
  totalStudents: number;
  row: ComputedStudentResult;
  subjects: SubjectItem[];
  thresholds: GradeThresholds;
  gradeSystem?: GradeScaleMode;
  includeSubjects: boolean;
  extraNote?: string;
  parentLink?: string;
}

export function buildStudentResultSmsMessage({
  lang,
  schoolName,
  className,
  examType,
  periodLabel,
  year,
  totalStudents,
  row,
  subjects,
  thresholds,
  gradeSystem = 'A-E',
  includeSubjects,
  extraNote,
  parentLink,
}: BuildStudentSmsParams): string {
  const cleanSchool = toAsciiClean(schoolName || 'SHULE').toUpperCase();
  const cleanStudent = toAsciiClean(row.s.n).toUpperCase();
  const examName = toAsciiClean(
    lang === 'sw'
      ? EXAM_TYPES[examType]
      : examType === 'wiki'
        ? 'Weekly Exam'
        : examType === 'mwezi'
          ? 'Monthly Exam'
          : examType === 'm1'
            ? 'Term 1 Exam'
            : examType === 'm2'
              ? 'Term 2 Exam'
              : examType === 'nusu'
                ? 'Midterm Exam'
                : 'Mock Exam'
  );
  const clsText = className === 'Awali' ? 'Awali' : `${lang === 'sw' ? 'Darasa' : 'Std'} ${className}`;
  const periodPart = toAsciiClean(periodLabel) ? ` (${toAsciiClean(periodLabel)})` : '';

  const avgText = row.a !== null ? row.a.toFixed(1) : '-';
  const rankText = row.p ? `${row.p}/${totalStudents}` : '-';

  let subjPart = '';
  if (includeSubjects && subjects.length > 0 && row.n > 0) {
    const tokens: string[] = [];
    for (const sub of subjects) {
      const score = row.sc[sub.id];
      if (typeof score === 'number' && Number.isFinite(score)) {
        const code = toAsciiClean(sub.shortName || makeShortName(sub.name)).toUpperCase();
        const g = getGrade(score, thresholds, gradeSystem);
        tokens.push(`${code}:${score}${g}`);
      }
    }
    if (tokens.length > 0) {
      subjPart =
        lang === 'sw'
          ? ` Masomo: ${tokens.join(', ')}.`
          : ` Subjects: ${tokens.join(', ')}.`;
    }
  }

  const headerPart =
    lang === 'sw'
      ? `${cleanSchool}: Matokeo ya ${examName}${periodPart} ${year}, ${clsText}. Mwanafunzi: ${cleanStudent}.`
      : `${cleanSchool}: ${examName}${periodPart} ${year} Results, ${clsText}. Student: ${cleanStudent}.`;

  const summaryPart =
    row.n > 0
      ? lang === 'sw'
        ? ` Jumla:${row.t}, Wastani:${avgText}, Daraja:${row.g || '-'}, Nafasi:${rankText}.`
        : ` Total:${row.t}, Avg:${avgText}, Grade:${row.g || '-'}, Pos:${rankText}.`
      : lang === 'sw'
        ? ' Hakufanya mtihani (ABS).'
        : ' Absent (ABS).';

  const noteClean = toAsciiClean(extraNote || '');
  const notePart = noteClean ? ` ${noteClean}` : '';
  const linkClean = parentLink ? parentLink.trim() : '';
  const linkPart = linkClean ? ` ${lang === 'sw' ? 'Ripoti:' : 'Report:'} ${linkClean}` : '';

  let msg = `${headerPart}${subjPart}${summaryPart}${notePart}${linkPart}`;
  if (msg.length > 480) {
    // Fallback without subject breakdown so parent link fits cleanly within 480 chars
    msg = `${headerPart}${summaryPart}${notePart}${linkPart}`.slice(0, 480).trim();
  }
  return msg;
}
