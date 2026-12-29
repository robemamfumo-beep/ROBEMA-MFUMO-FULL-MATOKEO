import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Archive,
  Building2,
  Check,
  ChevronDown,
  Cloud,
  Copy,
  Download,
  Eye,
  EyeOff,
  FolderOpen,
  GraduationCap,
  KeyRound,
  MessageCircle,
  PauseCircle,
  Pencil,
  Phone,
  PlayCircle,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  CLASSES,
  SchoolClass,
  SchoolStaffUser,
  SchoolSummary,
  SubjectItem,
  TrashedSchoolSummary,
  UserRole,
} from '../types/school';
import { ConfirmModal } from '../components/ConfirmModal';
import { SearchableSelect } from '../components/SearchableSelect';
import { SignatureInput } from '../components/SignatureInput';
import {
  HomeroomClassPicker,
  SubjectAssignmentPicker,
} from '../components/SubjectAssignmentPicker';
import {
  SubjectAssignmentMap,
  buildInitialSubjectAssignments,
  deriveFlatFromAssignments,
  formatSubjectAssignmentSummary,
  getSubjectAssignmentBadges,
  mergeAssignedWithHomeroom,
} from '../utils/assignments';
import {
  RegionSchoolsMap,
  TANZANIA_REGIONS,
  TanzaniaLocationsMap,
  getDistrictNamesFromMap,
  getSchoolTuplesForLocation,
  getWardsFromMap,
  inferCouncilTypeFromMap,
  loadAllTanzaniaLocations,
  loadSchoolsForRegion,
} from '../data/tanzaniaLocations';
import {
  isValidCapitalStartPassword,
  isValidEmail,
  isValidPhoneNumber,
  makeCapitalStartPassword,
  CouncilKind,
  formatCouncilHeader,
  inferCouncilType,
  normalizeEmailInput,
  normalizePhoneInput,
  withUppercaseTarget,
} from '../utils/text';
import { Lang, TRANSLATIONS } from '../i18n/translations';

interface AdminSchoolsPageProps {
  lang: Lang;
  authToken: string;
  schools: SchoolSummary[];
  activeSchoolId: string | null;
  cloudUserEmail?: string | null;
  cloudSyncing?: boolean;
  lastCloudSyncAt?: string | null;
  onConnectCloudSync?: () => Promise<void>;
  onSyncCloudNow?: () => Promise<void>;
  onDisconnectCloudSync?: () => Promise<void>;
  onRefreshSchools: () => Promise<void>;
  onSelectSchoolWorkspace: (schoolId: string) => void;
  onSchoolUpdated?: (school: SchoolSummary) => void;
  onVaultChanged?: () => void;
  onSchoolDeleted?: (schoolId: string, mode: 'temporary' | 'permanent') => void;
  onSchoolRestored?: (schoolId: string) => void;
  onUserDeleted?: (userId: string) => void;
  onOpenAdminCredentials?: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface GeneratedCredentials {
  title: string;
  schoolName: string;
  roleLabel: string;
  username: string;
  password: string;
  phone?: string;
}

export const AdminSchoolsPage: React.FC<AdminSchoolsPageProps> = ({
  lang,
  authToken,
  schools,
  activeSchoolId,
  cloudUserEmail,
  cloudSyncing = false,
  lastCloudSyncAt,
  onConnectCloudSync,
  onSyncCloudNow,
  onDisconnectCloudSync,
  onRefreshSchools,
  onSelectSchoolWorkspace,
  onSchoolUpdated,
  onVaultChanged,
  onSchoolDeleted,
  onSchoolRestored,
  onUserDeleted,
  onOpenAdminCredentials,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const vaultImportRef = useRef<HTMLInputElement>(null);
  const [busyVault, setBusyVault] = useState(false);

  const [search, setSearch] = useState('');
  const [expandedSchoolId, setExpandedSchoolId] = useState<string | null>(null);
  const [showCreateSchool, setShowCreateSchool] = useState(schools.length === 0);
  const [schoolName, setSchoolName] = useState('');
  const [council, setCouncil] = useState('');
  const [councilType, setCouncilType] = useState<CouncilKind>('WILAYA');
  const [region, setRegion] = useState('');
  const [ward, setWard] = useState('');
  const [regNo, setRegNo] = useState('');
  const [headName, setHeadName] = useState('');
  const [headPhone, setHeadPhone] = useState('');
  const [headSignature, setHeadSignature] = useState<string | undefined>(undefined);
  const [schoolStamp, setSchoolStamp] = useState<string | undefined>(undefined);
  const [schoolUsername, setSchoolUsername] = useState('');
  const [schoolPassword, setSchoolPassword] = useState('');
  const [showSchoolPass, setShowSchoolPass] = useState(true);
  const [creatingSchool, setCreatingSchool] = useState(false);

  // Edit existing school profile
  const [editingSchoolId, setEditingSchoolId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editCouncil, setEditCouncil] = useState('');
  const [editCouncilType, setEditCouncilType] = useState<CouncilKind>('WILAYA');
  const [editRegion, setEditRegion] = useState('');
  const [editWard, setEditWard] = useState('');
  const [editRegNo, setEditRegNo] = useState('');
  const [editHeadName, setEditHeadName] = useState('');
  const [editHeadPhone, setEditHeadPhone] = useState('');
  const [editHeadSignature, setEditHeadSignature] = useState<string | undefined>(undefined);
  const [editSchoolStamp, setEditSchoolStamp] = useState<string | undefined>(undefined);
  const [savingEditSchool, setSavingEditSchool] = useState(false);

  const credsBannerRef = useRef<HTMLDivElement>(null);
  const [issuedCreds, setIssuedCreds] = useState<GeneratedCredentials | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [copiedField, setCopiedField] = useState<'username' | 'password' | null>(null);

  // Staff / Role management state for a chosen school
  const [managingSchoolId, setManagingSchoolId] = useState<string | null>(
    () => activeSchoolId || schools[0]?.id || null
  );
  const [staffList, setStaffList] = useState<SchoolStaffUser[]>([]);
  const [schoolSubjects, setSchoolSubjects] = useState<SubjectItem[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);

  // New staff form
  const [showAddUser, setShowAddUser] = useState(false);
  const [userFullName, setUserFullName] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [userRole, setUserRole] = useState<Exclude<UserRole, 'super_admin'>>('class_teacher');
  const [userUsername, setUserUsername] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userClasses, setUserClasses] = useState<SchoolClass[]>(['VII']);
  const [userSubjectAssignments, setUserSubjectAssignments] = useState<SubjectAssignmentMap>({
    VII: [],
  });
  const [userHomeroomClasses, setUserHomeroomClasses] = useState<SchoolClass[]>([]);
  const [userCanEnterMarks, setUserCanEnterMarks] = useState(false);
  const [userSignature, setUserSignature] = useState<string | undefined>(undefined);
  const [userSchoolStamp, setUserSchoolStamp] = useState<string | undefined>(undefined);
  const [creatingUser, setCreatingUser] = useState(false);

  // Full edit staff / head teacher form state
  const [editUserTarget, setEditUserTarget] = useState<SchoolStaffUser | null>(null);
  const [editUserFullName, setEditUserFullName] = useState('');
  const [editUserPhone, setEditUserPhone] = useState('');
  const [editUserRole, setEditUserRole] = useState<Exclude<UserRole, 'super_admin'>>('class_teacher');
  const [editUserUsername, setEditUserUsername] = useState('');
  const [editUserNewPassword, setEditUserNewPassword] = useState('');
  const [editUserClasses, setEditUserClasses] = useState<SchoolClass[]>([]);
  const [editUserSubjectAssignments, setEditUserSubjectAssignments] =
    useState<SubjectAssignmentMap>({});
  const [editUserHomeroomClasses, setEditUserHomeroomClasses] = useState<SchoolClass[]>([]);
  const [editUserCanEnterMarks, setEditUserCanEnterMarks] = useState(false);
  const [editUserActive, setEditUserActive] = useState(true);
  const [editUserSignature, setEditUserSignature] = useState<string | undefined>(undefined);
  const [editUserSchoolStamp, setEditUserSchoolStamp] = useState<string | undefined>(undefined);
  const [editUserStampTouched, setEditUserStampTouched] = useState(false);
  const [savingEditUser, setSavingEditUser] = useState(false);

  // Confirm delete modals & temporary trash state
  const [deleteSchoolTarget, setDeleteSchoolTarget] = useState<SchoolSummary | null>(null);
  const [deletingSchoolMode, setDeletingSchoolMode] = useState<'temporary' | 'permanent' | null>(null);
  const [trashedSchools, setTrashedSchools] = useState<TrashedSchoolSummary[]>([]);
  const [showTrash, setShowTrash] = useState(false);
  const [restoringSchoolId, setRestoringSchoolId] = useState<string | null>(null);
  const [permanentTrashTarget, setPermanentTrashTarget] = useState<TrashedSchoolSummary | null>(null);
  const [deleteUserTarget, setDeleteUserTarget] = useState<SchoolStaffUser | null>(null);

  const loadTrashedSchools = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/schools/trash', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { trashedSchools?: TrashedSchoolSummary[] };
      if (Array.isArray(data.trashedSchools)) {
        setTrashedSchools(data.trashedSchools);
      }
    } catch {
      // ignore transient error
    }
  }, [authToken]);

  useEffect(() => {
    void loadTrashedSchools();
  }, [loadTrashedSchools, schools]);

  useEffect(() => {
    if (!managingSchoolId && schools.length > 0) {
      setManagingSchoolId(activeSchoolId || schools[0].id);
    } else if (managingSchoolId && !schools.some((s) => s.id === managingSchoolId)) {
      setManagingSchoolId(schools[0]?.id || null);
    }
  }, [schools, managingSchoolId, activeSchoolId]);

  const loadSchoolStaffAndSubjects = useCallback(
    async (schoolId: string) => {
      setLoadingStaff(true);
      try {
        const [usersRes, stateRes] = await Promise.all([
          fetch(`/api/schools/${schoolId}/users`, {
            headers: { Authorization: `Bearer ${authToken}` },
          }),
          fetch(`/api/schools/${schoolId}/state`, {
            headers: { Authorization: `Bearer ${authToken}` },
          }),
        ]);

        if (usersRes.ok) {
          const uData = (await usersRes.json()) as { users?: SchoolStaffUser[] };
          setStaffList(Array.isArray(uData.users) ? uData.users : []);
        }
        if (stateRes.ok) {
          const sData = (await stateRes.json()) as { state?: { subj?: SubjectItem[] } };
          setSchoolSubjects(Array.isArray(sData.state?.subj) ? sData.state!.subj : []);
        }
      } catch {
        // ignore transient error
      } finally {
        setLoadingStaff(false);
      }
    },
    [authToken]
  );

  useEffect(() => {
    if (managingSchoolId) {
      loadSchoolStaffAndSubjects(managingSchoolId);
    } else {
      setStaffList([]);
      setSchoolSubjects([]);
    }
  }, [managingSchoolId, loadSchoolStaffAndSubjects]);

  useEffect(() => {
    if (issuedCreds) {
      credsBannerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [issuedCreds]);

  const [tzLocations, setTzLocations] = useState<TanzaniaLocationsMap | null>(null);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [regionSchools, setRegionSchools] = useState<RegionSchoolsMap>({});
  const [loadingSchools, setLoadingSchools] = useState(false);

  useEffect(() => {
    if (!showCreateSchool || tzLocations) return;
    let active = true;
    setLoadingLocations(true);
    void loadAllTanzaniaLocations()
      .then((map) => {
        if (active && map) setTzLocations(map);
      })
      .finally(() => {
        if (active) setLoadingLocations(false);
      });
    return () => {
      active = false;
    };
  }, [showCreateSchool, tzLocations]);

  useEffect(() => {
    if (!showCreateSchool) return;
    const rKey = region.trim().toUpperCase();
    if (!rKey || !tzLocations) {
      setRegionSchools({});
      return;
    }
    let active = true;
    setLoadingSchools(true);
    void loadSchoolsForRegion(rKey, tzLocations)
      .then((map) => {
        if (active) setRegionSchools(map);
      })
      .finally(() => {
        if (active) setLoadingSchools(false);
      });
    return () => {
      active = false;
    };
  }, [showCreateSchool, region, tzLocations]);

  const stripCouncilPrefix = (val: string) =>
    (val || '')
      .replace(/^HALMASHAURI\s+YA\s+(?:WILAYA|MANISPAA)\s+(?:YA\s+)?/i, '')
      .trim()
      .toUpperCase();

  const cleanCouncil = stripCouncilPrefix(council);

  const regionOptions = useMemo(() => {
    const base = tzLocations ? Object.keys(tzLocations) : TANZANIA_REGIONS;
    const merged = new Set<string>(base);
    for (const s of schools) {
      const r = (s.region || '').trim().toUpperCase();
      if (r) merged.add(r);
    }
    return Array.from(merged).sort();
  }, [tzLocations, schools]);

  const districtOptions = useMemo(() => {
    const base = getDistrictNamesFromMap(tzLocations, region);
    const merged = new Set<string>(base);
    const regionUpper = region.trim().toUpperCase();
    for (const s of schools) {
      const sRegion = (s.region || '').trim().toUpperCase();
      if (regionUpper && sRegion && sRegion !== regionUpper) continue;
      const d = stripCouncilPrefix(s.council || '');
      if (d) merged.add(d);
    }
    return Array.from(merged).sort();
  }, [tzLocations, region, schools]);

  const wardOptions = useMemo(() => {
    const regionUpper = region.trim().toUpperCase();
    const extraWards = schools
      .filter((s) => {
        const sRegion = (s.region || '').trim().toUpperCase();
        const sDistrict = stripCouncilPrefix(s.council || '');
        if (regionUpper && sRegion && sRegion !== regionUpper) return false;
        if (cleanCouncil && sDistrict && sDistrict !== cleanCouncil) return false;
        return Boolean(s.ward);
      })
      .map((s) => s.ward || '');
    return getWardsFromMap(tzLocations, region, cleanCouncil, extraWards);
  }, [tzLocations, region, cleanCouncil, schools]);

  const { schoolNameOptions, schoolCodeByName } = useMemo(() => {
    const codeMap: Record<string, string> = {};
    const merged = new Set<string>();

    // Official Tanzania primary schools for the selected region/district
    const officialTuples = getSchoolTuplesForLocation(regionSchools, cleanCouncil);
    for (const [rawName, rawCode] of officialTuples) {
      const nm = (rawName || '').trim().toUpperCase();
      if (!nm) continue;
      merged.add(nm);
      if (rawCode && !codeMap[nm]) {
        codeMap[nm] = rawCode.trim().toUpperCase();
      }
    }

    // Existing schools already registered in the workspace
    const regionUpper = region.trim().toUpperCase();
    const wardUpper = ward.trim().toUpperCase();
    const narrowedLocal = schools.filter((s) => {
      const sRegion = (s.region || '').trim().toUpperCase();
      const sDistrict = stripCouncilPrefix(s.council || '');
      const sWard = (s.ward || '').trim().toUpperCase();
      if (regionUpper && sRegion !== regionUpper) return false;
      if (cleanCouncil && sDistrict !== cleanCouncil) return false;
      if (wardUpper && sWard !== wardUpper) return false;
      return Boolean(s.name);
    });
    const localSource = officialTuples.length > 0 ? narrowedLocal : (narrowedLocal.length > 0 ? narrowedLocal : schools);
    for (const s of localSource) {
      const nm = (s.name || '').trim().toUpperCase();
      if (!nm) continue;
      merged.add(nm);
      if (s.regNo && !codeMap[nm]) {
        codeMap[nm] = s.regNo.trim().toUpperCase();
      }
    }

    return {
      schoolNameOptions: Array.from(merged).sort(),
      schoolCodeByName: codeMap,
    };
  }, [regionSchools, cleanCouncil, region, ward, schools]);

  const handleRegionChange = (nextRegion: string) => {
    const r = nextRegion.trim().toUpperCase();
    if (r === region.trim().toUpperCase()) return;
    setRegion(r);
    setSchoolName('');
    if (cleanCouncil) {
      const validDistricts = getDistrictNamesFromMap(tzLocations, r);
      if (!r || !validDistricts.includes(cleanCouncil)) {
        setCouncil('');
        setWard('');
      }
    } else if (!r) {
      setWard('');
    }
  };

  const handleDistrictChange = (nextDistrict: string) => {
    const d = stripCouncilPrefix(nextDistrict);
    const changed = d !== cleanCouncil;
    setCouncil(d);
    if (d) {
      setCouncilType(inferCouncilTypeFromMap(tzLocations, region, d));
    }
    if (changed) {
      setWard('');
    }
  };

  const handleSchoolNameInput = (val: string) => {
    const upper = val.trim().toUpperCase();
    setSchoolName(upper);
    const matchedCode = schoolCodeByName[upper];
    if (matchedCode) {
      setRegNo(matchedCode);
    }
    if (upper.length >= 2 && !schoolPassword) {
      setSchoolPassword(makeCapitalStartPassword(upper));
    }
  };

  const regenerateSchoolCreds = () => {
    const seed = schoolName.trim() || 'Shule';
    setSchoolPassword(makeCapitalStartPassword(seed));
  };

  const handleCreateSchool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (schoolName.trim().length < 2) {
      onNotify(
        lang === 'sw' ? 'Tafadhali weka jina la shule.' : 'Please enter the school name.',
        'error'
      );
      return;
    }
    if (ward.trim().length < 2) {
      onNotify(
        lang === 'sw' ? 'Tafadhali weka jina la kata.' : 'Please enter the ward name.',
        'error'
      );
      return;
    }
    const cleanHeadPhone = normalizePhoneInput(headPhone);
    if (cleanHeadPhone && !isValidPhoneNumber(cleanHeadPhone)) {
      onNotify(
        lang === 'sw'
          ? 'Namba ya simu ya Mkuu wa Shule lazima iwe na tarakimu 10 kamili (mfano: 0712345678).'
          : 'Head Teacher phone number must be exactly 10 digits (e.g. 0712345678).',
        'error'
      );
      return;
    }
    const finalUsername = normalizeEmailInput(schoolUsername);
    if (!isValidEmail(finalUsername)) {
      onNotify(
        lang === 'sw'
          ? 'Weka barua pepe sahihi ya Mkuu wa Shule (mfano: gmkolokoti2016@gmail.com).'
          : 'Please enter a valid email address (e.g. gmkolokoti2016@gmail.com).',
        'error'
      );
      return;
    }
    const finalPassword = schoolPassword.trim() || makeCapitalStartPassword(schoolName);
    if (!isValidCapitalStartPassword(finalPassword)) {
      onNotify(
        lang === 'sw'
          ? 'Nenosiri lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.'
          : 'Password must start with a capital letter (A–Z) and be at least 6 characters.',
        'error'
      );
      return;
    }

    setCreatingSchool(true);
    try {
      const res = await fetch('/api/admin/schools', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: schoolName.trim(),
          council: council.trim()
            ? formatCouncilHeader(council.trim(), '', '', councilType)
            : '',
          region: region.trim(),
          ward: ward.trim(),
          regNo: regNo.trim(),
          headName: headName.trim(),
          headPhone: cleanHeadPhone,
          headSignature: headSignature || undefined,
          schoolStamp: schoolStamp || undefined,
          username: finalUsername,
          password: finalPassword,
        }),
      });
      const data = (await res.json()) as {
        school?: SchoolSummary;
        error?: string;
      };
      if (!res.ok || !data.school) {
        onNotify(data.error || 'Imeshindikana kusajili shule.', 'error');
        return;
      }

      setIssuedCreds({
        title: t.adminHub.credentialsReady,
        schoolName: data.school.name,
        roleLabel: t.roles.head_teacher,
        username: finalUsername,
        password: finalPassword,
        phone: cleanHeadPhone || undefined,
      });

      setSchoolName('');
      setCouncil('');
      setCouncilType('WILAYA');
      setRegion('');
      setWard('');
      setRegNo('');
      setHeadName('');
      setHeadPhone('');
      setHeadSignature(undefined);
      setSchoolStamp(undefined);
      setSchoolUsername('');
      setSchoolPassword('');
      setShowCreateSchool(false);

      await onRefreshSchools();
      onVaultChanged?.();
      setManagingSchoolId(data.school.id);
      setExpandedSchoolId(data.school.id);
      onNotify(
        lang === 'sw'
          ? `Shule "${data.school.name}" imesajiliwa na akaunti yake imeundwa.`
          : `School "${data.school.name}" registered with login credentials.`,
        'success'
      );
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setCreatingSchool(false);
    }
  };

  const handleToggleSchoolActive = async (sch: SchoolSummary) => {
    try {
      const res = await fetch(`/api/admin/schools/${sch.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ active: !sch.active }),
      });
      if (res.ok) {
        await onRefreshSchools();
        onVaultChanged?.();
        onNotify(
          sch.active
            ? lang === 'sw'
              ? `Shule "${sch.name}" imesimamishwa.`
              : `School "${sch.name}" suspended.`
            : lang === 'sw'
            ? `Shule "${sch.name}" imewashwa.`
            : `School "${sch.name}" activated.`,
          'success'
        );
      }
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    }
  };

  const handleDeleteSchool = async (
    sch: { id: string; name: string },
    mode: 'temporary' | 'permanent'
  ) => {
    setDeletingSchoolMode(mode);
    try {
      const res = await fetch(`/api/admin/schools/${sch.id}?mode=${mode}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ mode }),
      });
      if (res.ok) {
        setDeleteSchoolTarget(null);
        setPermanentTrashTarget(null);
        onSchoolDeleted?.(sch.id, mode);
        await Promise.all([onRefreshSchools(), loadTrashedSchools()]);
        if (mode === 'temporary') {
          setShowTrash(true);
        }
        onVaultChanged?.();
        onNotify(
          mode === 'temporary'
            ? lang === 'sw'
              ? `Shule "${sch.name}" imefutwa kwa muda na kuhifadhiwa ili uweze kuirejesha baadaye.`
              : `School "${sch.name}" moved to Temporary Storage and can be restored later.`
            : lang === 'sw'
              ? `Shule "${sch.name}" imefutwa kabisa kutoka kwenye hifadhi zote.`
              : `School "${sch.name}" has been permanently erased from all storage.`,
          'success'
        );
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        onNotify(
          err.error ||
            (lang === 'sw' ? 'Imeshindikana kufuta shule.' : 'Failed to delete school.'),
          'error'
        );
      }
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setDeletingSchoolMode(null);
    }
  };

  const handleRestoreSchool = async (item: TrashedSchoolSummary) => {
    setRestoringSchoolId(item.id);
    try {
      const res = await fetch(`/api/admin/schools/${item.id}/restore`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        onNotify(
          err.error ||
            (lang === 'sw' ? 'Imeshindikana kurejesha shule.' : 'Failed to restore school.'),
          'error'
        );
        return;
      }
      onSchoolRestored?.(item.id);
      await Promise.all([onRefreshSchools(), loadTrashedSchools()]);
      onVaultChanged?.();
      onNotify(
        lang === 'sw'
          ? `Shule "${item.name}" imerejeshwa kikamilifu pamoja na taarifa zake zote.`
          : `School "${item.name}" has been restored with all its data.`,
        'success'
      );
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setRestoringSchoolId(null);
    }
  };

  const startEditSchool = (sch: SchoolSummary) => {
    setEditingSchoolId(sch.id);
    setEditName(sch.name);
    setEditCouncil(sch.council);
    setEditCouncilType(inferCouncilType(sch.council));
    setEditRegion(sch.region);
    setEditWard(sch.ward || '');
    setEditRegNo(sch.regNo);
    setEditHeadName('');
    setEditHeadPhone(sch.headPhone || '');
    setEditHeadSignature(undefined);
    setEditSchoolStamp(undefined);
    void (async () => {
      try {
        const res = await fetch(`/api/schools/${sch.id}/state`, {
          headers: { Authorization: `Bearer ${authToken}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          state?: {
            set?: {
              mkuu?: string;
              councilType?: CouncilKind;
              headSignature?: string;
              schoolStamp?: string;
            };
          };
        };
        if (data.state?.set) {
          setEditHeadName(data.state.set.mkuu || '');
          if (data.state.set.councilType) {
            setEditCouncilType(data.state.set.councilType);
          }
          setEditHeadSignature(data.state.set.headSignature || undefined);
          setEditSchoolStamp(data.state.set.schoolStamp || undefined);
        }
      } catch {
        // Ignore transient fetch errors while opening edit form
      }
    })();
  };

  const handleSaveEditSchool = async (e: React.FormEvent, sch: SchoolSummary) => {
    e.preventDefault();
    if (!editName.trim()) {
      onNotify(
        lang === 'sw' ? 'Jina la shule halipaswi kuwa wazi.' : 'School name is required.',
        'error'
      );
      return;
    }
    if (editWard.trim().length < 2) {
      onNotify(
        lang === 'sw' ? 'Jina la kata linahitajika.' : 'Ward name is required.',
        'error'
      );
      return;
    }
    const cleanEditPhone = normalizePhoneInput(editHeadPhone);
    if (cleanEditPhone && !isValidPhoneNumber(cleanEditPhone)) {
      onNotify(
        lang === 'sw'
          ? 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).'
          : 'Phone number must be exactly 10 digits (e.g. 0712345678).',
        'error'
      );
      return;
    }
    setSavingEditSchool(true);
    try {
      const res = await fetch(`/api/admin/schools/${sch.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          name: editName.trim().toUpperCase(),
          council: editCouncil.trim()
            ? formatCouncilHeader(editCouncil.trim(), '', '', editCouncilType)
            : '',
          region: editRegion.trim().toUpperCase(),
          ward: editWard.trim().toUpperCase(),
          regNo: editRegNo.trim().toUpperCase(),
          headName: editHeadName.trim().toUpperCase(),
          headPhone: cleanEditPhone,
          headSignature: editHeadSignature || '',
          schoolStamp: editSchoolStamp || '',
        }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        onNotify(
          errData.error ||
            (lang === 'sw'
              ? 'Imeshindikana kuhifadhi taarifa za shule.'
              : 'Failed to update school info.'),
          'error'
        );
        return;
      }
      const data = (await res.json()) as { school?: SchoolSummary };
      setEditingSchoolId(null);
      await onRefreshSchools();
      if (data.school) {
        onSchoolUpdated?.(data.school);
      }
      onVaultChanged?.();
      onNotify(
        lang === 'sw' ? 'Taarifa za shule zimehifadhiwa.' : 'School info updated.',
        'success'
      );
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setSavingEditSchool(false);
    }
  };

  const handleExportFullVault = async () => {
    setBusyVault(true);
    try {
      const res = await fetch('/api/admin/vault-export', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        onNotify(lang === 'sw' ? 'Imeshindikana kuhamisha nakala.' : 'Export failed.', 'error');
        return;
      }
      const snapshot = await res.json();
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `robema_mfumo_full_backup_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onNotify(
        lang === 'sw'
          ? 'Nakala kamili ya shule zote imepakuliwa.'
          : 'Full multi-school backup exported.',
        'success'
      );
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setBusyVault(false);
    }
  };

  const handleImportFullVault = async (file: File) => {
    setBusyVault(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as { schools?: unknown[]; users?: unknown[]; schoolStates?: unknown; branding?: unknown };
      if (!parsed || !Array.isArray(parsed.schools)) {
        onNotify(
          lang === 'sw' ? 'Faili la nakala si sahihi.' : 'Invalid backup file format.',
          'error'
        );
        return;
      }
      const res = await fetch('/api/admin/vault-restore', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ ...parsed, mode: 'replace' }),
      });
      if (!res.ok) {
        onNotify(
          lang === 'sw' ? 'Imeshindikana kurejesha nakala.' : 'Failed to restore backup.',
          'error'
        );
        return;
      }
      await onRefreshSchools();
      onVaultChanged?.();
      onNotify(
        lang === 'sw'
          ? 'Shule zote na akaunti zake zimerejeshwa kikamilifu.'
          : 'All schools and accounts restored successfully.',
        'success'
      );
    } catch {
      onNotify(
        lang === 'sw' ? 'Imeshindikana kusoma faili la nakala.' : 'Could not read backup file.',
        'error'
      );
    } finally {
      setBusyVault(false);
      if (vaultImportRef.current) vaultImportRef.current.value = '';
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!managingSchoolId) return;
    if (userFullName.trim().length < 2) {
      onNotify(lang === 'sw' ? 'Weka jina kamili la mtumiaji.' : 'Enter full name.', 'error');
      return;
    }
    const cleanPhone = normalizePhoneInput(userPhone);
    if (cleanPhone && !isValidPhoneNumber(cleanPhone)) {
      onNotify(
        lang === 'sw'
          ? 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).'
          : 'Phone number must be exactly 10 digits (e.g. 0712345678).',
        'error'
      );
      return;
    }
    const finalUsername = normalizeEmailInput(userUsername);
    if (!isValidEmail(finalUsername)) {
      onNotify(
        lang === 'sw'
          ? 'Weka barua pepe sahihi ya mtumiaji (mfano: gmkolokoti2016@gmail.com).'
          : 'Please enter a valid email address (e.g. gmkolokoti2016@gmail.com).',
        'error'
      );
      return;
    }
    const finalPassword = userPassword.trim() || makeCapitalStartPassword(userFullName);
    if (!isValidCapitalStartPassword(finalPassword)) {
      onNotify(
        lang === 'sw'
          ? 'Nenosiri lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.'
          : 'Password must start with a capital letter (A–Z) and be at least 6 characters.',
        'error'
      );
      return;
    }

    let payloadClasses: SchoolClass[] = userRole === 'head_teacher' ? [...CLASSES] : userClasses;
    let payloadSubjects: string[] = [];
    let payloadSubjectAssignments: SubjectAssignmentMap | undefined;
    if (userRole === 'class_teacher' && payloadClasses.length === 0) {
      onNotify(
        lang === 'sw' ? 'Chagua angalau darasa moja kwa mwalimu huyu.' : 'Select at least one class.',
        'error'
      );
      return;
    }
    if (userRole === 'subject_teacher') {
      const selectedClasses = CLASSES.filter((cls) => Array.isArray(userSubjectAssignments[cls]));
      if (selectedClasses.length === 0) {
        onNotify(
          lang === 'sw'
            ? 'Chagua angalau darasa moja kwa Mwalimu wa Somo.'
            : 'Select at least one class for the Subject Teacher.',
          'error'
        );
        return;
      }
      const emptyCls = selectedClasses.find(
        (cls) => (userSubjectAssignments[cls] || []).length === 0
      );
      if (emptyCls) {
        onNotify(
          lang === 'sw'
            ? `Chagua angalau somo moja kwa Darasa la ${emptyCls}.`
            : `Select at least one subject for Class ${emptyCls}.`,
          'error'
        );
        return;
      }
      const derived = deriveFlatFromAssignments(userSubjectAssignments);
      payloadClasses = mergeAssignedWithHomeroom(derived.assignedClasses, userHomeroomClasses);
      payloadSubjects = derived.assignedSubjects;
      payloadSubjectAssignments = derived.subjectAssignments;
    }

    setCreatingUser(true);
    try {
      const res = await fetch(`/api/schools/${managingSchoolId}/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          fullName: userFullName.trim(),
          phone: cleanPhone,
          role: userRole,
          username: finalUsername,
          password: finalPassword,
          assignedClasses: payloadClasses,
          assignedSubjects: payloadSubjects,
          ...(payloadSubjectAssignments ? { subjectAssignments: payloadSubjectAssignments } : {}),
          ...((userRole === 'subject_teacher' || userRole === 'head_teacher') &&
          userHomeroomClasses.length > 0
            ? { homeroomClasses: userHomeroomClasses }
            : {}),
          canEnterMarks: userCanEnterMarks,
          signature: userSignature || undefined,
          ...(userRole === 'head_teacher' && userSchoolStamp
            ? { schoolStamp: userSchoolStamp }
            : {}),
        }),
      });
      const data = (await res.json()) as { user?: SchoolStaffUser; error?: string };
      if (!res.ok || !data.user) {
        onNotify(data.error || 'Imeshindikana kuunda akaunti.', 'error');
        return;
      }

      const targetSchool = schools.find((s) => s.id === managingSchoolId);
      setIssuedCreds({
        title: t.adminHub.credentialsReady,
        schoolName: targetSchool?.name || '',
        roleLabel:
          (userRole === 'subject_teacher' || userRole === 'head_teacher') &&
          userHomeroomClasses.length > 0
            ? `${t.roles[userRole]} + ${t.roles.class_teacher} (${userHomeroomClasses.join(', ')})`
            : t.roles[userRole],
        username: data.user.username,
        password: finalPassword,
        phone: cleanPhone || undefined,
      });

      setUserFullName('');
      setUserPhone('');
      setUserUsername('');
      setUserPassword('');
      setUserSubjectAssignments({ VII: [] });
      setUserHomeroomClasses([]);
      setUserCanEnterMarks(false);
      setUserSignature(undefined);
      setUserSchoolStamp(undefined);
      setShowAddUser(false);
      await Promise.all([onRefreshSchools(), loadSchoolStaffAndSubjects(managingSchoolId)]);
      window.dispatchEvent(new CustomEvent('robema-auth-refresh'));
      onVaultChanged?.();
      onNotify(
        lang === 'sw' ? 'Akaunti ya mtumiaji imeundwa.' : 'Staff account created.',
        'success'
      );
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleToggleUserFlag = async (
    u: SchoolStaffUser,
    field: 'active' | 'canEnterMarks',
    value: boolean
  ) => {
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ [field]: value }),
      });
      if (!res.ok) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        onNotify(
          errData.error ||
            (lang === 'sw' ? 'Imeshindikana kuhifadhi mabadiliko.' : 'Failed to update.'),
          'error'
        );
        return;
      }
      if (managingSchoolId) {
        await Promise.all([onRefreshSchools(), loadSchoolStaffAndSubjects(managingSchoolId)]);
        onVaultChanged?.();
        onNotify(lang === 'sw' ? 'Mabadiliko yamehifadhiwa.' : 'Permissions updated.', 'success');
      }
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    }
  };

  const startEditUser = (u: SchoolStaffUser) => {
    setShowAddUser(false);
    setEditUserTarget(u);
    setEditUserFullName(u.fullName);
    setEditUserPhone(u.phone || '');
    setEditUserRole(u.role);
    setEditUserUsername(u.username);
    setEditUserNewPassword('');
    setEditUserClasses(u.assignedClasses.length > 0 ? u.assignedClasses : ['VII']);
    setEditUserSubjectAssignments(buildInitialSubjectAssignments(u));
    setEditUserHomeroomClasses(Array.isArray(u.homeroomClasses) ? u.homeroomClasses : []);
    setEditUserCanEnterMarks(u.canEnterMarks);
    setEditUserActive(u.active);
    setEditUserSignature(u.signature || undefined);
    setEditUserSchoolStamp(undefined);
    setEditUserStampTouched(false);
    if (u.role === 'head_teacher') {
      void (async () => {
        try {
          const res = await fetch(`/api/schools/${u.schoolId}/state`, {
            headers: { Authorization: `Bearer ${authToken}` },
          });
          if (!res.ok) return;
          const data = (await res.json()) as {
            state?: { set?: { schoolStamp?: string } };
          };
          if (data.state?.set?.schoolStamp) {
            setEditUserSchoolStamp((prev) => prev ?? data.state?.set?.schoolStamp);
          }
        } catch {
          // ignore transient fetch error
        }
      })();
    }
  };

  const toggleEditClassChip = (cls: SchoolClass) => {
    setEditUserClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editUserTarget) return;
    if (editUserFullName.trim().length < 2) {
      onNotify(
        lang === 'sw' ? 'Weka jina kamili la mtumiaji.' : 'Enter user full name.',
        'error'
      );
      return;
    }
    const cleanPhone = normalizePhoneInput(editUserPhone);
    if (cleanPhone && !isValidPhoneNumber(cleanPhone)) {
      onNotify(
        lang === 'sw'
          ? 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).'
          : 'Phone number must be exactly 10 digits (e.g. 0712345678).',
        'error'
      );
      return;
    }
    const cleanUser = normalizeEmailInput(editUserUsername || editUserTarget.username);
    if (!isValidEmail(cleanUser)) {
      onNotify(
        lang === 'sw'
          ? 'Weka barua pepe sahihi (mfano: gmkolokoti2016@gmail.com).'
          : 'Please enter a valid email address (e.g. gmkolokoti2016@gmail.com).',
        'error'
      );
      return;
    }
    const cleanPass = editUserNewPassword.trim();
    if (cleanPass && !isValidCapitalStartPassword(cleanPass)) {
      onNotify(
        lang === 'sw'
          ? 'Nenosiri lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.'
          : 'Password must start with a capital letter (A–Z) and be at least 6 characters.',
        'error'
      );
      return;
    }
    let nextAssignedClasses: SchoolClass[] =
      editUserRole === 'head_teacher' ? [...CLASSES] : editUserClasses;
    let nextAssignedSubjects: string[] = [];
    let nextSubjectAssignments: SubjectAssignmentMap | undefined;

    if (editUserRole === 'class_teacher' && editUserClasses.length === 0) {
      onNotify(
        lang === 'sw' ? 'Chagua angalau darasa moja kwa mwalimu huyu.' : 'Select at least one class.',
        'error'
      );
      return;
    }
    if (editUserRole === 'subject_teacher') {
      const selectedClasses = CLASSES.filter((cls) =>
        Array.isArray(editUserSubjectAssignments[cls])
      );
      if (selectedClasses.length === 0) {
        onNotify(
          lang === 'sw'
            ? 'Chagua angalau darasa moja kwa Mwalimu wa Somo.'
            : 'Select at least one class for the Subject Teacher.',
          'error'
        );
        return;
      }
      const emptyCls = selectedClasses.find(
        (cls) => (editUserSubjectAssignments[cls] || []).length === 0
      );
      if (emptyCls) {
        onNotify(
          lang === 'sw'
            ? `Chagua angalau somo moja kwa Darasa la ${emptyCls}.`
            : `Select at least one subject for Class ${emptyCls}.`,
          'error'
        );
        return;
      }
      const derived = deriveFlatFromAssignments(editUserSubjectAssignments);
      nextAssignedClasses = mergeAssignedWithHomeroom(
        derived.assignedClasses,
        editUserHomeroomClasses
      );
      nextAssignedSubjects = derived.assignedSubjects;
      nextSubjectAssignments = derived.subjectAssignments;
    }

    setSavingEditUser(true);
    try {
      const payload: Record<string, unknown> = {
        fullName: editUserFullName.trim().toUpperCase(),
        phone: cleanPhone,
        role: editUserRole,
        username: cleanUser,
        assignedClasses: nextAssignedClasses,
        assignedSubjects: nextAssignedSubjects,
        subjectAssignments:
          editUserRole === 'subject_teacher' ? nextSubjectAssignments : undefined,
        homeroomClasses:
          editUserRole === 'subject_teacher' || editUserRole === 'head_teacher'
            ? editUserHomeroomClasses
            : [],
        canEnterMarks: editUserCanEnterMarks,
        active: editUserActive,
        signature: editUserSignature || '',
        ...(editUserRole === 'head_teacher' && editUserStampTouched
          ? { schoolStamp: editUserSchoolStamp || '' }
          : {}),
      };
      if (cleanPass) {
        payload.password = cleanPass;
      }

      const res = await fetch(`/api/admin/users/${editUserTarget.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { user?: SchoolStaffUser; error?: string };
      if (!res.ok) {
        onNotify(
          data.error ||
            (lang === 'sw' ? 'Imeshindikana kuhifadhi mabadiliko.' : 'Failed to update account.'),
          'error'
        );
        return;
      }
      const targetSchool = schools.find((s) => s.id === editUserTarget.schoolId);
      if (cleanPass) {
        setIssuedCreds({
          title: t.adminHub.credentialsReady,
          schoolName: targetSchool?.name || '',
          roleLabel: t.roles[editUserRole],
          username: data.user?.username || cleanUser,
          password: cleanPass,
        });
      }
      setEditUserTarget(null);
      setEditUserNewPassword('');
      if (managingSchoolId) {
        await Promise.all([onRefreshSchools(), loadSchoolStaffAndSubjects(managingSchoolId)]);
      } else {
        await onRefreshSchools();
      }
      onVaultChanged?.();
      onNotify(
        lang === 'sw' ? 'Taarifa za mtumiaji zimehifadhiwa.' : 'User details updated.',
        'success'
      );
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setSavingEditUser(false);
    }
  };

  const handleDeleteUser = async (u: SchoolStaffUser) => {
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (res.ok && managingSchoolId) {
        onUserDeleted?.(u.id);
        await Promise.all([onRefreshSchools(), loadSchoolStaffAndSubjects(managingSchoolId)]);
        onVaultChanged?.();
        onNotify(lang === 'sw' ? 'Mtumiaji amefutwa.' : 'User deleted.', 'success');
      }
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    }
  };

  const filteredSchools = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return schools;
    return schools.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        (s.ward || '').toLowerCase().includes(q) ||
        s.region.toLowerCase().includes(q) ||
        s.council.toLowerCase().includes(q) ||
        s.regNo.toLowerCase().includes(q)
    );
  }, [schools, search]);

  const totals = useMemo(
    () => ({
      totalSchools: schools.length,
      activeSchools: schools.filter((s) => s.active).length,
      totalUsers: schools.reduce((acc, s) => acc + s.userCount, 0),
      totalStudents: schools.reduce((acc, s) => acc + s.studentCount, 0),
    }),
    [schools]
  );

  const managedSchool = schools.find((s) => s.id === managingSchoolId) || null;
  const subjNameMap = useMemo(() => {
    const map = new Map<string, string>();
    schoolSubjects.forEach((sub) => map.set(sub.id, sub.name.toUpperCase()));
    return map;
  }, [schoolSubjects]);

  const credsShareText = issuedCreds
    ? `*ROBEMA MFUMO — ${issuedCreds.schoolName}*\n` +
      `${t.adminHub.roleLabel}: ${issuedCreds.roleLabel}\n` +
      (issuedCreds.phone ? `${t.adminHub.phoneLabel}: ${issuedCreds.phone}\n` : '') +
      `Link: ${typeof window !== 'undefined' ? window.location.origin : ''}\n` +
      `Email: ${issuedCreds.username}\n` +
      `Password: ${issuedCreds.password}`
    : '';

  const toggleClassChip = (cls: SchoolClass) => {
    setUserClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  return (
    <div className="space-y-6 robema-page-enter">
      {/* Super Admin Hero Banner */}
      <section className="rounded-2xl border border-emerald-200 dark:border-teal-400/25 bg-gradient-to-br from-emerald-50/90 via-white to-teal-50/70 dark:from-[#062B23] dark:via-[#061D19] dark:to-[#041411] p-6 space-y-4 shadow-[0_8px_28px_-12px_rgba(2,108,82,0.16)] dark:shadow-[0_14px_38px_-12px_rgba(16,185,129,0.28)]">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            <span>ROBEMA MFUMO — </span>
            <span className="text-[#026C52] dark:text-[#2DD4BF]">{t.adminHub.title}</span>
          </h2>
          <p className="mt-1.5 text-sm text-emerald-900/80 dark:text-emerald-300/85 max-w-3xl">
            {t.adminHub.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            disabled={busyVault}
            onClick={handleExportFullVault}
            className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/60 dark:border-cyan-400/50 bg-cyan-50 dark:bg-cyan-950/55 px-4 py-2 text-xs font-semibold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-100 dark:hover:bg-cyan-900/65 shadow-[0_0_16px_-4px_rgba(34,211,238,0.42)] transition-all cursor-pointer disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
            <span>{t.adminHub.exportVaultBtn}</span>
          </button>

          <button
            type="button"
            disabled={busyVault}
            onClick={() => vaultImportRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-400/65 dark:border-amber-400/55 bg-amber-50 dark:bg-amber-950/45 px-4 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/55 shadow-[0_0_16px_-4px_rgba(245,158,11,0.42)] transition-all cursor-pointer disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5 text-amber-600 dark:text-amber-300" />
            <span>{t.adminHub.importVaultBtn}</span>
          </button>

          <input
            ref={vaultImportRef}
            type="file"
            accept=".json,application/json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleImportFullVault(file);
            }}
            className="hidden"
          />

          {onOpenAdminCredentials && (
            <button
              type="button"
              onClick={onOpenAdminCredentials}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/60 dark:border-emerald-400/45 bg-emerald-50 dark:bg-emerald-950/50 px-4 py-2 text-xs font-bold text-[#025C47] dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 transition-all cursor-pointer"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span>ADMIN_USERNAME &amp; PASSWORD</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowCreateSchool((v) => !v)}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#10B981] to-[#22C55E] px-4 py-2 text-xs sm:text-sm font-bold text-[#032018] shadow-[0_0_20px_-2px_rgba(34,197,94,0.52)] hover:brightness-110 transition-all cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>{t.adminHub.registerSchoolBtn}</span>
          </button>
        </div>
      </section>

      {/* Permanent Cloud Storage (Google Firestore) Card */}
      {onConnectCloudSync && (
        <div
          className={`rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 transition-all ${
            cloudUserEmail
              ? 'border-teal-300 dark:border-teal-400/35 bg-gradient-to-r from-emerald-50 via-teal-50/70 to-cyan-50/50 dark:from-[#0A2F2C] dark:via-[#092421] dark:to-[#071B18] shadow-[0_10px_28px_-12px_rgba(20,184,166,0.28)]'
              : 'border-amber-300 dark:border-amber-400/40 bg-gradient-to-r from-amber-50 to-orange-50/60 dark:from-[#291E0B] dark:via-[#1E170A] dark:to-[#151007]'
          }`}
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`mt-0.5 h-11 w-11 rounded-full border flex items-center justify-center shrink-0 ${
                cloudUserEmail
                  ? 'border-cyan-400/40 bg-cyan-500/15 text-[#026C52] dark:text-cyan-300'
                  : 'border-amber-400/40 bg-amber-500/15 text-amber-700 dark:text-amber-300'
              }`}
            >
              <Cloud className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {cloudUserEmail
                  ? lang === 'sw'
                    ? 'Google Firestore Live Sync Imeunganishwa'
                    : 'Google Firestore Live Sync Connected'
                  : lang === 'sw'
                  ? 'Unganisha Google Firestore (Simu na Google AI Zisawazishwe)'
                  : 'Connect Google Firestore (Live Sync Across Devices)'}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                {cloudUserEmail
                  ? lang === 'sw'
                    ? `Akaunti ya Google (${cloudUserEmail}) inahifadhi na kusawazisha shule, walimu, wanafunzi na alama moja kwa moja muda halisi kati ya simu na kompyuta.${
                        lastCloudSyncAt
                          ? ` Usawazishaji wa mwisho: ${new Date(lastCloudSyncAt).toLocaleTimeString()}`
                          : ''
                      }`
                    : `Google account (${cloudUserEmail}) syncs all schools, staff accounts, students, and marks in real time across phone and desktop.${
                        lastCloudSyncAt
                          ? ` Last synced: ${new Date(lastCloudSyncAt).toLocaleTimeString()}`
                          : ''
                      }`
                  : lang === 'sw'
                  ? 'Unganisha akaunti yako ya Google mara moja kwenye simu na Google AI ili alama au wanafunzi wanaoingizwa upande mmoja waonekane upande wa pili moja kwa moja na wasipotee.'
                  : 'Connect your Google account on both phone and Google AI so marks, students, and schools sync live across devices and never get lost.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!cloudUserEmail ? (
              <button
                type="button"
                disabled={cloudSyncing}
                onClick={() => void onConnectCloudSync()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#026C52] dark:bg-[#10B981] px-4 py-2 text-xs font-bold text-white dark:text-[#032018] hover:bg-[#01543f] dark:hover:bg-[#34D399] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Cloud className="h-4 w-4" />
                <span>
                  {cloudSyncing
                    ? lang === 'sw'
                      ? 'Inaunganisha...'
                      : 'Connecting...'
                    : lang === 'sw'
                    ? 'Unganisha Hifadhi ya Kudumu (Google)'
                    : 'Connect Permanent Storage (Google)'}
                </span>
              </button>
            ) : (
              <>
                {onSyncCloudNow && (
                  <button
                    type="button"
                    disabled={cloudSyncing}
                    onClick={() => void onSyncCloudNow()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#22D3EE] hover:bg-[#06B6D4] px-4 py-2 text-xs font-bold text-[#04242B] shadow-[0_0_18px_-4px_rgba(34,211,238,0.55)] disabled:opacity-60 transition-all cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${cloudSyncing ? 'animate-spin' : ''}`} />
                    <span>
                      {cloudSyncing
                        ? lang === 'sw'
                          ? 'Inasawazisha...'
                          : 'Syncing...'
                        : lang === 'sw'
                        ? 'Sawazisha Sasa'
                        : 'Sync Now'}
                    </span>
                  </button>
                )}
                {onDisconnectCloudSync && (
                  <button
                    type="button"
                    disabled={cloudSyncing}
                    onClick={() => void onDisconnectCloudSync()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    <span>{lang === 'sw' ? 'Tenganisha' : 'Disconnect'}</span>
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* System-wide KPIs (2x2 Luminous Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-emerald-300 dark:border-emerald-400/55 bg-white dark:bg-gradient-to-br dark:from-[#062E22] dark:to-[#051814] p-5 flex items-center justify-between gap-4 shadow-sm dark:shadow-[0_0_24px_-8px_rgba(16,185,129,0.5)]">
          <div>
            <p className="text-xs font-semibold text-slate-600 dark:text-emerald-100/80">
              {t.adminHub.kpiSchools}
            </p>
            <p className="mt-2 text-3xl font-extrabold font-mono tabular-nums text-[#026C52] dark:text-emerald-400">
              {totals.totalSchools}
            </p>
          </div>
          <div className="h-12 w-12 rounded-xl border border-emerald-200 dark:border-emerald-400/40 bg-emerald-50 dark:bg-emerald-500/15 flex items-center justify-center text-[#026C52] dark:text-emerald-300 shrink-0">
            <Building2 className="h-6 w-6" />
          </div>
        </div>

        <div className="rounded-2xl border border-cyan-300 dark:border-cyan-400/55 bg-white dark:bg-gradient-to-br dark:from-[#072636] dark:to-[#051520] p-5 flex items-center justify-between gap-4 shadow-sm dark:shadow-[0_0_24px_-8px_rgba(34,211,238,0.5)]">
          <div>
            <p className="text-xs font-semibold text-slate-600 dark:text-cyan-100/80">
              {t.adminHub.kpiActiveSchools}
            </p>
            <p className="mt-2 text-3xl font-extrabold font-mono tabular-nums text-cyan-700 dark:text-cyan-400">
              {totals.activeSchools}
            </p>
          </div>
          <div className="h-12 w-12 rounded-xl border border-emerald-300 dark:border-emerald-400/50 bg-emerald-50 dark:bg-emerald-500/20 flex items-center justify-center text-emerald-600 dark:text-emerald-300 shrink-0 shadow-[0_0_16px_-4px_rgba(16,185,129,0.55)]">
            <Radio className="h-6 w-6" />
          </div>
        </div>

        <div className="rounded-2xl border border-purple-300 dark:border-purple-400/55 bg-white dark:bg-gradient-to-br dark:from-[#1C1638] dark:to-[#0E0B1E] p-5 flex items-center justify-between gap-4 shadow-sm dark:shadow-[0_0_24px_-8px_rgba(168,85,247,0.5)]">
          <div>
            <p className="text-xs font-semibold text-slate-600 dark:text-purple-100/80">
              {t.adminHub.kpiTotalUsers}
            </p>
            <p className="mt-2 text-3xl font-extrabold font-mono tabular-nums text-purple-700 dark:text-purple-400">
              {totals.totalUsers}
            </p>
          </div>
          <div className="h-12 w-12 rounded-xl border border-purple-200 dark:border-purple-400/40 bg-purple-50 dark:bg-purple-500/15 flex items-center justify-center text-purple-600 dark:text-purple-300 shrink-0">
            <Users className="h-6 w-6" />
          </div>
        </div>

        <div className="rounded-2xl border border-amber-300 dark:border-amber-400/55 bg-white dark:bg-gradient-to-br dark:from-[#2B200B] dark:to-[#161006] p-5 flex items-center justify-between gap-4 shadow-sm dark:shadow-[0_0_24px_-8px_rgba(245,158,11,0.5)]">
          <div>
            <p className="text-xs font-semibold text-slate-600 dark:text-amber-100/80">
              {t.adminHub.kpiTotalStudents}
            </p>
            <p className="mt-2 text-3xl font-extrabold font-mono tabular-nums text-amber-700 dark:text-amber-400">
              {totals.totalStudents}
            </p>
          </div>
          <div className="h-12 w-12 rounded-xl border border-amber-200 dark:border-amber-400/40 bg-amber-50 dark:bg-amber-500/15 flex items-center justify-center text-amber-600 dark:text-amber-300 shrink-0">
            <GraduationCap className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* One-time Issued Credentials Highlight Banner */}
      {issuedCreds && (
        <div
          ref={credsBannerRef}
          className="rounded-2xl border-2 border-[#026C52] dark:border-emerald-400/60 bg-emerald-50/90 dark:bg-emerald-950/60 p-5 space-y-3"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[#014F3B] dark:text-emerald-300">
                {issuedCreds.title} — {issuedCreds.schoolName} ({issuedCreds.roleLabel})
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-0.5">
                {t.adminHub.credentialsNote}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(credsShareText);
                    setCopiedCreds(true);
                    setTimeout(() => setCopiedCreds(false), 2000);
                    onNotify(lang === 'sw' ? 'Taarifa zimenakiliwa.' : 'Credentials copied.', 'success');
                  } catch {
                    onNotify(credsShareText, 'success');
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#081C17] px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-[#0B2620] cursor-pointer"
              >
                {copiedCreds ? <Check className="h-3.5 w-3.5 text-[#026C52] dark:text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{t.adminHub.copyCreds}</span>
              </button>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(credsShareText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#15803D]"
              >
                <MessageCircle className="h-3.5 w-3.5" />
                <span>{t.adminHub.sendCredsWhatsApp}</span>
              </a>
            </div>
          </div>

          <div className={`grid grid-cols-1 ${issuedCreds.phone ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3 bg-white dark:bg-[#061512] rounded-xl border border-emerald-200 dark:border-emerald-800/70 p-3 text-xs font-mono`}>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-slate-500 dark:text-slate-400 block font-sans font-semibold">{t.usernameLabel}</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white select-all break-all">
                  {issuedCreds.username}
                </span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(issuedCreds.username);
                    setCopiedField('username');
                    setTimeout(() => setCopiedField(null), 1500);
                  } catch {
                    // ignore
                  }
                }}
                className="shrink-0 inline-flex items-center gap-1 rounded border border-slate-200 dark:border-emerald-800 px-2 py-1 text-[11px] font-sans font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0B221D] cursor-pointer"
              >
                {copiedField === 'username' ? (
                  <Check className="h-3 w-3 text-[#026C52] dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{lang === 'sw' ? 'Nakili' : 'Copy'}</span>
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-slate-500 dark:text-slate-400 block font-sans font-semibold">Password</span>
                <span className="text-sm font-bold text-slate-900 dark:text-white select-all break-all">
                  {issuedCreds.password}
                </span>
              </div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(issuedCreds.password);
                    setCopiedField('password');
                    setTimeout(() => setCopiedField(null), 1500);
                  } catch {
                    // ignore
                  }
                }}
                className="shrink-0 inline-flex items-center gap-1 rounded border border-slate-200 dark:border-emerald-800 px-2 py-1 text-[11px] font-sans font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0B221D] cursor-pointer"
              >
                {copiedField === 'password' ? (
                  <Check className="h-3 w-3 text-[#026C52] dark:text-emerald-400" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
                <span>{lang === 'sw' ? 'Nakili' : 'Copy'}</span>
              </button>
            </div>
            {issuedCreds.phone && (
              <div className="flex items-center gap-2">
                <div className="min-w-0">
                  <span className="text-slate-500 dark:text-slate-400 block font-sans font-semibold">
                    {t.adminHub.phoneLabel}
                  </span>
                  <span className="text-sm font-bold text-slate-900 dark:text-white select-all break-all">
                    {issuedCreds.phone}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Register New School Form */}
      {showCreateSchool && (
        <form onSubmit={handleCreateSchool} className="robema-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#0F2942] dark:text-white flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#026C52] dark:text-emerald-400" />
              <span>{t.adminHub.registerSchoolBtn}</span>
            </h3>
            <button
              type="button"
              onClick={regenerateSchoolCreds}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-emerald-800 bg-white dark:bg-[#09211C] px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-emerald-200 hover:bg-slate-50 dark:hover:bg-[#0E2B24] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5 text-[#026C52] dark:text-emerald-400" />
              <span>{t.adminHub.autoGenerateBtn}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <SearchableSelect
              label={t.adminHub.regionLabel}
              value={region}
              onChange={handleRegionChange}
              options={regionOptions}
              loading={loadingLocations}
              placeholder={lang === 'sw' ? 'Chagua au tafuta mkoa...' : 'Select or search region...'}
              searchPlaceholder={lang === 'sw' ? 'Tafuta mkoa (mf. MOROGORO)...' : 'Search region...'}
              emptyText={lang === 'sw' ? 'Mkoa haujapatikana' : 'Region not found'}
              allowCustom
              lang={lang}
            />

            <SearchableSelect
              label={lang === 'sw' ? 'Wilaya / Halmashauri' : 'District / Council'}
              value={cleanCouncil}
              onChange={handleDistrictChange}
              options={districtOptions}
              loading={loadingLocations}
              placeholder={
                region
                  ? lang === 'sw'
                    ? 'Chagua au tafuta wilaya...'
                    : 'Select or search district...'
                  : lang === 'sw'
                    ? 'Chagua mkoa kwanza...'
                    : 'Select region first...'
              }
              searchPlaceholder={lang === 'sw' ? 'Tafuta wilaya au halmashauri...' : 'Search district or council...'}
              emptyText={lang === 'sw' ? 'Wilaya haijapatikana' : 'District not found'}
              allowCustom
              lang={lang}
            />

            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>{lang === 'sw' ? 'Aina ya Halmashauri' : 'Council Type'}</span>
              <select
                value={councilType}
                onChange={(e) => setCouncilType(e.target.value as CouncilKind)}
                className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051412] px-3 text-sm font-semibold text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
              >
                <option value="WILAYA">
                  {lang === 'sw' ? 'WILAYA (Halmashauri ya Wilaya)' : 'DISTRICT (Wilaya)'}
                </option>
                <option value="MANISPAA">
                  {lang === 'sw' ? 'MANISPAA (Halmashauri ya Manispaa)' : 'MUNICIPAL (Manispaa)'}
                </option>
              </select>
            </label>

            <SearchableSelect
              label={t.adminHub.wardLabel}
              required
              value={ward}
              onChange={setWard}
              options={wardOptions}
              loading={loadingLocations}
              placeholder={
                region
                  ? lang === 'sw'
                    ? 'Chagua au tafuta kata...'
                    : 'Select or search ward...'
                  : lang === 'sw'
                    ? 'Chagua mkoa/wilaya kwanza...'
                    : 'Select region/district first...'
              }
              searchPlaceholder={lang === 'sw' ? 'Tafuta au andika kata...' : 'Search or type ward...'}
              emptyText={
                lang === 'sw'
                  ? 'Kata haijaorodheshwa — bonyeza "Tumia" kuiongeza'
                  : 'Ward not listed — click "Use" to add it'
              }
              allowCustom
              lang={lang}
            />

            <SearchableSelect
              label={t.adminHub.schoolNameLabel}
              required
              value={schoolName}
              onChange={handleSchoolNameInput}
              options={schoolNameOptions}
              optionMeta={schoolCodeByName}
              loading={loadingSchools}
              placeholder={
                region
                  ? lang === 'sw'
                    ? 'Chagua au tafuta shule...'
                    : 'Select or search school...'
                  : lang === 'sw'
                    ? 'Chagua mkoa kwanza au andika jina...'
                    : 'Select region first or type name...'
              }
              searchPlaceholder={
                lang === 'sw'
                  ? 'Tafuta jina la shule au namba PS...'
                  : 'Search school name or PS code...'
              }
              emptyText={
                lang === 'sw'
                  ? 'Shule mpya — bonyeza "Tumia" kuendelea'
                  : 'New school — click "Use" to continue'
              }
              allowCustom
              lang={lang}
            />

            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>{t.adminHub.regNoLabel}</span>
              <input
                type="text"
                value={regNo}
                onChange={(e) => setRegNo(withUppercaseTarget(e))}
                placeholder="PS0304012"
                className="h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono uppercase text-slate-900 focus:border-[#026C52] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>{t.adminHub.headNameLabel}</span>
              <input
                type="text"
                value={headName}
                onChange={(e) => setHeadName(withUppercaseTarget(e))}
                placeholder={lang === 'sw' ? 'Ingiza jina la Mwalimu Mkuu' : 'Enter head teacher name'}
                className="h-10 rounded-lg border border-slate-300 px-3 text-sm uppercase placeholder:normal-case text-slate-900 focus:border-[#026C52] focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>{t.adminHub.headPhoneLabel}</span>
              <input
                type="tel"
                inputMode="tel"
                value={headPhone}
                onChange={(e) => setHeadPhone(e.target.value)}
                placeholder="Mfano: 0712345678 (tarakimu 10)"
                className="h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono placeholder:font-sans text-slate-900 focus:border-[#026C52] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:col-span-2 lg:col-span-1">
              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>{t.adminHub.schoolUsernameLabel} *</span>
                <input
                  type="email"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={schoolUsername}
                  onChange={(e) => setSchoolUsername(e.target.value)}
                  placeholder="Mfano: gmkolokoti2016@gmail.com"
                  className="h-10 rounded-lg border border-slate-300 px-3 text-xs font-mono text-slate-900 focus:border-[#026C52] focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>{t.adminHub.schoolPasswordLabel} *</span>
                <div className="relative">
                  <input
                    type={showSchoolPass ? 'text' : 'password'}
                    required
                    value={schoolPassword}
                    onChange={(e) => setSchoolPassword(e.target.value)}
                    placeholder="Mfano: Shule@2026"
                    className="h-10 w-full rounded-lg border border-slate-300 pl-3 pr-8 text-xs font-mono text-slate-900 focus:border-[#026C52] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowSchoolPass((v) => !v)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showSchoolPass ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">
                  {lang === 'sw'
                    ? 'Lianze na herufi kubwa (A–Z), angalau herufi 6'
                    : 'Must start with capital letter (A–Z), min 6 chars'}
                </span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-emerald-900/50">
            <SignatureInput
              lang={lang}
              label={
                lang === 'sw'
                  ? 'Saini ya Mwalimu Mkuu (Chora / Pakia)'
                  : 'Head Teacher Signature (Draw / Upload)'
              }
              helperText={
                lang === 'sw'
                  ? 'Chora kwa kidole au kipanya, au pakia picha (PNG/JPG).'
                  : 'Draw with finger/mouse or upload PNG/JPG.'
              }
              value={headSignature}
              onChange={setHeadSignature}
            />
            <SignatureInput
              lang={lang}
              label={
                lang === 'sw'
                  ? 'Muhuri Rasmi wa Shule (PNG/JPG)'
                  : 'Official School Stamp (PNG/JPG)'
              }
              helperText={
                lang === 'sw'
                  ? 'Pakia picha ya muhuri rasmi wa shule (PNG yenye uwazi ni bora zaidi).'
                  : 'Upload official school stamp image (transparent PNG recommended).'
              }
              value={schoolStamp}
              onChange={setSchoolStamp}
              hideDraw
              maxWidth={360}
              maxHeight={360}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowCreateSchool(false)}
              className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
            >
              {t.common.cancel}
            </button>
            <button
              type="submit"
              disabled={creatingSchool}
              className="h-10 rounded-lg bg-[#026C52] dark:bg-[#10B981] px-5 text-xs font-bold text-white dark:text-[#032018] hover:bg-[#01543f] dark:hover:bg-[#34D399] disabled:opacity-50 cursor-pointer"
            >
              {t.adminHub.createSchoolSubmit}
            </button>
          </div>
        </form>
      )}

      {/* Stacked Sections: Registered Schools + Staff & Roles Manager */}
      <div className="space-y-6">
        {/* Registered Schools */}
        <section className="robema-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-emerald-900/50 flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-bold text-[#0F2942] dark:text-white">
              {t.adminHub.kpiSchools}
            </h3>
            <div className="flex flex-wrap items-center gap-2 flex-1 justify-end">
              <button
                type="button"
                onClick={() => setShowTrash((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  trashedSchools.length > 0 || showTrash
                    ? 'border-amber-400/70 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
                    : 'border-slate-300 dark:border-emerald-800 bg-white dark:bg-[#081F1A] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#0D2B24]'
                }`}
              >
                <Archive className="h-3.5 w-3.5" />
                <span>
                  {t.adminHub.trashToggleBtn} ({trashedSchools.length})
                </span>
              </button>
              <div className="relative min-w-[200px] flex-1 max-w-sm">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.adminHub.searchSchools}
                  className="h-9 w-full rounded-xl border border-slate-300 pl-9 pr-3 text-xs text-slate-900 focus:border-[#026C52] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {filteredSchools.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {t.adminHub.noSchools}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-emerald-900/40">
              {filteredSchools.map((sch) => {
                const isManaging = sch.id === managingSchoolId;
                const isActiveWorkspace = sch.id === activeSchoolId;
                const isExpanded = expandedSchoolId === sch.id || editingSchoolId === sch.id;
                return (
                  <div
                    key={sch.id}
                    className={`transition-colors ${
                      isExpanded
                        ? 'bg-emerald-50/40 dark:bg-emerald-950/25'
                        : isManaging
                          ? 'bg-emerald-50/20 dark:bg-emerald-950/15'
                          : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (isExpanded) {
                          if (editingSchoolId === sch.id) setEditingSchoolId(null);
                          setExpandedSchoolId(null);
                        } else {
                          if (managingSchoolId !== sch.id) {
                            setStaffList([]);
                            setSchoolSubjects([]);
                            setShowAddUser(false);
                            setEditUserTarget(null);
                            setEditUserNewPassword('');
                            setEditingSchoolId(null);
                          }
                          setManagingSchoolId(sch.id);
                          setExpandedSchoolId(sch.id);
                        }
                      }}
                      aria-expanded={isExpanded}
                      className="w-full px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-slate-50/80 dark:hover:bg-emerald-950/35 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Building2 className="h-4 w-4 shrink-0 text-[#026C52] dark:text-emerald-400" />
                        <h4 className="font-extrabold text-sm sm:text-base text-[#0F2942] dark:text-white tracking-tight truncate">
                          {sch.name}
                        </h4>
                      </div>
                      <ChevronDown
                        className={`h-4 w-4 shrink-0 text-slate-400 dark:text-emerald-300/80 transition-transform duration-200 ${
                          isExpanded ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isExpanded && (
                    <div className="px-5 pb-5 pt-1 space-y-3.5 border-t border-slate-100/80 dark:border-emerald-900/35">
                      <div className="flex flex-wrap items-start justify-between gap-3 pt-2">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide border ${
                                sch.active
                                  ? 'border-emerald-300 dark:border-emerald-400/50 bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300'
                                  : 'border-rose-300 dark:border-rose-400/50 bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300'
                              }`}
                            >
                              {sch.active ? t.adminHub.activeStatus : t.adminHub.suspendedStatus}
                            </span>
                            {isActiveWorkspace && (
                              <span className="inline-flex rounded-full bg-[#1D7AFC] px-2.5 py-0.5 text-[10px] font-semibold text-white shadow-[0_0_12px_-3px_rgba(29,122,252,0.5)]">
                                {t.adminHub.activeSchoolBanner}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                            {[
                              sch.ward ? `${t.adminHub.wardPrefix}: ${sch.ward}` : '',
                              sch.council,
                              sch.region,
                              sch.regNo,
                              sch.headPhone ? `${lang === 'sw' ? 'Simu' : 'Phone'}: ${sch.headPhone}` : '',
                            ]
                              .filter(Boolean)
                              .join(' • ') || '—'}
                          </p>
                        </div>

                        <div className="text-xs font-mono tabular-nums flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
                          <span>
                            <strong className="text-[#026C52] dark:text-[#22D3EE]">{sch.studentCount}</strong>{' '}
                            {t.dash.studentsWord}
                          </span>
                          <span className="text-slate-400">•</span>
                          <span>
                            <strong className="text-[#026C52] dark:text-[#22D3EE]">{sch.userCount}</strong>{' '}
                            {t.adminHub.usersWord}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectSchoolWorkspace(sch.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D7AFC] hover:bg-[#1666D6] px-3.5 py-2 text-xs font-semibold text-white shadow-[0_0_16px_-4px_rgba(29,122,252,0.5)] transition-all cursor-pointer"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          <span>{t.adminHub.openWorkspace}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            editingSchoolId === sch.id
                              ? setEditingSchoolId(null)
                              : startEditSchool(sch)
                          }
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                            editingSchoolId === sch.id
                              ? 'bg-[#D4A438] text-[#14110A] ring-2 ring-amber-300/60'
                              : 'bg-[#B78B28] hover:bg-[#C99A32] text-[#14110A]'
                          }`}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          <span>{lang === 'sw' ? 'Hariri Taarifa' : 'Edit Info'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleSchoolActive(sch)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/60 bg-amber-50 dark:bg-[#2B200B] px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-[#3A2B0E] transition-colors cursor-pointer"
                        >
                          {sch.active ? (
                            <>
                              <PauseCircle className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                              <span>{t.adminHub.suspendBtn}</span>
                            </>
                          ) : (
                            <>
                              <PlayCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>{t.adminHub.activateBtn}</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => setDeleteSchoolTarget(sch)}
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-300 dark:border-rose-500/50 bg-rose-50 dark:bg-rose-950/40 p-2 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/55 ml-auto transition-colors cursor-pointer"
                          title={t.common.delete}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>

                    {editingSchoolId === sch.id && (
                      <form
                        onSubmit={(e) => handleSaveEditSchool(e, sch)}
                        className="mt-2 rounded-xl border border-emerald-200 dark:border-emerald-700/60 bg-emerald-50/40 dark:bg-[#061C17] p-4 space-y-3"
                      >
                        <div className="text-xs font-bold text-[#0F2942] dark:text-emerald-300">
                          {lang === 'sw' ? 'Hariri Taarifa za Shule' : 'Edit School Info'}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            <span>{t.adminHub.regionLabel}</span>
                            <input
                              type="text"
                              value={editRegion}
                              onChange={(e) => setEditRegion(withUppercaseTarget(e))}
                              placeholder={lang === 'sw' ? 'Ingiza jina la mkoa' : 'Enter region name'}
                              className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs uppercase placeholder:normal-case text-slate-900 focus:border-[#026C52] focus:outline-none"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            <span>{lang === 'sw' ? 'Aina ya Halmashauri' : 'Council Type'}</span>
                            <select
                              value={editCouncilType}
                              onChange={(e) => setEditCouncilType(e.target.value as CouncilKind)}
                              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-900 focus:border-[#026C52] focus:outline-none"
                            >
                              <option value="WILAYA">
                                {lang === 'sw' ? 'WILAYA (Halmashauri ya Wilaya)' : 'DISTRICT (Wilaya)'}
                              </option>
                              <option value="MANISPAA">
                                {lang === 'sw' ? 'MANISPAA (Halmashauri ya Manispaa)' : 'MUNICIPAL (Manispaa)'}
                              </option>
                            </select>
                          </label>
                          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            <span>
                              {editCouncilType === 'MANISPAA'
                                ? lang === 'sw'
                                  ? 'Jina la Manispaa'
                                  : 'Municipality Name'
                                : lang === 'sw'
                                  ? 'Jina la Wilaya'
                                  : 'District Name'}
                            </span>
                            <input
                              type="text"
                              value={editCouncil.replace(
                                /^HALMASHAURI\s+YA\s+(?:WILAYA|MANISPAA)\s+(?:YA\s+)?/i,
                                ''
                              )}
                              onChange={(e) => setEditCouncil(withUppercaseTarget(e))}
                              placeholder={
                                editCouncilType === 'MANISPAA'
                                  ? lang === 'sw'
                                    ? 'Ingiza jina la manispaa'
                                    : 'Enter municipality name'
                                  : lang === 'sw'
                                    ? 'Ingiza jina la wilaya'
                                    : 'Enter district name'
                              }
                              className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs uppercase placeholder:normal-case text-slate-900 focus:border-[#026C52] focus:outline-none"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            <span>{t.adminHub.wardLabel} *</span>
                            <input
                              type="text"
                              required
                              value={editWard}
                              onChange={(e) => setEditWard(withUppercaseTarget(e))}
                              placeholder={lang === 'sw' ? 'Ingiza jina la kata' : 'Enter ward name'}
                              className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs uppercase placeholder:normal-case text-slate-900 focus:border-[#026C52] focus:outline-none"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            <span>{t.adminHub.schoolNameLabel} *</span>
                            <input
                              type="text"
                              required
                              value={editName}
                              onChange={(e) => setEditName(withUppercaseTarget(e))}
                              placeholder={
                                lang === 'sw'
                                  ? 'Ingiza jina la shule'
                                  : 'Enter school name'
                              }
                              className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs uppercase placeholder:normal-case text-slate-900 focus:border-[#026C52] focus:outline-none"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            <span>{t.adminHub.regNoLabel}</span>
                            <input
                              type="text"
                              value={editRegNo}
                              onChange={(e) => setEditRegNo(withUppercaseTarget(e))}
                              placeholder="PS1103034"
                              className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-mono uppercase placeholder:normal-case placeholder:font-sans text-slate-900 focus:border-[#026C52] focus:outline-none"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                            <span>{t.adminHub.headPhoneLabel}</span>
                            <input
                              type="tel"
                              inputMode="tel"
                              value={editHeadPhone}
                              onChange={(e) => setEditHeadPhone(e.target.value)}
                              placeholder="0712 345 678"
                              className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-mono placeholder:font-sans text-slate-900 focus:border-[#026C52] focus:outline-none"
                            />
                          </label>
                          <label className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200 sm:col-span-2 lg:col-span-3">
                            <span>{t.adminHub.headNameLabel}</span>
                            <input
                              type="text"
                              value={editHeadName}
                              onChange={(e) => setEditHeadName(withUppercaseTarget(e))}
                              placeholder={lang === 'sw' ? 'Ingiza jina la Mwalimu Mkuu' : 'Enter head teacher name'}
                              className="h-9 rounded-lg border border-slate-300 px-2.5 text-xs uppercase placeholder:normal-case text-slate-900 focus:border-[#026C52] focus:outline-none"
                            />
                          </label>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-200 dark:border-emerald-900/50">
                          <SignatureInput
                            lang={lang}
                            label={
                              lang === 'sw'
                                ? 'Saini ya Mwalimu Mkuu'
                                : 'Head Teacher Signature'
                            }
                            value={editHeadSignature}
                            onChange={setEditHeadSignature}
                          />
                          <SignatureInput
                            lang={lang}
                            label={
                              lang === 'sw'
                                ? 'Muhuri Rasmi wa Shule'
                                : 'Official School Stamp'
                            }
                            value={editSchoolStamp}
                            onChange={setEditSchoolStamp}
                            hideDraw
                            maxWidth={360}
                            maxHeight={360}
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingSchoolId(null)}
                            className="h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                          >
                            {t.common.cancel}
                          </button>
                          <button
                            type="submit"
                            disabled={savingEditSchool}
                            className="h-8 rounded-lg bg-[#026C52] dark:bg-[#10B981] px-3.5 text-xs font-bold text-white dark:text-[#032018] hover:bg-[#01543f] disabled:opacity-50 cursor-pointer"
                          >
                            {t.common.save}
                          </button>
                        </div>
                      </form>
                    )}

                      {/* Embedded School Staff & Roles Manager inside this school */}
                      <div className="rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-white/70 dark:bg-[#051814]/80 overflow-hidden">
                        <div className="px-4 py-3 border-b border-slate-200 dark:border-emerald-900/50 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <Users className="h-4 w-4 text-[#026C52] dark:text-emerald-400 shrink-0" />
                            <div>
                              <h5 className="text-sm font-bold text-[#0F2942] dark:text-white leading-tight">
                                {t.adminHub.usersTitle}
                              </h5>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 uppercase tracking-wide">
                                {sch.name}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const nextOpen = !showAddUser;
                              setManagingSchoolId(sch.id);
                              setShowAddUser(nextOpen);
                              if (nextOpen) {
                                setEditUserTarget(null);
                                setUserSchoolStamp(undefined);
                                if (!userPassword) {
                                  setUserPassword(makeCapitalStartPassword(sch.name));
                                }
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#7C3AED] to-[#A855F7] px-3.5 py-1.5 text-xs font-bold text-white shadow-[0_0_18px_-4px_rgba(168,85,247,0.55)] hover:brightness-110 transition-all cursor-pointer"
                          >
                            <UserPlus className="h-3.5 w-3.5" />
                            <span>{t.adminHub.addUserBtn}</span>
                          </button>
                        </div>

                        <div className="p-4 space-y-3.5">
                          <p className="text-xs text-slate-600 dark:text-emerald-200/80 bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/50 rounded-lg px-3 py-2">
                            {lang === 'sw'
                              ? 'Bofya "Hariri Taarifa" kwenye kadi ya Mkuu wa Shule au Mwalimu yeyote ili kubadilisha jina, barua pepe, nenosiri, cheo, madarasa, masomo au ruhusa zake.'
                              : 'Click "Edit Details" on any Head Teacher or Teacher card to update their name, email, password, role, classes, subjects, or permissions.'}
                          </p>

                          {/* Add Staff Account Form */}
                          {showAddUser && managingSchoolId === sch.id && (
                            <form
                              onSubmit={handleCreateUser}
                              className="rounded-xl border border-slate-200 dark:border-purple-400/35 bg-slate-50/80 dark:bg-[#081A17] p-4 space-y-3"
                            >
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                  <span>{t.adminHub.fullNameLabel} *</span>
                                  <input
                                    type="text"
                                    required
                                    value={userFullName}
                                    onChange={(e) => {
                                      const upper = withUppercaseTarget(e);
                                      setUserFullName(upper);
                                      if (!userPassword && upper.trim().length >= 3) {
                                        setUserPassword(makeCapitalStartPassword(upper));
                                      }
                                    }}
                                    placeholder={lang === 'sw' ? 'Mfano: MWL. ASHA JUMA' : 'e.g. TR. ASHA JUMA'}
                                    className="h-9 rounded-lg border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-2.5 text-xs uppercase placeholder:normal-case text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                                  />
                                </label>

                                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                  <span>{t.adminHub.roleLabel} *</span>
                                  <select
                                    value={userRole}
                                    onChange={(e) =>
                                      setUserRole(e.target.value as Exclude<UserRole, 'super_admin'>)
                                    }
                                    className="h-9 rounded-lg border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-2.5 text-xs text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                                  >
                                    <option value="head_teacher">{t.roles.head_teacher}</option>
                                    <option value="class_teacher">{t.roles.class_teacher}</option>
                                    <option value="subject_teacher">{t.roles.subject_teacher}</option>
                                  </select>
                                </label>

                                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                  <span>{t.usernameLabel} *</span>
                                  <input
                                    type="email"
                                    required
                                    autoCapitalize="none"
                                    autoCorrect="off"
                                    spellCheck={false}
                                    value={userUsername}
                                    onChange={(e) => setUserUsername(e.target.value)}
                                    placeholder="Mfano: gmkolokoti2016@gmail.com"
                                    className="h-9 rounded-lg border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                                  />
                                </label>

                                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                  <span>{t.adminHub.schoolPasswordLabel} *</span>
                                  <input
                                    type="text"
                                    required
                                    value={userPassword}
                                    onChange={(e) => setUserPassword(e.target.value)}
                                    placeholder="Mfano: Mwalimu@2026"
                                    className="h-9 rounded-lg border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                                  />
                                </label>

                                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 sm:col-span-2">
                                  <span>{t.adminHub.phoneLabel}</span>
                                  <input
                                    type="tel"
                                    inputMode="tel"
                                    value={userPhone}
                                    onChange={(e) => setUserPhone(e.target.value)}
                                    placeholder="Mfano: 0712345678 (tarakimu 10)"
                                    className="h-9 rounded-lg border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-2.5 text-xs font-mono placeholder:font-sans text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                                  />
                                </label>
                              </div>

                              {userRole === 'class_teacher' && (
                                <div className="space-y-1.5">
                                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                                    {t.adminHub.assignedClassesLabel}
                                  </span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {CLASSES.map((cls) => {
                                      const active = userClasses.includes(cls);
                                      return (
                                        <button
                                          key={cls}
                                          type="button"
                                          onClick={() => toggleClassChip(cls)}
                                          className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                                            active
                                              ? 'border-[#026C52] dark:border-emerald-400 bg-[#026C52] dark:bg-emerald-500 text-white dark:text-[#032018]'
                                              : 'border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#061311] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0B221D]'
                                          }`}
                                        >
                                          {cls}
                                        </button>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {userRole === 'subject_teacher' && (
                                <div className="space-y-3">
                                  <SubjectAssignmentPicker
                                    lang={lang}
                                    subjects={schoolSubjects}
                                    value={userSubjectAssignments}
                                    onChange={setUserSubjectAssignments}
                                    subjectsNeedSetupText={t.adminHub.subjectsNeedSetup}
                                  />
                                  <HomeroomClassPicker
                                    lang={lang}
                                    value={userHomeroomClasses}
                                    onChange={setUserHomeroomClasses}
                                  />
                                </div>
                              )}

                              {userRole === 'head_teacher' && (
                                <HomeroomClassPicker
                                  lang={lang}
                                  value={userHomeroomClasses}
                                  onChange={setUserHomeroomClasses}
                                  title={
                                    lang === 'sw'
                                      ? 'Pia ni Mwalimu wa Darasa? (hiari)'
                                      : 'Also a Class Teacher? (optional)'
                                  }
                                  description={
                                    lang === 'sw'
                                      ? 'Kama Mwalimu Mkuu huyu pia anasimamia darasa (mfano Darasa la VII), chagua hapa ili jina na saini yake vionekane pia kwenye sehemu ya Mwalimu wa Darasa katika ripoti za darasa hilo.'
                                      : 'If this Head Teacher also leads a class (e.g. Class VII), select it here so their name and signature also appear on the Class Teacher line of reports for that class.'
                                  }
                                />
                              )}

                              <label className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer pt-1">
                                <input
                                  type="checkbox"
                                  checked={userCanEnterMarks}
                                  onChange={(e) => setUserCanEnterMarks(e.target.checked)}
                                  className="mt-0.5 h-4 w-4 accent-[#10B981]"
                                />
                                <span>{t.adminHub.allowMarkEntry}</span>
                              </label>

                              <div className="pt-2 border-t border-slate-200 dark:border-emerald-900/50 space-y-3">
                                <SignatureInput
                                  lang={lang}
                                  label={
                                    lang === 'sw'
                                      ? 'Saini ya Mwalimu (Chora / Pakia)'
                                      : 'Teacher Signature (Draw / Upload)'
                                  }
                                  helperText={
                                    lang === 'sw'
                                      ? 'Chora kwa kidole au kipanya — itatumika moja kwa moja kwenye Ripoti ya Mwanafunzi.'
                                      : 'Draw with finger or mouse — automatically used on Student Reports.'
                                  }
                                  value={userSignature}
                                  onChange={setUserSignature}
                                />
                                {userRole === 'head_teacher' && (
                                  <SignatureInput
                                    lang={lang}
                                    hideDraw
                                    maxWidth={360}
                                    maxHeight={360}
                                    previewClassName="h-12 max-w-[120px] object-contain"
                                    label={
                                      lang === 'sw'
                                        ? 'Muhuri Rasmi wa Shule (Pakia PNG/JPG)'
                                        : 'Official School Stamp (Upload PNG/JPG)'
                                    }
                                    helperText={
                                      lang === 'sw'
                                        ? 'Pakia picha ya muhuri wa shule — itatokea moja kwa moja kwenye Ripoti ya Mwanafunzi.'
                                        : 'Upload the official school stamp — it appears automatically on Student Reports.'
                                    }
                                    value={userSchoolStamp}
                                    onChange={setUserSchoolStamp}
                                  />
                                )}
                              </div>

                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setShowAddUser(false)}
                                  className="h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                                >
                                  {t.common.cancel}
                                </button>
                                <button
                                  type="submit"
                                  disabled={creatingUser}
                                  className="h-8 rounded-lg bg-[#026C52] dark:bg-[#10B981] px-4 text-xs font-bold text-white dark:text-[#032018] hover:bg-[#01543f] disabled:opacity-50 cursor-pointer"
                                >
                                  {t.common.save}
                                </button>
                              </div>
                            </form>
                          )}

                          {/* Staff List */}
                          {loadingStaff || managingSchoolId !== sch.id ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-5">
                              {t.loadingApp}
                            </p>
                          ) : staffList.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-5">
                              {t.adminHub.noUsersYet}
                            </p>
                          ) : (
                            <div className="space-y-3">
                              {staffList.map((u) => {
                                const isEditingThisUser = editUserTarget?.id === u.id;
                                return (
                                  <div
                                    key={u.id}
                                    className={`rounded-xl border p-4 space-y-2.5 ${
                                      isEditingThisUser
                                        ? 'border-[#026C52] dark:border-amber-400/70 bg-emerald-50/40 dark:bg-[#08221D]'
                                        : 'border-slate-200 dark:border-emerald-500/25 bg-slate-50/70 dark:bg-[#061915]'
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                      <div className="min-w-0 space-y-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <span className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
                                            {u.fullName}
                                          </span>
                                          <span className="text-slate-400 dark:text-slate-500">—</span>
                                          <span className="rounded-md border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#0B2620] px-2 py-0.5 text-[11px] font-semibold text-[#0F2942] dark:text-emerald-200">
                                            {u.role === 'subject_teacher'
                                              ? (() => {
                                                  const summary = formatSubjectAssignmentSummary(
                                                    u,
                                                    subjNameMap,
                                                    lang
                                                  );
                                                  return summary
                                                    ? `${t.roles[u.role]} — ${summary}`
                                                    : t.roles[u.role];
                                                })()
                                              : t.roles[u.role]}
                                          </span>
                                          {!u.active && (
                                            <span className="rounded-md border border-rose-300 dark:border-rose-500/50 bg-rose-100 dark:bg-rose-950/60 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                                              {t.adminHub.suspendedStatus}
                                            </span>
                                          )}
                                        </div>

                                        {u.role === 'head_teacher' &&
                                          Array.isArray(u.homeroomClasses) &&
                                          u.homeroomClasses.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5">
                                              <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-500/45 bg-emerald-50 dark:bg-emerald-950/45 px-2 py-0.5 text-[11px] font-bold text-[#026C52] dark:text-emerald-300">
                                                {t.roles.class_teacher}: {u.homeroomClasses.join(', ')}
                                              </span>
                                            </div>
                                          )}
                                        {u.role === 'class_teacher' && (
                                          <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-2">
                                            <span>
                                              {t.context.classLabel}:{' '}
                                              <strong className="text-slate-800 dark:text-slate-100">
                                                {u.assignedClasses.join(', ') || '—'}
                                              </strong>
                                            </span>
                                          </div>
                                        )}
                                        {u.role === 'subject_teacher' && (
                                          <div className="flex flex-wrap gap-1.5">
                                            {Array.isArray(u.homeroomClasses) &&
                                              u.homeroomClasses.length > 0 && (
                                                <span className="inline-flex items-center gap-1 rounded-md border border-emerald-300 dark:border-emerald-500/45 bg-emerald-50 dark:bg-emerald-950/45 px-2 py-0.5 text-[11px] font-bold text-[#026C52] dark:text-emerald-300">
                                                  {t.roles.class_teacher}: {u.homeroomClasses.join(', ')}
                                                </span>
                                              )}
                                            {getSubjectAssignmentBadges(u, subjNameMap, lang).map(
                                              (badge, i) => (
                                                <span
                                                  key={`${badge.classesText}-${i}`}
                                                  className="inline-flex items-center gap-1 rounded-md border border-cyan-200 dark:border-cyan-500/35 bg-cyan-50/70 dark:bg-cyan-950/35 px-2 py-0.5 text-[11px] text-slate-700 dark:text-cyan-100"
                                                >
                                                  <strong className="font-bold text-[#0F2942] dark:text-cyan-300">
                                                    {badge.classesText}:
                                                  </strong>
                                                  <span className="uppercase">{badge.subjectsText}</span>
                                                </span>
                                              )
                                            )}
                                          </div>
                                        )}

                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono">
                                          <span className="text-[#026C52] dark:text-[#22D3EE] select-all">
                                            {u.username}
                                          </span>
                                          {u.phone && (
                                            <span className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 select-all">
                                              <Phone className="h-3 w-3 text-[#026C52] dark:text-emerald-400" />
                                              {u.phone}
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="flex items-center gap-2 shrink-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            isEditingThisUser
                                              ? (setEditUserTarget(null), setEditUserNewPassword(''))
                                              : startEditUser(u)
                                          }
                                          title={t.adminHub.editUserBtn}
                                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/60 bg-amber-50 dark:bg-[#2B200B] px-3 py-1.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-[#3A2B0E] transition-colors cursor-pointer"
                                        >
                                          <Pencil className="h-3 w-3 hidden sm:inline" />
                                          <span>{isEditingThisUser ? t.common.cancel : t.adminHub.editUserBtn}</span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => setDeleteUserTarget(u)}
                                          className="inline-flex items-center rounded-lg border border-rose-300 dark:border-rose-500/50 bg-rose-50 dark:bg-rose-950/45 p-1.5 text-rose-700 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/55 transition-colors cursor-pointer"
                                          title={t.common.delete}
                                        >
                                          <Trash2 className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </div>

                                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-200/80 dark:border-emerald-900/50">
                                      <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                                        <input
                                          type="checkbox"
                                          checked={u.canEnterMarks}
                                          onChange={(e) =>
                                            handleToggleUserFlag(u, 'canEnterMarks', e.target.checked)
                                          }
                                          className="h-4 w-4 rounded accent-[#22C55E]"
                                        />
                                        <span>
                                          {u.canEnterMarks
                                            ? lang === 'sw'
                                              ? 'Anaweza Kuingiza Alama'
                                              : 'Can Enter Marks'
                                            : lang === 'sw'
                                            ? 'Anaona & Kuchapisha Tu (Hawezi Kuhariri)'
                                            : 'Print & View Only (Read-Only)'}
                                        </span>
                                      </label>

                                      <button
                                        type="button"
                                        onClick={() => handleToggleUserFlag(u, 'active', !u.active)}
                                        className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                                      >
                                        {u.active ? t.adminHub.suspendBtn : t.adminHub.activateBtn}
                                      </button>
                                    </div>

                                    {isEditingThisUser && editUserTarget && (
                                      <form
                                        onSubmit={handleSaveEditUser}
                                        className="mt-2 rounded-xl border border-[#026C52] dark:border-amber-400/50 bg-white/95 dark:bg-[#0A221D] p-4 space-y-3"
                                      >
                                        <div className="text-xs font-bold text-[#0F2942] dark:text-amber-300">
                                          {lang === 'sw' ? 'Hariri Taarifa za Mtumiaji' : 'Edit User Details'}: {editUserTarget.fullName}
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                            <span>{t.adminHub.fullNameLabel} *</span>
                                            <input
                                              type="text"
                                              required
                                              value={editUserFullName}
                                              onChange={(e) => setEditUserFullName(withUppercaseTarget(e))}
                                              className="h-9 rounded-lg border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-2.5 text-xs uppercase text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                                            />
                                          </label>

                                          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                            <span>{t.adminHub.roleLabel} *</span>
                                            <select
                                              value={editUserRole}
                                              onChange={(e) =>
                                                setEditUserRole(e.target.value as Exclude<UserRole, 'super_admin'>)
                                              }
                                              className="h-9 rounded-lg border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-2.5 text-xs text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                                            >
                                              <option value="head_teacher">{t.roles.head_teacher}</option>
                                              <option value="class_teacher">{t.roles.class_teacher}</option>
                                              <option value="subject_teacher">{t.roles.subject_teacher}</option>
                                            </select>
                                          </label>

                                          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                            <span>{t.usernameLabel} *</span>
                                            <input
                                              type="email"
                                              required
                                              autoCapitalize="none"
                                              autoCorrect="off"
                                              spellCheck={false}
                                              value={editUserUsername}
                                              onChange={(e) => setEditUserUsername(e.target.value)}
                                              className="h-9 rounded-lg border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                                            />
                                          </label>

                                          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                            <span>
                                              {lang === 'sw'
                                                ? 'Nenosiri Jipya (hiari kama hubadili)'
                                                : 'New Password (optional)'}
                                            </span>
                                            <input
                                              type="text"
                                              value={editUserNewPassword}
                                              onChange={(e) => setEditUserNewPassword(e.target.value)}
                                              placeholder={
                                                lang === 'sw' ? 'Acha wazi kama hubadili' : 'Leave blank to keep current'
                                              }
                                              className="h-9 rounded-lg border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                                            />
                                          </label>

                                          <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 sm:col-span-2">
                                            <span>{t.adminHub.phoneLabel}</span>
                                            <input
                                              type="tel"
                                              inputMode="tel"
                                              value={editUserPhone}
                                              onChange={(e) => setEditUserPhone(e.target.value)}
                                              placeholder="Mfano: 0712345678 (tarakimu 10)"
                                              className="h-9 rounded-lg border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-2.5 text-xs font-mono placeholder:font-sans text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                                            />
                                          </label>
                                        </div>

                                        {editUserRole === 'class_teacher' && (
                                          <div className="space-y-1.5">
                                            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                                              {t.adminHub.assignedClassesLabel}
                                            </span>
                                            <div className="flex flex-wrap gap-1.5">
                                              {CLASSES.map((cls) => {
                                                const active = editUserClasses.includes(cls);
                                                return (
                                                  <button
                                                    key={cls}
                                                    type="button"
                                                    onClick={() => toggleEditClassChip(cls)}
                                                    className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                                                      active
                                                        ? 'border-[#026C52] dark:border-emerald-400 bg-[#026C52] dark:bg-emerald-500 text-white dark:text-[#032018]'
                                                        : 'border-slate-300 dark:border-emerald-900 bg-white dark:bg-[#061311] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#0B221D]'
                                                    }`}
                                                  >
                                                    {cls}
                                                  </button>
                                                );
                                              })}
                                            </div>
                                          </div>
                                        )}

                                        {editUserRole === 'subject_teacher' && (
                                          <div className="space-y-3">
                                            <SubjectAssignmentPicker
                                              lang={lang}
                                              subjects={schoolSubjects}
                                              value={editUserSubjectAssignments}
                                              onChange={setEditUserSubjectAssignments}
                                              subjectsNeedSetupText={t.adminHub.subjectsNeedSetup}
                                            />
                                            <HomeroomClassPicker
                                              lang={lang}
                                              value={editUserHomeroomClasses}
                                              onChange={setEditUserHomeroomClasses}
                                            />
                                          </div>
                                        )}

                                        {editUserRole === 'head_teacher' && (
                                          <HomeroomClassPicker
                                            lang={lang}
                                            value={editUserHomeroomClasses}
                                            onChange={setEditUserHomeroomClasses}
                                            title={
                                              lang === 'sw'
                                                ? 'Pia ni Mwalimu wa Darasa? (hiari)'
                                                : 'Also a Class Teacher? (optional)'
                                            }
                                            description={
                                              lang === 'sw'
                                                ? 'Kama Mwalimu Mkuu huyu pia anasimamia darasa (mfano Darasa la VII), chagua hapa ili jina na saini yake vionekane pia kwenye sehemu ya Mwalimu wa Darasa katika ripoti za darasa hilo.'
                                                : 'If this Head Teacher also leads a class (e.g. Class VII), select it here so their name and signature also appear on the Class Teacher line of reports for that class.'
                                            }
                                          />
                                        )}

                                        <div className="flex flex-wrap items-center gap-4 pt-1">
                                          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                                            <input
                                              type="checkbox"
                                              checked={editUserCanEnterMarks}
                                              onChange={(e) => setEditUserCanEnterMarks(e.target.checked)}
                                              className="h-4 w-4 accent-[#10B981]"
                                            />
                                            <span>{t.adminHub.allowMarkEntry}</span>
                                          </label>
                                          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                                            <input
                                              type="checkbox"
                                              checked={editUserActive}
                                              onChange={(e) => setEditUserActive(e.target.checked)}
                                              className="h-4 w-4 accent-[#10B981]"
                                            />
                                            <span>{t.adminHub.activeStatus}</span>
                                          </label>
                                        </div>

                                        <div className="pt-2 border-t border-slate-200 dark:border-emerald-900/50 space-y-3">
                                          <SignatureInput
                                            lang={lang}
                                            label={
                                              lang === 'sw'
                                                ? 'Saini ya Mwalimu (Chora / Pakia)'
                                                : 'Teacher Signature (Draw / Upload)'
                                            }
                                            value={editUserSignature}
                                            onChange={setEditUserSignature}
                                          />
                                          {editUserRole === 'head_teacher' && (
                                            <SignatureInput
                                              lang={lang}
                                              hideDraw
                                              maxWidth={360}
                                              maxHeight={360}
                                              previewClassName="h-12 max-w-[120px] object-contain"
                                              label={
                                                lang === 'sw'
                                                  ? 'Muhuri Rasmi wa Shule (Pakia PNG/JPG)'
                                                  : 'Official School Stamp (Upload PNG/JPG)'
                                              }
                                              helperText={
                                                lang === 'sw'
                                                  ? 'Pakia picha ya muhuri wa shule — itatokea moja kwa moja kwenye Ripoti ya Mwanafunzi.'
                                                  : 'Upload the official school stamp — it appears automatically on Student Reports.'
                                              }
                                              value={editUserSchoolStamp}
                                              onChange={(val) => {
                                                setEditUserSchoolStamp(val);
                                                setEditUserStampTouched(true);
                                              }}
                                            />
                                          )}
                                        </div>

                                        <div className="flex justify-end gap-2">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setEditUserTarget(null);
                                              setEditUserNewPassword('');
                                            }}
                                            className="h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                                          >
                                            {t.common.cancel}
                                          </button>
                                          <button
                                            type="submit"
                                            disabled={savingEditUser}
                                            className="h-9 rounded-lg bg-[#026C52] dark:bg-[#10B981] px-4 text-xs font-bold text-white dark:text-[#032018] hover:bg-[#01543f] disabled:opacity-50 cursor-pointer"
                                          >
                                            {t.common.save}
                                          </button>
                                        </div>
                                      </form>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Temporarily Deleted Schools (Recoverable Recycle Bin) */}
        {(showTrash || trashedSchools.length > 0) && (
          <section className="robema-card overflow-hidden border border-amber-300/70 dark:border-amber-500/35">
            <div className="px-5 py-4 border-b border-amber-200/80 dark:border-amber-800/40 bg-amber-50/60 dark:bg-amber-950/25 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0F2942] dark:text-amber-200 flex items-center gap-2">
                  <Archive className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                  <span>
                    {t.adminHub.trashTitle} ({trashedSchools.length})
                  </span>
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {t.adminHub.trashSubtitle}
                </p>
              </div>
              {trashedSchools.length === 0 && (
                <button
                  type="button"
                  onClick={() => setShowTrash(false)}
                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                >
                  {t.common.closeMenu}
                </button>
              )}
            </div>

            {trashedSchools.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                {t.adminHub.trashEmpty}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-emerald-900/40">
                {trashedSchools.map((item) => (
                  <div
                    key={item.id}
                    className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 bg-amber-50/20 dark:bg-[#081713]"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-extrabold text-sm text-[#0F2942] dark:text-white">
                          {item.name}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          • {item.studentCount} {t.dash.studentsWord} • {item.userCount}{' '}
                          {t.adminHub.usersWord}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {[
                          item.ward ? `${t.adminHub.wardPrefix}: ${item.ward}` : '',
                          item.council,
                          item.region,
                          item.regNo,
                        ]
                          .filter(Boolean)
                          .join(' • ') || '—'}
                      </p>
                      <p className="text-[11px] text-amber-700 dark:text-amber-300/90">
                        {t.adminHub.deletedOnLabel}:{' '}
                        {item.deletedAt ? new Date(item.deletedAt).toLocaleString() : '—'}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={restoringSchoolId === item.id || deletingSchoolMode !== null}
                        onClick={() => void handleRestoreSchool(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#026C52] dark:bg-[#10B981] px-3.5 py-2 text-xs font-bold text-white dark:text-[#032018] hover:bg-[#01543f] dark:hover:bg-[#34D399] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <RotateCcw
                          className={`h-3.5 w-3.5 ${
                            restoringSchoolId === item.id ? 'animate-spin' : ''
                          }`}
                        />
                        <span>{t.adminHub.restoreSchoolBtn}</span>
                      </button>

                      <button
                        type="button"
                        disabled={deletingSchoolMode !== null || restoringSchoolId === item.id}
                        onClick={() => setPermanentTrashTarget(item)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 dark:border-rose-500/60 bg-rose-50 dark:bg-rose-950/45 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/55 disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.adminHub.deletePermBtn}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Delete School Choice Modal (Temporary vs Permanent) */}
      {deleteSchoolTarget &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 p-4 no-print"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-school-choice-title"
            onClick={() => {
              if (!deletingSchoolMode) setDeleteSchoolTarget(null);
            }}
          >
            <div
              className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-emerald-800/60 bg-white dark:bg-[#0B1916] p-6 shadow-2xl space-y-5"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3
                    id="delete-school-choice-title"
                    className="text-base font-extrabold text-slate-900 dark:text-white"
                  >
                    {t.adminHub.deleteChoiceTitle}: {deleteSchoolTarget.name}
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                    {t.adminHub.deleteChoiceSubtitle}
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                <div className="rounded-xl border border-amber-300/80 dark:border-amber-500/45 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-sm font-bold text-amber-900 dark:text-amber-200">
                      <Archive className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>{t.adminHub.deleteTempTitle}</span>
                    </div>
                    <p className="text-xs text-amber-900/80 dark:text-amber-200/80 leading-relaxed">
                      {t.adminHub.deleteTempDesc}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={deletingSchoolMode !== null}
                    onClick={() => void handleDeleteSchool(deleteSchoolTarget, 'temporary')}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{t.adminHub.deleteTempBtn}</span>
                  </button>
                </div>

                <div className="rounded-xl border border-rose-300/85 dark:border-rose-500/45 bg-rose-50/75 dark:bg-rose-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 text-sm font-bold text-rose-900 dark:text-rose-200">
                      <Trash2 className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />
                      <span>{t.adminHub.deletePermTitle}</span>
                    </div>
                    <p className="text-xs text-rose-900/80 dark:text-rose-200/80 leading-relaxed">
                      {t.adminHub.deletePermDesc}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={deletingSchoolMode !== null}
                    onClick={() => void handleDeleteSchool(deleteSchoolTarget, 'permanent')}
                    className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 px-3.5 py-2 text-xs font-bold text-white disabled:opacity-50 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{t.adminHub.deletePermBtn}</span>
                  </button>
                </div>
              </div>

              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  disabled={deletingSchoolMode !== null}
                  onClick={() => setDeleteSchoolTarget(null)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors cursor-pointer"
                >
                  {t.common.cancel}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      <ConfirmModal
        open={Boolean(permanentTrashTarget)}
        lang={lang}
        title={t.adminHub.deletePermConfirmTitle}
        message={
          permanentTrashTarget
            ? lang === 'sw'
              ? `Shule "${permanentTrashTarget.name}", akaunti zake zote, na matokeo yake yote vitafutwa kabisa kutoka kwenye hifadhi zote na hazitarudi tena.`
              : `School "${permanentTrashTarget.name}", all its accounts, and all its results will be permanently erased from all storage and can never be restored.`
            : ''
        }
        confirmLabel={t.adminHub.deletePermBtn}
        danger={true}
        onConfirm={() => {
          const target = permanentTrashTarget;
          setPermanentTrashTarget(null);
          if (target) void handleDeleteSchool(target, 'permanent');
        }}
        onCancel={() => setPermanentTrashTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteUserTarget)}
        lang={lang}
        title={t.common.delete}
        message={
          deleteUserTarget
            ? lang === 'sw'
              ? `Akaunti ya "${deleteUserTarget.fullName}" (${deleteUserTarget.username}) itafutwa.`
              : `Account "${deleteUserTarget.fullName}" (${deleteUserTarget.username}) will be removed.`
            : ''
        }
        confirmLabel={t.common.delete}
        danger={true}
        onConfirm={() => {
          const target = deleteUserTarget;
          setDeleteUserTarget(null);
          if (target) handleDeleteUser(target);
        }}
        onCancel={() => setDeleteUserTarget(null)}
      />
    </div>
  );
};
