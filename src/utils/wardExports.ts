import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { EXAM_TYPES, GradeLetter } from '../types/school';
import { getSchoolLogo, translateSubjectName, translateSubjectShortName } from './grading';
import { GeneratedPdfFile } from './pdf';
import { PrintColorMode } from './analyticsFormat';
import {
  WardOfficialHeaderLines,
  WardOverallAnalysisResult,
  WardSchoolAnalysisResult,
  WardStudentRow,
  buildWardOfficialHeader,
  formatCandidateNo,
  formatSchoolFilterLabel,
  normalizeWardName,
} from './wardAnalytics';

type RgbTuple = [number, number, number];
function pickWardRgb(bw: boolean, color: RgbTuple, mono: RgbTuple): RgbTuple {
  return bw ? mono : color;
}

function pdfSafe(text: string): string {
  return String(text || '')
    .replace(/[—–]/g, '-')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/→/g, '->')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function saveWardPdf(doc: jsPDF, filename: string): GeneratedPdfFile {
  const pdfBlob = new Blob([doc.output('arraybuffer')], { type: 'application/pdf' });
  const url = URL.createObjectURL(pdfBlob);
  if (typeof document !== 'undefined') {
    try {
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.rel = 'noopener noreferrer';
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch {
      // Fallback handled by PdfReadyBanner
    }
  }
  return { url, filename };
}

function addLogoIfPresent(doc: jsPDF, dataUrl: string | undefined, x: number, y: number, w = 13, h = 13) {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return;
  try {
    const props = doc.getImageProperties(dataUrl);
    const ratio = Math.min(w / props.width, h / props.height);
    const rw = Math.max(4, props.width * ratio);
    const rh = Math.max(4, props.height * ratio);
    const fmt = dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg') ? 'JPEG' : 'PNG';
    doc.addImage(dataUrl, fmt, x + (w - rw) / 2, y + (h - rh) / 2, rw, rh);
  } catch {
    // Ignore invalid logo URL
  }
}

function formatGenderLabel(g: 'M' | 'K', lang: Lang = 'sw'): string {
  if (lang === 'en') return g === 'M' ? 'M' : 'F';
  return g === 'M' ? 'ME' : 'KE';
}

function safeFilePart(val: string): string {
  return String(val || 'KATA')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'KATA';
}

// 1A. INDIVIDUAL SCHOOL RESULTS -> EXCEL
export function exportWardSchoolResultsExcel(
  lang: Lang,
  analysis: WardSchoolAnalysisResult,
  rows: WardStudentRow[]
) {
  const t = TRANSLATIONS[lang];
  const examName = t.exams[analysis.examType] || EXAM_TYPES[analysis.examType];
  const periodStr = analysis.resolvedKipindi ? ` (${analysis.resolvedKipindi})` : '';
  const schoolName = (analysis.state.set?.shule || analysis.school.name || 'SHULE').toUpperCase();
  const rawWard = analysis.state.set?.kata || analysis.school.ward || '';
  const wardInfo = rawWard ? normalizeWardName(rawWard, lang) : null;
  const locLine = [
    wardInfo && !wardInfo.isUnassigned ? wardInfo.wardHeaderLabel : '',
    analysis.state.set?.hal || analysis.school.council,
    analysis.state.set?.mkoa || analysis.school.region,
  ]
    .filter(Boolean)
    .join(' - ')
    .toUpperCase();

  const headers: (string | number)[] = [
    lang === 'sw' ? 'Nafasi' : 'School Rank',
    lang === 'sw' ? 'Jina la Mwanafunzi' : 'Student Name',
    lang === 'sw' ? 'Jinsia' : 'Gender',
    ...analysis.subjects.map((s) => translateSubjectShortName(s.shortName, s.name, lang)),
    lang === 'sw' ? 'Jumla' : 'Total',
    lang === 'sw' ? 'Wastani' : 'Average',
    lang === 'sw' ? 'Daraja' : 'Grade',
  ];

  const dataRows = rows.map((r) => [
    r.schoolRank ?? 'ABS',
    r.student.n,
    formatGenderLabel(r.student.x, lang),
    ...analysis.subjects.map((s) => {
      const sc = r.scores[s.key];
      return sc === null || sc === undefined ? 'ABS' : sc;
    }),
    r.total !== null ? r.total : 'ABS',
    r.avg !== null ? Number(r.avg.toFixed(1)) : 'ABS',
    r.grade,
  ]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ...(locLine ? [[locLine]] : []),
    [`${schoolName} — ${examName.toUpperCase()}${periodStr.toUpperCase()} | DARASA ${analysis.className} (${analysis.resolvedYear})`],
    [],
    headers,
    ...dataRows,
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Matokeo ya Shule');
  XLSX.writeFile(
    wb,
    `Matokeo_${safeFilePart(schoolName)}_Darasa_${analysis.className}_${analysis.examType}_${analysis.resolvedYear}.xlsx`
  );
}

// 1A. INDIVIDUAL SCHOOL RESULTS -> PDF
export function exportWardSchoolResultsPdf(
  lang: Lang,
  analysis: WardSchoolAnalysisResult,
  rows: WardStudentRow[],
  colorMode: PrintColorMode = 'color'
): GeneratedPdfFile {
  const bw = colorMode === 'black';
  const t = TRANSLATIONS[lang];
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = 297;
  const schoolName = (analysis.state.set?.shule || analysis.school.name || 'SHULE').toUpperCase();
  const examName = (t.exams[analysis.examType] || EXAM_TYPES[analysis.examType]).toUpperCase();
  const periodStr = analysis.resolvedKipindi ? ` (${analysis.resolvedKipindi.toUpperCase()})` : '';
  const rawWard = analysis.state.set?.kata || analysis.school.ward || '';
  const wardInfo = rawWard ? normalizeWardName(rawWard, lang) : null;
  const councilStr = [
    wardInfo && !wardInfo.isUnassigned ? wardInfo.wardHeaderLabel : '',
    analysis.state.set?.hal || analysis.school.council,
    analysis.state.set?.mkoa || analysis.school.region,
  ]
    .filter(Boolean)
    .join(' - ')
    .toUpperCase();

  addLogoIfPresent(doc, getSchoolLogo(analysis.state.set), 10, 6, 13, 13);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...pickWardRgb(bw, [12, 43, 35], [0, 0, 0]));
  if (councilStr) {
    doc.setFontSize(8.5);
    doc.text(pdfSafe(councilStr), pageW / 2, 10, { align: 'center' });
  }
  doc.setFontSize(12);
  doc.text(pdfSafe(schoolName), pageW / 2, 15.5, { align: 'center' });
  doc.setFontSize(9.5);
  doc.text(
    pdfSafe(
      `${lang === 'sw' ? 'MATOKEO YA SHULE' : 'INDIVIDUAL SCHOOL RESULTS'} - ${examName}${periodStr} - ${lang === 'sw' ? 'DARASA LA' : 'CLASS'} ${analysis.className} (${analysis.resolvedYear})`
    ),
    pageW / 2,
    21,
    { align: 'center' }
  );

  const head = [[
    lang === 'sw' ? 'Naf.' : 'Rank',
    lang === 'sw' ? 'Jina la Mwanafunzi' : 'Student Name',
    lang === 'sw' ? 'Jinsia' : 'Sex',
    ...analysis.subjects.map((s) => pdfSafe(translateSubjectShortName(s.shortName, s.name, lang))),
    lang === 'sw' ? 'Jumla' : 'Total',
    lang === 'sw' ? 'Wastani' : 'Avg',
    lang === 'sw' ? 'Dar.' : 'Grd',
  ]];

  const body = rows.map((r) => [
    r.schoolRank ?? 'ABS',
    pdfSafe(r.student.n),
    formatGenderLabel(r.student.x, lang),
    ...analysis.subjects.map((s) => {
      const sc = r.scores[s.key];
      return sc === null || sc === undefined ? 'ABS' : sc;
    }),
    r.total !== null ? r.total : 'ABS',
    r.avg !== null ? r.avg.toFixed(1) : 'ABS',
    r.grade,
  ]);

  autoTable(doc, {
    startY: 25,
    margin: { left: 8, right: 8 },
    head,
    body,
    styles: {
      fontSize: 7.5,
      cellPadding: 1.5,
      textColor: pickWardRgb(bw, [15, 23, 42], [0, 0, 0]),
      ...(bw ? { lineColor: [40, 40, 40], lineWidth: 0.2 } : {}),
    },
    headStyles: {
      fillColor: pickWardRgb(bw, [2, 92, 71], [230, 230, 230]),
      textColor: pickWardRgb(bw, [255, 255, 255], [0, 0, 0]),
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: pickWardRgb(bw, [244, 248, 246], [248, 248, 248]),
    },
  });

  return saveWardPdf(
    doc,
    `Matokeo_${safeFilePart(schoolName)}_Darasa_${analysis.className}_${analysis.examType}_${analysis.resolvedYear}.pdf`
  );
}

// 1B. SCHOOL EVALUATION -> EXCEL
export function exportWardSchoolEvaluationExcel(
  lang: Lang,
  analysis: WardSchoolAnalysisResult
) {
  const wb = XLSX.utils.book_new();
  const schoolName = (analysis.state.set?.shule || analysis.school.name || 'SHULE').toUpperCase();

  const summaryRows = [
    [`TATHMINI YA SHULE — ${schoolName} (DARASA ${analysis.className} - ${analysis.resolvedYear})`],
    [],
    ['Kipengele', 'Jina la Mwanafunzi', 'Jinsia', 'Jumla', 'Wastani', 'Daraja'],
    analysis.bestOverall
      ? [
          lang === 'sw' ? 'Mwanafunzi Bora wa Jumla' : 'Overall Best Student',
          analysis.bestOverall.student.n,
          formatGenderLabel(analysis.bestOverall.student.x, lang),
          analysis.bestOverall.total,
          Number(analysis.bestOverall.avg.toFixed(1)),
          analysis.bestOverall.grade,
        ]
      : ['Mwanafunzi Bora wa Jumla', '—', '', '', '', ''],
    analysis.bestBoy
      ? [
          lang === 'sw' ? 'Mvulana Bora' : 'Best Boy',
          analysis.bestBoy.student.n,
          'Me',
          analysis.bestBoy.total,
          Number(analysis.bestBoy.avg.toFixed(1)),
          analysis.bestBoy.grade,
        ]
      : ['Mvulana Bora', '—', '', '', '', ''],
    analysis.bestGirl
      ? [
          lang === 'sw' ? 'Msichana Bora' : 'Best Girl',
          analysis.bestGirl.student.n,
          'Ke',
          analysis.bestGirl.total,
          Number(analysis.bestGirl.avg.toFixed(1)),
          analysis.bestGirl.grade,
        ]
      : ['Msichana Bora', '—', '', '', '', ''],
    [],
    [
      lang === 'sw' ? 'Jinsia' : 'Gender',
      lang === 'sw' ? 'Waliosajiliwa' : 'Registered',
      lang === 'sw' ? 'Waliofanya' : 'Sat',
      lang === 'sw' ? 'ABS' : 'Absent',
      lang === 'sw' ? 'Waliofaulu (A-C)' : 'Passed (A-C)',
      lang === 'sw' ? 'Waliofeli (D-E)' : 'Failed (D-E)',
      lang === 'sw' ? 'Ufaulu %' : 'Pass %',
      lang === 'sw' ? 'Wastani' : 'Avg',
    ],
    ...analysis.genderBreakdown.map((g) => [
      g.key === 'M' ? 'Me (Wavulana)' : g.key === 'K' ? 'Ke (Wasichana)' : 'Jumla',
      g.registered,
      g.sat,
      g.absent,
      g.passed,
      g.failed,
      g.passPct !== null ? Number(g.passPct.toFixed(1)) : '',
      g.avg !== null ? Number(g.avg.toFixed(1)) : '',
    ]),
  ];

  const ws1 = XLSX.utils.aoa_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, ws1, lang === 'sw' ? 'Jinsia na Bora' : 'Gender and Top');

  const subjRows = [
    lang === 'sw'
      ? ['Somo', 'Waliofanya', 'ABS', 'A', 'B', 'C', 'D', 'E', 'Wastani', 'Ufaulu %', 'Nafasi']
      : ['Subject', 'Sat', 'ABS', 'A', 'B', 'C', 'D', 'E', 'Average', 'Pass %', 'Rank'],
    ...analysis.subjectBreakdown.map((s) => [
      translateSubjectName(s.subject.name, lang),
      s.satCount,
      s.absentCount,
      s.counts.A,
      s.counts.B,
      s.counts.C,
      s.counts.D,
      s.counts.E,
      s.avg !== null ? Number(s.avg.toFixed(1)) : '',
      s.passRate !== null ? Number(s.passRate.toFixed(1)) : '',
      s.rank ?? '—',
    ]),
  ];
  const ws2 = XLSX.utils.aoa_to_sheet(subjRows);
  XLSX.utils.book_append_sheet(wb, ws2, lang === 'sw' ? 'Tathmini ya Masomo' : 'Subject Analysis');

  XLSX.writeFile(
    wb,
    `Tathmini_${safeFilePart(schoolName)}_Darasa_${analysis.className}_${analysis.examType}_${analysis.resolvedYear}.xlsx`
  );
}

// 1B. SCHOOL EVALUATION -> PDF
export function exportWardSchoolEvaluationPdf(
  lang: Lang,
  analysis: WardSchoolAnalysisResult,
  colorMode: PrintColorMode = 'color'
): GeneratedPdfFile {
  const bw = colorMode === 'black';
  const t = TRANSLATIONS[lang];
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const schoolName = (analysis.state.set?.shule || analysis.school.name || 'SHULE').toUpperCase();
  const examName = (t.exams[analysis.examType] || EXAM_TYPES[analysis.examType]).toUpperCase();

  addLogoIfPresent(doc, getSchoolLogo(analysis.state.set), 10, 6, 13, 13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...pickWardRgb(bw, [12, 43, 35], [0, 0, 0]));
  doc.setFontSize(12);
  doc.text(pdfSafe(schoolName), pageW / 2, 13, { align: 'center' });
  doc.setFontSize(9.5);
  doc.text(
    pdfSafe(
      `${lang === 'sw' ? 'TATHMINI YA SHULE' : 'SCHOOL EVALUATION'} - ${examName} - ${lang === 'sw' ? 'DARASA LA' : 'CLASS'} ${analysis.className} (${analysis.resolvedYear})`
    ),
    pageW / 2,
    19,
    { align: 'center' }
  );

  autoTable(doc, {
    startY: 25,
    margin: { left: 10, right: 10 },
    head: [[
      lang === 'sw' ? 'Tuzo' : 'Highlight',
      lang === 'sw' ? 'Jina la Mwanafunzi' : 'Student Name',
      lang === 'sw' ? 'Jinsia' : 'Sex',
      lang === 'sw' ? 'Jumla' : 'Total',
      lang === 'sw' ? 'Wastani' : 'Avg',
      lang === 'sw' ? 'Daraja' : 'Grade',
    ]],
    body: [
      [
        lang === 'sw' ? 'Mwanafunzi Bora wa Jumla' : 'Overall Best Student',
        pdfSafe(analysis.bestOverall?.student.n || '-'),
        analysis.bestOverall ? formatGenderLabel(analysis.bestOverall.student.x, lang) : '-',
        analysis.bestOverall?.total ?? '-',
        analysis.bestOverall ? analysis.bestOverall.avg.toFixed(1) : '-',
        analysis.bestOverall?.grade || '-',
      ],
      [
        lang === 'sw' ? 'Mvulana Bora' : 'Best Boy',
        pdfSafe(analysis.bestBoy?.student.n || '-'),
        'Me',
        analysis.bestBoy?.total ?? '-',
        analysis.bestBoy ? analysis.bestBoy.avg.toFixed(1) : '-',
        analysis.bestBoy?.grade || '-',
      ],
      [
        lang === 'sw' ? 'Msichana Bora' : 'Best Girl',
        pdfSafe(analysis.bestGirl?.student.n || '-'),
        'Ke',
        analysis.bestGirl?.total ?? '-',
        analysis.bestGirl ? analysis.bestGirl.avg.toFixed(1) : '-',
        analysis.bestGirl?.grade || '-',
      ],
    ],
    styles: {
      fontSize: 8.5,
      cellPadding: 2,
      textColor: pickWardRgb(bw, [15, 23, 42], [0, 0, 0]),
      ...(bw ? { lineColor: [40, 40, 40], lineWidth: 0.2 } : {}),
    },
    headStyles: {
      fillColor: pickWardRgb(bw, [2, 92, 71], [230, 230, 230]),
      textColor: pickWardRgb(bw, [255, 255, 255], [0, 0, 0]),
    },
  });

  const afterHighlightsY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 60) + 6;

  autoTable(doc, {
    startY: afterHighlightsY,
    margin: { left: 10, right: 10 },
    head: [[
      lang === 'sw' ? 'Jinsia' : 'Gender',
      lang === 'sw' ? 'Waliosajiliwa' : 'Registered',
      lang === 'sw' ? 'Waliofanya' : 'Sat',
      'ABS',
      lang === 'sw' ? 'Faulu (A-C)' : 'Passed (A-C)',
      lang === 'sw' ? 'Feli (D-E)' : 'Failed (D-E)',
      lang === 'sw' ? 'Ufaulu %' : 'Pass %',
      lang === 'sw' ? 'Wastani' : 'Avg',
    ]],
    body: analysis.genderBreakdown.map((g) => [
      g.key === 'M' ? 'Me' : g.key === 'K' ? 'Ke' : lang === 'sw' ? 'Jumla' : 'Total',
      g.registered,
      g.sat,
      g.absent,
      g.passed,
      g.failed,
      g.passPct !== null ? `${g.passPct.toFixed(1)}%` : '-',
      g.avg !== null ? g.avg.toFixed(1) : '-',
    ]),
    styles: {
      fontSize: 8.5,
      cellPadding: 2,
      textColor: pickWardRgb(bw, [15, 23, 42], [0, 0, 0]),
      ...(bw ? { lineColor: [40, 40, 40], lineWidth: 0.2 } : {}),
    },
    headStyles: {
      fillColor: pickWardRgb(bw, [15, 41, 66], [230, 230, 230]),
      textColor: pickWardRgb(bw, [255, 255, 255], [0, 0, 0]),
    },
  });

  const afterGenderY = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 110) + 6;

  autoTable(doc, {
    startY: afterGenderY,
    margin: { left: 10, right: 10 },
    head: [[
      lang === 'sw' ? 'Somo' : 'Subject',
      lang === 'sw' ? 'Waliofanya' : 'Sat',
      'A', 'B', 'C', 'D', 'E',
      lang === 'sw' ? 'Wastani' : 'Avg',
      lang === 'sw' ? 'Nafasi' : 'Rank',
    ]],
    body: analysis.subjectBreakdown.map((s) => [
      pdfSafe(translateSubjectName(s.subject.name, lang)),
      s.satCount,
      s.counts.A,
      s.counts.B,
      s.counts.C,
      s.counts.D,
      s.counts.E,
      s.avg !== null ? s.avg.toFixed(1) : '-',
      s.rank ?? '-',
    ]),
    styles: {
      fontSize: 8.2,
      cellPadding: 1.8,
      textColor: pickWardRgb(bw, [15, 23, 42], [0, 0, 0]),
      ...(bw ? { lineColor: [40, 40, 40], lineWidth: 0.2 } : {}),
    },
    headStyles: {
      fillColor: pickWardRgb(bw, [2, 92, 71], [230, 230, 230]),
      textColor: pickWardRgb(bw, [255, 255, 255], [0, 0, 0]),
    },
  });

  return saveWardPdf(
    doc,
    `Tathmini_${safeFilePart(schoolName)}_Darasa_${analysis.className}_${analysis.examType}_${analysis.resolvedYear}.pdf`
  );
}

// 2A. ALL WARD RESULTS -> EXCEL
export function exportWardMasterResultsExcel(
  lang: Lang,
  ward: WardOverallAnalysisResult,
  rows: WardStudentRow[],
  headerOverride?: Partial<WardOfficialHeaderLines> | null
) {
  const official = buildWardOfficialHeader(ward, lang, undefined, headerOverride);
  const wardFile = safeFilePart(ward.wardName);
  const headers: (string | number)[] = [
    lang === 'sw' ? 'NAMBA YA MTAHINIWA' : 'CAND. NO.',
    lang === 'sw' ? 'JINSI' : 'SEX',
    lang === 'sw' ? 'JINA LA MWANAFUNZI' : 'STUDENT NAME',
    lang === 'sw' ? 'SHULE' : 'SCHOOL NAME',
    ...ward.subjects.map((s) => translateSubjectShortName(s.shortName, s.name, lang).toUpperCase()),
    lang === 'sw' ? 'JUMLA' : 'TOTAL',
    lang === 'sw' ? 'WASTANI' : 'AVERAGE',
    lang === 'sw' ? 'DARAJA' : 'GRADE',
    lang === 'sw' ? 'NAFASI' : 'RANK',
  ];

  const body = rows.map((r) => [
    formatCandidateNo(r),
    formatGenderLabel(r.student.x, lang),
    r.student.n,
    formatSchoolFilterLabel(r.schoolName),
    ...ward.subjects.map((s) => {
      const sc = r.scores[s.key];
      return sc === null || sc === undefined ? 'ABS' : sc;
    }),
    r.total !== null ? r.total : 'ABS',
    r.avg !== null ? Number(r.avg.toFixed(1)) : 'ABS',
    r.grade,
    r.wardRank ?? 'ABS',
  ]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    [official.councilLine],
    [official.titleLine],
    [official.classYearLine],
    [official.examPeriodLine],
    [],
    headers,
    ...body,
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Matokeo Yote ya Kata');
  XLSX.writeFile(
    wb,
    `Matokeo_Kata_${wardFile}_Darasa_${ward.className}_${ward.examType}_${ward.resolvedYear}.xlsx`
  );
}

// 2A. ALL WARD RESULTS -> PDF
export function exportWardMasterResultsPdf(
  lang: Lang,
  ward: WardOverallAnalysisResult,
  rows: WardStudentRow[],
  headerOverride?: Partial<WardOfficialHeaderLines> | null,
  colorMode: PrintColorMode = 'color'
): GeneratedPdfFile {
  const bw = colorMode === 'black';
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = 297;
  const official = buildWardOfficialHeader(ward, lang, undefined, headerOverride);
  const wardFile = safeFilePart(ward.wardName);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...pickWardRgb(bw, [12, 43, 35], [0, 0, 0]));
  doc.setFontSize(8.5);
  doc.text(pdfSafe(official.councilLine), pageW / 2, 9.5, { align: 'center' });
  doc.setFontSize(12);
  doc.text(pdfSafe(official.titleLine), pageW / 2, 15, { align: 'center' });
  doc.setFontSize(9.5);
  doc.text(pdfSafe(official.classYearLine), pageW / 2, 20, { align: 'center' });
  doc.setFontSize(8.5);
  doc.text(pdfSafe(official.examPeriodLine), pageW / 2, 24.5, { align: 'center' });

  autoTable(doc, {
    startY: 28,
    margin: { left: 6, right: 6 },
    head: [[
      lang === 'sw' ? 'NA. MTAH.' : 'CAND NO.',
      lang === 'sw' ? 'JINSI' : 'SEX',
      lang === 'sw' ? 'JINA LA MWANAFUNZI' : 'STUDENT NAME',
      lang === 'sw' ? 'SHULE' : 'SCHOOL',
      ...ward.subjects.map((s) => pdfSafe(translateSubjectShortName(s.shortName, s.name, lang).toUpperCase())),
      lang === 'sw' ? 'JUMLA' : 'TOTAL',
      lang === 'sw' ? 'WAST.' : 'AVG',
      lang === 'sw' ? 'DAR.' : 'GRD',
      lang === 'sw' ? 'NAF.' : 'RK',
    ]],
    body: rows.map((r) => [
      pdfSafe(formatCandidateNo(r)),
      formatGenderLabel(r.student.x, lang),
      pdfSafe(r.student.n),
      pdfSafe(formatSchoolFilterLabel(r.schoolName)),
      ...ward.subjects.map((s) => {
        const sc = r.scores[s.key];
        return sc === null || sc === undefined ? 'ABS' : sc;
      }),
      r.total !== null ? r.total : 'ABS',
      r.avg !== null ? r.avg.toFixed(1) : 'ABS',
      r.grade,
      r.wardRank ?? 'ABS',
    ]),
    styles: {
      fontSize: 7,
      cellPadding: 1.3,
      textColor: pickWardRgb(bw, [15, 23, 42], [0, 0, 0]),
      ...(bw ? { lineColor: [40, 40, 40], lineWidth: 0.2 } : {}),
    },
    headStyles: {
      fillColor: pickWardRgb(bw, [2, 92, 71], [230, 230, 230]),
      textColor: pickWardRgb(bw, [255, 255, 255], [0, 0, 0]),
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: pickWardRgb(bw, [244, 248, 246], [248, 248, 248]),
    },
  });

  return saveWardPdf(
    doc,
    `Matokeo_Kata_${wardFile}_Darasa_${ward.className}_${ward.examType}_${ward.resolvedYear}.pdf`
  );
}

// 2B. WARD SCHOOL RANKING -> EXCEL
export function exportWardSchoolRankingExcel(
  lang: Lang,
  ward: WardOverallAnalysisResult,
  headerOverride?: Partial<WardOfficialHeaderLines> | null
) {
  const official = buildWardOfficialHeader(
    ward,
    lang,
    lang === 'sw' ? 'MSIMAMO WA SHULE' : 'WARD SCHOOL RANKING',
    headerOverride
  );
  const wardFile = safeFilePart(ward.wardName);
  const grades: GradeLetter[] = ['A', 'B', 'C', 'D', 'E'];

  const headers: (string | number)[] = [
    lang === 'sw' ? 'NAFASI' : 'RANK',
    lang === 'sw' ? 'JINA LA SHULE' : 'SCHOOL NAME',
    lang === 'sw' ? 'WALIOSAJILIWA' : 'REGISTERED',
    lang === 'sw' ? 'WALIOFANYA' : 'SAT',
    'ABS',
    ...ward.subjects.map((s) => `${translateSubjectShortName(s.shortName, s.name, lang).toUpperCase()} AVG`),
    ...grades,
    lang === 'sw' ? 'WASTANI WA SHULE' : 'SCHOOL AVG',
    lang === 'sw' ? 'DARAJA' : 'GRADE',
    lang === 'sw' ? 'UFAULU %' : 'PASS %',
  ];

  const rows = ward.schoolRankings.map((sr) => [
    sr.rank ?? '—',
    sr.schoolName,
    sr.registered,
    sr.sat,
    sr.absent,
    ...ward.subjects.map((s) => {
      const av = sr.subjectAverages[s.key];
      return av !== null && av !== undefined ? Number(av.toFixed(1)) : '—';
    }),
    ...grades.map((g) => sr.gradeCounts[g]),
    sr.overallAvg !== null ? Number(sr.overallAvg.toFixed(1)) : '—',
    sr.overallGrade || '—',
    sr.passPct !== null ? Number(sr.passPct.toFixed(1)) : '—',
  ]);

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    [official.councilLine],
    [official.titleLine],
    [official.classYearLine],
    [official.examPeriodLine],
    [],
    headers,
    ...rows,
  ]);
  XLSX.utils.book_append_sheet(wb, ws, 'Msimamo wa Shule');
  XLSX.writeFile(
    wb,
    `Msimamo_Shule_${wardFile}_Darasa_${ward.className}_${ward.examType}_${ward.resolvedYear}.xlsx`
  );
}

// 2B. WARD SCHOOL RANKING -> PDF
export function exportWardSchoolRankingPdf(
  lang: Lang,
  ward: WardOverallAnalysisResult,
  headerOverride?: Partial<WardOfficialHeaderLines> | null,
  colorMode: PrintColorMode = 'color'
): GeneratedPdfFile {
  const bw = colorMode === 'black';
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = 297;
  const official = buildWardOfficialHeader(
    ward,
    lang,
    lang === 'sw' ? 'MSIMAMO WA SHULE' : 'WARD SCHOOL RANKING',
    headerOverride
  );
  const wardFile = safeFilePart(ward.wardName);
  const grades: GradeLetter[] = ['A', 'B', 'C', 'D', 'E'];

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...pickWardRgb(bw, [12, 43, 35], [0, 0, 0]));
  doc.setFontSize(8.5);
  doc.text(pdfSafe(official.councilLine), pageW / 2, 9.5, { align: 'center' });
  doc.setFontSize(12);
  doc.text(pdfSafe(official.titleLine), pageW / 2, 15, { align: 'center' });
  doc.setFontSize(9.5);
  doc.text(pdfSafe(official.classYearLine), pageW / 2, 20, { align: 'center' });
  doc.setFontSize(8.5);
  doc.text(pdfSafe(official.examPeriodLine), pageW / 2, 24.5, { align: 'center' });

  autoTable(doc, {
    startY: 28,
    margin: { left: 6, right: 6 },
    head: [[
      lang === 'sw' ? 'NAF.' : 'RK',
      lang === 'sw' ? 'JINA LA SHULE' : 'SCHOOL NAME',
      lang === 'sw' ? 'FANYA' : 'SAT',
      'ABS',
      ...ward.subjects.map((s) => pdfSafe(translateSubjectShortName(s.shortName, s.name, lang).toUpperCase())),
      ...grades,
      lang === 'sw' ? 'WASTANI' : 'AVG',
      lang === 'sw' ? 'UFAULU %' : 'PASS %',
    ]],
    body: ward.schoolRankings.map((sr) => [
      sr.rank ?? '-',
      pdfSafe(sr.schoolName),
      sr.sat,
      sr.absent,
      ...ward.subjects.map((s) => {
        const av = sr.subjectAverages[s.key];
        return av !== null && av !== undefined ? av.toFixed(1) : '-';
      }),
      ...grades.map((g) => sr.gradeCounts[g]),
      sr.overallAvg !== null ? sr.overallAvg.toFixed(1) : '-',
      sr.passPct !== null ? `${sr.passPct.toFixed(1)}%` : '-',
    ]),
    styles: {
      fontSize: 7.5,
      cellPadding: 1.5,
      textColor: pickWardRgb(bw, [15, 23, 42], [0, 0, 0]),
      ...(bw ? { lineColor: [40, 40, 40], lineWidth: 0.2 } : {}),
    },
    headStyles: {
      fillColor: pickWardRgb(bw, [2, 92, 71], [230, 230, 230]),
      textColor: pickWardRgb(bw, [255, 255, 255], [0, 0, 0]),
      fontStyle: 'bold',
    },
    alternateRowStyles: {
      fillColor: pickWardRgb(bw, [244, 248, 246], [248, 248, 248]),
    },
  });

  return saveWardPdf(
    doc,
    `Msimamo_Shule_${wardFile}_Darasa_${ward.className}_${ward.examType}_${ward.resolvedYear}.pdf`
  );
}

// 2C. WARD EVALUATION -> EXCEL
export function exportWardEvaluationExcel(
  lang: Lang,
  ward: WardOverallAnalysisResult,
  headerOverride?: Partial<WardOfficialHeaderLines> | null
) {
  const wb = XLSX.utils.book_new();
  const official = buildWardOfficialHeader(
    ward,
    lang,
    lang === 'sw' ? 'TATHMINI YA MATOKEO YA KATA' : 'WARD EVALUATION REPORT',
    headerOverride
  );
  const wardFile = safeFilePart(ward.wardName);

  const sheet1 = [
    [official.councilLine],
    [official.titleLine],
    [official.classYearLine],
    [official.examPeriodLine],
    [],
    ['TUZO ZA KATA', 'JINA LA MWANAFUNZI', 'SHULE', 'JINSI', 'JUMLA', 'WASTANI', 'DARAJA'],
    ward.bestOverall
      ? [
          'Mwanafunzi wa Kwanza wa Kata',
          ward.bestOverall.student.n,
          ward.bestOverall.schoolName,
          formatGenderLabel(ward.bestOverall.student.x, lang),
          ward.bestOverall.total,
          Number(ward.bestOverall.avg.toFixed(1)),
          ward.bestOverall.grade,
        ]
      : ['Mwanafunzi wa Kwanza wa Kata', '—', '', '', '', '', ''],
    ward.bestBoy
      ? [
          'Mvulana wa Kwanza wa Kata',
          ward.bestBoy.student.n,
          ward.bestBoy.schoolName,
          'ME',
          ward.bestBoy.total,
          Number(ward.bestBoy.avg.toFixed(1)),
          ward.bestBoy.grade,
        ]
      : ['Mvulana wa Kwanza wa Kata', '—', '', '', '', '', ''],
    ward.bestGirl
      ? [
          'Msichana wa Kwanza wa Kata',
          ward.bestGirl.student.n,
          ward.bestGirl.schoolName,
          'KE',
          ward.bestGirl.total,
          Number(ward.bestGirl.avg.toFixed(1)),
          ward.bestGirl.grade,
        ]
      : ['Msichana wa Kwanza wa Kata', '—', '', '', '', '', ''],
    [],
    [lang === 'sw' ? 'KUMI BORA WA KATA (TOP 10)' : 'WARD TOP 10 STUDENTS'],
    lang === 'sw'
      ? ['NAFASI', 'JINA LA MWANAFUNZI', 'SHULE', 'JINSI', 'JUMLA', 'WASTANI', 'DARAJA']
      : ['RANK', 'STUDENT NAME', 'SCHOOL', 'SEX', 'TOTAL', 'AVERAGE', 'GRADE'],
    ...ward.top10.map((st) => [
      st.wardRank ?? '',
      st.student.n,
      st.schoolName,
      formatGenderLabel(st.student.x, lang),
      st.total,
      Number(st.avg.toFixed(1)),
      st.grade,
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheet1), lang === 'sw' ? 'Wanafunzi Bora Kata' : 'Ward Top Students');

  const sheet2 = [
    [lang === 'sw' ? 'UCHAMBUZI WA JINSI KATA' : 'WARD GENDER ANALYSIS'],
    lang === 'sw'
      ? ['JINSI', 'WALIOSAJILIWA', 'WALIOFANYA', 'ABS', 'WALIOFAULU (A-C)', 'UFAULU %', 'WALIOFELI (D-E)', 'FELI %', 'WASTANI']
      : ['GENDER', 'REGISTERED', 'SAT', 'ABS', 'PASSED (A-C)', 'PASS %', 'FAILED (D-E)', 'FAIL %', 'AVERAGE'],
    ...ward.wardGenderBreakdown.map((g) => [
      lang === 'sw'
        ? (g.key === 'M' ? 'ME (Wavulana)' : g.key === 'K' ? 'KE (Wasichana)' : 'Jumla')
        : (g.key === 'M' ? 'M (Boys)' : g.key === 'K' ? 'F (Girls)' : 'Total'),
      g.registered,
      g.sat,
      g.absent,
      g.passed,
      g.passPct !== null ? Number(g.passPct.toFixed(1)) : '',
      g.failed,
      g.failPct !== null ? Number(g.failPct.toFixed(1)) : '',
      g.avg !== null ? Number(g.avg.toFixed(1)) : '',
    ]),
    [],
    [lang === 'sw' ? 'UFANISI WA MASOMO KATA' : 'WARD SUBJECT PERFORMANCE'],
    lang === 'sw'
      ? ['SOMO', 'WALIOFANYA', 'ABS', 'A', 'B', 'C', 'D', 'E', 'WASTANI WA KATA', 'UFAULU %', 'NAFASI']
      : ['SUBJECT', 'SAT', 'ABS', 'A', 'B', 'C', 'D', 'E', 'WARD AVG', 'PASS %', 'RANK'],
    ...ward.wardSubjectPerformance.map((s) => [
      translateSubjectName(s.subject.name, lang),
      s.satCount,
      s.absentCount,
      s.counts.A,
      s.counts.B,
      s.counts.C,
      s.counts.D,
      s.counts.E,
      s.avg !== null ? Number(s.avg.toFixed(1)) : '',
      s.passRate !== null ? Number(s.passRate.toFixed(1)) : '',
      s.rank ?? '—',
    ]),
  ];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheet2), lang === 'sw' ? 'Jinsia na Masomo Kata' : 'Ward Gender & Subjects');

  XLSX.writeFile(
    wb,
    `Tathmini_Kata_${wardFile}_Darasa_${ward.className}_${ward.examType}_${ward.resolvedYear}.xlsx`
  );
}

// 2C. WARD EVALUATION -> PDF
export function exportWardEvaluationPdf(
  lang: Lang,
  ward: WardOverallAnalysisResult,
  headerOverride?: Partial<WardOfficialHeaderLines> | null,
  colorMode: PrintColorMode = 'color'
): GeneratedPdfFile {
  const bw = colorMode === 'black';
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const official = buildWardOfficialHeader(
    ward,
    lang,
    lang === 'sw' ? 'TATHMINI YA MATOKEO YA KATA' : 'WARD EVALUATION REPORT',
    headerOverride
  );
  const wardFile = safeFilePart(ward.wardName);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...pickWardRgb(bw, [12, 43, 35], [0, 0, 0]));
  doc.setFontSize(8.5);
  doc.text(pdfSafe(official.councilLine), pageW / 2, 9.5, { align: 'center' });
  doc.setFontSize(11.5);
  doc.text(pdfSafe(official.titleLine), pageW / 2, 15, { align: 'center' });
  doc.setFontSize(9.2);
  doc.text(pdfSafe(official.classYearLine), pageW / 2, 20, { align: 'center' });
  doc.setFontSize(8.3);
  doc.text(pdfSafe(official.examPeriodLine), pageW / 2, 24.5, { align: 'center' });

  autoTable(doc, {
    startY: 28,
    margin: { left: 10, right: 10 },
    head: [[
      lang === 'sw' ? 'TUZO YA KATA' : 'WARD SPOTLIGHT',
      lang === 'sw' ? 'JINA' : 'NAME',
      lang === 'sw' ? 'SHULE' : 'SCHOOL',
      lang === 'sw' ? 'JUMLA' : 'TOTAL',
      lang === 'sw' ? 'WASTANI' : 'AVG',
      lang === 'sw' ? 'DARAJA' : 'GRD',
    ]],
    body: [
      [
        lang === 'sw' ? 'Mwanafunzi wa Kwanza wa Kata' : '1st Overall in Ward',
        pdfSafe(ward.bestOverall?.student.n || '-'),
        pdfSafe(ward.bestOverall?.schoolName || '-'),
        ward.bestOverall?.total ?? '-',
        ward.bestOverall ? ward.bestOverall.avg.toFixed(1) : '-',
        ward.bestOverall?.grade || '-',
      ],
      [
        lang === 'sw' ? 'Mvulana wa Kwanza' : '1st Boy in Ward',
        pdfSafe(ward.bestBoy?.student.n || '-'),
        pdfSafe(ward.bestBoy?.schoolName || '-'),
        ward.bestBoy?.total ?? '-',
        ward.bestBoy ? ward.bestBoy.avg.toFixed(1) : '-',
        ward.bestBoy?.grade || '-',
      ],
      [
        lang === 'sw' ? 'Msichana wa Kwanza' : '1st Girl in Ward',
        pdfSafe(ward.bestGirl?.student.n || '-'),
        pdfSafe(ward.bestGirl?.schoolName || '-'),
        ward.bestGirl?.total ?? '-',
        ward.bestGirl ? ward.bestGirl.avg.toFixed(1) : '-',
        ward.bestGirl?.grade || '-',
      ],
    ],
    styles: {
      fontSize: 8,
      cellPadding: 1.8,
      textColor: pickWardRgb(bw, [15, 23, 42], [0, 0, 0]),
      ...(bw ? { lineColor: [40, 40, 40], lineWidth: 0.2 } : {}),
    },
    headStyles: {
      fillColor: pickWardRgb(bw, [2, 92, 71], [230, 230, 230]),
      textColor: pickWardRgb(bw, [255, 255, 255], [0, 0, 0]),
    },
  });

  const yAfterSpot = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 55) + 5;

  autoTable(doc, {
    startY: yAfterSpot,
    margin: { left: 10, right: 10 },
    head: [[
      lang === 'sw' ? 'NAF.' : 'RK',
      lang === 'sw' ? 'KUMI BORA WA KATA' : 'WARD TOP 10 STUDENT',
      lang === 'sw' ? 'SHULE' : 'SCHOOL',
      'JINSI',
      lang === 'sw' ? 'JUMLA' : 'TOTAL',
      lang === 'sw' ? 'WAST.' : 'AVG',
      'DAR.',
    ]],
    body: ward.top10.map((st) => [
      st.wardRank ?? '-',
      pdfSafe(st.student.n),
      pdfSafe(st.schoolName),
      formatGenderLabel(st.student.x, lang),
      st.total,
      st.avg.toFixed(1),
      st.grade,
    ]),
    styles: {
      fontSize: 7.8,
      cellPadding: 1.5,
      textColor: pickWardRgb(bw, [15, 23, 42], [0, 0, 0]),
      ...(bw ? { lineColor: [40, 40, 40], lineWidth: 0.2 } : {}),
    },
    headStyles: {
      fillColor: pickWardRgb(bw, [15, 41, 66], [230, 230, 230]),
      textColor: pickWardRgb(bw, [255, 255, 255], [0, 0, 0]),
    },
  });

  const yAfterTop10 = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 120) + 5;

  autoTable(doc, {
    startY: yAfterTop10,
    margin: { left: 10, right: 10 },
    head: [[
      lang === 'sw' ? 'JINSI' : 'GENDER',
      lang === 'sw' ? 'SAJILI' : 'REG',
      lang === 'sw' ? 'FANYA' : 'SAT',
      'ABS',
      lang === 'sw' ? 'FAULU (A-C)' : 'PASS (A-C)',
      lang === 'sw' ? 'FELI (D-E)' : 'FAIL (D-E)',
      lang === 'sw' ? 'UFAULU %' : 'PASS %',
    ]],
    body: ward.wardGenderBreakdown.map((g) => [
      lang === 'sw'
        ? (g.key === 'M' ? 'ME' : g.key === 'K' ? 'KE' : 'Jumla')
        : (g.key === 'M' ? 'M' : g.key === 'K' ? 'F' : 'Total'),
      g.registered,
      g.sat,
      g.absent,
      g.passed,
      g.failed,
      g.passPct !== null ? `${g.passPct.toFixed(1)}%` : '-',
    ]),
    styles: {
      fontSize: 8,
      cellPadding: 1.7,
      textColor: pickWardRgb(bw, [15, 23, 42], [0, 0, 0]),
      ...(bw ? { lineColor: [40, 40, 40], lineWidth: 0.2 } : {}),
    },
    headStyles: {
      fillColor: pickWardRgb(bw, [2, 92, 71], [230, 230, 230]),
      textColor: pickWardRgb(bw, [255, 255, 255], [0, 0, 0]),
    },
  });

  const yAfterGender = ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 165) + 5;

  autoTable(doc, {
    startY: yAfterGender,
    margin: { left: 10, right: 10 },
    head: [[
      lang === 'sw' ? 'SOMO' : 'SUBJECT',
      lang === 'sw' ? 'FANYA' : 'SAT',
      'A', 'B', 'C', 'D', 'E',
      lang === 'sw' ? 'WASTANI' : 'WARD AVG',
      lang === 'sw' ? 'NAFASI' : 'RANK',
    ]],
    body: ward.wardSubjectPerformance.map((s) => [
      pdfSafe(translateSubjectName(s.subject.name, lang)),
      s.satCount,
      s.counts.A,
      s.counts.B,
      s.counts.C,
      s.counts.D,
      s.counts.E,
      s.avg !== null ? s.avg.toFixed(1) : '-',
      s.rank ?? '-',
    ]),
    styles: {
      fontSize: 7.8,
      cellPadding: 1.5,
      textColor: pickWardRgb(bw, [15, 23, 42], [0, 0, 0]),
      ...(bw ? { lineColor: [40, 40, 40], lineWidth: 0.2 } : {}),
    },
    headStyles: {
      fillColor: pickWardRgb(bw, [15, 41, 66], [230, 230, 230]),
      textColor: pickWardRgb(bw, [255, 255, 255], [0, 0, 0]),
    },
  });

  return saveWardPdf(
    doc,
    `Tathmini_Kata_${wardFile}_Darasa_${ward.className}_${ward.examType}_${ward.resolvedYear}.pdf`
  );
}
