import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Clock,
  ExternalLink,
  X,
} from 'lucide-react';
import { CLASSES, EXAM_TYPES, type SchoolClass, type SchoolState, type SchoolStaffUser } from '../types/school';
import { getActiveSubjectsForClass, makeExamKey } from '../utils/grading';
import type { Lang } from '../i18n/translations';

interface MarkCompletionModalProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  state: SchoolState;
  schoolId?: string | null;
  authToken?: string;
  onJumpToMarkEntry?: (cls: SchoolClass) => void;
}

interface SubjectCompletionRow {
  subjectId: string;
  subjectName: string;
  shortName: string;
  entered: number;
  total: number;
  pct: number;
  teachers: string[];
}

interface ClassCompletionRow {
  cls: SchoolClass;
  studentCount: number;
  completedSubjects: number;
  totalSubjects: number;
  enteredMarks: number;
  expectedMarks: number;
  pct: number;
  subjects: SubjectCompletionRow[];
}

export const MarkCompletionModal: React.FC<MarkCompletionModalProps> = ({
  open,
  onClose,
  lang,
  state,
  schoolId,
  authToken,
  onJumpToMarkEntry,
}) => {
  const [filter, setFilter] = useState<'all' | 'done' | 'pending'>('all');
  const [expandedClass, setExpandedClass] = useState<SchoolClass | null>(null);
  const [staffList, setStaffList] = useState<SchoolStaffUser[]>([]);

  useEffect(() => {
    if (!open || !schoolId || !authToken) return;
    let cancelled = false;
    fetch(`/api/schools/${schoolId}/users`, {
      credentials: 'include',
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { users?: SchoolStaffUser[] } | null) => {
        if (!cancelled && data && Array.isArray(data.users)) {
          setStaffList(data.users.filter((u) => u.active !== false));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [open, schoolId, authToken]);

  const rows = useMemo<ClassCompletionRow[]>(() => {
    return CLASSES.map((cls) => {
      const students = state.stu.filter((s) => s.c === cls);
      if (students.length === 0) return null;
      const subjects = getActiveSubjectsForClass(state.subj, cls);
      const examKey = makeExamKey(state.set.mwaka, state.ui.e, state.ui.k, cls);
      const examMarks = (state.marks[examKey] || {}) as Record<string, Record<string, number>>;

      let classEntered = 0;
      const classExpected = students.length * subjects.length;

      const subjectRows: SubjectCompletionRow[] = subjects.map((sub) => {
        let entered = 0;
        for (const st of students) {
          const val = examMarks[String(st.id)]?.[sub.id];
          if (typeof val === 'number' && Number.isFinite(val)) entered += 1;
        }
        classEntered += entered;
        const pct = students.length > 0 ? Math.round((entered / students.length) * 100) : 0;

        // Match assigned subject teachers / class teachers for this class & subject
        const teachers = staffList
          .filter((u) => {
            if (u.role === 'class_teacher') {
              return u.assignedClasses.includes(cls);
            }
            if (u.role === 'subject_teacher') {
              const clsList = u.subjectAssignments?.[cls];
              if (Array.isArray(clsList)) return clsList.includes(sub.id);
              return u.assignedClasses.includes(cls) && u.assignedSubjects.includes(sub.id);
            }
            return false;
          })
          .map((u) => u.fullName);

        return {
          subjectId: sub.id,
          subjectName: sub.name,
          shortName: sub.shortName || sub.name.slice(0, 4).toUpperCase(),
          entered,
          total: students.length,
          pct,
          teachers,
        };
      });

      const completedSubjects = subjectRows.filter((sr) => sr.pct === 100).length;
      const pct = classExpected > 0 ? Math.round((classEntered / classExpected) * 100) : 0;
      return {
        cls,
        studentCount: students.length,
        completedSubjects,
        totalSubjects: subjects.length,
        enteredMarks: classEntered,
        expectedMarks: classExpected,
        pct,
        subjects: subjectRows,
      };
    }).filter((r): r is ClassCompletionRow => r !== null);
  }, [state, staffList]);

  useEffect(() => {
    if (open && !expandedClass) {
      const target = rows.find((r) => r.cls === state.ui.c) || rows[0];
      if (target) setExpandedClass(target.cls);
    }
  }, [open, rows, expandedClass, state.ui.c]);

  if (!open) return null;

  const totalEntered = rows.reduce((sum, r) => sum + r.enteredMarks, 0);
  const totalExpected = rows.reduce((sum, r) => sum + r.expectedMarks, 0);
  const overallPct = totalExpected > 0 ? Math.round((totalEntered / totalExpected) * 100) : 0;
  const totalSubjSlots = rows.reduce((sum, r) => sum + r.totalSubjects, 0);
  const doneSubjSlots = rows.reduce((sum, r) => sum + r.completedSubjects, 0);

  const visibleRows = rows
    .map((row) => ({
      ...row,
      filteredSubjects: row.subjects.filter((s) =>
        filter === 'done' ? s.pct === 100 : filter === 'pending' ? s.pct < 100 : true
      ),
    }))
    .filter((row) => (filter === 'all' ? true : row.filteredSubjects.length > 0));

  return (
    <div
      className="no-print fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-3xl max-h-[88vh] flex flex-col rounded-2xl border border-emerald-300/60 dark:border-emerald-700/60 bg-white dark:bg-[#071D18] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-[#0A2620]">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#025C47] text-white flex items-center justify-center shrink-0">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#0C2B23] dark:text-white">
                {lang === 'sw'
                  ? 'Orodha ya Waliokamilisha Kuingiza Alama'
                  : 'Mark Entry Completion Tracker'}
              </h2>
              <p className="text-xs text-slate-600 dark:text-emerald-200/80">
                {EXAM_TYPES[state.ui.e]}
                {state.ui.k ? ` (${state.ui.k})` : ''} · {state.set.mwaka}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'sw' ? 'Funga' : 'Close'}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/60 dark:hover:bg-emerald-900/60 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary & Filters */}
        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-emerald-800/60 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
            <span className="font-bold text-slate-800 dark:text-emerald-100">
              {lang === 'sw'
                ? `Ukamili wa Shule: ${doneSubjSlots}/${totalSubjSlots} masomo (${overallPct}%)`
                : `School Progress: ${doneSubjSlots}/${totalSubjSlots} subjects (${overallPct}%)`}
            </span>
            <span className="font-mono text-xs text-slate-500 dark:text-emerald-300/80">
              {totalEntered} / {totalExpected} {lang === 'sw' ? 'alama' : 'marks'}
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-emerald-950 overflow-hidden">
            <div
              className={`h-full transition-all duration-300 rounded-full ${
                overallPct === 100
                  ? 'bg-emerald-600'
                  : overallPct >= 60
                    ? 'bg-teal-500'
                    : 'bg-amber-500'
              }`}
              style={{ width: `${overallPct}%` }}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: 'all', label: lang === 'sw' ? 'Zote' : 'All' },
                { key: 'pending', label: lang === 'sw' ? 'Hazijakamilika' : 'Incomplete' },
                { key: 'done', label: lang === 'sw' ? 'Zilizokamilika' : 'Completed' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.key}
                type="button"
                onClick={() => setFilter(btn.key)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  filter === btn.key
                    ? 'bg-[#025C47] text-white border-[#025C47]'
                    : 'bg-white dark:bg-[#061814] text-slate-600 dark:text-emerald-200 border-slate-200 dark:border-emerald-800/60'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
          {visibleRows.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {filter === 'pending' ? (
                <>
                  <CheckCircle2 className="h-8 w-8 mx-auto text-emerald-600 mb-2" />
                  {lang === 'sw'
                    ? 'Hongera! Masomo yote yamekamilika kuingiziwa alama.'
                    : 'All subjects across all classes are 100% completed!'}
                </>
              ) : (
                lang === 'sw'
                  ? 'Hakuna data za darasa au masomo zilizopatikana.'
                  : 'No matching class or subject records found.'
              )}
            </div>
          ) : (
            visibleRows.map((row) => {
              const isOpen = expandedClass === row.cls;
              const isDone = row.pct === 100;
              return (
                <div
                  key={row.cls}
                  className="rounded-xl border border-slate-200 dark:border-emerald-800/60 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => setExpandedClass(isOpen ? null : row.cls)}
                    className="w-full flex items-center justify-between gap-2 px-3.5 py-2.5 bg-slate-50/90 dark:bg-[#0A2520] hover:bg-slate-100 dark:hover:bg-[#0E312B] cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {isDone ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      ) : row.pct > 0 ? (
                        <Clock className="h-4 w-4 text-amber-600 shrink-0" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-rose-500 shrink-0" />
                      )}
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        {row.cls === 'Awali' ? 'Awali' : `${lang === 'sw' ? 'Darasa' : 'Std'} ${row.cls}`}
                      </span>
                      <span className="text-xs text-slate-500 dark:text-emerald-300/75">
                        ({row.studentCount} {lang === 'sw' ? 'wanafunzi' : 'students'})
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0">
                      <span
                        className={`rounded-md px-2 py-0.5 text-[11px] font-bold font-mono ${
                          isDone
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200'
                            : row.pct > 0
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                        }`}
                      >
                        {row.completedSubjects}/{row.totalSubjects} · {row.pct}%
                      </span>
                      {isOpen ? (
                        <ChevronUp className="h-4 w-4 text-slate-500" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-slate-500" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="divide-y divide-slate-100 dark:divide-emerald-900/50 bg-white dark:bg-[#061A16]">
                      {row.filteredSubjects.map((sub) => (
                        <div
                          key={sub.subjectId}
                          className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-slate-800 dark:text-slate-100 truncate">
                              {sub.subjectName}
                            </p>
                            {sub.teachers.length > 0 && (
                              <p className="text-[11px] text-slate-500 dark:text-emerald-300/75 truncate">
                                {lang === 'sw' ? 'Mwalimu:' : 'Teacher:'} {sub.teachers.join(', ')}
                              </p>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="w-20 h-2 rounded-full bg-slate-200 dark:bg-emerald-950 overflow-hidden hidden sm:block">
                              <div
                                className={`h-full rounded-full ${
                                  sub.pct === 100
                                    ? 'bg-emerald-600'
                                    : sub.pct > 0
                                      ? 'bg-amber-500'
                                      : 'bg-rose-400'
                                }`}
                                style={{ width: `${sub.pct}%` }}
                              />
                            </div>
                            <span
                              className={`font-mono font-bold px-2 py-0.5 rounded-md ${
                                sub.pct === 100
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-200'
                                  : sub.pct > 0
                                    ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200'
                                    : 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-200'
                              }`}
                            >
                              {sub.entered}/{sub.total}
                            </span>
                            {onJumpToMarkEntry && sub.pct < 100 && (
                              <button
                                type="button"
                                onClick={() => {
                                  onJumpToMarkEntry(row.cls);
                                  onClose();
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-700 px-2 py-0.5 text-[11px] font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-900/40 cursor-pointer"
                              >
                                <ExternalLink className="h-3 w-3" />
                                {lang === 'sw' ? 'Kagua' : 'Open'}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
