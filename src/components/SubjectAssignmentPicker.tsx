import React from 'react';
import { Check, Copy } from 'lucide-react';
import { CLASSES, SchoolClass, SubjectItem } from '../types/school';
import { getActiveSubjectsForClass } from '../utils/grading';
import { SubjectAssignmentMap } from '../utils/assignments';
import { Lang } from '../i18n/translations';

interface SubjectAssignmentPickerProps {
  lang: Lang;
  subjects: SubjectItem[];
  value: SubjectAssignmentMap;
  onChange: (next: SubjectAssignmentMap) => void;
  subjectsNeedSetupText: string;
}

export const SubjectAssignmentPicker: React.FC<SubjectAssignmentPickerProps> = ({
  lang,
  subjects,
  value,
  onChange,
  subjectsNeedSetupText,
}) => {
  const selectedClasses = CLASSES.filter((cls) => Array.isArray(value[cls]));

  const toggleClass = (cls: SchoolClass) => {
    const next: SubjectAssignmentMap = { ...value };
    if (Array.isArray(next[cls])) {
      delete next[cls];
    } else {
      next[cls] = [];
    }
    onChange(next);
  };

  const toggleSubjectInClass = (cls: SchoolClass, subId: string) => {
    const current = Array.isArray(value[cls]) ? value[cls]! : [];
    const nextIds = current.includes(subId)
      ? current.filter((id) => id !== subId)
      : [...current, subId];
    onChange({ ...value, [cls]: nextIds });
  };

  const selectAllInClass = (cls: SchoolClass, classSubjectIds: string[]) => {
    const current = Array.isArray(value[cls]) ? value[cls]! : [];
    const allSelected =
      classSubjectIds.length > 0 && classSubjectIds.every((id) => current.includes(id));
    onChange({
      ...value,
      [cls]: allSelected ? [] : [...classSubjectIds],
    });
  };

  const copySubjectsToAllClasses = (sourceCls: SchoolClass) => {
    const sourceIds = Array.isArray(value[sourceCls]) ? value[sourceCls]! : [];
    if (sourceIds.length === 0) return;
    const next: SubjectAssignmentMap = { ...value };
    for (const cls of selectedClasses) {
      const validIds = new Set(getActiveSubjectsForClass(subjects, cls).map((sub) => sub.id));
      next[cls] = sourceIds.filter((id) => validIds.has(id));
    }
    onChange(next);
  };

  return (
    <div className="space-y-3">
      {/* Step 1: Class checkboxes */}
      <div className="space-y-1.5">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
          {lang === 'sw'
            ? '1. Chagua Darasa / Madarasa anayofundisha *'
            : '1. Select Class(es) Taught *'}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {CLASSES.map((cls) => {
            const checked = Array.isArray(value[cls]);
            const count = checked ? (value[cls] || []).length : 0;
            return (
              <label
                key={cls}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer select-none transition-colors ${
                  checked
                    ? 'border-[#026C52] dark:border-emerald-400 bg-[#026C52] dark:bg-emerald-500 text-white dark:text-[#032018]'
                    : 'border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#061311] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0B221D]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleClass(cls)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`flex h-3.5 w-3.5 items-center justify-center rounded border ${
                    checked
                      ? 'border-white/80 dark:border-[#032018]/60 bg-white/20 dark:bg-[#032018]/20'
                      : 'border-slate-400 dark:border-emerald-700 bg-white dark:bg-[#051814]'
                  }`}
                >
                  {checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                </span>
                <span>{lang === 'sw' ? `Darasa la ${cls}` : `Class ${cls}`}</span>
                {checked && count > 0 && (
                  <span className="ml-0.5 rounded bg-black/20 dark:bg-black/25 px-1 text-[10px] font-bold tabular-nums">
                    {count}
                  </span>
                )}
              </label>
            );
          })}
        </div>
      </div>

      {/* Step 2: Per-class subject checkboxes */}
      <div className="space-y-2">
        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
          {lang === 'sw'
            ? '2. Chagua Masomo anayofundisha kwa kila Darasa *'
            : '2. Select Subject(s) Taught for Each Class *'}
        </span>

        {subjects.length === 0 ? (
          <p className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
            {subjectsNeedSetupText}
          </p>
        ) : selectedClasses.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-[#051814] border border-dashed border-slate-300 dark:border-emerald-900/70 rounded-lg px-3 py-2.5">
            {lang === 'sw'
              ? 'Chagua angalau darasa moja hapo juu ili kuona masomo yake.'
              : 'Select at least one class above to choose its subjects.'}
          </p>
        ) : (
          <div className="space-y-2.5">
            {selectedClasses.map((cls) => {
              const classSubjects = getActiveSubjectsForClass(subjects, cls);
              const classSubjectIds = classSubjects.map((sub) => sub.id);
              const selectedIds = value[cls] || [];
              const allSelected =
                classSubjectIds.length > 0 &&
                classSubjectIds.every((id) => selectedIds.includes(id));

              return (
                <div
                  key={cls}
                  className={`rounded-xl border p-3 space-y-2 ${
                    selectedIds.length === 0
                      ? 'border-amber-300 dark:border-amber-500/45 bg-amber-50/40 dark:bg-amber-950/20'
                      : 'border-slate-200 dark:border-emerald-800/70 bg-slate-50/70 dark:bg-[#051814]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-extrabold text-[#0F2942] dark:text-emerald-200">
                        {lang === 'sw' ? `Darasa la ${cls}` : `Class ${cls}`}
                      </span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          selectedIds.length === 0
                            ? 'bg-amber-200/80 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200'
                            : 'bg-emerald-100 dark:bg-emerald-900/60 text-[#026C52] dark:text-emerald-200'
                        }`}
                      >
                        {selectedIds.length === 0
                          ? lang === 'sw'
                            ? 'Chagua somo angalau 1'
                            : 'Select at least 1 subject'
                          : lang === 'sw'
                            ? `${selectedIds.length} ${selectedIds.length === 1 ? 'somo' : 'masomo'}`
                            : `${selectedIds.length} ${selectedIds.length === 1 ? 'subject' : 'subjects'}`}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {classSubjects.length > 0 && (
                        <button
                          type="button"
                          onClick={() => selectAllInClass(cls, classSubjectIds)}
                          className="text-[11px] font-semibold text-[#026C52] dark:text-emerald-300 hover:underline cursor-pointer"
                        >
                          {allSelected
                            ? lang === 'sw'
                              ? 'Ondoa yote'
                              : 'Clear all'
                            : lang === 'sw'
                              ? 'Chagua yote'
                              : 'Select all'}
                        </button>
                      )}
                      {selectedClasses.length > 1 && selectedIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => copySubjectsToAllClasses(cls)}
                          className="inline-flex items-center gap-1 rounded border border-cyan-300 dark:border-cyan-500/45 bg-cyan-50 dark:bg-cyan-950/40 px-2 py-0.5 text-[10px] font-semibold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-100 dark:hover:bg-cyan-900/50 cursor-pointer"
                        >
                          <Copy className="h-2.5 w-2.5" />
                          <span>
                            {lang === 'sw' ? 'Nakili kwa madarasa yote' : 'Copy to all classes'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {classSubjects.length === 0 ? (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300">
                      {lang === 'sw'
                        ? `Hakuna masomo yaliyowashwa kwa Darasa la ${cls} bado.`
                        : `No subjects enabled for Class ${cls} yet.`}
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {classSubjects.map((sub) => {
                        const checked = selectedIds.includes(sub.id);
                        return (
                          <label
                            key={sub.id}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold uppercase cursor-pointer select-none transition-colors ${
                              checked
                                ? 'border-[#0F2942] dark:border-cyan-400 bg-[#0F2942] dark:bg-cyan-500 text-white dark:text-[#04242B]'
                                : 'border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#061311] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#0B221D]'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleSubjectInClass(cls, sub.id)}
                              className="sr-only"
                            />
                            <span
                              aria-hidden="true"
                              className={`flex h-3.5 w-3.5 items-center justify-center rounded border shrink-0 ${
                                checked
                                  ? 'border-white/80 dark:border-[#04242B]/60 bg-white/20 dark:bg-[#04242B]/20'
                                  : 'border-slate-400 dark:border-emerald-700 bg-white dark:bg-[#051814]'
                              }`}
                            >
                              {checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                            </span>
                            <span>{sub.name.toUpperCase()}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

interface HomeroomClassPickerProps {
  lang: Lang;
  value: SchoolClass[];
  onChange: (next: SchoolClass[]) => void;
  title?: string;
  description?: string;
}

export const HomeroomClassPicker: React.FC<HomeroomClassPickerProps> = ({
  lang,
  value,
  onChange,
  title,
  description,
}) => {
  const enabled = value.length > 0;

  const toggleClass = (cls: SchoolClass) => {
    const next = value.includes(cls)
      ? value.filter((c) => c !== cls)
      : CLASSES.filter((c) => c === cls || value.includes(c));
    onChange(next);
  };

  return (
    <div
      className={`rounded-xl border p-3 space-y-2.5 transition-colors ${
        enabled
          ? 'border-[#026C52]/50 dark:border-emerald-500/45 bg-emerald-50/50 dark:bg-emerald-950/25'
          : 'border-slate-200 dark:border-emerald-900/60 bg-slate-50/60 dark:bg-[#051814]/80'
      }`}
    >
      <div className="space-y-0.5">
        <span className="text-xs font-semibold text-slate-800 dark:text-emerald-200 block">
          {title ??
            (lang === 'sw'
              ? '3. Pia ni Mwalimu wa Darasa? (hiari)'
              : '3. Also a Class Teacher? (optional)')}
        </span>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
          {description ??
            (lang === 'sw'
              ? 'Kama mwalimu huyu pia anasimamia darasa (mfano Darasa la V au VI), chagua darasa hilo hapo chini ili apate ruhusa kamili za Mwalimu wa Darasa hilo (ripoti, maoni, na masomo yote ya darasa hilo).'
              : 'If this teacher also leads a homeroom class (e.g. Class V or VI), select it below to grant full Class Teacher access (reports, remarks, and all subjects) for that class.')}
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {CLASSES.map((cls) => {
          const checked = value.includes(cls);
          return (
            <label
              key={cls}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer select-none transition-colors ${
                checked
                  ? 'border-[#026C52] dark:border-emerald-400 bg-[#026C52] dark:bg-emerald-500 text-white dark:text-[#032018]'
                  : 'border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#061311] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0B221D]'
              }`}
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => toggleClass(cls)}
                className="sr-only"
              />
              <span
                aria-hidden="true"
                className={`flex h-3.5 w-3.5 items-center justify-center rounded border ${
                  checked
                    ? 'border-white/80 dark:border-[#032018]/60 bg-white/20 dark:bg-[#032018]/20'
                    : 'border-slate-400 dark:border-emerald-700 bg-white dark:bg-[#051814]'
                }`}
              >
                {checked && <Check className="h-2.5 w-2.5 stroke-[3]" />}
              </span>
              <span>{lang === 'sw' ? `Darasa la ${cls}` : `Class ${cls}`}</span>
            </label>
          );
        })}
      </div>

      {enabled && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="text-[11px] font-semibold text-[#026C52] dark:text-emerald-300">
            {lang === 'sw'
              ? `Mwalimu wa Darasa: ${value.join(', ')}`
              : `Class Teacher: ${value.join(', ')}`}
          </span>
          <button
            type="button"
            onClick={() => onChange([])}
            className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:underline cursor-pointer"
          >
            {lang === 'sw' ? 'Ondoa' : 'Clear'}
          </button>
        </div>
      )}
    </div>
  );
};

