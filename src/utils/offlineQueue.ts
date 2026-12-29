import type { SchoolState } from '../types/school';

const CACHE_PREFIX = 'robema_offline_state_v1:';
const QUEUE_PREFIX = 'robema_offline_queue_v1:';

export interface OfflineDeltaQueue {
  schoolId: string;
  userId: string;
  updatedAt: string;
  /** marks[examKey][studentId][subjectId] = score number, or null to delete */
  marks: Record<string, Record<string, Record<string, number | null>>>;
  /** remarks[examKey][studentId][field] = string value */
  remarks: Record<string, Record<string, Record<string, string>>>;
}

function getCacheKey(schoolId: string, userId: string): string {
  return `${CACHE_PREFIX}${schoolId}:${userId}`;
}

function getQueueKey(schoolId: string, userId: string): string {
  return `${QUEUE_PREFIX}${schoolId}:${userId}`;
}

export function loadCachedSchoolState(schoolId: string, userId: string): SchoolState | null {
  try {
    const raw = localStorage.getItem(getCacheKey(schoolId, userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SchoolState;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function saveCachedSchoolState(schoolId: string, userId: string, state: SchoolState): void {
  try {
    // Strip heavy base64 images when saving fallback cache to stay well under localStorage quota
    const compact: SchoolState = {
      ...state,
      set: {
        ...state.set,
        headSignature: undefined,
        schoolStamp: undefined,
        teacherSignatures: {},
      },
    };
    localStorage.setItem(getCacheKey(schoolId, userId), JSON.stringify(compact));
  } catch {
    // Ignore quota errors on very large schools
  }
}

export function loadOfflineQueue(schoolId: string, userId: string): OfflineDeltaQueue {
  try {
    const raw = localStorage.getItem(getQueueKey(schoolId, userId));
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OfflineDeltaQueue>;
      if (parsed && typeof parsed === 'object') {
        return {
          schoolId,
          userId,
          updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
          marks: parsed.marks && typeof parsed.marks === 'object' ? parsed.marks : {},
          remarks: parsed.remarks && typeof parsed.remarks === 'object' ? parsed.remarks : {},
        };
      }
    }
  } catch {
    // ignore malformed queue
  }
  return {
    schoolId,
    userId,
    updatedAt: '',
    marks: {},
    remarks: {},
  };
}

export function saveOfflineQueue(queue: OfflineDeltaQueue): void {
  try {
    const count = countPendingDeltas(queue);
    if (count === 0) {
      localStorage.removeItem(getQueueKey(queue.schoolId, queue.userId));
      return;
    }
    localStorage.setItem(getQueueKey(queue.schoolId, queue.userId), JSON.stringify(queue));
  } catch {
    // Ignore storage errors
  }
}

export function clearOfflineQueue(schoolId: string, userId: string): void {
  try {
    localStorage.removeItem(getQueueKey(schoolId, userId));
  } catch {
    // ignore
  }
}

export function countPendingDeltas(queue: OfflineDeltaQueue | null | undefined): number {
  if (!queue) return 0;
  let total = 0;
  for (const eObj of Object.values(queue.marks || {})) {
    for (const sObj of Object.values(eObj || {})) {
      total += Object.keys(sObj || {}).length;
    }
  }
  for (const eObj of Object.values(queue.remarks || {})) {
    for (const sObj of Object.values(eObj || {})) {
      total += Object.keys(sObj || {}).length;
    }
  }
  return total;
}

export function mergeStateDeltasIntoQueue(
  schoolId: string,
  userId: string,
  baseState: SchoolState,
  nextState: SchoolState
): OfflineDeltaQueue {
  const queue = loadOfflineQueue(schoolId, userId);
  let touched = false;

  // Marks diff
  const prevMarks = (baseState.marks || {}) as Record<string, Record<string, Record<string, number>>>;
  const nextMarks = (nextState.marks || {}) as Record<string, Record<string, Record<string, number>>>;
  const examKeys = new Set([...Object.keys(prevMarks), ...Object.keys(nextMarks)]);
  for (const eKey of examKeys) {
    const pExam = prevMarks[eKey] || {};
    const nExam = nextMarks[eKey] || {};
    const stuIds = new Set([...Object.keys(pExam), ...Object.keys(nExam)]);
    for (const sid of stuIds) {
      const pStu = pExam[sid] || {};
      const nStu = nExam[sid] || {};
      const subIds = new Set([...Object.keys(pStu), ...Object.keys(nStu)]);
      for (const subId of subIds) {
        const oldVal = pStu[subId];
        const newVal = nStu[subId];
        const hadOld = typeof oldVal === 'number' && Number.isFinite(oldVal);
        const hasNew = typeof newVal === 'number' && Number.isFinite(newVal);
        if (hadOld === hasNew && (!hadOld || oldVal === newVal)) continue;
        if (!queue.marks[eKey]) queue.marks[eKey] = {};
        if (!queue.marks[eKey][sid]) queue.marks[eKey][sid] = {};
        queue.marks[eKey][sid][subId] = hasNew ? newVal : null;
        touched = true;
      }
    }
  }

  // Remarks diff
  const prevRemarks = (baseState.remarks || {}) as Record<string, Record<string, Record<string, string>>>;
  const nextRemarks = (nextState.remarks || {}) as Record<string, Record<string, Record<string, string>>>;
  const remKeys = new Set([...Object.keys(prevRemarks), ...Object.keys(nextRemarks)]);
  for (const rKey of remKeys) {
    const pRem = prevRemarks[rKey] || {};
    const nRem = nextRemarks[rKey] || {};
    const stuIds = new Set([...Object.keys(pRem), ...Object.keys(nRem)]);
    for (const sid of stuIds) {
      const pObj = pRem[sid] || {};
      const nObj = nRem[sid] || {};
      const fields = new Set([...Object.keys(pObj), ...Object.keys(nObj)]);
      for (const field of fields) {
        const oldText = pObj[field] || '';
        const newText = nObj[field] || '';
        if (oldText === newText) continue;
        if (!queue.remarks[rKey]) queue.remarks[rKey] = {};
        if (!queue.remarks[rKey][sid]) queue.remarks[rKey][sid] = {};
        queue.remarks[rKey][sid][field] = newText;
        touched = true;
      }
    }
  }

  if (touched) {
    queue.updatedAt = new Date().toISOString();
    saveOfflineQueue(queue);
  }
  return queue;
}

export function applyDeltasToState(baseState: SchoolState, queue: OfflineDeltaQueue): SchoolState {
  const nextMarks: Record<string, Record<string, Record<string, number>>> = {
    ...((baseState.marks || {}) as Record<string, Record<string, Record<string, number>>>),
  };
  for (const [eKey, eObj] of Object.entries(queue.marks || {})) {
    const examCopy: Record<string, Record<string, number>> = { ...(nextMarks[eKey] || {}) };
    for (const [sid, sObj] of Object.entries(eObj || {})) {
      const stuCopy: Record<string, number> = { ...(examCopy[sid] || {}) };
      for (const [subId, val] of Object.entries(sObj || {})) {
        if (val === null) {
          delete stuCopy[subId];
        } else if (typeof val === 'number' && Number.isFinite(val)) {
          stuCopy[subId] = val;
        }
      }
      if (Object.keys(stuCopy).length > 0) {
        examCopy[sid] = stuCopy;
      } else {
        delete examCopy[sid];
      }
    }
    if (Object.keys(examCopy).length > 0) {
      nextMarks[eKey] = examCopy;
    } else {
      delete nextMarks[eKey];
    }
  }

  const nextRemarks: Record<string, Record<string, Record<string, string>>> = {
    ...((baseState.remarks || {}) as Record<string, Record<string, Record<string, string>>>),
  };
  for (const [eKey, eObj] of Object.entries(queue.remarks || {})) {
    const examCopy: Record<string, Record<string, string>> = { ...(nextRemarks[eKey] || {}) };
    for (const [sid, sObj] of Object.entries(eObj || {})) {
      const stuCopy: Record<string, string> = { ...(examCopy[sid] || {}) };
      for (const [field, val] of Object.entries(sObj || {})) {
        stuCopy[field] = val;
      }
      examCopy[sid] = stuCopy;
    }
    nextRemarks[eKey] = examCopy;
  }

  return {
    ...baseState,
    marks: nextMarks as unknown as SchoolState['marks'],
    remarks: nextRemarks as unknown as SchoolState['remarks'],
    lastSaved: new Date().toISOString(),
  };
}
