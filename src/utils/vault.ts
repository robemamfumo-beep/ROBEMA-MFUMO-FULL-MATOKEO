export interface AdminAuthSnapshot {
  username: string;
  salt: string;
  passwordHash: string;
  updatedAt: string;
  overrodeEnv?: boolean;
  envFingerprint?: string;
}

export interface AdminVaultSnapshot {
  version: number;
  exportedAt: string;
  adminAuth?: AdminAuthSnapshot;
  branding?: {
    systemName?: string;
    systemLogo?: string;
    sidebarLinksEnabled?: boolean;
    supportPhone?: string;
    supportWhatsApp?: string;
    supportEmail?: string;
    supportNote?: string;
    logoHash?: string;
    updatedAt?: string;
  };
  schools: {
    id: string;
    school_id?: string;
    name: string;
    council: string;
    region: string;
    ward?: string;
    regNo: string;
    headPhone?: string;
    active: boolean;
    createdAt: string;
    updatedAt: string;
  }[];
  users: Record<string, unknown>[];
  schoolStates: Record<string, unknown>;
  globalSettings?: Record<string, unknown>;
  deletedSchoolIds?: string[];
  deletedUserIds?: string[];
}

const DB_NAME = 'robema_mfumo_vault_db';
const STORE_NAME = 'vault';
const VAULT_KEY = 'super_admin_vault_v1';

let memoryDeletedSchoolIds: string[] = [];
let memoryDeletedUserIds: string[] = [];
let memoryTrashedSchoolIds: string[] = [];

function openVaultDB(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function hydrateTombstonesFromCloud(
  deletedSchools: string[] = [],
  deletedUsers: string[] = []
): void {
  const sSet = new Set([
    ...memoryDeletedSchoolIds,
    ...deletedSchools.filter((x) => typeof x === 'string' && x.trim().length > 0),
  ]);
  const uSet = new Set([
    ...memoryDeletedUserIds,
    ...deletedUsers.filter((x) => typeof x === 'string' && x.trim().length > 0),
  ]);
  memoryDeletedSchoolIds = Array.from(sSet).slice(-200);
  memoryDeletedUserIds = Array.from(uSet).slice(-500);
}

export function getDeletedSchoolIds(): string[] {
  return [...memoryDeletedSchoolIds];
}

export function markSchoolDeletedInVault(schoolId: string): void {
  if (!schoolId) return;
  const existing = new Set(memoryDeletedSchoolIds);
  existing.add(schoolId);
  memoryDeletedSchoolIds = Array.from(existing).slice(-200);
  memoryTrashedSchoolIds = memoryTrashedSchoolIds.filter((id) => id !== schoolId);
}

export function unmarkSchoolDeletedInVault(schoolId: string): void {
  if (!schoolId) return;
  memoryDeletedSchoolIds = memoryDeletedSchoolIds.filter((id) => id !== schoolId);
}

export function getTrashedSchoolIds(): string[] {
  return [...memoryTrashedSchoolIds];
}

export function markSchoolTrashedInVault(schoolId: string): void {
  if (!schoolId) return;
  const existing = new Set(memoryTrashedSchoolIds);
  existing.add(schoolId);
  memoryTrashedSchoolIds = Array.from(existing).slice(-200);
}

export function unmarkSchoolTrashedInVault(schoolId: string): void {
  if (!schoolId) return;
  memoryTrashedSchoolIds = memoryTrashedSchoolIds.filter((id) => id !== schoolId);
}

export function getDeletedUserIds(): string[] {
  return [...memoryDeletedUserIds];
}

export function markUserDeletedInVault(userId: string): void {
  if (!userId) return;
  const existing = new Set(memoryDeletedUserIds);
  existing.add(userId);
  memoryDeletedUserIds = Array.from(existing).slice(-500);
}

export async function saveVaultSnapshot(snapshot: AdminVaultSnapshot): Promise<void> {
  const permanentDeleted = new Set(getDeletedSchoolIds());
  const cleanStates: Record<string, unknown> = {};
  for (const [sid, st] of Object.entries(snapshot.schoolStates || {})) {
    if (!permanentDeleted.has(sid)) {
      cleanStates[sid] = st;
    }
  }
  const clean: AdminVaultSnapshot = {
    ...snapshot,
    schools: (snapshot.schools || []).filter((s) => !permanentDeleted.has(s.id)),
    users: (snapshot.users || []).filter((u) => {
      const sid = typeof u.schoolId === 'string' ? u.schoolId : '';
      return !permanentDeleted.has(sid);
    }),
    schoolStates: cleanStates,
    deletedSchoolIds: getDeletedSchoolIds(),
    deletedUserIds: getDeletedUserIds(),
  };

  const db = await openVaultDB();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(clean, VAULT_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadVaultSnapshot(): Promise<AdminVaultSnapshot | null> {
  const filterSnapshot = (snap: AdminVaultSnapshot): AdminVaultSnapshot => {
    hydrateTombstonesFromCloud(snap.deletedSchoolIds || [], snap.deletedUserIds || []);
    const mergedDeletedSchools = new Set(memoryDeletedSchoolIds);
    const mergedDeletedUsers = new Set(memoryDeletedUserIds);
    const filteredStates: Record<string, unknown> = {};
    for (const [sid, st] of Object.entries(snap.schoolStates || {})) {
      if (!mergedDeletedSchools.has(sid)) {
        filteredStates[sid] = st;
      }
    }
    return {
      ...snap,
      schools: snap.schools.filter((s) => !mergedDeletedSchools.has(s.id)),
      users: (snap.users || []).filter((u) => {
        const uid = typeof u.id === 'string' ? u.id : '';
        const sid = typeof u.schoolId === 'string' ? u.schoolId : '';
        return !mergedDeletedUsers.has(uid) && !mergedDeletedSchools.has(sid);
      }),
      schoolStates: filteredStates,
      deletedSchoolIds: Array.from(mergedDeletedSchools),
      deletedUserIds: Array.from(mergedDeletedUsers),
    };
  };

  const db = await openVaultDB();
  if (db) {
    const fromIdb = await new Promise<AdminVaultSnapshot | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(VAULT_KEY);
        req.onsuccess = () => {
          db.close();
          resolve((req.result as AdminVaultSnapshot | undefined) || null);
        };
        req.onerror = () => {
          db.close();
          resolve(null);
        };
      } catch {
        db.close();
        resolve(null);
      }
    });
    if (fromIdb && Array.isArray(fromIdb.schools)) {
      return filterSnapshot(fromIdb);
    }
  }

  return null;
}

export async function purgeSchoolFromVault(schoolId: string): Promise<void> {
  if (!schoolId) return;
  markSchoolDeletedInVault(schoolId);
  const existing = await loadVaultSnapshot();
  if (!existing) return;
  const nextStates = { ...(existing.schoolStates || {}) };
  delete nextStates[schoolId];
  await saveVaultSnapshot({
    ...existing,
    schools: existing.schools.filter((s) => s.id !== schoolId),
    users: existing.users.filter((u) => u.schoolId !== schoolId),
    schoolStates: nextStates,
  });
}
