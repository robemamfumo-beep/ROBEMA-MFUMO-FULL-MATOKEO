export type AnalyticsPaperSizeId =
  | 'A4'
  | 'A5'
  | 'A3'
  | 'A6'
  | 'B4'
  | 'B5'
  | 'Letter'
  | 'Legal'
  | 'Tabloid'
  | 'Executive'
  | 'Folio'
  | 'Statement';

export interface AnalyticsFontOption {
  id: string;
  label: string;
  cssFamily: string;
  pdfFont: 'times' | 'helvetica' | 'courier';
}

export interface AnalyticsPaperOption {
  id: AnalyticsPaperSizeId;
  label: string;
  widthMm: number;
  heightMm: number;
  cssPageSize: string;
  pdfFormat: string | [number, number];
}

export type PrintColorMode = 'color' | 'black';
export type PaperOrientation = 'portrait' | 'landscape';

export interface AnalyticsFormatConfig {
  fontFamily: string;
  fontSize: number;
  paperSize: AnalyticsPaperSizeId;
  colorMode?: PrintColorMode;
  orientation?: PaperOrientation;
}

export const ANALYTICS_FONT_OPTIONS: AnalyticsFontOption[] = [
  {
    id: 'Times New Roman',
    label: 'Times New Roman',
    cssFamily: '"Times New Roman", Times, Georgia, serif',
    pdfFont: 'times',
  },
  {
    id: 'Arial',
    label: 'Arial',
    cssFamily: 'Arial, Helvetica, sans-serif',
    pdfFont: 'helvetica',
  },
  {
    id: 'Calibri',
    label: 'Calibri',
    cssFamily: 'Calibri, "Segoe UI", Arial, sans-serif',
    pdfFont: 'helvetica',
  },
  {
    id: 'Georgia',
    label: 'Georgia',
    cssFamily: 'Georgia, "Times New Roman", serif',
    pdfFont: 'times',
  },
  {
    id: 'Verdana',
    label: 'Verdana',
    cssFamily: 'Verdana, Geneva, sans-serif',
    pdfFont: 'helvetica',
  },
  {
    id: 'Tahoma',
    label: 'Tahoma',
    cssFamily: 'Tahoma, Geneva, sans-serif',
    pdfFont: 'helvetica',
  },
  {
    id: 'Trebuchet MS',
    label: 'Trebuchet MS',
    cssFamily: '"Trebuchet MS", Helvetica, sans-serif',
    pdfFont: 'helvetica',
  },
  {
    id: 'Garamond',
    label: 'Garamond',
    cssFamily: 'Garamond, "Times New Roman", serif',
    pdfFont: 'times',
  },
  {
    id: 'Palatino Linotype',
    label: 'Palatino Linotype',
    cssFamily: '"Palatino Linotype", "Book Antiqua", Palatino, serif',
    pdfFont: 'times',
  },
  {
    id: 'Courier New',
    label: 'Courier New',
    cssFamily: '"Courier New", Courier, monospace',
    pdfFont: 'courier',
  },
  {
    id: 'Plus Jakarta Sans',
    label: 'Plus Jakarta Sans',
    cssFamily: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
    pdfFont: 'helvetica',
  },
  {
    id: 'Public Sans',
    label: 'Public Sans',
    cssFamily: '"Public Sans", ui-sans-serif, system-ui, sans-serif',
    pdfFont: 'helvetica',
  },
];

export const ANALYTICS_FONT_SIZES: number[] = Array.from(
  { length: 93 },
  (_, idx) => idx + 8
); // 8 .. 100

export const ANALYTICS_PAPER_OPTIONS: AnalyticsPaperOption[] = [
  {
    id: 'A4',
    label: 'A4 (210 × 297 mm)',
    widthMm: 210,
    heightMm: 297,
    cssPageSize: 'A4 portrait',
    pdfFormat: 'a4',
  },
  {
    id: 'A5',
    label: 'A5 (148 × 210 mm)',
    widthMm: 148,
    heightMm: 210,
    cssPageSize: 'A5 portrait',
    pdfFormat: 'a5',
  },
  {
    id: 'A3',
    label: 'A3 (297 × 420 mm)',
    widthMm: 297,
    heightMm: 420,
    cssPageSize: 'A3 portrait',
    pdfFormat: 'a3',
  },
  {
    id: 'A6',
    label: 'A6 (105 × 148 mm)',
    widthMm: 105,
    heightMm: 148,
    cssPageSize: '105mm 148mm',
    pdfFormat: [105, 148],
  },
  {
    id: 'B4',
    label: 'B4 (250 × 353 mm)',
    widthMm: 250,
    heightMm: 353,
    cssPageSize: 'B4 portrait',
    pdfFormat: 'b4',
  },
  {
    id: 'B5',
    label: 'B5 (176 × 250 mm)',
    widthMm: 176,
    heightMm: 250,
    cssPageSize: 'B5 portrait',
    pdfFormat: 'b5',
  },
  {
    id: 'Letter',
    label: 'Letter (216 × 279 mm)',
    widthMm: 215.9,
    heightMm: 279.4,
    cssPageSize: 'letter portrait',
    pdfFormat: 'letter',
  },
  {
    id: 'Legal',
    label: 'Legal (216 × 356 mm)',
    widthMm: 215.9,
    heightMm: 355.6,
    cssPageSize: 'legal portrait',
    pdfFormat: 'legal',
  },
  {
    id: 'Tabloid',
    label: 'Tabloid / Ledger (279 × 432 mm)',
    widthMm: 279.4,
    heightMm: 431.8,
    cssPageSize: '279.4mm 431.8mm',
    pdfFormat: 'tabloid',
  },
  {
    id: 'Executive',
    label: 'Executive (184 × 267 mm)',
    widthMm: 184.15,
    heightMm: 266.7,
    cssPageSize: '184.15mm 266.7mm',
    pdfFormat: [184.15, 266.7],
  },
  {
    id: 'Folio',
    label: 'Folio / F4 (210 × 330 mm)',
    widthMm: 210,
    heightMm: 330,
    cssPageSize: '210mm 330mm',
    pdfFormat: [210, 330],
  },
  {
    id: 'Statement',
    label: 'Statement (140 × 216 mm)',
    widthMm: 139.7,
    heightMm: 215.9,
    cssPageSize: '139.7mm 215.9mm',
    pdfFormat: [139.7, 215.9],
  },
];

export const DEFAULT_ANALYTICS_FORMAT: AnalyticsFormatConfig = {
  fontFamily: 'Times New Roman',
  fontSize: 12,
  paperSize: 'A4',
  colorMode: 'color',
};

export const DEFAULT_REPORTS_FORMAT: AnalyticsFormatConfig = {
  fontFamily: 'Times New Roman',
  fontSize: 12,
  paperSize: 'A5',
  colorMode: 'color',
  orientation: 'portrait',
};

export const DEFAULT_RESULTS_FORMAT: AnalyticsFormatConfig = {
  fontFamily: 'Times New Roman',
  fontSize: 12,
  paperSize: 'A4',
  colorMode: 'color',
  orientation: 'landscape',
};

export function getAnalyticsFontOption(fontId: string | undefined): AnalyticsFontOption {
  return (
    ANALYTICS_FONT_OPTIONS.find((f) => f.id === fontId) || ANALYTICS_FONT_OPTIONS[0]
  );
}

export function getAnalyticsPaperOption(
  paperId: AnalyticsPaperSizeId | string | undefined
): AnalyticsPaperOption {
  return (
    ANALYTICS_PAPER_OPTIONS.find((p) => p.id === paperId) || ANALYTICS_PAPER_OPTIONS[0]
  );
}

export function toLandscapeCssPageSize(paper: AnalyticsPaperOption): string {
  if (/\bportrait\b/i.test(paper.cssPageSize)) {
    return paper.cssPageSize.replace(/\bportrait\b/i, 'landscape');
  }
  const w = Math.max(paper.widthMm, paper.heightMm);
  const h = Math.min(paper.widthMm, paper.heightMm);
  return `${w}mm ${h}mm`;
}

export function sanitizePrintColorMode(
  mode: unknown,
  fallback: PrintColorMode = 'color'
): PrintColorMode {
  return mode === 'black' ? 'black' : mode === 'color' ? 'color' : fallback;
}

export function sanitizeAnalyticsFormat(
  parsed: Partial<AnalyticsFormatConfig> | null | undefined,
  fallback: AnalyticsFormatConfig = DEFAULT_ANALYTICS_FORMAT
): AnalyticsFormatConfig {
  if (!parsed || typeof parsed !== 'object') return fallback;
  const validFont = getAnalyticsFontOption(parsed.fontFamily).id;
  const validPaper = getAnalyticsPaperOption(parsed.paperSize).id;
  const sizeNum = Number(parsed.fontSize);
  const validSize =
    Number.isFinite(sizeNum) && sizeNum >= 8 && sizeNum <= 100
      ? Math.round(sizeNum)
      : fallback.fontSize;
  const validColor = sanitizePrintColorMode(parsed.colorMode, fallback.colorMode || 'color');
  const validOrientation: PaperOrientation =
    parsed.orientation === 'portrait'
      ? 'portrait'
      : parsed.orientation === 'landscape'
        ? 'landscape'
        : fallback.orientation || 'landscape';
  return {
    fontFamily: validFont,
    fontSize: validSize,
    paperSize: validPaper,
    colorMode: validColor,
    orientation: validOrientation,
  };
}

const LS_ANALYTICS_FORMAT = 'robema_analytics_format_v1';
const LS_REPORTS_FORMAT = 'robema_reports_format_v2';
const LS_RESULTS_FORMAT = 'robema_results_format_v1';
const LS_WARD_PRINT_COLOR = 'robema_ward_print_color_v1';

function readFormatFromStorage(
  key: string,
  fallback: AnalyticsFormatConfig
): AnalyticsFormatConfig {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      return sanitizeAnalyticsFormat(JSON.parse(raw) as Partial<AnalyticsFormatConfig>, fallback);
    }
  } catch {
    // ignore storage errors
  }
  return { ...fallback };
}

function writeFormatToStorage(key: string, config: AnalyticsFormatConfig): void {
  try {
    localStorage.setItem(key, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

let inMemoryAnalyticsFormat: AnalyticsFormatConfig = readFormatFromStorage(
  LS_ANALYTICS_FORMAT,
  DEFAULT_ANALYTICS_FORMAT
);
let inMemoryReportsFormat: AnalyticsFormatConfig = readFormatFromStorage(
  LS_REPORTS_FORMAT,
  DEFAULT_REPORTS_FORMAT
);
let inMemoryResultsFormat: AnalyticsFormatConfig = readFormatFromStorage(
  LS_RESULTS_FORMAT,
  DEFAULT_RESULTS_FORMAT
);

export function loadAnalyticsFormat(): AnalyticsFormatConfig {
  return inMemoryAnalyticsFormat;
}

export function saveAnalyticsFormat(config: AnalyticsFormatConfig): void {
  const clean = sanitizeAnalyticsFormat(config, DEFAULT_ANALYTICS_FORMAT);
  inMemoryAnalyticsFormat = clean;
  writeFormatToStorage(LS_ANALYTICS_FORMAT, clean);
}

export function loadReportsFormat(): AnalyticsFormatConfig {
  return inMemoryReportsFormat;
}

export function saveReportsFormat(config: AnalyticsFormatConfig): void {
  const clean = sanitizeAnalyticsFormat(config, DEFAULT_REPORTS_FORMAT);
  inMemoryReportsFormat = clean;
  writeFormatToStorage(LS_REPORTS_FORMAT, clean);
}

export function loadResultsFormat(): AnalyticsFormatConfig {
  return inMemoryResultsFormat;
}

export function saveResultsFormat(config: AnalyticsFormatConfig): void {
  const clean = sanitizeAnalyticsFormat(config, DEFAULT_RESULTS_FORMAT);
  inMemoryResultsFormat = clean;
  writeFormatToStorage(LS_RESULTS_FORMAT, clean);
}

export function loadWardPrintColor(): PrintColorMode {
  try {
    return sanitizePrintColorMode(localStorage.getItem(LS_WARD_PRINT_COLOR), 'color');
  } catch {
    return 'color';
  }
}

export function saveWardPrintColor(mode: PrintColorMode): void {
  try {
    localStorage.setItem(LS_WARD_PRINT_COLOR, sanitizePrintColorMode(mode, 'color'));
  } catch {
    // ignore
  }
}
