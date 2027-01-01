export const CLASSES = ['Awali', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;
export type SchoolClass = (typeof CLASSES)[number];

export const EXAM_TYPES = {
  wiki: 'Mtihani wa Wiki',
  mwezi: 'Mtihani wa Mwezi',
  m1: 'Mtihani wa Muhula wa Kwanza',
  m2: 'Mtihani wa Muhula wa Pili',
  nusu: 'Mtihani wa Nusu Muhula',
  mock: 'Mtihani wa Kujipima (Mock)',
} as const;
export type ExamType = keyof typeof EXAM_TYPES;

export type GradeLetter = 'A' | 'B' | 'C' | 'D' | 'E' | 'F';
export type GradeScaleMode = 'A-E' | 'A-F';
export type ExamLifecycleStatus = 'Draft' | 'Locked' | 'Published';
export type Gender = 'M' | 'K';
export type PageId =
  | 'schools'
  | 'users'
  | 'dash'
  | 'ent'
  | 'res'
  | 'tat'
  | 'rep'
  | 'print_results'
  | 'stu'
  | 'subj'
  | 'ward_school'
  | 'ward_overall'
  | 'announcements'
  | 'set';
export type UserRole = 'super_admin' | 'head_teacher' | 'class_teacher' | 'subject_teacher';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  schoolId: string | null;
  school_id?: string | null;
  schoolName?: string;
  assignedClasses: SchoolClass[];
  assignedSubjects: string[];
  subjectAssignments?: Partial<Record<SchoolClass, string[]>>;
  homeroomClasses?: SchoolClass[];
  canEnterMarks?: boolean;
  mustChangePassword?: boolean;
  viaEnv?: boolean;
}

export interface SchoolSummary {
  id: string;
  school_id?: string;
  name: string;
  council: string;
  region: string;
  ward?: string;
  regNo: string;
  headPhone?: string;
  active: boolean;
  studentCount: number;
  userCount: number;
  subjectCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface TrashedSchoolSummary extends SchoolSummary {
  deletedAt: string;
}

export interface SchoolStaffUser {
  id: string;
  schoolId: string;
  school_id?: string;
  schoolName?: string;
  schoolActive?: boolean;
  username: string;
  fullName: string;
  phone?: string;
  role: Exclude<UserRole, 'super_admin'>;
  assignedClasses: SchoolClass[];
  assignedSubjects: string[];
  subjectAssignments?: Partial<Record<SchoolClass, string[]>>;
  homeroomClasses?: SchoolClass[];
  canEnterMarks: boolean;
  mustChangePassword?: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
  signature?: string; // Data URL ya sahihi ya mwalimu
}

export interface GradeThresholds {
  A: number;
  B: number;
  C: number;
  D: number;
  E?: number;
}

export type CouncilType = 'WILAYA' | 'MANISPAA';

export interface GraduatedStudentRecord {
  id: number;
  regNo?: string;
  n: string;
  x: Gender;
  phone?: string;
  graduatedYear: number;
}

export interface ExamWeightComponent {
  examType: ExamType;
  kipindi: string;
  weight: number; // Percentage 0..100
}

export interface ExamWeightingConfig {
  enabled: boolean; // Opt-in, strictly false/undefined by default
  label?: string;
  components: ExamWeightComponent[];
  missingPolicy: 'scale' | 'zero';
}

export interface SchoolSettings {
  hal: string; // Halmashauri / Wilaya / Manispaa
  councilType?: CouncilType; // Aina ya Halmashauri: WILAYA au MANISPAA
  mkoa: string; // Mkoa
  kata?: string; // Kata
  shule: string; // Jina la Shule
  regNo: string; // Namba ya Usajili / Kituo
  mkuu: string; // Jina la Mkuu wa Shule
  tareheKufungua: string; // Tarehe ya kufungua shule
  tareheKufunga?: string; // Tarehe ya kufunga shule
  tareheYaRipoti?: string; // Tarehe ya ripoti (mf. MEI, 2026)
  reopeningNote?: string; // Ujumbe mfupi wa kufungua shule (mf. sare za shule)
  schoolLogo?: string; // Data URL ya logo ya shule husika pekee
  systemLogo?: string; // Legacy fallback ya logo ya shule (kabla ya kutenganisha na mfumo)
  headSignature?: string; // Data URL ya saini ya Mkuu wa Shule
  schoolStamp?: string; // Data URL ya muhuri wa Mwalimu / Mkuu wa Shule
  teacherNames?: Partial<Record<SchoolClass, string>>; // Jina la Mwalimu wa Darasa kwa kila darasa
  teacherSignatures?: Partial<Record<SchoolClass, string>>; // Saini ya Mwalimu wa Darasa
  teacherCommentTemplates?: Partial<Record<GradeLetter, string>>; // Maoni chaguo-msingi ya Mwalimu wa Darasa
  headCommentTemplates?: Partial<Record<GradeLetter, string>>; // Maoni chaguo-msingi ya Mkuu wa Shule
  mwaka: number;
  maxMark: 50 | 100;
  gradeSystem?: GradeScaleMode;
  thresholds: GradeThresholds;
  dM: SchoolClass[]; // Madarasa yanayofaulu A-D kwenye Mtihani wa Mwezi
  weighting?: ExamWeightingConfig; // Hiari (OFF by default): Kuchanganya alama kwa asilimia
  graduatedArchive?: GraduatedStudentRecord[]; // Historia ya wahitimu wa Darasa la VII
}

export interface SubjectItem {
  id: string;
  school_id?: string;
  name: string;
  shortName: string;
  /** Classes where this subject is taught. Empty/undefined means all classes. */
  classes?: SchoolClass[];
}

export interface Student {
  id: number;
  school_id?: string;
  regNo?: string;
  n: string; // Jina kamili
  x: Gender; // M = Mvulana, K = Msichana
  c: SchoolClass; // Darasa
  phone?: string; // Simu ya mzazi
}

export interface ReportRemark {
  generalProgress?: string; // Maendeleo yake kwa ujumla
  teacher?: string; // Maoni ya Mwalimu wa Darasa
  head?: string; // Maoni ya Mkuu wa Shule
  attendanceDays?: string; // Siku alizohudhuria shuleni
  attendanceTotal?: string; // Jumla ya siku za masomo
  conduct?: string; // Tabia / Nidhamu ya mwanafunzi
  parentReceived?: string; // Je, umepokea matokeo? (Ndiyo/Hapana/Maoni)
  parentComment?: string; // Maoni ya mzazi/mlezi
  parentName?: string; // Jina la mzazi/mlezi
  parentPhone?: string; // Simu ya mzazi
  parentEmail?: string; // Barua pepe ya mzazi
  parentSignature?: string; // Data URL ya saini ya mzazi
}

export interface ExamLifecycleRecord {
  school_id?: string;
  status: ExamLifecycleStatus;
  deadlineAt?: string;
  updatedAt: string;
  updatedBy?: string;
  updatedByName?: string;
  role?: UserRole;
}

export interface GlobalSystemSettings {
  maxMark: 50 | 100;
  gradeSystem: GradeScaleMode;
  thresholds50: GradeThresholds;
  thresholds100: GradeThresholds;
  enabledExamTypes: ExamType[];
  allowHeadTeacherSms?: boolean;
  allowExamWeighting?: boolean;
  allowHeadTeacherAnnouncements?: boolean;
  updatedAt: string;
  updatedBy?: string;
}

export type AnnouncementAudience = 'parents' | 'teachers' | 'all';
export type AnnouncementPriority = 'normal' | 'important' | 'breaking';

export interface AnnouncementRecord {
  id: string;
  title: string;
  body: string;
  audience: AnnouncementAudience;
  priority: AnnouncementPriority;
  /** null means global (all schools); otherwise scoped to a specific schoolId */
  schoolId: string | null;
  schoolName?: string;
  imageUrl?: string;
  active: boolean;
  autoGenerated?: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  createdByName: string;
  createdByRole: UserRole;
}

export interface UIState {
  p: PageId;
  c: SchoolClass;
  e: ExamType;
  k: string; // Kipindi (mf. Machi, Wiki ya 2)
  s: number; // Selected student ID or index
  all: boolean; // Print all reports vs single student
}

export interface SchoolState {
  version: number;
  school_id?: string;
  set: SchoolSettings;
  subj: SubjectItem[];
  stu: Student[];
  /** Keyed by `${mwaka}|${examType}|${kipindi}|${className}` -> studentId -> subjectId -> score */
  marks: Record<string, Record<number, Record<string, number>>>;
  /** Keyed by `${mwaka}|${examType}|${kipindi}|${className}` -> studentId -> remarks */
  remarks: Record<string, Record<number, ReportRemark>>;
  /** Keyed by `${mwaka}|${examType}|${kipindi}|${className}` -> exam lifecycle record */
  examStatuses?: Record<string, ExamLifecycleRecord>;
  ui: UIState;
  nid: number;
  lastSaved?: string;
}

export interface ComputedStudentResult {
  s: Student;
  /** Map from subject.id -> score */
  sc: Record<string, number | undefined>;
  /** Total marks across taken subjects */
  t: number;
  /** Number of subjects taken */
  n: number;
  /** Average score */
  a: number | null;
  /** Overall grade */
  g: GradeLetter | '';
  /** Overall rank in class (1-based) */
  p: number | '';
  /** Per-subject rank keyed by subject.id */
  sp: Record<string, number | ''>;
  /** Whether the student passed under current exam/class criteria */
  passed: boolean;
}

export interface SubjectAnalytics {
  subject: SubjectItem;
  count: number;
  avg: number | null;
  grade: GradeLetter | '';
  highest: number | null;
  lowest: number | null;
  counts: Record<GradeLetter, number>;
  passCount: number;
  passRate: number | null;
}

export interface GenderStats {
  total: number;
  counts: Record<GradeLetter, number>;
  passCount: number;
  passRate: number;
  avg: number | null;
}

export interface ClassOverviewItem {
  className: SchoolClass;
  enrolled: number;
  graded: number;
  avg: number | null;
  passRate: number | null;
  passCount: number;
}

export interface SidebarCustomLink {
  id: string;
  label: string;
  url: string;
  openAsHtml?: boolean;
  isHtmlPage?: boolean;
}

export interface SystemSupportContacts {
  phone?: string;
  whatsapp?: string;
  email?: string;
  note?: string;
}

export interface NextSmsStatus {
  configured: boolean;
  senderId: string;
  allowHeadTeacherSms?: boolean;
  canSend?: boolean;
}

export interface SmsSendPayloadItem {
  studentId: number;
  to: string;
  text: string;
}

export interface SmsSendItemResult {
  studentId: number;
  to: string;
  status: 'sent' | 'failed';
  messageId?: string;
  detail?: string;
}

export interface SmsSendResponse {
  ok: boolean;
  sentCount: number;
  failedCount: number;
  senderId: string;
  gatewayError?: string;
  results: SmsSendItemResult[];
}

