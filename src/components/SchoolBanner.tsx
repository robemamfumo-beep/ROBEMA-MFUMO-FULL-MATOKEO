import React from 'react';
import { GraduationCap } from 'lucide-react';
import { ExamType, SchoolClass, SchoolSettings } from '../types/school';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { getSchoolLogo } from '../utils/grading';
import {
  formatCouncilHeader,
  formatResultsHeading,
  formatSchoolNameHeader,
} from '../utils/text';

interface SchoolBannerProps {
  lang: Lang;
  settings: SchoolSettings;
  classNameValue: SchoolClass;
  examType: ExamType;
  kipindi: string;
  subtitleOverride?: string;
}

export const SchoolBanner: React.FC<SchoolBannerProps> = ({
  lang,
  settings,
  classNameValue,
  examType,
  kipindi,
  subtitleOverride,
}) => {
  const t = TRANSLATIONS[lang];
  const examLabel = t.exams[examType].toUpperCase();
  const councilLine = formatCouncilHeader(
    settings.hal,
    settings.mkoa,
    lang === 'sw' ? 'HALMASHAURI YA WILAYA / MANISPAA' : 'DISTRICT / MUNICIPAL COUNCIL',
    settings.councilType,
    lang
  );
  const schoolLine = formatSchoolNameHeader(
    settings.shule,
    lang === 'sw' ? 'SHULE YA MSINGI' : 'PRIMARY SCHOOL',
    lang
  );
  const heading =
    subtitleOverride ||
    formatResultsHeading(examLabel, kipindi, classNameValue, settings.mwaka, lang, examType);
  const schoolLogo = getSchoolLogo(settings);

  return (
    <div className="border border-slate-300 dark:border-blue-400/25 print:border-2 print:border-slate-800 bg-slate-50/80 dark:bg-gradient-to-r dark:from-[#0F1B33]/95 dark:via-[#142544]/95 dark:to-[#0F1B33]/95 print:bg-slate-50 px-4 py-3.5 text-center rounded-xl mb-4 shadow-xs dark:shadow-[0_6px_22px_-8px_rgba(59,130,246,0.28)]">
      <div className="flex items-center justify-center gap-3">
        {schoolLogo ? (
          <img
            src={schoolLogo}
            alt={settings.shule || t.brand}
            className="w-10 h-10 rounded-lg object-contain bg-white p-0.5 border border-slate-200 dark:border-white/20 shrink-0 hidden sm:block print:block"
          />
        ) : (
          <div
            aria-hidden="true"
            className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-white/10 text-[#026C52] dark:text-emerald-300 border border-emerald-200 dark:border-white/15 hidden sm:flex print:flex items-center justify-center shrink-0"
          >
            <GraduationCap className="h-5 w-5" />
          </div>
        )}
        <div>
          <p className="text-xs sm:text-sm font-bold tracking-wide text-slate-700 dark:text-slate-200 print:text-slate-700 uppercase">
            {councilLine}
          </p>
          <p className="text-sm sm:text-base font-extrabold text-[#0F2942] dark:text-white print:text-[#0F2942] uppercase">
            {schoolLine}
          </p>
        </div>
      </div>
      <h2 className="mt-1.5 text-xs sm:text-sm font-bold text-[#0F2942] dark:text-slate-200/90 print:text-[#0F2942] tracking-wide uppercase">
        {heading}
      </h2>
    </div>
  );
};
