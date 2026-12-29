import * as XLSX from 'xlsx';
import {
  ComputedStudentResult,
  EXAM_TYPES,
  Gender,
  SchoolClass,
  SchoolState,
  SubjectAnalytics,
  SubjectItem,
} from '../types/school';
import {
  GRADE_COMMENTS,
  GRADE_COMMENTS_EN,
  getActiveGrades,
  getActiveSubjectsForClass,
  getGrade,
  getPassingGrades,
  translateSubjectName,
} from './grading';
import {
  buildClassRegNoMap,
  compareStudentsForNumbering,
  normalizeSchoolRegNo,
} from './studentNumbering';
import { formatCouncilHeader, formatResultsHeading, formatSchoolNameHeader } from './text';
import { TRANSLATIONS } from '../i18n/translations';

export function exportBroadsheetToExcel(
  state: SchoolState,
  results: ComputedStudentResult[],
  subjectAnalytics: SubjectAnalytics[],
  subjectsOverride?: SubjectItem[],
  lang: 'sw' | 'en' = 'sw'
) {
  const t = TRANSLATIONS[lang];
  const activeSubjects = subjectsOverride || getActiveSubjectsForClass(state.subj, state.ui.c);
  const gradeSystem = state.set.gradeSystem || 'A-E';
  const activeGrades = getActiveGrades(gradeSystem);
  const examName = t.exams[state.ui.e] || EXAM_TYPES[state.ui.e];
  const remarkMap = lang === 'sw' ? GRADE_COMMENTS : GRADE_COMMENTS_EN;
  const isEn = lang === 'en';

  // Sheet 1: Overall Results / Matokeo ya Jumla
  const headerTop: (string | number)[] = [
    isEn ? 'No.' : 'Na',
    isEn ? 'Cand No.' : 'Namba',
    isEn ? 'Student Name' : 'Jina la Mwanafunzi',
    isEn ? 'Sex' : 'Jinsia',
    ...activeSubjects.flatMap((s) => [
      translateSubjectName(s.name, lang),
      isEn ? 'Grade' : 'Daraja',
      isEn ? 'Pos' : 'Nafasi',
    ]),
    isEn ? 'Total' : 'Jumla',
    isEn ? 'Average' : 'Wastani',
    isEn ? 'Grade' : 'Daraja',
    isEn ? 'Pos' : 'Nafasi',
    isEn ? 'Status' : 'Hali',
    isEn ? 'Remarks' : 'Maoni',
  ];

  const rows = results.map((r, idx) => [
    idx + 1,
    r.s.regNo || '',
    r.s.n,
    isEn ? (r.s.x === 'M' ? 'M' : 'F') : r.s.x === 'M' ? 'ME' : 'KE',
    ...activeSubjects.flatMap((s) => {
      const score = r.sc[s.id];
      const g = score != null ? getGrade(score, state.set.thresholds, gradeSystem) : '';
      return [score ?? '', g, r.sp[s.id] ?? ''];
    }),
    r.n > 0 ? r.t : '',
    r.a != null ? Number(r.a.toFixed(1)) : '',
    r.g,
    r.p,
    r.n > 0 ? (r.passed ? (isEn ? 'Pass' : 'Amefaulu') : isEn ? 'Fail' : 'Hajafaulu') : '',
    r.g ? remarkMap[r.g] : '',
  ]);

  const councilText = formatCouncilHeader(
    state.set.hal,
    state.set.mkoa,
    isEn ? 'COUNCIL' : 'HALMASHAURI',
    state.set.councilType,
    lang
  );
  const schoolText = formatSchoolNameHeader(
    state.set.shule,
    isEn ? 'SCHOOL' : 'SHULE',
    lang
  );
  const resultsHeading = formatResultsHeading(
    examName,
    state.ui.k,
    state.ui.c,
    state.set.mwaka,
    lang,
    state.ui.e
  );

  const titleBanner = [
    [`${councilText} — ${schoolText} | ${resultsHeading}`],
    [],
    headerTop,
    ...rows,
  ];

  const wb = XLSX.utils.book_new();
  const ws1 = XLSX.utils.aoa_to_sheet(titleBanner);
  XLSX.utils.book_append_sheet(wb, ws1, isEn ? 'Overall Results' : 'Matokeo ya Jumla');

  // Sheet 2: Subject Analysis / Tathmini ya Masomo
  const passLabel = getPassingGrades(state.ui.e, state.ui.c, state.set.dM).join('–');
  const ws2Data = [
    [
      isEn
        ? `SUBJECT ANALYSIS (${passLabel}) - CLASS ${state.ui.c} - ${state.set.mwaka}`
        : `TATHMINI YA MASOMO (${passLabel}) - DARASA LA ${state.ui.c} - ${state.set.mwaka}`,
    ],
    [],
    [
      isEn ? 'Subject' : 'Somo',
      isEn ? 'Sat' : 'Waliofanya',
      isEn ? 'Average' : 'Wastani',
      isEn ? 'Grade' : 'Daraja',
      isEn ? 'Highest' : 'Juu Zaidi',
      isEn ? 'Lowest' : 'Chini Zaidi',
      ...activeGrades,
      isEn ? 'Passed' : 'Waliofaulu',
      isEn ? 'Pass %' : 'Ufaulu %',
    ],
    ...subjectAnalytics.map((sa) => [
      translateSubjectName(sa.subject.name, lang),
      sa.count,
      sa.avg != null ? Number(sa.avg.toFixed(1)) : '',
      sa.grade,
      sa.highest ?? '',
      sa.lowest ?? '',
      ...activeGrades.map((g) => sa.counts[g] ?? 0),
      sa.passCount,
      sa.passRate != null ? Number(sa.passRate.toFixed(1)) : '',
    ]),
  ];
  const ws2 = XLSX.utils.aoa_to_sheet(ws2Data);
  XLSX.utils.book_append_sheet(wb, ws2, isEn ? 'Subject Analysis' : 'Tathmini ya Masomo');

  const safeKipindi = state.ui.k ? `_${state.ui.k.replace(/\s+/g, '_')}` : '';
  const filename = isEn
    ? `Results_Class_${state.ui.c}_${state.ui.e}${safeKipindi}_${state.set.mwaka}.xlsx`
    : `Matokeo_Darasa_${state.ui.c}_${state.ui.e}${safeKipindi}_${state.set.mwaka}.xlsx`;
  XLSX.writeFile(wb, filename);
}

export function exportSubjectMarksheetExcel(
  state: SchoolState,
  results: ComputedStudentResult[],
  subjectsToExport: SubjectItem[],
  teacherName?: string
) {
  const gradeSystem = state.set.gradeSystem || 'A-E';
  const examName = EXAM_TYPES[state.ui.e];
  const kipindi = state.ui.k ? ` (${state.ui.k})` : '';
  const subjectTitles = subjectsToExport.map((s) => s.name.toUpperCase()).join(', ');

  const header: (string | number)[] = [
    'Na',
    'Namba',
    'Jina la Mwanafunzi',
    'Jinsia',
    ...subjectsToExport.flatMap((s) => [s.name.toUpperCase(), 'Daraja', 'Nafasi']),
  ];

  const rows = results.map((r, idx) => [
    idx + 1,
    r.s.regNo || '',
    r.s.n,
    r.s.x === 'M' ? 'ME' : 'KE',
    ...subjectsToExport.flatMap((s) => {
      const score = r.sc[s.id];
      const g = score != null ? getGrade(score, state.set.thresholds, gradeSystem) : '';
      return [score ?? '', g, r.sp[s.id] ?? ''];
    }),
  ]);

  const titleLines: (string | number)[][] = [
    [`${state.set.shule || 'SHULE'} — KARATASI YA SOMO (${subjectTitles || 'MASOMO'})`],
    [
      `${examName.toUpperCase()}${kipindi.toUpperCase()} · DARASA LA ${state.ui.c} · ${state.set.mwaka}${
        teacherName ? ` · Mwalimu: ${teacherName}` : ''
      }`,
    ],
    [],
    header,
    ...rows,
  ];

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(titleLines);
  XLSX.utils.book_append_sheet(wb, ws, `Marksheet_${state.ui.c}`);
  const safeSubj =
    subjectsToExport.length === 1
      ? `_${subjectsToExport[0].shortName.replace(/[^A-Za-z0-9_-]/g, '')}`
      : '';
  const safeKipindi = state.ui.k ? `_${state.ui.k.replace(/\s+/g, '_')}` : '';
  XLSX.writeFile(
    wb,
    `Marksheet${safeSubj}_Darasa_${state.ui.c}_${state.ui.e}${safeKipindi}_${state.set.mwaka}.xlsx`
  );
}

export function exportMarksheetTemplate(
  state: SchoolState,
  className: SchoolClass,
  subjectsOverride?: SubjectItem[]
) {
  const activeSubjects = subjectsOverride || getActiveSubjectsForClass(state.subj, className);
  const students = state.stu
    .filter((s) => s.c === className)
    .sort(compareStudentsForNumbering);
  const regMap = buildClassRegNoMap(students, state.set.regNo);
  const header = ['Na', 'Namba', 'Jina la Mwanafunzi', 'Jinsia', ...activeSubjects.map((s) => s.name.toUpperCase())];
  const rows = students.map((s, idx) => [
    idx + 1,
    regMap.get(s.id) || s.regNo || '',
    s.n,
    s.x === 'M' ? 'ME' : 'KE',
    ...activeSubjects.map(() => ''),
  ]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
  XLSX.utils.book_append_sheet(wb, ws, `Alama_${className}`);
  XLSX.writeFile(wb, `Fomu_ya_Alama_Darasa_${className}.xlsx`);
}

export function exportStudentTemplate(className: SchoolClass, schoolRegNo?: string) {
  const prefix = normalizeSchoolRegNo(schoolRegNo);
  const regHeader = prefix
    ? `Namba ya Usajili / PREM (Hiari - Ikiachwa wazi: ${prefix}-0001...)`
    : 'Namba ya Usajili / PREM (Hiari - Ikiachwa wazi itajazwa automatic)';
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ['Jina la Mwanafunzi', 'Jinsia (M au K)', regHeader, 'Simu ya Mzazi (Si lazima)'],
    ['Baraka Emmanuel Mwamba', 'M', '', '0754000002'],
    ['Amina Hassan Juma', 'K', '', '0712000001'],
  ]);
  ws['!cols'] = [{ wch: 28 }, { wch: 18 }, { wch: 44 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, ws, `Wanafunzi_${className}`);
  XLSX.writeFile(wb, `Kiolezo_Wanafunzi_Darasa_${className}.xlsx`);
}

export async function parseStudentsFromSpreadsheet(
  file: File
): Promise<{ name: string; gender: Gender; regNo?: string; phone?: string }[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });
  const result: { name: string; gender: Gender; regNo?: string; phone?: string }[] = [];

  let headerNameIdx = -1;
  let headerGenderIdx = -1;
  let headerRegIdx = -1;
  let headerPhoneIdx = -1;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (!Array.isArray(row) || row.length === 0) continue;
    const first = String(row[0] ?? '').trim();
    if (!first && row.every((c) => !String(c ?? '').trim())) continue;

    // Detect header row & map columns flexibly (supports custom PREM/Namba order)
    if (
      i === 0 &&
      row.some((c) => /jina|student|name/i.test(String(c ?? ''))) &&
      row.some((c) => /jinsia|gender|sex|prem|namba|reg|simu|phone/i.test(String(c ?? '')))
    ) {
      row.forEach((cell, colIdx) => {
        const h = String(cell ?? '').trim().toLowerCase();
        if (headerNameIdx < 0 && /(jina|student|candidate|\bname\b)/.test(h)) {
          headerNameIdx = colIdx;
        } else if (headerGenderIdx < 0 && /(jinsia|gender|\bsex\b)/.test(h)) {
          headerGenderIdx = colIdx;
        } else if (
          headerRegIdx < 0 &&
          /(prem|usajili|cand|namba|\breg\b|no\.)/.test(h) &&
          h !== 'na' &&
          h !== 'na.'
        ) {
          headerRegIdx = colIdx;
        } else if (headerPhoneIdx < 0 && /(simu|phone|mobile|tel)/.test(h)) {
          headerPhoneIdx = colIdx;
        }
      });
      continue;
    }

    let name = '';
    let genderRaw = '';
    let regNoRaw = '';
    let phoneRaw = '';

    if (headerNameIdx >= 0) {
      name = String(row[headerNameIdx] ?? '').trim().toUpperCase();
      if (headerGenderIdx >= 0) genderRaw = String(row[headerGenderIdx] ?? '').trim();
      if (headerRegIdx >= 0) regNoRaw = String(row[headerRegIdx] ?? '').trim();
      if (headerPhoneIdx >= 0) phoneRaw = String(row[headerPhoneIdx] ?? '').trim();
    } else {
      // Detect if col 0 is serial number ("1", "2") and col 1 is name
      let nameIdx = 0;
      if (/^\d+$/.test(first) && row[1]) {
        nameIdx = 1;
      }
      name = String(row[nameIdx] ?? '').trim().toUpperCase();
      genderRaw = String(row[nameIdx + 1] ?? '').trim();
      regNoRaw = row[nameIdx + 2] ? String(row[nameIdx + 2]).trim() : '';
      phoneRaw = row[nameIdx + 3] ? String(row[nameIdx + 3]).trim() : '';
    }

    if (!name) continue;
    const isFemale = /^(k|f|ke|msichana|female)/i.test(genderRaw);
    const regNo = regNoRaw ? regNoRaw.toUpperCase() : undefined;
    const phone = phoneRaw || undefined;

    result.push({
      name,
      gender: isFemale ? 'K' : 'M',
      regNo,
      phone,
    });
  }

  return result;
}

export async function parseMarksFromSpreadsheet(
  file: File,
  studentsInClass: { id: number; n: string; regNo?: string }[],
  activeSubjects: SubjectItem[],
  maxMark: number,
  lang: 'sw' | 'en' = 'sw'
): Promise<{ matchedCount: number; updatedMarks: Record<number, Record<string, number>> }> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1 });

  if (rows.length < 2) {
    throw new Error(
      lang === 'sw'
        ? 'Faili halina safu za kutosha za alama.'
        : 'Spreadsheet does not contain enough rows of marks.'
    );
  }

  // Locate header row (first row matching at least one subject name)
  let headerIdx = 0;
  let subjectColMap: Record<number, SubjectItem> = {};

  for (let r = 0; r < Math.min(5, rows.length); r++) {
    const row = rows[r] || [];
    const candidateMap: Record<number, SubjectItem> = {};
    row.forEach((cell, colIdx) => {
      const text = String(cell ?? '').trim().toLowerCase();
      if (!text) return;
      const found = activeSubjects.find(
        (s) => s.name.toLowerCase() === text || s.shortName.toLowerCase() === text
      );
      if (found) candidateMap[colIdx] = found;
    });
    if (Object.keys(candidateMap).length > 0) {
      headerIdx = r;
      subjectColMap = candidateMap;
      break;
    }
  }

  if (Object.keys(subjectColMap).length === 0) {
    throw new Error(
      lang === 'sw'
        ? 'Vichwa vya masomo havikulingana na masomo ya shule.'
        : 'Subject headers did not match the school subjects.'
    );
  }

  const headerRow = (rows[headerIdx] || []).map((c) => String(c ?? '').trim().toLowerCase());
  const nameCol = headerRow.findIndex((h) => h.includes('jina') || h.includes('name'));
  const regCol = headerRow.findIndex((h) => h.includes('namba') || h.includes('reg'));

  const updatedMarks: Record<number, Record<string, number>> = {};
  const invalidEntries: string[] = [];
  let matchedCount = 0;

  for (let r = headerIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;

    const regVal = regCol >= 0 ? String(row[regCol] ?? '').trim().toLowerCase() : '';
    const nameVal =
      nameCol >= 0
        ? String(row[nameCol] ?? '').trim().toLowerCase()
        : String(row[2] ?? row[1] ?? row[0] ?? '').trim().toLowerCase();

    const student = studentsInClass.find(
      (s) =>
        (regVal && s.regNo && s.regNo.toLowerCase() === regVal) ||
        (nameVal && s.n.toLowerCase() === nameVal)
    );

    if (!student) continue;

    const stuMarks: Record<string, number> = {};
    let hasScore = false;
    for (const [colIdxStr, subj] of Object.entries(subjectColMap)) {
      const rawCell = row[Number(colIdxStr)];
      if (rawCell === '' || rawCell === null || rawCell === undefined) continue;
      const num = Number(rawCell);
      if (Number.isNaN(num) || !Number.isFinite(num)) continue;
      if (num > maxMark || num < 0) {
        if (invalidEntries.length < 4) {
          invalidEntries.push(`${student.n} (${subj.shortName || subj.name}: ${num})`);
        }
        continue;
      }
      stuMarks[subj.id] = num;
      hasScore = true;
    }

    if (hasScore) {
      updatedMarks[student.id] = stuMarks;
      matchedCount++;
    }
  }

  if (invalidEntries.length > 0) {
    throw new Error(
      lang === 'sw'
        ? `Alama haiwezi kuzidi ukomo wa ${maxMark} (wala kuwa chini ya 0)! Rekebisha faili kisha pakia tena: ${invalidEntries.join(', ')}.`
        : `Score cannot exceed the maximum limit of ${maxMark} (or be below 0)! Fix the file and re-upload: ${invalidEntries.join(', ')}.`
    );
  }

  return { matchedCount, updatedMarks };
}
