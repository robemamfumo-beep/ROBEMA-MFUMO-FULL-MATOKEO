import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LifeBuoy,
  Link2,
  Lock,
  Mail,
  Megaphone,
  MessageCircle,
  MessageSquareText,
  Moon,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  AuthUser,
  CLASSES,
  EXAM_TYPES,
  ExamType,
  GlobalSystemSettings,
  GradeLetter,
  GradeScaleMode,
  GradeThresholds,
  SchoolClass,
  SchoolSettings,
  SchoolStaffUser,
  SchoolState,
  SchoolSummary,
  SidebarCustomLink,
  SubjectItem,
  SystemSupportContacts,
  UserRole,
} from '../types/school';
import {
  isAiStudioLinkUrl,
  isStandaloneHtmlPageUrl,
  normalizeSidebarLinkUrl,
  resolveSidebarLinkHref,
} from '../utils/cloudVault';
import {
  DEFAULT_REPORT_COMMENT_TEMPLATES,
  DEFAULT_THRESHOLDS_100,
  DEFAULT_THRESHOLDS_50,
  getSchoolLogo,
  normalizeImportedState,
} from '../utils/grading';
import { CalendarDateInput } from '../components/CalendarDateInput';
import { ConfirmModal } from '../components/ConfirmModal';
import { WebsiteSettingsPanel } from '../components/WebsiteSettingsPanel';
import { LogoUploader } from '../components/LogoUploader';
import { PWAInstallShareCard } from '../components/PWAInstallShare';
import { SchoolBanner } from '../components/SchoolBanner';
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
  canonicalizePhoneDigits,
  formatTelHref,
  formatWhatsAppHref,
  hasAnySupportContact,
  isValidAdminUsername,
  isValidCapitalStartPassword,
  isValidEmail,
  isValidPhoneNumber,
  makeCapitalStartPassword,
  CouncilKind,
  inferCouncilType,
  normalizeEmailInput,
  normalizePhoneInput,
  stripCouncilPrefix,
  withUppercaseTarget,
} from '../utils/text';
import { markUserDeletedInVault } from '../utils/vault';
import { formatSchoolFilterLabel } from '../utils/wardAnalytics';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { AppearanceTheme } from '../App';
import { AuditLogPanel } from '../components/AuditLogPanel';

type SettingsAccent =
  | 'appearance'
  | 'logo'
  | 'support'
  | 'websiteSettings'
  | 'schoolLogo'
  | 'pwa'
  | 'staff'
  | 'smsPermission'
  | 'weightingPermission'
  | 'announcementsPermission'
  | 'globalSettings'
  | 'school'
  | 'reportSettings'
  | 'scale'
  | 'backup'
  | 'auditLog'
  | 'security';

const ACCORDION_THEMES: Record<
  SettingsAccent,
  {
    border: string;
    innerBg: string;
    glow: string;
    iconFrame: string;
    iconInner: string;
    chevronBtn: string;
  }
> = {
  appearance: {
    border: 'bg-gradient-to-r from-[#34D399] via-[#10B981] to-[#2DD4BF]',
    innerBg:
      'bg-gradient-to-r from-emerald-50/90 via-white to-teal-50/75 dark:from-[#083129] dark:via-[#07231E] dark:to-[#061A16]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(16,185,129,0.28)] dark:shadow-[0_12px_32px_-12px_rgba(16,185,129,0.52)]',
    iconFrame: 'bg-gradient-to-br from-[#34D399] to-[#2DD4BF]',
    iconInner: 'bg-emerald-50 dark:bg-[#06241E]',
    chevronBtn:
      'bg-emerald-100/90 border-emerald-300/70 text-[#026C52] dark:bg-[#0D3B32] dark:border-emerald-400/25 dark:text-[#2DD4BF]',
  },
  logo: {
    border: 'bg-gradient-to-r from-[#A855F7] via-[#6366F1] to-[#22D3EE]',
    innerBg:
      'bg-gradient-to-r from-purple-50/85 via-white to-cyan-50/75 dark:from-[#1E1338] dark:via-[#111931] dark:to-[#06242C]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(139,92,246,0.26)] dark:shadow-[0_12px_32px_-12px_rgba(139,92,246,0.48)]',
    iconFrame: 'bg-gradient-to-br from-[#A855F7] to-[#22D3EE]',
    iconInner: 'bg-purple-50 dark:bg-[#141732]',
    chevronBtn:
      'bg-sky-100/90 border-sky-300/70 text-sky-700 dark:bg-[#102A42] dark:border-sky-400/25 dark:text-[#38BDF8]',
  },
  support: {
    border: 'bg-gradient-to-r from-[#2DD4BF] via-[#06B6D4] to-[#3B82F6]',
    innerBg:
      'bg-gradient-to-r from-teal-50/85 via-white to-sky-50/75 dark:from-[#062926] dark:via-[#081F2C] dark:to-[#071A30]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(6,182,212,0.26)] dark:shadow-[0_12px_32px_-12px_rgba(6,182,212,0.48)]',
    iconFrame: 'bg-gradient-to-br from-[#2DD4BF] to-[#3B82F6]',
    iconInner: 'bg-teal-50 dark:bg-[#062226]',
    chevronBtn:
      'bg-cyan-100/90 border-cyan-300/70 text-cyan-700 dark:bg-[#0B2D36] dark:border-cyan-400/25 dark:text-[#22D3EE]',
  },
  websiteSettings: {
    border: 'bg-gradient-to-r from-[#F59E0B] via-[#10B981] to-[#0EA5E9]',
    innerBg:
      'bg-gradient-to-r from-amber-50/85 via-white to-teal-50/75 dark:from-[#241D0B] dark:via-[#08222C] dark:to-[#062922]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(245,158,11,0.28)] dark:shadow-[0_12px_32px_-12px_rgba(245,158,11,0.45)]',
    iconFrame: 'bg-gradient-to-br from-[#F59E0B] to-[#10B981]',
    iconInner: 'bg-amber-50 dark:bg-[#1E1A0B]',
    chevronBtn:
      'bg-amber-100/90 border-amber-300/70 text-amber-800 dark:bg-[#2A220E] dark:border-amber-400/25 dark:text-[#FBBF24]',
  },
  schoolLogo: {
    border: 'bg-gradient-to-r from-[#10B981] via-[#0EA5E9] to-[#F59E0B]',
    innerBg:
      'bg-gradient-to-r from-emerald-50/85 via-white to-amber-50/75 dark:from-[#062922] dark:via-[#08222C] dark:to-[#241D0B]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(16,185,129,0.26)] dark:shadow-[0_12px_32px_-12px_rgba(16,185,129,0.46)]',
    iconFrame: 'bg-gradient-to-br from-[#10B981] to-[#F59E0B]',
    iconInner: 'bg-emerald-50 dark:bg-[#07241D]',
    chevronBtn:
      'bg-emerald-100/90 border-emerald-300/70 text-[#026C52] dark:bg-[#0B352A] dark:border-emerald-400/25 dark:text-[#34D399]',
  },
  pwa: {
    border: 'bg-gradient-to-r from-[#10B981] via-[#65A30D] to-[#F59E0B]',
    innerBg:
      'bg-gradient-to-r from-emerald-50/80 via-white to-amber-50/80 dark:from-[#062920] dark:via-[#152316] dark:to-[#291E09]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(245,158,11,0.24)] dark:shadow-[0_12px_32px_-12px_rgba(245,158,11,0.44)]',
    iconFrame: 'bg-gradient-to-br from-[#10B981] to-[#F59E0B]',
    iconInner: 'bg-emerald-50 dark:bg-[#0E2216]',
    chevronBtn:
      'bg-amber-100/90 border-amber-300/70 text-amber-700 dark:bg-[#352910] dark:border-amber-400/25 dark:text-[#FBBF24]',
  },
  staff: {
    border: 'bg-gradient-to-r from-[#A855F7] via-[#6366F1] to-[#10B981]',
    innerBg:
      'bg-gradient-to-r from-purple-50/80 via-white to-emerald-50/75 dark:from-[#1B1335] dark:via-[#0F1B2C] dark:to-[#06241D]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(139,92,246,0.25)] dark:shadow-[0_12px_32px_-12px_rgba(139,92,246,0.46)]',
    iconFrame: 'bg-gradient-to-br from-[#A855F7] to-[#10B981]',
    iconInner: 'bg-purple-50 dark:bg-[#141730]',
    chevronBtn:
      'bg-purple-100/90 border-purple-300/70 text-purple-700 dark:bg-[#23193D] dark:border-purple-400/25 dark:text-[#C084FC]',
  },
  smsPermission: {
    border: 'bg-gradient-to-r from-[#F59E0B] via-[#10B981] to-[#0D9488]',
    innerBg:
      'bg-gradient-to-r from-amber-50/85 via-white to-emerald-50/80 dark:from-[#261B08] dark:via-[#0B221D] dark:to-[#06241C]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(245,158,11,0.28)] dark:shadow-[0_12px_32px_-12px_rgba(16,185,129,0.48)]',
    iconFrame: 'bg-gradient-to-br from-[#F59E0B] to-[#10B981]',
    iconInner: 'bg-amber-50 dark:bg-[#192014]',
    chevronBtn:
      'bg-amber-100/90 border-amber-300/70 text-amber-800 dark:bg-[#2F240D] dark:border-amber-400/25 dark:text-[#FBBF24]',
  },
  weightingPermission: {
    border: 'bg-gradient-to-r from-[#3B82F6] via-[#0EA5E9] to-[#10B981]',
    innerBg:
      'bg-gradient-to-r from-blue-50/85 via-white to-teal-50/80 dark:from-[#0A1F38] dark:via-[#08222A] dark:to-[#06241C]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(59,130,246,0.28)] dark:shadow-[0_12px_32px_-12px_rgba(14,165,233,0.45)]',
    iconFrame: 'bg-gradient-to-br from-[#3B82F6] to-[#10B981]',
    iconInner: 'bg-blue-50 dark:bg-[#0D1E2E]',
    chevronBtn:
      'bg-blue-100/90 border-blue-300/70 text-blue-800 dark:bg-[#0F2740] dark:border-blue-400/25 dark:text-[#60A5FA]',
  },
  announcementsPermission: {
    border: 'bg-gradient-to-r from-[#F43F5E] via-[#F59E0B] to-[#3B82F6]',
    innerBg:
      'bg-gradient-to-r from-rose-50/85 via-white to-sky-50/80 dark:from-[#2A1019] dark:via-[#141A2B] dark:to-[#0A1F38]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(244,63,94,0.28)] dark:shadow-[0_12px_32px_-12px_rgba(244,63,94,0.45)]',
    iconFrame: 'bg-gradient-to-br from-[#F43F5E] to-[#3B82F6]',
    iconInner: 'bg-rose-50 dark:bg-[#231019]',
    chevronBtn:
      'bg-rose-100/90 border-rose-300/70 text-rose-800 dark:bg-[#31131D] dark:border-rose-400/25 dark:text-[#FB7185]',
  },
  globalSettings: {
    border: 'bg-gradient-to-r from-[#06B6D4] via-[#3B82F6] to-[#10B981]',
    innerBg:
      'bg-gradient-to-r from-cyan-50/85 via-white to-emerald-50/75 dark:from-[#072630] dark:via-[#091F2E] dark:to-[#06241C]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(6,182,212,0.26)] dark:shadow-[0_12px_32px_-12px_rgba(6,182,212,0.48)]',
    iconFrame: 'bg-gradient-to-br from-[#06B6D4] to-[#10B981]',
    iconInner: 'bg-cyan-50 dark:bg-[#072129]',
    chevronBtn:
      'bg-cyan-100/90 border-cyan-300/70 text-cyan-700 dark:bg-[#0B2D36] dark:border-cyan-400/25 dark:text-[#22D3EE]',
  },
  school: {
    border: 'bg-gradient-to-r from-[#3B82F6] via-[#0EA5E9] to-[#10B981]',
    innerBg:
      'bg-gradient-to-r from-blue-50/85 via-white to-emerald-50/75 dark:from-[#091E3C] dark:via-[#07222F] dark:to-[#06261E]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(59,130,246,0.26)] dark:shadow-[0_12px_32px_-12px_rgba(59,130,246,0.46)]',
    iconFrame: 'bg-gradient-to-br from-[#3B82F6] to-[#10B981]',
    iconInner: 'bg-blue-50 dark:bg-[#081F35]',
    chevronBtn:
      'bg-emerald-100/90 border-emerald-300/70 text-emerald-700 dark:bg-[#0B352A] dark:border-emerald-400/25 dark:text-[#34D399]',
  },
  reportSettings: {
    border: 'bg-gradient-to-r from-[#0EA5E9] via-[#10B981] to-[#14B8A6]',
    innerBg:
      'bg-gradient-to-r from-sky-50/85 via-white to-emerald-50/80 dark:from-[#072133] dark:via-[#072426] dark:to-[#06241C]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(16,185,129,0.28)] dark:shadow-[0_12px_32px_-12px_rgba(14,165,233,0.46)]',
    iconFrame: 'bg-gradient-to-br from-[#0EA5E9] to-[#10B981]',
    iconInner: 'bg-sky-50 dark:bg-[#06212C]',
    chevronBtn:
      'bg-sky-100/90 border-sky-300/70 text-sky-700 dark:bg-[#0B2D38] dark:border-sky-400/25 dark:text-[#38BDF8]',
  },
  scale: {
    border: 'bg-gradient-to-r from-[#F59E0B] via-[#5EA67B] to-[#2DD4BF]',
    innerBg:
      'bg-gradient-to-r from-amber-50/85 via-white to-teal-50/75 dark:from-[#2B1D09] dark:via-[#14241C] dark:to-[#072824]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(245,158,11,0.24)] dark:shadow-[0_12px_32px_-12px_rgba(245,158,11,0.44)]',
    iconFrame: 'bg-gradient-to-br from-[#F59E0B] to-[#2DD4BF]',
    iconInner: 'bg-amber-50 dark:bg-[#1E1E12]',
    chevronBtn:
      'bg-teal-100/90 border-teal-300/70 text-teal-700 dark:bg-[#0C2F34] dark:border-teal-400/25 dark:text-[#2DD4BF]',
  },
  backup: {
    border: 'bg-gradient-to-r from-[#10B981] via-[#3B82F6] to-[#A855F7]',
    innerBg:
      'bg-gradient-to-r from-emerald-50/80 via-white to-purple-50/80 dark:from-[#062821] dark:via-[#0C1D30] dark:to-[#1E1436]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(168,85,247,0.25)] dark:shadow-[0_12px_32px_-12px_rgba(168,85,247,0.46)]',
    iconFrame: 'bg-gradient-to-br from-[#10B981] to-[#A855F7]',
    iconInner: 'bg-emerald-50 dark:bg-[#0A2029]',
    chevronBtn:
      'bg-purple-100/90 border-purple-300/70 text-purple-700 dark:bg-[#25193D] dark:border-purple-400/25 dark:text-[#C084FC]',
  },
  auditLog: {
    border: 'bg-gradient-to-r from-[#0D9488] via-[#10B981] to-[#3B82F6]',
    innerBg:
      'bg-gradient-to-r from-teal-50/85 via-white to-sky-50/80 dark:from-[#062426] dark:via-[#071F23] dark:to-[#0A1D2E]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(13,148,136,0.25)] dark:shadow-[0_12px_32px_-12px_rgba(13,148,136,0.44)]',
    iconFrame: 'bg-gradient-to-br from-[#0D9488] to-[#3B82F6]',
    iconInner: 'bg-teal-50 dark:bg-[#082226]',
    chevronBtn:
      'bg-teal-100/90 border-teal-300/70 text-teal-800 dark:bg-[#0C2F34] dark:border-teal-400/25 dark:text-[#2DD4BF]',
  },
  security: {
    border: 'bg-gradient-to-r from-[#F59E0B] via-[#D97706] to-[#EA580C]',
    innerBg:
      'bg-gradient-to-r from-amber-50/85 via-white to-orange-50/80 dark:from-[#2A1D09] dark:via-[#21150C] dark:to-[#24130D]',
    glow:
      'shadow-[0_6px_22px_-12px_rgba(234,88,12,0.25)] dark:shadow-[0_12px_32px_-12px_rgba(234,88,12,0.46)]',
    iconFrame: 'bg-gradient-to-br from-[#F59E0B] to-[#EA580C]',
    iconInner: 'bg-amber-50 dark:bg-[#24190C]',
    chevronBtn:
      'bg-orange-100/90 border-orange-300/70 text-orange-700 dark:bg-[#361E14] dark:border-orange-400/25 dark:text-[#FB923C]',
  },
};

const SettingsSectionGlyph: React.FC<{ accent: SettingsAccent }> = ({ accent }) => {
  switch (accent) {
    case 'appearance':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconApp" x1="2" y1="3" x2="22" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#2DD4BF" />
            </linearGradient>
          </defs>
          <rect x="2.5" y="4" width="14" height="10.5" rx="2" stroke="url(#robemaIconApp)" strokeWidth="1.8" />
          <path d="M7.5 17.5h4M9.5 14.5v3" stroke="url(#robemaIconApp)" strokeWidth="1.8" strokeLinecap="round" />
          <path
            d="M17.2 10.5c2.9 0 4.8 2 4.8 4.4 0 1.4-.9 2.3-2.1 2.3-.7 0-1.2.4-1.2 1 0 .8-.7 1.4-1.7 1.4-2.5 0-4.4-2-4.4-4.6 0-2.6 2-4.5 4.6-4.5Z"
            fill="url(#robemaIconApp)"
            opacity="0.92"
          />
          <circle cx="16.2" cy="13.4" r="0.8" fill="#06241E" />
          <circle cx="18.6" cy="13.8" r="0.8" fill="#06241E" />
          <circle cx="15.8" cy="15.9" r="0.8" fill="#06241E" />
        </svg>
      );
    case 'logo':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconLogo" x1="3" y1="2" x2="21" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#C084FC" />
              <stop offset="55%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#22D3EE" />
            </linearGradient>
          </defs>
          <path
            d="M12 2.8 19.2 5.7v5.7c0 4.6-3.1 8.5-7.2 9.8-4.1-1.3-7.2-5.2-7.2-9.8V5.7L12 2.8Z"
            stroke="url(#robemaIconLogo)"
            strokeWidth="1.85"
            fill="url(#robemaIconLogo)"
            fillOpacity="0.16"
          />
          <path
            d="m8.2 14.2 2.5-2.6 1.8 1.5 3.6-4.1"
            stroke="#FB923C"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M13.8 8.8h2.4v2.4" stroke="#38BDF8" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'support':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconSupport" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#2DD4BF" />
              <stop offset="100%" stopColor="#38BDF8" />
            </linearGradient>
          </defs>
          <path
            d="M4.5 13v-1.2a7.5 7.5 0 0 1 15 0V13"
            stroke="url(#robemaIconSupport)"
            strokeWidth="1.85"
            strokeLinecap="round"
          />
          <rect x="3.2" y="12.2" width="3.4" height="5.2" rx="1.4" fill="url(#robemaIconSupport)" />
          <rect x="17.4" y="12.2" width="3.4" height="5.2" rx="1.4" fill="url(#robemaIconSupport)" />
          <path
            d="M19.1 17.4v.8a2.4 2.4 0 0 1-2.4 2.4h-3.1"
            stroke="#38BDF8"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
          <circle cx="12" cy="20.6" r="1.2" fill="#34D399" />
        </svg>
      );
    case 'websiteSettings':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <circle cx="12" cy="12" r="8.5" stroke="#F59E0B" strokeWidth="1.8" />
          <ellipse cx="12" cy="12" rx="3.8" ry="8.5" stroke="#10B981" strokeWidth="1.6" />
          <path d="M4 12h16M5.5 8h13M5.5 16h13" stroke="#38BDF8" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'schoolLogo':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconSchoolLogo" x1="2" y1="3" x2="22" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#FBBF24" />
            </linearGradient>
          </defs>
          <path
            d="M12 4 3 8.5 12 13l9-4.5L12 4Z"
            stroke="url(#robemaIconSchoolLogo)"
            strokeWidth="1.8"
            strokeLinejoin="round"
            fill="url(#robemaIconSchoolLogo)"
            fillOpacity="0.16"
          />
          <path
            d="M6 10.5v5.2c0 1.8 2.7 3.3 6 3.3s6-1.5 6-3.3v-5.2"
            stroke="#34D399"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path d="M20 9.5v5" stroke="#FBBF24" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'pwa':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconPwa" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="100%" stopColor="#FBBF24" />
            </linearGradient>
          </defs>
          <rect x="4.5" y="3.5" width="9.5" height="17" rx="2" stroke="#34D399" strokeWidth="1.8" />
          <path d="M8.5 17.5h1.5" stroke="#34D399" strokeWidth="1.8" strokeLinecap="round" />
          <path
            d="M12 10.5c1.5-2.4 4-3.3 6.8-3.2m0 0-2-2m2 2-2 2"
            stroke="#FBBF24"
            strokeWidth="1.85"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="19" cy="14.2" r="1.4" fill="#FBBF24" />
          <circle cx="19" cy="18.6" r="1.4" fill="#FBBF24" />
          <circle cx="15" cy="16.4" r="1.4" fill="url(#robemaIconPwa)" />
          <path d="m16.2 15.7 1.6-.9m-1.6 2.3 1.6.9" stroke="#FBBF24" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'staff':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconStaff" x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#C084FC" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
          </defs>
          <circle cx="9.2" cy="8.5" r="3" stroke="url(#robemaIconStaff)" strokeWidth="1.85" />
          <path
            d="M3.8 18.8c.5-2.9 2.7-4.6 5.4-4.6 2.7 0 4.9 1.7 5.4 4.6"
            stroke="url(#robemaIconStaff)"
            strokeWidth="1.85"
            strokeLinecap="round"
          />
          <circle cx="16.6" cy="9.6" r="2.2" stroke="#34D399" strokeWidth="1.75" />
          <path d="M16.2 14.5c2 .3 3.6 1.7 4 4.1" stroke="#34D399" strokeWidth="1.75" strokeLinecap="round" />
        </svg>
      );
    case 'weightingPermission':
      return <Scale className="h-5.5 w-5.5 text-sky-600 dark:text-sky-300" />;
    case 'announcementsPermission':
      return <Megaphone className="h-5.5 w-5.5 text-rose-600 dark:text-rose-300" />;
    case 'smsPermission':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconSmsPerm" x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
          </defs>
          <path
            d="M4.5 6.5a2.5 2.5 0 0 1 2.5-2.5h10a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.2V16H7a2.5 2.5 0 0 1-2.5-2.5v-7Z"
            fill="url(#robemaIconSmsPerm)"
            fillOpacity="0.18"
            stroke="url(#robemaIconSmsPerm)"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M8.5 9.5h7M8.5 12.2h4.5" stroke="url(#robemaIconSmsPerm)" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'globalSettings':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconGlobal" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#22D3EE" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
          </defs>
          <circle cx="12" cy="12" r="8.5" stroke="url(#robemaIconGlobal)" strokeWidth="1.8" />
          <ellipse cx="12" cy="12" rx="3.8" ry="8.5" stroke="url(#robemaIconGlobal)" strokeWidth="1.6" />
          <path d="M3.8 12h16.4M5.2 8.2h13.6M5.2 15.8h13.6" stroke="url(#robemaIconGlobal)" strokeWidth="1.5" />
        </svg>
      );
    case 'school':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconSchool" x1="2" y1="3" x2="22" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#60A5FA" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
          </defs>
          <path
            d="M12 4.2 16.8 8v11.5H7.2V8L12 4.2Z"
            fill="url(#robemaIconSchool)"
            fillOpacity="0.22"
            stroke="url(#robemaIconSchool)"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M3.5 11.2 7.2 9.5v10H3.5v-8.3Zm17 0-3.7-1.7v10h3.7v-8.3Z"
            fill="url(#robemaIconSchool)"
            fillOpacity="0.16"
            stroke="url(#robemaIconSchool)"
            strokeWidth="1.65"
            strokeLinejoin="round"
          />
          <path d="M10.4 19.5v-3.7a1.6 1.6 0 0 1 3.2 0v3.7" stroke="url(#robemaIconSchool)" strokeWidth="1.75" />
          <circle cx="12" cy="9.6" r="1.2" fill="url(#robemaIconSchool)" />
        </svg>
      );
    case 'scale':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconScale" x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#2DD4BF" />
            </linearGradient>
          </defs>
          <path d="M7.5 4.2a3.6 3.6 0 1 0 3.6 3.6H7.5V4.2Z" fill="#FBBF24" />
          <path d="M9 3.6A3.6 3.6 0 0 1 12.6 7.2H9V3.6Z" fill="#F59E0B" opacity="0.65" />
          <rect x="4.5" y="15" width="3.2" height="5" rx="0.8" fill="#FBBF24" />
          <rect x="9.6" y="12.5" width="3.2" height="7.5" rx="0.8" fill="url(#robemaIconScale)" />
          <rect x="14.7" y="9.8" width="3.2" height="10.2" rx="0.8" fill="#2DD4BF" />
          <path
            d="m4.5 13 6-3.2 3.2 1.2L19.5 6m0 0h-3m3 0v3"
            stroke="url(#robemaIconScale)"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'backup':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconBackup" x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#34D399" />
              <stop offset="55%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#C084FC" />
            </linearGradient>
          </defs>
          <ellipse cx="9.2" cy="7.2" rx="4.8" ry="2.1" fill="#34D399" fillOpacity="0.88" />
          <path
            d="M4.4 7.2v3.6c0 1.2 2.1 2.1 4.8 2.1.7 0 1.3-.1 1.9-.2M4.4 10.8v3.6c0 1.1 2.1 2 4.7 2.1"
            stroke="#2DD4BF"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <path
            d="M13 18.8h5.7a2.5 2.5 0 0 0 .3-5 3.4 3.4 0 0 0-6.5-.9 2.6 2.6 0 0 0 .5 5.9Z"
            fill="url(#robemaIconBackup)"
          />
        </svg>
      );
    case 'reportSettings':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconReport" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#38BDF8" />
              <stop offset="100%" stopColor="#34D399" />
            </linearGradient>
          </defs>
          <rect x="4" y="3" width="16" height="18" rx="2.2" stroke="url(#robemaIconReport)" strokeWidth="1.8" />
          <path d="M8 8h8M8 12h8M8 16h5" stroke="url(#robemaIconReport)" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'auditLog':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconAudit" x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#14B8A6" />
              <stop offset="100%" stopColor="#3B82F6" />
            </linearGradient>
          </defs>
          <path d="M12 3 5 6v5.5c0 4.3 3 8.1 7 9.5 4-1.4 7-5.2 7-9.5V6l-7-3Z" stroke="url(#robemaIconAudit)" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M9 12.2l2 2 4-4.2" stroke="url(#robemaIconAudit)" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'security':
      return (
        <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
          <defs>
            <linearGradient id="robemaIconSec" x1="3" y1="4" x2="21" y2="20" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#FB7185" />
            </linearGradient>
          </defs>
          <circle cx="8" cy="11.5" r="3.2" stroke="#FBBF24" strokeWidth="1.9" />
          <path d="m10.3 13.7 4.2 4.2m-1.7-1.7 1.7-1.6" stroke="#FBBF24" strokeWidth="1.9" strokeLinecap="round" />
          <rect x="14.5" y="13.2" width="6.2" height="5.4" rx="1.3" fill="url(#robemaIconSec)" />
          <path d="M16 13.2v-1.7a1.6 1.6 0 0 1 3.2 0v1.7" stroke="#FB923C" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
  }
};

interface SettingsGradientAccordionProps {
  accent: SettingsAccent;
  title: string;
  expanded: boolean;
  onToggle: () => void;
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}

const SettingsGradientAccordion: React.FC<SettingsGradientAccordionProps> = ({
  accent,
  title,
  expanded,
  onToggle,
  rightSlot,
  children,
}) => {
  const palette = ACCORDION_THEMES[accent];
  return (
    <section className={`rounded-2xl p-[1.5px] transition-all duration-200 ${palette.border} ${palette.glow}`}>
      <div className={`rounded-[calc(1rem-1.5px)] overflow-hidden ${palette.innerBg}`}>
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-4 sm:py-[18px]">
          <button
            type="button"
            onClick={onToggle}
            aria-expanded={expanded}
            className="flex-1 min-w-0 flex items-center gap-3.5 sm:gap-4 text-left cursor-pointer group focus:outline-none"
          >
            <span
              className={`h-11 w-11 sm:h-12 sm:w-12 rounded-xl p-[1.5px] shrink-0 shadow-sm ${palette.iconFrame}`}
            >
              <span
                className={`h-full w-full rounded-[10.5px] flex items-center justify-center ${palette.iconInner}`}
              >
                <SettingsSectionGlyph accent={accent} />
              </span>
            </span>
            <span className="text-[17px] sm:text-[20px] font-bold tracking-tight text-[#0F2942] dark:text-white leading-snug group-hover:opacity-90 transition-opacity">
              {title}
            </span>
          </button>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {rightSlot}
            <button
              type="button"
              onClick={onToggle}
              aria-expanded={expanded}
              aria-label={title}
              className={`h-9 w-9 rounded-full border flex items-center justify-center transition-all duration-200 cursor-pointer hover:brightness-110 ${palette.chevronBtn}`}
            >
              <ChevronDown
                className={`h-4.5 w-4.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
              />
            </button>
          </div>
        </div>

        {expanded && (
          <div className="robema-dark-inputs border-t border-slate-200/75 dark:border-white/10 px-4 sm:px-6 pb-6 pt-5">
            {children}
          </div>
        )}
      </div>
    </section>
  );
};

interface SettingsPageProps {
  lang: Lang;
  theme: AppearanceTheme;
  onChangeTheme: (theme: AppearanceTheme) => void;
  uiScale?: number;
  onChangeUiScale?: (next: number) => void;
  sidebarLinks?: SidebarCustomLink[];
  onChangeSidebarLinks?: (next: SidebarCustomLink[]) => void;
  sidebarLinksEnabled?: boolean;
  onToggleSidebarLinksEnabled?: (enabled: boolean) => Promise<void>;
  state: SchoolState;
  user: AuthUser;
  authToken: string;
  activeSchoolId: string | null;
  schools?: SchoolSummary[];
  globalSettings?: GlobalSystemSettings;
  onSaveGlobalSettings?: (payload: {
    maxMark: 50 | 100;
    gradeSystem: GradeScaleMode;
    thresholds50: GradeThresholds;
    thresholds100: GradeThresholds;
    enabledExamTypes: ExamType[];
    allowHeadTeacherSms?: boolean;
    allowExamWeighting?: boolean;
    allowHeadTeacherAnnouncements?: boolean;
    applyToAllSchools: boolean;
  }) => Promise<void>;
  onToggleHeadTeacherSms?: (allow: boolean) => Promise<void>;
  onToggleHeadTeacherWeighting?: (allow: boolean) => Promise<void>;
  onToggleHeadTeacherAnnouncements?: (allow: boolean) => Promise<void>;
  onSelectSchoolWorkspace?: (schoolId: string) => void;
  onRefreshSchools?: () => Promise<void> | void;
  onNavigateSchools?: () => void;
  globalLogo?: string;
  onUpdateGlobalLogo: (logo: string | undefined) => Promise<void>;
  systemName?: string;
  onUpdateSystemName?: (name: string) => Promise<void>;
  supportContacts?: SystemSupportContacts;
  onUpdateSupportContacts?: (next: SystemSupportContacts) => Promise<void>;
  onAuthUpdated: (
    token: string,
    username: string,
    updatedPassword?: string,
    updatedPhone?: string
  ) => void;
  onUpdateSettings: (next: SchoolSettings) => void;
  onImportState: (next: SchoolState) => void;
  onResetAll: () => void;
  onVaultChanged?: () => void;
  onUserDeleted?: (userId: string) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  lang,
  theme,
  onChangeTheme,
  uiScale = 100,
  onChangeUiScale,
  sidebarLinks = [],
  onChangeSidebarLinks,
  sidebarLinksEnabled = true,
  onToggleSidebarLinksEnabled,
  state,
  user,
  authToken,
  activeSchoolId,
  schools = [],
  globalSettings,
  onSaveGlobalSettings,
  onToggleHeadTeacherSms,
  onToggleHeadTeacherWeighting,
  onToggleHeadTeacherAnnouncements,
  onSelectSchoolWorkspace,
  onRefreshSchools,
  onNavigateSchools,
  globalLogo,
  onUpdateGlobalLogo,
  systemName,
  onUpdateSystemName,
  supportContacts,
  onUpdateSupportContacts,
  onAuthUpdated,
  onUpdateSettings,
  onImportState,
  onResetAll,
  onVaultChanged,
  onUserDeleted,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(user.username);
  const [newAdminPhone, setNewAdminPhone] = useState(user.phone || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [showCurrPass, setShowCurrPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [showConfirmNewPass, setShowConfirmNewPass] = useState(false);
  const [savingCreds, setSavingCreds] = useState(false);
  useEffect(() => {
    setNewUsername(user.username);
  }, [user.username]);
  useEffect(() => {
    setNewAdminPhone(user.phone || '');
  }, [user.phone]);
  const [schoolStaff, setSchoolStaff] = useState<SchoolStaffUser[]>([]);
  const [loadingStaff, setLoadingStaff] = useState(false);

  // Head Teacher / Super Admin: Add / Manage school staff
  const [showAddStaff, setShowAddStaff] = useState(false);
  const [staffFullName, setStaffFullName] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [staffRole, setStaffRole] = useState<Exclude<UserRole, 'super_admin'>>('class_teacher');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffClasses, setStaffClasses] = useState<SchoolClass[]>(['VII']);
  const [staffSubjectAssignments, setStaffSubjectAssignments] = useState<SubjectAssignmentMap>({
    VII: [],
  });
  const [staffHomeroomClasses, setStaffHomeroomClasses] = useState<SchoolClass[]>([]);
  const [staffCanEnterMarks, setStaffCanEnterMarks] = useState(true);
  const [staffSignature, setStaffSignature] = useState<string | undefined>(undefined);
  const [staffSchoolStamp, setStaffSchoolStamp] = useState<string | undefined>(undefined);
  const [creatingStaff, setCreatingStaff] = useState(false);

  const [issuedStaffCreds, setIssuedStaffCreds] = useState<{
    roleLabel: string;
    email: string;
    password: string;
    phone?: string;
  } | null>(null);
  const [copiedStaffCreds, setCopiedStaffCreds] = useState(false);
  const [editStaffTarget, setEditStaffTarget] = useState<SchoolStaffUser | null>(null);
  const [editStaffFullName, setEditStaffFullName] = useState('');
  const [editStaffPhone, setEditStaffPhone] = useState('');
  const [editStaffRole, setEditStaffRole] = useState<Exclude<UserRole, 'super_admin'>>('class_teacher');
  const [editStaffUsername, setEditStaffUsername] = useState('');
  const [editStaffPassword, setEditStaffPassword] = useState('');
  const [editStaffClasses, setEditStaffClasses] = useState<SchoolClass[]>([]);
  const [editStaffSubjectAssignments, setEditStaffSubjectAssignments] =
    useState<SubjectAssignmentMap>({});
  const [editStaffHomeroomClasses, setEditStaffHomeroomClasses] = useState<SchoolClass[]>([]);
  const [editStaffCanEnterMarks, setEditStaffCanEnterMarks] = useState(false);
  const [editStaffActive, setEditStaffActive] = useState(true);
  const [editStaffSignature, setEditStaffSignature] = useState<string | undefined>(undefined);
  const [editStaffSchoolStamp, setEditStaffSchoolStamp] = useState<string | undefined>(undefined);
  const [editStaffStampTouched, setEditStaffStampTouched] = useState(false);
  const [savingEditStaff, setSavingEditStaff] = useState(false);
  const [deleteStaffTarget, setDeleteStaffTarget] = useState<SchoolStaffUser | null>(null);

  // Super Admin Global System Settings draft
  const [globalMaxMark, setGlobalMaxMark] = useState<50 | 100>(globalSettings?.maxMark || 50);
  const [globalGradeSystem, setGlobalGradeSystem] = useState<GradeScaleMode>(
    globalSettings?.gradeSystem || 'A-E'
  );
  const [globalThresholds50, setGlobalThresholds50] = useState<GradeThresholds>(
    globalSettings?.thresholds50 || { ...DEFAULT_THRESHOLDS_50 }
  );
  const [globalThresholds100, setGlobalThresholds100] = useState<GradeThresholds>(
    globalSettings?.thresholds100 || { ...DEFAULT_THRESHOLDS_100 }
  );
  const [globalExamTypes, setGlobalExamTypes] = useState<ExamType[]>(
    globalSettings?.enabledExamTypes || (Object.keys(EXAM_TYPES) as ExamType[])
  );
  const [applyGlobalToAll, setApplyGlobalToAll] = useState(true);
  const [savingGlobalSettings, setSavingGlobalSettings] = useState(false);
  const [savingHeadSmsToggle, setSavingHeadSmsToggle] = useState(false);
  const [savingHeadWeightingToggle, setSavingHeadWeightingToggle] = useState(false);
  const [savingHeadAnnouncementsToggle, setSavingHeadAnnouncementsToggle] = useState(false);

  useEffect(() => {
    if (!globalSettings) return;
    setGlobalMaxMark(globalSettings.maxMark);
    setGlobalGradeSystem(globalSettings.gradeSystem);
    setGlobalThresholds50(globalSettings.thresholds50);
    setGlobalThresholds100(globalSettings.thresholds100);
    setGlobalExamTypes(globalSettings.enabledExamTypes);
  }, [globalSettings]);

  // Appearance -> Custom Sidebar Links state
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [editingLinkId, setEditingLinkId] = useState<string | null>(null);
  const [linkMode, setLinkMode] = useState<'url' | 'html'>('url');
  const [linkOpenAsHtml, setLinkOpenAsHtml] = useState(true);
  const [linkHtmlContent, setLinkHtmlContent] = useState('');
  const [linkHtmlFileName, setLinkHtmlFileName] = useState('');
  const [savingHtmlPage, setSavingHtmlPage] = useState(false);
  const [togglingSidebarLinks, setTogglingSidebarLinks] = useState(false);

  const [openSections, setOpenSections] = useState<Record<SettingsAccent, boolean>>({
    appearance: false,
    logo: false,
    support: false,
    websiteSettings: false,
    schoolLogo: false,
    pwa: false,
    staff: false,
    smsPermission: false,
    weightingPermission: false,
    announcementsPermission: false,
    globalSettings: false,
    school: false,
    reportSettings: false,
    scale: false,
    backup: false,
    auditLog: false,
    security: false,
  });
  const [openReportSub, setOpenReportSub] = useState<{
    dates: boolean;
    teacherComments: boolean;
    headComments: boolean;
  }>({
    dates: false,
    teacherComments: false,
    headComments: false,
  });
  const toggleReportSub = (key: 'dates' | 'teacherComments' | 'headComments') => {
    setOpenReportSub((prev) => ({ ...prev, [key]: !prev[key] }));
  };
  const toggleSection = (key: SettingsAccent) => {
    setOpenSections((prev) => {
      const nextOpen = !prev[key];
      if (key === 'reportSettings' && !nextOpen) {
        setOpenReportSub({ dates: false, teacherComments: false, headComments: false });
      }
      return { ...prev, [key]: nextOpen };
    });
  };

  const isSuperAdmin = user.role === 'super_admin';
  const isHeadTeacher = user.role === 'head_teacher';
  const hasSchoolWorkspace = Boolean(activeSchoolId);
  const s = state.set;

  const [managedStaffSchoolId, setManagedStaffSchoolId] = useState<string>(
    () => user.schoolId || activeSchoolId || schools[0]?.id || ''
  );
  const [staffSchoolSubjects, setStaffSchoolSubjects] = useState<SubjectItem[]>(state.subj);

  useEffect(() => {
    if (isSuperAdmin && !hasSchoolWorkspace && schools.length > 0 && onSelectSchoolWorkspace) {
      onSelectSchoolWorkspace(schools[0].id);
    }
  }, [isSuperAdmin, hasSchoolWorkspace, schools, onSelectSchoolWorkspace]);

  useEffect(() => {
    if (isHeadTeacher) {
      setManagedStaffSchoolId(user.schoolId || '');
      return;
    }
    if (isSuperAdmin) {
      setManagedStaffSchoolId((prev) => {
        if (prev && schools.some((sch) => sch.id === prev)) return prev;
        if (activeSchoolId && schools.some((sch) => sch.id === activeSchoolId)) {
          return activeSchoolId;
        }
        return schools[0]?.id || '';
      });
    }
  }, [isHeadTeacher, isSuperAdmin, user.schoolId, activeSchoolId, schools]);

  const staffTargetSchoolId = isHeadTeacher ? user.schoolId || '' : managedStaffSchoolId;
  const staffTargetSchool = useMemo(
    () => schools.find((sch) => sch.id === staffTargetSchoolId) || null,
    [schools, staffTargetSchoolId]
  );
  const staffTargetSchoolName = staffTargetSchool?.name || s.shule || user.schoolName || '';

  const subjNameMap = useMemo(() => {
    const map = new Map<string, string>();
    staffSchoolSubjects.forEach((sub) => map.set(sub.id, sub.name.toUpperCase()));
    return map;
  }, [staffSchoolSubjects]);

  const resolvedSystemName = (systemName || '').trim() || 'ROBEMA MFUMO';
  const [systemNameDraft, setSystemNameDraft] = useState(resolvedSystemName);
  const [savingSystemName, setSavingSystemName] = useState(false);

  useEffect(() => {
    setSystemNameDraft(resolvedSystemName);
  }, [resolvedSystemName]);

  const [supportPhoneDraft, setSupportPhoneDraft] = useState(supportContacts?.phone || '');
  const [supportWhatsAppDraft, setSupportWhatsAppDraft] = useState(supportContacts?.whatsapp || '');
  const [supportEmailDraft, setSupportEmailDraft] = useState(supportContacts?.email || '');
  const [supportNoteDraft, setSupportNoteDraft] = useState(supportContacts?.note || '');
  const [savingSupport, setSavingSupport] = useState(false);

  useEffect(() => {
    setSupportPhoneDraft(supportContacts?.phone || '');
    setSupportWhatsAppDraft(supportContacts?.whatsapp || '');
    setSupportEmailDraft(supportContacts?.email || '');
    setSupportNoteDraft(supportContacts?.note || '');
  }, [
    supportContacts?.phone,
    supportContacts?.whatsapp,
    supportContacts?.email,
    supportContacts?.note,
  ]);

  const loadSchoolStaff = useCallback(async () => {
    if ((!isHeadTeacher && !isSuperAdmin) || !staffTargetSchoolId) {
      setSchoolStaff([]);
      return;
    }
    setLoadingStaff(true);
    try {
      const needSubjectsFetch = staffTargetSchoolId !== activeSchoolId;
      const [usersRes, stateRes] = await Promise.all([
        fetch(`/api/schools/${staffTargetSchoolId}/users`, {
          headers: { Authorization: `Bearer ${authToken}` },
        }),
        needSubjectsFetch
          ? fetch(`/api/schools/${staffTargetSchoolId}/state`, {
              headers: { Authorization: `Bearer ${authToken}` },
            })
          : Promise.resolve(null),
      ]);
      if (usersRes.ok) {
        const data = (await usersRes.json()) as { users?: SchoolStaffUser[] };
        if (Array.isArray(data.users)) {
          setSchoolStaff(data.users);
        }
      }
      if (stateRes && stateRes.ok) {
        const stateData = (await stateRes.json()) as { state?: SchoolState };
        if (stateData.state && Array.isArray(stateData.state.subj)) {
          setStaffSchoolSubjects(stateData.state.subj);
        } else {
          setStaffSchoolSubjects([]);
        }
      } else if (!needSubjectsFetch) {
        setStaffSchoolSubjects(state.subj);
      }
    } catch {
      // ignore offline error
    } finally {
      setLoadingStaff(false);
    }
  }, [isHeadTeacher, isSuperAdmin, staffTargetSchoolId, activeSchoolId, authToken, state.subj]);

  useEffect(() => {
    if (!staffTargetSchoolId || staffTargetSchoolId === activeSchoolId) {
      setStaffSchoolSubjects(state.subj);
    }
  }, [staffTargetSchoolId, activeSchoolId, state.subj]);

  useEffect(() => {
    void loadSchoolStaff();
  }, [loadSchoolStaff]);

  useEffect(() => {
    const onStaffUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent<{ schoolId?: string }>).detail;
      if (!detail?.schoolId || !staffTargetSchoolId || detail.schoolId === staffTargetSchoolId) {
        void loadSchoolStaff();
      }
    };
    window.addEventListener('robema-staff-updated', onStaffUpdated);
    return () => window.removeEventListener('robema-staff-updated', onStaffUpdated);
  }, [loadSchoolStaff, staffTargetSchoolId]);

  const [tzLocations, setTzLocations] = useState<TanzaniaLocationsMap | null>(null);
  const [loadingLocations, setLoadingLocations] = useState(false);
  const [regionSchools, setRegionSchools] = useState<RegionSchoolsMap>({});
  const [loadingSchools, setLoadingSchools] = useState(false);

  useEffect(() => {
    if (!openSections.school || tzLocations) return;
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
  }, [openSections.school, tzLocations]);

  useEffect(() => {
    if (!openSections.school) return;
    const rKey = (s.mkoa || '').trim().toUpperCase();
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
  }, [openSections.school, s.mkoa, tzLocations]);

  const cleanCouncil = stripCouncilPrefix(s.hal);

  const regionOptions = useMemo(() => {
    const base = tzLocations ? Object.keys(tzLocations) : TANZANIA_REGIONS;
    const merged = new Set<string>(base);
    for (const sc of schools) {
      const r = (sc.region || '').trim().toUpperCase();
      if (r) merged.add(r);
    }
    const currR = (s.mkoa || '').trim().toUpperCase();
    if (currR) merged.add(currR);
    return Array.from(merged).sort();
  }, [tzLocations, schools, s.mkoa]);

  const districtOptions = useMemo(() => {
    const base = getDistrictNamesFromMap(tzLocations, s.mkoa || '');
    const merged = new Set<string>(base);
    const regionUpper = (s.mkoa || '').trim().toUpperCase();
    for (const sc of schools) {
      const sRegion = (sc.region || '').trim().toUpperCase();
      if (regionUpper && sRegion && sRegion !== regionUpper) continue;
      const d = stripCouncilPrefix(sc.council || '');
      if (d) merged.add(d);
    }
    if (cleanCouncil) merged.add(cleanCouncil);
    return Array.from(merged).sort();
  }, [tzLocations, s.mkoa, schools, cleanCouncil]);

  const wardOptions = useMemo(() => {
    const regionUpper = (s.mkoa || '').trim().toUpperCase();
    const extraWards = schools
      .filter((sc) => {
        const sRegion = (sc.region || '').trim().toUpperCase();
        const sDistrict = stripCouncilPrefix(sc.council || '');
        if (regionUpper && sRegion && sRegion !== regionUpper) return false;
        if (cleanCouncil && sDistrict && sDistrict !== cleanCouncil) return false;
        return Boolean(sc.ward);
      })
      .map((sc) => sc.ward || '');
    if (s.kata && s.kata.trim()) {
      extraWards.push(s.kata.trim());
    }
    return getWardsFromMap(tzLocations, s.mkoa || '', cleanCouncil, extraWards);
  }, [tzLocations, s.mkoa, cleanCouncil, schools, s.kata]);

  const { schoolNameOptions, schoolCodeByName } = useMemo(() => {
    const codeMap: Record<string, string> = {};
    const merged = new Set<string>();

    const officialTuples = getSchoolTuplesForLocation(regionSchools, cleanCouncil);
    for (const [rawName, rawCode] of officialTuples) {
      const nm = (rawName || '').trim().toUpperCase();
      if (!nm) continue;
      merged.add(nm);
      if (rawCode && !codeMap[nm]) {
        codeMap[nm] = rawCode.trim().toUpperCase();
      }
    }

    const regionUpper = (s.mkoa || '').trim().toUpperCase();
    const wardUpper = (s.kata || '').trim().toUpperCase();
    const narrowedLocal = schools.filter((sc) => {
      const sRegion = (sc.region || '').trim().toUpperCase();
      const sDistrict = stripCouncilPrefix(sc.council || '');
      const sWard = (sc.ward || '').trim().toUpperCase();
      if (regionUpper && sRegion && sRegion !== regionUpper) return false;
      if (cleanCouncil && sDistrict && sDistrict !== cleanCouncil) return false;
      if (wardUpper && sWard && sWard !== wardUpper) return false;
      return Boolean(sc.name);
    });
    const localSource =
      officialTuples.length > 0 ? narrowedLocal : narrowedLocal.length > 0 ? narrowedLocal : schools;
    for (const sc of localSource) {
      const nm = (sc.name || '').trim().toUpperCase();
      if (!nm) continue;
      merged.add(nm);
      if (sc.regNo && !codeMap[nm]) {
        codeMap[nm] = sc.regNo.trim().toUpperCase();
      }
    }
    const currSchool = (s.shule || '').trim().toUpperCase();
    if (currSchool) {
      merged.add(currSchool);
      if (s.regNo && !codeMap[currSchool]) {
        codeMap[currSchool] = s.regNo.trim().toUpperCase();
      }
    }

    return {
      schoolNameOptions: Array.from(merged).sort(),
      schoolCodeByName: codeMap,
    };
  }, [regionSchools, cleanCouncil, s.mkoa, s.kata, s.shule, s.regNo, schools]);

  const updateField = <K extends keyof SchoolSettings>(key: K, val: SchoolSettings[K]) => {
    onUpdateSettings({ ...s, [key]: val });
  };

  const updateFields = (patch: Partial<SchoolSettings>) => {
    onUpdateSettings({ ...s, ...patch });
  };

  const handleSchoolRegionChange = (nextRegion: string) => {
    const r = nextRegion.trim().toUpperCase();
    if (r === (s.mkoa || '').trim().toUpperCase()) return;
    const patch: Partial<SchoolSettings> = { mkoa: r };
    if (cleanCouncil) {
      const validDistricts = getDistrictNamesFromMap(tzLocations, r);
      if (!r || (tzLocations && !validDistricts.includes(cleanCouncil))) {
        patch.hal = '';
        patch.kata = '';
      }
    } else if (!r) {
      patch.kata = '';
    }
    updateFields(patch);
  };

  const handleSchoolDistrictChange = (nextDistrict: string) => {
    const d = stripCouncilPrefix(nextDistrict);
    const changed = d !== cleanCouncil;
    const patch: Partial<SchoolSettings> = { hal: d };
    if (d) {
      patch.councilType = inferCouncilTypeFromMap(tzLocations, s.mkoa || '', d);
    }
    if (changed) {
      patch.kata = '';
    }
    updateFields(patch);
  };

  const handleSchoolNameSelect = (val: string) => {
    const upper = val.trim().toUpperCase();
    const matchedCode = schoolCodeByName[upper];
    if (matchedCode) {
      updateFields({ shule: upper, regNo: matchedCode });
    } else {
      updateField('shule', upper);
    }
  };

  const toggleClassPassD = (cls: SchoolClass, checked: boolean) => {
    if (!isSuperAdmin) return;
    const nextList = checked
      ? Array.from(new Set([...s.dM, cls]))
      : s.dM.filter((c) => c !== cls);
    updateField('dM', nextList);
  };

  const switchMaxMark = (maxMark: 50 | 100) => {
    if (!isSuperAdmin) return;
    onUpdateSettings({
      ...s,
      maxMark,
      thresholds: maxMark === 100 ? { ...DEFAULT_THRESHOLDS_100 } : { ...DEFAULT_THRESHOLDS_50 },
    });
    onNotify(
      lang === 'sw'
        ? `Kiwango cha alama kimebadilishwa kuwa /${maxMark}.`
        : `Maximum mark scale switched to /${maxMark}.`,
      'success'
    );
  };

  const updateThreshold = (grade: 'A' | 'B' | 'C' | 'D' | 'E', value: number) => {
    if (!isSuperAdmin) return;
    const clean = Math.max(0, Math.min(s.maxMark, Math.round(value)));
    onUpdateSettings({
      ...s,
      thresholds: { ...s.thresholds, [grade]: clean },
    });
  };

  const handleDownloadBackup = () => {
    const payload = JSON.stringify(state, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const dateStr = new Date().toISOString().slice(0, 10);
    a.download = `robema_mfumo_backup_${s.mwaka}_${dateStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(
      lang === 'sw' ? 'Nakala ya akiba (JSON) imepakuliwa.' : 'JSON backup downloaded.',
      'success'
    );
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const normalized = normalizeImportedState(parsed);
      onImportState(normalized);
      onNotify(
        lang === 'sw'
          ? `Taarifa zimerejeshwa: wanafunzi ${normalized.stu.length} na masomo ${normalized.subj.length}.`
          : `Restored ${normalized.stu.length} students and ${normalized.subj.length} subjects.`,
        'success'
      );
    } catch {
      onNotify(
        lang === 'sw'
          ? 'Imeshindikana kusoma faili la JSON.'
          : 'Failed to parse JSON backup file.',
        'error'
      );
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const toggleStaffClassChip = (cls: SchoolClass) => {
    setStaffClasses((prev) => (prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]));
  };

  const handleCreateSchoolStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffTargetSchoolId) return;
    if (staffFullName.trim().length < 2) {
      onNotify(lang === 'sw' ? 'Weka jina kamili la mtumiaji.' : 'Enter full name.', 'error');
      return;
    }
    const cleanPhone = normalizePhoneInput(staffPhone);
    if (cleanPhone && !isValidPhoneNumber(cleanPhone)) {
      onNotify(
        lang === 'sw'
          ? 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).'
          : 'Phone number must be exactly 10 digits (e.g. 0712345678).',
        'error'
      );
      return;
    }
    const cleanEmail = normalizeEmailInput(staffEmail);
    if (!isValidEmail(cleanEmail)) {
      onNotify(
        lang === 'sw'
          ? 'Weka barua pepe sahihi (mfano: gmkolokoti2016@gmail.com).'
          : 'Please enter a valid email address (e.g. gmkolokoti2016@gmail.com).',
        'error'
      );
      return;
    }
    const finalPassword = staffPassword.trim() || makeCapitalStartPassword(staffFullName);
    if (!isValidCapitalStartPassword(finalPassword)) {
      onNotify(
        lang === 'sw'
          ? 'Nenosiri lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.'
          : 'Password must start with a capital letter (A–Z) and be at least 6 characters.',
        'error'
      );
      return;
    }

    let payloadClasses: SchoolClass[] = staffRole === 'head_teacher' ? [...CLASSES] : staffClasses;
    let payloadSubjects: string[] = [];
    let payloadSubjectAssignments: SubjectAssignmentMap | undefined;
    if (staffRole === 'class_teacher' && payloadClasses.length === 0) {
      onNotify(
        lang === 'sw' ? 'Chagua angalau darasa moja kwa mwalimu huyu.' : 'Select at least one class.',
        'error'
      );
      return;
    }
    if (staffRole === 'subject_teacher') {
      const selectedClasses = CLASSES.filter((cls) => Array.isArray(staffSubjectAssignments[cls]));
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
        (cls) => (staffSubjectAssignments[cls] || []).length === 0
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
      const derived = deriveFlatFromAssignments(staffSubjectAssignments);
      payloadClasses = mergeAssignedWithHomeroom(derived.assignedClasses, staffHomeroomClasses);
      payloadSubjects = derived.assignedSubjects;
      payloadSubjectAssignments = derived.subjectAssignments;
    }

    setCreatingStaff(true);
    try {
      const res = await fetch(`/api/schools/${staffTargetSchoolId}/users`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          fullName: staffFullName.trim(),
          phone: cleanPhone,
          role: staffRole,
          username: cleanEmail,
          password: finalPassword,
          assignedClasses: payloadClasses,
          assignedSubjects: payloadSubjects,
          ...(payloadSubjectAssignments ? { subjectAssignments: payloadSubjectAssignments } : {}),
          ...((staffRole === 'subject_teacher' || staffRole === 'head_teacher') &&
          staffHomeroomClasses.length > 0
            ? { homeroomClasses: staffHomeroomClasses }
            : {}),
          canEnterMarks: staffCanEnterMarks,
          signature: staffSignature || undefined,
          ...(staffRole === 'head_teacher' && staffSchoolStamp
            ? { schoolStamp: staffSchoolStamp }
            : {}),
        }),
      });
      const data = (await res.json()) as { user?: SchoolStaffUser; error?: string };
      if (!res.ok || !data.user) {
        onNotify(
          data.error || (lang === 'sw' ? 'Imeshindikana kusajili mtumiaji.' : 'Failed to create account.'),
          'error'
        );
        return;
      }

      setIssuedStaffCreds({
        roleLabel:
          (staffRole === 'subject_teacher' || staffRole === 'head_teacher') &&
          staffHomeroomClasses.length > 0
            ? `${t.roles[staffRole]} + ${t.roles.class_teacher} (${staffHomeroomClasses.join(', ')})`
            : t.roles[staffRole],
        email: data.user.username,
        password: finalPassword,
        phone: cleanPhone || undefined,
      });
      setStaffFullName('');
      setStaffPhone('');
      setStaffEmail('');
      setStaffPassword('');
      setStaffSubjectAssignments({ VII: [] });
      setStaffHomeroomClasses([]);
      setStaffCanEnterMarks(true);
      setStaffSignature(undefined);
      setStaffSchoolStamp(undefined);
      setShowAddStaff(false);
      await Promise.all([loadSchoolStaff(), Promise.resolve(onRefreshSchools?.())]);
      window.dispatchEvent(new CustomEvent('robema-auth-refresh'));
      onVaultChanged?.();
      onNotify(
        lang === 'sw' ? 'Akaunti ya mtumiaji imeundwa na imehifadhiwa.' : 'Staff account created.',
        'success'
      );
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setCreatingStaff(false);
    }
  };

  const handleToggleStaffFlag = async (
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
          errData.error || (lang === 'sw' ? 'Imeshindikana kuhifadhi.' : 'Failed to update.'),
          'error'
        );
        return;
      }
      await Promise.all([loadSchoolStaff(), Promise.resolve(onRefreshSchools?.())]);
      window.dispatchEvent(new CustomEvent('robema-auth-refresh'));
      onVaultChanged?.();
      onNotify(lang === 'sw' ? 'Mabadiliko yamehifadhiwa.' : 'Updated.', 'success');
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    }
  };

  const startEditSchoolStaff = (u: SchoolStaffUser) => {
    if (!isSuperAdmin && u.role === 'head_teacher') return;
    setShowAddStaff(false);
    setEditStaffTarget(u);
    setEditStaffFullName(u.fullName);
    setEditStaffPhone(u.phone || '');
    setEditStaffRole(u.role);
    setEditStaffUsername(u.username);
    setEditStaffPassword('');
    setEditStaffClasses(u.assignedClasses.length > 0 ? u.assignedClasses : ['VII']);
    setEditStaffSubjectAssignments(buildInitialSubjectAssignments(u));
    setEditStaffHomeroomClasses(Array.isArray(u.homeroomClasses) ? u.homeroomClasses : []);
    setEditStaffCanEnterMarks(u.canEnterMarks);
    setEditStaffActive(u.active);
    setEditStaffSignature(u.signature || undefined);
    setEditStaffStampTouched(false);
    if (u.role === 'head_teacher' && u.schoolId === activeSchoolId) {
      setEditStaffSchoolStamp(s.schoolStamp || undefined);
    } else {
      setEditStaffSchoolStamp(undefined);
      if (u.role === 'head_teacher' && u.schoolId) {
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
              setEditStaffSchoolStamp((prev) => prev ?? data.state?.set?.schoolStamp);
            }
          } catch {
            // ignore transient fetch error
          }
        })();
      }
    }
  };

  const toggleEditStaffClassChip = (cls: SchoolClass) => {
    setEditStaffClasses((prev) =>
      prev.includes(cls) ? prev.filter((c) => c !== cls) : [...prev, cls]
    );
  };

  const handleSaveEditSchoolStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editStaffTarget) return;
    if (editStaffFullName.trim().length < 2) {
      onNotify(lang === 'sw' ? 'Weka jina kamili la mtumiaji.' : 'Enter full name.', 'error');
      return;
    }
    const cleanPhone = normalizePhoneInput(editStaffPhone);
    if (cleanPhone && !isValidPhoneNumber(cleanPhone)) {
      onNotify(
        lang === 'sw'
          ? 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).'
          : 'Phone number must be exactly 10 digits (e.g. 0712345678).',
        'error'
      );
      return;
    }
    const cleanUser = normalizeEmailInput(editStaffUsername || editStaffTarget.username);
    if (!isValidEmail(cleanUser)) {
      onNotify(
        lang === 'sw'
          ? 'Weka barua pepe sahihi (mfano: gmkolokoti2016@gmail.com).'
          : 'Please enter a valid email address (e.g. gmkolokoti2016@gmail.com).',
        'error'
      );
      return;
    }
    const cleanPass = editStaffPassword.trim();
    if (cleanPass && !isValidCapitalStartPassword(cleanPass)) {
      onNotify(
        lang === 'sw'
          ? 'Nenosiri lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.'
          : 'Password must start with a capital letter (A–Z) and be at least 6 characters.',
        'error'
      );
      return;
    }
    const editingSelf = editStaffTarget.id === user.id;
    let nextAssignedClasses: SchoolClass[] =
      editStaffRole === 'head_teacher' ? [...CLASSES] : editStaffClasses;
    let nextAssignedSubjects: string[] = [];
    let nextSubjectAssignments: SubjectAssignmentMap | undefined;

    if (!editingSelf && editStaffRole === 'class_teacher' && editStaffClasses.length === 0) {
      onNotify(
        lang === 'sw' ? 'Chagua angalau darasa moja kwa mwalimu huyu.' : 'Select at least one class.',
        'error'
      );
      return;
    }
    if (!editingSelf && editStaffRole === 'subject_teacher') {
      const selectedClasses = CLASSES.filter((cls) =>
        Array.isArray(editStaffSubjectAssignments[cls])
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
        (cls) => (editStaffSubjectAssignments[cls] || []).length === 0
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
      const derived = deriveFlatFromAssignments(editStaffSubjectAssignments);
      nextAssignedClasses = mergeAssignedWithHomeroom(
        derived.assignedClasses,
        editStaffHomeroomClasses
      );
      nextAssignedSubjects = derived.assignedSubjects;
      nextSubjectAssignments = derived.subjectAssignments;
    }

    setSavingEditStaff(true);
    try {
      const payload: Record<string, unknown> = {
        fullName: editStaffFullName.trim().toUpperCase(),
        phone: cleanPhone,
        username: cleanUser,
        canEnterMarks: editStaffCanEnterMarks,
        signature: editStaffSignature || '',
        ...(editStaffRole === 'head_teacher' && editStaffStampTouched
          ? { schoolStamp: editStaffSchoolStamp || '' }
          : {}),
      };
      if (!editingSelf) {
        payload.role = editStaffRole;
        payload.assignedClasses = nextAssignedClasses;
        payload.assignedSubjects = nextAssignedSubjects;
        payload.subjectAssignments =
          editStaffRole === 'subject_teacher' ? nextSubjectAssignments : undefined;
        payload.homeroomClasses =
          editStaffRole === 'subject_teacher' || editStaffRole === 'head_teacher'
            ? editStaffHomeroomClasses
            : [];
        payload.active = editStaffActive;
      } else if (editStaffRole === 'head_teacher') {
        payload.homeroomClasses = editStaffHomeroomClasses;
      }
      if (cleanPass) payload.password = cleanPass;

      const res = await fetch(`/api/admin/users/${editStaffTarget.id}`, {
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
      if (cleanPass) {
        setIssuedStaffCreds({
          roleLabel: t.roles[editStaffRole],
          email: data.user?.username || cleanUser,
          password: cleanPass,
        });
      }
      setEditStaffTarget(null);
      setEditStaffPassword('');
      await Promise.all([loadSchoolStaff(), Promise.resolve(onRefreshSchools?.())]);
      window.dispatchEvent(new CustomEvent('robema-auth-refresh'));
      onVaultChanged?.();
      onNotify(
        lang === 'sw' ? 'Taarifa za mtumiaji zimehifadhiwa.' : 'User details updated.',
        'success'
      );
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    } finally {
      setSavingEditStaff(false);
    }
  };

  const handleDeleteStaffUser = async (u: SchoolStaffUser) => {
    try {
      const res = await fetch(`/api/admin/users/${u.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        onNotify(
          data.error || (lang === 'sw' ? 'Imeshindikana kufuta mtumiaji.' : 'Failed to delete user.'),
          'error'
        );
        return;
      }
      markUserDeletedInVault(u.id);
      onUserDeleted?.(u.id);
      await Promise.all([loadSchoolStaff(), Promise.resolve(onRefreshSchools?.())]);
      onVaultChanged?.();
      onNotify(lang === 'sw' ? 'Akaunti ya mtumiaji imefutwa.' : 'User account deleted.', 'success');
    } catch {
      onNotify(lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error.', 'error');
    }
  };

  const handleChangeCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNewPass = newPassword.trim();
    const cleanConfirmPass = confirmNewPassword.trim();
    const trimmedNewUser = normalizeEmailInput(newUsername);
    const normalizedAdminPhone = normalizePhoneInput(newAdminPhone);
    const usernameChanged = isSuperAdmin && trimmedNewUser !== normalizeEmailInput(user.username);
    const phoneChanged =
      isSuperAdmin &&
      canonicalizePhoneDigits(normalizedAdminPhone) !== canonicalizePhoneDigits(user.phone || '');

    if (!currentPassword) {
      onNotify(
        lang === 'sw'
          ? 'Weka nenosiri la sasa ili kuthibitisha mabadiliko.'
          : 'Enter your current password to confirm changes.',
        'error'
      );
      return;
    }

    if (isSuperAdmin) {
      if (!trimmedNewUser || !isValidAdminUsername(trimmedNewUser)) {
        onNotify(
          lang === 'sw'
            ? 'ADMIN_USERNAME si sahihi (weka barua pepe au jina lenye herufi ≥ 3, bila nafasi).'
            : 'Enter a valid ADMIN_USERNAME (email or username with at least 3 characters, no spaces).',
          'error'
        );
        return;
      }
      if (normalizedAdminPhone && !isValidPhoneNumber(normalizedAdminPhone)) {
        onNotify(
          lang === 'sw'
            ? 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).'
            : 'Phone number must be exactly 10 digits (e.g. 0712345678).',
          'error'
        );
        return;
      }
      if (cleanNewPass && !isValidCapitalStartPassword(cleanNewPass)) {
        onNotify(
          lang === 'sw'
            ? 'ADMIN_PASSWORD mpya lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.'
            : 'New ADMIN_PASSWORD must start with a capital letter (A–Z) and be at least 6 characters.',
          'error'
        );
        return;
      }
      if (!cleanNewPass && !usernameChanged && !phoneChanged) {
        onNotify(
          lang === 'sw'
            ? 'Hariri ADMIN_USERNAME, namba ya simu au weka ADMIN_PASSWORD jipya kisha uhifadhi.'
            : 'Edit ADMIN_USERNAME, phone number, or enter a new ADMIN_PASSWORD to save.',
          'error'
        );
        return;
      }
    } else if (!isValidCapitalStartPassword(cleanNewPass)) {
      onNotify(
        lang === 'sw'
          ? 'Weka nenosiri jipya linaloanza na herufi kubwa (herufi ≥ 6).'
          : 'Enter a new password starting with a capital letter (min 6 chars).',
        'error'
      );
      return;
    }

    if (cleanNewPass && cleanNewPass !== cleanConfirmPass) {
      onNotify(
        lang === 'sw'
          ? 'Nenosiri jipya na uthibitisho wake havilingani.'
          : 'New password and confirmation do not match.',
        'error'
      );
      return;
    }

    setSavingCreds(true);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          currentPassword,
          newUsername: isSuperAdmin ? trimmedNewUser : undefined,
          newPhone: isSuperAdmin ? normalizedAdminPhone : undefined,
          newPassword: cleanNewPass,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        username?: string;
        phone?: string;
        error?: string;
      };
      if (!res.ok || !data.token || !data.username) {
        onNotify(
          data.error ||
            (lang === 'sw' ? 'Imeshindikana kubadilisha taarifa.' : 'Failed to update credentials.'),
          'error'
        );
        return;
      }
      onAuthUpdated(data.token, data.username, cleanNewPass || currentPassword, data.phone);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      onNotify(
        lang === 'sw'
          ? isSuperAdmin
            ? 'Taarifa za Admin Mkuu zimehifadhiwa kikamilifu.'
            : 'Nenosiri jipya limehifadhiwa.'
          : isSuperAdmin
            ? 'Super Admin credentials updated successfully.'
            : 'Password updated successfully.',
        'success'
      );
    } catch {
      onNotify(
        lang === 'sw' ? 'Hitilafu ya mtandao.' : 'Network error while saving credentials.',
        'error'
      );
    } finally {
      setSavingCreds(false);
    }
  };

  const renderSecurityAccordion = () => (
    <SettingsGradientAccordion
      accent="security"
      title={
        isSuperAdmin
          ? 'ADMIN_USERNAME & ADMIN_PASSWORD'
          : isHeadTeacher
            ? t.settings.securityTitle
            : t.settings.securityTitleUser
      }
      expanded={Boolean(openSections.security)}
      onToggle={() => toggleSection('security')}
    >
      <div className="space-y-4">
        {isSuperAdmin && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed flex flex-wrap items-center justify-between gap-2 ${
              user.viaEnv
                ? 'border-amber-400/40 bg-amber-50/70 dark:bg-amber-950/25 text-amber-900 dark:text-amber-100'
                : 'border-emerald-400/35 bg-emerald-50/70 dark:bg-emerald-950/25 text-emerald-900 dark:text-emerald-100'
            }`}
          >
            <span>
              {user.viaEnv
                ? lang === 'sw'
                  ? 'Mipangilio ya awali ya seva (Secrets) inatumika kwa sasa. Hariri ADMIN_USERNAME na/au ADMIN_PASSWORD hapa chini ili kuhifadhi taarifa zako.'
                  : 'Server environment defaults (Secrets) are active. Edit ADMIN_USERNAME and/or ADMIN_PASSWORD below to save your custom credentials.'
                : lang === 'sw'
                  ? `Taarifa za Admin Mkuu zimehifadhiwa (${user.username}). Unaweza kurekebisha ADMIN_USERNAME au ADMIN_PASSWORD wakati wowote.`
                  : `Custom Super Admin credentials active (${user.username}). Edit ADMIN_USERNAME or ADMIN_PASSWORD anytime below.`}
            </span>
            <span className="font-bold text-[#025C47] dark:text-emerald-300">
              {lang === 'sw'
                ? 'Mwenye Mfumo & Admin Mkuu: gmkolokoti2016@gmail.com'
                : 'System Owner & Super Admin: gmkolokoti2016@gmail.com'}
            </span>
          </div>
        )}
        <form
          onSubmit={handleChangeCredentials}
          className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end"
        >
          {isSuperAdmin && (
            <>
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>
                  {lang === 'sw'
                    ? 'ADMIN_USERNAME (Barua Pepe / Jina)'
                    : 'ADMIN_USERNAME (Email / Username)'}
                </span>
                <input
                  type="text"
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="Mfano: gmkolokoti2016@gmail.com au admin"
                  className="h-10 rounded-xl border border-slate-300 dark:border-amber-400/45 bg-white dark:bg-[#14170E] px-3 text-sm text-slate-900 dark:text-amber-50 focus:border-[#026C52] dark:focus:border-amber-300 focus:outline-none"
                />
              </label>
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 text-[#026C52] dark:text-emerald-300" />
                  <span>
                    {lang === 'sw'
                      ? 'Namba ya Simu ya Kuingia (hiari)'
                      : 'Admin Login Phone (optional)'}
                  </span>
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={newAdminPhone}
                  onChange={(e) => setNewAdminPhone(e.target.value)}
                  placeholder="Mfano: 0712345678 (tarakimu 10)"
                  className="h-10 rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B171D] px-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#026C52] dark:focus:border-cyan-400 focus:outline-none"
                />
              </label>
            </>
          )}
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span>
              {lang === 'sw'
                ? 'Nenosiri la Sasa (Thibitisha)'
                : 'Current Password (Verify)'}
            </span>
            <div className="relative">
              <input
                type={showCurrPass ? 'text' : 'password'}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder={lang === 'sw' ? 'Weka nenosiri unalotumia sasa' : 'Enter current password'}
                className="h-10 w-full rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B171D] pl-3 pr-9 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#026C52] dark:focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowCurrPass((v) => !v)}
                aria-label={showCurrPass ? t.hidePassword : t.showPassword}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                {showCurrPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span>
              {isSuperAdmin
                ? lang === 'sw'
                  ? 'ADMIN_PASSWORD (Nenosiri Jipya — hiari)'
                  : 'ADMIN_PASSWORD (New Password — optional)'
                : t.settings.newPass}
            </span>
            <div className="relative">
              <input
                type={showNewPass ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={
                  isSuperAdmin
                    ? lang === 'sw'
                      ? 'Acha wazi kama hubadilishi nenosiri'
                      : 'Leave blank to keep current password'
                    : lang === 'sw'
                      ? 'Mfano: Shule@2026'
                      : 'e.g. Shule@2026'
                }
                className="h-10 w-full rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B171D] pl-3 pr-9 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#026C52] dark:focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowNewPass((v) => !v)}
                aria-label={showNewPass ? t.hidePassword : t.showPassword}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                {showNewPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>
          <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
            <span>
              {isSuperAdmin
                ? lang === 'sw'
                  ? 'Thibitisha ADMIN_PASSWORD Jipya'
                  : 'Confirm New ADMIN_PASSWORD'
                : lang === 'sw'
                  ? 'Thibitisha Nenosiri Jipya'
                  : 'Confirm New Password'}
            </span>
            <div className="relative">
              <input
                type={showConfirmNewPass ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                placeholder={
                  lang === 'sw' ? 'Andika tena nenosiri jipya' : 'Re-enter new password'
                }
                className="h-10 w-full rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#0B171D] pl-3 pr-9 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#026C52] dark:focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirmNewPass((v) => !v)}
                aria-label={showConfirmNewPass ? t.hidePassword : t.showPassword}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                {showConfirmNewPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>
          <div className="sm:col-span-full flex flex-wrap items-center justify-between gap-3 pt-1">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {lang === 'sw'
                ? 'Nenosiri jipya likijazwa lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.'
                : 'If changing password, it must start with a capital letter (A–Z) and be at least 6 characters.'}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={savingCreds}
                className="h-10 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#10B981] to-[#06B6D4] px-4 text-xs sm:text-sm font-bold text-[#031D18] shadow-[0_0_18px_-4px_rgba(16,185,129,0.55)] hover:brightness-110 disabled:opacity-50 transition-all cursor-pointer"
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>
                  {isSuperAdmin
                    ? lang === 'sw'
                      ? 'Hifadhi ADMIN_USERNAME & ADMIN_PASSWORD'
                      : 'Save ADMIN_USERNAME & ADMIN_PASSWORD'
                    : t.settings.saveCreds}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </SettingsGradientAccordion>
  );

  return (
    <div className="space-y-4 max-w-4xl mx-auto robema-page-enter">
      {isSuperAdmin && renderSecurityAccordion()}

      {/* 1. Appearance Mode Section */}
      <SettingsGradientAccordion
        accent="appearance"
        title={t.common.appearance}
        expanded={Boolean(openSections.appearance)}
        onToggle={() => toggleSection('appearance')}
        rightSlot={
          <div className="inline-flex items-center rounded-full border border-emerald-300/75 dark:border-emerald-400/35 bg-white/85 dark:bg-[#072620]/90 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => onChangeTheme('light')}
              className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer ${
                theme === 'light'
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.common.lightMode}
            </button>
            <span className="px-1 text-slate-300 dark:text-emerald-200/35 select-none">/</span>
            <button
              type="button"
              onClick={() => onChangeTheme('dark')}
              className={`px-2.5 sm:px-3 py-1 rounded-full transition-all cursor-pointer ${
                theme === 'dark'
                  ? 'border border-cyan-400/65 bg-gradient-to-r from-[#0C3F3A] to-[#0E4A4B] text-white shadow-[0_0_12px_-3px_rgba(45,212,191,0.55)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.common.darkMode}
            </button>
          </div>
        }
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-xl">
            {lang === 'sw'
              ? 'Chagua mwonekano wa mfumo (Nyeupe au Giza). Hati za kuchapisha zinabaki nyeupe.'
              : 'Choose interface appearance (White or Dark). Printed documents always remain crisp white.'}
          </p>
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-100 dark:bg-[#051814] p-1 gap-1 self-start shrink-0">
            <button
              type="button"
              onClick={() => onChangeTheme('light')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                theme === 'light'
                  ? 'bg-white text-[#0F2942] shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sun className="h-4 w-4" />
              <span>{t.common.lightMode}</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeTheme('dark')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                theme === 'dark'
                  ? 'border border-cyan-400/70 bg-[#082C2E] text-cyan-200 shadow-[0_0_14px_-3px_rgba(34,211,238,0.5)]'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Moon className="h-4 w-4" />
              <span>{t.common.darkMode}</span>
            </button>
          </div>
        </div>

        {/* Global System Text Size (Scales UI across all pages without distorting printouts) */}
        {onChangeUiScale && (
          <div className="mt-5 pt-5 border-t border-slate-200/80 dark:border-white/10 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {lang === 'sw' ? 'Ukubwa wa Maandishi ya Mfumo' : 'Interface Text Size'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                  {lang === 'sw'
                    ? 'Ongeza au punguza ukubwa wa maandishi kwenye menyu, vitufe, na kurasa zote za mfumo.'
                    : 'Increase or decrease text size across menus, buttons, and workspace pages.'}
                </p>
              </div>
              <div className="inline-flex items-center rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-100 dark:bg-[#051814] p-1 gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onChangeUiScale(Math.max(75, uiScale - 5))}
                  disabled={uiScale <= 75}
                  className="px-3 py-1.5 text-xs font-bold rounded-lg text-slate-700 dark:text-emerald-100 hover:bg-white dark:hover:bg-[#0D9488] hover:shadow-xs disabled:opacity-40 transition-all cursor-pointer"
                  aria-label={lang === 'sw' ? 'Punguza maandishi' : 'Decrease text size'}
                >
                  A-
                </button>
                <span className="px-2.5 text-xs font-mono font-bold tabular-nums text-[#025C47] dark:text-emerald-300">
                  {uiScale}%
                </span>
                <button
                  type="button"
                  onClick={() => onChangeUiScale(Math.min(135, uiScale + 5))}
                  disabled={uiScale >= 135}
                  className="px-3 py-1.5 text-xs font-bold rounded-lg text-slate-700 dark:text-emerald-100 hover:bg-white dark:hover:bg-[#0D9488] hover:shadow-xs disabled:opacity-40 transition-all cursor-pointer"
                  aria-label={lang === 'sw' ? 'Ongeza maandishi' : 'Increase text size'}
                >
                  A+
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="range"
                min={75}
                max={135}
                step={5}
                value={uiScale}
                onChange={(e) => onChangeUiScale(Number(e.target.value))}
                aria-label={lang === 'sw' ? 'Ukubwa wa Maandishi ya Mfumo' : 'Interface Text Size'}
                className="flex-1 min-w-[180px] accent-[#025C47] dark:accent-emerald-400 cursor-pointer"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: lang === 'sw' ? 'Ndogo (85%)' : 'Small (85%)', val: 85 },
                  { label: lang === 'sw' ? 'Kawaida (100%)' : 'Default (100%)', val: 100 },
                  { label: lang === 'sw' ? 'Kubwa (115%)' : 'Large (115%)', val: 115 },
                  { label: lang === 'sw' ? 'Kubwa Sana (130%)' : 'Extra Large (130%)', val: 130 },
                ].map((preset) => (
                  <button
                    key={preset.val}
                    type="button"
                    onClick={() => onChangeUiScale(preset.val)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      uiScale === preset.val
                        ? 'bg-[#025C47] dark:bg-[#0D9488] text-white shadow-xs'
                        : 'border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#071D19] text-slate-700 dark:text-emerald-100/85 hover:bg-slate-50 dark:hover:bg-[#0B2A24]'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Custom Sidebar Menu Link Manager inside Appearance Settings (Hidden for everyone when disabled by Admin Mkuu) */}
        {(isSuperAdmin || sidebarLinksEnabled) && (
          <div className="mt-5 pt-5 border-t border-slate-200/80 dark:border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Link2 className="h-4 w-4 text-cyan-600 dark:text-cyan-300 shrink-0" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  {lang === 'sw' ? 'Viungo vya Menyu ya Kando (Sidebar)' : 'Sidebar Menu Links'}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {sidebarLinksEnabled && (
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {sidebarLinks.length}/12
                  </span>
                )}

                {isSuperAdmin && onToggleSidebarLinksEnabled && (
                  <div
                    role="group"
                    aria-label={
                      lang === 'sw'
                        ? 'Washa au Zima Kipengele cha Weka Kiungo'
                        : 'Enable or Disable Sidebar Links'
                    }
                    className="inline-flex rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-100 dark:bg-[#051814] p-1 gap-1 shrink-0"
                  >
                    <button
                      type="button"
                      disabled={togglingSidebarLinks}
                      onClick={async () => {
                        if (sidebarLinksEnabled) return;
                        setTogglingSidebarLinks(true);
                        try {
                          await onToggleSidebarLinksEnabled(true);
                          onNotify(
                            lang === 'sw'
                              ? 'Kipengele cha Weka Kiungo kimewashwa.'
                              : 'Sidebar links feature enabled.',
                            'success'
                          );
                        } catch {
                          onNotify(
                            lang === 'sw'
                              ? 'Imeshindikana kubadilisha mpangilio wa viungo.'
                              : 'Failed to update sidebar links setting.',
                            'error'
                          );
                        } finally {
                          setTogglingSidebarLinks(false);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-60 ${
                        sidebarLinksEnabled
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>{lang === 'sw' ? 'Washa' : 'On'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={togglingSidebarLinks}
                      onClick={async () => {
                        if (!sidebarLinksEnabled) return;
                        setTogglingSidebarLinks(true);
                        try {
                          await onToggleSidebarLinksEnabled(false);
                          onNotify(
                            lang === 'sw'
                              ? 'Kipengele cha Weka Kiungo kimezimwa. Hakionekani kwa mtu yeyote.'
                              : 'Sidebar links turned off and hidden from everyone.',
                            'success'
                          );
                        } catch {
                          onNotify(
                            lang === 'sw'
                              ? 'Imeshindikana kuzima kipengele cha viungo.'
                              : 'Failed to turn off sidebar links.',
                            'error'
                          );
                        } finally {
                          setTogglingSidebarLinks(false);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-60 ${
                        !sidebarLinksEnabled
                          ? 'bg-rose-600 text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <EyeOff className="h-3.5 w-3.5" />
                      <span>{lang === 'sw' ? 'Zima' : 'Off'}</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {!sidebarLinksEnabled ? (
              <div className="rounded-xl border border-rose-200/80 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/25 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200 leading-relaxed">
                {lang === 'sw'
                  ? 'Kipengele cha Weka Kiungo kimezimwa kwa sasa. Viungo na sehemu hii havionekani kwenye menyu ya kando wala kwa mtumiaji yeyote.'
                  : 'Sidebar links are currently turned off. Neither the sidebar links nor this section are visible to anyone.'}
              </div>
            ) : (
              <>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {lang === 'sw'
                    ? 'Weka kiungo (URL) au pakia faili la HTML (mfano: RATIBA KUU.html) ili lifunguke kama ukurasa wa HTML bila kuonesha Google AI Studio.'
                    : 'Add a URL or upload an HTML file (e.g. RATIBA KUU.html) so it opens as a standalone HTML page without showing Google AI Studio.'}
                </p>

                <div className="inline-flex rounded-xl border border-slate-200 dark:border-emerald-700/50 bg-slate-100 dark:bg-[#051814] p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setLinkMode('url')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      linkMode === 'url'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Link2 className="h-3.5 w-3.5" />
                    <span>{lang === 'sw' ? 'Kiungo (URL)' : 'Link (URL)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLinkMode('html')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                      linkMode === 'html'
                        ? 'bg-cyan-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>{lang === 'sw' ? 'Faili / Msimbo wa HTML' : 'HTML File / Code'}</span>
                  </button>
                </div>

                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!onChangeSidebarLinks || savingHtmlPage) return;

                    if (linkMode === 'html') {
                      if (!linkHtmlContent.trim()) {
                        onNotify(
                          lang === 'sw'
                            ? 'Pakia faili la .html au bandika msimbo wa HTML kwanza.'
                            : 'Upload a .html file or paste HTML code first.',
                          'error'
                        );
                        return;
                      }
                      const existingItem = editingLinkId
                        ? sidebarLinks.find((l) => l.id === editingLinkId)
                        : undefined;
                      const existingPageId =
                        existingItem && isStandaloneHtmlPageUrl(existingItem.url)
                          ? existingItem.url.replace(/^\/api\/p\//, '').replace(/\.html$/, '')
                          : undefined;
                      const cleanLabel = (
                        linkLabel.trim() ||
                        linkHtmlFileName.replace(/\.html?$/i, '').trim() ||
                        'Ukurasa wa HTML'
                      ).slice(0, 80);

                      if (!editingLinkId && sidebarLinks.length >= 12) {
                        onNotify(
                          lang === 'sw'
                            ? 'Unaweza kuweka viungo visivyozidi 12.'
                            : 'You can add up to 12 sidebar links.',
                          'error'
                        );
                        return;
                      }

                      setSavingHtmlPage(true);
                      try {
                        const res = await fetch('/api/sidebar-pages', {
                          method: 'POST',
                          credentials: 'include',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${authToken}`,
                            'X-Requested-With': 'XMLHttpRequest',
                          },
                          body: JSON.stringify({
                            id: existingPageId,
                            label: cleanLabel,
                            html: linkHtmlContent,
                          }),
                        });
                        const data = (await res.json().catch(() => ({}))) as {
                          ok?: boolean;
                          error?: string;
                          page?: { id: string; label: string; url: string };
                        };
                        if (!res.ok || !data.ok || !data.page?.url) {
                          onNotify(
                            data.error ||
                              (lang === 'sw'
                                ? 'Imeshindikana kuhifadhi ukurasa wa HTML.'
                                : 'Failed to save HTML page.'),
                            'error'
                          );
                          return;
                        }
                        const savedEntry: SidebarCustomLink = {
                          id:
                            editingLinkId ||
                            `lnk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
                          label: cleanLabel,
                          url: data.page.url,
                          openAsHtml: true,
                          isHtmlPage: true,
                        };
                        if (editingLinkId) {
                          onChangeSidebarLinks(
                            sidebarLinks.map((item) =>
                              item.id === editingLinkId ? savedEntry : item
                            )
                          );
                        } else {
                          onChangeSidebarLinks([...sidebarLinks, savedEntry]);
                        }
                        setEditingLinkId(null);
                        setLinkLabel('');
                        setLinkUrl('');
                        setLinkHtmlContent('');
                        setLinkHtmlFileName('');
                        onNotify(
                          lang === 'sw'
                            ? `Ukurasa wa HTML "${cleanLabel}" umehifadhiwa kwenye menyu ya kando.`
                            : `HTML page "${cleanLabel}" saved to the sidebar menu.`,
                          'success'
                        );
                      } catch {
                        onNotify(
                          lang === 'sw'
                            ? 'Hitilafu ya mtandao wakati wa kuhifadhi ukurasa wa HTML.'
                            : 'Network error while saving HTML page.',
                          'error'
                        );
                      } finally {
                        setSavingHtmlPage(false);
                      }
                      return;
                    }

                    const safeUrl = normalizeSidebarLinkUrl(linkUrl);
                    if (!safeUrl) {
                      onNotify(
                        lang === 'sw'
                          ? 'Weka anwani sahihi ya kiungo (mfano: https://mfano.com).'
                          : 'Please enter a valid link URL (e.g. https://example.com).',
                        'error'
                      );
                      return;
                    }
                    const hostFallback = (() => {
                      if (isStandaloneHtmlPageUrl(safeUrl)) return 'Ukurasa wa HTML';
                      try {
                        return new URL(safeUrl).hostname.replace(/^www\./i, '');
                      } catch {
                        return 'Kiungo';
                      }
                    })();
                    const cleanLabel = (linkLabel.trim() || hostFallback).slice(0, 80);

                    if (editingLinkId) {
                      const updated = sidebarLinks.map((item) =>
                        item.id === editingLinkId
                          ? {
                              ...item,
                              label: cleanLabel,
                              url: safeUrl,
                              openAsHtml: linkOpenAsHtml,
                              isHtmlPage: isStandaloneHtmlPageUrl(safeUrl),
                            }
                          : item
                      );
                      onChangeSidebarLinks(updated);
                      setEditingLinkId(null);
                      setLinkLabel('');
                      setLinkUrl('');
                      setLinkOpenAsHtml(true);
                      onNotify(
                        lang === 'sw'
                          ? 'Kiungo kimesasishwa kwenye menyu ya kando.'
                          : 'Sidebar link updated.',
                        'success'
                      );
                      return;
                    }

                    if (sidebarLinks.length >= 12) {
                      onNotify(
                        lang === 'sw'
                          ? 'Unaweza kuweka viungo visivyozidi 12.'
                          : 'You can add up to 12 sidebar links.',
                        'error'
                      );
                      return;
                    }

                    const newId = `lnk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
                    onChangeSidebarLinks([
                      ...sidebarLinks,
                      {
                        id: newId,
                        label: cleanLabel,
                        url: safeUrl,
                        openAsHtml: linkOpenAsHtml,
                        isHtmlPage: isStandaloneHtmlPageUrl(safeUrl),
                      },
                    ]);
                    setLinkLabel('');
                    setLinkUrl('');
                    setLinkOpenAsHtml(true);
                    onNotify(
                      lang === 'sw'
                        ? 'Kiungo kimewekwa kwenye menyu ya kando (Sidebar).'
                        : 'Link added to the sidebar menu.',
                      'success'
                    );
                  }}
                  className="space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                    <div className={linkMode === 'url' ? 'sm:col-span-4' : 'sm:col-span-7'}>
                      <label
                        htmlFor="sidebar-link-label"
                        className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                      >
                        {lang === 'sw' ? 'Jina la Kiungo / Ukurasa' : 'Link / Page Label'}
                      </label>
                      <input
                        id="sidebar-link-label"
                        type="text"
                        maxLength={80}
                        value={linkLabel}
                        onChange={(e) => setLinkLabel(e.target.value)}
                        placeholder={lang === 'sw' ? 'Mfano: RATIBA KUU' : 'e.g. MASTER TIMETABLE'}
                        className="w-full rounded-xl border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                      />
                    </div>

                    {linkMode === 'url' ? (
                      <div className="sm:col-span-5">
                        <label
                          htmlFor="sidebar-link-url"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                        >
                          {lang === 'sw' ? 'Anwani ya Kiungo (URL)' : 'Link URL'}
                        </label>
                        <input
                          id="sidebar-link-url"
                          type="text"
                          maxLength={500}
                          value={linkUrl}
                          onChange={(e) => setLinkUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full rounded-xl border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                        />
                      </div>
                    ) : (
                      <div className="sm:col-span-5">
                        <label
                          htmlFor="sidebar-html-file"
                          className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                        >
                          {lang === 'sw' ? 'Chagua Faili la .html' : 'Choose .html File'}
                        </label>
                        <input
                          id="sidebar-html-file"
                          type="file"
                          accept=".html,.htm,text/html"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (!file) return;
                            if (file.size > 2 * 1024 * 1024) {
                              onNotify(
                                lang === 'sw'
                                  ? 'Faili la HTML linapaswa kuwa chini ya 2 MB.'
                                  : 'HTML file must be smaller than 2 MB.',
                                'error'
                              );
                              return;
                            }
                            const reader = new FileReader();
                            reader.onload = () => {
                              const content = typeof reader.result === 'string' ? reader.result : '';
                              setLinkHtmlContent(content);
                              setLinkHtmlFileName(file.name);
                              if (!linkLabel.trim()) {
                                setLinkLabel(file.name.replace(/\.html?$/i, '').slice(0, 80));
                              }
                            };
                            reader.readAsText(file);
                          }}
                          className="w-full rounded-xl border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 file:mr-2 file:rounded-lg file:border-0 file:bg-cyan-600 file:px-2.5 file:py-1 file:text-[11px] file:font-bold file:text-white cursor-pointer"
                        />
                      </div>
                    )}

                    <div className="sm:col-span-3 flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={savingHtmlPage}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#026C52] to-[#0D9488] hover:brightness-110 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-all cursor-pointer disabled:opacity-60"
                      >
                        <Plus className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {savingHtmlPage
                            ? lang === 'sw'
                              ? 'Inahifadhi...'
                              : 'Saving...'
                            : editingLinkId
                              ? lang === 'sw'
                                ? 'Hifadhi'
                                : 'Save'
                              : linkMode === 'html'
                                ? lang === 'sw'
                                  ? 'Hifadhi HTML'
                                  : 'Save HTML'
                                : lang === 'sw'
                                  ? 'Weka Kiungo'
                                  : 'Add Link'}
                        </span>
                      </button>
                      {editingLinkId && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLinkId(null);
                            setLinkLabel('');
                            setLinkUrl('');
                            setLinkHtmlContent('');
                            setLinkHtmlFileName('');
                            setLinkMode('url');
                            setLinkOpenAsHtml(true);
                          }}
                          className="rounded-xl border border-slate-300 dark:border-white/20 px-2.5 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                        >
                          {lang === 'sw' ? 'Ghairi' : 'Cancel'}
                        </button>
                      )}
                    </div>
                  </div>

                  {linkMode === 'url' ? (
                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-emerald-100/85 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={linkOpenAsHtml}
                        onChange={(e) => setLinkOpenAsHtml(e.target.checked)}
                        className="h-3.5 w-3.5 rounded accent-cyan-600"
                      />
                      <span>
                        {lang === 'sw'
                          ? 'Fungua kama ukurasa wa HTML (isomeke kwa jina la kiungo, sio Google AI Studio)'
                          : 'Open inside clean HTML viewer (shows link label instead of Google AI Studio)'}
                      </span>
                    </label>
                  ) : (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-emerald-100/80">
                        <span>
                          {lang === 'sw'
                            ? 'Au bandika msimbo wa HTML hapa chini:'
                            : 'Or paste HTML code below:'}
                        </span>
                        {linkHtmlContent && (
                          <span className="text-cyan-700 dark:text-cyan-300">
                            {linkHtmlFileName ? `${linkHtmlFileName} · ` : ''}
                            {(linkHtmlContent.length / 1024).toFixed(1)} KB
                          </span>
                        )}
                      </div>
                      <textarea
                        rows={5}
                        value={linkHtmlContent}
                        onChange={(e) => setLinkHtmlContent(e.target.value)}
                        placeholder="<!DOCTYPE html><html>...</html>"
                        className="w-full rounded-xl border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-3 py-2 text-xs font-mono text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cyan-500/40"
                      />
                    </div>
                  )}
                </form>

                {sidebarLinks.length > 0 && (
                  <div className="space-y-2 pt-1">
                    {sidebarLinks.map((item) => {
                      const isHtmlFile = isStandaloneHtmlPageUrl(item.url);
                      const isAiStudio = isAiStudioLinkUrl(item.url);
                      const openHref = resolveSidebarLinkHref(item);
                      const opensAsHtml =
                        isHtmlFile || item.openAsHtml === true || (item.openAsHtml !== false && isAiStudio);

                      return (
                        <div
                          key={item.id}
                          className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-emerald-500/20 bg-slate-50/80 dark:bg-[#061C17]/80 px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Link2 className="h-4 w-4 text-cyan-600 dark:text-cyan-300 shrink-0" />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {item.label}
                                </span>
                                {opensAsHtml && (
                                  <span className="rounded px-1.5 py-0.5 text-[9.5px] font-extrabold uppercase bg-cyan-100 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-200 shrink-0">
                                    {isHtmlFile ? 'HTML' : 'HTML VIEW'}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] font-mono text-slate-500 dark:text-emerald-200/70 truncate">
                                {item.url}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {isAiStudio && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLinkId(item.id);
                                  setLinkLabel(item.label);
                                  setLinkUrl(item.url);
                                  setLinkMode('html');
                                  setLinkHtmlContent('');
                                  setLinkHtmlFileName('');
                                }}
                                title={
                                  lang === 'sw'
                                    ? 'Pakia faili la HTML ili lifunguke bila Google AI Studio'
                                    : 'Upload HTML file to open without Google AI Studio'
                                }
                                className="inline-flex items-center gap-1 rounded-lg border border-cyan-300 dark:border-cyan-500/40 bg-cyan-50 dark:bg-cyan-500/15 px-2 h-8 text-[11px] font-bold text-cyan-800 dark:text-cyan-200 hover:bg-cyan-100 dark:hover:bg-cyan-500/25 cursor-pointer"
                              >
                                <Upload className="h-3 w-3" />
                                <span>{lang === 'sw' ? 'Pakia HTML' : 'Upload HTML'}</span>
                              </button>
                            )}
                            <a
                              href={openHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={lang === 'sw' ? 'Fungua kama HTML' : 'Open as HTML'}
                              aria-label={lang === 'sw' ? `Fungua ${item.label}` : `Open ${item.label}`}
                              className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-600 dark:text-cyan-200 hover:text-cyan-600 dark:hover:text-white transition-colors"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingLinkId(item.id);
                                setLinkLabel(item.label);
                                setLinkUrl(item.url);
                                setLinkMode(isHtmlFile ? 'html' : 'url');
                                setLinkOpenAsHtml(item.openAsHtml ?? true);
                                setLinkHtmlContent('');
                                setLinkHtmlFileName('');
                              }}
                              title={lang === 'sw' ? 'Hariri kiungo' : 'Edit link'}
                              aria-label={lang === 'sw' ? `Hariri ${item.label}` : `Edit ${item.label}`}
                              className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-white/5 text-slate-600 dark:text-emerald-200 hover:text-emerald-600 dark:hover:text-white transition-colors cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!onChangeSidebarLinks) return;
                                if (isHtmlFile) {
                                  const pageId = item.url.replace(/^\/api\/p\//, '').replace(/\.html$/, '');
                                  void fetch(`/api/sidebar-pages/${encodeURIComponent(pageId)}`, {
                                    method: 'DELETE',
                                    credentials: 'include',
                                    headers: {
                                      Authorization: `Bearer ${authToken}`,
                                      'X-Requested-With': 'XMLHttpRequest',
                                    },
                                  }).catch(() => {});
                                }
                                onChangeSidebarLinks(sidebarLinks.filter((l) => l.id !== item.id));
                                if (editingLinkId === item.id) {
                                  setEditingLinkId(null);
                                  setLinkLabel('');
                                  setLinkUrl('');
                                  setLinkHtmlContent('');
                                  setLinkHtmlFileName('');
                                  setLinkMode('url');
                                }
                                onNotify(
                                  lang === 'sw' ? 'Kiungo kimeondolewa.' : 'Sidebar link removed.',
                                  'success'
                                );
                              }}
                              title={lang === 'sw' ? 'Ondoa kiungo' : 'Remove link'}
                              aria-label={lang === 'sw' ? `Ondoa ${item.label}` : `Remove ${item.label}`}
                              className="inline-flex items-center justify-center h-8 w-8 rounded-lg border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-300 hover:bg-red-100 dark:hover:bg-red-500/20 transition-colors cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </SettingsGradientAccordion>

      {/* 2A. Global App Name & System Logo (Super Admin ONLY — controls Installed App Name, Login, Sidebar & Phone App Icon) */}
      {isSuperAdmin && (
        <SettingsGradientAccordion
          accent="logo"
          title={lang === 'sw' ? 'Jina la App & Logo ya Mfumo' : 'App Name & System Logo'}
          expanded={Boolean(openSections.logo)}
          onToggle={() => toggleSection('logo')}
        >
          <div className="space-y-5">
            {/* Super Admin: Editable Installed App / System Name */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!onUpdateSystemName || savingSystemName) return;
                const clean = systemNameDraft.replace(/\s+/g, ' ').trim().slice(0, 40);
                if (!clean) {
                  onNotify(
                    lang === 'sw'
                      ? 'Tafadhali andika jina la App / Mfumo.'
                      : 'Please enter a valid App / System name.',
                    'error'
                  );
                  return;
                }
                setSavingSystemName(true);
                try {
                  await onUpdateSystemName(clean);
                  onNotify(
                    lang === 'sw'
                      ? `Jina la App limehifadhiwa kuwa "${clean}".`
                      : `App name saved as "${clean}".`,
                    'success'
                  );
                } catch {
                  onNotify(
                    lang === 'sw'
                      ? 'Imeshindwa kuhifadhi jina la App. Jaribu tena.'
                      : 'Failed to save App name. Please try again.',
                    'error'
                  );
                } finally {
                  setSavingSystemName(false);
                }
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/60 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                    {lang === 'sw'
                      ? 'Jina la App Inapowekwa (Simu & Kompyuta)'
                      : 'Installed App & System Name'}
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {lang === 'sw'
                      ? 'Jina hili litaonekana chini ya aikoni mtumiaji akipakua/install app kwenye simu au kompyuta, kwenye skrini ya kuingia na menyu ya kando.'
                      : 'Displayed under the installed app icon on phones and computers, on the sign-in screen, and in the sidebar.'}
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  {systemNameDraft.length}/40
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  maxLength={40}
                  value={systemNameDraft}
                  onChange={(e) => setSystemNameDraft(e.target.value)}
                  placeholder="ROBEMA MFUMO"
                  aria-label={
                    lang === 'sw'
                      ? 'Jina la App Inapowekwa'
                      : 'Installed App Name'
                  }
                  className="flex-1 min-w-0 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 text-sm font-semibold text-slate-900 dark:text-white focus:border-[#025C47] focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="submit"
                    disabled={savingSystemName || !systemNameDraft.trim()}
                    className="inline-flex items-center justify-center gap-1.5 h-10 rounded-xl bg-[#025C47] hover:bg-[#014737] disabled:opacity-50 px-4 text-xs font-bold text-white shadow-xs transition-colors cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>
                      {savingSystemName
                        ? lang === 'sw'
                          ? 'Inahifadhi...'
                          : 'Saving...'
                        : lang === 'sw'
                          ? 'Hifadhi Jina'
                          : 'Save Name'}
                    </span>
                  </button>
                  {(resolvedSystemName !== 'ROBEMA MFUMO' ||
                    systemNameDraft.trim() !== 'ROBEMA MFUMO') && (
                    <button
                      type="button"
                      disabled={savingSystemName}
                      onClick={async () => {
                        if (!onUpdateSystemName || savingSystemName) return;
                        setSavingSystemName(true);
                        try {
                          setSystemNameDraft('ROBEMA MFUMO');
                          await onUpdateSystemName('ROBEMA MFUMO');
                          onNotify(
                            lang === 'sw'
                              ? 'Jina la App limerejeshwa kuwa "ROBEMA MFUMO".'
                              : 'App name reset to "ROBEMA MFUMO".',
                            'success'
                          );
                        } catch {
                          onNotify(
                            lang === 'sw'
                              ? 'Imeshindwa kurejesha jina la App.'
                              : 'Failed to reset App name.',
                            'error'
                          );
                        } finally {
                          setSavingSystemName(false);
                        }
                      }}
                      className="inline-flex items-center justify-center gap-1.5 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>
                        {lang === 'sw' ? "Rejesha 'ROBEMA MFUMO'" : "Reset 'ROBEMA MFUMO'"}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </form>

            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300">{t.settings.logoSub}</p>
              <LogoUploader
                lang={lang}
                fallbackMode="system"
                title={t.settings.logoTitle}
                hint={t.settings.logoHint}
                uploadLabel={t.settings.uploadLogo}
                resetLabel={t.settings.removeLogo}
                savedMessage={t.settings.logoSaved}
                value={globalLogo}
                onChange={(val) => {
                  void onUpdateGlobalLogo(val);
                }}
                onNotify={onNotify}
              />
              <p className="rounded-xl border border-emerald-500/25 bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-100/90 leading-relaxed">
                {lang === 'sw'
                  ? 'Kidokezo cha App (Simu & Kompyuta): Kila unapobadilisha jina au logo ya mfumo hapa, faili ya App (Manifest) husasishwa moja kwa moja kwenye mfumo na wingu. Ikiwa tayari uli-install app zamani kwenye Simu au Kompyuta na bado inaonyesha jina au aikoni ya zamani, ondoa (Uninstall) kisha u-install tena ili upate mabadiliko mapya mara moja.'
                  : 'App Tip (Phone & Computer): Whenever you change the system name or logo here, the PWA manifest and icons update automatically across server and cloud sync. If an older name or icon is still cached on your Phone home screen or Computer desktop, uninstall it and reinstall once to show the new branding immediately.'}
              </p>
            </div>
          </div>
        </SettingsGradientAccordion>
      )}

      {/* 2A-2. Super Admin Support Contacts (Visible inside the system to all signed-in users) */}
      {isSuperAdmin && onUpdateSupportContacts && (
        <SettingsGradientAccordion
          accent="support"
          title={t.support.adminTitle}
          expanded={Boolean(openSections.support)}
          onToggle={() => toggleSection('support')}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingSupport) return;
              const cleanPhone = normalizePhoneInput(supportPhoneDraft).slice(0, 32);
              const cleanWhatsApp = normalizePhoneInput(supportWhatsAppDraft).slice(0, 32);
              const cleanEmail = normalizeEmailInput(supportEmailDraft).slice(0, 160);
              const cleanNote = supportNoteDraft.replace(/\s+/g, ' ').trim().slice(0, 200);

              if (cleanPhone && !isValidPhoneNumber(cleanPhone)) {
                onNotify(t.support.invalidPhone, 'error');
                return;
              }
              if (cleanWhatsApp && !isValidPhoneNumber(cleanWhatsApp)) {
                onNotify(t.support.invalidWhatsApp, 'error');
                return;
              }
              if (cleanEmail && !isValidEmail(cleanEmail)) {
                onNotify(t.support.invalidEmail, 'error');
                return;
              }

              setSavingSupport(true);
              try {
                await onUpdateSupportContacts({
                  phone: cleanPhone,
                  whatsapp: cleanWhatsApp,
                  email: cleanEmail,
                  note: cleanNote,
                });
                onNotify(
                  cleanPhone || cleanWhatsApp || cleanEmail || cleanNote
                    ? t.support.savedToast
                    : t.support.clearedToast,
                  'success'
                );
              } catch (err) {
                onNotify(
                  err instanceof Error ? err.message : t.support.invalidPhone,
                  'error'
                );
              } finally {
                setSavingSupport(false);
              }
            }}
            className="space-y-4"
          >
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {t.support.adminSub}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <span>{t.support.phoneLabel}</span>
                <input
                  type="tel"
                  inputMode="tel"
                  maxLength={32}
                  value={supportPhoneDraft}
                  onChange={(e) => setSupportPhoneDraft(e.target.value)}
                  placeholder="Mfano: 0712345678 (tarakimu 10)"
                  className="h-10 rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#051814] px-3 text-sm font-mono placeholder:font-sans text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                />
              </label>

              <div className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                <div className="flex items-center justify-between gap-2">
                  <span>{t.support.whatsappLabel}</span>
                  {supportPhoneDraft.trim() && (
                    <button
                      type="button"
                      onClick={() => setSupportWhatsAppDraft(supportPhoneDraft.trim())}
                      className="text-[11px] font-semibold text-[#026C52] dark:text-emerald-300 hover:underline cursor-pointer"
                    >
                      {t.support.sameAsPhone}
                    </button>
                  )}
                </div>
                <input
                  type="tel"
                  inputMode="tel"
                  maxLength={32}
                  value={supportWhatsAppDraft}
                  onChange={(e) => setSupportWhatsAppDraft(e.target.value)}
                  placeholder="Mfano: 0712345678 (tarakimu 10)"
                  className="h-10 rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#051814] px-3 text-sm font-mono placeholder:font-sans text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                />
              </div>

              <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 sm:col-span-2">
                <span>{t.support.emailLabel}</span>
                <input
                  type="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={160}
                  value={supportEmailDraft}
                  onChange={(e) => setSupportEmailDraft(e.target.value)}
                  placeholder="Mfano: msaada@mfumo.co.tz"
                  className="h-10 rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#051814] px-3 text-sm text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 sm:col-span-2">
                <div className="flex items-center justify-between gap-2">
                  <span>{t.support.noteLabel}</span>
                  <span className="text-[11px] font-mono font-normal text-slate-500 dark:text-slate-400 tabular-nums">
                    {supportNoteDraft.length}/200
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={200}
                  value={supportNoteDraft}
                  onChange={(e) => setSupportNoteDraft(e.target.value)}
                  placeholder={t.support.notePlaceholder}
                  className="h-10 rounded-xl border border-slate-300 dark:border-teal-500/35 bg-white dark:bg-[#051814] px-3 text-sm text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                />
              </label>
            </div>

            {hasAnySupportContact({
              phone: supportPhoneDraft,
              whatsapp: supportWhatsAppDraft,
              email: supportEmailDraft,
              note: supportNoteDraft,
            }) && (
              <div className="rounded-xl border border-cyan-300/60 dark:border-cyan-500/30 bg-cyan-50/70 dark:bg-[#062024] p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
                  <LifeBuoy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.support.panelTitle}</span>
                </div>
                {supportNoteDraft.trim() && (
                  <p className="text-xs text-slate-700 dark:text-slate-200">
                    {supportNoteDraft.trim()}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  {formatTelHref(supportPhoneDraft) && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300/80 dark:border-white/15 bg-white dark:bg-black/25 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-white">
                      <Phone className="h-3.5 w-3.5 text-[#026C52] dark:text-emerald-300" aria-hidden="true" />
                      <span className="font-mono">{normalizePhoneInput(supportPhoneDraft)}</span>
                    </span>
                  )}
                  {formatWhatsAppHref(supportWhatsAppDraft) && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>WhatsApp: {normalizePhoneInput(supportWhatsAppDraft)}</span>
                    </span>
                  )}
                  {supportEmailDraft.trim() && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-300 dark:border-cyan-500/35 bg-white dark:bg-black/25 px-2.5 py-1 text-xs font-semibold text-cyan-800 dark:text-cyan-200">
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="font-mono">{normalizeEmailInput(supportEmailDraft)}</span>
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              {hasAnySupportContact(supportContacts) && (
                <button
                  type="button"
                  disabled={savingSupport}
                  onClick={async () => {
                    if (savingSupport) return;
                    setSavingSupport(true);
                    try {
                      setSupportPhoneDraft('');
                      setSupportWhatsAppDraft('');
                      setSupportEmailDraft('');
                      setSupportNoteDraft('');
                      await onUpdateSupportContacts({
                        phone: '',
                        whatsapp: '',
                        email: '',
                        note: '',
                      });
                      onNotify(t.support.clearedToast, 'success');
                    } catch (err) {
                      onNotify(
                        err instanceof Error ? err.message : t.support.invalidPhone,
                        'error'
                      );
                    } finally {
                      setSavingSupport(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 h-10 rounded-xl border border-rose-300 dark:border-rose-500/40 bg-rose-50 dark:bg-rose-950/35 px-3.5 text-xs font-semibold text-rose-700 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-900/45 disabled:opacity-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t.support.clearBtn}</span>
                </button>
              )}

              <button
                type="submit"
                disabled={savingSupport}
                className="inline-flex items-center gap-2 h-10 rounded-xl bg-gradient-to-r from-[#026C52] to-[#0D9488] hover:brightness-110 disabled:opacity-50 px-4 text-xs sm:text-sm font-bold text-white shadow-sm transition-all cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>{t.support.saveBtn}</span>
              </button>
            </div>
          </form>
        </SettingsGradientAccordion>
      )}

      {/* 2A. Super Admin Website Settings (Announcements, Notice Banner, Images, Contact, Library) */}
      {isSuperAdmin && (
        <SettingsGradientAccordion
          accent="websiteSettings"
          title={
            lang === 'sw'
              ? 'Mipangilio ya Tovuti (Website Settings)'
              : 'Website Settings'
          }
          expanded={Boolean(openSections.websiteSettings)}
          onToggle={() => toggleSection('websiteSettings')}
        >
          <WebsiteSettingsPanel lang={lang} authToken={authToken} onNotify={onNotify} />
        </SettingsGradientAccordion>
      )}

      {/* 2B. Dedicated School Logo (Super Admin with school open OR Head Teacher — controls School Banner, Reports & PDFs only) */}
      {hasSchoolWorkspace && (isSuperAdmin || isHeadTeacher) && (
        <SettingsGradientAccordion
          accent="schoolLogo"
          title={
            s.shule
              ? `${t.settings.schoolLogoTitle} — ${s.shule}`
              : t.settings.schoolLogoTitle
          }
          expanded={Boolean(openSections.schoolLogo)}
          onToggle={() => toggleSection('schoolLogo')}
        >
          <div className="space-y-4">
            <p className="text-sm text-slate-600 dark:text-slate-300">{t.settings.schoolLogoSub}</p>
            <LogoUploader
              lang={lang}
              fallbackMode="school"
              title={t.settings.schoolLogoTitle}
              hint={t.settings.schoolLogoHint}
              uploadLabel={t.settings.uploadSchoolLogo}
              resetLabel={t.settings.removeSchoolLogo}
              savedMessage={t.settings.schoolLogoSaved}
              value={getSchoolLogo(s)}
              onChange={(val) => {
                onUpdateSettings({
                  ...s,
                  schoolLogo: val,
                  systemLogo: undefined,
                });
              }}
              onNotify={onNotify}
            />
          </div>
        </SettingsGradientAccordion>
      )}

      {/* 3. Install App & WhatsApp Share Section */}
      <SettingsGradientAccordion
        accent="pwa"
        title={lang === 'sw' ? 'Install App & Shiriki WhatsApp' : 'Install App & WhatsApp Share'}
        expanded={Boolean(openSections.pwa)}
        onToggle={() => toggleSection('pwa')}
      >
        <PWAInstallShareCard
          embedded
          lang={lang}
          schoolName={user.schoolName || s.shule}
          systemName={resolvedSystemName}
          systemLogo={globalLogo}
          onNotify={onNotify}
        />
      </SettingsGradientAccordion>

      {/* Super Admin & Head Teacher: School Roster of Staff (Register, Edit, Suspend, Delete Teachers & Head Teachers) */}
      {(isSuperAdmin || isHeadTeacher) && (
        <SettingsGradientAccordion
          accent="staff"
          title={t.adminHub.usersTitle}
          expanded={Boolean(openSections.staff)}
          onToggle={() => toggleSection('staff')}
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <Users className="h-5 w-5 text-[#026C52] dark:text-emerald-400 shrink-0" />
                {isSuperAdmin && schools.length > 0 ? (
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span>{lang === 'sw' ? 'Chagua Shule:' : 'Select School:'}</span>
                    <select
                      value={staffTargetSchoolId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setManagedStaffSchoolId(nextId);
                        setEditStaffTarget(null);
                        setShowAddStaff(false);
                      }}
                      className="h-9 rounded-lg border border-slate-300 dark:border-emerald-700/60 bg-white dark:bg-[#051814] px-2.5 text-xs font-bold text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                    >
                      {schools.map((sch) => (
                        <option key={sch.id} value={sch.id}>
                          {formatSchoolFilterLabel(sch.name)}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : (
                  <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                    {staffTargetSchoolName}
                  </p>
                )}
              </div>
              {staffTargetSchoolId && (
                <button
                  type="button"
                  onClick={() => {
                    const nextOpen = !showAddStaff;
                    setShowAddStaff(nextOpen);
                    if (nextOpen) {
                      setEditStaffTarget(null);
                      setStaffRole('class_teacher');
                      setStaffCanEnterMarks(true);
                      setStaffSchoolStamp(undefined);
                      if (!staffPassword) {
                        setStaffPassword(makeCapitalStartPassword(staffTargetSchoolName || 'Mwalimu'));
                      }
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#026C52] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#01543f] cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>{t.adminHub.addUserBtn}</span>
                </button>
              )}
            </div>

            {isSuperAdmin && schools.length === 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 dark:border-emerald-800/60 p-4">
                <p className="text-xs text-slate-600 dark:text-slate-300">{t.adminHub.noSchools}</p>
                {onNavigateSchools && (
                  <button
                    type="button"
                    onClick={onNavigateSchools}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#026C52] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#014737] cursor-pointer"
                  >
                    {t.nav.schools}
                  </button>
                )}
              </div>
            ) : (
              <>
                {isSuperAdmin && (
                  <p className="text-xs text-slate-600 dark:text-emerald-200/80 bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/50 rounded-lg px-3 py-2">
                    {lang === 'sw'
                      ? 'Admin Mkuu ana uwezo kamili wa kusajili na kuhariri taarifa zote za Mkuu wa Shule na Walimu (jina, barua pepe, nenosiri, cheo, madarasa, masomo, ruhusa ya alama, na kusimamisha akaunti).'
                      : 'Super Admin has full authority to register and edit all details for Head Teachers and Teachers (name, email, password, role, classes, subjects, mark permissions, and account status).'}
                  </p>
                )}

                {issuedStaffCreds && (
                  <div className="rounded-xl border-2 border-[#026C52] bg-emerald-50/90 dark:bg-emerald-950/40 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="text-xs font-bold text-[#014F3B] dark:text-emerald-300">
                          {t.adminHub.credentialsReady} ({issuedStaffCreds.roleLabel})
                        </h3>
                        <p className="text-[11px] text-slate-700 dark:text-slate-300">
                          {t.adminHub.credentialsNote}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const shareMsg =
                              `*${resolvedSystemName} — ${staffTargetSchoolName}*\n` +
                              `${t.adminHub.roleLabel}: ${issuedStaffCreds.roleLabel}\n` +
                              (issuedStaffCreds.phone ? `${t.adminHub.phoneLabel}: ${issuedStaffCreds.phone}\n` : '') +
                              `Link: ${window.location.origin}\n` +
                              `Email: ${issuedStaffCreds.email}\n` +
                              `Password: ${issuedStaffCreds.password}`;
                            try {
                              await navigator.clipboard.writeText(shareMsg);
                              setCopiedStaffCreds(true);
                              setTimeout(() => setCopiedStaffCreds(false), 1800);
                              onNotify(lang === 'sw' ? 'Taarifa zimenakiliwa.' : 'Credentials copied.', 'success');
                            } catch {
                              onNotify(shareMsg, 'success');
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-emerald-50 cursor-pointer"
                        >
                          {copiedStaffCreds ? <Check className="h-3 w-3 text-[#026C52]" /> : <Copy className="h-3 w-3" />}
                          <span>{t.adminHub.copyCreds}</span>
                        </button>
                        <a
                          href={`https://wa.me/?text=${encodeURIComponent(
                            `*${resolvedSystemName} — ${staffTargetSchoolName}*\n${t.adminHub.roleLabel}: ${issuedStaffCreds.roleLabel}\n${issuedStaffCreds.phone ? `${t.adminHub.phoneLabel}: ${issuedStaffCreds.phone}\n` : ''}Link: ${window.location.origin}\nEmail: ${issuedStaffCreds.email}\nPassword: ${issuedStaffCreds.password}`
                          )}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded bg-[#16A34A] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#15803D]"
                        >
                          <MessageCircle className="h-3 w-3" />
                          <span>WhatsApp</span>
                        </a>
                      </div>
                    </div>
                    <div className={`grid grid-cols-1 ${issuedStaffCreds.phone ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-2 bg-white dark:bg-slate-900 rounded-lg border border-emerald-200 dark:border-emerald-800 p-2.5 text-xs font-mono`}>
                      <div>
                        <span className="text-[10px] font-sans font-semibold text-slate-500 block">{t.usernameLabel}</span>
                        <span className="font-bold text-slate-900 dark:text-white select-all break-all">{issuedStaffCreds.email}</span>
                      </div>
                      <div>
                        <span className="text-[10px] font-sans font-semibold text-slate-500 block">{t.passwordLabel}</span>
                        <span className="font-bold text-slate-900 dark:text-white select-all break-all">{issuedStaffCreds.password}</span>
                      </div>
                      {issuedStaffCreds.phone && (
                        <div>
                          <span className="text-[10px] font-sans font-semibold text-slate-500 block">{t.adminHub.phoneLabel}</span>
                          <span className="font-bold text-slate-900 dark:text-white select-all break-all">{issuedStaffCreds.phone}</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {showAddStaff && (
                  <form
                    onSubmit={handleCreateSchoolStaff}
                    className="rounded-xl border border-slate-200 dark:border-emerald-700/50 bg-slate-50/80 dark:bg-[#081A17] p-4 space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <span>{t.adminHub.fullNameLabel} *</span>
                        <input
                          type="text"
                          required
                          value={staffFullName}
                          onChange={(e) => {
                            const upper = withUppercaseTarget(e);
                            setStaffFullName(upper);
                            if (!staffPassword && upper.trim().length >= 3) {
                              setStaffPassword(makeCapitalStartPassword(upper));
                            }
                          }}
                          placeholder={lang === 'sw' ? 'Mfano: MWL. ASHA JUMA' : 'e.g. TR. ASHA JUMA'}
                          className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051814] px-2.5 text-xs uppercase placeholder:normal-case text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <span>{t.adminHub.roleLabel} *</span>
                        <select
                          value={staffRole}
                          onChange={(e) => setStaffRole(e.target.value as Exclude<UserRole, 'super_admin'>)}
                          className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051814] px-2.5 text-xs text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                        >
                          {isSuperAdmin && <option value="head_teacher">{t.roles.head_teacher}</option>}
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
                          value={staffEmail}
                          onChange={(e) => setStaffEmail(e.target.value)}
                          placeholder="Mfano: gmkolokoti2016@gmail.com"
                          className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051814] px-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <span>{t.adminHub.schoolPasswordLabel} *</span>
                        <input
                          type="text"
                          required
                          value={staffPassword}
                          onChange={(e) => setStaffPassword(e.target.value)}
                          placeholder="Mfano: Mwalimu@2026"
                          className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051814] px-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                        />
                      </label>

                      <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 sm:col-span-2">
                        <span>{t.adminHub.phoneLabel}</span>
                        <input
                          type="tel"
                          inputMode="tel"
                          value={staffPhone}
                          onChange={(e) => setStaffPhone(e.target.value)}
                          placeholder="Mfano: 0712345678 (tarakimu 10)"
                          className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051814] px-2.5 text-xs font-mono placeholder:font-sans text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                        />
                      </label>
                    </div>

                    {staffRole === 'class_teacher' && (
                      <div className="space-y-1.5">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                          {t.adminHub.assignedClassesLabel}
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {CLASSES.map((cls) => {
                            const active = staffClasses.includes(cls);
                            return (
                              <button
                                key={cls}
                                type="button"
                                onClick={() => toggleStaffClassChip(cls)}
                                className={`rounded border px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                                  active
                                    ? 'border-[#026C52] bg-[#026C52] text-white'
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

                    {staffRole === 'subject_teacher' && (
                      <div className="space-y-3">
                        <SubjectAssignmentPicker
                          lang={lang}
                          subjects={staffSchoolSubjects}
                          value={staffSubjectAssignments}
                          onChange={setStaffSubjectAssignments}
                          subjectsNeedSetupText={t.adminHub.subjectsNeedSetup}
                        />
                        <HomeroomClassPicker
                          lang={lang}
                          value={staffHomeroomClasses}
                          onChange={setStaffHomeroomClasses}
                        />
                      </div>
                    )}

                    {staffRole === 'head_teacher' && (
                      <HomeroomClassPicker
                        lang={lang}
                        value={staffHomeroomClasses}
                        onChange={setStaffHomeroomClasses}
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
                        checked={staffCanEnterMarks}
                        onChange={(e) => setStaffCanEnterMarks(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[#026C52]"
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
                        value={staffSignature}
                        onChange={setStaffSignature}
                      />
                      {staffRole === 'head_teacher' && (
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
                          value={staffSchoolStamp}
                          onChange={setStaffSchoolStamp}
                        />
                      )}
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowAddStaff(false)}
                        className="h-8 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                      >
                        {t.common.cancel}
                      </button>
                      <button
                        type="submit"
                        disabled={creatingStaff}
                        className="h-8 rounded bg-[#026C52] px-4 text-xs font-semibold text-white hover:bg-[#01543f] disabled:opacity-50 cursor-pointer"
                      >
                        {t.common.save}
                      </button>
                    </div>
                  </form>
                )}

                {loadingStaff && schoolStaff.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.loadingApp}</p>
                ) : schoolStaff.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.adminHub.noUsersYet}</p>
                ) : (
                  <div className="grid grid-cols-1 gap-3">
                    {schoolStaff.map((u) => {
                      const isSelf = u.id === user.id;
                      const canManageStaffRow = isSuperAdmin || u.role !== 'head_teacher';
                      const isEditingThisUser = canManageStaffRow && editStaffTarget?.id === u.id;
                      return (
                        <div
                          key={u.id}
                          className={`rounded-xl border p-3.5 space-y-2.5 ${
                            isEditingThisUser
                              ? 'border-[#026C52] dark:border-amber-400/70 bg-emerald-50/40 dark:bg-[#071F1A]'
                              : 'border-slate-200 dark:border-emerald-500/25 bg-slate-50/50 dark:bg-[#061915]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-sm font-bold text-slate-900 dark:text-white">
                                  {u.fullName}
                                </span>
                                <span className="rounded bg-slate-100 dark:bg-[#0B2620] border border-slate-200 dark:border-emerald-700/60 px-2 py-0.5 text-[10px] font-bold text-[#0F2942] dark:text-emerald-200">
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
                                  <span className="rounded bg-red-100 dark:bg-rose-950/60 px-2 py-0.5 text-[10px] font-bold text-red-700 dark:text-rose-300">
                                    {t.adminHub.suspendedStatus}
                                  </span>
                                )}
                                {isSelf && (
                                  <span className="rounded bg-emerald-100 dark:bg-emerald-900/50 px-2 py-0.5 text-[10px] font-bold text-[#026C52] dark:text-emerald-300">
                                    {lang === 'sw' ? 'Akaunti Yako' : 'You'}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono mt-0.5">
                                <span className="text-[#026C52] dark:text-[#22D3EE] select-all break-all">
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

                            {canManageStaffRow && (
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() =>
                                    isEditingThisUser
                                      ? (setEditStaffTarget(null), setEditStaffPassword(''))
                                      : startEditSchoolStaff(u)
                                  }
                                  title={t.adminHub.editUserBtn}
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-400/70 bg-amber-50 dark:bg-[#2B200B] px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-[#3A2B0E] cursor-pointer"
                                >
                                  <Pencil className="h-3 w-3" />
                                  <span>{isEditingThisUser ? t.common.cancel : t.adminHub.editUserBtn}</span>
                                </button>
                                {!isSelf && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteStaffTarget(u)}
                                    title={t.common.delete}
                                    className="inline-flex items-center rounded-lg border border-red-200 dark:border-rose-500/50 bg-red-50 dark:bg-rose-950/45 p-1.5 text-red-700 dark:text-rose-400 hover:bg-red-100 dark:hover:bg-rose-900/55 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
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
                            <div className="text-[11px] text-slate-600 dark:text-slate-300 flex flex-wrap gap-2">
                              <span>
                                {t.context.classLabel}: <strong>{u.assignedClasses.join(', ') || '—'}</strong>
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
                              {getSubjectAssignmentBadges(u, subjNameMap, lang).map((badge, i) => (
                                <span
                                  key={`${badge.classesText}-${i}`}
                                  className="inline-flex items-center gap-1 rounded-md border border-cyan-200 dark:border-cyan-500/35 bg-cyan-50/70 dark:bg-cyan-950/35 px-2 py-0.5 text-[11px] text-slate-700 dark:text-cyan-100"
                                >
                                  <strong className="font-bold text-[#0F2942] dark:text-cyan-300">
                                    {badge.classesText}:
                                  </strong>
                                  <span className="uppercase">{badge.subjectsText}</span>
                                </span>
                              ))}
                            </div>
                          )}

                          {canManageStaffRow && !isSelf && (
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80 dark:border-emerald-900/50">
                              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={u.canEnterMarks}
                                  onChange={(e) => handleToggleStaffFlag(u, 'canEnterMarks', e.target.checked)}
                                  className="h-3.5 w-3.5 accent-[#026C52]"
                                />
                                <span>
                                  {u.canEnterMarks
                                    ? lang === 'sw'
                                      ? 'Anaweza Kuingiza Alama'
                                      : 'Can Enter Marks'
                                    : lang === 'sw'
                                    ? 'Anaona & Kuchapisha Tu'
                                    : 'View & Print Only'}
                                </span>
                              </label>
                              <button
                                type="button"
                                onClick={() => handleToggleStaffFlag(u, 'active', !u.active)}
                                className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                              >
                                {u.active ? t.adminHub.suspendBtn : t.adminHub.activateBtn}
                              </button>
                            </div>
                          )}

                          {isEditingThisUser && editStaffTarget && (
                            <form
                              onSubmit={handleSaveEditSchoolStaff}
                              className="mt-2 rounded-xl border border-[#026C52] dark:border-amber-400/50 bg-white/95 dark:bg-[#08201B] p-4 space-y-3"
                            >
                              <div className="text-xs font-bold text-[#0F2942] dark:text-amber-300">
                                {lang === 'sw' ? 'Hariri Taarifa za Mtumiaji' : 'Edit User Details'}: {editStaffTarget.fullName}
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                  <span>{t.adminHub.fullNameLabel} *</span>
                                  <input
                                    type="text"
                                    required
                                    value={editStaffFullName}
                                    onChange={(e) => setEditStaffFullName(withUppercaseTarget(e))}
                                    className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051814] px-2.5 text-xs uppercase text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                                  />
                                </label>

                                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200">
                                  <span>{t.adminHub.roleLabel} *</span>
                                  <select
                                    value={editStaffRole}
                                    disabled={editStaffTarget.id === user.id}
                                    onChange={(e) =>
                                      setEditStaffRole(e.target.value as Exclude<UserRole, 'super_admin'>)
                                    }
                                    className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051814] px-2.5 text-xs text-slate-900 dark:text-white disabled:opacity-60 focus:border-[#026C52] focus:outline-none"
                                  >
                                    {isSuperAdmin && (
                                      <option value="head_teacher">{t.roles.head_teacher}</option>
                                    )}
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
                                    value={editStaffUsername}
                                    onChange={(e) => setEditStaffUsername(e.target.value)}
                                    className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051814] px-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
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
                                    value={editStaffPassword}
                                    onChange={(e) => setEditStaffPassword(e.target.value)}
                                    placeholder={
                                      lang === 'sw' ? 'Acha wazi kama hubadili' : 'Leave blank to keep current'
                                    }
                                    className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051814] px-2.5 text-xs font-mono text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                                  />
                                </label>

                                <label className="flex flex-col gap-1 text-xs font-semibold text-slate-700 dark:text-slate-200 sm:col-span-2">
                                  <span>{t.adminHub.phoneLabel}</span>
                                  <input
                                    type="tel"
                                    inputMode="tel"
                                    value={editStaffPhone}
                                    onChange={(e) => setEditStaffPhone(e.target.value)}
                                    placeholder="Mfano: 0712345678 (tarakimu 10)"
                                    className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051814] px-2.5 text-xs font-mono placeholder:font-sans text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                                  />
                                </label>
                              </div>

                              {editStaffTarget.id !== user.id && editStaffRole === 'class_teacher' && (
                                <div className="space-y-1.5">
                                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 block">
                                    {t.adminHub.assignedClassesLabel}
                                  </span>
                                  <div className="flex flex-wrap gap-1.5">
                                    {CLASSES.map((cls) => {
                                      const active = editStaffClasses.includes(cls);
                                      return (
                                        <button
                                          key={cls}
                                          type="button"
                                          onClick={() => toggleEditStaffClassChip(cls)}
                                          className={`rounded border px-2.5 py-1 text-xs font-semibold cursor-pointer transition-colors ${
                                            active
                                              ? 'border-[#026C52] bg-[#026C52] text-white'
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

                              {editStaffTarget.id !== user.id && editStaffRole === 'subject_teacher' && (
                                <div className="space-y-3">
                                  <SubjectAssignmentPicker
                                    lang={lang}
                                    subjects={staffSchoolSubjects}
                                    value={editStaffSubjectAssignments}
                                    onChange={setEditStaffSubjectAssignments}
                                    subjectsNeedSetupText={t.adminHub.subjectsNeedSetup}
                                  />
                                  <HomeroomClassPicker
                                    lang={lang}
                                    value={editStaffHomeroomClasses}
                                    onChange={setEditStaffHomeroomClasses}
                                  />
                                </div>
                              )}

                              {editStaffRole === 'head_teacher' && (
                                <HomeroomClassPicker
                                  lang={lang}
                                  value={editStaffHomeroomClasses}
                                  onChange={setEditStaffHomeroomClasses}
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
                                    checked={editStaffCanEnterMarks}
                                    onChange={(e) => setEditStaffCanEnterMarks(e.target.checked)}
                                    className="h-4 w-4 accent-[#026C52]"
                                  />
                                  <span>{t.adminHub.allowMarkEntry}</span>
                                </label>
                                {editStaffTarget.id !== user.id && (
                                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-200 cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={editStaffActive}
                                      onChange={(e) => setEditStaffActive(e.target.checked)}
                                      className="h-4 w-4 accent-[#026C52]"
                                    />
                                    <span>{t.adminHub.activeStatus}</span>
                                  </label>
                                )}
                              </div>

                              <div className="pt-2 border-t border-slate-200 dark:border-emerald-900/50 space-y-3">
                                <SignatureInput
                                  lang={lang}
                                  label={
                                    lang === 'sw'
                                      ? 'Saini ya Mwalimu (Chora / Pakia)'
                                      : 'Teacher Signature (Draw / Upload)'
                                  }
                                  value={editStaffSignature}
                                  onChange={setEditStaffSignature}
                                />
                                {editStaffRole === 'head_teacher' && (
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
                                    value={editStaffSchoolStamp}
                                    onChange={(val) => {
                                      setEditStaffSchoolStamp(val);
                                      setEditStaffStampTouched(true);
                                    }}
                                  />
                                )}
                              </div>

                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditStaffTarget(null);
                                    setEditStaffPassword('');
                                  }}
                                  className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
                                >
                                  {t.common.cancel}
                                </button>
                                <button
                                  type="submit"
                                  disabled={savingEditStaff}
                                  className="h-9 rounded-md bg-[#026C52] px-3.5 text-xs font-semibold text-white hover:bg-[#01543f] disabled:opacity-50 cursor-pointer"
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
              </>
            )}

            {isHeadTeacher && hasSchoolWorkspace && (
              <div className="pt-3 border-t border-slate-200 dark:border-emerald-900/50 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 sm:col-span-2 lg:col-span-3">
                  <span>{t.settings.headName}</span>
                  <input
                    type="text"
                    value={s.mkuu}
                    onChange={(e) => updateField('mkuu', withUppercaseTarget(e))}
                    className="h-10 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#061311] px-3 text-sm uppercase text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                  />
                </label>
                <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <SignatureInput
                    lang={lang}
                    label={t.settings.headSignatureLabel}
                    value={s.headSignature}
                    onChange={(val) => updateField('headSignature', val)}
                    helperText={t.reports.reusedNote}
                  />
                  <SignatureInput
                    lang={lang}
                    label={t.settings.schoolStampLabel}
                    value={s.schoolStamp}
                    onChange={(val) => updateField('schoolStamp', val)}
                    helperText={t.settings.schoolStampHelper}
                    hideDraw
                    maxWidth={360}
                    maxHeight={360}
                    uploadText={
                      lang === 'sw'
                        ? 'Chagua picha ya muhuri (PNG, JPG)'
                        : 'Choose stamp image (PNG, JPG)'
                    }
                    previewClassName="h-12 max-w-[120px] object-contain"
                  />
                </div>
              </div>
            )}
          </div>
        </SettingsGradientAccordion>
      )}

      {/* 3A. NextSMS Parent Dispatch Permission (Super Admin ONLY) */}
      {isSuperAdmin && onToggleHeadTeacherSms && (
        <SettingsGradientAccordion
          accent="smsPermission"
          title={t.globalSettings.smsPermissionTitle}
          expanded={Boolean(openSections.smsPermission)}
          onToggle={() => toggleSection('smsPermission')}
        >
          {(() => {
            const headAllowed = Boolean(globalSettings?.allowHeadTeacherSms);
            const runToggle = async (nextAllow: boolean) => {
              if (savingHeadSmsToggle) return;
              setSavingHeadSmsToggle(true);
              try {
                await onToggleHeadTeacherSms(nextAllow);
              } catch (err) {
                onNotify(
                  err instanceof Error
                    ? err.message
                    : lang === 'sw'
                      ? 'Imeshindikana kubadili ruhusa ya NextSMS.'
                      : 'Failed to update NextSMS permission.',
                  'error'
                );
              } finally {
                setSavingHeadSmsToggle(false);
              }
            };
            return (
              <div className="space-y-4">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {t.globalSettings.smsPermissionSub}
                </p>

                <div
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                    headAllowed
                      ? 'border-emerald-300 dark:border-emerald-500/45 bg-emerald-50/85 dark:bg-emerald-950/35'
                      : 'border-amber-300 dark:border-amber-500/45 bg-amber-50/85 dark:bg-amber-950/35'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {headAllowed ? (
                      <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-2">
                        <MessageSquareText className="h-3.5 w-3.5 shrink-0 opacity-80" />
                        <span>
                          {headAllowed
                            ? t.globalSettings.smsAllowedBadge
                            : t.globalSettings.smsBlockedBadge}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingHeadSmsToggle || headAllowed}
                      onClick={() => void runToggle(true)}
                      className={`h-9.5 inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-all cursor-pointer disabled:cursor-default ${
                        headAllowed
                          ? 'bg-[#026C52] text-white shadow-sm ring-2 ring-emerald-400/50'
                          : 'border border-emerald-500/60 bg-white dark:bg-[#07211C] text-[#026C52] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60'
                      } disabled:opacity-75`}
                    >
                      <Check className="h-4 w-4" />
                      <span>{t.globalSettings.allowHeadSmsBtn}</span>
                    </button>

                    <button
                      type="button"
                      disabled={savingHeadSmsToggle || !headAllowed}
                      onClick={() => void runToggle(false)}
                      className={`h-9.5 inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-all cursor-pointer disabled:cursor-default ${
                        !headAllowed
                          ? 'bg-amber-500 text-slate-950 shadow-sm ring-2 ring-amber-400/50'
                          : 'border border-rose-400/70 bg-white dark:bg-[#231215] text-rose-700 dark:text-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/50'
                      } disabled:opacity-75`}
                    >
                      <Lock className="h-4 w-4" />
                      <span>{t.globalSettings.disallowHeadSmsBtn}</span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </SettingsGradientAccordion>
      )}

      {/* 3A-2. Exam Weighting Permission (Super Admin ONLY) */}
      {isSuperAdmin && onToggleHeadTeacherWeighting && (
        <SettingsGradientAccordion
          accent="weightingPermission"
          title={
            lang === 'sw'
              ? 'Ruhusa ya Wastani wa Asilimia (Wakuu wa Shule)'
              : 'Exam Weighting Permission (Head Teachers)'
          }
          expanded={Boolean(openSections.weightingPermission)}
          onToggle={() => toggleSection('weightingPermission')}
        >
          {(() => {
            const headAllowed = Boolean(globalSettings?.allowExamWeighting);
            const runToggle = async (nextAllow: boolean) => {
              if (savingHeadWeightingToggle) return;
              setSavingHeadWeightingToggle(true);
              try {
                await onToggleHeadTeacherWeighting(nextAllow);
              } catch (err) {
                onNotify(
                  err instanceof Error
                    ? err.message
                    : lang === 'sw'
                      ? 'Imeshindikana kubadili ruhusa ya Wastani wa Asilimia.'
                      : 'Failed to update exam weighting permission.',
                  'error'
                );
              } finally {
                setSavingHeadWeightingToggle(false);
              }
            };
            return (
              <div className="space-y-4">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {lang === 'sw'
                    ? 'Kwa chaguo-msingi, kitufe cha "Wastani wa Asilimia" kwenye ukurasa wa Matokeo kinaonekana kwa Admin Mkuu pekee. Washa ruhusa hii iwapo unataka Wakuu wa Shule waone na kutumia kipengele hiki.'
                    : 'By default, the "Weighting" button on the Results page is visible to Super Admin only. Enable this permission to let Head Teachers see and use it.'}
                </p>

                <div
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                    headAllowed
                      ? 'border-emerald-300 dark:border-emerald-500/45 bg-emerald-50/85 dark:bg-emerald-950/35'
                      : 'border-amber-300 dark:border-amber-500/45 bg-amber-50/85 dark:bg-amber-950/35'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {headAllowed ? (
                      <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-2">
                        <Scale className="h-3.5 w-3.5 shrink-0 opacity-80" />
                        <span>
                          {headAllowed
                            ? lang === 'sw'
                              ? 'Wakuu wa Shule Wanaona'
                              : 'Allowed for Head Teachers'
                            : lang === 'sw'
                              ? 'Imefichwa — Admin Mkuu Tu'
                              : 'Hidden — Super Admin Only'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingHeadWeightingToggle || headAllowed}
                      onClick={() => void runToggle(true)}
                      className={`h-9.5 inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-all cursor-pointer disabled:cursor-default ${
                        headAllowed
                          ? 'bg-[#026C52] text-white shadow-sm ring-2 ring-emerald-400/50'
                          : 'border border-emerald-500/60 bg-white dark:bg-[#07211C] text-[#026C52] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60'
                      } disabled:opacity-75`}
                    >
                      <Check className="h-4 w-4" />
                      <span>
                        {lang === 'sw' ? 'Ruhusu Mkuu wa Shule' : 'Allow Head Teachers'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={savingHeadWeightingToggle || !headAllowed}
                      onClick={() => void runToggle(false)}
                      className={`h-9.5 inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-all cursor-pointer disabled:cursor-default ${
                        !headAllowed
                          ? 'bg-amber-500 text-slate-950 shadow-sm ring-2 ring-amber-400/50'
                          : 'border border-rose-400/70 bg-white dark:bg-[#231215] text-rose-700 dark:text-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/50'
                      } disabled:opacity-75`}
                    >
                      <Lock className="h-4 w-4" />
                      <span>
                        {lang === 'sw' ? 'Ficha (Admin Mkuu Tu)' : 'Hide (Super Admin Only)'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </SettingsGradientAccordion>
      )}

      {/* 3A-3. Announcements Permission (Super Admin ONLY) */}
      {isSuperAdmin && onToggleHeadTeacherAnnouncements && (
        <SettingsGradientAccordion
          accent="announcementsPermission"
          title={
            lang === 'sw'
              ? 'Ruhusa ya Matangazo (Wakuu wa Shule)'
              : 'Announcements Permission (Head Teachers)'
          }
          expanded={Boolean(openSections.announcementsPermission)}
          onToggle={() => toggleSection('announcementsPermission')}
        >
          {(() => {
            const headAllowed = Boolean(globalSettings?.allowHeadTeacherAnnouncements);
            const runToggle = async (nextAllow: boolean) => {
              if (savingHeadAnnouncementsToggle) return;
              setSavingHeadAnnouncementsToggle(true);
              try {
                await onToggleHeadTeacherAnnouncements(nextAllow);
              } catch (err) {
                onNotify(
                  err instanceof Error
                    ? err.message
                    : lang === 'sw'
                      ? 'Imeshindikana kubadili ruhusa ya Matangazo.'
                      : 'Failed to update announcements permission.',
                  'error'
                );
              } finally {
                setSavingHeadAnnouncementsToggle(false);
              }
            };
            return (
              <div className="space-y-4">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {lang === 'sw'
                    ? 'Kwa chaguo-msingi, sehemu ya "Matangazo" kwenye menu ya pembeni (sidebar) inaonekana kwa Admin Mkuu pekee. Washa ruhusa hii iwapo unataka Wakuu wa Shule waweze kuona sehemu hii na kuandika matangazo ya shule zao.'
                    : 'By default, the "Announcements" sidebar section is visible to Super Admin only. Enable this permission to allow Head Teachers to see it and post announcements for their own school.'}
                </p>

                <div
                  className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                    headAllowed
                      ? 'border-emerald-300 dark:border-emerald-500/45 bg-emerald-50/85 dark:bg-emerald-950/35'
                      : 'border-amber-300 dark:border-amber-500/45 bg-amber-50/85 dark:bg-amber-950/35'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {headAllowed ? (
                      <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold uppercase tracking-wide text-slate-900 dark:text-white flex items-center gap-2">
                        <Megaphone className="h-3.5 w-3.5 shrink-0 opacity-80" />
                        <span>
                          {headAllowed
                            ? lang === 'sw'
                              ? 'Wakuu wa Shule Wanaona & Kuandika'
                              : 'Allowed for Head Teachers'
                            : lang === 'sw'
                              ? 'Imefichwa — Admin Mkuu Tu'
                              : 'Hidden — Super Admin Only'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingHeadAnnouncementsToggle || headAllowed}
                      onClick={() => void runToggle(true)}
                      className={`h-9.5 inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-all cursor-pointer disabled:cursor-default ${
                        headAllowed
                          ? 'bg-[#026C52] text-white shadow-sm ring-2 ring-emerald-400/50'
                          : 'border border-emerald-500/60 bg-white dark:bg-[#07211C] text-[#026C52] dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/60'
                      } disabled:opacity-75`}
                    >
                      <Check className="h-4 w-4" />
                      <span>
                        {lang === 'sw' ? 'Ruhusu Mkuu wa Shule' : 'Allow Head Teachers'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={savingHeadAnnouncementsToggle || !headAllowed}
                      onClick={() => void runToggle(false)}
                      className={`h-9.5 inline-flex items-center gap-2 rounded-xl px-4 text-xs font-bold transition-all cursor-pointer disabled:cursor-default ${
                        !headAllowed
                          ? 'bg-amber-500 text-slate-950 shadow-sm ring-2 ring-amber-400/50'
                          : 'border border-rose-400/70 bg-white dark:bg-[#231215] text-rose-700 dark:text-rose-200 hover:bg-rose-50 dark:hover:bg-rose-950/50'
                      } disabled:opacity-75`}
                    >
                      <Lock className="h-4 w-4" />
                      <span>
                        {lang === 'sw' ? 'Ficha (Admin Mkuu Tu)' : 'Hide (Super Admin Only)'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </SettingsGradientAccordion>
      )}

      {/* 3B. Global System Settings (Super Admin ONLY) */}
      {isSuperAdmin && onSaveGlobalSettings && (
        <SettingsGradientAccordion
          accent="globalSettings"
          title={t.globalSettings.title}
          expanded={Boolean(openSections.globalSettings)}
          onToggle={() => toggleSection('globalSettings')}
        >
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (globalExamTypes.length === 0) {
                onNotify(
                  lang === 'sw'
                    ? 'Chagua angalau aina moja ya mtihani inayoruhusiwa.'
                    : 'Select at least one enabled exam type.',
                  'error'
                );
                return;
              }
              setSavingGlobalSettings(true);
              try {
                await onSaveGlobalSettings({
                  maxMark: globalMaxMark,
                  gradeSystem: globalGradeSystem,
                  thresholds50: globalThresholds50,
                  thresholds100: globalThresholds100,
                  enabledExamTypes: globalExamTypes,
                  allowHeadTeacherSms: Boolean(globalSettings?.allowHeadTeacherSms),
                  allowExamWeighting: Boolean(globalSettings?.allowExamWeighting),
                  allowHeadTeacherAnnouncements: Boolean(
                    globalSettings?.allowHeadTeacherAnnouncements
                  ),
                  applyToAllSchools: applyGlobalToAll,
                });
                onNotify(t.globalSettings.savedMsg, 'success');
              } catch (err) {
                onNotify(
                  err instanceof Error ? err.message : t.globalSettings.savedMsg,
                  'error'
                );
              } finally {
                setSavingGlobalSettings(false);
              }
            }}
            className="space-y-5"
          >
            <p className="text-sm text-slate-600 dark:text-slate-300">{t.globalSettings.subtitle}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  {t.globalSettings.gradeScaleLabel}
                </span>
                <div className="inline-flex rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-100 dark:bg-[#051814] p-1 gap-1">
                  {(['A-E', 'A-F'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setGlobalGradeSystem(mode)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                        globalGradeSystem === mode
                          ? 'bg-white dark:bg-[#10B981] text-[#0F2942] dark:text-[#032018] shadow-sm font-bold'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {mode === 'A-E' ? t.globalSettings.scaleAE : t.globalSettings.scaleAF}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  {t.settings.scaleTitle}
                </span>
                <div className="inline-flex rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-100 dark:bg-[#051814] p-1 gap-1">
                  {([50, 100] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setGlobalMaxMark(m)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                        globalMaxMark === m
                          ? 'bg-white dark:bg-[#10B981] text-[#0F2942] dark:text-[#032018] shadow-sm font-bold'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      / {m}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {(() => {
              const activeThresholds = globalMaxMark === 100 ? globalThresholds100 : globalThresholds50;
              const setActiveThresholds =
                globalMaxMark === 100 ? setGlobalThresholds100 : setGlobalThresholds50;
              const gradeKeys: readonly ('A' | 'B' | 'C' | 'D' | 'E')[] =
                globalGradeSystem === 'A-F' ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D'];
              const tailGrade = globalGradeSystem === 'A-F' ? 'F' : 'E';
              const prevBound =
                globalGradeSystem === 'A-F'
                  ? activeThresholds.E ?? Math.max(1, Math.floor(activeThresholds.D / 2))
                  : activeThresholds.D;
              return (
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                  {gradeKeys.map((g) => (
                    <label
                      key={g}
                      className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                    >
                      <span>
                        {t.results.gradeLabel} {g} ({t.settings.startingFrom})
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={globalMaxMark}
                        value={
                          g === 'E'
                            ? activeThresholds.E ?? Math.max(1, Math.floor(activeThresholds.D / 2))
                            : activeThresholds[g]
                        }
                        onChange={(e) => {
                          const clean = Math.max(0, Math.min(globalMaxMark, Math.round(Number(e.target.value) || 0)));
                          setActiveThresholds((prev) => ({ ...prev, [g]: clean }));
                        }}
                        className="h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#061311] px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                      />
                    </label>
                  ))}
                  <div className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                    <span>{t.results.gradeLabel} {tailGrade}</span>
                    <div className="h-10 rounded-lg border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#061311] px-3 flex items-center text-sm font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      0 – {Math.max(0, prevBound - 1)}
                    </div>
                  </div>
                </div>
              );
            })()}

            <div className="space-y-2 pt-2 border-t border-slate-200 dark:border-emerald-900/50">
              <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                {t.globalSettings.enabledExamsLabel}
              </span>
              <div className="flex flex-wrap gap-2.5">
                {(Object.keys(EXAM_TYPES) as ExamType[]).map((exKey) => {
                  const checked = globalExamTypes.includes(exKey);
                  return (
                    <label
                      key={exKey}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors ${
                        checked
                          ? 'border-[#026C52] dark:border-emerald-400/70 bg-emerald-50/70 dark:bg-emerald-950/50 text-[#0F2942] dark:text-emerald-200'
                          : 'border-slate-200 dark:border-emerald-900/50 bg-white dark:bg-[#061311] text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setGlobalExamTypes((prev) =>
                            e.target.checked
                              ? Array.from(new Set([...prev, exKey]))
                              : prev.filter((k) => k !== exKey)
                          );
                        }}
                        className="h-4 w-4 accent-[#10B981]"
                      />
                      <span>{t.exams[exKey] || EXAM_TYPES[exKey]}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-emerald-900/50">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyGlobalToAll}
                  onChange={(e) => setApplyGlobalToAll(e.target.checked)}
                  className="h-4 w-4 accent-[#026C52]"
                />
                <span>{t.globalSettings.applyAllLabel}</span>
              </label>

              <button
                type="submit"
                disabled={savingGlobalSettings}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#026C52] to-[#10B981] px-4 py-2 text-xs font-bold text-white dark:text-[#032018] hover:brightness-110 disabled:opacity-50 cursor-pointer"
              >
                <Check className="h-4 w-4" />
                <span>{t.globalSettings.saveBtn}</span>
              </button>
            </div>
          </form>
        </SettingsGradientAccordion>
      )}

      {/* 4 & 5. School Profile & Grading Scale (Super Admin OR Head Teacher within their school) */}
      {(isSuperAdmin || (isHeadTeacher && hasSchoolWorkspace)) && (
        <>
          {/* 4. Taarifa za Shule */}
          <SettingsGradientAccordion
            accent="school"
            title={t.settings.schoolTitle}
            expanded={Boolean(openSections.school)}
            onToggle={() => toggleSection('school')}
          >
            {!hasSchoolWorkspace ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {lang === 'sw'
                    ? 'Sajili au fungua shule ili kuhariri taarifa za shule na saini ya mkuu.'
                    : 'Register or open a school workspace to edit school profile details.'}
                </p>
                {onNavigateSchools && (
                  <button
                    type="button"
                    onClick={onNavigateSchools}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#026C52] to-[#10B981] px-4 py-2 text-xs font-bold text-white dark:text-[#032018] cursor-pointer"
                  >
                    {t.nav.schools}
                  </button>
                )}
              </div>
            ) : (
            <div>
              <p className="text-sm text-slate-600 dark:text-slate-300">{t.settings.schoolSub}</p>

              <div className="mt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1.5">
                  {lang === 'sw' ? 'Mwonekano Kwenye Matokeo:' : 'Results Header Preview:'}
                </p>
                <SchoolBanner
                  lang={lang}
                  settings={s}
                  classNameValue={state.ui.c}
                  examType={state.ui.e}
                  kipindi={state.ui.k}
                />
              </div>

              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <SearchableSelect
                  label={t.settings.region}
                  value={(s.mkoa || '').trim().toUpperCase()}
                  onChange={handleSchoolRegionChange}
                  options={regionOptions}
                  loading={loadingLocations}
                  placeholder={lang === 'sw' ? 'Chagua au tafuta mkoa...' : 'Select or search region...'}
                  searchPlaceholder={lang === 'sw' ? 'Tafuta mkoa (mf. MOROGORO)...' : 'Search region...'}
                  emptyText={lang === 'sw' ? 'Mkoa haujapatikana' : 'Region not found'}
                  allowCustom
                  lang={lang}
                />

                <SearchableSelect
                  label={
                    inferCouncilType(s.hal, s.councilType) === 'MANISPAA'
                      ? lang === 'sw'
                        ? 'Manispaa / Halmashauri'
                        : 'Municipality / Council'
                      : lang === 'sw'
                        ? 'Wilaya / Halmashauri'
                        : 'District / Council'
                  }
                  value={cleanCouncil}
                  onChange={handleSchoolDistrictChange}
                  options={districtOptions}
                  loading={loadingLocations}
                  placeholder={
                    s.mkoa
                      ? lang === 'sw'
                        ? 'Chagua au tafuta wilaya...'
                        : 'Select or search district...'
                      : lang === 'sw'
                        ? 'Chagua mkoa kwanza...'
                        : 'Select region first...'
                  }
                  searchPlaceholder={
                    lang === 'sw' ? 'Tafuta wilaya au halmashauri...' : 'Search district or council...'
                  }
                  emptyText={lang === 'sw' ? 'Wilaya haijapatikana' : 'District not found'}
                  allowCustom
                  lang={lang}
                />

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <span>{lang === 'sw' ? 'Aina ya Halmashauri' : 'Council Type'}</span>
                  <select
                    value={inferCouncilType(s.hal, s.councilType)}
                    onChange={(e) =>
                      updateField('councilType', e.target.value as CouncilKind)
                    }
                    className="h-10 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051412] px-3 text-sm font-semibold text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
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
                  label={t.settings.ward}
                  required
                  value={(s.kata || '').trim().toUpperCase()}
                  onChange={(val) => updateField('kata', val.trim().toUpperCase())}
                  options={wardOptions}
                  loading={loadingLocations}
                  placeholder={
                    s.mkoa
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
                  label={t.settings.schoolName}
                  value={(s.shule || '').trim().toUpperCase()}
                  onChange={handleSchoolNameSelect}
                  options={schoolNameOptions}
                  optionMeta={schoolCodeByName}
                  loading={loadingSchools}
                  placeholder={
                    s.mkoa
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

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <span>{t.settings.centerNo}</span>
                  <input
                    type="text"
                    value={s.regNo}
                    onChange={(e) => updateField('regNo', withUppercaseTarget(e))}
                    placeholder="Mfano: PS1103034"
                    className="h-10 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051412] px-3 text-sm font-mono uppercase placeholder:normal-case placeholder:font-sans text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <span>{t.settings.academicYear}</span>
                  <input
                    type="number"
                    value={s.mwaka}
                    onChange={(e) => updateField('mwaka', Number(e.target.value) || new Date().getFullYear())}
                    className="h-10 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051412] px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <span>{t.settings.headName}</span>
                  <input
                    type="text"
                    value={s.mkuu}
                    onChange={(e) => updateField('mkuu', withUppercaseTarget(e))}
                    className="h-10 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051412] px-3 text-sm uppercase text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                  />
                </label>

                <div className="sm:col-span-2 lg:col-span-3 grid grid-cols-1 lg:grid-cols-2 gap-3">
                  <SignatureInput
                    lang={lang}
                    label={t.settings.headSignatureLabel}
                    value={s.headSignature}
                    onChange={(val) => updateField('headSignature', val)}
                    helperText={t.reports.reusedNote}
                  />
                  <SignatureInput
                    lang={lang}
                    label={t.settings.schoolStampLabel}
                    value={s.schoolStamp}
                    onChange={(val) => updateField('schoolStamp', val)}
                    helperText={t.settings.schoolStampHelper}
                    hideDraw
                    maxWidth={360}
                    maxHeight={360}
                    uploadText={
                      lang === 'sw'
                        ? 'Chagua picha ya muhuri (PNG, JPG)'
                        : 'Choose stamp image (PNG, JPG)'
                    }
                    previewClassName="h-12 max-w-[120px] object-contain"
                  />
                </div>
              </div>
            </div>
            )}
          </SettingsGradientAccordion>

          {/* 4B. TAARIFA ZA RIPOTI (Closing/Opening Dates & Automated Grade A-E Comments) */}
          <SettingsGradientAccordion
            accent="reportSettings"
            title={lang === 'sw' ? 'TAARIFA ZA RIPOTI' : 'TAARIFA ZA RIPOTI (REPORT SETTINGS)'}
            expanded={Boolean(openSections.reportSettings)}
            onToggle={() => toggleSection('reportSettings')}
          >
            {!hasSchoolWorkspace ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {lang === 'sw'
                  ? 'Chagua au sajili shule kwanza ili kuweka tarehe za kufunga/kufungua shule na maoni ya otomatiki ya ripoti.'
                  : 'Select or register a school first to configure closing/reopening dates and automated report comments.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {/* Sub-accordion 1: Dates & Reopening Note */}
                <div className="rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50/70 dark:bg-[#061816] overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={openReportSub.dates}
                    onClick={() => toggleReportSub('dates')}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#0A2521] transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-extrabold uppercase tracking-wide text-[#0F2942] dark:text-emerald-200">
                      {lang === 'sw'
                        ? 'Tarehe & Ujumbe wa Kufungua Shule'
                        : 'Dates & Reopening Message'}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-500 dark:text-emerald-300 transition-transform duration-200 ${
                        openReportSub.dates ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {openReportSub.dates && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-200 dark:border-emerald-900/40 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        <CalendarDateInput
                          lang={lang}
                          label={lang === 'sw' ? 'Tarehe ya Kufunga Shule' : 'School Closing Date (Tarehe ya Kufunga Shule)'}
                          value={s.tareheKufunga || ''}
                          onChange={(val) => updateField('tareheKufunga', val)}
                          placeholder={lang === 'sw' ? 'Mfano: 04 JUNI 2026' : 'e.g. 04 JUNE 2026'}
                        />
                        <CalendarDateInput
                          lang={lang}
                          label={lang === 'sw' ? 'Tarehe ya Kufungua Shule' : 'School Reopening Date (Tarehe ya Kufungua Shule)'}
                          value={s.tareheKufungua || ''}
                          onChange={(val) => updateField('tareheKufungua', val)}
                          placeholder={lang === 'sw' ? 'Mfano: 12 JULAI 2026' : 'e.g. 12 JULY 2026'}
                        />
                        <CalendarDateInput
                          lang={lang}
                          label={t.settings.reportDate}
                          value={s.tareheYaRipoti || ''}
                          onChange={(val) => updateField('tareheYaRipoti', val)}
                          placeholder={lang === 'sw' ? 'Mfano: 04 JUNI 2026' : 'e.g. 04 JUNE 2026'}
                        />
                      </div>

                      <label className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                        <span>{t.settings.reopeningNoteLabel}</span>
                        <input
                          type="text"
                          value={s.reopeningNote || ''}
                          onChange={(e) => updateField('reopeningNote', withUppercaseTarget(e))}
                          placeholder={t.reports.defaultReopeningNote}
                          className="h-10 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051412] px-3 text-sm uppercase placeholder:normal-case text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* Sub-accordion 2: Class Teacher Automated Comments (A - E) */}
                <div className="rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50/70 dark:bg-[#061816] overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={openReportSub.teacherComments}
                    onClick={() => toggleReportSub('teacherComments')}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#0A2521] transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-extrabold uppercase tracking-wide text-[#026C52] dark:text-[#34D399]">
                      {lang === 'sw'
                        ? 'Maoni ya Mwalimu wa Darasa (A – E)'
                        : 'Class Teacher Comments (A – E)'}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-500 dark:text-emerald-300 transition-transform duration-200 ${
                        openReportSub.teacherComments ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {openReportSub.teacherComments && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-200 dark:border-emerald-900/40 space-y-2.5">
                      {(['A', 'B', 'C', 'D', 'E'] as GradeLetter[]).map((g) => (
                        <label
                          key={`tpl-t-${g}`}
                          className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                        >
                          <span>{lang === 'sw' ? `Daraja ${g}` : `Grade ${g}`}</span>
                          <input
                            type="text"
                            value={
                              s.teacherCommentTemplates?.[g] ??
                              DEFAULT_REPORT_COMMENT_TEMPLATES[g]
                            }
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              onUpdateSettings({
                                ...s,
                                teacherCommentTemplates: {
                                  ...DEFAULT_REPORT_COMMENT_TEMPLATES,
                                  ...(s.teacherCommentTemplates || {}),
                                  [g]: nextVal,
                                },
                              });
                            }}
                            className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051412] px-2.5 text-xs uppercase text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Sub-accordion 3: Head Teacher Automated Comments (A - E) */}
                <div className="rounded-xl border border-slate-200 dark:border-emerald-900/60 bg-slate-50/70 dark:bg-[#061816] overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={openReportSub.headComments}
                    onClick={() => toggleReportSub('headComments')}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-100/80 dark:hover:bg-[#0A2521] transition-colors cursor-pointer"
                  >
                    <span className="text-xs font-extrabold uppercase tracking-wide text-[#0F2942] dark:text-sky-300">
                      {lang === 'sw'
                        ? 'Maoni ya Mwalimu Mkuu (A – E)'
                        : 'Head Teacher Comments (A – E)'}
                    </span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 text-slate-500 dark:text-sky-300 transition-transform duration-200 ${
                        openReportSub.headComments ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {openReportSub.headComments && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-200 dark:border-emerald-900/40 space-y-2.5">
                      {(['A', 'B', 'C', 'D', 'E'] as GradeLetter[]).map((g) => (
                        <label
                          key={`tpl-h-${g}`}
                          className="flex flex-col gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                        >
                          <span>{lang === 'sw' ? `Daraja ${g}` : `Grade ${g}`}</span>
                          <input
                            type="text"
                            value={
                              s.headCommentTemplates?.[g] ??
                              DEFAULT_REPORT_COMMENT_TEMPLATES[g]
                            }
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              onUpdateSettings({
                                ...s,
                                headCommentTemplates: {
                                  ...DEFAULT_REPORT_COMMENT_TEMPLATES,
                                  ...(s.headCommentTemplates || {}),
                                  [g]: nextVal,
                                },
                              });
                            }}
                            className="h-9 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#051412] px-2.5 text-xs uppercase text-slate-900 dark:text-white focus:border-[#026C52] focus:outline-none"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Actions row */}
                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({
                        ...s,
                        teacherCommentTemplates: { ...DEFAULT_REPORT_COMMENT_TEMPLATES },
                        headCommentTemplates: { ...DEFAULT_REPORT_COMMENT_TEMPLATES },
                      });
                      onNotify(
                        lang === 'sw'
                          ? 'Maoni chaguo-msingi ya Daraja A–E yamerejeshwa.'
                          : 'Default Grade A–E comment templates restored.',
                        'success'
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-emerald-800 bg-white dark:bg-[#07201C] px-3 py-2 text-[11px] font-semibold text-slate-700 dark:text-emerald-200 hover:bg-slate-100 dark:hover:bg-[#0B2D27] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{lang === 'sw' ? 'Rudisha Chaguo-msingi' : 'Reset Defaults'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({
                        ...s,
                        teacherCommentTemplates: {
                          ...DEFAULT_REPORT_COMMENT_TEMPLATES,
                          ...(s.teacherCommentTemplates || {}),
                        },
                        headCommentTemplates: {
                          ...DEFAULT_REPORT_COMMENT_TEMPLATES,
                          ...(s.headCommentTemplates || {}),
                        },
                      });
                      onNotify(
                        lang === 'sw'
                          ? 'Taarifa za ripoti zimehifadhiwa kikamilifu.'
                          : 'Report settings saved successfully.',
                        'success'
                      );
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#026C52] hover:bg-[#01543f] px-4 py-2 text-xs font-bold text-white cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{lang === 'sw' ? 'Hifadhi Taarifa za Ripoti' : 'Save Report Settings'}</span>
                  </button>
                </div>
              </div>
            )}
          </SettingsGradientAccordion>

          {/* 5. Kiwango cha Alama na Madaraja */}
          <SettingsGradientAccordion
            accent="scale"
            title={t.settings.scaleTitle}
            expanded={Boolean(openSections.scale)}
            onToggle={() => toggleSection('scale')}
          >
            {!hasSchoolWorkspace ? (
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {lang === 'sw'
                  ? 'Chagua au sajili shule kwanza ili kuweka kiwango cha alama (/50 au /100) na madaraja A–E.'
                  : 'Select or register a school first to configure mark scale (/50 or /100) and grades A–E.'}
              </p>
            ) : (
            <div>
              {isHeadTeacher && (
                <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-300/70 dark:border-amber-500/35 bg-amber-50/85 dark:bg-amber-950/35 px-3.5 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-200">
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>{t.globalSettings.headTeacherLockedHint}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <p className="text-sm text-slate-600 dark:text-slate-300">{t.settings.scaleSub}</p>

                <div className="inline-flex rounded-xl border border-slate-200 dark:border-emerald-800/70 bg-slate-100 dark:bg-[#051814] p-1 gap-1 self-start">
                  <button
                    type="button"
                    disabled={!isSuperAdmin}
                    onClick={() => switchMaxMark(50)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                      s.maxMark === 50
                        ? 'bg-white dark:bg-[#10B981] text-[#0F2942] dark:text-[#032018] shadow-sm font-bold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    / 50
                  </button>
                  <button
                    type="button"
                    disabled={!isSuperAdmin}
                    onClick={() => switchMaxMark(100)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed ${
                      s.maxMark === 100
                        ? 'bg-white dark:bg-[#10B981] text-[#0F2942] dark:text-[#032018] shadow-sm font-bold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    / 100
                  </button>
                </div>
              </div>

              {(() => {
                const isAF = (s.gradeSystem || 'A-E') === 'A-F';
                const editableGrades: readonly ('A' | 'B' | 'C' | 'D' | 'E')[] = isAF
                  ? ['A', 'B', 'C', 'D', 'E']
                  : ['A', 'B', 'C', 'D'];
                const tailGrade = isAF ? 'F' : 'E';
                const tailBound = isAF
                  ? s.thresholds.E ?? Math.max(1, Math.floor(s.thresholds.D / 2))
                  : s.thresholds.D;
                return (
                  <div className="mt-5 grid grid-cols-2 sm:grid-cols-6 gap-3">
                    {editableGrades.map((g) => (
                      <label
                        key={g}
                        className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200"
                      >
                        <span>
                          {t.results.gradeLabel} {g} ({t.settings.startingFrom})
                        </span>
                        <input
                          type="number"
                          disabled={!isSuperAdmin}
                          value={
                            g === 'E'
                              ? s.thresholds.E ?? Math.max(1, Math.floor(s.thresholds.D / 2))
                              : s.thresholds[g]
                          }
                          onChange={(e) => updateThreshold(g, Number(e.target.value))}
                          className="h-10 rounded-lg border border-slate-300 px-3 text-sm font-mono tabular-nums text-slate-900 disabled:opacity-60 focus:border-[#026C52] focus:outline-none"
                        />
                      </label>
                    ))}
                    <div className="flex flex-col gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      <span>{t.results.gradeLabel} {tailGrade}</span>
                      <div className="h-10 rounded-lg border border-slate-200 dark:border-emerald-900/60 bg-slate-50 dark:bg-[#061311] px-3 flex items-center text-sm font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        0 – {Math.max(0, tailBound - 1)}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="mt-6 pt-5 border-t border-slate-200 dark:border-emerald-900/50">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{t.settings.passDTitle}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{t.settings.passDSub}</p>
                <div className="mt-3 flex flex-wrap gap-3">
                  {CLASSES.map((cls) => {
                    const checked = s.dM.includes(cls);
                    return (
                      <label
                        key={cls}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${
                          isSuperAdmin ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'
                        } ${
                          checked
                            ? 'border-[#026C52] dark:border-emerald-400/70 bg-emerald-50/70 dark:bg-emerald-950/50 text-[#0F2942] dark:text-emerald-200'
                            : 'border-slate-200 dark:border-emerald-900/50 bg-white dark:bg-[#061311] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#0B221D]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!isSuperAdmin}
                          checked={checked}
                          onChange={(e) => toggleClassPassD(cls, e.target.checked)}
                          className="h-4 w-4 accent-[#10B981]"
                        />
                        <span>
                          {t.context.classPrefix} {cls}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
            )}
          </SettingsGradientAccordion>
        </>
      )}

      {/* 6. Nakala ya Akiba (Backup) na Rejesha (Super Admin ONLY) */}
      {isSuperAdmin && (
        <SettingsGradientAccordion
          accent="backup"
          title={t.settings.backupTitle}
          expanded={Boolean(openSections.backup)}
          onToggle={() => toggleSection('backup')}
        >
          {!hasSchoolWorkspace ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {lang === 'sw'
                ? 'Chagua au sajili shule kwanza ili kupakua au kurejesha nakala ya akiba (JSON).'
                : 'Select or register a school first to download or restore JSON backups.'}
            </p>
          ) : (
          <div>
            <p className="text-sm text-slate-600 dark:text-slate-300">{t.settings.backupSub}</p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleDownloadBackup}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#026C52] to-[#10B981] px-4 py-2.5 text-sm font-bold text-white dark:text-[#032018] hover:brightness-110 transition-all cursor-pointer"
              >
                <Download className="h-4 w-4" />
                {t.settings.downloadBackup}
              </button>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-emerald-800/70 bg-white dark:bg-[#081E1A] px-4 py-2.5 text-sm font-semibold text-slate-700 dark:text-emerald-200 hover:bg-slate-50 dark:hover:bg-[#0C2924] transition-colors cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                {t.settings.restoreBackup}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreFile}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-300 dark:border-rose-500/50 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-sm font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/55 transition-colors ml-auto cursor-pointer"
              >
                <Trash2 className="h-4 w-4" />
                {t.settings.resetAll}
              </button>
            </div>

            {state.lastSaved && (
              <p className="mt-4 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" />
                <span>
                  {t.settings.lastSaved}: {new Date(state.lastSaved).toLocaleString()}
                </span>
              </p>
            )}
          </div>
          )}
        </SettingsGradientAccordion>
      )}

      {/* 6b. Audit Log (Kumbukumbu ya Mabadiliko) for Super Admin & Head Teacher */}
      {(isSuperAdmin || isHeadTeacher) && (
        <SettingsGradientAccordion
          accent="auditLog"
          title={lang === 'sw' ? 'Kumbukumbu ya Mabadiliko (Audit Log)' : 'Change History (Audit Log)'}
          expanded={Boolean(openSections.auditLog)}
          onToggle={() => toggleSection('auditLog')}
        >
          {openSections.auditLog && (
            <AuditLogPanel
              token={authToken}
              lang={lang}
              isSuperAdmin={isSuperAdmin}
              activeSchoolId={activeSchoolId}
              schools={schools}
            />
          )}
        </SettingsGradientAccordion>
      )}

      {/* 7. Account Password / Security Section (Staff / Non-Super-Admin) */}
      {!isSuperAdmin && renderSecurityAccordion()}

      <ConfirmModal
        open={confirmReset}
        lang={lang}
        title={t.settings.resetAll}
        message={
          lang === 'sw'
            ? 'Wanafunzi wote, masomo, na alama vitafutwa kabisa.'
            : 'All students, subjects, and marks will be permanently cleared.'
        }
        confirmLabel={t.common.delete}
        danger={true}
        onConfirm={() => {
          setConfirmReset(false);
          onResetAll();
        }}
        onCancel={() => setConfirmReset(false)}
      />

      <ConfirmModal
        open={Boolean(deleteStaffTarget)}
        lang={lang}
        title={t.common.delete}
        message={
          deleteStaffTarget
            ? lang === 'sw'
              ? `Akaunti ya "${deleteStaffTarget.fullName}" (${deleteStaffTarget.username}) itafutwa.`
              : `Account "${deleteStaffTarget.fullName}" (${deleteStaffTarget.username}) will be removed.`
            : ''
        }
        confirmLabel={t.common.delete}
        danger={true}
        onConfirm={() => {
          const target = deleteStaffTarget;
          setDeleteStaffTarget(null);
          if (target) void handleDeleteStaffUser(target);
        }}
        onCancel={() => setDeleteStaffTarget(null)}
      />
    </div>
  );
};
