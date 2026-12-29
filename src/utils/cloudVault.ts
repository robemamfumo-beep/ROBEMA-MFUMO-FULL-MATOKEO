import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type QuerySnapshot,
  type DocumentData,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isTransientFirestoreOfflineError,
  OperationType,
} from '../firebase';
import { SchoolState, SchoolSummary, SidebarCustomLink } from '../types/school';
import {
  AdminAuthSnapshot,
  AdminVaultSnapshot,
  getDeletedSchoolIds,
  getDeletedUserIds,
  getTrashedSchoolIds,
  hydrateTombstonesFromCloud,
} from './vault';
import { findOutOfRangeMark } from './grading';

const MAX_LOGO_CHARS = 450000;
const SCHOOLS_QUERY_LIMIT = 100;
const STAFF_QUERY_LIMIT = 200;
const PRIMARY_SYSTEM_OWNER_EMAIL = 'gmkolokoti2016@gmail.com';

const knownFirestoreSchoolIds = new Set<string>();
const knownFirestoreStateIds = new Set<string>();

export function computeSchoolStateSyncSignature(rawState: unknown): string {
  if (!rawState || typeof rawState !== 'object') return '';
  const st = rawState as Record<string, unknown>;
  try {
    return JSON.stringify({
      set: st.set || {},
      subj: Array.isArray(st.subj) ? st.subj : [],
      stu: Array.isArray(st.stu) ? st.stu : [],
      marks: st.marks || {},
      remarks: st.remarks || {},
      examStatuses: st.examStatuses || {},
      nid: typeof st.nid === 'number' ? st.nid : 1,
    });
  } catch {
    return String((rawState as { lastSaved?: unknown }).lastSaved || '');
  }
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function toIsoString(val: unknown, fallback?: string): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) {
    return val;
  }
  return fallback || new Date().toISOString();
}

function clipString(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function parseAdminCredentialDoc(
  data: DocumentData | undefined
): AdminAuthSnapshot | undefined {
  if (!data || typeof data !== 'object') return undefined;
  const username = typeof data.username === 'string' ? data.username.trim().toLowerCase() : '';
  const salt = typeof data.salt === 'string' ? data.salt.trim() : '';
  const passwordHash = typeof data.passwordHash === 'string' ? data.passwordHash.trim() : '';
  if (
    username.length < 3 ||
    !/^[a-fA-F0-9]{16,128}$/.test(salt) ||
    !/^[a-fA-F0-9]{32,256}$/.test(passwordHash)
  ) {
    return undefined;
  }
  return {
    username,
    salt,
    passwordHash,
    updatedAt: toIsoString(data.clientUpdatedAt || data.updatedAt),
  };
}

function sanitizeCloudSystemName(raw: unknown): string {
  if (typeof raw !== 'string') return 'ROBEMA MFUMO';
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 40);
  return cleaned || 'ROBEMA MFUMO';
}

function buildSnapshotFromDocs(
  schoolDocs: QuerySnapshot<DocumentData>,
  staffDocs: QuerySnapshot<DocumentData>,
  statesDocs: QuerySnapshot<DocumentData>,
  brandingLogo: string,
  brandingUpdatedAt?: string,
  adminAuth?: AdminAuthSnapshot,
  brandingExists = false,
  brandingName = 'ROBEMA MFUMO',
  brandingSidebarLinksEnabled = true,
  brandingSupport?: {
    supportPhone?: string;
    supportWhatsApp?: string;
    supportEmail?: string;
    supportNote?: string;
  }
): AdminVaultSnapshot | null {
  const deletedIds = new Set([...getDeletedSchoolIds(), ...getTrashedSchoolIds()]);
  const deletedUserIds = new Set(getDeletedUserIds());

  const schools: AdminVaultSnapshot['schools'] = [];
  const activeSchoolIds = new Set<string>();

  schoolDocs.forEach((docSnap) => {
    const d = docSnap.data();
    const id = typeof d.id === 'string' ? d.id : docSnap.id;
    if (deletedIds.has(id)) return;
    activeSchoolIds.add(id);
    schools.push({
      id,
      school_id: typeof d.school_id === 'string' && d.school_id ? d.school_id : id,
      name: String(d.name || ''),
      council: String(d.council || ''),
      region: String(d.region || ''),
      ward: typeof d.ward === 'string' ? d.ward : '',
      regNo: String(d.regNo || ''),
      headPhone: typeof d.headPhone === 'string' ? d.headPhone : '',
      active: typeof d.active === 'boolean' ? d.active : true,
      createdAt: toIsoString(d.clientCreatedAt || d.createdAt),
      updatedAt: toIsoString(d.clientUpdatedAt || d.updatedAt),
    });
  });

  const users: Record<string, unknown>[] = [];
  staffDocs.forEach((docSnap) => {
    const d = docSnap.data();
    const id = typeof d.id === 'string' ? d.id : docSnap.id;
    const schoolId = typeof d.schoolId === 'string' ? d.schoolId : '';
    if (!activeSchoolIds.has(schoolId) || deletedUserIds.has(id)) return;
    users.push({
      id,
      schoolId,
      school_id: typeof d.school_id === 'string' && d.school_id ? d.school_id : schoolId,
      username: String(d.username || ''),
      fullName: String(d.fullName || ''),
      phone: typeof d.phone === 'string' ? d.phone : '',
      role: String(d.role || 'class_teacher'),
      assignedClasses: Array.isArray(d.assignedClasses) ? d.assignedClasses : [],
      assignedSubjects: Array.isArray(d.assignedSubjects) ? d.assignedSubjects : [],
      ...(d.subjectAssignments && typeof d.subjectAssignments === 'object' && !Array.isArray(d.subjectAssignments)
        ? { subjectAssignments: d.subjectAssignments as Record<string, string[]> }
        : {}),
      ...(Array.isArray(d.homeroomClasses) ? { homeroomClasses: d.homeroomClasses } : {}),
      canEnterMarks: Boolean(d.canEnterMarks),
      mustChangePassword: Boolean(d.mustChangePassword),
      active: typeof d.active === 'boolean' ? d.active : true,
      salt: String(d.salt || ''),
      passwordHash: String(d.passwordHash || ''),
      createdAt: toIsoString(d.clientCreatedAt || d.createdAt),
      updatedAt: toIsoString(d.clientUpdatedAt || d.updatedAt),
    });
  });

  const schoolStates: Record<string, unknown> = {};
  statesDocs.forEach((docSnap) => {
    const d = docSnap.data();
    const schoolId = typeof d.schoolId === 'string' ? d.schoolId : docSnap.id;
    if (!activeSchoolIds.has(schoolId)) return;
    schoolStates[schoolId] = {
      version: typeof d.version === 'number' ? d.version : 2,
      school_id: typeof d.school_id === 'string' && d.school_id ? d.school_id : schoolId,
      set: d.set && typeof d.set === 'object' ? d.set : {},
      subj: Array.isArray(d.subj) ? d.subj : [],
      stu: Array.isArray(d.stu) ? d.stu : [],
      marks: d.marks && typeof d.marks === 'object' ? d.marks : {},
      remarks: d.remarks && typeof d.remarks === 'object' ? d.remarks : {},
      examStatuses:
        d.examStatuses && typeof d.examStatuses === 'object' ? d.examStatuses : {},
      ui: d.ui && typeof d.ui === 'object' ? d.ui : {},
      nid: typeof d.nid === 'number' ? d.nid : 1,
      lastSaved: typeof d.lastSaved === 'string' ? d.lastSaved : toIsoString(d.updatedAt),
    };
  });

  if (schools.length === 0 && users.length === 0 && !brandingExists && !brandingLogo && !adminAuth) {
    return null;
  }

  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...(adminAuth ? { adminAuth } : {}),
    branding:
      brandingExists || brandingLogo
        ? {
            systemName: sanitizeCloudSystemName(brandingName),
            systemLogo: brandingLogo,
            sidebarLinksEnabled: brandingSidebarLinksEnabled,
            supportPhone: clipString(brandingSupport?.supportPhone, 32),
            supportWhatsApp: clipString(brandingSupport?.supportWhatsApp, 32),
            supportEmail: clipString(brandingSupport?.supportEmail, 160).toLowerCase(),
            supportNote: clipString(brandingSupport?.supportNote, 200),
            updatedAt: brandingUpdatedAt,
          }
        : undefined,
    schools,
    users,
    schoolStates,
  };
}

export async function loadSnapshotFromFirestore(): Promise<AdminVaultSnapshot | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  const ownerUid = user.uid;

  let schoolSnap;
  try {
    const q = query(
      collection(db, 'schools'),
      where('ownerUid', '==', ownerUid),
      limit(SCHOOLS_QUERY_LIMIT)
    );
    schoolSnap = await getDocs(q);
    schoolSnap.docs.forEach((d) => knownFirestoreSchoolIds.add(d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'schools');
  }

  let staffSnap;
  try {
    const q = query(
      collection(db, 'schoolStaff'),
      where('ownerUid', '==', ownerUid),
      limit(STAFF_QUERY_LIMIT)
    );
    staffSnap = await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'schoolStaff');
  }

  let statesSnap;
  try {
    const q = query(
      collection(db, 'schoolStates'),
      where('ownerUid', '==', ownerUid),
      limit(SCHOOLS_QUERY_LIMIT)
    );
    statesSnap = await getDocs(q);
    statesSnap.docs.forEach((d) => knownFirestoreStateIds.add(d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'schoolStates');
  }

  let brandingName = 'ROBEMA MFUMO';
  let brandingLogo = '';
  let brandingSidebarLinksEnabled = true;
  let brandingSupportPhone = '';
  let brandingSupportWhatsApp = '';
  let brandingSupportEmail = '';
  let brandingSupportNote = '';
  let brandingUpdatedAt: string | undefined;
  let brandingExists = false;
  try {
    const bRef = doc(db, 'systemMeta', `branding_${ownerUid}`);
    const bDoc = await getDoc(bRef);
    if (bDoc.exists()) {
      brandingExists = true;
      const bData = bDoc.data();
      if (typeof bData.systemName === 'string') {
        brandingName = sanitizeCloudSystemName(bData.systemName);
      }
      if (typeof bData.systemLogo === 'string') {
        brandingLogo = bData.systemLogo;
      }
      if (typeof bData.sidebarLinksEnabled === 'boolean') {
        brandingSidebarLinksEnabled = bData.sidebarLinksEnabled;
      }
      brandingSupportPhone = clipString(bData.supportPhone, 32);
      brandingSupportWhatsApp = clipString(bData.supportWhatsApp, 32);
      brandingSupportEmail = clipString(bData.supportEmail, 160).toLowerCase();
      brandingSupportNote = clipString(bData.supportNote, 200);
      brandingUpdatedAt = toIsoString(bData.updatedAt);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `systemMeta/branding_${ownerUid}`);
  }

  let adminAuth: AdminAuthSnapshot | undefined;
  try {
    const aRef = doc(db, 'adminCredentials', ownerUid);
    const aDoc = await getDoc(aRef);
    if (aDoc.exists()) {
      adminAuth = parseAdminCredentialDoc(aDoc.data());
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `adminCredentials/${ownerUid}`);
  }

  return buildSnapshotFromDocs(
    schoolSnap,
    staffSnap,
    statesSnap,
    brandingLogo,
    brandingUpdatedAt,
    adminAuth,
    brandingExists,
    brandingName,
    brandingSidebarLinksEnabled,
    {
      supportPhone: brandingSupportPhone,
      supportWhatsApp: brandingSupportWhatsApp,
      supportEmail: brandingSupportEmail,
      supportNote: brandingSupportNote,
    }
  );
}

export async function syncSnapshotToFirestore(snapshot: AdminVaultSnapshot): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const ownerUid = user.uid;
  const deletedSchoolIds = new Set([...getDeletedSchoolIds(), ...getTrashedSchoolIds()]);
  const deletedUserIds = new Set(getDeletedUserIds());

  // 1. Read existing docs owned by this user so updates preserve createdAt & detect deletions
  let existingSchoolsSnap;
  try {
    existingSchoolsSnap = await getDocs(
      query(
        collection(db, 'schools'),
        where('ownerUid', '==', ownerUid),
        limit(SCHOOLS_QUERY_LIMIT)
      )
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'schools');
  }
  const existingSchoolIds = new Set(existingSchoolsSnap.docs.map((d) => d.id));

  let existingStaffSnap;
  try {
    existingStaffSnap = await getDocs(
      query(
        collection(db, 'schoolStaff'),
        where('ownerUid', '==', ownerUid),
        limit(STAFF_QUERY_LIMIT)
      )
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'schoolStaff');
  }
  const existingStaffIds = new Set(existingStaffSnap.docs.map((d) => d.id));
  const existingStaffSchoolMap = new Map<string, string>(
    existingStaffSnap.docs.map((d) => [d.id, String(d.data()?.schoolId || '')])
  );

  let existingStatesSnap;
  try {
    existingStatesSnap = await getDocs(
      query(
        collection(db, 'schoolStates'),
        where('ownerUid', '==', ownerUid),
        limit(SCHOOLS_QUERY_LIMIT)
      )
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'schoolStates');
  }
  const existingStateIds = new Set(existingStatesSnap.docs.map((d) => d.id));

  // 2. Sync Branding (supports systemName, custom logos, explicit reset '', sidebarLinksEnabled & support contacts)
  const metaId = `branding_${ownerUid}`;
  const rawLogo = snapshot.branding?.systemLogo;
  const rawName = snapshot.branding?.systemName;
  const rawLinksEnabled = snapshot.branding?.sidebarLinksEnabled;
  const rawSupportPhone = snapshot.branding?.supportPhone;
  const rawSupportWhatsApp = snapshot.branding?.supportWhatsApp;
  const rawSupportEmail = snapshot.branding?.supportEmail;
  const rawSupportNote = snapshot.branding?.supportNote;
  const hasLogoUpdate = typeof rawLogo === 'string' && rawLogo.length <= MAX_LOGO_CHARS;
  const hasNameUpdate = typeof rawName === 'string';
  const hasLinksToggleUpdate = typeof rawLinksEnabled === 'boolean';
  const hasSupportPhoneUpdate = typeof rawSupportPhone === 'string';
  const hasSupportWhatsAppUpdate = typeof rawSupportWhatsApp === 'string';
  const hasSupportEmailUpdate = typeof rawSupportEmail === 'string';
  const hasSupportNoteUpdate = typeof rawSupportNote === 'string';
  if (
    hasLogoUpdate ||
    hasNameUpdate ||
    hasLinksToggleUpdate ||
    hasSupportPhoneUpdate ||
    hasSupportWhatsAppUpdate ||
    hasSupportEmailUpdate ||
    hasSupportNoteUpdate
  ) {
    const metaRef = doc(db, 'systemMeta', metaId);
    const cleanName = hasNameUpdate ? sanitizeCloudSystemName(rawName) : undefined;
    const cleanSupportPhone = hasSupportPhoneUpdate ? clipString(rawSupportPhone, 32) : undefined;
    const cleanSupportWhatsApp = hasSupportWhatsAppUpdate
      ? clipString(rawSupportWhatsApp, 32)
      : undefined;
    const cleanSupportEmail = hasSupportEmailUpdate
      ? clipString(rawSupportEmail, 160).toLowerCase()
      : undefined;
    const cleanSupportNote = hasSupportNoteUpdate ? clipString(rawSupportNote, 200) : undefined;
    try {
      const existingMeta = await getDoc(metaRef);
      if (existingMeta.exists()) {
        const existingData = existingMeta.data();
        const nextLogo = hasLogoUpdate ? rawLogo : String(existingData?.systemLogo || '');
        const nextName =
          cleanName ?? sanitizeCloudSystemName(existingData?.systemName);
        const existingLinksEnabled =
          typeof existingData?.sidebarLinksEnabled === 'boolean'
            ? existingData.sidebarLinksEnabled
            : true;
        const nextLinksEnabled = hasLinksToggleUpdate
          ? rawLinksEnabled
          : existingLinksEnabled;
        const nextSupportPhone =
          cleanSupportPhone ?? clipString(existingData?.supportPhone, 32);
        const nextSupportWhatsApp =
          cleanSupportWhatsApp ?? clipString(existingData?.supportWhatsApp, 32);
        const nextSupportEmail =
          cleanSupportEmail ?? clipString(existingData?.supportEmail, 160).toLowerCase();
        const nextSupportNote =
          cleanSupportNote ?? clipString(existingData?.supportNote, 200);
        const unchanged =
          (existingData?.systemLogo || '') === nextLogo &&
          sanitizeCloudSystemName(existingData?.systemName) === nextName &&
          existingData?.sidebarLinksEnabled === nextLinksEnabled &&
          clipString(existingData?.supportPhone, 32) === nextSupportPhone &&
          clipString(existingData?.supportWhatsApp, 32) === nextSupportWhatsApp &&
          clipString(existingData?.supportEmail, 160).toLowerCase() === nextSupportEmail &&
          clipString(existingData?.supportNote, 200) === nextSupportNote;
        if (!unchanged) {
          await updateDoc(metaRef, {
            systemName: nextName,
            systemLogo: nextLogo,
            sidebarLinksEnabled: nextLinksEnabled,
            supportPhone: nextSupportPhone,
            supportWhatsApp: nextSupportWhatsApp,
            supportEmail: nextSupportEmail,
            supportNote: nextSupportNote,
            updatedAt: serverTimestamp(),
          });
        }
      } else if (
        (hasLogoUpdate && rawLogo.length > 0) ||
        (cleanName && cleanName !== 'ROBEMA MFUMO') ||
        (hasLinksToggleUpdate && rawLinksEnabled === false) ||
        Boolean(cleanSupportPhone) ||
        Boolean(cleanSupportWhatsApp) ||
        Boolean(cleanSupportEmail) ||
        Boolean(cleanSupportNote)
      ) {
        await setDoc(metaRef, {
          id: metaId,
          ownerUid,
          systemName: cleanName || 'ROBEMA MFUMO',
          systemLogo: hasLogoUpdate ? rawLogo : '',
          sidebarLinksEnabled: hasLinksToggleUpdate ? rawLinksEnabled : true,
          supportPhone: cleanSupportPhone || '',
          supportWhatsApp: cleanSupportWhatsApp || '',
          supportEmail: cleanSupportEmail || '',
          supportNote: cleanSupportNote || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `systemMeta/${metaId}`);
    }
  }

  // 2.5 Sync Super Admin Credential Record (strictly owner-isolated)
  if (
    snapshot.adminAuth &&
    typeof snapshot.adminAuth.username === 'string' &&
    snapshot.adminAuth.username.trim().length >= 3 &&
    /^[a-fA-F0-9]{16,128}$/.test(snapshot.adminAuth.salt || '') &&
    /^[a-fA-F0-9]{32,256}$/.test(snapshot.adminAuth.passwordHash || '')
  ) {
    const credRef = doc(db, 'adminCredentials', ownerUid);
    const cleanAdminUser = clipString(snapshot.adminAuth.username, 160).toLowerCase();
    const cleanClientUpdated =
      clipString(snapshot.adminAuth.updatedAt, 64) || new Date().toISOString();
    try {
      const existingCred = await getDoc(credRef);
      if (existingCred.exists()) {
        const d = existingCred.data();
        const unchanged =
          d?.username === cleanAdminUser &&
          d?.salt === snapshot.adminAuth.salt &&
          d?.passwordHash === snapshot.adminAuth.passwordHash;
        if (!unchanged) {
          await updateDoc(credRef, {
            username: cleanAdminUser,
            salt: snapshot.adminAuth.salt,
            passwordHash: snapshot.adminAuth.passwordHash,
            clientUpdatedAt: cleanClientUpdated,
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        await setDoc(credRef, {
          uid: ownerUid,
          username: cleanAdminUser,
          salt: snapshot.adminAuth.salt,
          passwordHash: snapshot.adminAuth.passwordHash,
          clientUpdatedAt: cleanClientUpdated,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `adminCredentials/${ownerUid}`);
    }
  }

  // 3. Upsert Schools FIRST (Master Gate parent)
  const targetSchoolIds = new Set<string>();
  for (const sch of snapshot.schools) {
    if (!sch.id || !/^[a-zA-Z0-9_-]{3,64}$/.test(sch.id)) continue;
    targetSchoolIds.add(sch.id);
    const ref = doc(db, 'schools', sch.id);
    const stateKata = (
      snapshot.schoolStates?.[sch.id] as { set?: { kata?: string } } | undefined
    )?.set?.kata;
    const wardValue = clipString(sch.ward || stateKata || '', 120);
    try {
      if (existingSchoolIds.has(sch.id)) {
        await updateDoc(ref, {
          school_id: sch.id,
          name: clipString(sch.name, 200) || 'SCHOOL',
          council: clipString(sch.council, 200),
          region: clipString(sch.region, 120),
          ward: wardValue,
          regNo: clipString(sch.regNo, 64),
          headPhone: clipString((sch as { headPhone?: unknown }).headPhone, 32),
          active: Boolean(sch.active),
          clientUpdatedAt: clipString(sch.updatedAt, 64),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id: sch.id,
          school_id: sch.id,
          name: clipString(sch.name, 200) || 'SCHOOL',
          council: clipString(sch.council, 200),
          region: clipString(sch.region, 120),
          ward: wardValue,
          regNo: clipString(sch.regNo, 64),
          headPhone: clipString((sch as { headPhone?: unknown }).headPhone, 32),
          active: Boolean(sch.active),
          ownerUid,
          clientCreatedAt: clipString(sch.createdAt, 64),
          clientUpdatedAt: clipString(sch.updatedAt, 64),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `schools/${sch.id}`);
    }
  }

  // 4. Upsert Staff Users
  const targetStaffIds = new Set<string>();
  for (const rawUser of snapshot.users) {
    const u = rawUser as Record<string, unknown>;
    const id = typeof u.id === 'string' ? u.id : '';
    const schoolId = typeof u.schoolId === 'string' ? u.schoolId : '';
    if (!id || !/^[a-zA-Z0-9_-]{4,64}$/.test(id) || !targetSchoolIds.has(schoolId)) continue;

    const salt = typeof u.salt === 'string' ? u.salt : '';
    const passwordHash = typeof u.passwordHash === 'string' ? u.passwordHash : '';
    if (salt.length < 16 || passwordHash.length < 32) continue;

    const role = String(u.role || 'class_teacher');
    if (!['head_teacher', 'class_teacher', 'subject_teacher'].includes(role)) continue;

    const assignedClasses = Array.isArray(u.assignedClasses)
      ? u.assignedClasses.filter((c): c is string => typeof c === 'string').slice(0, 8)
      : [];
    const assignedSubjects = Array.isArray(u.assignedSubjects)
      ? u.assignedSubjects.filter((s): s is string => typeof s === 'string').slice(0, 40)
      : [];
    const VALID_CLS = new Set(['Awali', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII']);
    const homeroomClasses = Array.isArray(u.homeroomClasses)
      ? Array.from(
          new Set(u.homeroomClasses.filter((c): c is string => typeof c === 'string' && VALID_CLS.has(c)))
        ).slice(0, 8)
      : [];
    const subjectAssignments: Record<string, string[]> = {};
    if (u.subjectAssignments && typeof u.subjectAssignments === 'object' && !Array.isArray(u.subjectAssignments)) {
      for (const [cls, list] of Object.entries(u.subjectAssignments as Record<string, unknown>)) {
        if (!VALID_CLS.has(cls) || !Array.isArray(list)) continue;
        const cleanList = Array.from(
          new Set(list.filter((s): s is string => typeof s === 'string' && s.trim().length > 0))
        ).slice(0, 40);
        if (cleanList.length > 0) {
          subjectAssignments[cls] = cleanList;
        }
      }
    }

    targetStaffIds.add(id);
    const ref = doc(db, 'schoolStaff', id);
    try {
      if (existingStaffIds.has(id)) {
        await updateDoc(ref, {
          school_id: schoolId,
          username: clipString(u.username, 160),
          fullName: clipString(u.fullName, 200) || clipString(u.username, 160),
          phone: clipString(u.phone, 32),
          role,
          assignedClasses,
          assignedSubjects,
          subjectAssignments,
          homeroomClasses,
          canEnterMarks: Boolean(u.canEnterMarks),
          mustChangePassword: Boolean(u.mustChangePassword),
          active: typeof u.active === 'boolean' ? u.active : true,
          salt,
          passwordHash,
          clientUpdatedAt: clipString(u.updatedAt, 64),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          id,
          schoolId,
          school_id: schoolId,
          username: clipString(u.username, 160),
          fullName: clipString(u.fullName, 200) || clipString(u.username, 160),
          phone: clipString(u.phone, 32),
          role,
          assignedClasses,
          assignedSubjects,
          subjectAssignments,
          homeroomClasses,
          canEnterMarks: Boolean(u.canEnterMarks),
          mustChangePassword: Boolean(u.mustChangePassword),
          active: typeof u.active === 'boolean' ? u.active : true,
          salt,
          passwordHash,
          ownerUid,
          clientCreatedAt: clipString(u.createdAt, 64),
          clientUpdatedAt: clipString(u.updatedAt, 64),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `schoolStaff/${id}`);
    }
  }

  // 5. Upsert School Academic States
  const targetStateIds = new Set<string>();
  for (const [schoolId, rawState] of Object.entries(snapshot.schoolStates || {})) {
    if (!targetSchoolIds.has(schoolId) || !rawState || typeof rawState !== 'object') continue;
    const st = stripUndefined(rawState as Record<string, unknown>);
    const subjList = Array.isArray(st.subj) ? st.subj.slice(0, 60) : [];
    const stuList = Array.isArray(st.stu) ? st.stu.slice(0, 1500) : [];

    targetStateIds.add(schoolId);
    const ref = doc(db, 'schoolStates', schoolId);
    try {
      if (existingStateIds.has(schoolId)) {
        await updateDoc(ref, {
          school_id: schoolId,
          version: typeof st.version === 'number' ? st.version : 2,
          set: st.set && typeof st.set === 'object' ? st.set : {},
          subj: subjList,
          stu: stuList,
          marks: st.marks && typeof st.marks === 'object' ? st.marks : {},
          remarks: st.remarks && typeof st.remarks === 'object' ? st.remarks : {},
          examStatuses:
            st.examStatuses && typeof st.examStatuses === 'object' ? st.examStatuses : {},
          ui: st.ui && typeof st.ui === 'object' ? st.ui : {},
          nid: typeof st.nid === 'number' && st.nid >= 1 ? st.nid : 1,
          lastSaved: clipString(st.lastSaved, 64) || new Date().toISOString(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(ref, {
          schoolId,
          school_id: schoolId,
          ownerUid,
          version: typeof st.version === 'number' ? st.version : 2,
          set: st.set && typeof st.set === 'object' ? st.set : {},
          subj: subjList,
          stu: stuList,
          marks: st.marks && typeof st.marks === 'object' ? st.marks : {},
          remarks: st.remarks && typeof st.remarks === 'object' ? st.remarks : {},
          examStatuses:
            st.examStatuses && typeof st.examStatuses === 'object' ? st.examStatuses : {},
          ui: st.ui && typeof st.ui === 'object' ? st.ui : {},
          nid: typeof st.nid === 'number' && st.nid >= 1 ? st.nid : 1,
          lastSaved: clipString(st.lastSaved, 64) || new Date().toISOString(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `schoolStates/${schoolId}`);
    }
  }

  // 6. Only delete records that were explicitly deleted by Admin Mkuu or Mkuu wa Shule
  for (const oldStaffId of existingStaffIds) {
    if (!targetStaffIds.has(oldStaffId)) {
      const oldSchoolId = existingStaffSchoolMap.get(oldStaffId) || '';
      if (deletedUserIds.has(oldStaffId) || deletedSchoolIds.has(oldSchoolId)) {
        try {
          await deleteDoc(doc(db, 'schoolStaff', oldStaffId));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `schoolStaff/${oldStaffId}`);
        }
      }
    }
  }

  for (const oldStateId of existingStateIds) {
    if (!targetStateIds.has(oldStateId) && deletedSchoolIds.has(oldStateId)) {
      try {
        await deleteDoc(doc(db, 'schoolStates', oldStateId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `schoolStates/${oldStateId}`);
      }
    }
  }

  for (const oldSchoolId of existingSchoolIds) {
    if (!targetSchoolIds.has(oldSchoolId) && deletedSchoolIds.has(oldSchoolId)) {
      try {
        await deleteDoc(doc(db, 'schools', oldSchoolId));
      } catch (err) {
        handleFirestoreError(err, OperationType.DELETE, `schools/${oldSchoolId}`);
      }
    }
  }
}

export async function syncSchoolStateToFirestore(
  schoolId: string,
  state: SchoolState,
  schoolSummary?: SchoolSummary
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if (!schoolId || !/^[a-zA-Z0-9_-]{3,64}$/.test(schoolId)) return false;
  if (getDeletedSchoolIds().includes(schoolId) || getTrashedSchoolIds().includes(schoolId)) {
    return false;
  }

  const ownerUid = user.uid;
  const schoolRef = doc(db, 'schools', schoolId);

  try {
    let schoolExists = knownFirestoreSchoolIds.has(schoolId);
    if (!schoolExists) {
      const mySchoolsSnap = await getDocs(
        query(
          collection(db, 'schools'),
          where('ownerUid', '==', ownerUid),
          limit(SCHOOLS_QUERY_LIMIT)
        )
      );
      mySchoolsSnap.docs.forEach((d) => knownFirestoreSchoolIds.add(d.id));
      schoolExists = knownFirestoreSchoolIds.has(schoolId);
    }
    if (!schoolExists) {
      const nowIso = new Date().toISOString();
      await setDoc(schoolRef, {
        id: schoolId,
        school_id: schoolId,
        name: clipString(schoolSummary?.name || state.set?.shule, 200) || 'SCHOOL',
        council: clipString(schoolSummary?.council || state.set?.hal, 200),
        region: clipString(schoolSummary?.region || state.set?.mkoa, 120),
        ward: clipString(schoolSummary?.ward || state.set?.kata, 120),
        regNo: clipString(schoolSummary?.regNo || state.set?.regNo, 64),
        headPhone: clipString(schoolSummary?.headPhone, 32),
        active: typeof schoolSummary?.active === 'boolean' ? schoolSummary.active : true,
        ownerUid,
        clientCreatedAt: clipString(schoolSummary?.createdAt, 64) || nowIso,
        clientUpdatedAt: clipString(schoolSummary?.updatedAt, 64) || nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownFirestoreSchoolIds.add(schoolId);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `schools/${schoolId}`);
  }

  const configuredMaxMark =
    state.set?.maxMark === 50 || state.set?.maxMark === 100
      ? state.set.maxMark
      : typeof state.set?.maxMark === 'number' && Number.isFinite(state.set.maxMark) && state.set.maxMark > 0
        ? state.set.maxMark
        : 100;
  if (findOutOfRangeMark(state.marks, configuredMaxMark)) {
    return false;
  }

  const st = stripUndefined(state as unknown as Record<string, unknown>);
  const subjList = Array.isArray(st.subj) ? st.subj.slice(0, 60) : [];
  const stuList = Array.isArray(st.stu) ? st.stu.slice(0, 1500) : [];
  const stateRef = doc(db, 'schoolStates', schoolId);

  try {
    let stateExists = knownFirestoreStateIds.has(schoolId);
    if (!stateExists) {
      const existingState = await getDoc(stateRef);
      stateExists = existingState.exists();
      if (stateExists) knownFirestoreStateIds.add(schoolId);
    }
    if (stateExists) {
      await updateDoc(stateRef, {
        school_id: schoolId,
        version: typeof st.version === 'number' ? st.version : 2,
        set: st.set && typeof st.set === 'object' ? st.set : {},
        subj: subjList,
        stu: stuList,
        marks: st.marks && typeof st.marks === 'object' ? st.marks : {},
        remarks: st.remarks && typeof st.remarks === 'object' ? st.remarks : {},
        examStatuses:
          st.examStatuses && typeof st.examStatuses === 'object' ? st.examStatuses : {},
        ui: st.ui && typeof st.ui === 'object' ? st.ui : {},
        nid: typeof st.nid === 'number' && st.nid >= 1 ? st.nid : 1,
        lastSaved: clipString(st.lastSaved, 64) || new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(stateRef, {
        schoolId,
        school_id: schoolId,
        ownerUid,
        version: typeof st.version === 'number' ? st.version : 2,
        set: st.set && typeof st.set === 'object' ? st.set : {},
        subj: subjList,
        stu: stuList,
        marks: st.marks && typeof st.marks === 'object' ? st.marks : {},
        remarks: st.remarks && typeof st.remarks === 'object' ? st.remarks : {},
        examStatuses:
          st.examStatuses && typeof st.examStatuses === 'object' ? st.examStatuses : {},
        ui: st.ui && typeof st.ui === 'object' ? st.ui : {},
        nid: typeof st.nid === 'number' && st.nid >= 1 ? st.nid : 1,
        lastSaved: clipString(st.lastSaved, 64) || new Date().toISOString(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      knownFirestoreStateIds.add(schoolId);
    }
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `schoolStates/${schoolId}`);
  }
}

export function subscribeFirestoreVault(
  onRemoteSnapshot: (snapshot: AdminVaultSnapshot) => void,
  onError?: (err: unknown) => void
): () => void {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return () => {};
  }

  const ownerUid = user.uid;
  let schoolsDocs: QuerySnapshot<DocumentData> | null = null;
  let staffDocs: QuerySnapshot<DocumentData> | null = null;
  let statesDocs: QuerySnapshot<DocumentData> | null = null;
  let brandingName = 'ROBEMA MFUMO';
  let brandingLogo = '';
  let brandingSidebarLinksEnabled = true;
  let brandingSupportPhone = '';
  let brandingSupportWhatsApp = '';
  let brandingSupportEmail = '';
  let brandingSupportNote = '';
  let brandingUpdatedAt: string | undefined;
  let brandingReady = false;
  let brandingExists = false;
  let adminAuth: AdminAuthSnapshot | undefined;
  let adminReady = false;
  let initialEmitted = false;
  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  const scheduleEmit = (hasPendingWrites: boolean) => {
    if (disposed) return;
    if (!schoolsDocs || !staffDocs || !statesDocs || !brandingReady || !adminReady) return;
    if (initialEmitted && hasPendingWrites) return;

    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      if (disposed || !schoolsDocs || !staffDocs || !statesDocs) return;
      initialEmitted = true;
      const snapshot = buildSnapshotFromDocs(
        schoolsDocs,
        staffDocs,
        statesDocs,
        brandingLogo,
        brandingUpdatedAt,
        adminAuth,
        brandingExists,
        brandingName,
        brandingSidebarLinksEnabled,
        {
          supportPhone: brandingSupportPhone,
          supportWhatsApp: brandingSupportWhatsApp,
          supportEmail: brandingSupportEmail,
          supportNote: brandingSupportNote,
        }
      );
      if (snapshot) {
        onRemoteSnapshot(snapshot);
      }
    }, 50);
  };

  const forwardError = (err: unknown, op: OperationType, path: string) => {
    if (disposed || isTransientFirestoreOfflineError(err)) return;
    try {
      handleFirestoreError(err, op, path);
    } catch (wrapped) {
      if (onError) onError(wrapped);
    }
  };

  const unsubSchools = onSnapshot(
    query(
      collection(db, 'schools'),
      where('ownerUid', '==', ownerUid),
      limit(SCHOOLS_QUERY_LIMIT)
    ),
    (snap) => {
      schoolsDocs = snap;
      snap.docs.forEach((d) => knownFirestoreSchoolIds.add(d.id));
      scheduleEmit(snap.metadata.hasPendingWrites);
    },
    (err) => forwardError(err, OperationType.LIST, 'schools')
  );

  const unsubStaff = onSnapshot(
    query(
      collection(db, 'schoolStaff'),
      where('ownerUid', '==', ownerUid),
      limit(STAFF_QUERY_LIMIT)
    ),
    (snap) => {
      staffDocs = snap;
      scheduleEmit(snap.metadata.hasPendingWrites);
    },
    (err) => forwardError(err, OperationType.LIST, 'schoolStaff')
  );

  const unsubStates = onSnapshot(
    query(
      collection(db, 'schoolStates'),
      where('ownerUid', '==', ownerUid),
      limit(SCHOOLS_QUERY_LIMIT)
    ),
    (snap) => {
      statesDocs = snap;
      snap.docs.forEach((d) => knownFirestoreStateIds.add(d.id));
      scheduleEmit(snap.metadata.hasPendingWrites);
    },
    (err) => forwardError(err, OperationType.LIST, 'schoolStates')
  );

  const brandingPath = `systemMeta/branding_${ownerUid}`;
  const unsubBranding = onSnapshot(
    doc(db, 'systemMeta', `branding_${ownerUid}`),
    (docSnap) => {
      brandingReady = true;
      if (docSnap.exists()) {
        brandingExists = true;
        const bData = docSnap.data();
        brandingName = sanitizeCloudSystemName(bData.systemName);
        brandingLogo = typeof bData.systemLogo === 'string' ? bData.systemLogo : '';
        brandingSidebarLinksEnabled =
          typeof bData.sidebarLinksEnabled === 'boolean' ? bData.sidebarLinksEnabled : true;
        brandingSupportPhone = clipString(bData.supportPhone, 32);
        brandingSupportWhatsApp = clipString(bData.supportWhatsApp, 32);
        brandingSupportEmail = clipString(bData.supportEmail, 160).toLowerCase();
        brandingSupportNote = clipString(bData.supportNote, 200);
        brandingUpdatedAt = toIsoString(bData.updatedAt);
      } else {
        brandingExists = false;
        brandingName = 'ROBEMA MFUMO';
        brandingLogo = '';
        brandingSidebarLinksEnabled = true;
        brandingSupportPhone = '';
        brandingSupportWhatsApp = '';
        brandingSupportEmail = '';
        brandingSupportNote = '';
        brandingUpdatedAt = undefined;
      }
      scheduleEmit(docSnap.metadata.hasPendingWrites);
    },
    (err) => forwardError(err, OperationType.GET, brandingPath)
  );

  const adminCredPath = `adminCredentials/${ownerUid}`;
  const unsubAdminCred = onSnapshot(
    doc(db, 'adminCredentials', ownerUid),
    (docSnap) => {
      adminReady = true;
      adminAuth = docSnap.exists() ? parseAdminCredentialDoc(docSnap.data()) : undefined;
      scheduleEmit(docSnap.metadata.hasPendingWrites);
    },
    (err) => forwardError(err, OperationType.GET, adminCredPath)
  );

  return () => {
    disposed = true;
    if (debounceTimer) clearTimeout(debounceTimer);
    unsubSchools();
    unsubStaff();
    unsubStates();
    unsubBranding();
    unsubAdminCred();
  };
}

export async function loadSchoolStateFromFirestore(
  schoolId: string
): Promise<Record<string, unknown> | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  if (!schoolId || !/^[a-zA-Z0-9_-]{3,64}$/.test(schoolId)) return null;

  try {
    const snap = await getDoc(doc(db, 'schoolStates', schoolId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      version: typeof d.version === 'number' ? d.version : 2,
      school_id: typeof d.school_id === 'string' && d.school_id ? d.school_id : schoolId,
      set: d.set && typeof d.set === 'object' ? d.set : {},
      subj: Array.isArray(d.subj) ? d.subj : [],
      stu: Array.isArray(d.stu) ? d.stu : [],
      marks: d.marks && typeof d.marks === 'object' ? d.marks : {},
      remarks: d.remarks && typeof d.remarks === 'object' ? d.remarks : {},
      examStatuses:
        d.examStatuses && typeof d.examStatuses === 'object' ? d.examStatuses : {},
      ui: d.ui && typeof d.ui === 'object' ? d.ui : {},
      nid: typeof d.nid === 'number' ? d.nid : 1,
      lastSaved: typeof d.lastSaved === 'string' ? d.lastSaved : toIsoString(d.updatedAt),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `schoolStates/${schoolId}`);
  }
}

export async function deleteStaffUserFromFirestore(userId: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if (!userId || !/^[a-zA-Z0-9_-]{4,64}$/.test(userId)) return false;

  try {
    await deleteDoc(doc(db, 'schoolStaff', userId));
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `schoolStaff/${userId}`);
  }
}

export async function deleteSchoolFromFirestore(schoolId: string): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if (!schoolId || !/^[a-zA-Z0-9_-]{3,64}$/.test(schoolId)) return false;

  const ownerUid = user.uid;

  try {
    const staffSnap = await getDocs(
      query(
        collection(db, 'schoolStaff'),
        where('ownerUid', '==', ownerUid),
        where('schoolId', '==', schoolId),
        limit(STAFF_QUERY_LIMIT)
      )
    );
    for (const docSnap of staffSnap.docs) {
      await deleteDoc(doc(db, 'schoolStaff', docSnap.id));
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `schoolStaff(schoolId=${schoolId})`);
  }

  try {
    await deleteDoc(doc(db, 'schoolStates', schoolId));
    knownFirestoreStateIds.delete(schoolId);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `schoolStates/${schoolId}`);
  }

  try {
    await deleteDoc(doc(db, 'schools', schoolId));
    knownFirestoreSchoolIds.delete(schoolId);
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `schools/${schoolId}`);
  }
}

export async function syncBrandingToFirestore(branding: {
  systemLogo?: string;
  systemName?: string;
  sidebarLinksEnabled?: boolean;
  supportPhone?: string;
  supportWhatsApp?: string;
  supportEmail?: string;
  supportNote?: string;
}): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  if (typeof branding.systemLogo === 'string' && branding.systemLogo.length > MAX_LOGO_CHARS) {
    return false;
  }

  const ownerUid = user.uid;
  const metaId = `branding_${ownerUid}`;
  const metaRef = doc(db, 'systemMeta', metaId);

  try {
    const existingMeta = await getDoc(metaRef);
    if (existingMeta.exists()) {
      const existingData = existingMeta.data();
      const nextLogo =
        typeof branding.systemLogo === 'string'
          ? branding.systemLogo
          : String(existingData?.systemLogo || '');
      const nextName =
        typeof branding.systemName === 'string'
          ? sanitizeCloudSystemName(branding.systemName)
          : sanitizeCloudSystemName(existingData?.systemName);
      const nextLinksEnabled =
        typeof branding.sidebarLinksEnabled === 'boolean'
          ? branding.sidebarLinksEnabled
          : typeof existingData?.sidebarLinksEnabled === 'boolean'
            ? existingData.sidebarLinksEnabled
            : true;
      const nextSupportPhone =
        typeof branding.supportPhone === 'string'
          ? clipString(branding.supportPhone, 32)
          : clipString(existingData?.supportPhone, 32);
      const nextSupportWhatsApp =
        typeof branding.supportWhatsApp === 'string'
          ? clipString(branding.supportWhatsApp, 32)
          : clipString(existingData?.supportWhatsApp, 32);
      const nextSupportEmail =
        typeof branding.supportEmail === 'string'
          ? clipString(branding.supportEmail, 160).toLowerCase()
          : clipString(existingData?.supportEmail, 160).toLowerCase();
      const nextSupportNote =
        typeof branding.supportNote === 'string'
          ? clipString(branding.supportNote, 200)
          : clipString(existingData?.supportNote, 200);

      await updateDoc(metaRef, {
        systemName: nextName,
        systemLogo: nextLogo,
        sidebarLinksEnabled: nextLinksEnabled,
        supportPhone: nextSupportPhone,
        supportWhatsApp: nextSupportWhatsApp,
        supportEmail: nextSupportEmail,
        supportNote: nextSupportNote,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(metaRef, {
        id: metaId,
        ownerUid,
        systemName: sanitizeCloudSystemName(branding.systemName),
        systemLogo: typeof branding.systemLogo === 'string' ? branding.systemLogo : '',
        sidebarLinksEnabled:
          typeof branding.sidebarLinksEnabled === 'boolean'
            ? branding.sidebarLinksEnabled
            : true,
        supportPhone: clipString(branding.supportPhone, 32),
        supportWhatsApp: clipString(branding.supportWhatsApp, 32),
        supportEmail: clipString(branding.supportEmail, 160).toLowerCase(),
        supportNote: clipString(branding.supportNote, 200),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `systemMeta/${metaId}`);
  }
}

export function isStandaloneHtmlPageUrl(rawUrl: string): boolean {
  return /^\/api\/p\/[a-zA-Z0-9_-]{1,64}\.html$/.test((rawUrl || '').trim());
}

export function isAiStudioLinkUrl(rawUrl: string): boolean {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || isStandaloneHtmlPageUrl(trimmed)) return false;
  try {
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const host = new URL(candidate).hostname.toLowerCase();
    return (
      host === 'ai.studio' ||
      host.endsWith('.ai.studio') ||
      host === 'aistudio.google.com' ||
      host.endsWith('.aistudio.google.com') ||
      host.endsWith('.run.app')
    );
  } catch {
    return false;
  }
}

export function normalizeSidebarLinkUrl(rawUrl: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || trimmed.length > 500) return null;
  if (isStandaloneHtmlPageUrl(trimmed)) return trimmed;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!parsed.hostname || parsed.hostname.length > 253) return null;
    const href = parsed.toString();
    return href.length <= 500 ? href : null;
  } catch {
    return null;
  }
}

export function resolveSidebarLinkHref(link: SidebarCustomLink): string {
  if (!link?.url) return '#';
  if (isStandaloneHtmlPageUrl(link.url)) {
    return link.url;
  }
  const shouldWrapAsHtml =
    link.openAsHtml === true ||
    (link.openAsHtml !== false && isAiStudioLinkUrl(link.url));
  if (shouldWrapAsHtml) {
    const params = new URLSearchParams({
      title: link.label || 'Kiungo',
      url: link.url,
    });
    return `/api/public/view-link.html?${params.toString()}`;
  }
  return link.url;
}

export function sanitizeSidebarLinks(raw: unknown): SidebarCustomLink[] {
  if (!Array.isArray(raw)) return [];
  const out: SidebarCustomLink[] = [];
  const seenIds = new Set<string>();
  for (let i = 0; i < raw.length && out.length < 12; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const safeUrl = typeof obj.url === 'string' ? normalizeSidebarLinkUrl(obj.url) : null;
    if (!safeUrl) continue;
    const rawLabel = typeof obj.label === 'string' ? obj.label.trim() : '';
    const isHtmlPage = isStandaloneHtmlPageUrl(safeUrl);
    const fallbackHost = (() => {
      if (isHtmlPage) return 'Ukurasa wa HTML';
      try {
        return new URL(safeUrl).hostname.replace(/^www\./i, '');
      } catch {
        return 'Kiungo';
      }
    })();
    const label = (rawLabel || fallbackHost).slice(0, 80);
    const rawId =
      typeof obj.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(obj.id)
        ? obj.id
        : `link_${i + 1}`;
    let id = rawId;
    while (seenIds.has(id)) {
      id = `${rawId.slice(0, 56)}_${out.length + 1}`;
    }
    seenIds.add(id);
    const entry: SidebarCustomLink = { id, label, url: safeUrl };
    if (isHtmlPage) {
      entry.isHtmlPage = true;
      entry.openAsHtml = true;
    } else if (typeof obj.openAsHtml === 'boolean') {
      entry.openAsHtml = obj.openAsHtml;
    }
    out.push(entry);
  }
  return out;
}

export interface CloudUserPreferences {
  lang: 'sw' | 'en';
  theme: 'light' | 'dark';
  activeSchoolId: string | null;
  activePage: string;
  analyticsFont: string;
  analyticsSize: number;
  analyticsPaper: string;
  analyticsColor: 'color' | 'black';
  reportsFont: string;
  reportsSize: number;
  reportsPaper: string;
  reportsColor: 'color' | 'black';
  resultsFont: string;
  resultsSize: number;
  resultsPaper: string;
  resultsColor: 'color' | 'black';
  sidebarLinks: SidebarCustomLink[];
  deletedSchoolIds: string[];
  deletedUserIds: string[];
}

function parsePreferencesDoc(d: DocumentData): CloudUserPreferences {
  const deletedSchools = Array.isArray(d.deletedSchoolIds)
    ? d.deletedSchoolIds.filter((x): x is string => typeof x === 'string').slice(-200)
    : [];
  const deletedUsers = Array.isArray(d.deletedUserIds)
    ? d.deletedUserIds.filter((x): x is string => typeof x === 'string').slice(-500)
    : [];
  hydrateTombstonesFromCloud(deletedSchools, deletedUsers);

  const clampNum = (val: unknown, fallback: number): number => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 8 && n <= 100 ? Math.round(n) : fallback;
  };
  const parseColorMode = (val: unknown): 'color' | 'black' =>
    val === 'black' ? 'black' : 'color';

  return {
    lang: d.lang === 'en' ? 'en' : 'sw',
    theme: d.theme === 'light' ? 'light' : 'dark',
    activeSchoolId:
      typeof d.activeSchoolId === 'string' && d.activeSchoolId.trim()
        ? d.activeSchoolId.trim()
        : null,
    activePage:
      typeof d.activePage === 'string' && d.activePage.trim() ? d.activePage.trim() : 'dash',
    analyticsFont:
      typeof d.analyticsFont === 'string' && d.analyticsFont.trim()
        ? d.analyticsFont.trim().slice(0, 40)
        : 'Times New Roman',
    analyticsSize: clampNum(d.analyticsSize, 12),
    analyticsPaper:
      typeof d.analyticsPaper === 'string' && d.analyticsPaper.trim()
        ? d.analyticsPaper.trim().slice(0, 16)
        : 'A4',
    analyticsColor: parseColorMode(d.analyticsColor),
    reportsFont:
      typeof d.reportsFont === 'string' && d.reportsFont.trim()
        ? d.reportsFont.trim().slice(0, 40)
        : 'Times New Roman',
    reportsSize: clampNum(d.reportsSize, 10),
    reportsPaper:
      typeof d.reportsPaper === 'string' && d.reportsPaper.trim()
        ? d.reportsPaper.trim().slice(0, 16)
        : 'A5',
    reportsColor: parseColorMode(d.reportsColor),
    resultsFont:
      typeof d.resultsFont === 'string' && d.resultsFont.trim()
        ? d.resultsFont.trim().slice(0, 40)
        : 'Times New Roman',
    resultsSize: clampNum(d.resultsSize, 12),
    resultsPaper:
      typeof d.resultsPaper === 'string' && d.resultsPaper.trim()
        ? d.resultsPaper.trim().slice(0, 16)
        : 'A4',
    resultsColor: parseColorMode(d.resultsColor),
    sidebarLinks: sanitizeSidebarLinks(d.sidebarLinks),
    deletedSchoolIds: deletedSchools,
    deletedUserIds: deletedUsers,
  };
}

export async function loadUserPreferencesFromFirestore(): Promise<CloudUserPreferences | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;
  const uid = user.uid;

  try {
    const snap = await getDoc(doc(db, 'userPreferences', uid));
    if (!snap.exists()) return null;
    return parsePreferencesDoc(snap.data());
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `userPreferences/${uid}`);
  }
}

export async function saveUserPreferencesToFirestore(
  prefs: Partial<CloudUserPreferences>
): Promise<boolean> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return false;
  const uid = user.uid;
  const ref = doc(db, 'userPreferences', uid);

  const clampNum = (val: unknown, fallback: number): number => {
    const n = Number(val);
    return Number.isFinite(n) && n >= 8 && n <= 100 ? Math.round(n) : fallback;
  };

  const payload: Record<string, unknown> = {
    lang: prefs.lang === 'en' ? 'en' : 'sw',
    theme: prefs.theme === 'light' ? 'light' : 'dark',
    activeSchoolId: clipString(prefs.activeSchoolId || '', 64),
    activePage: clipString(prefs.activePage || 'dash', 24) || 'dash',
    analyticsFont: clipString(prefs.analyticsFont || 'Times New Roman', 40) || 'Times New Roman',
    analyticsSize: clampNum(prefs.analyticsSize, 12),
    analyticsPaper: clipString(prefs.analyticsPaper || 'A4', 16) || 'A4',
    analyticsColor: prefs.analyticsColor === 'black' ? 'black' : 'color',
    reportsFont: clipString(prefs.reportsFont || 'Times New Roman', 40) || 'Times New Roman',
    reportsSize: clampNum(prefs.reportsSize, 10),
    reportsPaper: clipString(prefs.reportsPaper || 'A5', 16) || 'A5',
    reportsColor: prefs.reportsColor === 'black' ? 'black' : 'color',
    resultsFont: clipString(prefs.resultsFont || 'Times New Roman', 40) || 'Times New Roman',
    resultsSize: clampNum(prefs.resultsSize, 12),
    resultsPaper: clipString(prefs.resultsPaper || 'A4', 16) || 'A4',
    resultsColor: prefs.resultsColor === 'black' ? 'black' : 'color',
    sidebarLinks: sanitizeSidebarLinks(prefs.sidebarLinks),
    deletedSchoolIds: (prefs.deletedSchoolIds ?? getDeletedSchoolIds())
      .filter((x) => typeof x === 'string' && x.length > 0)
      .slice(-200),
    deletedUserIds: (prefs.deletedUserIds ?? getDeletedUserIds())
      .filter((x) => typeof x === 'string' && x.length > 0)
      .slice(-500),
    updatedAt: serverTimestamp(),
  };

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        uid,
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `userPreferences/${uid}`);
  }
}

export function subscribeUserPreferencesFromFirestore(
  onPrefs: (prefs: CloudUserPreferences) => void,
  onError?: (err: unknown) => void
): () => void {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return () => {};
  const uid = user.uid;

  return onSnapshot(
    doc(db, 'userPreferences', uid),
    (docSnap) => {
      if (docSnap.metadata.hasPendingWrites || !docSnap.exists()) return;
      onPrefs(parsePreferencesDoc(docSnap.data()));
    },
    (err) => {
      if (isTransientFirestoreOfflineError(err)) return;
      try {
        handleFirestoreError(err, OperationType.GET, `userPreferences/${uid}`);
      } catch (wrapped) {
        if (onError) onError(wrapped);
      }
    }
  );
}

export interface WardFirestoreDataset {
  schools: SchoolSummary[];
  schoolStates: Record<string, Record<string, unknown>>;
  fetchedAt: string;
}

function buildWardDatasetFromSnapshots(
  schoolSnap: QuerySnapshot<DocumentData>,
  statesSnap: QuerySnapshot<DocumentData>
): WardFirestoreDataset {
  const deletedIds = new Set([...getDeletedSchoolIds(), ...getTrashedSchoolIds()]);
  const schoolStates: Record<string, Record<string, unknown>> = {};
  const stateStudentCounts = new Map<string, number>();
  const stateSubjectCounts = new Map<string, number>();

  statesSnap.forEach((docSnap) => {
    const d = docSnap.data();
    const schoolId = typeof d.schoolId === 'string' ? d.schoolId : docSnap.id;
    if (!schoolId || deletedIds.has(schoolId)) return;
    const subj = Array.isArray(d.subj) ? d.subj : [];
    const stu = Array.isArray(d.stu) ? d.stu : [];
    stateStudentCounts.set(schoolId, stu.length);
    stateSubjectCounts.set(schoolId, subj.length);
    schoolStates[schoolId] = {
      version: typeof d.version === 'number' ? d.version : 2,
      school_id: typeof d.school_id === 'string' && d.school_id ? d.school_id : schoolId,
      set: d.set && typeof d.set === 'object' ? d.set : {},
      subj,
      stu,
      marks: d.marks && typeof d.marks === 'object' ? d.marks : {},
      remarks: d.remarks && typeof d.remarks === 'object' ? d.remarks : {},
      examStatuses:
        d.examStatuses && typeof d.examStatuses === 'object' ? d.examStatuses : {},
      ui: d.ui && typeof d.ui === 'object' ? d.ui : {},
      nid: typeof d.nid === 'number' ? d.nid : 1,
      lastSaved: typeof d.lastSaved === 'string' ? d.lastSaved : toIsoString(d.updatedAt),
    };
  });

  const schools: SchoolSummary[] = [];
  schoolSnap.forEach((docSnap) => {
    const d = docSnap.data();
    const id = typeof d.id === 'string' ? d.id : docSnap.id;
    if (!id || deletedIds.has(id)) return;
    const stSet = (schoolStates[id]?.set as { kata?: unknown } | undefined) || undefined;
    const stateKata = typeof stSet?.kata === 'string' ? stSet.kata : '';
    const docWard = typeof d.ward === 'string' && d.ward.trim() ? d.ward.trim() : stateKata;
    schools.push({
      id,
      school_id: typeof d.school_id === 'string' && d.school_id ? d.school_id : id,
      name: String(d.name || ''),
      council: String(d.council || ''),
      region: String(d.region || ''),
      ward: docWard,
      regNo: String(d.regNo || ''),
      headPhone: typeof d.headPhone === 'string' ? d.headPhone : '',
      active: typeof d.active === 'boolean' ? d.active : true,
      studentCount: stateStudentCounts.get(id) ?? 0,
      subjectCount: stateSubjectCounts.get(id) ?? 0,
      userCount: 0,
      createdAt: toIsoString(d.clientCreatedAt || d.createdAt),
      updatedAt: toIsoString(d.clientUpdatedAt || d.updatedAt),
    });
  });

  return {
    schools,
    schoolStates,
    fetchedAt: new Date().toISOString(),
  };
}

export async function loadWardDataFromFirestore(): Promise<WardFirestoreDataset | null> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return null;

  const isBootstrap = (user.email || '').toLowerCase() === PRIMARY_SYSTEM_OWNER_EMAIL;
  const ownerUid = user.uid;

  let schoolSnap: QuerySnapshot<DocumentData>;
  try {
    const q = isBootstrap
      ? query(collection(db, 'schools'), limit(SCHOOLS_QUERY_LIMIT))
      : query(
          collection(db, 'schools'),
          where('ownerUid', '==', ownerUid),
          limit(SCHOOLS_QUERY_LIMIT)
        );
    schoolSnap = await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'schools');
  }

  let statesSnap: QuerySnapshot<DocumentData>;
  try {
    const q = isBootstrap
      ? query(collection(db, 'schoolStates'), limit(SCHOOLS_QUERY_LIMIT))
      : query(
          collection(db, 'schoolStates'),
          where('ownerUid', '==', ownerUid),
          limit(SCHOOLS_QUERY_LIMIT)
        );
    statesSnap = await getDocs(q);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'schoolStates');
  }

  return buildWardDatasetFromSnapshots(schoolSnap, statesSnap);
}

export function subscribeWardDataFromFirestore(
  onData: (dataset: WardFirestoreDataset) => void,
  onError?: (err: unknown) => void
): () => void {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return () => {};

  const isBootstrap = (user.email || '').toLowerCase() === PRIMARY_SYSTEM_OWNER_EMAIL;
  const ownerUid = user.uid;

  let schoolSnap: QuerySnapshot<DocumentData> | null = null;
  let statesSnap: QuerySnapshot<DocumentData> | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;

  const emitIfReady = () => {
    if (disposed || !schoolSnap || !statesSnap) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      if (disposed || !schoolSnap || !statesSnap) return;
      onData(buildWardDatasetFromSnapshots(schoolSnap, statesSnap));
    }, 60);
  };

  const forwardError = (err: unknown, path: string) => {
    if (disposed || isTransientFirestoreOfflineError(err)) return;
    try {
      handleFirestoreError(err, OperationType.LIST, path);
    } catch (wrapped) {
      if (onError) onError(wrapped);
    }
  };

  const schoolsQ = isBootstrap
    ? query(collection(db, 'schools'), limit(SCHOOLS_QUERY_LIMIT))
    : query(
        collection(db, 'schools'),
        where('ownerUid', '==', ownerUid),
        limit(SCHOOLS_QUERY_LIMIT)
      );
  const statesQ = isBootstrap
    ? query(collection(db, 'schoolStates'), limit(SCHOOLS_QUERY_LIMIT))
    : query(
        collection(db, 'schoolStates'),
        where('ownerUid', '==', ownerUid),
        limit(SCHOOLS_QUERY_LIMIT)
      );

  const unsubSchools = onSnapshot(
    schoolsQ,
    (snap) => {
      schoolSnap = snap;
      emitIfReady();
    },
    (err) => forwardError(err, 'schools')
  );

  const unsubStates = onSnapshot(
    statesQ,
    (snap) => {
      statesSnap = snap;
      emitIfReady();
    },
    (err) => forwardError(err, 'schoolStates')
  );

  return () => {
    disposed = true;
    if (timer) clearTimeout(timer);
    unsubSchools();
    unsubStates();
  };
}
