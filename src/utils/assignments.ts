import { CLASSES, SchoolClass } from '../types/school';
import { Lang } from '../i18n/translations';

export type SubjectAssignmentMap = Partial<Record<SchoolClass, string[]>>;

export interface SubjectScopedUser {
  assignedClasses?: SchoolClass[];
  assignedSubjects?: string[];
  subjectAssignments?: SubjectAssignmentMap;
}

/**
 * Returns the assigned subject IDs for a specific class.
 * Falls back to legacy flat assignedClasses/assignedSubjects when no per-class map is set.
 */
export function getAssignedSubjectsForClass(
  user: SubjectScopedUser | null | undefined,
  cls: SchoolClass
): string[] {
  if (!user) return [];
  const map = user.subjectAssignments;
  if (map && typeof map === 'object' && Object.keys(map).length > 0) {
    const list = map[cls];
    return Array.isArray(list) ? list : [];
  }
  const classes = user.assignedClasses || [];
  if (!classes.includes(cls)) return [];
  return Array.isArray(user.assignedSubjects) ? user.assignedSubjects : [];
}

/**
 * Normalizes a SubjectAssignmentMap into clean per-class unique lists and derived flat arrays.
 */
export function deriveFlatFromAssignments(map: SubjectAssignmentMap): {
  assignedClasses: SchoolClass[];
  assignedSubjects: string[];
  subjectAssignments: SubjectAssignmentMap;
} {
  const cleanMap: SubjectAssignmentMap = {};
  const classList: SchoolClass[] = [];
  const subjectSet = new Set<string>();

  for (const cls of CLASSES) {
    const raw = map[cls];
    if (!Array.isArray(raw)) continue;
    const uniqueIds = Array.from(new Set(raw.filter((id) => typeof id === 'string' && id.trim())));
    if (uniqueIds.length === 0) continue;
    cleanMap[cls] = uniqueIds;
    classList.push(cls);
    for (const id of uniqueIds) subjectSet.add(id);
  }

  return {
    assignedClasses: classList,
    assignedSubjects: Array.from(subjectSet),
    subjectAssignments: cleanMap,
  };
}

/**
 * Builds an editable SubjectAssignmentMap from an existing staff user record,
 * pre-filling legacy flat assignments onto each assigned class.
 */
export function buildInitialSubjectAssignments(
  user: SubjectScopedUser | null | undefined,
  fallbackClass: SchoolClass = 'VII'
): SubjectAssignmentMap {
  const next: SubjectAssignmentMap = {};
  if (!user) {
    next[fallbackClass] = [];
    return next;
  }
  const map = user.subjectAssignments;
  if (map && typeof map === 'object' && Object.keys(map).length > 0) {
    for (const cls of CLASSES) {
      if (Array.isArray(map[cls])) {
        next[cls] = Array.from(new Set(map[cls]!.filter(Boolean)));
      }
    }
    if (Object.keys(next).length > 0) return next;
  }
  const classes = Array.isArray(user.assignedClasses) && user.assignedClasses.length > 0
    ? user.assignedClasses
    : [fallbackClass];
  const subjects = Array.isArray(user.assignedSubjects)
    ? Array.from(new Set(user.assignedSubjects.filter(Boolean)))
    : [];
  for (const cls of classes) {
    next[cls] = [...subjects];
  }
  return next;
}

/**
 * Groups classes with identical assigned subject sets for clean, readable display,
 * e.g. "Darasa la VII: HISABATI, KISWAHILI" or "Darasa la VI, VII: HISABATI".
 */
export function getSubjectAssignmentBadges(
  user: SubjectScopedUser | null | undefined,
  subjNameMap: Map<string, string>,
  lang: Lang
): Array<{ classesText: string; subjectsText: string }> {
  if (!user) return [];
  const groups = new Map<string, { classes: SchoolClass[]; subjectIds: string[] }>();

  for (const cls of CLASSES) {
    const ids = getAssignedSubjectsForClass(user, cls);
    if (ids.length === 0) continue;
    const sortedKey = [...ids].sort().join('|');
    const existing = groups.get(sortedKey);
    if (existing) {
      existing.classes.push(cls);
    } else {
      groups.set(sortedKey, { classes: [cls], subjectIds: ids });
    }
  }

  return Array.from(groups.values()).map(({ classes, subjectIds }) => {
    const prefix = lang === 'sw' ? 'Darasa la' : 'Class';
    const classesText = `${prefix} ${classes.join(', ')}`;
    const subjectsText = subjectIds
      .map((id) => subjNameMap.get(id) || id)
      .join(', ');
    return { classesText, subjectsText };
  });
}

/**
 * Formats a compact one-line summary for a subject teacher role label,
 * e.g. "Darasa la VII: HISABATI, KISWAHILI".
 */
export function formatSubjectAssignmentSummary(
  user: SubjectScopedUser | null | undefined,
  subjNameMap: Map<string, string>,
  lang: Lang
): string {
  const badges = getSubjectAssignmentBadges(user, subjNameMap, lang);
  if (badges.length === 0) {
    const fallbackClasses = user?.assignedClasses || [];
    const fallbackSubjects = (user?.assignedSubjects || [])
      .map((id) => subjNameMap.get(id) || id)
      .filter(Boolean);
    if (fallbackClasses.length > 0 && fallbackSubjects.length > 0) {
      const prefix = lang === 'sw' ? 'Darasa la' : 'Class';
      return `${prefix} ${fallbackClasses.join(', ')}: ${fallbackSubjects.join(', ')}`;
    }
    if (fallbackSubjects.length > 0) return fallbackSubjects.join(', ');
    return '';
  }
  return badges.map((b) => `${b.classesText}: ${b.subjectsText}`).join(' · ');
}

/**
 * Merges subject-taught classes and homeroom (class teacher) classes in canonical class order.
 */
export function mergeAssignedWithHomeroom(
  subjectClasses: SchoolClass[],
  homeroomClasses?: SchoolClass[]
): SchoolClass[] {
  const set = new Set<SchoolClass>([...subjectClasses, ...(homeroomClasses || [])]);
  return CLASSES.filter((cls) => set.has(cls));
}

/**
 * Returns true only when the user is a subject_teacher acting on a class
 * where they are NOT also assigned as Class Teacher (homeroom).
 */
export function isSubjectScopedForClass(
  userRole: string | undefined,
  homeroomClasses: SchoolClass[] | undefined,
  cls: SchoolClass
): boolean {
  if (userRole !== 'subject_teacher') return false;
  if (Array.isArray(homeroomClasses) && homeroomClasses.includes(cls)) return false;
  return true;
}

/**
 * Returns true if the teacher can open Student Reports (all non-subject-teachers,
 * plus subject teachers who also hold at least one homeroom class).
 */
export function canTeacherOpenReports(
  user: { role: string; homeroomClasses?: SchoolClass[] } | null | undefined
): boolean {
  if (!user) return false;
  if (user.role !== 'subject_teacher') return true;
  return Array.isArray(user.homeroomClasses) && user.homeroomClasses.length > 0;
}

