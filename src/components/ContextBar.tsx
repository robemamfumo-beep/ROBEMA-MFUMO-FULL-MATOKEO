import React from 'react';
import {
  CLASSES,
  EXAM_TYPES,
  ExamType,
  SchoolClass,
  Student,
} from '../types/school';
import {
  ANALYTICS_FONT_OPTIONS,
  ANALYTICS_FONT_SIZES,
  ANALYTICS_PAPER_OPTIONS,
  AnalyticsFormatConfig,
  AnalyticsPaperSizeId,
  PaperOrientation,
  PrintColorMode,
} from '../utils/analyticsFormat';
import { PrintColorToggle } from './PrintColorToggle';
import { Lang, TRANSLATIONS } from '../i18n/translations';

const SWAHILI_MONTHS = [
  'JANUARI',
  'FEBRUARI',
  'MACHI',
  'APRILI',
  'MEI',
  'JUNI',
  'JULAI',
  'AGOSTI',
  'SEPTEMBA',
  'OKTOBA',
  'NOVEMBA',
  'DESEMBA',
] as const;

const KIPINDI_WEEKS = ['WIKI YA 1', 'WIKI YA 2', 'WIKI YA 3', 'WIKI YA 4'] as const;

function parseKipindiValue(raw: string): {
  monthValue: string;
  weekValue: string;
  isCanonicalMonth: boolean;
  legacyValue: string;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) {
    return { monthValue: '', weekValue: '', isCanonicalMonth: false, legacyValue: '' };
  }

  const monthPattern = SWAHILI_MONTHS.join('|');
  const match = trimmed.match(
    new RegExp(`^(${monthPattern})(?:\\s*[-–,]\\s*(WIKI YA [1-4]))?$`, 'i')
  );
  if (match) {
    const matchedMonth =
      SWAHILI_MONTHS.find((m) => m.toLowerCase() === match[1].toLowerCase()) ||
      match[1].toUpperCase();
    const matchedWeek = match[2]
      ? KIPINDI_WEEKS.find((w) => w.toLowerCase() === match[2].toLowerCase()) || ''
      : '';
    return {
      monthValue: matchedMonth,
      weekValue: matchedWeek,
      isCanonicalMonth: true,
      legacyValue: '',
    };
  }

  return {
    monthValue: trimmed,
    weekValue: '',
    isCanonicalMonth: false,
    legacyValue: trimmed,
  };
}

interface ContextBarProps {
  lang: Lang;
  allowedClasses?: SchoolClass[];
  enabledExamTypes?: ExamType[];
  selectedClass: SchoolClass;
  onChangeClass: (cls: SchoolClass) => void;
  selectedExam: ExamType;
  onChangeExam: (exam: ExamType) => void;
  kipindi: string;
  onChangeKipindi: (k: string) => void;
  showStudentSelector?: boolean;
  studentsInClass?: Student[];
  selectedStudentId?: number;
  onChangeStudent?: (studentId: number) => void;
  hideExamFields?: boolean;
  inlineThreeCol?: boolean;
  showAnalyticsFormatFields?: boolean;
  showOrientationField?: boolean;
  analyticsFormat?: AnalyticsFormatConfig;
  onChangeAnalyticsFormat?: (next: AnalyticsFormatConfig) => void;
}

export const ContextBar: React.FC<ContextBarProps> = ({
  lang,
  allowedClasses,
  enabledExamTypes,
  selectedClass,
  onChangeClass,
  selectedExam,
  onChangeExam,
  kipindi,
  onChangeKipindi,
  showStudentSelector = false,
  studentsInClass = [],
  selectedStudentId,
  onChangeStudent,
  hideExamFields = false,
  inlineThreeCol = false,
  showAnalyticsFormatFields = false,
  showOrientationField = false,
  analyticsFormat,
  onChangeAnalyticsFormat,
}) => {
  const t = TRANSLATIONS[lang];
  const classOptions =
    allowedClasses && allowedClasses.length > 0 ? allowedClasses : [...CLASSES];
  const allExamKeys = Object.keys(EXAM_TYPES) as ExamType[];
  const examOptions =
    enabledExamTypes && enabledExamTypes.length > 0
      ? allExamKeys.filter((k) => enabledExamTypes.includes(k) || k === selectedExam)
      : allExamKeys;

  const luminousSelectClass =
    'h-10.5 w-full rounded-xl border border-[#025C47]/45 bg-white px-3.5 text-sm font-semibold text-[#0C2B23] focus:border-[#025C47] focus:outline-none disabled:bg-slate-100 dark:border-emerald-400/60 dark:bg-[#092620] dark:text-white dark:shadow-[0_0_16px_-4px_rgba(16,185,129,0.35)] dark:focus:border-emerald-300 dark:disabled:opacity-65';

  const parsedKipindi = parseKipindiValue(kipindi);

  const handleMonthChange = (nextMonth: string) => {
    if (!nextMonth) {
      onChangeKipindi('');
      return;
    }
    const isMonthOption = (SWAHILI_MONTHS as readonly string[]).includes(nextMonth);
    if (!isMonthOption) {
      onChangeKipindi(nextMonth);
      return;
    }
    if (parsedKipindi.weekValue) {
      onChangeKipindi(`${nextMonth} - ${parsedKipindi.weekValue}`);
    } else {
      onChangeKipindi(nextMonth);
    }
  };

  const handleWeekChange = (nextWeek: string) => {
    if (!parsedKipindi.isCanonicalMonth) return;
    if (!nextWeek) {
      onChangeKipindi(parsedKipindi.monthValue);
    } else {
      onChangeKipindi(`${parsedKipindi.monthValue} - ${nextWeek}`);
    }
  };

  const renderKipindiDropdowns = () => (
    <div className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
      <span>{t.context.periodLabel}</span>
      <div className="grid grid-cols-2 gap-2">
        <select
          aria-label={`${t.context.periodLabel} — Mwezi`}
          value={parsedKipindi.monthValue}
          onChange={(e) => handleMonthChange(e.target.value)}
          className={luminousSelectClass}
        >
          <option value="" className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
            {t.context.monthPlaceholder}
          </option>
          {SWAHILI_MONTHS.map((m) => (
            <option key={m} value={m} className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
              {m}
            </option>
          ))}
          {parsedKipindi.legacyValue && (
            <option value={parsedKipindi.legacyValue} className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
              {parsedKipindi.legacyValue}
            </option>
          )}
        </select>

        <select
          aria-label={`${t.context.periodLabel} — Wiki`}
          value={parsedKipindi.weekValue}
          onChange={(e) => handleWeekChange(e.target.value)}
          disabled={!parsedKipindi.isCanonicalMonth}
          className={luminousSelectClass}
        >
          <option value="" className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
            {parsedKipindi.isCanonicalMonth
              ? t.context.allMonthLabel
              : t.context.weekPlaceholder}
          </option>
          {KIPINDI_WEEKS.map((w) => (
            <option key={w} value={w} className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
              {w}
            </option>
          ))}
        </select>
      </div>
    </div>
  );

  const renderFormatSection = (threeColLayout = false) => {
    if (!showAnalyticsFormatFields || !analyticsFormat || !onChangeAnalyticsFormat) {
      return null;
    }
    const activeColor: PrintColorMode = analyticsFormat.colorMode || 'color';
    const activeOrientation: PaperOrientation =
      analyticsFormat.orientation === 'portrait' ? 'portrait' : 'landscape';
    const orientationLabel = lang === 'sw' ? 'Mwelekeo (Orientation)' : 'Orientation';
    const orientationSelectEl = showOrientationField ? (
      <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90 min-w-0">
        <span className="truncate">{orientationLabel}</span>
        <select
          value={activeOrientation}
          onChange={(e) =>
            onChangeAnalyticsFormat({
              ...analyticsFormat,
              orientation: e.target.value as PaperOrientation,
            })
          }
          className={luminousSelectClass}
        >
          <option value="portrait" className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
            {lang === 'sw' ? 'Portrait (Wima)' : 'Portrait'}
          </option>
          <option value="landscape" className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
            {lang === 'sw' ? 'Landscape (Mlalo)' : 'Landscape'}
          </option>
        </select>
      </label>
    ) : null;
    return threeColLayout ? (
      <div
        className={`mt-3 rounded-xl border border-[#DCE4DF] dark:border-teal-500/20 bg-slate-50/50 dark:bg-[#051513]/70 p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 items-end ${
          showOrientationField
            ? 'lg:grid-cols-[minmax(160px,1.1fr)_96px_minmax(170px,1.05fr)_minmax(150px,0.95fr)_auto]'
            : 'lg:grid-cols-[minmax(190px,1.2fr)_105px_minmax(190px,1.15fr)_auto]'
        }`}
      >
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90 min-w-0">
          <span className="truncate">{t.context.fontLabel}</span>
          <select
            value={analyticsFormat.fontFamily}
            onChange={(e) =>
              onChangeAnalyticsFormat({
                ...analyticsFormat,
                fontFamily: e.target.value,
              })
            }
            className={luminousSelectClass}
            style={{
              fontFamily: ANALYTICS_FONT_OPTIONS.find(
                (f) => f.id === analyticsFormat.fontFamily
              )?.cssFamily,
            }}
          >
            {ANALYTICS_FONT_OPTIONS.map((font) => (
              <option
                key={font.id}
                value={font.id}
                className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white"
                style={{ fontFamily: font.cssFamily }}
              >
                {font.label}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
          <span>{t.context.fontSizeLabel}</span>
          <select
            value={analyticsFormat.fontSize}
            onChange={(e) =>
              onChangeAnalyticsFormat({
                ...analyticsFormat,
                fontSize: Number(e.target.value),
              })
            }
            className={`${luminousSelectClass} font-mono tabular-nums`}
          >
            {ANALYTICS_FONT_SIZES.map((sz) => (
              <option key={sz} value={sz} className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
                {sz}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90 min-w-0">
          <span className="truncate">{t.context.paperSizeLabel}</span>
          <select
            value={analyticsFormat.paperSize}
            onChange={(e) =>
              onChangeAnalyticsFormat({
                ...analyticsFormat,
                paperSize: e.target.value as AnalyticsPaperSizeId,
              })
            }
            className={luminousSelectClass}
          >
            {ANALYTICS_PAPER_OPTIONS.map((paper) => (
              <option key={paper.id} value={paper.id} className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
                {paper.label}
              </option>
            ))}
          </select>
        </label>

        {orientationSelectEl}

        <div className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
          <span>{t.context.printColorLabel}</span>
          <PrintColorToggle
            lang={lang}
            value={activeColor}
            onChange={(mode) =>
              onChangeAnalyticsFormat({
                ...analyticsFormat,
                colorMode: mode,
              })
            }
          />
        </div>
      </div>
    ) : (
      <>
        <div className="grid grid-cols-[minmax(0,1fr)_104px] sm:grid-cols-[minmax(0,1fr)_118px] gap-2.5 items-end">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90 min-w-0">
            <span className="truncate">{t.context.fontLabel}</span>
            <select
              value={analyticsFormat.fontFamily}
              onChange={(e) =>
                onChangeAnalyticsFormat({
                  ...analyticsFormat,
                  fontFamily: e.target.value,
                })
              }
              className={luminousSelectClass}
              style={{
                fontFamily: ANALYTICS_FONT_OPTIONS.find(
                  (f) => f.id === analyticsFormat.fontFamily
                )?.cssFamily,
              }}
            >
              {ANALYTICS_FONT_OPTIONS.map((font) => (
                <option
                  key={font.id}
                  value={font.id}
                  className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white"
                  style={{ fontFamily: font.cssFamily }}
                >
                  {font.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
            <span>{t.context.fontSizeLabel}</span>
            <select
              value={analyticsFormat.fontSize}
              onChange={(e) =>
                onChangeAnalyticsFormat({
                  ...analyticsFormat,
                  fontSize: Number(e.target.value),
                })
              }
              className={`${luminousSelectClass} font-mono tabular-nums`}
            >
              {ANALYTICS_FONT_SIZES.map((sz) => (
                <option key={sz} value={sz} className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
                  {sz}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto] gap-2.5 items-end">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90 min-w-0">
            <span>{t.context.paperSizeLabel}</span>
            <select
              value={analyticsFormat.paperSize}
              onChange={(e) =>
                onChangeAnalyticsFormat({
                  ...analyticsFormat,
                  paperSize: e.target.value as AnalyticsPaperSizeId,
                })
              }
              className={luminousSelectClass}
            >
              {ANALYTICS_PAPER_OPTIONS.map((paper) => (
                <option key={paper.id} value={paper.id} className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
                  {paper.label}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
            <span>{t.context.printColorLabel}</span>
            <PrintColorToggle
              lang={lang}
              value={activeColor}
              onChange={(mode) =>
                onChangeAnalyticsFormat({
                  ...analyticsFormat,
                  colorMode: mode,
                })
              }
            />
          </div>
        </div>
        {orientationSelectEl}
      </>
    );
  };

  if (inlineThreeCol && !hideExamFields && !showStudentSelector) {
    return (
      <div className="no-print robema-card p-4 mb-4">
        <div className="rounded-xl border border-[#DCE4DF] dark:border-teal-500/20 bg-slate-50/50 dark:bg-[#051513]/70 p-3 grid grid-cols-1 md:grid-cols-[155px_minmax(200px,1fr)_minmax(260px,1.25fr)] gap-3 items-end">
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
            <span>{t.context.classLabel}</span>
            <select
              value={selectedClass}
              onChange={(e) => onChangeClass(e.target.value as SchoolClass)}
              disabled={classOptions.length <= 1}
              className={luminousSelectClass}
            >
              {classOptions.map((cls) => (
                <option key={cls} value={cls} className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
                  {t.context.classPrefix} {cls}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
            <span>{t.context.examLabel}</span>
            <select
              value={selectedExam}
              onChange={(e) => onChangeExam(e.target.value as ExamType)}
              className={luminousSelectClass}
            >
              {examOptions.map((key) => (
                <option key={key} value={key} className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
                  {t.exams[key]}
                </option>
              ))}
            </select>
          </label>

          {renderKipindiDropdowns()}
        </div>

        {renderFormatSection(true)}
      </div>
    );
  }

  return (
    <div className="no-print robema-card p-4 sm:p-5 mb-4 grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
      <div className="space-y-3.5">
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
          <span>{t.context.classLabel}</span>
          <select
            value={selectedClass}
            onChange={(e) => onChangeClass(e.target.value as SchoolClass)}
            disabled={classOptions.length <= 1}
            className={luminousSelectClass}
          >
            {classOptions.map((cls) => (
              <option key={cls} value={cls} className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
                {t.context.classPrefix} {cls}
              </option>
            ))}
          </select>
        </label>

        {!hideExamFields && (
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
            <span>{t.context.examLabel}</span>
            <select
              value={selectedExam}
              onChange={(e) => onChangeExam(e.target.value as ExamType)}
              className={luminousSelectClass}
            >
              {examOptions.map((key) => (
                <option key={key} value={key} className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
                  {t.exams[key]}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {(!hideExamFields ||
        (showStudentSelector && onChangeStudent) ||
        (showAnalyticsFormatFields && analyticsFormat && onChangeAnalyticsFormat)) && (
        <div className="space-y-3.5">
          {!hideExamFields && renderKipindiDropdowns()}

          {renderFormatSection(false)}

          {showStudentSelector && onChangeStudent && (
            <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
              <span>{t.context.studentLabel}</span>
              <select
                value={selectedStudentId ?? ''}
                onChange={(e) => onChangeStudent(Number(e.target.value))}
                disabled={studentsInClass.length === 0}
                className={luminousSelectClass}
              >
                {studentsInClass.length === 0 ? (
                  <option value="">{t.context.noStudents}</option>
                ) : (
                  studentsInClass.map((s) => (
                    <option key={s.id} value={s.id} className="bg-white text-[#0C2B23] dark:bg-[#092420] dark:text-white">
                      {s.n} ({s.x === 'M' ? 'ME' : 'KE'})
                    </option>
                  ))
                )}
              </select>
            </label>
          )}
        </div>
      )}
    </div>
  );
};
