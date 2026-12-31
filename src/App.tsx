import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Cloud,
  FolderOpen,
  Globe,
  LifeBuoy,
  Loader2,
  LogOut,
  Mail,
  Menu,
  MessageCircle,
  Moon,
  PanelLeftOpen,
  Phone,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import {
  AnnouncementRecord,
  AuthUser,
  ExamLifecycleStatus,
  ExamType,
  GlobalSystemSettings,
  GradeScaleMode,
  GradeThresholds,
  NextSmsStatus,
  PageId,
  ReportRemark,
  SchoolClass,
  SchoolSettings,
  SchoolState,
  SchoolSummary,
  SidebarCustomLink,
  SmsSendPayloadItem,
  SmsSendResponse,
  Student,
  SubjectItem,
  SystemSupportContacts,
} from './types/school';
import {
  formatTelHref,
  formatWhatsAppHref,
  hasAnySupportContact,
} from './utils/text';
import {
  DEFAULT_THRESHOLDS_100,
  DEFAULT_THRESHOLDS_50,
  createDefaultState,
  findOutOfRangeMark,
  makeExamKey,
  normalizeImportedState,
  normalizeSubjectList,
  resolveExamLifecycleState,
} from './utils/grading';
import {
  AdminVaultSnapshot,
  getDeletedSchoolIds,
  getDeletedUserIds,
  getTrashedSchoolIds,
  hydrateTombstonesFromCloud,
  loadVaultSnapshot,
  markSchoolTrashedInVault,
  markUserDeletedInVault,
  purgeSchoolFromVault,
  saveVaultSnapshot,
  unmarkSchoolDeletedInVault,
  unmarkSchoolTrashedInVault,
} from './utils/vault';
import {
  applyDeltasToState,
  clearOfflineQueue,
  countPendingDeltas,
  loadCachedSchoolState,
  loadOfflineQueue,
  mergeStateDeltasIntoQueue,
  saveCachedSchoolState,
} from './utils/offlineQueue';
import {
  auth as firebaseAuth,
  type FirebaseUser,
  onAuthStateChanged,
  signInWithGoogleForCloudSync,
  signOutFirebaseCloud,
} from './firebase';
import {
  type CloudUserPreferences,
  type WardFirestoreDataset,
  computeSchoolStateSyncSignature,
  deleteSchoolFromFirestore,
  deleteStaffUserFromFirestore,
  loadSchoolStateFromFirestore,
  loadSnapshotFromFirestore,
  loadUserPreferencesFromFirestore,
  loadWardDataFromFirestore,
  sanitizeSidebarLinks,
  saveUserPreferencesToFirestore,
  subscribeFirestoreVault,
  subscribeUserPreferencesFromFirestore,
  subscribeWardDataFromFirestore,
  syncBrandingToFirestore,
  syncSchoolStateToFirestore,
  syncSnapshotToFirestore,
} from './utils/cloudVault';
import {
  type WardSchoolDataset,
  extractSchoolWard,
  formatSchoolFilterLabel,
  normalizeWardName,
} from './utils/wardAnalytics';
import { Lang, TRANSLATIONS } from './i18n/translations';
import {
  AnalyticsFormatConfig,
  type AnalyticsPaperSizeId,
  DEFAULT_ANALYTICS_FORMAT,
  DEFAULT_REPORTS_FORMAT,
  DEFAULT_RESULTS_FORMAT,
  loadAnalyticsFormat,
  loadReportsFormat,
  loadResultsFormat,
  sanitizeAnalyticsFormat,
  saveAnalyticsFormat,
  saveReportsFormat,
  saveResultsFormat,
} from './utils/analyticsFormat';
import {
  RenderedPwaIconSet,
  renderPwaIconSet,
  syncDynamicPwaIcons,
} from './utils/pwaLogoSync';
import { refreshPWACaches } from './utils/pwaCache';
import { usePWAInstall } from './hooks/usePWAInstall';
import { isRememberEnabled, saveRememberedCredentials } from './utils/rememberCredentials';
import {
  canTeacherOpenReports,
  getAssignedSubjectsForClass,
  isSubjectScopedForClass,
} from './utils/assignments';
import {
  assignAutoStudentNumbers,
  normalizeSchoolRegNo,
} from './utils/studentNumbering';
import { PublicWebsiteHome } from './components/PublicWebsiteHome';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAHeaderActions, PWAInstallBanner } from './components/PWAInstallShare';
import { Sidebar } from './components/Sidebar';
import { ContextBar } from './components/ContextBar';
import type { StudentTransferPayload } from './pages/StudentsPage';
import { BreakingNewsTicker } from './components/BreakingNewsTicker';

const LoginScreen = lazy(() =>
  import('./components/LoginScreen').then((m) => ({ default: m.LoginScreen }))
);
const FirstLoginPasswordScreen = lazy(() =>
  import('./components/FirstLoginPasswordScreen').then((m) => ({
    default: m.FirstLoginPasswordScreen,
  }))
);
const AdminCredentialsModal = lazy(() =>
  import('./components/AdminCredentialsModal').then((m) => ({
    default: m.AdminCredentialsModal,
  }))
);
const AdminSchoolsPage = lazy(() =>
  import('./pages/AdminSchoolsPage').then((m) => ({ default: m.AdminSchoolsPage }))
);
const AdminUsersPage = lazy(() =>
  import('./pages/AdminUsersPage').then((m) => ({ default: m.AdminUsersPage }))
);
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }))
);
const MarkEntryPage = lazy(() =>
  import('./pages/MarkEntryPage').then((m) => ({ default: m.MarkEntryPage }))
);
const ResultsPage = lazy(() =>
  import('./pages/ResultsPage').then((m) => ({ default: m.ResultsPage }))
);
const AnalyticsPage = lazy(() =>
  import('./pages/AnalyticsPage').then((m) => ({ default: m.AnalyticsPage }))
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage }))
);
const StudentsPage = lazy(() =>
  import('./pages/StudentsPage').then((m) => ({ default: m.StudentsPage }))
);
const SubjectsPage = lazy(() =>
  import('./pages/SubjectsPage').then((m) => ({ default: m.SubjectsPage }))
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage }))
);
const WardSchoolResultsPage = lazy(() =>
  import('./pages/WardSchoolResultsPage').then((m) => ({ default: m.WardSchoolResultsPage }))
);
const WardOverallResultsPage = lazy(() =>
  import('./pages/WardOverallResultsPage').then((m) => ({ default: m.WardOverallResultsPage }))
);
const PrintResultsPage = lazy(() =>
  import('./pages/PrintResultsPage').then((m) => ({ default: m.PrintResultsPage }))
);
const ParentPortalPage = lazy(() =>
  import('./pages/ParentPortalPage').then((m) => ({ default: m.ParentPortalPage }))
);
const AnnouncementsPage = lazy(() =>
  import('./pages/AnnouncementsPage').then((m) => ({ default: m.AnnouncementsPage }))
);

function RouteLoadingFallback({ lang }: { lang: Lang }) {
  return (
    <div className="min-h-[40vh] flex items-center justify-center p-8 text-sm font-medium text-slate-500 dark:text-slate-300">
      <span className="inline-flex items-center gap-2.5">
        <span className="h-4 w-4 rounded-full border-2 border-[#026C52]/30 border-t-[#026C52] animate-spin" />
        <span>{lang === 'sw' ? 'Inapakia...' : 'Loading...'}</span>
      </span>
    </div>
  );
}

const VALID_PAGE_IDS: PageId[] = [
  'dash',
  'ent',
  'res',
  'tat',
  'rep',
  'print_results',
  'stu',
  'subj',
  'ward_school',
  'ward_overall',
  'schools',
  'announcements',
  'set',
];

export type AppearanceTheme = 'light' | 'dark';

const UI_SCALE_STORAGE_KEY = 'robema_ui_scale';
const UI_SCALE_MIN = 75;
const UI_SCALE_MAX = 135;
const UI_SCALE_STEP = 5;

function clampUiScale(val: number): number {
  if (!Number.isFinite(val)) return 100;
  const snapped = Math.round(val / UI_SCALE_STEP) * UI_SCALE_STEP;
  return Math.max(UI_SCALE_MIN, Math.min(UI_SCALE_MAX, snapped));
}

interface ToastState {
  message: string;
  type: 'success' | 'error';
}

interface AuthSession {
  token: string;
  user: AuthUser;
}

export default function App() {
  const [lang, setLang] = useState<Lang>('sw');
  const [theme, setTheme] = useState<AppearanceTheme>('dark');
  const [uiScale, setUiScale] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(UI_SCALE_STORAGE_KEY));
      if (Number.isFinite(saved) && saved >= UI_SCALE_MIN && saved <= UI_SCALE_MAX) {
        return clampUiScale(saved);
      }
    } catch {
      // Ignore storage errors
    }
    return 100;
  });
  const [authChecking, setAuthChecking] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [auth, setAuth] = useState<AuthSession | null>(null);
  const [pendingInitialPassword, setPendingInitialPassword] = useState<string>('');
  const [showAdminCredsModal, setShowAdminCredsModal] = useState(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [schools, setSchools] = useState<SchoolSummary[]>([]);
  const [activeSchoolId, setActiveSchoolId] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<PageId>('dash');
  const [pageHistory, setPageHistory] = useState<PageId[]>([]);
  const [state, setState] = useState<SchoolState>(() => createDefaultState());
  const [desktopSidebarOpen, setDesktopSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [schoolLoading, setSchoolLoading] = useState(false);
  const [tombstoneVersion, setTombstoneVersion] = useState(0);
  const [analyticsFormat, setAnalyticsFormat] = useState<AnalyticsFormatConfig>(() =>
    loadAnalyticsFormat()
  );
  const [reportsFormat, setReportsFormat] = useState<AnalyticsFormatConfig>(() =>
    loadReportsFormat()
  );
  const [resultsFormat, setResultsFormat] = useState<AnalyticsFormatConfig>(() =>
    loadResultsFormat()
  );
  const [sidebarLinks, setSidebarLinks] = useState<SidebarCustomLink[]>(() => {
    try {
      const raw = localStorage.getItem('robema_sidebar_links');
      if (raw) return sanitizeSidebarLinks(JSON.parse(raw));
    } catch {
      // Ignore storage errors
    }
    return [];
  });
  const [publicBranding, setPublicBranding] = useState<{
    systemName: string;
    systemLogo: string;
    sidebarLinksEnabled: boolean;
    logoHash: string;
    hasPreRenderedIcons: boolean;
  }>({
    systemName: 'ROBEMA MFUMO',
    systemLogo: '',
    sidebarLinksEnabled: true,
    logoHash: '',
    hasPreRenderedIcons: false,
  });
  const [supportContacts, setSupportContacts] = useState<SystemSupportContacts>({});
  const [supportPanelOpen, setSupportPanelOpen] = useState(false);
  const supportPanelRef = useRef<HTMLDivElement>(null);
  const supportContactsRef = useRef<SystemSupportContacts>({});
  supportContactsRef.current = supportContacts;
  const [smsStatus, setSmsStatus] = useState<NextSmsStatus>({
    configured: false,
    senderId: 'NEXTSMS',
  });
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(
    () => firebaseAuth.currentUser
  );
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [lastCloudSyncAt, setLastCloudSyncAt] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [publicParentPortal, setPublicParentPortal] = useState<{ open: boolean; verifyCode?: string }>(() => {
    if (typeof window === 'undefined') return { open: false };
    const sp = new URLSearchParams(window.location.search);
    const verify = (sp.get('verify') || sp.get('p') || '').trim();
    if (verify) return { open: true, verifyCode: verify };
    if (sp.get('parent') === '1') return { open: true };
    return { open: false };
  });
  const [showLoginForm, setShowLoginForm] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    return sp.get('login') === '1';
  });
  const [showPublicWebsite, setShowPublicWebsite] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const sp = new URLSearchParams(window.location.search);
    if (
      sp.get('app') === '1' ||
      sp.get('login') === '1' ||
      sp.get('parent') === '1' ||
      sp.get('verify') ||
      sp.get('p')
    ) {
      return false;
    }
    return true;
  });
  const [pendingOfflineCount, setPendingOfflineCount] = useState<number>(0);
  const [flushingOfflineQueue, setFlushingOfflineQueue] = useState<boolean>(false);
  const lastServerConfirmedStateRef = useRef<SchoolState | null>(null);
  const offlineFlushInFlightRef = useRef<boolean>(false);
  const lastAutoCloudSyncCheckRef = useRef<number>(0);
  const [vaultReconnectTick, setVaultReconnectTick] = useState(0);
  const [wardServerPayload, setWardServerPayload] = useState<{
    schools: SchoolSummary[];
    schoolStates: Record<string, unknown>;
  } | null>(null);
  const [wardCloudPayload, setWardCloudPayload] = useState<WardFirestoreDataset | null>(null);
  const [wardLoading, setWardLoading] = useState(false);
  const [wardReconnectTick, setWardReconnectTick] = useState(0);
  const [globalSettings, setGlobalSettings] = useState<GlobalSystemSettings>({
    maxMark: 50,
    gradeSystem: 'A-E',
    thresholds50: DEFAULT_THRESHOLDS_50,
    thresholds100: DEFAULT_THRESHOLDS_100,
    enabledExamTypes: ['wiki', 'mwezi', 'm1', 'm2', 'nusu', 'mock'],
    allowHeadTeacherSms: false,
    allowExamWeighting: false,
    allowHeadTeacherAnnouncements: false,
    updatedAt: '',
  });
  const [staffAnnouncements, setStaffAnnouncements] = useState<AnnouncementRecord[]>([]);
  const tabClientIdRef = useRef<string>(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `tab_${Math.random().toString(36).slice(2)}_${Date.now()}`
  );
  const serverHydratedSchoolRef = useRef<string | null>(null);
  const vaultCheckedRef = useRef<boolean>(false);
  const refreshSchoolsSeqRef = useRef<number>(0);
  const lastCloudUidSyncedRef = useRef<string | null>(null);
  const backfilledLogoHashRef = useRef<string>('');
  const suppressCloudPushStampRef = useRef<string>('');
  const lastSyncedCloudStampRef = useRef<string>('');
  const lastSyncedStateSigRef = useRef<string>('');
  const dirtySchoolPushPendingRef = useRef<boolean>(false);
  const pendingSchoolSyncRetryRef = useRef<boolean>(false);
  const remoteApplyInFlightRef = useRef<boolean>(false);
  const pendingRemoteSnapshotRef = useRef<AdminVaultSnapshot | null>(null);
  const prefsHydratedUidRef = useRef<string | null>(null);
  const lastSyncedPrefsSigRef = useRef<string>('');
  const authRef = useRef(auth);
  authRef.current = auth;
  const activeSchoolIdRef = useRef(activeSchoolId);
  activeSchoolIdRef.current = activeSchoolId;
  const stateRef = useRef(state);
  stateRef.current = state;
  const schoolsRef = useRef(schools);
  schoolsRef.current = schools;
  const publicBrandingRef = useRef(publicBranding);
  publicBrandingRef.current = publicBranding;
  const langRef = useRef(lang);
  langRef.current = lang;
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const activePageRef = useRef(activePage);
  activePageRef.current = activePage;
  const analyticsFormatRef = useRef(analyticsFormat);
  analyticsFormatRef.current = analyticsFormat;
  const reportsFormatRef = useRef(reportsFormat);
  reportsFormatRef.current = reportsFormat;
  const resultsFormatRef = useRef(resultsFormat);
  resultsFormatRef.current = resultsFormat;
  const sidebarLinksRef = useRef(sidebarLinks);
  sidebarLinksRef.current = sidebarLinks;
  const serverPrefsHydratedUserRef = useRef<string | null>(null);
  const lastSavedServerLinksSigRef = useRef<string>('');
  const hasUserNavigatedRef = useRef<boolean>(false);
  const allowedPagesRef = useRef<PageId[]>([]);
  const lastServerSyncedPayloadSigRef = useRef<string>('');
  const lastSyncedMarksSigRef = useRef<string>('');

  const t = TRANSLATIONS[lang];

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  }, []);

  usePWAInstall({
    onInstalled: (msg) => notify(msg, 'success'),
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  useEffect(() => {
    const safeScale = clampUiScale(uiScale);
    document.documentElement.style.fontSize = `${(16 * safeScale) / 100}px`;
    try {
      localStorage.setItem(UI_SCALE_STORAGE_KEY, String(safeScale));
    } catch {
      // Ignore storage errors
    }
  }, [uiScale]);

  const canEnterMarks = auth
    ? auth.user.role === 'super_admin' || Boolean(auth.user.canEnterMarks)
    : false;

  const allowedPages = useMemo<PageId[]>(() => {
    if (!auth) return [];
    const role = auth.user.role;
    if (role === 'super_admin') {
      return [
        'dash',
        'ent',
        'res',
        'tat',
        'rep',
        'print_results',
        'stu',
        'subj',
        'ward_school',
        'ward_overall',
        'schools',
        'users',
        'announcements',
        'set',
      ];
    }
    if (role === 'head_teacher') {
      const headPages: PageId[] = canEnterMarks
        ? [
            'dash',
            'ent',
            'res',
            'tat',
            'rep',
            'print_results',
            'stu',
            'subj',
            'ward_school',
            'ward_overall',
          ]
        : ['dash', 'res', 'tat', 'rep', 'print_results', 'stu', 'subj', 'ward_school', 'ward_overall'];
      if (Boolean(globalSettings.allowHeadTeacherAnnouncements)) {
        headPages.push('announcements');
      }
      headPages.push('set');
      return headPages;
    }
    if (role === 'class_teacher') {
      return ['dash', 'ent', 'res', 'tat', 'rep', 'print_results', 'ward_school', 'ward_overall', 'set'].filter(
        (p) => (p === 'ent' ? canEnterMarks : true)
      ) as PageId[];
    }
    const allowReports = canTeacherOpenReports(auth.user);
    const base: PageId[] = allowReports
      ? ['dash', 'res', 'tat', 'rep', 'print_results', 'ward_school', 'ward_overall', 'set']
      : ['dash', 'res', 'tat', 'print_results', 'ward_school', 'ward_overall', 'set'];
    if (canEnterMarks) {
      base.splice(1, 0, 'ent');
    }
    return base;
  }, [auth, canEnterMarks, globalSettings.allowHeadTeacherAnnouncements]);

  allowedPagesRef.current = allowedPages;

  const effectivePage: PageId = useMemo(() => {
    if (!auth) return 'dash';
    if (allowedPages.includes(activePage)) return activePage;
    return allowedPages[0] || 'dash';
  }, [auth, allowedPages, activePage]);

  const resolvedSystemName = (publicBranding.systemName || '').trim() || 'ROBEMA MFUMO';

  useEffect(() => {
    document.documentElement.lang = lang;
    const brandTitle = resolvedSystemName || t.brand;
    document.title = auth ? `${brandTitle} — ${t.nav[effectivePage]}` : brandTitle;
  }, [lang, auth, effectivePage, t, resolvedSystemName]);

  // Always start Ripoti za Wanafunzi at Times New Roman, size 12 on open
  // (users can still change font family/size freely while on the page).
  useEffect(() => {
    if (effectivePage !== 'rep') return;
    setReportsFormat((prev) => {
      if (prev.fontFamily === 'Times New Roman' && prev.fontSize === 12) return prev;
      const next: AnalyticsFormatConfig = {
        ...prev,
        fontFamily: 'Times New Roman',
        fontSize: 12,
      };
      saveReportsFormat(next);
      return next;
    });
  }, [effectivePage]);

  const handleSessionExpired = useCallback(
    (notice?: string) => {
      setAuth(null);
      setPendingInitialPassword('');
      setShowAdminCredsModal(false);
      setSchools([]);
      setWardServerPayload(null);
      setWardCloudPayload(null);
      setSupportContacts({});
      setSupportPanelOpen(false);
      setSmsStatus({ configured: false, senderId: 'NEXTSMS' });
      setActiveSchoolId(null);
      setPageHistory([]);
      hasUserNavigatedRef.current = false;
      setActivePage('dash');
      setState(createDefaultState());
      serverHydratedSchoolRef.current = null;
      vaultCheckedRef.current = false;
      setSessionNotice(
        notice ||
          (langRef.current === 'sw'
            ? 'Muda wa kikao umeisha. Tafadhali ingia tena.'
            : 'Your session has expired. Please sign in again.')
      );
    },
    []
  );

  const checkAuthStatus = useCallback(async () => {
    const wasAuthenticated = Boolean(authRef.current);
    if (!wasAuthenticated) {
      setAuthChecking(true);
    }
    try {
      const res = await fetch('/api/auth/session', {
        credentials: 'include',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          needsSetup?: boolean;
          authenticated?: boolean;
          expired?: boolean;
          token?: string;
          user?: AuthUser;
        };
        setNeedsSetup(Boolean(data.needsSetup));
        if (data.authenticated && data.token && data.user) {
          const sameSessionUser =
            authRef.current?.user.id === data.user.id &&
            authRef.current?.user.role === data.user.role;
          setSessionNotice(null);
          setAuth({ token: data.token, user: data.user });
          if (!sameSessionUser) {
            serverHydratedSchoolRef.current = null;
            vaultCheckedRef.current = false;
            if (!hasUserNavigatedRef.current) {
              setActivePage('dash');
            }
            if (data.user.role === 'super_admin') {
              if (!hasUserNavigatedRef.current) {
                setActiveSchoolId(null);
              }
            } else {
              setActiveSchoolId(data.user.schoolId);
            }
          }
          return;
        }
        if (data.expired && wasAuthenticated) {
          setSessionNotice(
            langRef.current === 'sw'
              ? 'Muda wa kikao umeisha. Tafadhali ingia tena.'
              : 'Your session has expired. Please sign in again.'
          );
        }
        return;
      }

      const fallbackRes = await fetch('/api/auth/status');
      if (fallbackRes.ok) {
        const data = (await fallbackRes.json()) as { needsSetup?: boolean };
        setNeedsSetup(Boolean(data.needsSetup));
      }
    } catch {
      // Keep default state on transient network error
    } finally {
      setAuthChecking(false);
    }
  }, []);

  const fetchPublicBranding = useCallback(() => {
    fetch('/api/branding')
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            systemName?: string;
            systemLogo?: string;
            sidebarLinksEnabled?: boolean;
            logoHash?: string;
            hasPreRenderedIcons?: boolean;
          } | null
        ) => {
          if (data) {
            setPublicBranding({
              systemName: data.systemName || 'ROBEMA MFUMO',
              systemLogo: data.systemLogo || '',
              sidebarLinksEnabled: data.sidebarLinksEnabled !== false,
              logoHash: data.logoHash || '',
              hasPreRenderedIcons: Boolean(data.hasPreRenderedIcons),
            });
          }
        }
      )
      .catch(() => {
        // Offline / ignore
      });
  }, []);

  const fetchSupportContacts = useCallback(async (overrideToken?: string) => {
    const token = overrideToken || authRef.current?.token;
    if (!token) {
      setSupportContacts({});
      return;
    }
    try {
      const res = await fetch('/api/support-contacts', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as {
        phone?: unknown;
        whatsapp?: unknown;
        email?: unknown;
        note?: unknown;
      };
      setSupportContacts({
        phone: typeof data.phone === 'string' ? data.phone : '',
        whatsapp: typeof data.whatsapp === 'string' ? data.whatsapp : '',
        email: typeof data.email === 'string' ? data.email : '',
        note: typeof data.note === 'string' ? data.note : '',
      });
    } catch {
      // Offline / ignore
    }
  }, []);

  const fetchSmsStatus = useCallback(async (overrideToken?: string) => {
    const token = overrideToken || authRef.current?.token;
    if (!token) {
      setSmsStatus({ configured: false, senderId: 'NEXTSMS' });
      return;
    }
    try {
      const res = await fetch('/api/sms/status', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as Partial<NextSmsStatus>;
      setSmsStatus({
        configured: Boolean(data.configured),
        senderId:
          typeof data.senderId === 'string' && data.senderId.trim()
            ? data.senderId.trim()
            : 'NEXTSMS',
      });
    } catch {
      // Offline / ignore
    }
  }, []);

  useEffect(() => {
    checkAuthStatus();
    fetchPublicBranding();
  }, [checkAuthStatus, fetchPublicBranding]);

  useEffect(() => {
    if (!auth || auth.user.mustChangePassword) {
      setSupportContacts({});
      setSupportPanelOpen(false);
      setSmsStatus({ configured: false, senderId: 'NEXTSMS' });
      return;
    }
    void fetchSupportContacts(auth.token);
    void fetchSmsStatus(auth.token);
  }, [auth, fetchSupportContacts, fetchSmsStatus]);

  useEffect(() => {
    if (!supportPanelOpen) return;
    const handlePointerDown = (evt: MouseEvent) => {
      if (
        supportPanelRef.current &&
        !supportPanelRef.current.contains(evt.target as Node)
      ) {
        setSupportPanelOpen(false);
      }
    };
    const handleKeyDown = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape') {
        setSupportPanelOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [supportPanelOpen]);

  // Keep sliding session & live permissions fresh on SSE signal, focus, online, or visible-tab poll
  const isAuthenticated = Boolean(auth);
  useEffect(() => {
    if (!isAuthenticated) return;
    let inFlight = false;

    const verifyAndSlideSession = async () => {
      const currentAuth = authRef.current;
      if (!currentAuth || inFlight) return;
      inFlight = true;
      try {
        const res = await fetch('/api/auth/session', {
          credentials: 'include',
          headers: {
            Authorization: `Bearer ${currentAuth.token}`,
            'X-Requested-With': 'XMLHttpRequest',
          },
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          authenticated?: boolean;
          expired?: boolean;
          token?: string;
          user?: AuthUser;
        };
        if (data.authenticated && data.token && data.user) {
          const prevUser = authRef.current?.user;
          const nextUser = data.user;
          const assignmentsChanged =
            Boolean(prevUser && prevUser.id === nextUser.id) &&
            (prevUser!.role !== nextUser.role ||
              JSON.stringify(prevUser!.assignedClasses || []) !==
                JSON.stringify(nextUser.assignedClasses || []) ||
              JSON.stringify(prevUser!.assignedSubjects || []) !==
                JSON.stringify(nextUser.assignedSubjects || []) ||
              JSON.stringify(prevUser!.subjectAssignments || {}) !==
                JSON.stringify(nextUser.subjectAssignments || {}) ||
              JSON.stringify(prevUser!.homeroomClasses || []) !==
                JSON.stringify(nextUser.homeroomClasses || []));

          if (prevUser && prevUser.id === nextUser.id) {
            const permsChanged =
              prevUser.canEnterMarks !== nextUser.canEnterMarks || assignmentsChanged;
            if (permsChanged) {
              if (prevUser.canEnterMarks !== nextUser.canEnterMarks) {
                notify(
                  nextUser.canEnterMarks
                    ? lang === 'sw'
                      ? 'Ruhusa imetolewa: sasa unaweza kuingiza alama.'
                      : 'Permission granted: you can now enter marks.'
                    : lang === 'sw'
                      ? 'Ruhusa ya kuingiza alama imezimwa na msimamizi.'
                      : 'Marks entry permission has been revoked by an administrator.',
                  nextUser.canEnterMarks ? 'success' : 'error'
                );
              } else {
                notify(
                  lang === 'sw'
                    ? 'Ruhusa zako za akaunti zimesasishwa.'
                    : 'Your account permissions have been updated.',
                  'success'
                );
              }
            }
          }
          setAuth((prev) => {
            if (!prev) return { token: data.token!, user: nextUser };
            if (JSON.stringify(prev.user) === JSON.stringify(nextUser)) {
              return prev;
            }
            return { token: data.token!, user: nextUser };
          });

          // Immediately reload scoped school state when a teacher's classes/subjects change live
          if (assignmentsChanged && activeSchoolIdRef.current && nextUser.role !== 'super_admin') {
            const schoolIdToReload = activeSchoolIdRef.current;
            void fetch(`/api/schools/${schoolIdToReload}/state`, {
              credentials: 'include',
              headers: { Authorization: `Bearer ${data.token}` },
            })
              .then(async (stateRes) => {
                if (!stateRes.ok) return;
                const stateData = (await stateRes.json()) as { state?: unknown };
                if (!stateData.state || schoolIdToReload !== activeSchoolIdRef.current) return;
                const normalized = normalizeImportedState(stateData.state);
                if (
                  (nextUser.role === 'class_teacher' || nextUser.role === 'subject_teacher') &&
                  Array.isArray(nextUser.assignedClasses) &&
                  nextUser.assignedClasses.length > 0 &&
                  !nextUser.assignedClasses.includes(normalized.ui.c)
                ) {
                  normalized.ui = { ...normalized.ui, c: nextUser.assignedClasses[0] };
                }
                const stamp = `${schoolIdToReload}|${normalized.lastSaved || ''}`;
                suppressCloudPushStampRef.current = stamp;
                lastSyncedCloudStampRef.current = stamp;
                lastSyncedStateSigRef.current = `${schoolIdToReload}|${computeSchoolStateSyncSignature(normalized)}`;
                setState(normalized);
              })
              .catch(() => {
                // Keep existing local state on transient error
              });
          }
        } else if (data.expired) {
          handleSessionExpired();
        }
      } catch {
        // Offline or transient network error — keep active session intact
      } finally {
        inFlight = false;
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void verifyAndSlideSession();
      }
    };
    const onFocus = () => {
      void verifyAndSlideSession();
    };
    const onOnline = () => {
      void verifyAndSlideSession();
    };
    const onAuthRefresh = () => {
      void verifyAndSlideSession();
    };

    const pollTimer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void verifyAndSlideSession();
      }
    }, 10000);

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    window.addEventListener('robema-auth-refresh', onAuthRefresh);
    return () => {
      window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('robema-auth-refresh', onAuthRefresh);
    };
  }, [isAuthenticated, handleSessionExpired, lang, notify]);

  const systemLogo = publicBranding.systemLogo || undefined;
  const systemName = resolvedSystemName;
  const prevSyncedLogoRef = useRef<string | undefined>(undefined);
  const prevSyncedNameRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    const logoChanged = prevSyncedLogoRef.current !== systemLogo;
    const nameChanged = prevSyncedNameRef.current !== systemName;
    prevSyncedLogoRef.current = systemLogo;
    prevSyncedNameRef.current = systemName;

    void syncDynamicPwaIcons(systemLogo, {
      purgeSwCache: logoChanged || nameChanged,
      logoHash: publicBranding.logoHash || undefined,
      systemName,
    }).then(async (rendered: RenderedPwaIconSet | null) => {
      if (cancelled || !rendered || !systemLogo) return;
      if (!auth || auth.user.mustChangePassword || auth.user.role !== 'super_admin') return;
      const needsServerSync =
        !publicBranding.hasPreRenderedIcons ||
        publicBranding.logoHash !== rendered.logoHash;
      if (!needsServerSync || backfilledLogoHashRef.current === rendered.logoHash) {
        return;
      }
      backfilledLogoHashRef.current = rendered.logoHash;
      try {
        const res = await fetch('/api/admin/branding', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${auth.token}`,
          },
          body: JSON.stringify({
            systemLogo,
            pwaIcon192: rendered.pwaIcon192,
            pwaIcon512: rendered.pwaIcon512,
            pwaMaskable512: rendered.pwaMaskable512,
            appleTouch180: rendered.appleTouch180,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            logoHash?: string;
            hasPreRenderedIcons?: boolean;
          };
          setPublicBranding((prev) => ({
            ...prev,
            systemLogo,
            logoHash: data.logoHash || rendered.logoHash,
            hasPreRenderedIcons: Boolean(data.hasPreRenderedIcons ?? true),
          }));
          void refreshPWACaches();
        }
      } catch {
        // ignore transient sync error
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    systemLogo,
    systemName,
    auth,
    publicBranding.hasPreRenderedIcons,
    publicBranding.logoHash,
  ]);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, (fbUser) => {
      setFirebaseUser(fbUser);
    });
    return () => unsub();
  }, []);

  const serializePrefsSignature = useCallback((p: CloudUserPreferences): string => {
    return JSON.stringify({
      lang: p.lang,
      theme: p.theme,
      activeSchoolId: p.activeSchoolId || '',
      activePage: p.activePage || 'dash',
      analyticsFont: p.analyticsFont,
      analyticsSize: p.analyticsSize,
      analyticsPaper: p.analyticsPaper,
      analyticsColor: p.analyticsColor,
      reportsFont: p.reportsFont,
      reportsSize: p.reportsSize,
      reportsPaper: p.reportsPaper,
      reportsColor: p.reportsColor,
      resultsFont: p.resultsFont,
      resultsSize: p.resultsSize,
      resultsPaper: p.resultsPaper,
      resultsColor: p.resultsColor,
      sidebarLinks: sanitizeSidebarLinks(p.sidebarLinks),
      deletedSchoolIds: p.deletedSchoolIds,
      deletedUserIds: p.deletedUserIds,
    });
  }, []);

  const buildCurrentPrefsPayload = useCallback((): CloudUserPreferences => {
    return {
      lang: langRef.current,
      theme: themeRef.current,
      activeSchoolId: activeSchoolIdRef.current || null,
      activePage: activePageRef.current || 'dash',
      analyticsFont: analyticsFormatRef.current.fontFamily,
      analyticsSize: analyticsFormatRef.current.fontSize,
      analyticsPaper: analyticsFormatRef.current.paperSize,
      analyticsColor: analyticsFormatRef.current.colorMode || 'color',
      reportsFont: reportsFormatRef.current.fontFamily,
      reportsSize: reportsFormatRef.current.fontSize,
      reportsPaper: reportsFormatRef.current.paperSize,
      reportsColor: reportsFormatRef.current.colorMode || 'color',
      resultsFont: resultsFormatRef.current.fontFamily,
      resultsSize: resultsFormatRef.current.fontSize,
      resultsPaper: resultsFormatRef.current.paperSize,
      resultsColor: resultsFormatRef.current.colorMode || 'color',
      sidebarLinks: sanitizeSidebarLinks(sidebarLinksRef.current),
      deletedSchoolIds: getDeletedSchoolIds(),
      deletedUserIds: getDeletedUserIds(),
    };
  }, []);

  const applyRemotePreferences = useCallback(
    (remote: CloudUserPreferences, options?: { allowRouteRestore?: boolean }) => {
      const allowRouteRestore = Boolean(options?.allowRouteRestore) && !hasUserNavigatedRef.current;
      const nextAnalytics = sanitizeAnalyticsFormat(
        {
          fontFamily: remote.analyticsFont,
          fontSize: remote.analyticsSize,
          paperSize: remote.analyticsPaper as AnalyticsPaperSizeId,
          colorMode: remote.analyticsColor,
        },
        DEFAULT_ANALYTICS_FORMAT
      );
      const nextReports = sanitizeAnalyticsFormat(
        {
          fontFamily: remote.reportsFont,
          fontSize: remote.reportsSize,
          paperSize: remote.reportsPaper as AnalyticsPaperSizeId,
          colorMode: remote.reportsColor,
        },
        DEFAULT_REPORTS_FORMAT
      );
      const nextResults = sanitizeAnalyticsFormat(
        {
          fontFamily: remote.resultsFont,
          fontSize: remote.resultsSize,
          paperSize: remote.resultsPaper as AnalyticsPaperSizeId,
          colorMode: remote.resultsColor,
        },
        DEFAULT_RESULTS_FORMAT
      );
      hydrateTombstonesFromCloud(remote.deletedSchoolIds, remote.deletedUserIds);

      const currentAuth = authRef.current;
      let targetSchoolId: string | null = activeSchoolIdRef.current;
      if (allowRouteRestore) {
        if (currentAuth?.user.role === 'super_admin') {
          if (
            remote.activeSchoolId &&
            (schoolsRef.current.length === 0 ||
              schoolsRef.current.some((s) => s.id === remote.activeSchoolId))
          ) {
            targetSchoolId = remote.activeSchoolId;
          }
        } else if (currentAuth) {
          targetSchoolId = currentAuth.user.schoolId;
        }
      }

      const candidatePage: PageId = VALID_PAGE_IDS.includes(remote.activePage as PageId)
        ? (remote.activePage as PageId)
        : activePageRef.current;
      const canRestorePage =
        allowRouteRestore &&
        activePageRef.current === 'dash' &&
        (allowedPagesRef.current.length === 0 || allowedPagesRef.current.includes(candidatePage));
      const targetPage: PageId = canRestorePage ? candidatePage : activePageRef.current;

      const nextSidebarLinks = sanitizeSidebarLinks(remote.sidebarLinks);
      const keepLocalInitialLinks =
        nextSidebarLinks.length === 0 && sidebarLinksRef.current.length > 0;
      const effectiveSidebarLinks = keepLocalInitialLinks
        ? sanitizeSidebarLinks(sidebarLinksRef.current)
        : nextSidebarLinks;

      const normalizedRemote: CloudUserPreferences = {
        lang: remote.lang,
        theme: remote.theme,
        activeSchoolId: allowRouteRestore ? targetSchoolId : remote.activeSchoolId || null,
        activePage: canRestorePage ? targetPage : candidatePage,
        analyticsFont: nextAnalytics.fontFamily,
        analyticsSize: nextAnalytics.fontSize,
        analyticsPaper: nextAnalytics.paperSize,
        analyticsColor: nextAnalytics.colorMode || 'color',
        reportsFont: nextReports.fontFamily,
        reportsSize: nextReports.fontSize,
        reportsPaper: nextReports.paperSize,
        reportsColor: nextReports.colorMode || 'color',
        resultsFont: nextResults.fontFamily,
        resultsSize: nextResults.fontSize,
        resultsPaper: nextResults.paperSize,
        resultsColor: nextResults.colorMode || 'color',
        sidebarLinks: effectiveSidebarLinks,
        deletedSchoolIds: getDeletedSchoolIds(),
        deletedUserIds: getDeletedUserIds(),
      };
      if (!keepLocalInitialLinks) {
        lastSyncedPrefsSigRef.current = serializePrefsSignature(normalizedRemote);
      }

      setLang(normalizedRemote.lang);
      setTheme(normalizedRemote.theme);
      setAnalyticsFormat(nextAnalytics);
      saveAnalyticsFormat(nextAnalytics);
      setReportsFormat(nextReports);
      saveReportsFormat(nextReports);
      setResultsFormat(nextResults);
      saveResultsFormat(nextResults);
      if (!keepLocalInitialLinks) {
        setSidebarLinks(effectiveSidebarLinks);
        try {
          localStorage.setItem('robema_sidebar_links', JSON.stringify(effectiveSidebarLinks));
        } catch {
          // ignore
        }
      }
      if (canRestorePage && targetPage !== activePageRef.current) {
        setActivePage(targetPage);
      }
      if (
        allowRouteRestore &&
        currentAuth?.user.role === 'super_admin' &&
        targetSchoolId !== activeSchoolIdRef.current
      ) {
        serverHydratedSchoolRef.current = null;
        setActiveSchoolId(targetSchoolId);
      }
    },
    [serializePrefsSignature]
  );

  // Hydrate & subscribe to Firestore userPreferences/{uid} for real-time cross-device settings
  useEffect(() => {
    if (!firebaseUser?.emailVerified) {
      prefsHydratedUidRef.current = null;
      lastSyncedPrefsSigRef.current = '';
      return;
    }

    const uid = firebaseUser.uid;
    let cancelled = false;

    void loadUserPreferencesFromFirestore()
      .then((prefs) => {
        if (cancelled) return;
        prefsHydratedUidRef.current = uid;
        if (prefs) {
          applyRemotePreferences(prefs, { allowRouteRestore: true });
        } else {
          const initialPrefs = buildCurrentPrefsPayload();
          lastSyncedPrefsSigRef.current = serializePrefsSignature(initialPrefs);
          void saveUserPreferencesToFirestore(initialPrefs).catch(() => {
            // Silent retry on next preference change
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          prefsHydratedUidRef.current = uid;
        }
      });

    const unsub = subscribeUserPreferencesFromFirestore(
      (remote) => {
        if (cancelled) return;
        prefsHydratedUidRef.current = uid;
        // Never allow background preference snapshots to hijack the user's active module or school
        applyRemotePreferences(remote, { allowRouteRestore: false });
      },
      () => {
        // Silently ignore transient listener glitches
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [
    firebaseUser?.uid,
    firebaseUser?.emailVerified,
    applyRemotePreferences,
    buildCurrentPrefsPayload,
    serializePrefsSignature,
  ]);

  // Debounced Firestore sync for userPreferences/{uid}
  useEffect(() => {
    if (!firebaseUser?.emailVerified || prefsHydratedUidRef.current !== firebaseUser.uid) {
      return;
    }
    const payload: CloudUserPreferences = {
      lang,
      theme,
      activeSchoolId: activeSchoolId || null,
      activePage: effectivePage,
      analyticsFont: analyticsFormat.fontFamily,
      analyticsSize: analyticsFormat.fontSize,
      analyticsPaper: analyticsFormat.paperSize,
      analyticsColor: analyticsFormat.colorMode || 'color',
      reportsFont: reportsFormat.fontFamily,
      reportsSize: reportsFormat.fontSize,
      reportsPaper: reportsFormat.paperSize,
      reportsColor: reportsFormat.colorMode || 'color',
      resultsFont: resultsFormat.fontFamily,
      resultsSize: resultsFormat.fontSize,
      resultsPaper: resultsFormat.paperSize,
      resultsColor: resultsFormat.colorMode || 'color',
      sidebarLinks: sanitizeSidebarLinks(sidebarLinks),
      deletedSchoolIds: getDeletedSchoolIds(),
      deletedUserIds: getDeletedUserIds(),
    };
    const sig = serializePrefsSignature(payload);
    if (sig === lastSyncedPrefsSigRef.current) return;

    const timer = setTimeout(() => {
      const currentSig = serializePrefsSignature(payload);
      if (currentSig === lastSyncedPrefsSigRef.current) return;
      void saveUserPreferencesToFirestore(payload)
        .then((saved) => {
          if (saved) {
            lastSyncedPrefsSigRef.current = currentSig;
          }
        })
        .catch(() => {
          // Will retry on next change
        });
    }, 600);

    return () => clearTimeout(timer);
  }, [
    firebaseUser?.uid,
    firebaseUser?.emailVerified,
    lang,
    theme,
    activeSchoolId,
    effectivePage,
    analyticsFormat,
    reportsFormat,
    resultsFormat,
    sidebarLinks,
    tombstoneVersion,
    serializePrefsSignature,
  ]);

  // Hydrate & save custom sidebar links with server /api/preferences + localStorage
  useEffect(() => {
    try {
      localStorage.setItem('robema_sidebar_links', JSON.stringify(sanitizeSidebarLinks(sidebarLinks)));
    } catch {
      // ignore storage errors
    }
  }, [sidebarLinks]);

  useEffect(() => {
    if (!auth || auth.user.mustChangePassword) {
      serverPrefsHydratedUserRef.current = null;
      return;
    }
    if (serverPrefsHydratedUserRef.current === auth.user.id) return;
    let cancelled = false;
    void fetch('/api/preferences', {
      credentials: 'include',
      headers: { Authorization: `Bearer ${auth.token}` },
    })
      .then(async (res) => {
        if (!res.ok) return;
        const data = (await res.json()) as {
          sidebarLinks?: unknown;
          updatedAt?: string | null;
        };
        if (cancelled) return;
        const serverLinks = sanitizeSidebarLinks(data.sidebarLinks);
        if (data.updatedAt) {
          lastSavedServerLinksSigRef.current = JSON.stringify(serverLinks);
          setSidebarLinks(serverLinks);
        } else if (serverLinks.length > 0) {
          lastSavedServerLinksSigRef.current = JSON.stringify(serverLinks);
          setSidebarLinks(serverLinks);
        } else {
          lastSavedServerLinksSigRef.current = JSON.stringify(
            sanitizeSidebarLinks(sidebarLinksRef.current)
          );
        }
      })
      .catch(() => {
        // Keep local links offline
      })
      .finally(() => {
        if (!cancelled) {
          serverPrefsHydratedUserRef.current = auth.user.id;
        }
      });
    return () => {
      cancelled = true;
    };
  }, [auth]);

  const handleChangeSidebarLinks = useCallback(
    (nextLinks: SidebarCustomLink[]) => {
      const clean = sanitizeSidebarLinks(nextLinks);
      setSidebarLinks(clean);
      const currentAuth = authRef.current;
      if (!currentAuth) return;
      const sig = JSON.stringify(clean);
      lastSavedServerLinksSigRef.current = sig;
      void fetch('/api/preferences', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${currentAuth.token}`,
          'X-Requested-With': 'XMLHttpRequest',
          'X-Client-Id': tabClientIdRef.current,
        },
        body: JSON.stringify({ sidebarLinks: clean }),
      }).catch(() => {
        // Offline links remain in localStorage and sync later
      });
    },
    []
  );

  const syncVaultToBrowser = useCallback(
    async (token: string, options?: { skipFirestore?: boolean }) => {
      try {
        const exportStartedAt = new Date().toISOString();
        const res = await fetch('/api/admin/vault-export', {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const snapshot = (await res.json()) as AdminVaultSnapshot;
        if (snapshot && Array.isArray(snapshot.schools)) {
          await saveVaultSnapshot(snapshot);
          if (!options?.skipFirestore && firebaseAuth.currentUser?.emailVerified) {
            setCloudSyncing(true);
            try {
              await syncSnapshotToFirestore(snapshot);
              setLastCloudSyncAt(new Date().toISOString());
              void fetch('/api/admin/sync-ack', {
                method: 'POST',
                credentials: 'include',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${token}`,
                  'X-Requested-With': 'XMLHttpRequest',
                },
                body: JSON.stringify({ syncedAt: exportStartedAt }),
              }).catch(() => {});
            } catch {
              // keep local IndexedDB backup even if cloud sync errors
            } finally {
              setCloudSyncing(false);
            }
          }
        }
      } catch {
        // ignore offline/transient errors
      }
    },
    []
  );

  const checkAndFlushPendingCloudSync = useCallback(
    async (token: string, force?: boolean) => {
      if (!firebaseAuth.currentUser?.emailVerified) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) return;
      const now = Date.now();
      if (!force && now - lastAutoCloudSyncCheckRef.current < 2500) return;
      lastAutoCloudSyncCheckRef.current = now;
      try {
        const res = await fetch('/api/admin/sync-status', {
          credentials: 'include',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) return;
        const data = (await res.json()) as { status?: { pendingCloudSync?: boolean } };
        if (data?.status?.pendingCloudSync) {
          await syncVaultToBrowser(token);
        }
      } catch {
        // ignore transient network check error
      }
    },
    [syncVaultToBrowser]
  );

  const parseTsMs = useCallback((val: unknown): number => {
    if (typeof val !== 'string' || !val.trim()) return 0;
    const ms = Date.parse(val);
    return Number.isFinite(ms) ? ms : 0;
  }, []);

  const stateHasPayload = useCallback((raw: unknown): boolean => {
    if (!raw || typeof raw !== 'object') return false;
    const st = raw as { stu?: unknown[]; subj?: unknown[]; marks?: Record<string, unknown> };
    return Boolean(
      (Array.isArray(st.stu) && st.stu.length > 0) ||
        (Array.isArray(st.subj) && st.subj.length > 0) ||
        (st.marks && Object.keys(st.marks).length > 0)
    );
  }, []);

  const mergeBackupSnapshots = useCallback(
    (
      primary: AdminVaultSnapshot | null,
      secondary: AdminVaultSnapshot | null
    ): AdminVaultSnapshot | null => {
      if (!primary && !secondary) return null;
      const deletedSet = new Set([...getDeletedSchoolIds(), ...getTrashedSchoolIds()]);
      const deletedUsersSet = new Set(getDeletedUserIds());
      const schoolMap = new Map<string, AdminVaultSnapshot['schools'][number]>();
      const userMap = new Map<string, Record<string, unknown>>();
      const statesMap: Record<string, unknown> = {};

      for (const src of [secondary, primary]) {
        if (!src) continue;
        for (const s of src.schools || []) {
          if (deletedSet.has(s.id)) continue;
          const prev = schoolMap.get(s.id);
          if (!prev || parseTsMs(s.updatedAt) >= parseTsMs(prev.updatedAt)) {
            schoolMap.set(s.id, s);
          }
        }
        for (const u of src.users || []) {
          const uid = typeof u.id === 'string' ? u.id : '';
          const sid = typeof u.schoolId === 'string' ? u.schoolId : '';
          if (!uid || deletedSet.has(sid) || deletedUsersSet.has(uid)) continue;
          const prev = userMap.get(uid);
          if (!prev || parseTsMs(u.updatedAt) >= parseTsMs(prev.updatedAt)) {
            userMap.set(uid, u);
          }
        }
        for (const [sid, st] of Object.entries(src.schoolStates || {})) {
          if (deletedSet.has(sid) || !st || typeof st !== 'object') continue;
          const prev = statesMap[sid] as { lastSaved?: unknown } | undefined;
          if (!prev) {
            statesMap[sid] = st;
            continue;
          }
          const prevHasData = stateHasPayload(prev);
          const nextHasData = stateHasPayload(st);
          if (!prevHasData && nextHasData) {
            statesMap[sid] = st;
          } else if (prevHasData && !nextHasData) {
            // keep populated state over empty state
          } else if (
            parseTsMs((st as { lastSaved?: unknown }).lastSaved) >= parseTsMs(prev.lastSaved)
          ) {
            statesMap[sid] = st;
          }
        }
      }

      const pBrand = primary?.branding;
      const sBrand = secondary?.branding;
      const pHasBrand =
        typeof pBrand?.systemLogo === 'string' ||
        typeof pBrand?.systemName === 'string' ||
        typeof pBrand?.sidebarLinksEnabled === 'boolean' ||
        typeof pBrand?.supportPhone === 'string' ||
        typeof pBrand?.supportWhatsApp === 'string' ||
        typeof pBrand?.supportEmail === 'string' ||
        typeof pBrand?.supportNote === 'string';
      const sHasBrand =
        typeof sBrand?.systemLogo === 'string' ||
        typeof sBrand?.systemName === 'string' ||
        typeof sBrand?.sidebarLinksEnabled === 'boolean' ||
        typeof sBrand?.supportPhone === 'string' ||
        typeof sBrand?.supportWhatsApp === 'string' ||
        typeof sBrand?.supportEmail === 'string' ||
        typeof sBrand?.supportNote === 'string';
      let mergedBranding = pHasBrand ? pBrand : sHasBrand ? sBrand : undefined;
      if (pHasBrand && sHasBrand) {
        const newer =
          parseTsMs(sBrand?.updatedAt) > parseTsMs(pBrand?.updatedAt) ? sBrand : pBrand;
        const older = newer === sBrand ? pBrand : sBrand;
        mergedBranding = {
          ...older,
          ...newer,
          systemName: newer?.systemName || older?.systemName,
          systemLogo:
            typeof newer?.systemLogo === 'string' ? newer.systemLogo : older?.systemLogo || '',
          sidebarLinksEnabled:
            typeof newer?.sidebarLinksEnabled === 'boolean'
              ? newer.sidebarLinksEnabled
              : typeof older?.sidebarLinksEnabled === 'boolean'
                ? older.sidebarLinksEnabled
                : true,
          supportPhone:
            typeof newer?.supportPhone === 'string'
              ? newer.supportPhone
              : older?.supportPhone || '',
          supportWhatsApp:
            typeof newer?.supportWhatsApp === 'string'
              ? newer.supportWhatsApp
              : older?.supportWhatsApp || '',
          supportEmail:
            typeof newer?.supportEmail === 'string'
              ? newer.supportEmail
              : older?.supportEmail || '',
          supportNote:
            typeof newer?.supportNote === 'string'
              ? newer.supportNote
              : older?.supportNote || '',
        };
      }

      const pAdmin = primary?.adminAuth;
      const sAdmin = secondary?.adminAuth;
      let mergedAdminAuth = pAdmin?.username && pAdmin?.passwordHash ? pAdmin : sAdmin;
      if (
        pAdmin?.username &&
        pAdmin?.passwordHash &&
        sAdmin?.username &&
        sAdmin?.passwordHash
      ) {
        mergedAdminAuth =
          parseTsMs(sAdmin.updatedAt) > parseTsMs(pAdmin.updatedAt) ? sAdmin : pAdmin;
      }

      return {
        version: 1,
        exportedAt: new Date().toISOString(),
        ...(mergedAdminAuth ? { adminAuth: mergedAdminAuth } : {}),
        branding: mergedBranding,
        schools: Array.from(schoolMap.values()),
        users: Array.from(userMap.values()),
        schoolStates: statesMap,
      };
    },
    [parseTsMs, stateHasPayload]
  );

  const snapshotDiffersForTarget = useCallback(
    (source: AdminVaultSnapshot | null, target: AdminVaultSnapshot | null): boolean => {
      const brandDiffers = () => {
        if (
          !source?.branding ||
          (typeof source.branding.systemLogo !== 'string' &&
            typeof source.branding.systemName !== 'string' &&
            typeof source.branding.sidebarLinksEnabled !== 'boolean' &&
            typeof source.branding.supportPhone !== 'string' &&
            typeof source.branding.supportWhatsApp !== 'string' &&
            typeof source.branding.supportEmail !== 'string' &&
            typeof source.branding.supportNote !== 'string')
        ) {
          return false;
        }
        const sourceMs = parseTsMs(source.branding.updatedAt);
        const targetMs = parseTsMs(target?.branding?.updatedAt);
        const sourceLogo =
          typeof source.branding.systemLogo === 'string' ? source.branding.systemLogo : '';
        const targetLogo =
          typeof target?.branding?.systemLogo === 'string'
            ? target.branding.systemLogo
            : undefined;
        const sourceName = (source.branding.systemName || '').trim() || 'ROBEMA MFUMO';
        const targetName = (target?.branding?.systemName || '').trim() || 'ROBEMA MFUMO';
        const sourceLinksEnabled = source.branding.sidebarLinksEnabled !== false;
        const targetLinksEnabled = target?.branding?.sidebarLinksEnabled !== false;
        const sourcePhone = (source.branding.supportPhone || '').trim();
        const targetPhone = (target?.branding?.supportPhone || '').trim();
        const sourceWhatsApp = (source.branding.supportWhatsApp || '').trim();
        const targetWhatsApp = (target?.branding?.supportWhatsApp || '').trim();
        const sourceEmail = (source.branding.supportEmail || '').trim().toLowerCase();
        const targetEmail = (target?.branding?.supportEmail || '').trim().toLowerCase();
        const sourceNote = (source.branding.supportNote || '').trim();
        const targetNote = (target?.branding?.supportNote || '').trim();

        if (!target?.branding) {
          return (
            sourceLogo.length > 0 ||
            sourceName !== 'ROBEMA MFUMO' ||
            sourceLinksEnabled === false ||
            Boolean(sourcePhone) ||
            Boolean(sourceWhatsApp) ||
            Boolean(sourceEmail) ||
            Boolean(sourceNote)
          );
        }
        const logoChanged =
          typeof source.branding.systemLogo === 'string' &&
          sourceLogo !== (targetLogo || '') &&
          (sourceMs > targetMs || (!targetLogo && !targetMs));
        const nameChanged =
          typeof source.branding.systemName === 'string' &&
          sourceName !== targetName &&
          (sourceMs > targetMs || (!target.branding.systemName && !targetMs));
        const linksToggleChanged =
          typeof source.branding.sidebarLinksEnabled === 'boolean' &&
          sourceLinksEnabled !== targetLinksEnabled &&
          (sourceMs > targetMs || (target.branding.sidebarLinksEnabled === undefined && !targetMs));
        const supportChanged =
          (sourcePhone !== targetPhone ||
            sourceWhatsApp !== targetWhatsApp ||
            sourceEmail !== targetEmail ||
            sourceNote !== targetNote) &&
          (sourceMs > targetMs ||
            (!targetPhone && !targetWhatsApp && !targetEmail && !targetNote && !targetMs));
        return logoChanged || nameChanged || linksToggleChanged || supportChanged;
      };

      if (!source || source.schools.length === 0) {
        return brandDiffers();
      }
      if (!target) return true;

      const targetSchoolMap = new Map(target.schools.map((s) => [s.id, s]));
      for (const s of source.schools) {
        const ts = targetSchoolMap.get(s.id);
        if (!ts || parseTsMs(s.updatedAt) > parseTsMs(ts.updatedAt)) return true;
      }

      const targetUserMap = new Map(
        (target.users || []).map((u) => [String(u.id || ''), u])
      );
      for (const u of source.users || []) {
        const uid = String(u.id || '');
        if (!uid) continue;
        const tu = targetUserMap.get(uid);
        if (!tu || parseTsMs(u.updatedAt) > parseTsMs(tu.updatedAt)) return true;
      }

      for (const [sid, st] of Object.entries(source.schoolStates || {})) {
        if (!st || typeof st !== 'object') continue;
        const tst = target.schoolStates?.[sid] as { lastSaved?: unknown } | undefined;
        if (!tst) {
          if (stateHasPayload(st)) return true;
          continue;
        }
        if (!stateHasPayload(tst) && stateHasPayload(st)) return true;
        if (parseTsMs((st as { lastSaved?: unknown }).lastSaved) > parseTsMs(tst.lastSaved)) {
          return true;
        }
      }

      if (
        source.adminAuth?.username &&
        source.adminAuth?.passwordHash &&
        (!target.adminAuth?.passwordHash ||
          parseTsMs(source.adminAuth.updatedAt) > parseTsMs(target.adminAuth.updatedAt))
      ) {
        return true;
      }

      if (brandDiffers()) {
        return true;
      }

      return false;
    },
    [parseTsMs, stateHasPayload]
  );

  const applyVaultSnapshotToServerAndWorkspace = useCallback(
    async (
      incomingVault: AdminVaultSnapshot | null,
      options?: { showNotify?: boolean; pushLocalBackToCloud?: boolean }
    ): Promise<SchoolSummary[] | null> => {
      const currentAuth = authRef.current;
      if (!currentAuth || currentAuth.user.role !== 'super_admin') return null;
      if (remoteApplyInFlightRef.current) {
        if (incomingVault) {
          pendingRemoteSnapshotRef.current = incomingVault;
        }
        return null;
      }
      remoteApplyInFlightRef.current = true;

      try {
        // 1. Immediately apply incoming live school state & branding to React UI (clock-skew immune)
        const activeIdNow = activeSchoolIdRef.current;
        if (
          activeIdNow &&
          incomingVault?.schoolStates?.[activeIdNow] &&
          !dirtySchoolPushPendingRef.current
        ) {
          const incomingRawState = incomingVault.schoolStates[activeIdNow];
          const normalized = normalizeImportedState(incomingRawState);
          const incomingSig = `${activeIdNow}|${computeSchoolStateSyncSignature(normalized)}`;
          const liveSig = `${activeIdNow}|${computeSchoolStateSyncSignature(stateRef.current)}`;
          const incomingHasData = stateHasPayload(normalized);
          const liveHasData = stateHasPayload(stateRef.current);
          const liveMs = parseTsMs(stateRef.current.lastSaved);
          const incomingMs = parseTsMs(normalized.lastSaved);
          const notClearlyStaleOffline = !liveHasData || liveMs - incomingMs < 60000;
          if (
            (incomingHasData || !liveHasData) &&
            notClearlyStaleOffline &&
            incomingSig !== liveSig &&
            incomingSig !== lastSyncedStateSigRef.current
          ) {
            const stamp = `${activeIdNow}|${normalized.lastSaved || ''}`;
            suppressCloudPushStampRef.current = stamp;
            lastSyncedCloudStampRef.current = stamp;
            lastSyncedStateSigRef.current = incomingSig;
            setState(normalized);
          }
        }

        if (incomingVault?.branding) {
          const nextIncomingLogo =
            typeof incomingVault.branding.systemLogo === 'string'
              ? incomingVault.branding.systemLogo
              : undefined;
          const nextIncomingName =
            typeof incomingVault.branding.systemName === 'string' &&
            incomingVault.branding.systemName.trim()
              ? incomingVault.branding.systemName.trim().slice(0, 40)
              : undefined;
          const nextIncomingLinksEnabled =
            typeof incomingVault.branding.sidebarLinksEnabled === 'boolean'
              ? incomingVault.branding.sidebarLinksEnabled
              : undefined;
          if (
            (nextIncomingLogo !== undefined &&
              nextIncomingLogo !== publicBrandingRef.current.systemLogo) ||
            (nextIncomingName !== undefined &&
              nextIncomingName !== publicBrandingRef.current.systemName) ||
            (nextIncomingLinksEnabled !== undefined &&
              nextIncomingLinksEnabled !== publicBrandingRef.current.sidebarLinksEnabled)
          ) {
            setPublicBranding((prev) => ({
              ...prev,
              ...(nextIncomingLogo !== undefined ? { systemLogo: nextIncomingLogo } : {}),
              ...(nextIncomingName !== undefined ? { systemName: nextIncomingName } : {}),
              ...(nextIncomingLinksEnabled !== undefined
                ? { sidebarLinksEnabled: nextIncomingLinksEnabled }
                : {}),
            }));
          }

          const hasIncomingSupport =
            typeof incomingVault.branding.supportPhone === 'string' ||
            typeof incomingVault.branding.supportWhatsApp === 'string' ||
            typeof incomingVault.branding.supportEmail === 'string' ||
            typeof incomingVault.branding.supportNote === 'string';
          if (hasIncomingSupport) {
            const nextPhone =
              typeof incomingVault.branding.supportPhone === 'string'
                ? incomingVault.branding.supportPhone
                : supportContactsRef.current.phone || '';
            const nextWhatsApp =
              typeof incomingVault.branding.supportWhatsApp === 'string'
                ? incomingVault.branding.supportWhatsApp
                : supportContactsRef.current.whatsapp || '';
            const nextEmail =
              typeof incomingVault.branding.supportEmail === 'string'
                ? incomingVault.branding.supportEmail
                : supportContactsRef.current.email || '';
            const nextNote =
              typeof incomingVault.branding.supportNote === 'string'
                ? incomingVault.branding.supportNote
                : supportContactsRef.current.note || '';
            if (
              nextPhone !== (supportContactsRef.current.phone || '') ||
              nextWhatsApp !== (supportContactsRef.current.whatsapp || '') ||
              nextEmail !== (supportContactsRef.current.email || '') ||
              nextNote !== (supportContactsRef.current.note || '')
            ) {
              setSupportContacts({
                phone: nextPhone,
                whatsapp: nextWhatsApp,
                email: nextEmail,
                note: nextNote,
              });
            }
          }
        }

        const exportRes = await fetch('/api/admin/vault-export', {
          credentials: 'include',
          headers: { Authorization: `Bearer ${currentAuth.token}` },
        });
        if (!exportRes.ok) return null;
        const localServerVault = (await exportRes.json()) as AdminVaultSnapshot;

        const merged = mergeBackupSnapshots(incomingVault, localServerVault);
        if (!merged) return null;

        let refreshedList: SchoolSummary[] | null = null;
        const shouldRestoreToLocal = snapshotDiffersForTarget(merged, localServerVault);

        if (shouldRestoreToLocal) {
          const restoreRes = await fetch('/api/admin/vault-restore', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${currentAuth.token}`,
              'X-Client-Id': tabClientIdRef.current,
            },
            body: JSON.stringify({
              version: merged.version,
              adminAuth: merged.adminAuth,
              branding: merged.branding,
              schools: merged.schools,
              users: merged.users,
              schoolStates: merged.schoolStates,
              deletedSchoolIds: getDeletedSchoolIds(),
              mode: 'merge_newest',
            }),
          });
          if (restoreRes.ok) {
            const rData = (await restoreRes.json()) as {
              restoredSchools?: number;
              restoredUsers?: number;
              updatedSchools?: number;
              updatedStates?: number;
              updatedUsers?: number;
              updatedBranding?: boolean;
            };
            const listRes = await fetch('/api/admin/schools', {
              credentials: 'include',
              headers: { Authorization: `Bearer ${currentAuth.token}` },
            });
            if (listRes.ok) {
              const listJson = (await listRes.json()) as { schools?: SchoolSummary[] };
              if (Array.isArray(listJson.schools)) {
                refreshedList = listJson.schools;
                setSchools(listJson.schools);
              }
            }
            if (rData.updatedBranding) {
              fetchPublicBranding();
              void refreshPWACaches();
            }

            const currentActiveId = activeSchoolIdRef.current;
            if (
              currentActiveId &&
              merged.schoolStates?.[currentActiveId] &&
              !dirtySchoolPushPendingRef.current
            ) {
              const incomingRawState = merged.schoolStates[currentActiveId] as {
                lastSaved?: string;
              };
              const localRawState = localServerVault.schoolStates?.[currentActiveId] as
                | { lastSaved?: string }
                | undefined;
              const incomingMs = parseTsMs(incomingRawState.lastSaved);
              const localServerMs = parseTsMs(localRawState?.lastSaved);
              const liveStateMs = parseTsMs(stateRef.current.lastSaved);
              const normalized = normalizeImportedState(incomingRawState);
              const mergedSig = `${currentActiveId}|${computeSchoolStateSyncSignature(normalized)}`;
              const currentSig = `${currentActiveId}|${computeSchoolStateSyncSignature(stateRef.current)}`;

              if (
                mergedSig !== currentSig &&
                (incomingMs > localServerMs ||
                  incomingMs > liveStateMs ||
                  (!stateHasPayload(stateRef.current) && stateHasPayload(incomingRawState)))
              ) {
                const stamp = `${currentActiveId}|${normalized.lastSaved || ''}`;
                suppressCloudPushStampRef.current = stamp;
                lastSyncedCloudStampRef.current = stamp;
                lastSyncedStateSigRef.current = mergedSig;
                setState(normalized);
              }
            }

            const totalChanges =
              (rData.restoredSchools ?? 0) +
              (rData.restoredUsers ?? 0) +
              (rData.updatedSchools ?? 0) +
              (rData.updatedStates ?? 0) +
              (rData.updatedUsers ?? 0);

            if (options?.showNotify && totalChanges > 0) {
              notify(TRANSLATIONS[lang].adminHub.vaultRestoredMsg, 'success');
            }
          } else {
            notify(
              lang === 'sw'
                ? `Imeshindikana kuhifadhi shule kwenye server (${restoreRes.status}).`
                : `Failed to restore schools to server (${restoreRes.status}).`,
              'error'
            );
          }
        }

        await saveVaultSnapshot(merged);

        if (
          options?.pushLocalBackToCloud &&
          firebaseAuth.currentUser?.emailVerified &&
          snapshotDiffersForTarget(localServerVault, incomingVault)
        ) {
          setCloudSyncing(true);
          try {
            await syncSnapshotToFirestore(merged);
            setLastCloudSyncAt(new Date().toISOString());
          } catch {
            pendingSchoolSyncRetryRef.current = true;
          } finally {
            setCloudSyncing(false);
          }
        }

        return refreshedList;
      } catch {
        return null;
      } finally {
        remoteApplyInFlightRef.current = false;
        const queued = pendingRemoteSnapshotRef.current;
        if (queued) {
          pendingRemoteSnapshotRef.current = null;
          void applyVaultSnapshotToServerAndWorkspace(queued, {
            showNotify: false,
            pushLocalBackToCloud: false,
          });
        }
      }
    },
    [
      fetchPublicBranding,
      lang,
      mergeBackupSnapshots,
      notify,
      parseTsMs,
      snapshotDiffersForTarget,
      stateHasPayload,
    ]
  );

  const refreshSchools = useCallback(async () => {
    if (!auth || auth.user.role !== 'super_admin') return;
    const seq = ++refreshSchoolsSeqRef.current;
    try {
      const res = await fetch('/api/admin/schools', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      if (seq !== refreshSchoolsSeqRef.current) return;
      if (res.status === 401 || res.status === 403) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        handleSessionExpired(errBody.error);
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { schools?: SchoolSummary[] };
      let list = Array.isArray(data.schools) ? data.schools : [];

      if (!vaultCheckedRef.current) {
        vaultCheckedRef.current = true;
        try {
          const [cloudSnap, localVault] = await Promise.all([
            firebaseAuth.currentUser?.emailVerified
              ? loadSnapshotFromFirestore().catch(() => null)
              : Promise.resolve(null),
            loadVaultSnapshot().catch(() => null),
          ]);
          const combinedBackup = mergeBackupSnapshots(cloudSnap, localVault);
          if (combinedBackup) {
            const updatedList = await applyVaultSnapshotToServerAndWorkspace(combinedBackup, {
              showNotify: true,
              pushLocalBackToCloud: true,
            });
            if (updatedList) {
              list = updatedList;
            }
            if (firebaseAuth.currentUser?.emailVerified && cloudSnap) {
              setLastCloudSyncAt(new Date().toISOString());
            }
          } else if (list.length > 0) {
            await syncVaultToBrowser(auth.token);
          }
        } catch {
          // ignore vault restore fallback error without wiping existing backups
        }
      }

      if (seq !== refreshSchoolsSeqRef.current) return;
      setSchools((prev) => {
        if (list.length === 0 && prev.length > 0 && remoteApplyInFlightRef.current) {
          return prev;
        }
        return list;
      });
      setActiveSchoolId((currId) => {
        if (currId && !list.some((s) => s.id === currId)) {
          if (remoteApplyInFlightRef.current) return currId;
          serverHydratedSchoolRef.current = null;
          setState(createDefaultState());
          return null;
        }
        return currId;
      });
    } catch {
      // ignore transient error
    }
  }, [
    applyVaultSnapshotToServerAndWorkspace,
    auth,
    handleSessionExpired,
    mergeBackupSnapshots,
    syncVaultToBrowser,
  ]);

  useEffect(() => {
    if (auth?.user.role === 'super_admin' && !auth.user.mustChangePassword) {
      refreshSchools();
    }
  }, [auth, refreshSchools]);

  useEffect(() => {
    if (
      auth?.user.role === 'super_admin' &&
      firebaseUser?.emailVerified &&
      lastCloudUidSyncedRef.current !== firebaseUser.uid
    ) {
      lastCloudUidSyncedRef.current = firebaseUser.uid;
      vaultCheckedRef.current = false;
      if (firebaseUser.email) {
        void fetch('/api/admin/cloud-owner', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${auth.token}`,
            'X-Requested-With': 'XMLHttpRequest',
          },
          body: JSON.stringify({ uid: firebaseUser.uid, email: firebaseUser.email }),
        }).catch(() => {
          // ignore
        });
      }
      refreshSchools();
    }
    if (!firebaseUser) {
      lastCloudUidSyncedRef.current = null;
    }
  }, [auth, firebaseUser, refreshSchools]);

  // Real-time bidirectional Google Firestore listener with silent auto-recovery (syncs edits across Phone PWA & Web)
  useEffect(() => {
    if (auth?.user.role !== 'super_admin' || !firebaseUser?.emailVerified) return;

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const unsubscribe = subscribeFirestoreVault(
      (remoteSnapshot) => {
        void (async () => {
          await applyVaultSnapshotToServerAndWorkspace(remoteSnapshot, {
            showNotify: false,
            pushLocalBackToCloud: false,
          });
          setLastCloudSyncAt(new Date().toISOString());
        })();
      },
      () => {
        if (disposed) return;
        if (!reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            if (!disposed) {
              setVaultReconnectTick((v) => v + 1);
            }
          }, 3000);
        }
      }
    );

    const onOnlineReconnect = () => {
      if (!disposed) {
        setVaultReconnectTick((v) => v + 1);
      }
    };
    window.addEventListener('online', onOnlineReconnect);

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      window.removeEventListener('online', onOnlineReconnect);
      unsubscribe();
    };
  }, [
    auth?.user.role,
    firebaseUser?.uid,
    firebaseUser?.emailVerified,
    vaultReconnectTick,
    applyVaultSnapshotToServerAndWorkspace,
  ]);

  const refreshWardDatasets = useCallback(async (opts?: { silent?: boolean }) => {
    const currentAuth = authRef.current;
    if (!currentAuth || currentAuth.user.mustChangePassword) {
      setWardServerPayload(null);
      setWardCloudPayload(null);
      return;
    }
    const isAdmin = currentAuth.user.role === 'super_admin';
    if (!opts?.silent) setWardLoading(true);
    try {
      const [serverData, cloudData] = await Promise.all([
        fetch('/api/ward/results-data', {
          credentials: 'include',
          headers: { Authorization: `Bearer ${currentAuth.token}` },
        })
          .then(async (res) => {
            if (!res.ok) return null;
            return (await res.json()) as {
              schools?: SchoolSummary[];
              schoolStates?: Record<string, unknown>;
            };
          })
          .catch(() => null),
        isAdmin && firebaseAuth.currentUser?.emailVerified
          ? loadWardDataFromFirestore().catch(() => null)
          : Promise.resolve(null),
      ]);

      if (serverData && Array.isArray(serverData.schools)) {
        setWardServerPayload({
          schools: serverData.schools,
          schoolStates:
            serverData.schoolStates && typeof serverData.schoolStates === 'object'
              ? serverData.schoolStates
              : {},
        });
      }
      if (isAdmin && cloudData) {
        setWardCloudPayload(cloudData);
      } else if (!isAdmin) {
        setWardCloudPayload(null);
      }
    } finally {
      if (!opts?.silent) setWardLoading(false);
    }
  }, []);

  const refreshGlobalSettings = useCallback(async () => {
    const currentAuth = authRef.current;
    if (!currentAuth) return;
    try {
      const res = await fetch('/api/global-settings', {
        credentials: 'include',
        headers: { Authorization: `Bearer ${currentAuth.token}` },
      });
      if (res.status === 401 || res.status === 403) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
        if (res.status === 401 || errBody.code === 'SCHOOL_SUSPENDED') {
          handleSessionExpired(errBody.error);
        }
        return;
      }
      if (!res.ok) return;
      const data = (await res.json()) as { settings?: GlobalSystemSettings };
      if (data.settings) {
        setGlobalSettings(data.settings);
      }
    } catch {
      // Ignore transient errors offline
    }
  }, [handleSessionExpired]);

  useEffect(() => {
    if (auth && !auth.user.mustChangePassword) {
      void refreshGlobalSettings();
    }
  }, [auth, refreshGlobalSettings]);

  // Keep active exam selector aligned with globally enabled exam types
  useEffect(() => {
    if (!auth || auth.user.mustChangePassword) return;
    if (
      globalSettings.enabledExamTypes.length > 0 &&
      !globalSettings.enabledExamTypes.includes(state.ui.e)
    ) {
      const fallbackExam = globalSettings.enabledExamTypes[0];
      setState((prev) => ({
        ...prev,
        ui: { ...prev.ui, e: fallbackExam },
      }));
    }
  }, [auth, globalSettings.enabledExamTypes, state.ui.e]);

  // Load ward-scoped aggregation on sign-in and whenever user opens either ward page
  useEffect(() => {
    if (!auth || auth.user.mustChangePassword) {
      setWardServerPayload(null);
      setWardCloudPayload(null);
      return;
    }
    const isWardView =
      effectivePage === 'ward_school' ||
      effectivePage === 'ward_overall' ||
      effectivePage === 'print_results';
    void refreshWardDatasets({ silent: !isWardView });
  }, [auth, effectivePage, firebaseUser?.uid, firebaseUser?.emailVerified, refreshWardDatasets]);

  // Live Firestore listener for ward-wide multi-school results whenever Admin Mkuu views Ward pages
  useEffect(() => {
    if (
      !auth ||
      auth.user.role !== 'super_admin' ||
      !firebaseUser?.emailVerified ||
      (effectivePage !== 'ward_school' &&
        effectivePage !== 'ward_overall' &&
        effectivePage !== 'print_results')
    ) {
      if (auth && auth.user.role !== 'super_admin') {
        setWardCloudPayload(null);
      }
      return;
    }

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const unsubscribe = subscribeWardDataFromFirestore(
      (dataset) => {
        if (!disposed) {
          setWardCloudPayload(dataset);
        }
      },
      () => {
        if (disposed) return;
        if (!reconnectTimer) {
          reconnectTimer = setTimeout(() => {
            if (!disposed) {
              setWardReconnectTick((v) => v + 1);
            }
          }, 3000);
        }
      }
    );

    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      unsubscribe();
    };
  }, [auth, firebaseUser?.uid, firebaseUser?.emailVerified, effectivePage, wardReconnectTick]);

  // Real-time Server-Sent Events listener for same-server multi-user / multi-tab instant updates
  useEffect(() => {
    if (!auth || auth.user.mustChangePassword) return;
    let cancelled = false;
    let abortCtrl = new AbortController();
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const handleRealtimeEvent = async (evt: {
      type?: string;
      schoolId?: string;
      clientId?: string;
    }) => {
      if (cancelled || !evt?.type) return;
      if (evt.clientId && evt.clientId === tabClientIdRef.current) return;

      const currentAuth = authRef.current;
      if (!currentAuth) return;

      if (evt.type === 'branding_updated') {
        fetchPublicBranding();
        void fetchSupportContacts();
        void refreshPWACaches();
        void fetch('/api/preferences', {
          credentials: 'include',
          headers: { Authorization: `Bearer ${currentAuth.token}` },
        })
          .then(async (res) => {
            if (!res.ok) return;
            const data = (await res.json()) as { sidebarLinks?: unknown };
            const nextLinks = sanitizeSidebarLinks(data.sidebarLinks);
            lastSavedServerLinksSigRef.current = JSON.stringify(nextLinks);
            setSidebarLinks(nextLinks);
          })
          .catch(() => {
            // Ignore transient fetch error
          });
        return;
      }

      if (evt.type === 'preferences_updated') {
        try {
          const res = await fetch('/api/preferences', {
            credentials: 'include',
            headers: { Authorization: `Bearer ${currentAuth.token}` },
          });
          if (res.ok) {
            const data = (await res.json()) as { sidebarLinks?: unknown };
            const nextLinks = sanitizeSidebarLinks(data.sidebarLinks);
            lastSavedServerLinksSigRef.current = JSON.stringify(nextLinks);
            setSidebarLinks(nextLinks);
          }
        } catch {
          // Ignore transient fetch error
        }
        return;
      }

      if (evt.type === 'global_settings_updated') {
        void refreshGlobalSettings();
        return;
      }

      if (evt.type === 'announcements_updated') {
        void fetch('/api/announcements?mode=feed', {
          credentials: 'include',
          cache: 'no-store',
          headers: { Authorization: `Bearer ${currentAuth.token}` },
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((data: { announcements?: AnnouncementRecord[] } | null) => {
            if (Array.isArray(data?.announcements)) {
              setStaffAnnouncements(data.announcements);
            }
          })
          .catch(() => {});
        window.dispatchEvent(new CustomEvent('robema-announcements-updated'));
        return;
      }

      if (evt.type === 'ward_updated') {
        void refreshWardDatasets({ silent: true });
        return;
      }

      if (evt.type === 'schools_updated') {
        if (currentAuth.user.role === 'super_admin') {
          await refreshSchools();
          void syncVaultToBrowser(currentAuth.token);
          void refreshWardDatasets({ silent: true });
        }
        if (!evt.schoolId || evt.schoolId === currentAuth.user.schoolId) {
          window.dispatchEvent(new CustomEvent('robema-auth-refresh'));
          window.dispatchEvent(
            new CustomEvent('robema-staff-updated', { detail: { schoolId: evt.schoolId } })
          );
        }
        return;
      }

      if (
        evt.type === 'school_state_updated' &&
        evt.schoolId &&
        currentAuth.user.role === 'super_admin' &&
        evt.schoolId !== activeSchoolIdRef.current &&
        firebaseAuth.currentUser?.emailVerified
      ) {
        void checkAndFlushPendingCloudSync(currentAuth.token);
      }

      if (
        evt.type === 'school_state_updated' &&
        evt.schoolId &&
        evt.schoolId === activeSchoolIdRef.current
      ) {
        if (dirtySchoolPushPendingRef.current) return;
        try {
          const res = await fetch(`/api/schools/${evt.schoolId}/state`, {
            credentials: 'include',
            headers: { Authorization: `Bearer ${currentAuth.token}` },
          });
          if (!res.ok) return;
          const data = (await res.json()) as { state?: unknown };
          if (!data.state || cancelled || evt.schoolId !== activeSchoolIdRef.current) return;
          const normalized = normalizeImportedState(data.state);
          const nextSig = `${evt.schoolId}|${computeSchoolStateSyncSignature(normalized)}`;
          const liveSig = `${evt.schoolId}|${computeSchoolStateSyncSignature(stateRef.current)}`;
          if (nextSig !== liveSig) {
            const stamp = `${evt.schoolId}|${normalized.lastSaved || ''}`;
            suppressCloudPushStampRef.current = stamp;
            lastSyncedCloudStampRef.current = stamp;
            lastSyncedStateSigRef.current = nextSig;
            setState(normalized);
            if (
              currentAuth.user.role === 'super_admin' &&
              firebaseAuth.currentUser?.emailVerified
            ) {
              const summary = schoolsRef.current.find((s) => s.id === evt.schoolId);
              void syncSchoolStateToFirestore(evt.schoolId, normalized, summary)
                .then((pushed) => {
                  if (pushed) setLastCloudSyncAt(new Date().toISOString());
                })
                .catch(() => {
                  pendingSchoolSyncRetryRef.current = true;
                });
            }
          }
        } catch {
          // Ignore transient fetch errors
        }
      }
    };

    const connectStream = async () => {
      if (cancelled) return;
      abortCtrl = new AbortController();
      try {
        const res = await fetch('/api/realtime/events', {
          credentials: 'include',
          headers: { Authorization: `Bearer ${auth.token}` },
          signal: abortCtrl.signal,
        });
        if (!res.ok || !res.body) throw new Error('Stream unavailable');

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';

        while (!cancelled) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() || '';
          for (const frame of frames) {
            const dataLines = frame
              .split('\n')
              .filter((line) => line.startsWith('data:'))
              .map((line) => line.slice(5).trim());
            if (dataLines.length === 0) continue;
            try {
              const parsed = JSON.parse(dataLines.join('\n')) as {
                type?: string;
                schoolId?: string;
                clientId?: string;
              };
              void handleRealtimeEvent(parsed);
            } catch {
              // ignore malformed chunk
            }
          }
        }
      } catch {
        // Reconnect silently on transient drop
      }
      if (!cancelled) {
        reconnectTimer = setTimeout(() => {
          void connectStream();
        }, 2000);
      }
    };

    void connectStream();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      abortCtrl.abort();
    };
  }, [
    auth,
    fetchPublicBranding,
    refreshGlobalSettings,
    refreshSchools,
    refreshWardDatasets,
    checkAndFlushPendingCloudSync,
    syncVaultToBrowser,
  ]);

  const handleConnectCloudSync = useCallback(async () => {
    setCloudSyncing(true);
    try {
      const user = await signInWithGoogleForCloudSync();
      setFirebaseUser(user);
      lastCloudUidSyncedRef.current = user.uid;
      vaultCheckedRef.current = false;
      await refreshSchools();
      setLastCloudSyncAt(new Date().toISOString());
      notify(
        lang === 'sw'
          ? 'Hifadhi ya Kudumu (Google Firestore) imeunganishwa na kusawazishwa.'
          : 'Permanent Cloud Backup (Google Firestore) connected and synced.',
        'success'
      );
    } catch (err) {
      const code = (err as { code?: string } | null)?.code || '';
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      const msg =
        code === 'auth/unauthorized-domain'
          ? lang === 'sw'
            ? `Domain hii (${host}) haijaruhusiwa kwenye Firebase. Nenda Firebase Console → Authentication → Settings → Authorized domains kisha ongeza "${host}".`
            : `This domain (${host}) is not authorized in Firebase. Go to Firebase Console → Authentication → Settings → Authorized domains and add "${host}".`
          : code === 'auth/popup-blocked'
            ? lang === 'sw'
              ? 'Dirisha la kuingia Google limezuiwa na kivinjari. Ruhusu pop-up kisha jaribu tena.'
              : 'Google sign-in popup was blocked by your browser. Please allow popups and try again.'
            : code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request'
              ? lang === 'sw'
                ? 'Ulifunga dirisha la kuingia Google kabla halijakamilika.'
                : 'Google sign-in was closed before completing.'
              : code === 'auth/network-request-failed'
                ? lang === 'sw'
                  ? 'Hitilafu ya mtandao wakati wa kuunganisha Google. Angalia intaneti kisha jaribu tena.'
                  : 'Network error while connecting Google. Check your connection and try again.'
                : code === 'auth/operation-not-allowed'
                  ? lang === 'sw'
                    ? 'Google Sign-In haijawashwa kwenye Firebase Console (Authentication → Sign-in method).'
                    : 'Google Sign-In is not enabled in Firebase Console (Authentication → Sign-in method).'
                  : lang === 'sw'
                    ? `Imeshindikana kuunganisha Google Firestore${code ? ` (${code})` : ''}. Jaribu tena.`
                    : `Could not connect Google Firestore${code ? ` (${code})` : ''}. Please try again.`;
      notify(msg, 'error');
    } finally {
      setCloudSyncing(false);
    }
  }, [lang, notify, refreshSchools]);

  const handleSyncCloudNow = useCallback(async () => {
    if (!auth || auth.user.role !== 'super_admin') return;
    setCloudSyncing(true);
    try {
      vaultCheckedRef.current = false;
      await refreshSchools();
      if (activeSchoolId && firebaseAuth.currentUser?.emailVerified) {
        const summary = schoolsRef.current.find((s) => s.id === activeSchoolId);
        await syncSchoolStateToFirestore(activeSchoolId, stateRef.current, summary);
        lastSyncedStateSigRef.current = `${activeSchoolId}|${computeSchoolStateSyncSignature(stateRef.current)}`;
      }
      setLastCloudSyncAt(new Date().toISOString());
      notify(
        lang === 'sw'
          ? 'Shule, walimu na alama vimesawazishwa kwenye hifadhi ya kudumu.'
          : 'Schools, staff accounts, and marks synced to permanent storage.',
        'success'
      );
    } catch {
      pendingSchoolSyncRetryRef.current = true;
    } finally {
      setCloudSyncing(false);
    }
  }, [auth, activeSchoolId, lang, notify, refreshSchools]);

  const handleDisconnectCloudSync = useCallback(async () => {
    await signOutFirebaseCloud();
    setFirebaseUser(null);
    setLastCloudSyncAt(null);
    lastCloudUidSyncedRef.current = null;
  }, []);

  // Hydrate isolated school state from Firestore + backend API when activeSchoolId changes
  useEffect(() => {
    if (!auth || auth.user.mustChangePassword || !activeSchoolId) return;
    if (serverHydratedSchoolRef.current === activeSchoolId) return;

    let cancelled = false;
    setSchoolLoading(true);

    (async () => {
      try {
        const [apiResult, firestoreRaw] = await Promise.all([
          fetch(`/api/schools/${activeSchoolId}/state`, {
            credentials: 'include',
            headers: { Authorization: `Bearer ${auth.token}` },
          })
            .then(async (res) => {
              if (res.status === 401 || res.status === 403) {
                const errBody = (await res.json().catch(() => ({}))) as { error?: string };
                return { authError: res.status, error: errBody.error, state: null as SchoolState | null };
              }
              if (!res.ok) {
                return { authError: 0, error: `HTTP ${res.status}`, state: null as SchoolState | null };
              }
              const data = (await res.json()) as { state?: unknown };
              return {
                authError: 0,
                error: null as string | null,
                state: data.state ? normalizeImportedState(data.state) : null,
              };
            })
            .catch((err) => ({
              authError: 0,
              error: err instanceof Error ? err.message : 'Network error',
              state: null as SchoolState | null,
            })),
          firebaseAuth.currentUser?.emailVerified
            ? loadSchoolStateFromFirestore(activeSchoolId).catch(() => null)
            : Promise.resolve(null),
        ]);

        if (cancelled) return;

        if (apiResult.authError === 401 || apiResult.authError === 403) {
          if (apiResult.authError === 401 || auth.user.role !== 'super_admin') {
            handleSessionExpired(apiResult.error || undefined);
          } else {
            setActiveSchoolId(null);
            setActivePage('schools');
          }
          return;
        }

        const firestoreState = firestoreRaw ? normalizeImportedState(firestoreRaw) : null;
        const serverState = apiResult.state;
        const cachedFallback = !serverState && !firestoreState
          ? loadCachedSchoolState(activeSchoolId, auth.user.id)
          : null;

        let chosenState: SchoolState | null = serverState || cachedFallback;
        let preferFirestore = false;

        if (firestoreState && !serverState) {
          chosenState = firestoreState;
          preferFirestore = true;
        } else if (firestoreState && serverState) {
          const fsHas = stateHasPayload(firestoreState);
          const srvHas = stateHasPayload(serverState);
          if (fsHas && !srvHas) {
            chosenState = firestoreState;
            preferFirestore = true;
          } else if (
            parseTsMs(firestoreState.lastSaved) > parseTsMs(serverState.lastSaved) &&
            (fsHas || !srvHas)
          ) {
            chosenState = firestoreState;
            preferFirestore = true;
          }
        }

        if (chosenState) {
          lastServerConfirmedStateRef.current = chosenState;
          const existingQueue = loadOfflineQueue(activeSchoolId, auth.user.id);
          const queuedCount = countPendingDeltas(existingQueue);
          const displayState = queuedCount > 0 ? applyDeltasToState(chosenState, existingQueue) : chosenState;
          setPendingOfflineCount(queuedCount);
          saveCachedSchoolState(activeSchoolId, auth.user.id, displayState);

          const stamp = `${activeSchoolId}|${displayState.lastSaved || ''}`;
          suppressCloudPushStampRef.current = stamp;
          lastSyncedCloudStampRef.current = stamp;
          lastSyncedStateSigRef.current = `${activeSchoolId}|${computeSchoolStateSyncSignature(displayState)}`;
          lastServerSyncedPayloadSigRef.current =
            queuedCount > 0
              ? ''
              : `${activeSchoolId}|${computeSchoolStateSyncSignature(displayState)}|${displayState.ui.c}|${displayState.ui.e}|${displayState.ui.k}|${displayState.ui.s}|${displayState.ui.all}`;
          lastSyncedMarksSigRef.current = JSON.stringify(chosenState.marks || {});
          dirtySchoolPushPendingRef.current = false;
          setState(displayState);

          if (preferFirestore) {
            void fetch(`/api/schools/${activeSchoolId}/state`, {
              method: 'PUT',
              credentials: 'include',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${auth.token}`,
                'X-Requested-With': 'XMLHttpRequest',
                'X-Client-Id': tabClientIdRef.current,
              },
              body: JSON.stringify({ state: chosenState }),
            }).catch(() => {
              // Keep live Firestore state loaded even if local mirror fails
            });
          }
        }
      } catch {
        // Keep current view cleanly without blocking error banners
      } finally {
        if (!cancelled) {
          serverHydratedSchoolRef.current = activeSchoolId;
          setSchoolLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [auth, activeSchoolId, handleSessionExpired, parseTsMs, stateHasPayload]);

  // Fast debounced isolated school persistence (local server + SSE broadcast)
  useEffect(() => {
    if (
      !auth ||
      auth.user.mustChangePassword ||
      !activeSchoolId ||
      serverHydratedSchoolRef.current !== activeSchoolId
    ) {
      return;
    }

    const persistSig = `${activeSchoolId}|${computeSchoolStateSyncSignature(state)}|${state.ui.c}|${state.ui.e}|${state.ui.k}|${state.ui.s}|${state.ui.all}`;
    if (persistSig === lastServerSyncedPayloadSigRef.current) {
      return;
    }

    const currentMarksSig = JSON.stringify(state.marks || {});
    const invalidMark = findOutOfRangeMark(state.marks, state.set.maxMark);
    if (invalidMark && currentMarksSig !== lastSyncedMarksSigRef.current) {
      notify(
        lang === 'sw'
          ? `Kuhifadhi kumezuiwa: Alama haiwezi kuzidi ukomo wa ${state.set.maxMark} au kuwa chini ya 0! (Imepatikana: ${invalidMark.value})`
          : `Save blocked: Score cannot exceed ${state.set.maxMark} or be below 0! (Found: ${invalidMark.value})`,
        'error'
      );
      return;
    }

    const queueOfflineSnapshot = () => {
      const baseRef = lastServerConfirmedStateRef.current || state;
      const updatedQueue = mergeStateDeltasIntoQueue(activeSchoolId, auth.user.id, baseRef, state);
      const count = countPendingDeltas(updatedQueue);
      setPendingOfflineCount(count);
      saveCachedSchoolState(activeSchoolId, auth.user.id, state);
    };

    const timer = setTimeout(() => {
      saveCachedSchoolState(activeSchoolId, auth.user.id, state);
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        queueOfflineSnapshot();
        lastServerSyncedPayloadSigRef.current = '';
        return;
      }
      lastServerSyncedPayloadSigRef.current = persistSig;
      fetch(`/api/schools/${activeSchoolId}/state`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth.token}`,
          'X-Requested-With': 'XMLHttpRequest',
          'X-Client-Id': tabClientIdRef.current,
        },
        body: JSON.stringify({ state }),
      })
        .then(async (res) => {
          if (res.status === 401) {
            const errBody = (await res.json().catch(() => ({}))) as { error?: string };
            handleSessionExpired(errBody.error);
            return;
          }
          if (res.status === 403) {
            const errBody = (await res.json().catch(() => ({}))) as {
              error?: string;
              code?: string;
            };
            if (errBody.code === 'SCHOOL_SUSPENDED') {
              handleSessionExpired(errBody.error);
              return;
            }
            notify(errBody.error || t.examLifecycle.cannotEditLocked, 'error');
            const stRes = await fetch(`/api/schools/${activeSchoolId}/state`, {
              credentials: 'include',
              headers: { Authorization: `Bearer ${auth.token}` },
            }).catch(() => null);
            if (stRes?.ok) {
              const stData = (await stRes.json()) as { state?: unknown };
              if (stData.state) {
                const normalized = normalizeImportedState(stData.state);
                const stamp = `${activeSchoolId}|${normalized.lastSaved || ''}`;
                suppressCloudPushStampRef.current = stamp;
                lastSyncedCloudStampRef.current = stamp;
                lastSyncedStateSigRef.current = `${activeSchoolId}|${computeSchoolStateSyncSignature(normalized)}`;
                lastServerConfirmedStateRef.current = normalized;
                setState(normalized);
              }
            }
            return;
          }
          if (res.status === 400) {
            const errBody = (await res.json().catch(() => ({}))) as {
              error?: string;
              code?: string;
            };
            notify(
              errBody.error ||
                (lang === 'sw'
                  ? `Alama haiwezi kuzidi ukomo wa ${state.set.maxMark}!`
                  : `Score cannot exceed the maximum limit of ${state.set.maxMark}!`),
              'error'
            );
            const stRes = await fetch(`/api/schools/${activeSchoolId}/state`, {
              credentials: 'include',
              headers: { Authorization: `Bearer ${auth.token}` },
            }).catch(() => null);
            if (stRes?.ok) {
              const stData = (await stRes.json()) as { state?: unknown };
              if (stData.state) {
                const normalized = normalizeImportedState(stData.state);
                const stamp = `${activeSchoolId}|${normalized.lastSaved || ''}`;
                suppressCloudPushStampRef.current = stamp;
                lastSyncedCloudStampRef.current = stamp;
                lastSyncedStateSigRef.current = `${activeSchoolId}|${computeSchoolStateSyncSignature(normalized)}`;
                lastServerConfirmedStateRef.current = normalized;
                setState(normalized);
              }
            }
            return;
          }
          if (!res.ok) {
            if (res.status >= 500) {
              queueOfflineSnapshot();
              lastServerSyncedPayloadSigRef.current = '';
            }
            return;
          }
          lastSyncedMarksSigRef.current = currentMarksSig;
          lastServerConfirmedStateRef.current = state;
          if (auth.user.role === 'super_admin') {
            void syncVaultToBrowser(auth.token, { skipFirestore: true });
          }
        })
        .catch(() => {
          queueOfflineSnapshot();
          lastServerSyncedPayloadSigRef.current = '';
        });
    }, 200);

    return () => clearTimeout(timer);
  }, [
    state,
    auth,
    activeSchoolId,
    handleSessionExpired,
    lang,
    notify,
    syncVaultToBrowser,
    t.examLifecycle.cannotEditLocked,
  ]);

  // Offline Mode: track connectivity, flush queued mark/remark deltas, and auto-sync dirty cloud changes
  const flushOfflineQueue = useCallback(async () => {
    const currentAuth = authRef.current;
    const schoolId = activeSchoolIdRef.current;
    if (!currentAuth || !schoolId || offlineFlushInFlightRef.current) return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;

    const queue = loadOfflineQueue(schoolId, currentAuth.user.id);
    const pendingCount = countPendingDeltas(queue);
    setPendingOfflineCount(pendingCount);
    if (pendingCount === 0) return;

    offlineFlushInFlightRef.current = true;
    setFlushingOfflineQueue(true);
    try {
      const getRes = await fetch(`/api/schools/${schoolId}/state`, {
        credentials: 'include',
        headers: { Authorization: `Bearer ${currentAuth.token}` },
      });
      if (!getRes.ok) return;
      const getData = (await getRes.json()) as { state?: unknown };
      const freshBase = getData.state
        ? normalizeImportedState(getData.state)
        : lastServerConfirmedStateRef.current || stateRef.current;

      const merged = applyDeltasToState(freshBase, queue);
      const putRes = await fetch(`/api/schools/${schoolId}/state`, {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${currentAuth.token}`,
          'X-Requested-With': 'XMLHttpRequest',
          'X-Client-Id': tabClientIdRef.current,
          'X-Offline-Sync': '1',
        },
        body: JSON.stringify({ state: merged }),
      });
      if (!putRes.ok) return;

      clearOfflineQueue(schoolId, currentAuth.user.id);
      setPendingOfflineCount(0);
      lastServerConfirmedStateRef.current = merged;
      lastSyncedMarksSigRef.current = JSON.stringify(merged.marks || {});
      saveCachedSchoolState(schoolId, currentAuth.user.id, merged);
      const stamp = `${schoolId}|${merged.lastSaved || ''}`;
      suppressCloudPushStampRef.current = stamp;
      lastSyncedCloudStampRef.current = stamp;
      lastSyncedStateSigRef.current = `${schoolId}|${computeSchoolStateSyncSignature(merged)}`;
      lastServerSyncedPayloadSigRef.current = `${schoolId}|${computeSchoolStateSyncSignature(merged)}|${merged.ui.c}|${merged.ui.e}|${merged.ui.k}|${merged.ui.s}|${merged.ui.all}`;
      setState(merged);
      notify(
        lang === 'sw'
          ? `Mabadiliko ${pendingCount} yaliyohifadhiwa bila mtandao yamesawazishwa kikamilifu!`
          : `${pendingCount} offline changes synced successfully!`,
        'success'
      );
      if (currentAuth.user.role === 'super_admin' && firebaseAuth.currentUser?.emailVerified) {
        void checkAndFlushPendingCloudSync(currentAuth.token, true);
      }
    } catch {
      // Keep queue intact until connection stabilizes
    } finally {
      offlineFlushInFlightRef.current = false;
      setFlushingOfflineQueue(false);
    }
  }, [checkAndFlushPendingCloudSync, lang, notify]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void flushOfflineQueue();
      const currentAuth = authRef.current;
      if (currentAuth?.user.role === 'super_admin' && firebaseAuth.currentUser?.emailVerified) {
        void checkAndFlushPendingCloudSync(currentAuth.token, true);
      }
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    const handleFocusSync = () => {
      if (document.visibilityState !== 'visible') return;
      if (navigator.onLine) {
        void flushOfflineQueue();
        const currentAuth = authRef.current;
        if (currentAuth?.user.role === 'super_admin' && firebaseAuth.currentUser?.emailVerified) {
          void checkAndFlushPendingCloudSync(currentAuth.token);
        }
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleFocusSync);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleFocusSync);
    };
  }, [checkAndFlushPendingCloudSync, flushOfflineQueue]);

  // Initial auto-sync check for Super Admin when Firebase-authenticated
  useEffect(() => {
    if (!auth || auth.user.role !== 'super_admin' || !firebaseUser?.emailVerified) return;
    const t = setTimeout(() => {
      void checkAndFlushPendingCloudSync(auth.token);
    }, 1800);
    return () => clearTimeout(t);
  }, [auth, firebaseUser, checkAndFlushPendingCloudSync]);

  // Fast debounced targeted single-school Google Firestore sync + tab-hide/online flush
  useEffect(() => {
    if (
      !auth ||
      auth.user.role !== 'super_admin' ||
      !activeSchoolId ||
      serverHydratedSchoolRef.current !== activeSchoolId ||
      !firebaseUser?.emailVerified
    ) {
      return;
    }

    const stamp = `${activeSchoolId}|${state.lastSaved || ''}`;
    const stateSig = `${activeSchoolId}|${computeSchoolStateSyncSignature(state)}`;
    if (
      stamp === suppressCloudPushStampRef.current ||
      stamp === lastSyncedCloudStampRef.current ||
      stateSig === lastSyncedStateSigRef.current
    ) {
      dirtySchoolPushPendingRef.current = false;
      return;
    }

    dirtySchoolPushPendingRef.current = true;

    const pushStateToFirestore = () => {
      const latestState = stateRef.current;
      const latestStamp = `${activeSchoolId}|${latestState.lastSaved || ''}`;
      const latestSig = `${activeSchoolId}|${computeSchoolStateSyncSignature(latestState)}`;
      if (
        latestStamp === suppressCloudPushStampRef.current ||
        latestStamp === lastSyncedCloudStampRef.current ||
        latestSig === lastSyncedStateSigRef.current
      ) {
        dirtySchoolPushPendingRef.current = false;
        return;
      }
      const latestInvalidMark = findOutOfRangeMark(latestState.marks, latestState.set.maxMark);
      if (latestInvalidMark && JSON.stringify(latestState.marks || {}) !== lastSyncedMarksSigRef.current) {
        dirtySchoolPushPendingRef.current = false;
        return;
      }
      setCloudSyncing(true);
      const summary = schoolsRef.current.find((s) => s.id === activeSchoolId);
      void syncSchoolStateToFirestore(activeSchoolId, latestState, summary)
        .then((pushed) => {
          if (pushed) {
            lastSyncedCloudStampRef.current = latestStamp;
            lastSyncedStateSigRef.current = latestSig;
            dirtySchoolPushPendingRef.current = false;
            pendingSchoolSyncRetryRef.current = false;
            setLastCloudSyncAt(new Date().toISOString());
          }
        })
        .catch(() => {
          pendingSchoolSyncRetryRef.current = true;
          dirtySchoolPushPendingRef.current = false;
        })
        .finally(() => {
          setCloudSyncing(false);
        });
    };

    const timer = setTimeout(pushStateToFirestore, 350);

    const flushOnLeave = () => {
      clearTimeout(timer);
      if (dirtySchoolPushPendingRef.current || pendingSchoolSyncRetryRef.current) {
        pushStateToFirestore();
      }
      const leaveState = stateRef.current;
      if (
        findOutOfRangeMark(leaveState.marks, leaveState.set.maxMark) &&
        JSON.stringify(leaveState.marks || {}) !== lastSyncedMarksSigRef.current
      ) {
        return;
      }
      try {
        void fetch(`/api/schools/${activeSchoolId}/state`, {
          method: 'PUT',
          credentials: 'include',
          keepalive: true,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${auth.token}`,
            'X-Requested-With': 'XMLHttpRequest',
            'X-Client-Id': tabClientIdRef.current,
          },
          body: JSON.stringify({ state: leaveState }),
        });
      } catch {
        // ignore keepalive failure
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushOnLeave();
    };
    const onOnlineRetry = () => {
      if (pendingSchoolSyncRetryRef.current || dirtySchoolPushPendingRef.current) {
        pushStateToFirestore();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pagehide', flushOnLeave);
    window.addEventListener('online', onOnlineRetry);

    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', flushOnLeave);
      window.removeEventListener('online', onOnlineRetry);
    };
  }, [state, auth, activeSchoolId, firebaseUser?.uid, firebaseUser?.emailVerified]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(timer);
  }, [toast]);

  const updateState = useCallback((updater: (prev: SchoolState) => SchoolState) => {
    setState((prev) => ({
      ...updater(prev),
      lastSaved: new Date().toISOString(),
    }));
  }, []);

  const navigateToPage = useCallback(
    (p: PageId, customUpdater?: (prev: SchoolState) => SchoolState) => {
      if (!allowedPages.includes(p)) return;
      hasUserNavigatedRef.current = true;
      if (p !== effectivePage) {
        setPageHistory((prev) => {
          const next = prev[prev.length - 1] === effectivePage ? prev : [...prev, effectivePage];
          return next.slice(-25);
        });
      }
      setActivePage(p);
      setState((prev) => {
        const updated = customUpdater ? customUpdater(prev) : prev;
        return { ...updated, ui: { ...updated.ui, p } };
      });
    },
    [allowedPages, effectivePage]
  );

  const setPage = useCallback(
    (p: PageId) => {
      navigateToPage(p);
    },
    [navigateToPage]
  );

  const rootPage: PageId = 'dash';

  const handleGoBack = useCallback(() => {
    hasUserNavigatedRef.current = true;
    for (let i = pageHistory.length - 1; i >= 0; i--) {
      const candidate = pageHistory[i];
      if (candidate !== effectivePage && allowedPages.includes(candidate)) {
        setPageHistory(pageHistory.slice(0, i));
        setActivePage(candidate);
        setState((prev) => ({ ...prev, ui: { ...prev.ui, p: candidate } }));
        return;
      }
    }
    if (effectivePage !== rootPage && allowedPages.includes(rootPage)) {
      setPageHistory([]);
      setActivePage(rootPage);
      setState((prev) => ({ ...prev, ui: { ...prev.ui, p: rootPage } }));
    }
  }, [pageHistory, effectivePage, allowedPages, rootPage]);

  const setClass = useCallback((c: SchoolClass) => {
    setState((prev) => {
      const firstInClass = prev.stu.find((s) => s.c === c);
      return {
        ...prev,
        ui: { ...prev.ui, c, s: firstInClass ? firstInClass.id : 0, all: false },
      };
    });
  }, []);

  const setExam = useCallback((e: ExamType) => {
    setState((prev) => ({ ...prev, ui: { ...prev.ui, e } }));
  }, []);

  const setKipindi = useCallback((k: string) => {
    setState((prev) => ({ ...prev, ui: { ...prev.ui, k } }));
  }, []);

  const setStudentId = useCallback((s: number) => {
    setState((prev) => ({ ...prev, ui: { ...prev.ui, s, all: false } }));
  }, []);

  const handleChangeAnalyticsFormat = useCallback((next: AnalyticsFormatConfig) => {
    setAnalyticsFormat(next);
    saveAnalyticsFormat(next);
  }, []);

  const handleChangeReportsFormat = useCallback((next: AnalyticsFormatConfig) => {
    setReportsFormat(next);
    saveReportsFormat(next);
  }, []);

  const handleChangeResultsFormat = useCallback((next: AnalyticsFormatConfig) => {
    setResultsFormat(next);
    saveResultsFormat(next);
  }, []);

  const handleUpdateGlobalLogo = useCallback(
    async (logo: string | undefined) => {
      if (!auth || auth.user.role !== 'super_admin') return;
      try {
        const rendered = logo ? await renderPwaIconSet(logo) : null;
        if (rendered?.logoHash) {
          backfilledLogoHashRef.current = rendered.logoHash;
        }
        const res = await fetch('/api/admin/branding', {
          method: 'PUT',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${auth.token}`,
            'X-Client-Id': tabClientIdRef.current,
          },
          body: JSON.stringify({
            systemLogo: logo || '',
            pwaIcon192: rendered?.pwaIcon192 || '',
            pwaIcon512: rendered?.pwaIcon512 || '',
            pwaMaskable512: rendered?.pwaMaskable512 || '',
            appleTouch180: rendered?.appleTouch180 || '',
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            systemName?: string;
            logoHash?: string;
            hasPreRenderedIcons?: boolean;
          };
          const activeName =
            (data.systemName || publicBrandingRef.current.systemName || '').trim() ||
            'ROBEMA MFUMO';
          setPublicBranding((prev) => ({
            ...prev,
            systemName: activeName,
            systemLogo: logo || '',
            logoHash: data.logoHash || rendered?.logoHash || '',
            hasPreRenderedIcons: Boolean(data.hasPreRenderedIcons),
          }));
          if (firebaseAuth.currentUser?.emailVerified) {
            void syncBrandingToFirestore({
              systemLogo: logo || '',
              systemName: activeName,
              sidebarLinksEnabled: publicBrandingRef.current.sidebarLinksEnabled,
            }).catch(() => {
              // Retry via vault sync
            });
          }
          syncVaultToBrowser(auth.token);
          void refreshPWACaches();
        }
      } catch {
        // Ignore transient branding update failure
      }
    },
    [auth, syncVaultToBrowser]
  );

  const handleUpdateSystemName = useCallback(
    async (rawName: string) => {
      if (!auth || auth.user.role !== 'super_admin') return;
      const cleanName =
        rawName.replace(/\s+/g, ' ').trim().slice(0, 40) || 'ROBEMA MFUMO';
      const res = await fetch('/api/admin/branding', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth.token}`,
          'X-Client-Id': tabClientIdRef.current,
        },
        body: JSON.stringify({
          systemName: cleanName,
        }),
      });
      if (!res.ok) {
        throw new Error('Failed to update system name');
      }
      const data = (await res.json()) as {
        systemName?: string;
        systemLogo?: string;
        sidebarLinksEnabled?: boolean;
        logoHash?: string;
        hasPreRenderedIcons?: boolean;
      };
      const savedName = (data.systemName || cleanName).trim() || 'ROBEMA MFUMO';
      setPublicBranding((prev) => ({
        ...prev,
        systemName: savedName,
        ...(typeof data.systemLogo === 'string' ? { systemLogo: data.systemLogo } : {}),
        ...(typeof data.sidebarLinksEnabled === 'boolean'
          ? { sidebarLinksEnabled: data.sidebarLinksEnabled }
          : {}),
        ...(data.logoHash ? { logoHash: data.logoHash } : {}),
      }));
      if (firebaseAuth.currentUser?.emailVerified) {
        void syncBrandingToFirestore({
          systemName: savedName,
          systemLogo: publicBrandingRef.current.systemLogo || '',
          sidebarLinksEnabled:
            typeof data.sidebarLinksEnabled === 'boolean'
              ? data.sidebarLinksEnabled
              : publicBrandingRef.current.sidebarLinksEnabled,
        }).catch(() => {
          // Retry via vault sync
        });
      }
      syncVaultToBrowser(auth.token);
      void refreshPWACaches();
    },
    [auth, syncVaultToBrowser]
  );

  const handleToggleSidebarLinksEnabled = useCallback(
    async (enabled: boolean) => {
      if (!auth || auth.user.role !== 'super_admin') return;
      const res = await fetch('/api/admin/branding', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth.token}`,
          'X-Client-Id': tabClientIdRef.current,
        },
        body: JSON.stringify({
          sidebarLinksEnabled: enabled,
        }),
      });
      if (!res.ok) {
        throw new Error('Failed to update sidebar links visibility');
      }
      const data = (await res.json()) as {
        systemName?: string;
        systemLogo?: string;
        sidebarLinksEnabled?: boolean;
      };
      const resolvedEnabled =
        typeof data.sidebarLinksEnabled === 'boolean' ? data.sidebarLinksEnabled : enabled;
      setPublicBranding((prev) => ({
        ...prev,
        sidebarLinksEnabled: resolvedEnabled,
      }));
      if (firebaseAuth.currentUser?.emailVerified) {
        void syncBrandingToFirestore({
          systemName:
            data.systemName || publicBrandingRef.current.systemName || 'ROBEMA MFUMO',
          systemLogo:
            typeof data.systemLogo === 'string'
              ? data.systemLogo
              : publicBrandingRef.current.systemLogo || '',
          sidebarLinksEnabled: resolvedEnabled,
        }).catch(() => {
          // Retry via vault sync
        });
      }
      syncVaultToBrowser(auth.token);
    },
    [auth, syncVaultToBrowser]
  );

  const handleUpdateSupportContacts = useCallback(
    async (next: SystemSupportContacts) => {
      if (!auth || auth.user.role !== 'super_admin') return;
      const res = await fetch('/api/admin/branding', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth.token}`,
          'X-Client-Id': tabClientIdRef.current,
        },
        body: JSON.stringify({
          supportPhone: next.phone || '',
          supportWhatsApp: next.whatsapp || '',
          supportEmail: next.email || '',
          supportNote: next.note || '',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        systemName?: string;
        systemLogo?: string;
        sidebarLinksEnabled?: boolean;
        supportPhone?: string;
        supportWhatsApp?: string;
        supportEmail?: string;
        supportNote?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save support contacts.');
      }
      const saved: SystemSupportContacts = {
        phone: typeof data.supportPhone === 'string' ? data.supportPhone : next.phone || '',
        whatsapp:
          typeof data.supportWhatsApp === 'string' ? data.supportWhatsApp : next.whatsapp || '',
        email: typeof data.supportEmail === 'string' ? data.supportEmail : next.email || '',
        note: typeof data.supportNote === 'string' ? data.supportNote : next.note || '',
      };
      setSupportContacts(saved);
      if (firebaseAuth.currentUser?.emailVerified) {
        void syncBrandingToFirestore({
          systemName:
            data.systemName || publicBrandingRef.current.systemName || 'ROBEMA MFUMO',
          systemLogo:
            typeof data.systemLogo === 'string'
              ? data.systemLogo
              : publicBrandingRef.current.systemLogo || '',
          sidebarLinksEnabled:
            typeof data.sidebarLinksEnabled === 'boolean'
              ? data.sidebarLinksEnabled
              : publicBrandingRef.current.sidebarLinksEnabled,
          supportPhone: saved.phone || '',
          supportWhatsApp: saved.whatsapp || '',
          supportEmail: saved.email || '',
          supportNote: saved.note || '',
        }).catch(() => {
          // Retry via vault sync
        });
      }
      syncVaultToBrowser(auth.token);
    },
    [auth, syncVaultToBrowser]
  );

  const handleSendResultsSms = useCallback(
    async (messages: SmsSendPayloadItem[]): Promise<SmsSendResponse> => {
      if (!auth || !activeSchoolId) {
        throw new Error(
          lang === 'sw'
            ? 'Chagua shule na uingie kwenye mfumo kwanza.'
            : 'Please sign in and select a school first.'
        );
      }
      const res = await fetch(`/api/schools/${encodeURIComponent(activeSchoolId)}/sms/send-results`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth.token}`,
        },
        body: JSON.stringify({ messages }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<SmsSendResponse> & {
        error?: string;
        code?: string;
      };
      if (res.status === 401) {
        handleSessionExpired(data.error);
        throw new Error(
          data.error ||
            (lang === 'sw'
              ? 'Muda wa kikao umeisha. Tafadhali ingia tena.'
              : 'Your session expired. Please sign in again.')
        );
      }
      if (!res.ok) {
        if (data.code === 'NEXTSMS_NOT_CONFIGURED') {
          setSmsStatus((prev) => ({ ...prev, configured: false }));
        }
        throw new Error(
          data.error ||
            (lang === 'sw'
              ? 'Imeshindikana kutuma SMS kupitia NextSMS.'
              : 'Failed to send SMS via NextSMS.')
        );
      }
      if (typeof data.senderId === 'string' && data.senderId.trim()) {
        setSmsStatus({ configured: true, senderId: data.senderId.trim() });
      }
      return {
        ok: Boolean(data.ok),
        sentCount: Number(data.sentCount || 0),
        failedCount: Number(data.failedCount || 0),
        senderId: String(data.senderId || smsStatus.senderId || 'NEXTSMS'),
        gatewayError: typeof data.gatewayError === 'string' ? data.gatewayError : undefined,
        results: Array.isArray(data.results) ? data.results : [],
      };
    },
    [auth, activeSchoolId, handleSessionExpired, lang, smsStatus.senderId]
  );

  const handleUpdateSettings = useCallback(
    (nextSet: SchoolSettings) => {
      updateState((prev) => {
        const prevReg = normalizeSchoolRegNo(prev.set.regNo);
        const nextReg = normalizeSchoolRegNo(nextSet.regNo);
        if (nextReg && nextReg !== prevReg) {
          const autoRes = assignAutoStudentNumbers(prev.stu, nextReg, {
            prevSchoolRegNo: prevReg,
          });
          return {
            ...prev,
            set: nextSet,
            stu: autoRes.students,
          };
        }
        return { ...prev, set: nextSet };
      });
    },
    [updateState]
  );

  const handleChangeSubjects = useCallback(
    (nextSubj: SubjectItem[]) => {
      updateState((prev) => ({ ...prev, subj: normalizeSubjectList(nextSubj) }));
    },
    [updateState]
  );

  const handleAddStudents = useCallback(
    (added: Omit<Student, 'id'>[]) => {
      updateState((prev) => {
        let nextId = prev.nid;
        const created: Student[] = added.map((item) => ({
          ...item,
          id: nextId++,
        }));
        const affectedClasses = Array.from(new Set(created.map((s) => s.c)));
        const merged = [...prev.stu, ...created];
        const autoRes = assignAutoStudentNumbers(merged, prev.set.regNo, {
          targetClasses: affectedClasses,
        });
        return {
          ...prev,
          stu: autoRes.students,
          nid: nextId,
        };
      });
    },
    [updateState]
  );

  const handleUpdateStudent = useCallback(
    (updated: Student) => {
      updateState((prev) => {
        const oldStu = prev.stu.find((s) => s.id === updated.id);
        const nextList = prev.stu.map((s) => (s.id === updated.id ? updated : s));
        const affectedClasses = Array.from(
          new Set([oldStu?.c, updated.c].filter((c): c is SchoolClass => Boolean(c)))
        );
        const oldReg = (oldStu?.regNo || '').trim().toUpperCase();
        const newReg = (updated.regNo || '').trim().toUpperCase();
        const manuallyEditedReg = Boolean(newReg && newReg !== oldReg);
        const autoRes = assignAutoStudentNumbers(nextList, prev.set.regNo, {
          targetClasses: affectedClasses,
          preserveStudentIds: manuallyEditedReg ? new Set([updated.id]) : undefined,
        });
        return {
          ...prev,
          stu: autoRes.students,
        };
      });
    },
    [updateState]
  );

  const handleDeleteStudent = useCallback(
    (id: number) => {
      updateState((prev) => {
        const target = prev.stu.find((s) => s.id === id);
        const nextList = prev.stu.filter((s) => s.id !== id);
        if (!target) return { ...prev, stu: nextList };
        const autoRes = assignAutoStudentNumbers(nextList, prev.set.regNo, {
          targetClasses: [target.c],
        });
        return {
          ...prev,
          stu: autoRes.students,
        };
      });
    },
    [updateState]
  );

  const handleAutoNumberClass = useCallback(
    (cls: SchoolClass, forceOverwriteCustom = false) => {
      const prefix = normalizeSchoolRegNo(stateRef.current.set.regNo);
      if (!prefix) {
        notify(
          lang === 'sw'
            ? 'Weka kwanza namba ya usajili ya shule kwenye Mipangilio (mfano: PS1103034).'
            : 'Please set the school registration number in Settings first (e.g. PS1103034).',
          'error'
        );
        return;
      }
      let assignedCount = 0;
      updateState((prev) => {
        const autoRes = assignAutoStudentNumbers(prev.stu, prev.set.regNo, {
          targetClasses: [cls],
          forceOverwriteCustom,
        });
        assignedCount = autoRes.assignedCount;
        return autoRes.changed ? { ...prev, stu: autoRes.students } : prev;
      });
      notify(
        lang === 'sw'
          ? assignedCount > 0
            ? `Namba ${assignedCount} zimepangwa automatic (${prefix}-0001..., Wavulana A–Z kisha Wasichana A–Z).`
            : `Namba zote za Darasa la ${cls} tayari zimepangwa vizuri.`
          : assignedCount > 0
            ? `Auto-assigned ${assignedCount} number(s) (${prefix}-0001..., Boys A–Z then Girls A–Z).`
            : `All numbers in Class ${cls} are already up to date.`,
        'success'
      );
    },
    [lang, notify, updateState]
  );

  const lastAutoNumKeyRef = useRef('');
  useEffect(() => {
    const canManage =
      auth?.user.role === 'super_admin' || auth?.user.role === 'head_teacher';
    const prefix = normalizeSchoolRegNo(state.set.regNo);
    if (!canManage || !activeSchoolId || !prefix || state.stu.length === 0) return;
    const key = `${activeSchoolId}|${prefix}|${state.stu.length}`;
    if (lastAutoNumKeyRef.current === key) return;
    lastAutoNumKeyRef.current = key;
    const check = assignAutoStudentNumbers(state.stu, prefix);
    if (check.changed) {
      updateState((prev) => {
        const res = assignAutoStudentNumbers(prev.stu, prev.set.regNo);
        return res.changed ? { ...prev, stu: res.students } : prev;
      });
    }
  }, [activeSchoolId, auth?.user.role, state.set.regNo, state.stu, updateState]);

  const handleClearClass = useCallback(
    (cls: SchoolClass) => {
      updateState((prev) => ({
        ...prev,
        stu: prev.stu.filter((s) => s.c !== cls),
      }));
    },
    [updateState]
  );

  const handlePromoteClass = useCallback(
    (from: SchoolClass, to: SchoolClass) => {
      updateState((prev) => {
        const moved = prev.stu.map((s) => (s.c === from ? { ...s, c: to } : s));
        const autoRes = assignAutoStudentNumbers(moved, prev.set.regNo, {
          targetClasses: [from, to],
        });
        return {
          ...prev,
          stu: autoRes.students,
          ui: { ...prev.ui, c: to },
        };
      });
    },
    [updateState]
  );

  const handlePromoteAllClasses = useCallback(
    (options: { archiveGraduates: boolean; advanceYear: boolean }) => {
      if (!auth || (auth.user.role !== 'super_admin' && auth.user.role !== 'head_teacher')) {
        notify(
          lang === 'sw'
            ? 'Mkuu wa Shule au Admin Mkuu pekee anaweza kupandisha madarasa yote.'
            : 'Only Head Teacher or Super Admin can promote all classes.',
          'error'
        );
        return;
      }
      const nextMap: Partial<Record<SchoolClass, SchoolClass>> = {
        Awali: 'I',
        I: 'II',
        II: 'III',
        III: 'IV',
        IV: 'V',
        V: 'VI',
        VI: 'VII',
      };
      let movedCount = 0;
      let archivedCount = 0;
      updateState((prev) => {
        const year = prev.set.mwaka || new Date().getFullYear();
        const existingArchive = Array.isArray(prev.set.graduatedArchive)
          ? prev.set.graduatedArchive
          : [];
        const newGraduates = options.archiveGraduates
          ? prev.stu
              .filter((s) => s.c === 'VII')
              .map((s) => ({
                id: s.id,
                regNo: s.regNo,
                n: s.n,
                x: s.x,
                phone: s.phone,
                graduatedYear: year,
              }))
          : [];
        archivedCount = newGraduates.length;

        const nextStudents = prev.stu
          .filter((s) => !(options.archiveGraduates && s.c === 'VII'))
          .map((s) => {
            const target = nextMap[s.c];
            if (target) {
              movedCount += 1;
              return { ...s, c: target };
            }
            return s;
          });

        // Deduplicate archive entries by year+id
        const archiveKeySet = new Set(existingArchive.map((g) => `${g.graduatedYear}-${g.id}`));
        const mergedArchive = [
          ...existingArchive,
          ...newGraduates.filter((g) => !archiveKeySet.has(`${g.graduatedYear}-${g.id}`)),
        ];

        const autoRes = assignAutoStudentNumbers(nextStudents, prev.set.regNo);

        return {
          ...prev,
          set: {
            ...prev.set,
            mwaka: options.advanceYear ? year + 1 : year,
            graduatedArchive: mergedArchive,
          },
          stu: autoRes.students,
          // Historical marks, remarks, and examStatuses stay untouched under their original keys!
        };
      });
      notify(
        lang === 'sw'
          ? `Wanafunzi ${movedCount} wamepandishwa darasa${archivedCount > 0 ? ` na wahitimu ${archivedCount} wamehifadhiwa` : ''}. Historia ya miaka iliyopita imebaki salama.`
          : `${movedCount} students promoted${archivedCount > 0 ? ` and ${archivedCount} graduates archived` : ''}. Past exam history is preserved.`,
        'success'
      );
    },
    [auth, lang, notify, updateState]
  );

  const currentExamKey = useMemo(
    () => makeExamKey(state.set.mwaka, state.ui.e, state.ui.k, state.ui.c),
    [state.set.mwaka, state.ui.e, state.ui.k, state.ui.c]
  );

  const currentExamRecord = state.examStatuses?.[currentExamKey];
  const [lifecycleNowMs, setLifecycleNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setLifecycleNowMs(Date.now());
    const rawDeadline = currentExamRecord?.deadlineAt;
    if (!rawDeadline || currentExamRecord?.status !== 'Draft') return;
    const deadlineMs = Date.parse(rawDeadline);
    if (!Number.isFinite(deadlineMs)) return;

    const remaining = deadlineMs - Date.now();
    if (remaining <= 0) return;

    const timeoutId = window.setTimeout(
      () => setLifecycleNowMs(Date.now()),
      Math.min(remaining + 250, 2147483647)
    );
    const intervalId = window.setInterval(() => setLifecycleNowMs(Date.now()), 15000);
    return () => {
      window.clearTimeout(timeoutId);
      window.clearInterval(intervalId);
    };
  }, [currentExamKey, currentExamRecord?.status, currentExamRecord?.deadlineAt]);

  const currentExamLifecycle = useMemo(
    () => resolveExamLifecycleState(currentExamRecord, lifecycleNowMs),
    [currentExamRecord, lifecycleNowMs]
  );

  const currentExamStatus: ExamLifecycleStatus = currentExamLifecycle.effectiveStatus;
  const isExamMarksLocked = currentExamLifecycle.isLockedOrPublished;

  const handleSetMark = useCallback(
    (studentId: number, subjectId: string, score: number | null) => {
      if (!canEnterMarks) {
        notify(
          lang === 'sw'
            ? 'Akaunti yako haina ruhusa ya kuingiza alama.'
            : 'Your account does not have permission to enter marks.',
          'error'
        );
        return;
      }
      if (isExamMarksLocked) {
        notify(t.examLifecycle.cannotEditLocked, 'error');
        return;
      }
      if (isSubjectScopedForClass(auth?.user.role, auth?.user.homeroomClasses, state.ui.c)) {
        const allowedSubjects = new Set(
          getAssignedSubjectsForClass(auth!.user, state.ui.c)
        );
        if (!allowedSubjects.has(subjectId)) {
          notify(
            lang === 'sw'
              ? 'Huna ruhusa ya kuhariri alama za somo ambalo hujapangiwa.'
              : 'You do not have permission to edit marks for an unassigned subject.',
            'error'
          );
          return;
        }
      }
      if (
        score !== null &&
        (!Number.isFinite(score) || score < 0 || score > state.set.maxMark)
      ) {
        notify(
          lang === 'sw'
            ? `Umezidi ukomo wa alama! Tafadhali andika alama kati ya 0 na ${state.set.maxMark}.`
            : `Score exceeds maximum limit! Please enter a score between 0 and ${state.set.maxMark}.`,
          'error'
        );
        return;
      }
      updateState((prev) => {
        if (
          auth?.user.role === 'subject_teacher' &&
          !(auth.user.assignedClasses || []).includes(prev.ui.c)
        ) {
          return prev;
        }
        const key = makeExamKey(prev.set.mwaka, prev.ui.e, prev.ui.k, prev.ui.c);
        const existingExam = prev.marks[key] || {};
        const existingStu = { ...(existingExam[studentId] || {}) };
        if (score === null) {
          delete existingStu[subjectId];
        } else {
          existingStu[subjectId] = score;
        }
        return {
          ...prev,
          marks: {
            ...prev.marks,
            [key]: {
              ...existingExam,
              [studentId]: existingStu,
            },
          },
        };
      });
    },
    [auth, canEnterMarks, isExamMarksLocked, lang, notify, state.set.maxMark, state.ui.c, t.examLifecycle.cannotEditLocked, updateState]
  );

  const handleBulkMergeMarks = useCallback(
    (updates: Record<number, Record<string, number>>) => {
      if (!canEnterMarks) {
        notify(
          lang === 'sw'
            ? 'Akaunti yako haina ruhusa ya kuingiza alama.'
            : 'Your account does not have permission to enter marks.',
          'error'
        );
        return;
      }
      if (isExamMarksLocked) {
        notify(t.examLifecycle.cannotEditLocked, 'error');
        return;
      }
      const maxAllowed = state.set.maxMark;
      const outOfRange = Object.values(updates).some((subjScores) =>
        Object.values(subjScores).some(
          (val) => typeof val === 'number' && (!Number.isFinite(val) || val < 0 || val > maxAllowed)
        )
      );
      if (outOfRange) {
        notify(
          lang === 'sw'
            ? `Umezidi ukomo wa alama! Alama zote lazima ziwe kati ya 0 na ${maxAllowed}.`
            : `Score exceeds maximum limit! All scores must be between 0 and ${maxAllowed}.`,
          'error'
        );
        return;
      }
      updateState((prev) => {
        const isSubjectScoped = isSubjectScopedForClass(
          auth?.user.role,
          auth?.user.homeroomClasses,
          prev.ui.c
        );
        if (isSubjectScoped && !(auth?.user.assignedClasses || []).includes(prev.ui.c)) {
          return prev;
        }
        const allowedSubjects = isSubjectScoped
          ? new Set(getAssignedSubjectsForClass(auth?.user, prev.ui.c))
          : null;
        const key = makeExamKey(prev.set.mwaka, prev.ui.e, prev.ui.k, prev.ui.c);
        const existingExam = { ...(prev.marks[key] || {}) };
        for (const [stuIdStr, subjScores] of Object.entries(updates)) {
          const stuId = Number(stuIdStr);
          const filteredScores: Record<string, number> = {};
          for (const [subjId, val] of Object.entries(subjScores)) {
            if (isSubjectScoped && (!allowedSubjects || !allowedSubjects.has(subjId))) continue;
            if (
              typeof val === 'number' &&
              Number.isFinite(val) &&
              val >= 0 &&
              val <= prev.set.maxMark
            ) {
              filteredScores[subjId] = val;
            }
          }
          if (Object.keys(filteredScores).length === 0) continue;
          existingExam[stuId] = {
            ...(existingExam[stuId] || {}),
            ...filteredScores,
          };
        }
        return {
          ...prev,
          marks: { ...prev.marks, [key]: existingExam },
        };
      });
    },
    [auth, canEnterMarks, isExamMarksLocked, lang, notify, state.set.maxMark, t.examLifecycle.cannotEditLocked, updateState]
  );

  const handleClearExamMarks = useCallback(() => {
    if (!canEnterMarks) {
      notify(
        lang === 'sw'
          ? 'Akaunti yako haina ruhusa ya kufuta alama.'
          : 'Your account does not have permission to clear marks.',
        'error'
      );
      return;
    }
    if (isExamMarksLocked) {
      notify(t.examLifecycle.cannotEditLocked, 'error');
      return;
    }
    updateState((prev) => {
      const isSubjectScoped = isSubjectScopedForClass(
        auth?.user.role,
        auth?.user.homeroomClasses,
        prev.ui.c
      );
      if (isSubjectScoped && !(auth?.user.assignedClasses || []).includes(prev.ui.c)) {
        return prev;
      }
      const allowedSubjects = isSubjectScoped
        ? new Set(getAssignedSubjectsForClass(auth?.user, prev.ui.c))
        : null;
      const key = makeExamKey(prev.set.mwaka, prev.ui.e, prev.ui.k, prev.ui.c);
      if (isSubjectScoped) {
        const currentExam = prev.marks[key];
        if (!currentExam) return prev;
        const nextExam: Record<number, Record<string, number>> = {};
        for (const [stuIdStr, subjScores] of Object.entries(currentExam)) {
          const stuId = Number(stuIdStr);
          const kept: Record<string, number> = {};
          for (const [subjId, val] of Object.entries(subjScores || {})) {
            if (!allowedSubjects || !allowedSubjects.has(subjId)) {
              kept[subjId] = val;
            }
          }
          if (Object.keys(kept).length > 0) {
            nextExam[stuId] = kept;
          }
        }
        return { ...prev, marks: { ...prev.marks, [key]: nextExam } };
      }
      const nextMarks = { ...prev.marks };
      delete nextMarks[key];
      return { ...prev, marks: nextMarks };
    });
  }, [auth, canEnterMarks, isExamMarksLocked, lang, notify, t.examLifecycle.cannotEditLocked, updateState]);

  const handleUpdateRemark = useCallback(
    <K extends keyof ReportRemark>(studentId: number, field: K, value: ReportRemark[K]) => {
      if (isExamMarksLocked) {
        notify(t.examLifecycle.cannotEditLocked, 'error');
        return;
      }
      updateState((prev) => {
        const key = makeExamKey(prev.set.mwaka, prev.ui.e, prev.ui.k, prev.ui.c);
        const existingExamRemarks = prev.remarks[key] || {};
        const stuRemark = { ...(existingExamRemarks[studentId] || {}) };
        if (value === undefined) {
          delete stuRemark[field];
        } else {
          stuRemark[field] = value;
        }
        return {
          ...prev,
          remarks: {
            ...prev.remarks,
            [key]: {
              ...existingExamRemarks,
              [studentId]: stuRemark,
            },
          },
        };
      });
    },
    [isExamMarksLocked, notify, t.examLifecycle.cannotEditLocked, updateState]
  );

  const handleChangeExamStatus = useCallback(
    (nextStatus: ExamLifecycleStatus) => {
      if (!auth || (auth.user.role !== 'super_admin' && auth.user.role !== 'head_teacher')) {
        notify(t.examLifecycle.cannotEditLocked, 'error');
        return;
      }
      const nowIso = new Date().toISOString();
      updateState((prev) => {
        const key = makeExamKey(prev.set.mwaka, prev.ui.e, prev.ui.k, prev.ui.c);
        const existingRec = prev.examStatuses?.[key];
        const nextRecord = {
          school_id: activeSchoolId || undefined,
          status: nextStatus,
          ...(nextStatus !== 'Draft' && existingRec?.deadlineAt
            ? { deadlineAt: existingRec.deadlineAt }
            : {}),
          updatedAt: nowIso,
          updatedBy: auth.user.username,
          updatedByName: auth.user.fullName,
          role: auth.user.role,
        };
        return {
          ...prev,
          examStatuses: {
            ...(prev.examStatuses || {}),
            [key]: nextRecord,
          },
        };
      });
      setLifecycleNowMs(Date.now());
      notify(`${t.examLifecycle.statusChangedToast} ${t.examLifecycle[nextStatus]}`, 'success');
    },
    [auth, activeSchoolId, notify, t.examLifecycle, updateState]
  );

  const handleSetExamDeadline = useCallback(
    (deadlineIso: string | null) => {
      if (!auth || (auth.user.role !== 'super_admin' && auth.user.role !== 'head_teacher')) {
        notify(t.examLifecycle.cannotEditLocked, 'error');
        return;
      }
      const nowIso = new Date().toISOString();
      const parsedMs = deadlineIso ? Date.parse(deadlineIso) : Number.NaN;
      const cleanIso =
        deadlineIso && Number.isFinite(parsedMs) ? new Date(parsedMs).toISOString() : undefined;

      updateState((prev) => {
        const key = makeExamKey(prev.set.mwaka, prev.ui.e, prev.ui.k, prev.ui.c);
        const existingRec = prev.examStatuses?.[key];
        const nextStatus: ExamLifecycleStatus =
          cleanIso && parsedMs > Date.now()
            ? 'Draft'
            : existingRec?.status === 'Locked' || existingRec?.status === 'Published'
              ? existingRec.status
              : 'Draft';

        return {
          ...prev,
          examStatuses: {
            ...(prev.examStatuses || {}),
            [key]: {
              school_id: activeSchoolId || undefined,
              status: nextStatus,
              ...(cleanIso ? { deadlineAt: cleanIso } : {}),
              updatedAt: nowIso,
              updatedBy: auth.user.username,
              updatedByName: auth.user.fullName,
              role: auth.user.role,
            },
          },
        };
      });
      setLifecycleNowMs(Date.now());
      notify(
        cleanIso ? t.examLifecycle.deadlineSavedToast : t.examLifecycle.deadlineClearedToast,
        'success'
      );
    },
    [auth, activeSchoolId, notify, t.examLifecycle, updateState]
  );

  const handleTransferStudent = useCallback(
    (studentId: number, payload: StudentTransferPayload) => {
      if (!auth || (auth.user.role !== 'super_admin' && auth.user.role !== 'head_teacher')) {
        return;
      }
      const target = stateRef.current.stu.find((s) => s.id === studentId);
      if (!target) return;

      if (payload.mode === 'class') {
        updateState((prev) => {
          const moved = prev.stu.map((s) =>
            s.id === studentId ? { ...s, c: payload.toClass } : s
          );
          const autoRes = assignAutoStudentNumbers(moved, prev.set.regNo, {
            targetClasses: [target.c, payload.toClass],
          });
          return {
            ...prev,
            stu: autoRes.students,
          };
        });
        notify(t.transfer.classSuccess, 'success');
        return;
      }

      updateState((prev) => {
        const remaining = prev.stu.filter((s) => s.id !== studentId);
        const autoRes = assignAutoStudentNumbers(remaining, prev.set.regNo, {
          targetClasses: [target.c],
        });
        return {
          ...prev,
          stu: autoRes.students,
        };
      });
      notify(t.transfer.schoolSuccess, 'success');
    },
    [auth, notify, t.transfer, updateState]
  );

  const handleSaveGlobalSettings = useCallback(
    async (payload: {
      maxMark: 50 | 100;
      gradeSystem: GradeScaleMode;
      thresholds50: GradeThresholds;
      thresholds100: GradeThresholds;
      enabledExamTypes: ExamType[];
      allowHeadTeacherSms?: boolean;
      allowExamWeighting?: boolean;
      allowHeadTeacherAnnouncements?: boolean;
      applyToAllSchools: boolean;
    }) => {
      if (!auth || auth.user.role !== 'super_admin') return;
      const res = await fetch('/api/global-settings', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth.token}`,
          'X-Requested-With': 'XMLHttpRequest',
          'X-Client-Id': tabClientIdRef.current,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Failed to save global settings');
      }
      const data = (await res.json()) as { settings?: GlobalSystemSettings };
      if (data.settings) {
        setGlobalSettings(data.settings);
      }
      if (payload.applyToAllSchools) {
        await refreshSchools();
        if (activeSchoolId) {
          const stRes = await fetch(`/api/schools/${activeSchoolId}/state`, {
            credentials: 'include',
            headers: { Authorization: `Bearer ${auth.token}` },
          });
          if (stRes.ok) {
            const stData = (await stRes.json()) as { state?: unknown };
            if (stData.state) {
              const normalized = normalizeImportedState(stData.state);
              const stamp = `${activeSchoolId}|${normalized.lastSaved || ''}`;
              suppressCloudPushStampRef.current = stamp;
              lastSyncedCloudStampRef.current = stamp;
              lastSyncedStateSigRef.current = `${activeSchoolId}|${computeSchoolStateSyncSignature(normalized)}`;
              setState(normalized);
            }
          }
        }
      }
    },
    [auth, activeSchoolId, refreshSchools]
  );

  const handleToggleHeadTeacherSms = useCallback(
    async (allow: boolean) => {
      if (!auth || auth.user.role !== 'super_admin') return;
      const res = await fetch('/api/global-settings', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth.token}`,
          'X-Requested-With': 'XMLHttpRequest',
          'X-Client-Id': tabClientIdRef.current,
        },
        body: JSON.stringify({
          maxMark: globalSettings.maxMark,
          gradeSystem: globalSettings.gradeSystem,
          thresholds50: globalSettings.thresholds50,
          thresholds100: globalSettings.thresholds100,
          enabledExamTypes: globalSettings.enabledExamTypes,
          allowHeadTeacherSms: allow,
          allowExamWeighting: Boolean(globalSettings.allowExamWeighting),
          allowHeadTeacherAnnouncements: Boolean(globalSettings.allowHeadTeacherAnnouncements),
          applyToAllSchools: false,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error || 'Failed to update NextSMS permission');
      }
      const data = (await res.json()) as { settings?: GlobalSystemSettings };
      if (data.settings) {
        setGlobalSettings(data.settings);
      } else {
        setGlobalSettings((prev) => ({ ...prev, allowHeadTeacherSms: allow }));
      }
      setSmsStatus((prev) => ({
        ...prev,
        allowHeadTeacherSms: allow,
        canSend: true,
      }));
      notify(
        allow
          ? t.globalSettings.headSmsAllowedToast
          : t.globalSettings.headSmsBlockedToast,
        'success'
      );
    },
    [auth, globalSettings, notify, t.globalSettings]
  );

  const handleToggleExamWeightingPermission = useCallback(
    async (allow: boolean) => {
      if (!auth || auth.user.role !== 'super_admin') return;
      const res = await fetch('/api/global-settings', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth.token}`,
          'X-Requested-With': 'XMLHttpRequest',
          'X-Client-Id': tabClientIdRef.current,
        },
        body: JSON.stringify({
          maxMark: globalSettings.maxMark,
          gradeSystem: globalSettings.gradeSystem,
          thresholds50: globalSettings.thresholds50,
          thresholds100: globalSettings.thresholds100,
          enabledExamTypes: globalSettings.enabledExamTypes,
          allowHeadTeacherSms: Boolean(globalSettings.allowHeadTeacherSms),
          allowExamWeighting: allow,
          allowHeadTeacherAnnouncements: Boolean(globalSettings.allowHeadTeacherAnnouncements),
          applyToAllSchools: false,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          err.error ||
            (lang === 'sw'
              ? 'Imeshindikana kubadili ruhusa ya Wastani wa Asilimia.'
              : 'Failed to update exam weighting permission.')
        );
      }
      const data = (await res.json()) as { settings?: GlobalSystemSettings };
      if (data.settings) {
        setGlobalSettings(data.settings);
      } else {
        setGlobalSettings((prev) => ({ ...prev, allowExamWeighting: allow }));
      }
      notify(
        allow
          ? lang === 'sw'
            ? 'Wakuu wa Shule sasa wamepewa ruhusa ya kuona na kutumia Wastani wa Asilimia.'
            : 'Head Teachers can now see and use Exam Weighting.'
          : lang === 'sw'
            ? 'Kipengele cha Wastani wa Asilimia sasa kimefichwa kwa Wakuu wa Shule (Admin Mkuu tu).'
            : 'Exam Weighting is now restricted to Super Admin only.',
        'success'
      );
    },
    [auth, globalSettings, notify, lang]
  );

  const handleToggleAnnouncementsPermission = useCallback(
    async (allow: boolean) => {
      if (!auth || auth.user.role !== 'super_admin') return;
      const res = await fetch('/api/global-settings', {
        method: 'PUT',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${auth.token}`,
          'X-Requested-With': 'XMLHttpRequest',
          'X-Client-Id': tabClientIdRef.current,
        },
        body: JSON.stringify({
          maxMark: globalSettings.maxMark,
          gradeSystem: globalSettings.gradeSystem,
          thresholds50: globalSettings.thresholds50,
          thresholds100: globalSettings.thresholds100,
          enabledExamTypes: globalSettings.enabledExamTypes,
          allowHeadTeacherSms: Boolean(globalSettings.allowHeadTeacherSms),
          allowExamWeighting: Boolean(globalSettings.allowExamWeighting),
          allowHeadTeacherAnnouncements: allow,
          applyToAllSchools: false,
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          err.error ||
            (lang === 'sw'
              ? 'Imeshindikana kubadili ruhusa ya Matangazo.'
              : 'Failed to update announcements permission.')
        );
      }
      const data = (await res.json()) as { settings?: GlobalSystemSettings };
      if (data.settings) {
        setGlobalSettings(data.settings);
      } else {
        setGlobalSettings((prev) => ({ ...prev, allowHeadTeacherAnnouncements: allow }));
      }
      notify(
        allow
          ? lang === 'sw'
            ? 'Wakuu wa Shule sasa wamepewa ruhusa ya kuona na kuandika Matangazo ya shule zao.'
            : 'Head Teachers can now see and post announcements for their school.'
          : lang === 'sw'
            ? 'Sehemu ya Matangazo sasa imefichwa kwa Wakuu wa Shule (Admin Mkuu tu).'
            : 'Announcements section is now restricted to Super Admin only.',
        'success'
      );
    },
    [auth, globalSettings, notify, lang]
  );

  const refreshStaffAnnouncements = useCallback(async () => {
    if (!auth) {
      setStaffAnnouncements([]);
      return;
    }
    try {
      const res = await fetch('/api/announcements?mode=feed', {
        credentials: 'include',
        cache: 'no-store',
        headers: { Authorization: `Bearer ${auth.token}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { announcements?: AnnouncementRecord[] };
      if (Array.isArray(data.announcements)) {
        setStaffAnnouncements(data.announcements);
      }
    } catch {
      // Ignore transient network error
    }
  }, [auth]);

  useEffect(() => {
    void refreshStaffAnnouncements();
  }, [refreshStaffAnnouncements]);

  const canSendResultsSms = useMemo(() => {
    if (!auth) return false;
    if (auth.user.role === 'super_admin') return true;
    if (auth.user.role === 'head_teacher') {
      return Boolean(globalSettings.allowHeadTeacherSms);
    }
    return false;
  }, [auth, globalSettings.allowHeadTeacherSms]);

  const canUseExamWeighting = useMemo(() => {
    if (!auth) return false;
    if (auth.user.role === 'super_admin') return true;
    if (auth.user.role === 'head_teacher') {
      return Boolean(globalSettings.allowExamWeighting);
    }
    return false;
  }, [auth, globalSettings.allowExamWeighting]);

  const handleResetAll = useCallback(() => {
    if (!auth || auth.user.role !== 'super_admin' || !activeSchoolId) return;
    const clean = createDefaultState();
    const targetSchool = schools.find((s) => s.id === activeSchoolId);
    clean.set = {
      ...clean.set,
      shule: targetSchool?.name || state.set.shule,
      hal: targetSchool?.council || state.set.hal,
      mkoa: targetSchool?.region || state.set.mkoa,
      regNo: targetSchool?.regNo || state.set.regNo,
      mkuu: state.set.mkuu,
      schoolLogo: state.set.schoolLogo,
      systemLogo: undefined,
    };
    clean.lastSaved = new Date().toISOString();
    setState(clean);
    notify(lang === 'sw' ? 'Data za shule hii zimefutwa.' : 'School data cleared.', 'success');
  }, [auth, activeSchoolId, schools, state.set, notify, lang]);

  const handleImportState = useCallback((imported: SchoolState) => {
    setState({ ...imported, lastSaved: new Date().toISOString() });
  }, []);

  const handleSelectSchoolWorkspace = useCallback(
    (schoolId: string, keepCurrentPage = false) => {
      hasUserNavigatedRef.current = true;
      serverHydratedSchoolRef.current = null;
      lastServerSyncedPayloadSigRef.current = '';
      setState(createDefaultState());
      setActiveSchoolId(schoolId);
      if (!keepCurrentPage) {
        setPageHistory((prev): PageId[] =>
          effectivePage === 'schools' || effectivePage === 'dash'
            ? [...prev.filter((h) => h !== effectivePage), effectivePage].slice(-25)
            : prev
        );
        setActivePage('dash');
      }
    },
    [effectivePage]
  );

  const handleAuthenticated = useCallback(
    (token: string, user: AuthUser, loginPassword?: string) => {
      serverHydratedSchoolRef.current = null;
      lastServerSyncedPayloadSigRef.current = '';
      vaultCheckedRef.current = false;
      hasUserNavigatedRef.current = false;
      setSessionNotice(null);
      setNeedsSetup(false);
      setPendingInitialPassword(user.mustChangePassword ? loginPassword || '' : '');
      setState(createDefaultState());
      setSchools([]);
      setPageHistory([]);
      setShowPublicWebsite(false);
      setShowLoginForm(false);
      setAuth({ token, user });
      setActivePage('dash');
      if (user.role === 'super_admin') {
        setActiveSchoolId(null);
      } else {
        setActiveSchoolId(user.schoolId);
      }
    },
    []
  );

  const handlePasswordChanged = useCallback((token: string, user: AuthUser) => {
    serverHydratedSchoolRef.current = null;
    lastServerSyncedPayloadSigRef.current = '';
    hasUserNavigatedRef.current = false;
    setPendingInitialPassword('');
    setShowPublicWebsite(false);
    setShowLoginForm(false);
    setAuth({ token, user: { ...user, mustChangePassword: false } });
    setActivePage('dash');
    if (user.role === 'super_admin') {
      setActiveSchoolId(null);
    } else {
      setActiveSchoolId(user.schoolId);
    }
    notify(
      lang === 'sw'
        ? 'Nenosiri jipya limehifadhiwa! Karibu kwenye mfumo.'
        : 'New password saved! Welcome to the workspace.',
      'success'
    );
  }, [lang, notify]);

  const handleLogout = useCallback(async () => {
    const activeToken = auth?.token;
    setSessionNotice(null);
    setPendingInitialPassword('');
    setShowAdminCredsModal(false);
    setShowPublicWebsite(true);
    setShowLoginForm(false);
    setAuth(null);
    setSupportContacts({});
    setSupportPanelOpen(false);
    setSmsStatus({ configured: false, senderId: 'NEXTSMS' });
    setSchools([]);
    setActiveSchoolId(null);
    setPageHistory([]);
    hasUserNavigatedRef.current = false;
    setActivePage('dash');
    setState(createDefaultState());
    serverHydratedSchoolRef.current = null;
    lastServerSyncedPayloadSigRef.current = '';
    vaultCheckedRef.current = false;
    if (typeof window !== 'undefined' && window.location.search) {
      const url = new URL(window.location.href);
      if (url.searchParams.has('login') || url.searchParams.has('app')) {
        url.searchParams.delete('login');
        url.searchParams.delete('app');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
      }
    }

    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          ...(activeToken ? { Authorization: `Bearer ${activeToken}` } : {}),
          'X-Requested-With': 'XMLHttpRequest',
        },
      });
    } catch {
      // Ignore network errors during logout; local auth state is already cleared
    }

    await checkAuthStatus();
    fetchPublicBranding();
  }, [auth?.token, checkAuthStatus, fetchPublicBranding]);

  const classStudents = useMemo(
    () =>
      state.stu
        .filter((s) => s.c === state.ui.c)
        .sort((a, b) => a.n.localeCompare(b.n, 'sw')),
    [state.stu, state.ui.c]
  );

  const wardDatasets = useMemo<WardSchoolDataset[]>(() => {
    const isAdmin = auth?.user.role === 'super_admin';
    const userSchoolId = auth?.user.schoolId || null;
    const deletedSet = new Set([...getDeletedSchoolIds(), ...getTrashedSchoolIds()]);
    const schoolMap = new Map<string, SchoolSummary>();
    const rawStateMap = new Map<string, Record<string, unknown>>();

    const ingest = (
      schoolList?: SchoolSummary[],
      statesRecord?: Record<string, unknown>
    ) => {
      for (const s of schoolList || []) {
        if (!s?.id || deletedSet.has(s.id)) continue;
        const prev = schoolMap.get(s.id);
        if (!prev || parseTsMs(s.updatedAt) >= parseTsMs(prev.updatedAt)) {
          schoolMap.set(s.id, s);
        }
      }
      if (statesRecord) {
        for (const [sid, raw] of Object.entries(statesRecord)) {
          if (!sid || deletedSet.has(sid) || !raw || typeof raw !== 'object') continue;
          const prev = rawStateMap.get(sid);
          if (!prev) {
            rawStateMap.set(sid, raw as Record<string, unknown>);
            continue;
          }
          const prevHas = stateHasPayload(prev);
          const nextHas = stateHasPayload(raw);
          if (!prevHas && nextHas) {
            rawStateMap.set(sid, raw as Record<string, unknown>);
          } else if (
            !(prevHas && !nextHas) &&
            parseTsMs((raw as { lastSaved?: unknown }).lastSaved) >=
              parseTsMs((prev as { lastSaved?: unknown }).lastSaved)
          ) {
            rawStateMap.set(sid, raw as Record<string, unknown>);
          }
        }
      }
    };

    ingest(schools);
    if (wardServerPayload) ingest(wardServerPayload.schools, wardServerPayload.schoolStates);
    if (isAdmin && wardCloudPayload) {
      ingest(wardCloudPayload.schools, wardCloudPayload.schoolStates);
    }

    const out: WardSchoolDataset[] = [];
    for (const [sid, sch] of schoolMap.entries()) {
      if (deletedSet.has(sid)) continue;
      let normalized = rawStateMap.has(sid)
        ? normalizeImportedState(rawStateMap.get(sid))
        : createDefaultState();

      // Overlay live active workspace state immediately so newly entered marks reflect instantaneously
      if (activeSchoolId && sid === activeSchoolId) {
        const liveHas = stateHasPayload(state);
        const storedHas = stateHasPayload(normalized);
        if (
          (liveHas && !storedHas) ||
          parseTsMs(state.lastSaved) >= parseTsMs(normalized.lastSaved)
        ) {
          normalized = state;
        }
      }

      const resolvedWard = sch.ward || normalized.set.kata || '';
      if ((!normalized.set.shule && sch.name) || (!normalized.set.kata && resolvedWard)) {
        normalized = {
          ...normalized,
          set: {
            ...normalized.set,
            shule: normalized.set.shule || sch.name,
            kata: normalized.set.kata || resolvedWard,
          },
        };
      }

      out.push({
        school: {
          ...sch,
          name: sch.name || normalized.set.shule || sid,
          ward: resolvedWard,
          studentCount: normalized.stu.length,
          subjectCount: normalized.subj.length,
        },
        state: normalized,
      });
    }

    const sorted = out.sort((a, b) => a.school.name.localeCompare(b.school.name, 'sw'));
    if (isAdmin) return sorted;

    if (!userSchoolId) return [];
    const ownDs = sorted.find((d) => d.school.id === userSchoolId);
    if (!ownDs) return [];
    const ownWardInfo = normalizeWardName(extractSchoolWard(ownDs), lang);
    return sorted.filter((d) => {
      if (d.school.id === userSchoolId) return true;
      if (d.school.active === false || ownWardInfo.isUnassigned) return false;
      const wardInfo = normalizeWardName(extractSchoolWard(d), lang);
      return !wardInfo.isUnassigned && wardInfo.wardKey === ownWardInfo.wardKey;
    });
  }, [
    auth?.user.role,
    auth?.user.schoolId,
    lang,
    schools,
    wardServerPayload,
    wardCloudPayload,
    activeSchoolId,
    state,
    parseTsMs,
    stateHasPayload,
    tombstoneVersion,
  ]);

  const publishedExamSignatures = useMemo<string[]>(() => {
    if (!auth) return [];
    const isAdmin = auth.user.role === 'super_admin';
    const sources: Array<{ id: string; st: SchoolState }> = [];

    if (isAdmin) {
      const map = new Map<string, SchoolState>();
      for (const ds of wardDatasets) {
        map.set(ds.school.id, ds.state);
      }
      if (activeSchoolId) {
        map.set(activeSchoolId, state);
      }
      for (const [id, st] of map.entries()) {
        sources.push({ id, st });
      }
    } else if (activeSchoolId || auth.user.schoolId) {
      sources.push({ id: activeSchoolId || auth.user.schoolId || 'own', st: state });
    }

    const sigs: string[] = [];
    for (const src of sources) {
      const statuses = src.st.examStatuses || {};
      const marksMap = src.st.marks || {};
      const stuList = src.st.stu || [];
      for (const [examKey, rec] of Object.entries(statuses)) {
        if (rec?.status !== 'Published') continue;
        const examMarks = marksMap[examKey];
        if (!examMarks || typeof examMarks !== 'object') continue;
        const className = examKey.split('|')[3] || '';
        const classStuIds = new Set(stuList.filter((s) => s.c === className).map((s) => s.id));
        const hasAnyScore = Object.entries(examMarks).some(([stuIdStr, subjObj]) => {
          if (!classStuIds.has(Number(stuIdStr)) || !subjObj || typeof subjObj !== 'object') {
            return false;
          }
          return Object.values(subjObj).some(
            (v) => typeof v === 'number' && Number.isFinite(v)
          );
        });
        if (!hasAnyScore) continue;
        sigs.push(`${src.id}::${examKey}::${rec.updatedAt || ''}`);
      }
    }
    return sigs;
  }, [auth, wardDatasets, activeSchoolId, state]);

  const seenPubStorageKey = auth ? `robema_seen_pub_results_${auth.user.id}` : '';
  const [seenPubVersion, setSeenPubVersion] = useState(0);

  const seenPubSet = useMemo(() => {
    void seenPubVersion;
    if (!seenPubStorageKey) return new Set<string>();
    try {
      const raw = localStorage.getItem(seenPubStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return new Set(parsed.filter((v): v is string => typeof v === 'string'));
        }
      }
    } catch {
      // Ignore storage errors
    }
    return new Set<string>();
  }, [seenPubStorageKey, seenPubVersion]);

  const hasNewPublishedResults = useMemo(
    () =>
      publishedExamSignatures.length > 0 &&
      publishedExamSignatures.some((sig) => !seenPubSet.has(sig)),
    [publishedExamSignatures, seenPubSet]
  );

  useEffect(() => {
    if (effectivePage !== 'print_results' || !seenPubStorageKey || !hasNewPublishedResults) {
      return;
    }
    try {
      const next = Array.from(new Set([...seenPubSet, ...publishedExamSignatures]));
      localStorage.setItem(seenPubStorageKey, JSON.stringify(next));
      setSeenPubVersion((v) => v + 1);
    } catch {
      // Ignore storage errors
    }
  }, [effectivePage, seenPubStorageKey, hasNewPublishedResults, seenPubSet, publishedExamSignatures]);

  const activeNavLabel = t.nav[effectivePage];
  const showContextBar =
    Boolean(activeSchoolId) && ['dash', 'ent', 'res', 'tat', 'rep', 'stu'].includes(effectivePage);

  const scopedAllowedClasses = useMemo<SchoolClass[] | undefined>(() => {
    if (!auth) return undefined;
    if (
      effectivePage === 'rep' &&
      auth.user.role === 'subject_teacher' &&
      Array.isArray(auth.user.homeroomClasses) &&
      auth.user.homeroomClasses.length > 0
    ) {
      return auth.user.homeroomClasses;
    }
    if (auth.user.role === 'class_teacher' || auth.user.role === 'subject_teacher') {
      return auth.user.assignedClasses;
    }
    return undefined;
  }, [auth, effectivePage]);

  // When a dual subject+class teacher enters Reports, ensure selected class is one of their homeroom classes
  useEffect(() => {
    if (
      effectivePage !== 'rep' ||
      !auth ||
      auth.user.role !== 'subject_teacher' ||
      !Array.isArray(auth.user.homeroomClasses) ||
      auth.user.homeroomClasses.length === 0
    ) {
      return;
    }
    if (!auth.user.homeroomClasses.includes(state.ui.c)) {
      const targetCls = auth.user.homeroomClasses[0];
      setState((prev) => ({
        ...prev,
        ui: { ...prev.ui, c: targetCls },
      }));
    }
  }, [effectivePage, auth, state.ui.c]);

  if (showPublicWebsite && !publicParentPortal.open) {
    return (
      <>
        <PublicWebsiteHome
          lang={lang}
          onChangeLang={setLang}
          systemName={systemName}
          systemLogo={publicBranding.systemLogo || undefined}
          isAuthenticated={Boolean(auth)}
          onOpenLogin={() => {
            setShowPublicWebsite(false);
            setShowLoginForm(true);
          }}
          onOpenParentPortal={() => setPublicParentPortal({ open: true })}
        />
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#F4F6F4] dark:bg-[#061816] flex items-center justify-center p-4">
        <div className="flex items-center gap-3 text-sm font-medium text-[#3B524A] dark:text-slate-300">
          <Loader2 className="h-5 w-5 animate-spin text-[#025C47]" />
          <span>{t.loadingApp}</span>
        </div>
      </div>
    );
  }

  if (publicParentPortal.open) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#061816] flex items-center justify-center"><RouteLoadingFallback lang={lang} /></div>}>
        <ParentPortalPage
        lang={lang}
        systemName={systemName}
        systemLogo={publicBranding.systemLogo || undefined}
        initialVerifyCode={publicParentPortal.verifyCode}
        initialViewer={
          auth && (auth.user.role === 'super_admin' || auth.user.role === 'head_teacher')
            ? { token: auth.token, user: auth.user }
            : null
        }
        initialSchools={schools.map((s) => ({
          id: s.id,
          name: s.name,
          region: s.region || '',
          council: s.council || '',
          ward: s.ward || '',
          active: s.active,
        }))}
        onBackToLogin={() => {
          setPublicParentPortal({ open: false });
          if (typeof window !== 'undefined' && window.location.search) {
            const url = new URL(window.location.href);
            url.searchParams.delete('verify');
            url.searchParams.delete('p');
            url.searchParams.delete('parent');
            window.history.replaceState({}, '', url.pathname + url.search + url.hash);
          }
        }}
        onAuthenticated={(token, user, loginPassword) => {
          setPublicParentPortal({ open: false });
          if (typeof window !== 'undefined' && window.location.search) {
            const url = new URL(window.location.href);
            url.searchParams.delete('verify');
            url.searchParams.delete('p');
            url.searchParams.delete('parent');
            window.history.replaceState({}, '', url.pathname + url.search + url.hash);
          }
          handleAuthenticated(token, user, loginPassword);
        }}
        />
      </Suspense>
    );
  }

  if (!auth) {
    if (!showLoginForm && !(sessionNotice && !showPublicWebsite)) {
      return (
        <>
          <PublicWebsiteHome
            lang={lang}
            onChangeLang={setLang}
            systemName={systemName}
            systemLogo={publicBranding.systemLogo || undefined}
            onOpenLogin={() => setShowLoginForm(true)}
            onOpenParentPortal={() => setPublicParentPortal({ open: true })}
          />
          <OfflineIndicator lang={lang} />
        </>
      );
    }
    return (
      <>
        <Suspense fallback={<div className="min-h-screen bg-[#061816] flex items-center justify-center"><RouteLoadingFallback lang={lang} /></div>}>
          <LoginScreen
            needsSetup={needsSetup}
            onNeedsSetupChange={setNeedsSetup}
            lang={lang}
            onChangeLang={setLang}
            theme={theme}
            onChangeTheme={setTheme}
            systemName={systemName}
            systemLogo={publicBranding.systemLogo || undefined}
            logoHash={publicBranding.logoHash || undefined}
            sessionNotice={sessionNotice}
            onAuthenticated={handleAuthenticated}
            onOpenParentPortal={() => setPublicParentPortal({ open: true })}
            onBackToWebsite={() => {
              setShowPublicWebsite(true);
              setShowLoginForm(false);
              setSessionNotice(null);
              if (typeof window !== 'undefined' && window.location.search) {
                const url = new URL(window.location.href);
                if (url.searchParams.has('login') || url.searchParams.has('app')) {
                  url.searchParams.delete('login');
                  url.searchParams.delete('app');
                  window.history.replaceState({}, '', url.pathname + url.search + url.hash);
                }
              }
            }}
          />
        </Suspense>
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  if (auth.user.mustChangePassword) {
    return (
      <>
        <Suspense fallback={<div className="min-h-screen bg-[#061816] flex items-center justify-center"><RouteLoadingFallback lang={lang} /></div>}>
          <FirstLoginPasswordScreen
            lang={lang}
            onChangeLang={setLang}
            authToken={auth.token}
            user={auth.user}
            initialPassword={pendingInitialPassword}
            systemName={systemName}
            systemLogo={publicBranding.systemLogo || undefined}
            onPasswordChanged={handlePasswordChanged}
            onLogout={handleLogout}
          />
        </Suspense>
        <OfflineIndicator lang={lang} />
      </>
    );
  }

  const isSuperAdmin = auth.user.role === 'super_admin';
  const canManageSchoolRecords = isSuperAdmin || auth.user.role === 'head_teacher';
  const sidebarSchoolName =
    activeSchoolId && !(isSuperAdmin && (effectivePage === 'schools' || effectivePage === 'users'))
      ? state.set.shule || auth.user.schoolName || ''
      : '';
  const canOpenReports = allowedPages.includes('rep');

  return (
    <div className="print-root-layout robema-app-canvas min-h-screen flex bg-[#F4F6F4] dark:bg-[#061816] text-[#0F1F1B] dark:text-[#ECFDF5]">
      <Sidebar
        activePage={effectivePage}
        allowedPages={allowedPages}
        onSelectPage={setPage}
        customLinks={publicBranding.sidebarLinksEnabled ? sidebarLinks : []}
        showCustomLinks={publicBranding.sidebarLinksEnabled}
        supportContacts={supportContacts}
        schoolName={sidebarSchoolName}
        systemName={systemName}
        systemLogo={systemLogo}
        academicYear={state.set.mwaka}
        user={auth.user}
        onLogout={handleLogout}
        lang={lang}
        desktopOpen={desktopSidebarOpen}
        onToggleDesktop={() => setDesktopSidebarOpen((v) => !v)}
        mobileOpen={mobileOpen}
        onToggleMobile={setMobileOpen}
        hasNewPublishedResults={hasNewPublishedResults}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Workspace Header */}
        <header className="no-print sticky top-0 z-30 bg-white/95 dark:bg-[#041411]/75 backdrop-blur-md border-b border-[#DCE4DF] dark:border-teal-500/15 px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {/* Mobile drawer open button */}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden inline-flex items-center justify-center rounded-lg p-2 text-[#3B524A] dark:text-emerald-200 hover:bg-[#EAF1EC] dark:hover:bg-teal-500/15 hover:text-[#0C2B23] dark:hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#025C47]"
              aria-label={t.common.openMenu}
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Desktop expand button when sidebar is collapsed off-canvas */}
            {!desktopSidebarOpen && (
              <button
                type="button"
                onClick={() => setDesktopSidebarOpen(true)}
                className="hidden lg:inline-flex items-center justify-center rounded-lg p-2 text-[#3B524A] dark:text-emerald-200 hover:bg-[#EAF1EC] dark:hover:bg-teal-500/15 hover:text-[#0C2B23] dark:hover:text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#025C47]"
                title={t.common.expandSidebar}
                aria-label={t.common.expandSidebar}
              >
                <PanelLeftOpen className="h-5 w-5" />
              </button>
            )}

            {/* Universal Back Arrow button whenever user navigates to a sub-page */}
            {(pageHistory.some((h) => allowedPages.includes(h) && h !== effectivePage) ||
              effectivePage !== rootPage) && (
              <button
                type="button"
                onClick={handleGoBack}
                title={t.common.back}
                aria-label={t.common.back}
                className="inline-flex items-center gap-1 rounded-xl border border-[#CBD5D0] dark:border-teal-500/25 bg-[#F7F9F8] dark:bg-[#071D19]/90 px-2.5 py-1.5 min-h-[34px] text-xs font-semibold text-[#0C2B23] dark:text-emerald-100 hover:bg-[#EAF1EC] dark:hover:bg-[#0B2A24] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#025C47]"
              >
                <ArrowLeft className="h-4 w-4" />
                <span className="hidden sm:inline">{t.common.back}</span>
              </button>
            )}

            <div className="text-sm font-medium text-[#526960] dark:text-emerald-200/70 truncate">
              <span className="font-bold tracking-tight text-[#0C2B23] dark:text-white">
                {systemName}
              </span>
              <span className="mx-2 text-[#C8972B] dark:text-teal-400/70">/</span>
              <span className="font-semibold text-[#1B3A31] dark:text-emerald-100/90">
                {activeNavLabel}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {allowedPages.includes('set') && (
              <button
                type="button"
                onClick={() => setPage('set')}
                title={t.quickLinks.set}
                aria-label={t.quickLinks.set}
                className={`hidden sm:inline-flex items-center justify-center rounded-xl border min-h-[34px] w-[34px] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#025C47] ${
                  effectivePage === 'set'
                    ? 'border-[#025C47] dark:border-teal-400/60 bg-[#EAF4F0] dark:bg-teal-500/20 text-[#025C47] dark:text-teal-200'
                    : 'border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17]/90 text-[#1B3A31] dark:text-emerald-100/85 hover:bg-[#F1F5F2] dark:hover:bg-[#0B2A24]'
                }`}
              >
                <Settings className="h-4 w-4 shrink-0" />
              </button>
            )}

            {/* Bilingual Language Toggle */}
            <div
              className="inline-flex rounded-xl border border-[#DCE4DF] dark:border-teal-500/25 bg-[#F1F5F2] dark:bg-[#071B17]/90 p-0.5 text-xs font-semibold"
              role="group"
              aria-label="Language"
            >
              <button
                type="button"
                onClick={() => setLang('sw')}
                aria-pressed={lang === 'sw'}
                className={`min-h-[30px] px-2.5 py-1 rounded-lg transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#025C47] ${
                  lang === 'sw'
                    ? 'bg-white dark:bg-[#0D9488] text-[#0C2B23] dark:text-white shadow-xs'
                    : 'text-[#475F56] dark:text-emerald-200/75 hover:text-[#0C2B23] dark:hover:text-white'
                }`}
              >
                SW
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`min-h-[30px] px-2.5 py-1 rounded-lg transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#025C47] ${
                  lang === 'en'
                    ? 'bg-white dark:bg-[#0D9488] text-[#0C2B23] dark:text-white shadow-xs'
                    : 'text-[#475F56] dark:text-emerald-200/75 hover:text-[#0C2B23] dark:hover:text-white'
                }`}
              >
                EN
              </button>
            </div>

            {/* Appearance Toggle: White (Light) / Dark */}
            <div
              className="inline-flex rounded-xl border border-[#DCE4DF] dark:border-teal-500/25 bg-[#F1F5F2] dark:bg-[#071B17]/90 p-0.5 text-xs font-semibold"
              role="group"
              aria-label={t.common.appearance}
            >
              <button
                type="button"
                onClick={() => setTheme('light')}
                title={t.common.lightMode}
                aria-label={t.common.lightMode}
                aria-pressed={theme === 'light'}
                className={`inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 rounded-lg transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#025C47] ${
                  theme === 'light'
                    ? 'bg-white text-[#0C2B23] shadow-xs'
                    : 'text-[#475F56] dark:text-emerald-200/75 hover:text-[#0C2B23] dark:hover:text-white'
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{t.common.lightMode}</span>
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                title={t.common.darkMode}
                aria-label={t.common.darkMode}
                aria-pressed={theme === 'dark'}
                className={`inline-flex items-center gap-1 min-h-[30px] px-2.5 py-1 rounded-lg transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F5C451] ${
                  theme === 'dark'
                    ? 'bg-[#0D9488] text-white shadow-xs'
                    : 'text-[#475F56] dark:text-emerald-200/75 hover:text-[#0C2B23] dark:hover:text-white'
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{t.common.darkMode}</span>
              </button>
            </div>

            {/* Global Text Size Control (A- / % / A+) */}
            <div
              className="inline-flex items-center rounded-xl border border-[#DCE4DF] dark:border-teal-500/25 bg-[#F1F5F2] dark:bg-[#071B17]/90 p-0.5 text-xs font-semibold shrink-0"
              role="group"
              aria-label={lang === 'sw' ? 'Ukubwa wa Maandishi' : 'Text Size'}
            >
              <button
                type="button"
                onClick={() => setUiScale((prev) => clampUiScale(prev - UI_SCALE_STEP))}
                disabled={uiScale <= UI_SCALE_MIN}
                title={lang === 'sw' ? 'Punguza maandishi' : 'Decrease text size'}
                aria-label={lang === 'sw' ? 'Punguza maandishi' : 'Decrease text size'}
                className="inline-flex items-center justify-center min-h-[30px] px-2 py-1 rounded-lg text-[#3B524A] dark:text-emerald-200/85 hover:bg-white dark:hover:bg-[#0D9488] hover:text-[#0C2B23] dark:hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#025C47]"
              >
                A-
              </button>
              <button
                type="button"
                onClick={() => setUiScale(100)}
                title={
                  lang === 'sw'
                    ? `Ukubwa wa maandishi: ${uiScale}% (Bofya kurejesha 100%)`
                    : `Text size: ${uiScale}% (Click to reset to 100%)`
                }
                aria-label={
                  lang === 'sw'
                    ? `Ukubwa wa maandishi ${uiScale}%, rejesha kawaida`
                    : `Text size ${uiScale}%, reset to default`
                }
                className={`inline-flex items-center justify-center min-h-[30px] px-2 py-1 rounded-lg font-mono tabular-nums transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#025C47] ${
                  uiScale === 100
                    ? 'text-[#0C2B23] dark:text-emerald-100/90 hover:bg-white/70 dark:hover:bg-teal-500/15'
                    : 'bg-white dark:bg-[#0D9488] text-[#025C47] dark:text-white shadow-xs'
                }`}
              >
                {uiScale}%
              </button>
              <button
                type="button"
                onClick={() => setUiScale((prev) => clampUiScale(prev + UI_SCALE_STEP))}
                disabled={uiScale >= UI_SCALE_MAX}
                title={lang === 'sw' ? 'Ongeza maandishi' : 'Increase text size'}
                aria-label={lang === 'sw' ? 'Ongeza maandishi' : 'Increase text size'}
                className="inline-flex items-center justify-center min-h-[30px] px-2 py-1 rounded-lg text-[#3B524A] dark:text-emerald-200/85 hover:bg-white dark:hover:bg-[#0D9488] hover:text-[#0C2B23] dark:hover:text-white disabled:opacity-35 disabled:pointer-events-none transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#025C47]"
              >
                A+
              </button>
            </div>

            {/* Google Firestore Live Sync quick button for Super Admin */}
            {isSuperAdmin && (
              <button
                type="button"
                disabled={cloudSyncing}
                onClick={() =>
                  void (firebaseUser?.emailVerified ? handleSyncCloudNow() : handleConnectCloudSync())
                }
                title={
                  firebaseUser?.emailVerified
                    ? lang === 'sw'
                      ? `Google Firestore Imeunganishwa (${firebaseUser.email || ''}) — Bofya kusawazisha`
                      : `Google Firestore Live (${firebaseUser.email || ''}) — Click to sync`
                    : lang === 'sw'
                      ? 'Unganisha Google Firestore kusawazisha simu na kompyuta'
                      : 'Connect Google Firestore to sync phone and web'
                }
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 min-h-[34px] text-xs font-semibold transition-colors cursor-pointer shrink-0 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#025C47] ${
                  firebaseUser?.emailVerified
                    ? 'border-emerald-400/50 bg-emerald-50 dark:bg-emerald-500/15 text-[#025C47] dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-500/25'
                    : 'border-amber-400/60 bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-500/25'
                }`}
              >
                {cloudSyncing ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
                ) : (
                  <Cloud className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                )}
                <span className="hidden lg:inline">
                  {firebaseUser?.emailVerified
                    ? 'Firestore Live'
                    : lang === 'sw'
                      ? 'Unganisha Firestore'
                      : 'Connect Firestore'}
                </span>
              </button>
            )}

            {/* In-App System Support Contacts Popover (Inside Only — visible to all signed-in users when configured) */}
            {hasAnySupportContact(supportContacts) && (
              <div ref={supportPanelRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setSupportPanelOpen((v) => !v)}
                  aria-expanded={supportPanelOpen}
                  aria-label={t.support.panelTitle}
                  title={t.support.panelTitle}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 min-h-[34px] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#025C47] ${
                    supportPanelOpen
                      ? 'border-[#025C47] dark:border-teal-400 bg-[#EAF4F0] dark:bg-teal-500/20 text-[#025C47] dark:text-teal-200'
                      : 'border-[#CBD5D0] dark:border-teal-500/25 bg-white dark:bg-[#071B17]/90 text-[#1B3A31] dark:text-emerald-100 hover:bg-[#F1F5F2] dark:hover:bg-[#0B2A24]'
                  }`}
                >
                  <LifeBuoy className="h-3.5 w-3.5 text-[#025C47] dark:text-emerald-300 shrink-0" aria-hidden="true" />
                  <span className="hidden sm:inline">{t.support.headerBtn}</span>
                </button>

                {supportPanelOpen && (
                  <div
                    role="dialog"
                    aria-label={t.support.panelTitle}
                    className="fixed sm:absolute right-3 sm:right-0 top-14 sm:top-full sm:mt-2 z-50 w-[min(calc(100vw-1.5rem),21rem)] rounded-2xl border border-[#CFE0D7] dark:border-teal-500/35 bg-white dark:bg-[#081F1B] p-4 shadow-2xl space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#025C47] dark:text-emerald-300 flex items-center gap-1.5">
                          <LifeBuoy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{t.support.panelTitle}</span>
                        </h3>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                          {t.support.panelSub}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSupportPanelOpen(false)}
                        aria-label={t.common.closeMenu}
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>

                    {supportContacts.note && (
                      <p className="rounded-xl border border-slate-200/80 dark:border-teal-500/20 bg-slate-50 dark:bg-[#051512] px-3 py-2 text-xs text-slate-700 dark:text-emerald-100/90 leading-relaxed">
                        {supportContacts.note}
                      </p>
                    )}

                    <div className="space-y-2">
                      {formatTelHref(supportContacts.phone) && (
                        <a
                          href={formatTelHref(supportContacts.phone)!}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/70 dark:bg-[#061A16] hover:bg-emerald-50 dark:hover:bg-emerald-950/50 px-3 py-2 text-xs transition-colors"
                        >
                          <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-white">
                            <Phone className="h-3.5 w-3.5 text-[#025C47] dark:text-emerald-300 shrink-0" aria-hidden="true" />
                            <span>{t.support.callNow}</span>
                          </span>
                          <span className="font-mono font-bold text-[#025C47] dark:text-emerald-300">
                            {supportContacts.phone}
                          </span>
                        </a>
                      )}
                      {formatWhatsAppHref(supportContacts.whatsapp) && (
                        <a
                          href={formatWhatsAppHref(supportContacts.whatsapp)!}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 rounded-xl border border-emerald-300/70 dark:border-emerald-500/35 bg-emerald-50/80 dark:bg-emerald-950/35 hover:bg-emerald-100 dark:hover:bg-emerald-900/45 px-3 py-2 text-xs transition-colors"
                        >
                          <span className="flex items-center gap-2 font-semibold text-emerald-900 dark:text-emerald-100">
                            <MessageCircle className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-300 shrink-0" aria-hidden="true" />
                            <span>{t.support.whatsappNow}</span>
                          </span>
                          <span className="font-mono font-bold text-emerald-800 dark:text-emerald-200">
                            {supportContacts.whatsapp}
                          </span>
                        </a>
                      )}
                      {supportContacts.email && (
                        <a
                          href={`mailto:${supportContacts.email}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-teal-500/25 bg-slate-50/70 dark:bg-[#061A16] hover:bg-cyan-50 dark:hover:bg-cyan-950/40 px-3 py-2 text-xs transition-colors"
                        >
                          <span className="flex items-center gap-2 font-semibold text-slate-800 dark:text-white shrink-0">
                            <Mail className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300 shrink-0" aria-hidden="true" />
                            <span>{t.support.emailNow}</span>
                          </span>
                          <span className="font-mono font-semibold text-cyan-700 dark:text-cyan-200 truncate">
                            {supportContacts.email}
                          </span>
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Top-right Install button (Phone & Computer) */}
            <PWAHeaderActions
              lang={lang}
              systemName={systemName}
              systemLogo={systemLogo}
              logoHash={publicBranding.logoHash || undefined}
            />

            {/* Return to Public Website without logging out */}
            <button
              type="button"
              onClick={() => setShowPublicWebsite(true)}
              title={lang === 'sw' ? 'Fungua Tovuti Kuu' : 'Open Public Website'}
              aria-label={lang === 'sw' ? 'Fungua Tovuti Kuu' : 'Open Public Website'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B2420] hover:bg-slate-50 dark:hover:bg-[#0F2E29] px-3 py-1.5 min-h-[34px] text-xs font-semibold text-slate-800 dark:text-emerald-100 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-500"
            >
              <Globe className="h-3.5 w-3.5 text-[#025c47] dark:text-emerald-300" aria-hidden="true" />
              <span className="hidden sm:inline">{lang === 'sw' ? 'Tovuti' : 'Website'}</span>
            </button>

            {/* Top-right Logout CTA */}
            <button
              type="button"
              onClick={handleLogout}
              title={t.logout}
              aria-label={t.logout}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#DC2626] to-[#EF4444] hover:from-[#B91C1C] hover:to-[#DC2626] active:scale-[0.985] px-3 py-1.5 min-h-[34px] text-xs font-bold uppercase tracking-wider text-white shadow-[0_4px_16px_-4px_rgba(239,68,68,0.55)] transition-all cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{t.logout}</span>
            </button>
          </div>
        </header>

        {/* Main Workspace Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {(!isOnline || pendingOfflineCount > 0 || flushingOfflineQueue) && (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 dark:border-amber-500/45 bg-amber-50 dark:bg-amber-950/50 px-3.5 py-2.5 text-xs sm:text-sm text-amber-900 dark:text-amber-100 shadow-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                {flushingOfflineQueue ? (
                  <RefreshCw className="h-4 w-4 shrink-0 animate-spin text-amber-700 dark:text-amber-300" />
                ) : (
                  <WifiOff className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                )}
                <span className="font-medium">
                  {flushingOfflineQueue
                    ? lang === 'sw'
                      ? 'Inasawazisha mabadiliko yaliyohifadhiwa bila mtandao...'
                      : 'Syncing offline changes...'
                    : !isOnline
                      ? lang === 'sw'
                        ? pendingOfflineCount > 0
                          ? `Huna mtandao — mabadiliko ${pendingOfflineCount} yamehifadhiwa kwenye kifaa; yatasawazishwa mtandao ukirudi.`
                          : 'Huna mtandao — unaweza kuendelea kuingiza alama, zitahifadhiwa kwenye kifaa hadi mtandao urudi.'
                        : pendingOfflineCount > 0
                          ? `Offline — ${pendingOfflineCount} changes saved locally and will sync when back online.`
                          : 'Offline — you can keep entering marks; changes are saved locally until you reconnect.'
                      : lang === 'sw'
                        ? `Mabadiliko ${pendingOfflineCount} yanasubiri kusawazishwa.`
                        : `${pendingOfflineCount} pending offline changes waiting to sync.`}
                </span>
              </div>
              {isOnline && pendingOfflineCount > 0 && !flushingOfflineQueue && (
                <button
                  type="button"
                  onClick={() => void flushOfflineQueue()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white px-3 py-1 text-xs font-bold transition-colors cursor-pointer shrink-0"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {lang === 'sw' ? 'Sawazisha Sasa' : 'Sync Now'}
                </button>
              )}
            </div>
          )}
          {/* Scrolling Breaking News Ticker for Teachers & Staff */}
          <BreakingNewsTicker lang={lang} items={staffAnnouncements} />

          {/* Active Managed School Switcher Banner for Super Admin */}
          {isSuperAdmin &&
            activeSchoolId &&
            effectivePage !== 'schools' &&
            effectivePage !== 'users' &&
            effectivePage !== 'ward_school' &&
            effectivePage !== 'ward_overall' &&
            effectivePage !== 'print_results' &&
            effectivePage !== 'announcements' && (
            <div className="no-print mb-4 rounded-xl border border-[#CFE0D7] dark:border-[#21332D] bg-[#EEF5F1]/90 dark:bg-[#13221D] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 min-w-0 text-xs sm:text-sm">
                <Building2 className="h-4 w-4 text-[#025C47] dark:text-emerald-400 shrink-0" />
                <span className="font-semibold text-[#3B524A] dark:text-slate-300">
                  {t.adminHub.activeSchoolBanner}:
                </span>
                <select
                  value={activeSchoolId}
                  onChange={(e) => handleSelectSchoolWorkspace(e.target.value, true)}
                  aria-label={t.adminHub.activeSchoolBanner}
                  className="h-8 rounded-lg border border-[#B8D1C4] dark:border-[#2B4039] bg-white dark:bg-[#0D1613] px-2.5 text-xs sm:text-sm font-bold text-[#0C2B23] dark:text-white focus:border-[#025C47] focus:outline-none max-w-[260px]"
                >
                  {schools.map((sch) => (
                    <option key={sch.id} value={sch.id}>
                      {formatSchoolFilterLabel(sch.name)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => setPage('schools')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5D0] dark:border-[#2B4039] bg-white dark:bg-[#16241F] px-3 py-1.5 text-xs font-semibold text-[#1B3A31] dark:text-slate-200 hover:bg-[#F1F5F2] dark:hover:bg-[#1E322B] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#025C47]"
              >
                <Building2 className="h-3.5 w-3.5" />
                <span>{t.nav.schools}</span>
              </button>
            </div>
          )}

          {schoolLoading && (
            <div
              role="status"
              className="no-print mb-4 rounded-xl border border-[#CFE0D7] dark:border-teal-500/25 bg-[#F4F8F6] dark:bg-[#0B221D] px-4 py-2.5 flex items-center gap-2.5 text-xs sm:text-sm font-medium text-[#1B3A31] dark:text-emerald-100"
            >
              <Loader2 className="h-4 w-4 animate-spin text-[#025C47] dark:text-emerald-400 shrink-0" />
              <span>
                {lang === 'sw'
                  ? 'Inapakia data za shule kutoka Google Firestore...'
                  : 'Loading school records from Google Firestore...'}
              </span>
            </div>
          )}

          {showContextBar && (
            <ContextBar
              lang={lang}
              allowedClasses={scopedAllowedClasses}
              enabledExamTypes={globalSettings.enabledExamTypes}
              selectedClass={state.ui.c}
              onChangeClass={setClass}
              selectedExam={state.ui.e}
              onChangeExam={setExam}
              kipindi={state.ui.k}
              onChangeKipindi={setKipindi}
              hideExamFields={effectivePage === 'stu'}
              inlineThreeCol={effectivePage === 'res'}
              showAnalyticsFormatFields={
                effectivePage === 'res' || effectivePage === 'tat' || effectivePage === 'rep'
              }
              showOrientationField={effectivePage === 'res'}
              analyticsFormat={
                effectivePage === 'rep'
                  ? reportsFormat
                  : effectivePage === 'res'
                  ? resultsFormat
                  : analyticsFormat
              }
              onChangeAnalyticsFormat={
                effectivePage === 'rep'
                  ? handleChangeReportsFormat
                  : effectivePage === 'res'
                  ? handleChangeResultsFormat
                  : handleChangeAnalyticsFormat
              }
              showStudentSelector={effectivePage === 'rep'}
              studentsInClass={classStudents}
              selectedStudentId={state.ui.s}
              onChangeStudent={setStudentId}
            />
          )}

          <Suspense fallback={<RouteLoadingFallback lang={lang} />}>
          {effectivePage === 'schools' && isSuperAdmin && (
            <AdminSchoolsPage
              lang={lang}
              authToken={auth.token}
              schools={schools}
              activeSchoolId={activeSchoolId}
              cloudUserEmail={firebaseUser?.email || null}
              cloudSyncing={cloudSyncing}
              lastCloudSyncAt={lastCloudSyncAt}
              onConnectCloudSync={handleConnectCloudSync}
              onSyncCloudNow={handleSyncCloudNow}
              onDisconnectCloudSync={handleDisconnectCloudSync}
              onRefreshSchools={refreshSchools}
              onSelectSchoolWorkspace={(id) => handleSelectSchoolWorkspace(id, false)}
              onSchoolUpdated={(updated) => {
                if (updated.id === activeSchoolId) {
                  setState((prev) => ({
                    ...prev,
                    set: {
                      ...prev.set,
                      shule: updated.name,
                      hal: updated.council,
                      mkoa: updated.region,
                      kata: updated.ward ?? prev.set.kata ?? '',
                      regNo: updated.regNo,
                    },
                  }));
                }
              }}
              onVaultChanged={() => syncVaultToBrowser(auth.token)}
              onSchoolDeleted={(schoolId, mode) => {
                if (mode === 'temporary') {
                  markSchoolTrashedInVault(schoolId);
                } else {
                  void purgeSchoolFromVault(schoolId);
                }
                setTombstoneVersion((v) => v + 1);
                setSchools((prev) => prev.filter((s) => s.id !== schoolId));
                setWardServerPayload((prev) =>
                  prev
                    ? {
                        schools: prev.schools.filter((s) => s.id !== schoolId),
                        schoolStates: Object.fromEntries(
                          Object.entries(prev.schoolStates).filter(([sid]) => sid !== schoolId)
                        ),
                      }
                    : prev
                );
                setWardCloudPayload((prev) =>
                  prev
                    ? {
                        ...prev,
                        schools: prev.schools.filter((s) => s.id !== schoolId),
                        schoolStates: Object.fromEntries(
                          Object.entries(prev.schoolStates).filter(([sid]) => sid !== schoolId)
                        ),
                      }
                    : prev
                );
                if (activeSchoolId === schoolId) {
                  serverHydratedSchoolRef.current = null;
                  setActiveSchoolId(null);
                  setState(createDefaultState());
                }
                if (firebaseAuth.currentUser?.emailVerified) {
                  void deleteSchoolFromFirestore(schoolId).catch(() => {
                    // Cleanup will reconcile on next sync
                  });
                }
                void refreshWardDatasets({ silent: true });
              }}
              onSchoolRestored={(schoolId) => {
                unmarkSchoolTrashedInVault(schoolId);
                unmarkSchoolDeletedInVault(schoolId);
                setTombstoneVersion((v) => v + 1);
                void refreshWardDatasets({ silent: true });
              }}
              onUserDeleted={(userId) => {
                markUserDeletedInVault(userId);
                setTombstoneVersion((v) => v + 1);
                if (firebaseAuth.currentUser?.emailVerified) {
                  void deleteStaffUserFromFirestore(userId).catch(() => {
                    // Tombstone synced in userPreferences; cleanup will reconcile
                  });
                }
              }}
              onOpenAdminCredentials={() => setShowAdminCredsModal(true)}
              onNotify={notify}
            />
          )}

          {effectivePage === 'users' && isSuperAdmin && (
            <AdminUsersPage
              lang={lang}
              authToken={auth.token}
              schools={schools}
              currentUser={auth.user}
              onRefreshSchools={refreshSchools}
              onOpenAdminCredentials={() => setShowAdminCredsModal(true)}
              onVaultChanged={() => syncVaultToBrowser(auth.token)}
              onUserDeleted={(userId) => {
                markUserDeletedInVault(userId);
                setTombstoneVersion((v) => v + 1);
                if (firebaseAuth.currentUser?.emailVerified) {
                  void deleteStaffUserFromFirestore(userId).catch(() => {
                    // Tombstone synced in userPreferences; cleanup will reconcile
                  });
                }
              }}
              onNotify={notify}
            />
          )}

          {effectivePage === 'dash' && (activeSchoolId || isSuperAdmin) && (
            <DashboardPage
              lang={lang}
              state={state}
              user={auth.user}
              allowedPages={allowedPages}
              examStatus={currentExamStatus}
              schools={schools}
              activeSchoolId={activeSchoolId}
              globalLogo={publicBranding.systemLogo || undefined}
              cloudConnected={Boolean(firebaseUser?.emailVerified)}
              cloudUserEmail={firebaseUser?.email || null}
              cloudSyncing={cloudSyncing}
              lastCloudSyncAt={lastCloudSyncAt}
              onConnectCloudSync={handleConnectCloudSync}
              onSyncCloudNow={handleSyncCloudNow}
              onSelectSchoolWorkspace={(id) => handleSelectSchoolWorkspace(id, false)}
              onOpenAdminCredentials={isSuperAdmin ? () => setShowAdminCredsModal(true) : undefined}
              onNavigate={setPage}
              onSelectClassAndNavigate={(cls, page) => {
                navigateToPage(page, (prev) => ({
                  ...prev,
                  ui: { ...prev.ui, c: cls, p: page },
                }));
              }}
              onSelectSavedExam={(mwaka, exam, kipindi, cls) => {
                navigateToPage('res', (prev) => ({
                  ...prev,
                  set: { ...prev.set, mwaka },
                  ui: { ...prev.ui, e: exam, k: kipindi, c: cls, p: 'res' },
                }));
              }}
            />
          )}

          {isSuperAdmin &&
            !activeSchoolId &&
            ['ent', 'res', 'tat', 'rep', 'stu', 'subj'].includes(effectivePage) && (
              <div className="robema-card robema-page-enter p-6 sm:p-8 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h2 className="text-xl font-extrabold text-[#0C2B23] dark:text-white">
                      {t.dash.openSchoolPromptTitle}
                    </h2>
                    <p className="text-sm text-[#475F56] dark:text-slate-300 mt-1">
                      {t.dash.openSchoolPromptSub}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPage('schools')}
                    className="inline-flex items-center gap-2 rounded-lg bg-[#025C47] px-4 py-2 text-xs font-semibold text-white hover:bg-[#014737] active:scale-[0.985] transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8972B]"
                  >
                    <Plus className="h-4 w-4" />
                    <span>{t.nav.schools}</span>
                  </button>
                </div>

                {schools.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[#CBD5D0] dark:border-[#2B4039] p-8 text-center space-y-3">
                    <p className="text-sm text-[#475F56] dark:text-slate-400">
                      {t.adminHub.noSchools}
                    </p>
                    <button
                      type="button"
                      onClick={() => setPage('schools')}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#025C47] px-4 py-2 text-xs font-semibold text-white hover:bg-[#014737] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C8972B]"
                    >
                      <Plus className="h-4 w-4" />
                      <span>{t.dash.registerFirstSchool}</span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                    {schools.map((sch) => (
                      <button
                        key={sch.id}
                        type="button"
                        onClick={() => handleSelectSchoolWorkspace(sch.id, true)}
                        className="text-left rounded-xl border border-[#DCE4DF] dark:border-[#21332D] bg-white dark:bg-[#111B18] p-4 hover:border-[#025C47] dark:hover:border-[#0B6E68] hover:shadow-sm transition-all space-y-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#025C47]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-sm text-[#0C2B23] dark:text-white truncate">
                            {sch.name}
                          </span>
                          <FolderOpen className="h-4 w-4 text-[#025C47] dark:text-emerald-400 shrink-0" />
                        </div>
                        <p className="text-xs text-[#526960] dark:text-slate-400 truncate">
                          {[sch.council, sch.region].filter(Boolean).join(' · ') || '—'}
                        </p>
                        <div className="text-[11px] font-mono text-[#3B524A] dark:text-slate-300 tabular-nums">
                          {sch.studentCount} {t.dash.studentsWord}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

          {effectivePage === 'ent' && activeSchoolId && canEnterMarks && (
            <MarkEntryPage
              lang={lang}
              state={state}
              examStatus={currentExamStatus}
              examDeadlineAt={currentExamLifecycle.deadlineAt}
              isDeadlineExpired={currentExamLifecycle.isDeadlineExpired}
              userRole={auth.user.role}
              assignedClasses={auth.user.assignedClasses}
              assignedSubjects={auth.user.assignedSubjects}
              subjectAssignments={auth.user.subjectAssignments}
              homeroomClasses={auth.user.homeroomClasses}
              teacherName={auth.user.fullName}
              onChangeExamStatus={handleChangeExamStatus}
              onSetExamDeadline={handleSetExamDeadline}
              onSetMark={handleSetMark}
              onBulkMergeMarks={handleBulkMergeMarks}
              onClearExamMarks={handleClearExamMarks}
              onNavigate={(p) => setPage(p)}
              onNotify={notify}
            />
          )}

          {effectivePage === 'res' && activeSchoolId && (
            <ResultsPage
              lang={lang}
              state={state}
              userRole={auth.user.role}
              schoolId={activeSchoolId}
              authToken={auth.token}
              examStatus={currentExamStatus}
              examDeadlineAt={currentExamLifecycle.deadlineAt}
              isDeadlineExpired={currentExamLifecycle.isDeadlineExpired}
              assignedClasses={auth.user.assignedClasses}
              assignedSubjects={auth.user.assignedSubjects}
              subjectAssignments={auth.user.subjectAssignments}
              homeroomClasses={auth.user.homeroomClasses}
              teacherName={auth.user.fullName}
              canOpenReports={
                canOpenReports &&
                !isSubjectScopedForClass(auth.user.role, auth.user.homeroomClasses, state.ui.c)
              }
              resultsFormat={resultsFormat}
              canSendSms={canSendResultsSms}
              smsStatus={smsStatus}
              onSendSms={canSendResultsSms ? handleSendResultsSms : undefined}
              canUseExamWeighting={canUseExamWeighting}
              allowHeadTeacherWeighting={Boolean(globalSettings.allowExamWeighting)}
              onToggleHeadTeacherWeighting={
                auth.user.role === 'super_admin'
                  ? handleToggleExamWeightingPermission
                  : undefined
              }
              onChangeExamStatus={
                auth.user.role === 'super_admin' || auth.user.role === 'head_teacher'
                  ? handleChangeExamStatus
                  : undefined
              }
              onUpdateSettings={
                auth.user.role === 'super_admin' || auth.user.role === 'head_teacher'
                  ? handleUpdateSettings
                  : undefined
              }
              onChangeResultsFormat={handleChangeResultsFormat}
              onOpenStudentReport={(studentId) => {
                if (
                  !canOpenReports ||
                  isSubjectScopedForClass(auth.user.role, auth.user.homeroomClasses, state.ui.c)
                ) {
                  return;
                }
                navigateToPage('rep', (prev) => ({
                  ...prev,
                  ui: { ...prev.ui, s: studentId, all: false, p: 'rep' },
                }));
              }}
              onOpenMarkEntry={(cls) => {
                navigateToPage('ent', (prev) => ({
                  ...prev,
                  ui: { ...prev.ui, c: cls, p: 'ent' },
                }));
              }}
              onNotify={notify}
            />
          )}

          {effectivePage === 'tat' && activeSchoolId && (
            <AnalyticsPage
              lang={lang}
              state={state}
              userRole={auth.user.role}
              assignedClasses={auth.user.assignedClasses}
              assignedSubjects={auth.user.assignedSubjects}
              subjectAssignments={auth.user.subjectAssignments}
              homeroomClasses={auth.user.homeroomClasses}
              analyticsFormat={analyticsFormat}
              onChangeAnalyticsFormat={handleChangeAnalyticsFormat}
              onNotify={notify}
            />
          )}

          {effectivePage === 'rep' && activeSchoolId && canOpenReports && (
            <ReportsPage
              lang={lang}
              state={state}
              userRole={auth.user.role}
              schoolId={activeSchoolId}
              authToken={auth.token}
              examStatus={currentExamStatus}
              examDeadlineAt={currentExamLifecycle.deadlineAt}
              isDeadlineExpired={currentExamLifecycle.isDeadlineExpired}
              reportFormat={reportsFormat}
              canSendSms={canSendResultsSms}
              smsStatus={smsStatus}
              onSendSms={canSendResultsSms ? handleSendResultsSms : undefined}
              onChangeExamStatus={
                auth.user.role === 'super_admin' || auth.user.role === 'head_teacher'
                  ? handleChangeExamStatus
                  : undefined
              }
              onChangeReportFormat={handleChangeReportsFormat}
              onToggleAllReports={(all) =>
                setState((prev) => ({ ...prev, ui: { ...prev.ui, all } }))
              }
              onSelectStudent={setStudentId}
              onUpdateSettings={handleUpdateSettings}
              onUpdateRemark={handleUpdateRemark}
              onNotify={notify}
            />
          )}

          {effectivePage === 'stu' && activeSchoolId && (
            <StudentsPage
              lang={lang}
              readOnly={!canManageSchoolRecords}
              selectedClass={state.ui.c}
              students={state.stu}
              nextId={state.nid}
              schoolRegNo={state.set.regNo}
              onAddStudents={handleAddStudents}
              onUpdateStudent={handleUpdateStudent}
              onDeleteStudent={handleDeleteStudent}
              onAutoNumberClass={handleAutoNumberClass}
              onTransferStudent={handleTransferStudent}
              onClearClass={handleClearClass}
              onPromoteClass={handlePromoteClass}
              currentYear={state.set.mwaka}
              graduatedArchive={state.set.graduatedArchive}
              canPromoteAll={
                canManageSchoolRecords &&
                (auth.user.role === 'super_admin' || auth.user.role === 'head_teacher')
              }
              onPromoteAllClasses={handlePromoteAllClasses}
              onNotify={notify}
            />
          )}

          {effectivePage === 'subj' && activeSchoolId && (
            <SubjectsPage
              lang={lang}
              readOnly={!canManageSchoolRecords}
              subjects={state.subj}
              onChangeSubjects={handleChangeSubjects}
              onNotify={notify}
            />
          )}

          {effectivePage === 'ward_school' && (
            <WardSchoolResultsPage
              lang={lang}
              datasets={wardDatasets}
              userRole={auth.user.role}
              userSchoolId={auth.user.schoolId}
              initialSchoolId={activeSchoolId}
              initialClass={state.ui.c}
              initialExam={state.ui.e}
              loading={wardLoading}
              onRefreshData={() => void refreshWardDatasets()}
              onNotify={notify}
            />
          )}

          {effectivePage === 'ward_overall' && (
            <WardOverallResultsPage
              lang={lang}
              datasets={wardDatasets}
              userRole={auth.user.role}
              userSchoolId={auth.user.schoolId}
              initialClass={state.ui.c}
              initialExam={state.ui.e}
              loading={wardLoading}
              onRefreshData={() => void refreshWardDatasets()}
              onNotify={notify}
            />
          )}

          {effectivePage === 'print_results' && (
            <PrintResultsPage
              lang={lang}
              state={state}
              activeSchoolId={activeSchoolId}
              systemName={systemName}
              userRole={auth.user.role}
              userSchoolId={auth.user.schoolId}
              wardDatasets={wardDatasets}
              loading={wardLoading}
              onRefreshData={() => void refreshWardDatasets()}
              onNotify={notify}
            />
          )}

          {effectivePage === 'announcements' && (
            <AnnouncementsPage
              lang={lang}
              authUser={auth.user}
              schools={schools}
              onRefreshFeed={() => void refreshStaffAnnouncements()}
            />
          )}

          {effectivePage === 'set' && (
            <SettingsPage
              lang={lang}
              theme={theme}
              onChangeTheme={setTheme}
              uiScale={uiScale}
              onChangeUiScale={(next) => setUiScale(clampUiScale(next))}
              sidebarLinks={sidebarLinks}
              onChangeSidebarLinks={handleChangeSidebarLinks}
              sidebarLinksEnabled={publicBranding.sidebarLinksEnabled}
              onToggleSidebarLinksEnabled={handleToggleSidebarLinksEnabled}
              state={state}
              user={auth.user}
              authToken={auth.token}
              activeSchoolId={activeSchoolId}
              schools={schools}
              globalSettings={globalSettings}
              onSaveGlobalSettings={handleSaveGlobalSettings}
              onToggleHeadTeacherSms={handleToggleHeadTeacherSms}
              onToggleHeadTeacherWeighting={handleToggleExamWeightingPermission}
              onToggleHeadTeacherAnnouncements={handleToggleAnnouncementsPermission}
              onSelectSchoolWorkspace={(id) => handleSelectSchoolWorkspace(id, false)}
              onRefreshSchools={refreshSchools}
              onNavigateSchools={() => setPage('schools')}
              globalLogo={publicBranding.systemLogo || undefined}
              onUpdateGlobalLogo={handleUpdateGlobalLogo}
              systemName={systemName}
              onUpdateSystemName={handleUpdateSystemName}
              supportContacts={supportContacts}
              onUpdateSupportContacts={handleUpdateSupportContacts}
              onAuthUpdated={(token, username, updatedPassword, updatedPhone) => {
                setAuth((prev) =>
                  prev
                    ? {
                        token,
                        user: {
                          ...prev.user,
                          username,
                          ...(updatedPhone !== undefined ? { phone: updatedPhone } : {}),
                          ...(prev.user.role === 'super_admin' ? { viaEnv: false } : {}),
                        },
                      }
                    : prev
                );
                if (updatedPassword && isRememberEnabled()) {
                  void saveRememberedCredentials(username, updatedPassword, true);
                }
                if (auth.user.role === 'super_admin') {
                  void syncVaultToBrowser(token);
                }
              }}
              onUpdateSettings={handleUpdateSettings}
              onImportState={handleImportState}
              onResetAll={handleResetAll}
              onVaultChanged={() => {
                if (auth.user.role === 'super_admin') {
                  void syncVaultToBrowser(auth.token);
                }
              }}
              onUserDeleted={(userId) => {
                markUserDeletedInVault(userId);
                setTombstoneVersion((v) => v + 1);
                if (firebaseAuth.currentUser?.emailVerified) {
                  void deleteStaffUserFromFirestore(userId).catch(() => {
                    // Tombstone synced in userPreferences
                  });
                }
              }}
              onNotify={notify}
            />
          )}
          </Suspense>
        </main>
      </div>

      {/* Non-blocking Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`no-print fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg border px-4 py-3 shadow-lg text-sm font-medium ${
            toast.type === 'error'
              ? 'border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/90 text-red-900 dark:text-red-100'
              : 'border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
          ) : (
            <CheckCircle2 className="h-4 w-4 text-[#026C52] shrink-0" />
          )}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-slate-700"
            aria-label={t.common.closeMenu}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <PWAInstallBanner
        lang={lang}
        systemName={systemName}
        systemLogo={systemLogo}
        logoHash={publicBranding.logoHash || undefined}
      />
      {isSuperAdmin && showAdminCredsModal && (
        <Suspense fallback={null}>
          <AdminCredentialsModal
            open={showAdminCredsModal}
            lang={lang}
            authToken={auth.token}
            user={auth.user}
            onClose={() => setShowAdminCredsModal(false)}
            onAuthUpdated={(token, username, updatedPassword, updatedPhone) => {
              setAuth((prev) =>
                prev
                  ? {
                      token,
                      user: {
                        ...prev.user,
                        username,
                        ...(updatedPhone !== undefined ? { phone: updatedPhone } : {}),
                        ...(prev.user.role === 'super_admin' ? { viaEnv: false } : {}),
                      },
                    }
                  : prev
              );
              if (updatedPassword && isRememberEnabled()) {
                void saveRememberedCredentials(username, updatedPassword, true);
              }
              void syncVaultToBrowser(token);
            }}
            onNotify={notify}
          />
        </Suspense>
      )}
      <OfflineIndicator lang={lang} />
    </div>
  );
}
