import React, { useEffect, useMemo, useState } from 'react';
import { Download, Lock, Plus, Scale, ShieldCheck, Trash2, X } from 'lucide-react';
import {
  EXAM_TYPES,
  ExamType,
  ExamWeightComponent,
  ExamWeightingConfig,
  SchoolClass,
  SchoolSettings,
  SchoolState,
  UserRole,
} from '../types/school';
import { listAvailableExamKeysForClass, makeExamKey } from '../utils/grading';
import {
  computeWeightedTermResults,
  exportWeightedResultsCsv,
  sortExamsChronologically,
} from '../utils/academics';
import { GradeBadge } from './GradeBadge';
import type { Lang } from '../i18n/translations';

interface ExamWeightingModalProps {
  open: boolean;
  lang: Lang;
  state: SchoolState;
  className: SchoolClass;
  userRole?: UserRole;
  allowHeadTeacherWeighting?: boolean;
  onToggleHeadTeacherWeighting?: (allow: boolean) => Promise<void>;
  onUpdateSettings?: (next: SchoolSettings) => void;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const ExamWeightingModal: React.FC<ExamWeightingModalProps> = ({
  open,
  lang,
  state,
  className,
  userRole,
  allowHeadTeacherWeighting = false,
  onToggleHeadTeacherWeighting,
  onUpdateSettings,
  onClose,
  onNotify,
}) => {
  const [savingPermission, setSavingPermission] = useState(false);
  const availableExams = useMemo(
    () =>
      sortExamsChronologically(
        listAvailableExamKeysForClass(state, className).filter(
          (e) => e.mwaka === state.set.mwaka
        )
      ),
    [state, className]
  );

  const [enabled, setEnabled] = useState(Boolean(state.set.weighting?.enabled));
  const [label, setLabel] = useState(
    state.set.weighting?.label ||
      (lang === 'sw' ? 'Wastani wa Muhula' : 'Term Weighted Average')
  );
  const [missingPolicy, setMissingPolicy] = useState<'scale' | 'zero'>(
    state.set.weighting?.missingPolicy || 'scale'
  );
  const [components, setComponents] = useState<ExamWeightComponent[]>(() => {
    if (state.set.weighting?.components && state.set.weighting.components.length > 0) {
      return state.set.weighting.components.map((c) => ({ ...c }));
    }
    return [
      { examType: 'nusu', kipindi: '', weight: 40 },
      { examType: 'm1', kipindi: '', weight: 60 },
    ];
  });

  useEffect(() => {
    if (!open) return;
    setEnabled(Boolean(state.set.weighting?.enabled));
    setLabel(
      state.set.weighting?.label ||
        (lang === 'sw' ? 'Wastani wa Muhula' : 'Term Weighted Average')
    );
    setMissingPolicy(state.set.weighting?.missingPolicy || 'scale');
    if (state.set.weighting?.components && state.set.weighting.components.length > 0) {
      setComponents(state.set.weighting.components.map((c) => ({ ...c })));
    } else if (availableExams.length >= 2) {
      const lastTwo = availableExams.slice(-2);
      setComponents([
        { examType: lastTwo[0].exam, kipindi: lastTwo[0].kipindi, weight: 40 },
        { examType: lastTwo[1].exam, kipindi: lastTwo[1].kipindi, weight: 60 },
      ]);
    } else {
      setComponents([
        { examType: 'nusu', kipindi: '', weight: 40 },
        { examType: 'm1', kipindi: '', weight: 60 },
      ]);
    }
  }, [open, state.set.weighting, availableExams, lang]);

  const totalWeight = useMemo(
    () => components.reduce((acc, c) => acc + (Number(c.weight) || 0), 0),
    [components]
  );

  const previewConfig: ExamWeightingConfig = useMemo(
    () => ({
      enabled,
      label: label.trim() || undefined,
      components,
      missingPolicy,
    }),
    [enabled, label, components, missingPolicy]
  );

  const weightedRows = useMemo(() => {
    if (!open || totalWeight !== 100) return [];
    return computeWeightedTermResults(state, className, previewConfig);
  }, [open, totalWeight, state, className, previewConfig]);

  if (!open) return null;

  const updateComponent = (idx: number, patch: Partial<ExamWeightComponent>) => {
    setComponents((prev) => prev.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  };

  const addComponent = () => {
    if (components.length >= 4) return;
    setComponents((prev) => [...prev, { examType: 'mwezi', kipindi: '', weight: 0 }]);
  };

  const removeComponent = (idx: number) => {
    if (components.length <= 2) return;
    setComponents((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSave = () => {
    if (enabled && totalWeight !== 100) {
      onNotify(
        lang === 'sw'
          ? 'Jumla ya asilimia lazima iwe 100% kamili.'
          : 'Total weights must equal exactly 100%.',
        'error'
      );
      return;
    }
    if (onUpdateSettings) {
      onUpdateSettings({
        ...state.set,
        weighting: previewConfig,
      });
      onNotify(
        enabled
          ? lang === 'sw'
            ? 'Mpangilio wa Wastani wa Asilimia umehifadhiwa (haujabadilisha alama halisi).'
            : 'Exam weighting settings saved (raw marks remain unchanged).'
          : lang === 'sw'
            ? 'Kuchanganya alama kwa asilimia kumezimwa.'
            : 'Exam weighting disabled.',
        'success'
      );
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-teal-500/35 bg-white dark:bg-[#071A17] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-teal-500/20 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-teal-500/15 border border-teal-400/40 flex items-center justify-center text-[#026C52] dark:text-teal-300 shrink-0">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F2942] dark:text-white">
                {lang === 'sw'
                  ? 'Kuchanganya Alama kwa Asilimia (Hiari)'
                  : 'Exam Weighting (Optional)'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'sw'
                  ? `Darasa ${className} · Mwaka ${state.set.mwaka}. Haibadilishi alama halisi za mtihani wowote.`
                  : `Class ${className} · Year ${state.set.mwaka}. Never modifies any original exam marks.`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-xs">
          {/* Super Admin Only: Permission Control */}
          {userRole === 'super_admin' && onToggleHeadTeacherWeighting && (
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                allowHeadTeacherWeighting
                  ? 'border-emerald-400/60 bg-emerald-50/85 dark:bg-emerald-950/35'
                  : 'border-amber-400/60 bg-amber-50/85 dark:bg-amber-950/35'
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                {allowHeadTeacherWeighting ? (
                  <ShieldCheck className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Lock className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                )}
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                    <span>
                      {lang === 'sw'
                        ? 'Ruhusa ya Admin Mkuu kwa Wakuu wa Shule'
                        : 'Super Admin Permission for Head Teachers'}
                    </span>
                    <span
                      className={`text-[10px] font-extrabold uppercase tracking-wide ${
                        allowHeadTeacherWeighting
                          ? 'text-emerald-700 dark:text-emerald-300'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {allowHeadTeacherWeighting
                        ? lang === 'sw'
                          ? 'WANAONA'
                          : 'ALLOWED'
                        : lang === 'sw'
                          ? 'IMEFICHWA — ADMIN MKUU TU'
                          : 'HIDDEN — SUPER ADMIN ONLY'}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                    {allowHeadTeacherWeighting
                      ? lang === 'sw'
                        ? 'Wakuu wa Shule sasa wanaona na wanaweza kutumia kitufe cha Wastani wa Asilimia.'
                        : 'Head Teachers can currently see and use the Exam Weighting button.'
                      : lang === 'sw'
                        ? 'Kipengele hiki kinaonekana kwako (Admin Mkuu) pekee hadi utakapotoa ruhusa.'
                        : 'This feature is visible to Super Admin only until you grant permission.'}
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={savingPermission}
                onClick={async () => {
                  setSavingPermission(true);
                  try {
                    await onToggleHeadTeacherWeighting(!allowHeadTeacherWeighting);
                  } catch (err) {
                    onNotify(
                      err instanceof Error
                        ? err.message
                        : lang === 'sw'
                          ? 'Imeshindikana kubadili ruhusa.'
                          : 'Failed to update permission.',
                      'error'
                    );
                  } finally {
                    setSavingPermission(false);
                  }
                }}
                className={`h-8.5 px-3.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer disabled:opacity-60 ${
                  allowHeadTeacherWeighting
                    ? 'border border-rose-400/70 bg-white dark:bg-[#231215] text-rose-700 dark:text-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/50'
                    : 'bg-[#026C52] text-white hover:bg-[#025a44]'
                }`}
              >
                {allowHeadTeacherWeighting
                  ? lang === 'sw'
                    ? 'Zima kwa Mkuu wa Shule'
                    : 'Hide from Head Teachers'
                  : lang === 'sw'
                    ? 'Ruhusu Mkuu wa Shule'
                    : 'Allow Head Teachers'}
              </button>
            </div>
          )}

          {/* Opt-in Toggle */}
          <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/70 dark:bg-[#0B2420] px-4 py-3 cursor-pointer">
            <div>
              <div className="font-bold text-slate-900 dark:text-white">
                {lang === 'sw'
                  ? 'Wezesha Kuchanganya Alama kwa Asilimia'
                  : 'Enable Exam Weighting'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {lang === 'sw'
                  ? 'Imezimwa kwa chaguo-msingi ili shule zinazotumia mtihani mmoja zisiathiriwe.'
                  : 'Disabled by default so single-exam schools are completely unaffected.'}
              </div>
            </div>
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="h-4.5 w-4.5 accent-[#026C52] cursor-pointer"
            />
          </label>

          {/* Config controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="flex flex-col gap-1 font-semibold text-slate-700 dark:text-slate-200">
              <span>{lang === 'sw' ? 'Jina la Mchanganyiko' : 'Summary Title'}</span>
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={lang === 'sw' ? 'Mfano: Wastani wa Muhula I' : 'e.g. Term 1 Weighted'}
                className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#061814] px-3 text-xs text-slate-900 dark:text-white"
              />
            </label>

            <label className="flex flex-col gap-1 font-semibold text-slate-700 dark:text-slate-200">
              <span>
                {lang === 'sw' ? 'Mwanafunzi akikosa mtihani mmoja' : 'If a student misses an exam'}
              </span>
              <select
                value={missingPolicy}
                onChange={(e) => setMissingPolicy(e.target.value as 'scale' | 'zero')}
                className="h-9 rounded-lg border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#061814] px-2.5 text-xs font-semibold text-slate-900 dark:text-white"
              >
                <option value="scale">
                  {lang === 'sw'
                    ? 'Hesabu alama alizopata pekee (Normalize)'
                    : 'Normalize across exams sat'}
                </option>
                <option value="zero">
                  {lang === 'sw' ? 'Hesabu 0 kwa mtihani aliokosa' : 'Treat missing exam as 0'}
                </option>
              </select>
            </label>
          </div>

          {/* Components list */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-800 dark:text-slate-100">
                {lang === 'sw' ? 'Mitihani na Asilimia Zake' : 'Exams & Weights'}
              </span>
              <span
                className={`font-mono font-bold ${
                  totalWeight === 100
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-rose-700 dark:text-rose-300'
                }`}
              >
                {lang === 'sw' ? 'Jumla:' : 'Total:'} {totalWeight}%
              </span>
            </div>

            {components.map((comp, idx) => (
              <div
                key={idx}
                className="grid grid-cols-12 gap-2 items-center rounded-xl border border-slate-200 dark:border-teal-500/20 bg-slate-50/50 dark:bg-[#081F1C] p-2.5"
              >
                <div className="col-span-5 sm:col-span-5">
                  <select
                    value={comp.examType}
                    onChange={(e) =>
                      updateComponent(idx, { examType: e.target.value as ExamType })
                    }
                    className="h-8.5 w-full rounded-lg border border-slate-300 dark:border-teal-500/30 bg-white dark:bg-[#061814] px-2 text-xs text-slate-900 dark:text-white"
                  >
                    {(Object.keys(EXAM_TYPES) as ExamType[]).map((key) => (
                      <option key={key} value={key}>
                        {EXAM_TYPES[key]}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-4 sm:col-span-4">
                  <input
                    type="text"
                    value={comp.kipindi}
                    onChange={(e) => updateComponent(idx, { kipindi: e.target.value })}
                    placeholder={lang === 'sw' ? 'Kipindi (mf. Machi)' : 'Period (e.g. March)'}
                    className="h-8.5 w-full rounded-lg border border-slate-300 dark:border-teal-500/30 bg-white dark:bg-[#061814] px-2.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="col-span-2 sm:col-span-2 flex items-center gap-1">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={comp.weight}
                    onChange={(e) =>
                      updateComponent(idx, {
                        weight: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                      })
                    }
                    className="h-8.5 w-full rounded-lg border border-slate-300 dark:border-teal-500/30 bg-white dark:bg-[#061814] px-2 text-xs font-mono text-center text-slate-900 dark:text-white"
                  />
                  <span className="text-slate-500 font-bold">%</span>
                </div>
                <div className="col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={components.length <= 2}
                    onClick={() => removeComponent(idx)}
                    className="p-1.5 rounded text-rose-600 hover:bg-rose-50 disabled:opacity-30 cursor-pointer"
                    title={lang === 'sw' ? 'Ondoa' : 'Remove'}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {components.length < 4 && (
              <button
                type="button"
                onClick={addComponent}
                className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 dark:border-teal-500/40 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-200 hover:bg-slate-50 dark:hover:bg-[#0B2420] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {lang === 'sw' ? 'Ongeza Mtihani' : 'Add Exam'}
              </button>
            )}
          </div>

          {/* Preview Table */}
          {totalWeight === 100 && weightedRows.length > 0 && (
            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-teal-500/20">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#0F2942] dark:text-white">
                  {lang === 'sw'
                    ? `Hakiki Matokeo ya Mchanganyiko (${weightedRows.filter((r) => r.weightedScore !== null).length} wenye alama)`
                    : `Weighted Preview (${weightedRows.filter((r) => r.weightedScore !== null).length} graded)`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    exportWeightedResultsCsv(
                      weightedRows,
                      components,
                      className,
                      state.set.mwaka,
                      lang
                    );
                    onNotify(
                      lang === 'sw'
                        ? 'Faili la Wastani wa Asilimia limepakuliwa (CSV).'
                        : 'Weighted results exported (CSV).',
                      'success'
                    );
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 py-1.5 text-xs font-bold text-[#026C52] dark:text-emerald-200 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{lang === 'sw' ? 'Pakua CSV' : 'Export CSV'}</span>
                </button>
              </div>
              <div className="overflow-x-auto max-h-60 overflow-y-auto rounded-xl border border-slate-200 dark:border-teal-500/25">
                <table className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 bg-[#0F2942] text-white">
                    <tr>
                      <th className="px-2 py-2 text-center w-12">#</th>
                      <th className="px-3 py-2 text-left">
                        {lang === 'sw' ? 'Mwanafunzi' : 'Student'}
                      </th>
                      {components.map((c, i) => (
                        <th key={i} className="px-2 py-2 text-center whitespace-nowrap">
                          {c.kipindi || EXAM_TYPES[c.examType].replace('Mtihani wa ', '')}{' '}
                          ({c.weight}%)
                        </th>
                      ))}
                      <th className="px-2.5 py-2 text-center">
                        {lang === 'sw' ? 'Wastani' : 'Weighted'}
                      </th>
                      <th className="px-2 py-2 text-center">
                        {lang === 'sw' ? 'Daraja' : 'Grade'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-teal-500/15">
                    {weightedRows.map((r) => (
                      <tr
                        key={r.student.id}
                        className="odd:bg-white even:bg-slate-50/70 dark:odd:bg-[#07151A] dark:even:bg-[#0B1E26]"
                      >
                        <td className="px-2 py-1.5 text-center font-mono font-bold">
                          {r.rank || '—'}
                        </td>
                        <td className="px-3 py-1.5 font-semibold text-slate-900 dark:text-white">
                          {r.student.n}
                        </td>
                        {components.map((c, i) => {
                          const key = makeExamKey(
                            state.set.mwaka,
                            c.examType,
                            c.kipindi,
                            className
                          );
                          const val = r.componentAvgs[key];
                          return (
                            <td key={i} className="px-2 py-1.5 text-center font-mono">
                              {val !== null && val !== undefined ? val.toFixed(1) : '—'}
                            </td>
                          );
                        })}
                        <td className="px-2.5 py-1.5 text-center font-mono font-bold text-[#026C52] dark:text-emerald-300">
                          {r.weightedScore !== null ? r.weightedScore.toFixed(1) : '—'}
                        </td>
                        <td className="px-2 py-1.5 text-center">
                          <GradeBadge grade={r.grade} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-teal-500/20 flex justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            {lang === 'sw' ? 'Funga' : 'Close'}
          </button>
          {onUpdateSettings && (
            <button
              type="button"
              onClick={handleSave}
              className="h-9 rounded-xl bg-[#026C52] hover:bg-[#01543f] px-4 text-xs font-bold text-white cursor-pointer"
            >
              {lang === 'sw' ? 'Hifadhi Mpangilio' : 'Save Settings'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
