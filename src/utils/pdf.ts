import jsPDF from 'jspdf';
import autoTable, { RowInput } from 'jspdf-autotable';
import {
  ComputedStudentResult,
  GenderStats,
  GradeLetter,
  SchoolState,
  SubjectAnalytics,
  SubjectItem,
} from '../types/school';
import {
  GRADE_COMMENTS,
  GRADE_LONG_COMMENTS,
  computeGenderStats,
  computeSubjectAnalytics,
  getActiveGrades,
  getActiveSubjectsForClass,
  getAutomatedGeneralProgress,
  getAutomatedReportComment,
  getGrade,
  getPassingGrades,
  getSchoolLogo,
  makeExamKey,
  translateSubjectName,
  translateSubjectShortName,
} from './grading';
import {
  computePreviousExamTrend,
  formatAttendanceText,
  getConductLabel,
} from './academics';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { buildClassRegNoMap } from './studentNumbering';
import {
  AnalyticsFormatConfig,
  PaperOrientation,
  getAnalyticsFontOption,
  getAnalyticsPaperOption,
} from './analyticsFormat';

type RgbTuple = [number, number, number];
function pickColor(bw: boolean, color: RgbTuple, mono: RgbTuple): RgbTuple {
  return bw ? mono : color;
}
import {
  formatCouncilHeader,
  formatCurrentDateDDMMYYYY,
  formatResultsHeading,
  formatSchoolNameHeader,
} from './text';

export interface GeneratedPdfFile {
  url: string;
  filename: string;
}

function savePdfDocument(doc: jsPDF, filename: string): GeneratedPdfFile {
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
      // Caller can still present direct link using returned { url, filename }
    }
  }

  return { url, filename };
}

const GRADE_COMMENTS_EN: Record<GradeLetter, string> = {
  A: 'Excellent',
  B: 'Very Good',
  C: 'Good',
  D: 'Satisfactory',
  E: 'Needs Improvement',
  F: 'Fail',
};

const GRADE_LONG_COMMENTS_EN: Record<GradeLetter, string> = {
  A: 'Outstanding academic performance. Keep up the excellent effort.',
  B: 'Very good performance. A little more focus will reach Grade A.',
  C: 'Good progress. Continue practicing in challenging subjects.',
  D: 'Satisfactory work. Closer follow-up and extra revision are advised.',
  E: 'Below expectations. Urgent collaboration between teacher and parent is needed.',
  F: 'Critically below expectations. Immediate intervention by teacher and parent is required.',
};

/**
 * Strip characters outside WinAnsi so standard jsPDF Helvetica renders cleanly
 * without garbled glyphs.
 */
function pdfSafe(text: string): string {
  return text
    .replace(/[—–]/g, '-')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/→/g, '->')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '');
}

function drawDottedLine(doc: jsPDF, x1: number, y1: number, x2: number, y2: number) {
  doc.setDrawColor(40, 40, 40);
  doc.setLineWidth(0.22);
  doc.setLineDashPattern([0.7, 0.9], 0);
  doc.line(x1, y1, x2, y2);
  doc.setLineDashPattern([], 0);
}

function drawScissorsMark(doc: jsPDF, x: number, y: number) {
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.3);
  doc.circle(x + 1.1, y - 0.9, 0.75, 'S');
  doc.circle(x + 1.1, y + 0.9, 0.75, 'S');
  doc.line(x + 1.7, y - 0.6, x + 4.4, y + 0.8);
  doc.line(x + 1.7, y + 0.6, x + 4.4, y - 0.8);
}

function addSignatureImage(
  doc: jsPDF,
  dataUrl: string | undefined,
  x: number,
  yBottom: number,
  maxW: number,
  maxH: number
) {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return;
  try {
    const props = doc.getImageProperties(dataUrl);
    const ratio = Math.min(maxW / props.width, maxH / props.height);
    const w = Math.max(4, props.width * ratio);
    const h = Math.max(2, props.height * ratio);
    const format = dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg') ? 'JPEG' : 'PNG';
    const xCentered = x + (maxW - w) / 2;
    doc.addImage(dataUrl, format, xCentered, yBottom - h - 0.5, w, h);
  } catch {
    // Ignore malformed image data URL
  }
}

function addLogoImage(
  doc: jsPDF,
  dataUrl: string | undefined,
  x: number,
  y: number,
  maxW: number,
  maxH: number
) {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return;
  try {
    const props = doc.getImageProperties(dataUrl);
    const ratio = Math.min(maxW / props.width, maxH / props.height);
    const w = Math.max(4, props.width * ratio);
    const h = Math.max(4, props.height * ratio);
    const format = dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg') ? 'JPEG' : 'PNG';
    const xCentered = x + (maxW - w) / 2;
    const yCentered = y + (maxH - h) / 2;
    doc.addImage(dataUrl, format, xCentered, yCentered, w, h);
  } catch {
    // Ignore malformed logo image
  }
}

function drawStampBox(
  doc: jsPDF,
  dataUrl: string | undefined,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  bw: boolean,
  pdfFont: string
) {
  const hasValidImage =
    typeof dataUrl === 'string' && /^data:image\/(png|jpeg|jpg);base64,/i.test(dataUrl);
  if (hasValidImage) {
    try {
      const props = doc.getImageProperties(dataUrl);
      const pad = 1;
      const ratio = Math.min((w - pad * 2) / props.width, (h - pad * 2) / props.height);
      const iw = Math.max(4, props.width * ratio);
      const ih = Math.max(4, props.height * ratio);
      const format = dataUrl.includes('image/jpeg') || dataUrl.includes('image/jpg') ? 'JPEG' : 'PNG';
      const xCentered = x + (w - iw) / 2;
      const yCentered = y + (h - ih) / 2;
      doc.addImage(dataUrl, format, xCentered, yCentered, iw, ih);
      return;
    } catch {
      // Fallback to bordered empty box below if image fails to decode
    }
  }
  doc.setDrawColor(...pickColor(bw, [100, 116, 139], [60, 60, 60]));
  doc.setLineWidth(0.3);
  doc.setLineDashPattern([1.2, 1.0], 0);
  doc.roundedRect(x, y, w, h, 1.2, 1.2, 'S');
  doc.setLineDashPattern([], 0);
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(5.5);
  doc.setTextColor(...pickColor(bw, [100, 116, 139], [60, 60, 60]));
  const lines = doc.splitTextToSize(pdfSafe(label), w - 3);
  const startTextY = y + h / 2 - ((lines.length - 1) * 2.2) / 2 + 0.8;
  doc.text(lines.slice(0, 3), x + w / 2, startTextY, { align: 'center' });
}

export function exportReportsPdf(
  lang: Lang,
  state: SchoolState,
  reports: ComputedStudentResult[],
  totalGraded: number,
  format?: AnalyticsFormatConfig,
  qrDataUrls?: Record<number, string>
): GeneratedPdfFile | null {
  if (reports.length === 0) return null;

  const t = TRANSLATIONS[lang];
  const fontOpt = getAnalyticsFontOption(format?.fontFamily);
  const paperOpt = getAnalyticsPaperOption(format?.paperSize || 'A5');
  const bw = (format?.colorMode || 'color') === 'black';
  const pdfFont = fontOpt.pdfFont;
  const requestedSize = format?.fontSize ?? 12;
  const fontScale = Math.max(0.7, Math.min(1.65, requestedSize / 12));
  const fs = (base: number) => Number((base * fontScale).toFixed(2));

  const activeSubjects = getActiveSubjectsForClass(state.subj, state.ui.c);
  const examKey = makeExamKey(state.set.mwaka, state.ui.e, state.ui.k, state.ui.c);
  const examRemarks = state.remarks[examKey] || {};
  const trendSummary = computePreviousExamTrend(state, state.ui.c, examKey, reports, lang);
  const termDisplay = state.ui.k
    ? `${t.exams[state.ui.e]} (${state.ui.k})`
    : t.exams[state.ui.e];

  const regionHeaderText = formatCouncilHeader(
    state.set.hal,
    state.set.mkoa,
    '',
    state.set.councilType,
    lang
  );

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paperOpt.pdfFormat,
  });
  doc.setDisplayMode('fullpage', 'single');
  doc.viewerPreferences({
    PrintScaling: 'None',
    PickTrayByPDFSize: true,
    FitWindow: true,
    CenterWindow: true,
    DisplayDocTitle: true,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = Math.max(4.5, Math.min(10, pageW * 0.038));
  const contentW = pageW - marginX * 2;
  const dense = activeSubjects.length >= 9;
  const extraDense = activeSubjects.length >= 12;

  reports.forEach((r, idx) => {
    if (idx > 0) {
      doc.addPage(paperOpt.pdfFormat, 'portrait');
    }

    const stuRemark = examRemarks[r.s.id] || {};
    const gradeWordMap = lang === 'sw' ? GRADE_COMMENTS : GRADE_COMMENTS_EN;

    const isPassed =
      r.s.c === 'IV' || state.ui.c === 'IV'
        ? r.g === 'A' || r.g === 'B' || r.g === 'C' || r.g === 'D'
        : r.passed;
    const defaultTeacherRemark = r.g
      ? getAutomatedReportComment(r.g, state.set.teacherCommentTemplates, lang)
      : '';
    const defaultHeadRemark = r.g
      ? getAutomatedReportComment(r.g, state.set.headCommentTemplates, lang)
      : isPassed
      ? lang === 'sw'
        ? 'Hongera kwa matokeo mazuri. Endelea kujitahidi zaidi.'
        : 'Congratulations on good results. Keep working hard.'
      : lang === 'sw'
      ? 'Ongeza juhudi katika masomo yako na fanya mazoezi ya kutosha.'
      : 'Put more effort into your studies and practice regularly.';

    const teacherCommentText = defaultTeacherRemark;
    const headCommentText = defaultHeadRemark;
    const generalProgressText = getAutomatedGeneralProgress(r.g, lang, {
      scores: r.sc,
      subjects: activeSubjects,
      thresholds: state.set.thresholds,
      gradeSystem: state.set.gradeSystem || 'A-E',
    });
    const overallPerfText = r.g
      ? `${gradeWordMap[r.g]} (${r.g} - ${r.a !== null ? r.a.toFixed(1) : '-'})`
      : '-';

    const classRegMap = buildClassRegNoMap(
      state.stu.filter((s) => s.c === state.ui.c),
      state.set.regNo
    );
    const admissionNo =
      (classRegMap.get(r.s.id) && classRegMap.get(r.s.id) !== '-'
        ? classRegMap.get(r.s.id)
        : '') ||
      r.s.regNo ||
      `PS-${String(r.s.id).padStart(3, '0')}`;
    const currentClassTeacherName = state.set.teacherNames?.[state.ui.c] || '';
    const currentClassTeacherSignature = state.set.teacherSignatures?.[state.ui.c];
    const parentPhoneText = stuRemark.parentPhone ?? r.s.phone ?? '';
    const reopeningNoteText =
      state.set.reopeningNote !== undefined && state.set.reopeningNote !== ''
        ? state.set.reopeningNote
        : t.reports.defaultReopeningNote;

    let y = 6;

    // 1. MODERN INSTITUTIONAL HEADER
    doc.setDrawColor(...pickColor(bw, [200, 151, 43], [0, 0, 0])); // Warm gold top hairline or crisp black
    doc.setLineWidth(0.55);
    doc.line(marginX, 3.8, pageW - marginX, 3.8);

    const schoolLogo = getSchoolLogo(state.set);
    if (schoolLogo) {
      addLogoImage(doc, schoolLogo, marginX, 4.8, 11.5, 11.5);
    }

    doc.setTextColor(...pickColor(bw, [71, 85, 105], [30, 30, 30]));
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(fs(7.6));
    doc.text(
      pdfSafe(
        regionHeaderText ||
          (lang === 'sw' ? '[MKOA / HALMASHAURI]' : '[REGION & COUNCIL]')
      ),
      pageW / 2,
      y + 1.5,
      { align: 'center' }
    );

    y += 5.2;
    doc.setTextColor(...pickColor(bw, [12, 43, 35], [0, 0, 0]));
    doc.setFontSize(fs(10.2));
    doc.text(
      pdfSafe(
        state.set.shule
          ? formatSchoolNameHeader(
              state.set.shule,
              lang === 'sw' ? 'SHULE YA MSINGI' : 'PRIMARY SCHOOL',
              lang
            )
          : lang === 'sw'
          ? '[JINA LA SHULE]'
          : '[SCHOOL NAME]'
      ),
      pageW / 2,
      y,
      { align: 'center' }
    );

    y += 2;
    const titleBannerW = Math.min(contentW * 0.72, 96);
    if (bw) {
      doc.setFillColor(232, 232, 232);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.3);
      doc.roundedRect((pageW - titleBannerW) / 2, y, titleBannerW, 4.8, 0.8, 0.8, 'FD');
      doc.setTextColor(0, 0, 0);
    } else {
      doc.setFillColor(12, 43, 35);
      doc.roundedRect((pageW - titleBannerW) / 2, y, titleBannerW, 4.8, 0.8, 0.8, 'F');
      doc.setTextColor(255, 255, 255);
    }
    doc.setFontSize(fs(7.8));
    doc.text(pdfSafe(t.reports.reportTitle), pageW / 2, y + 3.4, { align: 'center' });

    y += 7.4;
    const reportSubtitle = formatResultsHeading(
      t.exams[state.ui.e],
      state.ui.k,
      state.ui.c,
      state.set.mwaka,
      lang,
      state.ui.e
    );
    doc.setTextColor(12, 43, 35);
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(fs(6.6));
    doc.text(pdfSafe(reportSubtitle), pageW / 2, y, { align: 'center' });

    y += 3.1;
    doc.setTextColor(51, 65, 85);
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(fs(6.8));
    const metaParts = [
      `${t.reports.academicYearLabel}: ${state.set.mwaka}`,
      `${t.reports.termLabel}: ${termDisplay.toUpperCase()}`,
      state.set.tareheYaRipoti
        ? `${t.reports.reportDateLabel}: ${state.set.tareheYaRipoti.toUpperCase()}`
        : '',
    ]
      .filter(Boolean)
      .join('   |   ');
    doc.text(pdfSafe(metaParts), pageW / 2, y, { align: 'center' });

    y += 1.8;
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.3);
    doc.line(marginX, y, pageW - marginX, y);

    // 2. STRUCTURED STUDENT IDENTITY BOX
    y += 2;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.roundedRect(marginX, y, contentW, 11.2, 1.0, 1.0, 'FD');

    const row1Y = y + 4.1;
    doc.setFontSize(fs(7.4));
    doc.setFont(pdfFont, 'bold');
    doc.setTextColor(71, 85, 105);
    const nameLbl = lang === 'sw' ? 'JINA LA MWANAFUNZI:' : 'STUDENT NAME:';
    const admLbl = lang === 'sw' ? 'USAJILI:' : 'ADM NO:';
    doc.text(nameLbl, marginX + 2.2, row1Y);
    const nameValX = marginX + 2.2 + doc.getTextWidth(nameLbl) + 1.5;
    const admBlockX = pageW - marginX - Math.min(44, contentW * 0.28);
    doc.setTextColor(12, 43, 35);
    doc.text(pdfSafe(r.s.n.toUpperCase()).slice(0, 34), nameValX, row1Y);

    doc.setTextColor(71, 85, 105);
    doc.text(admLbl, admBlockX, row1Y);
    const admValX = admBlockX + doc.getTextWidth(admLbl) + 1.5;
    doc.setTextColor(12, 43, 35);
    doc.setFont('times', 'bold');
    doc.text(pdfSafe(admissionNo), admValX, row1Y);
    doc.setFont(pdfFont, 'bold');

    doc.setDrawColor(226, 232, 240);
    doc.line(marginX + 2, y + 5.8, pageW - marginX - 2, y + 5.8);

    const row2Y = y + 9.4;
    doc.setFontSize(fs(7));
    doc.setTextColor(71, 85, 105);
    const clsLbl = lang === 'sw' ? 'DARASA:' : 'CLASS:';
    const yrLbl = lang === 'sw' ? 'MWAKA:' : 'YEAR:';
    const termLbl = lang === 'sw' ? 'MTIHANI:' : 'EXAM:';

    doc.text(clsLbl, marginX + 2.2, row2Y);
    doc.setTextColor(12, 43, 35);
    doc.text(pdfSafe(state.ui.c), marginX + 2.2 + doc.getTextWidth(clsLbl) + 1.5, row2Y);

    const yrX = marginX + contentW * 0.265;
    doc.setTextColor(71, 85, 105);
    doc.text(yrLbl, yrX, row2Y);
    doc.setTextColor(12, 43, 35);
    doc.text(String(state.set.mwaka), yrX + doc.getTextWidth(yrLbl) + 1.5, row2Y);

    const trmX = marginX + contentW * 0.485;
    doc.setTextColor(71, 85, 105);
    doc.text(termLbl, trmX, row2Y);
    doc.setTextColor(12, 43, 35);
    doc.text(
      pdfSafe(termDisplay.toUpperCase()).slice(0, 32),
      trmX + doc.getTextWidth(termLbl) + 1.5,
      row2Y
    );

    // 3. DYNAMIC SUBJECTS TABLE
    y += 13;
    const bodyRows: RowInput[] =
      activeSubjects.length === 0
        ? [[{ content: pdfSafe(t.markEntry.noSubjectsTitle), colSpan: 4, styles: { halign: 'center' } }]]
        : activeSubjects.map((sub) => {
            const val = r.sc[sub.id];
            const g =
              val != null
                ? getGrade(val, state.set.thresholds, state.set.gradeSystem || 'A-E')
                : '';
            const pos = r.sp[sub.id] ? String(r.sp[sub.id]) : '-';
            return [
              pdfSafe(translateSubjectName(sub.name, lang).toUpperCase()),
              val != null ? String(val) : '-',
              g || '-',
              pos,
            ];
          });

    const footBg = pickColor(bw, [238, 245, 241], [242, 242, 242]);
    const footInk = pickColor(bw, [12, 43, 35], [0, 0, 0]);
    const footMuted = pickColor(bw, [51, 65, 85], [30, 30, 30]);
    const footAlt = pickColor(bw, [248, 250, 252], [248, 248, 248]);

    const footRows: RowInput[] = [
      [
        {
          content: pdfSafe(t.reports.totalMarks.toUpperCase()),
          styles: { fontStyle: 'bold', fillColor: footBg, textColor: footInk },
        },
        {
          content: r.n > 0 ? String(r.t) : '-',
          styles: { halign: 'center', fontStyle: 'bold', fillColor: footBg, textColor: footInk },
        },
        {
          content: pdfSafe(`${t.reports.subjectsTaken}: ${r.n} ${t.reports.of} ${activeSubjects.length}`),
          colSpan: 2,
          styles: { halign: 'center', fontSize: 6.4, fillColor: footBg, textColor: footMuted },
        },
      ],
      [
        { content: pdfSafe(t.reports.averageMarks.toUpperCase()), styles: { fontStyle: 'bold', textColor: footInk } },
        { content: r.a !== null ? r.a.toFixed(1) : '-', styles: { halign: 'center', fontStyle: 'bold', textColor: footInk } },
        {
          content: pdfSafe(`${t.reports.scaleLabel}: 0 - ${state.set.maxMark}`),
          colSpan: 2,
          styles: { halign: 'center', fontSize: 6.4, textColor: footMuted },
        },
      ],
      [
        { content: pdfSafe(t.reports.overallGrade.toUpperCase()), styles: { fontStyle: 'bold', fillColor: footAlt, textColor: footInk } },
        { content: pdfSafe(r.g ? gradeWordMap[r.g] : '-'), styles: { halign: 'center', fontSize: 6.7, fillColor: footAlt, textColor: footInk } },
        { content: r.g || '-', colSpan: 2, styles: { halign: 'center', fontStyle: 'bold', fillColor: footAlt, textColor: footInk } },
      ],
      [
        {
          content: pdfSafe(t.reports.overallPosition.toUpperCase()),
          styles: { fontStyle: 'bold', fillColor: footBg, textColor: footInk },
        },
        {
          content: pdfSafe(`${t.reports.outOfStudents}: ${totalGraded}`),
          colSpan: 2,
          styles: { halign: 'center', fontSize: 6.4, fillColor: footBg, textColor: footMuted },
        },
        {
          content: r.p ? String(r.p) : '-',
          styles: { halign: 'center', fontStyle: 'bold', fillColor: footBg, textColor: footInk },
        },
      ],
    ];

    autoTable(doc, {
      startY: y,
      tableWidth: contentW,
      margin: { left: marginX, right: marginX },
      head: [
        [
          pdfSafe(t.reports.subject),
          pdfSafe(t.reports.marksCol),
          pdfSafe(t.reports.gradeCol),
          pdfSafe(t.reports.positionCol),
        ],
      ],
      body: bodyRows,
      foot: footRows,
      theme: 'grid',
      pageBreak: 'avoid',
      rowPageBreak: 'avoid',
      styles: {
        font: pdfFont,
        fontSize: fs(extraDense ? 6.1 : dense ? 6.7 : 7.4),
        textColor: pickColor(bw, [15, 23, 42], [0, 0, 0]),
        lineColor: pickColor(bw, [148, 163, 184], [40, 40, 40]),
        lineWidth: 0.2,
        cellPadding: extraDense
          ? { top: 0.45, bottom: 0.45, left: 1.5, right: 1.5 }
          : dense
          ? { top: 0.65, bottom: 0.65, left: 1.8, right: 1.8 }
          : { top: 0.95, bottom: 0.95, left: 2, right: 2 },
        valign: 'middle',
      },
      alternateRowStyles: {
        fillColor: pickColor(bw, [248, 250, 252], [248, 248, 248]),
      },
      headStyles: {
        fillColor: pickColor(bw, [12, 43, 35], [230, 230, 230]),
        textColor: pickColor(bw, [255, 255, 255], [0, 0, 0]),
        fontStyle: 'bold',
        halign: 'center',
        lineColor: pickColor(bw, [12, 43, 35], [40, 40, 40]),
      },
      footStyles: {
        textColor: pickColor(bw, [15, 23, 42], [0, 0, 0]),
        fillColor: [255, 255, 255],
      },
      columnStyles: {
        0: { cellWidth: contentW * 0.46, halign: 'left', fontStyle: 'bold' },
        1: { cellWidth: contentW * 0.2, halign: 'center' },
        2: { cellWidth: contentW * 0.16, halign: 'center', fontStyle: 'bold', textColor: footInk },
        3: { cellWidth: contentW * 0.18, halign: 'center' },
      },
    });

    const tableEndY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 48;
    y = tableEndY + 2.8;

    // 4. GENERAL STUDENT PERFORMANCE BOX
    const stuTrend = trendSummary?.byStudentId[r.s.id];
    const attTxt = formatAttendanceText(stuRemark.attendanceDays, stuRemark.attendanceTotal, lang);
    const conTxt = getConductLabel(stuRemark.conduct, lang);
    const hasMetaLine = Boolean(attTxt || conTxt);
    const boxH = hasMetaLine ? 17.5 : 13.8;

    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, y, contentW, boxH, 0.8, 0.8, 'FD');

    let sy = y + 3.8;
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(fs(7.2));
    doc.setFont(pdfFont, 'normal');
    const rankSentence = pdfSafe(
      `${t.reports.rankLinePrefix} ${r.p || '-'} ${t.reports.rankLineMid} ${totalGraded} ${t.reports.rankLineSuffix}`
    );
    doc.text(rankSentence, marginX + 2, sy);

    sy += 3.9;
    doc.setFont(pdfFont, 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text(pdfSafe(t.reports.overallPerfLabel), marginX + 2, sy);
    const perfValX = marginX + 2 + doc.getTextWidth(pdfSafe(t.reports.overallPerfLabel)) + 1.5;
    doc.setTextColor(12, 43, 35);
    const perfWithTrend = stuTrend
      ? `${overallPerfText}  (${stuTrend.deltaAvg > 0 ? '+' : ''}${stuTrend.deltaAvg.toFixed(1)} vs ${stuTrend.prevLabel})`
      : overallPerfText;
    doc.text(pdfSafe(perfWithTrend).slice(0, 68), perfValX, sy);

    if (hasMetaLine) {
      sy += 3.7;
      doc.setFontSize(fs(6.8));
      doc.setFont(pdfFont, 'bold');
      doc.setTextColor(51, 65, 85);
      const parts: string[] = [];
      if (attTxt) parts.push(`${lang === 'sw' ? 'Mahudhurio' : 'Attendance'}: ${attTxt}`);
      if (conTxt) parts.push(`${lang === 'sw' ? 'Tabia/Nidhamu' : 'Conduct'}: ${conTxt}`);
      doc.text(pdfSafe(parts.join('   |   ')), marginX + 2, sy);
      doc.setFontSize(fs(7.2));
    }

    sy += 3.9;
    doc.setFont(pdfFont, 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text(pdfSafe(t.reports.generalProgressLabel), marginX + 2, sy);
    const progValX = marginX + 2 + doc.getTextWidth(pdfSafe(t.reports.generalProgressLabel)) + 1.5;
    doc.setFont(pdfFont, 'normal');
    doc.setTextColor(15, 23, 42);
    if (generalProgressText) {
      doc.text(pdfSafe(generalProgressText).slice(0, 70), progValX, sy);
    }
    drawDottedLine(doc, progValX, sy + 0.7, pageW - marginX - 2, sy + 0.7);

    // 5. CLASS TEACHER'S COMMENTS & SIGNATURE
    y += hasMetaLine ? 20.6 : 17.2;
    doc.setFontSize(fs(7.1));
    doc.setFont(pdfFont, 'bold');
    doc.setTextColor(12, 43, 35);
    const tCommLbl = pdfSafe(t.reports.teacherRemark);
    doc.text(tCommLbl, marginX, y);
    const tCommValX = marginX + doc.getTextWidth(tCommLbl) + 1.5;
    doc.setFont(pdfFont, 'normal');
    doc.setTextColor(15, 23, 42);
    const tCommWrapped = doc.splitTextToSize(pdfSafe(teacherCommentText), pageW - marginX - tCommValX);
    doc.text(tCommWrapped.slice(0, 2), tCommValX, y);
    drawDottedLine(doc, tCommValX, y + 0.7, pageW - marginX, y + 0.7);
    if (tCommWrapped.length > 1) {
      y += 3.1;
      drawDottedLine(doc, tCommValX, y + 0.7, pageW - marginX, y + 0.7);
    }

    y += 3.7;
    const datesLine = pdfSafe(
      `${t.reports.closedOnLabel} ${state.set.tareheKufunga || '__________'} ${t.reports.reopensOnLabel} ${state.set.tareheKufungua || t.reports.toBeAnnounced}`
    );
    doc.text(datesLine, marginX, y);

    y += 5.8;
    doc.setFont(pdfFont, 'bold');
    doc.setTextColor(51, 65, 85);
    const ctNameLbl = pdfSafe(`${t.reports.classTeacher}:`);
    doc.text(ctNameLbl, marginX, y);
    const ctNameX = marginX + doc.getTextWidth(ctNameLbl) + 1.5;
    doc.setFont(pdfFont, 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(currentClassTeacherName).slice(0, 28), ctNameX, y);
    const sigBlockW = Math.min(68, contentW * 0.42);
    drawDottedLine(doc, ctNameX, y + 0.7, pageW - marginX - sigBlockW - 2, y + 0.7);

    const ctSigLblX = pageW - marginX - sigBlockW;
    doc.setFont(pdfFont, 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text(pdfSafe(t.reports.teacherSignLabel), ctSigLblX, y);
    const ctSigLineX = ctSigLblX + doc.getTextWidth(pdfSafe(t.reports.teacherSignLabel)) + 1.5;
    drawDottedLine(doc, ctSigLineX, y + 0.7, pageW - marginX, y + 0.7);
    addSignatureImage(doc, currentClassTeacherSignature, ctSigLineX, y + 0.3, pageW - marginX - ctSigLineX, 5.2);

    if (reopeningNoteText) {
      y += 3.2;
      doc.setFont(pdfFont, 'italic');
      doc.setFontSize(fs(6.5));
      doc.setTextColor(71, 85, 105);
      doc.text(pdfSafe(reopeningNoteText).slice(0, 92), pageW / 2, y, { align: 'center' });
    }

    // 6. HEAD TEACHER'S COMMENTS & SIGNATURE
    y += 3.8;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.2);
    doc.line(marginX, y - 2.3, pageW - marginX, y - 2.3);

    doc.setFontSize(fs(7.1));
    doc.setFont(pdfFont, 'bold');
    doc.setTextColor(12, 43, 35);
    const hCommLbl = pdfSafe(t.reports.headRemark);
    doc.text(hCommLbl, marginX, y);
    const hCommValX = marginX + doc.getTextWidth(hCommLbl) + 1.5;
    doc.setFont(pdfFont, 'normal');
    doc.setTextColor(15, 23, 42);
    const hCommWrapped = doc.splitTextToSize(pdfSafe(headCommentText), pageW - marginX - hCommValX);
    doc.text(hCommWrapped.slice(0, 2), hCommValX, y);
    drawDottedLine(doc, hCommValX, y + 0.7, pageW - marginX, y + 0.7);
    if (hCommWrapped.length > 1) {
      y += 3.1;
      drawDottedLine(doc, hCommValX, y + 0.7, pageW - marginX, y + 0.7);
    }

    const stuQr = qrDataUrls?.[r.s.id];
    const stampW = Math.min(22, contentW * 0.17);
    const stampH = 14.5;
    const rightReserve = contentW * 0.11;
    const leftAreaW = contentW - stampW - 3 - rightReserve;
    const htRowRightX = marginX + leftAreaW;

    y += 5.4;
    doc.setFont(pdfFont, 'bold');
    doc.setTextColor(51, 65, 85);
    const htNameLbl = pdfSafe(`${t.reports.headTeacher}:`);
    doc.text(htNameLbl, marginX, y);
    const htNameX = marginX + doc.getTextWidth(htNameLbl) + 1.5;
    doc.setFont(pdfFont, 'normal');
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(state.set.mkuu).slice(0, 32), htNameX, y);
    drawDottedLine(doc, htNameX, y + 0.7, htRowRightX, y + 0.7);

    // Signature + Date sub-row
    const sigDateY = y + 5.8;
    const htDateLbl = pdfSafe(lang === 'sw' ? 'Tarehe:' : 'Date:');
    const autoHeadDate = formatCurrentDateDDMMYYYY();
    doc.setFont(pdfFont, 'bold');
    const htDateBlockW =
      doc.getTextWidth(htDateLbl) + 1.2 + doc.getTextWidth(pdfSafe(autoHeadDate)) + 2.5;
    const htSigRightX = htRowRightX - htDateBlockW - 2.5;
    doc.setTextColor(51, 65, 85);
    doc.text(pdfSafe(t.reports.headSignLabel), marginX, sigDateY);
    const htSigLineX = marginX + doc.getTextWidth(pdfSafe(t.reports.headSignLabel)) + 1.5;
    drawDottedLine(doc, htSigLineX, sigDateY + 0.7, htSigRightX, sigDateY + 0.7);
    addSignatureImage(
      doc,
      state.set.headSignature,
      htSigLineX,
      sigDateY + 0.3,
      Math.max(12, htSigRightX - htSigLineX),
      5.0
    );

    const htDateLblX = htSigRightX + 2.5;
    doc.setFont(pdfFont, 'bold');
    doc.setTextColor(51, 65, 85);
    doc.text(htDateLbl, htDateLblX, sigDateY);
    const htDateValX = htDateLblX + doc.getTextWidth(htDateLbl) + 1.2;
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(autoHeadDate), htDateValX, sigDateY);
    drawDottedLine(doc, htDateValX, sigDateY + 0.7, htRowRightX, sigDateY + 0.7);

    // Stamp box shifted left to sit snugly right after the Head Teacher date
    drawStampBox(
      doc,
      state.set.schoolStamp,
      htRowRightX + 3,
      y - 4.2,
      stampW,
      stampH,
      lang === 'sw' ? 'MUHURI WA SHULE' : 'OFFICIAL STAMP',
      bw,
      pdfFont
    );
    y = Math.max(sigDateY + 1, y - 4.2 + stampH);

    // 7. TEAR-OFF DIVIDER & HARD-COPY PARENT COMMENTS SECTION (Anchored cleanly at bottom of 1 single A5 page)
    let py = Math.max(y + 3.2, pageH - 40.0);
    const maxPy = pageH - 34.0;
    if (py > maxPy) py = maxPy;

    drawScissorsMark(doc, marginX, py);
    drawDottedLine(doc, marginX + 5.5, py, pageW - marginX, py);

    const pQrSize = stuQr ? 15.2 : 0;
    const pQrGap = stuQr ? 2.8 : 0;
    const pLeftW = contentW - (stuQr ? pQrSize + pQrGap : 0);
    const pLeftRightX = marginX + pLeftW;
    const pLeftCenterX = marginX + pLeftW / 2;

    if (stuQr) {
      const qrX = pageW - marginX - pQrSize;
      const qrY = py + 1.1;
      try {
        doc.setFillColor(255, 255, 255);
        doc.rect(qrX - 0.3, qrY - 0.2, pQrSize + 0.6, pQrSize + 0.5, 'F');
        doc.addImage(stuQr, 'PNG', qrX, qrY, pQrSize, pQrSize, undefined, 'NONE');
        doc.setFont(pdfFont, 'bold');
        doc.setFontSize(5.0);
        doc.setTextColor(...pickColor(bw, [15, 23, 42], [0, 0, 0]));
        doc.text(
          pdfSafe(lang === 'sw' ? 'SCAN HAKIKI' : 'SCAN VERIFY'),
          qrX + pQrSize / 2,
          qrY + pQrSize + 1.9,
          { align: 'center' }
        );
      } catch {
        // Ignore invalid QR image data
      }
    }

    py += 3.8;
    doc.setTextColor(12, 43, 35);
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(fs(7.6));
    doc.text(pdfSafe(t.reports.parentSectionTitle.toUpperCase()), pLeftCenterX, py, {
      align: 'center',
    });

    py += 3.1;
    doc.setTextColor(71, 85, 105);
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(fs(6.5));
    const instrLines = doc.splitTextToSize(pdfSafe(t.reports.parentSectionInstruction), pLeftW);
    doc.text(instrLines.slice(0, 2), pLeftCenterX, py, { align: 'center' });

    py += instrLines.length > 1 ? 5.6 : 3.8;
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(fs(7.2));
    doc.setTextColor(12, 43, 35);
    doc.text(pdfSafe(t.reports.parentCommentsQ), marginX, py);

    py += 3.8;
    drawDottedLine(doc, marginX, py + 0.5, pLeftRightX, py + 0.5);
    py += 4.3;
    drawDottedLine(doc, marginX, py + 0.5, pageW - marginX, py + 0.5);

    py += 5.4;
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(fs(6.8));
    doc.setTextColor(51, 65, 85);
    const pNameLbl = pdfSafe(t.reports.parentNameLabel.toUpperCase());
    doc.text(pNameLbl, marginX, py);
    const pNameX = marginX + doc.getTextWidth(pNameLbl) + 1.2;
    const pSigBlockW = Math.min(64, contentW * 0.39);
    drawDottedLine(doc, pNameX, py + 0.6, pageW - marginX - pSigBlockW - 2, py + 0.6);

    const pSigLblX = pageW - marginX - pSigBlockW;
    const pSigLbl = pdfSafe(t.reports.parentSignLabel.toUpperCase());
    doc.text(pSigLbl, pSigLblX, py);
    const pSigLineX = pSigLblX + doc.getTextWidth(pSigLbl) + 1.2;
    drawDottedLine(doc, pSigLineX, py + 0.6, pageW - marginX, py + 0.6);

    py += 4.4;
    const pPhoneLbl = pdfSafe(t.reports.parentPhoneLabel);
    doc.text(pPhoneLbl, marginX, py);
    const pPhoneX = marginX + doc.getTextWidth(pPhoneLbl) + 1.2;
    doc.setFont(pdfFont, 'normal');
    doc.setTextColor(15, 23, 42);
    const pMidX = marginX + contentW * 0.44;
    if (parentPhoneText) {
      doc.text(pdfSafe(parentPhoneText), pPhoneX, py);
    }
    drawDottedLine(doc, pPhoneX, py + 0.6, pMidX, py + 0.6);

    const pEmailLblX = pMidX + 2;
    doc.setFont(pdfFont, 'bold');
    doc.setTextColor(51, 65, 85);
    const pEmailLbl = pdfSafe(t.reports.parentEmailLabel);
    doc.text(pEmailLbl, pEmailLblX, py);
    const pEmailX = pEmailLblX + doc.getTextWidth(pEmailLbl) + 1.2;
    drawDottedLine(doc, pEmailX, py + 0.6, pageW - marginX, py + 0.6);
  });

  const safeStuName =
    reports.length === 1 ? `_${reports[0].s.n.replace(/\s+/g, '_')}` : '';
  const filename = `ROBEMA_Ripoti_Darasa_${state.ui.c}${safeStuName}_${state.set.mwaka}.pdf`;
  return savePdfDocument(doc, filename);
}

export function exportResultsPdf(
  lang: Lang,
  state: SchoolState,
  results: ComputedStudentResult[],
  subjects: SubjectItem[],
  summarySource?: ComputedStudentResult[],
  format?: AnalyticsFormatConfig
): GeneratedPdfFile | null {
  if (results.length === 0) return null;

  const t = TRANSLATIONS[lang];
  const fontOpt = getAnalyticsFontOption(format?.fontFamily);
  const paperOpt = getAnalyticsPaperOption(format?.paperSize || 'A4');
  const bw = (format?.colorMode || 'color') === 'black';
  const pdfFont = fontOpt.pdfFont;
  const requestedSize = format?.fontSize ?? 12;
  const fontScale = Math.max(0.75, Math.min(1.45, requestedSize / 12));
  const fs = (base: number) => Number((base * fontScale).toFixed(2));
  const orientation: PaperOrientation =
    format?.orientation === 'portrait' ? 'portrait' : 'landscape';
  const isPortrait = orientation === 'portrait';

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: paperOpt.pdfFormat,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 6;
  const contentW = pageW - marginX * 2;

  // Compact Header Banner
  const schoolLogo = getSchoolLogo(state.set);
  if (schoolLogo) {
    addLogoImage(doc, schoolLogo, marginX, 4, 12, 12);
  }
  doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(fs(8.2));
  const councilRegion = formatCouncilHeader(
    state.set.hal,
    state.set.mkoa,
    '',
    state.set.councilType,
    lang
  );
  if (councilRegion) {
    doc.text(pdfSafe(councilRegion), pageW / 2, 7.2, { align: 'center' });
  }

  doc.setFontSize(fs(10.8));
  doc.text(
    pdfSafe(
      formatSchoolNameHeader(
        state.set.shule,
        lang === 'sw' ? 'SHULE YA MSINGI' : 'PRIMARY SCHOOL',
        lang
      )
    ),
    pageW / 2,
    11.5,
    { align: 'center' }
  );

  const examLabel = (t.exams[state.ui.e] || state.ui.e || '').toUpperCase();
  const heading = formatResultsHeading(
    examLabel,
    state.ui.k,
    state.ui.c,
    state.set.mwaka,
    lang,
    state.ui.e
  );
  doc.setFontSize(fs(8.8));
  doc.text(pdfSafe(heading), pageW / 2, 15.6, { align: 'center' });

  let tableStartY = 18;
  const gradedForSummary = (summarySource ?? results).filter((r) => r.n > 0);
  if (gradedForSummary.length > 0) {
    const satCount = gradedForSummary.length;
    const girlsStats = computeGenderStats(gradedForSummary, 'K');
    const boysStats = computeGenderStats(gradedForSummary, 'M');
    const allStats = computeGenderStats(gradedForSummary);
    const totalSum = gradedForSummary.reduce((sum, r) => sum + r.t, 0);
    const schoolTotalAvg = totalSum / satCount;
    const activeGrades = getActiveGrades(state.set.gradeSystem || 'A-E');
    const schoolGrade =
      allStats.avg != null ? getGrade(allStats.avg, state.set.thresholds, state.set.gradeSystem || 'A-E') : '';
    const gradeWord = schoolGrade
      ? (lang === 'sw' ? GRADE_COMMENTS[schoolGrade] : GRADE_COMMENTS_EN[schoolGrade]).toUpperCase()
      : '';

    // Side-by-side summary strip (saves ~20mm vertical space on Page 1)
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(fs(7.6));
    doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
    doc.text(
      pdfSafe(`${lang === 'sw' ? 'WALIOFANYA MTIHANI' : 'CANDIDATES SAT'} : ${satCount}`),
      marginX,
      21.8
    );

    const avgLabel = pdfSafe(
      `${lang === 'sw' ? 'WASTANI WA SHULE' : 'SCHOOL AVERAGE'} : ${schoolTotalAvg.toFixed(4)} `
    );
    doc.text(avgLabel, marginX, 26.2);
    if (schoolGrade) {
      const gradeColors: Record<
        GradeLetter,
        { bg: [number, number, number]; text: [number, number, number] }
      > = {
        A: { bg: [0, 128, 0], text: [17, 34, 17] },
        B: { bg: [0, 230, 0], text: [17, 34, 17] },
        C: { bg: [230, 255, 51], text: [102, 0, 0] },
        D: { bg: [255, 102, 0], text: [128, 0, 0] },
        E: { bg: [255, 0, 0], text: [255, 255, 255] },
        F: { bg: [255, 0, 0], text: [255, 255, 255] },
      };
      const badgeText = pdfSafe(
        lang === 'sw'
          ? `DARAJA ${schoolGrade} (${gradeWord})`
          : `GRADE ${schoolGrade} (${gradeWord})`
      );
      const badgeX = marginX + doc.getTextWidth(avgLabel) + 1;
      const badgeW = doc.getTextWidth(badgeText) + 3.4;
      if (bw) {
        doc.setFillColor(232, 232, 232);
        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.25);
        doc.rect(badgeX, 23.4, badgeW, 3.8, 'FD');
        doc.setTextColor(0, 0, 0);
      } else {
        const gc = gradeColors[schoolGrade];
        doc.setFillColor(...gc.bg);
        doc.rect(badgeX, 23.4, badgeW, 3.8, 'F');
        doc.setTextColor(...gc.text);
      }
      doc.setFont(pdfFont, 'bold');
      doc.text(badgeText, badgeX + 1.7, 26.2);
    }

    const gradeTableW = isPortrait ? Math.min(92, contentW * 0.48) : 104;
    const gradeTableLeft = pageW - marginX - gradeTableW;
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(fs(isPortrait ? 6.2 : 6.8));
    doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
    doc.text(
      pdfSafe(lang === 'sw' ? 'MADARAJA YA UFAULU WA UJUMLA' : 'OVERALL PERFORMANCE GRADES'),
      gradeTableLeft,
      19.2
    );

    const genderColW = isPortrait ? 24 : 28;
    const colWidthGrade = (gradeTableW - genderColW) / activeGrades.length;
    autoTable(doc, {
      startY: 20,
      margin: { left: gradeTableLeft, right: marginX },
      tableWidth: gradeTableW,
      head: [[pdfSafe(lang === 'sw' ? 'JINSI' : 'GENDER'), ...activeGrades]],
      body: [
        [
          pdfSafe(lang === 'sw' ? 'WASICHANA' : 'GIRLS'),
          ...activeGrades.map((g) => girlsStats.counts[g]),
        ],
        [
          pdfSafe(lang === 'sw' ? 'WAVULANA' : 'BOYS'),
          ...activeGrades.map((g) => boysStats.counts[g]),
        ],
        [
          pdfSafe(lang === 'sw' ? 'JUMLA' : 'TOTAL'),
          ...activeGrades.map((g) => allStats.counts[g]),
        ],
      ],
      theme: 'grid',
      styles: {
        font: pdfFont,
        fontSize: fs(6.3),
        textColor: pickColor(bw, [15, 23, 42], [0, 0, 0]),
        lineColor: pickColor(bw, [148, 163, 184], [40, 40, 40]),
        lineWidth: 0.16,
        cellPadding: 0.55,
        halign: 'center',
      },
      headStyles: {
        fillColor: pickColor(bw, [226, 232, 240], [230, 230, 230]),
        textColor: pickColor(bw, [15, 41, 66], [0, 0, 0]),
        fontStyle: 'bold',
      },
      columnStyles: {
        0: { cellWidth: genderColW, halign: 'left', fontStyle: 'bold' },
        1: { cellWidth: colWidthGrade },
        2: { cellWidth: colWidthGrade },
        3: { cellWidth: colWidthGrade },
        4: { cellWidth: colWidthGrade },
        5: { cellWidth: colWidthGrade },
        ...(activeGrades.length > 5 ? { 6: { cellWidth: colWidthGrade } } : {}),
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body' && hookData.row.index === 2) {
          hookData.cell.styles.fontStyle = 'bold';
          hookData.cell.styles.fillColor = pickColor(bw, [241, 245, 249], [238, 238, 238]);
        }
      },
    });

    tableStartY =
      Math.max(
        28,
        ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 33)
      ) + 2.2;
  }

  const headRow1: RowInput = [
    { content: pdfSafe(t.markEntry.colNo), rowSpan: 2 },
    { content: pdfSafe(t.markEntry.colName), rowSpan: 2 },
    { content: pdfSafe(t.results.colGender), rowSpan: 2 },
    ...subjects.map((sub) => ({ content: pdfSafe(translateSubjectShortName(sub.shortName, sub.name, lang).toUpperCase()), colSpan: 3 })),
    { content: pdfSafe(t.markEntry.colTotal), rowSpan: 2 },
    { content: pdfSafe(t.markEntry.colAvg), rowSpan: 2 },
    { content: pdfSafe(t.results.gradeLabel), rowSpan: 2 },
    { content: pdfSafe(t.results.colPos), rowSpan: 2 },
    { content: pdfSafe(t.results.colRemarks), rowSpan: 2 },
  ];

  const headRow2: RowInput = subjects.flatMap(() => [
    pdfSafe(t.results.colMark),
    pdfSafe(t.results.colGradeShort),
    pdfSafe(t.results.colPosShort),
  ]);

  const bodyRows: RowInput[] = results.map((r, idx) => [
    idx + 1,
    pdfSafe(r.s.n),
    lang === 'sw' ? (r.s.x === 'M' ? 'ME' : 'KE') : (r.s.x === 'M' ? 'M' : 'F'),
    ...subjects.flatMap((sub) => {
      const val = r.sc[sub.id];
      const g = val != null ? getGrade(val, state.set.thresholds, state.set.gradeSystem || 'A-E') : '';
      return [val ?? '-', g || '-', r.sp[sub.id] || '-'];
    }),
    r.n > 0 ? r.t : '-',
    r.a !== null ? r.a.toFixed(1) : '-',
    r.g || '-',
    r.p || '-',
    pdfSafe(r.g ? (lang === 'sw' ? GRADE_COMMENTS[r.g] : GRADE_COMMENTS_EN[r.g]) : ''),
  ]);

  const hasSubjects = subjects.length > 0;
  const headRows: RowInput[] = hasSubjects
    ? [headRow1, headRow2]
    : [
        [
          pdfSafe(t.markEntry.colNo),
          pdfSafe(t.markEntry.colName),
          pdfSafe(t.results.colGender),
          pdfSafe(t.markEntry.colTotal),
          pdfSafe(t.markEntry.colAvg),
          pdfSafe(t.results.gradeLabel),
          pdfSafe(t.results.colPos),
          pdfSafe(t.results.colRemarks),
        ],
      ];

  const manySubj = subjects.length > 7;
  // Adaptive row & column compaction so both Portrait and Landscape pages fit cleanly with zero horizontal overflow
  const isCompactFit = results.length >= 16 && results.length <= 32;
  const mainFontSize = isPortrait
    ? manySubj
      ? 4.4
      : subjects.length > 5
        ? 5.0
        : isCompactFit
          ? 5.6
          : 6.1
    : manySubj
      ? 5.6
      : isCompactFit
        ? 6.2
        : 6.7;
  const mainPadY = isPortrait
    ? manySubj
      ? 0.45
      : 0.6
    : manySubj && isCompactFit
      ? 0.42
      : isCompactFit
        ? 0.55
        : manySubj
          ? 0.6
          : 0.85;
  const mainPadX = isPortrait ? (manySubj ? 0.25 : 0.4) : manySubj ? 0.45 : 0.8;

  const noColW = isPortrait ? 5.2 : 6.2;
  const nameColW = isPortrait ? (manySubj ? 26 : 33) : manySubj ? 46 : 48;
  const genderColMainW = isPortrait ? 6.0 : 7.5;

  // In Portrait mode, guarantee total table width matches contentW without clipping
  const dynamicColStyles: Record<number, { cellWidth?: number; halign?: 'left' | 'center'; fontStyle?: 'bold' | 'normal'; overflow?: 'ellipsize' | 'linebreak' }> = {
    0: { cellWidth: noColW },
    1: { cellWidth: nameColW, halign: 'left', fontStyle: 'bold', overflow: 'ellipsize' },
    2: { cellWidth: genderColMainW },
  };
  if (isPortrait && hasSubjects) {
    const tailCount = 5; // Total, Avg, Grade, Pos, Remarks
    const remarksColW = manySubj ? 13 : 16;
    const statColW = manySubj ? 6.8 : 7.8;
    const fixedTailW = statColW * 4 + remarksColW;
    const remainingW = Math.max(40, contentW - noColW - nameColW - genderColMainW - fixedTailW);
    const subjCellW = remainingW / (subjects.length * 3);
    const totalSubjCols = subjects.length * 3;
    for (let i = 0; i < totalSubjCols; i++) {
      dynamicColStyles[3 + i] = { cellWidth: subjCellW };
    }
    const tailStart = 3 + totalSubjCols;
    for (let i = 0; i < tailCount - 1; i++) {
      dynamicColStyles[tailStart + i] = { cellWidth: statColW };
    }
    dynamicColStyles[tailStart + tailCount - 1] = { cellWidth: remarksColW, overflow: 'ellipsize' };
  }

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: marginX, right: marginX, bottom: 8 },
    tableWidth: contentW,
    head: headRows,
    body: bodyRows,
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    styles: {
      font: pdfFont,
      fontSize: fs(mainFontSize),
      textColor: pickColor(bw, [15, 23, 42], [0, 0, 0]),
      lineColor: pickColor(bw, [148, 163, 184], [40, 40, 40]),
      lineWidth: 0.16,
      cellPadding: { top: mainPadY, bottom: mainPadY, left: mainPadX, right: mainPadX },
      halign: 'center',
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: pickColor(bw, [15, 41, 66], [230, 230, 230]),
      textColor: pickColor(bw, [255, 255, 255], [0, 0, 0]),
      fontStyle: 'bold',
      lineColor: pickColor(bw, [51, 65, 85], [0, 0, 0]),
      cellPadding: { top: isPortrait ? 0.5 : 0.6, bottom: isPortrait ? 0.5 : 0.6, left: isPortrait ? 0.25 : 0.45, right: isPortrait ? 0.25 : 0.45 },
    },
    columnStyles: dynamicColStyles,
  });

  let cursorY =
    (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? tableStartY + 40;

  if (gradedForSummary.length > 0) {
    const subjectStats = computeSubjectAnalytics(state, gradedForSummary);
    if (subjectStats.length > 0) {
      const estBandHeight = 10 + (subjectStats.length + 2) * 4.5;
      let bandStartY = cursorY + 10;
      // Only push to a new page if the competency table actually won't fit above the bottom margin
      if (bandStartY + estBandHeight > pageH - 8) {
        doc.addPage(paperOpt.pdfFormat, orientation);
        bandStartY = 12;
      }

      const registeredCount = state.stu.filter((s) => s.c === state.ui.c).length;
      const passLabel = getPassingGrades(state.ui.e, state.ui.c, state.set.dM).join('-');
      const bandTitleText = pdfSafe(
        lang === 'sw'
          ? 'UFAULU WA MASOMO KATIKA MAKUNDI YA UMAHIRI'
          : 'SUBJECT PERFORMANCE IN COMPETENCY BANDS'
      );

      autoTable(doc, {
        startY: bandStartY,
        margin: { left: marginX, right: marginX, bottom: 9 },
        tableWidth: contentW,
        head: [
          [
            {
              content: bandTitleText,
              colSpan: 9,
              styles: {
                halign: 'left',
                fontStyle: 'bold',
                fontSize: fs(isPortrait ? 6.8 : 7.6),
                cellPadding: {
                  top: isPortrait ? 1.1 : 1.35,
                  bottom: isPortrait ? 1.1 : 1.35,
                  left: isPortrait ? 1.4 : 2.0,
                  right: isPortrait ? 1.4 : 2.0,
                },
                fillColor: pickColor(bw, [248, 250, 252], [235, 235, 235]),
                textColor: pickColor(bw, [15, 41, 66], [0, 0, 0]),
              },
            },
          ],
          [
            pdfSafe(lang === 'sw' ? 'NAMBA' : 'NO.'),
            pdfSafe(lang === 'sw' ? 'SOMO' : 'SUBJECT'),
            pdfSafe(lang === 'sw' ? 'WALIOSAJILIWA' : 'REGISTERED'),
            pdfSafe(lang === 'sw' ? 'WALIOFANYA' : 'SAT'),
            pdfSafe(lang === 'sw' ? 'WALIOFUTIWA/SITISHIWA' : 'WITHHELD/CANCELLED'),
            pdfSafe(lang === 'sw' ? 'WENYE MATOKEO' : 'WITH RESULTS'),
            pdfSafe(
              lang === 'sw'
                ? `WALIOFAULU (GREDI ${passLabel})`
                : `PASSED (GRADE ${passLabel})`
            ),
            pdfSafe(
              lang === 'sw'
                ? `WASTANI WA ALAMA (/${state.set.maxMark})`
                : `AVERAGE SCORE (/${state.set.maxMark})`
            ),
            pdfSafe(lang === 'sw' ? 'KUNDI LA UMAHIRI' : 'COMPETENCY BAND'),
          ],
        ],
        body: subjectStats.map((sa, idx) => {
          const bandLabel = sa.grade
            ? pdfSafe(
                lang === 'sw'
                  ? `DARAJA ${sa.grade} (${GRADE_COMMENTS[sa.grade].toUpperCase()})`
                  : `GRADE ${sa.grade} (${GRADE_COMMENTS_EN[sa.grade].toUpperCase()})`
              )
            : '-';
          return [
            String(idx + 1).padStart(2, '0'),
            pdfSafe(translateSubjectName(sa.subject.name, lang).toUpperCase()),
            registeredCount,
            sa.count,
            0,
            sa.count,
            sa.passCount,
            sa.avg !== null ? sa.avg.toFixed(4) : '-',
            bandLabel,
          ];
        }),
        theme: 'grid',
        styles: {
          font: pdfFont,
          fontSize: fs(isPortrait ? 5.6 : 6.3),
          textColor: pickColor(bw, [15, 23, 42], [0, 0, 0]),
          lineColor: pickColor(bw, [148, 163, 184], [40, 40, 40]),
          lineWidth: 0.16,
          cellPadding: {
            top: isPortrait ? 0.55 : 0.65,
            bottom: isPortrait ? 0.55 : 0.65,
            left: isPortrait ? 0.7 : 1.2,
            right: isPortrait ? 0.7 : 1.2,
          },
          valign: 'middle',
        },
        headStyles: {
          fillColor: pickColor(bw, [248, 250, 252], [230, 230, 230]),
          textColor: pickColor(bw, [15, 41, 66], [0, 0, 0]),
          fontStyle: 'bold',
          halign: 'center',
          cellPadding: {
            top: isPortrait ? 0.6 : 0.75,
            bottom: isPortrait ? 0.6 : 0.75,
            left: isPortrait ? 0.45 : 0.9,
            right: isPortrait ? 0.45 : 0.9,
          },
        },
        columnStyles: {
          0: { cellWidth: isPortrait ? 9 : 13, halign: 'center', valign: 'middle' },
          1: { cellWidth: isPortrait ? 33 : 50, halign: 'left', valign: 'middle', fontStyle: 'bold' },
          2: { halign: 'center', valign: 'middle' },
          3: { halign: 'center', valign: 'middle' },
          4: { halign: 'center', valign: 'middle' },
          5: { halign: 'center', valign: 'middle' },
          6: { halign: 'center', valign: 'middle', fontStyle: 'bold' },
          7: { halign: 'center', valign: 'middle', fontStyle: 'bold' },
          8: { cellWidth: isPortrait ? 30 : 42, halign: 'center', valign: 'middle', fontStyle: 'bold' },
        },
        didParseCell: (hookData) => {
          if (hookData.section === 'body' && hookData.column.index === 8) {
            const sa = subjectStats[hookData.row.index];
            if (!sa) return;
            if (bw) {
              hookData.cell.styles.fillColor = [242, 242, 242];
              hookData.cell.styles.textColor = [0, 0, 0];
              return;
            }
            if (sa.grade === 'A') {
              hookData.cell.styles.fillColor = [0, 128, 0];
              hookData.cell.styles.textColor = [17, 34, 17];
            } else if (sa.grade === 'B') {
              hookData.cell.styles.fillColor = [0, 230, 0];
              hookData.cell.styles.textColor = [17, 34, 17];
            } else if (sa.grade === 'C') {
              hookData.cell.styles.fillColor = [230, 255, 51];
              hookData.cell.styles.textColor = [102, 0, 0];
            } else if (sa.grade === 'D') {
              hookData.cell.styles.fillColor = [255, 102, 0];
              hookData.cell.styles.textColor = [128, 0, 0];
            } else if (sa.grade === 'E' || sa.grade === 'F') {
              hookData.cell.styles.fillColor = [255, 0, 0];
              hookData.cell.styles.textColor = [255, 255, 255];
            }
          }
        },
      });

      cursorY =
        (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? bandStartY + 25;
    }
  }

  // Accurate page numbering on every page (e.g. Ukurasa 1 / 1)
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...pickColor(bw, [100, 116, 139], [40, 40, 40]));
    doc.text(
      `${lang === 'sw' ? 'Ukurasa' : 'Page'} ${p} / ${totalPages}`,
      pageW - marginX,
      pageH - 3.5,
      { align: 'right' }
    );
  }

  return savePdfDocument(doc, `ROBEMA_Matokeo_Darasa_${state.ui.c}_${state.set.mwaka}.pdf`);
}

export function exportAnalyticsPdf(
  lang: Lang,
  state: SchoolState,
  params: {
    graded: ComputedStudentResult[];
    overallStats: GenderStats;
    boysStats: GenderStats;
    girlsStats: GenderStats;
    subjectAnalytics: SubjectAnalytics[];
    passLabel: string;
    format?: AnalyticsFormatConfig;
    histogram?: { bins: Array<{ label: string; count: number }>; maxCount: number };
    subjectInsights?: { best: SubjectAnalytics | null; weakest: SubjectAnalytics | null };
    comparisonData?: {
      label: string;
      prevClassAvg: number | null;
      classDelta: number | null;
      mostImproved: Array<{
        student: { n: string };
        currAvg: number;
        prevAvg: number;
        delta: number;
      }>;
      mostDeclined: Array<{
        student: { n: string };
        currAvg: number;
        prevAvg: number;
        delta: number;
      }>;
    } | null;
  }
): GeneratedPdfFile | null {
  const {
    graded,
    overallStats,
    boysStats,
    girlsStats,
    subjectAnalytics,
    passLabel,
    format,
  } = params;
  if (graded.length === 0) return null;

  const computedHistogram =
    params.histogram ||
    (() => {
      const step = state.set.maxMark / 10;
      const bins = Array.from({ length: 10 }, (_, idx) => ({
        label: `${Math.round(idx * step)}-${Math.round((idx + 1) * step)}`,
        count: 0,
      }));
      for (const r of graded) {
        if (r.a === null) continue;
        const idx = Math.min(9, Math.max(0, Math.floor(r.a / step)));
        bins[idx].count++;
      }
      const maxCount = Math.max(1, ...bins.map((b) => b.count));
      return { bins, maxCount };
    })();

  const computedInsights =
    params.subjectInsights ||
    (() => {
      const valid = subjectAnalytics.filter((s) => s.avg !== null);
      if (valid.length === 0) return { best: null, weakest: null };
      const sorted = [...valid].sort((a, b) => (b.avg ?? 0) - (a.avg ?? 0));
      return {
        best: sorted[0],
        weakest: sorted[sorted.length - 1],
      };
    })();

  const t = TRANSLATIONS[lang];
  const fontOpt = getAnalyticsFontOption(format?.fontFamily);
  const paperOpt = getAnalyticsPaperOption(format?.paperSize);
  const bw = (format?.colorMode || 'color') === 'black';
  const pdfFont = fontOpt.pdfFont;
  const requestedSize = format?.fontSize ?? 12;
  const fontScale = Math.max(0.7, Math.min(1.85, requestedSize / 12));
  const fs = (base: number) => Number((base * fontScale).toFixed(2));

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: paperOpt.pdfFormat,
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = Math.max(6, Math.min(12, pageW * 0.048));
  const contentW = pageW - marginX * 2;
  const breakThreshold = pageH - 55;

  let y = 12;
  const schoolLogo = getSchoolLogo(state.set);
  if (schoolLogo) {
    addLogoImage(doc, schoolLogo, marginX, 8, 13, 13);
  }
  doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(fs(9));
  const councilRegion = formatCouncilHeader(
    state.set.hal,
    state.set.mkoa,
    '',
    state.set.councilType,
    lang
  );
  if (councilRegion) {
    doc.text(pdfSafe(councilRegion), pageW / 2, y, { align: 'center' });
    y += 5 * Math.min(1.3, fontScale);
  }

  doc.setFontSize(fs(12));
  doc.text(
    pdfSafe(
      formatSchoolNameHeader(
        state.set.shule,
        lang === 'sw' ? 'SHULE YA MSINGI' : 'PRIMARY SCHOOL',
        lang
      )
    ),
    pageW / 2,
    y,
    { align: 'center' }
  );
  y += 5 * Math.min(1.3, fontScale);

  doc.setFontSize(fs(9.2));
  const dynamicSub = formatResultsHeading(
    t.exams[state.ui.e],
    state.ui.k,
    state.ui.c,
    state.set.mwaka,
    lang,
    state.ui.e
  );
  const title =
    lang === 'sw'
      ? `TATHMINI YA ${dynamicSub.replace(/^MATOKEO YA\s+/i, '')}`
      : `ASSESSMENT - ${dynamicSub}`;
  doc.text(pdfSafe(title), pageW / 2, y, { align: 'center' });
  y += 4 * Math.min(1.25, fontScale);

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(fs(8));
  doc.setTextColor(...pickColor(bw, [71, 85, 105], [30, 30, 30]));
  doc.text(
    pdfSafe(`${t.exams[state.ui.e]}${state.ui.k ? ` (${state.ui.k})` : ''} | ${t.analytics.passCriteria}: ${passLabel}`),
    pageW / 2,
    y,
    { align: 'center' }
  );
  y += 5;

  // KPI Boxes
  const kpiW = (contentW - 9) / 4;
  const kpiH = Math.max(13, 15 * Math.min(1.35, fontScale));
  const kpis = [
    { label: t.analytics.satExam, val: String(overallStats.total) },
    {
      label: `${t.analytics.classAvg} (/${state.set.maxMark})`,
      val: overallStats.avg !== null ? overallStats.avg.toFixed(1) : '-',
    },
    { label: `${t.analytics.passed} (${passLabel})`, val: String(overallStats.passCount) },
    { label: t.analytics.passPct, val: `${overallStats.passRate.toFixed(1)}%` },
  ];

  kpis.forEach((k, idx) => {
    const bx = marginX + idx * (kpiW + 3);
    doc.setFillColor(...pickColor(bw, [248, 250, 252], [248, 248, 248]));
    doc.setDrawColor(...pickColor(bw, [203, 213, 225], [60, 60, 60]));
    doc.roundedRect(bx, y, kpiW, kpiH, 1.5, 1.5, 'FD');
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(fs(7));
    doc.setTextColor(...pickColor(bw, [100, 116, 139], [40, 40, 40]));
    doc.text(pdfSafe(k.label), bx + kpiW / 2, y + kpiH * 0.34, { align: 'center' });
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(fs(12));
    doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
    doc.text(k.val, bx + kpiW / 2, y + kpiH * 0.8, { align: 'center' });
  });
  y += kpiH + 4;

  // Best & Weakest Subject Insight Cards
  if (computedInsights.best && computedInsights.weakest) {
    const cardGap = 4;
    const cardW = (contentW - cardGap) / 2;
    const cardH = Math.max(12, 13.5 * Math.min(1.25, fontScale));
    const cards = [
      {
        label: t.analytics.bestSubject,
        sub: computedInsights.best,
        accent: pickColor(bw, [2, 108, 82], [0, 0, 0]),
      },
      {
        label: t.analytics.weakestSubject,
        sub: computedInsights.weakest,
        accent: pickColor(bw, [217, 119, 6], [80, 80, 80]),
      },
    ];
    cards.forEach((card, idx) => {
      const cx = marginX + idx * (cardW + cardGap);
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...pickColor(bw, [203, 213, 225], [60, 60, 60]));
      doc.roundedRect(cx, y, cardW, cardH, 1.5, 1.5, 'FD');
      doc.setFillColor(card.accent[0], card.accent[1], card.accent[2]);
      doc.rect(cx, y + 1.5, 1.6, cardH - 3, 'F');

      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(fs(6.8));
      doc.setTextColor(...pickColor(bw, [100, 116, 139], [40, 40, 40]));
      doc.text(pdfSafe(card.label), cx + 4, y + cardH * 0.36);

      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(fs(8.8));
      doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
      doc.text(pdfSafe(translateSubjectName(card.sub.subject.name, lang).toUpperCase()).slice(0, 26), cx + 4, y + cardH * 0.78);

      doc.setTextColor(card.accent[0], card.accent[1], card.accent[2]);
      doc.setFontSize(fs(10));
      doc.text(
        card.sub.avg !== null ? card.sub.avg.toFixed(1) : '-',
        cx + cardW - 3,
        y + cardH * 0.48,
        { align: 'right' }
      );
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(fs(6.8));
      doc.setTextColor(...pickColor(bw, [100, 116, 139], [40, 40, 40]));
      doc.text(
        card.sub.passRate !== null ? `${card.sub.passRate.toFixed(0)}%` : '-',
        cx + cardW - 3,
        y + cardH * 0.82,
        { align: 'right' }
      );
    });
    y += cardH + 5;
  }

  // Gender Breakdown
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(fs(9.5));
  doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
  doc.text(pdfSafe(t.analytics.genderTitle), marginX, y);
  y += 2;

  const GRADES: GradeLetter[] = getActiveGrades(state.set.gradeSystem || 'A-E');
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [
      [
        pdfSafe(t.results.colGender),
        pdfSafe(t.dash.colEnrolled),
        pdfSafe(t.dash.colAvg),
        ...GRADES,
        pdfSafe(t.analytics.passed),
        '%',
      ],
    ],
    body: [
      { label: t.analytics.boys, data: boysStats },
      { label: t.analytics.girls, data: girlsStats },
      { label: t.analytics.classTotal, data: overallStats },
    ].map((row) => [
      pdfSafe(row.label),
      row.data.total,
      row.data.avg !== null ? row.data.avg.toFixed(1) : '-',
      ...GRADES.map((g) => row.data.counts[g]),
      row.data.passCount,
      row.data.total > 0 ? `${row.data.passRate.toFixed(1)}%` : '-',
    ]),
    theme: 'grid',
    styles: {
      font: pdfFont,
      fontSize: fs(7.5),
      halign: 'center',
      cellPadding: 1.5,
      textColor: pickColor(bw, [15, 23, 42], [0, 0, 0]),
      lineColor: pickColor(bw, [148, 163, 184], [40, 40, 40]),
    },
    headStyles: {
      fillColor: pickColor(bw, [15, 41, 66], [230, 230, 230]),
      textColor: pickColor(bw, [255, 255, 255], [0, 0, 0]),
    },
    columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
  });

  y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 25) + 6;

  // Subject Breakdown
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(fs(9.5));
  doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
  doc.text(pdfSafe(t.analytics.subjectTitle), marginX, y);
  y += 2;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [
      [
        pdfSafe(t.reports.subject),
        pdfSafe(t.dash.colGraded),
        pdfSafe(t.dash.colAvg),
        pdfSafe(t.results.gradeLabel),
        pdfSafe(t.analytics.highest),
        pdfSafe(t.analytics.lowest),
        ...GRADES,
        '%',
      ],
    ],
    body: subjectAnalytics.map((sa) => [
      pdfSafe(translateSubjectName(sa.subject.name, lang).toUpperCase()),
      sa.count,
      sa.avg !== null ? sa.avg.toFixed(1) : '-',
      sa.grade || '-',
      sa.highest ?? '-',
      sa.lowest ?? '-',
      ...GRADES.map((g) => sa.counts[g]),
      sa.passRate !== null ? `${sa.passRate.toFixed(1)}%` : '-',
    ]),
    theme: 'grid',
    styles: {
      font: pdfFont,
      fontSize: fs(7.2),
      halign: 'center',
      cellPadding: 1.4,
      textColor: pickColor(bw, [15, 23, 42], [0, 0, 0]),
      lineColor: pickColor(bw, [148, 163, 184], [40, 40, 40]),
    },
    headStyles: {
      fillColor: pickColor(bw, [15, 41, 66], [230, 230, 230]),
      textColor: pickColor(bw, [255, 255, 255], [0, 0, 0]),
    },
    columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
  });

  y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40) + 6;

  // Vector Charts (Histogram & Grade Distribution A-E)
  const chartBlockH = 56;
  if (y + chartBlockH > pageH - 14) {
    doc.addPage(paperOpt.pdfFormat, 'portrait');
    y = 14;
  }

  const chartGap = 4.5;
  const chartW = (contentW - chartGap) / 2;

  // Chart 1: Marks Distribution Histogram
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...pickColor(bw, [203, 213, 225], [60, 60, 60]));
  doc.roundedRect(marginX, y, chartW, chartBlockH, 1.5, 1.5, 'FD');

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(fs(8.2));
  doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
  doc.text(pdfSafe(t.analytics.histogramTitle), marginX + 3, y + 5.5);

  const histPlotX = marginX + 3.5;
  const histPlotW = chartW - 7;
  const histPlotTop = y + 11.5;
  const histPlotH = 32;
  const histBaseY = histPlotTop + histPlotH;

  // Guide lines
  doc.setDrawColor(...pickColor(bw, [226, 232, 240], [180, 180, 180]));
  doc.setLineWidth(0.2);
  doc.line(histPlotX, histPlotTop, histPlotX + histPlotW, histPlotTop);
  doc.line(histPlotX, histPlotTop + histPlotH / 2, histPlotX + histPlotW, histPlotTop + histPlotH / 2);
  doc.setDrawColor(...pickColor(bw, [51, 65, 85], [0, 0, 0]));
  doc.setLineWidth(0.4);
  doc.line(histPlotX, histBaseY, histPlotX + histPlotW, histBaseY);

  const binCount = computedHistogram.bins.length || 10;
  const slotW = histPlotW / binCount;
  const barW = slotW * 0.68;

  computedHistogram.bins.forEach((b, idx) => {
    const bx = histPlotX + idx * slotW + (slotW - barW) / 2;
    const barH =
      b.count > 0 ? Math.max(2.5, (b.count / computedHistogram.maxCount) * histPlotH) : 0;
    const by = histBaseY - barH;
    if (b.count > 0) {
      doc.setFillColor(...pickColor(bw, [2, 108, 82], [65, 65, 65]));
      doc.roundedRect(bx, by, barW, barH, 0.6, 0.6, 'F');
      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(Math.max(5.5, fs(6.2)));
      doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
      doc.text(String(b.count), bx + barW / 2, by - 1.1, { align: 'center' });
    }
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(Math.min(5.8, fs(5.2)));
    doc.setTextColor(...pickColor(bw, [71, 85, 105], [30, 30, 30]));
    doc.text(pdfSafe(b.label), bx + barW / 2, histBaseY + 4, { align: 'center' });
  });

  // Chart 2: Grade Distribution A-E
  const rightChartX = marginX + chartW + chartGap;
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...pickColor(bw, [203, 213, 225], [60, 60, 60]));
  doc.setLineWidth(0.25);
  doc.roundedRect(rightChartX, y, chartW, chartBlockH, 1.5, 1.5, 'FD');

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(fs(8.2));
  doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
  doc.text(pdfSafe(t.analytics.gradeDistTitle), rightChartX + 3, y + 5.5);

  const gradeColors: Record<GradeLetter, [number, number, number]> = {
    A: pickColor(bw, [4, 120, 87], [50, 50, 50]),
    B: pickColor(bw, [16, 185, 129], [90, 90, 90]),
    C: pickColor(bw, [245, 158, 11], [130, 130, 130]),
    D: pickColor(bw, [249, 115, 22], [170, 170, 170]),
    E: pickColor(bw, [220, 38, 38], [205, 205, 205]),
    F: pickColor(bw, [136, 19, 55], [225, 225, 225]),
  };

  const trackX = rightChartX + 12.5;
  const trackW = Math.max(20, chartW - 33);
  GRADES.forEach((g, idx) => {
    const rowY = y + 11.5 + idx * 8.4;
    const count = overallStats.counts[g];
    const pct = overallStats.total > 0 ? (count / overallStats.total) * 100 : 0;
    const rgb = gradeColors[g];

    // Grade pill
    doc.setFillColor(rgb[0], rgb[1], rgb[2]);
    doc.roundedRect(rightChartX + 3, rowY, 7, 5.2, 0.8, 0.8, 'F');
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(fs(7));
    if (bw ? rgb[0] >= 125 : g === 'C') {
      doc.setTextColor(0, 0, 0);
    } else {
      doc.setTextColor(255, 255, 255);
    }
    doc.text(g, rightChartX + 6.5, rowY + 3.7, { align: 'center' });

    // Bar track
    doc.setFillColor(...pickColor(bw, [241, 245, 249], [248, 248, 248]));
    doc.setDrawColor(...pickColor(bw, [203, 213, 225], [80, 80, 80]));
    doc.setLineWidth(0.2);
    doc.roundedRect(trackX, rowY + 0.3, trackW, 4.6, 0.8, 0.8, 'FD');

    // Bar fill
    if (pct > 0) {
      const fillW = Math.max(1.5, (trackW * pct) / 100);
      doc.setFillColor(rgb[0], rgb[1], rgb[2]);
      doc.roundedRect(trackX, rowY + 0.3, fillW, 4.6, 0.8, 0.8, 'F');
    }

    // Count & %
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(fs(6.8));
    doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
    doc.text(`${count} (${pct.toFixed(0)}%)`, rightChartX + chartW - 3, rowY + 3.6, {
      align: 'right',
    });
  });

  y += chartBlockH + 6;

  // Top 10 & Bottom 10
  if (y > breakThreshold) {
    doc.addPage(paperOpt.pdfFormat, 'portrait');
    y = 14;
  }

  const topTen = graded.slice(0, 10);
  const bottomTen = graded.length > 10 ? [...graded].slice(-10).reverse() : [...graded].reverse();

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(fs(9.5));
  doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
  doc.text(pdfSafe(t.analytics.top10), marginX, y);
  y += 2;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [
      [
        pdfSafe(t.results.colPosShort),
        pdfSafe(t.markEntry.colName),
        pdfSafe(t.results.colGender),
        pdfSafe(t.markEntry.colTotal),
        pdfSafe(t.markEntry.colAvg),
        pdfSafe(t.results.gradeLabel),
      ],
    ],
    body: topTen.map((r) => [
      r.p || '-',
      pdfSafe(r.s.n),
      lang === 'sw' ? (r.s.x === 'M' ? 'ME' : 'KE') : (r.s.x === 'M' ? 'M' : 'F'),
      r.t,
      r.a !== null ? r.a.toFixed(1) : '-',
      r.g || '-',
    ]),
    theme: 'grid',
    styles: {
      font: pdfFont,
      fontSize: fs(7.3),
      halign: 'center',
      cellPadding: 1.3,
      textColor: pickColor(bw, [15, 23, 42], [0, 0, 0]),
      lineColor: pickColor(bw, [148, 163, 184], [40, 40, 40]),
    },
    headStyles: {
      fillColor: pickColor(bw, [2, 108, 82], [230, 230, 230]),
      textColor: pickColor(bw, [255, 255, 255], [0, 0, 0]),
    },
    columnStyles: { 1: { halign: 'left', fontStyle: 'bold' } },
  });

  y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40) + 6;
  if (y > breakThreshold) {
    doc.addPage(paperOpt.pdfFormat, 'portrait');
    y = 14;
  }

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(fs(9.5));
  doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
  doc.text(pdfSafe(t.analytics.bottom10), marginX, y);
  y += 2;

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [
      [
        pdfSafe(t.results.colPosShort),
        pdfSafe(t.markEntry.colName),
        pdfSafe(t.results.colGender),
        pdfSafe(t.markEntry.colTotal),
        pdfSafe(t.markEntry.colAvg),
        pdfSafe(t.results.gradeLabel),
      ],
    ],
    body: bottomTen.map((r) => [
      r.p || '-',
      pdfSafe(r.s.n),
      lang === 'sw' ? (r.s.x === 'M' ? 'ME' : 'KE') : (r.s.x === 'M' ? 'M' : 'F'),
      r.t,
      r.a !== null ? r.a.toFixed(1) : '-',
      r.g || '-',
    ]),
    theme: 'grid',
    styles: {
      font: pdfFont,
      fontSize: fs(7.3),
      halign: 'center',
      cellPadding: 1.3,
      textColor: pickColor(bw, [15, 23, 42], [0, 0, 0]),
      lineColor: pickColor(bw, [148, 163, 184], [40, 40, 40]),
    },
    headStyles: {
      fillColor: pickColor(bw, [15, 41, 66], [230, 230, 230]),
      textColor: pickColor(bw, [255, 255, 255], [0, 0, 0]),
    },
    columnStyles: { 1: { halign: 'left', fontStyle: 'bold' } },
  });

  // Optional Exam Comparison Summary
  const comp = params.comparisonData;
  if (comp) {
    y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40) + 6;
    if (y > pageH - 58) {
      doc.addPage(paperOpt.pdfFormat, 'portrait');
      y = 14;
    }

    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(fs(9.5));
    doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
    doc.text(pdfSafe(`${t.analytics.compareTitle} (${comp.label})`), marginX, y);
    y += 3;

    const compW = (contentW - 6) / 3;
    const compH = 12;
    const compBoxes = [
      {
        label: t.analytics.prevAvg,
        val: comp.prevClassAvg !== null ? comp.prevClassAvg.toFixed(1) : '-',
      },
      {
        label: t.analytics.currAvg,
        val: overallStats.avg !== null ? overallStats.avg.toFixed(1) : '-',
      },
      {
        label: t.analytics.classDelta,
        val:
          comp.classDelta !== null
            ? `${comp.classDelta >= 0 ? '+' : ''}${comp.classDelta.toFixed(1)}`
            : '-',
      },
    ];
    compBoxes.forEach((b, idx) => {
      const bx = marginX + idx * (compW + 3);
      doc.setFillColor(...pickColor(bw, [248, 250, 252], [248, 248, 248]));
      doc.setDrawColor(...pickColor(bw, [203, 213, 225], [60, 60, 60]));
      doc.roundedRect(bx, y, compW, compH, 1.2, 1.2, 'FD');
      doc.setFont(pdfFont, 'normal');
      doc.setFontSize(fs(6.8));
      doc.setTextColor(...pickColor(bw, [100, 116, 139], [40, 40, 40]));
      doc.text(pdfSafe(b.label), bx + 3, y + 4.3);
      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(fs(9.5));
      doc.setTextColor(...pickColor(bw, [15, 41, 66], [0, 0, 0]));
      doc.text(b.val, bx + 3, y + 9.8);
    });
    y += compH + 4;

    if (comp.mostImproved.length > 0) {
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX },
        head: [[pdfSafe(t.analytics.mostImproved), pdfSafe(t.analytics.prevAvg), pdfSafe(t.analytics.currAvg), pdfSafe(t.analytics.classDelta)]],
        body: comp.mostImproved.map((d) => [
          pdfSafe(d.student.n),
          d.prevAvg.toFixed(1),
          d.currAvg.toFixed(1),
          `${d.delta >= 0 ? '+' : ''}${d.delta.toFixed(1)}`,
        ]),
        theme: 'grid',
        styles: {
          font: pdfFont,
          fontSize: fs(7.1),
          halign: 'center',
          cellPadding: 1.2,
          textColor: pickColor(bw, [15, 23, 42], [0, 0, 0]),
          lineColor: pickColor(bw, [148, 163, 184], [40, 40, 40]),
        },
        headStyles: {
          fillColor: pickColor(bw, [2, 108, 82], [230, 230, 230]),
          textColor: pickColor(bw, [255, 255, 255], [0, 0, 0]),
        },
        columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
      });
      y = ((doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 25) + 4;
    }

    if (comp.mostDeclined.length > 0) {
      autoTable(doc, {
        startY: y,
        margin: { left: marginX, right: marginX },
        head: [[pdfSafe(t.analytics.mostDeclined), pdfSafe(t.analytics.prevAvg), pdfSafe(t.analytics.currAvg), pdfSafe(t.analytics.classDelta)]],
        body: comp.mostDeclined.map((d) => [
          pdfSafe(d.student.n),
          d.prevAvg.toFixed(1),
          d.currAvg.toFixed(1),
          `${d.delta >= 0 ? '+' : ''}${d.delta.toFixed(1)}`,
        ]),
        theme: 'grid',
        styles: {
          font: pdfFont,
          fontSize: fs(7.1),
          halign: 'center',
          cellPadding: 1.2,
          textColor: pickColor(bw, [15, 23, 42], [0, 0, 0]),
          lineColor: pickColor(bw, [148, 163, 184], [40, 40, 40]),
        },
        headStyles: {
          fillColor: pickColor(bw, [185, 28, 28], [230, 230, 230]),
          textColor: pickColor(bw, [255, 255, 255], [0, 0, 0]),
        },
        columnStyles: { 0: { halign: 'left', fontStyle: 'bold' } },
      });
    }
  }

  // Page numbers on every page
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...pickColor(bw, [100, 116, 139], [40, 40, 40]));
    doc.text(
      `${lang === 'sw' ? 'Ukurasa' : 'Page'} ${p} / ${totalPages}`,
      pageW - marginX,
      pageH - 5,
      { align: 'right' }
    );
  }

  return savePdfDocument(doc, `ROBEMA_Tathmini_Darasa_${state.ui.c}_${state.set.mwaka}.pdf`);
}

export interface PublicStudentReportPdfData {
  verifyCode: string;
  fingerprint: string;
  examStatus: 'Draft' | 'Locked' | 'Published';
  school: {
    name: string;
    council: string;
    region: string;
    ward: string;
    regNo: string;
    headTeacherName: string;
  };
  student: {
    name: string;
    gender: string;
    className: string;
    regNo: string;
  };
  exam: {
    year: number;
    typeLabel: string;
    period: string;
    maxMark: number;
    gradeSystem: 'A-E' | 'A-F';
  };
  summary: {
    total: number;
    average: number | null;
    grade: string;
    rank: number | null;
    totalStudents: number;
    subjectsEntered: number;
  };
  trend?: {
    prevLabel: string;
    prevAverage: number;
    deltaAverage: number;
  } | null;
  subjects: Array<{
    name: string;
    score: number | null;
    grade: string;
  }>;
  remarks: {
    classTeacher: string;
    headTeacher: string;
    attendance: string;
    conduct: string;
    generalProgress: string;
  };
  verifiedAt: string;
}

export function exportPublicStudentReportPdf(
  lang: Lang,
  report: PublicStudentReportPdfData,
  systemName: string,
  qrDataUrl?: string,
  schoolLogoDataUrl?: string
): GeneratedPdfFile {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageW - marginX * 2;
  const pdfFont = 'helvetica';

  const statusLabel =
    report.examStatus === 'Published'
      ? lang === 'sw'
        ? 'Imetangazwa Rasmi'
        : 'Officially Published'
      : report.examStatus === 'Locked'
        ? lang === 'sw'
          ? 'Imefungwa'
          : 'Locked'
        : lang === 'sw'
          ? 'Rasimu (Haijatangazwa)'
          : 'Draft (Not Published)';

  // Outer official frame
  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.5);
  doc.roundedRect(marginX - 4, 9, contentW + 8, pageH - 18, 2.5, 2.5, 'S');

  // Top verified banner
  doc.setFillColor(4, 120, 87);
  doc.roundedRect(marginX, 13, contentW, 13, 2, 2, 'F');
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(255, 255, 255);
  doc.text(
    pdfSafe(
      lang === 'sw'
        ? 'RIPOTI HALALI YA MWANAFUNZI - HAIJAGHUSHIWA'
        : 'OFFICIAL VERIFIED STUDENT REPORT'
    ),
    marginX + 4,
    18.5
  );
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(220, 252, 231);
  doc.text(
    pdfSafe(
      lang === 'sw'
        ? `Alama ya Usalama: ${report.fingerprint}  |  Hali: ${statusLabel}`
        : `Security Hash: ${report.fingerprint}  |  Status: ${statusLabel}`
    ),
    marginX + 4,
    23.2
  );

  let y = 33;

  // Optional logo on left if valid image data URL
  const hasLogo =
    typeof schoolLogoDataUrl === 'string' &&
    /^data:image\/(png|jpeg|jpg);base64,/i.test(schoolLogoDataUrl);
  if (hasLogo) {
    addLogoImage(doc, schoolLogoDataUrl, marginX + 2, y - 3, 18, 18);
  }

  // School & exam header
  const regionLine = formatCouncilHeader(
    report.school.council,
    report.school.region,
    '',
    undefined,
    lang
  );
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(4, 120, 87);
  if (regionLine) {
    doc.text(pdfSafe(regionLine), pageW / 2, y + 1, { align: 'center' });
    y += 5;
  }

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(14);
  doc.setTextColor(15, 23, 42);
  doc.text(
    pdfSafe(formatSchoolNameHeader(report.school.name, undefined, lang) || report.school.name.toUpperCase()),
    pageW / 2,
    y + 2,
    { align: 'center' }
  );
  y += 6;

  if (report.school.regNo || report.school.ward) {
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    const metaParts = [
      report.school.ward ? `${lang === 'sw' ? 'Kata' : 'Ward'}: ${report.school.ward}` : '',
      report.school.regNo ? `${lang === 'sw' ? 'Usajili' : 'Reg'}: ${report.school.regNo}` : '',
    ].filter(Boolean);
    doc.text(pdfSafe(metaParts.join('  |  ')), pageW / 2, y + 0.5, { align: 'center' });
    y += 4.5;
  }

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(10);
  doc.setTextColor(30, 64, 175);
  const examHeading = `${report.exam.typeLabel}${report.exam.period ? ` (${report.exam.period})` : ''} - ${report.exam.year}`;
  doc.text(pdfSafe(examHeading), pageW / 2, y + 1.5, { align: 'center' });
  y += 5;

  // Divider
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.35);
  doc.line(marginX, y, pageW - marginX, y);
  y += 5;

  // Student info box (4 columns)
  const infoBoxH = 16;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, y, contentW, infoBoxH, 2, 2, 'FD');

  const classLabel =
    report.student.className === 'Awali'
      ? 'Awali'
      : `${lang === 'sw' ? 'Darasa' : 'Std'} ${report.student.className}`;
  const infoCols = [
    {
      label: lang === 'sw' ? 'MWANAFUNZI' : 'STUDENT',
      value: report.student.name,
      w: contentW * 0.36,
    },
    {
      label: lang === 'sw' ? 'DARASA' : 'CLASS',
      value: classLabel,
      w: contentW * 0.18,
    },
    {
      label: lang === 'sw' ? 'NAMBA YA USAJILI' : 'REG NUMBER',
      value: report.student.regNo || '-',
      w: contentW * 0.24,
    },
    {
      label: lang === 'sw' ? 'NAFASI DARASANI' : 'CLASS RANK',
      value: report.summary.rank
        ? `${report.summary.rank} / ${report.summary.totalStudents}`
        : '-',
      w: contentW * 0.22,
    },
  ];
  let cx = marginX + 3.5;
  infoCols.forEach((col, idx) => {
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafe(col.label), cx, y + 5.2);
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(idx === 0 ? 9 : 9.5);
    doc.setTextColor(idx === 3 ? 4 : 15, idx === 3 ? 120 : 23, idx === 3 ? 87 : 42);
    const valLines = doc.splitTextToSize(pdfSafe(col.value), col.w - 4);
    doc.text(valLines[0] || '-', cx, y + 11.5);
    cx += col.w;
  });
  y += infoBoxH + 4.5;

  // Summary KPI cards (Total / Average / Grade)
  const kpiGap = 4;
  const kpiW = (contentW - kpiGap * 2) / 3;
  const kpiH = 16;
  const kpis: Array<{
    label: string;
    value: string;
    bg: RgbTuple;
    border: RgbTuple;
    titleColor: RgbTuple;
    valueColor: RgbTuple;
  }> = [
    {
      label: lang === 'sw' ? 'JUMLA YA ALAMA' : 'TOTAL SCORE',
      value: String(report.summary.total),
      bg: [236, 253, 245],
      border: [167, 243, 208],
      titleColor: [4, 120, 87],
      valueColor: [6, 78, 59],
    },
    {
      label: lang === 'sw' ? 'WASTANI' : 'AVERAGE',
      value: report.summary.average !== null ? report.summary.average.toFixed(1) : '-',
      bg: [239, 246, 255],
      border: [191, 219, 254],
      titleColor: [29, 78, 216],
      valueColor: [30, 58, 138],
    },
    {
      label: lang === 'sw' ? 'DARAJA' : 'GRADE',
      value: report.summary.grade || '-',
      bg: [255, 251, 235],
      border: [253, 230, 138],
      titleColor: [180, 83, 9],
      valueColor: [120, 53, 15],
    },
  ];
  kpis.forEach((k, i) => {
    const kx = marginX + i * (kpiW + kpiGap);
    doc.setFillColor(...k.bg);
    doc.setDrawColor(...k.border);
    doc.roundedRect(kx, y, kpiW, kpiH, 2, 2, 'FD');
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(...k.titleColor);
    doc.text(pdfSafe(k.label), kx + kpiW / 2, y + 5.5, { align: 'center' });
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(13.5);
    doc.setTextColor(...k.valueColor);
    doc.text(pdfSafe(k.value), kx + kpiW / 2, y + 12.6, { align: 'center' });
  });
  y += kpiH + 5;

  // Subjects table
  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    head: [
      [
        '#',
        pdfSafe(lang === 'sw' ? 'SOMO' : 'SUBJECT'),
        pdfSafe(
          lang === 'sw'
            ? `ALAMA / ${report.exam.maxMark}`
            : `SCORE / ${report.exam.maxMark}`
        ),
        pdfSafe(lang === 'sw' ? 'DARAJA' : 'GRADE'),
      ],
    ],
    body: report.subjects.map((sub, idx) => [
      String(idx + 1),
      pdfSafe(translateSubjectName(sub.name, lang)),
      sub.score !== null ? String(sub.score) : '-',
      pdfSafe(sub.grade || '-'),
    ]),
    theme: 'grid',
    styles: {
      font: pdfFont,
      fontSize: 9,
      cellPadding: 2.6,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: [30, 64, 175],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center',
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 12 },
      1: { halign: 'left', fontStyle: 'bold' },
      2: { halign: 'center', cellWidth: 34, fontStyle: 'bold' },
      3: { halign: 'center', cellWidth: 26, fontStyle: 'bold', textColor: [4, 120, 87] },
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
  });

  const lastTable = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable;
  y = (lastTable?.finalY ?? y + 30) + 6;

  if (y > pageH - 72) {
    doc.addPage();
    y = 18;
  }

  // Trend, Attendance & Conduct badges line
  const extraItems: string[] = [];
  if (report.trend) {
    const arrow =
      report.trend.deltaAverage > 0 ? '+' : report.trend.deltaAverage < 0 ? '' : '';
    extraItems.push(
      `${lang === 'sw' ? 'Mwenendo' : 'Trend'}: ${arrow}${report.trend.deltaAverage.toFixed(1)} (${lang === 'sw' ? 'kutoka' : 'vs'} ${report.trend.prevLabel})`
    );
  }
  if (report.remarks.attendance) {
    extraItems.push(
      `${lang === 'sw' ? 'Mahudhurio' : 'Attendance'}: ${report.remarks.attendance} ${lang === 'sw' ? 'siku' : 'days'}`
    );
  }
  if (report.remarks.conduct) {
    extraItems.push(
      `${lang === 'sw' ? 'Tabia / Nidhamu' : 'Conduct'}: ${report.remarks.conduct}`
    );
  }
  if (extraItems.length > 0) {
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, y, contentW, 10, 1.8, 1.8, 'FD');
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text(pdfSafe(extraItems.join('   |   ')), marginX + 4, y + 6.4);
    y += 14;
  }

  // Remarks block
  const remarkLines: Array<{ label: string; text: string }> = [];
  if (report.remarks.generalProgress) {
    remarkLines.push({
      label: lang === 'sw' ? 'Maendeleo ya Jumla' : 'General Progress',
      text: report.remarks.generalProgress,
    });
  }
  if (report.remarks.classTeacher) {
    remarkLines.push({
      label: lang === 'sw' ? 'Maoni ya Mwalimu wa Darasa' : 'Class Teacher Remark',
      text: report.remarks.classTeacher,
    });
  }
  if (report.remarks.headTeacher) {
    remarkLines.push({
      label: lang === 'sw' ? 'Maoni ya Mkuu wa Shule' : 'Head Teacher Remark',
      text: report.remarks.headTeacher,
    });
  }
  if (remarkLines.length > 0) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    const computedHeights = remarkLines.map((rl) => {
      const wrapped = doc.splitTextToSize(pdfSafe(`${rl.label}: ${rl.text}`), contentW - 8);
      return wrapped;
    });
    const boxH = 6 + computedHeights.reduce((sum, lines) => sum + lines.length * 4.5 + 1.5, 0);
    doc.roundedRect(marginX, y, contentW, boxH, 2, 2, 'FD');
    let ry = y + 6;
    computedHeights.forEach((lines, idx) => {
      const rl = remarkLines[idx];
      doc.setFont(pdfFont, 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(15, 23, 42);
      const prefix = pdfSafe(`${rl.label}: `);
      doc.text(prefix, marginX + 4, ry);
      const prefixW = doc.getTextWidth(prefix);
      doc.setFont(pdfFont, 'normal');
      doc.setTextColor(51, 65, 85);
      const restWrapped = doc.splitTextToSize(pdfSafe(rl.text), contentW - 8 - Math.min(prefixW, 48));
      if (lines.length === 1 && prefixW + doc.getTextWidth(pdfSafe(rl.text)) <= contentW - 8) {
        doc.text(pdfSafe(rl.text), marginX + 4 + prefixW, ry);
        ry += 6;
      } else {
        doc.text(restWrapped, marginX + 4, ry + 4.3);
        ry += 4.3 + restWrapped.length * 4.3 + 1.8;
      }
    });
    y += boxH + 6;
  }

  // Draft warning note if not published
  if (report.examStatus === 'Draft') {
    doc.setFillColor(255, 251, 235);
    doc.setDrawColor(251, 191, 36);
    doc.roundedRect(marginX, y, contentW, 9, 1.5, 1.5, 'FD');
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(146, 64, 14);
    doc.text(
      pdfSafe(
        lang === 'sw'
          ? 'Tahadhari: Mtihani huu bado upo kwenye hatua ya Rasimu (haujatangazwa rasmi bado).'
          : 'Note: This exam is still in Draft status (not yet officially published).'
      ),
      marginX + 3.5,
      y + 5.7
    );
    y += 13;
  }

  // Footer with Signature line + Verification QR code
  const footerY = Math.max(y + 4, pageH - 46);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(marginX, footerY, pageW - marginX, footerY);

  // Left: Head teacher signature line & metadata
  const sigY = footerY + 14;
  drawDottedLine(doc, marginX + 2, sigY, marginX + 68, sigY);
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(
    pdfSafe(
      report.school.headTeacherName
        ? report.school.headTeacherName
        : lang === 'sw'
          ? 'Mkuu wa Shule'
          : 'Head Teacher'
    ),
    marginX + 2,
    sigY + 4.5
  );
  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    pdfSafe(lang === 'sw' ? 'Mkuu wa Shule / Muhuri Rasmi' : 'Head Teacher / Official Stamp'),
    marginX + 2,
    sigY + 8.5
  );

  doc.setFontSize(7);
  doc.setTextColor(71, 85, 105);
  const verifiedDateStr = (() => {
    try {
      return new Date(report.verifiedAt).toLocaleString(lang === 'sw' ? 'sw-TZ' : 'en-GB');
    } catch {
      return formatCurrentDateDDMMYYYY();
    }
  })();
  doc.text(
    pdfSafe(
      lang === 'sw'
        ? `Imetolewa kupitia ${systemName} | ${verifiedDateStr}`
        : `Issued via ${systemName} | ${verifiedDateStr}`
    ),
    marginX + 2,
    sigY + 15.5
  );
  doc.text(
    pdfSafe(`${lang === 'sw' ? 'Msimbo wa Uhakiki' : 'Verify Code'}: ${report.fingerprint}`),
    marginX + 2,
    sigY + 19.5
  );

  // Right: Verification QR code (30mm crisp lossless PNG for instant camera scanning)
  if (qrDataUrl && qrDataUrl.startsWith('data:image/')) {
    const qrSize = 30;
    const qrX = pageW - marginX - qrSize - 1;
    const qrY = Math.min(footerY + 3, pageH - qrSize - 16);
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(qrX - 1.2, qrY - 1.2, qrSize + 2.4, qrSize + 2.4, 1.2, 1.2, 'FD');
    try {
      doc.addImage(qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize, undefined, 'NONE');
    } catch {
      // Ignore QR encode error
    }
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(15, 23, 42);
    doc.text(
      pdfSafe(lang === 'sw' ? 'Scan Kuhakiki' : 'Scan to Verify'),
      qrX + qrSize / 2,
      qrY + qrSize + 4.2,
      { align: 'center' }
    );
  }

  const safeStudent = report.student.name
    .trim()
    .replace(/[^A-Za-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32) || 'Mwanafunzi';
  const safeClass = report.student.className.replace(/[^A-Za-z0-9]+/g, '');
  const filename = `Ripoti_${safeStudent}_${safeClass}_${report.exam.year}.pdf`;

  return savePdfDocument(doc, filename);
}

export interface PublicClassResultsPdfData {
  school: {
    id: string;
    name: string;
    region: string;
    council: string;
    ward: string;
  };
  exam: {
    key: string;
    year: number;
    type: string;
    period: string;
    className: string;
    maxMark: number;
    gradeSystem: 'A-E' | 'A-F';
  };
  subjects: Array<{
    id: string;
    name: string;
    shortName: string;
  }>;
  stats: {
    totalStudents: number;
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
}

export async function exportPublicClassResultsPdf(
  lang: Lang,
  data: PublicClassResultsPdfData,
  examTypeLabel: string,
  highlightStudentName?: string
): Promise<GeneratedPdfFile> {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const pdfFont = 'helvetica';
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 10;
  const contentW = pageW - marginX * 2;

  // Header band
  doc.setFillColor(15, 41, 66);
  doc.rect(0, 0, pageW, 24, 'F');
  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text(
    pdfSafe(formatSchoolNameHeader(data.school.name, undefined, lang) || data.school.name.toUpperCase()),
    pageW / 2,
    9.5,
    { align: 'center' }
  );

  doc.setFont(pdfFont, 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(219, 234, 254);
  const locCouncil = formatCouncilHeader(data.school.council, data.school.region, '', undefined, lang);
  const locLine = [data.school.ward ? (lang === 'sw' ? data.school.ward : `${data.school.ward} Ward`) : '', locCouncil]
    .filter(Boolean)
    .join(' - ');
  doc.text(pdfSafe(locLine), pageW / 2, 14.5, { align: 'center' });

  doc.setFont(pdfFont, 'bold');
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  const examLine =
    lang === 'sw'
      ? `MATOKEO YA DARASA LA ${data.exam.className} - ${examTypeLabel} (${data.exam.period} ${data.exam.year})`
      : `CLASS ${data.exam.className} RESULTS - ${examTypeLabel} (${data.exam.period} ${data.exam.year})`;
  doc.text(pdfSafe(examLine), pageW / 2, 20.5, { align: 'center' });

  // KPI strip
  const y = 28;
  const kpis = [
    {
      label: lang === 'sw' ? 'WANAFUNZI WOTE' : 'TOTAL STUDENTS',
      value: String(data.stats.totalStudents),
    },
    {
      label: lang === 'sw' ? 'WASTANI WA DARASA' : 'CLASS AVERAGE',
      value: data.stats.classAverage !== null ? data.stats.classAverage.toFixed(1) : '-',
    },
    {
      label: lang === 'sw' ? 'WALIOFAULU' : 'PASSED',
      value: String(data.stats.passedCount),
    },
    {
      label: lang === 'sw' ? 'KIWANGO CHA UFAULU' : 'PASS RATE',
      value: `${data.stats.passRate.toFixed(1)}%`,
    },
  ];
  const gap = 4;
  const boxW = (contentW - gap * (kpis.length - 1)) / kpis.length;
  kpis.forEach((kpi, idx) => {
    const x = marginX + idx * (boxW + gap);
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, y, boxW, 12, 1.5, 1.5, 'FD');
    doc.setFont(pdfFont, 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(71, 85, 105);
    doc.text(pdfSafe(kpi.label), x + boxW / 2, y + 4.3, { align: 'center' });
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafe(kpi.value), x + boxW / 2, y + 9.8, { align: 'center' });
  });

  const normalizedHighlight = (highlightStudentName || '').trim().toUpperCase();
  const subjCols = data.subjects.slice(0, 12);

  const head: RowInput[] = [
    [
      pdfSafe(lang === 'sw' ? 'NAF' : 'RANK'),
      pdfSafe(lang === 'sw' ? 'JINA LA MWANAFUNZI' : 'STUDENT NAME'),
      pdfSafe(lang === 'sw' ? 'JINS' : 'SEX'),
      ...subjCols.map((sub) => pdfSafe(translateSubjectShortName(sub.shortName, sub.name, lang).toUpperCase())),
      pdfSafe(lang === 'sw' ? 'JUMLA' : 'TOTAL'),
      pdfSafe(lang === 'sw' ? 'WAST' : 'AVG'),
      pdfSafe(lang === 'sw' ? 'DRJ' : 'GRD'),
    ],
  ];

  const body: RowInput[] = data.rows.map((row) => [
    String(row.rank),
    pdfSafe(row.name),
    lang === 'sw' ? (row.gender === 'M' ? 'ME' : 'KE') : (row.gender === 'M' ? 'M' : 'F'),
    ...subjCols.map((sub) => {
      const val = row.scores[sub.id];
      return val !== null && val !== undefined ? String(val) : '-';
    }),
    String(row.total),
    row.average !== null ? row.average.toFixed(1) : '-',
    pdfSafe(row.grade || '-'),
  ]);

  autoTable(doc, {
    startY: y + 16,
    margin: { left: marginX, right: marginX, bottom: 10 },
    tableWidth: contentW,
    head,
    body,
    theme: 'grid',
    showHead: 'everyPage',
    styles: {
      font: pdfFont,
      fontSize: subjCols.length > 8 ? 6.2 : 7,
      cellPadding: 1.5,
      halign: 'center',
      valign: 'middle',
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.18,
    },
    headStyles: {
      fillColor: [30, 64, 175],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 11, fontStyle: 'bold' },
      1: { cellWidth: 52, halign: 'left', fontStyle: 'bold' },
      2: { cellWidth: 10 },
    },
    didParseCell: (hookData) => {
      if (hookData.section !== 'body') return;
      const row = data.rows[hookData.row.index];
      if (!row) return;
      if (normalizedHighlight && row.name.trim().toUpperCase() === normalizedHighlight) {
        hookData.cell.styles.fillColor = [219, 234, 254];
        hookData.cell.styles.textColor = [30, 58, 138];
        hookData.cell.styles.fontStyle = 'bold';
      }
    },
  });

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont(pdfFont, 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(
      pdfSafe(`${lang === 'sw' ? 'Matokeo Rasmi Yaliyotangazwa' : 'Officially Published Results'} • ${formatCurrentDateDDMMYYYY()}`),
      marginX,
      pageH - 4
    );
    doc.text(
      `${lang === 'sw' ? 'Ukurasa' : 'Page'} ${p} / ${totalPages}`,
      pageW - marginX,
      pageH - 4,
      { align: 'right' }
    );
  }

  const safeClass = data.exam.className.replace(/[^A-Za-z0-9]+/g, '');
  const safePeriod = data.exam.period.replace(/[^A-Za-z0-9]+/g, '_').slice(0, 24);
  return savePdfDocument(doc, `Matokeo_Darasa_${safeClass}_${safePeriod}_${data.exam.year}.pdf`);
}

export interface PublishedNectaPdfStudentRow {
  candNo: string;
  sex: 'M' | 'F';
  name: string;
  subjectsText: string;
}

export interface PublishedNectaSubjectRow {
  code: string;
  name: string;
  registered: number;
  sat: number;
  withheld: number;
  withResults: number;
  passed: number;
  avg: number | null;
  grade: GradeLetter | '';
  bandLabel: string;
}

export interface PublishedNectaPdfInput {
  councilHeader: string;
  examHeading: string;
  schoolLine: string;
  className: string;
  year: number;
  period: string;
  maxMark: number;
  passRangeLabel: string;
  satCount: number;
  schoolAvg: number | null;
  schoolGrade: GradeLetter | '';
  schoolRemark: string;
  gradeColumns: GradeLetter[];
  boysCounts: Record<GradeLetter, number>;
  girlsCounts: Record<GradeLetter, number>;
  totalCounts: Record<GradeLetter, number>;
  rows: PublishedNectaPdfStudentRow[];
  subjectRows: PublishedNectaSubjectRow[];
}

function getNectaGradeBadgeColors(grade: GradeLetter | ''): { bg: RgbTuple; text: RgbTuple } {
  if (grade === 'A') return { bg: [0, 128, 0], text: [17, 34, 17] };
  if (grade === 'B') return { bg: [0, 230, 0], text: [17, 34, 17] };
  if (grade === 'C') return { bg: [230, 255, 51], text: [102, 0, 0] };
  if (grade === 'D') return { bg: [255, 102, 0], text: [128, 0, 0] };
  return { bg: [255, 0, 0], text: [255, 255, 255] };
}

export function exportPublishedNectaPdf(
  lang: Lang,
  data: PublishedNectaPdfInput
): GeneratedPdfFile {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 8;

  const BG_BLUE: RgbTuple = [173, 216, 230]; // #ADD8E6
  const TEXT_PURPLE: RgbTuple = [90, 24, 120]; // #5A1878
  const CREAM_FILL: RgbTuple = [255, 253, 232]; // #FFFDE8
  const BORDER_MAGENTA: RgbTuple = [184, 59, 146]; // #B83B92

  const paintPageBg = () => {
    doc.setFillColor(BG_BLUE[0], BG_BLUE[1], BG_BLUE[2]);
    doc.rect(0, 0, pageW, pageH, 'F');
  };

  paintPageBg();

  let y = 12;

  // Dynamic system header (from school/system settings — NO hardcoded NECTA/SFNA text)
  doc.setFont('times', 'bold');
  doc.setTextColor(TEXT_PURPLE[0], TEXT_PURPLE[1], TEXT_PURPLE[2]);

  doc.setFontSize(12);
  doc.text(pdfSafe(data.councilHeader.toUpperCase()), marginX, y);
  y += 8.5;

  doc.setFontSize(17);
  const headingLines = doc.splitTextToSize(
    pdfSafe(data.examHeading.toUpperCase()),
    pageW - marginX * 2
  ) as string[];
  doc.text(headingLines, marginX, y);
  y += headingLines.length * 7 + 1.5;

  doc.setFontSize(11);
  doc.text(pdfSafe(data.schoolLine.toUpperCase()), marginX, y);
  y += 8;

  // Summary lines
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  const satLabel = lang === 'sw' ? 'WALIOFANYA MTIHANI' : 'CANDIDATES SAT';
  doc.text(pdfSafe(`${satLabel} : ${data.satCount}`), marginX, y);
  y += 4.8;

  const avgLabel = lang === 'sw' ? 'WASTANI WA SHULE' : 'SCHOOL AVERAGE';
  const avgStr = data.schoolAvg != null ? data.schoolAvg.toFixed(2) : '-';
  const avgPrefix = pdfSafe(`${avgLabel} : ${avgStr} `);
  doc.text(avgPrefix, marginX, y);

  if (data.schoolGrade) {
    const prefixW = doc.getTextWidth(avgPrefix);
    const gradeLabel =
      lang === 'sw'
        ? `DARAJA ${data.schoolGrade} (${data.schoolRemark.toUpperCase()})`
        : `GRADE ${data.schoolGrade} (${data.schoolRemark.toUpperCase()})`;
    const safeGradeLabel = pdfSafe(gradeLabel);
    const badgeColors = getNectaGradeBadgeColors(data.schoolGrade);
    doc.setFont('times', 'bold');
    const badgeW = doc.getTextWidth(safeGradeLabel) + 3.6;
    doc.setFillColor(badgeColors.bg[0], badgeColors.bg[1], badgeColors.bg[2]);
    doc.rect(marginX + prefixW, y - 3.6, badgeW, 4.7, 'F');
    doc.setTextColor(badgeColors.text[0], badgeColors.text[1], badgeColors.text[2]);
    doc.text(safeGradeLabel, marginX + prefixW + 1.8, y);
  }
  y += 8;

  // MADARAJA YA UFAULU WA JUMLA
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(TEXT_PURPLE[0], TEXT_PURPLE[1], TEXT_PURPLE[2]);
  doc.text(
    pdfSafe(lang === 'sw' ? 'MADARAJA YA UFAULU WA JUMLA' : 'OVERALL PERFORMANCE GRADES'),
    marginX,
    y
  );
  y += 1.6;

  const gradeSummaryHead = [
    lang === 'sw' ? 'JINSI' : 'SEX',
    ...data.gradeColumns,
  ];
  const gradeSummaryBody: RowInput[] = [
    [
      lang === 'sw' ? 'WAS' : 'BOYS',
      ...data.gradeColumns.map((g) => String(data.boysCounts[g] ?? 0)),
    ],
    [
      lang === 'sw' ? 'WAV' : 'GIRLS',
      ...data.gradeColumns.map((g) => String(data.girlsCounts[g] ?? 0)),
    ],
    [
      lang === 'sw' ? 'JUMLA' : 'TOTAL',
      ...data.gradeColumns.map((g) => String(data.totalCounts[g] ?? 0)),
    ],
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: marginX, right: marginX },
    tableWidth: 'wrap',
    head: [gradeSummaryHead],
    body: gradeSummaryBody,
    theme: 'grid',
    styles: {
      font: 'times',
      fontSize: 8.5,
      textColor: TEXT_PURPLE,
      fillColor: CREAM_FILL,
      lineColor: BORDER_MAGENTA,
      lineWidth: 0.35,
      cellPadding: { top: 1.2, bottom: 1.2, left: 2.5, right: 2.5 },
      halign: 'center',
      valign: 'middle',
    },
    headStyles: {
      fontStyle: 'bold',
      fillColor: CREAM_FILL,
      textColor: TEXT_PURPLE,
      lineColor: BORDER_MAGENTA,
      lineWidth: 0.35,
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 16 },
    },
  });

  const afterSummaryY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 20;

  // Main Candidates Results Table
  autoTable(doc, {
    startY: afterSummaryY + 6,
    margin: { top: 10, left: marginX, right: marginX, bottom: 10 },
    head: [['CAND. NO', 'SEX', 'CANDIDATE NAME', 'SUBJECTS']],
    body: data.rows.map((r) => [
      pdfSafe(r.candNo),
      pdfSafe(r.sex),
      pdfSafe(r.name),
      pdfSafe(r.subjectsText),
    ]),
    theme: 'grid',
    willDrawPage: (hookData) => {
      if (hookData.pageNumber > 1) {
        paintPageBg();
      }
    },
    styles: {
      font: 'times',
      fontSize: 7.5,
      textColor: TEXT_PURPLE,
      fillColor: CREAM_FILL,
      lineColor: BORDER_MAGENTA,
      lineWidth: 0.3,
      cellPadding: { top: 1.15, bottom: 1.15, left: 1.8, right: 1.8 },
      valign: 'middle',
      overflow: 'linebreak',
    },
    headStyles: {
      fontStyle: 'bold',
      fillColor: CREAM_FILL,
      textColor: TEXT_PURPLE,
      lineColor: BORDER_MAGENTA,
      lineWidth: 0.35,
      halign: 'center',
      fontSize: 7.8,
    },
    columnStyles: {
      0: { cellWidth: 27, halign: 'center', font: 'times' },
      1: { cellWidth: 10, halign: 'center' },
      2: { cellWidth: 64, halign: 'left' },
      3: { halign: 'left' },
    },
  });

  // Subject Performance in Competency Bands Table (matching attached NECTA template)
  if (data.subjectRows.length > 0) {
    const afterMainY =
      (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 60;
    let subjStartY = afterMainY + 7;
    if (subjStartY + 34 > pageH - 10) {
      doc.addPage();
      paintPageBg();
      subjStartY = 12;
    }

    const subjTitle =
      lang === 'sw'
        ? 'UFAULU WA MASOMO KATIKA MAKUNDI YA UMAHIRI'
        : 'SUBJECT PERFORMANCE IN COMPETENCY BANDS';
    const passColHeader =
      lang === 'sw'
        ? `WALIOFAULU (GREDI ${data.passRangeLabel})`
        : `PASSED (GRADE ${data.passRangeLabel})`;
    const avgColHeader =
      lang === 'sw'
        ? `WASTANI WA ALAMA (/${data.maxMark})`
        : `AVERAGE SCORE (/${data.maxMark})`;

    autoTable(doc, {
      startY: subjStartY,
      margin: { top: 10, left: marginX, right: marginX, bottom: 10 },
      head: [
        [
          {
            content: pdfSafe(subjTitle),
            colSpan: 9,
            styles: {
              halign: 'left',
              fontSize: 8.5,
              fontStyle: 'normal',
              fillColor: CREAM_FILL,
              textColor: TEXT_PURPLE,
              cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 },
            },
          },
        ],
        [
          lang === 'sw' ? 'NAMBA' : 'CODE',
          lang === 'sw' ? 'SOMO' : 'SUBJECT',
          lang === 'sw' ? 'WALIOSAJILIWA' : 'REGISTERED',
          lang === 'sw' ? 'WALIOFANYA' : 'SAT',
          lang === 'sw' ? 'WALIOFUTIWA/SITISHIWA' : 'WITHHELD/CANCELLED',
          lang === 'sw' ? 'WENYE MATOKEO' : 'WITH RESULTS',
          pdfSafe(passColHeader),
          pdfSafe(avgColHeader),
          lang === 'sw' ? 'KUNDI LA UMAHIRI' : 'COMPETENCY BAND',
        ],
      ],
      body: data.subjectRows.map((sr) => [
        pdfSafe(sr.code),
        pdfSafe(sr.name),
        String(sr.registered),
        String(sr.sat),
        String(sr.withheld),
        String(sr.withResults),
        String(sr.passed),
        sr.avg != null ? sr.avg.toFixed(2) : '-',
        pdfSafe(sr.bandLabel),
      ]),
      theme: 'grid',
      willDrawPage: (hookData) => {
        if (hookData.pageNumber > 1) {
          paintPageBg();
        }
      },
      styles: {
        font: 'times',
        fontSize: 7.5,
        textColor: TEXT_PURPLE,
        fillColor: CREAM_FILL,
        lineColor: BORDER_MAGENTA,
        lineWidth: 0.3,
        cellPadding: { top: 1.25, bottom: 1.25, left: 1.8, right: 1.8 },
        valign: 'middle',
      },
      headStyles: {
        fontStyle: 'bold',
        fillColor: CREAM_FILL,
        textColor: TEXT_PURPLE,
        lineColor: BORDER_MAGENTA,
        lineWidth: 0.35,
        halign: 'center',
        fontSize: 6.8,
      },
      columnStyles: {
        0: { cellWidth: 16, halign: 'center' },
        1: { cellWidth: 66, halign: 'left' },
        2: { cellWidth: 23, halign: 'left' },
        3: { cellWidth: 19, halign: 'left' },
        4: { cellWidth: 32, halign: 'left' },
        5: { cellWidth: 24, halign: 'left' },
        6: { cellWidth: 31, halign: 'left' },
        7: { cellWidth: 30, halign: 'left' },
        8: { cellWidth: 40, halign: 'left' },
      },
      didDrawCell: (hookData) => {
        if (hookData.section !== 'body' || hookData.column.index !== 8) return;
        const sr = data.subjectRows[hookData.row.index];
        if (!sr || !sr.grade || !sr.bandLabel) return;
        const badgeColors = getNectaGradeBadgeColors(sr.grade);
        const padX = 1.1;
        const padY = 0.6;
        const rectX = hookData.cell.x + padX;
        const rectY = hookData.cell.y + padY;
        const rectW = Math.max(4, hookData.cell.width - padX * 2);
        const rectH = Math.max(3, hookData.cell.height - padY * 2);
        doc.setFillColor(badgeColors.bg[0], badgeColors.bg[1], badgeColors.bg[2]);
        doc.rect(rectX, rectY, rectW, rectH, 'F');
        doc.setFont('times', 'bold');
        doc.setFontSize(7.2);
        doc.setTextColor(badgeColors.text[0], badgeColors.text[1], badgeColors.text[2]);
        doc.text(
          pdfSafe(sr.bandLabel),
          hookData.cell.x + hookData.cell.width / 2,
          hookData.cell.y + hookData.cell.height / 2 + 0.9,
          { align: 'center' }
        );
      },
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('times', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(TEXT_PURPLE[0], TEXT_PURPLE[1], TEXT_PURPLE[2]);
    doc.text(
      pdfSafe(`${lang === 'sw' ? 'Matokeo Yaliyotangazwa' : 'Published Results'} • ${formatCurrentDateDDMMYYYY()}`),
      marginX,
      pageH - 4
    );
    doc.text(
      `${lang === 'sw' ? 'Ukurasa' : 'Page'} ${p} / ${totalPages}`,
      pageW - marginX,
      pageH - 4,
      { align: 'right' }
    );
  }

  const safeClass = data.className.replace(/[^A-Za-z0-9]+/g, '') || 'Darasa';
  const safePeriod = (data.period || '').replace(/[^A-Za-z0-9]+/g, '_').slice(0, 20);
  const periodPart = safePeriod ? `_${safePeriod}` : '';
  return savePdfDocument(doc, `Chapa_Matokeo_${safeClass}${periodPart}_${data.year}.pdf`);
}
