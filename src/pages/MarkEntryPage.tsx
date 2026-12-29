import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Eraser,
  FileSpreadsheet,
  Lock,
  Search,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { ExamLifecycleStatus, SchoolClass, SchoolState, UserRole } from '../types/school';
import { getAssignedSubjectsForClass, isSubjectScopedForClass } from '../utils/assignments';
import {
  computeClassResults,
  getActiveSubjectsForClass,
  getGrade,
  makeExamKey,
  translateSubjectName,
  translateSubjectShortName,
} from '../utils/grading';
import {
  exportMarksheetTemplate,
  exportSubjectMarksheetExcel,
  parseMarksFromSpreadsheet,
} from '../utils/excel';
import { GradeBadge } from '../components/GradeBadge';
import { SchoolBanner } from '../components/SchoolBanner';
import { ConfirmModal } from '../components/ConfirmModal';
import { Lang, TRANSLATIONS } from '../i18n/translations';

function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function formatDeadlineDisplay(iso: string, lang: Lang): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === 'sw' ? 'sw-TZ' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface MarkEntryPageProps {
  lang: Lang;
  state: SchoolState;
  examStatus?: ExamLifecycleStatus;
  examDeadlineAt?: string;
  isDeadlineExpired?: boolean;
  userRole?: UserRole;
  assignedClasses?: SchoolClass[];
  assignedSubjects?: string[];
  subjectAssignments?: Partial<Record<SchoolClass, string[]>>;
  homeroomClasses?: SchoolClass[];
  teacherName?: string;
  onChangeExamStatus?: (status: ExamLifecycleStatus) => void;
  onSetExamDeadline?: (deadlineIso: string | null) => void;
  onSetMark: (studentId: number, subjectId: string, score: number | null) => void;
  onBulkMergeMarks: (updates: Record<number, Record<string, number>>) => void;
  onClearExamMarks: () => void;
  onNavigate: (page: 'stu' | 'subj') => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const MarkEntryPage: React.FC<MarkEntryPageProps> = ({
  lang,
  state,
  examStatus = 'Draft',
  examDeadlineAt,
  isDeadlineExpired = false,
  userRole = 'super_admin',
  assignedClasses,
  assignedSubjects,
  subjectAssignments,
  homeroomClasses,
  teacherName,
  onChangeExamStatus,
  onSetExamDeadline,
  onSetMark,
  onBulkMergeMarks,
  onClearExamMarks,
  onNavigate,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const [search, setSearch] = useState('');
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [rangeError, setRangeError] = useState<{
    cellKey: string;
    message: string;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const isSubjectTeacher = isSubjectScopedForClass(userRole, homeroomClasses, state.ui.c);
  const canManageLifecycle = userRole === 'super_admin' || userRole === 'head_teacher';
  const canManageRegistry = userRole === 'super_admin' || userRole === 'head_teacher';
  const isLifecycleLocked = examStatus !== 'Draft';
  const gradeSystem = state.set.gradeSystem || 'A-E';

  const allowedSubjectIdsForClass = useMemo(() => {
    if (!isSubjectTeacher) return null;
    return getAssignedSubjectsForClass(
      { assignedClasses, assignedSubjects, subjectAssignments },
      state.ui.c
    );
  }, [isSubjectTeacher, assignedClasses, assignedSubjects, subjectAssignments, state.ui.c]);

  const activeSubjects = useMemo(() => {
    const base = getActiveSubjectsForClass(state.subj, state.ui.c);
    if (!isSubjectTeacher) return base;
    const allowed = new Set(allowedSubjectIdsForClass || []);
    return base.filter((sub) => allowed.has(sub.id));
  }, [state.subj, state.ui.c, isSubjectTeacher, allowedSubjectIdsForClass]);

  const classStudents = useMemo(
    () =>
      state.stu
        .filter((s) => s.c === state.ui.c)
        .sort((a, b) => a.n.localeCompare(b.n, 'sw')),
    [state.stu, state.ui.c]
  );

  const examKey = makeExamKey(state.set.mwaka, state.ui.e, state.ui.k, state.ui.c);
  const examMarks = state.marks[examKey] || {};

  const completionStats = useMemo(() => {
    let completedStudents = 0;
    let totalCellsFilled = 0;
    const totalCells = classStudents.length * activeSubjects.length;

    for (const s of classStudents) {
      const m = examMarks[s.id] || {};
      let filled = 0;
      for (const sub of activeSubjects) {
        if (typeof m[sub.id] === 'number') {
          filled++;
          totalCellsFilled++;
        }
      }
      if (activeSubjects.length > 0 && filled === activeSubjects.length) {
        completedStudents++;
      }
    }
    return { completedStudents, totalCellsFilled, totalCells };
  }, [classStudents, activeSubjects, examMarks]);

  const visibleStudents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return classStudents.filter((s) => {
      if (q && !s.n.toLowerCase().includes(q) && !(s.regNo && s.regNo.toLowerCase().includes(q))) {
        return false;
      }
      if (onlyIncomplete && activeSubjects.length > 0) {
        const m = examMarks[s.id] || {};
        const filled = activeSubjects.filter((sub) => typeof m[sub.id] === 'number').length;
        if (filled === activeSubjects.length) return false;
      }
      return true;
    });
  }, [classStudents, search, onlyIncomplete, activeSubjects, examMarks]);

  const allowedSubjectSet = useMemo(
    () => new Set(allowedSubjectIdsForClass || []),
    [allowedSubjectIdsForClass]
  );

  const buildLimitMessage = (attempted: string | number, isNegative = false): string => {
    const max = state.set.maxMark;
    if (isNegative) {
      return lang === 'sw'
        ? `Alama haiwezi kuwa chini ya 0! (Umejaribu kuandika ${attempted}). Tafadhali andika alama kati ya 0 na ${max}.`
        : `Score cannot be below 0! (You tried to enter ${attempted}). Please enter a score between 0 and ${max}.`;
    }
    return lang === 'sw'
      ? `Alama haiwezi kuzidi ukomo wa ${max}! (Umejaribu kuandika ${attempted}). Tafadhali andika alama kati ya 0 na ${max}.`
      : `Score cannot exceed the maximum limit of ${max}! (You tried to enter ${attempted}). Please enter a score between 0 and ${max}.`;
  };

  const invalidExistingCells = useMemo(() => {
    const set = new Set<string>();
    for (const stu of classStudents) {
      const m = examMarks[stu.id] || {};
      for (const sub of activeSubjects) {
        const v = m[sub.id];
        if (typeof v === 'number' && (!Number.isFinite(v) || v < 0 || v > state.set.maxMark)) {
          set.add(`${stu.id}-${sub.id}`);
        }
      }
    }
    return set;
  }, [classStudents, activeSubjects, examMarks, state.set.maxMark]);

  const flagInvalidEntry = (
    input: HTMLInputElement | null,
    cellKey: string,
    prevVal: number | undefined,
    msg: string
  ) => {
    if (input) {
      input.value = typeof prevVal === 'number' ? String(prevVal) : '';
      input.setCustomValidity(msg);
    }
    setRangeError({ cellKey, message: msg });
    onNotify(msg, 'error');
  };

  const getProjectedValue = (input: HTMLInputElement, insertedText: string): string => {
    const current = input.value ?? '';
    if (input.selectionStart === null || input.selectionEnd === null) {
      const selected = window.getSelection?.()?.toString() || '';
      if (selected && current && selected === current) {
        return insertedText;
      }
      return current + insertedText;
    }
    return current.slice(0, input.selectionStart) + insertedText + current.slice(input.selectionEnd);
  };

  const handleScoreBeforeInput = (
    e: React.FormEvent<HTMLInputElement> & { data?: string | null },
    studentId: number,
    subjectId: string,
    prevVal: number | undefined
  ) => {
    const inserted = e.data;
    if (!inserted) return;
    const input = e.currentTarget;
    const cellKey = `${studentId}-${subjectId}`;

    if (inserted.includes('-')) {
      e.preventDefault();
      flagInvalidEntry(input, cellKey, prevVal, buildLimitMessage(inserted, true));
      return;
    }
    if (!/^[0-9.]+$/.test(inserted)) {
      e.preventDefault();
      return;
    }

    const projected = getProjectedValue(input, inserted);
    if (!/^\d*(\.\d*)?$/.test(projected)) {
      e.preventDefault();
      return;
    }
    if (projected === '' || projected === '.') return;

    const parsed = Number(projected);
    if (!Number.isFinite(parsed)) {
      e.preventDefault();
      return;
    }
    if (parsed > state.set.maxMark) {
      e.preventDefault();
      flagInvalidEntry(input, cellKey, prevVal, buildLimitMessage(projected, false));
      return;
    }
    if (parsed < 0) {
      e.preventDefault();
      flagInvalidEntry(input, cellKey, prevVal, buildLimitMessage(projected, true));
    }
  };

  const handleScorePaste = (
    e: React.ClipboardEvent<HTMLInputElement>,
    studentId: number,
    subjectId: string,
    prevVal: number | undefined
  ) => {
    const rawPaste = e.clipboardData.getData('text').trim();
    const input = e.currentTarget;
    const cellKey = `${studentId}-${subjectId}`;
    if (!rawPaste) return;

    if (rawPaste.startsWith('-')) {
      e.preventDefault();
      flagInvalidEntry(input, cellKey, prevVal, buildLimitMessage(rawPaste, true));
      return;
    }
    const projected = getProjectedValue(input, rawPaste);
    if (!/^\d*(\.\d*)?$/.test(projected)) {
      e.preventDefault();
      flagInvalidEntry(
        input,
        cellKey,
        prevVal,
        lang === 'sw'
          ? `Tafadhali weka namba sahihi kati ya 0 na ${state.set.maxMark}.`
          : `Please enter a valid number between 0 and ${state.set.maxMark}.`
      );
      return;
    }
    const parsed = Number(projected);
    if (!Number.isFinite(parsed) || parsed > state.set.maxMark) {
      e.preventDefault();
      flagInvalidEntry(input, cellKey, prevVal, buildLimitMessage(projected, false));
      return;
    }
    if (parsed < 0) {
      e.preventDefault();
      flagInvalidEntry(input, cellKey, prevVal, buildLimitMessage(projected, true));
    }
  };

  const handleScoreInput = (
    input: HTMLInputElement,
    studentId: number,
    subjectId: string,
    prevVal: number | undefined
  ) => {
    const raw = input.value;
    const cellKey = `${studentId}-${subjectId}`;
    if (isLifecycleLocked) {
      input.value = typeof prevVal === 'number' ? String(prevVal) : '';
      onNotify(t.examLifecycle.cannotEditLocked, 'error');
      return;
    }
    if (isSubjectTeacher && !allowedSubjectSet.has(subjectId)) {
      input.value = typeof prevVal === 'number' ? String(prevVal) : '';
      onNotify(
        lang === 'sw'
          ? 'Huna ruhusa ya kuhariri alama za somo ambalo hujapangiwa.'
          : 'You cannot edit marks for an unassigned subject.',
        'error'
      );
      return;
    }
    if (raw.trim() === '') {
      input.setCustomValidity('');
      setRangeError((prev) => (prev?.cellKey === cellKey ? null : prev));
      onSetMark(studentId, subjectId, null);
      return;
    }
    const parsed = Number(raw);
    if (Number.isNaN(parsed) || !Number.isFinite(parsed)) {
      flagInvalidEntry(
        input,
        cellKey,
        prevVal,
        lang === 'sw'
          ? `Tafadhali weka namba sahihi kati ya 0 na ${state.set.maxMark}.`
          : `Please enter a valid number between 0 and ${state.set.maxMark}.`
      );
      return;
    }
    if (parsed > state.set.maxMark) {
      flagInvalidEntry(input, cellKey, prevVal, buildLimitMessage(parsed, false));
      return;
    }
    if (parsed < 0) {
      flagInvalidEntry(input, cellKey, prevVal, buildLimitMessage(parsed, true));
      return;
    }
    input.setCustomValidity('');
    setRangeError((prev) => (prev?.cellKey === cellKey ? null : prev));
    onSetMark(studentId, subjectId, parsed);
  };

  const handleKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    rowIdx: number,
    colIdx: number,
    studentId: number,
    subjectId: string,
    prevVal: number | undefined
  ) => {
    const cellKey = `${studentId}-${subjectId}`;
    if (e.key === '-') {
      e.preventDefault();
      flagInvalidEntry(e.currentTarget, cellKey, prevVal, buildLimitMessage('-', true));
      return;
    }
    if (e.key === '+' || e.key === 'e' || e.key === 'E') {
      e.preventDefault();
      return;
    }

    let targetRow = rowIdx;
    let targetCol = colIdx;

    if (e.key === 'Enter' || e.key === 'ArrowDown') {
      e.preventDefault();
      targetRow = rowIdx + 1;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      targetRow = rowIdx - 1;
    } else if (e.key === 'ArrowRight' && e.currentTarget.selectionStart === e.currentTarget.value.length) {
      targetCol = colIdx + 1;
    } else if (e.key === 'ArrowLeft' && e.currentTarget.selectionStart === 0) {
      targetCol = colIdx - 1;
    } else {
      return;
    }

    const nextEl = document.querySelector<HTMLInputElement>(
      `input[data-cell="${targetRow}-${targetCol}"]`
    );
    if (nextEl) {
      nextEl.focus();
      nextEl.select();
    }
  };

  const handleExcelImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (isLifecycleLocked) {
      onNotify(t.examLifecycle.cannotEditLocked, 'error');
      if (fileRef.current) fileRef.current.value = '';
      return;
    }
    try {
      const { matchedCount, updatedMarks } = await parseMarksFromSpreadsheet(
        file,
        classStudents,
        activeSubjects,
        state.set.maxMark,
        lang
      );
      if (matchedCount === 0) {
        onNotify(
          lang === 'sw'
            ? 'Hakuna mwanafunzi aliyelingana na faili.'
            : 'No students matched in the uploaded spreadsheet.',
          'error'
        );
        return;
      }
      const scopedUpdates: Record<number, Record<string, number>> = {};
      for (const [stuIdStr, subjScores] of Object.entries(updatedMarks)) {
        const stuId = Number(stuIdStr);
        const kept: Record<string, number> = {};
        for (const [subjId, val] of Object.entries(subjScores)) {
          if (isSubjectTeacher && !allowedSubjectSet.has(subjId)) continue;
          kept[subjId] = val;
        }
        if (Object.keys(kept).length > 0) {
          scopedUpdates[stuId] = kept;
        }
      }
      onBulkMergeMarks(scopedUpdates);
      onNotify(
        lang === 'sw'
          ? `Alama za wanafunzi ${matchedCount} zimeingizwa kutoka Excel.`
          : `Imported marks for ${matchedCount} students from Excel.`,
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : lang === 'sw'
            ? 'Imeshindikana kusoma faili la alama.'
            : 'Failed to read marks spreadsheet.';
      setRangeError({ cellKey: 'excel-import', message: msg });
      onNotify(msg, 'error');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleDownloadSubjectMarksheet = () => {
    if (activeSubjects.length === 0 || classStudents.length === 0) return;
    const computed = computeClassResults(state);
    exportSubjectMarksheetExcel(state, computed, activeSubjects, teacherName);
    onNotify(
      lang === 'sw'
        ? 'Karatasi ya alama za somo (.xlsx) imepakuliwa.'
        : 'Subject marksheet (.xlsx) downloaded.',
      'success'
    );
  };

  if (activeSubjects.length === 0 || classStudents.length === 0) {
    return (
      <div className="robema-card p-8 text-center">
        <h3 className="text-lg font-bold text-[#0F2942] dark:text-white">
          {activeSubjects.length === 0
            ? isSubjectTeacher
              ? t.examLifecycle.subjectReadOnlyScope
              : `${t.markEntry.noSubjectsTitle} ${state.ui.c}`
            : `${t.markEntry.noStudentsTitle} ${state.ui.c}`}
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-[#9BC4BC] max-w-md mx-auto">
          {activeSubjects.length === 0
            ? isSubjectTeacher
              ? lang === 'sw'
                ? 'Hujapangiwa masomo ya darasa hili bado. Wasiliana na Mwalimu Mkuu.'
                : 'No subjects in this class are assigned to your account yet. Contact your Head Teacher.'
              : t.markEntry.noSubjectsDesc
            : t.markEntry.noStudentsDesc}
        </p>
        {canManageRegistry && (
          <div className="mt-5 flex justify-center gap-3">
            {activeSubjects.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('subj')}
                className="rounded-xl bg-[#026C52] dark:bg-emerald-500 px-4 py-2 text-sm font-bold text-white dark:text-[#031B16] hover:opacity-90 cursor-pointer"
              >
                {t.markEntry.goToSubjects}
              </button>
            )}
            {classStudents.length === 0 && (
              <button
                type="button"
                onClick={() => onNavigate('stu')}
                className="rounded-xl bg-[#026C52] dark:bg-emerald-500 px-4 py-2 text-sm font-bold text-white dark:text-[#031B16] hover:opacity-90 cursor-pointer"
              >
                {t.markEntry.goToStudents}
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 robema-page-enter">
      {/* Exam Result Lifecycle Bar */}
      <div className="robema-card px-4 py-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <span
              className={`h-9 w-9 rounded-xl border flex items-center justify-center shrink-0 ${
                examStatus === 'Published'
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-[#026C52] dark:text-emerald-300'
                  : examStatus === 'Locked'
                    ? 'border-amber-400/50 bg-amber-500/15 text-amber-700 dark:text-amber-300'
                    : 'border-sky-400/50 bg-sky-500/15 text-sky-700 dark:text-sky-300'
              }`}
            >
              {examStatus === 'Draft' ? (
                <Unlock className="h-4 w-4" aria-hidden="true" />
              ) : isDeadlineExpired ? (
                <Clock className="h-4 w-4" aria-hidden="true" />
              ) : examStatus === 'Locked' ? (
                <Lock className="h-4 w-4" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  {t.examLifecycle.statusLabel}:
                </span>
                <span
                  className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap ${
                    examStatus === 'Published'
                      ? 'border-emerald-400/60 bg-emerald-500/15 text-[#026C52] dark:text-emerald-300'
                      : examStatus === 'Locked'
                        ? 'border-amber-400/60 bg-amber-500/15 text-amber-800 dark:text-amber-200'
                        : 'border-sky-400/60 bg-sky-500/15 text-sky-800 dark:text-sky-200'
                  }`}
                >
                  {t.examLifecycle[examStatus]}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-[#9BC4BC] mt-0.5">
                {examStatus === 'Published'
                  ? t.examLifecycle.publishedDesc
                  : isDeadlineExpired
                    ? t.examLifecycle.deadlineExpiredDesc
                    : examStatus === 'Locked'
                      ? t.examLifecycle.lockedDesc
                      : t.examLifecycle.draftDesc}
              </p>
            </div>
          </div>

          {canManageLifecycle && onChangeExamStatus && (
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {(['Draft', 'Locked', 'Published'] as const).map((nextStatus) => {
                const active = examStatus === nextStatus;
                const label =
                  nextStatus === 'Draft'
                    ? t.examLifecycle.setDraft
                    : nextStatus === 'Locked'
                      ? t.examLifecycle.setLocked
                      : t.examLifecycle.setPublished;
                return (
                  <button
                    key={nextStatus}
                    type="button"
                    onClick={() => onChangeExamStatus(nextStatus)}
                    disabled={active}
                    className={`h-8.5 rounded-lg border px-3 text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer disabled:cursor-default ${
                      active
                        ? nextStatus === 'Published'
                          ? 'border-emerald-500 bg-[#026C52] text-white'
                          : nextStatus === 'Locked'
                            ? 'border-amber-500 bg-amber-500 text-slate-950'
                            : 'border-sky-500 bg-sky-600 text-white'
                        : 'border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#071917] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0D2C27]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {(canManageLifecycle && onSetExamDeadline) || examDeadlineAt ? (
          <div className="pt-2.5 border-t border-slate-200/80 dark:border-teal-500/20 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-[#9BC4BC]">
              <Clock className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300 shrink-0" aria-hidden="true" />
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {t.examLifecycle.deadlineLabel}:
              </span>
              {examDeadlineAt && (
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    isDeadlineExpired
                      ? 'text-rose-700 dark:text-rose-300'
                      : 'text-[#026C52] dark:text-emerald-300'
                  }`}
                >
                  {isDeadlineExpired
                    ? t.examLifecycle.deadlineExpiredPrefix
                    : t.examLifecycle.deadlineActivePrefix}{' '}
                  {formatDeadlineDisplay(examDeadlineAt, lang)}
                </span>
              )}
            </div>

            {canManageLifecycle && onSetExamDeadline && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="datetime-local"
                  aria-label={t.examLifecycle.deadlineLabel}
                  value={toDatetimeLocalValue(examDeadlineAt)}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) {
                      onSetExamDeadline(null);
                      return;
                    }
                    const parsed = new Date(val);
                    if (!Number.isNaN(parsed.getTime())) {
                      onSetExamDeadline(parsed.toISOString());
                    }
                  }}
                  className="h-8.5 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#071917] px-2.5 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-100 focus:border-[#026C52] dark:focus:border-emerald-400 focus:outline-none"
                />
                {examDeadlineAt && (
                  <button
                    type="button"
                    onClick={() => onSetExamDeadline(null)}
                    className="h-8.5 inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#071917] px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0D2C27] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.examLifecycle.clearDeadline}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        ) : null}
      </div>

      {isSubjectTeacher && (
        <div className="rounded-xl border border-sky-200 dark:border-sky-500/35 bg-sky-50/80 dark:bg-sky-950/35 px-4 py-2.5 text-xs font-medium text-sky-900 dark:text-sky-200">
          {t.examLifecycle.subjectReadOnlyScope}
        </div>
      )}

      {isLifecycleLocked && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 dark:border-amber-500/45 bg-amber-50/90 dark:bg-amber-950/40 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-amber-900 dark:text-amber-200"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {isDeadlineExpired ? (
              <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>
              {isDeadlineExpired
                ? t.examLifecycle.deadlineExpiredNotice
                : t.examLifecycle.lockedNotice}
            </span>
          </div>
          {canManageLifecycle && onChangeExamStatus && (
            <button
              type="button"
              onClick={() => onChangeExamStatus('Draft')}
              className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-sky-500 bg-sky-600 hover:bg-sky-500 px-3 text-xs font-bold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.examLifecycle.setDraft}</span>
            </button>
          )}
        </div>
      )}

      {/* Row 1: Search, Incomplete Filter & Completion Progress */}
      <div className="robema-card px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 sm:gap-4 flex-1 min-w-[240px]">
          <div className="relative flex-1 min-w-[200px] max-w-[280px]">
            <Search className="h-4 w-4 text-sky-600 dark:text-sky-300 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.markEntry.searchPlaceholder}
              className="h-10 w-full pl-10 pr-3.5 rounded-xl border border-sky-300 dark:border-sky-400/60 bg-white dark:!bg-[#071B2A]/80 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-300/75 dark:shadow-[0_0_16px_-4px_rgba(56,189,248,0.42)] focus:border-sky-500 dark:focus:border-sky-300 focus:outline-none"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-emerald-100/90 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={onlyIncomplete}
              onChange={(e) => setOnlyIncomplete(e.target.checked)}
              className="h-4 w-4 rounded accent-[#026C52] dark:accent-emerald-400"
            />
            <span>{t.markEntry.onlyIncomplete}</span>
          </label>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-4 text-xs tabular-nums shrink-0">
          <div className="flex items-center justify-between sm:justify-start gap-2 text-slate-500 dark:text-[#9BC4BC]">
            <span>{t.markEntry.completed}:</span>
            <b className="font-mono text-slate-900 dark:text-white">
              {completionStats.completedStudents}/{classStudents.length}
            </b>
          </div>
          <div className="flex items-center justify-between sm:justify-start gap-2 text-slate-500 dark:text-[#9BC4BC]">
            <span>{t.markEntry.marksLabel}:</span>
            <b className="font-mono text-slate-900 dark:text-white">
              {completionStats.totalCellsFilled}/{completionStats.totalCells}
            </b>
          </div>
        </div>
      </div>

      {/* Row 2: Excel & Clear Action Bar */}
      <div className="robema-card px-4 py-3 flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={() => exportMarksheetTemplate(state, state.ui.c, activeSubjects)}
          className="h-10 inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-teal-400/30 bg-white dark:bg-[#081F1C] px-4 text-xs font-bold text-slate-700 dark:text-emerald-50 hover:bg-slate-50 dark:hover:bg-[#0D2B27] transition-all cursor-pointer"
        >
          <Download className="h-4 w-4 text-slate-500 dark:text-teal-300" />
          <span>{t.markEntry.downloadForm}</span>
        </button>

        <button
          type="button"
          onClick={handleDownloadSubjectMarksheet}
          className="h-10 inline-flex items-center gap-2 rounded-xl border border-sky-300 dark:border-cyan-400/45 bg-sky-50/80 dark:bg-cyan-950/35 px-4 text-xs font-bold text-sky-900 dark:text-cyan-100 hover:bg-sky-100 dark:hover:bg-cyan-900/45 transition-all cursor-pointer"
        >
          <FileSpreadsheet className="h-4 w-4 text-sky-600 dark:text-cyan-300" />
          <span>{t.examLifecycle.downloadSubjectMarksheet}</span>
        </button>

        <button
          type="button"
          disabled={isLifecycleLocked}
          onClick={() => fileRef.current?.click()}
          className="h-10 inline-flex items-center gap-2 rounded-xl border border-[#026C52] bg-emerald-50/80 text-[#026C52] hover:bg-emerald-100/80 dark:border-emerald-400/75 dark:bg-emerald-500/20 dark:hover:bg-emerald-500/30 dark:text-white dark:shadow-[0_0_20px_-4px_rgba(16,185,129,0.5)] px-4 text-xs font-bold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
        >
          <Upload className="h-4 w-4 dark:text-emerald-300" />
          <span>{t.markEntry.uploadMarks}</span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          onChange={handleExcelImport}
          disabled={isLifecycleLocked}
          className="hidden"
        />

        {completionStats.totalCellsFilled > 0 && !isLifecycleLocked && (
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="h-10 inline-flex items-center gap-2 rounded-xl border border-red-300 bg-red-50 text-red-700 hover:bg-red-100 dark:border-rose-400/65 dark:bg-rose-500/18 dark:hover:bg-rose-500/28 dark:text-rose-100 dark:shadow-[0_0_18px_-4px_rgba(244,63,94,0.45)] px-4 text-xs font-bold transition-all cursor-pointer"
          >
            <Eraser className="h-4 w-4 dark:text-rose-300" />
            <span>{t.markEntry.clearMarks}</span>
          </button>
        )}
      </div>

      {/* Row 3: School Banner & Marks Spreadsheet */}
      <div className="robema-card p-4 sm:p-5 dark:border-teal-400/30">
        <SchoolBanner
          lang={lang}
          settings={state.set}
          classNameValue={state.ui.c}
          examType={state.ui.e}
          kipindi={state.ui.k}
          subtitleOverride={
            lang === 'sw'
              ? `UINGIZAJI WA ALAMA (0–${state.set.maxMark}) — ${t.exams[state.ui.e].toUpperCase()}${state.ui.k ? ' — ' + state.ui.k.toUpperCase() : ''} — DARASA LA ${state.ui.c}`
              : `MARK ENTRY (0–${state.set.maxMark}) — ${t.exams[state.ui.e].toUpperCase()}${state.ui.k ? ' — ' + state.ui.k.toUpperCase() : ''} — CLASS ${state.ui.c}`
          }
        />

        {isSubjectTeacher && (
          <div className="mb-3 flex items-center gap-2 rounded-xl border border-emerald-300/70 dark:border-emerald-500/35 bg-emerald-50/80 dark:bg-emerald-950/35 px-3.5 py-2 text-xs font-semibold text-[#026C52] dark:text-emerald-200">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>
              {lang === 'sw'
                ? `Hali ya Mwalimu wa Somo: Unaweza kujaza na kuhariri somo ulilopangiwa pekee (${activeSubjects.map((s) => s.name).join(', ')}). Masomo mengine yamefungwa.`
                : `Subject Teacher Mode: You can only enter/edit your assigned subject(s) (${activeSubjects.map((s) => s.name).join(', ')}). Other subjects are locked.`}
            </span>
          </div>
        )}

        {(rangeError || invalidExistingCells.size > 0) && (
          <div
            role="alert"
            className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-red-400/70 bg-red-50 dark:bg-rose-950/50 dark:border-rose-500/50 px-3.5 py-2.5 text-xs font-bold text-red-800 dark:text-rose-200"
          >
            <span>
              {rangeError?.message ||
                (lang === 'sw'
                  ? `Kuna alama (${invalidExistingCells.size}) nje ya ukomo wa 0–${state.set.maxMark}. Kuhifadhi kumezuiwa hadi urekebishe alama zilizo na alama nyekundu.`
                  : `There are ${invalidExistingCells.size} score(s) outside the 0–${state.set.maxMark} limit. Saving is blocked until the highlighted cells are corrected.`)}
            </span>
            {rangeError && (
              <button
                type="button"
                onClick={() => setRangeError(null)}
                className="shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold bg-red-100 hover:bg-red-200 dark:bg-rose-900/60 dark:hover:bg-rose-800/70 cursor-pointer"
              >
                {lang === 'sw' ? 'Funga' : 'Dismiss'}
              </button>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <p className="text-xs text-slate-500 dark:text-[#88AFA6]">{t.markEntry.keyboardTip}</p>
          <span className="inline-flex items-center rounded-md border border-slate-300 dark:border-teal-500/35 bg-slate-50 dark:bg-[#081F1C] px-2 py-0.5 text-[11px] font-bold font-mono text-[#0F2942] dark:text-emerald-300">
            {lang === 'sw'
              ? `Ukomo: 0–${state.set.maxMark}`
              : `Limit: 0–${state.set.maxMark}`}
          </span>
        </div>

        <div className="overflow-x-auto data-scroll border border-slate-200 dark:border-teal-400/25 rounded-xl">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-[#0F2942] dark:bg-gradient-to-r dark:from-[#0C2E35] dark:via-[#0B373D] dark:to-[#0C2E35] text-white border-b border-slate-700 dark:border-teal-400/30">
                <th className="py-2.5 px-2.5 text-center border-r border-slate-700 dark:border-teal-500/25 w-10 sticky left-0 bg-[#0F2942] dark:bg-[#0C2E35] z-10">
                  {t.markEntry.colNo}
                </th>
                <th className="py-2.5 px-3 text-left border-r border-slate-700 dark:border-teal-500/25 min-w-[190px] sticky left-10 bg-[#0F2942] dark:bg-[#0C2E35] z-10">
                  {t.markEntry.colName}
                </th>
                {activeSubjects.map((sub) => (
                  <th
                    key={sub.id}
                    className="py-2.5 px-2 text-center border-r border-slate-700 dark:border-teal-500/25 min-w-[104px]"
                    title={translateSubjectName(sub.name, lang).toUpperCase()}
                  >
                    <div className="font-bold uppercase tracking-wide">{translateSubjectShortName(sub.shortName, sub.name, lang).toUpperCase()}</div>
                    <div className="text-[10px] font-normal uppercase text-slate-300 dark:text-teal-200/80 truncate max-w-[96px] mx-auto">
                      {translateSubjectName(sub.name, lang).toUpperCase()}
                    </div>
                  </th>
                ))}
                <th className="py-2.5 px-2.5 text-right border-r border-slate-700 dark:border-teal-500/25 w-16 bg-slate-900 dark:bg-[#082228]">
                  {t.markEntry.colTotal}
                </th>
                <th className="py-2.5 px-2.5 text-right w-24 bg-slate-900 dark:bg-[#082228]">
                  {t.markEntry.colAvg}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-teal-500/15">
              {visibleStudents.map((stu, rowIdx) => {
                const stuMarks = examMarks[stu.id] || {};
                let sum = 0;
                let count = 0;
                for (const sub of activeSubjects) {
                  const v = stuMarks[sub.id];
                  if (typeof v === 'number' && !Number.isNaN(v)) {
                    sum += v;
                    count++;
                  }
                }
                const avg = count > 0 ? sum / count : null;
                const avgGrade =
                  avg !== null ? getGrade(avg, state.set.thresholds, gradeSystem) : '';

                return (
                  <tr
                    key={stu.id}
                    className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-[#07151A] dark:even:bg-[#0B1E26] hover:bg-slate-50 dark:hover:bg-[#102C34] transition-colors"
                  >
                    <td className="py-2 px-2.5 text-center font-mono text-slate-500 dark:text-teal-200/70 border-r border-slate-200 dark:border-teal-500/20 sticky left-0 bg-inherit tabular-nums">
                      {rowIdx + 1}
                    </td>
                    <td className="py-2 px-3 font-medium text-slate-900 dark:text-white border-r border-slate-200 dark:border-teal-500/20 sticky left-10 bg-inherit">
                      <div className="truncate max-w-[200px]" title={stu.n}>
                        {stu.n}
                      </div>
                    </td>
                    {activeSubjects.map((sub, colIdx) => {
                      const val = stuMarks[sub.id];
                      const g =
                        typeof val === 'number'
                          ? getGrade(val, state.set.thresholds, gradeSystem)
                          : '';
                      return (
                        <td
                          key={sub.id}
                          className="py-1.5 px-2 border-r border-slate-200 dark:border-teal-500/20"
                        >
                          <div className="flex items-center justify-center gap-1.5">
                            <input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              max={state.set.maxMark}
                              step="0.5"
                              aria-invalid={
                                rangeError?.cellKey === `${stu.id}-${sub.id}` ||
                                invalidExistingCells.has(`${stu.id}-${sub.id}`)
                              }
                              disabled={isLifecycleLocked}
                              data-cell={`${rowIdx}-${colIdx}`}
                              value={val ?? ''}
                              onBeforeInput={(e) =>
                                handleScoreBeforeInput(
                                  e as unknown as React.FormEvent<HTMLInputElement> & { data?: string | null },
                                  stu.id,
                                  sub.id,
                                  val
                                )
                              }
                              onPaste={(e) => handleScorePaste(e, stu.id, sub.id, val)}
                              onChange={(e) => handleScoreInput(e.currentTarget, stu.id, sub.id, val)}
                              onBlur={(e) => {
                                const expected = typeof val === 'number' ? String(val) : '';
                                if (e.currentTarget.value !== expected) {
                                  e.currentTarget.value = expected;
                                }
                              }}
                              onKeyDown={(e) =>
                                handleKeyDown(e, rowIdx, colIdx, stu.id, sub.id, val)
                              }
                              className={`w-14 h-8 rounded-lg border px-1.5 text-center font-mono text-xs font-semibold text-slate-900 dark:text-white tabular-nums focus:outline-none transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                                rangeError?.cellKey === `${stu.id}-${sub.id}` ||
                                invalidExistingCells.has(`${stu.id}-${sub.id}`)
                                  ? '!border-red-500 bg-red-50 dark:bg-rose-950/60 dark:!border-rose-400 ring-2 ring-red-400/60'
                                  : 'border-slate-300 dark:!border-transparent hover:dark:!border-teal-400/45 focus:dark:!border-emerald-400 bg-white dark:!bg-transparent focus:dark:!bg-[#05181C] focus:border-[#026C52] focus:ring-1 focus:ring-[#026C52] dark:focus:ring-emerald-400/50'
                              }`}
                            />
                            <div className="w-6 flex justify-center">
                              <GradeBadge grade={g} />
                            </div>
                          </div>
                        </td>
                      );
                    })}
                    <td className="py-2 px-2.5 text-right font-mono font-bold text-slate-900 dark:text-white border-r border-slate-200 dark:border-teal-500/20 bg-slate-50/70 dark:bg-[#081C22] tabular-nums">
                      {count > 0 ? Math.round(sum * 10) / 10 : '—'}
                    </td>
                    <td className="py-2 px-2.5 text-right bg-slate-50/70 dark:bg-[#081C22]">
                      {avg !== null ? (
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                            {avg.toFixed(1)}
                          </span>
                          <GradeBadge grade={avgGrade} />
                        </div>
                      ) : (
                        <span className="text-slate-300 dark:text-teal-700">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmModal
        open={confirmClear}
        lang={lang}
        title={t.markEntry.clearConfirmTitle}
        message={
          isSubjectTeacher
            ? lang === 'sw'
              ? `Alama za somo ulilopangiwa (${activeSubjects.map((s) => s.name).join(', ')}) kwa Darasa ${state.ui.c} zitafutwa pekee. Alama za walimu wengine hazitaathiriwa.`
              : `Only marks for your assigned subject(s) (${activeSubjects.map((s) => s.name).join(', ')}) in Class ${state.ui.c} will be cleared. Other teachers' marks will remain untouched.`
            : lang === 'sw'
              ? `Alama zote za ${t.exams[state.ui.e]}${state.ui.k ? ` (${state.ui.k})` : ''} kwa Darasa ${state.ui.c} zitafutwa.`
              : `All marks for ${t.exams[state.ui.e]}${state.ui.k ? ` (${state.ui.k})` : ''} in Class ${state.ui.c} will be cleared.`
        }
        confirmLabel={t.markEntry.clearConfirmBtn}
        danger={true}
        onConfirm={() => {
          onClearExamMarks();
          setConfirmClear(false);
          onNotify(
            lang === 'sw' ? 'Alama za mtihani huu zimefutwa.' : 'Exam marks cleared.',
            'success'
          );
        }}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
};
