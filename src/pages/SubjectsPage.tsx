import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookPlus,
  Check,
  ChevronDown,
  ChevronUp,
  ListPlus,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { CLASSES, SchoolClass, SubjectItem } from '../types/school';
import {
  AWALI_SUBJECTS,
  CLASS_I_II_SUBJECTS,
  CLASS_III_VI_SUBJECTS,
  CLASS_VII_SUBJECTS,
  buildOfficialCurriculumSubjects,
  makeShortName,
  translateSubjectName,
  translateSubjectShortName,
} from '../utils/grading';
import { withUppercaseTarget } from '../utils/text';
import { ConfirmModal } from '../components/ConfirmModal';
import { Lang, TRANSLATIONS } from '../i18n/translations';

interface SubjectsPageProps {
  lang: Lang;
  readOnly?: boolean;
  subjects: SubjectItem[];
  onChangeSubjects: (next: SubjectItem[]) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type EntryMode = 'single' | 'bulk';

const PRIMARY_CLASSES: SchoolClass[] = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
const LOWER_PRIMARY_CLASSES: SchoolClass[] = ['I', 'II'];
const MID_PRIMARY_CLASSES: SchoolClass[] = ['III', 'IV', 'V', 'VI'];

function sortByClassOrder(list: SchoolClass[]): SchoolClass[] {
  const unique = Array.from(new Set(list));
  return CLASSES.filter((c) => unique.includes(c));
}

function sameClassList(a: SchoolClass[], b: SchoolClass[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((c, i) => c === b[i]);
}

function getEffectiveClasses(sub: SubjectItem): SchoolClass[] {
  return sub.classes && sub.classes.length > 0 ? sortByClassOrder(sub.classes) : [...CLASSES];
}

function getCurriculumTemplateForClass(cls: SchoolClass): {
  label: string;
  classes: SchoolClass[];
  items: { name: string; shortName: string }[];
} {
  if (cls === 'Awali') {
    return { label: 'Awali', classes: ['Awali'], items: AWALI_SUBJECTS };
  }
  if (cls === 'I' || cls === 'II') {
    return { label: 'Darasa I–II', classes: LOWER_PRIMARY_CLASSES, items: CLASS_I_II_SUBJECTS };
  }
  if (cls === 'VII') {
    return { label: 'Darasa VII', classes: ['VII'], items: CLASS_VII_SUBJECTS };
  }
  return { label: 'Darasa III–VI', classes: MID_PRIMARY_CLASSES, items: CLASS_III_VI_SUBJECTS };
}

function formatClassHeading(cls: SchoolClass, lang: Lang): string {
  if (cls === 'Awali') return 'AWALI';
  return lang === 'sw' ? `DARASA LA ${cls}` : `CLASS ${cls}`;
}

function formatClassChip(cls: SchoolClass, lang: Lang): string {
  if (cls === 'Awali') return 'Awali';
  return lang === 'sw' ? `Darasa ${cls}` : `Class ${cls}`;
}

export const SubjectsPage: React.FC<SubjectsPageProps> = ({
  lang,
  readOnly = false,
  subjects,
  onChangeSubjects,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const singleInputRef = useRef<HTMLInputElement>(null);
  const manualFormRef = useRef<HTMLDivElement>(null);

  const [expandedClass, setExpandedClass] = useState<SchoolClass | null>('I');
  const [entryMode, setEntryMode] = useState<EntryMode>('single');
  const [targetClasses, setTargetClasses] = useState<SchoolClass[]>(['I']);
  const [nameInput, setNameInput] = useState('');
  const [shortInput, setShortInput] = useState('');
  const [shortManuallyEdited, setShortManuallyEdited] = useState(false);
  const [bulkInput, setBulkInput] = useState('');

  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editShort, setEditShort] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{
    subject: SubjectItem;
    fromClass: SchoolClass;
  } | null>(null);
  const [confirmCurriculumReset, setConfirmCurriculumReset] = useState(false);

  const normalizedTargetClasses = useMemo(
    () => (targetClasses.length > 0 ? sortByClassOrder(targetClasses) : [...CLASSES]),
    [targetClasses]
  );

  const targetScopeLabel = useMemo(() => {
    if (normalizedTargetClasses.length === CLASSES.length) {
      return lang === 'sw' ? 'Madarasa Yote (Awali–VII)' : 'All Classes (Awali–VII)';
    }
    if (sameClassList(normalizedTargetClasses, PRIMARY_CLASSES)) {
      return lang === 'sw' ? 'Darasa I–VII' : 'Class I–VII';
    }
    return `${lang === 'sw' ? 'Darasa' : 'Class'}: ${normalizedTargetClasses.join(', ')}`;
  }, [normalizedTargetClasses, lang]);

  const subjectsByClass = useMemo(() => {
    const map: Record<SchoolClass, SubjectItem[]> = {
      Awali: [],
      I: [],
      II: [],
      III: [],
      IV: [],
      V: [],
      VI: [],
      VII: [],
    };
    for (const sub of subjects) {
      const effective = getEffectiveClasses(sub);
      for (const cls of effective) {
        map[cls].push(sub);
      }
    }
    return map;
  }, [subjects]);

  const parsedBulkNames = useMemo(() => {
    const parts = bulkInput
      .split(/[\n,;]+/)
      .map((item) => item.trim().toUpperCase())
      .filter(Boolean);
    return Array.from(new Set(parts));
  }, [bulkInput]);

  const toggleExpandedClass = (cls: SchoolClass) => {
    setExpandedClass((prev) => (prev === cls ? null : cls));
  };

  const toggleTargetClass = (cls: SchoolClass) => {
    setTargetClasses((prev) => {
      if (prev.includes(cls)) {
        if (prev.length === 1) {
          onNotify(
            lang === 'sw' ? 'Chagua angalau darasa moja.' : 'Select at least one class.',
            'error'
          );
          return prev;
        }
        return sortByClassOrder(prev.filter((c) => c !== cls));
      }
      return sortByClassOrder([...prev, cls]);
    });
  };

  const upsertSubjectsForTarget = (
    entries: { name: string; shortName?: string }[],
    explicitClasses?: SchoolClass[]
  ) => {
    const chosenClasses = sortByClassOrder(
      explicitClasses && explicitClasses.length > 0 ? explicitClasses : normalizedTargetClasses
    );
    const scopeClasses =
      chosenClasses.length === CLASSES.length ? undefined : chosenClasses;

    const updatedList = [...subjects];
    let addedCount = 0;
    let mergedCount = 0;

    entries.forEach((entry, idx) => {
      const cleanName = entry.name.trim().toUpperCase();
      if (!cleanName) return;
      const cleanShort =
        (entry.shortName || '').trim().toUpperCase() || makeShortName(cleanName);

      const existingIdx = updatedList.findIndex(
        (s) => s.name.trim().toUpperCase() === cleanName
      );

      if (existingIdx >= 0) {
        const existing = updatedList[existingIdx];
        const currClasses = getEffectiveClasses(existing);
        const merged = sortByClassOrder([...currClasses, ...chosenClasses]);
        if (merged.length > currClasses.length) {
          updatedList[existingIdx] = {
            ...existing,
            classes: merged.length === CLASSES.length ? undefined : merged,
          };
          mergedCount++;
        }
        return;
      }

      updatedList.push({
        id: `sub_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        shortName: cleanShort,
        classes: scopeClasses,
      });
      addedCount++;
    });

    if (addedCount > 0 || mergedCount > 0) {
      onChangeSubjects(updatedList);
    }

    return { addedCount, mergedCount };
  };

  const handleLoadFullCurriculum = (replaceExisting = false) => {
    const official = buildOfficialCurriculumSubjects();
    if (replaceExisting || subjects.length === 0) {
      onChangeSubjects(official);
      onNotify(
        lang === 'sw'
          ? 'Mtaala kamili (Awali, I–II, III–VI na VII) umepangwa kwa kila darasa.'
          : 'Official curriculum subjects loaded for Awali, I–II, III–VI, and VII.',
        'success'
      );
      return;
    }

    const byName = new Map<string, SubjectItem>();
    subjects.forEach((s) => byName.set(s.name.trim().toUpperCase(), s));

    const result: SubjectItem[] = [];
    const consumedNames = new Set<string>();
    let updatedCount = 0;

    for (const currSub of official) {
      const key = currSub.name.trim().toUpperCase();
      consumedNames.add(key);
      const existing = byName.get(key);
      if (existing) {
        result.push({
          ...existing,
          name: currSub.name,
          shortName: existing.shortName || currSub.shortName,
          classes: currSub.classes,
        });
        updatedCount++;
      } else {
        result.push(currSub);
        updatedCount++;
      }
    }

    for (const extra of subjects) {
      const key = extra.name.trim().toUpperCase();
      if (!consumedNames.has(key)) {
        result.push(extra);
      }
    }

    onChangeSubjects(result);
    onNotify(
      lang === 'sw'
        ? `Mtaala wa masomo (${updatedCount} ya mtaala) umesawazishwa kwa kila darasa.`
        : `Aligned ${updatedCount} official curriculum subjects by class.`,
      'success'
    );
  };

  const handleLoadClassCurriculum = (cls: SchoolClass) => {
    const tpl = getCurriculumTemplateForClass(cls);
    const res = upsertSubjectsForTarget(tpl.items, [cls]);
    if (!res) return;
    if (res.addedCount === 0 && res.mergedCount === 0) {
      onNotify(
        lang === 'sw'
          ? `Masomo yote ya mtaala wa Darasa la ${cls} tayari yapo.`
          : `All official subjects for Class ${cls} are already present.`,
        'success'
      );
      return;
    }
    onNotify(
      lang === 'sw'
        ? `Masomo ${res.addedCount + res.mergedCount} ya mtaala wa Darasa la ${cls} yameongezwa.`
        : `Added ${res.addedCount + res.mergedCount} curriculum subjects for Class ${cls}.`,
      'success'
    );
  };

  const handleAddSingle = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nameInput.trim().toUpperCase();
    if (!clean) {
      onNotify(
        lang === 'sw' ? 'Tafadhali andika jina la somo.' : 'Please enter the subject name.',
        'error'
      );
      return;
    }

    const res = upsertSubjectsForTarget([
      {
        name: clean,
        shortName: shortInput.trim().toUpperCase() || makeShortName(clean),
      },
    ]);

    if (!res) return;

    if (res.addedCount > 0 || res.mergedCount > 0) {
      setNameInput('');
      setShortInput('');
      setShortManuallyEdited(false);
      if (normalizedTargetClasses.length === 1) {
        setExpandedClass(normalizedTargetClasses[0]);
      }
      onNotify(
        lang === 'sw'
          ? `Somo "${clean}" limesajiliwa kwa ${targetScopeLabel}.`
          : `Subject "${clean}" registered for ${targetScopeLabel}.`,
        'success'
      );
    } else {
      onNotify(
        lang === 'sw'
          ? `Somo "${clean}" tayari lipo kwenye madarasa uliyochagua.`
          : `Subject "${clean}" is already assigned to the selected classes.`,
        'error'
      );
    }
  };

  const handleAddBulk = (e: React.FormEvent) => {
    e.preventDefault();
    if (parsedBulkNames.length === 0) {
      onNotify(
        lang === 'sw'
          ? 'Andika angalau somo moja (tenganisha kwa koma au mstari mpya).'
          : 'Enter at least one subject (separated by commas or new lines).',
        'error'
      );
      return;
    }

    const res = upsertSubjectsForTarget(
      parsedBulkNames.map((name) => ({ name, shortName: makeShortName(name) }))
    );
    if (!res) return;

    if (res.addedCount > 0 || res.mergedCount > 0) {
      setBulkInput('');
      if (normalizedTargetClasses.length === 1) {
        setExpandedClass(normalizedTargetClasses[0]);
      }
      onNotify(
        lang === 'sw'
          ? `Masomo ${res.addedCount + res.mergedCount} yamesajiliwa kwa ${targetScopeLabel}.`
          : `Registered ${res.addedCount + res.mergedCount} subjects for ${targetScopeLabel}.`,
        'success'
      );
    } else {
      onNotify(
        lang === 'sw'
          ? 'Masomo yote uliyoandika tayari yapo kwenye madarasa haya.'
          : 'All entered subjects are already assigned to these classes.',
        'error'
      );
    }
  };

  const moveSubjectInClass = (cls: SchoolClass, subjectId: string, delta: -1 | 1) => {
    const classList = subjectsByClass[cls];
    const visIdx = classList.findIndex((s) => s.id === subjectId);
    const swapVisIdx = visIdx + delta;
    if (visIdx < 0 || swapVisIdx < 0 || swapVisIdx >= classList.length) return;

    const fullIdxA = subjects.findIndex((s) => s.id === classList[visIdx].id);
    const fullIdxB = subjects.findIndex((s) => s.id === classList[swapVisIdx].id);
    if (fullIdxA < 0 || fullIdxB < 0) return;

    const copy = [...subjects];
    const tmp = copy[fullIdxA];
    copy[fullIdxA] = copy[fullIdxB];
    copy[fullIdxB] = tmp;
    onChangeSubjects(copy);
  };

  const handleRequestRemoveOrDelete = (sub: SubjectItem, cls: SchoolClass) => {
    const current = getEffectiveClasses(sub);
    if (current.length > 1) {
      const next = current.filter((c) => c !== cls);
      onChangeSubjects(
        subjects.map((s) =>
          s.id === sub.id
            ? { ...s, classes: next.length === CLASSES.length ? undefined : next }
            : s
        )
      );
      onNotify(
        lang === 'sw'
          ? `"${sub.name}" limeondolewa kwenye ${formatClassChip(cls, lang)}.`
          : `Removed "${sub.name}" from ${formatClassChip(cls, lang)}.`,
        'success'
      );
      return;
    }
    setDeleteTarget({ subject: sub, fromClass: cls });
  };

  const startEdit = (cls: SchoolClass, s: SubjectItem) => {
    setEditingKey(`${cls}:${s.id}`);
    setEditName(s.name.toUpperCase());
    setEditShort(s.shortName.toUpperCase());
  };

  const saveEdit = (subjectId: string) => {
    const clean = editName.trim().toUpperCase();
    if (!clean) return;
    onChangeSubjects(
      subjects.map((s) =>
        s.id === subjectId
          ? { ...s, name: clean, shortName: editShort.trim().toUpperCase() || makeShortName(clean) }
          : s
      )
    );
    setEditingKey(null);
    onNotify(lang === 'sw' ? 'Somo limehaririwa.' : 'Subject updated.', 'success');
  };

  const focusRegisterForClass = (cls: SchoolClass) => {
    setTargetClasses([cls]);
    setEntryMode('single');
    manualFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => singleInputRef.current?.focus(), 220);
  };

  return (
    <div className="space-y-5 max-w-6xl robema-page-enter">
      {readOnly && (
        <div className="rounded-xl border border-teal-200 dark:border-teal-500/35 bg-teal-50/80 dark:bg-teal-950/35 px-4 py-2.5 text-xs font-medium text-teal-900 dark:text-teal-200">
          {t.common.readOnlyNotice}
        </div>
      )}

      {/* Top Section Heading + Optional Quick Curriculum Alignment */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-[#0C2B23] dark:text-white">
            {lang === 'sw' ? 'MADARASA NA MASOMO' : 'CLASSES AND SUBJECTS'}
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-600 dark:text-[#9BC4BC]">
            {lang === 'sw'
              ? 'Gusa darasa kuona au kuongeza masomo yake.'
              : 'Tap any class to view, order, or add its subjects.'}
          </p>
        </div>

        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleLoadFullCurriculum(false)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#025C47]/30 bg-[#025C47] hover:bg-[#014737] dark:border-emerald-400/50 dark:bg-emerald-500/18 dark:hover:bg-emerald-500/28 px-3.5 py-2 text-xs font-bold text-white dark:text-emerald-200 transition-colors cursor-pointer"
            >
              <BookPlus className="h-3.5 w-3.5" />
              <span>
                {lang === 'sw' ? 'Weka Mtaala Kamili' : 'Load Full Curriculum'}
              </span>
            </button>

            {subjects.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmCurriculumReset(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#DCE4DF] dark:border-teal-500/25 bg-white dark:bg-[#071917] px-3 py-2 text-xs font-semibold text-[#0C2B23] dark:text-emerald-100/85 hover:bg-slate-50 dark:hover:bg-[#0B2420] transition-colors cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[#025C47] dark:text-teal-300" />
                <span>
                  {lang === 'sw' ? 'Panga Upya Mtaala' : 'Reset Curriculum'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Expandable Class Accordions */}
      <div className="space-y-2.5">
        {CLASSES.map((cls) => {
          const classSubjects = subjectsByClass[cls];
          const isOpen = expandedClass === cls;
          const countLabel =
            lang === 'sw'
              ? `${classSubjects.length} MASOMO`
              : `${classSubjects.length} SUBJECTS`;

          if (!isOpen) {
            return (
              <button
                key={cls}
                type="button"
                onClick={() => toggleExpandedClass(cls)}
                aria-expanded={false}
                className="w-full rounded-xl border border-[#DCE4DF] dark:border-teal-500/20 bg-white dark:bg-[#071916]/90 hover:border-[#025C47] dark:hover:border-teal-400/45 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 transition-all duration-150 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-display text-sm sm:text-[15px] font-extrabold uppercase tracking-wide text-[#0C2B23] dark:text-white">
                    {formatClassHeading(cls, lang)}
                  </span>
                  <span className="inline-flex items-center rounded-md border border-slate-200 dark:border-teal-500/30 bg-slate-100 dark:bg-teal-500/12 px-2 py-0.5 font-mono text-[11px] font-bold text-slate-700 dark:text-emerald-200/90 tabular-nums">
                    {countLabel}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-emerald-200/65 shrink-0">
                  <span className="hidden sm:inline">
                    {lang === 'sw' ? 'Kupitia' : 'View'}
                  </span>
                  <ChevronDown className="h-4 w-4" aria-hidden="true" />
                </div>
              </button>
            );
          }

          return (
            <section
              key={cls}
              aria-expanded={true}
              className="rounded-2xl border-2 border-[#025C47] dark:border-emerald-400/80 bg-white dark:bg-gradient-to-b dark:from-[#082420]/95 dark:to-[#041411]/98 shadow-md dark:shadow-[0_0_30px_-4px_rgba(16,185,129,0.45)] overflow-hidden transition-all duration-150"
            >
              {/* Expanded Accordion Header */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-emerald-400/20 bg-emerald-50/70 dark:bg-emerald-500/10 flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => toggleExpandedClass(cls)}
                  className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
                >
                  <span className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-[#0C2B23] dark:text-white">
                    {formatClassHeading(cls, lang)}
                  </span>
                  <span className="inline-flex items-center rounded-md border border-emerald-300 dark:border-emerald-400/40 bg-white dark:bg-emerald-500/20 px-2 py-0.5 font-mono text-[11px] font-bold text-[#025C47] dark:text-emerald-200 tabular-nums">
                    {countLabel}
                  </span>
                </button>

                <div className="flex items-center gap-3 shrink-0">
                  {!readOnly && classSubjects.length === 0 && (
                    <button
                      type="button"
                      onClick={() => handleLoadClassCurriculum(cls)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-[#025C47] dark:text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
                    >
                      <BookPlus className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'sw' ? `Mtaala ${cls}` : `${cls} Curriculum`}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleExpandedClass(cls)}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-emerald-100/80 hover:text-[#0C2B23] dark:hover:text-white cursor-pointer"
                  >
                    <span className="hidden sm:inline">{t.subjects.orderDelete}</span>
                    <ChevronUp className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* Expanded Subject List */}
              <div className="p-3 sm:p-4 space-y-3">
                {classSubjects.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-300 dark:border-teal-500/25 p-6 text-center space-y-3">
                    <p className="text-sm text-slate-600 dark:text-[#9BC4BC]">
                      {lang === 'sw'
                        ? `Hakuna masomo yaliyosajiliwa kwa ${formatClassChip(cls, lang)}.`
                        : `No subjects assigned to ${formatClassChip(cls, lang)} yet.`}
                    </p>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => handleLoadClassCurriculum(cls)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#025C47] dark:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white dark:text-[#031B16] hover:opacity-90 cursor-pointer"
                      >
                        <BookPlus className="h-3.5 w-3.5" />
                        <span>
                          {lang === 'sw'
                            ? `Weka Mtaala wa ${formatClassChip(cls, lang)}`
                            : `Load ${formatClassChip(cls, lang)} Curriculum`}
                        </span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200 dark:divide-white/10">
                    {classSubjects.map((sub, idx) => {
                      const rowKey = `${cls}:${sub.id}`;
                      const isEditing = editingKey === rowKey;
                      const effectiveClasses = getEffectiveClasses(sub);
                      const isShared = effectiveClasses.length > 1;

                      return (
                        <div
                          key={rowKey}
                          className="py-2.5 px-2 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 hover:bg-slate-50 dark:hover:bg-white/[0.03] rounded-lg transition-colors"
                        >
                          {/* Number + Name + Code + Class Tag */}
                          <div className="flex flex-wrap items-center gap-3 min-w-0 flex-1">
                            <span className="font-mono text-xs font-semibold text-slate-500 dark:text-emerald-200/70 w-5 text-right tabular-nums shrink-0">
                              {idx + 1}.
                            </span>

                            {isEditing ? (
                              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[200px]">
                                <input
                                  type="text"
                                  autoCapitalize="characters"
                                  value={editName}
                                  onChange={(e) => setEditName(withUppercaseTarget(e))}
                                  className="h-8 flex-1 min-w-[160px] rounded-lg border border-slate-300 dark:border-teal-400/40 bg-white dark:bg-[#051210] px-2.5 text-xs font-semibold uppercase text-slate-900 dark:text-white focus:outline-none"
                                />
                                <input
                                  type="text"
                                  autoCapitalize="characters"
                                  value={editShort}
                                  onChange={(e) => setEditShort(withUppercaseTarget(e))}
                                  maxLength={6}
                                  className="h-8 w-20 rounded-lg border border-slate-300 dark:border-teal-400/40 bg-white dark:bg-[#051210] px-2 text-center font-mono text-xs font-bold uppercase text-slate-900 dark:text-white focus:outline-none"
                                />
                              </div>
                            ) : (
                              <>
                                <span className="font-semibold text-sm uppercase tracking-wide text-[#0C2B23] dark:text-white truncate">
                                  {translateSubjectName(sub.name, lang).toUpperCase()}
                                </span>

                                <span className="inline-flex items-center rounded-md border border-[#0B6E68]/30 bg-[#0B6E68]/10 text-[#0B6E68] dark:border-teal-400/45 dark:bg-teal-500/20 px-2.5 py-0.5 font-mono text-[11px] font-bold uppercase dark:text-teal-200 shrink-0">
                                  {translateSubjectShortName(sub.shortName, sub.name, lang).toUpperCase()}
                                </span>

                                {idx === 0 && (
                                  <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-teal-500/25 bg-teal-500/10 px-2.5 py-0.5 text-[11px] font-medium text-[#025C47] dark:text-emerald-200/90 shrink-0">
                                    <span className="inline-flex gap-0.5" aria-hidden="true">
                                      <span className="h-2.5 w-0.5 rounded-full bg-emerald-400" />
                                      <span className="h-2.5 w-0.5 rounded-full bg-teal-400" />
                                      <span className="h-2.5 w-0.5 rounded-full bg-cyan-400" />
                                    </span>
                                    <span>{formatClassChip(cls, lang)}</span>
                                  </span>
                                )}
                              </>
                            )}
                          </div>

                          {/* Row Actions */}
                          {!readOnly && (
                            <div className="flex items-center gap-1.5 shrink-0 ml-auto">
                              {isEditing ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => saveEdit(sub.id)}
                                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-emerald-400/45 bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/30 cursor-pointer"
                                    title={t.common.save}
                                    aria-label={t.common.save}
                                  >
                                    <Check className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingKey(null)}
                                    className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-white/15 bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20 cursor-pointer"
                                    title={t.common.cancel}
                                    aria-label={t.common.cancel}
                                  >
                                    <X className="h-4 w-4" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => startEdit(cls, sub)}
                                    className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-blue-300 dark:border-blue-400/40 bg-blue-50 dark:bg-blue-500/18 text-blue-600 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-500/30 cursor-pointer transition-colors"
                                    title={lang === 'sw' ? 'Hariri somo' : 'Edit subject'}
                                    aria-label={lang === 'sw' ? 'Hariri somo' : 'Edit subject'}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRequestRemoveOrDelete(sub, cls)}
                                    className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-rose-300 dark:border-rose-400/40 bg-rose-50 dark:bg-rose-500/18 text-rose-600 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-500/30 cursor-pointer transition-colors"
                                    title={
                                      isShared
                                        ? lang === 'sw'
                                          ? `Ondoa kwenye ${formatClassChip(cls, lang)}`
                                          : `Remove from ${formatClassChip(cls, lang)}`
                                        : lang === 'sw'
                                        ? 'Futa somo kabisa'
                                        : 'Delete subject'
                                    }
                                    aria-label={
                                      isShared
                                        ? lang === 'sw'
                                          ? `Ondoa kwenye ${formatClassChip(cls, lang)}`
                                          : `Remove from ${formatClassChip(cls, lang)}`
                                        : lang === 'sw'
                                        ? 'Futa somo kabisa'
                                        : 'Delete subject'
                                    }
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => moveSubjectInClass(cls, sub.id, -1)}
                                    disabled={idx === 0}
                                    className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-25 cursor-pointer transition-colors"
                                    title={lang === 'sw' ? 'Pandisha juu' : 'Move up'}
                                    aria-label={lang === 'sw' ? 'Pandisha juu' : 'Move up'}
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => moveSubjectInClass(cls, sub.id, 1)}
                                    disabled={idx === classSubjects.length - 1}
                                    className="h-7 w-7 inline-flex items-center justify-center rounded-md text-slate-500 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 disabled:opacity-25 cursor-pointer transition-colors"
                                    title={lang === 'sw' ? 'Shusha chini' : 'Move down'}
                                    aria-label={lang === 'sw' ? 'Shusha chini' : 'Move down'}
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Full-width Add Subject to This Class Button */}
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => focusRegisterForClass(cls)}
                    className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#025C47]/45 bg-[#025C47]/8 hover:bg-[#025C47]/15 text-[#025C47] dark:border-emerald-400/70 dark:bg-emerald-500/15 dark:hover:bg-emerald-500/25 dark:text-white dark:shadow-[0_0_20px_-4px_rgba(16,185,129,0.45)] text-xs font-extrabold uppercase tracking-wider transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-400"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {lang === 'sw'
                        ? 'ONGEZA SOMO KWENYE DARASA HILI'
                        : 'ADD SUBJECT TO THIS CLASS'}
                    </span>
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {/* Bottom Card: Register or Write Custom Subject(s) */}
      {!readOnly && (
        <section
          ref={manualFormRef}
          className="robema-card p-5 sm:p-6 space-y-4 dark:border-teal-400/28"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-[#0C2B23] dark:text-white">
                {lang === 'sw'
                  ? 'ONGEZA AU ANDIKA SOMO JIPYA MWENYEWE'
                  : 'REGISTER OR WRITE CUSTOM SUBJECT(S)'}
              </h2>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-[#9BC4BC]">
                {lang === 'sw'
                  ? 'Chagua darasa/madarasa husika kisha andika somo moja au mengi kwa mkupuo.'
                  : 'Select target class(es) and type one or multiple subjects.'}
              </p>
            </div>

            <div className="inline-flex rounded-xl border border-[#DCE4DF] dark:border-teal-500/25 bg-[#F1F5F2] dark:bg-[#061512] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setEntryMode('single')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                  entryMode === 'single'
                    ? 'bg-white dark:bg-[#0D9488] text-[#0C2B23] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-emerald-200/75'
                }`}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>{lang === 'sw' ? 'Somo Moja' : 'Single'}</span>
              </button>
              <button
                type="button"
                onClick={() => setEntryMode('bulk')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                  entryMode === 'bulk'
                    ? 'bg-white dark:bg-[#0D9488] text-[#0C2B23] dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-emerald-200/75'
                }`}
              >
                <ListPlus className="h-3.5 w-3.5" />
                <span>{lang === 'sw' ? 'Masomo Mengi' : 'Multiple'}</span>
              </button>
            </div>
          </div>

          {/* Kundi Quick Group Chips + Individual Class Chips */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-[#9BC4BC] mr-0.5">
                {lang === 'sw' ? 'Kundi:' : 'Group:'}
              </span>
              {[
                { label: 'Awali', classes: ['Awali'] as SchoolClass[] },
                { label: lang === 'sw' ? 'Darasa I-II' : 'Class I-II', classes: LOWER_PRIMARY_CLASSES },
                { label: lang === 'sw' ? 'Darasa III-VI' : 'Class III-VI', classes: MID_PRIMARY_CLASSES },
                { label: lang === 'sw' ? 'Darasa VII' : 'Class VII', classes: ['VII'] as SchoolClass[] },
                { label: lang === 'sw' ? 'Madarasa Yote' : 'All Classes', classes: [...CLASSES] },
              ].map((grp) => {
                const active = sameClassList(normalizedTargetClasses, sortByClassOrder(grp.classes));
                return (
                  <button
                    key={grp.label}
                    type="button"
                    onClick={() => setTargetClasses(sortByClassOrder(grp.classes))}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                      active
                        ? 'border-[#025C47] bg-[#025C47] text-white dark:border-emerald-300 dark:bg-gradient-to-r dark:from-[#10B981] dark:to-[#14B8A6] dark:text-[#031B16] dark:shadow-[0_0_16px_-2px_rgba(20,184,166,0.55)]'
                        : 'border-slate-300 dark:border-white/15 bg-white dark:bg-[#051210] text-slate-700 dark:text-emerald-100/90 hover:border-teal-400/50'
                    }`}
                  >
                    {grp.label}
                  </button>
                );
              })}

              <div className="flex flex-wrap items-center gap-1 ml-auto">
                {CLASSES.map((cls) => {
                  const selected = normalizedTargetClasses.includes(cls);
                  return (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => toggleTargetClass(cls)}
                      aria-pressed={selected}
                      className={`rounded-md border px-2 py-1 text-[11px] font-mono font-bold transition-all cursor-pointer ${
                        selected
                          ? 'border-[#025C47] bg-[#025C47]/15 text-[#025C47] dark:border-teal-400/70 dark:bg-teal-500/20 dark:text-teal-200'
                          : 'border-slate-200 dark:border-white/10 bg-white dark:bg-[#051210] text-slate-500 dark:text-slate-400 hover:border-teal-400/40'
                      }`}
                    >
                      {cls}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {entryMode === 'single' ? (
            <form onSubmit={handleAddSingle} className="flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90 flex-1 min-w-[220px]">
                <span>{t.subjects.subjectName}</span>
                <input
                  ref={singleInputRef}
                  type="text"
                  autoCapitalize="characters"
                  value={nameInput}
                  onChange={(e) => {
                    const upper = withUppercaseTarget(e);
                    setNameInput(upper);
                    if (!shortManuallyEdited) {
                      setShortInput(upper.trim() ? makeShortName(upper) : '');
                    }
                  }}
                  placeholder={lang === 'sw' ? 'Mfano: DINI YA KIISLAMU / KISWAHILI' : 'e.g. KISWAHILI'}
                  className="h-10 rounded-xl border border-slate-300 dark:border-teal-500/25 bg-white dark:bg-[#051210] px-3.5 text-sm uppercase placeholder:normal-case text-slate-900 dark:text-white focus:border-[#025C47] dark:focus:border-emerald-400 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90 w-40">
                <span>{t.subjects.shortCode}</span>
                <input
                  type="text"
                  autoCapitalize="characters"
                  value={shortInput}
                  onChange={(e) => {
                    setShortManuallyEdited(true);
                    setShortInput(withUppercaseTarget(e));
                  }}
                  placeholder="KISW"
                  maxLength={6}
                  className="h-10 rounded-xl border border-slate-300 dark:border-teal-500/25 bg-white dark:bg-[#051210] px-3.5 text-sm font-mono uppercase placeholder:normal-case text-slate-900 dark:text-white focus:border-[#025C47] dark:focus:border-emerald-400 focus:outline-none"
                />
              </label>

              <button
                type="submit"
                className="h-10 inline-flex items-center gap-2 rounded-xl bg-[#025C47] hover:bg-[#014737] text-white dark:bg-gradient-to-r dark:from-[#10B981] dark:to-[#2DD4BF] dark:text-[#031B16] dark:shadow-[0_6px_20px_-4px_rgba(16,185,129,0.5)] px-5 text-sm font-bold transition-all cursor-pointer whitespace-nowrap"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>{lang === 'sw' ? 'Sajili Somo' : t.subjects.addSubject}</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleAddBulk} className="space-y-3">
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-100/90">
                <span>
                  {lang === 'sw'
                    ? 'Andika masomo yote ya darasa ulilochagua (tenganisha kwa koma au mstari mpya):'
                    : 'Type all subjects for the selected class(es) separated by commas or new lines:'}
                </span>
                <textarea
                  rows={3}
                  autoCapitalize="characters"
                  value={bulkInput}
                  onChange={(e) => setBulkInput(withUppercaseTarget(e))}
                  placeholder={
                    lang === 'sw'
                      ? 'Mfano:\nKISWAHILI, ENGLISH, HISABATI,\nSAYANSI, SANAA NA MICHEZO'
                      : 'e.g. KISWAHILI, ENGLISH, MATHEMATICS, SCIENCE'
                  }
                  className="w-full rounded-xl border border-slate-300 dark:border-teal-500/25 bg-white dark:bg-[#051210] p-3 text-sm uppercase placeholder:normal-case text-slate-900 dark:text-white focus:border-[#025C47] dark:focus:border-emerald-400 focus:outline-none"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-500 dark:text-[#9BC4BC]">
                  {parsedBulkNames.length > 0
                    ? lang === 'sw'
                      ? `Masomo ${parsedBulkNames.length} tayari kusajiliwa kwa ${targetScopeLabel}`
                      : `${parsedBulkNames.length} subjects ready for ${targetScopeLabel}`
                    : lang === 'sw'
                    ? 'Masomo yote yatahifadhiwa kwa HERUFI KUBWA.'
                    : 'All subjects will be saved in UPPERCASE.'}
                </span>

                <button
                  type="submit"
                  className="h-10 inline-flex items-center gap-2 rounded-xl bg-[#025C47] hover:bg-[#014737] text-white dark:bg-gradient-to-r dark:from-[#10B981] dark:to-[#2DD4BF] dark:text-[#031B16] dark:shadow-[0_6px_20px_-4px_rgba(16,185,129,0.5)] px-5 text-sm font-bold transition-all cursor-pointer"
                >
                  <ListPlus className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {lang === 'sw' ? 'Sajili Masomo Yote' : 'Register All Subjects'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        lang={lang}
        title={
          lang === 'sw'
            ? `Futa Somo "${deleteTarget?.subject.name}" Shuleni?`
            : `Delete Subject "${deleteTarget?.subject.name}"?`
        }
        message={
          lang === 'sw'
            ? `Somo hili litaondolewa kwenye ${deleteTarget ? formatClassChip(deleteTarget.fromClass, lang) : 'shule'}.`
            : `This subject will be removed from ${deleteTarget ? formatClassChip(deleteTarget.fromClass, lang) : 'the school'}.`
        }
        confirmLabel={t.common.delete}
        danger={true}
        onConfirm={() => {
          if (deleteTarget) {
            onChangeSubjects(subjects.filter((s) => s.id !== deleteTarget.subject.id));
            onNotify(lang === 'sw' ? 'Somo limefutwa.' : 'Subject deleted.', 'success');
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={confirmCurriculumReset}
        lang={lang}
        title={
          lang === 'sw'
            ? 'Panga Upya Masomo Kufuatana na Mtaala?'
            : 'Reset Subjects to Official Curriculum?'
        }
        message={
          lang === 'sw'
            ? 'Orodha ya masomo itapangwa upya kuwa na masomo rasmi ya Awali, I–II, III–VI, na VII kama yalivyo kwenye mtaala.'
            : 'The subject list will be reset to the official curriculum subjects for Awali, I–II, III–VI, and VII.'
        }
        confirmLabel={lang === 'sw' ? 'Ndiyo, Panga Upya' : 'Yes, Reset'}
        danger={false}
        onConfirm={() => {
          handleLoadFullCurriculum(true);
          setConfirmCurriculumReset(false);
        }}
        onCancel={() => setConfirmCurriculumReset(false)}
      />
    </div>
  );
};
