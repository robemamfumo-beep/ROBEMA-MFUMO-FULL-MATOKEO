import {
  CLASSES,
  ClassOverviewItem,
  ComputedStudentResult,
  EXAM_TYPES,
  ExamLifecycleRecord,
  ExamLifecycleStatus,
  ExamType,
  Gender,
  GenderStats,
  GradeLetter,
  GradeScaleMode,
  GradeThresholds,
  SchoolClass,
  SchoolSettings,
  SchoolState,
  Student,
  SubjectAnalytics,
  SubjectItem,
} from '../types/school';

export const GRADE_COMMENTS: Record<GradeLetter, string> = {
  A: 'Bora',
  B: 'Vizuri Sana',
  C: 'Vizuri',
  D: 'Inaridhisha',
  E: 'Hairidhishi',
  F: 'Dhaifu Sana',
};

export const GRADE_COMMENTS_EN: Record<GradeLetter, string> = {
  A: 'Excellent',
  B: 'Very Good',
  C: 'Good',
  D: 'Satisfactory',
  E: 'Unsatisfactory',
  F: 'Very Poor',
};

export const GRADE_LONG_COMMENTS: Record<GradeLetter, string> = {
  A: 'Ufaulu wa juu sana. Endelea na bidii hii bora.',
  B: 'Ufaulu mzuri sana. Ongeza juhudi ndogo kufikia daraja la A.',
  C: 'Ufaulu mzuri. Kaza buti katika masomo yenye changamoto.',
  D: 'Ufaulu wa wastani. Anahitaji mazoezi na ufuatiliaji wa karibu.',
  E: 'Ufaulu hafifu. Ushirikiano wa mwalimu na mzazi unahitajika haraka.',
  F: 'Ufaulu chini ya kiwango. Usaidizi wa karibu wa mwalimu na mzazi unahitajika mara moja.',
};

export const GRADE_LONG_COMMENTS_EN: Record<GradeLetter, string> = {
  A: 'Outstanding performance. Keep up this excellent effort.',
  B: 'Very good performance. A little more effort will reach Grade A.',
  C: 'Good performance. Put extra focus on challenging subjects.',
  D: 'Average performance. Needs regular practice and close follow-up.',
  E: 'Low performance. Close teacher-parent cooperation is urgently needed.',
  F: 'Below standard performance. Immediate support from teacher and parent is required.',
};

export const DEFAULT_REPORT_COMMENT_TEMPLATES: Record<GradeLetter, string> = {
  A: 'HONGERA SANA ONGEZA BIDII',
  B: 'VIZURI SANA ONGEZA JUHUDI ZA KUSOMA',
  C: 'UMEJITAHIDI JITAHIDI KUJISOMEA',
  D: 'UMEFAULU WASTANI JITAHIDI ZAIDI',
  E: 'NAFASI YAKO SIO NZURI SOMA ZAIDI',
  F: 'NAFASI YAKO SIO NZURI SOMA ZAIDI',
};

export const DEFAULT_REPORT_COMMENT_TEMPLATES_EN: Record<GradeLetter, string> = {
  A: 'EXCELLENT WORK, KEEP IT UP',
  B: 'VERY GOOD, PUT MORE EFFORT INTO READING',
  C: 'GOOD EFFORT, CONTINUE REVISING HARD',
  D: 'SATISFACTORY PASS, WORK HARDER',
  E: 'LOW PERFORMANCE, STUDY HARDER',
  F: 'VERY LOW PERFORMANCE, STUDY HARDER',
};

const SUBJECT_TRANSLATIONS_TO_EN: Record<string, { name: string; shortName: string }> = {
  KISWAHILI: { name: 'KISWAHILI', shortName: 'KISW' },
  ENGLISH: { name: 'ENGLISH', shortName: 'ENG' },
  HISABATI: { name: 'MATHEMATICS', shortName: 'MATH' },
  'SAYANSI NA TEKNOLOJIA': { name: 'SCIENCE AND TECHNOLOGY', shortName: 'SCIT' },
  SAYANSI: { name: 'SCIENCE', shortName: 'SCI' },
  'MAARIFA YA JAMII': { name: 'SOCIAL STUDIES', shortName: 'SST' },
  'URAIA NA MAADILI': { name: 'CIVIC AND MORAL EDUCATION', shortName: 'CME' },
  'STADI ZA KAZI': { name: 'VOCATIONAL SKILLS', shortName: 'VS' },
  'HISTORIA YA TANZANIA NA MAADILI': { name: 'HISTORY OF TANZANIA AND ETHICS', shortName: 'HTE' },
  'JIOGRAFIA NA MAZINGIRA': { name: 'GEOGRAPHY AND ENVIRONMENT', shortName: 'GE' },
  'SANAA NA MICHEZO': { name: 'ARTS AND SPORTS', shortName: 'AS' },
  'AFYA NA MAZINGIRA': { name: 'HEALTH AND ENVIRONMENT', shortName: 'HE' },
  KUSOMA: { name: 'READING', shortName: 'READ' },
  KUANDIKA: { name: 'WRITING', shortName: 'WRIT' },
  KUHESABU: { name: 'ARITHMETIC', shortName: 'ARIT' },
  'KUMUDU STADI ZA KISANII, UBUNIFU NA MICHEZO': {
    name: 'ARTISTIC, CREATIVE AND SPORTS SKILLS',
    shortName: 'ACSS',
  },
  'KUTHAMINI UTAMADUNI WA JAMII YAKE, ELIMU YA IMANI NA TUNU ZA TAIFA': {
    name: 'CULTURE, FAITH AND NATIONAL VALUES',
    shortName: 'CFNV',
  },
  'KUMUDU STADI ZA AWALI ZA LUGHA YA MAWASILIANO': {
    name: 'EARLY COMMUNICATION AND LANGUAGE SKILLS',
    shortName: 'ECLS',
  },
  KUHUSIANA: { name: 'RELATING WITH OTHERS', shortName: 'REL' },
  'KUTUNZA AFYA NA MAZINGIRA': { name: 'CARING FOR HEALTH AND ENVIRONMENT', shortName: 'CHE' },
  DINI: { name: 'RELIGIOUS EDUCATION', shortName: 'RE' },
  'ELIMU YA DINI': { name: 'RELIGIOUS EDUCATION', shortName: 'RE' },
  'DINI YA KIISLAMU': { name: 'ISLAMIC KNOWLEDGE', shortName: 'IRE' },
  'ELIMU YA DINI YA KIISLAMU': { name: 'ISLAMIC KNOWLEDGE', shortName: 'IRE' },
  'DINI YA KIKRISTO': { name: 'CHRISTIAN RELIGIOUS EDUCATION', shortName: 'CRE' },
  'ELIMU YA DINI YA KIKRISTO': { name: 'CHRISTIAN RELIGIOUS EDUCATION', shortName: 'CRE' },
  TEHAMA: { name: 'ICT', shortName: 'ICT' },
  'HAIBA NA MICHEZO': { name: 'PERSONALITY AND SPORTS', shortName: 'PS' },
  HISTORIA: { name: 'HISTORY', shortName: 'HIST' },
  JIOGRAFIA: { name: 'GEOGRAPHY', shortName: 'GEO' },
  URAIA: { name: 'CIVICS', shortName: 'CIV' },
  'LUGHA YA KIINGEREZA': { name: 'ENGLISH', shortName: 'ENG' },
  KIINGEREZA: { name: 'ENGLISH', shortName: 'ENG' },
};

const SUBJECT_TRANSLATIONS_TO_SW: Record<string, { name: string; shortName: string }> = {
  MATHEMATICS: { name: 'HISABATI', shortName: 'HIS' },
  MATHS: { name: 'HISABATI', shortName: 'HIS' },
  MATH: { name: 'HISABATI', shortName: 'HIS' },
  'SCIENCE AND TECHNOLOGY': { name: 'SAYANSI NA TEKNOLOJIA', shortName: 'SAYT' },
  SCIENCE: { name: 'SAYANSI', shortName: 'SAY' },
  'SOCIAL STUDIES': { name: 'MAARIFA YA JAMII', shortName: 'MJ' },
  'CIVIC AND MORAL EDUCATION': { name: 'URAIA NA MAADILI', shortName: 'UM' },
  'VOCATIONAL SKILLS': { name: 'STADI ZA KAZI', shortName: 'SK' },
  'HISTORY OF TANZANIA AND ETHICS': { name: 'HISTORIA YA TANZANIA NA MAADILI', shortName: 'HTM' },
  'GEOGRAPHY AND ENVIRONMENT': { name: 'JIOGRAFIA NA MAZINGIRA', shortName: 'JM' },
  'ARTS AND SPORTS': { name: 'SANAA NA MICHEZO', shortName: 'SM' },
  'HEALTH AND ENVIRONMENT': { name: 'AFYA NA MAZINGIRA', shortName: 'AM' },
  READING: { name: 'KUSOMA', shortName: 'KUS' },
  WRITING: { name: 'KUANDIKA', shortName: 'KUA' },
  ARITHMETIC: { name: 'KUHESABU', shortName: 'KUH' },
  'ARTISTIC, CREATIVE AND SPORTS SKILLS': {
    name: 'KUMUDU STADI ZA KISANII, UBUNIFU NA MICHEZO',
    shortName: 'KSUM',
  },
  'CULTURE, FAITH AND NATIONAL VALUES': {
    name: 'KUTHAMINI UTAMADUNI WA JAMII YAKE, ELIMU YA IMANI NA TUNU ZA TAIFA',
    shortName: 'UTAM',
  },
  'EARLY COMMUNICATION AND LANGUAGE SKILLS': {
    name: 'KUMUDU STADI ZA AWALI ZA LUGHA YA MAWASILIANO',
    shortName: 'KALM',
  },
  'RELATING WITH OTHERS': { name: 'KUHUSIANA', shortName: 'KUHU' },
  'CARING FOR HEALTH AND ENVIRONMENT': { name: 'KUTUNZA AFYA NA MAZINGIRA', shortName: 'KAFM' },
  'RELIGIOUS EDUCATION': { name: 'ELIMU YA DINI', shortName: 'DINI' },
  'ISLAMIC KNOWLEDGE': { name: 'DINI YA KIISLAMU', shortName: 'DKI' },
  'CHRISTIAN RELIGIOUS EDUCATION': { name: 'DINI YA KIKRISTO', shortName: 'DKK' },
  HISTORY: { name: 'HISTORIA', shortName: 'HIST' },
  GEOGRAPHY: { name: 'JIOGRAFIA', shortName: 'JIO' },
  CIVICS: { name: 'URAIA', shortName: 'URA' },
};

export function translateSubjectName(name: string, lang: 'sw' | 'en' = 'sw'): string {
  const clean = String(name || '').trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  const key = clean.toUpperCase();
  if (lang === 'en') {
    return SUBJECT_TRANSLATIONS_TO_EN[key]?.name || clean.toUpperCase();
  }
  return SUBJECT_TRANSLATIONS_TO_SW[key]?.name || clean.toUpperCase();
}

export function translateSubjectShortName(
  shortName: string | undefined,
  fullName: string,
  lang: 'sw' | 'en' = 'sw'
): string {
  const fullKey = String(fullName || '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (lang === 'en' && SUBJECT_TRANSLATIONS_TO_EN[fullKey]) {
    return SUBJECT_TRANSLATIONS_TO_EN[fullKey].shortName;
  }
  if (lang === 'sw' && SUBJECT_TRANSLATIONS_TO_SW[fullKey]) {
    return SUBJECT_TRANSLATIONS_TO_SW[fullKey].shortName;
  }
  const translated = translateSubjectName(fullName, lang);
  if (shortName && shortName.trim() && translated === fullKey) {
    return shortName.trim().toUpperCase();
  }
  return makeShortName(translated);
}

export function getAutomatedReportComment(
  grade: GradeLetter | '',
  templates?: Partial<Record<GradeLetter, string>> | null,
  lang: 'sw' | 'en' = 'sw'
): string {
  if (!grade) return '';
  const custom = templates?.[grade];
  const swDefault = DEFAULT_REPORT_COMMENT_TEMPLATES[grade] || '';
  if (lang === 'en') {
    if (
      typeof custom === 'string' &&
      custom.trim() &&
      custom.trim().toUpperCase() !== swDefault.toUpperCase()
    ) {
      return custom.trim();
    }
    return DEFAULT_REPORT_COMMENT_TEMPLATES_EN[grade] || '';
  }
  if (typeof custom === 'string' && custom.trim()) {
    return custom.trim();
  }
  return swDefault;
}

export const DEFAULT_GENERAL_PROGRESS_SW: Record<GradeLetter, string> = {
  A: 'NI MAZURI SANA, ENDELEA NA JUHUDI HIZO HIZO.',
  B: 'NI MAZURI, ONGEZA JUHUDI UFIKIE DARAJA A.',
  C: 'NI YA WASTANI MZURI, ENDELEA KUJISOMEA ZAIDI.',
  D: 'YANARIDHISHA, ONGEZA BIDII NA MAZOEZI.',
  E: 'NI DHAIFU, ONGEZA JUHUDI NA UFUATILIAJI.',
  F: 'NI DHAIFU SANA, UFUATILIAJI WA HARAKA UNAHITAJIKA.',
};

export const DEFAULT_GENERAL_PROGRESS_EN: Record<GradeLetter, string> = {
  A: 'EXCELLENT PROGRESS, KEEP UP THE GREAT EFFORT.',
  B: 'VERY GOOD, PUT IN MORE EFFORT FOR GRADE A.',
  C: 'GOOD PROGRESS, CONTINUE STUDYING HARDER.',
  D: 'SATISFACTORY, EXTRA REVISION IS NEEDED.',
  E: 'WEAK, MORE EFFORT AND FOLLOW-UP NEEDED.',
  F: 'VERY WEAK, URGENT FOLLOW-UP IS REQUIRED.',
};

export interface SubjectProgressContext {
  scores?: Record<string, number | undefined>;
  subjects?: SubjectItem[];
  thresholds?: GradeThresholds;
  gradeSystem?: GradeScaleMode;
}

export function getAutomatedGeneralProgress(
  grade: GradeLetter | '',
  lang: 'sw' | 'en' = 'sw',
  context?: SubjectProgressContext
): string {
  if (!grade) return '';

  const baseMap = lang === 'sw' ? DEFAULT_GENERAL_PROGRESS_SW : DEFAULT_GENERAL_PROGRESS_EN;
  const scores = context?.scores;
  const subjects = context?.subjects;
  const thresholds = context?.thresholds;
  const gradeSystem = context?.gradeSystem || 'A-E';

  if (scores && subjects && thresholds && subjects.length > 0) {
    const weakSubjects = subjects
      .map((sub) => {
        const val = scores[sub.id];
        if (typeof val !== 'number' || Number.isNaN(val)) return null;
        const g = getGrade(val, thresholds, gradeSystem);
        return { name: translateSubjectName(sub.name, lang), val, g };
      })
      .filter(
        (item): item is { name: string; val: number; g: GradeLetter } =>
          item !== null && (item.g === 'D' || item.g === 'E' || item.g === 'F')
      )
      .sort((a, b) => a.val - b.val);

    if (weakSubjects.length > 0 && grade !== 'E' && grade !== 'F') {
      const first = weakSubjects[0].name;
      const prefix =
        lang === 'sw'
          ? grade === 'A' || grade === 'B'
            ? 'NI MAZURI, ONGEZA JUHUDI KWENYE '
            : grade === 'C'
              ? 'NI YA WASTANI, ONGEZA BIDII KWENYE '
              : 'YANARIDHISHA, FANYA MAZOEZI KWENYE '
          : grade === 'A' || grade === 'B'
            ? 'VERY GOOD, FOCUS MORE ON '
            : grade === 'C'
              ? 'GOOD PROGRESS, WORK HARDER ON '
              : 'SATISFACTORY, PRACTICE MORE ON ';
      const candidate = `${prefix}${first}.`;
      if (candidate.length <= 68) {
        return candidate;
      }
      // Trim gracefully if a subject name is unusually long
      const maxNameLen = Math.max(8, 67 - prefix.length);
      return `${prefix}${first.slice(0, maxNameLen).trim()}.`;
    }
  }

  return baseMap[grade] || '';
}

export const DEFAULT_THRESHOLDS_50: GradeThresholds = {
  A: 41,
  B: 31,
  C: 21,
  D: 11,
  E: 5,
};

export const DEFAULT_THRESHOLDS_100: GradeThresholds = {
  A: 81,
  B: 61,
  C: 41,
  D: 21,
  E: 11,
};

export function getActiveGrades(gradeSystem: GradeScaleMode = 'A-E'): GradeLetter[] {
  return gradeSystem === 'A-F' ? ['A', 'B', 'C', 'D', 'E', 'F'] : ['A', 'B', 'C', 'D', 'E'];
}

export function createEmptyGradeCounts(): Record<GradeLetter, number> {
  return { A: 0, B: 0, C: 0, D: 0, E: 0, F: 0 };
}

export const STANDARD_PRIMARY_SUBJECTS: { name: string; shortName: string }[] = [
  { name: 'KISWAHILI', shortName: 'KISW' },
  { name: 'ENGLISH', shortName: 'ENG' },
  { name: 'HISABATI', shortName: 'HIS' },
  { name: 'SAYANSI NA TEKNOLOJIA', shortName: 'SAYT' },
  { name: 'MAARIFA YA JAMII', shortName: 'MJ' },
  { name: 'URAIA NA MAADILI', shortName: 'UM' },
  { name: 'STADI ZA KAZI', shortName: 'SK' },
];

export const AWALI_SUBJECTS: { name: string; shortName: string }[] = [
  { name: 'KUMUDU STADI ZA KISANII, UBUNIFU NA MICHEZO', shortName: 'KSUM' },
  {
    name: 'KUTHAMINI UTAMADUNI WA JAMII YAKE, ELIMU YA IMANI NA TUNU ZA TAIFA',
    shortName: 'UTAM',
  },
  { name: 'KUMUDU STADI ZA AWALI ZA LUGHA YA MAWASILIANO', shortName: 'KALM' },
  { name: 'KUHUSIANA', shortName: 'KUHU' },
  { name: 'KUTUNZA AFYA NA MAZINGIRA', shortName: 'KAFM' },
];

export const CLASS_I_II_SUBJECTS: { name: string; shortName: string }[] = [
  { name: 'KUSOMA', shortName: 'KUS' },
  { name: 'KUANDIKA', shortName: 'KUA' },
  { name: 'KUHESABU', shortName: 'KUH' },
  { name: 'ENGLISH', shortName: 'ENG' },
  { name: 'SANAA NA MICHEZO', shortName: 'SM' },
  { name: 'AFYA NA MAZINGIRA', shortName: 'AM' },
];

export const CLASS_III_VI_SUBJECTS: { name: string; shortName: string }[] = [
  { name: 'KISWAHILI', shortName: 'KISW' },
  { name: 'ENGLISH', shortName: 'ENG' },
  { name: 'HISABATI', shortName: 'HIS' },
  { name: 'HISTORIA YA TANZANIA NA MAADILI', shortName: 'HTM' },
  { name: 'JIOGRAFIA NA MAZINGIRA', shortName: 'JM' },
  { name: 'SAYANSI', shortName: 'SAY' },
  { name: 'SANAA NA MICHEZO', shortName: 'SM' },
];

export const CLASS_VII_SUBJECTS = STANDARD_PRIMARY_SUBJECTS;

export function buildOfficialCurriculumSubjects(): SubjectItem[] {
  return [
    {
      id: 'sub_curr_awali_1',
      name: 'KUMUDU STADI ZA KISANII, UBUNIFU NA MICHEZO',
      shortName: 'KSUM',
      classes: ['Awali'],
    },
    {
      id: 'sub_curr_awali_2',
      name: 'KUTHAMINI UTAMADUNI WA JAMII YAKE, ELIMU YA IMANI NA TUNU ZA TAIFA',
      shortName: 'UTAM',
      classes: ['Awali'],
    },
    {
      id: 'sub_curr_awali_3',
      name: 'KUMUDU STADI ZA AWALI ZA LUGHA YA MAWASILIANO',
      shortName: 'KALM',
      classes: ['Awali'],
    },
    {
      id: 'sub_curr_awali_4',
      name: 'KUHUSIANA',
      shortName: 'KUHU',
      classes: ['Awali'],
    },
    {
      id: 'sub_curr_awali_5',
      name: 'KUTUNZA AFYA NA MAZINGIRA',
      shortName: 'KAFM',
      classes: ['Awali'],
    },
    { id: 'sub_curr_kusoma', name: 'KUSOMA', shortName: 'KUS', classes: ['I', 'II'] },
    { id: 'sub_curr_kuandika', name: 'KUANDIKA', shortName: 'KUA', classes: ['I', 'II'] },
    { id: 'sub_curr_kuhesabu', name: 'KUHESABU', shortName: 'KUH', classes: ['I', 'II'] },
    {
      id: 'sub_curr_kiswahili',
      name: 'KISWAHILI',
      shortName: 'KISW',
      classes: ['III', 'IV', 'V', 'VI', 'VII'],
    },
    {
      id: 'sub_curr_english',
      name: 'ENGLISH',
      shortName: 'ENG',
      classes: ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'],
    },
    {
      id: 'sub_curr_hisabati',
      name: 'HISABATI',
      shortName: 'HIS',
      classes: ['III', 'IV', 'V', 'VI', 'VII'],
    },
    {
      id: 'sub_curr_historia',
      name: 'HISTORIA YA TANZANIA NA MAADILI',
      shortName: 'HTM',
      classes: ['III', 'IV', 'V', 'VI'],
    },
    {
      id: 'sub_curr_jiografia',
      name: 'JIOGRAFIA NA MAZINGIRA',
      shortName: 'JM',
      classes: ['III', 'IV', 'V', 'VI'],
    },
    {
      id: 'sub_curr_sayansi',
      name: 'SAYANSI',
      shortName: 'SAY',
      classes: ['III', 'IV', 'V', 'VI'],
    },
    {
      id: 'sub_curr_sayansi_tek',
      name: 'SAYANSI NA TEKNOLOJIA',
      shortName: 'SAYT',
      classes: ['VII'],
    },
    {
      id: 'sub_curr_maarifa',
      name: 'MAARIFA YA JAMII',
      shortName: 'MJ',
      classes: ['VII'],
    },
    {
      id: 'sub_curr_uraia',
      name: 'URAIA NA MAADILI',
      shortName: 'UM',
      classes: ['VII'],
    },
    {
      id: 'sub_curr_stadi',
      name: 'STADI ZA KAZI',
      shortName: 'SK',
      classes: ['VII'],
    },
    {
      id: 'sub_curr_sanaa',
      name: 'SANAA NA MICHEZO',
      shortName: 'SM',
      classes: ['I', 'II', 'III', 'IV', 'V', 'VI'],
    },
    {
      id: 'sub_curr_afya',
      name: 'AFYA NA MAZINGIRA',
      shortName: 'AM',
      classes: ['I', 'II'],
    },
  ];
}

export function makeShortName(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0 && !['na', 'ya', 'wa', 'za'].includes(w.toLowerCase()));
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  return words
    .map((w) => w[0])
    .join('')
    .slice(0, 4)
    .toUpperCase();
}

export function normalizeSubjectItem(raw: Partial<SubjectItem> | string, idx = 0): SubjectItem {
  if (typeof raw === 'string') {
    const cleanName = raw.trim().toUpperCase() || `SOMO ${idx + 1}`;
    return {
      id: `sub_${idx + 1}`,
      name: cleanName,
      shortName: makeShortName(cleanName),
    };
  }
  const cleanName = String(raw.name || '').trim().toUpperCase() || `SOMO ${idx + 1}`;
  const cleanShort = String(raw.shortName || '').trim().toUpperCase() || makeShortName(cleanName);
  return {
    ...raw,
    id: raw.id || `sub_${idx + 1}`,
    name: cleanName,
    shortName: cleanShort,
    classes: Array.isArray(raw.classes) ? raw.classes : undefined,
  };
}

export function normalizeSubjectList(list: SubjectItem[]): SubjectItem[] {
  return list.map((item, idx) => normalizeSubjectItem(item, idx));
}

export function createDefaultSettings(): SchoolSettings {
  return {
    hal: '',
    mkoa: '',
    kata: '',
    shule: '',
    regNo: '',
    mkuu: '',
    tareheKufungua: '',
    tareheKufunga: '',
    tareheYaRipoti: '',
    reopeningNote: '',
    schoolLogo: undefined,
    systemLogo: undefined,
    headSignature: undefined,
    schoolStamp: undefined,
    teacherNames: {},
    teacherSignatures: {},
    teacherCommentTemplates: { ...DEFAULT_REPORT_COMMENT_TEMPLATES },
    headCommentTemplates: { ...DEFAULT_REPORT_COMMENT_TEMPLATES },
    mwaka: new Date().getFullYear(),
    maxMark: 50,
    gradeSystem: 'A-E',
    thresholds: { ...DEFAULT_THRESHOLDS_50 },
    dM: ['IV'],
  };
}

export function getSchoolLogo(
  settings?: Pick<SchoolSettings, 'schoolLogo' | 'systemLogo'> | null
): string | undefined {
  return settings?.schoolLogo || settings?.systemLogo || undefined;
}

export interface OutOfRangeMarkInfo {
  examKey: string;
  studentId: number;
  subjectId: string;
  value: number;
}

export function findOutOfRangeMark(
  marks: Record<string, Record<number, Record<string, number>>> | undefined,
  maxMark: number
): OutOfRangeMarkInfo | null {
  if (!marks || typeof marks !== 'object') return null;
  for (const [examKey, examMap] of Object.entries(marks)) {
    if (!examMap || typeof examMap !== 'object') continue;
    for (const [stuIdStr, subjMap] of Object.entries(examMap)) {
      if (!subjMap || typeof subjMap !== 'object') continue;
      for (const [subjId, val] of Object.entries(subjMap)) {
        if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > maxMark) {
          return {
            examKey,
            studentId: Number(stuIdStr),
            subjectId: subjId,
            value: typeof val === 'number' ? val : Number(val),
          };
        }
      }
    }
  }
  return null;
}

export function createDefaultState(): SchoolState {
  return {
    version: 2,
    set: createDefaultSettings(),
    subj: [],
    stu: [],
    marks: {},
    remarks: {},
    examStatuses: {},
    ui: {
      p: 'dash',
      c: 'VII',
      e: 'mwezi',
      k: '',
      s: 0,
      all: false,
    },
    nid: 1,
  };
}

export function makeExamKey(
  mwaka: number,
  exam: ExamType,
  kipindi: string,
  className: SchoolClass
): string {
  return [mwaka, exam, kipindi.trim(), className].join('|');
}

export interface ResolvedExamLifecycle {
  baseStatus: ExamLifecycleStatus;
  effectiveStatus: ExamLifecycleStatus;
  isLockedOrPublished: boolean;
  isDeadlineExpired: boolean;
  deadlineAt?: string;
}

export function resolveExamLifecycleState(
  record?: ExamLifecycleRecord | null,
  nowMs: number = Date.now()
): ResolvedExamLifecycle {
  const baseStatus: ExamLifecycleStatus =
    record?.status === 'Locked' || record?.status === 'Published' ? record.status : 'Draft';
  const rawDeadline = typeof record?.deadlineAt === 'string' ? record.deadlineAt.trim() : '';
  const parsedDeadline = rawDeadline ? Date.parse(rawDeadline) : Number.NaN;
  const deadlineAt = Number.isFinite(parsedDeadline)
    ? new Date(parsedDeadline).toISOString()
    : undefined;
  const isDeadlineExpired =
    baseStatus === 'Draft' && Boolean(deadlineAt) && nowMs >= parsedDeadline;
  const effectiveStatus: ExamLifecycleStatus =
    baseStatus === 'Published'
      ? 'Published'
      : baseStatus === 'Locked' || isDeadlineExpired
        ? 'Locked'
        : 'Draft';
  return {
    baseStatus,
    effectiveStatus,
    isLockedOrPublished: effectiveStatus !== 'Draft',
    isDeadlineExpired,
    deadlineAt,
  };
}

export function getGrade(
  score: number | null | undefined,
  thresholds: GradeThresholds = DEFAULT_THRESHOLDS_50,
  gradeSystem: GradeScaleMode = 'A-E'
): GradeLetter | '' {
  if (score == null || Number.isNaN(score)) return '';
  if (score >= thresholds.A) return 'A';
  if (score >= thresholds.B) return 'B';
  if (score >= thresholds.C) return 'C';
  if (score >= thresholds.D) return 'D';
  if (gradeSystem === 'A-F') {
    const minE = typeof thresholds.E === 'number' ? thresholds.E : Math.max(1, Math.floor(thresholds.D / 2));
    return score >= minE ? 'E' : 'F';
  }
  return 'E';
}

export function getPassingGrades(
  exam: ExamType,
  className: SchoolClass,
  dM: SchoolClass[]
): GradeLetter[] {
  if (exam === 'mwezi' && dM.includes(className)) {
    return ['A', 'B', 'C', 'D'];
  }
  return ['A', 'B', 'C'];
}

export function getActiveSubjectsForClass(
  subjects: SubjectItem[],
  className: SchoolClass
): SubjectItem[] {
  return subjects.filter((s) => !s.classes || s.classes.length === 0 || s.classes.includes(className));
}

function rankValues(items: { id: number; v: number }[]): Record<number, number> {
  const map: Record<number, number> = {};
  for (const item of items) {
    let higher = 0;
    for (const other of items) {
      if (other.v > item.v) higher++;
    }
    map[item.id] = 1 + higher;
  }
  return map;
}

export function computeClassResults(
  state: SchoolState,
  className: SchoolClass = state.ui.c,
  exam: ExamType = state.ui.e,
  kipindi: string = state.ui.k
): ComputedStudentResult[] {
  const key = makeExamKey(state.set.mwaka, exam, kipindi, className);
  const examMarks = state.marks[key] || {};
  const activeSubjects = getActiveSubjectsForClass(state.subj, className);
  const classStudents = state.stu.filter((s) => s.c === className);
  const passGrades = getPassingGrades(exam, className, state.set.dM);

  const rows: ComputedStudentResult[] = classStudents.map((s) => {
    const raw = examMarks[s.id] || {};
    const sc: Record<string, number | undefined> = {};
    let total = 0;
    let count = 0;

    for (const subj of activeSubjects) {
      const val = raw[subj.id];
      if (typeof val === 'number' && !Number.isNaN(val)) {
        sc[subj.id] = val;
        total += val;
        count++;
      }
    }

    const avg = count > 0 ? total / count : null;
    const grade = avg != null ? getGrade(avg, state.set.thresholds, state.set.gradeSystem || 'A-E') : '';
    const passed = grade !== '' && passGrades.includes(grade);

    return {
      s,
      sc,
      t: Math.round(total * 10) / 10,
      n: count,
      a: avg,
      g: grade,
      p: '',
      sp: {},
      passed,
    };
  });

  // Per-subject ranks
  for (const subj of activeSubjects) {
    const subjectScores = rows
      .filter((r) => r.sc[subj.id] != null)
      .map((r) => ({ id: r.s.id, v: r.sc[subj.id]! }));
    const rankMap = rankValues(subjectScores);
    for (const r of rows) {
      r.sp[subj.id] = r.sc[subj.id] != null ? rankMap[r.s.id] : '';
    }
  }

  // Overall average ranks
  const overallScores = rows.filter((r) => r.n > 0 && r.a != null).map((r) => ({ id: r.s.id, v: r.a! }));
  const overallRankMap = rankValues(overallScores);
  for (const r of rows) {
    r.p = r.n > 0 ? overallRankMap[r.s.id] : '';
  }

  return rows.sort((a, b) => {
    const aHas = a.n > 0 ? 0 : 1;
    const bHas = b.n > 0 ? 0 : 1;
    if (aHas !== bHas) return aHas - bHas;
    const aPos = typeof a.p === 'number' ? a.p : 999999;
    const bPos = typeof b.p === 'number' ? b.p : 999999;
    if (aPos !== bPos) return aPos - bPos;
    return a.s.n.localeCompare(b.s.n, 'sw');
  });
}

export function computeGenderStats(
  gradedRows: ComputedStudentResult[],
  gender?: Gender
): GenderStats {
  const subset = gender ? gradedRows.filter((r) => r.s.x === gender) : gradedRows;
  const counts: Record<GradeLetter, number> = createEmptyGradeCounts();
  let passCount = 0;
  let sumAvg = 0;

  for (const r of subset) {
    if (r.g) counts[r.g]++;
    if (r.passed) passCount++;
    if (r.a != null) sumAvg += r.a;
  }

  return {
    total: subset.length,
    counts,
    passCount,
    passRate: subset.length > 0 ? (passCount / subset.length) * 100 : 0,
    avg: subset.length > 0 ? sumAvg / subset.length : null,
  };
}

export function computeSubjectAnalytics(
  state: SchoolState,
  gradedRows: ComputedStudentResult[],
  className: SchoolClass = state.ui.c,
  exam: ExamType = state.ui.e,
  passGradesOverride?: GradeLetter[]
): SubjectAnalytics[] {
  const activeSubjects = getActiveSubjectsForClass(state.subj, className);
  const passGrades = passGradesOverride ?? getPassingGrades(exam, className, state.set.dM);
  const gradeSystem = state.set.gradeSystem || 'A-E';

  return activeSubjects.map((subject) => {
    const scores = gradedRows
      .map((r) => r.sc[subject.id])
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));

    const counts: Record<GradeLetter, number> = createEmptyGradeCounts();
    let passCount = 0;
    let sum = 0;
    let highest: number | null = null;
    let lowest: number | null = null;

    for (const v of scores) {
      sum += v;
      if (highest === null || v > highest) highest = v;
      if (lowest === null || v < lowest) lowest = v;
      const g = getGrade(v, state.set.thresholds, gradeSystem);
      if (g) {
        counts[g]++;
        if (passGrades.includes(g)) passCount++;
      }
    }

    const avg = scores.length > 0 ? sum / scores.length : null;
    const grade = avg != null ? getGrade(avg, state.set.thresholds, gradeSystem) : '';
    const passRate = scores.length > 0 ? (passCount / scores.length) * 100 : null;

    return {
      subject,
      count: scores.length,
      avg,
      grade,
      highest,
      lowest,
      counts,
      passCount,
      passRate,
    };
  });
}

export function computeSchoolOverview(state: SchoolState): ClassOverviewItem[] {
  return CLASSES.map((className) => {
    const enrolled = state.stu.filter((s) => s.c === className).length;
    const results = computeClassResults(state, className, state.ui.e, state.ui.k).filter((r) => r.n > 0);
    const graded = results.length;
    const passCount = results.filter((r) => r.passed).length;
    const avg = graded > 0 ? results.reduce((acc, r) => acc + (r.a ?? 0), 0) / graded : null;
    const passRate = graded > 0 ? (passCount / graded) * 100 : null;

    return {
      className,
      enrolled,
      graded,
      avg,
      passRate,
      passCount,
    };
  });
}

export function listAvailableExamKeysForClass(
  state: SchoolState,
  className: SchoolClass
): { key: string; label: string; exam: ExamType; kipindi: string; mwaka: number }[] {
  const items: { key: string; label: string; exam: ExamType; kipindi: string; mwaka: number }[] = [];
  for (const key of Object.keys(state.marks)) {
    const parts = key.split('|');
    if (parts.length !== 4) continue;
    const [mwakaStr, examStr, kipindi, cls] = parts;
    if (cls !== className) continue;
    const studentMap = state.marks[key];
    const hasAnyMark = Object.values(studentMap).some((subjMap) => Object.keys(subjMap).length > 0);
    if (!hasAnyMark) continue;
    const exam = examStr as ExamType;
    const examLabel = EXAM_TYPES[exam] || examStr;
    items.push({
      key,
      mwaka: Number(mwakaStr) || state.set.mwaka,
      exam,
      kipindi,
      label: `${examLabel}${kipindi ? ` (${kipindi})` : ''} · ${mwakaStr}`,
    });
  }
  return items;
}

/**
 * Migrate either legacy `mm` JSON schema (from single-file HTML version) or v2 schema.
 */
export function normalizeImportedState(raw: unknown): SchoolState {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Faili la nakala ya akiba si sahihi.');
  }

  const obj = raw as Record<string, unknown>;

  // Check if v2
  if (obj.version === 2 && Array.isArray(obj.subj) && Array.isArray(obj.stu)) {
    const def = createDefaultState();
    const rawSet = (obj.set || {}) as Partial<SchoolSettings>;
    const normalizedSubj = (obj.subj as unknown[]).map((item, idx) =>
      normalizeSubjectItem(item as Partial<SubjectItem> | string, idx)
    );
    return {
      ...def,
      ...(obj as Partial<SchoolState>),
      version: 2,
      set: {
        ...def.set,
        ...rawSet,
        schoolLogo: rawSet.schoolLogo ?? rawSet.systemLogo,
        teacherCommentTemplates: {
          ...DEFAULT_REPORT_COMMENT_TEMPLATES,
          ...(rawSet.teacherCommentTemplates || {}),
        },
        headCommentTemplates: {
          ...DEFAULT_REPORT_COMMENT_TEMPLATES,
          ...(rawSet.headCommentTemplates || {}),
        },
        thresholds: { ...def.set.thresholds, ...(rawSet.thresholds || {}) },
      },
      subj: normalizedSubj,
      marks: (obj.marks as SchoolState['marks']) || {},
      remarks: (obj.remarks as SchoolState['remarks']) || {},
      examStatuses: (obj.examStatuses as SchoolState['examStatuses']) || {},
      ui: { ...def.ui, ...((obj.ui as Partial<SchoolState['ui']>) || {}), p: 'dash' },
    };
  }

  // Legacy HTML format migration:
  // { set: { hal, shule, mwaka, dM }, subj: string[], stu: {id, n, x, c}[], marks: { [key]: { [stuId]: { [subjIndex]: val } } }, ui, nid }
  const def = createDefaultState();
  const legacySubj = Array.isArray(obj.subj) ? (obj.subj as unknown[]) : [];
  const subjList: SubjectItem[] = legacySubj.map((item, idx) =>
    normalizeSubjectItem(item as Partial<SubjectItem> | string, idx)
  );

  const legacyMarks = (obj.marks || {}) as Record<string, Record<string, Record<string, number>>>;
  const convertedMarks: SchoolState['marks'] = {};

  for (const [examKey, studentScores] of Object.entries(legacyMarks)) {
    convertedMarks[examKey] = {};
    if (!studentScores || typeof studentScores !== 'object') continue;
    for (const [stuIdStr, subjScores] of Object.entries(studentScores)) {
      const stuId = Number(stuIdStr);
      if (Number.isNaN(stuId) || !subjScores || typeof subjScores !== 'object') continue;
      convertedMarks[examKey][stuId] = {};
      for (const [subjKey, score] of Object.entries(subjScores)) {
        const idx = Number(subjKey);
        const mappedId = !Number.isNaN(idx) && subjList[idx] ? subjList[idx].id : subjKey;
        if (typeof score === 'number' && !Number.isNaN(score)) {
          convertedMarks[examKey][stuId][mappedId] = score;
        }
      }
    }
  }

  const rawSet = (obj.set || {}) as Partial<SchoolSettings>;
  const rawStu = Array.isArray(obj.stu) ? (obj.stu as Student[]) : [];
  const maxNid = rawStu.reduce((m, s) => Math.max(m, s.id || 0), 0) + 1;

  return {
    ...def,
    version: 2,
    set: {
      ...def.set,
      hal: rawSet.hal || '',
      shule: rawSet.shule || '',
      mwaka: Number(rawSet.mwaka) || def.set.mwaka,
      dM: Array.isArray(rawSet.dM) ? (rawSet.dM as SchoolClass[]) : ['IV'],
    },
    subj: subjList,
    stu: rawStu.map((s) => ({
      id: s.id,
      regNo: s.regNo || `PS-${String(s.id).padStart(3, '0')}`,
      n: s.n,
      x: s.x === 'K' ? 'K' : 'M',
      c: CLASSES.includes(s.c) ? s.c : 'VII',
      phone: s.phone,
    })),
    marks: convertedMarks,
    remarks: {},
    nid: typeof obj.nid === 'number' ? Math.max(obj.nid, maxNid) : maxNid,
    ui: { ...def.ui, p: 'dash' },
  };
}
