import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  MoreVertical,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import {
  AuthUser,
  CLASSES,
  SchoolClass,
  SchoolStaffUser,
  SchoolSummary,
  SubjectItem,
  UserRole,
} from '../types/school';
import {
  isValidCapitalStartPassword,
  isValidEmail,
  isValidPhoneNumber,
  makeCapitalStartPassword,
  normalizeEmailInput,
  normalizePhoneInput,
} from '../utils/text';
import { ConfirmModal } from '../components/ConfirmModal';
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
  mergeAssignedWithHomeroom,
} from '../utils/assignments';

interface SuperAdminDirectoryEntry {
  id: string;
  username: string;
  fullName: string;
  phone?: string;
  role: 'super_admin';
  active: boolean;
  viaEnv?: boolean;
  createdAt?: string;
  lastLoginAt?: string;
}

interface AdminUsersPageProps {
  lang: Lang;
  authToken: string;
  schools: SchoolSummary[];
  currentUser: AuthUser;
  onRefreshSchools: () => Promise<void>;
  onOpenAdminCredentials: () => void;
  onVaultChanged?: () => void;
  onUserDeleted?: (userId: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type StatusFilter = 'all' | 'active' | 'disabled';

interface IssuedCredentialsBanner {
  title: string;
  schoolName: string;
  roleLabel: string;
  username: string;
  password: string;
  phone?: string;
}

function formatDateTime(iso?: string, lang: Lang = 'sw'): string {
  if (!iso) return lang === 'sw' ? 'Bado' : 'Never';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return lang === 'sw' ? 'Bado' : 'Never';
  return d.toLocaleString(lang === 'sw' ? 'sw-TZ' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export const AdminUsersPage: React.FC<AdminUsersPageProps> = ({
  lang,
  authToken,
  schools,
  currentUser,
  onRefreshSchools,
  onOpenAdminCredentials,
  onVaultChanged,
  onUserDeleted,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [superAdmin, setSuperAdmin] = useState<SuperAdminDirectoryEntry | null>(null);
  const [users, setUsers] = useState<SchoolStaffUser[]>([]);

  // Filters
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [schoolFilter, setSchoolFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');

  // Row action menu & busy states
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<SchoolStaffUser | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState('');
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [resetSubmitting, setResetSubmitting] = useState(false);

  // Edit teacher/user modal (name, phone, role, assignments, signature)
  const [editTarget, setEditTarget] = useState<SchoolStaffUser | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<Exclude<UserRole, 'super_admin'>>('class_teacher');
  const [editClasses, setEditClasses] = useState<SchoolClass[]>(['VII']);
  const [editSubjectAssignments, setEditSubjectAssignments] = useState<SubjectAssignmentMap>({});
  const [editHomeroomClasses, setEditHomeroomClasses] = useState<SchoolClass[]>([]);
  const [editCanEnterMarks, setEditCanEnterMarks] = useState(true);
  const [editSignature, setEditSignature] = useState<string | undefined>(undefined);
  const [editSchoolStamp, setEditSchoolStamp] = useState<string | undefined>(undefined);
  const [editStampTouched, setEditStampTouched] = useState(false);
  const [editSchoolSubjects, setEditSchoolSubjects] = useState<SubjectItem[]>([]);
  const [loadingEditSubjects, setLoadingEditSubjects] = useState(false);
  const [editSubmitting, setEditSubmitting] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<SchoolStaffUser | null>(null);

  // Issued credentials feedback card
  const [issuedCreds, setIssuedCreds] = useState<IssuedCredentialsBanner | null>(null);

  // Add user modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newSchoolId, setNewSchoolId] = useState<string>('');
  const [newFullName, setNewFullName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState<Exclude<UserRole, 'super_admin'>>('head_teacher');
  const [newPassword, setNewPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(true);
  const [newClasses, setNewClasses] = useState<SchoolClass[]>(['VII']);
  const [newSubjectAssignments, setNewSubjectAssignments] = useState<SubjectAssignmentMap>({
    VII: [],
  });
  const [newHomeroomClasses, setNewHomeroomClasses] = useState<SchoolClass[]>([]);
  const [newCanEnterMarks, setNewCanEnterMarks] = useState(false);
  const [newSignature, setNewSignature] = useState<string | undefined>(undefined);
  const [newSchoolStamp, setNewSchoolStamp] = useState<string | undefined>(undefined);
  const [schoolSubjects, setSchoolSubjects] = useState<SubjectItem[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);

  const loadDirectory = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      setLoadError('');
      try {
        const res = await fetch('/api/admin/users', {
          headers: { Authorization: `Bearer ${authToken}` },
          credentials: 'include',
        });
        const data = (await res.json()) as {
          superAdmin?: SuperAdminDirectoryEntry;
          users?: SchoolStaffUser[];
          error?: string;
        };
        if (!res.ok) {
          throw new Error(
            data.error ||
              (lang === 'sw'
                ? 'Imeshindikana kupakia orodha ya watumiaji.'
                : 'Failed to load user directory.')
          );
        }
        setSuperAdmin(data.superAdmin || null);
        setUsers(Array.isArray(data.users) ? data.users : []);
      } catch (err) {
        const message =
          err instanceof Error
            ? err.message
            : lang === 'sw'
              ? 'Hitilafu ya mtandao.'
              : 'Network error.';
        setLoadError(message);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [authToken, lang]
  );

  useEffect(() => {
    void loadDirectory(false);
  }, [loadDirectory]);

  const [subjectNameBySchool, setSubjectNameBySchool] = useState<Record<string, Map<string, string>>>({});
  useEffect(() => {
    const neededSchoolIds = Array.from(
      new Set(users.filter((u) => u.role === 'subject_teacher' && u.schoolId).map((u) => u.schoolId))
    ).filter((id) => !subjectNameBySchool[id]);
    if (neededSchoolIds.length === 0) return;
    let cancelled = false;
    void Promise.all(
      neededSchoolIds.map(async (schoolId) => {
        try {
          const res = await fetch(`/api/schools/${schoolId}/subjects`, {
            headers: { Authorization: `Bearer ${authToken}` },
            credentials: 'include',
          });
          if (!res.ok) return null;
          const data = (await res.json()) as { subjects?: SubjectItem[] };
          const map = new Map<string, string>();
          for (const sub of data.subjects || []) {
            map.set(sub.id, sub.name.toUpperCase());
          }
          return [schoolId, map] as const;
        } catch {
          return null;
        }
      })
    ).then((entries) => {
      if (cancelled) return;
      const updates: Record<string, Map<string, string>> = {};
      for (const entry of entries) {
        if (entry) updates[entry[0]] = entry[1];
      }
      if (Object.keys(updates).length > 0) {
        setSubjectNameBySchool((prev) => ({ ...prev, ...updates }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [users, authToken, subjectNameBySchool]);

  // Close row action dropdown when clicking outside or pressing Escape
  useEffect(() => {
    if (!openMenuId) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        menuContainerRef.current &&
        event.target instanceof Node &&
        !menuContainerRef.current.contains(event.target)
      ) {
        setOpenMenuId(null);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpenMenuId(null);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [openMenuId]);

  // Load subjects for target school when creating a subject teacher
  useEffect(() => {
    if (!showAddModal || !newSchoolId || newRole !== 'subject_teacher') {
      return;
    }
    let cancelled = false;
    setLoadingSubjects(true);
    fetch(`/api/schools/${newSchoolId}/subjects`, {
      headers: { Authorization: `Bearer ${authToken}` },
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : { subjects: [] }))
      .then((data: { subjects?: SubjectItem[] }) => {
        if (!cancelled) {
          setSchoolSubjects(Array.isArray(data.subjects) ? data.subjects : []);
        }
      })
      .catch(() => {
        if (!cancelled) setSchoolSubjects([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSubjects(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showAddModal, newSchoolId, newRole, authToken]);

  useEffect(() => {
    if (!editTarget || !editTarget.schoolId || editRole !== 'subject_teacher') {
      return;
    }
    let cancelled = false;
    setLoadingEditSubjects(true);
    fetch(`/api/schools/${editTarget.schoolId}/subjects`, {
      headers: { Authorization: `Bearer ${authToken}` },
      credentials: 'include',
    })
      .then((res) => (res.ok ? res.json() : { subjects: [] }))
      .then((data: { subjects?: SubjectItem[] }) => {
        if (!cancelled) {
          setEditSchoolSubjects(Array.isArray(data.subjects) ? data.subjects : []);
        }
      })
      .catch(() => {
        if (!cancelled) setEditSchoolSubjects([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingEditSubjects(false);
      });
    return () => {
      cancelled = true;
    };
  }, [editTarget, editRole, authToken]);

  const activeCount = useMemo(
    () => (superAdmin ? 1 : 0) + users.filter((u) => u.active).length,
    [superAdmin, users]
  );
  const disabledCount = useMemo(() => users.filter((u) => !u.active).length, [users]);
  const totalCount = (superAdmin ? 1 : 0) + users.length;

  const showSuperAdminRow = useMemo(() => {
    if (!superAdmin) return false;
    if (statusFilter === 'disabled') return false;
    if (schoolFilter !== 'all') return false;
    if (roleFilter !== 'all' && roleFilter !== 'super_admin') return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [superAdmin.username, superAdmin.fullName, superAdmin.phone || '', superAdmin.id]
      .join(' ')
      .toLowerCase()
      .includes(q);
  }, [superAdmin, statusFilter, schoolFilter, roleFilter, query]);

  const filteredStaff = useMemo(() => {
    const q = query.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter === 'active' && !u.active) return false;
      if (statusFilter === 'disabled' && u.active) return false;
      if (schoolFilter !== 'all' && u.schoolId !== schoolFilter) return false;
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (!q) return true;
      return [
        u.username,
        u.fullName,
        u.phone || '',
        u.schoolName || '',
        u.id,
        t.roles[u.role],
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [users, statusFilter, schoolFilter, roleFilter, query, t.roles]);

  const handleCopyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      onNotify(
        lang === 'sw' ? 'Imeshindikana kunakili maandishi.' : 'Could not copy text.',
        'error'
      );
    }
  };

  const handleToggleAccountActive = async (target: SchoolStaffUser) => {
    setOpenMenuId(null);
    const nextActive = !target.active;
    setBusyUserId(target.id);
    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({ active: nextActive }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: SchoolStaffUser;
        error?: string;
      };
      if (!res.ok) {
        onNotify(
          data.error ||
            (lang === 'sw'
              ? 'Imeshindikana kubadilisha hali ya akaunti.'
              : 'Failed to update account status.'),
          'error'
        );
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === target.id ? { ...u, active: nextActive } : u))
      );
      await onRefreshSchools();
      onVaultChanged?.();
      onNotify(
        nextActive
          ? lang === 'sw'
            ? `Akaunti ya ${target.fullName} imewashwa.`
            : `${target.fullName}'s account has been enabled.`
          : lang === 'sw'
            ? `Akaunti ya ${target.fullName} imezimwa.`
            : `${target.fullName}'s account has been disabled.`,
        'success'
      );
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setBusyUserId(null);
    }
  };

  const openResetPasswordModal = (target: SchoolStaffUser) => {
    setOpenMenuId(null);
    setResetTarget(target);
    setResetPasswordInput(makeCapitalStartPassword(target.fullName));
    setShowResetPassword(true);
  };

  const openEditUserModal = (target: SchoolStaffUser) => {
    setOpenMenuId(null);
    setEditTarget(target);
    setEditFullName(target.fullName);
    setEditPhone(target.phone || '');
    setEditRole(target.role);
    setEditClasses(target.assignedClasses.length > 0 ? target.assignedClasses : ['VII']);
    setEditSubjectAssignments(buildInitialSubjectAssignments(target));
    setEditHomeroomClasses(Array.isArray(target.homeroomClasses) ? target.homeroomClasses : []);
    setEditCanEnterMarks(target.canEnterMarks);
    setEditSignature(target.signature || undefined);
    setEditSchoolStamp(undefined);
    setEditStampTouched(false);
    setEditSchoolSubjects([]);
    if (target.role === 'head_teacher' && target.schoolId) {
      void (async () => {
        try {
          const res = await fetch(`/api/schools/${target.schoolId}/state`, {
            headers: { Authorization: `Bearer ${authToken}` },
          });
          if (!res.ok) return;
          const data = (await res.json()) as {
            state?: { set?: { schoolStamp?: string } };
          };
          if (data.state?.set?.schoolStamp) {
            setEditSchoolStamp((prev) => prev ?? data.state?.set?.schoolStamp);
          }
        } catch {
          // ignore transient fetch error
        }
      })();
    }
  };

  const toggleEditClass = (cls: SchoolClass) => {
    setEditClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const handleConfirmEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    if (editFullName.trim().length < 2) {
      onNotify(lang === 'sw' ? 'Weka jina kamili la mtumiaji.' : 'Enter full name.', 'error');
      return;
    }
    const cleanPhone = normalizePhoneInput(editPhone);
    if (cleanPhone && !isValidPhoneNumber(cleanPhone)) {
      onNotify(
        lang === 'sw'
          ? 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).'
          : 'Phone number must be exactly 10 digits (e.g. 0712345678).',
        'error'
      );
      return;
    }
    let nextClasses: SchoolClass[] = editRole === 'head_teacher' ? [...CLASSES] : editClasses;
    let nextSubjects: string[] = [];
    let nextSubjectAssignments: SubjectAssignmentMap | undefined;

    if (editRole === 'class_teacher' && editClasses.length === 0) {
      onNotify(
        lang === 'sw' ? 'Chagua angalau darasa moja.' : 'Select at least one class.',
        'error'
      );
      return;
    }
    if (editRole === 'subject_teacher') {
      const selectedClasses = CLASSES.filter((cls) => Array.isArray(editSubjectAssignments[cls]));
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
        (cls) => (editSubjectAssignments[cls] || []).length === 0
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
      const derived = deriveFlatFromAssignments(editSubjectAssignments);
      nextClasses = mergeAssignedWithHomeroom(derived.assignedClasses, editHomeroomClasses);
      nextSubjects = derived.assignedSubjects;
      nextSubjectAssignments = derived.subjectAssignments;
    }

    setEditSubmitting(true);
    try {
      const res = await fetch(`/api/admin/users/${editTarget.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({
          fullName: editFullName.trim(),
          phone: cleanPhone,
          role: editRole,
          assignedClasses: nextClasses,
          assignedSubjects: nextSubjects,
          subjectAssignments: editRole === 'subject_teacher' ? nextSubjectAssignments : undefined,
          homeroomClasses:
            editRole === 'subject_teacher' || editRole === 'head_teacher'
              ? editHomeroomClasses
              : [],
          canEnterMarks: editRole === 'head_teacher' ? false : editCanEnterMarks,
          signature: editSignature || '',
          ...(editRole === 'head_teacher' && editStampTouched
            ? { schoolStamp: editSchoolStamp || '' }
            : {}),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: SchoolStaffUser;
        error?: string;
      };
      if (!res.ok) {
        onNotify(
          data.error ||
            (lang === 'sw' ? 'Imeshindikana kuhifadhi mabadiliko.' : 'Failed to update teacher.'),
          'error'
        );
        return;
      }
      setEditTarget(null);
      await Promise.all([onRefreshSchools(), loadDirectory(true)]);
      onVaultChanged?.();
      onNotify(
        lang === 'sw'
          ? `Taarifa na sahihi ya ${editFullName.trim()} zimehifadhiwa.`
          : `Updated profile and signature for ${editFullName.trim()}.`,
        'success'
      );
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    const cleanPass = resetPasswordInput.trim();
    if (!isValidCapitalStartPassword(cleanPass)) {
      onNotify(
        lang === 'sw'
          ? 'Nenosiri jipya lazima lianze na herufi kubwa (A–Z) na liwe na angalau herufi 6.'
          : 'Password must start with a capital letter (A–Z) and have at least 6 characters.',
        'error'
      );
      return;
    }

    setResetSubmitting(true);
    try {
      const res = await fetch(`/api/admin/users/${resetTarget.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({ password: cleanPass }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        user?: SchoolStaffUser;
        error?: string;
      };
      if (!res.ok) {
        onNotify(
          data.error ||
            (lang === 'sw' ? 'Imeshindikana kubadilisha nenosiri.' : 'Failed to reset password.'),
          'error'
        );
        return;
      }

      setIssuedCreds({
        title: lang === 'sw' ? 'Nenosiri Jipya Limehifadhiwa' : 'Password Reset Complete',
        schoolName: resetTarget.schoolName || '',
        roleLabel: t.roles[resetTarget.role],
        username: resetTarget.username,
        password: cleanPass,
        phone: resetTarget.phone || undefined,
      });
      setResetTarget(null);
      setResetPasswordInput('');
      onVaultChanged?.();
      void loadDirectory(true);
      onNotify(
        lang === 'sw'
          ? `Nenosiri la ${resetTarget.fullName} limebadilishwa.`
          : `Password reset for ${resetTarget.fullName}.`,
        'success'
      );
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setResetSubmitting(false);
    }
  };

  const handleConfirmDeleteAccount = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setDeleteTarget(null);
    setBusyUserId(target.id);
    try {
      const res = await fetch(`/api/admin/users/${target.id}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok) {
        onNotify(
          data.error ||
            (lang === 'sw' ? 'Imeshindikana kufuta akaunti.' : 'Failed to delete account.'),
          'error'
        );
        return;
      }
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      onUserDeleted?.(target.id);
      onVaultChanged?.();
      await onRefreshSchools();
      onNotify(
        lang === 'sw'
          ? `Akaunti ya ${target.fullName} imefutwa kabisa.`
          : `${target.fullName}'s account was deleted.`,
        'success'
      );
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setBusyUserId(null);
    }
  };

  const openAddUserModal = () => {
    const defaultSchoolId = schools.find((s) => s.active)?.id || schools[0]?.id || '';
    setNewSchoolId(defaultSchoolId);
    setNewFullName('');
    setNewUsername('');
    setNewPhone('');
    setNewRole('head_teacher');
    setNewPassword(makeCapitalStartPassword('Robema'));
    setShowNewPassword(true);
    setNewClasses(['VII']);
    setNewSubjectAssignments({ VII: [] });
    setNewCanEnterMarks(false);
    setNewSignature(undefined);
    setNewSchoolStamp(undefined);
    setShowAddModal(true);
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSchoolId) {
      onNotify(
        lang === 'sw' ? 'Chagua shule ya mtumiaji huyu kwanza.' : 'Select a school first.',
        'error'
      );
      return;
    }
    if (newFullName.trim().length < 2) {
      onNotify(lang === 'sw' ? 'Weka jina kamili la mtumiaji.' : 'Enter full name.', 'error');
      return;
    }
    const cleanEmail = normalizeEmailInput(newUsername);
    if (!isValidEmail(cleanEmail)) {
      onNotify(
        lang === 'sw'
          ? 'Weka barua pepe sahihi (mfano: jina@gmail.com).'
          : 'Enter a valid email address.',
        'error'
      );
      return;
    }
    const cleanPhone = normalizePhoneInput(newPhone);
    if (cleanPhone && !isValidPhoneNumber(cleanPhone)) {
      onNotify(
        lang === 'sw'
          ? 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).'
          : 'Phone number must be exactly 10 digits (e.g. 0712345678).',
        'error'
      );
      return;
    }
    const finalPassword = newPassword.trim() || makeCapitalStartPassword(newFullName);
    if (!isValidCapitalStartPassword(finalPassword)) {
      onNotify(
        lang === 'sw'
          ? 'Nenosiri lazima lianze na herufi kubwa (A–Z) na liwe na angalau herufi 6.'
          : 'Password must start with a capital letter (A–Z) and have at least 6 characters.',
        'error'
      );
      return;
    }
    let payloadClasses: SchoolClass[] = newRole === 'head_teacher' ? [...CLASSES] : newClasses;
    let payloadSubjects: string[] = [];
    let payloadSubjectAssignments: SubjectAssignmentMap | undefined;

    if (newRole === 'class_teacher' && newClasses.length === 0) {
      onNotify(
        lang === 'sw' ? 'Chagua angalau darasa moja.' : 'Select at least one class.',
        'error'
      );
      return;
    }
    if (newRole === 'subject_teacher') {
      const selectedClasses = CLASSES.filter((cls) => Array.isArray(newSubjectAssignments[cls]));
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
        (cls) => (newSubjectAssignments[cls] || []).length === 0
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
      const derived = deriveFlatFromAssignments(newSubjectAssignments);
      payloadClasses = mergeAssignedWithHomeroom(derived.assignedClasses, newHomeroomClasses);
      payloadSubjects = derived.assignedSubjects;
      payloadSubjectAssignments = derived.subjectAssignments;
    }

    setCreatingUser(true);
    try {
      const res = await fetch(`/api/schools/${newSchoolId}/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        credentials: 'include',
        body: JSON.stringify({
          fullName: newFullName.trim(),
          username: cleanEmail,
          phone: cleanPhone,
          role: newRole,
          password: finalPassword,
          assignedClasses: payloadClasses,
          assignedSubjects: payloadSubjects,
          ...(payloadSubjectAssignments ? { subjectAssignments: payloadSubjectAssignments } : {}),
          ...((newRole === 'subject_teacher' || newRole === 'head_teacher') &&
          newHomeroomClasses.length > 0
            ? { homeroomClasses: newHomeroomClasses }
            : {}),
          canEnterMarks: newRole === 'head_teacher' ? false : newCanEnterMarks,
          signature: newSignature || undefined,
          ...(newRole === 'head_teacher' && newSchoolStamp
            ? { schoolStamp: newSchoolStamp }
            : {}),
        }),
      });
      const data = (await res.json()) as { user?: SchoolStaffUser; error?: string };
      if (!res.ok || !data.user) {
        onNotify(
          data.error ||
            (lang === 'sw' ? 'Imeshindikana kuunda akaunti.' : 'Failed to create account.'),
          'error'
        );
        return;
      }
      const targetSchool = schools.find((s) => s.id === newSchoolId);
      setIssuedCreds({
        title: t.adminHub.credentialsReady,
        schoolName: targetSchool?.name || '',
        roleLabel:
          (newRole === 'subject_teacher' || newRole === 'head_teacher') &&
          newHomeroomClasses.length > 0
            ? `${t.roles[newRole]} + ${t.roles.class_teacher} (${newHomeroomClasses.join(', ')})`
            : t.roles[newRole],
        username: data.user.username,
        password: finalPassword,
        phone: cleanPhone || undefined,
      });
      setNewSignature(undefined);
      setNewSchoolStamp(undefined);
      setNewHomeroomClasses([]);
      setShowAddModal(false);
      await Promise.all([onRefreshSchools(), loadDirectory(true)]);
      onVaultChanged?.();
      onNotify(
        lang === 'sw' ? 'Akaunti mpya imeundwa kikamilifu.' : 'User account created.',
        'success'
      );
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setCreatingUser(false);
    }
  };

  const toggleClass = (cls: SchoolClass) => {
    setNewClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const displayRowCount = (showSuperAdminRow ? 1 : 0) + filteredStaff.length;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200 dark:border-teal-500/20 pb-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {lang === 'sw' ? 'Watumiaji wa Mfumo' : 'Admin Users'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {lang === 'sw'
              ? 'Usimamizi wa akaunti zote za mfumo, tarehe ya kujiunga, na ruhusa za kuingia.'
              : 'Manage all system accounts, join dates, sign-in timestamps, and access status.'}
          </p>
          <p className="mt-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            <span>
              {lang === 'sw' ? 'Jumla' : 'Total'}: <strong className="text-slate-800 dark:text-slate-200">{totalCount}</strong>
            </span>
            <span className="mx-2">·</span>
            <span>
              {lang === 'sw' ? 'Hai' : 'Active'}: <strong className="text-emerald-700 dark:text-emerald-400">{activeCount}</strong>
            </span>
            <span className="mx-2">·</span>
            <span>
              {lang === 'sw' ? 'Waliozimwa' : 'Disabled'}: <strong className="text-amber-700 dark:text-amber-400">{disabledCount}</strong>
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void loadDirectory(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111827] px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{lang === 'sw' ? 'Onyesha Upya' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            onClick={openAddUserModal}
            disabled={schools.length === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-[#026C52] hover:bg-[#01543f] px-4 py-2 text-sm font-semibold text-white transition-colors disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            <span>{lang === 'sw' ? 'Ongeza Mtumiaji' : 'Add user'}</span>
          </button>
        </div>
      </div>

      {/* Credentials banner after Add User / Reset Password */}
      {issuedCreds && (
        <div className="rounded-xl border border-emerald-300 dark:border-emerald-700/60 bg-emerald-50/70 dark:bg-emerald-950/30 p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-emerald-900 dark:text-emerald-200">
                <KeyRound className="h-4 w-4" />
                <span>{issuedCreds.title}</span>
              </div>
              <p className="text-xs text-emerald-800 dark:text-emerald-300">
                {issuedCreds.schoolName ? `${issuedCreds.schoolName} · ` : ''}
                {issuedCreds.roleLabel}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIssuedCreds(null)}
              className="rounded-md p-1 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
              aria-label={lang === 'sw' ? 'Funga' : 'Close'}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-[#0f172a] px-3 py-2 text-xs">
              <div className="text-slate-500 dark:text-slate-400">
                {lang === 'sw' ? 'Barua Pepe' : 'Email'}
              </div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100 select-all">
                {issuedCreds.username}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-[#0f172a] px-3 py-2 text-xs">
              <div className="text-slate-500 dark:text-slate-400">
                {lang === 'sw' ? 'Nenosiri' : 'Password'}
              </div>
              <div className="mt-0.5 font-mono font-semibold text-slate-900 dark:text-slate-100 select-all">
                {issuedCreds.password}
              </div>
            </div>
          </div>
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() =>
                void handleCopyText(
                  'issued-creds',
                  lang === 'sw'
                    ? `${issuedCreds.schoolName ? `${issuedCreds.schoolName} - ` : ''}${issuedCreds.roleLabel}\nBarua Pepe: ${issuedCreds.username}\nNenosiri: ${issuedCreds.password}`
                    : `${issuedCreds.schoolName ? `${issuedCreds.schoolName} - ` : ''}${issuedCreds.roleLabel}\nEmail: ${issuedCreds.username}\nPassword: ${issuedCreds.password}`
                )
              }
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-[#0f172a] px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 transition-colors"
            >
              {copiedId === 'issued-creds' ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  <span>{lang === 'sw' ? 'Imenakiliwa' : 'Copied'}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>{lang === 'sw' ? 'Nakili Taarifa' : 'Copy credentials'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Search & Filter Toolbar */}
      <div className="rounded-xl border border-slate-200 dark:border-teal-500/20 bg-white dark:bg-[#111827] p-3.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 min-w-0">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                lang === 'sw'
                  ? 'Tafuta kwa barua pepe, jina kamili, shule, simu au kitambulisho (UID)...'
                  : 'Search by email address, full name, school, phone number, or user UID...'
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0b1322] pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#026C52] focus:outline-none focus:ring-2 focus:ring-[#026C52]/20"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status Segmented Control */}
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#0b1322] p-0.5 text-xs font-medium">
              {(['all', 'active', 'disabled'] as StatusFilter[]).map((st) => {
                const selected = statusFilter === st;
                const label =
                  st === 'all'
                    ? lang === 'sw'
                      ? 'Wote'
                      : 'All'
                    : st === 'active'
                      ? lang === 'sw'
                        ? 'Hai'
                        : 'Active'
                      : lang === 'sw'
                        ? 'Waliozimwa'
                        : 'Disabled';
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`rounded-md px-2.5 py-1.5 transition-colors ${
                      selected
                        ? 'bg-white dark:bg-[#1e293b] text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            {/* Role filter */}
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
              aria-label={lang === 'sw' ? 'Chuja kwa cheo' : 'Filter by role'}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] px-2.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 focus:border-[#026C52] focus:outline-none"
            >
              <option value="all">{lang === 'sw' ? 'Vyeo Vyote' : 'All Roles'}</option>
              <option value="super_admin">{t.roles.super_admin}</option>
              <option value="head_teacher">{t.roles.head_teacher}</option>
              <option value="class_teacher">{t.roles.class_teacher}</option>
              <option value="subject_teacher">{t.roles.subject_teacher}</option>
            </select>

            {/* School filter */}
            <select
              value={schoolFilter}
              onChange={(e) => setSchoolFilter(e.target.value)}
              aria-label={lang === 'sw' ? 'Chuja kwa shule' : 'Filter by school'}
              className="max-w-[200px] truncate rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] px-2.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 focus:border-[#026C52] focus:outline-none"
            >
              <option value="all">{lang === 'sw' ? 'Shule Zote' : 'All Schools'}</option>
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Directory Table */}
      <div
        ref={menuContainerRef}
        className="rounded-xl border border-slate-200 dark:border-teal-500/20 bg-white dark:bg-[#111827] overflow-visible"
      >
        {loading ? (
          <div className="flex items-center justify-center gap-2.5 py-16 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin text-[#026C52] dark:text-emerald-400" />
            <span>
              {lang === 'sw' ? 'Inapakia orodha ya watumiaji...' : 'Loading system users...'}
            </span>
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center gap-3 py-14 px-4 text-center">
            <p className="text-sm font-medium text-red-600 dark:text-red-400">{loadError}</p>
            <button
              type="button"
              onClick={() => void loadDirectory(false)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {lang === 'sw' ? 'Jaribu Tena' : 'Try Again'}
            </button>
          </div>
        ) : displayRowCount === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-14 px-4 text-center">
            <Users className="h-8 w-8 text-slate-300 dark:text-slate-600" />
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
              {lang === 'sw'
                ? 'Hakuna mtumiaji aliyepatikana kwa vigezo hivi.'
                : 'No users match the current filters.'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {lang === 'sw'
                ? 'Jaribu kusafisha utafutaji au ongeza mtumiaji mpya.'
                : 'Try clearing your search filter or add a new user.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0d1525] text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="px-4 py-3">
                    {lang === 'sw' ? 'Mtumiaji (Barua Pepe)' : 'Identifier'}
                  </th>
                  <th className="px-4 py-3">{lang === 'sw' ? 'Njia' : 'Providers'}</th>
                  <th className="px-4 py-3">{lang === 'sw' ? 'Alijiunga' : 'Created'}</th>
                  <th className="px-4 py-3">{lang === 'sw' ? 'Aliingia Mwisho' : 'Signed In'}</th>
                  <th className="px-4 py-3">
                    {lang === 'sw' ? 'Kitambulisho (UID)' : 'User UID'}
                  </th>
                  <th className="px-4 py-3">{lang === 'sw' ? 'Hali' : 'Status'}</th>
                  <th className="px-4 py-3 text-right">{lang === 'sw' ? 'Amri' : 'Actions'}</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                {/* Primary Super Admin Row */}
                {showSuperAdminRow && superAdmin && (
                  <tr className="bg-slate-50/40 dark:bg-slate-900/20 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="px-4 py-3.5 align-top">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {superAdmin.username}
                      </div>
                      <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          {superAdmin.fullName}
                        </span>
                        <span className="mx-1.5">·</span>
                        <span className="inline-flex items-center gap-1 font-medium text-[#026C52] dark:text-emerald-400">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {t.roles.super_admin}
                        </span>
                        {superAdmin.phone && (
                          <>
                            <span className="mx-1.5">·</span>
                            <span className="font-mono">{superAdmin.phone}</span>
                          </>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300">
                        <Mail className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                        <span>{lang === 'sw' ? 'Barua Pepe' : 'Email'}</span>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatDateTime(superAdmin.createdAt, lang)}
                    </td>

                    <td className="px-4 py-3.5 align-top font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatDateTime(superAdmin.lastLoginAt, lang)}
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <div className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-600 dark:text-slate-400">
                        <span>{superAdmin.id}</span>
                        <button
                          type="button"
                          onClick={() => void handleCopyText(superAdmin.id, superAdmin.id)}
                          className="rounded p-1 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 text-slate-500 dark:text-slate-400"
                          title={lang === 'sw' ? 'Nakili UID' : 'Copy UID'}
                        >
                          {copiedId === superAdmin.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>

                    <td className="px-4 py-3.5 align-top">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>{lang === 'sw' ? 'Hai' : 'Active'}</span>
                      </span>
                    </td>

                    <td className="px-4 py-3.5 align-top text-right">
                      <div className="relative inline-block text-left">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenuId((prev) =>
                              prev === superAdmin.id ? null : superAdmin.id
                            )
                          }
                          aria-label={lang === 'sw' ? 'Fungua amri' : 'Open user actions'}
                          className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>

                        {openMenuId === superAdmin.id && (
                          <div className="absolute right-0 z-40 mt-1 w-56 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1e293b] py-1 shadow-lg text-left">
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                onOpenAdminCredentials();
                              }}
                              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70"
                            >
                              <KeyRound className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                              <span>
                                {lang === 'sw'
                                  ? 'Hariri Taarifa za Admin'
                                  : 'Edit Admin Credentials'}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                )}

                {/* Staff User Rows */}
                {filteredStaff.map((u) => {
                  const isBusy = busyUserId === u.id;
                  const isMenuOpen = openMenuId === u.id;
                  const isSelf = u.id === currentUser.id;
                  return (
                    <tr
                      key={u.id}
                      className={`hover:bg-slate-50/90 dark:hover:bg-slate-800/35 transition-colors ${
                        !u.active ? 'opacity-75' : ''
                      }`}
                    >
                      <td className="px-4 py-3.5 align-top">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {u.username}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                          <span className="font-medium text-slate-700 dark:text-slate-300">
                            {u.fullName}
                          </span>
                          <span className="mx-1.5">·</span>
                          <span>
                            {u.role === 'subject_teacher'
                              ? (() => {
                                  const map = subjectNameBySchool[u.schoolId] || new Map<string, string>();
                                  const summary = formatSubjectAssignmentSummary(u, map, lang);
                                  const hrText =
                                    Array.isArray(u.homeroomClasses) && u.homeroomClasses.length > 0
                                      ? `${t.roles.class_teacher}: ${u.homeroomClasses.join(', ')}`
                                      : '';
                                  const parts: string[] = [t.roles[u.role]];
                                  if (hrText) parts.push(hrText);
                                  if (summary) parts.push(summary);
                                  return parts.join(' — ');
                                })()
                              : u.role === 'head_teacher' &&
                                  Array.isArray(u.homeroomClasses) &&
                                  u.homeroomClasses.length > 0
                                ? `${t.roles[u.role]} — ${t.roles.class_teacher}: ${u.homeroomClasses.join(', ')}`
                                : t.roles[u.role]}
                          </span>
                          {u.schoolName && (
                            <>
                              <span className="mx-1.5">·</span>
                              <span className="text-slate-700 dark:text-slate-300">
                                {u.schoolName}
                              </span>
                            </>
                          )}
                          {u.phone && (
                            <>
                              <span className="mx-1.5">·</span>
                              <span className="font-mono">{u.phone}</span>
                            </>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                          <span className="inline-flex items-center gap-1">
                            <Mail className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                            <span>{lang === 'sw' ? 'Barua Pepe' : 'Email'}</span>
                          </span>
                          {u.phone && (
                            <span
                              className="inline-flex items-center text-slate-500 dark:text-slate-400"
                              title={u.phone}
                            >
                              <Phone className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {formatDateTime(u.createdAt, lang)}
                      </td>

                      <td className="px-4 py-3.5 align-top font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                        {u.lastLoginAt ? (
                          formatDateTime(u.lastLoginAt, lang)
                        ) : (
                          <span className="font-sans text-slate-400 dark:text-slate-500">
                            {lang === 'sw' ? 'Bado hajaingia' : 'Never'}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top">
                        <div className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-600 dark:text-slate-400">
                          <span className="max-w-[130px] truncate" title={u.id}>
                            {u.id}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopyText(u.id, u.id)}
                            className="rounded p-1 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 text-slate-500 dark:text-slate-400"
                            title={lang === 'sw' ? 'Nakili UID' : 'Copy UID'}
                          >
                            {copiedId === u.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-3.5 align-top whitespace-nowrap">
                        {u.active ? (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{lang === 'sw' ? 'Hai' : 'Active'}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                            <Ban className="h-3.5 w-3.5" />
                            <span>{lang === 'sw' ? 'Amezimwa' : 'Disabled'}</span>
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 align-top text-right">
                        <div className="relative inline-block text-left">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              setOpenMenuId((prev) => (prev === u.id ? null : u.id))
                            }
                            aria-label={lang === 'sw' ? 'Fungua amri za mtumiaji' : 'User actions'}
                            className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 transition-colors disabled:opacity-50"
                          >
                            {isBusy ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <MoreVertical className="h-4 w-4" />
                            )}
                          </button>

                          {isMenuOpen && (
                            <div className="absolute right-0 z-40 mt-1 w-52 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1e293b] py-1 shadow-lg text-left">
                              <button
                                type="button"
                                onClick={() => openEditUserModal(u)}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70"
                              >
                                <Pencil className="h-3.5 w-3.5 text-[#026C52] dark:text-emerald-400" />
                                <span>
                                  {lang === 'sw' ? 'Hariri taarifa & sahihi' : 'Edit profile & signature'}
                                </span>
                              </button>

                              <button
                                type="button"
                                onClick={() => openResetPasswordModal(u)}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70"
                              >
                                <KeyRound className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                                <span>
                                  {lang === 'sw' ? 'Badilisha nenosiri' : 'Reset password'}
                                </span>
                              </button>

                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={() => void handleToggleAccountActive(u)}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/70 disabled:opacity-40"
                              >
                                {u.active ? (
                                  <>
                                    <Ban className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                                    <span>
                                      {lang === 'sw' ? 'Zima akaunti' : 'Disable account'}
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                    <span>
                                      {lang === 'sw' ? 'Washa akaunti' : 'Enable account'}
                                    </span>
                                  </>
                                )}
                              </button>

                              <div className="my-1 border-t border-slate-100 dark:border-slate-700/70" />

                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setDeleteTarget(u);
                                }}
                                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>
                                  {lang === 'sw' ? 'Futa akaunti' : 'Delete account'}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !resetSubmitting && setResetTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'sw' ? 'Badilisha Nenosiri' : 'Reset password'}
                </h2>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {resetTarget.fullName} ·{' '}
                  <span className="font-mono">{resetTarget.username}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => !resetSubmitting && setResetTarget(null)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmResetPassword} className="mt-4 space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {lang === 'sw' ? 'Nenosiri Jipya' : 'New Password'}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setResetPasswordInput(makeCapitalStartPassword(resetTarget.fullName))
                    }
                    className="text-xs font-semibold text-[#026C52] dark:text-emerald-400 hover:underline"
                  >
                    {lang === 'sw' ? 'Tengeneza Nenosiri' : 'Generate Password'}
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showResetPassword ? 'text' : 'password'}
                    value={resetPasswordInput}
                    onChange={(e) => setResetPasswordInput(e.target.value)}
                    required
                    placeholder={lang === 'sw' ? 'Mfano: Mwalimu@2026' : 'e.g. Teacher@2026'}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] px-3 py-2 pr-10 font-mono text-sm text-slate-900 dark:text-slate-100 focus:border-[#026C52] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    tabIndex={-1}
                  >
                    {showResetPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {lang === 'sw'
                    ? 'Lazima lianze na herufi kubwa (A–Z) na liwe na angalau herufi 6.'
                    : 'Must begin with an uppercase letter (A–Z) and be at least 6 characters.'}
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={resetSubmitting}
                  onClick={() => setResetTarget(null)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={resetSubmitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#026C52] hover:bg-[#01543f] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {resetSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>{lang === 'sw' ? 'Hifadhi Nenosiri' : 'Reset password'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add User Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          onClick={() => !creatingUser && setShowAddModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] p-6 shadow-xl my-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {lang === 'sw' ? 'Ongeza Mtumiaji Mpya' : 'Add New User'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'sw'
                    ? 'Sajili akaunti mpya ya mkuu wa shule au mwalimu moja kwa moja.'
                    : 'Create a new staff user account and assign school permissions.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => !creatingUser && setShowAddModal(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateUser} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {lang === 'sw' ? 'Shule' : 'School'}
                </label>
                <select
                  value={newSchoolId}
                  onChange={(e) => {
                    setNewSchoolId(e.target.value);
                    setNewSubjectAssignments({ VII: [] });
                  }}
                  required
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#026C52] focus:outline-none"
                >
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {lang === 'sw' ? 'Jina Kamili' : 'Full Name'}
                  </label>
                  <input
                    type="text"
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    required
                    placeholder={lang === 'sw' ? 'Mfano: Juma Mwangi' : 'e.g. John Mwangi'}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#026C52] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {lang === 'sw' ? 'Cheo / Jukumu' : 'Role'}
                  </label>
                  <select
                    value={newRole}
                    onChange={(e) => {
                      const val = e.target.value as Exclude<UserRole, 'super_admin'>;
                      setNewRole(val);
                      if (val === 'head_teacher') setNewCanEnterMarks(false);
                    }}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#026C52] focus:outline-none"
                  >
                    <option value="head_teacher">{t.roles.head_teacher}</option>
                    <option value="class_teacher">{t.roles.class_teacher}</option>
                    <option value="subject_teacher">{t.roles.subject_teacher}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {lang === 'sw' ? 'Barua Pepe (Email)' : 'Email Address'}
                  </label>
                  <input
                    type="email"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    required
                    placeholder={lang === 'sw' ? 'jina@gmail.com' : 'name@gmail.com'}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#026C52] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {lang === 'sw' ? 'Simu (Hiari)' : 'Phone (Optional)'}
                  </label>
                  <input
                    type="tel"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="0712345678"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#026C52] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {lang === 'sw' ? 'Nenosiri la Kwanza' : 'Initial Password'}
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setNewPassword(makeCapitalStartPassword(newFullName || 'Robema'))
                    }
                    className="text-xs font-semibold text-[#026C52] dark:text-emerald-400 hover:underline"
                  >
                    {lang === 'sw' ? 'Tengeneza' : 'Generate'}
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] px-3 py-2 pr-10 font-mono text-sm text-slate-900 dark:text-slate-100 focus:border-[#026C52] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                    tabIndex={-1}
                  >
                    {showNewPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              {newRole === 'class_teacher' && (
                <div>
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    {lang === 'sw' ? 'Madarasa Anayosimamia' : 'Assigned Classes'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CLASSES.map((cls) => {
                      const active = newClasses.includes(cls);
                      return (
                        <button
                          key={cls}
                          type="button"
                          onClick={() => toggleClass(cls)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[#026C52] bg-[#026C52] text-white'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {cls}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {newRole === 'subject_teacher' && (
                <div className="space-y-3">
                  {loadingSubjects ? (
                    <div className="text-xs text-slate-500">
                      {lang === 'sw' ? 'Inapakia masomo...' : 'Loading subjects...'}
                    </div>
                  ) : (
                    <SubjectAssignmentPicker
                      lang={lang}
                      subjects={schoolSubjects}
                      value={newSubjectAssignments}
                      onChange={setNewSubjectAssignments}
                      subjectsNeedSetupText={
                        lang === 'sw'
                          ? 'Hakuna masomo yaliyosajiliwa kwenye shule hii bado.'
                          : 'No subjects configured for this school yet.'
                      }
                    />
                  )}
                  <HomeroomClassPicker
                    lang={lang}
                    value={newHomeroomClasses}
                    onChange={setNewHomeroomClasses}
                  />
                </div>
              )}

              {newRole === 'head_teacher' && (
                <HomeroomClassPicker
                  lang={lang}
                  value={newHomeroomClasses}
                  onChange={setNewHomeroomClasses}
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

              {newRole !== 'head_teacher' && (
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={newCanEnterMarks}
                    onChange={(e) => setNewCanEnterMarks(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#026C52] focus:ring-[#026C52]"
                  />
                  <span>
                    {lang === 'sw'
                      ? 'Ruhusu kuingiza alama za mitihani'
                      : 'Allow entering exam marks'}
                  </span>
                </label>
              )}

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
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
                  value={newSignature}
                  onChange={setNewSignature}
                />
                {newRole === 'head_teacher' && (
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
                    value={newSchoolStamp}
                    onChange={setNewSchoolStamp}
                  />
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={creatingUser}
                  onClick={() => setShowAddModal(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#026C52] hover:bg-[#01543f] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {creatingUser ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )}
                  <span>{lang === 'sw' ? 'Unda Akaunti' : 'Create User'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Teacher / User Profile & Signature Modal */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
          onClick={() => !editSubmitting && setEditTarget(null)}
        >
          <div
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  {lang === 'sw' ? 'Hariri Mwalimu & Sahihi' : 'Edit Teacher & Signature'}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {editTarget.username} {editTarget.schoolName ? `· ${editTarget.schoolName}` : ''}
                </p>
              </div>
              <button
                type="button"
                disabled={editSubmitting}
                onClick={() => setEditTarget(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmEditUser} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {lang === 'sw' ? 'Jina Kamili' : 'Full Name'}
                </label>
                <input
                  type="text"
                  required
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#026C52] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {lang === 'sw' ? 'Jukumu' : 'Role'}
                  </label>
                  <select
                    value={editRole}
                    onChange={(e) =>
                      setEditRole(e.target.value as Exclude<UserRole, 'super_admin'>)
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#026C52] focus:outline-none"
                  >
                    <option value="head_teacher">{t.roles.head_teacher}</option>
                    <option value="class_teacher">{t.roles.class_teacher}</option>
                    <option value="subject_teacher">{t.roles.subject_teacher}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {lang === 'sw' ? 'Simu (Hiari)' : 'Phone (Optional)'}
                  </label>
                  <input
                    type="tel"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="0712345678"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-[#026C52] focus:outline-none"
                  />
                </div>
              </div>

              {editRole === 'class_teacher' && (
                <div>
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    {lang === 'sw' ? 'Madarasa Anayosimamia' : 'Assigned Classes'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {CLASSES.map((cls) => {
                      const active = editClasses.includes(cls);
                      return (
                        <button
                          key={cls}
                          type="button"
                          onClick={() => toggleEditClass(cls)}
                          className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-[#026C52] bg-[#026C52] text-white'
                              : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0b1322] text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {cls}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {editRole === 'subject_teacher' && (
                <div className="space-y-3">
                  {loadingEditSubjects ? (
                    <p className="text-xs text-slate-500">
                      {lang === 'sw' ? 'Inapakia masomo...' : 'Loading subjects...'}
                    </p>
                  ) : (
                    <SubjectAssignmentPicker
                      lang={lang}
                      subjects={editSchoolSubjects}
                      value={editSubjectAssignments}
                      onChange={setEditSubjectAssignments}
                      subjectsNeedSetupText={
                        lang === 'sw' ? 'Hakuna masomo yaliyopatikana.' : 'No subjects found.'
                      }
                    />
                  )}
                  <HomeroomClassPicker
                    lang={lang}
                    value={editHomeroomClasses}
                    onChange={setEditHomeroomClasses}
                  />
                </div>
              )}

              {editRole === 'head_teacher' && (
                <HomeroomClassPicker
                  lang={lang}
                  value={editHomeroomClasses}
                  onChange={setEditHomeroomClasses}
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

              {editRole !== 'head_teacher' && (
                <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={editCanEnterMarks}
                    onChange={(e) => setEditCanEnterMarks(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-[#026C52] focus:ring-[#026C52]"
                  />
                  <span>
                    {lang === 'sw'
                      ? 'Ruhusu kuingiza alama za mitihani'
                      : 'Allow entering exam marks'}
                  </span>
                </label>
              )}

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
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
                  value={editSignature}
                  onChange={setEditSignature}
                />
                {editRole === 'head_teacher' && (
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
                    value={editSchoolStamp}
                    onChange={(val) => {
                      setEditSchoolStamp(val);
                      setEditStampTouched(true);
                    }}
                  />
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  disabled={editSubmitting}
                  onClick={() => setEditTarget(null)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {t.common.cancel}
                </button>
                <button
                  type="submit"
                  disabled={editSubmitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#026C52] hover:bg-[#01543f] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
                >
                  {editSubmitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5" />
                  )}
                  <span>{t.common.save}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Account Confirmation Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        lang={lang}
        title={lang === 'sw' ? 'Futa Akaunti ya Mtumiaji?' : 'Delete User Account?'}
        message={
          deleteTarget
            ? lang === 'sw'
              ? `Una uhakika unataka kufuta kabisa akaunti ya ${deleteTarget.fullName} (${deleteTarget.username})? Hatua hii haiwezi kurudishwa.`
              : `Are you sure you want to permanently delete ${deleteTarget.fullName} (${deleteTarget.username})? This action cannot be undone.`
            : ''
        }
        confirmLabel={lang === 'sw' ? 'Futa akaunti' : 'Delete account'}
        danger
        onConfirm={() => void handleConfirmDeleteAccount()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
