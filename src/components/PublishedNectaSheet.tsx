import React from 'react';
import {
  CouncilType,
  EXAM_TYPES,
  ExamType,
  GradeLetter,
  GradeThresholds,
  SchoolClass,
} from '../types/school';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import {
  GRADE_COMMENTS,
  createEmptyGradeCounts,
  getActiveGrades,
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
import {
  PublishedNectaPdfInput,
  PublishedNectaPdfStudentRow,
  PublishedNectaSubjectRow,
} from '../utils/pdf';
import { buildClassRegNoMap, compareCandidatesInSeries } from '../utils/studentNumbering';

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

export interface PublicPublishedClassApiResponse {
  school: {
    id: string;
    name: string;
    region: string;
    council: string;
    councilType?: CouncilType | '';
    ward: string;
    regNo?: string;
  };
  exam: {
    key: string;
    year: number;
    type: string;
    period: string;
    className: string;
    maxMark: number;
    gradeSystem: 'A-E' | 'A-F';
    thresholds?: GradeThresholds;
    dM?: string[];
  };
  subjects: Array<{
    id: string;
    name: string;
    shortName: string;
    classes?: string[];
  }>;
  stats: {
    totalStudents: number;
    enrolledStudents?: number;
    classAverage: number | null;
    passedCount: number;
    passRate: number;
  };
  rows: Array<{
    rank: number;
    name: string;
    gender: string;
    regNo: string;
    scores: Record<string, number | null>;
    total: number;
    average: number | null;
    grade: string;
  }>;
  enrolledRows?: Array<{
    id: number;
    name: string;
    gender: string;
    regNo: string;
    scores: Record<string, number | null>;
    total: number;
    count: number;
    average: number | null;
    grade: string;
  }>;
}

export function buildPublishedNectaSheetFromApi(
  lang: Lang,
  systemName: string,
  api: PublicPublishedClassApiResponse
): PublishedNectaPdfInput {
  const t = TRANSLATIONS[lang];
  const validTypes = Object.keys(EXAM_TYPES) as ExamType[];
  const examType: ExamType = validTypes.includes(api.exam.type as ExamType)
    ? (api.exam.type as ExamType)
    : 'mwezi';
  const className = (api.exam.className || 'VII') as SchoolClass;
  const maxMark = api.exam.maxMark === 100 ? 100 : 50;
  const gradeSystem: 'A-E' | 'A-F' = api.exam.gradeSystem === 'A-F' ? 'A-F' : 'A-E';
  const thresholds: GradeThresholds = api.exam.thresholds || {
    A: maxMark === 100 ? 81 : 41,
    B: maxMark === 100 ? 61 : 31,
    C: maxMark === 100 ? 41 : 21,
    D: maxMark === 100 ? 21 : 11,
  };
  const gradeColumns = getActiveGrades(gradeSystem);
  const councilType: CouncilType | undefined =
    api.school.councilType === 'MANISPAA' || api.school.councilType === 'WILAYA'
      ? api.school.councilType
      : undefined;

  const sourceAll =
    Array.isArray(api.enrolledRows) && api.enrolledRows.length > 0
      ? api.enrolledRows
      : api.rows.map((r, i) => ({
          id: i + 1,
          name: r.name,
          gender: r.gender,
          regNo: r.regNo,
          scores: r.scores,
          total: r.total,
          count: api.subjects.filter(
            (s) => typeof r.scores[s.id] === 'number' && !Number.isNaN(r.scores[s.id])
          ).length,
          average: r.average,
          grade: r.grade,
        }));

  const gradedRows = sourceAll.filter((r) => r.count > 0);
  const boysCounts = createEmptyGradeCounts();
  const girlsCounts = createEmptyGradeCounts();
  const totalCounts = createEmptyGradeCounts();

  for (const r of gradedRows) {
    const g = (r.grade || '') as GradeLetter;
    if (!g) continue;
    if (r.gender === 'K' || r.gender === 'F') {
      girlsCounts[g] = (girlsCounts[g] || 0) + 1;
    } else {
      boysCounts[g] = (boysCounts[g] || 0) + 1;
    }
    totalCounts[g] = (totalCounts[g] || 0) + 1;
  }

  const schoolAvg =
    gradedRows.length > 0
      ? gradedRows.reduce((sum, r) => sum + (r.average ?? 0), 0) / gradedRows.length
      : null;
  const schoolGrade: GradeLetter | '' =
    schoolAvg != null ? getGrade(schoolAvg, thresholds, gradeSystem) : '';
  const schoolRemark = schoolGrade
    ? lang === 'sw'
      ? GRADE_COMMENTS[schoolGrade]
      : GRADE_COMMENTS_EN[schoolGrade]
    : '';

  const councilHeader = formatCouncilHeader(
    api.school.council || '',
    api.school.region || '',
    systemName || t.brand,
    councilType,
    lang
  );
  const examHeading = formatResultsHeading(
    t.exams[examType],
    api.exam.period || '',
    className,
    api.exam.year,
    lang,
    examType
  );
  const schoolNameHeader = formatSchoolNameHeader(api.school.name, undefined, lang);
  const regNoClean = (api.school.regNo || '').trim().toUpperCase();
  const schoolLine = regNoClean ? `${schoolNameHeader} - ${regNoClean}` : schoolNameHeader;

  const regNoMap = buildClassRegNoMap(
    sourceAll.map((r, i) => ({
      id: typeof r.id === 'number' ? r.id : i + 1,
      n: r.name,
      x: r.gender === 'K' || r.gender === 'F' ? 'K' : 'M',
      regNo: r.regNo,
    })),
    regNoClean
  );

  const keyedAll = sourceAll.map((r, i) => ({
    r,
    keyId: typeof r.id === 'number' ? r.id : i + 1,
  }));
  const sortedAll = [...keyedAll].sort((a, b) =>
    compareCandidatesInSeries(
      {
        id: a.keyId,
        n: a.r.name,
        x: a.r.gender === 'K' || a.r.gender === 'F' ? 'K' : 'M',
        regNo: regNoMap.get(a.keyId) || a.r.regNo,
      },
      {
        id: b.keyId,
        n: b.r.name,
        x: b.r.gender === 'K' || b.r.gender === 'F' ? 'K' : 'M',
        regNo: regNoMap.get(b.keyId) || b.r.regNo,
      }
    )
  );
  const rows: PublishedNectaPdfStudentRow[] = sortedAll.map(({ r, keyId }) => {
    const candNo = regNoMap.get(keyId) || (r.regNo || '').trim().toUpperCase() || '-';
    const sex: 'M' | 'F' = r.gender === 'K' || r.gender === 'F' ? 'F' : 'M';
    const name = (r.name || '').trim().toUpperCase();

    if (r.count === 0) {
      return {
        candNo,
        sex,
        name,
        subjectsText: lang === 'sw' ? 'HAYUPO' : 'ABSENT',
      };
    }

    const subjParts: string[] = [];
    for (const subj of api.subjects) {
      const val = r.scores[subj.id];
      if (typeof val !== 'number' || Number.isNaN(val)) continue;
      const g = getGrade(val, thresholds, gradeSystem);
      const translatedFull = translateSubjectName(subj.name, lang);
      const labelSource =
        translatedFull.length <= 12
          ? translatedFull
          : translateSubjectShortName(subj.shortName, subj.name, lang);
      subjParts.push(`${labelSource.toUpperCase()} - ${g || '-'}`);
    }
    if (r.grade) {
      subjParts.push(`${lang === 'sw' ? 'WASTANI' : 'AVERAGE GRADE'} - ${r.grade}`);
    }

    return {
      candNo,
      sex,
      name,
      subjectsText: subjParts.join('  '),
    };
  });

  const passGrades = getPassingGrades(
    examType,
    className,
    (api.exam.dM || []) as SchoolClass[]
  );
  const passSet = new Set(passGrades);
  const passRangeLabel =
    passGrades.length > 1
      ? `${passGrades[0]}-${passGrades[passGrades.length - 1]}`
      : passGrades[0] || 'A-C';

  const enrolledCount = sourceAll.length;
  const subjectRows: PublishedNectaSubjectRow[] = api.subjects.map((sub, idx) => {
    const vals: number[] = [];
    let passCount = 0;
    for (const r of gradedRows) {
      const v = r.scores[sub.id];
      if (typeof v === 'number' && !Number.isNaN(v)) {
        vals.push(v);
        const sg = getGrade(v, thresholds, gradeSystem);
        if (sg && passSet.has(sg)) passCount += 1;
      }
    }
    const avg = vals.length > 0 ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
    const grade: GradeLetter | '' = avg != null ? getGrade(avg, thresholds, gradeSystem) : '';
    const remarkText = grade
      ? (lang === 'sw' ? GRADE_COMMENTS[grade] : GRADE_COMMENTS_EN[grade]).toUpperCase()
      : '';
    const bandLabel = grade
      ? lang === 'sw'
        ? `DARAJA ${grade} (${remarkText})`
        : `GRADE ${grade} (${remarkText})`
      : '-';

    return {
      code: String(idx + 1).padStart(2, '0'),
      name: translateSubjectName(sub.name, lang),
      registered: enrolledCount,
      sat: vals.length,
      withheld: 0,
      withResults: vals.length,
      passed: passCount,
      avg,
      grade,
      bandLabel,
    };
  });

  return {
    councilHeader,
    examHeading,
    schoolLine,
    className,
    year: api.exam.year,
    period: api.exam.period || '',
    maxMark,
    passRangeLabel,
    satCount: gradedRows.length,
    schoolAvg,
    schoolGrade,
    schoolRemark,
    gradeColumns,
    boysCounts,
    girlsCounts,
    totalCounts,
    rows,
    subjectRows,
  };
}

interface PublishedNectaSheetProps {
  lang: Lang;
  data: PublishedNectaPdfInput;
  highlightName?: string;
}

export const PublishedNectaSheet: React.FC<PublishedNectaSheetProps> = ({
  lang,
  data,
  highlightName,
}) => {
  const normHighlight = (highlightName || '').trim().toUpperCase();

  return (
    <div className="print-container overflow-x-auto border border-[#8CBCD0] shadow-md p-4 sm:p-6 bg-[#ADD8E6] text-[#5A1878] font-serif [font-family:'Times_New_Roman',Times,Georgia,serif] [print-color-adjust:exact] [-webkit-print-color-adjust:exact]">
      {/* Dynamic System Header (NO hardcoded NECTA/SFNA titles) */}
      <div className="space-y-2 mb-5">
        <div className="text-base sm:text-xl font-bold uppercase tracking-wide text-[#5A1878] leading-snug">
          {data.councilHeader}
        </div>
        <h2 className="text-xl sm:text-3xl font-bold uppercase tracking-wide text-[#5A1878] leading-tight">
          {data.examHeading}
        </h2>
        <div className="text-sm sm:text-lg font-bold uppercase text-[#5A1878]">
          {data.schoolLine}
        </div>
      </div>

      {/* Summary lines */}
      <div className="text-xs sm:text-sm text-[#5A1878] space-y-1 mb-4">
        <div>
          {lang === 'sw' ? 'WALIOFANYA MTIHANI' : 'CANDIDATES SAT'} : {data.satCount}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span>
            {lang === 'sw' ? 'WASTANI WA SHULE' : 'SCHOOL AVERAGE'} :{' '}
            {data.schoolAvg != null ? data.schoolAvg.toFixed(2) : '-'}
          </span>
          {data.schoolGrade && (
            <span
              className={`inline-block px-2 py-0.5 text-xs sm:text-sm font-extrabold uppercase ${getBadgeStyleClass(data.schoolGrade)}`}
            >
              {lang === 'sw'
                ? `DARAJA ${data.schoolGrade} (${data.schoolRemark.toUpperCase()})`
                : `GRADE ${data.schoolGrade} (${data.schoolRemark.toUpperCase()})`}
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
              {data.gradeColumns.map((g) => (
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
              {data.gradeColumns.map((g) => (
                <td
                  key={g}
                  className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-0.5 text-center tabular-nums"
                >
                  {data.boysCounts[g] ?? 0}
                </td>
              ))}
            </tr>
            <tr>
              <td className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-0.5 font-bold text-center">
                {lang === 'sw' ? 'WAV' : 'GIRLS'}
              </td>
              {data.gradeColumns.map((g) => (
                <td
                  key={g}
                  className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-0.5 text-center tabular-nums"
                >
                  {data.girlsCounts[g] ?? 0}
                </td>
              ))}
            </tr>
            <tr>
              <td className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-0.5 font-bold text-center">
                {lang === 'sw' ? 'JUMLA' : 'TOTAL'}
              </td>
              {data.gradeColumns.map((g) => (
                <td
                  key={g}
                  className="border border-[#B83B92] bg-[#FFFDE8] px-2.5 py-0.5 font-semibold text-center tabular-nums"
                >
                  {data.totalCounts[g] ?? 0}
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
          {data.rows.length === 0 ? (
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
            data.rows.map((row, idx) => {
              const isHighlighted = Boolean(normHighlight && row.name.toUpperCase() === normHighlight);
              const cellBg = isHighlighted ? 'bg-[#D6F5D6] font-bold' : 'bg-[#FFFDE8]';
              return (
                <tr key={`${row.candNo}-${row.name}-${idx}`}>
                  <td className={`border border-[#B83B92] ${cellBg} px-2 py-0.5 text-center whitespace-nowrap [font-family:'Times_New_Roman',Times,Georgia,serif]`}>
                    {row.candNo}
                  </td>
                  <td className={`border border-[#B83B92] ${cellBg} px-2 py-0.5 text-center whitespace-nowrap`}>
                    {row.sex}
                  </td>
                  <td className={`border border-[#B83B92] ${cellBg} px-2 py-0.5 text-left whitespace-nowrap`}>
                    {row.name}
                  </td>
                  <td className={`border border-[#B83B92] ${cellBg} px-2 py-0.5 text-left leading-snug`}>
                    {row.subjectsText}
                  </td>
                </tr>
              );
            })
          )}
        </tbody>
      </table>

      {/* Subject Performance in Competency Bands Table */}
      {data.subjectRows.length > 0 && (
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
                    ? `WALIOFAULU (GREDI ${data.passRangeLabel})`
                    : `PASSED (GRADE ${data.passRangeLabel})`}
                </th>
                <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap">
                  {lang === 'sw'
                    ? `WASTANI WA ALAMA (/${data.maxMark})`
                    : `AVERAGE SCORE (/${data.maxMark})`}
                </th>
                <th className="border border-[#B83B92] bg-[#FFFDE8] px-2 py-1 font-bold uppercase text-center whitespace-nowrap">
                  {lang === 'sw' ? 'KUNDI LA UMAHIRI' : 'COMPETENCY BAND'}
                </th>
              </tr>
            </thead>
            <tbody>
              {data.subjectRows.map((sr, idx) => (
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
  );
};
