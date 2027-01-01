import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import QRCode from 'qrcode';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const IS_VERCEL = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const DATA_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : IS_VERCEL
    ? path.join(os.tmpdir(), 'robema-data')
    : path.resolve(process.cwd(), '.data');
const SCHOOLS_DIR = path.resolve(DATA_DIR, 'schools');
const AUTH_FILE = path.join(DATA_DIR, 'admin-auth.json');
const BRANDING_FILE = path.join(DATA_DIR, 'branding.json');
const WEBSITE_SETTINGS_FILE = path.join(DATA_DIR, 'website-settings.json');
const LIBRARY_FILES_DIR = path.resolve(DATA_DIR, 'library-files');
const LIBRARY_FILES_INDEX = path.join(LIBRARY_FILES_DIR, 'index.json');
const MEDIA_IMAGES_DIR = path.resolve(DATA_DIR, 'media');
const SCHOOLS_INDEX_FILE = path.join(DATA_DIR, 'schools-index.json');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const CLOUD_OWNER_FILE = path.join(DATA_DIR, 'cloud-owner.json');
const USER_PREFS_FILE = path.join(DATA_DIR, 'user-preferences.json');
const SESSION_SECRET_FILE = path.join(DATA_DIR, 'session-secret.key');
const REVOKED_TOKENS_FILE = path.join(DATA_DIR, 'revoked-tokens.json');
const TRASHED_SCHOOLS_FILE = path.join(DATA_DIR, 'trashed-schools.json');
const PERMANENT_DELETED_SCHOOLS_FILE = path.join(DATA_DIR, 'deleted-permanent.json');
const GLOBAL_SETTINGS_FILE = path.join(DATA_DIR, 'global-settings.json');
const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');
const AUDIT_DIR = path.resolve(DATA_DIR, 'audit');
const SYNC_STATUS_FILE = path.join(DATA_DIR, 'sync-status.json');
const USERS_BACKUP_FILE = path.join(BACKUPS_DIR, 'users.latest.json');
const SCHOOLS_BACKUP_FILE = path.join(BACKUPS_DIR, 'schools-index.latest.json');
const AUTH_BACKUP_FILE = path.join(BACKUPS_DIR, 'admin-auth.latest.json');
const MAX_AUDIT_ENTRIES_PER_SCOPE = 500;

const SESSION_COOKIE_NAME = 'robema_session';
const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days persistent session
const VALID_CLASSES = ['Awali', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII'] as const;
const PRIMARY_SYSTEM_OWNER_EMAIL = 'gmkolokoti2016@gmail.com';

function loadOrCreateSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) return envSecret;
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(SESSION_SECRET_FILE)) {
      const stored = fs.readFileSync(SESSION_SECRET_FILE, 'utf8').trim();
      if (stored.length >= 32) return stored;
    }
    const generated = crypto.randomBytes(48).toString('hex');
    fs.writeFileSync(SESSION_SECRET_FILE, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(48).toString('hex');
  }
}

const SESSION_SECRET = loadOrCreateSessionSecret();

type UserRole = 'super_admin' | 'head_teacher' | 'class_teacher' | 'subject_teacher';
type StaffRole = Exclude<UserRole, 'super_admin'>;

interface StoredAdminAuth {
  username: string;
  phone?: string;
  salt: string;
  passwordHash: string;
  createdAt?: string;
  updatedAt: string;
  lastLoginAt?: string;
  overrodeEnv?: boolean;
  envFingerprint?: string;
}

interface StoredBranding {
  systemName?: string;
  systemLogo?: string;
  sidebarLinksEnabled?: boolean;
  supportPhone?: string;
  supportWhatsApp?: string;
  supportEmail?: string;
  supportNote?: string;
  pwaIcon192?: string;
  pwaIcon512?: string;
  pwaMaskable512?: string;
  appleTouch180?: string;
  logoHash?: string;
  updatedAt?: string;
}

type GradeScaleMode = 'A-E' | 'A-F';
type ExamLifecycleStatus = 'Draft' | 'Locked' | 'Published';
type ExamTypeKey = 'wiki' | 'mwezi' | 'm1' | 'm2' | 'nusu' | 'mock';

interface GlobalSystemSettingsRecord {
  maxMark: 50 | 100;
  gradeSystem: GradeScaleMode;
  thresholds50: { A: number; B: number; C: number; D: number; E?: number };
  thresholds100: { A: number; B: number; C: number; D: number; E?: number };
  enabledExamTypes: ExamTypeKey[];
  allowHeadTeacherSms?: boolean;
  allowExamWeighting?: boolean;
  allowHeadTeacherAnnouncements?: boolean;
  updatedAt: string;
  updatedBy?: string;
}

interface SchoolRecord {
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
}

interface TrashedSchoolEntry {
  school: SchoolRecord;
  state: SchoolStatePayload | null;
  users: StaffUserRecord[];
  deletedAt: string;
}

interface StaffUserRecord {
  id: string;
  schoolId: string;
  school_id?: string;
  username: string;
  fullName: string;
  phone?: string;
  role: StaffRole;
  assignedClasses: string[];
  assignedSubjects: string[];
  subjectAssignments?: Record<string, string[]>;
  homeroomClasses?: string[];
  canEnterMarks: boolean;
  mustChangePassword?: boolean;
  active: boolean;
  salt: string;
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
  lastLoginAt?: string;
  signature?: string;
}

interface SessionIdentity {
  id: string;
  username: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  schoolId: string | null;
  school_id?: string | null;
  schoolName?: string;
  assignedClasses: string[];
  assignedSubjects: string[];
  subjectAssignments?: Record<string, string[]>;
  homeroomClasses?: string[];
  canEnterMarks: boolean;
  mustChangePassword?: boolean;
  viaEnv: boolean;
}

interface AuthenticatedRequest extends Request {
  authUser?: SessionIdentity;
}

interface ExamLifecycleRecord {
  school_id?: string;
  status: ExamLifecycleStatus;
  deadlineAt?: string;
  updatedAt: string;
  updatedBy?: string;
  updatedByName?: string;
  role?: UserRole;
}

interface SchoolStatePayload {
  version: number;
  school_id?: string;
  set: {
    hal: string;
    councilType?: 'WILAYA' | 'MANISPAA';
    mkoa: string;
    kata?: string;
    shule: string;
    regNo: string;
    mkuu: string;
    tareheKufungua: string;
    tareheKufunga?: string;
    tareheYaRipoti?: string;
    reopeningNote?: string;
    schoolLogo?: string;
    systemLogo?: string;
    headSignature?: string;
    schoolStamp?: string;
    teacherNames?: Record<string, string>;
    teacherSignatures?: Record<string, string>;
    teacherCommentTemplates?: Record<string, string>;
    headCommentTemplates?: Record<string, string>;
    mwaka: number;
    maxMark: 50 | 100;
    gradeSystem?: GradeScaleMode;
    thresholds: { A: number; B: number; C: number; D: number; E?: number };
    dM: string[];
  };
  subj: { id: string; school_id?: string; name: string; shortName: string; classes?: string[] }[];
  stu: {
    id: number;
    school_id?: string;
    regNo?: string;
    n: string;
    x: string;
    c: string;
    phone?: string;
  }[];
  marks: Record<string, Record<string, Record<string, number>>>;
  remarks: Record<string, Record<string, Record<string, string>>>;
  examStatuses?: Record<string, ExamLifecycleRecord>;
  ui: { p: string; c: string; e: string; k: string; s: number; all: boolean };
  nid: number;
  lastSaved?: string;
}

function ensureDataDirs() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(SCHOOLS_DIR)) {
    fs.mkdirSync(SCHOOLS_DIR, { recursive: true });
  }
  if (!fs.existsSync(BACKUPS_DIR)) {
    fs.mkdirSync(BACKUPS_DIR, { recursive: true });
  }
  if (!fs.existsSync(AUDIT_DIR)) {
    fs.mkdirSync(AUDIT_DIR, { recursive: true });
  }
}

function atomicWriteJsonFile(filePath: string, payload: string, backupPath?: string) {
  ensureDataDirs();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString('hex')}.tmp`;
  fs.writeFileSync(tmpPath, payload, { mode: 0o600 });
  fs.renameSync(tmpPath, filePath);
  if (backupPath) {
    try {
      const bTmp = `${backupPath}.${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString('hex')}.tmp`;
      fs.writeFileSync(bTmp, payload, { mode: 0o600 });
      fs.renameSync(bTmp, backupPath);
    } catch {
      // Keep primary write even if secondary mirror write fails
    }
  }
}

function readJsonFileWithBackup<T>(
  filePath: string,
  backupPath: string | undefined,
  validator: (parsed: unknown) => T | null,
  fallback: T
): T {
  const tryLoad = (p: string): T | null => {
    try {
      if (!fs.existsSync(p)) return null;
      const raw = fs.readFileSync(p, 'utf8');
      if (!raw || !raw.trim()) return null;
      return validator(JSON.parse(raw));
    } catch {
      return null;
    }
  };
  const primary = tryLoad(filePath);
  if (primary !== null) return primary;
  if (backupPath) {
    const recovered = tryLoad(backupPath);
    if (recovered !== null) {
      try {
        atomicWriteJsonFile(filePath, JSON.stringify(recovered, null, 2));
        console.warn(`[AUTO-RECOVERY] Restored ${path.basename(filePath)} from backup mirror.`);
      } catch {
        // Ignore self-heal write failure
      }
      return recovered;
    }
  }
  return fallback;
}

function isValidSchoolId(id: string): boolean {
  return /^[a-z0-9][a-z0-9_-]{2,48}$/.test(id);
}

function resolveSchoolStateFile(schoolId: string): string | null {
  if (!isValidSchoolId(schoolId)) return null;
  const resolved = path.resolve(SCHOOLS_DIR, `${schoolId}.json`);
  if (!resolved.startsWith(SCHOOLS_DIR + path.sep)) return null;
  return resolved;
}

function hashPassword(password: string, saltHex?: string): { salt: string; hash: string } {
  const salt = saltHex || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived };
}

function safeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyHash(password: string, salt: string, storedHex: string): boolean {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(storedHex, 'hex');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function normalizeEmailInput(email: string): string {
  return (email || '')
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u00A0]/g, '')
    .replace(/\s+/g, '')
    .replace(/^@+/, '')
    .toLowerCase();
}

function normalizeLoginIdentifier(identifier: string): string {
  return (identifier || '')
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u00A0]/g, '')
    .replace(/\s+/g, '')
    .replace(/^@+/, '')
    .toLowerCase();
}

function verifyPasswordCandidates(password: string, salt: string, storedHex: string): boolean {
  if (!password) return false;
  if (verifyHash(password, salt, storedHex)) return true;
  const trimmed = password.trim();
  if (trimmed.length > 0 && trimmed !== password && verifyHash(trimmed, salt, storedHex)) {
    return true;
  }
  const noInvisibles = password.replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '').trim();
  if (
    noInvisibles.length > 0 &&
    noInvisibles !== password &&
    noInvisibles !== trimmed &&
    verifyHash(noInvisibles, salt, storedHex)
  ) {
    return true;
  }
  return false;
}

function readStoredAdmin(): StoredAdminAuth | null {
  return readJsonFileWithBackup<StoredAdminAuth | null>(
    AUTH_FILE,
    AUTH_BACKUP_FILE,
    (parsed) => {
      const p = parsed as StoredAdminAuth | null;
      return p && p.username && p.salt && p.passwordHash ? p : null;
    },
    null
  );
}

function writeStoredAdmin(record: StoredAdminAuth) {
  atomicWriteJsonFile(AUTH_FILE, JSON.stringify(record, null, 2), AUTH_BACKUP_FILE);
}

function computeEnvFingerprint(envCreds: { username: string; password: string } | null): string {
  if (!envCreds) return '';
  return computeCredentialVersion(`${envCreds.username.toLowerCase()}:${envCreds.password}`);
}

function getEffectiveStoredAdmin(): StoredAdminAuth | null {
  const stored = readStoredAdmin();
  if (!stored) return null;
  const envCreds = getEnvCredentials();
  if (!envCreds) return stored;
  if (stored.overrodeEnv && stored.envFingerprint && stored.envFingerprint === computeEnvFingerprint(envCreds)) {
    return stored;
  }
  return null;
}

let envAdminLastLoginAt = '';

function recordSuperAdminLastLogin(): string {
  const nowIso = new Date().toISOString();
  envAdminLastLoginAt = nowIso;
  const effective = getEffectiveStoredAdmin();
  const target = effective || (!getEnvCredentials() ? readStoredAdmin() : null);
  if (target) {
    writeStoredAdmin({
      ...target,
      createdAt: target.createdAt || target.updatedAt || nowIso,
      lastLoginAt: nowIso,
    });
  }
  return nowIso;
}

function recordStaffLastLogin(userId: string): string {
  const nowIso = new Date().toISOString();
  const users = readUsers();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx >= 0) {
    users[idx] = {
      ...users[idx],
      lastLoginAt: nowIso,
    };
    writeUsers(users);
  }
  return nowIso;
}

interface StoredCloudOwner {
  uid: string;
  email: string;
  linkedAt: string;
}

function readCloudOwner(): StoredCloudOwner | null {
  try {
    if (!fs.existsSync(CLOUD_OWNER_FILE)) return null;
    const raw = JSON.parse(fs.readFileSync(CLOUD_OWNER_FILE, 'utf8')) as StoredCloudOwner;
    if (raw && typeof raw.uid === 'string' && typeof raw.email === 'string') {
      return raw;
    }
  } catch {
    // ignore
  }
  return null;
}

function writeCloudOwner(owner: StoredCloudOwner) {
  ensureDataDirs();
  fs.writeFileSync(CLOUD_OWNER_FILE, JSON.stringify(owner, null, 2), { mode: 0o600 });
}

function getFirebaseProjectId(): string {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
      if (cfg?.projectId && typeof cfg.projectId === 'string') {
        return cfg.projectId.trim();
      }
    }
  } catch {
    // ignore
  }
  return process.env.FIREBASE_PROJECT_ID?.trim() || 'thin-exchange-s14dk';
}

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function fetchGoogleSecureTokenCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (cachedGoogleCerts && cachedGoogleCerts.expiresAt > now) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error(`Failed to fetch Firebase public keys (${resp.status})`);
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cc = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cc.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Math.max(60, Number(maxAgeMatch[1])) * 1000 : 3600 * 1000;
  cachedGoogleCerts = { certs, expiresAt: now + maxAgeMs };
  return certs;
}

async function verifyFirebaseIdToken(
  idToken: string
): Promise<{ uid: string; email: string } | null> {
  if (typeof idToken !== 'string') return null;
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  };
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    payload.sub.length > 128 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300 ||
    payload.email_verified !== true ||
    typeof payload.email !== 'string' ||
    !isValidEmail(payload.email)
  ) {
    return null;
  }

  let certs = await fetchGoogleSecureTokenCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    cachedGoogleCerts = null;
    certs = await fetchGoogleSecureTokenCerts();
    certPem = certs[header.kid];
  }
  if (!certPem) return null;

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = Buffer.from(sigB64, 'base64url');
  if (!verifier.verify(certPem, sigBuf)) {
    return null;
  }

  return {
    uid: payload.sub,
    email: payload.email.trim().toLowerCase(),
  };
}

async function verifyFirebasePhoneIdToken(
  idToken: string
): Promise<{ uid: string; phoneNumber: string } | null> {
  if (typeof idToken !== 'string') return null;
  const parts = idToken.trim().split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: {
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    phone_number?: string;
  };
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    return null;
  }

  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  if (
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    typeof payload.sub !== 'string' ||
    payload.sub.length === 0 ||
    payload.sub.length > 128 ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 300 ||
    typeof payload.phone_number !== 'string' ||
    !/^\+\d{9,15}$/.test(payload.phone_number.trim())
  ) {
    return null;
  }

  let certs = await fetchGoogleSecureTokenCerts();
  let certPem = certs[header.kid];
  if (!certPem) {
    cachedGoogleCerts = null;
    certs = await fetchGoogleSecureTokenCerts();
    certPem = certs[header.kid];
  }
  if (!certPem) return null;

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const sigBuf = Buffer.from(sigB64, 'base64url');
  if (!verifier.verify(certPem, sigBuf)) {
    return null;
  }

  return {
    uid: payload.sub,
    phoneNumber: payload.phone_number.trim(),
  };
}

function readBranding(): StoredBranding {
  try {
    if (!fs.existsSync(BRANDING_FILE)) return {};
    return JSON.parse(fs.readFileSync(BRANDING_FILE, 'utf8')) as StoredBranding;
  } catch {
    return {};
  }
}

function writeBranding(branding: StoredBranding) {
  ensureDataDirs();
  fs.writeFileSync(BRANDING_FILE, JSON.stringify(branding, null, 2), { mode: 0o600 });
}

function computeLogoHash(dataUrl: string): string {
  return crypto.createHash('sha256').update(dataUrl).digest('hex').slice(0, 12);
}

function parseImageDataUrl(
  dataUrl: string | undefined
): { buffer: Buffer; mime: string; width?: number; height?: number } | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) return null;
  let width: number | undefined;
  let height: number | undefined;
  if (
    mime === 'image/png' &&
    buffer.length >= 24 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    width = buffer.readUInt32BE(16);
    height = buffer.readUInt32BE(20);
  }
  return { buffer, mime, width, height };
}

const DEFAULT_SYSTEM_NAME = 'ROBEMA MFUMO';

function sanitizeSystemName(raw: unknown): string {
  if (typeof raw !== 'string') return DEFAULT_SYSTEM_NAME;
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 40);
  return cleaned || DEFAULT_SYSTEM_NAME;
}

function sanitizeSupportPhoneField(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u00A0]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 32);
}

function sanitizeSupportEmailField(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u00A0]/g, '')
    .replace(/\s+/g, '')
    .replace(/^@+/, '')
    .toLowerCase()
    .slice(0, 160);
}

function sanitizeSupportNoteField(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, 200);
}

interface EffectiveBranding {
  systemName: string;
  systemLogo: string;
  sidebarLinksEnabled: boolean;
  supportPhone: string;
  supportWhatsApp: string;
  supportEmail: string;
  supportNote: string;
  logoHash: string;
  pwaIcon192?: string;
  pwaIcon512?: string;
  pwaMaskable512?: string;
  appleTouch180?: string;
  hasPreRenderedIcons: boolean;
}

function getEffectiveBranding(): EffectiveBranding {
  const branding = readBranding();
  const systemName = sanitizeSystemName(branding.systemName);
  const sidebarLinksEnabled = branding.sidebarLinksEnabled !== false;
  const supportPhone = sanitizeSupportPhoneField(branding.supportPhone);
  const supportWhatsApp = sanitizeSupportPhoneField(branding.supportWhatsApp);
  const supportEmail = sanitizeSupportEmailField(branding.supportEmail);
  const supportNote = sanitizeSupportNoteField(branding.supportNote);

  if (typeof branding.systemLogo === 'string' && branding.systemLogo.startsWith('data:image/')) {
    const logoHash = branding.logoHash || computeLogoHash(branding.systemLogo);
    const hasPreRenderedIcons = Boolean(
      branding.pwaIcon192 &&
        branding.pwaIcon512 &&
        branding.pwaMaskable512 &&
        branding.appleTouch180 &&
        branding.logoHash === logoHash
    );
    return {
      systemName,
      systemLogo: branding.systemLogo,
      sidebarLinksEnabled,
      supportPhone,
      supportWhatsApp,
      supportEmail,
      supportNote,
      logoHash,
      pwaIcon192: branding.pwaIcon192,
      pwaIcon512: branding.pwaIcon512,
      pwaMaskable512: branding.pwaMaskable512,
      appleTouch180: branding.appleTouch180,
      hasPreRenderedIcons,
    };
  }

  // If the admin explicitly reset to default logo, do not fall back to a school logo
  if (branding.updatedAt && branding.systemLogo === '') {
    return {
      systemName,
      systemLogo: '',
      sidebarLinksEnabled,
      supportPhone,
      supportWhatsApp,
      supportEmail,
      supportNote,
      logoHash: '',
      hasPreRenderedIcons: false,
    };
  }

  return {
    systemName,
    systemLogo: '',
    sidebarLinksEnabled,
    supportPhone,
    supportWhatsApp,
    supportEmail,
    supportNote,
    logoHash: '',
    hasPreRenderedIcons: false,
  };
}

function readSchoolsIndex(): SchoolRecord[] {
  const res = readJsonFileWithBackup<{ schools?: SchoolRecord[] } | null>(
    SCHOOLS_INDEX_FILE,
    SCHOOLS_BACKUP_FILE,
    (parsed) => {
      const p = parsed as { schools?: SchoolRecord[] } | null;
      return p && Array.isArray(p.schools) ? p : null;
    },
    null
  );
  return Array.isArray(res?.schools) ? res.schools : [];
}

function writeSchoolsIndex(schools: SchoolRecord[]) {
  atomicWriteJsonFile(SCHOOLS_INDEX_FILE, JSON.stringify({ schools }, null, 2), SCHOOLS_BACKUP_FILE);
}

function readUsers(): StaffUserRecord[] {
  const res = readJsonFileWithBackup<{ users?: StaffUserRecord[] } | null>(
    USERS_FILE,
    USERS_BACKUP_FILE,
    (parsed) => {
      const p = parsed as { users?: StaffUserRecord[] } | null;
      return p && Array.isArray(p.users) ? p : null;
    },
    null
  );
  return Array.isArray(res?.users) ? res.users : [];
}

function writeUsers(users: StaffUserRecord[]) {
  atomicWriteJsonFile(USERS_FILE, JSON.stringify({ users }, null, 2), USERS_BACKUP_FILE);
}

function readTrashedSchools(): TrashedSchoolEntry[] {
  try {
    if (!fs.existsSync(TRASHED_SCHOOLS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(TRASHED_SCHOOLS_FILE, 'utf8')) as {
      trashed?: TrashedSchoolEntry[];
    };
    return Array.isArray(parsed?.trashed) ? parsed.trashed : [];
  } catch {
    return [];
  }
}

function writeTrashedSchools(trashed: TrashedSchoolEntry[]) {
  ensureDataDirs();
  fs.writeFileSync(TRASHED_SCHOOLS_FILE, JSON.stringify({ trashed }, null, 2), { mode: 0o600 });
}

function readPermanentDeletedSchoolIds(): string[] {
  try {
    if (!fs.existsSync(PERMANENT_DELETED_SCHOOLS_FILE)) return [];
    const parsed = JSON.parse(fs.readFileSync(PERMANENT_DELETED_SCHOOLS_FILE, 'utf8')) as {
      schoolIds?: unknown[];
    };
    if (!Array.isArray(parsed?.schoolIds)) return [];
    return parsed.schoolIds.filter((id): id is string => typeof id === 'string' && isValidSchoolId(id));
  } catch {
    return [];
  }
}

function writePermanentDeletedSchoolIds(schoolIds: string[]) {
  ensureDataDirs();
  const unique = Array.from(new Set(schoolIds.filter((id) => isValidSchoolId(id)))).slice(-500);
  fs.writeFileSync(PERMANENT_DELETED_SCHOOLS_FILE, JSON.stringify({ schoolIds: unique }, null, 2), {
    mode: 0o600,
  });
}

function addPermanentDeletedSchoolId(schoolId: string) {
  if (!isValidSchoolId(schoolId)) return;
  const existing = readPermanentDeletedSchoolIds();
  if (!existing.includes(schoolId)) {
    writePermanentDeletedSchoolIds([...existing, schoolId]);
  }
}

function removePermanentDeletedSchoolId(schoolId: string) {
  const existing = readPermanentDeletedSchoolIds();
  if (existing.includes(schoolId)) {
    writePermanentDeletedSchoolIds(existing.filter((id) => id !== schoolId));
  }
}

function buildDefaultCurriculumSubjects(): SchoolStatePayload['subj'] {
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
    { id: 'sub_curr_awali_4', name: 'KUHUSIANA', shortName: 'KUHU', classes: ['Awali'] },
    { id: 'sub_curr_awali_5', name: 'KUTUNZA AFYA NA MAZINGIRA', shortName: 'KAFM', classes: ['Awali'] },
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
    { id: 'sub_curr_sayansi', name: 'SAYANSI', shortName: 'SAY', classes: ['III', 'IV', 'V', 'VI'] },
    { id: 'sub_curr_sayansi_tek', name: 'SAYANSI NA TEKNOLOJIA', shortName: 'SAYT', classes: ['VII'] },
    { id: 'sub_curr_maarifa', name: 'MAARIFA YA JAMII', shortName: 'MJ', classes: ['VII'] },
    { id: 'sub_curr_uraia', name: 'URAIA NA MAADILI', shortName: 'UM', classes: ['VII'] },
    { id: 'sub_curr_stadi', name: 'STADI ZA KAZI', shortName: 'SK', classes: ['VII'] },
    {
      id: 'sub_curr_sanaa',
      name: 'SANAA NA MICHEZO',
      shortName: 'SM',
      classes: ['I', 'II', 'III', 'IV', 'V', 'VI'],
    },
    { id: 'sub_curr_afya', name: 'AFYA NA MAZINGIRA', shortName: 'AM', classes: ['I', 'II'] },
  ];
}

const VALID_EXAM_TYPES: ExamTypeKey[] = ['wiki', 'mwezi', 'm1', 'm2', 'nusu', 'mock'];

function getDefaultGlobalSettings(): GlobalSystemSettingsRecord {
  return {
    maxMark: 50,
    gradeSystem: 'A-E',
    thresholds50: { A: 41, B: 31, C: 21, D: 11, E: 5 },
    thresholds100: { A: 81, B: 61, C: 41, D: 21, E: 11 },
    enabledExamTypes: [...VALID_EXAM_TYPES],
    allowHeadTeacherSms: false,
    allowExamWeighting: false,
    allowHeadTeacherAnnouncements: false,
    updatedAt: new Date().toISOString(),
    updatedBy: 'system',
  };
}

function sanitizeThresholds(
  raw: unknown,
  fallback: { A: number; B: number; C: number; D: number; E?: number }
) {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const r = raw as Record<string, unknown>;
  const num = (v: unknown, def: number) =>
    typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? Math.round(v) : def;
  return {
    A: num(r.A, fallback.A),
    B: num(r.B, fallback.B),
    C: num(r.C, fallback.C),
    D: num(r.D, fallback.D),
    E: num(r.E, fallback.E ?? 5),
  };
}

function readGlobalSettings(): GlobalSystemSettingsRecord {
  const def = getDefaultGlobalSettings();
  try {
    if (!fs.existsSync(GLOBAL_SETTINGS_FILE)) return def;
    const raw = JSON.parse(fs.readFileSync(GLOBAL_SETTINGS_FILE, 'utf8')) as Partial<GlobalSystemSettingsRecord>;
    const maxMark: 50 | 100 = raw?.maxMark === 100 ? 100 : 50;
    const gradeSystem: GradeScaleMode = raw?.gradeSystem === 'A-F' ? 'A-F' : 'A-E';
    const validSet = new Set<string>(VALID_EXAM_TYPES);
    const enabled = Array.isArray(raw?.enabledExamTypes)
      ? Array.from(
          new Set(
            raw.enabledExamTypes.filter((e): e is ExamTypeKey => typeof e === 'string' && validSet.has(e))
          )
        )
      : [...VALID_EXAM_TYPES];
    return {
      maxMark,
      gradeSystem,
      thresholds50: sanitizeThresholds(raw?.thresholds50, def.thresholds50),
      thresholds100: sanitizeThresholds(raw?.thresholds100, def.thresholds100),
      enabledExamTypes: enabled.length > 0 ? enabled : [...VALID_EXAM_TYPES],
      allowHeadTeacherSms: Boolean(raw?.allowHeadTeacherSms),
      allowExamWeighting: Boolean(raw?.allowExamWeighting),
      allowHeadTeacherAnnouncements: Boolean(raw?.allowHeadTeacherAnnouncements),
      updatedAt: typeof raw?.updatedAt === 'string' ? raw.updatedAt : def.updatedAt,
      updatedBy: typeof raw?.updatedBy === 'string' ? raw.updatedBy : def.updatedBy,
    };
  } catch {
    return def;
  }
}

function writeGlobalSettings(settings: GlobalSystemSettingsRecord) {
  ensureDataDirs();
  fs.writeFileSync(GLOBAL_SETTINGS_FILE, JSON.stringify(settings, null, 2), { mode: 0o600 });
}

function createInitialSchoolState(school: SchoolRecord, headName = ''): SchoolStatePayload {
  const globalSet = readGlobalSettings();
  const thresholds =
    globalSet.maxMark === 100 ? { ...globalSet.thresholds100 } : { ...globalSet.thresholds50 };
  return {
    version: 2,
    school_id: school.id,
    set: {
      hal: school.council,
      mkoa: school.region,
      kata: school.ward || '',
      shule: school.name,
      regNo: school.regNo,
      mkuu: headName,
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
      teacherCommentTemplates: {},
      headCommentTemplates: {},
      mwaka: new Date().getFullYear(),
      maxMark: globalSet.maxMark,
      gradeSystem: globalSet.gradeSystem,
      thresholds,
      dM: ['IV'],
    },
    subj: buildDefaultCurriculumSubjects().map((s) => ({ ...s, school_id: school.id })),
    stu: [],
    marks: {},
    remarks: {},
    examStatuses: {},
    ui: { p: 'dash', c: 'VII', e: 'mwezi', k: '', s: 0, all: false },
    nid: 1,
    lastSaved: new Date().toISOString(),
  };
}

function normalizeSchoolSubj(
  subj: SchoolStatePayload['subj'] | undefined,
  schoolId?: string
): SchoolStatePayload['subj'] {
  if (!Array.isArray(subj)) return [];
  return subj.map((sub, idx) => {
    const cleanName = typeof sub?.name === 'string' ? sub.name.trim().toUpperCase() : '';
    const cleanShort = typeof sub?.shortName === 'string' ? sub.shortName.trim().toUpperCase() : '';
    return {
      ...sub,
      ...(schoolId ? { school_id: schoolId } : {}),
      id: typeof sub?.id === 'string' && sub.id.trim() ? sub.id : `sub_${idx + 1}`,
      name: cleanName || `SOMO ${idx + 1}`,
      shortName: cleanShort || (cleanName ? cleanName.slice(0, 4) : `S${idx + 1}`),
    };
  });
}

function stampSchoolIdOnState(state: SchoolStatePayload, schoolId: string): SchoolStatePayload {
  const stampedStu = Array.isArray(state.stu)
    ? state.stu.map((s) => ({ ...s, school_id: schoolId }))
    : [];
  const stampedStatuses: Record<string, ExamLifecycleRecord> = {};
  for (const [k, rec] of Object.entries(state.examStatuses || {})) {
    if (rec && typeof rec === 'object') {
      stampedStatuses[k] = { ...rec, school_id: schoolId };
    }
  }
  return {
    ...state,
    school_id: schoolId,
    set: {
      ...state.set,
      gradeSystem: state.set?.gradeSystem === 'A-F' ? 'A-F' : 'A-E',
    },
    subj: normalizeSchoolSubj(state.subj, schoolId),
    stu: stampedStu,
    examStatuses: stampedStatuses,
  };
}

function readSchoolState(schoolId: string): SchoolStatePayload | null {
  const filePath = resolveSchoolStateFile(schoolId);
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as SchoolStatePayload;
    if (parsed && typeof parsed === 'object') {
      return stampSchoolIdOnState(parsed, schoolId);
    }
    return parsed;
  } catch {
    return null;
  }
}

function writeSchoolState(schoolId: string, state: SchoolStatePayload) {
  const filePath = resolveSchoolStateFile(schoolId);
  if (!filePath) throw new Error('Invalid school ID.');
  const normalized = stampSchoolIdOnState(state, schoolId);
  atomicWriteJsonFile(filePath, JSON.stringify(normalized));
}

// ================= CLOUD SYNC STATUS TRACKING =================
interface ServerCloudSyncStatus {
  pendingCloudSync: boolean;
  pendingChangesCount: number;
  lastMutationAt: string | null;
  lastMutationReason: string;
  lastCloudSyncAt: string | null;
}

function readCloudSyncStatus(): ServerCloudSyncStatus {
  try {
    if (!fs.existsSync(SYNC_STATUS_FILE)) {
      return {
        pendingCloudSync: false,
        pendingChangesCount: 0,
        lastMutationAt: null,
        lastMutationReason: '',
        lastCloudSyncAt: null,
      };
    }
    const parsed = JSON.parse(fs.readFileSync(SYNC_STATUS_FILE, 'utf8')) as Partial<ServerCloudSyncStatus>;
    return {
      pendingCloudSync: Boolean(parsed.pendingCloudSync),
      pendingChangesCount: typeof parsed.pendingChangesCount === 'number' && parsed.pendingChangesCount >= 0 ? parsed.pendingChangesCount : 0,
      lastMutationAt: typeof parsed.lastMutationAt === 'string' ? parsed.lastMutationAt : null,
      lastMutationReason: typeof parsed.lastMutationReason === 'string' ? parsed.lastMutationReason : '',
      lastCloudSyncAt: typeof parsed.lastCloudSyncAt === 'string' ? parsed.lastCloudSyncAt : null,
    };
  } catch {
    return {
      pendingCloudSync: false,
      pendingChangesCount: 0,
      lastMutationAt: null,
      lastMutationReason: '',
      lastCloudSyncAt: null,
    };
  }
}

function markCloudSyncDirty(reason: string): ServerCloudSyncStatus {
  const curr = readCloudSyncStatus();
  const next: ServerCloudSyncStatus = {
    ...curr,
    pendingCloudSync: true,
    pendingChangesCount: Math.min(9999, (curr.pendingChangesCount || 0) + 1),
    lastMutationAt: new Date().toISOString(),
    lastMutationReason: reason.slice(0, 120),
  };
  try {
    atomicWriteJsonFile(SYNC_STATUS_FILE, JSON.stringify(next, null, 2));
  } catch {
    // Non-fatal
  }
  return next;
}

function acknowledgeCloudSync(syncedAtIso?: string): ServerCloudSyncStatus {
  const curr = readCloudSyncStatus();
  const nowIso = new Date().toISOString();
  const ackMs = syncedAtIso ? Date.parse(syncedAtIso) : Date.now();
  const mutMs = curr.lastMutationAt ? Date.parse(curr.lastMutationAt) : 0;
  const stillDirty = Number.isFinite(ackMs) && Number.isFinite(mutMs) && mutMs > ackMs;
  const next: ServerCloudSyncStatus = {
    pendingCloudSync: stillDirty,
    pendingChangesCount: stillDirty ? Math.max(1, curr.pendingChangesCount) : 0,
    lastMutationAt: curr.lastMutationAt,
    lastMutationReason: stillDirty ? curr.lastMutationReason : '',
    lastCloudSyncAt: nowIso,
  };
  try {
    atomicWriteJsonFile(SYNC_STATUS_FILE, JSON.stringify(next, null, 2));
  } catch {
    // Non-fatal
  }
  return next;
}

// ================= AUDIT LOG (KUMBUKUMBU YA MABADILIKO) =================
type AuditCategory = 'marks' | 'students' | 'exams' | 'users' | 'schools' | 'settings';
interface ServerAuditLogEntry {
  id: string;
  schoolId: string | null;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorUsername: string;
  actorRole: string;
  category: AuditCategory;
  action: string;
  summary: string;
  details?: string[];
  offlineSynced?: boolean;
}

function resolveAuditLogFile(scopeKey: string): string | null {
  const safeKey = scopeKey === '_global' ? '_global' : isValidSchoolId(scopeKey) ? scopeKey : null;
  if (!safeKey) return null;
  const resolved = path.resolve(AUDIT_DIR, `${safeKey}.json`);
  if (!resolved.startsWith(AUDIT_DIR + path.sep)) return null;
  return resolved;
}

function readAuditLogEntries(scopeKey: string): ServerAuditLogEntry[] {
  const filePath = resolveAuditLogFile(scopeKey);
  if (!filePath || !fs.existsSync(filePath)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as { entries?: ServerAuditLogEntry[] };
    return Array.isArray(parsed?.entries) ? parsed.entries : [];
  } catch {
    return [];
  }
}

function recordAuditLog(params: {
  schoolId: string | null;
  actor: SessionIdentity;
  category: AuditCategory;
  action: string;
  summary: string;
  details?: string[];
  offlineSynced?: boolean;
}) {
  try {
    const scopeKey = params.schoolId && isValidSchoolId(params.schoolId) ? params.schoolId : '_global';
    const filePath = resolveAuditLogFile(scopeKey);
    if (!filePath) return;
    const entry: ServerAuditLogEntry = {
      id: `aud_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`,
      schoolId: params.schoolId,
      timestamp: new Date().toISOString(),
      actorId: params.actor.id,
      actorName: params.actor.fullName || params.actor.username,
      actorUsername: params.actor.username,
      actorRole: params.actor.role,
      category: params.category,
      action: params.action,
      summary: params.summary.slice(0, 260),
      ...(params.details && params.details.length > 0
        ? { details: params.details.slice(0, 12).map((d) => String(d).slice(0, 180)) }
        : {}),
      ...(params.offlineSynced ? { offlineSynced: true } : {}),
    };
    const existing = readAuditLogEntries(scopeKey);
    const updated = [entry, ...existing].slice(0, MAX_AUDIT_ENTRIES_PER_SCOPE);
    atomicWriteJsonFile(filePath, JSON.stringify({ entries: updated }));
  } catch {
    // Audit logging must never block school operations
  }
}

function diffAndLogSchoolStateChange(
  prev: SchoolStatePayload,
  next: SchoolStatePayload,
  actor: SessionIdentity,
  schoolId: string,
  offlineSynced: boolean
) {
  try {
    const studentNameById = new Map<string, string>();
    const studentClassById = new Map<string, string>();
    for (const s of [...(prev.stu || []), ...(next.stu || [])]) {
      studentNameById.set(String(s.id), String(s.n || `#${s.id}`));
      studentClassById.set(String(s.id), String(s.c || ''));
    }
    const subjectNameById = new Map<string, string>();
    for (const sub of [...(prev.subj || []), ...(next.subj || [])]) {
      subjectNameById.set(String(sub.id), String(sub.shortName || sub.name || sub.id));
    }

    // 1. Marks diff
    const prevMarks = prev.marks || {};
    const nextMarks = next.marks || {};
    const examKeys = new Set([...Object.keys(prevMarks), ...Object.keys(nextMarks)]);
    const changedMarkSamples: string[] = [];
    const clearedMarkSamples: string[] = [];
    let marksChangedCount = 0;
    let marksClearedCount = 0;
    const touchedLabels = new Set<string>();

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

          const stuName = studentNameById.get(sid) || `ID ${sid}`;
          const stuCls = studentClassById.get(sid) || '';
          const subLabel = subjectNameById.get(subId) || subId;
          touchedLabels.add(`${stuCls ? `Darasa ${stuCls} · ` : ''}${subLabel}`);

          if (hadOld && !hasNew) {
            marksClearedCount += 1;
            if (clearedMarkSamples.length < 8) {
              clearedMarkSamples.push(`${stuName} (${subLabel}): ${oldVal} → imefutwa`);
            }
          } else {
            marksChangedCount += 1;
            if (changedMarkSamples.length < 8) {
              changedMarkSamples.push(
                `${stuName} (${subLabel}): ${hadOld ? oldVal : '—'} → ${newVal}`
              );
            }
          }
        }
      }
    }

    if (marksChangedCount > 0) {
      const labelHint = Array.from(touchedLabels).slice(0, 2).join(', ');
      recordAuditLog({
        schoolId,
        actor,
        category: 'marks',
        action: 'marks_updated',
        summary: `${labelHint ? `${labelHint}: ` : ''}Alama ${marksChangedCount} ${marksChangedCount === 1 ? 'imeingizwa/imebadilishwa' : 'zimeingizwa/zimebadilishwa'}${offlineSynced ? ' (kutoka Offline)' : ''}`,
        details: changedMarkSamples,
        offlineSynced,
      });
    }
    if (marksClearedCount > 0) {
      recordAuditLog({
        schoolId,
        actor,
        category: 'marks',
        action: 'marks_cleared',
        summary: `Alama ${marksClearedCount} ${marksClearedCount === 1 ? 'imefutwa' : 'zimefutwa'}${offlineSynced ? ' (kutoka Offline)' : ''}`,
        details: clearedMarkSamples,
        offlineSynced,
      });
    }

    // 2. Remarks diff
    const prevRem = prev.remarks || {};
    const nextRem = next.remarks || {};
    const remKeys = new Set([...Object.keys(prevRem), ...Object.keys(nextRem)]);
    let remChanged = 0;
    const remSamples: string[] = [];
    for (const rk of remKeys) {
      const pR = prevRem[rk] || {};
      const nR = nextRem[rk] || {};
      const sIds = new Set([...Object.keys(pR), ...Object.keys(nR)]);
      for (const sid of sIds) {
        const pF = pR[sid] || {};
        const nF = nR[sid] || {};
        const fKeys = new Set([...Object.keys(pF), ...Object.keys(nF)]);
        for (const fk of fKeys) {
          if ((pF[fk] || '') !== (nF[fk] || '')) {
            remChanged += 1;
            if (remSamples.length < 6) {
              const stuName = studentNameById.get(sid) || `ID ${sid}`;
              remSamples.push(`${stuName}: maoni (${fk}) yamebadilishwa`);
            }
          }
        }
      }
    }
    if (remChanged > 0) {
      recordAuditLog({
        schoolId,
        actor,
        category: 'marks',
        action: 'remark_updated',
        summary: `Maoni ${remChanged} ya ripoti ${remChanged === 1 ? 'yamebadilishwa' : 'yamebadilishwa'}${offlineSynced ? ' (kutoka Offline)' : ''}`,
        details: remSamples,
        offlineSynced,
      });
    }

    // 3. Students diff
    const prevStuMap = new Map((prev.stu || []).map((s) => [s.id, s]));
    const nextStuMap = new Map((next.stu || []).map((s) => [s.id, s]));
    const addedStudents: string[] = [];
    const deletedStudents: string[] = [];
    const editedStudents: string[] = [];
    for (const [id, st] of nextStuMap.entries()) {
      const old = prevStuMap.get(id);
      if (!old) {
        addedStudents.push(`${st.n} (Darasa ${st.c})`);
      } else if (
        old.n !== st.n ||
        old.c !== st.c ||
        old.x !== st.x ||
        (old.regNo || '') !== (st.regNo || '') ||
        (old.phone || '') !== (st.phone || '')
      ) {
        editedStudents.push(`${st.n} (Darasa ${st.c})`);
      }
    }
    for (const [id, st] of prevStuMap.entries()) {
      if (!nextStuMap.has(id)) {
        deletedStudents.push(`${st.n} (Darasa ${st.c})`);
      }
    }
    if (addedStudents.length > 0) {
      recordAuditLog({
        schoolId,
        actor,
        category: 'students',
        action: 'student_added',
        summary: `Wanafunzi ${addedStudents.length} wameongezwa`,
        details: addedStudents.slice(0, 8),
      });
    }
    if (editedStudents.length > 0) {
      recordAuditLog({
        schoolId,
        actor,
        category: 'students',
        action: 'student_updated',
        summary: `Taarifa za wanafunzi ${editedStudents.length} zimehaririwa`,
        details: editedStudents.slice(0, 8),
      });
    }
    if (deletedStudents.length > 0) {
      recordAuditLog({
        schoolId,
        actor,
        category: 'students',
        action: 'student_deleted',
        summary: `Wanafunzi ${deletedStudents.length} wamefutwa`,
        details: deletedStudents.slice(0, 8),
      });
    }

    // 4. Subjects diff
    if (JSON.stringify(prev.subj || []) !== JSON.stringify(next.subj || [])) {
      const pCount = (prev.subj || []).length;
      const nCount = (next.subj || []).length;
      recordAuditLog({
        schoolId,
        actor,
        category: 'settings',
        action: 'subject_changed',
        summary: `Orodha ya masomo imesasishwa (${pCount} → ${nCount})`,
      });
    }

    // 5. Exam status diff
    const prevEs = prev.examStatuses || {};
    const nextEs = next.examStatuses || {};
    const esKeys = new Set([...Object.keys(prevEs), ...Object.keys(nextEs)]);
    const esChanges: string[] = [];
    for (const ek of esKeys) {
      const ps = prevEs[ek]?.status || 'draft';
      const ns = nextEs[ek]?.status || 'draft';
      if (ps !== ns) {
        esChanges.push(`${ek}: ${ps} → ${ns}`);
      }
    }
    if (esChanges.length > 0) {
      recordAuditLog({
        schoolId,
        actor,
        category: 'exams',
        action: 'exam_status_changed',
        summary: `Hali ya mitihani ${esChanges.length} imebadilishwa`,
        details: esChanges.slice(0, 8),
      });
    }

    // 6. Settings diff (ignore huge base64 signatures in details)
    const stripMedia = (st: SchoolStatePayload['set']) => ({
      ...st,
      headSignature: st?.headSignature ? 'SET' : '',
      schoolStamp: st?.schoolStamp ? 'SET' : '',
      teacherSignatures: Object.keys(st?.teacherSignatures || {}).sort(),
    });
    if (JSON.stringify(stripMedia(prev.set)) !== JSON.stringify(stripMedia(next.set))) {
      const changedKeys: string[] = [];
      const pSet = stripMedia(prev.set) as Record<string, unknown>;
      const nSet = stripMedia(next.set) as Record<string, unknown>;
      for (const k of Object.keys({ ...pSet, ...nSet })) {
        if (JSON.stringify(pSet[k]) !== JSON.stringify(nSet[k])) {
          changedKeys.push(k);
        }
      }
      if (changedKeys.length > 0) {
        recordAuditLog({
          schoolId,
          actor,
          category: 'settings',
          action: 'settings_updated',
          summary: `Mipangilio ya shule imesasishwa`,
          details: changedKeys.slice(0, 8).map((k) => `Kipengele: ${k}`),
        });
      }
    }
  } catch {
    // Non-fatal
  }
}

interface PublicTelemetrySnapshot {
  students: number;
  teachers: number;
  resultsRate: number;
  attendanceRate: number;
  passIndex: number;
  termCoverage: number;
  examTrendDelta: number;
  classOutput: { label: string; pct: number }[];
  examTrend: number[];
}

let cachedPublicTelemetry: { data: PublicTelemetrySnapshot; expiresAt: number } | null = null;

function computePublicTelemetry(): PublicTelemetrySnapshot {
  const activeSchools = readSchoolsIndex().filter((s) => s.active);
  const activeSchoolIds = new Set(activeSchools.map((s) => s.id));
  const teachers = readUsers().filter(
    (u) => u.active && activeSchoolIds.has(u.schoolId)
  ).length;

  let totalStudents = 0;
  let totalScorePctSum = 0;
  let totalExamEntries = 0;
  let passedExamEntries = 0;
  const testedStudents = new Set<string>();
  const classInstanceWithStudents = new Set<string>();
  const classInstanceWithMarks = new Set<string>();

  const classStats = new Map<string, { sumPct: number; count: number }>();
  const examKeyStats = new Map<string, { sumPct: number; count: number }>();

  for (const sch of activeSchools) {
    const st = readSchoolState(sch.id);
    if (!st) continue;

    const students = Array.isArray(st.stu) ? st.stu : [];
    totalStudents += students.length;

    const stuClassMap = new Map<string, string>();
    for (const stu of students) {
      const cls = typeof stu.c === 'string' ? stu.c : '';
      stuClassMap.set(String(stu.id), cls);
      if (cls) {
        classInstanceWithStudents.add(`${sch.id}:${cls}`);
      }
    }

    const maxMark = st.set?.maxMark === 50 ? 50 : 100;
    const passThreshold =
      typeof st.set?.thresholds?.D === 'number' && Number.isFinite(st.set.thresholds.D)
        ? st.set.thresholds.D
        : maxMark === 50
          ? 20
          : 40;

    const marks = st.marks && typeof st.marks === 'object' ? st.marks : {};
    for (const [examKey, examMap] of Object.entries(marks)) {
      if (!examMap || typeof examMap !== 'object') continue;
      for (const [stuIdStr, subjScores] of Object.entries(examMap)) {
        if (!subjScores || typeof subjScores !== 'object') continue;
        const scores = Object.values(subjScores).filter(
          (v): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= maxMark
        );
        if (scores.length === 0) continue;

        testedStudents.add(`${sch.id}:${stuIdStr}`);
        const rawAvg = scores.reduce((acc, n) => acc + n, 0) / scores.length;
        const pct = Math.max(0, Math.min(100, (rawAvg / maxMark) * 100));

        totalScorePctSum += pct;
        totalExamEntries += 1;
        if (rawAvg >= passThreshold) {
          passedExamEntries += 1;
        }

        const cls = stuClassMap.get(stuIdStr) || '';
        if (cls) {
          const prevCls = classStats.get(cls) || { sumPct: 0, count: 0 };
          prevCls.sumPct += pct;
          prevCls.count += 1;
          classStats.set(cls, prevCls);
          classInstanceWithMarks.add(`${sch.id}:${cls}`);
        }

        const prevEx = examKeyStats.get(examKey) || { sumPct: 0, count: 0 };
        prevEx.sumPct += pct;
        prevEx.count += 1;
        examKeyStats.set(examKey, prevEx);
      }
    }
  }

  const resultsRate =
    totalExamEntries > 0 ? Number((totalScorePctSum / totalExamEntries).toFixed(1)) : 0;
  const attendanceRate =
    totalStudents > 0 ? Math.min(100, Math.round((testedStudents.size / totalStudents) * 100)) : 0;
  const passIndex =
    totalExamEntries > 0 ? Math.round((passedExamEntries / totalExamEntries) * 100) : 0;
  const termCoverage =
    classInstanceWithStudents.size > 0
      ? Math.min(
          100,
          Math.round((classInstanceWithMarks.size / classInstanceWithStudents.size) * 100)
        )
      : 0;

  const targetClasses: string[] = ['II', 'III', 'IV', 'V', 'VI', 'VII'];
  const fallbackClasses: string[] = VALID_CLASSES.filter((c) => classStats.has(c)).slice(0, 6);
  const displayClasses =
    targetClasses.some((c) => classStats.has(c)) || fallbackClasses.length === 0
      ? targetClasses
      : [...fallbackClasses, ...targetClasses.filter((c) => !fallbackClasses.includes(c))].slice(0, 6);

  const classOutput = displayClasses.map((label) => {
    const stat = classStats.get(label);
    return {
      label,
      pct: stat && stat.count > 0 ? Math.round(stat.sumPct / stat.count) : 0,
    };
  });

  const examTrend = Array.from(examKeyStats.values())
    .filter((v) => v.count > 0)
    .slice(-6)
    .map((v) => Number((v.sumPct / v.count).toFixed(1)));

  const examTrendDelta =
    examTrend.length >= 2
      ? Number((examTrend[examTrend.length - 1] - examTrend[0]).toFixed(1))
      : 0;

  return {
    students: totalStudents,
    teachers,
    resultsRate,
    attendanceRate,
    passIndex,
    termCoverage,
    examTrendDelta,
    classOutput,
    examTrend,
  };
}

function getPublicTelemetry(): PublicTelemetrySnapshot {
  const now = Date.now();
  if (cachedPublicTelemetry && cachedPublicTelemetry.expiresAt > now) {
    return cachedPublicTelemetry.data;
  }
  const data = computePublicTelemetry();
  cachedPublicTelemetry = { data, expiresAt: now + 15_000 };
  return data;
}

function getEnvCredentials(): { username: string; password: string } | null {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (!envPass) return null;
  const envUser = process.env.ADMIN_USERNAME?.trim() || 'admin';
  return { username: envUser, password: envPass };
}

function isAuthConfigured(): { configured: boolean; viaEnv: boolean } {
  if (getEffectiveStoredAdmin()) {
    return { configured: true, viaEnv: false };
  }
  if (getEnvCredentials()) {
    return { configured: true, viaEnv: true };
  }
  if (readStoredAdmin()) {
    return { configured: true, viaEnv: false };
  }
  return { configured: false, viaEnv: false };
}

function identifierMatchesStored(cleanInput: string, storedUsername: string, allowAdminAlias = false): boolean {
  if (!cleanInput || !storedUsername) return false;
  const cleanStored = normalizeLoginIdentifier(storedUsername);
  if (!cleanStored) return false;
  if (safeCompareStrings(cleanInput, cleanStored)) return true;
  const atIdx = cleanStored.indexOf('@');
  if (!cleanInput.includes('@') && atIdx > 0) {
    const localPart = cleanStored.slice(0, atIdx);
    if (safeCompareStrings(cleanInput, localPart)) return true;
  }
  if (allowAdminAlias && (cleanInput === 'admin' || cleanInput === 'adminmkuu')) {
    return true;
  }
  return false;
}

function getSystemOwnerEmails(): Set<string> {
  const owners = new Set<string>([PRIMARY_SYSTEM_OWNER_EMAIL]);
  const envOwner = process.env.FIREBASE_OWNER_EMAIL?.trim().toLowerCase();
  if (envOwner) owners.add(envOwner);
  return owners;
}

function isPrimarySystemOwnerEmail(raw: string): boolean {
  const clean = normalizeEmailInput(raw);
  return Boolean(clean && getSystemOwnerEmails().has(clean));
}

function getSuperAdminPhone(): string {
  const effectiveStored = getEffectiveStoredAdmin();
  if (effectiveStored?.phone && canonicalizePhoneDigits(effectiveStored.phone)) {
    return normalizePhoneInput(effectiveStored.phone);
  }
  const envPhone = process.env.ADMIN_PHONE?.trim() || '';
  if (envPhone && canonicalizePhoneDigits(envPhone)) {
    return normalizePhoneInput(envPhone);
  }
  const stored = readStoredAdmin();
  if (stored?.phone && canonicalizePhoneDigits(stored.phone)) {
    return normalizePhoneInput(stored.phone);
  }
  return '';
}

function verifySuperAdmin(
  usernameOrPhone: string,
  password: string
): { username: string; phone?: string; viaEnv: boolean } | null {
  const cleanUser = normalizeLoginIdentifier(usernameOrPhone);
  const inputCanonicalPhone = canonicalizePhoneDigits(usernameOrPhone);
  if ((!cleanUser && !inputCanonicalPhone) || !password) return null;

  const ownerEmails = getSystemOwnerEmails();
  const cloudOwner = readCloudOwner();
  const cloudOwnerEmail = cloudOwner?.email ? normalizeEmailInput(cloudOwner.email) : '';
  if (cloudOwnerEmail) ownerEmails.add(cloudOwnerEmail);
  const staffUsers = readUsers();
  const matchesAuthorizedOwnerEmail = () => {
    for (const ownerEmail of ownerEmails) {
      const usedByStaff = staffUsers.some((u) => normalizeEmailInput(u.username) === ownerEmail);
      if (!usedByStaff && identifierMatchesStored(cleanUser, ownerEmail, false)) {
        return true;
      }
    }
    return false;
  };
  const matchesAdminPhone = (phoneVal?: string) => {
    if (!inputCanonicalPhone || !phoneVal) return false;
    const storedCanonical = canonicalizePhoneDigits(phoneVal);
    return Boolean(storedCanonical && safeCompareStrings(inputCanonicalPhone, storedCanonical));
  };

  const effectiveStored = getEffectiveStoredAdmin();
  if (effectiveStored) {
    const userMatches =
      identifierMatchesStored(cleanUser, effectiveStored.username, true) ||
      matchesAuthorizedOwnerEmail() ||
      matchesAdminPhone(effectiveStored.phone);
    if (!userMatches) return null;
    const hashMatches = verifyPasswordCandidates(password, effectiveStored.salt, effectiveStored.passwordHash);
    return hashMatches
      ? { username: effectiveStored.username, phone: effectiveStored.phone || '', viaEnv: false }
      : null;
  }

  const envCreds = getEnvCredentials();
  if (envCreds) {
    const envPhone = getSuperAdminPhone();
    const userMatches =
      identifierMatchesStored(cleanUser, envCreds.username, true) ||
      matchesAuthorizedOwnerEmail() ||
      matchesAdminPhone(envPhone);
    const ok =
      userMatches &&
      (safeCompareStrings(password, envCreds.password) ||
        safeCompareStrings(password.trim(), envCreds.password));
    return ok ? { username: envCreds.username, phone: envPhone, viaEnv: true } : null;
  }

  const stored = readStoredAdmin();
  if (!stored) return null;

  const userMatches =
    identifierMatchesStored(cleanUser, stored.username, true) ||
    matchesAuthorizedOwnerEmail() ||
    matchesAdminPhone(stored.phone);
  if (!userMatches) return null;
  const hashMatches = verifyPasswordCandidates(password, stored.salt, stored.passwordHash);
  return hashMatches ? { username: stored.username, phone: stored.phone || '', viaEnv: false } : null;
}

function findAuthenticatedStaffUser(
  rawIdentifier: string,
  password: string
): { user: StaffUserRecord | null; ambiguous?: boolean } {
  const cleanInput = normalizeLoginIdentifier(rawIdentifier);
  if (!password) return { user: null };

  const users = readUsers();
  if (cleanInput) {
    const exactMatches = users.filter(
      (u) => normalizeLoginIdentifier(u.username) === cleanInput
    );
    for (const candidate of exactMatches) {
      if (verifyPasswordCandidates(password, candidate.salt, candidate.passwordHash)) {
        return { user: candidate };
      }
    }

    if (!cleanInput.includes('@')) {
      const localMatches = users.filter((u) => {
        const cleanStored = normalizeLoginIdentifier(u.username);
        const atIdx = cleanStored.indexOf('@');
        return atIdx > 0 && cleanStored.slice(0, atIdx) === cleanInput;
      });
      for (const candidate of localMatches) {
        if (verifyPasswordCandidates(password, candidate.salt, candidate.passwordHash)) {
          return { user: candidate };
        }
      }
    }
  }

  const canonicalInputPhone = canonicalizePhoneDigits(rawIdentifier);
  if (canonicalInputPhone) {
    const phonePasswordMatches = users.filter((u) => {
      if (!u.phone) return false;
      const storedCanonical = canonicalizePhoneDigits(u.phone);
      return (
        storedCanonical &&
        storedCanonical === canonicalInputPhone &&
        verifyPasswordCandidates(password, u.salt, u.passwordHash)
      );
    });
    if (phonePasswordMatches.length === 1) {
      return { user: phonePasswordMatches[0] };
    }
    if (phonePasswordMatches.length > 1) {
      const activeMatches = phonePasswordMatches.filter((u) => u.active);
      if (activeMatches.length === 1) {
        return { user: activeMatches[0] };
      }
      return { user: null, ambiguous: true };
    }
  }

  return { user: null };
}

function isUsernameTaken(username: string, excludeUserId?: string): boolean {
  const clean = normalizeEmailInput(username);
  if (!clean) return true;
  if (excludeUserId !== 'super_admin') {
    if (isPrimarySystemOwnerEmail(clean)) return true;
    const cloudOwner = readCloudOwner();
    if (cloudOwner?.email && normalizeEmailInput(cloudOwner.email) === clean) return true;
    const envCreds = getEnvCredentials();
    if (envCreds && normalizeEmailInput(envCreds.username) === clean) return true;
    const storedAdmin = getEffectiveStoredAdmin() || readStoredAdmin();
    if (storedAdmin && normalizeEmailInput(storedAdmin.username) === clean) return true;
  }
  return readUsers().some(
    (u) => u.id !== excludeUserId && normalizeEmailInput(u.username) === clean
  );
}

function computeCredentialVersion(seed: string): string {
  return crypto.createHash('sha256').update(seed).digest('hex').slice(0, 16);
}

function getSuperAdminCredVersion(): string {
  const effectiveStored = getEffectiveStoredAdmin();
  if (effectiveStored) {
    return computeCredentialVersion(effectiveStored.passwordHash);
  }
  const envCreds = getEnvCredentials();
  if (envCreds) {
    return computeCredentialVersion(`${envCreds.username.toLowerCase()}:${envCreds.password}`);
  }
  const stored = readStoredAdmin();
  return stored ? computeCredentialVersion(stored.passwordHash) : '';
}

function getStaffCredVersion(staff: StaffUserRecord): string {
  return computeCredentialVersion(staff.passwordHash);
}

const revokedTokensMap = new Map<string, number>();
let revokedLoaded = false;

function ensureRevokedLoaded() {
  if (revokedLoaded) return;
  revokedLoaded = true;
  try {
    if (!fs.existsSync(REVOKED_TOKENS_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(REVOKED_TOKENS_FILE, 'utf8')) as Record<string, number>;
    const now = Date.now();
    if (raw && typeof raw === 'object') {
      for (const [jti, exp] of Object.entries(raw)) {
        if (typeof exp === 'number' && exp > now) {
          revokedTokensMap.set(jti, exp);
        }
      }
    }
  } catch {
    // ignore malformed file
  }
}

function persistRevokedTokens() {
  try {
    ensureDataDirs();
    const now = Date.now();
    const obj: Record<string, number> = {};
    for (const [jti, exp] of revokedTokensMap.entries()) {
      if (exp > now) {
        obj[jti] = exp;
      } else {
        revokedTokensMap.delete(jti);
      }
    }
    fs.writeFileSync(REVOKED_TOKENS_FILE, JSON.stringify(obj), { mode: 0o600 });
  } catch {
    // ignore write failures
  }
}

function isTokenRevoked(jti: string | undefined): boolean {
  if (!jti) return false;
  ensureRevokedLoaded();
  const exp = revokedTokensMap.get(jti);
  if (!exp) return false;
  if (exp <= Date.now()) {
    revokedTokensMap.delete(jti);
    return false;
  }
  return true;
}

function revokeToken(token: string) {
  const verified = verifySessionToken(token);
  if (!verified || !verified.jti) return;
  ensureRevokedLoaded();
  revokedTokensMap.set(verified.jti, verified.exp);
  persistRevokedTokens();
}

function signSessionToken(payload: {
  id: string;
  sub: string;
  role: UserRole;
  schoolId: string | null;
  ver?: string;
}): string {
  const fullPayload = {
    ...payload,
    iat: Date.now(),
    exp: Date.now() + TOKEN_TTL_MS,
    jti: crypto.randomBytes(12).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifySessionToken(
  token: string
): {
  id: string;
  sub: string;
  role: UserRole;
  schoolId: string | null;
  exp: number;
  jti?: string;
  ver?: string;
} | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  if (!safeCompareStrings(sig, expectedSig)) return null;

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
      id?: string;
      sub?: string;
      role?: UserRole;
      schoolId?: string | null;
      exp?: number;
      jti?: string;
      ver?: string;
    };
    if (!payload.sub || !payload.role || !payload.exp || payload.exp < Date.now()) {
      return null;
    }
    if (isTokenRevoked(payload.jti)) {
      return null;
    }
    return {
      id: payload.id || 'super_admin',
      sub: payload.sub,
      role: payload.role,
      schoolId: payload.schoolId ?? null,
      exp: payload.exp,
      jti: payload.jti,
      ver: payload.ver,
    };
  } catch {
    return null;
  }
}

type IdentityResolutionResult =
  | { identity: SessionIdentity; reason?: undefined }
  | {
      identity: null;
      reason: 'NOT_CONFIGURED' | 'CRED_CHANGED' | 'USER_DISABLED' | 'SCHOOL_SUSPENDED';
    };

function resolveLiveIdentityWithStatus(
  tokenPayload: { id: string; sub: string; role: UserRole; schoolId: string | null; ver?: string }
): IdentityResolutionResult {
  if (tokenPayload.role === 'super_admin') {
    const status = isAuthConfigured();
    if (!status.configured) return { identity: null, reason: 'NOT_CONFIGURED' };
    const expectedVer = getSuperAdminCredVersion();
    if (tokenPayload.ver && expectedVer && !safeCompareStrings(tokenPayload.ver, expectedVer)) {
      return { identity: null, reason: 'CRED_CHANGED' };
    }
    const effectiveStored = getEffectiveStoredAdmin();
    const envCreds = getEnvCredentials();
    const stored = readStoredAdmin();
    const liveUsername =
      effectiveStored?.username || envCreds?.username || stored?.username || tokenPayload.sub;
    return {
      identity: {
        id: 'super_admin',
        username: liveUsername,
        fullName: 'Admin Mkuu',
        phone: getSuperAdminPhone(),
        role: 'super_admin',
        schoolId: null,
        school_id: null,
        assignedClasses: [...VALID_CLASSES],
        assignedSubjects: [],
        canEnterMarks: true,
        viaEnv: status.viaEnv,
      },
    };
  }

  const users = readUsers();
  const staff = users.find((u) => u.id === tokenPayload.id);
  if (!staff || !staff.active) return { identity: null, reason: 'USER_DISABLED' };
  if (tokenPayload.ver && !safeCompareStrings(tokenPayload.ver, getStaffCredVersion(staff))) {
    return { identity: null, reason: 'CRED_CHANGED' };
  }

  const schools = readSchoolsIndex();
  const school = schools.find((s) => s.id === staff.schoolId);
  if (!school || !school.active) return { identity: null, reason: 'SCHOOL_SUSPENDED' };

  return {
    identity: {
      id: staff.id,
      username: staff.username,
      fullName: staff.fullName,
      phone: staff.phone || '',
      role: staff.role,
      schoolId: staff.schoolId,
      school_id: staff.schoolId,
      schoolName: school.name,
      assignedClasses: staff.assignedClasses,
      assignedSubjects: staff.assignedSubjects,
      subjectAssignments: staff.subjectAssignments,
      homeroomClasses: Array.isArray(staff.homeroomClasses) ? staff.homeroomClasses : [],
      canEnterMarks: staff.canEnterMarks,
      mustChangePassword: Boolean(staff.mustChangePassword),
      viaEnv: false,
    },
  };
}

function resolveLiveIdentity(
  tokenPayload: { id: string; sub: string; role: UserRole; schoolId: string | null; ver?: string }
): SessionIdentity | null {
  return resolveLiveIdentityWithStatus(tokenPayload).identity;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

function isHttpsRequest(req: Request): boolean {
  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  return Boolean(req.secure || forwardedProto === 'https');
}

function setSessionCookie(req: Request, res: Response, token: string, remember = true) {
  const maxAgeSec = Math.floor(TOKEN_TTL_MS / 1000);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    ...(remember ? [`Max-Age=${maxAgeSec}`] : []),
    'HttpOnly',
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function clearSessionCookie(req: Request, res: Response) {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'HttpOnly',
  ];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.append('Set-Cookie', parts.join('; '));
}

function extractSessionToken(req: Request): { token: string | null; source: 'bearer' | 'cookie' | null } {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const bearer = header.slice('Bearer '.length).trim();
    if (bearer) {
      return { token: bearer, source: 'bearer' };
    }
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME]?.trim();
  if (cookieToken) {
    return { token: cookieToken, source: 'cookie' };
  }
  return { token: null, source: null };
}

function hasValidCsrfContext(req: Request): boolean {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return true;
  }
  if (req.headers.authorization?.startsWith('Bearer ')) {
    return true;
  }
  if (req.get('x-requested-with') === 'XMLHttpRequest') {
    return true;
  }
  const host = (req.get('x-forwarded-host') || req.get('host') || '').toLowerCase();
  const origin = req.get('origin');
  if (origin) {
    try {
      return new URL(origin).host.toLowerCase() === host;
    } catch {
      return false;
    }
  }
  const referer = req.get('referer');
  if (referer) {
    try {
      return new URL(referer).host.toLowerCase() === host;
    } catch {
      return false;
    }
  }
  return false;
}

// Simple in-memory rate limiting for failed auth attempts
const loginAttempts = new Map<string, { count: number; resetAt: number }>();
function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    if (entry) loginAttempts.delete(ip);
    return false;
  }
  return entry.count >= 30;
}
function recordFailedLogin(ip: string) {
  const now = Date.now();
  const entry = loginAttempts.get(ip);
  if (!entry || entry.resetAt < now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 });
    return;
  }
  entry.count++;
}
function clearFailedLogin(ip: string) {
  loginAttempts.delete(ip);
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const { token, source } = extractSessionToken(req);
  if (!token) {
    res.status(401).json({ error: 'Tafadhali ingia kwanza kwenye mfumo.', code: 'NO_SESSION' });
    return;
  }
  if (source === 'cookie' && !hasValidCsrfContext(req)) {
    res.status(403).json({ error: 'Ombi limekataliwa kwa sababu za kiusalama.' });
    return;
  }
  const verified = verifySessionToken(token);
  if (!verified) {
    if (source === 'cookie') clearSessionCookie(req, res);
    res.status(401).json({ error: 'Muda wa kikao umeisha. Tafadhali ingia tena.', code: 'SESSION_EXPIRED' });
    return;
  }
  const resolved = resolveLiveIdentityWithStatus(verified);
  if (!resolved.identity) {
    if (source === 'cookie') clearSessionCookie(req, res);
    if (resolved.reason === 'SCHOOL_SUSPENDED') {
      res.status(403).json({
        error:
          'Subscription / Account Suspended — Usajili wa shule yako umesimamishwa na Admin Mkuu. Wasiliana naye kurejesha huduma.',
        code: 'SCHOOL_SUSPENDED',
      });
      return;
    }
    if (resolved.reason === 'USER_DISABLED') {
      res.status(403).json({
        error: 'AKAUNTI YAKO IMESIMAMISHWA KWA MUDA, TAFADHALI WASILIANA NA ADMIN - 0676625503',
        code: 'USER_DISABLED',
      });
      return;
    }
    res.status(403).json({
      error: 'Akaunti au shule hii imezimwa au haipo.',
      code: resolved.reason || 'ACCOUNT_DISABLED',
    });
    return;
  }
  req.authUser = resolved.identity;
  const allowedWhileMustChange =
    req.path === '/api/auth/change-password' ||
    req.path === '/api/auth/me' ||
    req.path === '/api/auth/session' ||
    req.path === '/api/auth/logout';
  if (resolved.identity.mustChangePassword && !allowedWhileMustChange) {
    res.status(403).json({
      code: 'PASSWORD_CHANGE_REQUIRED',
      error:
        'Kwa usalama wa akaunti yako, tafadhali weka nenosiri jipya kwanza kabla ya kuendelea.',
    });
    return;
  }
  next();
}

function requireSuperAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  if (!req.authUser || req.authUser.role !== 'super_admin') {
    res.status(403).json({ error: 'Ruhusa hii ni kwa Admin Mkuu wa mfumo pekee.' });
    return;
  }
  next();
}

function sanitizeClasses(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const validSet = new Set<string>(VALID_CLASSES);
  return Array.from(new Set(raw.filter((c): c is string => typeof c === 'string' && validSet.has(c))));
}

function sanitizeSubjectIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(raw.filter((id): id is string => typeof id === 'string' && id.trim().length > 0))
  );
}

function sanitizeSubjectAssignments(raw: unknown): Record<string, string[]> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const validClasses = new Set<string>(VALID_CLASSES);
  const out: Record<string, string[]> = {};
  for (const [cls, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!validClasses.has(cls)) continue;
    const cleanIds = sanitizeSubjectIds(list);
    if (cleanIds.length > 0) {
      out[cls] = cleanIds;
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function deriveFromSubjectAssignments(map: Record<string, string[]>): {
  assignedClasses: string[];
  assignedSubjects: string[];
} {
  const classes = VALID_CLASSES.filter((cls) => Array.isArray(map[cls]) && map[cls].length > 0);
  const subjSet = new Set<string>();
  for (const cls of classes) {
    for (const id of map[cls]) subjSet.add(id);
  }
  return { assignedClasses: classes, assignedSubjects: Array.from(subjSet) };
}

function getServerAssignedSubjectsForClass(
  user: Pick<SessionIdentity, 'assignedClasses' | 'assignedSubjects' | 'subjectAssignments'>,
  cls: string
): Set<string> {
  const map = user.subjectAssignments;
  if (map && typeof map === 'object' && Object.keys(map).length > 0) {
    return new Set(Array.isArray(map[cls]) ? map[cls] : []);
  }
  if (!user.assignedClasses.includes(cls)) return new Set();
  return new Set(user.assignedSubjects || []);
}

function mergeClassesWithHomeroom(subjectClasses: string[], homeroomClasses: string[]): string[] {
  const set = new Set<string>([...subjectClasses, ...homeroomClasses]);
  return VALID_CLASSES.filter((cls) => set.has(cls));
}

function isValidEmail(email: string): boolean {
  const clean = normalizeEmailInput(email);
  if (clean.length < 5 || clean.length > 160) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

function isValidAdminUsername(identifier: string): boolean {
  const clean = normalizeEmailInput(identifier);
  if (clean.length < 3 || clean.length > 160) return false;
  if (isValidEmail(clean)) return true;
  return /^[a-z0-9][a-z0-9._-]{2,159}$/.test(clean);
}

function isValidCapitalStartPassword(password: string): boolean {
  return typeof password === 'string' && password.length >= 6 && /^[A-Z]/.test(password);
}

function normalizePhoneInput(phone: string): string {
  return (phone || '')
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u00A0]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function isValidPhoneNumber(phone: string): boolean {
  const clean = normalizePhoneInput(phone);
  if (!clean) return false;
  if (!/^[0-9\s\-()]+$/.test(clean)) return false;
  const digits = clean.replace(/\D/g, '');
  return digits.length === 10;
}

function canonicalizePhoneDigits(phone: string): string {
  const clean = normalizePhoneInput(phone);
  if (!clean) return '';
  const digits = clean.replace(/\D/g, '');
  if (!digits) return '';
  if (/^0[67]\d{8}$/.test(digits)) {
    return `255${digits.slice(1)}`;
  }
  if (/^[67]\d{8}$/.test(digits)) {
    return `255${digits}`;
  }
  if (/^255[67]\d{8}$/.test(digits)) {
    return digits;
  }
  if (digits.length >= 9 && digits.length <= 15) {
    return digits;
  }
  return '';
}

function slugifyId(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  const rand = crypto.randomBytes(3).toString('hex');
  return `${cleaned || 'shule'}_${rand}`;
}

/**
 * Filter a school's state strictly according to the caller's role & assigned class/subject scope
 * so unauthorized classes, subjects, or remarks never leave the server.
 */
function filterStateForUser(state: SchoolStatePayload, user: SessionIdentity): SchoolStatePayload {
  if (user.role === 'super_admin' || user.role === 'head_teacher') {
    return state;
  }

  const allowedClasses = new Set(user.assignedClasses);
  const filteredStu = state.stu.filter((s) => allowedClasses.has(s.c));

  if (user.role === 'class_teacher') {
    const filteredMarks: SchoolStatePayload['marks'] = {};
    for (const [examKey, stuMap] of Object.entries(state.marks || {})) {
      const cls = examKey.split('|')[3];
      if (cls && allowedClasses.has(cls)) {
        filteredMarks[examKey] = stuMap;
      }
    }

    const filteredRemarks: SchoolStatePayload['remarks'] = {};
    for (const [examKey, remMap] of Object.entries(state.remarks || {})) {
      const cls = examKey.split('|')[3];
      if (cls && allowedClasses.has(cls)) {
        filteredRemarks[examKey] = remMap;
      }
    }

    const activeUiClass = allowedClasses.has(state.ui.c)
      ? state.ui.c
      : user.assignedClasses[0] || state.ui.c;

    return {
      ...state,
      stu: filteredStu,
      subj: state.subj.filter(
        (sub) =>
          !sub.classes ||
          sub.classes.length === 0 ||
          sub.classes.some((c) => allowedClasses.has(c))
      ),
      marks: filteredMarks,
      remarks: filteredRemarks,
      ui: {
        ...state.ui,
        c: activeUiClass,
      },
    };
  }

  // subject_teacher: assigned subjects in subject-only classes; FULL class_teacher access in homeroomClasses
  const homeroomClasses = new Set(Array.isArray(user.homeroomClasses) ? user.homeroomClasses : []);
  const allowedSubjects = new Set<string>();
  for (const cls of allowedClasses) {
    if (homeroomClasses.has(cls)) continue;
    for (const subjId of getServerAssignedSubjectsForClass(user, cls)) {
      allowedSubjects.add(subjId);
    }
  }
  const filteredMarks: SchoolStatePayload['marks'] = {};
  for (const [examKey, stuMap] of Object.entries(state.marks || {})) {
    const cls = examKey.split('|')[3];
    if (!cls || !allowedClasses.has(cls)) continue;
    if (homeroomClasses.has(cls)) {
      filteredMarks[examKey] = stuMap;
      continue;
    }
    const classAllowedSubjects = getServerAssignedSubjectsForClass(user, cls);
    if (classAllowedSubjects.size === 0) continue;
    filteredMarks[examKey] = {};
    for (const [stuId, subjScores] of Object.entries(stuMap || {})) {
      const scopedScores: Record<string, number> = {};
      for (const [subjId, score] of Object.entries(subjScores || {})) {
        if (classAllowedSubjects.has(subjId)) {
          scopedScores[subjId] = score;
        }
      }
      if (Object.keys(scopedScores).length > 0) {
        filteredMarks[examKey][stuId] = scopedScores;
      }
    }
  }

  const filteredRemarks: SchoolStatePayload['remarks'] = {};
  if (homeroomClasses.size > 0) {
    for (const [examKey, remMap] of Object.entries(state.remarks || {})) {
      const cls = examKey.split('|')[3];
      if (cls && homeroomClasses.has(cls)) {
        filteredRemarks[examKey] = remMap;
      }
    }
  }

  const activeUiClass = allowedClasses.has(state.ui.c)
    ? state.ui.c
    : user.assignedClasses[0] || state.ui.c;

  return {
    ...state,
    stu: filteredStu,
    subj: state.subj.filter((sub) => {
      if (allowedSubjects.has(sub.id)) return true;
      if (homeroomClasses.size === 0) return false;
      return (
        !sub.classes ||
        sub.classes.length === 0 ||
        sub.classes.some((c) => homeroomClasses.has(c))
      );
    }),
    marks: filteredMarks,
    remarks: filteredRemarks,
    ui: {
      ...state.ui,
      c: activeUiClass,
    },
  };
}

function normalizeMarkMapForDiff(
  examMap: Record<string, Record<string, number>> | undefined
): Record<string, Record<string, number>> {
  const out: Record<string, Record<string, number>> = {};
  if (!examMap || typeof examMap !== 'object') return out;
  for (const [stuId, subjMap] of Object.entries(examMap)) {
    if (!subjMap || typeof subjMap !== 'object') continue;
    const cleanSubj: Record<string, number> = {};
    for (const [subjId, val] of Object.entries(subjMap)) {
      if (typeof val === 'number' && Number.isFinite(val)) {
        cleanSubj[subjId] = val;
      }
    }
    if (Object.keys(cleanSubj).length > 0) {
      out[stuId] = cleanSubj;
    }
  }
  return out;
}

function examMarksDifferInScope(
  existingExam: Record<string, Record<string, number>> | undefined,
  incomingExam: Record<string, Record<string, number>> | undefined,
  allowedSubjects?: Set<string>
): boolean {
  const prev = normalizeMarkMapForDiff(existingExam);
  const next = normalizeMarkMapForDiff(incomingExam);
  const allStuIds = new Set([...Object.keys(prev), ...Object.keys(next)]);
  for (const stuId of allStuIds) {
    const pSubj = prev[stuId] || {};
    const nSubj = next[stuId] || {};
    const keys = new Set([...Object.keys(pSubj), ...Object.keys(nSubj)]);
    for (const k of keys) {
      if (allowedSubjects && !allowedSubjects.has(k)) continue;
      if (pSubj[k] !== nSubj[k]) return true;
    }
  }
  return false;
}

function examRemarksDiffer(
  existingRem: Record<string, Record<string, string>> | undefined,
  incomingRem: Record<string, Record<string, string>> | undefined,
  includeHeadRemark = false
): boolean {
  const prev = existingRem || {};
  const next = incomingRem || {};
  const fields = [
    'generalProgress',
    'teacher',
    ...(includeHeadRemark ? ['head'] : []),
    'parentReceived',
    'parentComment',
    'parentName',
    'parentPhone',
    'parentEmail',
    'parentSignature',
  ];
  const stuIds = new Set([...Object.keys(prev), ...Object.keys(next)]);
  for (const stuId of stuIds) {
    const p = prev[stuId] || {};
    const n = next[stuId] || {};
    for (const f of fields) {
      if ((p[f] || '') !== (n[f] || '')) return true;
    }
  }
  return false;
}

function sanitizeIncomingStudents(
  raw: SchoolStatePayload['stu'] | undefined,
  schoolId: string
): SchoolStatePayload['stu'] {
  if (!Array.isArray(raw)) return [];
  const validClasses = new Set<string>(VALID_CLASSES);
  const out: SchoolStatePayload['stu'] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = Number(item.id);
    if (!Number.isFinite(id) || id <= 0) continue;
    const cleanName = typeof item.n === 'string' ? item.n.trim() : '';
    if (!cleanName) continue;
    out.push({
      id,
      school_id: schoolId,
      regNo: typeof item.regNo === 'string' ? item.regNo.trim() : undefined,
      n: cleanName,
      x: item.x === 'K' ? 'K' : 'M',
      c: typeof item.c === 'string' && validClasses.has(item.c) ? item.c : 'VII',
      phone: typeof item.phone === 'string' ? item.phone.trim() : undefined,
    });
  }
  return out;
}

function normalizeExamDeadline(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const parsed = Date.parse(trimmed);
  if (!Number.isFinite(parsed)) return undefined;
  return new Date(parsed).toISOString();
}

function getEffectiveExamStatus(
  record: ExamLifecycleRecord | undefined,
  nowMs: number = Date.now()
): ExamLifecycleStatus {
  if (!record) return 'Draft';
  if (record.status === 'Published') return 'Published';
  if (record.status === 'Locked') return 'Locked';
  const deadline = normalizeExamDeadline(record.deadlineAt);
  if (deadline && nowMs >= Date.parse(deadline)) {
    return 'Locked';
  }
  return 'Draft';
}

function sanitizeExamStatuses(
  existing: Record<string, ExamLifecycleRecord> | undefined,
  incoming: Record<string, ExamLifecycleRecord> | undefined,
  user: SessionIdentity,
  schoolId: string,
  nowIso: string
): Record<string, ExamLifecycleRecord> {
  const next: Record<string, ExamLifecycleRecord> = { ...(existing || {}) };
  if (!incoming || typeof incoming !== 'object') return next;
  const validStatuses = new Set<ExamLifecycleStatus>(['Draft', 'Locked', 'Published']);
  for (const [examKey, rec] of Object.entries(incoming)) {
    if (!rec || typeof rec !== 'object' || !validStatuses.has(rec.status)) continue;
    const prevRec = next[examKey];
    const prevStatus = prevRec?.status || 'Draft';
    const prevDeadline = normalizeExamDeadline(prevRec?.deadlineAt);
    const nextDeadline = normalizeExamDeadline(rec.deadlineAt);
    if (!prevRec || prevStatus !== rec.status || prevDeadline !== nextDeadline) {
      const updatedRecord: ExamLifecycleRecord = {
        school_id: schoolId,
        status: rec.status,
        updatedAt: nowIso,
        updatedBy: user.username,
        updatedByName: user.fullName,
        role: user.role,
      };
      if (nextDeadline) {
        updatedRecord.deadlineAt = nextDeadline;
      }
      next[examKey] = updatedRecord;
    }
  }
  return next;
}

type MutationValidationResult =
  | { ok: true; nextState: SchoolStatePayload }
  | { ok: false; status: number; code: string; error: string };

/**
 * Validate and apply role-restricted mutations onto existing server state so:
 * - NO user (including Head Teacher and Super Admin) can modify marks or exam remarks when an exam is Locked, Published, or past deadline
 * - Teachers can ONLY modify marks/remarks in their assigned scope AND ONLY when effective exam status is 'Draft'
 * - Head Teachers (School Admin) can manage students, subjects, exam statuses/deadlines, marks, remarks, and school info
 *   within their school_id, while core grading formulas (thresholds/maxMark/gradeSystem/dM) stay locked
 * - Super Admin can update everything including grading formulas (still respecting locked/expired exam protection until reopened to Draft)
 */
function sanitizeStampOrSignatureDataUrl(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > 450_000) return undefined;
  if (!/^data:image\/(png|jpeg|jpg);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return undefined;
  return trimmed;
}

function sanitizeTeacherSignatureMap(
  raw: unknown
): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const out: Record<string, string> = {};
  for (const [cls, val] of Object.entries(raw as Record<string, unknown>)) {
    const clean = sanitizeStampOrSignatureDataUrl(val);
    if (clean) out[cls] = clean;
  }
  return out;
}

function sanitizeCommentTemplatesMap(
  raw: unknown
): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const allowedGrades = new Set(['A', 'B', 'C', 'D', 'E', 'F']);
  const out: Record<string, string> = {};
  for (const [grade, val] of Object.entries(raw as Record<string, unknown>)) {
    const g = grade.toUpperCase();
    if (!allowedGrades.has(g) || typeof val !== 'string') continue;
    const trimmed = val.trim().slice(0, 260);
    if (trimmed) out[g] = trimmed;
  }
  return out;
}

function applyRoleMutationWithValidation(
  existing: SchoolStatePayload,
  incoming: SchoolStatePayload,
  user: SessionIdentity,
  schoolId: string
): MutationValidationResult {
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();

  if (user.role === 'super_admin' || user.role === 'head_teacher' || user.role === 'class_teacher') {
    const maxAllowedMark =
      user.role === 'super_admin' && (incoming.set?.maxMark === 50 || incoming.set?.maxMark === 100)
        ? incoming.set.maxMark
        : existing.set.maxMark || 100;
    const allMarkKeysForRange = new Set([
      ...Object.keys(existing.marks || {}),
      ...Object.keys(incoming.marks || {}),
    ]);
    for (const examKey of allMarkKeysForRange) {
      const prevExam = existing.marks?.[examKey] || {};
      const nextExam = incoming.marks?.[examKey] || {};
      for (const [stuId, nextSubjMap] of Object.entries(nextExam)) {
        if (!nextSubjMap || typeof nextSubjMap !== 'object') continue;
        const prevSubjMap = prevExam[stuId] || {};
        for (const [subjId, val] of Object.entries(nextSubjMap)) {
          if (prevSubjMap[subjId] === val) continue;
          if (
            typeof val !== 'number' ||
            !Number.isFinite(val) ||
            val < 0 ||
            val > maxAllowedMark
          ) {
            return {
              ok: false,
              status: 400,
              code: 'INVALID_MARK',
              error: `Alama haiwezi kuzidi ukomo wa ${maxAllowedMark}! Tafadhali andika alama kati ya 0 na ${maxAllowedMark}.`,
            };
          }
        }
      }
    }
  }

  if (user.role === 'super_admin' || user.role === 'head_teacher') {
    const allMarkKeys = new Set([
      ...Object.keys(existing.marks || {}),
      ...Object.keys(incoming.marks || {}),
    ]);
    for (const examKey of allMarkKeys) {
      if (examMarksDifferInScope(existing.marks?.[examKey], incoming.marks?.[examKey])) {
        if (getEffectiveExamStatus(existing.examStatuses?.[examKey], nowMs) !== 'Draft') {
          return {
            ok: false,
            status: 403,
            code: 'EXAM_LOCKED',
            error:
              'Matokeo ya mtihani huu yamefungwa (Locked/Published) au muda wake umeisha. Fungua (Draft) kwanza kabla ya kuhariri alama.',
          };
        }
      }
    }

    const allRemarkKeys = new Set([
      ...Object.keys(existing.remarks || {}),
      ...Object.keys(incoming.remarks || {}),
    ]);
    for (const examKey of allRemarkKeys) {
      if (examRemarksDiffer(existing.remarks?.[examKey], incoming.remarks?.[examKey], true)) {
        if (getEffectiveExamStatus(existing.examStatuses?.[examKey], nowMs) !== 'Draft') {
          return {
            ok: false,
            status: 403,
            code: 'EXAM_LOCKED',
            error:
              'Maoni ya mtihani huu yamefungwa (Locked/Published) au muda wake umeisha. Fungua (Draft) kwanza kabla ya kuhariri.',
          };
        }
      }
    }
  }

  if (user.role === 'super_admin') {
    const nextExamStatuses = sanitizeExamStatuses(
      existing.examStatuses,
      incoming.examStatuses,
      user,
      schoolId,
      nowIso
    );
    const nextHeadSig =
      incoming.set && 'headSignature' in incoming.set
        ? sanitizeStampOrSignatureDataUrl(incoming.set.headSignature)
        : existing.set.headSignature;
    const nextSchoolStamp =
      incoming.set && 'schoolStamp' in incoming.set
        ? sanitizeStampOrSignatureDataUrl(incoming.set.schoolStamp)
        : existing.set.schoolStamp;
    const nextTeacherSigs =
      incoming.set && 'teacherSignatures' in incoming.set
        ? sanitizeTeacherSignatureMap(incoming.set.teacherSignatures) || {}
        : existing.set.teacherSignatures;
    const nextTeacherTemplates =
      incoming.set && 'teacherCommentTemplates' in incoming.set
        ? sanitizeCommentTemplatesMap(incoming.set.teacherCommentTemplates) || {}
        : existing.set.teacherCommentTemplates;
    const nextHeadTemplates =
      incoming.set && 'headCommentTemplates' in incoming.set
        ? sanitizeCommentTemplatesMap(incoming.set.headCommentTemplates) || {}
        : existing.set.headCommentTemplates;
    return {
      ok: true,
      nextState: stampSchoolIdOnState(
        {
          ...incoming,
          set: {
            ...incoming.set,
            councilType:
              incoming.set?.councilType === 'MANISPAA' || incoming.set?.councilType === 'WILAYA'
                ? incoming.set.councilType
                : existing.set.councilType,
            headSignature: nextHeadSig,
            schoolStamp: nextSchoolStamp,
            teacherSignatures: nextTeacherSigs,
            teacherCommentTemplates: nextTeacherTemplates,
            headCommentTemplates: nextHeadTemplates,
          },
          version: 2,
          examStatuses: nextExamStatuses,
          lastSaved: nowIso,
        },
        schoolId
      ),
    };
  }

  if (user.role === 'head_teacher') {
    const nextRemarks: SchoolStatePayload['remarks'] = { ...(existing.remarks || {}) };
    for (const [examKey, incomingStuRem] of Object.entries(incoming.remarks || {})) {
      nextRemarks[examKey] = { ...(nextRemarks[examKey] || {}) };
      for (const [stuId, remObj] of Object.entries(incomingStuRem || {})) {
        const curr = nextRemarks[examKey][stuId] || {};
        nextRemarks[examKey][stuId] = {
          ...curr,
          generalProgress: remObj?.generalProgress ?? curr.generalProgress,
          teacher: remObj?.teacher ?? curr.teacher,
          head: remObj?.head ?? curr.head,
        };
      }
    }

    const nextStu =
      Array.isArray(incoming.stu) ? sanitizeIncomingStudents(incoming.stu, schoolId) : existing.stu;
    const nextSubj =
      Array.isArray(incoming.subj) ? normalizeSchoolSubj(incoming.subj, schoolId) : existing.subj;
    const nextNid =
      typeof incoming.nid === 'number' && Number.isFinite(incoming.nid)
        ? Math.max(existing.nid || 1, incoming.nid)
        : existing.nid;
    const nextExamStatuses = sanitizeExamStatuses(
      existing.examStatuses,
      incoming.examStatuses,
      user,
      schoolId,
      nowIso
    );

    const nextState = stampSchoolIdOnState(
      {
        ...existing,
        set: {
          ...existing.set,
          // Head Teacher can update school metadata/dates/signatures/logo, NEVER grading scale/thresholds/maxMark/dM
          hal: typeof incoming.set?.hal === 'string' ? incoming.set.hal : existing.set.hal,
          councilType:
            incoming.set?.councilType === 'MANISPAA' || incoming.set?.councilType === 'WILAYA'
              ? incoming.set.councilType
              : existing.set.councilType,
          mkoa: typeof incoming.set?.mkoa === 'string' ? incoming.set.mkoa : existing.set.mkoa,
          kata: typeof incoming.set?.kata === 'string' ? incoming.set.kata : existing.set.kata,
          shule: typeof incoming.set?.shule === 'string' ? incoming.set.shule : existing.set.shule,
          regNo: typeof incoming.set?.regNo === 'string' ? incoming.set.regNo : existing.set.regNo,
          mwaka:
            typeof incoming.set?.mwaka === 'number' && Number.isFinite(incoming.set.mwaka)
              ? incoming.set.mwaka
              : existing.set.mwaka,
          mkuu: incoming.set?.mkuu ?? existing.set.mkuu,
          headSignature:
            incoming.set && 'headSignature' in incoming.set
              ? sanitizeStampOrSignatureDataUrl(incoming.set.headSignature)
              : existing.set.headSignature,
          schoolStamp:
            incoming.set && 'schoolStamp' in incoming.set
              ? sanitizeStampOrSignatureDataUrl(incoming.set.schoolStamp)
              : existing.set.schoolStamp,
          teacherNames:
            incoming.set?.teacherNames && typeof incoming.set.teacherNames === 'object'
              ? incoming.set.teacherNames
              : existing.set.teacherNames,
          teacherSignatures:
            incoming.set?.teacherSignatures && typeof incoming.set.teacherSignatures === 'object'
              ? sanitizeTeacherSignatureMap(incoming.set.teacherSignatures) || {}
              : existing.set.teacherSignatures,
          teacherCommentTemplates:
            incoming.set && 'teacherCommentTemplates' in incoming.set
              ? sanitizeCommentTemplatesMap(incoming.set.teacherCommentTemplates) || {}
              : existing.set.teacherCommentTemplates,
          headCommentTemplates:
            incoming.set && 'headCommentTemplates' in incoming.set
              ? sanitizeCommentTemplatesMap(incoming.set.headCommentTemplates) || {}
              : existing.set.headCommentTemplates,
          tareheKufunga: incoming.set?.tareheKufunga ?? existing.set.tareheKufunga,
          tareheKufungua: incoming.set?.tareheKufungua ?? existing.set.tareheKufungua,
          tareheYaRipoti: incoming.set?.tareheYaRipoti ?? existing.set.tareheYaRipoti,
          reopeningNote: incoming.set?.reopeningNote ?? existing.set.reopeningNote,
          schoolLogo:
            incoming.set && 'schoolLogo' in incoming.set
              ? incoming.set.schoolLogo
              : existing.set.schoolLogo,
          systemLogo:
            incoming.set && 'schoolLogo' in incoming.set
              ? undefined
              : existing.set.systemLogo,
        },
        stu: nextStu,
        subj: nextSubj,
        nid: nextNid,
        marks: incoming.marks ?? existing.marks,
        remarks: nextRemarks,
        examStatuses: nextExamStatuses,
        ui: existing.ui,
        lastSaved: nowIso,
      },
      schoolId
    );
    return { ok: true, nextState };
  }

  if (user.role === 'class_teacher') {
    const allowedClasses = new Set(user.assignedClasses);
    const nextRemarks: SchoolStatePayload['remarks'] = { ...(existing.remarks || {}) };

    for (const [examKey, incomingStuRem] of Object.entries(incoming.remarks || {})) {
      const cls = examKey.split('|')[3];
      if (!cls || !allowedClasses.has(cls)) continue;
      if (examRemarksDiffer(existing.remarks?.[examKey], incomingStuRem)) {
        const status = getEffectiveExamStatus(existing.examStatuses?.[examKey], nowMs);
        if (status !== 'Draft') {
          return {
            ok: false,
            status: 403,
            code: 'EXAM_LOCKED',
            error: 'Matokeo ya mtihani huu yamefungwa (Locked/Published). Walimu hawawezi kuhariri.',
          };
        }
      }
      nextRemarks[examKey] = { ...(nextRemarks[examKey] || {}) };
      for (const [stuId, remObj] of Object.entries(incomingStuRem || {})) {
        const curr = nextRemarks[examKey][stuId] || {};
        nextRemarks[examKey][stuId] = {
          ...curr,
          generalProgress: remObj?.generalProgress ?? curr.generalProgress,
          teacher: remObj?.teacher ?? curr.teacher,
          parentReceived: remObj?.parentReceived ?? curr.parentReceived,
          parentComment: remObj?.parentComment ?? curr.parentComment,
          parentName: remObj?.parentName ?? curr.parentName,
          parentPhone: remObj?.parentPhone ?? curr.parentPhone,
          parentEmail: remObj?.parentEmail ?? curr.parentEmail,
          parentSignature:
            remObj && 'parentSignature' in remObj ? remObj.parentSignature : curr.parentSignature,
        };
      }
    }

    const nextTeacherNames = { ...(existing.set.teacherNames || {}) };
    const nextTeacherSignatures = { ...(existing.set.teacherSignatures || {}) };
    for (const cls of allowedClasses) {
      if (incoming.set?.teacherNames && cls in incoming.set.teacherNames) {
        nextTeacherNames[cls] = incoming.set.teacherNames[cls];
      }
      if (incoming.set?.teacherSignatures && cls in incoming.set.teacherSignatures) {
        const sigVal = sanitizeStampOrSignatureDataUrl(incoming.set.teacherSignatures[cls]);
        if (sigVal) nextTeacherSignatures[cls] = sigVal;
        else delete nextTeacherSignatures[cls];
      }
    }

    const nextMarks: SchoolStatePayload['marks'] = { ...(existing.marks || {}) };
    if (incoming.marks) {
      const allExamKeys = new Set([
        ...Object.keys(existing.marks || {}),
        ...Object.keys(incoming.marks || {}),
      ]);
      for (const examKey of allExamKeys) {
        const cls = examKey.split('|')[3];
        if (!cls || !allowedClasses.has(cls)) continue;
        if (examMarksDifferInScope(existing.marks?.[examKey], incoming.marks?.[examKey])) {
          if (!user.canEnterMarks) {
            return {
              ok: false,
              status: 403,
              code: 'MARKS_FORBIDDEN',
              error: 'Akaunti yako haina ruhusa ya kuingiza au kuhariri alama.',
            };
          }
          const status = getEffectiveExamStatus(existing.examStatuses?.[examKey], nowMs);
          if (status !== 'Draft') {
            return {
              ok: false,
              status: 403,
              code: 'EXAM_LOCKED',
              error: 'Matokeo ya mtihani huu yamefungwa (Locked/Published). Walimu hawawezi kuhariri alama.',
            };
          }
          if (incoming.marks[examKey]) {
            nextMarks[examKey] = incoming.marks[examKey];
          }
        }
      }
    }

    return {
      ok: true,
      nextState: stampSchoolIdOnState(
        {
          ...existing,
          set: {
            ...existing.set,
            teacherNames: nextTeacherNames,
            teacherSignatures: nextTeacherSignatures,
          },
          marks: nextMarks,
          remarks: nextRemarks,
          lastSaved: nowIso,
        },
        schoolId
      ),
    };
  }

  // subject_teacher: FULL class_teacher rights in homeroomClasses; STRICT subject-only rights in other assignedClasses
  if (user.role === 'subject_teacher') {
    const homeroomClasses = new Set(Array.isArray(user.homeroomClasses) ? user.homeroomClasses : []);
    const allowedClasses = new Set([...user.assignedClasses, ...homeroomClasses]);
    const maxAllowedMark = existing.set.maxMark || 100;
    const nextMarks: SchoolStatePayload['marks'] = { ...(existing.marks || {}) };
    const nextRemarks: SchoolStatePayload['remarks'] = { ...(existing.remarks || {}) };
    const nextTeacherNames = { ...(existing.set.teacherNames || {}) };
    const nextTeacherSignatures = { ...(existing.set.teacherSignatures || {}) };

    if (homeroomClasses.size > 0) {
      for (const [examKey, incomingStuRem] of Object.entries(incoming.remarks || {})) {
        const cls = examKey.split('|')[3];
        if (!cls || !homeroomClasses.has(cls)) continue;
        if (examRemarksDiffer(existing.remarks?.[examKey], incomingStuRem)) {
          const status = getEffectiveExamStatus(existing.examStatuses?.[examKey], nowMs);
          if (status !== 'Draft') {
            return {
              ok: false,
              status: 403,
              code: 'EXAM_LOCKED',
              error: 'Matokeo ya mtihani huu yamefungwa (Locked/Published). Walimu hawawezi kuhariri.',
            };
          }
        }
        nextRemarks[examKey] = { ...(nextRemarks[examKey] || {}) };
        for (const [stuId, remObj] of Object.entries(incomingStuRem || {})) {
          const curr = nextRemarks[examKey][stuId] || {};
          nextRemarks[examKey][stuId] = {
            ...curr,
            generalProgress: remObj?.generalProgress ?? curr.generalProgress,
            teacher: remObj?.teacher ?? curr.teacher,
            parentReceived: remObj?.parentReceived ?? curr.parentReceived,
            parentComment: remObj?.parentComment ?? curr.parentComment,
            parentName: remObj?.parentName ?? curr.parentName,
            parentPhone: remObj?.parentPhone ?? curr.parentPhone,
            parentEmail: remObj?.parentEmail ?? curr.parentEmail,
            parentSignature:
              remObj && 'parentSignature' in remObj ? remObj.parentSignature : curr.parentSignature,
          };
        }
      }

      for (const cls of homeroomClasses) {
        if (incoming.set?.teacherNames && cls in incoming.set.teacherNames) {
          nextTeacherNames[cls] = incoming.set.teacherNames[cls];
        }
        if (incoming.set?.teacherSignatures && cls in incoming.set.teacherSignatures) {
          const sigVal = sanitizeStampOrSignatureDataUrl(incoming.set.teacherSignatures[cls]);
          if (sigVal) nextTeacherSignatures[cls] = sigVal;
          else delete nextTeacherSignatures[cls];
        }
      }
    }

    if (incoming.marks) {
      // Reject explicit attempts to submit marks for unassigned classes or unassigned subjects (outside homeroomClasses)
      for (const [examKey, incStuMap] of Object.entries(incoming.marks)) {
        const cls = examKey.split('|')[3];
        if (!incStuMap || typeof incStuMap !== 'object') continue;
        const hasAnyScores = Object.values(incStuMap).some(
          (subjMap) => subjMap && typeof subjMap === 'object' && Object.keys(subjMap).length > 0
        );
        if (!cls || !allowedClasses.has(cls)) {
          if (hasAnyScores) {
            return {
              ok: false,
              status: 403,
              code: 'CLASS_FORBIDDEN',
              error: 'Huna ruhusa ya kujaza au kuhariri alama za darasa ambalo hujapangiwa.',
            };
          }
          continue;
        }
        const isHomeroom = homeroomClasses.has(cls);
        const classAllowedSubjects = isHomeroom ? null : getServerAssignedSubjectsForClass(user, cls);
        for (const subjMap of Object.values(incStuMap)) {
          if (!subjMap || typeof subjMap !== 'object') continue;
          for (const [subjId, rawVal] of Object.entries(subjMap)) {
            if (!isHomeroom && !classAllowedSubjects!.has(subjId)) {
              return {
                ok: false,
                status: 403,
                code: 'SUBJECT_FORBIDDEN',
                error: 'Huna ruhusa ya kujaza au kuhariri alama za somo ambalo hujapangiwa.',
              };
            }
            if (typeof rawVal !== 'number' || !Number.isFinite(rawVal) || rawVal < 0 || rawVal > maxAllowedMark) {
              return {
                ok: false,
                status: 400,
                code: 'INVALID_MARK',
                error: `Alama haiwezi kuzidi ukomo wa ${maxAllowedMark}! Tafadhali andika alama kati ya 0 na ${maxAllowedMark}.`,
              };
            }
          }
        }
      }

      const allExamKeys = new Set([
        ...Object.keys(existing.marks || {}),
        ...Object.keys(incoming.marks || {}),
      ]);
      for (const examKey of allExamKeys) {
        const cls = examKey.split('|')[3];
        if (!cls || !allowedClasses.has(cls)) continue;
        if (homeroomClasses.has(cls)) {
          if (examMarksDifferInScope(existing.marks?.[examKey], incoming.marks?.[examKey])) {
            if (!user.canEnterMarks) {
              return {
                ok: false,
                status: 403,
                code: 'MARKS_FORBIDDEN',
                error: 'Akaunti yako haina ruhusa ya kuingiza au kuhariri alama.',
              };
            }
            const status = getEffectiveExamStatus(existing.examStatuses?.[examKey], nowMs);
            if (status !== 'Draft') {
              return {
                ok: false,
                status: 403,
                code: 'EXAM_LOCKED',
                error: 'Matokeo ya mtihani huu yamefungwa (Locked/Published). Walimu hawawezi kuhariri alama.',
              };
            }
            if (incoming.marks[examKey]) {
              nextMarks[examKey] = incoming.marks[examKey];
            }
          }
          continue;
        }
        const classAllowedSubjects = getServerAssignedSubjectsForClass(user, cls);
        if (classAllowedSubjects.size === 0) continue;
        if (
          examMarksDifferInScope(
            existing.marks?.[examKey],
            incoming.marks?.[examKey],
            classAllowedSubjects
          )
        ) {
          if (!user.canEnterMarks) {
            return {
              ok: false,
              status: 403,
              code: 'MARKS_FORBIDDEN',
              error: 'Akaunti yako haina ruhusa ya kuingiza au kuhariri alama.',
            };
          }
          const status = getEffectiveExamStatus(existing.examStatuses?.[examKey], nowMs);
          if (status !== 'Draft') {
            return {
              ok: false,
              status: 403,
              code: 'EXAM_LOCKED',
              error: 'Matokeo ya mtihani huu yamefungwa (Locked/Published). Walimu hawawezi kuhariri alama.',
            };
          }

          nextMarks[examKey] = { ...(nextMarks[examKey] || {}) };
          const stuScores = incoming.marks?.[examKey] || {};
          const stuIdsToCheck = new Set([
            ...Object.keys(nextMarks[examKey]),
            ...Object.keys(stuScores),
          ]);
          for (const stuId of stuIdsToCheck) {
            const currStu = { ...(nextMarks[examKey][stuId] || {}) };
            const incStu = stuScores[stuId] || {};
            for (const subjId of classAllowedSubjects) {
              if (
                subjId in incStu &&
                typeof incStu[subjId] === 'number' &&
                Number.isFinite(incStu[subjId]) &&
                incStu[subjId] >= 0 &&
                incStu[subjId] <= maxAllowedMark
              ) {
                currStu[subjId] = incStu[subjId];
              } else {
                delete currStu[subjId];
              }
            }
            nextMarks[examKey][stuId] = currStu;
          }
        }
      }
    }

    return {
      ok: true,
      nextState: stampSchoolIdOnState(
        {
          ...existing,
          ...(homeroomClasses.size > 0
            ? {
                set: {
                  ...existing.set,
                  teacherNames: nextTeacherNames,
                  teacherSignatures: nextTeacherSignatures,
                },
                remarks: nextRemarks,
              }
            : {}),
          marks: nextMarks,
          lastSaved: nowIso,
        },
        schoolId
      ),
    };
  }

  return { ok: true, nextState: existing };
}

function toPublicStaffUser(u: StaffUserRecord) {
  return {
    id: u.id,
    schoolId: u.schoolId,
    school_id: u.schoolId,
    username: u.username,
    fullName: u.fullName,
    phone: u.phone || '',
    role: u.role,
    assignedClasses: u.assignedClasses,
    assignedSubjects: u.assignedSubjects,
    subjectAssignments: u.subjectAssignments,
    homeroomClasses: Array.isArray(u.homeroomClasses) ? u.homeroomClasses : [],
    canEnterMarks: u.canEnterMarks,
    mustChangePassword: Boolean(u.mustChangePassword),
    active: u.active,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    lastLoginAt: u.lastLoginAt || '',
    signature: u.signature || '',
  };
}

export async function createApp(options: { listen?: boolean } = {}): Promise<express.Express> {
  ensureDataDirs();
  const app = express();
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '15mb' }));

  type RealtimeEventPayload = {
    type:
      | 'school_state_updated'
      | 'schools_updated'
      | 'ward_updated'
      | 'branding_updated'
      | 'preferences_updated'
      | 'global_settings_updated'
      | 'announcements_updated';
    schoolId?: string;
    userId?: string;
    clientId?: string;
    lastSaved?: string;
  };
  const realtimeClients = new Set<{ res: Response; user: SessionIdentity }>();

  function broadcastRealtimeEvent(event: RealtimeEventPayload) {
    const serialized = `data: ${JSON.stringify(event)}\n\n`;
    for (const client of realtimeClients) {
      if (
        event.type !== 'ward_updated' &&
        event.type !== 'global_settings_updated' &&
        event.type !== 'announcements_updated' &&
        event.schoolId &&
        client.user.role !== 'super_admin' &&
        client.user.schoolId !== event.schoolId
      ) {
        continue;
      }
      if (
        event.type === 'announcements_updated' &&
        event.schoolId &&
        client.user.role !== 'super_admin' &&
        client.user.schoolId !== event.schoolId
      ) {
        continue;
      }
      if (
        event.type === 'schools_updated' &&
        !event.schoolId &&
        client.user.role !== 'super_admin'
      ) {
        continue;
      }
      if (event.type === 'preferences_updated' && event.userId && client.user.id !== event.userId) {
        continue;
      }
      try {
        client.res.write(serialized);
      } catch {
        realtimeClients.delete(client);
      }
    }
  }

  app.get('/api/realtime/events', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    const entry = { res, user };
    realtimeClients.add(entry);

    const heartbeat = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(heartbeat);
        realtimeClients.delete(entry);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(heartbeat);
      realtimeClients.delete(entry);
    });
  });

  // Auth Status
  app.get('/api/auth/status', (_req, res) => {
    const status = isAuthConfigured();
    res.json({
      configured: status.configured,
      needsSetup: !status.configured,
      viaEnv: status.viaEnv,
    });
  });

  // Session restoration & sliding persistence check
  app.get('/api/auth/session', (req, res) => {
    const status = isAuthConfigured();
    const { token, source } = extractSessionToken(req);

    if (!token || !status.configured) {
      if (source === 'cookie') clearSessionCookie(req, res);
      res.json({
        configured: status.configured,
        needsSetup: !status.configured,
        viaEnv: status.viaEnv,
        authenticated: false,
        expired: false,
      });
      return;
    }

    const verified = verifySessionToken(token);
    if (!verified) {
      if (source === 'cookie') clearSessionCookie(req, res);
      res.json({
        configured: status.configured,
        needsSetup: !status.configured,
        viaEnv: status.viaEnv,
        authenticated: false,
        expired: true,
      });
      return;
    }

    const resolved = resolveLiveIdentityWithStatus(verified);
    if (!resolved.identity) {
      if (source === 'cookie') clearSessionCookie(req, res);
      res.json({
        configured: status.configured,
        needsSetup: !status.configured,
        viaEnv: status.viaEnv,
        authenticated: false,
        expired: true,
        suspended: resolved.reason === 'SCHOOL_SUSPENDED',
        code: resolved.reason,
        error:
          resolved.reason === 'SCHOOL_SUSPENDED'
            ? 'Subscription / Account Suspended — Shule yako imesimamishwa na Admin Mkuu.'
            : undefined,
      });
      return;
    }
    const identity = resolved.identity;

    let ver = '';
    if (identity.role === 'super_admin') {
      ver = getSuperAdminCredVersion();
    } else {
      const liveStaff = readUsers().find((u) => u.id === identity.id);
      ver = liveStaff ? getStaffCredVersion(liveStaff) : '';
    }

    const refreshedToken = signSessionToken({
      id: identity.id,
      sub: identity.username,
      role: identity.role,
      schoolId: identity.schoolId,
      ver,
    });
    setSessionCookie(req, res, refreshedToken);

    res.json({
      configured: true,
      needsSetup: false,
      viaEnv: status.viaEnv,
      authenticated: true,
      token: refreshedToken,
      user: identity,
    });
  });

  // Explicit logout: clear persistent session cookie & revoke active token
  app.post('/api/auth/logout', (req, res) => {
    if (!hasValidCsrfContext(req)) {
      res.status(403).json({ error: 'Ombi limekataliwa kwa sababu za kiusalama.' });
      return;
    }
    const header = req.headers.authorization;
    if (header && header.startsWith('Bearer ')) {
      const bearer = header.slice('Bearer '.length).trim();
      if (bearer) revokeToken(bearer);
    }
    const cookies = parseCookies(req.headers.cookie);
    const cookieToken = cookies[SESSION_COOKIE_NAME]?.trim();
    if (cookieToken) {
      revokeToken(cookieToken);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // First-run atomic Super Admin claim/setup
  app.post('/api/auth/setup', (req, res) => {
    const status = isAuthConfigured();
    if (status.configured) {
      res.status(409).json({
        error: 'Akaunti ya Admin Mkuu tayari imeshasanidiwa. Tafadhali tumia fomu ya kuingia.',
      });
      return;
    }

    const username =
      typeof req.body?.username === 'string' ? normalizeEmailInput(req.body.username) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const phone =
      typeof req.body?.phone === 'string' ? normalizePhoneInput(req.body.phone) : '';

    if (!isValidEmail(username)) {
      res.status(400).json({
        error: 'Weka barua pepe sahihi ya Admin Mkuu (mfano: gmkolokoti2016@gmail.com).',
      });
      return;
    }
    if (phone && !isValidPhoneNumber(phone)) {
      res.status(400).json({
        error: 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).',
      });
      return;
    }
    if (!isValidCapitalStartPassword(password)) {
      res.status(400).json({
        error: 'Nenosiri lazima lianze na herufi kubwa (A–Z) na liwe na angalau herufi 6.',
      });
      return;
    }

    const { salt, hash } = hashPassword(password);
    const nowIso = new Date().toISOString();
    writeStoredAdmin({
      username,
      ...(phone ? { phone } : {}),
      salt,
      passwordHash: hash,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastLoginAt: nowIso,
    });

    const remember = req.body?.remember !== false;
    const token = signSessionToken({
      id: 'super_admin',
      sub: username,
      role: 'super_admin',
      schoolId: null,
      ver: computeCredentialVersion(hash),
    });
    setSessionCookie(req, res, token, remember);

    res.status(201).json({
      token,
      user: {
        id: 'super_admin',
        username,
        fullName: 'Admin Mkuu',
        phone,
        role: 'super_admin',
        schoolId: null,
        school_id: null,
        assignedClasses: [...VALID_CLASSES],
        assignedSubjects: [],
        canEnterMarks: true,
        viaEnv: false,
      },
    });
  });

  // Unified Login (Super Admin + Multi-School Staff Roles; supports Email/Username or Phone + Password)
  app.post('/api/auth/login', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Majaribio mengi mno ya kuingia. Subiri dakika chache kisha jaribu tena.',
      });
      return;
    }

    const status = isAuthConfigured();
    if (!status.configured) {
      res.status(400).json({
        error: 'Akaunti ya Admin Mkuu haijawekwa bado. Tafadhali kamilisha usajili wa kwanza.',
        needsSetup: true,
      });
      return;
    }

    const rawUsername = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const isPhoneMode = req.body?.loginMode === 'phone';
    if (!rawUsername || !password) {
      res.status(400).json({
        error: isPhoneMode
          ? 'Weka namba ya simu na nenosiri.'
          : 'Weka jina la mtumiaji na nenosiri.',
      });
      return;
    }

    const remember = req.body?.remember !== false;

    // 1. Check Super Admin
    const adminMatch = verifySuperAdmin(rawUsername, password);
    if (adminMatch) {
      clearFailedLogin(clientIp);
      recordSuperAdminLastLogin();
      const token = signSessionToken({
        id: 'super_admin',
        sub: adminMatch.username,
        role: 'super_admin',
        schoolId: null,
        ver: getSuperAdminCredVersion(),
      });
      setSessionCookie(req, res, token, remember);
      res.json({
        token,
        user: {
          id: 'super_admin',
          username: adminMatch.username,
          fullName: 'Admin Mkuu',
          phone: adminMatch.phone || getSuperAdminPhone(),
          role: 'super_admin',
          schoolId: null,
          school_id: null,
          assignedClasses: [...VALID_CLASSES],
          assignedSubjects: [],
          canEnterMarks: true,
          viaEnv: adminMatch.viaEnv,
        },
      });
      return;
    }

    // 2. Check Registered School Staff Users (supports email, local username before @, or registered phone)
    const staffResult = findAuthenticatedStaffUser(rawUsername, password);
    if (staffResult.ambiguous) {
      res.status(409).json({
        code: 'AMBIGUOUS_PHONE',
        error:
          'Namba hii ya simu inatumika na akaunti zaidi ya moja. Tafadhali ingia kwa Barua Pepe na Nenosiri.',
      });
      return;
    }

    const staff = staffResult.user;
    if (!staff) {
      if (readUsers().length === 0) {
        res.status(503).json({
          code: 'SERVER_SYNC_PENDING',
          error:
            'Orodha ya watumiaji haijapakiwa kwenye seva hii bado (baada ya kuanzishwa upya). Tafadhali mwambie Admin Mkuu aingie na kusawazisha taarifa kutoka Google Cloud kisha jaribu tena.',
        });
        return;
      }
      recordFailedLogin(clientIp);
      res.status(401).json({
        error: isPhoneMode
          ? 'Namba ya simu au nenosiri si sahihi (hakikisha namba imesajiliwa kwenye akaunti yako).'
          : 'Jina la mtumiaji au nenosiri si sahihi.',
      });
      return;
    }

    if (!staff.active) {
      res.status(403).json({
        code: 'USER_DISABLED',
        error: 'AKAUNTI YAKO IMESIMAMISHWA KWA MUDA, TAFADHALI WASILIANA NA ADMIN - 0676625503',
      });
      return;
    }

    const school = readSchoolsIndex().find((s) => s.id === staff.schoolId);
    if (!school || !school.active) {
      res.status(403).json({
        code: 'SCHOOL_SUSPENDED',
        error:
          'Subscription / Account Suspended — Usajili wa shule yako umesimamishwa na Admin Mkuu. Wasiliana naye kurejesha huduma.',
      });
      return;
    }

    clearFailedLogin(clientIp);
    recordStaffLastLogin(staff.id);
    const token = signSessionToken({
      id: staff.id,
      sub: staff.username,
      role: staff.role,
      schoolId: staff.schoolId,
      ver: getStaffCredVersion(staff),
    });
    setSessionCookie(req, res, token, remember);

    res.json({
      token,
      user: {
        id: staff.id,
        username: staff.username,
        fullName: staff.fullName,
        phone: staff.phone || '',
        role: staff.role,
        schoolId: staff.schoolId,
        school_id: staff.schoolId,
        schoolName: school.name,
        assignedClasses: staff.assignedClasses,
        assignedSubjects: staff.assignedSubjects,
        subjectAssignments: staff.subjectAssignments,
        homeroomClasses: Array.isArray(staff.homeroomClasses) ? staff.homeroomClasses : [],
        canEnterMarks: staff.canEnterMarks,
        mustChangePassword: Boolean(staff.mustChangePassword),
        viaEnv: false,
      },
    });
  });

  // Verified Firebase Phone OTP Login (strictly mapped to an existing registered admin or staff phone)
  app.post('/api/auth/phone-login', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Majaribio mengi mno ya kuingia. Subiri dakika chache kisha jaribu tena.',
      });
      return;
    }
    if (!hasValidCsrfContext(req)) {
      res.status(403).json({ error: 'Ombi limekataliwa kwa sababu za kiusalama.' });
      return;
    }

    const status = isAuthConfigured();
    if (!status.configured) {
      res.status(400).json({
        error: 'Akaunti ya Admin Mkuu haijawekwa bado. Tafadhali kamilisha usajili wa kwanza.',
        needsSetup: true,
      });
      return;
    }

    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken) {
      res.status(400).json({ error: 'Uthibitisho wa namba ya simu (OTP) unahitajika.' });
      return;
    }

    let verifiedPhone: { uid: string; phoneNumber: string } | null = null;
    try {
      verifiedPhone = await verifyFirebasePhoneIdToken(idToken);
    } catch {
      res.status(503).json({
        error: 'Imeshindikana kuthibitisha namba ya simu. Angalia intaneti yako kisha jaribu tena.',
      });
      return;
    }

    if (!verifiedPhone) {
      recordFailedLogin(clientIp);
      res.status(401).json({ error: 'Uthibitisho wa SMS OTP si sahihi au muda wake umeisha.' });
      return;
    }

    const targetCanonical = canonicalizePhoneDigits(verifiedPhone.phoneNumber);
    if (!targetCanonical) {
      res.status(400).json({ error: 'Namba ya simu si sahihi.' });
      return;
    }

    const adminPhone = getSuperAdminPhone();
    const matchesAdmin = Boolean(
      adminPhone && canonicalizePhoneDigits(adminPhone) === targetCanonical
    );
    const matchingStaff = readUsers().filter(
      (u) => u.phone && canonicalizePhoneDigits(u.phone) === targetCanonical
    );

    if (!matchesAdmin && matchingStaff.length === 0) {
      recordFailedLogin(clientIp);
      res.status(403).json({
        code: 'PHONE_NOT_REGISTERED',
        error:
          'Namba hii ya simu haijasajiliwa kwenye akaunti yoyote ya shule au Admin Mkuu. Wasiliana na msimamizi wako au ingia kwa Barua Pepe.',
      });
      return;
    }

    if ((matchesAdmin ? 1 : 0) + matchingStaff.length > 1) {
      res.status(409).json({
        code: 'AMBIGUOUS_PHONE',
        error:
          'Namba hii ya simu imeunganishwa na akaunti zaidi ya moja. Tafadhali ingia kwa Barua Pepe na Nenosiri.',
      });
      return;
    }

    const remember = req.body?.remember !== false;

    if (matchesAdmin) {
      const effectiveStored = getEffectiveStoredAdmin();
      const envCreds = getEnvCredentials();
      const stored = readStoredAdmin();
      const adminUsername =
        effectiveStored?.username || envCreds?.username || stored?.username || PRIMARY_SYSTEM_OWNER_EMAIL;
      clearFailedLogin(clientIp);
      const token = signSessionToken({
        id: 'super_admin',
        sub: adminUsername,
        role: 'super_admin',
        schoolId: null,
        ver: getSuperAdminCredVersion(),
      });
      setSessionCookie(req, res, token, remember);
      res.json({
        token,
        user: {
          id: 'super_admin',
          username: adminUsername,
          fullName: 'Admin Mkuu',
          phone: adminPhone,
          role: 'super_admin',
          schoolId: null,
          school_id: null,
          assignedClasses: [...VALID_CLASSES],
          assignedSubjects: [],
          canEnterMarks: true,
          viaEnv: status.viaEnv,
        },
      });
      return;
    }

    const staff = matchingStaff[0];
    if (!staff.active) {
      res.status(403).json({
        code: 'USER_DISABLED',
        error: 'AKAUNTI YAKO IMESIMAMISHWA KWA MUDA, TAFADHALI WASILIANA NA ADMIN - 0676625503',
      });
      return;
    }

    const school = readSchoolsIndex().find((s) => s.id === staff.schoolId);
    if (!school || !school.active) {
      res.status(403).json({
        code: 'SCHOOL_SUSPENDED',
        error:
          'Subscription / Account Suspended — Usajili wa shule yako umesimamishwa na Admin Mkuu. Wasiliana naye kurejesha huduma.',
      });
      return;
    }

    clearFailedLogin(clientIp);
    const token = signSessionToken({
      id: staff.id,
      sub: staff.username,
      role: staff.role,
      schoolId: staff.schoolId,
      ver: getStaffCredVersion(staff),
    });
    setSessionCookie(req, res, token, remember);

    res.json({
      token,
      user: {
        id: staff.id,
        username: staff.username,
        fullName: staff.fullName,
        phone: staff.phone || '',
        role: staff.role,
        schoolId: staff.schoolId,
        school_id: staff.schoolId,
        schoolName: school.name,
        assignedClasses: staff.assignedClasses,
        assignedSubjects: staff.assignedSubjects,
        subjectAssignments: staff.subjectAssignments,
        homeroomClasses: Array.isArray(staff.homeroomClasses) ? staff.homeroomClasses : [],
        canEnterMarks: staff.canEnterMarks,
        mustChangePassword: Boolean(staff.mustChangePassword),
        viaEnv: false,
      },
    });
  });

  // Server-side NextSMS Login OTP (used automatically when NextSMS is configured; falls back to Firebase if unconfigured)
  interface PhoneOtpChallenge {
    canonicalPhone: string;
    codeHash: string;
    expiresAt: number;
    attempts: number;
  }
  const phoneOtpChallenges = new Map<string, PhoneOtpChallenge>();
  const phoneOtpSendTracker = new Map<string, { count: number; resetAt: number; lastSentAt: number }>();

  function pruneExpiredPhoneOtpState(now: number) {
    if (phoneOtpChallenges.size > 150) {
      for (const [k, v] of phoneOtpChallenges.entries()) {
        if (v.expiresAt <= now) phoneOtpChallenges.delete(k);
      }
    }
    if (phoneOtpSendTracker.size > 200) {
      for (const [k, v] of phoneOtpSendTracker.entries()) {
        if (v.resetAt <= now) phoneOtpSendTracker.delete(k);
      }
    }
  }

  function computePhoneOtpDigest(challengeId: string, canonicalPhone: string, otp: string): string {
    return crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(`${challengeId}:${canonicalPhone}:${otp}`)
      .digest('hex');
  }

  function maskPhoneForDisplay(canonicalPhone: string): string {
    if (canonicalPhone.length <= 6) return canonicalPhone;
    const head = canonicalPhone.slice(0, 5);
    const tail = canonicalPhone.slice(-3);
    return `+${head}${'*'.repeat(Math.max(3, canonicalPhone.length - 8))}${tail}`;
  }

  function resolvePhoneLoginTarget(targetCanonical: string, viaEnv: boolean) {
    const adminPhone = getSuperAdminPhone();
    const matchesAdmin = Boolean(
      adminPhone && canonicalizePhoneDigits(adminPhone) === targetCanonical
    );
    const matchingStaff = readUsers().filter(
      (u) => u.phone && canonicalizePhoneDigits(u.phone) === targetCanonical
    );

    if (!matchesAdmin && matchingStaff.length === 0) {
      return {
        ok: false as const,
        status: 403,
        code: 'PHONE_NOT_REGISTERED',
        error:
          'Namba hii ya simu haijasajiliwa kwenye akaunti yoyote ya shule au Admin Mkuu. Ingia kwa Barua Pepe kisha uweke namba kwenye mipangilio au tumia namba iliyosajiliwa.',
      };
    }

    if ((matchesAdmin ? 1 : 0) + matchingStaff.length > 1) {
      return {
        ok: false as const,
        status: 409,
        code: 'AMBIGUOUS_PHONE',
        error:
          'Namba hii ya simu imeunganishwa na akaunti zaidi ya moja. Tafadhali ingia kwa Barua Pepe na Nenosiri.',
      };
    }

    if (matchesAdmin) {
      const effectiveStored = getEffectiveStoredAdmin();
      const envCreds = getEnvCredentials();
      const stored = readStoredAdmin();
      const adminUsername =
        effectiveStored?.username || envCreds?.username || stored?.username || PRIMARY_SYSTEM_OWNER_EMAIL;
      return {
        ok: true as const,
        kind: 'super_admin' as const,
        tokenPayload: {
          id: 'super_admin',
          sub: adminUsername,
          role: 'super_admin' as const,
          schoolId: null,
          ver: getSuperAdminCredVersion(),
        },
        user: {
          id: 'super_admin',
          username: adminUsername,
          fullName: 'Admin Mkuu',
          phone: adminPhone,
          role: 'super_admin' as const,
          schoolId: null,
          school_id: null,
          assignedClasses: [...VALID_CLASSES],
          assignedSubjects: [],
          canEnterMarks: true,
          viaEnv,
        },
      };
    }

    const staff = matchingStaff[0];
    if (!staff.active) {
      return {
        ok: false as const,
        status: 403,
        code: 'USER_DISABLED',
        error: 'AKAUNTI YAKO IMESIMAMISHWA KWA MUDA, TAFADHALI WASILIANA NA ADMIN - 0676625503',
      };
    }

    const school = readSchoolsIndex().find((s) => s.id === staff.schoolId);
    if (!school || !school.active) {
      return {
        ok: false as const,
        status: 403,
        code: 'SCHOOL_SUSPENDED',
        error:
          'Subscription / Account Suspended — Usajili wa shule yako umesimamishwa na Admin Mkuu. Wasiliana naye kurejesha huduma.',
      };
    }

    return {
      ok: true as const,
      kind: 'staff' as const,
      tokenPayload: {
        id: staff.id,
        sub: staff.username,
        role: staff.role,
        schoolId: staff.schoolId,
        ver: getStaffCredVersion(staff),
      },
      user: {
        id: staff.id,
        username: staff.username,
        fullName: staff.fullName,
        phone: staff.phone || '',
        role: staff.role,
        schoolId: staff.schoolId,
        school_id: staff.schoolId,
        schoolName: school.name,
        assignedClasses: staff.assignedClasses,
        assignedSubjects: staff.assignedSubjects,
        subjectAssignments: staff.subjectAssignments,
        homeroomClasses: Array.isArray(staff.homeroomClasses) ? staff.homeroomClasses : [],
        canEnterMarks: staff.canEnterMarks,
        mustChangePassword: Boolean(staff.mustChangePassword),
        viaEnv: false,
      },
    };
  }

  app.post('/api/auth/phone-otp/send', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Majaribio mengi mno ya kuingia. Subiri dakika chache kisha jaribu tena.',
      });
      return;
    }
    if (!hasValidCsrfContext(req)) {
      res.status(403).json({ error: 'Ombi limekataliwa kwa sababu za kiusalama.' });
      return;
    }

    const status = isAuthConfigured();
    if (!status.configured) {
      res.status(400).json({
        error: 'Akaunti ya Admin Mkuu haijawekwa bado. Tafadhali kamilisha usajili wa kwanza.',
        needsSetup: true,
      });
      return;
    }

    const rawPhone = typeof req.body?.phone === 'string' ? normalizePhoneInput(req.body.phone) : '';
    const canonicalPhone = canonicalizePhoneDigits(rawPhone);
    const nextSmsTo = normalizeNextSmsPhone(rawPhone);
    if (!rawPhone || !canonicalPhone || !nextSmsTo) {
      res.status(400).json({
        error: 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).',
      });
      return;
    }

    const cfg = resolveNextSmsConfig();
    if (!cfg.configured) {
      res.json({
        provider: 'firebase',
        fallbackToFirebase: true,
      });
      return;
    }

    const resolvedTarget = resolvePhoneLoginTarget(canonicalPhone, status.viaEnv);
    if (!resolvedTarget.ok) {
      if (resolvedTarget.status === 403 && resolvedTarget.code === 'PHONE_NOT_REGISTERED') {
        recordFailedLogin(clientIp);
      }
      res.status(resolvedTarget.status).json({
        code: resolvedTarget.code,
        error: resolvedTarget.error,
      });
      return;
    }

    const now = Date.now();
    pruneExpiredPhoneOtpState(now);
    const tracker = phoneOtpSendTracker.get(canonicalPhone);
    if (tracker && tracker.resetAt > now) {
      const sinceLastMs = now - tracker.lastSentAt;
      if (sinceLastMs < 45_000) {
        const waitSec = Math.ceil((45_000 - sinceLastMs) / 1000);
        res.status(429).json({
          error: `Subiri sekunde ${waitSec} kabla ya kuomba kodi nyingine ya SMS.`,
        });
        return;
      }
      if (tracker.count >= 5) {
        res.status(429).json({
          error: 'Umeomba kodi za SMS mara nyingi mno. Subiri dakika 15 kisha jaribu tena.',
        });
        return;
      }
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    const challengeId = crypto.randomBytes(16).toString('hex');
    const codeHash = computePhoneOtpDigest(challengeId, canonicalPhone, otp);

    try {
      const upstreamRes = await fetch(`${cfg.baseUrl}/api/sms/${cfg.apiVersion}/text/single`, {
        method: 'POST',
        headers: {
          Authorization: cfg.authHeader,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          from: cfg.senderId,
          to: nextSmsTo,
          text: `Kodi yako ya kuingia mfumo wa matokeo ni: ${otp}. Itumike ndani ya dakika 5. Usimpe mtu yeyote.`,
          reference: `otp-${challengeId.slice(0, 12)}`,
        }),
        signal: AbortSignal.timeout(15000),
      });

      const parsed = (await upstreamRes.json().catch(() => ({}))) as {
        messages?: Array<{
          status?: { groupName?: string; name?: string; description?: string } | string;
        }>;
        message?: string;
        error?: string;
      };

      const firstStatus = Array.isArray(parsed.messages) ? parsed.messages[0]?.status : undefined;
      const statusGroup =
        typeof firstStatus === 'string'
          ? firstStatus.toUpperCase()
          : String(firstStatus?.groupName || firstStatus?.name || '').toUpperCase();
      const statusDesc =
        typeof firstStatus === 'string'
          ? firstStatus
          : firstStatus?.description || firstStatus?.name || '';
      const isRejected =
        !upstreamRes.ok ||
        /not authorized|unauthorized|invalid sender|sender.*not.*approved/i.test(statusDesc) ||
        statusGroup.includes('REJECTED') ||
        statusGroup.includes('FAILED') ||
        statusGroup.includes('UNDELIVERABLE');

      if (isRejected) {
        const detail = parsed?.message || parsed?.error || statusDesc || `NextSMS (${upstreamRes.status})`;
        res.status(502).json({
          error: `Imeshindikana kutuma kodi ya SMS kupitia NextSMS (${detail}). Tumia Nenosiri au jaribu tena.`,
        });
        return;
      }
    } catch {
      res.status(502).json({
        error: 'Imeshindikana kuwasiliana na huduma ya SMS. Jaribu tena au ingia kwa Nenosiri.',
      });
      return;
    }

    phoneOtpChallenges.set(challengeId, {
      canonicalPhone,
      codeHash,
      expiresAt: now + 5 * 60_000,
      attempts: 0,
    });
    if (!tracker || tracker.resetAt <= now) {
      phoneOtpSendTracker.set(canonicalPhone, {
        count: 1,
        resetAt: now + 15 * 60_000,
        lastSentAt: now,
      });
    } else {
      tracker.count += 1;
      tracker.lastSentAt = now;
    }

    res.json({
      provider: 'nextsms',
      challengeId,
      maskedPhone: maskPhoneForDisplay(canonicalPhone),
      expiresInSeconds: 300,
    });
  });

  app.post('/api/auth/phone-otp/verify', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Majaribio mengi mno ya kuingia. Subiri dakika chache kisha jaribu tena.',
      });
      return;
    }
    if (!hasValidCsrfContext(req)) {
      res.status(403).json({ error: 'Ombi limekataliwa kwa sababu za kiusalama.' });
      return;
    }

    const status = isAuthConfigured();
    if (!status.configured) {
      res.status(400).json({
        error: 'Akaunti ya Admin Mkuu haijawekwa bado. Tafadhali kamilisha usajili wa kwanza.',
        needsSetup: true,
      });
      return;
    }

    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const rawPhone = typeof req.body?.phone === 'string' ? normalizePhoneInput(req.body.phone) : '';
    const canonicalPhone = canonicalizePhoneDigits(rawPhone);
    const code = typeof req.body?.code === 'string' ? req.body.code.replace(/\s+/g, '') : '';

    if (!challengeId || !canonicalPhone || !/^\d{6}$/.test(code)) {
      res.status(400).json({ error: 'Weka kodi sahihi ya tarakimu 6 iliyotumwa kwenye SMS.' });
      return;
    }

    const challenge = phoneOtpChallenges.get(challengeId);
    const now = Date.now();
    if (!challenge || challenge.expiresAt <= now) {
      phoneOtpChallenges.delete(challengeId);
      recordFailedLogin(clientIp);
      res.status(401).json({
        code: 'OTP_EXPIRED',
        error: 'Muda wa kodi ya SMS umeisha. Bonyeza "Tuma tena" kupata kodi mpya.',
      });
      return;
    }

    if (challenge.canonicalPhone !== canonicalPhone) {
      recordFailedLogin(clientIp);
      res.status(401).json({ error: 'Namba ya simu hailingani na kodi iliyotumwa.' });
      return;
    }

    const expectedHex = computePhoneOtpDigest(challengeId, canonicalPhone, code);
    const matches =
      expectedHex.length === challenge.codeHash.length &&
      crypto.timingSafeEqual(Buffer.from(expectedHex, 'utf8'), Buffer.from(challenge.codeHash, 'utf8'));

    if (!matches) {
      challenge.attempts += 1;
      recordFailedLogin(clientIp);
      if (challenge.attempts >= 5) {
        phoneOtpChallenges.delete(challengeId);
        res.status(429).json({
          code: 'OTP_EXPIRED',
          error: 'Umeweka kodi isiyo sahihi mara nyingi. Bonyeza "Tuma tena" kupata kodi mpya.',
        });
        return;
      }
      res.status(401).json({
        error: 'Kodi ya SMS (OTP) uliyoweka si sahihi. Hakikisha tarakimu 6 ni sahihi.',
      });
      return;
    }

    phoneOtpChallenges.delete(challengeId);

    const resolvedTarget = resolvePhoneLoginTarget(canonicalPhone, status.viaEnv);
    if (!resolvedTarget.ok) {
      res.status(resolvedTarget.status).json({
        code: resolvedTarget.code,
        error: resolvedTarget.error,
      });
      return;
    }

    const remember = req.body?.remember !== false;
    clearFailedLogin(clientIp);
    const token = signSessionToken(resolvedTarget.tokenPayload);
    setSessionCookie(req, res, token, remember);

    res.json({
      token,
      user: resolvedTarget.user,
    });
  });

  // Verified Google / Firebase Cloud Sync Login & Device Bootstrap
  app.post('/api/auth/firebase-sync-login', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Majaribio mengi mno ya kuingia. Subiri dakika chache kisha jaribu tena.',
      });
      return;
    }
    if (!hasValidCsrfContext(req)) {
      res.status(403).json({ error: 'Ombi limekataliwa kwa sababu za kiusalama.' });
      return;
    }

    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken) {
      res.status(400).json({ error: 'Uthibitisho wa Google unahitajika.' });
      return;
    }

    let verifiedFb: { uid: string; email: string } | null = null;
    try {
      verifiedFb = await verifyFirebaseIdToken(idToken);
    } catch {
      res.status(503).json({
        error: 'Imeshindikana kuthibitisha akaunti ya Google. Angalia intaneti yako kisha jaribu tena.',
      });
      return;
    }

    if (!verifiedFb) {
      recordFailedLogin(clientIp);
      res.status(401).json({ error: 'Uthibitisho wa Google si sahihi au muda wake umeisha.' });
      return;
    }

    const bootstrapEmails = getSystemOwnerEmails();

    const existingOwner = readCloudOwner();
    const storedAdmin = readStoredAdmin();
    const status = isAuthConfigured();

    const isAuthorizedOwner =
      bootstrapEmails.has(verifiedFb.email) ||
      (existingOwner !== null &&
        existingOwner.uid === verifiedFb.uid &&
        existingOwner.email.toLowerCase() === verifiedFb.email) ||
      !status.configured ||
      (storedAdmin !== null && storedAdmin.username.toLowerCase() === verifiedFb.email);

    if (!isAuthorizedOwner) {
      recordFailedLogin(clientIp);
      res.status(403).json({
        error: 'Akaunti hii ya Google haina ruhusa ya kusawazisha mfumo huu.',
      });
      return;
    }

    clearFailedLogin(clientIp);
    writeCloudOwner({
      uid: verifiedFb.uid,
      email: verifiedFb.email,
      linkedAt: new Date().toISOString(),
    });

    const snapshot =
      req.body?.snapshot && typeof req.body.snapshot === 'object' ? req.body.snapshot : null;

    let restoreResult = {
      restoredSchools: 0,
      restoredUsers: 0,
      updatedSchools: 0,
      updatedStates: 0,
      updatedUsers: 0,
      updatedBranding: false,
      updatedAdminAuth: false,
    };

    if (snapshot) {
      restoreResult = applyVaultRestorePayload(snapshot, {
        mode: 'merge_newest',
      });
    }

    const loginUsername =
      typeof req.body?.loginUsername === 'string'
        ? normalizeLoginIdentifier(req.body.loginUsername)
        : '';
    const loginPassword =
      typeof req.body?.loginPassword === 'string' ? req.body.loginPassword : '';
    const verifyCredentialsOnly = Boolean(req.body?.verifyCredentialsOnly);

    // If Firestore had no adminCredentials yet, allow bootstrap owner to seed/sync typed credentials onto this device (only on explicit Google button click)
    if (
      !verifyCredentialsOnly &&
      !getEnvCredentials() &&
      !restoreResult.updatedAdminAuth &&
      isValidEmail(loginUsername) &&
      isValidCapitalStartPassword(loginPassword)
    ) {
      const currentAdmin = readStoredAdmin();
      const canBootstrapAdminFromTyped =
        !currentAdmin || bootstrapEmails.has(verifiedFb.email);
      if (canBootstrapAdminFromTyped) {
        const cleanLoginLower = normalizeEmailInput(loginUsername);
        const isExistingStaff = readUsers().some(
          (u) => normalizeEmailInput(u.username) === cleanLoginLower
        );
        if (!isExistingStaff) {
          const { salt, hash } = hashPassword(loginPassword);
          writeStoredAdmin({
            username: cleanLoginLower,
            salt,
            passwordHash: hash,
            updatedAt: new Date().toISOString(),
          });
          restoreResult.updatedAdminAuth = true;
        }
      }
    }

    const remember = req.body?.remember !== false;

    // Check if typed credentials match Super Admin after syncing snapshot
    if (loginUsername && loginPassword) {
      const adminMatch = verifySuperAdmin(loginUsername, loginPassword);
      if (adminMatch) {
        recordSuperAdminLastLogin();
        const token = signSessionToken({
          id: 'super_admin',
          sub: adminMatch.username,
          role: 'super_admin',
          schoolId: null,
          ver: getSuperAdminCredVersion(),
        });
        setSessionCookie(req, res, token, remember);
        res.json({
          token,
          user: {
            id: 'super_admin',
            username: adminMatch.username,
            fullName: 'Admin Mkuu',
            phone: adminMatch.phone || getSuperAdminPhone(),
            role: 'super_admin',
            schoolId: null,
            school_id: null,
            assignedClasses: [...VALID_CLASSES],
            assignedSubjects: [],
            canEnterMarks: true,
            viaEnv: adminMatch.viaEnv,
          },
          restored: restoreResult,
        });
        return;
      }

      const staffResult = findAuthenticatedStaffUser(loginUsername, loginPassword);
      const staff = staffResult.user;
      if (staff) {
        if (!staff.active) {
          res.status(403).json({
            code: 'USER_DISABLED',
            error: 'AKAUNTI YAKO IMESIMAMISHWA KWA MUDA, TAFADHALI WASILIANA NA ADMIN - 0676625503',
          });
          return;
        }
        const school = readSchoolsIndex().find((s) => s.id === staff.schoolId);
        if (!school || !school.active) {
          res.status(403).json({
            code: 'SCHOOL_SUSPENDED',
            error:
              'Subscription / Account Suspended — Usajili wa shule yako umesimamishwa na Admin Mkuu. Wasiliana naye kurejesha huduma.',
          });
          return;
        }
        recordStaffLastLogin(staff.id);
        const token = signSessionToken({
          id: staff.id,
          sub: staff.username,
          role: staff.role,
          schoolId: staff.schoolId,
          ver: getStaffCredVersion(staff),
        });
        setSessionCookie(req, res, token, remember);
        res.json({
          token,
          user: {
            id: staff.id,
            username: staff.username,
            fullName: staff.fullName,
            phone: staff.phone || '',
            role: staff.role,
            schoolId: staff.schoolId,
            school_id: staff.schoolId,
            schoolName: school.name,
            assignedClasses: staff.assignedClasses,
            assignedSubjects: staff.assignedSubjects,
            subjectAssignments: staff.subjectAssignments,
            homeroomClasses: Array.isArray(staff.homeroomClasses) ? staff.homeroomClasses : [],
            canEnterMarks: staff.canEnterMarks,
            mustChangePassword: Boolean(staff.mustChangePassword),
            viaEnv: false,
          },
          restored: restoreResult,
        });
        return;
      }

      if (verifyCredentialsOnly) {
        res.status(401).json({
          error: 'Jina la mtumiaji au nenosiri si sahihi.',
          restored: restoreResult,
        });
        return;
      }
    }

    // Otherwise issue Super Admin session for the verified cloud owner
    const effectiveStored = getEffectiveStoredAdmin();
    const envCreds = getEnvCredentials();
    const liveAdmin = readStoredAdmin();
    const adminUsername =
      effectiveStored?.username || envCreds?.username || liveAdmin?.username || verifiedFb.email;

    if (!effectiveStored && !envCreds && !liveAdmin) {
      res.status(400).json({
        error:
          'Hakuna nakala ya Admin Mkuu kwenye Google Firestore bado. Weka barua pepe na nenosiri lako (anza na herufi kubwa) kisha ubonyeze tena.',
        needsSetup: true,
      });
      return;
    }

    const token = signSessionToken({
      id: 'super_admin',
      sub: adminUsername,
      role: 'super_admin',
      schoolId: null,
      ver: getSuperAdminCredVersion(),
    });
    setSessionCookie(req, res, token, remember);
    res.json({
      token,
      user: {
        id: 'super_admin',
        username: adminUsername,
        fullName: 'Admin Mkuu',
        role: 'super_admin',
        schoolId: null,
        school_id: null,
        assignedClasses: [...VALID_CLASSES],
        assignedSubjects: [],
        canEnterMarks: true,
        viaEnv: Boolean(!effectiveStored && envCreds),
      },
      restored: restoreResult,
    });
  });

  // Verified Google / Firebase Reset or Set Admin Mkuu Username & Password
  app.post('/api/auth/firebase-reset-admin', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(clientIp)) {
      res.status(429).json({
        error: 'Majaribio mengi mno ya kuingia. Subiri dakika chache kisha jaribu tena.',
      });
      return;
    }
    if (!hasValidCsrfContext(req)) {
      res.status(403).json({ error: 'Ombi limekataliwa kwa sababu za kiusalama.' });
      return;
    }

    const envCreds = getEnvCredentials();
    const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    if (!idToken) {
      res.status(400).json({ error: 'Uthibitisho wa Google unahitajika.' });
      return;
    }

    let verifiedFb: { uid: string; email: string } | null = null;
    try {
      verifiedFb = await verifyFirebaseIdToken(idToken);
    } catch {
      res.status(503).json({
        error: 'Imeshindikana kuthibitisha akaunti ya Google. Angalia intaneti yako kisha jaribu tena.',
      });
      return;
    }

    if (!verifiedFb) {
      recordFailedLogin(clientIp);
      res.status(401).json({ error: 'Uthibitisho wa Google si sahihi au muda wake umeisha.' });
      return;
    }

    const bootstrapEmails = getSystemOwnerEmails();

    const existingOwner = readCloudOwner();
    const storedAdmin = readStoredAdmin();
    const status = isAuthConfigured();

    const isAuthorizedOwner =
      bootstrapEmails.has(verifiedFb.email) ||
      (existingOwner !== null &&
        existingOwner.uid === verifiedFb.uid &&
        existingOwner.email.toLowerCase() === verifiedFb.email) ||
      !status.configured ||
      (storedAdmin !== null && storedAdmin.username.toLowerCase() === verifiedFb.email);

    if (!isAuthorizedOwner) {
      recordFailedLogin(clientIp);
      res.status(403).json({
        error: 'Akaunti hii ya Google haina ruhusa ya kuweka upya Admin Mkuu wa mfumo huu.',
      });
      return;
    }

    const rawNewUser =
      typeof req.body?.newUsername === 'string' ? normalizeEmailInput(req.body.newUsername) : '';
    const finalUsername = rawNewUser || storedAdmin?.username || envCreds?.username || verifiedFb.email;
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';

    if (!isValidAdminUsername(finalUsername)) {
      res.status(400).json({
        error: 'Weka ADMIN_USERNAME sahihi (barua pepe au jina lenye herufi ≥ 3, bila nafasi).',
      });
      return;
    }
    if (!isValidCapitalStartPassword(newPassword)) {
      res.status(400).json({
        error: 'Nenosiri jipya lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.',
      });
      return;
    }
    const staffCollision = readUsers().some(
      (u) => normalizeEmailInput(u.username) === finalUsername
    );
    if (staffCollision) {
      res.status(409).json({
        error: 'Barua pepe hii inatumiwa na akaunti ya mwalimu/mkuu wa shule. Tumia barua pepe ya Admin Mkuu.',
      });
      return;
    }

    clearFailedLogin(clientIp);
    writeCloudOwner({
      uid: verifiedFb.uid,
      email: verifiedFb.email,
      linkedAt: new Date().toISOString(),
    });

    const snapshot =
      req.body?.snapshot && typeof req.body.snapshot === 'object' ? req.body.snapshot : null;
    if (snapshot) {
      applyVaultRestorePayload(snapshot, { mode: 'merge_newest' });
    }

    const existingAdminPhone = getSuperAdminPhone();
    const { salt, hash } = hashPassword(newPassword);
    writeStoredAdmin({
      username: finalUsername,
      ...(existingAdminPhone ? { phone: existingAdminPhone } : {}),
      salt,
      passwordHash: hash,
      updatedAt: new Date().toISOString(),
      ...(envCreds ? { overrodeEnv: true, envFingerprint: computeEnvFingerprint(envCreds) } : {}),
    });

    const remember = req.body?.remember !== false;
    const token = signSessionToken({
      id: 'super_admin',
      sub: finalUsername,
      role: 'super_admin',
      schoolId: null,
      ver: computeCredentialVersion(hash),
    });
    setSessionCookie(req, res, token, remember);

    res.json({
      token,
      user: {
        id: 'super_admin',
        username: finalUsername,
        fullName: 'Admin Mkuu',
        phone: existingAdminPhone,
        role: 'super_admin',
        schoolId: null,
        school_id: null,
        assignedClasses: [...VALID_CLASSES],
        assignedSubjects: [],
        canEnterMarks: true,
        viaEnv: false,
      },
    });
  });

  // Session verification
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // Self-service password / ADMIN_USERNAME & ADMIN_PASSWORD update (both Super Admin & School Staff)
  app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newUsername =
      typeof req.body?.newUsername === 'string' ? normalizeEmailInput(req.body.newUsername) : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword.trim() : '';

    if (authUser.role === 'super_admin') {
      const envCreds = getEnvCredentials();
      const effectiveStored = getEffectiveStoredAdmin();
      const fallbackStored = effectiveStored || (!envCreds ? readStoredAdmin() : null);

      if (fallbackStored) {
        if (!verifyPasswordCandidates(currentPassword, fallbackStored.salt, fallbackStored.passwordHash)) {
          res.status(401).json({ error: 'Nenosiri la sasa si sahihi.' });
          return;
        }
      } else if (envCreds) {
        const matchesEnv =
          safeCompareStrings(currentPassword, envCreds.password) ||
          safeCompareStrings(currentPassword.trim(), envCreds.password);
        if (!currentPassword || !matchesEnv) {
          res.status(401).json({ error: 'Nenosiri la sasa si sahihi.' });
          return;
        }
      } else {
        res.status(400).json({ error: 'Akaunti ya Admin Mkuu haijawekwa bado.' });
        return;
      }

      const currentActiveUsername =
        fallbackStored?.username || envCreds?.username || authUser.username;
      const currentActivePhone = fallbackStored?.phone || getSuperAdminPhone();
      let finalUsername = currentActiveUsername;
      let finalPhone = currentActivePhone;
      const usernameChanged = Boolean(
        newUsername && newUsername !== normalizeEmailInput(currentActiveUsername)
      );
      const hasIncomingPhone = req.body?.newPhone !== undefined;
      const incomingPhone = hasIncomingPhone
        ? typeof req.body.newPhone === 'string'
          ? normalizePhoneInput(req.body.newPhone)
          : ''
        : currentActivePhone;
      const phoneChanged =
        hasIncomingPhone &&
        canonicalizePhoneDigits(incomingPhone) !== canonicalizePhoneDigits(currentActivePhone);

      if (hasIncomingPhone) {
        if (incomingPhone && !isValidPhoneNumber(incomingPhone)) {
          res.status(400).json({
            error: 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).',
          });
          return;
        }
        finalPhone = incomingPhone;
      }

      if (newUsername) {
        if (!isValidAdminUsername(newUsername)) {
          res.status(400).json({
            error: 'ADMIN_USERNAME si sahihi (weka barua pepe au jina lenye herufi ≥ 3, bila nafasi).',
          });
          return;
        }
        if (usernameChanged && isUsernameTaken(newUsername, 'super_admin')) {
          res.status(409).json({ error: 'ADMIN_USERNAME hii tayari inatumika na akaunti nyingine.' });
          return;
        }
        finalUsername = newUsername;
      }

      if (newPassword) {
        if (!isValidCapitalStartPassword(newPassword)) {
          res.status(400).json({
            error:
              'Nenosiri jipya (ADMIN_PASSWORD) lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.',
          });
          return;
        }
      } else if (!usernameChanged && !phoneChanged) {
        res.status(400).json({
          error: 'Badilisha ADMIN_USERNAME, namba ya simu au weka ADMIN_PASSWORD jipya kisha uhifadhi.',
        });
        return;
      }

      const passwordToPersist = newPassword || currentPassword.trim();
      const { salt, hash } = hashPassword(passwordToPersist);
      writeStoredAdmin({
        username: finalUsername,
        ...(finalPhone ? { phone: finalPhone } : {}),
        salt,
        passwordHash: hash,
        updatedAt: new Date().toISOString(),
        ...(envCreds ? { overrodeEnv: true, envFingerprint: computeEnvFingerprint(envCreds) } : {}),
      });

      const token = signSessionToken({
        id: 'super_admin',
        sub: finalUsername,
        role: 'super_admin',
        schoolId: null,
        ver: computeCredentialVersion(hash),
      });
      setSessionCookie(req, res, token);
      res.json({ token, username: finalUsername, phone: finalPhone, viaEnv: false });
      return;
    }

    if (!isValidCapitalStartPassword(newPassword)) {
      res.status(400).json({
        error: 'Nenosiri jipya lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.',
      });
      return;
    }

    // Staff password change
    const users = readUsers();
    const idx = users.findIndex((u) => u.id === authUser.id);
    if (idx < 0 || !verifyPasswordCandidates(currentPassword, users[idx].salt, users[idx].passwordHash)) {
      res.status(401).json({ error: 'Nenosiri la sasa si sahihi.' });
      return;
    }
    if (verifyPasswordCandidates(newPassword, users[idx].salt, users[idx].passwordHash)) {
      res.status(400).json({
        error: 'Nenosiri jipya lazima liwe tofauti na nenosiri la awali ulilotumia kuingia.',
      });
      return;
    }

    const { salt, hash } = hashPassword(newPassword);
    users[idx] = {
      ...users[idx],
      salt,
      passwordHash: hash,
      mustChangePassword: false,
      updatedAt: new Date().toISOString(),
    };
    writeUsers(users);
    markCloudSyncDirty('password_changed');
    recordAuditLog({
      schoolId: users[idx].schoolId,
      actor: authUser,
      category: 'users',
      action: 'password_changed',
      summary: `${users[idx].fullName} alibadilisha nenosiri lake`,
    });
    broadcastRealtimeEvent({
      type: 'schools_updated',
      schoolId: users[idx].schoolId,
      clientId: req.get('x-client-id') || '',
    });

    const token = signSessionToken({
      id: users[idx].id,
      sub: users[idx].username,
      role: users[idx].role,
      schoolId: users[idx].schoolId,
      ver: computeCredentialVersion(hash),
    });
    setSessionCookie(req, res, token);
    const staffSchool = readSchoolsIndex().find((s) => s.id === users[idx].schoolId);
    res.json({
      token,
      username: users[idx].username,
      mustChangePassword: false,
      user: {
        ...toPublicStaffUser(users[idx]),
        schoolName: staffSchool?.name || '',
        viaEnv: false,
      },
    });
  });

  interface ServerSidebarLink {
    id: string;
    label: string;
    url: string;
    openAsHtml?: boolean;
    isHtmlPage?: boolean;
  }

  function isServerHtmlPageUrl(rawUrl: string): boolean {
    return /^\/api\/p\/[a-zA-Z0-9_-]{1,64}\.html$/.test((rawUrl || '').trim());
  }

  function sanitizeServerSidebarLinks(raw: unknown): ServerSidebarLink[] {
    if (!Array.isArray(raw)) return [];
    const out: ServerSidebarLink[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < raw.length && out.length < 12; i++) {
      const item = raw[i];
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      const rawUrl = typeof rec.url === 'string' ? rec.url.trim() : '';
      if (!rawUrl || rawUrl.length > 500) continue;

      let safeUrl = '';
      let hostLabel = 'Kiungo';
      const isHtmlPage = isServerHtmlPageUrl(rawUrl);

      if (isHtmlPage) {
        safeUrl = rawUrl;
        hostLabel = 'Ukurasa wa HTML';
      } else {
        if (/^(javascript|data|vbscript|file):/i.test(rawUrl)) continue;
        const candidate = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
        try {
          const parsed = new URL(candidate);
          if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
          if (!parsed.hostname) continue;
          safeUrl = parsed.toString();
          hostLabel = parsed.hostname.replace(/^www\./i, '');
        } catch {
          continue;
        }
        if (safeUrl.length > 500) continue;
      }

      const rawLabel = typeof rec.label === 'string' ? rec.label.trim() : '';
      const label = (rawLabel || hostLabel).slice(0, 80);
      let id =
        typeof rec.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(rec.id)
          ? rec.id
          : `link_${i + 1}`;
      while (seen.has(id)) {
        id = `${id.slice(0, 56)}_${out.length + 1}`;
      }
      seen.add(id);
      const entry: ServerSidebarLink = { id, label, url: safeUrl };
      if (isHtmlPage) {
        entry.isHtmlPage = true;
        entry.openAsHtml = true;
      } else if (typeof rec.openAsHtml === 'boolean') {
        entry.openAsHtml = rec.openAsHtml;
      }
      out.push(entry);
    }
    return out;
  }

  function readAllUserPrefs(): Record<string, { sidebarLinks?: ServerSidebarLink[]; updatedAt?: string }> {
    try {
      if (!fs.existsSync(USER_PREFS_FILE)) return {};
      const parsed = JSON.parse(fs.readFileSync(USER_PREFS_FILE, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, { sidebarLinks?: ServerSidebarLink[]; updatedAt?: string }>;
      }
    } catch {
      // Ignore malformed file
    }
    return {};
  }

  function writeAllUserPrefs(
    map: Record<string, { sidebarLinks?: ServerSidebarLink[]; updatedAt?: string }>
  ) {
    ensureDataDirs();
    fs.writeFileSync(USER_PREFS_FILE, JSON.stringify(map, null, 2), { mode: 0o600 });
  }

  app.get('/api/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
    const userId = req.authUser!.id;
    const effective = getEffectiveBranding();
    const all = readAllUserPrefs();
    const record = all[userId] || {};
    const visibleLinks =
      effective.sidebarLinksEnabled || req.authUser!.role === 'super_admin'
        ? sanitizeServerSidebarLinks(record.sidebarLinks)
        : [];
    res.json({
      sidebarLinks: visibleLinks,
      sidebarLinksEnabled: effective.sidebarLinksEnabled,
      updatedAt: record.updatedAt || null,
    });
  });

  app.put('/api/preferences', requireAuth, (req: AuthenticatedRequest, res) => {
    const effective = getEffectiveBranding();
    if (!effective.sidebarLinksEnabled && req.authUser!.role !== 'super_admin') {
      res.status(403).json({
        error: 'Kipengele cha Weka Kiungo kimezimwa na Admin Mkuu.',
      });
      return;
    }
    const userId = req.authUser!.id;
    const links = sanitizeServerSidebarLinks(req.body?.sidebarLinks);
    const all = readAllUserPrefs();
    const updatedAt = new Date().toISOString();
    all[userId] = { sidebarLinks: links, updatedAt };
    writeAllUserPrefs(all);
    broadcastRealtimeEvent({
      type: 'preferences_updated',
      userId,
      clientId: req.get('x-client-id') || '',
    });
    res.json({ ok: true, sidebarLinks: links, updatedAt });
  });

  // ================= STANDALONE HTML PAGES & BRANDED HTML LINK VIEWER =================
  const SIDEBAR_PAGES_DIR = path.resolve(DATA_DIR, 'sidebar-pages');
  const SIDEBAR_PAGES_INDEX = path.join(SIDEBAR_PAGES_DIR, 'index.json');
  const MAX_SIDEBAR_HTML_BYTES = 2 * 1024 * 1024; // 2 MB per HTML page
  const MAX_SIDEBAR_HTML_COUNT = 24;

  interface SidebarHtmlPageMeta {
    id: string;
    label: string;
    ownerId: string;
    size: number;
    updatedAt: string;
  }

  function ensureSidebarPagesDir() {
    ensureDataDirs();
    if (!fs.existsSync(SIDEBAR_PAGES_DIR)) {
      fs.mkdirSync(SIDEBAR_PAGES_DIR, { recursive: true });
    }
  }

  function readSidebarPagesIndex(): SidebarHtmlPageMeta[] {
    try {
      if (!fs.existsSync(SIDEBAR_PAGES_INDEX)) return [];
      const parsed = JSON.parse(fs.readFileSync(SIDEBAR_PAGES_INDEX, 'utf8'));
      return Array.isArray(parsed) ? (parsed as SidebarHtmlPageMeta[]) : [];
    } catch {
      return [];
    }
  }

  function writeSidebarPagesIndex(items: SidebarHtmlPageMeta[]) {
    ensureSidebarPagesDir();
    fs.writeFileSync(SIDEBAR_PAGES_INDEX, JSON.stringify(items, null, 2), { mode: 0o600 });
  }

  function escapeViewerHtml(value: unknown): string {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function isValidSidebarPageId(id: string): boolean {
    return /^[a-zA-Z0-9_-]{1,64}$/.test(id);
  }

  function makeSafePageSlug(rawLabel: string): string {
    const slug = (rawLabel || 'ukurasa')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32);
    const suffix = crypto.randomBytes(3).toString('hex');
    return `${slug || 'ukurasa'}_${suffix}`;
  }

  function getSafeBrandingLogoForViewer(): string {
    const logo = getEffectiveBranding().systemLogo || '';
    if (!logo || typeof logo !== 'string') return '';
    const trimmed = logo.trim();
    return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)
      ? trimmed.replace(/\s+/g, '')
      : '';
  }

  function isFrameBlockedAiStudioHost(hostname: string): boolean {
    const h = hostname.toLowerCase();
    return (
      h === 'ai.studio' ||
      h.endsWith('.ai.studio') ||
      h === 'aistudio.google.com' ||
      h.endsWith('.aistudio.google.com')
    );
  }

  app.post('/api/sidebar-pages', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const effective = getEffectiveBranding();
    if (!effective.sidebarLinksEnabled && authUser.role !== 'super_admin') {
      res.status(403).json({
        error: 'Kipengele cha Weka Kiungo kimezimwa na Admin Mkuu.',
      });
      return;
    }

    const rawLabel = typeof req.body?.label === 'string' ? req.body.label.trim() : '';
    const rawHtml = typeof req.body?.html === 'string' ? req.body.html : '';
    const requestedId =
      typeof req.body?.id === 'string' && isValidSidebarPageId(req.body.id.trim())
        ? req.body.id.trim()
        : '';

    if (!rawHtml.trim()) {
      res.status(400).json({ error: 'Weka faili au msimbo wa HTML kwanza.' });
      return;
    }
    const byteLen = Buffer.byteLength(rawHtml, 'utf8');
    if (byteLen > MAX_SIDEBAR_HTML_BYTES) {
      res.status(413).json({ error: 'Faili la HTML ni kubwa mno (upeo ni 2 MB).' });
      return;
    }

    const list = readSidebarPagesIndex();
    const existing = requestedId ? list.find((p) => p.id === requestedId) : undefined;
    if (existing && existing.ownerId !== authUser.id && authUser.role !== 'super_admin') {
      res.status(403).json({ error: 'Huna ruhusa ya kubadilisha ukurasa huu.' });
      return;
    }
    if (!existing && list.length >= MAX_SIDEBAR_HTML_COUNT) {
      res.status(400).json({
        error: `Umefikia kikomo cha kurasa ${MAX_SIDEBAR_HTML_COUNT} za HTML. Futa ukurasa usiotumika kwanza.`,
      });
      return;
    }

    const pageId = existing ? existing.id : requestedId || makeSafePageSlug(rawLabel);
    const label = (rawLabel || existing?.label || 'Ukurasa wa HTML').slice(0, 80);
    const updatedAt = new Date().toISOString();

    ensureSidebarPagesDir();
    const filePath = path.resolve(SIDEBAR_PAGES_DIR, `${pageId}.html`);
    if (!filePath.startsWith(SIDEBAR_PAGES_DIR + path.sep)) {
      res.status(400).json({ error: 'Kitambulisho cha ukurasa si sahihi.' });
      return;
    }
    fs.writeFileSync(filePath, rawHtml, { encoding: 'utf8', mode: 0o600 });

    const meta: SidebarHtmlPageMeta = {
      id: pageId,
      label,
      ownerId: existing?.ownerId || authUser.id,
      size: byteLen,
      updatedAt,
    };
    const nextList = existing
      ? list.map((p) => (p.id === pageId ? meta : p))
      : [...list, meta];
    writeSidebarPagesIndex(nextList);

    res.json({
      ok: true,
      page: {
        id: meta.id,
        label: meta.label,
        url: `/api/p/${meta.id}.html`,
        size: meta.size,
        updatedAt: meta.updatedAt,
      },
    });
  });

  app.delete('/api/sidebar-pages/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const pageId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!isValidSidebarPageId(pageId)) {
      res.status(400).json({ error: 'Kitambulisho si sahihi.' });
      return;
    }
    const list = readSidebarPagesIndex();
    const existing = list.find((p) => p.id === pageId);
    if (!existing) {
      res.json({ ok: true });
      return;
    }
    if (existing.ownerId !== authUser.id && authUser.role !== 'super_admin') {
      res.status(403).json({ error: 'Huna ruhusa ya kufuta ukurasa huu.' });
      return;
    }
    const filePath = path.resolve(SIDEBAR_PAGES_DIR, `${pageId}.html`);
    if (filePath.startsWith(SIDEBAR_PAGES_DIR + path.sep) && fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch {
        // Ignore unlink errors
      }
    }
    writeSidebarPagesIndex(list.filter((p) => p.id !== pageId));
    res.json({ ok: true });
  });

  // Raw sandboxed HTML content endpoint (strictly origin-isolated via CSP sandbox without allow-same-origin)
  app.get('/api/p/:id/raw', (req, res) => {
    const pageId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
    if (!isValidSidebarPageId(pageId)) {
      res.status(404).type('text/plain').send('Ukurasa haukupatikana.');
      return;
    }
    const filePath = path.resolve(SIDEBAR_PAGES_DIR, `${pageId}.html`);
    if (!filePath.startsWith(SIDEBAR_PAGES_DIR + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).type('text/plain').send('Ukurasa haukupatikana.');
      return;
    }
    const shouldDownload = req.query.download === '1';
    const meta = readSidebarPagesIndex().find((p) => p.id === pageId);
    const html = fs.readFileSync(filePath, 'utf8');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      'sandbox allow-scripts allow-forms allow-modals allow-popups allow-downloads;'
    );
    if (shouldDownload) {
      const safeName = (meta?.label || pageId)
        .replace(/[^a-zA-Z0-9_-]+/g, '_')
        .slice(0, 60);
      res.setHeader('Content-Disposition', `attachment; filename="${safeName || pageId}.html"`);
    }
    res.send(html);
  });

  // Public standalone branded HTML wrapper for uploaded HTML pages (/api/p/<id>.html)
  app.get('/api/p/:file', (req, res) => {
    const rawFile = typeof req.params.file === 'string' ? req.params.file.trim() : '';
    const match = rawFile.match(/^([a-zA-Z0-9_-]{1,64})\.html$/);
    if (!match) {
      res.status(404).type('text/plain').send('Ukurasa haukupatikana.');
      return;
    }
    const pageId = match[1];
    const meta = readSidebarPagesIndex().find((p) => p.id === pageId);
    const filePath = path.resolve(SIDEBAR_PAGES_DIR, `${pageId}.html`);
    if (!meta || !filePath.startsWith(SIDEBAR_PAGES_DIR + path.sep) || !fs.existsSync(filePath)) {
      res.status(404).type('text/html; charset=utf-8').send(
        '<!doctype html><html lang="sw"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ukurasa Haukupatikana</title></head><body style="font-family:system-ui,sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center;background:#071916;color:#ecfdf5;margin:0;padding:24px;text-align:center"><div><h2>Ukurasa huu wa HTML haupatikani au umeondolewa.</h2><a href="/" style="color:#5eead4">Rudi kwenye Mfumo</a></div></body></html>'
      );
      return;
    }

    const effective = getEffectiveBranding();
    const systemName = effective.systemName || 'ROBEMA MFUMO';
    const logoUrl = getSafeBrandingLogoForViewer();
    const cspNonce = crypto.randomBytes(16).toString('base64');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; style-src 'unsafe-inline'; img-src data: https:; frame-src 'self'; script-src 'nonce-${cspNonce}'; base-uri 'none'; form-action 'none';`
    );

    res.send(`<!DOCTYPE html>
<html lang="sw">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeViewerHtml(meta.label)} — ${escapeViewerHtml(systemName)}</title>
  <meta property="og:title" content="${escapeViewerHtml(meta.label)}" />
  <meta property="og:site_name" content="${escapeViewerHtml(systemName)}" />
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; height: 100%; background: #071916; color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    .topbar {
      height: 48px;
      padding: 0 12px;
      background: linear-gradient(90deg, #04221d 0%, #025c47 55%, #04221d 100%);
      border-bottom: 1px solid rgba(94, 234, 212, 0.25);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .brand { display: flex; align-items: center; gap: 9px; min-width: 0; }
    .logo { height: 28px; width: 28px; border-radius: 7px; object-fit: contain; background: #fff; padding: 2px; flex-shrink: 0; }
    .title { font-size: 14px; font-weight: 800; letter-spacing: 0.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #ffffff; }
    .subtitle { font-size: 10px; font-weight: 600; color: rgba(209, 250, 229, 0.8); white-space: nowrap; }
    .actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      height: 30px;
      padding: 0 10px;
      border-radius: 8px;
      border: 1px solid rgba(255,255,255,0.22);
      background: rgba(255,255,255,0.12);
      color: #ffffff;
      font-size: 12px;
      font-weight: 700;
      text-decoration: none;
      cursor: pointer;
    }
    .btn:hover { background: rgba(255,255,255,0.22); }
    .btn-primary { background: #f5c451; color: #05221c; border-color: #f5c451; }
    .btn-primary:hover { background: #fde047; }
    .frame-wrap { width: 100%; height: calc(100vh - 48px); background: #ffffff; }
    iframe { width: 100%; height: 100%; border: 0; display: block; background: #ffffff; }
    @media print {
      .topbar { display: none !important; }
      .frame-wrap { height: auto !important; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      ${logoUrl ? `<img class="logo" src="${logoUrl}" alt="${escapeViewerHtml(systemName)}" />` : ''}
      <div style="min-width:0">
        <div class="title">${escapeViewerHtml(meta.label)}</div>
        <div class="subtitle">${escapeViewerHtml(systemName)}</div>
      </div>
    </div>
    <div class="actions">
      <button type="button" class="btn btn-primary" id="btnPrint">Chapisha</button>
      <a class="btn" href="/api/p/${encodeURIComponent(meta.id)}/raw?download=1">Pakua HTML</a>
      <a class="btn" href="/">Rudi</a>
    </div>
  </header>
  <main class="frame-wrap">
    <iframe
      id="htmlFrame"
      title="${escapeViewerHtml(meta.label)}"
      src="/api/p/${encodeURIComponent(meta.id)}/raw"
      sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads"
    ></iframe>
  </main>
  <script nonce="${cspNonce}">
    document.getElementById('btnPrint').addEventListener('click', function () {
      var frame = document.getElementById('htmlFrame');
      try {
        if (frame && frame.contentWindow) {
          frame.contentWindow.focus();
          frame.contentWindow.print();
          return;
        }
      } catch (e) {}
      window.print();
    });
  </script>
</body>
</html>`);
  });

  // Public branded HTML viewer for external sidebar links (e.g. RATIBA KUU)
  // Never proxies remote URLs on the server (no SSRF). Sets custom HTML title & clean frame.
  app.get('/api/public/view-link.html', (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const rawTitle = typeof req.query.title === 'string' ? req.query.title.trim() : '';

    if (!rawUrl || rawUrl.length > 500 || /^(javascript|data|vbscript|file):/i.test(rawUrl)) {
      res.status(400).type('text/plain').send('Kiungo si sahihi.');
      return;
    }

    let parsedUrl: URL;
    try {
      const candidate = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      parsedUrl = new URL(candidate);
      if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
        res.status(400).type('text/plain').send('Kiungo si sahihi.');
        return;
      }
      if (!parsedUrl.hostname) {
        res.status(400).type('text/plain').send('Kiungo si sahihi.');
        return;
      }
    } catch {
      res.status(400).type('text/plain').send('Kiungo si sahihi.');
      return;
    }

    const safeHref = parsedUrl.toString();
    const effective = getEffectiveBranding();
    const systemName = effective.systemName || 'ROBEMA MFUMO';
    const title = (rawTitle || parsedUrl.hostname.replace(/^www\./i, '') || 'Ukurasa').slice(0, 80);
    const logoUrl = getSafeBrandingLogoForViewer();
    const frameBlocked = isFrameBlockedAiStudioHost(parsedUrl.hostname);
    const cspNonce = crypto.randomBytes(16).toString('base64');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Security-Policy',
      `default-src 'none'; style-src 'unsafe-inline'; img-src data: https:; frame-src https: http:; script-src 'nonce-${cspNonce}'; base-uri 'none'; form-action 'none';`
    );

    const bodyHtml = frameBlocked
      ? `<main class="center-wrap">
          <div class="notice-card">
            ${logoUrl ? `<img class="card-logo" src="${logoUrl}" alt="${escapeViewerHtml(systemName)}" />` : ''}
            <h1>${escapeViewerHtml(title)}</h1>
            <p class="muted">
              Ukurasa huu umeunganishwa na kiungo ambacho hakiruhusu kuonyeshwa ndani ya dirisha hili moja kwa moja.
              Bonyeza kitufe hapa chini kuufungua sasa.
            </p>
            <div class="card-actions">
              <a class="cta" href="${escapeViewerHtml(safeHref)}" rel="noopener noreferrer">Fungua ${escapeViewerHtml(title)}</a>
              <a class="btn-dark" href="/">Rudi kwenye Mfumo</a>
            </div>
            <p class="tip">
              Kidokezo kwa Admin: Ili <strong>${escapeViewerHtml(title)}</strong> ifunguke moja kwa moja kama HTML halisi bila jina la Google AI Studio,
              nenda <strong>Mipangilio &rarr; Viungo vya Menyu ya Kando</strong> kisha chagua <strong>Faili / Msimbo wa HTML</strong> na upakie faili lake la <code>.html</code>.
            </p>
          </div>
        </main>`
      : `<main class="frame-wrap">
          <iframe
            id="extFrame"
            title="${escapeViewerHtml(title)}"
            src="${escapeViewerHtml(safeHref)}"
            allow="clipboard-write; fullscreen"
            referrerpolicy="no-referrer-when-downgrade"
          ></iframe>
        </main>
        <script nonce="${cspNonce}">
          document.getElementById('btnReload').addEventListener('click', function () {
            var f = document.getElementById('extFrame');
            if (f) f.src = f.src;
          });
          document.getElementById('btnPrint').addEventListener('click', function () {
            var f = document.getElementById('extFrame');
            try {
              if (f && f.contentWindow) {
                f.contentWindow.focus();
                f.contentWindow.print();
                return;
              }
            } catch (e) {}
            window.print();
          });
        </script>`;

    res.send(`<!DOCTYPE html>
<html lang="sw">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeViewerHtml(title)} — ${escapeViewerHtml(systemName)}</title>
  <meta property="og:title" content="${escapeViewerHtml(title)}" />
  <meta property="og:site_name" content="${escapeViewerHtml(systemName)}" />
  <meta name="description" content="${escapeViewerHtml(title)} — ${escapeViewerHtml(systemName)}" />
  <style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; height: 100%; background: #071916; color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }
    .topbar {
      height: 46px;
      padding: 0 12px;
      background: linear-gradient(90deg, #04221d 0%, #025c47 55%, #04221d 100%);
      border-bottom: 1px solid rgba(94, 234, 212, 0.25);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
    }
    .brand { display: flex; align-items: center; gap: 9px; min-width: 0; }
    .logo { height: 26px; width: 26px; border-radius: 6px; object-fit: contain; background: #fff; padding: 2px; flex-shrink: 0; }
    .title { font-size: 13.5px; font-weight: 800; letter-spacing: 0.02em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; color: #fff; }
    .subtitle { font-size: 10px; font-weight: 600; color: rgba(209, 250, 229, 0.8); white-space: nowrap; }
    .actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    .btn {
      display: inline-flex;
      align-items: center;
      height: 29px;
      padding: 0 10px;
      border-radius: 7px;
      border: 1px solid rgba(255,255,255,0.22);
      background: rgba(255,255,255,0.12);
      color: #fff;
      font-size: 11.5px;
      font-weight: 700;
      text-decoration: none;
      cursor: pointer;
    }
    .btn:hover { background: rgba(255,255,255,0.22); }
    .btn-primary { background: #f5c451; color: #05221c; border-color: #f5c451; }
    .btn-primary:hover { background: #fde047; }
    .frame-wrap { width: 100%; height: calc(100vh - 46px); background: #fff; }
    iframe { width: 100%; height: 100%; border: 0; display: block; background: #fff; }
    .center-wrap { min-height: calc(100vh - 46px); display: flex; align-items: center; justify-content: center; padding: 20px; }
    .notice-card {
      width: 100%;
      max-width: 520px;
      border-radius: 18px;
      border: 1px solid rgba(94, 234, 212, 0.3);
      background: #0b2420;
      padding: 28px 24px;
      text-align: center;
      box-shadow: 0 20px 44px rgba(0, 0, 0, 0.35);
    }
    .card-logo { height: 52px; width: 52px; object-fit: contain; border-radius: 12px; background: #fff; padding: 4px; margin-bottom: 12px; }
    .notice-card h1 { margin: 0 0 8px; font-size: 22px; color: #fff; }
    .muted { margin: 0 0 20px; font-size: 14px; line-height: 1.55; color: #cbd5e1; }
    .card-actions { display: flex; flex-wrap: wrap; gap: 10px; justify-content: center; }
    .cta { display: inline-flex; align-items: center; justify-content: center; padding: 11px 22px; border-radius: 11px; background: #10b981; color: #04221d; font-weight: 800; font-size: 14px; text-decoration: none; }
    .cta:hover { background: #34d399; }
    .btn-dark { display: inline-flex; align-items: center; justify-content: center; padding: 11px 18px; border-radius: 11px; border: 1px solid rgba(255,255,255,0.2); background: rgba(255,255,255,0.08); color: #fff; font-weight: 700; font-size: 13px; text-decoration: none; }
    .tip { margin: 18px 0 0; padding: 12px; border-radius: 10px; background: rgba(14, 165, 233, 0.12); border: 1px solid rgba(56, 189, 248, 0.25); color: #e0f2fe; font-size: 12px; line-height: 1.5; text-align: left; }
    @media print {
      .topbar { display: none !important; }
      .frame-wrap { height: auto !important; }
    }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      ${logoUrl ? `<img class="logo" src="${logoUrl}" alt="${escapeViewerHtml(systemName)}" />` : ''}
      <div style="min-width:0">
        <div class="title">${escapeViewerHtml(title)}</div>
        <div class="subtitle">${escapeViewerHtml(systemName)}</div>
      </div>
    </div>
    <div class="actions">
      ${frameBlocked ? '' : `<button type="button" class="btn" id="btnReload">Sasisha</button><button type="button" class="btn btn-primary" id="btnPrint">Chapisha</button>`}
      <a class="btn" href="${escapeViewerHtml(safeHref)}" target="_blank" rel="noopener noreferrer">Fungua Nje</a>
      <a class="btn" href="/">Rudi</a>
    </div>
  </header>
  ${bodyHtml}
</body>
</html>`);
  });

  // ================= GLOBAL SYSTEM SETTINGS & IMMUTABLE AUDIT LOGS =================
  app.get('/api/global-settings', requireAuth, (_req, res) => {
    res.json({ settings: readGlobalSettings() });
  });

  app.put('/api/global-settings', requireAuth, requireSuperAdmin, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const body = (req.body || {}) as Record<string, unknown>;
    const existing = readGlobalSettings();
    const nowIso = new Date().toISOString();

    const maxMark: 50 | 100 =
      body.maxMark === 100 ? 100 : body.maxMark === 50 ? 50 : existing.maxMark;
    const gradeSystem: GradeScaleMode =
      body.gradeSystem === 'A-F'
        ? 'A-F'
        : body.gradeSystem === 'A-E'
          ? 'A-E'
          : existing.gradeSystem;

    const thresholds50 = sanitizeThresholds(body.thresholds50, existing.thresholds50);
    const thresholds100 = sanitizeThresholds(body.thresholds100, existing.thresholds100);
    const validExamSet = new Set<string>(VALID_EXAM_TYPES);
    const incomingExamTypes = Array.isArray(body.enabledExamTypes)
      ? Array.from(
          new Set(
            body.enabledExamTypes.filter(
              (item): item is ExamTypeKey => typeof item === 'string' && validExamSet.has(item)
            )
          )
        )
      : existing.enabledExamTypes;

    if (incomingExamTypes.length === 0) {
      res.status(400).json({ error: 'Chagua angalau aina moja ya mtihani inayoruhusiwa.' });
      return;
    }

    const allowHeadTeacherSms =
      typeof body.allowHeadTeacherSms === 'boolean'
        ? body.allowHeadTeacherSms
        : Boolean(existing.allowHeadTeacherSms);

    const allowExamWeighting =
      typeof body.allowExamWeighting === 'boolean'
        ? body.allowExamWeighting
        : Boolean(existing.allowExamWeighting);

    const allowHeadTeacherAnnouncements =
      typeof body.allowHeadTeacherAnnouncements === 'boolean'
        ? body.allowHeadTeacherAnnouncements
        : Boolean(existing.allowHeadTeacherAnnouncements);

    const nextSettings: GlobalSystemSettingsRecord = {
      maxMark,
      gradeSystem,
      thresholds50,
      thresholds100,
      enabledExamTypes: incomingExamTypes,
      allowHeadTeacherSms,
      allowExamWeighting,
      allowHeadTeacherAnnouncements,
      updatedAt: nowIso,
      updatedBy: authUser.username,
    };
    writeGlobalSettings(nextSettings);

    const applyToAllSchools = Boolean(body.applyToAllSchools);
    let updatedSchoolsCount = 0;
    const clientId = req.get('x-client-id') || '';

    if (applyToAllSchools) {
      const targetThresholds = maxMark === 100 ? { ...thresholds100 } : { ...thresholds50 };
      const schools = readSchoolsIndex();
      for (const sch of schools) {
        const st = readSchoolState(sch.id) || createInitialSchoolState(sch);
        const updatedState = stampSchoolIdOnState(
          {
            ...st,
            set: {
              ...st.set,
              maxMark,
              gradeSystem,
              thresholds: targetThresholds,
            },
            lastSaved: nowIso,
          },
          sch.id
        );
        writeSchoolState(sch.id, updatedState);
        updatedSchoolsCount++;
        broadcastRealtimeEvent({
          type: 'school_state_updated',
          schoolId: sch.id,
          clientId,
          lastSaved: nowIso,
        });
      }
      if (updatedSchoolsCount > 0) {
        broadcastRealtimeEvent({ type: 'schools_updated', clientId });
      }
    }

    broadcastRealtimeEvent({ type: 'global_settings_updated', clientId });
    res.json({ ok: true, settings: nextSettings, updatedSchoolsCount });
  });

  // Public generic system branding ONLY (NO school name or support PII shown on system front)
  app.get('/api/branding', (_req, res) => {
    const effective = getEffectiveBranding();
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({
      systemName: effective.systemName,
      systemLogo: effective.systemLogo,
      sidebarLinksEnabled: effective.sidebarLinksEnabled,
      logoHash: effective.logoHash,
      hasPreRenderedIcons: effective.hasPreRenderedIcons,
    });
  });

  // Public Website Settings (managed by Super Admin under Settings -> Website Settings)
  const cleanSiteText = (val: unknown, maxLen: number): string => {
    if (typeof val !== 'string') return '';
    return val.replace(/\u0000/g, '').trim().slice(0, maxLen);
  };
  const cleanSiteUrl = (val: unknown): string => {
    const raw = cleanSiteText(val, 2000);
    if (!raw) return '';
    if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
    try {
      const parsed = new URL(raw);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.toString();
      }
    } catch {
      return '';
    }
    return '';
  };
  const cleanSiteImage = (val: unknown): string => {
    if (typeof val !== 'string') return '';
    const trimmed = val.trim();
    if (!trimmed) return '';
    if (trimmed.length > 3_500_000) return '';
    if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
      return trimmed.replace(/\s+/g, '');
    }
    return cleanSiteUrl(trimmed);
  };
  const cleanPhoneText = (val: unknown): string => {
    const raw = cleanSiteText(val, 24);
    return raw.replace(/[^+0-9\s\-()]/g, '').trim();
  };
  const DEFAULT_SITE_LIBRARY = [
    {
      id: 'marks-entry',
      sectionType: 'miongozo',
      titleSw: 'Kuingiza Alama & Uchambuzi',
      titleEn: 'Marks Entry & Analysis',
      categorySw: 'Mwongozo 01',
      categoryEn: 'Guide 01',
      descSw:
        'Hatua rahisi za kuingiza alama za wanafunzi, kukokotoa wastani, nafasi na daraja kiotomatiki.',
      descEn:
        'Simple steps to record student marks, calculate averages, ranks, and grades automatically.',
      contentSw:
        '1. Ingia kwenye mfumo kupitia kitufe cha Mifumo / Login kwa akaunti ya mwalimu au mkuu wa shule.\n2. Chagua darasa au kidato husika (Shule ya Msingi: Awali hadi Darasa la VII · Sekondari: Kidato cha I hadi VI) na aina ya mtihani.\n3. Weka alama kwa kila somo — mfumo unakokotoa jumla, wastani, daraja (A–E / A–F) na nafasi mara moja.\n4. Hifadhi mabadiliko; data zinalindwa kwenye seva ya Netfasta na nakala ya Firebase.',
      contentEn:
        '1. Sign in via Systems / Login using your teacher or head teacher account.\n2. Select the class or form (Primary: Pre-Primary–Standard VII · Secondary: Form I–VI) and exam type.\n3. Enter marks per subject — totals, averages, grades (A–E / A–F), and rankings update automatically.\n4. Save changes; records are protected on the Netfasta server and backed up to Firebase.',
      url: '',
    },
    {
      id: 'a5-reports',
      sectionType: 'miongozo',
      titleSw: 'Ripoti za A5 & Uchapishaji',
      titleEn: 'A5 Reports & Printing',
      categorySw: 'Mwongozo 02',
      categoryEn: 'Guide 02',
      descSw:
        'Jinsi ya kuchapisha ripoti ya mwanafunzi inayotoshea ukurasa mmoja wa A5 au PDF bila kukatika.',
      descEn:
        'How to print student report cards cleanly on a single A5 sheet or PDF with exact alignment.',
      contentSw:
        '1. Fungua sehemu ya Ripoti za Wanafunzi baada ya kukamilisha uingizaji wa alama.\n2. Chagua lugha ya ripoti (Kiswahili au English) — majina ya masomo na vichwa vyote vinabadilika.\n3. Kwenye dirisha la kuchapisha (Print), chagua ukubwa wa karatasi A5 na Scale: Fit to page.\n4. Pakua PDF ili kuituma au kuichapisha kwa urahisi kwenye Adobe Acrobat au printa ya shule.',
      contentEn:
        '1. Open Student Reports after completing marks entry for the class.\n2. Switch report language (Kiswahili or English) so all headers and subjects match your choice.\n3. In the print dialog, choose paper size A5 and Fit to page for a crisp single-page sheet.\n4. Export as PDF for easy sharing or printing in Adobe Acrobat or any school printer.',
      url: '',
    },
    {
      id: 'qr-verification',
      sectionType: 'miongozo',
      titleSw: 'Uhakiki wa Ripoti kwa QR',
      titleEn: 'QR Code Report Verification',
      categorySw: 'Mwongozo 03',
      categoryEn: 'Guide 03',
      descSw:
        'Mzazi au msimamizi anaweza kuscan QR code kuthibitisha uhalali wa ripoti ya mwanafunzi.',
      descEn:
        'Parents and officials can scan the QR code to verify any printed report card instantly.',
      contentSw:
        '1. Kila ripoti inayotolewa ina QR code ya kipekee katika sehemu ya mzazi/mlezi.\n2. Fungua kamera ya simu na uelekeze kwenye QR code iliyochapishwa kwenye ripoti.\n3. Kiungo kitafungua ripoti rasmi iliyohifadhiwa kwenye mfumo ikiwa na muundo sawa na wa kuchapisha.\n4. Unaweza pia kuhakiki kupitia Ukurasa wa Mzazi / Hakiki QR kutoka kwenye menyu ya juu.',
      contentEn:
        '1. Every generated report card includes a unique QR code in the parent/guardian section.\n2. Open your phone camera and scan the QR code printed on the report sheet.\n3. The link opens the official verified report matching the exact printed layout.\n4. You can also verify manually through Parent Portal / Verify QR in the top menu.',
      url: '',
    },
    {
      id: 'parent-portal',
      sectionType: 'miongozo',
      titleSw: 'Ukurasa wa Mzazi & Matangazo',
      titleEn: 'Parent Portal & Notices',
      categorySw: 'Mwongozo 04',
      categoryEn: 'Guide 04',
      descSw:
        'Njia rahisi kwa wazazi kufuatilia matokeo ya watoto wao, taarifa za shule na matangazo muhimu.',
      descEn:
        'Easy access for parents to check student results, school updates, and official announcements.',
      contentSw:
        '1. Bonyeza Mifumo / Login → Ukurasa wa Mzazi / Hakiki QR kwenye menyu ya juu.\n2. Chagua shule au ingiza msimbo wa uhakiki wa ripoti ulio kwenye fomu ya mwanafunzi.\n3. Soma matangazo rasmi yaliyotumwa na uongozi wa shule moja kwa moja kwenye ubao wa taarifa.\n4. Kwa msaada wowote wa akaunti au matokeo, wasiliana kupitia WhatsApp 0783432534.',
      contentEn:
        '1. Click Systems / Login → Parent Portal / Verify QR from the top navigation menu.\n2. Select the school or enter the report verification code printed on the student sheet.\n3. View official school notices published directly by school administration.\n4. For any account or results assistance, reach us on WhatsApp at 0783432534.',
      url: '',
    },
  ];
  const sanitizeWebsiteSettings = (raw: unknown) => {
    const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
    const contactRaw =
      obj.contact && typeof obj.contact === 'object'
        ? (obj.contact as Record<string, unknown>)
        : {};
    const imagesRaw =
      obj.images && typeof obj.images === 'object'
        ? (obj.images as Record<string, unknown>)
        : {};
    const noticeRaw =
      obj.noticeBanner && typeof obj.noticeBanner === 'object'
        ? (obj.noticeBanner as Record<string, unknown>)
        : {};
    const libraryRaw = Array.isArray(obj.library) ? obj.library : null;

    const library = libraryRaw
      ? libraryRaw
          .slice(0, 40)
          .map((item, idx) => {
            const r = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
            const titleSw = cleanSiteText(r.titleSw, 140);
            const titleEn = cleanSiteText(r.titleEn, 140) || titleSw;
            if (!titleSw && !titleEn) return null;
            const rawId = cleanSiteText(r.id, 64).replace(/[^a-zA-Z0-9_-]/g, '');
            const fileId = cleanSiteText(r.fileId, 64).replace(/[^a-zA-Z0-9_-]/g, '');
            const fileName = cleanSiteText(r.fileName, 180);
            const fileSize =
              typeof r.fileSize === 'number' && Number.isFinite(r.fileSize) && r.fileSize >= 0
                ? Math.round(r.fileSize)
                : 0;
            const fileUrl = cleanSiteUrl(r.fileUrl);
            const fileType = cleanSiteText(r.fileType, 16).replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
            const rawSection = cleanSiteText(r.sectionType, 20).toLowerCase();
            const sectionType =
              rawSection === 'vitabu' || rawSection === 'makala' || rawSection === 'miongozo'
                ? rawSection
                : '';
            const rawLevel = cleanSiteText(r.level, 20).toLowerCase();
            const level =
              rawLevel === 'primary' || rawLevel === 'secondary' || rawLevel === 'general'
                ? rawLevel
                : '';
            const className = cleanSiteText(r.className, 60);
            return {
              id: rawId || `lib_${Date.now()}_${idx}`,
              ...(sectionType ? { sectionType } : {}),
              ...(level ? { level } : {}),
              ...(className ? { className } : {}),
              titleSw: titleSw || titleEn,
              titleEn: titleEn || titleSw,
              categorySw: cleanSiteText(r.categorySw, 60) || 'Makala',
              categoryEn: cleanSiteText(r.categoryEn, 60) || 'Article',
              descSw: cleanSiteText(r.descSw, 320),
              descEn: cleanSiteText(r.descEn, 320),
              contentSw: cleanSiteText(r.contentSw, 6000),
              contentEn: cleanSiteText(r.contentEn, 6000),
              url: cleanSiteUrl(r.url),
              ...(cleanSiteUrl(r.imageUrl) ? { imageUrl: cleanSiteUrl(r.imageUrl) } : {}),
              ...(fileId && fileUrl
                ? {
                    fileId,
                    fileName: fileName || 'document',
                    fileSize,
                    fileUrl,
                    fileType,
                  }
                : {}),
            };
          })
          .filter((v): v is NonNullable<typeof v> => v !== null)
      : DEFAULT_SITE_LIBRARY;

    const ALLOWED_RESULT_CATEGORIES = new Set([
      'primary',
      'secondary',
      'region',
      'district',
      'other',
    ]);
    const resultLinksRaw = Array.isArray(obj.resultLinks) ? obj.resultLinks : [];
    const resultLinks = resultLinksRaw
      .slice(0, 80)
      .map((item, idx) => {
        const r = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        const titleSw = cleanSiteText(r.titleSw, 140);
        const titleEn = cleanSiteText(r.titleEn, 140) || titleSw;
        const url = cleanSiteUrl(r.url);
        if ((!titleSw && !titleEn) || !url) return null;
        const rawCategory = cleanSiteText(r.category, 24).toLowerCase();
        const category = ALLOWED_RESULT_CATEGORIES.has(rawCategory) ? rawCategory : 'other';
        const rawId = cleanSiteText(r.id, 64).replace(/[^a-zA-Z0-9_-]/g, '');
        return {
          id: rawId || `res_${Date.now()}_${idx}`,
          category,
          titleSw: titleSw || titleEn,
          titleEn: titleEn || titleSw,
          subtitleSw: cleanSiteText(r.subtitleSw, 220),
          subtitleEn: cleanSiteText(r.subtitleEn, 220),
          year:
            cleanSiteText(r.year, 16).replace(/[^0-9/\- ]/g, '').trim() ||
            String(new Date().getFullYear()),
          url,
        };
      })
      .filter((v): v is NonNullable<typeof v> => v !== null);

    return {
      contact: {
        phone1: cleanPhoneText(contactRaw.phone1) || '0676625503',
        phone2: cleanPhoneText(contactRaw.phone2) || '0783432534',
        whatsapp: cleanPhoneText(contactRaw.whatsapp) || '0783432534',
        email: cleanSiteText(contactRaw.email, 160) || 'info@robemamfumo.site',
        address: cleanSiteText(contactRaw.address, 220),
      },
      images: {
        heroImage: cleanSiteImage(imagesRaw.heroImage),
        aboutImage: cleanSiteImage(imagesRaw.aboutImage),
      },
      noticeBanner: {
        enabled: Boolean(noticeRaw.enabled),
        labelSw: cleanSiteText(noticeRaw.labelSw, 40) || 'TAARIFA MAALUM',
        labelEn: cleanSiteText(noticeRaw.labelEn, 40) || 'SPECIAL NOTICE',
        titleSw: cleanSiteText(noticeRaw.titleSw, 180),
        titleEn: cleanSiteText(noticeRaw.titleEn, 180),
        bodySw: cleanSiteText(noticeRaw.bodySw, 1500),
        bodyEn: cleanSiteText(noticeRaw.bodyEn, 1500),
      },
      library,
      resultLinks,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : '',
    };
  };
  const readWebsiteSettings = () =>
    readJsonFileWithBackup(
      WEBSITE_SETTINGS_FILE,
      undefined,
      (parsed) => sanitizeWebsiteSettings(parsed),
      sanitizeWebsiteSettings({})
    );

  app.get('/api/public/website-settings', (req, res) => {
    if (!checkPublicRateLimit(req.ip || '', 'pub-site', 80)) {
      res.status(429).json({ error: 'Maombi mengi mno. Tafadhali subiri kidogo.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({ settings: readWebsiteSettings() });
  });

  app.put('/api/admin/website-settings', requireAuth, requireSuperAdmin, (req, res) => {
    try {
      const sanitized = sanitizeWebsiteSettings(req.body);
      sanitized.updatedAt = new Date().toISOString();
      atomicWriteJsonFile(WEBSITE_SETTINGS_FILE, JSON.stringify(sanitized, null, 2));
      broadcastRealtimeEvent({ type: 'global_settings_updated' });
      res.json({ ok: true, settings: sanitized });
    } catch (err) {
      console.error('Failed to save website settings:', err);
      res.status(500).json({ error: 'Imeshindikana kuhifadhi mipangilio ya tovuti.' });
    }
  });

  // ================= DIGITAL LIBRARY FILE UPLOAD & DOWNLOAD =================
  const LIBRARY_MAX_FILE_BYTES = 400 * 1024 * 1024; // 400 MB max on Netfasta SSD
  const LIBRARY_CHUNK_SIZE_BYTES = 4 * 1024 * 1024; // 4 MB recommended client chunk size
  const LIBRARY_CHUNK_MAX_BYTES = 8 * 1024 * 1024; // 8 MB hard limit per chunk
  const LIBRARY_UPLOADS_DIR = path.resolve(LIBRARY_FILES_DIR, '.uploads');
  const ALLOWED_LIBRARY_EXT_MIME = new Map<string, string>([
    ['pdf', 'application/pdf'],
    ['doc', 'application/msword'],
    ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
    ['xls', 'application/vnd.ms-excel'],
    ['xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ['ppt', 'application/vnd.ms-powerpoint'],
    ['pptx', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
    ['odt', 'application/vnd.oasis.opendocument.text'],
    ['rtf', 'application/rtf'],
    ['txt', 'text/plain; charset=utf-8'],
    ['csv', 'text/csv; charset=utf-8'],
    ['epub', 'application/epub+zip'],
    ['png', 'image/png'],
    ['jpg', 'image/jpeg'],
    ['jpeg', 'image/jpeg'],
    ['webp', 'image/webp'],
  ]);

  interface StoredLibraryFileMeta {
    id: string;
    originalName: string;
    ext: string;
    mimeType: string;
    sizeBytes: number;
    uploadedAt: string;
  }

  interface PendingLibraryUploadMeta {
    uploadId: string;
    originalName: string;
    ext: string;
    mimeType: string;
    totalSize: number;
    createdAt: number;
  }

  const readLibraryFilesIndex = (): StoredLibraryFileMeta[] => {
    try {
      if (!fs.existsSync(LIBRARY_FILES_INDEX)) return [];
      const parsed = JSON.parse(fs.readFileSync(LIBRARY_FILES_INDEX, 'utf8')) as {
        files?: StoredLibraryFileMeta[];
      };
      return Array.isArray(parsed?.files) ? parsed.files : [];
    } catch {
      return [];
    }
  };

  const writeLibraryFilesIndex = (files: StoredLibraryFileMeta[]) => {
    if (!fs.existsSync(LIBRARY_FILES_DIR)) {
      fs.mkdirSync(LIBRARY_FILES_DIR, { recursive: true });
    }
    atomicWriteJsonFile(LIBRARY_FILES_INDEX, JSON.stringify({ files }, null, 2));
  };

  const isValidLibraryFileId = (id: string) => /^libfile_[a-zA-Z0-9_-]{6,64}$/.test(id);
  const isValidLibraryUploadId = (id: string) => /^libup_[a-zA-Z0-9_-]{8,64}$/.test(id);

  const sanitizeDownloadFileName = (rawName: string, fallbackExt: string): string => {
    const base = path.basename(rawName || '').replace(/[\r\n"\\/:*?<>|\u0000-\u001f]+/g, '_').trim();
    const cleaned = base.replace(/\s+/g, ' ').slice(0, 140);
    if (!cleaned || cleaned === '.' || cleaned === '..') {
      return `document.${fallbackExt}`;
    }
    return cleaned;
  };

  const cleanupStaleLibraryUploads = () => {
    try {
      if (!fs.existsSync(LIBRARY_UPLOADS_DIR)) return;
      const cutoff = Date.now() - 24 * 60 * 60 * 1000;
      for (const entry of fs.readdirSync(LIBRARY_UPLOADS_DIR)) {
        const p = path.resolve(LIBRARY_UPLOADS_DIR, entry);
        if (!p.startsWith(LIBRARY_UPLOADS_DIR + path.sep)) continue;
        try {
          const stat = fs.statSync(p);
          if (stat.isFile() && stat.mtimeMs < cutoff) {
            fs.unlinkSync(p);
          }
        } catch {
          // ignore individual cleanup errors
        }
      }
    } catch {
      // ignore cleanup failures
    }
  };

  const removePendingUploadFiles = (uploadId: string) => {
    const partPath = path.resolve(LIBRARY_UPLOADS_DIR, `${uploadId}.part`);
    const metaPath = path.resolve(LIBRARY_UPLOADS_DIR, `${uploadId}.meta.json`);
    if (partPath.startsWith(LIBRARY_UPLOADS_DIR + path.sep) && fs.existsSync(partPath)) {
      try {
        fs.unlinkSync(partPath);
      } catch {
        // ignore
      }
    }
    if (metaPath.startsWith(LIBRARY_UPLOADS_DIR + path.sep) && fs.existsSync(metaPath)) {
      try {
        fs.unlinkSync(metaPath);
      } catch {
        // ignore
      }
    }
  };

  // Chunked binary streaming upload (supports up to 400 MB without exhausting Node.js RAM)
  app.post('/api/admin/library-files/init', requireAuth, requireSuperAdmin, (req, res) => {
    try {
      cleanupStaleLibraryUploads();
      const body = (req.body || {}) as {
        fileName?: unknown;
        totalSize?: unknown;
      };
      const rawName = typeof body.fileName === 'string' ? body.fileName.trim() : '';
      const totalSize = Number(body.totalSize);
      if (!rawName || !Number.isFinite(totalSize) || totalSize <= 0) {
        res.status(400).json({ error: 'Chagua faili sahihi la kupakia.' });
        return;
      }
      if (totalSize > LIBRARY_MAX_FILE_BYTES) {
        res.status(413).json({ error: 'Ukubwa wa faili usizidi 400 MB.' });
        return;
      }
      const ext = (path.extname(rawName).replace(/^\./, '').toLowerCase() || '').slice(0, 12);
      const allowedMime = ALLOWED_LIBRARY_EXT_MIME.get(ext);
      if (!allowedMime) {
        res.status(400).json({
          error:
            'Aina hii ya faili hairuhusiwi. Tumia PDF, Word (.doc/.docx), Excel (.xls/.xlsx), PowerPoint (.ppt/.pptx), ODT, RTF, TXT, CSV, EPUB au picha (PNG/JPG/WEBP).',
        });
        return;
      }
      if (!fs.existsSync(LIBRARY_UPLOADS_DIR)) {
        fs.mkdirSync(LIBRARY_UPLOADS_DIR, { recursive: true });
      }
      const uploadId = `libup_${Date.now()}_${crypto.randomBytes(8).toString('hex')}`;
      const partPath = path.resolve(LIBRARY_UPLOADS_DIR, `${uploadId}.part`);
      const metaPath = path.resolve(LIBRARY_UPLOADS_DIR, `${uploadId}.meta.json`);
      if (
        !partPath.startsWith(LIBRARY_UPLOADS_DIR + path.sep) ||
        !metaPath.startsWith(LIBRARY_UPLOADS_DIR + path.sep)
      ) {
        res.status(400).json({ error: 'Njia ya faili si sahihi.' });
        return;
      }
      const pending: PendingLibraryUploadMeta = {
        uploadId,
        originalName: sanitizeDownloadFileName(rawName, ext),
        ext,
        mimeType: allowedMime,
        totalSize: Math.round(totalSize),
        createdAt: Date.now(),
      };
      fs.writeFileSync(partPath, Buffer.alloc(0));
      atomicWriteJsonFile(metaPath, JSON.stringify(pending, null, 2));
      res.json({ ok: true, uploadId, chunkSize: LIBRARY_CHUNK_SIZE_BYTES, maxBytes: LIBRARY_MAX_FILE_BYTES });
    } catch (err) {
      console.error('Failed to init chunked library upload:', err);
      res.status(500).json({ error: 'Imeshindikana kuanzisha upakiaji wa faili kwenye seva.' });
    }
  });

  app.put(
    '/api/admin/library-files/chunk/:uploadId',
    requireAuth,
    requireSuperAdmin,
    express.raw({ type: 'application/octet-stream', limit: LIBRARY_CHUNK_MAX_BYTES }),
    (req, res) => {
      try {
        const uploadId = String(req.params.uploadId || '').trim();
        if (!isValidLibraryUploadId(uploadId)) {
          res.status(400).json({ error: 'Kitambulisho cha upakiaji si sahihi.' });
          return;
        }
        const metaPath = path.resolve(LIBRARY_UPLOADS_DIR, `${uploadId}.meta.json`);
        const partPath = path.resolve(LIBRARY_UPLOADS_DIR, `${uploadId}.part`);
        if (
          !metaPath.startsWith(LIBRARY_UPLOADS_DIR + path.sep) ||
          !partPath.startsWith(LIBRARY_UPLOADS_DIR + path.sep) ||
          !fs.existsSync(metaPath) ||
          !fs.existsSync(partPath)
        ) {
          res.status(404).json({ error: 'Kipindi cha upakiaji hakijapatikana au kimeisha.' });
          return;
        }
        const pending = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as PendingLibraryUploadMeta;
        const chunk = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
        if (chunk.length === 0) {
          res.status(400).json({ error: 'Sehemu ya faili (chunk) ni tupu.' });
          return;
        }
        if (chunk.length > LIBRARY_CHUNK_MAX_BYTES) {
          res.status(413).json({ error: 'Sehemu ya faili ni kubwa mno.' });
          return;
        }
        const offset = Number(req.query.offset);
        if (!Number.isFinite(offset) || offset < 0) {
          res.status(400).json({ error: 'Nafasi ya chunk (offset) si sahihi.' });
          return;
        }
        const currentSize = fs.statSync(partPath).size;
        // Tolerate idempotent retry if client re-sends a chunk that was already written
        if (offset + chunk.length <= currentSize) {
          res.json({ ok: true, receivedBytes: currentSize });
          return;
        }
        if (offset !== currentSize) {
          res.status(409).json({
            error: 'Mpangilio wa sehemu za faili haukuendana. Jaribu kupakia tena.',
            receivedBytes: currentSize,
          });
          return;
        }
        const nextSize = currentSize + chunk.length;
        if (nextSize > pending.totalSize || nextSize > LIBRARY_MAX_FILE_BYTES) {
          removePendingUploadFiles(uploadId);
          res.status(413).json({ error: 'Ukubwa wa faili umezidi kiwango kinachoruhusiwa (400 MB).' });
          return;
        }
        fs.appendFileSync(partPath, chunk);
        res.json({ ok: true, receivedBytes: nextSize });
      } catch (err) {
        console.error('Failed to write library upload chunk:', err);
        res.status(500).json({ error: 'Hitilafu wakati wa kuandika sehemu ya faili kwenye seva.' });
      }
    }
  );

  app.post('/api/admin/library-files/complete/:uploadId', requireAuth, requireSuperAdmin, (req, res) => {
    try {
      const uploadId = String(req.params.uploadId || '').trim();
      if (!isValidLibraryUploadId(uploadId)) {
        res.status(400).json({ error: 'Kitambulisho cha upakiaji si sahihi.' });
        return;
      }
      const metaPath = path.resolve(LIBRARY_UPLOADS_DIR, `${uploadId}.meta.json`);
      const partPath = path.resolve(LIBRARY_UPLOADS_DIR, `${uploadId}.part`);
      if (
        !metaPath.startsWith(LIBRARY_UPLOADS_DIR + path.sep) ||
        !partPath.startsWith(LIBRARY_UPLOADS_DIR + path.sep) ||
        !fs.existsSync(metaPath) ||
        !fs.existsSync(partPath)
      ) {
        res.status(404).json({ error: 'Kipindi cha upakiaji hakijapatikana.' });
        return;
      }
      const pending = JSON.parse(fs.readFileSync(metaPath, 'utf8')) as PendingLibraryUploadMeta;
      if (!ALLOWED_LIBRARY_EXT_MIME.has(pending.ext)) {
        removePendingUploadFiles(uploadId);
        res.status(400).json({ error: 'Aina ya faili hairuhusiwi.' });
        return;
      }
      const finalSize = fs.statSync(partPath).size;
      if (finalSize !== pending.totalSize || finalSize <= 0 || finalSize > LIBRARY_MAX_FILE_BYTES) {
        removePendingUploadFiles(uploadId);
        res.status(400).json({ error: 'Faili halijakamilika kupakiwa. Tafadhali jaribu tena.' });
        return;
      }
      const fileId = `libfile_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const diskPath = path.resolve(LIBRARY_FILES_DIR, `${fileId}.${pending.ext}`);
      if (!diskPath.startsWith(LIBRARY_FILES_DIR + path.sep)) {
        removePendingUploadFiles(uploadId);
        res.status(400).json({ error: 'Njia ya faili si sahihi.' });
        return;
      }
      fs.renameSync(partPath, diskPath);
      try {
        fs.unlinkSync(metaPath);
      } catch {
        // ignore
      }
      const meta: StoredLibraryFileMeta = {
        id: fileId,
        originalName: sanitizeDownloadFileName(pending.originalName, pending.ext),
        ext: pending.ext,
        mimeType: ALLOWED_LIBRARY_EXT_MIME.get(pending.ext) || 'application/octet-stream',
        sizeBytes: finalSize,
        uploadedAt: new Date().toISOString(),
      };
      const files = readLibraryFilesIndex().filter((f) => f.id !== fileId);
      files.unshift(meta);
      writeLibraryFilesIndex(files);

      res.json({
        ok: true,
        file: {
          fileId: meta.id,
          fileName: meta.originalName,
          fileSize: meta.sizeBytes,
          fileType: meta.ext,
          fileUrl: `/api/public/library-files/${meta.id}`,
        },
      });
    } catch (err) {
      console.error('Failed to finalize library upload:', err);
      res.status(500).json({ error: 'Imeshindikana kukamilisha uhifadhi wa faili.' });
    }
  });

  app.delete('/api/admin/library-files/upload/:uploadId', requireAuth, requireSuperAdmin, (req, res) => {
    const uploadId = String(req.params.uploadId || '').trim();
    if (!isValidLibraryUploadId(uploadId)) {
      res.status(400).json({ error: 'Kitambulisho cha upakiaji si sahihi.' });
      return;
    }
    removePendingUploadFiles(uploadId);
    res.json({ ok: true });
  });

  // Legacy single-request base64 upload (kept for small files <= 8 MB)
  app.post('/api/admin/library-files', requireAuth, requireSuperAdmin, (req, res) => {
    try {
      const body = (req.body || {}) as {
        fileName?: unknown;
        dataBase64?: unknown;
      };
      const rawName = typeof body.fileName === 'string' ? body.fileName.trim() : '';
      const rawBase64Input = typeof body.dataBase64 === 'string' ? body.dataBase64.trim() : '';
      if (!rawName || !rawBase64Input) {
        res.status(400).json({ error: 'Chagua faili sahihi la kupakia.' });
        return;
      }

      const ext = (path.extname(rawName).replace(/^\./, '').toLowerCase() || '').slice(0, 12);
      const allowedMime = ALLOWED_LIBRARY_EXT_MIME.get(ext);
      if (!allowedMime) {
        res.status(400).json({
          error:
            'Aina hii ya faili hairuhusiwi. Tumia PDF, Word (.doc/.docx), Excel (.xls/.xlsx), PowerPoint (.ppt/.pptx), ODT, RTF, TXT, CSV, EPUB au picha (PNG/JPG/WEBP).',
        });
        return;
      }

      const commaIdx = rawBase64Input.indexOf(',');
      const pureBase64 =
        rawBase64Input.startsWith('data:') && commaIdx !== -1
          ? rawBase64Input.slice(commaIdx + 1)
          : rawBase64Input;
      const normalizedBase64 = pureBase64.replace(/\s+/g, '');
      if (!normalizedBase64 || !/^[A-Za-z0-9+/=]+$/.test(normalizedBase64)) {
        res.status(400).json({ error: 'Muundo wa faili haujasomeka.' });
        return;
      }

      const buffer = Buffer.from(normalizedBase64, 'base64');
      if (buffer.length === 0) {
        res.status(400).json({ error: 'Faili ni tupu.' });
        return;
      }
      if (buffer.length > LIBRARY_CHUNK_MAX_BYTES) {
        res.status(413).json({
          error: 'Kwa faili kubwa zaidi ya 8 MB (hadi 400 MB), tumia upakiaji wa sehemu (/api/admin/library-files/init).',
        });
        return;
      }

      if (!fs.existsSync(LIBRARY_FILES_DIR)) {
        fs.mkdirSync(LIBRARY_FILES_DIR, { recursive: true });
      }

      const fileId = `libfile_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const diskPath = path.resolve(LIBRARY_FILES_DIR, `${fileId}.${ext}`);
      if (!diskPath.startsWith(LIBRARY_FILES_DIR + path.sep)) {
        res.status(400).json({ error: 'Njia ya faili si sahihi.' });
        return;
      }

      fs.writeFileSync(diskPath, buffer);
      const safeName = sanitizeDownloadFileName(rawName, ext);
      const meta: StoredLibraryFileMeta = {
        id: fileId,
        originalName: safeName,
        ext,
        mimeType: allowedMime,
        sizeBytes: buffer.length,
        uploadedAt: new Date().toISOString(),
      };
      const files = readLibraryFilesIndex().filter((f) => f.id !== fileId);
      files.unshift(meta);
      writeLibraryFilesIndex(files);

      res.json({
        ok: true,
        file: {
          fileId: meta.id,
          fileName: meta.originalName,
          fileSize: meta.sizeBytes,
          fileType: meta.ext,
          fileUrl: `/api/public/library-files/${meta.id}`,
        },
      });
    } catch (err) {
      console.error('Failed to upload library file:', err);
      res.status(500).json({ error: 'Imeshindikana kupakia faili kwenye seva.' });
    }
  });

  app.delete('/api/admin/library-files/:fileId', requireAuth, requireSuperAdmin, (req, res) => {
    try {
      const fileId = String(req.params.fileId || '').trim();
      if (!isValidLibraryFileId(fileId)) {
        res.status(400).json({ error: 'Kitambulisho cha faili si sahihi.' });
        return;
      }
      const files = readLibraryFilesIndex();
      const target = files.find((f) => f.id === fileId);
      if (target && ALLOWED_LIBRARY_EXT_MIME.has(target.ext)) {
        const diskPath = path.resolve(LIBRARY_FILES_DIR, `${target.id}.${target.ext}`);
        if (diskPath.startsWith(LIBRARY_FILES_DIR + path.sep) && fs.existsSync(diskPath)) {
          fs.unlinkSync(diskPath);
        }
      }
      writeLibraryFilesIndex(files.filter((f) => f.id !== fileId));
      res.json({ ok: true });
    } catch (err) {
      console.error('Failed to delete library file:', err);
      res.status(500).json({ error: 'Imeshindikana kufuta faili.' });
    }
  });

  app.get('/api/public/library-files/:fileId', (req, res) => {
    if (!checkPublicRateLimit(req.ip || '', 'pub-lib-dl', 60)) {
      res.status(429).json({ error: 'Maombi mengi mno. Tafadhali subiri kidogo.' });
      return;
    }
    const fileId = String(req.params.fileId || '').trim();
    if (!isValidLibraryFileId(fileId)) {
      res.status(404).json({ error: 'Faili halijapatikana.' });
      return;
    }
    const meta = readLibraryFilesIndex().find((f) => f.id === fileId);
    if (!meta || !ALLOWED_LIBRARY_EXT_MIME.has(meta.ext)) {
      res.status(404).json({ error: 'Faili halijapatikana.' });
      return;
    }
    const diskPath = path.resolve(LIBRARY_FILES_DIR, `${meta.id}.${meta.ext}`);
    if (!diskPath.startsWith(LIBRARY_FILES_DIR + path.sep) || !fs.existsSync(diskPath)) {
      res.status(404).json({ error: 'Faili halijapatikana kwenye seva.' });
      return;
    }
    const safeName = sanitizeDownloadFileName(meta.originalName, meta.ext);
    const asciiName = safeName.replace(/[^\x20-\x7E]/g, '_');
    res.setHeader('Content-Type', ALLOWED_LIBRARY_EXT_MIME.get(meta.ext) || 'application/octet-stream');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeURIComponent(safeName)}`
    );
    res.sendFile(diskPath);
  });

  // Lightweight live build version endpoint so clients detect new deployments within seconds
  app.get('/api/version', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    if (process.env.NODE_ENV !== 'production') {
      res.json({ version: 'dev', mode: 'development' });
      return;
    }
    try {
      const indexPath = path.resolve(process.cwd(), 'dist', 'index.html');
      const stat = fs.statSync(indexPath);
      const html = fs.readFileSync(indexPath, 'utf8');
      const hashMatches = html.match(/\/assets\/index-[A-Za-z0-9_-]+\.(?:js|css)/g) || [];
      const version = hashMatches.length > 0
        ? hashMatches.join('|')
        : `build-${Math.floor(stat.mtimeMs)}`;
      res.json({
        version,
        builtAt: new Date(stat.mtimeMs).toISOString(),
        mode: 'production',
      });
    } catch {
      res.json({ version: 'unknown', mode: 'production' });
    }
  });

  // ================= REPORT QR VERIFICATION & PUBLIC PARENT PORTAL =================
  const REPORT_VERIFY_KEY = crypto
    .createHash('sha256')
    .update(`robema-report-verify-v1:${SESSION_SECRET}`)
    .digest();

  const REPORT_LINKS_FILE = path.join(DATA_DIR, 'report-links.json');
  interface ReportLinkEntry {
    s: string;
    u: number;
    e: string;
  }
  let reportLinksCache: Record<string, ReportLinkEntry> | null = null;

  function loadReportLinks(): Record<string, ReportLinkEntry> {
    if (reportLinksCache) return reportLinksCache;
    try {
      if (fs.existsSync(REPORT_LINKS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(REPORT_LINKS_FILE, 'utf8'));
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          reportLinksCache = parsed as Record<string, ReportLinkEntry>;
          return reportLinksCache;
        }
      }
    } catch {
      // Fall through to empty cache
    }
    reportLinksCache = {};
    return reportLinksCache;
  }

  function flushReportLinks(): void {
    if (!reportLinksCache) return;
    try {
      ensureDataDirs();
      const tmp = `${REPORT_LINKS_FILE}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(reportLinksCache), { mode: 0o600 });
      fs.renameSync(tmp, REPORT_LINKS_FILE);
    } catch {
      // Ignore write error so verification responses never crash
    }
  }

  const publicLookupBuckets = new Map<string, { count: number; resetAt: number }>();

  function checkPublicRateLimit(ip: string, bucket: string, maxPerMin: number): boolean {
    const key = `${bucket}:${ip || 'unknown'}`;
    const now = Date.now();
    const curr = publicLookupBuckets.get(key);
    if (!curr || now >= curr.resetAt) {
      publicLookupBuckets.set(key, { count: 1, resetAt: now + 60_000 });
      if (publicLookupBuckets.size > 5000) {
        for (const [k, v] of publicLookupBuckets.entries()) {
          if (now >= v.resetAt) publicLookupBuckets.delete(k);
        }
      }
      return true;
    }
    if (curr.count >= maxPerMin) return false;
    curr.count += 1;
    return true;
  }

  function createReportVerifyCode(
    schoolId: string,
    studentId: number,
    examKey: string,
    deferFlush = false
  ): string {
    const links = loadReportLinks();
    const shortCode = crypto
      .createHmac('sha256', REPORT_VERIFY_KEY)
      .update(`short|${schoolId}|${studentId}|${examKey}`)
      .digest('base64url')
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 10);
    const code = shortCode.length >= 8 ? shortCode : crypto.randomBytes(6).toString('base64url').slice(0, 10);
    const existing = links[code];
    if (!existing || existing.s !== schoolId || existing.u !== studentId || existing.e !== examKey) {
      links[code] = { s: schoolId, u: studentId, e: examKey };
      if (!deferFlush) flushReportLinks();
    }
    return code;
  }

  function parseAndVerifyReportCode(
    rawCode: string
  ): { schoolId: string; studentId: number; examKey: string } | null {
    const code = rawCode.trim();
    if (!code) return null;

    // 1. Short 8-16 char alphanumeric code lookup (minimal QR density for instant phone scanning)
    if (/^[A-Za-z0-9_-]{8,16}$/.test(code) && !code.includes('.')) {
      const entry = loadReportLinks()[code];
      if (
        entry &&
        typeof entry.s === 'string' &&
        isValidSchoolId(entry.s) &&
        typeof entry.u === 'number' &&
        Number.isInteger(entry.u) &&
        typeof entry.e === 'string' &&
        entry.e.includes('|') &&
        entry.e.length <= 120
      ) {
        return { schoolId: entry.s, studentId: entry.u, examKey: entry.e };
      }
      return null;
    }

    // 2. Legacy signed payloadB64.sigB64 code verification
    const dotIdx = code.indexOf('.');
    if (dotIdx < 10 || code.length > 320) return null;
    const payloadB64 = code.slice(0, dotIdx);
    const sigB64 = code.slice(dotIdx + 1);
    if (!/^[A-Za-z0-9_-]+$/.test(payloadB64) || !/^[A-Za-z0-9_-]+$/.test(sigB64)) return null;
    const expectedB64 = crypto
      .createHmac('sha256', REPORT_VERIFY_KEY)
      .update(payloadB64)
      .digest()
      .subarray(0, 12)
      .toString('base64url');
    const a = Buffer.from(sigB64, 'utf8');
    const b = Buffer.from(expectedB64, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    try {
      const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
        s?: unknown;
        u?: unknown;
        e?: unknown;
      };
      if (
        typeof parsed.s !== 'string' ||
        !isValidSchoolId(parsed.s) ||
        typeof parsed.u !== 'number' ||
        !Number.isInteger(parsed.u) ||
        typeof parsed.e !== 'string' ||
        !parsed.e.includes('|') ||
        parsed.e.length > 120
      ) {
        return null;
      }
      return { schoolId: parsed.s, studentId: parsed.u, examKey: parsed.e };
    } catch {
      return null;
    }
  }

  function serverGetGrade(
    score: number | null | undefined,
    thresholds: { A: number; B: number; C: number; D: number; E?: number },
    gradeSystem: 'A-E' | 'A-F' = 'A-E'
  ): string {
    if (score == null || !Number.isFinite(score)) return '';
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

  const SERVER_LEGACY_AUTO_REG_RE = /^(AWALI|I|II|III|IV|V|VI|VII|PS)-\d{3,4}$/i;
  function serverIsAutoRegNo(regNo: string | undefined | null, schoolRegNo: string): boolean {
    const clean = (regNo || '').trim().toUpperCase();
    if (!clean) return true;
    if (SERVER_LEGACY_AUTO_REG_RE.test(clean)) return true;
    if (schoolRegNo) {
      const escaped = schoolRegNo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (new RegExp(`^${escaped}-\\d{4}$`, 'i').test(clean)) return true;
    }
    return false;
  }

  function serverResolveClassRegNos(
    classStudents: Array<{ id: number; n: string; x: string; regNo?: string }>,
    rawSchoolRegNo?: string
  ): Map<number, string> {
    const prefix = (rawSchoolRegNo || '').trim().toUpperCase().replace(/\s+/g, '');
    const map = new Map<number, string>();
    const sorted = [...classStudents].sort((a, b) => {
      const aGirl = a.x === 'K' || a.x === 'F' ? 1 : 0;
      const bGirl = b.x === 'K' || b.x === 'F' ? 1 : 0;
      if (aGirl !== bGirl) return aGirl - bGirl;
      const cmp = (a.n || '').trim().localeCompare((b.n || '').trim(), 'sw', { sensitivity: 'base' });
      return cmp !== 0 ? cmp : (a.id ?? 0) - (b.id ?? 0);
    });
    if (!prefix) {
      for (const s of sorted) {
        map.set(s.id, (s.regNo || '').trim().toUpperCase());
      }
      return map;
    }
    const used = new Set<string>();
    const eligible = new Set<number>();
    for (const s of sorted) {
      const clean = (s.regNo || '').trim().toUpperCase();
      if (serverIsAutoRegNo(clean, prefix)) {
        eligible.add(s.id);
      } else if (clean) {
        used.add(clean);
        map.set(s.id, clean);
      }
    }
    let seq = 1;
    for (const s of sorted) {
      if (!eligible.has(s.id)) continue;
      let cand = `${prefix}-${String(seq).padStart(4, '0')}`;
      while (used.has(cand)) {
        seq += 1;
        cand = `${prefix}-${String(seq).padStart(4, '0')}`;
      }
      used.add(cand);
      seq += 1;
      map.set(s.id, cand);
    }
    return map;
  }

  function serverResolveAllStudentRegNos(
    students: Array<{ id: number; n: string; x: string; c: string; regNo?: string }>,
    rawSchoolRegNo?: string
  ): Map<number, string> {
    const byClass = new Map<string, Array<{ id: number; n: string; x: string; regNo?: string }>>();
    for (const s of students) {
      const arr = byClass.get(s.c);
      if (arr) arr.push(s);
      else byClass.set(s.c, [s]);
    }
    const result = new Map<number, string>();
    for (const [, list] of byClass) {
      const clsMap = serverResolveClassRegNos(list, rawSchoolRegNo);
      for (const [id, reg] of clsMap) result.set(id, reg);
    }
    return result;
  }

  function buildPublicStudentReportPayload(
    school: SchoolRecord,
    state: SchoolStatePayload,
    studentId: number,
    examKey: string
  ) {
    const parts = examKey.split('|');
    if (parts.length < 4) return null;
    const year = Number(parts[0]) || state.set.mwaka || new Date().getFullYear();
    const examType = parts[1] || '';
    const period = parts[2] || '';
    const className = parts[3] || '';

    const student = (state.stu || []).find((s) => s.id === studentId);
    if (!student) return null;

    const maxMark = Number(state.set.maxMark) === 100 ? 100 : 50;
    const gradeSystem: 'A-E' | 'A-F' = state.set.gradeSystem === 'A-F' ? 'A-F' : 'A-E';
    const rawThresholds = state.set.thresholds || { A: 41, B: 31, C: 21, D: 11 };
    const thresholds = {
      A: Number(rawThresholds.A) || (maxMark === 100 ? 81 : 41),
      B: Number(rawThresholds.B) || (maxMark === 100 ? 61 : 31),
      C: Number(rawThresholds.C) || (maxMark === 100 ? 41 : 21),
      D: Number(rawThresholds.D) || (maxMark === 100 ? 21 : 11),
      ...(typeof (rawThresholds as { E?: number }).E === 'number'
        ? { E: (rawThresholds as { E?: number }).E }
        : {}),
    };

    const classStudents = (state.stu || []).filter((s) => s.c === className);
    const activeSubjects = (state.subj || []).filter(
      (sub) => !sub.classes || sub.classes.length === 0 || sub.classes.includes(className)
    );
    const examMarks = state.marks?.[examKey] || {};

    const rankedRows = classStudents
      .map((s) => {
        const stuScores = examMarks[String(s.id)] || {};
        let total = 0;
        let count = 0;
        for (const sub of activeSubjects) {
          const val = stuScores[sub.id];
          if (typeof val === 'number' && Number.isFinite(val)) {
            total += val;
            count += 1;
          }
        }
        return {
          id: s.id,
          total,
          count,
          avg: count > 0 ? total / count : null,
        };
      })
      .filter((r) => r.count > 0);

    const targetStats = rankedRows.find((r) => r.id === student.id);
    const rank =
      targetStats && targetStats.avg !== null
        ? 1 + rankedRows.filter((other) => other.total > targetStats.total).length
        : null;

    const studentScoresMap = examMarks[String(student.id)] || {};
    const subjects = activeSubjects.map((sub) => {
      const score = studentScoresMap[sub.id];
      const validScore = typeof score === 'number' && Number.isFinite(score) ? score : null;
      let position: number | null = null;
      if (validScore !== null) {
        let higher = 0;
        for (const other of classStudents) {
          const otherVal = (examMarks[String(other.id)] || {})[sub.id];
          if (typeof otherVal === 'number' && Number.isFinite(otherVal) && otherVal > validScore) {
            higher += 1;
          }
        }
        position = 1 + higher;
      }
      return {
        id: sub.id,
        name: sub.name,
        shortName: sub.shortName || sub.name.slice(0, 4).toUpperCase(),
        score: validScore,
        grade: validScore !== null ? serverGetGrade(validScore, thresholds, gradeSystem) : '',
        position,
      };
    });

    const total = Math.round((targetStats?.total ?? 0) * 10) / 10;
    const average = targetStats?.avg ?? null;
    const grade = average !== null ? serverGetGrade(average, thresholds, gradeSystem) : '';
    const lifecycleRec = state.examStatuses?.[examKey];
    const examStatus =
      lifecycleRec?.status === 'Published' || lifecycleRec?.status === 'Locked'
        ? lifecycleRec.status
        : 'Draft';
    const remarksObj = (state.remarks?.[examKey]?.[String(student.id)] || {}) as Record<
      string,
      string
    >;

    const attDays = (remarksObj.attendanceDays || '').trim();
    const attTotal = (remarksObj.attendanceTotal || '').trim();
    const attendanceText =
      attDays && attTotal
        ? `${attDays}/${attTotal}`
        : attDays || (remarksObj.att || '').trim();

    // Compute simple chronological trend vs previous exam for this class
    let trend: {
      prevLabel: string;
      prevAverage: number;
      deltaAverage: number;
    } | null = null;
    if (average !== null) {
      const monthOrder: Record<string, number> = {
        januari: 1, january: 1, jan: 1,
        februari: 2, february: 2, feb: 2,
        machi: 3, march: 3, mar: 3,
        aprili: 4, april: 4, apr: 4,
        mei: 5, may: 5,
        juni: 6, june: 6, jun: 6,
        julai: 7, july: 7, jul: 7,
        agosti: 8, august: 8, aug: 8,
        septemba: 9, september: 9, sep: 9,
        oktoba: 10, october: 10, oct: 10,
        novemba: 11, november: 11, nov: 11,
        desemba: 12, december: 12, dec: 12,
      };
      const typeOrder: Record<string, number> = { wiki: 1, mwezi: 2, nusu: 3, m1: 4, mock: 5, m2: 6 };
      const sortScore = (ek: string) => {
        const p = ek.split('|');
        const yr = Number(p[0]) || 0;
        const tp = typeOrder[p[1] || ''] ?? 9;
        const per = (p[2] || '').toLowerCase();
        let mo = 0;
        for (const [tok, val] of Object.entries(monthOrder)) {
          if (per.includes(tok)) {
            mo = val * 10;
            break;
          }
        }
        if (!mo) {
          const m = per.match(/(\d+)/);
          if (m) mo = Number(m[1]);
        }
        return yr * 10000 + tp * 1000 + mo;
      };
      const classKeys = Object.keys(state.marks || {})
        .filter((ek) => {
          const p = ek.split('|');
          if (p.length < 4 || p[3] !== className) return false;
          const sm = state.marks?.[ek]?.[String(student.id)] || {};
          return Object.values(sm).some((v) => typeof v === 'number' && Number.isFinite(v));
        })
        .sort((a, b) => sortScore(a) - sortScore(b));
      const currIdx = classKeys.indexOf(examKey);
      const prevKey = currIdx > 0 ? classKeys[currIdx - 1] : null;
      if (prevKey) {
        const prevScores = state.marks?.[prevKey]?.[String(student.id)] || {};
        let pSum = 0;
        let pCount = 0;
        for (const sub of activeSubjects) {
          const val = prevScores[sub.id];
          if (typeof val === 'number' && Number.isFinite(val)) {
            pSum += val;
            pCount += 1;
          }
        }
        if (pCount > 0) {
          const prevAvg = pSum / pCount;
          const pp = prevKey.split('|');
          trend = {
            prevLabel: `${pp[2] || pp[1] || ''} ${pp[0] || ''}`.trim(),
            prevAverage: Number(prevAvg.toFixed(1)),
            deltaAverage: Number((average - prevAvg).toFixed(1)),
          };
        }
      }
    }

    const fingerprint = crypto
      .createHmac('sha256', REPORT_VERIFY_KEY)
      .update(`${school.id}|${student.id}|${examKey}|${total}|${average?.toFixed(2) ?? ''}|${grade}`)
      .digest('hex')
      .slice(0, 12)
      .toUpperCase();

    const sAny = state.set as unknown as Record<string, unknown>;
    const schoolLogoVal =
      (typeof sAny.schoolLogo === 'string' && sAny.schoolLogo) ||
      (typeof sAny.nembo === 'string' && sAny.nembo) ||
      (typeof sAny.logo === 'string' && sAny.logo) ||
      '';
    const teacherNamesMap = (state.set.teacherNames || {}) as Record<string, string>;
    const teacherSignsMap = (state.set.teacherSignatures || {}) as Record<string, string>;

    return {
      verifyCode: createReportVerifyCode(school.id, student.id, examKey),
      fingerprint,
      examStatus,
      school: {
        id: school.id,
        name: state.set.shule || school.name,
        council: state.set.hal || school.council,
        councilType: state.set.councilType || '',
        region: state.set.mkoa || school.region,
        ward: state.set.kata || school.ward || '',
        regNo: state.set.regNo || school.regNo || '',
        headTeacherName: state.set.mkuu || '',
        logo: schoolLogoVal,
        headSignature: typeof state.set.headSignature === 'string' ? state.set.headSignature : '',
        schoolStamp: typeof state.set.schoolStamp === 'string' ? state.set.schoolStamp : '',
        reportDate: state.set.tareheYaRipoti || '',
        closingDate: state.set.tareheKufunga || '',
        reopeningDate: state.set.tareheKufungua || '',
        reopeningNote: state.set.reopeningNote,
        classTeacherName: teacherNamesMap[className] || '',
        classTeacherSignature: teacherSignsMap[className] || '',
        teacherCommentTemplates: state.set.teacherCommentTemplates || {},
        headCommentTemplates: state.set.headCommentTemplates || {},
        thresholds,
        dM: Array.isArray(state.set.dM) ? state.set.dM : [],
      },
      student: {
        id: student.id,
        name: student.n,
        gender: student.x,
        className: student.c,
        regNo:
          serverResolveClassRegNos(classStudents, state.set.regNo || school.regNo).get(student.id) ||
          student.regNo ||
          '',
      },
      exam: {
        key: examKey,
        year,
        type: examType,
        period,
        maxMark,
        gradeSystem,
      },
      summary: {
        total,
        average: average !== null ? Number(average.toFixed(1)) : null,
        grade,
        rank,
        totalStudents: rankedRows.length,
        subjectsEntered: targetStats?.count ?? 0,
      },
      trend,
      subjects,
      remarks: {
        classTeacher: remarksObj.teacher || remarksObj.ct || remarksObj.classTeacher || '',
        headTeacher: remarksObj.head || remarksObj.ht || remarksObj.headTeacher || '',
        attendance: attendanceText,
        attendanceDays: attDays,
        attendanceTotal: attTotal,
        conduct: remarksObj.conduct || remarksObj.con || '',
        conductRaw: remarksObj.conduct || remarksObj.con || '',
        generalProgress: remarksObj.generalProgress || remarksObj.gen || '',
      },
      verifiedAt: new Date().toISOString(),
    };
  }

  // Authenticated batch QR verify code generator for ReportsPage / SMS modal
  app.post('/api/schools/:schoolId/reports/verify-codes', requireAuth, (req: AuthenticatedRequest, res) => {
    const { schoolId } = req.params;
    const authUser = req.authUser!;
    if (!isValidSchoolId(schoolId)) {
      res.status(400).json({ error: 'Kitambulisho cha shule si sahihi.' });
      return;
    }
    if (authUser.role !== 'super_admin' && authUser.schoolId !== schoolId) {
      res.status(403).json({ error: 'Huna ruhusa ya kutengeneza misimbo ya shule nyingine.' });
      return;
    }
    const examKey = typeof req.body?.examKey === 'string' ? req.body.examKey.trim() : '';
    const studentIds = Array.isArray(req.body?.studentIds)
      ? req.body.studentIds.filter((id: unknown): id is number => typeof id === 'number' && Number.isInteger(id)).slice(0, 500)
      : [];
    if (!examKey || !examKey.includes('|') || examKey.length > 120) {
      res.status(400).json({ error: 'Taarifa za mtihani si sahihi.' });
      return;
    }
    const codes: Record<number, string> = {};
    for (const sid of studentIds) {
      codes[sid] = createReportVerifyCode(schoolId, sid, examKey, true);
    }
    flushReportLinks();
    res.json({ codes });
  });

  // Public minimal list of active schools for Parent Results Portal selector (NO PII)
  app.get('/api/public/schools', (req, res) => {
    if (!checkPublicRateLimit(req.ip || '', 'pub-schools', 60)) {
      res.status(429).json({ error: 'Maombi mengi mno. Tafadhali subiri kidogo.' });
      return;
    }
    const schools = readSchoolsIndex()
      .filter((s) => s.active !== false)
      .map((s) => ({
        id: s.id,
        name: s.name,
        region: s.region || '',
        council: s.council || '',
        ward: s.ward || '',
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({ schools });
  });

  // Public QR code report verification endpoint (HMAC-verified, zero PII leak)
  app.get('/api/public/verify-report', (req, res) => {
    if (!checkPublicRateLimit(req.ip || '', 'verify-rep', 60)) {
      res.status(429).json({ error: 'Maombi mengi mno. Tafadhali subiri dakika moja.' });
      return;
    }
    const rawCode = typeof req.query.code === 'string' ? req.query.code.trim() : '';
    const verified = parseAndVerifyReportCode(rawCode);
    if (!verified) {
      res.status(400).json({
        valid: false,
        error: 'Msimbo wa QR si sahihi au ripoti hii haiwezi kuthibitishwa. Huenda imebadilishwa au si halali.',
      });
      return;
    }
    const school = readSchoolsIndex().find((s) => s.id === verified.schoolId && s.active !== false);
    if (!school) {
      res.status(404).json({ valid: false, error: 'Shule ya ripoti hii haikupatikana.' });
      return;
    }
    const state = readSchoolState(school.id);
    if (!state) {
      res.status(404).json({ valid: false, error: 'Data za matokeo hazikupatikana.' });
      return;
    }
    const report = buildPublicStudentReportPayload(school, state, verified.studentId, verified.examKey);
    if (!report) {
      res.status(404).json({ valid: false, error: 'Mwanafunzi au mtihani wa ripoti hii haukupatikana.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({ valid: true, report });
  });

  // Public standalone printable HTML report page (opened directly via ultra-short /api/r/:code or /api/public/report.html?code=...)
  const handlePublicReportHtml = async (req: Request, res: Response, rawCode: string) => {
    const cspNonce = crypto.randomBytes(16).toString('base64');
    const setHtmlSecurityHeaders = () => {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader(
        'Content-Security-Policy',
        `default-src 'none'; style-src 'unsafe-inline'; img-src data:; script-src 'nonce-${cspNonce}'; base-uri 'none'; form-action 'none';`
      );
    };
    const escapeHtml = (value: unknown): string =>
      String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const safeImageDataUrl = (value: unknown): string => {
      if (typeof value !== 'string') return '';
      const trimmed = value.trim();
      return /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)
        ? trimmed.replace(/\s+/g, '')
        : '';
    };
    const renderErrorPage = (statusCode: number, title: string, message: string) => {
      setHtmlSecurityHeaders();
      res.status(statusCode).send(`<!DOCTYPE html>
<html lang="sw">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: #f1f5f9;
      color: #0f172a;
    }
    .card {
      width: 100%;
      max-width: 480px;
      background: #ffffff;
      border: 1px solid #fecdd3;
      border-radius: 16px;
      padding: 28px 24px;
      text-align: center;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.08);
    }
    .icon {
      width: 52px;
      height: 52px;
      margin: 0 auto 14px;
      border-radius: 999px;
      background: #ffe4e6;
      color: #be123c;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 26px;
      font-weight: 800;
    }
    h1 { margin: 0 0 8px; font-size: 18px; color: #9f1239; }
    p { margin: 0 0 20px; font-size: 14px; line-height: 1.5; color: #475569; }
    a {
      display: inline-block;
      background: #2563eb;
      color: #ffffff;
      text-decoration: none;
      font-weight: 700;
      font-size: 14px;
      padding: 10px 18px;
      border-radius: 10px;
    }
    a:hover { background: #1d4ed8; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">!</div>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(message)}</p>
    <a href="/?parent=1">Fungua Ukurasa wa Mzazi</a>
  </div>
</body>
</html>`);
    };

    if (!checkPublicRateLimit(req.ip || '', 'verify-rep-html', 60)) {
      renderErrorPage(
        429,
        'Maombi Mengi Mno',
        'Tafadhali subiri dakika moja kisha jaribu kufungua kiungo hiki tena.'
      );
      return;
    }

    const verified = parseAndVerifyReportCode(rawCode);
    if (!verified) {
      renderErrorPage(
        400,
        'Uthibitisho Umeshindikana',
        'Msimbo wa QR si sahihi au ripoti hii haiwezi kuthibitishwa. Huenda kiungo hakijakamilika au ripoti imebadilishwa.'
      );
      return;
    }

    const school = readSchoolsIndex().find((s) => s.id === verified.schoolId && s.active !== false);
    if (!school) {
      renderErrorPage(404, 'Shule Haikupatikana', 'Shule ya ripoti hii haikupatikana kwenye mfumo.');
      return;
    }
    const state = readSchoolState(school.id);
    if (!state) {
      renderErrorPage(404, 'Data Hazikupatikana', 'Data za matokeo ya shule hii hazikupatikana.');
      return;
    }
    const report = buildPublicStudentReportPayload(school, state, verified.studentId, verified.examKey);
    if (!report) {
      renderErrorPage(
        404,
        'Ripoti Haikupatikana',
        'Mwanafunzi au mtihani wa ripoti hii haukupatikana kwenye mfumo.'
      );
      return;
    }

    const reqLang: 'sw' | 'en' = req.query.lang === 'en' ? 'en' : 'sw';
    const isEn = reqLang === 'en';

    const examTypeLabelsSw: Record<string, string> = {
      wiki: 'Mtihani wa Wiki',
      mwezi: 'Mtihani wa Mwezi',
      m1: 'Mtihani wa Muhula wa Kwanza',
      m2: 'Mtihani wa Muhula wa Pili',
      nusu: 'Mtihani wa Nusu Muhula',
      mock: 'Mtihani wa Kujipima (Mock)',
    };
    const examTypeLabelsEn: Record<string, string> = {
      wiki: 'Weekly Test',
      mwezi: 'Monthly Test',
      m1: 'First Term Exam',
      m2: 'Second Term Exam',
      nusu: 'Mid-Term Exam',
      mock: 'Mock Exam',
    };
    const examTypeLabels = isEn ? examTypeLabelsEn : examTypeLabelsSw;
    const gradeCommentsSw: Record<string, string> = {
      A: 'Bora',
      B: 'Vizuri Sana',
      C: 'Vizuri',
      D: 'Inaridhisha',
      E: 'Hairidhishi',
      F: 'Dhaifu Sana',
    };
    const defaultCommentTemplatesSw: Record<string, string> = {
      A: 'HONGERA SANA ONGEZA BIDII',
      B: 'VIZURI SANA ONGEZA JUHUDI ZA KUSOMA',
      C: 'UMEJITAHIDI JITAHIDI KUJISOMEA',
      D: 'UMEFAULU WASTANI JITAHIDI ZAIDI',
      E: 'NAFASI YAKO SIO NZURI SOMA ZAIDI',
      F: 'NAFASI YAKO SIO NZURI SOMA ZAIDI',
    };
    const defaultGeneralProgressSw: Record<string, string> = {
      A: 'NI MAZURI SANA, ENDELEA NA JUHUDI HIZO HIZO.',
      B: 'NI MAZURI, ONGEZA JUHUDI UFIKIE DARAJA A.',
      C: 'NI YA WASTANI MZURI, ENDELEA KUJISOMEA ZAIDI.',
      D: 'YANARIDHISHA, ONGEZA BIDII NA MAZOEZI.',
      E: 'NI DHAIFU, ONGEZA JUHUDI NA UFUATILIAJI.',
      F: 'NI DHAIFU SANA, UFUATILIAJI WA HARAKA UNAHITAJIKA.',
    };
    const gradeCommentsEn: Record<string, string> = {
      A: 'Excellent',
      B: 'Very Good',
      C: 'Good',
      D: 'Satisfactory',
      E: 'Unsatisfactory',
      F: 'Very Poor',
    };
    const gradeCommentsMap = isEn ? gradeCommentsEn : gradeCommentsSw;
    const defaultCommentTemplatesEn: Record<string, string> = {
      A: 'EXCELLENT WORK, KEEP IT UP',
      B: 'VERY GOOD, PUT IN MORE EFFORT',
      C: 'GOOD EFFORT, KEEP STUDYING HARD',
      D: 'AVERAGE PASS, TRY HARDER',
      E: 'NEEDS IMPROVEMENT, STUDY MORE',
      F: 'NEEDS IMPROVEMENT, STUDY MORE',
    };
    const defaultGeneralProgressEn: Record<string, string> = {
      A: 'EXCELLENT PROGRESS, KEEP UP THE GREAT EFFORT.',
      B: 'GOOD PROGRESS, WORK HARDER TO REACH GRADE A.',
      C: 'SATISFACTORY PROGRESS, KEEP REVISING REGULARLY.',
      D: 'FAIR PROGRESS, PUT IN MORE EFFORT AND PRACTICE.',
      E: 'WEAK PROGRESS, INCREASE EFFORT AND CLOSE FOLLOW-UP.',
      F: 'VERY WEAK PROGRESS, IMMEDIATE SUPPORT IS NEEDED.',
    };
    const subjectToEnMap: Record<string, string> = {
      KISWAHILI: 'KISWAHILI',
      ENGLISH: 'ENGLISH',
      HISABATI: 'MATHEMATICS',
      'SAYANSI NA TEKNOLOJIA': 'SCIENCE AND TECHNOLOGY',
      SAYANSI: 'SCIENCE',
      'MAARIFA YA JAMII': 'SOCIAL STUDIES',
      'URAIA NA MAADILI': 'CIVIC AND MORAL EDUCATION',
      'STADI ZA KAZI': 'VOCATIONAL SKILLS',
      'HISTORIA YA TANZANIA NA MAADILI': 'HISTORY OF TANZANIA AND ETHICS',
      'JIOGRAFIA NA MAZINGIRA': 'GEOGRAPHY AND ENVIRONMENT',
      'SANAA NA MICHEZO': 'ARTS AND SPORTS',
      'AFYA NA MAZINGIRA': 'HEALTH AND ENVIRONMENT',
      KUSOMA: 'READING',
      KUANDIKA: 'WRITING',
      KUHESABU: 'ARITHMETIC',
      'KUMUDU STADI ZA KISANII, UBUNIFU NA MICHEZO': 'ARTISTIC, CREATIVE AND SPORTS SKILLS',
      'KUTHAMINI UTAMADUNI WA JAMII YAKE, ELIMU YA IMANI NA TUNU ZA TAIFA': 'CULTURE, FAITH AND NATIONAL VALUES',
      'KUMUDU STADI ZA AWALI ZA LUGHA YA MAWASILIANO': 'EARLY COMMUNICATION AND LANGUAGE SKILLS',
      KUHUSIANA: 'RELATING WITH OTHERS',
      'KUTUNZA AFYA NA MAZINGIRA': 'CARING FOR HEALTH AND ENVIRONMENT',
      DINI: 'RELIGIOUS EDUCATION',
      'ELIMU YA DINI': 'RELIGIOUS EDUCATION',
      'DINI YA KIISLAMU': 'ISLAMIC KNOWLEDGE',
      'ELIMU YA DINI YA KIISLAMU': 'ISLAMIC KNOWLEDGE',
      'DINI YA KIKRISTO': 'CHRISTIAN RELIGIOUS EDUCATION',
      'ELIMU YA DINI YA KIKRISTO': 'CHRISTIAN RELIGIOUS EDUCATION',
      TEHAMA: 'ICT',
      'HAIBA NA MICHEZO': 'PERSONALITY AND SPORTS',
      HISTORIA: 'HISTORY',
      JIOGRAFIA: 'GEOGRAPHY',
      URAIA: 'CIVICS',
      'LUGHA YA KIINGEREZA': 'ENGLISH',
      KIINGEREZA: 'ENGLISH',
    };
    const subjectToSwMap: Record<string, string> = {
      MATHEMATICS: 'HISABATI',
      MATHS: 'HISABATI',
      MATH: 'HISABATI',
      'SCIENCE AND TECHNOLOGY': 'SAYANSI NA TEKNOLOJIA',
      SCIENCE: 'SAYANSI',
      'SOCIAL STUDIES': 'MAARIFA YA JAMII',
      'CIVIC AND MORAL EDUCATION': 'URAIA NA MAADILI',
      'VOCATIONAL SKILLS': 'STADI ZA KAZI',
      'HISTORY OF TANZANIA AND ETHICS': 'HISTORIA YA TANZANIA NA MAADILI',
      'GEOGRAPHY AND ENVIRONMENT': 'JIOGRAFIA NA MAZINGIRA',
      'ARTS AND SPORTS': 'SANAA NA MICHEZO',
      'HEALTH AND ENVIRONMENT': 'AFYA NA MAZINGIRA',
      READING: 'KUSOMA',
      WRITING: 'KUANDIKA',
      ARITHMETIC: 'KUHESABU',
      'ARTISTIC, CREATIVE AND SPORTS SKILLS': 'KUMUDU STADI ZA KISANII, UBUNIFU NA MICHEZO',
      'CULTURE, FAITH AND NATIONAL VALUES': 'KUTHAMINI UTAMADUNI WA JAMII YAKE, ELIMU YA IMANI NA TUNU ZA TAIFA',
      'EARLY COMMUNICATION AND LANGUAGE SKILLS': 'KUMUDU STADI ZA AWALI ZA LUGHA YA MAWASILIANO',
      'RELATING WITH OTHERS': 'KUHUSIANA',
      'CARING FOR HEALTH AND ENVIRONMENT': 'KUTUNZA AFYA NA MAZINGIRA',
      'RELIGIOUS EDUCATION': 'ELIMU YA DINI',
      'ISLAMIC KNOWLEDGE': 'DINI YA KIISLAMU',
      'CHRISTIAN RELIGIOUS EDUCATION': 'DINI YA KIKRISTO',
      HISTORY: 'HISTORIA',
      GEOGRAPHY: 'JIOGRAFIA',
      CIVICS: 'URAIA',
    };
    const translateSubjectServer = (name: string): string => {
      const clean = String(name || '').trim().replace(/\s+/g, ' ');
      if (!clean) return '';
      const key = clean.toUpperCase();
      if (isEn) return subjectToEnMap[key] || key;
      return subjectToSwMap[key] || key;
    };
    const translateConductServer = (val: string): string => {
      const clean = String(val || '').trim();
      if (!clean || !isEn) return clean;
      const upper = clean.toUpperCase();
      const map: Record<string, string> = {
        BORA: 'EXCELLENT',
        'NZURI SANA': 'VERY GOOD',
        'VIZURI SANA': 'VERY GOOD',
        NZURI: 'GOOD',
        VIZURI: 'GOOD',
        'YA WASTANI': 'AVERAGE',
        WASTANI: 'AVERAGE',
        INARIDHISHA: 'SATISFACTORY',
        'HAFIFU': 'POOR',
        DHAIFU: 'POOR',
        MBAYA: 'POOR',
        HAIRIDHISHI: 'UNSATISFACTORY',
      };
      return map[upper] || clean;
    };
    const formatCouncilHeaderSw = (hal: string, mkoa: string, councilType?: string): string => {
      const halClean = String(hal || '').trim().replace(/\s+/g, ' ').toUpperCase();
      const mkoaClean = String(mkoa || '').trim().replace(/\s+/g, ' ').toUpperCase();
      const resolvedType =
        councilType === 'MANISPAA' || councilType === 'WILAYA'
          ? councilType
          : /\b(MANISPAA|MUNICIPAL)\b/.test(halClean)
            ? 'MANISPAA'
            : /\b(JIJI|CITY)\b/.test(halClean)
              ? 'JIJI'
              : /\b(MJI|TOWN)\b/.test(halClean)
                ? 'MJI'
                : 'WILAYA';
      if (isEn) {
        if (halClean) {
          const bareEn = halClean
            .replace(/^HALMASHAURI\s+YA\s+(?:WILAYA|MANISPAA|MJI|JIJI)\s+(?:YA\s+)?/i, '')
            .replace(/^(?:WILAYA|MANISPAA|MJI|JIJI)\s+(?:YA\s+)?/i, '')
            .replace(/^HALMASHAURI\s+YA\s+/i, '')
            .replace(/\s+(?:DISTRICT|MUNICIPAL|TOWN|CITY)\s+COUNCIL$/i, '')
            .trim();
          const suffix =
            resolvedType === 'MANISPAA'
              ? 'MUNICIPAL COUNCIL'
              : resolvedType === 'JIJI'
                ? 'CITY COUNCIL'
                : resolvedType === 'MJI'
                  ? 'TOWN COUNCIL'
                  : 'DISTRICT COUNCIL';
          return bareEn ? `${bareEn} ${suffix}` : suffix;
        }
        if (mkoaClean) {
          const bareRegion = mkoaClean.replace(/^MKOA\s+(?:WA\s+)?/i, '').replace(/\s+REGION$/i, '').trim();
          return bareRegion ? `${bareRegion} REGION` : 'REGION';
        }
        return '[SET REGION / COUNCIL IN SETTINGS]';
      }
      const typeLabel =
        resolvedType === 'MANISPAA'
          ? 'HALMASHAURI YA MANISPAA YA'
          : resolvedType === 'JIJI'
            ? 'HALMASHAURI YA JIJI LA'
            : resolvedType === 'MJI'
              ? 'HALMASHAURI YA MJI WA'
              : 'HALMASHAURI YA WILAYA YA';
      if (halClean) {
        if (
          !councilType &&
          /^(CITY\s+COUNCIL|TOWN\s+COUNCIL|DISTRICT\s+COUNCIL|MUNICIPAL\s+COUNCIL|HALMASHAURI\s+YA\s+(?:MJI|JIJI))\b/i.test(
            halClean
          )
        ) {
          return halClean;
        }
        const bare = halClean
          .replace(/^HALMASHAURI\s+YA\s+(?:WILAYA|MANISPAA|MJI|JIJI)\s+(?:YA\s+)?/i, '')
          .replace(/^(?:WILAYA|MANISPAA|MJI|JIJI)\s+(?:YA\s+)?/i, '')
          .replace(/^HALMASHAURI\s+YA\s+/i, '')
          .trim();
        if (!bare) {
          return resolvedType === 'MANISPAA'
            ? 'HALMASHAURI YA MANISPAA'
            : resolvedType === 'JIJI'
              ? 'HALMASHAURI YA JIJI'
              : resolvedType === 'MJI'
                ? 'HALMASHAURI YA MJI'
                : 'HALMASHAURI YA WILAYA';
        }
        return `${typeLabel} ${bare}`;
      }
      if (mkoaClean) {
        return /^MKOA\b/i.test(mkoaClean) ? mkoaClean : `${typeLabel} ${mkoaClean}`;
      }
      return '[WEKA MKOA / HALMASHAURI KWENYE MIPANGILIO]';
    };
    const formatSchoolNameHeaderSw = (shule: string): string => {
      const clean = String(shule || '').trim().replace(/\s+/g, ' ').toUpperCase();
      if (!clean) return isEn ? '[SET SCHOOL NAME]' : '[WEKA JINA LA SHULE]';
      if (isEn) {
        const primaryMatch = clean.match(/^SHULE\s+YA\s+MSINGI\s+(.+)$/i);
        if (primaryMatch) return `${primaryMatch[1].trim()} PRIMARY SCHOOL`;
        const secMatch = clean.match(/^SHULE\s+YA\s+SEKONDARI\s+(.+)$/i);
        if (secMatch) return `${secMatch[1].trim()} SECONDARY SCHOOL`;
        const preMatch = clean.match(/^SHULE\s+YA\s+AWALI\s+(.+)$/i);
        if (preMatch) return `${preMatch[1].trim()} PRE-PRIMARY SCHOOL`;
        if (/PRIMARY\s+SCHOOL|SECONDARY\s+SCHOOL|PRE-?PRIMARY\s+SCHOOL|ACADEMY$/i.test(clean)) return clean;
        return `${clean} PRIMARY SCHOOL`;
      }
      if (/^(SHULE\s+YA\s+|PRIMARY\s+SCHOOL|SECONDARY\s+SCHOOL|SCHOOL\b)/i.test(clean)) return clean;
      if (/\b(PRIMARY\s+SCHOOL|SECONDARY\s+SCHOOL|ACADEMY)$/i.test(clean)) return clean;
      return `SHULE YA MSINGI ${clean}`;
    };
    const formatResultsHeadingSw = (
      examType: string,
      kipindi: string,
      classNameVal: string,
      mwaka: number
    ): string => {
      const cleanKipindi = String(kipindi || '').trim().replace(/\s+/g, ' ').toUpperCase();
      const cleanClass = String(classNameVal || '').trim().toUpperCase();
      const kipindiPart = cleanKipindi ? ` (${cleanKipindi})` : '';
      if (isEn) {
        let phraseEn = String(examTypeLabelsEn[examType] || examType || '')
          .trim()
          .replace(/\s+/g, ' ')
          .toUpperCase();
        if (examType === 'm1') phraseEn = 'FIRST TERM';
        else if (examType === 'm2') phraseEn = 'SECOND TERM';
        else if (examType === 'wiki') phraseEn = 'WEEKLY TEST';
        else if (examType === 'mwezi') phraseEn = 'MONTHLY TEST';
        else if (examType === 'nusu') phraseEn = 'MID-TERM';
        else if (examType === 'mock') phraseEn = 'MOCK EXAM';
        const classEn = cleanClass === 'AWALI' ? 'PRE-PRIMARY' : `CLASS ${cleanClass}`;
        return `${phraseEn}${kipindiPart} RESULTS FOR ${classEn} YEAR ${mwaka}`;
      }
      let phrase = String(examTypeLabels[examType] || examType || '')
        .trim()
        .replace(/\s+/g, ' ')
        .toUpperCase();
      if (examType === 'm1') phrase = 'MUHULA WA KWANZA';
      else if (examType === 'm2') phrase = 'MUHULA WA PILI';
      else if (examType === 'wiki') phrase = 'MTIHANI WA WIKI';
      else if (examType === 'mwezi') phrase = 'MTIHANI WA MWEZI';
      else if (examType === 'nusu') phrase = 'NUSU MUHULA';
      else if (examType === 'mock') phrase = 'MTIHANI WA KUJIPIMA (MOCK)';
      else {
        phrase = phrase
          .replace(/^MTIHANI WA MUHULA WA /, 'MUHULA WA ')
          .replace(/^MTIHANI WA NUSU MUHULA/, 'NUSU MUHULA');
      }
      return `MATOKEO YA ${phrase}${kipindiPart} KWA DARASA LA ${cleanClass} MWAKA ${mwaka}`;
    };
    const getAutoComment = (grade: string, templates?: Record<string, string>): string => {
      if (!grade) return '';
      if (isEn) {
        const custom = templates?.[grade];
        const swDefault = defaultCommentTemplatesSw[grade] || '';
        if (typeof custom === 'string' && custom.trim() && custom.trim().toUpperCase() !== swDefault.toUpperCase()) {
          return custom.trim();
        }
        return defaultCommentTemplatesEn[grade] || '';
      }
      const custom = templates?.[grade];
      if (typeof custom === 'string' && custom.trim()) return custom.trim();
      return defaultCommentTemplatesSw[grade] || '';
    };
    const getAutoGeneralProgress = (grade: string): string => {
      if (!grade) return '';
      const weakSubjects = report.subjects
        .filter(
          (sub) =>
            sub.score !== null &&
            (sub.grade === 'D' || sub.grade === 'E' || sub.grade === 'F')
        )
        .sort((a, b) => (a.score ?? 0) - (b.score ?? 0));
      if (weakSubjects.length > 0 && grade !== 'E' && grade !== 'F') {
        const first = translateSubjectServer(String(weakSubjects[0].name || ''));
        const prefix = isEn
          ? grade === 'A' || grade === 'B'
            ? 'GOOD PROGRESS, PUT MORE EFFORT IN '
            : grade === 'C'
              ? 'AVERAGE PROGRESS, WORK HARDER IN '
              : 'FAIR PROGRESS, PRACTICE MORE IN '
          : grade === 'A' || grade === 'B'
            ? 'NI MAZURI, ONGEZA JUHUDI KWENYE '
            : grade === 'C'
              ? 'NI YA WASTANI, ONGEZA BIDII KWENYE '
              : 'YANARIDHISHA, FANYA MAZOEZI KWENYE ';
        const candidate = `${prefix}${first}.`;
        if (candidate.length <= 68) return candidate;
        const maxNameLen = Math.max(8, 67 - prefix.length);
        return `${prefix}${first.slice(0, maxNameLen).trim()}.`;
      }
      return (isEn ? defaultGeneralProgressEn : defaultGeneralProgressSw)[grade] || '';
    };
    const formatAttendanceSw = (days?: string, tot?: string): string => {
      const d = String(days || '').trim();
      const t = String(tot || '').trim();
      if (!d && !t) return '';
      if (isEn) {
        if (d && t) return `${d}/${t} days`;
        if (d) return `${d} days`;
        return `—/${t} days`;
      }
      if (d && t) return `${d}/${t} siku`;
      if (d) return `Siku ${d}`;
      return `—/${t} siku`;
    };
    const formatTodayDDMMYYYY = (): string => {
      const now = new Date();
      const dd = String(now.getDate()).padStart(2, '0');
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      return `${dd}/${mm}/${now.getFullYear()}`;
    };

    const statusLabel =
      report.examStatus === 'Published'
        ? isEn ? 'Officially Published' : 'Imetangazwa Rasmi'
        : report.examStatus === 'Locked'
          ? isEn ? 'Locked' : 'Imefungwa'
          : isEn ? 'Draft (Not Published)' : 'Rasimu (Haijatangazwa)';

    const schoolLogo = safeImageDataUrl(report.school.logo || state.set.systemLogo);
    const headSignature = safeImageDataUrl(report.school.headSignature);
    const schoolStamp = safeImageDataUrl(report.school.schoolStamp);
    const classTeacherName = String(report.school.classTeacherName || '').trim();
    const classTeacherSig = safeImageDataUrl(report.school.classTeacherSignature);
    const closingDate = String(report.school.closingDate || '').trim();
    const openingDate = String(report.school.reopeningDate || '').trim();
    const reportDate = String(report.school.reportDate || '').trim();
    const defaultReopenSw = 'Shule ikifungua mwanao aje na sare za shule (soksi, unifomu na viatu).';
    const defaultReopenEn = 'When school reopens, your child should wear full school uniform (socks, uniform, and shoes).';
    const rawReopenNote = String(report.school.reopeningNote || '').trim();
    const reopeningNoteText = isEn
      ? rawReopenNote && rawReopenNote !== defaultReopenSw
        ? rawReopenNote
        : defaultReopenEn
      : rawReopenNote || defaultReopenSw;

    const examTypeLabel = examTypeLabels[report.exam.type] || report.exam.type;
    const termDisplay = report.exam.period
      ? `${examTypeLabel} (${report.exam.period})`
      : examTypeLabel;
    const regionHeaderText = formatCouncilHeaderSw(
      report.school.council,
      report.school.region,
      report.school.councilType
    );
    const schoolNameHeader = formatSchoolNameHeaderSw(report.school.name);
    const resultsHeading = formatResultsHeadingSw(
      report.exam.type,
      report.exam.period,
      report.student.className,
      report.exam.year
    );
    const admissionNo = report.student.regNo || `PS-${String(report.student.id).padStart(3, '0')}`;
    const isDenseSubjects = report.subjects.length >= 9;
    const passGrades =
      report.exam.type === 'mwezi' &&
      Array.isArray(report.school.dM) &&
      report.school.dM.includes(report.student.className)
        ? ['A', 'B', 'C', 'D']
        : ['A', 'B', 'C'];
    const passed = report.summary.grade ? passGrades.includes(report.summary.grade) : false;

    const teacherCommentText = getAutoComment(
      report.summary.grade,
      report.school.teacherCommentTemplates as Record<string, string> | undefined
    );
    const headCommentText = report.summary.grade
      ? getAutoComment(
          report.summary.grade,
          report.school.headCommentTemplates as Record<string, string> | undefined
        )
      : passed
        ? isEn
          ? 'Congratulations on good results. Keep working hard.'
          : 'Hongera kwa matokeo mazuri. Endelea kujitahidi zaidi.'
        : isEn
          ? 'Put more effort into your studies and practice regularly.'
          : 'Ongeza juhudi katika masomo yako na fanya mazoezi ya kutosha.';
    const generalProgressText = getAutoGeneralProgress(report.summary.grade);
    const overallPerfText = report.summary.grade
      ? `${gradeCommentsMap[report.summary.grade] || report.summary.grade} (${report.summary.grade} · ${
          report.summary.average !== null ? report.summary.average.toFixed(1) : '—'
        })`
      : '—';
    const attTxt = formatAttendanceSw(
      report.remarks.attendanceDays,
      report.remarks.attendanceTotal
    );
    const conTxt = translateConductServer(
      String(report.remarks.conductRaw || report.remarks.conduct || '').trim()
    );
    const todayDateText = formatTodayDDMMYYYY();

    const rawProto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
    const proto = rawProto === 'http' ? 'http' : 'https';
    const rawHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
    const safeHost = /^[A-Za-z0-9.:-]+$/.test(rawHost) ? rawHost : '';
    const langQuery = isEn ? '?lang=en' : '';
    const verifyHtmlUrl = safeHost
      ? `${proto}://${safeHost}/api/r/${encodeURIComponent(report.verifyCode)}${langQuery}`
      : `/api/r/${encodeURIComponent(report.verifyCode)}${langQuery}`;
    const portalUrl = `/?verify=${encodeURIComponent(report.verifyCode)}`;

    let qrDataUrl = '';
    try {
      qrDataUrl = await QRCode.toDataURL(verifyHtmlUrl, {
        width: 400,
        margin: 4,
        errorCorrectionLevel: 'L',
        color: { dark: '#000000', light: '#FFFFFF' },
      });
    } catch {
      qrDataUrl = '';
    }

    const subjectsRowsHtml =
      report.subjects.length === 0
        ? `<tr><td colspan="4" class="empty-subj">${isEn ? 'No subjects registered for this class.' : 'Hakuna masomo yaliyosajiliwa kwa darasa hili.'}</td></tr>`
        : report.subjects
            .map(
              (sub, sIdx) => `
          <tr class="${sIdx % 2 === 1 ? 'row-alt' : 'row-white'}">
            <td class="td-subj ${isDenseSubjects ? 'td-dense' : 'td-norm'}">${escapeHtml(
                translateSubjectServer(String(sub.name || ''))
              )}</td>
            <td class="td-c td-mono ${isDenseSubjects ? 'td-dense' : 'td-norm'}">${
                sub.score !== null ? escapeHtml(sub.score) : '—'
              }</td>
            <td class="td-c td-grade ${isDenseSubjects ? 'td-dense' : 'td-norm'}">${escapeHtml(
                sub.grade || '—'
              )}</td>
            <td class="td-c td-pos ${isDenseSubjects ? 'td-dense' : 'td-norm'}">${
                sub.position !== null ? escapeHtml(sub.position) : '—'
              }</td>
          </tr>`
            )
            .join('');

    const trendHtml = report.trend
      ? `<span class="trend-inline ${
          report.trend.deltaAverage > 0
            ? 'trend-up'
            : report.trend.deltaAverage < 0
              ? 'trend-down'
              : 'trend-flat'
        }">(${
          report.trend.deltaAverage > 0
            ? `↑ +${report.trend.deltaAverage.toFixed(1)}`
            : report.trend.deltaAverage < 0
              ? `↓ ${report.trend.deltaAverage.toFixed(1)}`
              : `→ ${report.trend.deltaAverage.toFixed(1)}`
        } ${escapeHtml(`${isEn ? 'from' : 'kutoka'} ${report.trend.prevLabel}`)})</span>`
      : '';

    const attConHtml =
      attTxt || conTxt
        ? `<div class="sum-att-con">
            ${
              attTxt
                ? `<span><strong>${isEn ? 'Attendance:' : 'Mahudhurio:'}</strong> <span class="val-strong val-mono">${escapeHtml(
                    attTxt
                  )}</span></span>`
                : ''
            }
            ${
              conTxt
                ? `<span><strong>${isEn ? 'Conduct:' : 'Tabia / Nidhamu:'}</strong> <span class="val-strong val-upper">${escapeHtml(
                    conTxt
                  )}</span></span>`
                : ''
            }
          </div>`
        : '';

    setHtmlSecurityHeaders();
    res.send(`<!DOCTYPE html>
<html lang="${isEn ? 'en' : 'sw'}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${isEn ? `Report for ${escapeHtml(report.student.name)}` : `Ripoti ya ${escapeHtml(report.student.name)}`} — ${escapeHtml(schoolNameHeader)}</title>
  <style>
    *, *::before, *::after {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #e2e8f0;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }
    .page-shell {
      max-width: 720px;
      margin: 0 auto;
      padding: 12px;
    }
    .verified-shell {
      border-radius: 14px;
      border: 1px solid #a7f3d0;
      background: #ffffff;
      overflow: hidden;
      box-shadow: 0 12px 32px rgba(12, 43, 35, 0.14);
    }
    .verified-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      background: #059669;
      color: #ffffff;
      padding: 11px 16px;
    }
    .verified-left {
      display: flex;
      align-items: center;
      gap: 9px;
      min-width: 0;
    }
    .verified-icon {
      width: 22px;
      height: 22px;
      flex-shrink: 0;
    }
    .verified-title {
      margin: 0;
      font-size: 13px;
      font-weight: 800;
      letter-spacing: 0.03em;
      text-transform: uppercase;
      line-height: 1.25;
    }
    .verified-sub {
      margin: 1px 0 0;
      font-size: 11px;
      color: #d1fae5;
      line-height: 1.3;
    }
    .verified-actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 7px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      border: 0;
      border-radius: 8px;
      padding: 6px 11px;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
      text-decoration: none;
      line-height: 1.2;
      white-space: nowrap;
    }
    .btn-white {
      background: #ffffff;
      color: #065f46;
    }
    .btn-white:hover { background: #ecfdf5; }
    .btn-ghost {
      background: rgba(255, 255, 255, 0.16);
      color: #ffffff;
    }
    .btn-ghost:hover { background: rgba(255, 255, 255, 0.26); }
    .sheet-stage {
      padding: 16px;
      background: rgba(241, 245, 249, 0.85);
      display: flex;
      flex-direction: column;
      align-items: center;
      overflow-x: hidden;
    }
    .draft-warn {
      margin-top: 12px;
      padding: 8px 12px;
      border-radius: 10px;
      border: 1px solid #fcd34d;
      background: #fffbeb;
      color: #78350f;
      font-size: 12px;
      font-weight: 600;
      width: 100%;
      max-width: 148mm;
      text-align: center;
    }

    /* ===== EXACT SYSTEM A5 REPORT CARD (.report-card-a5.robema-report-sheet) ===== */
    .report-card-a5 {
      --report-font-family: "Times New Roman", Times, Georgia, serif;
      --report-font-size: 12px;
      width: 100%;
      max-width: 148mm;
      min-height: 209mm;
      margin: 0 auto;
      padding: 4.5mm 5.5mm;
      background-color: #ffffff;
      color: #0f172a;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      box-shadow: 0 12px 32px -10px rgba(12, 43, 35, 0.16);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      font-size: var(--report-font-size);
      overflow: hidden;
    }
    .report-card-a5.report-card-compact {
      padding: 3.5mm 5mm;
    }
    .report-card-a5.report-card-compact .rep-header {
      padding-top: 2px;
      padding-bottom: 2px;
      margin-bottom: 4px;
    }
    .report-card-a5.report-card-compact .rep-meta-row {
      margin-top: 3px;
    }
    .report-card-a5.report-card-compact .rep-id-card {
      margin-bottom: 4px;
      padding: 3px 6px;
    }
    .report-card-a5.report-card-compact .rep-table th,
    .report-card-a5.report-card-compact .rep-table td {
      padding-top: 1px;
      padding-bottom: 1px;
    }
    .report-card-a5.report-card-compact .rep-summary,
    .report-card-a5.report-card-compact .rep-teacher-sec,
    .report-card-a5.report-card-compact .rep-head-sec {
      margin-top: 3px;
      gap: 2px;
    }
    .report-card-a5.report-card-compact .rep-summary {
      padding: 3px 6px;
    }
    .report-card-a5.report-card-compact .rep-write-line {
      height: 10px;
    }
    .report-card-a5.report-card-compact .rep-tear-row {
      margin-bottom: 3px;
    }
    .report-card-a5.report-card-compact .rep-parent-head {
      padding: 2px 6px;
      margin-bottom: 3px;
    }
    .report-card-a5.report-card-compact .rep-parent-body {
      gap: 2px;
    }
    .report-card-a5.report-card-compact .rep-footer {
      margin-top: 3px;
    }
    .report-card-fit {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      flex: 1 1 auto;
      min-height: 100%;
      width: 100%;
    }
    .report-card-a5, .report-card-a5 * {
      font-family: "Times New Roman", Times, Georgia, serif !important;
    }
    .report-txt-title { font-size: calc(var(--report-font-size) * 1.12); line-height: 1.18; }
    .report-txt-region { font-size: calc(var(--report-font-size) * 0.85); line-height: 1.22; }
    .report-txt-base { font-size: calc(var(--report-font-size) * 0.8); line-height: 1.26; }
    .report-txt-sm { font-size: calc(var(--report-font-size) * 0.76); line-height: 1.22; }
    .report-txt-xs { font-size: calc(var(--report-font-size) * 0.7); line-height: 1.18; }

    /* 1. Institutional Header */
    .rep-header {
      border-top: 2px solid #C8972B;
      border-bottom: 1px solid #cbd5e1;
      padding-top: 4px;
      padding-bottom: 4px;
      margin-bottom: 6px;
    }
    .rep-header-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .rep-logo-box {
      width: 40px;
      height: 40px;
      border: 1px solid #e2e8f0;
      border-radius: 4px;
      background: #ffffff;
      padding: 2px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .rep-logo-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }
    .rep-logo-spacer {
      width: 40px;
      flex-shrink: 0;
    }
    .rep-header-center {
      flex: 1;
      min-width: 0;
      text-align: center;
    }
    .rep-council {
      font-weight: 700;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      color: #475569;
    }
    .rep-school-name {
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.025em;
      color: #0C2B23;
      margin-top: 2px;
    }
    .rep-badge {
      display: inline-block;
      margin-top: 4px;
      border-radius: 2px;
      background: #0C2B23;
      color: #ffffff;
      padding: 2px 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .rep-subtitle {
      margin-top: 4px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.025em;
      color: #0C2B23;
    }
    .rep-meta-row {
      margin-top: 6px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      column-gap: 10px;
      row-gap: 2px;
      color: #334155;
    }
    .rep-meta-sep { color: #94a3b8; }
    .rep-meta-strong { color: #0C2B23; font-weight: 700; }
    .rep-meta-upper { text-transform: uppercase; }
    .tabular { font-variant-numeric: tabular-nums; }

    /* 2. Student Identity Card */
    .rep-id-card {
      margin-bottom: 6px;
      border: 1px solid #cbd5e1;
      border-radius: 4px;
      background: rgba(248, 250, 252, 0.8);
      padding: 5px 8px;
    }
    .rep-id-top {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
    }
    .rep-id-name-wrap {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: baseline;
      gap: 6px;
    }
    .rep-id-label {
      font-weight: 700;
      text-transform: uppercase;
      color: #475569;
      flex-shrink: 0;
    }
    .rep-id-name {
      flex: 1;
      min-width: 0;
      font-weight: 800;
      text-transform: uppercase;
      color: #0C2B23;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .rep-id-reg-wrap {
      flex-shrink: 0;
      display: flex;
      align-items: baseline;
      gap: 4px;
    }
    .rep-id-val {
      font-weight: 700;
      color: #0C2B23;
    }
    .rep-id-bottom {
      margin-top: 4px;
      padding-top: 4px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
    }
    .rep-id-exam {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* 3. Dynamic Subjects Table */
    .rep-table {
      width: 100%;
      border-collapse: collapse;
    }
    .rep-table th, .rep-table td {
      border: 1px solid #475569;
      font-size: calc(var(--report-font-size) * 0.78);
    }
    .rep-table thead tr {
      background: #0C2B23;
      color: #ffffff;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.025em;
    }
    .th-subj { text-align: left; padding: ${isDenseSubjects ? '2px 8px' : '4px 8px'}; }
    .th-marks { text-align: center; width: 20%; padding: ${isDenseSubjects ? '2px 6px' : '4px 6px'}; }
    .th-grade { text-align: center; width: 16%; padding: ${isDenseSubjects ? '2px 6px' : '4px 6px'}; }
    .th-pos { text-align: center; width: 18%; padding: ${isDenseSubjects ? '2px 6px' : '4px 6px'}; }
    .row-alt { background: rgba(248, 250, 252, 0.75); }
    .row-white { background: #ffffff; }
    .td-norm { padding: 2.5px 6px; }
    .td-dense { padding: 1.5px 6px; }
    .td-subj { padding-left: 8px; padding-right: 8px; font-weight: 600; text-transform: uppercase; color: #0f172a; }
    .td-c { text-align: center; }
    .td-mono { font-variant-numeric: tabular-nums; font-weight: 600; }
    .td-grade { font-weight: 800; color: #0C2B23; }
    .td-pos { font-variant-numeric: tabular-nums; color: #334155; }
    .empty-subj { padding: 8px; text-align: center; font-style: italic; color: #475569; }
    .tf-green { background: #EEF5F1; font-weight: 700; }
    .tf-white { background: #ffffff; font-weight: 700; }
    .tf-alt { background: rgba(248, 250, 252, 0.75); font-weight: 700; }
    .tf-label { padding: 2.5px 8px; text-transform: uppercase; color: #0C2B23; font-weight: 700; }
    .tf-val { padding: 2.5px 6px; text-align: center; font-variant-numeric: tabular-nums; color: #0C2B23; font-weight: 700; }
    .tf-meta { padding: 2.5px 8px; text-align: center; font-weight: 500; color: #334155; font-size: calc(var(--report-font-size) * 0.7); }
    .tf-word { padding: 2.5px 6px; text-align: center; font-weight: 600; font-size: calc(var(--report-font-size) * 0.72); }
    .tf-grade { padding: 2.5px 6px; text-align: center; font-weight: 800; color: #0C2B23; }

    /* 4. General Performance Summary */
    .rep-summary {
      margin-top: 6px;
      border: 1px solid #e2e8f0;
      border-radius: 4px;
      background: rgba(248, 250, 252, 0.6);
      padding: 5px 8px;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .dotted-inline {
      display: inline-block;
      min-width: 24px;
      border-bottom: 1px dotted #475569;
      text-align: center;
      font-weight: 700;
      font-variant-numeric: tabular-nums;
      color: #0C2B23;
    }
    .dotted-date {
      display: inline-block;
      min-width: 66px;
      border-bottom: 1px dotted #475569;
      text-align: center;
      font-weight: 600;
    }
    .sum-perf-row {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      column-gap: 8px;
      row-gap: 2px;
    }
    .sum-muted { font-weight: 600; color: #334155; }
    .val-strong { font-weight: 700; color: #0C2B23; }
    .val-mono { font-variant-numeric: tabular-nums; }
    .val-upper { text-transform: uppercase; }
    .trend-inline { font-size: 7.8px; font-weight: 700; font-variant-numeric: tabular-nums; }
    .trend-up { color: #047857; }
    .trend-down { color: #be123c; }
    .trend-flat { color: #475569; }
    .sum-att-con {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      column-gap: 12px;
      row-gap: 2px;
      color: #1e293b;
      font-size: calc(var(--report-font-size) * 0.74);
    }
    .sum-att-con strong { color: #334155; }
    .dotted-flex-row {
      display: flex;
      align-items: baseline;
      gap: 4px;
    }
    .dotted-flex-label {
      flex-shrink: 0;
      font-weight: 600;
      color: #334155;
    }
    .dotted-flex-label-bold {
      flex-shrink: 0;
      font-weight: 700;
      color: #0C2B23;
    }
    .dotted-flex-line {
      flex: 1;
      min-width: 0;
      border-bottom: 1px dotted #475569;
      min-height: 12px;
      word-break: break-word;
    }
    .dotted-flex-upper { text-transform: uppercase; font-weight: 500; color: #0C2B23; }
    .dotted-flex-truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }

    /* 5. Class Teacher Section */
    .rep-teacher-sec {
      margin-top: 6px;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .rep-dates-row {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      column-gap: 6px;
      color: #1e293b;
    }
    .rep-sig-row {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 10px;
      padding-top: 1px;
    }
    .rep-sig-left {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: baseline;
      gap: 4px;
    }
    .rep-sig-right {
      width: 46%;
      flex-shrink: 0;
      display: flex;
      align-items: flex-end;
      gap: 5px;
    }
    .sig-img-slot {
      flex: 1;
      min-width: 0;
      border-bottom: 1px dotted #475569;
      height: 20px;
      display: flex;
      align-items: flex-end;
      justify-content: center;
      padding-bottom: 1px;
    }
    .sig-img-slot img {
      max-height: 20px;
      max-width: 100%;
      object-fit: contain;
      display: block;
    }
    .rep-reopen-note {
      text-align: center;
      font-style: italic;
      color: #334155;
      font-weight: 500;
      padding-top: 1px;
    }

    /* 6. Head Teacher Section + QR + Stamp */
    .rep-head-sec {
      margin-top: 5px;
      padding-top: 4px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .rep-head-grid {
      display: flex;
      align-items: flex-end;
      gap: 10px;
      padding-top: 1px;
      padding-right: 11%;
    }
    .rep-head-fields {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .rep-head-sign-date {
      display: flex;
      align-items: flex-end;
      gap: 10px;
    }
    .rep-head-sign-wrap {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: flex-end;
      gap: 4px;
    }
    .rep-head-date-wrap {
      flex-shrink: 0;
      display: flex;
      align-items: baseline;
      gap: 4px;
    }
    .rep-head-date-val {
      border-bottom: 1px dotted #475569;
      padding: 0 4px;
      white-space: nowrap;
      font-size: 8px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      color: #0C2B23;
    }
    .rep-qr-box {
      width: 68px;
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      padding-top: 2px;
    }
    .rep-qr-box img {
      width: 66px;
      height: 66px;
      background: #ffffff;
      image-rendering: pixelated;
      display: block;
    }
    .rep-qr-box span {
      font-size: 6px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #0f172a;
      line-height: 1;
      margin-top: 1px;
    }
    .rep-stamp-box {
      width: 62px;
      height: 48px;
      flex-shrink: 0;
      border-radius: 4px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    .rep-stamp-has { border: 1px solid transparent; }
    .rep-stamp-empty {
      border: 1px dashed #64748b;
      background: rgba(248, 250, 252, 0.5);
    }
    .rep-stamp-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
      display: block;
    }
    .rep-stamp-label {
      font-size: 6.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #64748b;
      text-align: center;
      line-height: 1.15;
      padding: 0 4px;
    }

    /* 7. Tear-off Parent / Guardian Section */
    .rep-footer {
      margin-top: 6px;
      padding-top: 2px;
    }
    .rep-tear-row {
      display: flex;
      align-items: center;
      margin: 4px 0;
    }
    .rep-scissors {
      width: 14px;
      height: 14px;
      color: #334155;
      flex-shrink: 0;
      margin-right: 4px;
    }
    .rep-tear-line {
      flex: 1;
      border-top: 1px dashed #64748b;
    }
    .rep-parent-top-grid {
      display: flex;
      align-items: flex-start;
      gap: 10px;
    }
    .rep-parent-top-left {
      flex: 1;
      min-width: 0;
    }
    .rep-parent-head { text-align: center; }
    .rep-parent-title {
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: #0C2B23;
    }
    .rep-parent-inst {
      margin: 2px 0 0;
      color: #475569;
      line-height: 1.25;
    }
    .rep-parent-body {
      margin-top: 4px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .rep-parent-comments-top {
      margin-top: 6px;
    }
    .rep-parent-q {
      font-weight: 800;
      text-transform: uppercase;
      color: #0C2B23;
    }
    .rep-write-line {
      border-bottom: 1px dotted #475569;
      height: 14px;
    }
    .rep-parent-row {
      display: flex;
      align-items: flex-end;
      justify-content: space-between;
      gap: 8px;
    }
    .rep-parent-name-wrap {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: baseline;
      gap: 4px;
    }
    .rep-parent-sign-wrap {
      width: 40%;
      flex-shrink: 0;
      display: flex;
      align-items: flex-end;
      gap: 4px;
    }
    .rep-parent-phone-wrap {
      width: 46%;
      flex-shrink: 0;
      display: flex;
      align-items: baseline;
      gap: 4px;
    }
    .rep-parent-email-wrap {
      flex: 1;
      min-width: 0;
      display: flex;
      align-items: baseline;
      gap: 4px;
    }
    .rep-parent-label {
      font-weight: 700;
      color: #334155;
      flex-shrink: 0;
    }
    .rep-parent-label-upper { text-transform: uppercase; }

    @media (max-width: 600px) {
      .page-shell { padding: 6px; }
      .sheet-stage { padding: 8px; }
      .verified-bar { padding: 10px 12px; }
    }
    @media print {
      @page { size: A5 portrait; margin: 0; }
      html, body {
        width: 100% !important;
        max-width: none !important;
        height: 209mm !important;
        max-height: 209mm !important;
        overflow: hidden !important;
        background: #ffffff !important;
        margin: 0 auto !important;
        padding: 0 !important;
      }
      .no-print { display: none !important; }
      .page-shell, .verified-shell, .sheet-stage {
        display: block !important;
        max-width: none !important;
        width: 100% !important;
        height: 209mm !important;
        max-height: 209mm !important;
        padding: 0 !important;
        margin: 0 auto !important;
        border: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        background: #ffffff !important;
        overflow: hidden !important;
        page-break-before: avoid !important;
        page-break-after: avoid !important;
        page-break-inside: avoid !important;
        break-before: avoid !important;
        break-after: avoid !important;
        break-inside: avoid !important;
      }
      .report-card-a5 {
        width: 100% !important;
        max-width: none !important;
        height: 209mm !important;
        min-height: 209mm !important;
        max-height: 209mm !important;
        padding: 4.5mm 5.5mm !important;
        border: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        margin: 0 auto !important;
        overflow: hidden !important;
        page-break-before: avoid !important;
        page-break-after: avoid !important;
        page-break-inside: avoid !important;
        break-before: avoid !important;
        break-after: avoid !important;
        break-inside: avoid !important;
      }
      .report-card-fit {
        width: 100% !important;
        min-height: 100% !important;
        height: 100% !important;
        margin: 0 auto !important;
        display: flex !important;
        flex-direction: column !important;
        justify-content: space-between !important;
      }
    }
  </style>
</head>
<body>
  <div class="page-shell">
    <div class="verified-shell">
      <div class="verified-bar no-print">
        <div class="verified-left">
          <svg class="verified-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
            <path d="m9 12 2 2 4-4"/>
          </svg>
          <div>
            <p class="verified-title">${isEn ? 'Verified Report — Authentic' : 'Ripoti Halali — Haijaghushiwa'}</p>
            <p class="verified-sub">${isEn ? 'Security fingerprint:' : 'Alama ya usalama:'} ${escapeHtml(report.fingerprint)} · ${isEn ? 'Status:' : 'Hali:'} ${escapeHtml(statusLabel)}</p>
          </div>
        </div>
        <div class="verified-actions">
          <button type="button" id="printReportBtn" class="btn btn-white">${isEn ? 'Print / Save PDF' : 'Chapisha / Hifadhi PDF'}</button>
          <a class="btn btn-ghost" href="${escapeHtml(portalUrl)}">${isEn ? 'Parent Portal' : 'Ukurasa wa Mzazi'}</a>
        </div>
      </div>

      <div class="sheet-stage">
        <article class="report-card-a5" id="reportCardA5">
          <div class="report-card-fit" id="reportCardFit">
          <div>
            <!-- 1. MODERN INSTITUTIONAL HEADER -->
            <header class="rep-header">
              <div class="rep-header-row">
                ${
                  schoolLogo
                    ? `<div class="rep-logo-box"><img src="${schoolLogo}" alt="${escapeHtml(report.school.name)}" /></div>`
                    : ''
                }
                <div class="rep-header-center">
                  <div class="report-txt-region rep-council">${escapeHtml(regionHeaderText)}</div>
                  <div class="report-txt-title rep-school-name">${escapeHtml(schoolNameHeader)}</div>
                  <div class="report-txt-region rep-badge">${isEn ? 'STUDENT PROGRESS REPORT' : 'RIPOTI YA MAENDELEO YA MWANAFUNZI'}</div>
                  <div class="report-txt-xs rep-subtitle">${escapeHtml(resultsHeading)}</div>
                </div>
                ${schoolLogo ? `<div class="rep-logo-spacer" aria-hidden="true"></div>` : ''}
              </div>
              <div class="report-txt-base rep-meta-row">
                <span>${isEn ? 'Academic Year:' : 'Mwaka wa Masomo:'} <strong class="rep-meta-strong tabular">${escapeHtml(report.exam.year)}</strong></span>
                <span class="rep-meta-sep">·</span>
                <span>${isEn ? 'Term / Exam:' : 'Muhula / Mtihani:'} <strong class="rep-meta-strong rep-meta-upper">${escapeHtml(termDisplay)}</strong></span>
                ${
                  reportDate
                    ? `<span class="rep-meta-sep">·</span><span>${isEn ? 'Report Date:' : 'Tarehe ya Ripoti:'} <strong class="rep-meta-strong rep-meta-upper">${escapeHtml(reportDate)}</strong></span>`
                    : ''
                }
              </div>
            </header>

            <!-- 2. STRUCTURED STUDENT IDENTITY CARD -->
            <div class="report-txt-base rep-id-card">
              <div class="rep-id-top">
                <div class="rep-id-name-wrap">
                  <span class="rep-id-label">${isEn ? 'STUDENT NAME:' : 'JINA LA MWANAFUNZI:'}</span>
                  <span class="rep-id-name">${escapeHtml(report.student.name)}</span>
                </div>
                <div class="rep-id-reg-wrap">
                  <span class="rep-id-label">${isEn ? 'ADM NO:' : 'USAJILI:'}</span>
                  <span class="rep-id-val">${escapeHtml(admissionNo)}</span>
                </div>
              </div>
              <div class="report-txt-sm rep-id-bottom">
                <div><span class="rep-id-label">${isEn ? 'CLASS:' : 'DARASA:'} </span><span class="rep-id-val">${escapeHtml(report.student.className)}</span></div>
                <div><span class="rep-id-label">${isEn ? 'YEAR:' : 'MWAKA:'} </span><span class="rep-id-val tabular">${escapeHtml(report.exam.year)}</span></div>
                <div class="rep-id-exam"><span class="rep-id-label">${isEn ? 'EXAM:' : 'MTIHANI:'} </span><span class="rep-id-val rep-meta-upper">${escapeHtml(termDisplay)}</span></div>
              </div>
            </div>

            <!-- 3. DYNAMIC SUBJECTS TABLE -->
            <table class="rep-table">
              <thead>
                <tr>
                  <th class="th-subj">${isEn ? 'SUBJECT' : 'SOMO'}</th>
                  <th class="th-marks">${isEn ? 'MARKS' : 'ALAMA'}</th>
                  <th class="th-grade">${isEn ? 'GRADE' : 'DARAJA'}</th>
                  <th class="th-pos">${isEn ? 'POSITION' : 'NAFASI'}</th>
                </tr>
              </thead>
              <tbody>
                ${subjectsRowsHtml}
              </tbody>
              <tfoot>
                <tr class="tf-green">
                  <td class="tf-label">${isEn ? 'TOTAL MARKS' : 'JUMLA YA ALAMA'}</td>
                  <td class="tf-val">${report.summary.subjectsEntered > 0 ? escapeHtml(report.summary.total) : '—'}</td>
                  <td colspan="2" class="tf-meta">${isEn ? `Subjects taken: ${escapeHtml(report.summary.subjectsEntered)} of ${escapeHtml(report.subjects.length)}` : `Masomo yaliyofanywa: ${escapeHtml(report.summary.subjectsEntered)} kati ya ${escapeHtml(report.subjects.length)}`}</td>
                </tr>
                <tr class="tf-white">
                  <td class="tf-label">${isEn ? 'AVERAGE SCORE' : 'WASTANI WA ALAMA'}</td>
                  <td class="tf-val">${report.summary.average !== null ? escapeHtml(report.summary.average.toFixed(1)) : '—'}</td>
                  <td colspan="2" class="tf-meta">${isEn ? 'Scale:' : 'Kiwango:'} 0 – ${escapeHtml(report.exam.maxMark)}</td>
                </tr>
                <tr class="tf-alt">
                  <td class="tf-label">${isEn ? 'OVERALL GRADE' : 'DARAJA LA JUMLA'}</td>
                  <td class="tf-word">${report.summary.grade ? escapeHtml(gradeCommentsMap[report.summary.grade] || report.summary.grade) : '—'}</td>
                  <td colspan="2" class="tf-grade">${escapeHtml(report.summary.grade || '—')}</td>
                </tr>
                <tr class="tf-green">
                  <td class="tf-label">${isEn ? 'OVERALL POSITION' : 'NAFASI YA JUMLA'}</td>
                  <td colspan="2" class="tf-meta">${isEn ? 'Out of students:' : 'Kati ya wanafunzi:'} ${escapeHtml(report.summary.totalStudents)}</td>
                  <td class="tf-val">${report.summary.rank ? escapeHtml(report.summary.rank) : '—'}</td>
                </tr>
              </tfoot>
            </table>

            <!-- 4. GENERAL STUDENT PERFORMANCE SUMMARY -->
            <section class="report-txt-base rep-summary">
              <div>
                <span>${isEn ? 'Ranked ' : 'Amekuwa mtoto wa '}</span>
                <span class="dotted-inline">${report.summary.rank ? escapeHtml(report.summary.rank) : '—'}</span>
                <span>${isEn ? ' out of ' : ' kati ya Wanafunzi '}</span>
                <span class="dotted-inline">${escapeHtml(report.summary.totalStudents)}</span>
                <span>${isEn ? ' Students who sat the exam.' : ' waliofanya mtihani.'}</span>
              </div>
              <div class="sum-perf-row">
                <span class="sum-muted">${isEn ? 'Overall academic performance:' : 'Ufaulu wa jumla kitaaluma:'}</span>
                <span class="val-strong">${escapeHtml(overallPerfText)}</span>
                ${trendHtml}
              </div>
              ${attConHtml}
              <div class="dotted-flex-row">
                <span class="dotted-flex-label">${isEn ? 'General progress:' : 'Maendeleo yake kwa ujumla:'}</span>
                <span class="dotted-flex-line dotted-flex-upper">${escapeHtml(generalProgressText)}</span>
              </div>
            </section>

            <!-- 5. CLASS TEACHER'S COMMENTS & SIGNATURE -->
            <section class="report-txt-base rep-teacher-sec">
              <div class="dotted-flex-row">
                <span class="dotted-flex-label-bold">${isEn ? "Class Teacher's Remarks:" : 'Maoni ya Mwalimu wa Darasa:'}</span>
                <span class="dotted-flex-line dotted-flex-upper">${escapeHtml(teacherCommentText)}</span>
              </div>
              <div class="rep-dates-row">
                <span>${isEn ? 'School closed on' : 'Shule imefungwa leo tarehe'}</span>
                <span class="dotted-date">${escapeHtml(closingDate)}</span>
                <span>${isEn ? 'reopens on' : 'itafungua tarehe'}</span>
                <span class="dotted-date">${escapeHtml(openingDate || (isEn ? 'To be announced' : 'Itatangazwa'))}</span>
              </div>
              <div class="rep-sig-row">
                <div class="rep-sig-left">
                  <span class="dotted-flex-label">${isEn ? 'Class Teacher:' : 'Mwalimu wa Darasa:'}</span>
                  <span class="dotted-flex-line dotted-flex-truncate">${escapeHtml(classTeacherName)}</span>
                </div>
                <div class="rep-sig-right">
                  <span class="dotted-flex-label">${isEn ? "Class Teacher's Signature:" : 'Saini ya Mwalimu wa Darasa:'}</span>
                  <div class="sig-img-slot">
                    ${classTeacherSig ? `<img src="${classTeacherSig}" alt="${isEn ? "Class Teacher's Signature" : 'Saini ya Mwalimu wa Darasa'}" />` : ''}
                  </div>
                </div>
              </div>
              ${
                reopeningNoteText
                  ? `<div class="report-txt-sm rep-reopen-note">${escapeHtml(reopeningNoteText)}</div>`
                  : ''
              }
            </section>

            <!-- 6. HEAD TEACHER'S COMMENTS, SIGNATURE & STAMP -->
            <section class="report-txt-base rep-head-sec">
              <div class="dotted-flex-row">
                <span class="dotted-flex-label-bold">${isEn ? "Head Teacher's Remarks:" : 'Maoni ya Mkuu wa Shule:'}</span>
                <span class="dotted-flex-line">${escapeHtml(headCommentText)}</span>
              </div>
              <div class="rep-head-grid">
                <div class="rep-head-fields">
                  <div class="dotted-flex-row">
                    <span class="dotted-flex-label">${isEn ? 'Head Teacher:' : 'Mkuu wa Shule:'}</span>
                    <span class="dotted-flex-line dotted-flex-truncate">${escapeHtml(report.school.headTeacherName || '')}</span>
                  </div>
                  <div class="rep-head-sign-date">
                    <div class="rep-head-sign-wrap">
                      <span class="dotted-flex-label">${isEn ? "Head Teacher's Signature:" : 'Saini ya Mkuu wa Shule:'}</span>
                      <div class="sig-img-slot">
                        ${headSignature ? `<img src="${headSignature}" alt="${isEn ? "Head Teacher's Signature" : 'Saini ya Mkuu wa Shule'}" />` : ''}
                      </div>
                    </div>
                    <div class="rep-head-date-wrap">
                      <span class="dotted-flex-label">${isEn ? 'Date:' : 'Tarehe:'}</span>
                      <span class="rep-head-date-val">${escapeHtml(todayDateText)}</span>
                    </div>
                  </div>
                </div>
                <div class="rep-stamp-box ${schoolStamp ? 'rep-stamp-has' : 'rep-stamp-empty'}">
                  ${
                    schoolStamp
                      ? `<img src="${schoolStamp}" alt="${isEn ? 'Official Stamp' : 'Muhuri wa Shule'}" />`
                      : `<span class="rep-stamp-label">${isEn ? 'OFFICIAL STAMP' : 'MUHURI WA SHULE'}</span>`
                  }
                </div>
              </div>
            </section>
          </div>

          <!-- 7. TEAR-OFF DIVIDER & PARENT / GUARDIAN SECTION -->
          <footer class="rep-footer">
            <div class="rep-tear-row">
              <svg class="rep-scissors" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <circle cx="6" cy="6" r="3"/>
                <path d="M8.12 8.12 12 12"/>
                <path d="M20 4 8.12 15.88"/>
                <circle cx="6" cy="18" r="3"/>
                <path d="M14.8 14.8 20 20"/>
              </svg>
              <div class="rep-tear-line"></div>
            </div>
            <div class="rep-parent-top-grid">
              <div class="rep-parent-top-left">
                <div class="rep-parent-head">
                  <div class="report-txt-region rep-parent-title">${isEn ? 'PARENT / GUARDIAN DETAILS' : 'TAARIFA ZA MZAZI / MLEZI'}</div>
                  <p class="report-txt-xs rep-parent-inst">${isEn ? 'This section should be filled in by the parent/guardian and returned on reopening day.' : 'Sehemu hii itajazwa na mzazi/mlezi wa mwanafunzi na kurudishwa shuleni siku ya kufungua shule.'}</p>
                </div>
                <div class="report-txt-base rep-parent-comments-top">
                  <div class="rep-parent-q">${isEn ? "PARENT'S COMMENTS:" : 'MAONI YA MZAZI:'}</div>
                  <div class="rep-write-line"></div>
                </div>
              </div>
              ${
                qrDataUrl
                  ? `<div class="rep-qr-box"><img src="${qrDataUrl}" alt="${isEn ? 'QR verification code' : 'QR ya kuthibitisha ripoti'}" /><span>${isEn ? 'SCAN VERIFY' : 'SCAN HAKIKI'}</span></div>`
                  : ''
              }
            </div>
            <div class="report-txt-base rep-parent-body">
              <div class="rep-write-line"></div>
              <div class="rep-parent-row" style="padding-top:2px;">
                <div class="rep-parent-name-wrap">
                  <span class="report-txt-sm rep-parent-label rep-parent-label-upper">${isEn ? 'Parent / Guardian Name:' : 'Jina la Mzazi / Mlezi:'}</span>
                  <span class="dotted-flex-line"></span>
                </div>
                <div class="rep-parent-sign-wrap">
                  <span class="report-txt-sm rep-parent-label rep-parent-label-upper">${isEn ? 'Signature:' : 'Sahihi:'}</span>
                  <span class="dotted-flex-line"></span>
                </div>
              </div>
              <div class="rep-parent-row">
                <div class="rep-parent-phone-wrap">
                  <span class="report-txt-sm rep-parent-label">${isEn ? 'Phone Number:' : 'Namba ya Simu:'}</span>
                  <span class="dotted-flex-line"></span>
                </div>
                <div class="rep-parent-email-wrap">
                  <span class="report-txt-sm rep-parent-label">${isEn ? 'Email Address:' : 'Barua Pepe (Email):'}</span>
                  <span class="dotted-flex-line"></span>
                </div>
              </div>
            </div>
          </footer>
          </div>
        </article>

        ${
          report.examStatus === 'Draft'
            ? `<div class="draft-warn no-print">${isEn ? 'Warning: This exam is still in Draft status (not officially published yet).' : 'Tahadhari: Mtihani huu bado upo kwenye hatua ya Rasimu (haujatangazwa rasmi bado).'}</div>`
            : ''
        }
      </div>
    </div>
  </div>
  <script nonce="${cspNonce}">
    (function () {
      var fitEl = document.getElementById('reportCardFit');
      var cardEl = document.getElementById('reportCardA5');
      function resetFit() {
        if (!cardEl) return;
        cardEl.classList.remove('report-card-compact');
        cardEl.style.removeProperty('--report-font-size');
      }
      function fitReportToSingleA5Page() {
        if (!fitEl || !cardEl) return;
        resetFit();
        var prevH = cardEl.style.height;
        var prevMaxH = cardEl.style.maxHeight;
        cardEl.style.height = '209mm';
        cardEl.style.maxHeight = '209mm';
        function overflows() {
          var st = window.getComputedStyle(cardEl);
          var padY = (parseFloat(st.paddingTop) || 0) + (parseFloat(st.paddingBottom) || 0);
          var availH = cardEl.clientHeight - padY - 1;
          return availH > 0 && fitEl.scrollHeight > availH;
        }
        if (overflows()) {
          cardEl.classList.add('report-card-compact');
          var fontPx = 11.75;
          while (fontPx >= 8 && overflows()) {
            cardEl.style.setProperty('--report-font-size', fontPx.toFixed(2) + 'px');
            fontPx -= 0.25;
          }
        }
        cardEl.style.height = prevH;
        cardEl.style.maxHeight = prevMaxH;
      }
      window.addEventListener('beforeprint', fitReportToSingleA5Page);
      window.addEventListener('afterprint', resetFit);
      var btn = document.getElementById('printReportBtn');
      if (btn) btn.addEventListener('click', function () {
        fitReportToSingleA5Page();
        setTimeout(function () { window.print(); }, 40);
      });
    })();
  </script>
</body>
</html>`);
  };

  app.get('/api/r/:code', (req, res) => {
    void handlePublicReportHtml(req, res, String(req.params.code || '').trim());
  });

  app.get('/api/public/report.html', (req, res) => {
    void handlePublicReportHtml(
      req,
      res,
      typeof req.query.code === 'string' ? req.query.code.trim() : ''
    );
  });

  // ================= ANNOUNCEMENTS (MATANGAZO & BREAKING NEWS) =================
  const ANNOUNCEMENTS_FILE = path.join(DATA_DIR, 'announcements.json');
  type AnnouncementAudienceType = 'parents' | 'teachers' | 'all';
  type AnnouncementPriorityType = 'normal' | 'important' | 'breaking';
  interface ServerAnnouncement {
    id: string;
    title: string;
    body: string;
    audience: AnnouncementAudienceType;
    priority: AnnouncementPriorityType;
    schoolId: string | null;
    schoolName?: string;
    imageUrl?: string;
    active: boolean;
    autoGenerated?: boolean;
    createdAt: string;
    updatedAt: string;
    createdBy: string;
    createdByName: string;
    createdByRole: 'super_admin' | 'head_teacher' | 'class_teacher' | 'subject_teacher';
  }

  function readAnnouncements(): ServerAnnouncement[] {
    try {
      if (!fs.existsSync(ANNOUNCEMENTS_FILE)) return [];
      const parsed = JSON.parse(fs.readFileSync(ANNOUNCEMENTS_FILE, 'utf8'));
      if (!Array.isArray(parsed)) return [];
      return parsed.filter(
        (item): item is ServerAnnouncement =>
          Boolean(item) && typeof item.id === 'string' && typeof item.title === 'string'
      );
    } catch {
      return [];
    }
  }

  function writeAnnouncements(list: ServerAnnouncement[]): void {
    ensureDataDirs();
    const tmp = `${ANNOUNCEMENTS_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(list.slice(0, 200), null, 2), { mode: 0o600 });
    fs.renameSync(tmp, ANNOUNCEMENTS_FILE);
  }

  function sanitizeAnnouncementText(raw: unknown, maxLen: number): string {
    if (typeof raw !== 'string') return '';
    return raw.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
  }

  function canManageAnnouncements(user: SessionIdentity): boolean {
    if (user.role === 'super_admin') return true;
    if (user.role === 'head_teacher') {
      return Boolean(readGlobalSettings().allowHeadTeacherAnnouncements) && Boolean(user.schoolId);
    }
    return false;
  }

  function createAutoExamPublishedAnnouncement(
    school: SchoolRecord,
    examKey: string,
    actor: SessionIdentity
  ): void {
    const parts = examKey.split('|');
    if (parts.length < 4) return;
    const year = parts[0] || '';
    const examType = parts[1] || '';
    const period = parts[2] || '';
    const className = parts[3] || '';
    const labels: Record<string, string> = {
      wiki: 'Mtihani wa Wiki',
      mwezi: 'Mtihani wa Mwezi',
      m1: 'Muhula wa Kwanza',
      m2: 'Muhula wa Pili',
      nusu: 'Nusu Muhula',
      mock: 'Mtihani wa Kujipima (Mock)',
    };
    const examTitle = labels[examType] || examType;
    const periodPart = period ? ` (${period})` : '';
    const clsLabel =
      className === 'Awali'
        ? 'Awali'
        : /^(kidato|form)\b/i.test(className)
          ? className
          : `Darasa la ${className}`;
    const title = `MATOKEO YAMETOKA: ${school.name} — ${clsLabel}`;
    const body = `Matokeo ya ${examTitle}${periodPart} ${year} kwa ${clsLabel} (${school.name}) yametangazwa rasmi. Wazazi wanaweza kuyatazama na kuchapisha ripoti kwenye Ukurasa wa Mzazi.`;
    const nowIso = new Date().toISOString();
    const list = readAnnouncements();
    const dedupeKey = `auto-${school.id}-${examKey}`;
    const filtered = list.filter((a) => a.id !== dedupeKey);
    filtered.unshift({
      id: dedupeKey,
      title: title.slice(0, 140),
      body: body.slice(0, 600),
      audience: 'all',
      priority: 'breaking',
      schoolId: school.id,
      schoolName: school.name,
      active: true,
      autoGenerated: true,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: actor.username,
      createdByName: actor.fullName || actor.username,
      createdByRole: actor.role,
    });
    writeAnnouncements(filtered);
    broadcastRealtimeEvent({
      type: 'announcements_updated',
      schoolId: school.id,
      lastSaved: nowIso,
    });
  }

  // Public Parent Notice Board (active announcements targeting parents/all)
  app.get('/api/public/announcements', (req, res) => {
    if (!checkPublicRateLimit(req.ip || '', 'pub-ann', 60)) {
      res.status(429).json({ error: 'Maombi mengi mno. Tafadhali subiri kidogo.' });
      return;
    }
    const schoolIdParam = typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';
    const filterSchoolId = schoolIdParam && isValidSchoolId(schoolIdParam) ? schoolIdParam : '';
    const announcements = readAnnouncements()
      .filter((a) => a.active && (a.audience === 'parents' || a.audience === 'all'))
      .filter((a) => {
        if (!filterSchoolId) return true;
        return a.schoolId === null || a.schoolId === filterSchoolId;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 30)
      .map((a) => ({
        id: a.id,
        title: a.title,
        body: a.body,
        audience: a.audience,
        priority: a.priority,
        schoolId: a.schoolId,
        schoolName: a.schoolName || '',
        imageUrl: cleanSiteUrl(a.imageUrl),
        autoGenerated: Boolean(a.autoGenerated),
        createdAt: a.createdAt,
      }));
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({ announcements });
  });

  // Optional inline image upload & serve for Announcements and Digital Library (stored on Netfasta SSD)
  const ALLOWED_MEDIA_IMAGE_MIME = new Map<string, string>([
    ['png', 'image/png'],
    ['jpg', 'image/jpeg'],
    ['jpeg', 'image/jpeg'],
    ['webp', 'image/webp'],
  ]);
  const MEDIA_MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  const isValidMediaId = (id: string) => /^img_[a-zA-Z0-9_-]{8,64}$/.test(id);
  const matchesImageMagicBytes = (buf: Buffer, ext: string): boolean => {
    if (buf.length < 12) return false;
    if (ext === 'png') {
      return (
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47
      );
    }
    if (ext === 'jpg' || ext === 'jpeg') {
      return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    }
    if (ext === 'webp') {
      return (
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP'
      );
    }
    return false;
  };

  app.post('/api/media/upload-image', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (authUser.role !== 'super_admin' && !canManageAnnouncements(authUser)) {
      res.status(403).json({ error: 'Huna ruhusa ya kupakia picha.' });
      return;
    }
    try {
      const body = (req.body || {}) as { fileName?: unknown; dataBase64?: unknown };
      const rawName = typeof body.fileName === 'string' ? body.fileName.trim() : '';
      const rawBase64Input = typeof body.dataBase64 === 'string' ? body.dataBase64.trim() : '';
      if (!rawName || !rawBase64Input) {
        res.status(400).json({ error: 'Chagua picha sahihi ya kupakia.' });
        return;
      }
      let ext = path.extname(rawName).replace(/^\./, '').toLowerCase().slice(0, 8);
      if (rawBase64Input.startsWith('data:image/')) {
        const mimeMatch = /^data:image\/(png|jpeg|jpg|webp);base64,/i.exec(rawBase64Input);
        if (!mimeMatch) {
          res.status(400).json({ error: 'Tumia picha ya PNG, JPG au WEBP pekee.' });
          return;
        }
        if (!ext || !ALLOWED_MEDIA_IMAGE_MIME.has(ext)) {
          ext = mimeMatch[1].toLowerCase() === 'jpeg' ? 'jpg' : mimeMatch[1].toLowerCase();
        }
      }
      const mimeType = ALLOWED_MEDIA_IMAGE_MIME.get(ext);
      if (!mimeType) {
        res.status(400).json({ error: 'Tumia picha ya PNG, JPG au WEBP pekee.' });
        return;
      }
      const commaIdx = rawBase64Input.indexOf(',');
      const pureBase64 =
        rawBase64Input.startsWith('data:') && commaIdx !== -1
          ? rawBase64Input.slice(commaIdx + 1)
          : rawBase64Input;
      const normalizedBase64 = pureBase64.replace(/\s+/g, '');
      if (!normalizedBase64 || !/^[A-Za-z0-9+/=]+$/.test(normalizedBase64)) {
        res.status(400).json({ error: 'Muundo wa picha haujasomeka.' });
        return;
      }
      const buffer = Buffer.from(normalizedBase64, 'base64');
      if (buffer.length === 0) {
        res.status(400).json({ error: 'Faili la picha ni tupu.' });
        return;
      }
      if (buffer.length > MEDIA_MAX_IMAGE_BYTES) {
        res.status(413).json({ error: 'Ukubwa wa picha usizidi 5 MB.' });
        return;
      }
      if (!matchesImageMagicBytes(buffer, ext)) {
        res.status(400).json({ error: 'Faili lililochaguliwa si picha halali ya PNG, JPG au WEBP.' });
        return;
      }
      if (!fs.existsSync(MEDIA_IMAGES_DIR)) {
        fs.mkdirSync(MEDIA_IMAGES_DIR, { recursive: true });
      }
      const safeExt = ext === 'jpeg' ? 'jpg' : ext;
      const mediaId = `img_${Date.now()}_${crypto.randomBytes(6).toString('hex')}`;
      const diskPath = path.resolve(MEDIA_IMAGES_DIR, `${mediaId}.${safeExt}`);
      if (!diskPath.startsWith(MEDIA_IMAGES_DIR + path.sep)) {
        res.status(400).json({ error: 'Njia ya picha si sahihi.' });
        return;
      }
      fs.writeFileSync(diskPath, buffer);
      res.json({
        ok: true,
        mediaId,
        imageUrl: `/api/public/media/${mediaId}.${safeExt}`,
      });
    } catch (err) {
      console.error('Failed to upload media image:', err);
      res.status(500).json({ error: 'Imeshindikana kupakia picha kwenye seva.' });
    }
  });

  app.get('/api/public/media/:mediaFile', (req, res) => {
    if (!checkPublicRateLimit(req.ip || '', 'pub-media', 120)) {
      res.status(429).json({ error: 'Maombi mengi mno. Tafadhali subiri kidogo.' });
      return;
    }
    const mediaFile = String(req.params.mediaFile || '').trim();
    const match = /^(img_[a-zA-Z0-9_-]{8,64})\.(png|jpg|webp)$/.exec(mediaFile);
    if (!match || !isValidMediaId(match[1])) {
      res.status(404).json({ error: 'Picha haikupatikana.' });
      return;
    }
    const diskPath = path.resolve(MEDIA_IMAGES_DIR, `${match[1]}.${match[2]}`);
    if (!diskPath.startsWith(MEDIA_IMAGES_DIR + path.sep) || !fs.existsSync(diskPath)) {
      res.status(404).json({ error: 'Picha haikupatikana kwenye seva.' });
      return;
    }
    const mimeType = ALLOWED_MEDIA_IMAGE_MIME.get(match[2]) || 'image/jpeg';
    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Content-Disposition', 'inline');
    res.sendFile(diskPath);
  });

  // Authenticated announcements feed & management
  app.get('/api/announcements', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const mode = typeof req.query.mode === 'string' ? req.query.mode.trim() : 'feed';
    const all = readAnnouncements().sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    if (mode === 'manage') {
      if (!canManageAnnouncements(authUser)) {
        res.status(403).json({ error: 'Huna ruhusa ya kusimamia matangazo.' });
        return;
      }
      const list =
        authUser.role === 'super_admin'
          ? all
          : all.filter((a) => a.schoolId === authUser.schoolId);
      res.json({ announcements: list });
      return;
    }

    // Staff Breaking News ticker feed (teachers/all, global or user's school)
    const feed = all
      .filter((a) => a.active && (a.audience === 'teachers' || a.audience === 'all'))
      .filter((a) => {
        if (authUser.role === 'super_admin') return true;
        return a.schoolId === null || a.schoolId === authUser.schoolId;
      })
      .slice(0, 20);
    res.json({ announcements: feed });
  });

  app.post('/api/announcements', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (!canManageAnnouncements(authUser)) {
      res.status(403).json({ error: 'Huna ruhusa ya kutuma tangazo.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const title = sanitizeAnnouncementText(body.title, 160);
    const content = sanitizeAnnouncementText(body.body, 1500);
    if (title.length < 3 || content.length < 3) {
      res.status(400).json({ error: 'Weka kichwa cha tangazo na ujumbe kamili.' });
      return;
    }
    const audience: AnnouncementAudienceType =
      body.audience === 'parents' || body.audience === 'teachers' || body.audience === 'all'
        ? body.audience
        : 'all';
    const priority: AnnouncementPriorityType =
      body.priority === 'normal' || body.priority === 'important' || body.priority === 'breaking'
        ? body.priority
        : 'important';
    const active = body.active !== false;

    const schools = readSchoolsIndex();
    let targetSchoolId: string | null = null;
    let targetSchoolName = '';
    if (authUser.role === 'super_admin') {
      const reqSchool = typeof body.schoolId === 'string' ? body.schoolId.trim() : '';
      if (reqSchool && reqSchool !== 'ALL') {
        if (!isValidSchoolId(reqSchool)) {
          res.status(400).json({ error: 'Shule iliyochaguliwa si sahihi.' });
          return;
        }
        const found = schools.find((s) => s.id === reqSchool);
        if (!found) {
          res.status(404).json({ error: 'Shule haikupatikana.' });
          return;
        }
        targetSchoolId = found.id;
        targetSchoolName = found.name;
      }
    } else {
      targetSchoolId = authUser.schoolId;
      targetSchoolName = schools.find((s) => s.id === authUser.schoolId)?.name || '';
    }

    const imageUrl = cleanSiteUrl(body.imageUrl);
    const nowIso = new Date().toISOString();
    const record: ServerAnnouncement = {
      id: `ann_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`,
      title,
      body: content,
      audience,
      priority,
      schoolId: targetSchoolId,
      schoolName: targetSchoolName || undefined,
      ...(imageUrl ? { imageUrl } : {}),
      active,
      createdAt: nowIso,
      updatedAt: nowIso,
      createdBy: authUser.username,
      createdByName: authUser.fullName || authUser.username,
      createdByRole: authUser.role,
    };
    const nextList = [record, ...readAnnouncements()];
    writeAnnouncements(nextList);
    broadcastRealtimeEvent({
      type: 'announcements_updated',
      schoolId: targetSchoolId || undefined,
      lastSaved: nowIso,
    });
    res.status(201).json({ ok: true, announcement: record });
  });

  app.put('/api/announcements/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (!canManageAnnouncements(authUser)) {
      res.status(403).json({ error: 'Huna ruhusa ya kuhariri tangazo.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const list = readAnnouncements();
    const idx = list.findIndex((a) => a.id === id);
    if (idx < 0) {
      res.status(404).json({ error: 'Tangazo halikupatikana.' });
      return;
    }
    const existing = list[idx];
    if (authUser.role !== 'super_admin' && existing.schoolId !== authUser.schoolId) {
      res.status(403).json({ error: 'Huna ruhusa ya kuhariri tangazo la shule nyingine.' });
      return;
    }
    const body = (req.body || {}) as Record<string, unknown>;
    const title = body.title !== undefined ? sanitizeAnnouncementText(body.title, 160) : existing.title;
    const content = body.body !== undefined ? sanitizeAnnouncementText(body.body, 1500) : existing.body;
    if (title.length < 3 || content.length < 3) {
      res.status(400).json({ error: 'Weka kichwa cha tangazo na ujumbe kamili.' });
      return;
    }
    const audience: AnnouncementAudienceType =
      body.audience === 'parents' || body.audience === 'teachers' || body.audience === 'all'
        ? body.audience
        : existing.audience;
    const priority: AnnouncementPriorityType =
      body.priority === 'normal' || body.priority === 'important' || body.priority === 'breaking'
        ? body.priority
        : existing.priority;
    const active = typeof body.active === 'boolean' ? body.active : existing.active;

    let targetSchoolId = existing.schoolId;
    let targetSchoolName = existing.schoolName;
    if (authUser.role === 'super_admin' && body.schoolId !== undefined) {
      const reqSchool = typeof body.schoolId === 'string' ? body.schoolId.trim() : '';
      if (!reqSchool || reqSchool === 'ALL') {
        targetSchoolId = null;
        targetSchoolName = undefined;
      } else if (isValidSchoolId(reqSchool)) {
        const found = readSchoolsIndex().find((s) => s.id === reqSchool);
        if (found) {
          targetSchoolId = found.id;
          targetSchoolName = found.name;
        }
      }
    }

    const nextImageUrl =
      body.imageUrl !== undefined ? cleanSiteUrl(body.imageUrl) : existing.imageUrl;
    const nowIso = new Date().toISOString();
    const updated: ServerAnnouncement = {
      ...existing,
      title,
      body: content,
      audience,
      priority,
      active,
      schoolId: targetSchoolId,
      schoolName: targetSchoolName,
      ...(nextImageUrl ? { imageUrl: nextImageUrl } : { imageUrl: undefined }),
      updatedAt: nowIso,
    };
    list[idx] = updated;
    writeAnnouncements(list);
    broadcastRealtimeEvent({
      type: 'announcements_updated',
      schoolId: targetSchoolId || undefined,
      lastSaved: nowIso,
    });
    res.json({ ok: true, announcement: updated });
  });

  app.delete('/api/announcements/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (!canManageAnnouncements(authUser)) {
      res.status(403).json({ error: 'Huna ruhusa ya kufuta tangazo.' });
      return;
    }
    const id = String(req.params.id || '').trim();
    const list = readAnnouncements();
    const target = list.find((a) => a.id === id);
    if (!target) {
      res.status(404).json({ error: 'Tangazo halikupatikana.' });
      return;
    }
    if (authUser.role !== 'super_admin' && target.schoolId !== authUser.schoolId) {
      res.status(403).json({ error: 'Huna ruhusa ya kufuta tangazo la shule nyingine.' });
      return;
    }
    writeAnnouncements(list.filter((a) => a.id !== id));
    broadcastRealtimeEvent({
      type: 'announcements_updated',
      schoolId: target.schoolId || undefined,
      lastSaved: new Date().toISOString(),
    });
    res.json({ ok: true });
  });

  // Public Class Published Broadsheet (Published exams ONLY; zero phone/PII/internal remarks leak)
  app.get('/api/public/class-results', (req, res) => {
    if (!checkPublicRateLimit(req.ip || '', 'pub-class-res', 40)) {
      res.status(429).json({ error: 'Maombi mengi mno. Tafadhali subiri dakika moja.' });
      return;
    }
    const schoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';
    const examKey = typeof req.query.examKey === 'string' ? req.query.examKey.trim() : '';
    if (!isValidSchoolId(schoolId) || !examKey || !examKey.includes('|') || examKey.length > 120) {
      res.status(400).json({ error: 'Taarifa za darasa au mtihani si sahihi.' });
      return;
    }
    const school = readSchoolsIndex().find((s) => s.id === schoolId && s.active !== false);
    if (!school) {
      res.status(404).json({ error: 'Shule haikupatikana.' });
      return;
    }
    const state = readSchoolState(schoolId);
    if (!state) {
      res.status(404).json({ error: 'Matokeo hayakupatikana.' });
      return;
    }
    const statusRec = state.examStatuses?.[examKey];
    if (statusRec?.status !== 'Published') {
      res.status(403).json({ error: 'Matokeo ya mtihani huu bado hayajatangazwa rasmi.' });
      return;
    }
    const parts = examKey.split('|');
    if (parts.length < 4) {
      res.status(400).json({ error: 'Kitambulisho cha mtihani si sahihi.' });
      return;
    }
    const year = Number(parts[0]) || state.set.mwaka || new Date().getFullYear();
    const examType = parts[1] || '';
    const period = parts[2] || '';
    const className = parts[3] || '';

    const maxMark = Number(state.set.maxMark) === 100 ? 100 : 50;
    const gradeSystem: 'A-E' | 'A-F' = state.set.gradeSystem === 'A-F' ? 'A-F' : 'A-E';
    const rawThresholds = state.set.thresholds || { A: 41, B: 31, C: 21, D: 11 };
    const thresholds = {
      A: Number(rawThresholds.A) || (maxMark === 100 ? 81 : 41),
      B: Number(rawThresholds.B) || (maxMark === 100 ? 61 : 31),
      C: Number(rawThresholds.C) || (maxMark === 100 ? 41 : 21),
      D: Number(rawThresholds.D) || (maxMark === 100 ? 21 : 11),
      ...(typeof (rawThresholds as { E?: number }).E === 'number'
        ? { E: (rawThresholds as { E?: number }).E }
        : {}),
    };

    const activeSubjects = (state.subj || []).filter(
      (sub) => !sub.classes || sub.classes.length === 0 || sub.classes.includes(className)
    );
    const examMarks = state.marks?.[examKey] || {};
    const classStudents = (state.stu || []).filter((s) => s.c === className);
    const classRegMap = serverResolveClassRegNos(classStudents, state.set.regNo || school.regNo);

    const allStudentRows = classStudents
      .map((s) => {
        const stuScores = examMarks[String(s.id)] || {};
        const scores: Record<string, number | null> = {};
        let total = 0;
        let count = 0;
        for (const sub of activeSubjects) {
          const val = stuScores[sub.id];
          if (typeof val === 'number' && Number.isFinite(val)) {
            scores[sub.id] = val;
            total += val;
            count += 1;
          } else {
            scores[sub.id] = null;
          }
        }
        const avg = count > 0 ? Number((total / count).toFixed(1)) : null;
        return {
          id: s.id,
          name: s.n,
          gender: s.x,
          regNo: classRegMap.get(s.id) || s.regNo || '',
          scores,
          total,
          count,
          average: avg,
          grade: avg !== null ? serverGetGrade(avg, thresholds, gradeSystem) : '',
        };
      });

    const rowsRaw = allStudentRows
      .filter((r) => r.count > 0)
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));

    const rows = rowsRaw.map((r) => ({
      rank: 1 + rowsRaw.filter((other) => other.total > r.total).length,
      name: r.name,
      gender: r.gender,
      regNo: r.regNo,
      scores: r.scores,
      total: r.total,
      average: r.average,
      grade: r.grade,
    }));

    const enrolledRows = allStudentRows.map((r) => ({
      id: r.id,
      name: r.name,
      gender: r.gender,
      regNo: r.regNo,
      scores: r.scores,
      total: r.total,
      count: r.count,
      average: r.average,
      grade: r.grade,
    }));

    const classAvg =
      rows.length > 0
        ? Number((rows.reduce((sum, r) => sum + (r.average ?? 0), 0) / rows.length).toFixed(1))
        : null;
    const passGrades = new Set(gradeSystem === 'A-F' ? ['A', 'B', 'C', 'D', 'E'] : ['A', 'B', 'C', 'D']);
    const passedCount = rows.filter((r) => passGrades.has(r.grade)).length;

    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({
      school: {
        id: school.id,
        name: state.set.shule || school.name,
        region: state.set.mkoa || school.region,
        council: state.set.hal || school.council,
        councilType: state.set.councilType || '',
        ward: state.set.kata || school.ward || '',
        regNo: state.set.regNo || school.regNo || '',
      },
      exam: {
        key: examKey,
        year,
        type: examType,
        period,
        className,
        maxMark,
        gradeSystem,
        thresholds,
        dM: Array.isArray(state.set.dM) ? state.set.dM : [],
      },
      subjects: activeSubjects.map((sub) => ({
        id: sub.id,
        name: sub.name,
        shortName: sub.shortName || sub.name.slice(0, 4).toUpperCase(),
        classes: sub.classes,
      })),
      stats: {
        totalStudents: rows.length,
        enrolledStudents: enrolledRows.length,
        classAverage: classAvg,
        passedCount,
        passRate: rows.length > 0 ? Number(((passedCount / rows.length) * 100).toFixed(1)) : 0,
      },
      rows,
      enrolledRows,
    });
  });

  // Authenticated Parent-Portal Preview Data (Super Admin for any school; Head Teacher / Teachers strictly for own school)
  // Returns ONLY officially Published exams and minimal student identifiers (no phone/email/internal remarks)
  app.get('/api/parent-portal/preview-data', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const allowedRoles = new Set(['super_admin', 'head_teacher', 'class_teacher', 'subject_teacher']);
    if (!allowedRoles.has(authUser.role)) {
      res.status(403).json({
        error: 'Huna ruhusa ya kufungua sehemu hii.',
      });
      return;
    }

    const reqSchoolId =
      typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';
    const targetSchoolId =
      authUser.role === 'super_admin' ? reqSchoolId : authUser.schoolId || '';

    if (!targetSchoolId || !isValidSchoolId(targetSchoolId)) {
      res.json({ publishedExams: [], students: [] });
      return;
    }
    if (authUser.role !== 'super_admin' && targetSchoolId !== authUser.schoolId) {
      res.status(403).json({ error: 'Huna ruhusa ya kuona taarifa za shule nyingine.' });
      return;
    }

    const school = readSchoolsIndex().find(
      (s) => s.id === targetSchoolId && (authUser.role === 'super_admin' || s.active !== false)
    );
    if (!school) {
      res.status(404).json({ error: 'Shule haikupatikana.' });
      return;
    }
    const state = readSchoolState(targetSchoolId);
    if (!state) {
      res.json({ publishedExams: [], students: [] });
      return;
    }

    const publishedExams = Object.entries(state.examStatuses || {})
      .filter(([examKey, rec]) => {
        if (rec?.status !== 'Published') return false;
        const examMarks = state.marks?.[examKey];
        if (!examMarks) return false;
        return Object.values(examMarks).some((subMap) =>
          subMap && Object.values(subMap).some((v) => typeof v === 'number' && Number.isFinite(v))
        );
      })
      .map(([examKey, rec]) => {
        const parts = examKey.split('|');
        return {
          key: examKey,
          year: Number(parts[0]) || state.set.mwaka || new Date().getFullYear(),
          type: parts[1] || '',
          period: parts[2] || '',
          className: parts[3] || '',
          publishedAt: rec?.updatedAt || '',
        };
      })
      .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));

    const publishedClasses = new Set(publishedExams.map((e) => e.className));
    const classOrder: Record<string, number> = {
      Awali: 0,
      I: 1,
      II: 2,
      III: 3,
      IV: 4,
      V: 5,
      VI: 6,
      VII: 7,
    };
    const students = (state.stu || [])
      .map((s) => ({
        name: s.n,
        className: s.c,
        regNo: s.regNo || '',
        gender: s.x,
        hasPublished: publishedClasses.has(s.c),
      }))
      .sort((a, b) => {
        const ca = classOrder[a.className] ?? 99;
        const cb = classOrder[b.className] ?? 99;
        if (ca !== cb) return ca - cb;
        if (a.className !== b.className) return a.className.localeCompare(b.className);
        if (a.regNo && b.regNo) return a.regNo.localeCompare(b.regNo, undefined, { numeric: true });
        if (a.regNo && !b.regNo) return -1;
        if (!a.regNo && b.regNo) return 1;
        return a.name.localeCompare(b.name);
      });

    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({
      school: {
        id: school.id,
        name: state.set.shule || school.name,
        region: state.set.mkoa || school.region,
        council: state.set.hal || school.council,
        ward: state.set.kata || school.ward || '',
      },
      publishedExams,
      students,
    });
  });

  // Authenticated Super Admin Overview for Parent Portal — ALL wards & ALL published exams (results & reports only)
  app.get('/api/parent-portal/admin-overview', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (authUser.role !== 'super_admin') {
      res.status(403).json({
        error: 'Sehemu hii ya kata zote ni kwa Admin Mkuu pekee.',
      });
      return;
    }

    const schoolsIndex = readSchoolsIndex().filter((s) => s.active !== false);
    const wardSet = new Set<string>();
    const publishedExams: Array<{
      schoolId: string;
      schoolName: string;
      ward: string;
      council: string;
      region: string;
      key: string;
      year: number;
      type: string;
      period: string;
      className: string;
      publishedAt: string;
      satCount: number;
    }> = [];

    for (const sch of schoolsIndex) {
      const state = readSchoolState(sch.id);
      const wardName = ((state?.set?.kata || sch.ward || '').trim() || 'Bila Kata').toUpperCase();
      wardSet.add(wardName);
      if (!state) continue;

      const schoolName = state.set.shule || sch.name;
      const council = state.set.hal || sch.council || '';
      const region = state.set.mkoa || sch.region || '';

      for (const [examKey, rec] of Object.entries(state.examStatuses || {})) {
        if (rec?.status !== 'Published') continue;
        const examMarks = state.marks?.[examKey];
        if (!examMarks) continue;
        const satCount = Object.values(examMarks).filter(
          (subMap) =>
            subMap && Object.values(subMap).some((v) => typeof v === 'number' && Number.isFinite(v))
        ).length;
        if (satCount === 0) continue;
        const parts = examKey.split('|');
        publishedExams.push({
          schoolId: sch.id,
          schoolName,
          ward: wardName,
          council,
          region,
          key: examKey,
          year: Number(parts[0]) || state.set.mwaka || new Date().getFullYear(),
          type: parts[1] || '',
          period: parts[2] || '',
          className: parts[3] || '',
          publishedAt: rec?.updatedAt || '',
          satCount,
        });
      }
    }

    publishedExams.sort((a, b) => {
      const wd = a.ward.localeCompare(b.ward);
      if (wd !== 0) return wd;
      return (b.publishedAt || '').localeCompare(a.publishedAt || '');
    });

    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({
      wards: Array.from(wardSet).sort((a, b) => a.localeCompare(b)),
      schoolsCount: schoolsIndex.length,
      publishedExams,
    });
  });

  // Public Parent Results lookup (by regNo OR schoolId + student regNo OR exact fullName + className; Published exams ONLY)
  app.get('/api/public/parent-results', (req, res) => {
    if (!checkPublicRateLimit(req.ip || '', 'parent-res', 30)) {
      res.status(429).json({ error: 'Maombi mengi mno. Tafadhali subiri dakika moja.' });
      return;
    }
    const schoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';
    const regNoRaw = typeof req.query.regNo === 'string' ? req.query.regNo.trim() : '';
    const className = typeof req.query.className === 'string' ? req.query.className.trim() : '';
    const studentNameRaw = typeof req.query.studentName === 'string' ? req.query.studentName.trim() : '';

    const normalizeKey = (v: string) =>
      v.toUpperCase().replace(/[^A-Z0-9]/g, '');
    const normalizeName = (v: string) =>
      v.toUpperCase().replace(/\s+/g, ' ').trim();

    const targetRegKey = regNoRaw ? normalizeKey(regNoRaw) : '';
    const targetNameKey = studentNameRaw ? normalizeName(studentNameRaw) : '';

    if (schoolId && !isValidSchoolId(schoolId)) {
      res.status(400).json({ error: 'Chagua shule sahihi kwanza.' });
      return;
    }

    if (!schoolId && targetRegKey.length < 4) {
      res.status(400).json({
        error: 'Weka namba sahihi ya mtihani au usajili ya mtoto (angalau herufi/namba 4).',
      });
      return;
    }

    if (schoolId && regNoRaw.length < 3 && !(studentNameRaw.length >= 4 && className)) {
      res.status(400).json({
        error: 'Weka namba ya usajili ya mwanafunzi, au chagua darasa na andika jina kamili la mtoto.',
      });
      return;
    }

    let matchedSchool: ReturnType<typeof readSchoolsIndex>[number] | undefined;
    let matchedState: ReturnType<typeof readSchoolState> | undefined;
    let matchedStudent:
      | NonNullable<ReturnType<typeof readSchoolState>>['stu'][number]
      | undefined;

    if (schoolId) {
      const school = readSchoolsIndex().find((s) => s.id === schoolId && s.active !== false);
      if (!school) {
        res.status(404).json({ error: 'Shule haikupatikana.' });
        return;
      }
      const state = readSchoolState(schoolId);
      if (!state) {
        res.status(404).json({ error: 'Shule haina matokeo yaliyohifadhiwa bado.' });
        return;
      }
      const resolvedMap = serverResolveAllStudentRegNos(
        state.stu || [],
        state.set?.regNo || school.regNo
      );
      const stu = (state.stu || []).find((s) => {
        const effReg = resolvedMap.get(s.id) || s.regNo || '';
        const normalizeClassMatch = (v: string) => {
          const upper = v.toUpperCase().trim();
          const isSec = /\b(KIDATO|FORM|F\s*[1-6]|F\s*[IV]+)\b/.test(upper);
          const core = upper
            .replace(/\b(KIDATO\s+CHA|FORM|DARASA\s+LA|STD|STANDARD)\b/g, '')
            .replace(/[^A-Z0-9]/g, '');
          return `${isSec ? 'S' : 'P'}:${core}`;
        };
        if (targetRegKey && s.regNo && normalizeKey(s.regNo) === targetRegKey) return true;
        if (targetRegKey && effReg && normalizeKey(effReg) === targetRegKey) return true;
        if (
          targetNameKey &&
          className &&
          normalizeClassMatch(s.c) === normalizeClassMatch(className) &&
          normalizeName(s.n) === targetNameKey
        ) {
          return true;
        }
        return false;
      });
      if (!stu) {
        res.status(404).json({
          error: 'Mwanafunzi mwenye taarifa hizo hakupatikana. Hakikisha namba ya usajili au jina na darasa ni sahihi.',
        });
        return;
      }
      matchedSchool = school;
      matchedState = state;
      matchedStudent = stu;
    } else {
      const activeSchools = readSchoolsIndex().filter((s) => s.active !== false);
      const hits: Array<{
        school: typeof activeSchools[number];
        state: NonNullable<ReturnType<typeof readSchoolState>>;
        stu: NonNullable<ReturnType<typeof readSchoolState>>['stu'][number];
      }> = [];
      for (const sch of activeSchools) {
        const st = readSchoolState(sch.id);
        if (!st) continue;
        const resolvedMap = serverResolveAllStudentRegNos(
          st.stu || [],
          st.set?.regNo || sch.regNo
        );
        const stu = (st.stu || []).find((s) => {
          const effReg = resolvedMap.get(s.id) || s.regNo || '';
          return (
            (s.regNo && normalizeKey(s.regNo) === targetRegKey) ||
            (effReg && normalizeKey(effReg) === targetRegKey)
          );
        });
        if (stu) {
          hits.push({ school: sch, state: st, stu });
        }
      }
      if (hits.length === 0) {
        res.status(404).json({
          error: 'Namba ya mtihani haikupatikana. Hakikisha umeandika namba sahihi ya mtoto wako.',
        });
        return;
      }
      if (hits.length > 1) {
        res.status(409).json({
          needSchool: true,
          error: 'Namba hii imepatikana kwenye shule zaidi ya moja. Tafadhali chagua shule ya mtoto wako.',
        });
        return;
      }
      matchedSchool = hits[0].school;
      matchedState = hits[0].state;
      matchedStudent = hits[0].stu;
    }

    const school = matchedSchool;
    const state = matchedState;

    const publishedSchoolExams = Object.entries(state.examStatuses || {})
      .filter(([examKey, rec]) => {
        if (rec?.status !== 'Published') return false;
        const examMarks = state.marks?.[examKey];
        if (!examMarks) return false;
        return Object.values(examMarks).some((subMap) =>
          subMap && Object.values(subMap).some((v) => typeof v === 'number' && Number.isFinite(v))
        );
      })
      .map(([examKey, rec]) => {
        const parts = examKey.split('|');
        return {
          key: examKey,
          year: Number(parts[0]) || state.set.mwaka || new Date().getFullYear(),
          type: parts[1] || '',
          period: parts[2] || '',
          className: parts[3] || '',
          publishedAt: rec?.updatedAt || '',
        };
      })
      .sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));

    const publishedReports = Object.keys(state.marks || {})
      .filter((ek) => {
        const parts = ek.split('|');
        if (parts[3] !== matchedStudent!.c) return false;
        const stStatus = state.examStatuses?.[ek]?.status;
        return stStatus === 'Published';
      })
      .map((ek) => buildPublicStudentReportPayload(school, state, matchedStudent!.id, ek))
      .filter((r): r is NonNullable<typeof r> => Boolean(r && r.summary.subjectsEntered > 0))
      .sort((a, b) => {
        if (b.exam.year !== a.exam.year) return b.exam.year - a.exam.year;
        return b.exam.key.localeCompare(a.exam.key);
      });

    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');

    if (publishedReports.length === 0) {
      res.json({
        found: true,
        published: false,
        schoolId: school.id,
        schoolName: state.set.shule || school.name,
        studentName: matchedStudent.n,
        className: matchedStudent.c,
        regNo: matchedStudent.regNo || regNoRaw,
        publishedSchoolExams,
        reports: [],
        message: 'Matokeo ya mtoto huyu bado hayajatangazwa rasmi na Mkuu wa Shule.',
      });
      return;
    }

    res.json({
      found: true,
      published: true,
      schoolId: school.id,
      schoolName: state.set.shule || school.name,
      studentName: matchedStudent.n,
      className: matchedStudent.c,
      regNo: matchedStudent.regNo || regNoRaw,
      publishedSchoolExams,
      reports: publishedReports,
    });
  });

  // Public anonymous aggregate telemetry ONLY (NO PII, school names, or identifiers)
  app.get('/api/public/telemetry', (_req, res) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json(getPublicTelemetry());
  });

  // Authenticated-only global Admin Support Contacts (visible inside the system only)
  app.get('/api/support-contacts', requireAuth, (_req, res) => {
    const effective = getEffectiveBranding();
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({
      phone: effective.supportPhone,
      whatsapp: effective.supportWhatsApp,
      email: effective.supportEmail,
      note: effective.supportNote,
    });
  });

  // Update global system name, logo, sidebar links visibility, support contacts & pre-rendered PWA icons (Super Admin only)
  app.put('/api/admin/branding', requireAuth, requireSuperAdmin, (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const existing = readBranding();

    const hasSystemName = 'systemName' in body;
    const hasSystemLogo = 'systemLogo' in body;
    const hasSidebarLinksEnabled = 'sidebarLinksEnabled' in body;
    const hasSupportPhone = 'supportPhone' in body;
    const hasSupportWhatsApp = 'supportWhatsApp' in body;
    const hasSupportEmail = 'supportEmail' in body;
    const hasSupportNote = 'supportNote' in body;

    if (hasSystemName && typeof body.systemName !== 'string') {
      res.status(400).json({ error: 'Jina la mfumo si sahihi.' });
      return;
    }
    if (hasSidebarLinksEnabled && typeof body.sidebarLinksEnabled !== 'boolean') {
      res.status(400).json({ error: 'Mpangilio wa kuonyesha viungo si sahihi.' });
      return;
    }
    if (
      (hasSupportPhone && typeof body.supportPhone !== 'string') ||
      (hasSupportWhatsApp && typeof body.supportWhatsApp !== 'string') ||
      (hasSupportEmail && typeof body.supportEmail !== 'string') ||
      (hasSupportNote && typeof body.supportNote !== 'string')
    ) {
      res.status(400).json({ error: 'Muundo wa taarifa za mawasiliano si sahihi.' });
      return;
    }

    const nextSystemName = hasSystemName
      ? sanitizeSystemName(body.systemName)
      : sanitizeSystemName(existing.systemName);
    const nextSidebarLinksEnabled = hasSidebarLinksEnabled
      ? (body.sidebarLinksEnabled as boolean)
      : existing.sidebarLinksEnabled !== false;

    const nextSupportPhone = hasSupportPhone
      ? sanitizeSupportPhoneField(body.supportPhone)
      : sanitizeSupportPhoneField(existing.supportPhone);
    const nextSupportWhatsApp = hasSupportWhatsApp
      ? sanitizeSupportPhoneField(body.supportWhatsApp)
      : sanitizeSupportPhoneField(existing.supportWhatsApp);
    const nextSupportEmail = hasSupportEmail
      ? sanitizeSupportEmailField(body.supportEmail)
      : sanitizeSupportEmailField(existing.supportEmail);
    const nextSupportNote = hasSupportNote
      ? sanitizeSupportNoteField(body.supportNote)
      : sanitizeSupportNoteField(existing.supportNote);

    if (hasSupportPhone && nextSupportPhone && !isValidPhoneNumber(nextSupportPhone)) {
      res.status(400).json({ error: 'Namba ya simu ya msaada lazima iwe na tarakimu 10 kamili (mfano: 0712345678).' });
      return;
    }
    if (hasSupportWhatsApp && nextSupportWhatsApp && !isValidPhoneNumber(nextSupportWhatsApp)) {
      res.status(400).json({ error: 'Namba ya WhatsApp lazima iwe na tarakimu 10 kamili (mfano: 0712345678).' });
      return;
    }
    if (hasSupportEmail && nextSupportEmail && !isValidEmail(nextSupportEmail)) {
      res.status(400).json({ error: 'Weka barua pepe sahihi ya msaada.' });
      return;
    }

    const systemLogo = hasSystemLogo
      ? typeof body.systemLogo === 'string'
        ? body.systemLogo.trim()
        : ''
      : existing.systemLogo || '';
    const pwaIcon192 = hasSystemLogo
      ? typeof body.pwaIcon192 === 'string'
        ? body.pwaIcon192.trim()
        : ''
      : existing.pwaIcon192 || '';
    const pwaIcon512 = hasSystemLogo
      ? typeof body.pwaIcon512 === 'string'
        ? body.pwaIcon512.trim()
        : ''
      : existing.pwaIcon512 || '';
    const pwaMaskable512 = hasSystemLogo
      ? typeof body.pwaMaskable512 === 'string'
        ? body.pwaMaskable512.trim()
        : ''
      : existing.pwaMaskable512 || '';
    const appleTouch180 = hasSystemLogo
      ? typeof body.appleTouch180 === 'string'
        ? body.appleTouch180.trim()
        : ''
      : existing.appleTouch180 || '';

    const dataUrls = hasSystemLogo
      ? [systemLogo, pwaIcon192, pwaIcon512, pwaMaskable512, appleTouch180].filter(Boolean)
      : [];
    if (dataUrls.some((val) => !val.startsWith('data:image/'))) {
      res.status(400).json({ error: 'Muundo wa logo si sahihi.' });
      return;
    }

    const nowIso = new Date().toISOString();
    if (hasSystemLogo && !systemLogo) {
      writeBranding({
        systemName: nextSystemName,
        systemLogo: '',
        sidebarLinksEnabled: nextSidebarLinksEnabled,
        supportPhone: nextSupportPhone,
        supportWhatsApp: nextSupportWhatsApp,
        supportEmail: nextSupportEmail,
        supportNote: nextSupportNote,
        logoHash: '',
        updatedAt: nowIso,
      });
      broadcastRealtimeEvent({
        type: 'branding_updated',
        clientId: req.get('x-client-id') || '',
      });
      res.json({
        ok: true,
        systemName: nextSystemName,
        systemLogo: '',
        sidebarLinksEnabled: nextSidebarLinksEnabled,
        supportPhone: nextSupportPhone,
        supportWhatsApp: nextSupportWhatsApp,
        supportEmail: nextSupportEmail,
        supportNote: nextSupportNote,
        logoHash: '',
        hasPreRenderedIcons: false,
      });
      return;
    }

    const logoHash = systemLogo
      ? hasSystemLogo
        ? computeLogoHash(systemLogo)
        : existing.logoHash || computeLogoHash(systemLogo)
      : '';
    const nextRecord: StoredBranding = {
      systemName: nextSystemName,
      systemLogo,
      sidebarLinksEnabled: nextSidebarLinksEnabled,
      supportPhone: nextSupportPhone,
      supportWhatsApp: nextSupportWhatsApp,
      supportEmail: nextSupportEmail,
      supportNote: nextSupportNote,
      pwaIcon192: pwaIcon192 || undefined,
      pwaIcon512: pwaIcon512 || undefined,
      pwaMaskable512: pwaMaskable512 || undefined,
      appleTouch180: appleTouch180 || undefined,
      logoHash,
      updatedAt: nowIso,
    };
    writeBranding(nextRecord);
    broadcastRealtimeEvent({
      type: 'branding_updated',
      clientId: req.get('x-client-id') || '',
    });
    const effectiveAfter = getEffectiveBranding();
    res.json({
      ok: true,
      systemName: effectiveAfter.systemName,
      systemLogo: effectiveAfter.systemLogo,
      sidebarLinksEnabled: effectiveAfter.sidebarLinksEnabled,
      supportPhone: effectiveAfter.supportPhone,
      supportWhatsApp: effectiveAfter.supportWhatsApp,
      supportEmail: effectiveAfter.supportEmail,
      supportNote: effectiveAfter.supportNote,
      logoHash: effectiveAfter.logoHash,
      hasPreRenderedIcons: effectiveAfter.hasPreRenderedIcons,
    });
  });

  // Dynamic PWA Icon Endpoints (serves custom uploaded logo as real HTTPS PNG URLs)
  const serveDynamicPwaIcon = (
    variant: '192' | '512' | 'maskable-512' | 'apple-touch-180',
    req: Request,
    res: Response,
    fallbackStaticFile?: string,
    next?: NextFunction
  ) => {
    const effective = getEffectiveBranding();
    if (!effective.systemLogo) {
      if (next) {
        next();
        return;
      }
      if (fallbackStaticFile) {
        const publicPath = path.resolve(process.cwd(), 'public', fallbackStaticFile);
        if (fs.existsSync(publicPath)) {
          res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          res.sendFile(publicPath);
          return;
        }
      }
      res.status(404).end();
      return;
    }

    const preferredDataUrl =
      variant === '192'
        ? effective.pwaIcon192 || effective.systemLogo
        : variant === '512'
        ? effective.pwaIcon512 || effective.systemLogo
        : variant === 'maskable-512'
        ? effective.pwaMaskable512 || effective.pwaIcon512 || effective.systemLogo
        : effective.appleTouch180 || effective.pwaIcon192 || effective.systemLogo;

    const parsed = parseImageDataUrl(preferredDataUrl) || parseImageDataUrl(effective.systemLogo);
    if (!parsed) {
      if (next) {
        next();
        return;
      }
      res.status(404).end();
      return;
    }

    const vQuery = typeof req.query?.v === 'string' ? req.query.v : '';
    if (vQuery && vQuery === effective.logoHash) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    } else {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    }
    res.setHeader('Content-Type', parsed.mime);
    res.send(parsed.buffer);
  };

  app.get('/api/pwa-icon/192.png', (req, res) => {
    serveDynamicPwaIcon('192', req, res, 'pwa-192x192.png');
  });
  app.get('/api/pwa-icon/512.png', (req, res) => {
    serveDynamicPwaIcon('512', req, res, 'pwa-512x512.png');
  });
  app.get('/api/pwa-icon/maskable-512.png', (req, res) => {
    serveDynamicPwaIcon('maskable-512', req, res, 'pwa-maskable-512x512.png');
  });
  app.get('/api/pwa-icon/apple-touch-180.png', (req, res) => {
    serveDynamicPwaIcon('apple-touch-180', req, res, 'apple-touch-icon.png');
  });

  // Override static icon routes only when a custom branding logo is active
  app.get('/pwa-192x192.png', (req, res, next) => {
    serveDynamicPwaIcon('192', req, res, undefined, next);
  });
  app.get('/pwa-512x512.png', (req, res, next) => {
    serveDynamicPwaIcon('512', req, res, undefined, next);
  });
  app.get('/pwa-maskable-512x512.png', (req, res, next) => {
    serveDynamicPwaIcon('maskable-512', req, res, undefined, next);
  });
  app.get('/apple-touch-icon.png', (req, res, next) => {
    serveDynamicPwaIcon('apple-touch-180', req, res, undefined, next);
  });

  // Dynamic Web App Manifest so Android WebAPK & desktop PWA installers always see the current logo
  const serveDynamicManifest = (_req: Request, res: Response) => {
    const effective = getEffectiveBranding();
    let icons: Array<{ src: string; sizes: string; type: string; purpose: string }>;

    if (effective.systemLogo && effective.logoHash) {
      const v = effective.logoHash;
      if (effective.hasPreRenderedIcons) {
        icons = [
          {
            src: `/api/pwa-icon/192.png?v=${v}`,
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: `/api/pwa-icon/512.png?v=${v}`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: `/api/pwa-icon/maskable-512.png?v=${v}`,
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ];
      } else {
        const parsed = parseImageDataUrl(effective.systemLogo);
        const dim =
          parsed?.width && parsed?.height ? `${parsed.width}x${parsed.height}` : '256x256';
        const mime = parsed?.mime || 'image/png';
        icons = [
          {
            src: `/api/pwa-icon/192.png?v=${v}`,
            sizes: dim,
            type: mime,
            purpose: 'any',
          },
          {
            src: `/api/pwa-icon/512.png?v=${v}`,
            sizes: dim,
            type: mime,
            purpose: 'any',
          },
        ];
      }
    } else {
      icons = [
        {
          src: '/pwa-192x192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/pwa-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any',
        },
        {
          src: '/pwa-maskable-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ];
    }

    const appShortName = effective.systemName || DEFAULT_SYSTEM_NAME;
    const appLongName =
      appShortName === DEFAULT_SYSTEM_NAME
        ? 'ROBEMA MFUMO — Mfumo wa Matokeo ya Shule'
        : appShortName;

    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({
      id: '/',
      name: appLongName,
      short_name: appShortName,
      description:
        'Mfumo wa kisasa wa usimamizi wa mitihani, alama, tathmini ya ufaulu, na ripoti za wanafunzi.',
      theme_color: '#061816',
      background_color: '#061816',
      display: 'standalone',
      orientation: 'any',
      start_url: '/',
      scope: '/',
      icons,
      screenshots: [
        {
          src: '/og-share.png',
          sizes: '1200x630',
          type: 'image/png',
          form_factor: 'wide',
          label: appLongName,
        },
      ],
    });
  };

  app.get('/manifest.webmanifest', serveDynamicManifest);
  app.get('/manifest.json', serveDynamicManifest);

  // ================= SUPER ADMIN: PERSISTENT VAULT EXPORT & RESTORE =================
  function applyVaultRestorePayload(
    body: Record<string, unknown>,
    options?: {
      mode?: 'replace' | 'merge_missing' | 'merge_newest';
      allowAdminOverwrite?: boolean;
    }
  ) {
    const rawMode = options?.mode ?? body?.mode;
    const mode: 'replace' | 'merge_missing' | 'merge_newest' =
      rawMode === 'replace'
        ? 'replace'
        : rawMode === 'merge_newest'
          ? 'merge_newest'
          : 'merge_missing';

    const tsMs = (v: unknown): number => {
      if (typeof v !== 'string' || !v.trim()) return 0;
      const ms = Date.parse(v);
      return Number.isFinite(ms) ? ms : 0;
    };

    const incomingSchools = Array.isArray(body?.schools) ? body.schools : [];
    const incomingUsers = Array.isArray(body?.users) ? body.users : [];
    const incomingDeletedSchoolIds = Array.isArray(body?.deletedSchoolIds)
      ? body.deletedSchoolIds.filter((id): id is string => typeof id === 'string' && isValidSchoolId(id))
      : [];
    const permanentDeletedSet = new Set<string>([
      ...readPermanentDeletedSchoolIds(),
      ...incomingDeletedSchoolIds,
    ]);
    const trashedIdsSet = new Set<string>(readTrashedSchools().map((t) => t.school.id));
    const incomingStates =
      body?.schoolStates && typeof body.schoolStates === 'object'
        ? (body.schoolStates as Record<string, SchoolStatePayload>)
        : {};
    const incomingBranding =
      body?.branding && typeof body.branding === 'object'
        ? (body.branding as StoredBranding)
        : undefined;
    const incomingAdminAuth =
      body?.adminAuth && typeof body.adminAuth === 'object'
        ? (body.adminAuth as Partial<StoredAdminAuth>)
        : undefined;

    const existingSchools = mode === 'replace' ? [] : readSchoolsIndex();
    const schoolMap = new Map<string, SchoolRecord>();
    for (const s of existingSchools) {
      if (permanentDeletedSet.has(s.id)) continue;
      schoolMap.set(s.id, s);
    }

    let restoredSchools = 0;
    let updatedSchools = 0;
    let updatedStates = 0;
    const handledStateIds = new Set<string>();
    const nowIso = new Date().toISOString();

    for (const raw of incomingSchools) {
      if (!raw || typeof raw !== 'object') continue;
      const r = raw as Partial<SchoolRecord>;
      if (typeof r.id !== 'string' || !isValidSchoolId(r.id)) continue;
      if (typeof r.name !== 'string' || r.name.trim().length < 2) continue;
      if (permanentDeletedSet.has(r.id)) continue;
      if (mode !== 'replace' && trashedIdsSet.has(r.id)) continue;

      if (!schoolMap.has(r.id)) {
        const matchingState = incomingStates[r.id];
        const stateKata =
          matchingState && typeof matchingState === 'object' && typeof matchingState.set?.kata === 'string'
            ? matchingState.set.kata.trim()
            : '';
        const cleanSchool: SchoolRecord = {
          id: r.id,
          name: r.name.trim(),
          council: typeof r.council === 'string' ? r.council.trim() : '',
          region: typeof r.region === 'string' ? r.region.trim() : '',
          ward: typeof r.ward === 'string' && r.ward.trim() ? r.ward.trim() : stateKata,
          regNo: typeof r.regNo === 'string' ? r.regNo.trim() : '',
          headPhone: typeof r.headPhone === 'string' ? normalizePhoneInput(r.headPhone) : '',
          active: typeof r.active === 'boolean' ? r.active : true,
          createdAt: typeof r.createdAt === 'string' ? r.createdAt : nowIso,
          updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : nowIso,
        };
        schoolMap.set(r.id, cleanSchool);
        restoredSchools++;

        if (matchingState && typeof matchingState === 'object' && matchingState.set) {
          writeSchoolState(r.id, matchingState);
          handledStateIds.add(r.id);
        } else if (!readSchoolState(r.id)) {
          writeSchoolState(r.id, createInitialSchoolState(cleanSchool));
          handledStateIds.add(r.id);
        }
      } else {
        if (mode === 'merge_newest') {
          const existingSch = schoolMap.get(r.id)!;
          if (tsMs(r.updatedAt) > tsMs(existingSch.updatedAt)) {
            schoolMap.set(r.id, {
              ...existingSch,
              name: r.name.trim(),
              council: typeof r.council === 'string' ? r.council.trim() : existingSch.council,
              region: typeof r.region === 'string' ? r.region.trim() : existingSch.region,
              ward: typeof r.ward === 'string' ? r.ward.trim() : existingSch.ward,
              regNo: typeof r.regNo === 'string' ? r.regNo.trim() : existingSch.regNo,
              headPhone:
                typeof r.headPhone === 'string'
                  ? normalizePhoneInput(r.headPhone)
                  : existingSch.headPhone || '',
              active: typeof r.active === 'boolean' ? r.active : existingSch.active,
              updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : nowIso,
            });
            updatedSchools++;
          }
        }

        const matchingState = incomingStates[r.id];
        if (matchingState && typeof matchingState === 'object' && matchingState.set) {
          handledStateIds.add(r.id);
          if (mode === 'replace') {
            writeSchoolState(r.id, matchingState);
            updatedStates++;
          } else {
            const currState = readSchoolState(r.id);
            const currEmpty =
              !currState ||
              ((currState.stu?.length ?? 0) === 0 &&
                (currState.subj?.length ?? 0) === 0 &&
                Object.keys(currState.marks || {}).length === 0);
            const incomingHasData =
              (matchingState.stu?.length ?? 0) > 0 ||
              (matchingState.subj?.length ?? 0) > 0 ||
              Object.keys(matchingState.marks || {}).length > 0;
            const incomingIsNewer =
              mode === 'merge_newest' &&
              tsMs(matchingState.lastSaved) > tsMs(currState?.lastSaved);
            if ((currEmpty && incomingHasData) || incomingIsNewer) {
              writeSchoolState(r.id, matchingState);
              updatedStates++;
            }
          }
        }
      }
    }

    if (mode === 'merge_newest') {
      for (const [sid, matchingState] of Object.entries(incomingStates)) {
        if (handledStateIds.has(sid) || !schoolMap.has(sid)) continue;
        if (!matchingState || typeof matchingState !== 'object' || !matchingState.set) continue;
        const currState = readSchoolState(sid);
        if (tsMs(matchingState.lastSaved) > tsMs(currState?.lastSaved)) {
          writeSchoolState(sid, matchingState);
          updatedStates++;
        }
      }
    }

    const finalSchools = Array.from(schoolMap.values());
    writeSchoolsIndex(finalSchools);
    const validSchoolIds = new Set(finalSchools.map((s) => s.id));

    const isHex = (v: unknown): v is string =>
      typeof v === 'string' && v.length >= 16 && /^[a-f0-9]+$/i.test(v);

    let updatedAdminAuth = false;
    const currentEnvCreds = getEnvCredentials();
    if (
      (!currentEnvCreds || Boolean(incomingAdminAuth?.overrodeEnv)) &&
      incomingAdminAuth &&
      typeof incomingAdminAuth.username === 'string' &&
      isValidAdminUsername(incomingAdminAuth.username.trim().toLowerCase()) &&
      isHex(incomingAdminAuth.salt) &&
      incomingAdminAuth.salt.length <= 128 &&
      isHex(incomingAdminAuth.passwordHash) &&
      incomingAdminAuth.passwordHash.length <= 256
    ) {
      const cleanAdminUser = incomingAdminAuth.username.trim().toLowerCase();
      const currAdmin = readStoredAdmin();
      const changed =
        !currAdmin ||
        currAdmin.username.toLowerCase() !== cleanAdminUser ||
        currAdmin.salt !== incomingAdminAuth.salt ||
        currAdmin.passwordHash !== incomingAdminAuth.passwordHash;
      const shouldWriteAdmin =
        !currAdmin ||
        (changed &&
          (Boolean(options?.allowAdminOverwrite) ||
            mode === 'replace' ||
            (mode === 'merge_newest' &&
              tsMs(incomingAdminAuth.updatedAt) > tsMs(currAdmin.updatedAt))));
      if (shouldWriteAdmin) {
        writeStoredAdmin({
          username: cleanAdminUser,
          salt: incomingAdminAuth.salt,
          passwordHash: incomingAdminAuth.passwordHash,
          updatedAt:
            typeof incomingAdminAuth.updatedAt === 'string' ? incomingAdminAuth.updatedAt : nowIso,
          ...(currentEnvCreds
            ? {
                overrodeEnv: true,
                envFingerprint: computeEnvFingerprint(currentEnvCreds),
              }
            : {}),
        });
        updatedAdminAuth = true;
      }
    }

    const existingUsers = mode === 'replace' ? [] : readUsers();
    const userMap = new Map<string, StaffUserRecord>();
    const usernameOwnerMap = new Map<string, string>();
    const reservedAdminUsernames = new Set<string>();
    const storedAdmin = readStoredAdmin();
    if (storedAdmin) reservedAdminUsernames.add(storedAdmin.username.toLowerCase());
    const envCreds = getEnvCredentials();
    if (envCreds) reservedAdminUsernames.add(envCreds.username.toLowerCase());

    for (const u of existingUsers) {
      userMap.set(u.id, u);
      usernameOwnerMap.set(u.username.toLowerCase(), u.id);
    }

    let restoredUsers = 0;
    let updatedUsers = 0;

    for (const raw of incomingUsers) {
      if (!raw || typeof raw !== 'object') continue;
      const u = raw as Partial<StaffUserRecord>;
      if (typeof u.id !== 'string' || !/^usr_[a-f0-9]{6,32}$/i.test(u.id)) continue;
      if (typeof u.schoolId !== 'string' || !validSchoolIds.has(u.schoolId)) continue;
      if (typeof u.username !== 'string' || u.username.trim().length < 3) continue;
      if (!['head_teacher', 'class_teacher', 'subject_teacher'].includes(String(u.role))) continue;
      if (!isHex(u.salt) || !isHex(u.passwordHash)) continue;

      const cleanUsername = u.username.trim();
      const lowerUsername = cleanUsername.toLowerCase();
      if (reservedAdminUsernames.has(lowerUsername)) continue;

      const existingOwnerId = usernameOwnerMap.get(lowerUsername);
      const role = u.role as StaffRole;

      if (!userMap.has(u.id) && !existingOwnerId) {
        const cleanUser: StaffUserRecord = {
          id: u.id,
          schoolId: u.schoolId,
          username: cleanUsername,
          fullName: typeof u.fullName === 'string' && u.fullName.trim() ? u.fullName.trim() : cleanUsername,
          phone: typeof u.phone === 'string' ? normalizePhoneInput(u.phone) : '',
          role,
          assignedClasses:
            role === 'head_teacher'
              ? [...VALID_CLASSES]
              : role === 'subject_teacher'
                ? mergeClassesWithHomeroom(
                    sanitizeClasses(u.assignedClasses),
                    sanitizeClasses((u as Record<string, unknown>).homeroomClasses)
                  )
                : sanitizeClasses(u.assignedClasses),
          assignedSubjects: role === 'subject_teacher' ? sanitizeSubjectIds(u.assignedSubjects) : [],
          subjectAssignments:
            role === 'subject_teacher' ? sanitizeSubjectAssignments((u as Record<string, unknown>).subjectAssignments) : undefined,
          homeroomClasses:
            role === 'subject_teacher' || role === 'head_teacher'
              ? sanitizeClasses((u as Record<string, unknown>).homeroomClasses)
              : undefined,
          canEnterMarks: Boolean(u.canEnterMarks),
          mustChangePassword: Boolean(u.mustChangePassword),
          active: typeof u.active === 'boolean' ? u.active : true,
          salt: u.salt,
          passwordHash: u.passwordHash,
          createdAt: typeof u.createdAt === 'string' ? u.createdAt : nowIso,
          updatedAt: typeof u.updatedAt === 'string' ? u.updatedAt : nowIso,
        };
        userMap.set(u.id, cleanUser);
        usernameOwnerMap.set(lowerUsername, u.id);
        restoredUsers++;
      } else if (mode === 'merge_newest' && userMap.has(u.id)) {
        const existingUser = userMap.get(u.id)!;
        if ((!existingOwnerId || existingOwnerId === u.id) && tsMs(u.updatedAt) > tsMs(existingUser.updatedAt)) {
          usernameOwnerMap.delete(existingUser.username.toLowerCase());
          const updatedUser: StaffUserRecord = {
            id: u.id,
            schoolId: u.schoolId,
            username: cleanUsername,
            fullName: typeof u.fullName === 'string' && u.fullName.trim() ? u.fullName.trim() : cleanUsername,
            phone:
              typeof u.phone === 'string'
                ? normalizePhoneInput(u.phone)
                : existingUser.phone || '',
            role,
            assignedClasses:
              role === 'head_teacher'
                ? [...VALID_CLASSES]
                : role === 'subject_teacher'
                  ? mergeClassesWithHomeroom(
                      sanitizeClasses(u.assignedClasses),
                      sanitizeClasses((u as Record<string, unknown>).homeroomClasses)
                    )
                  : sanitizeClasses(u.assignedClasses),
            assignedSubjects: role === 'subject_teacher' ? sanitizeSubjectIds(u.assignedSubjects) : [],
            subjectAssignments:
              role === 'subject_teacher' ? sanitizeSubjectAssignments((u as Record<string, unknown>).subjectAssignments) : undefined,
            homeroomClasses:
              role === 'subject_teacher' || role === 'head_teacher'
                ? sanitizeClasses((u as Record<string, unknown>).homeroomClasses)
                : undefined,
            canEnterMarks: Boolean(u.canEnterMarks),
            mustChangePassword:
              typeof u.mustChangePassword === 'boolean'
                ? u.mustChangePassword
                : Boolean(existingUser.mustChangePassword),
            active: typeof u.active === 'boolean' ? u.active : true,
            salt: u.salt,
            passwordHash: u.passwordHash,
            createdAt: existingUser.createdAt,
            updatedAt: typeof u.updatedAt === 'string' ? u.updatedAt : nowIso,
          };
          userMap.set(u.id, updatedUser);
          usernameOwnerMap.set(lowerUsername, u.id);
          updatedUsers++;
        }
      }
    }

    writeUsers(Array.from(userMap.values()));

    let updatedBranding = false;
    if (
      incomingBranding &&
      (typeof incomingBranding.systemLogo === 'string' ||
        typeof incomingBranding.systemName === 'string' ||
        typeof incomingBranding.sidebarLinksEnabled === 'boolean' ||
        typeof incomingBranding.supportPhone === 'string' ||
        typeof incomingBranding.supportWhatsApp === 'string' ||
        typeof incomingBranding.supportEmail === 'string' ||
        typeof incomingBranding.supportNote === 'string')
    ) {
      const currBranding = readBranding();
      const rawLogo =
        typeof incomingBranding.systemLogo === 'string'
          ? incomingBranding.systemLogo
          : currBranding.systemLogo || '';
      const incomingIsCustom = rawLogo.startsWith('data:image/');
      const incomingIsReset = incomingBranding.systemLogo === '';
      const hasNameChange =
        typeof incomingBranding.systemName === 'string' &&
        sanitizeSystemName(incomingBranding.systemName) !==
          sanitizeSystemName(currBranding.systemName);
      const hasLinksToggleChange =
        typeof incomingBranding.sidebarLinksEnabled === 'boolean' &&
        incomingBranding.sidebarLinksEnabled !== (currBranding.sidebarLinksEnabled !== false);
      const hasSupportChange =
        (typeof incomingBranding.supportPhone === 'string' &&
          sanitizeSupportPhoneField(incomingBranding.supportPhone) !==
            sanitizeSupportPhoneField(currBranding.supportPhone)) ||
        (typeof incomingBranding.supportWhatsApp === 'string' &&
          sanitizeSupportPhoneField(incomingBranding.supportWhatsApp) !==
            sanitizeSupportPhoneField(currBranding.supportWhatsApp)) ||
        (typeof incomingBranding.supportEmail === 'string' &&
          sanitizeSupportEmailField(incomingBranding.supportEmail) !==
            sanitizeSupportEmailField(currBranding.supportEmail)) ||
        (typeof incomingBranding.supportNote === 'string' &&
          sanitizeSupportNoteField(incomingBranding.supportNote) !==
            sanitizeSupportNoteField(currBranding.supportNote));

      if (incomingIsCustom || incomingIsReset || hasNameChange || hasLinksToggleChange || hasSupportChange) {
        const incomingMs = tsMs(incomingBranding.updatedAt);
        const currMs = tsMs(currBranding.updatedAt);
        const hasNoLocalBranding =
          !currBranding.systemLogo &&
          !currBranding.systemName &&
          currBranding.sidebarLinksEnabled === undefined &&
          !currBranding.supportPhone &&
          !currBranding.supportWhatsApp &&
          !currBranding.supportEmail &&
          !currBranding.supportNote &&
          !currBranding.updatedAt;
        const shouldUpdateBranding =
          mode === 'replace' ||
          ((incomingIsCustom || hasNameChange || hasLinksToggleChange || hasSupportChange) && hasNoLocalBranding) ||
          (mode === 'merge_newest' && incomingMs > currMs);

        if (shouldUpdateBranding) {
          const nextName =
            typeof incomingBranding.systemName === 'string'
              ? sanitizeSystemName(incomingBranding.systemName)
              : sanitizeSystemName(currBranding.systemName);
          const nextLinksEnabled =
            typeof incomingBranding.sidebarLinksEnabled === 'boolean'
              ? incomingBranding.sidebarLinksEnabled
              : currBranding.sidebarLinksEnabled !== false;
          const nextSupportPhone =
            typeof incomingBranding.supportPhone === 'string'
              ? sanitizeSupportPhoneField(incomingBranding.supportPhone)
              : sanitizeSupportPhoneField(currBranding.supportPhone);
          const nextSupportWhatsApp =
            typeof incomingBranding.supportWhatsApp === 'string'
              ? sanitizeSupportPhoneField(incomingBranding.supportWhatsApp)
              : sanitizeSupportPhoneField(currBranding.supportWhatsApp);
          const nextSupportEmail =
            typeof incomingBranding.supportEmail === 'string'
              ? sanitizeSupportEmailField(incomingBranding.supportEmail)
              : sanitizeSupportEmailField(currBranding.supportEmail);
          const nextSupportNote =
            typeof incomingBranding.supportNote === 'string'
              ? sanitizeSupportNoteField(incomingBranding.supportNote)
              : sanitizeSupportNoteField(currBranding.supportNote);

          if (incomingIsCustom) {
            const incomingHash =
              (typeof incomingBranding.logoHash === 'string' && incomingBranding.logoHash) ||
              computeLogoHash(rawLogo);
            const sameLogo = currBranding.systemLogo === rawLogo;
            writeBranding({
              systemName: nextName,
              systemLogo: rawLogo,
              sidebarLinksEnabled: nextLinksEnabled,
              supportPhone: nextSupportPhone,
              supportWhatsApp: nextSupportWhatsApp,
              supportEmail: nextSupportEmail,
              supportNote: nextSupportNote,
              logoHash: incomingHash,
              pwaIcon192:
                incomingBranding.pwaIcon192 || (sameLogo ? currBranding.pwaIcon192 : undefined),
              pwaIcon512:
                incomingBranding.pwaIcon512 || (sameLogo ? currBranding.pwaIcon512 : undefined),
              pwaMaskable512:
                incomingBranding.pwaMaskable512 ||
                (sameLogo ? currBranding.pwaMaskable512 : undefined),
              appleTouch180:
                incomingBranding.appleTouch180 ||
                (sameLogo ? currBranding.appleTouch180 : undefined),
              updatedAt:
                typeof incomingBranding.updatedAt === 'string' ? incomingBranding.updatedAt : nowIso,
            });
          } else {
            writeBranding({
              systemName: nextName,
              systemLogo: '',
              sidebarLinksEnabled: nextLinksEnabled,
              supportPhone: nextSupportPhone,
              supportWhatsApp: nextSupportWhatsApp,
              supportEmail: nextSupportEmail,
              supportNote: nextSupportNote,
              logoHash: '',
              updatedAt:
                typeof incomingBranding.updatedAt === 'string' ? incomingBranding.updatedAt : nowIso,
            });
          }
          updatedBranding = true;
        }
      }
    }

    let updatedGlobalSettings = false;
    const incomingGlobal =
      body?.globalSettings && typeof body.globalSettings === 'object'
        ? (body.globalSettings as Partial<GlobalSystemSettingsRecord>)
        : undefined;
    if (incomingGlobal) {
      const currGlobal = readGlobalSettings();
      const shouldUpdateGlobal =
        mode === 'replace' ||
        (mode === 'merge_newest' && tsMs(incomingGlobal.updatedAt) > tsMs(currGlobal.updatedAt));
      if (shouldUpdateGlobal) {
        const validExamSet = new Set<string>(VALID_EXAM_TYPES);
        const enabled = Array.isArray(incomingGlobal.enabledExamTypes)
          ? Array.from(
              new Set(
                incomingGlobal.enabledExamTypes.filter(
                  (e): e is ExamTypeKey => typeof e === 'string' && validExamSet.has(e)
                )
              )
            )
          : currGlobal.enabledExamTypes;
        writeGlobalSettings({
          maxMark: incomingGlobal.maxMark === 100 ? 100 : incomingGlobal.maxMark === 50 ? 50 : currGlobal.maxMark,
          gradeSystem:
            incomingGlobal.gradeSystem === 'A-F'
              ? 'A-F'
              : incomingGlobal.gradeSystem === 'A-E'
                ? 'A-E'
                : currGlobal.gradeSystem,
          thresholds50: sanitizeThresholds(incomingGlobal.thresholds50, currGlobal.thresholds50),
          thresholds100: sanitizeThresholds(incomingGlobal.thresholds100, currGlobal.thresholds100),
          enabledExamTypes: enabled.length > 0 ? enabled : currGlobal.enabledExamTypes,
          allowHeadTeacherSms:
            typeof incomingGlobal.allowHeadTeacherSms === 'boolean'
              ? incomingGlobal.allowHeadTeacherSms
              : Boolean(currGlobal.allowHeadTeacherSms),
          allowExamWeighting:
            typeof incomingGlobal.allowExamWeighting === 'boolean'
              ? incomingGlobal.allowExamWeighting
              : Boolean(currGlobal.allowExamWeighting),
          allowHeadTeacherAnnouncements:
            typeof incomingGlobal.allowHeadTeacherAnnouncements === 'boolean'
              ? incomingGlobal.allowHeadTeacherAnnouncements
              : Boolean(currGlobal.allowHeadTeacherAnnouncements),
          updatedAt: typeof incomingGlobal.updatedAt === 'string' ? incomingGlobal.updatedAt : nowIso,
          updatedBy: typeof incomingGlobal.updatedBy === 'string' ? incomingGlobal.updatedBy : currGlobal.updatedBy,
        });
        updatedGlobalSettings = true;
      }
    }

    return {
      restoredSchools,
      restoredUsers,
      updatedSchools,
      updatedStates,
      updatedUsers,
      updatedBranding,
      updatedAdminAuth,
      updatedGlobalSettings,
    };
  }

  app.get('/api/admin/vault-export', requireAuth, requireSuperAdmin, (_req, res) => {
    const adminAuth = getEffectiveStoredAdmin() || (!getEnvCredentials() ? readStoredAdmin() || undefined : undefined);
    const branding = readBranding();
    const globalSettings = readGlobalSettings();
    const schools = readSchoolsIndex();
    const users = readUsers();
    const schoolStates: Record<string, SchoolStatePayload> = {};
    for (const sch of schools) {
      const state = readSchoolState(sch.id);
      if (state) {
        schoolStates[sch.id] = state;
      }
    }
    const deletedSchoolIds = readPermanentDeletedSchoolIds();
    res.json({
      version: 1,
      exportedAt: new Date().toISOString(),
      ...(adminAuth ? { adminAuth } : {}),
      branding,
      globalSettings,
      schools,
      users,
      schoolStates,
      deletedSchoolIds,
    });
  });

  app.post('/api/admin/cloud-owner', requireAuth, requireSuperAdmin, (req, res) => {
    const uid = typeof req.body?.uid === 'string' ? req.body.uid.trim() : '';
    const email = typeof req.body?.email === 'string' ? normalizeEmailInput(req.body.email) : '';
    if (!uid || uid.length > 128 || !isValidEmail(email)) {
      res.status(400).json({ error: 'Taarifa za mmiliki wa wingu si sahihi.' });
      return;
    }
    if (!isPrimarySystemOwnerEmail(email)) {
      res.status(403).json({
        error: `Mwenye mfumo aliyeidhinishwa ni ${PRIMARY_SYSTEM_OWNER_EMAIL} pekee.`,
      });
      return;
    }
    writeCloudOwner({
      uid,
      email,
      linkedAt: new Date().toISOString(),
    });
    res.json({ ok: true, ownerEmail: PRIMARY_SYSTEM_OWNER_EMAIL });
  });

  app.post('/api/admin/vault-restore', requireAuth, requireSuperAdmin, (req, res) => {
    const result = applyVaultRestorePayload((req.body || {}) as Record<string, unknown>);
    const clientId = req.get('x-client-id') || '';
    if (result.updatedBranding) {
      broadcastRealtimeEvent({ type: 'branding_updated', clientId });
    }
    if (result.updatedGlobalSettings) {
      broadcastRealtimeEvent({ type: 'global_settings_updated', clientId });
    }
    if (result.restoredSchools > 0 || result.updatedSchools > 0 || result.updatedStates > 0 || result.restoredUsers > 0 || result.updatedUsers > 0) {
      broadcastRealtimeEvent({ type: 'schools_updated', clientId });
    }
    res.json({
      ok: true,
      ...result,
    });
  });

  app.get('/api/admin/sync-status', requireAuth, requireSuperAdmin, (_req, res) => {
    res.json({ status: readCloudSyncStatus() });
  });

  app.post('/api/admin/sync-ack', requireAuth, requireSuperAdmin, (req, res) => {
    const syncedAt = typeof req.body?.syncedAt === 'string' ? req.body.syncedAt : undefined;
    const status = acknowledgeCloudSync(syncedAt);
    res.json({ ok: true, status });
  });

  app.get('/api/audit-logs', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (authUser.role !== 'super_admin' && authUser.role !== 'head_teacher') {
      res.status(403).json({ error: 'Ruhusa ya kuona kumbukumbu za mabadiliko ni ya Admin Mkuu au Mkuu wa Shule pekee.' });
      return;
    }

    const reqSchoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId.trim() : '';
    const reqCategory = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const rawLimit = Number(req.query.limit);
    const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(250, Math.floor(rawLimit)) : 100;

    const allSchools = readSchoolsIndex();
    const schoolNameMap = new Map(allSchools.map((s) => [s.id, s.name]));

    let combined: ServerAuditLogEntry[] = [];
    if (authUser.role === 'head_teacher') {
      if (!authUser.schoolId) {
        res.json({ entries: [] });
        return;
      }
      combined = readAuditLogEntries(authUser.schoolId);
    } else if (reqSchoolId && isValidSchoolId(reqSchoolId)) {
      combined = readAuditLogEntries(reqSchoolId);
    } else if (reqSchoolId === '_global') {
      combined = readAuditLogEntries('_global');
    } else {
      combined = [...readAuditLogEntries('_global')];
      for (const s of allSchools) {
        combined.push(...readAuditLogEntries(s.id));
      }
      combined.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
    }

    const filtered = combined
      .filter((entry) => {
        if (reqCategory && reqCategory !== 'all' && entry.category !== reqCategory) return false;
        if (search) {
          const hay = [
            entry.summary,
            entry.actorName,
            entry.actorUsername,
            entry.action,
            entry.schoolId ? schoolNameMap.get(entry.schoolId) || '' : '',
            ...(entry.details || []),
          ]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(search)) return false;
        }
        return true;
      })
      .slice(0, limit)
      .map((entry) => ({
        ...entry,
        ...(entry.schoolId ? { schoolName: schoolNameMap.get(entry.schoolId) || entry.schoolId } : {}),
      }));

    res.json({ entries: filtered });
  });

  // ================= SUPER ADMIN: MULTI-SCHOOL MANAGEMENT =================
  app.get('/api/admin/schools', requireAuth, requireSuperAdmin, (_req, res) => {
    const schools = readSchoolsIndex();
    const users = readUsers();
    const summaries = schools.map((sch) => {
      const state = readSchoolState(sch.id);
      const schoolUsers = users.filter((u) => u.schoolId === sch.id);
      return {
        ...sch,
        ward: sch.ward || state?.set?.kata || '',
        studentCount: state?.stu?.length ?? 0,
        subjectCount: state?.subj?.length ?? 0,
        userCount: schoolUsers.length,
      };
    });
    res.json({ schools: summaries });
  });

  app.get('/api/admin/schools/trash', requireAuth, requireSuperAdmin, (_req, res) => {
    const trashed = readTrashedSchools();
    const summaries = [...trashed]
      .sort((a, b) => Date.parse(b.deletedAt || '') - Date.parse(a.deletedAt || ''))
      .map((entry) => ({
        ...entry.school,
        ward: entry.school.ward || entry.state?.set?.kata || '',
        studentCount: entry.state?.stu?.length ?? 0,
        subjectCount: entry.state?.subj?.length ?? 0,
        userCount: Array.isArray(entry.users) ? entry.users.length : 0,
        deletedAt: entry.deletedAt,
      }));
    res.json({ trashedSchools: summaries });
  });

  app.post('/api/admin/schools', requireAuth, requireSuperAdmin, (req, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const council = typeof req.body?.council === 'string' ? req.body.council.trim() : '';
    const region = typeof req.body?.region === 'string' ? req.body.region.trim() : '';
    const ward = typeof req.body?.ward === 'string' ? req.body.ward.trim() : '';
    const regNo = typeof req.body?.regNo === 'string' ? req.body.regNo.trim() : '';
    const headName = typeof req.body?.headName === 'string' ? req.body.headName.trim() : '';
    const headPhone =
      typeof req.body?.headPhone === 'string' ? normalizePhoneInput(req.body.headPhone) : '';
    const headSignature = sanitizeStampOrSignatureDataUrl(req.body?.headSignature);
    const schoolStamp = sanitizeStampOrSignatureDataUrl(req.body?.schoolStamp);
    const username =
      typeof req.body?.username === 'string' ? normalizeEmailInput(req.body.username) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (name.length < 2) {
      res.status(400).json({ error: 'Jina la shule linahitajika.' });
      return;
    }
    if (ward.length < 2) {
      res.status(400).json({ error: 'Jina la kata linahitajika.' });
      return;
    }
    if (headPhone && !isValidPhoneNumber(headPhone)) {
      res.status(400).json({
        error: 'Namba ya simu ya Mkuu wa Shule lazima iwe na tarakimu 10 kamili (mfano: 0712345678).',
      });
      return;
    }
    if (!isValidEmail(username)) {
      res.status(400).json({
        error: 'Weka barua pepe sahihi ya Mkuu wa Shule (mfano: gmkolokoti2016@gmail.com).',
      });
      return;
    }
    if (!isValidCapitalStartPassword(password)) {
      res.status(400).json({
        error: 'Nenosiri lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.',
      });
      return;
    }
    if (isPrimarySystemOwnerEmail(username)) {
      res.status(409).json({
        error: `Barua pepe ${PRIMARY_SYSTEM_OWNER_EMAIL} imehifadhiwa kwa Mwenye Mfumo / Admin Mkuu pekee.`,
      });
      return;
    }
    if (isUsernameTaken(username)) {
      res.status(409).json({ error: 'Barua pepe hii tayari inatumika. Chagua nyingine.' });
      return;
    }

    const schools = readSchoolsIndex();
    const schoolId = slugifyId(name);
    const nowIso = new Date().toISOString();

    const newSchool: SchoolRecord = {
      id: schoolId,
      name,
      council,
      region,
      ward,
      regNo,
      headPhone,
      active: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const initialState = createInitialSchoolState(newSchool, headName || name);
    if (headSignature) {
      initialState.set.headSignature = headSignature;
    }
    if (schoolStamp) {
      initialState.set.schoolStamp = schoolStamp;
    }
    writeSchoolState(schoolId, initialState);
    writeSchoolsIndex([...schools, newSchool]);

    const { salt, hash } = hashPassword(password);
    const headUser: StaffUserRecord = {
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      schoolId,
      username,
      fullName: headName || `Mwalimu Mkuu — ${name}`,
      phone: headPhone,
      role: 'head_teacher',
      assignedClasses: [...VALID_CLASSES],
      assignedSubjects: [],
      canEnterMarks: false,
      mustChangePassword: true,
      active: true,
      salt,
      passwordHash: hash,
      signature: headSignature,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const users = readUsers();
    writeUsers([...users, headUser]);
    markCloudSyncDirty('school_created');
    recordAuditLog({
      schoolId,
      actor: (req as AuthenticatedRequest).authUser!,
      category: 'schools',
      action: 'school_created',
      summary: `Shule mpya imesajiliwa: ${newSchool.name}`,
      details: [`Mkuu wa Shule: ${headUser.fullName} (${headUser.username})`],
    });

    const clientId = req.get('x-client-id') || '';
    broadcastRealtimeEvent({
      type: 'schools_updated',
      schoolId,
      clientId,
    });

    res.status(201).json({
      school: {
        ...newSchool,
        school_id: newSchool.id,
        studentCount: 0,
        subjectCount: initialState.subj.length,
        userCount: 1,
      },
      user: toPublicStaffUser(headUser),
    });
  });

  app.patch('/api/admin/schools/:schoolId', requireAuth, requireSuperAdmin, (req, res) => {
    const { schoolId } = req.params;
    if (!isValidSchoolId(schoolId)) {
      res.status(400).json({ error: 'Kitambulisho cha shule si sahihi.' });
      return;
    }
    const schools = readSchoolsIndex();
    const idx = schools.findIndex((s) => s.id === schoolId);
    if (idx < 0) {
      res.status(404).json({ error: 'Shule haikupatikana.' });
      return;
    }

    const curr = schools[idx];
    let nextWard = curr.ward || '';
    if (typeof req.body?.ward === 'string') {
      const trimmedWard = req.body.ward.trim();
      if (trimmedWard.length < 2) {
        res.status(400).json({ error: 'Jina la kata linahitajika (angalau herufi 2).' });
        return;
      }
      nextWard = trimmedWard;
    }

    let nextHeadPhone = curr.headPhone || '';
    if (req.body?.headPhone !== undefined) {
      const candidatePhone =
        typeof req.body.headPhone === 'string' ? normalizePhoneInput(req.body.headPhone) : '';
      if (candidatePhone && !isValidPhoneNumber(candidatePhone)) {
        res.status(400).json({
          error: 'Namba ya simu ya Mkuu wa Shule lazima iwe na tarakimu 10 kamili (mfano: 0712345678).',
        });
        return;
      }
      nextHeadPhone = candidatePhone;
    }

    const nowIso = new Date().toISOString();
    const updated: SchoolRecord = {
      ...curr,
      name: typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim() : curr.name,
      council: typeof req.body?.council === 'string' ? req.body.council.trim() : curr.council,
      region: typeof req.body?.region === 'string' ? req.body.region.trim() : curr.region,
      ward: nextWard,
      regNo: typeof req.body?.regNo === 'string' ? req.body.regNo.trim() : curr.regNo,
      headPhone: nextHeadPhone,
      active: typeof req.body?.active === 'boolean' ? req.body.active : curr.active,
      updatedAt: nowIso,
    };
    schools[idx] = updated;
    writeSchoolsIndex(schools);

    const existingState = readSchoolState(schoolId);
    const hasHeadName = typeof req.body?.headName === 'string';
    const nextHeadName = hasHeadName ? req.body.headName.trim() : undefined;
    const hasHeadSignature = 'headSignature' in (req.body || {});
    const nextHeadSignature = hasHeadSignature
      ? sanitizeStampOrSignatureDataUrl(req.body?.headSignature)
      : undefined;
    const hasSchoolStamp = 'schoolStamp' in (req.body || {});
    const nextSchoolStamp = hasSchoolStamp
      ? sanitizeStampOrSignatureDataUrl(req.body?.schoolStamp)
      : undefined;

    if (existingState) {
      writeSchoolState(schoolId, {
        ...existingState,
        set: {
          ...existingState.set,
          shule: updated.name,
          hal: updated.council,
          councilType: /\b(MANISPAA|MUNICIPAL)\b/i.test(updated.council)
            ? 'MANISPAA'
            : /\b(WILAYA|DISTRICT)\b/i.test(updated.council)
              ? 'WILAYA'
              : existingState.set.councilType,
          mkoa: updated.region,
          kata: updated.ward || '',
          regNo: updated.regNo,
          mkuu: hasHeadName && nextHeadName ? nextHeadName : existingState.set.mkuu,
          headSignature: hasHeadSignature ? nextHeadSignature : existingState.set.headSignature,
          schoolStamp: hasSchoolStamp ? nextSchoolStamp : existingState.set.schoolStamp,
        },
        lastSaved: updated.updatedAt,
      });
    }

    if (hasHeadName || hasHeadSignature) {
      const users = readUsers();
      let changedUsers = false;
      const syncedUsers = users.map((u) => {
        if (u.schoolId === schoolId && u.role === 'head_teacher') {
          changedUsers = true;
          return {
            ...u,
            fullName: hasHeadName && nextHeadName ? nextHeadName : u.fullName,
            signature: hasHeadSignature ? nextHeadSignature : u.signature,
            updatedAt: nowIso,
          };
        }
        return u;
      });
      if (changedUsers) writeUsers(syncedUsers);
    }

    markCloudSyncDirty('school_updated');
    recordAuditLog({
      schoolId,
      actor: (req as AuthenticatedRequest).authUser!,
      category: 'schools',
      action: 'school_updated',
      summary: `Taarifa za shule "${updated.name}" zimesasishwa${updated.active === false ? ' (Imesimamishwa)' : ''}`,
    });

    const clientId = req.get('x-client-id') || '';
    broadcastRealtimeEvent({
      type: 'schools_updated',
      schoolId,
      clientId,
    });
    if (existingState) {
      broadcastRealtimeEvent({
        type: 'school_state_updated',
        schoolId,
        clientId: '',
      });
    }
    res.json({ school: { ...updated, school_id: updated.id } });
  });

  app.post('/api/admin/schools/:schoolId/restore', requireAuth, requireSuperAdmin, (req, res) => {
    const { schoolId } = req.params;
    if (!isValidSchoolId(schoolId)) {
      res.status(400).json({ error: 'Kitambulisho cha shule si sahihi.' });
      return;
    }

    const trashed = readTrashedSchools();
    const trashIdx = trashed.findIndex((entry) => entry.school.id === schoolId);
    if (trashIdx < 0) {
      res.status(404).json({ error: 'Shule haikupatikana kwenye hifadhi ya muda.' });
      return;
    }

    const entry = trashed[trashIdx];
    const nowIso = new Date().toISOString();
    const restoredSchool: SchoolRecord = {
      ...entry.school,
      updatedAt: nowIso,
    };

    const currentSchools = readSchoolsIndex();
    if (!currentSchools.some((s) => s.id === schoolId)) {
      writeSchoolsIndex([...currentSchools, restoredSchool]);
    }

    const stateToRestore = entry.state || createInitialSchoolState(restoredSchool);
    writeSchoolState(schoolId, stateToRestore);

    const existingUsers = readUsers();
    const existingIds = new Set(existingUsers.map((u) => u.id));
    const addedUsers: StaffUserRecord[] = [];
    const skippedUsernames: string[] = [];

    for (const rawUser of entry.users || []) {
      if (!rawUser || typeof rawUser.id !== 'string') continue;
      if (existingIds.has(rawUser.id)) continue;
      const candidateTaken =
        isUsernameTaken(rawUser.username) ||
        addedUsers.some(
          (au) => normalizeEmailInput(au.username) === normalizeEmailInput(rawUser.username)
        );
      if (candidateTaken) {
        skippedUsernames.push(rawUser.username);
        continue;
      }
      addedUsers.push({
        ...rawUser,
        schoolId,
        updatedAt: nowIso,
      });
    }

    if (addedUsers.length > 0) {
      writeUsers([...existingUsers, ...addedUsers]);
    }

    writeTrashedSchools(trashed.filter((item) => item.school.id !== schoolId));
    removePermanentDeletedSchoolId(schoolId);
    markCloudSyncDirty('school_restored');
    recordAuditLog({
      schoolId,
      actor: (req as AuthenticatedRequest).authUser!,
      category: 'schools',
      action: 'school_restored',
      summary: `Shule "${restoredSchool.name}" imerejeshwa kutoka kwenye hifadhi ya muda`,
    });

    const clientId = req.get('x-client-id') || '';
    broadcastRealtimeEvent({
      type: 'schools_updated',
      schoolId,
      clientId,
    });

    res.json({
      ok: true,
      school: {
        ...restoredSchool,
        ward: restoredSchool.ward || stateToRestore.set?.kata || '',
        studentCount: stateToRestore.stu?.length ?? 0,
        subjectCount: stateToRestore.subj?.length ?? 0,
        userCount: addedUsers.length,
      },
      restoredUsers: addedUsers.length,
      skippedUsernames,
    });
  });

  app.delete('/api/admin/schools/:schoolId', requireAuth, requireSuperAdmin, (req, res) => {
    const { schoolId } = req.params;
    const filePath = resolveSchoolStateFile(schoolId);
    if (!filePath) {
      res.status(400).json({ error: 'Kitambulisho cha shule si sahihi.' });
      return;
    }

    const rawMode =
      typeof req.query?.mode === 'string'
        ? req.query.mode
        : typeof req.body?.mode === 'string'
          ? req.body.mode
          : 'permanent';
    const mode: 'temporary' | 'permanent' = rawMode === 'temporary' ? 'temporary' : 'permanent';

    const allSchools = readSchoolsIndex();
    const targetSchool = allSchools.find((s) => s.id === schoolId);
    const allUsers = readUsers();
    const clientId = req.get('x-client-id') || '';

    if (mode === 'temporary') {
      if (!targetSchool) {
        res.status(404).json({ error: 'Shule haikupatikana.' });
        return;
      }
      const currentState = readSchoolState(schoolId);
      const schoolUsers = allUsers.filter((u) => u.schoolId === schoolId);
      const deletedAt = new Date().toISOString();

      const remainingTrashed = readTrashedSchools().filter((item) => item.school.id !== schoolId);
      const trashEntry: TrashedSchoolEntry = {
        school: targetSchool,
        state: currentState,
        users: schoolUsers,
        deletedAt,
      };
      writeTrashedSchools([trashEntry, ...remainingTrashed]);
      removePermanentDeletedSchoolId(schoolId);

      writeSchoolsIndex(allSchools.filter((s) => s.id !== schoolId));
      writeUsers(allUsers.filter((u) => u.schoolId !== schoolId));
      if (fs.existsSync(filePath)) {
        fs.unlinkSync(filePath);
      }

      markCloudSyncDirty('school_trashed');
      recordAuditLog({
        schoolId: null,
        actor: (req as AuthenticatedRequest).authUser!,
        category: 'schools',
        action: 'school_deleted',
        summary: `Shule "${targetSchool.name}" imehamishiwa kwenye hifadhi ya muda`,
      });
      broadcastRealtimeEvent({
        type: 'schools_updated',
        schoolId,
        clientId,
      });
      res.json({
        ok: true,
        mode: 'temporary',
        trashedSchool: {
          ...targetSchool,
          ward: targetSchool.ward || currentState?.set?.kata || '',
          studentCount: currentState?.stu?.length ?? 0,
          subjectCount: currentState?.subj?.length ?? 0,
          userCount: schoolUsers.length,
          deletedAt,
        },
      });
      return;
    }

    // Permanent erase from active storage, trash archive, and add permanent tombstone
    writeSchoolsIndex(allSchools.filter((s) => s.id !== schoolId));
    writeUsers(allUsers.filter((u) => u.schoolId !== schoolId));
    writeTrashedSchools(readTrashedSchools().filter((item) => item.school.id !== schoolId));
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
    addPermanentDeletedSchoolId(schoolId);
    markCloudSyncDirty('school_deleted');
    recordAuditLog({
      schoolId: null,
      actor: (req as AuthenticatedRequest).authUser!,
      category: 'schools',
      action: 'school_deleted',
      summary: `Shule "${targetSchool?.name || schoolId}" imefutwa kabisa`,
    });

    broadcastRealtimeEvent({
      type: 'schools_updated',
      schoolId,
      clientId,
    });
    res.json({ ok: true, mode: 'permanent' });
  });

  // ================= SCHOOL STAFF & ROLE MANAGEMENT =================
  app.get('/api/admin/users', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    if (authUser.role !== 'super_admin') {
      res.status(403).json({ error: 'Ruhusa ya Admin Mkuu pekee.' });
      return;
    }

    const schools = readSchoolsIndex();
    const schoolMap = new Map<string, SchoolRecord>();
    schools.forEach((s) => schoolMap.set(s.id, s));

    const staffUsers = readUsers()
      .map((u) => {
        const sch = schoolMap.get(u.schoolId);
        return {
          ...toPublicStaffUser(u),
          schoolName: sch?.name || '—',
          schoolActive: Boolean(sch?.active),
        };
      })
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const envCreds = getEnvCredentials();
    const effectiveStored = getEffectiveStoredAdmin();
    const fallbackStored = effectiveStored || (!envCreds ? readStoredAdmin() : null);
    const superAdmin = {
      id: 'super_admin',
      username: fallbackStored?.username || envCreds?.username || authUser.username,
      fullName: 'Admin Mkuu',
      phone: fallbackStored?.phone || getSuperAdminPhone(),
      role: 'super_admin' as const,
      active: true,
      viaEnv: Boolean(!fallbackStored && envCreds),
      createdAt: fallbackStored?.createdAt || fallbackStored?.updatedAt || '',
      lastLoginAt: fallbackStored?.lastLoginAt || envAdminLastLoginAt || '',
    };

    res.json({ superAdmin, users: staffUsers });
  });

  app.get('/api/schools/:schoolId/users', requireAuth, (req: AuthenticatedRequest, res) => {
    const { schoolId } = req.params;
    const authUser = req.authUser!;
    if (!isValidSchoolId(schoolId)) {
      res.status(400).json({ error: 'Kitambulisho cha shule si sahihi.' });
      return;
    }
    if (
      authUser.role !== 'super_admin' &&
      !(authUser.role === 'head_teacher' && authUser.schoolId === schoolId)
    ) {
      res.status(403).json({ error: 'Huna ruhusa ya kuona watumiaji wa shule hii.' });
      return;
    }

    const users = readUsers()
      .filter((u) => u.schoolId === schoolId)
      .map(toPublicStaffUser);
    res.json({ users });
  });

  app.post('/api/schools/:schoolId/users', requireAuth, (req: AuthenticatedRequest, res) => {
    const { schoolId } = req.params;
    const authUser = req.authUser!;
    if (!isValidSchoolId(schoolId)) {
      res.status(400).json({ error: 'Kitambulisho cha shule si sahihi.' });
      return;
    }
    if (
      authUser.role !== 'super_admin' &&
      !(authUser.role === 'head_teacher' && authUser.schoolId === schoolId)
    ) {
      res.status(403).json({ error: 'Ruhusa ya kusajili watumiaji ni ya Admin Mkuu au Mkuu wa Shule husika pekee.' });
      return;
    }
    const school = readSchoolsIndex().find((s) => s.id === schoolId);
    if (!school) {
      res.status(404).json({ error: 'Shule haikupatikana.' });
      return;
    }

    const username =
      typeof req.body?.username === 'string' ? normalizeEmailInput(req.body.username) : '';
    const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName.trim() : '';
    const phone =
      typeof req.body?.phone === 'string' ? normalizePhoneInput(req.body.phone) : '';
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const role = req.body?.role as StaffRole;
    const rawSubjectAssignments =
      role === 'subject_teacher'
        ? sanitizeSubjectAssignments(req.body?.subjectAssignments)
        : undefined;
    const homeroomClasses =
      role === 'subject_teacher' || role === 'head_teacher'
        ? sanitizeClasses(req.body?.homeroomClasses)
        : [];
    const derivedFromMap = rawSubjectAssignments
      ? deriveFromSubjectAssignments(rawSubjectAssignments)
      : null;
    const baseAssignedClasses = derivedFromMap
      ? derivedFromMap.assignedClasses
      : sanitizeClasses(req.body?.assignedClasses);
    const assignedClasses =
      role === 'subject_teacher'
        ? mergeClassesWithHomeroom(baseAssignedClasses, homeroomClasses)
        : baseAssignedClasses;
    const assignedSubjects = derivedFromMap
      ? derivedFromMap.assignedSubjects
      : sanitizeSubjectIds(req.body?.assignedSubjects);
    const canEnterMarks =
      role === 'head_teacher'
        ? false
        : req.body?.canEnterMarks === undefined
          ? true
          : Boolean(req.body.canEnterMarks);

    if (!['head_teacher', 'class_teacher', 'subject_teacher'].includes(role)) {
      res.status(400).json({ error: 'Jukumu lililochaguliwa si sahihi.' });
      return;
    }
    if (authUser.role === 'head_teacher' && role === 'head_teacher') {
      res.status(403).json({
        error: 'Mkuu wa Shule hawezi kusajili akaunti nyingine ya Mkuu wa Shule. Wasiliana na Admin Mkuu.',
      });
      return;
    }
    if (fullName.length < 2) {
      res.status(400).json({ error: 'Jina kamili la mtumiaji linahitajika.' });
      return;
    }
    if (phone && !isValidPhoneNumber(phone)) {
      res.status(400).json({
        error: 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).',
      });
      return;
    }
    if (!isValidEmail(username)) {
      res.status(400).json({
        error: 'Weka barua pepe sahihi ya mtumiaji (mfano: gmkolokoti2016@gmail.com).',
      });
      return;
    }
    if (!isValidCapitalStartPassword(password)) {
      res.status(400).json({
        error: 'Nenosiri lazima lianze na herufi kubwa (A–Z) na liwe na angalau herufi 6.',
      });
      return;
    }
    if (isPrimarySystemOwnerEmail(username)) {
      res.status(409).json({
        error: `Barua pepe ${PRIMARY_SYSTEM_OWNER_EMAIL} imehifadhiwa kwa Mwenye Mfumo / Admin Mkuu pekee.`,
      });
      return;
    }
    if (isUsernameTaken(username)) {
      res.status(409).json({ error: 'Barua pepe hii tayari inatumika.' });
      return;
    }
    if ((role === 'class_teacher' || role === 'subject_teacher') && assignedClasses.length === 0) {
      res.status(400).json({ error: 'Chagua angalau darasa moja kwa mwalimu huyu.' });
      return;
    }
    if (role === 'subject_teacher' && assignedSubjects.length === 0) {
      res.status(400).json({ error: 'Chagua angalau somo moja kwa Mwalimu wa Somo.' });
      return;
    }

    const signature = sanitizeStampOrSignatureDataUrl(req.body?.signature);
    const schoolStamp = sanitizeStampOrSignatureDataUrl(req.body?.schoolStamp);
    const { salt, hash } = hashPassword(password);
    const nowIso = new Date().toISOString();
    const record: StaffUserRecord = {
      id: `usr_${crypto.randomBytes(6).toString('hex')}`,
      schoolId,
      username,
      fullName,
      phone,
      role,
      assignedClasses: role === 'head_teacher' ? [...VALID_CLASSES] : assignedClasses,
      assignedSubjects: role === 'subject_teacher' ? assignedSubjects : [],
      ...(role === 'subject_teacher' && rawSubjectAssignments
        ? { subjectAssignments: rawSubjectAssignments }
        : {}),
      ...((role === 'subject_teacher' || role === 'head_teacher') && homeroomClasses.length > 0
        ? { homeroomClasses }
        : {}),
      canEnterMarks,
      mustChangePassword: true,
      active: true,
      salt,
      passwordHash: hash,
      signature,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const users = readUsers();
    writeUsers([...users, record]);

    const existingState = readSchoolState(schoolId);
    const targetTeacherClasses =
      role === 'class_teacher'
        ? assignedClasses
        : role === 'subject_teacher' || role === 'head_teacher'
          ? homeroomClasses
          : [];
    if (existingState) {
      const nextTeacherNames = { ...(existingState.set.teacherNames || {}) };
      const nextTeacherSigs = { ...(existingState.set.teacherSignatures || {}) };
      let nextMkuu = existingState.set.mkuu;
      let nextHeadSig = existingState.set.headSignature;
      let nextSchoolStamp = existingState.set.schoolStamp;
      let stateChanged = false;

      if (role === 'head_teacher') {
        nextMkuu = fullName;
        if (signature) nextHeadSig = signature;
        if (schoolStamp) nextSchoolStamp = schoolStamp;
        stateChanged = true;
      }
      if (targetTeacherClasses.length > 0) {
        const effectiveTeacherSig = signature || (role === 'head_teacher' ? nextHeadSig : undefined);
        for (const cls of targetTeacherClasses) {
          nextTeacherNames[cls] = fullName;
          if (effectiveTeacherSig) {
            nextTeacherSigs[cls] = effectiveTeacherSig;
          }
          stateChanged = true;
        }
      }

      if (stateChanged) {
        writeSchoolState(schoolId, {
          ...existingState,
          set: {
            ...existingState.set,
            mkuu: nextMkuu,
            headSignature: nextHeadSig,
            schoolStamp: nextSchoolStamp,
            teacherNames: nextTeacherNames,
            teacherSignatures: nextTeacherSigs,
          },
          lastSaved: nowIso,
        });
      }
    }

    markCloudSyncDirty('user_created');
    recordAuditLog({
      schoolId,
      actor: authUser,
      category: 'users',
      action: 'user_created',
      summary: `Mtumiaji mpya amesajiliwa: ${record.fullName} (${record.role})`,
      details: [
        `Akaunti: ${record.username}`,
        ...(record.assignedClasses.length > 0 ? [`Madarasa: ${record.assignedClasses.join(', ')}`] : []),
        ...(record.homeroomClasses && record.homeroomClasses.length > 0
          ? [`Mwalimu wa Darasa: ${record.homeroomClasses.join(', ')}`]
          : []),
      ],
    });

    const clientId = req.get('x-client-id') || '';
    broadcastRealtimeEvent({
      type: 'schools_updated',
      schoolId,
      clientId,
    });
    if (existingState && (role === 'head_teacher' || targetTeacherClasses.length > 0)) {
      broadcastRealtimeEvent({
        type: 'school_state_updated',
        schoolId,
        clientId: '',
      });
    }
    res.status(201).json({ user: toPublicStaffUser(record) });
  });

  app.patch('/api/admin/users/:userId', requireAuth, (req: AuthenticatedRequest, res) => {
    const { userId } = req.params;
    const authUser = req.authUser!;
    const users = readUsers();
    const idx = users.findIndex((u) => u.id === userId);
    if (idx < 0) {
      res.status(404).json({ error: 'Mtumiaji hakupatikana.' });
      return;
    }

    const curr = users[idx];
    if (
      authUser.role !== 'super_admin' &&
      !(authUser.role === 'head_teacher' && authUser.schoolId === curr.schoolId)
    ) {
      res.status(403).json({ error: 'Ruhusa hii ni ya Admin Mkuu au Mkuu wa Shule husika pekee.' });
      return;
    }

    if (authUser.role === 'head_teacher' && curr.role === 'head_teacher' && curr.id !== authUser.id) {
      res.status(403).json({
        error: 'Mkuu wa Shule hawezi kuhariri akaunti ya Mkuu wa Shule mwingine. Wasiliana na Admin Mkuu.',
      });
      return;
    }

    if (authUser.role === 'head_teacher' && req.body?.role === 'head_teacher' && curr.role !== 'head_teacher') {
      res.status(403).json({
        error: 'Mkuu wa Shule hawezi kumpandisha cheo mwalimu kuwa Mkuu wa Shule.',
      });
      return;
    }

    if (authUser.role === 'head_teacher' && curr.id === authUser.id) {
      if (req.body?.active === false) {
        res.status(400).json({ error: 'Huwezi kusimamisha akaunti yako mwenyewe.' });
        return;
      }
      if (req.body?.role && req.body.role !== 'head_teacher') {
        res.status(400).json({ error: 'Huwezi kubadilisha cheo cha akaunti yako mwenyewe.' });
        return;
      }
    }

    const nextRole = ['head_teacher', 'class_teacher', 'subject_teacher'].includes(req.body?.role)
      ? (req.body.role as StaffRole)
      : curr.role;

    const hasSubjectAssignmentsInBody = req.body?.subjectAssignments !== undefined;
    const nextSubjectAssignments =
      nextRole === 'subject_teacher'
        ? hasSubjectAssignmentsInBody
          ? sanitizeSubjectAssignments(req.body.subjectAssignments)
          : curr.subjectAssignments
        : undefined;
    const hasHomeroomInBody = req.body?.homeroomClasses !== undefined;
    const nextHomeroomClasses =
      nextRole === 'subject_teacher' || nextRole === 'head_teacher'
        ? hasHomeroomInBody
          ? sanitizeClasses(req.body.homeroomClasses)
          : Array.isArray(curr.homeroomClasses)
            ? sanitizeClasses(curr.homeroomClasses)
            : []
        : [];
    const derivedNextFromMap =
      nextRole === 'subject_teacher' && hasSubjectAssignmentsInBody && nextSubjectAssignments
        ? deriveFromSubjectAssignments(nextSubjectAssignments)
        : null;

    const baseNextClasses = derivedNextFromMap
      ? derivedNextFromMap.assignedClasses
      : req.body?.assignedClasses !== undefined
        ? sanitizeClasses(req.body.assignedClasses)
        : curr.assignedClasses;
    const nextClasses =
      nextRole === 'subject_teacher'
        ? mergeClassesWithHomeroom(baseNextClasses, nextHomeroomClasses)
        : baseNextClasses;

    const nextSubjects = derivedNextFromMap
      ? derivedNextFromMap.assignedSubjects
      : req.body?.assignedSubjects !== undefined
        ? sanitizeSubjectIds(req.body.assignedSubjects)
        : curr.assignedSubjects;

    if ((nextRole === 'class_teacher' || nextRole === 'subject_teacher') && nextClasses.length === 0) {
      res.status(400).json({ error: 'Chagua angalau darasa moja kwa mwalimu huyu.' });
      return;
    }
    if (nextRole === 'subject_teacher' && nextSubjects.length === 0) {
      res.status(400).json({ error: 'Chagua angalau somo moja kwa Mwalimu wa Somo.' });
      return;
    }

    if (req.body?.fullName !== undefined) {
      const trimmedName = typeof req.body.fullName === 'string' ? req.body.fullName.trim() : '';
      if (trimmedName.length < 2) {
        res.status(400).json({ error: 'Jina kamili la mtumiaji linahitajika (angalau herufi 2).' });
        return;
      }
    }

    let nextUsername = curr.username;
    if (typeof req.body?.username === 'string' && req.body.username.trim().length > 0) {
      const candidateUsername = normalizeEmailInput(req.body.username);
      if (!isValidEmail(candidateUsername)) {
        res.status(400).json({
          error: 'Weka barua pepe sahihi ya mtumiaji (mfano: gmkolokoti2016@gmail.com).',
        });
        return;
      }
      if (isPrimarySystemOwnerEmail(candidateUsername)) {
        res.status(409).json({
          error: `Barua pepe ${PRIMARY_SYSTEM_OWNER_EMAIL} imehifadhiwa kwa Mwenye Mfumo / Admin Mkuu pekee.`,
        });
        return;
      }
      if (
        candidateUsername !== normalizeEmailInput(curr.username) &&
        isUsernameTaken(candidateUsername, curr.id)
      ) {
        res.status(409).json({ error: 'Barua pepe hii tayari inatumika.' });
        return;
      }
      nextUsername = candidateUsername;
    }

    let salt = curr.salt;
    let passwordHash = curr.passwordHash;
    let passwordReset = false;
    if (typeof req.body?.password === 'string' && req.body.password.length > 0) {
      const nextPass = req.body.password.trim();
      if (!isValidCapitalStartPassword(nextPass)) {
        res.status(400).json({
          error: 'Nenosiri jipya lazima lianze na herufi kubwa (A–Z) na liwe na angalau herufi 6.',
        });
        return;
      }
      const hashed = hashPassword(nextPass);
      salt = hashed.salt;
      passwordHash = hashed.hash;
      passwordReset = true;
    }

    let nextPhone = curr.phone || '';
    if (req.body?.phone !== undefined) {
      const candidatePhone =
        typeof req.body.phone === 'string' ? normalizePhoneInput(req.body.phone) : '';
      if (candidatePhone && !isValidPhoneNumber(candidatePhone)) {
        res.status(400).json({
          error: 'Namba ya simu lazima iwe na tarakimu 10 kamili (mfano: 0712345678).',
        });
        return;
      }
      nextPhone = candidatePhone;
    }

    const hasSignature = 'signature' in (req.body || {});
    const nextSignature = hasSignature
      ? sanitizeStampOrSignatureDataUrl(req.body?.signature)
      : curr.signature;
    const hasSchoolStamp = 'schoolStamp' in (req.body || {});
    const nextSchoolStamp = hasSchoolStamp
      ? sanitizeStampOrSignatureDataUrl(req.body?.schoolStamp)
      : undefined;

    const nowIso = new Date().toISOString();
    const updated: StaffUserRecord = {
      ...curr,
      username: nextUsername,
      fullName:
        typeof req.body?.fullName === 'string' && req.body.fullName.trim()
          ? req.body.fullName.trim()
          : curr.fullName,
      phone: nextPhone,
      role: nextRole,
      assignedClasses: nextRole === 'head_teacher' ? [...VALID_CLASSES] : nextClasses,
      assignedSubjects: nextRole === 'subject_teacher' ? nextSubjects : [],
      subjectAssignments: nextRole === 'subject_teacher' ? nextSubjectAssignments : undefined,
      homeroomClasses:
        (nextRole === 'subject_teacher' || nextRole === 'head_teacher') &&
        nextHomeroomClasses.length > 0
          ? nextHomeroomClasses
          : undefined,
      canEnterMarks:
        typeof req.body?.canEnterMarks === 'boolean' ? req.body.canEnterMarks : curr.canEnterMarks,
      mustChangePassword:
        passwordReset && curr.id !== authUser.id ? true : Boolean(curr.mustChangePassword),
      active: typeof req.body?.active === 'boolean' ? req.body.active : curr.active,
      salt,
      passwordHash,
      signature: nextSignature,
      updatedAt: nowIso,
    };

    users[idx] = updated;
    writeUsers(users);

    const existingState = readSchoolState(updated.schoolId);
    const prevTeacherClasses =
      curr.role === 'class_teacher'
        ? curr.assignedClasses || []
        : curr.role === 'subject_teacher' || curr.role === 'head_teacher'
          ? curr.homeroomClasses || []
          : [];
    const targetTeacherClasses =
      updated.role === 'class_teacher'
        ? updated.assignedClasses
        : updated.role === 'subject_teacher' || updated.role === 'head_teacher'
          ? updated.homeroomClasses || []
          : [];
    if (existingState) {
      const nextTeacherNames = { ...(existingState.set.teacherNames || {}) };
      const nextTeacherSigs = { ...(existingState.set.teacherSignatures || {}) };
      let nextMkuu = existingState.set.mkuu;
      let nextHeadSig = existingState.set.headSignature;
      let nextStamp = existingState.set.schoolStamp;
      let stateChanged = false;

      if (updated.role === 'head_teacher') {
        nextMkuu = updated.fullName;
        if (hasSignature) {
          nextHeadSig = nextSignature;
        }
        if (hasSchoolStamp) {
          nextStamp = nextSchoolStamp;
        }
        stateChanged = true;
      }

      // Clear previously assigned homeroom classes only if this teacher was still listed as their class teacher
      const targetSet = new Set(targetTeacherClasses);
      const prevNameNorm = (curr.fullName || '').trim().toUpperCase();
      for (const prevCls of prevTeacherClasses) {
        if (targetSet.has(prevCls)) continue;
        const listedName = (nextTeacherNames[prevCls] || '').trim().toUpperCase();
        if (prevNameNorm && listedName === prevNameNorm) {
          delete nextTeacherNames[prevCls];
          delete nextTeacherSigs[prevCls];
          stateChanged = true;
        }
      }

      if (targetTeacherClasses.length > 0) {
        const effectiveTeacherSig = hasSignature
          ? nextSignature
          : nextSignature || (updated.role === 'head_teacher' ? nextHeadSig : undefined);
        for (const cls of targetTeacherClasses) {
          nextTeacherNames[cls] = updated.fullName;
          if (hasSignature) {
            if (nextSignature) {
              nextTeacherSigs[cls] = nextSignature;
            } else {
              delete nextTeacherSigs[cls];
            }
          } else if (effectiveTeacherSig) {
            nextTeacherSigs[cls] = effectiveTeacherSig;
          }
          stateChanged = true;
        }
      }

      if (stateChanged) {
        writeSchoolState(updated.schoolId, {
          ...existingState,
          set: {
            ...existingState.set,
            mkuu: nextMkuu,
            headSignature: nextHeadSig,
            schoolStamp: nextStamp,
            teacherNames: nextTeacherNames,
            teacherSignatures: nextTeacherSigs,
          },
          lastSaved: nowIso,
        });
      }
    }

    markCloudSyncDirty(passwordReset ? 'user_password_reset' : 'user_updated');
    recordAuditLog({
      schoolId: updated.schoolId,
      actor: authUser,
      category: 'users',
      action: passwordReset ? 'password_changed' : 'user_updated',
      summary: passwordReset
        ? `Nenosiri na taarifa za ${updated.fullName} zimebadilishwa`
        : `Taarifa/majukumu ya ${updated.fullName} yamesasishwa`,
      details: [
        `Cheo: ${updated.role}`,
        `Hali: ${updated.active ? 'Hai' : 'Imesimamishwa'}`,
        ...(updated.homeroomClasses && updated.homeroomClasses.length > 0
          ? [`Mwalimu wa Darasa: ${updated.homeroomClasses.join(', ')}`]
          : []),
      ],
    });

    const clientId = req.get('x-client-id') || '';
    broadcastRealtimeEvent({
      type: 'schools_updated',
      schoolId: updated.schoolId,
      clientId,
    });
    if (
      existingState &&
      (updated.role === 'head_teacher' ||
        targetTeacherClasses.length > 0 ||
        prevTeacherClasses.length > 0)
    ) {
      broadcastRealtimeEvent({
        type: 'school_state_updated',
        schoolId: updated.schoolId,
        clientId: '',
      });
    }
    res.json({ user: toPublicStaffUser(updated) });
  });

  app.delete('/api/admin/users/:userId', requireAuth, (req: AuthenticatedRequest, res) => {
    const { userId } = req.params;
    const authUser = req.authUser!;
    const users = readUsers();
    const target = users.find((u) => u.id === userId);
    if (!target) {
      res.status(404).json({ error: 'Mtumiaji hakupatikana.' });
      return;
    }

    if (
      authUser.role !== 'super_admin' &&
      !(authUser.role === 'head_teacher' && authUser.schoolId === target.schoolId)
    ) {
      res.status(403).json({
        error: 'Taarifa za mtumiaji zinaweza kufutwa na Admin Mkuu au Mkuu wa Shule husika pekee.',
      });
      return;
    }

    if (authUser.role === 'head_teacher' && target.role === 'head_teacher') {
      res.status(403).json({
        error: 'Huwezi kufuta akaunti ya Mkuu wa Shule.',
      });
      return;
    }

    if (authUser.role === 'head_teacher' && target.id === authUser.id) {
      res.status(400).json({
        error: 'Huwezi kufuta akaunti yako mwenyewe unayoitumia sasa.',
      });
      return;
    }

    const filtered = users.filter((u) => u.id !== userId);
    writeUsers(filtered);
    markCloudSyncDirty('user_deleted');
    recordAuditLog({
      schoolId: target.schoolId,
      actor: authUser,
      category: 'users',
      action: 'user_deleted',
      summary: `Akaunti ya mtumiaji imefutwa: ${target.fullName} (${target.role})`,
      details: [`Akaunti: ${target.username}`],
    });

    const clientId = req.get('x-client-id') || '';
    broadcastRealtimeEvent({
      type: 'schools_updated',
      schoolId: target.schoolId,
      clientId,
    });
    res.json({ ok: true });
  });

  // ================= SCHOOL-ISOLATED ACADEMIC STATE =================
  app.get('/api/schools/:schoolId/state', requireAuth, (req: AuthenticatedRequest, res) => {
    const { schoolId } = req.params;
    const authUser = req.authUser!;

    if (!isValidSchoolId(schoolId)) {
      res.status(400).json({ error: 'Kitambulisho cha shule si sahihi.' });
      return;
    }
    if (authUser.role !== 'super_admin' && authUser.schoolId !== schoolId) {
      res.status(403).json({
        error: 'Huna ruhusa ya kuona matokeo au data ya shule nyingine.',
      });
      return;
    }

    const school = readSchoolsIndex().find((s) => s.id === schoolId);
    if (!school) {
      res.status(404).json({ error: 'Shule haikupatikana.' });
      return;
    }

    const state = readSchoolState(schoolId) || createInitialSchoolState(school);
    const scopedState = filterStateForUser(state, authUser);
    res.json({ state: scopedState, school });
  });

  app.put('/api/schools/:schoolId/state', requireAuth, (req: AuthenticatedRequest, res) => {
    const { schoolId } = req.params;
    const authUser = req.authUser!;

    if (!isValidSchoolId(schoolId)) {
      res.status(400).json({ error: 'Kitambulisho cha shule si sahihi.' });
      return;
    }
    if (authUser.role !== 'super_admin' && authUser.schoolId !== schoolId) {
      res.status(403).json({ error: 'Huna ruhusa ya kubadilisha data za shule nyingine.' });
      return;
    }

    const payload = req.body?.state as SchoolStatePayload | undefined;
    if (!payload || typeof payload !== 'object') {
      res.status(400).json({ error: 'Muundo wa data si sahihi.' });
      return;
    }

    const schools = readSchoolsIndex();
    const sIdx = schools.findIndex((s) => s.id === schoolId);
    if (sIdx < 0) {
      res.status(404).json({ error: 'Shule haikupatikana.' });
      return;
    }

    const existing = readSchoolState(schoolId) || createInitialSchoolState(schools[sIdx]);
    const validation = applyRoleMutationWithValidation(existing, payload, authUser, schoolId);
    if (validation.ok === false) {
      res.status(validation.status).json({ error: validation.error, code: validation.code });
      return;
    }

    const nextState = validation.nextState;
    writeSchoolState(schoolId, nextState);
    const isOfflineSync = req.get('x-offline-sync') === '1';
    diffAndLogSchoolStateChange(existing, nextState, authUser, schoolId, isOfflineSync);
    markCloudSyncDirty('school_state_updated');

    // Auto-post Breaking News announcement when any exam transitions to Published
    if (authUser.role === 'super_admin' || authUser.role === 'head_teacher') {
      const prevStatuses = existing.examStatuses || {};
      const nextStatuses = nextState.examStatuses || {};
      for (const [ek, nextRec] of Object.entries(nextStatuses)) {
        if (nextRec?.status === 'Published' && prevStatuses[ek]?.status !== 'Published') {
          createAutoExamPublishedAnnouncement(schools[sIdx], ek, authUser);
        }
      }
    }

    const clientId = req.get('x-client-id') || '';
    if (authUser.role === 'super_admin' || authUser.role === 'head_teacher') {
      const nextWardVal = nextState.set.kata?.trim() ?? schools[sIdx].ward ?? '';
      nextState.set.kata = nextWardVal;
      schools[sIdx] = {
        ...schools[sIdx],
        name: nextState.set.shule?.trim() || schools[sIdx].name,
        council: nextState.set.hal?.trim() ?? schools[sIdx].council,
        region: nextState.set.mkoa?.trim() ?? schools[sIdx].region,
        ward: nextWardVal,
        regNo: nextState.set.regNo?.trim() ?? schools[sIdx].regNo,
        updatedAt: nextState.lastSaved || new Date().toISOString(),
      };
      writeSchoolsIndex(schools);
    }

    broadcastRealtimeEvent({
      type: 'school_state_updated',
      schoolId,
      clientId,
      lastSaved: nextState.lastSaved,
    });
    broadcastRealtimeEvent({
      type: 'ward_updated',
      schoolId,
      clientId,
      lastSaved: nextState.lastSaved,
    });

    res.json({ ok: true, lastSaved: nextState.lastSaved });
  });

  function normalizeWardKeyServer(raw: unknown): string {
    let cleaned = String(raw || '')
      .trim()
      .replace(/\s+/g, ' ');
    const prefixRegex = /^(?:kata\s+ya|kata|ward\s+of|ward)\b[\s:.\-]*/i;
    while (prefixRegex.test(cleaned)) {
      cleaned = cleaned.replace(prefixRegex, '').trim();
    }
    cleaned = cleaned.replace(/^[\s,.;:\-]+|[\s,.;:\-]+$/g, '').replace(/\s+/g, ' ');
    return cleaned.toUpperCase();
  }

  // ================= SANITIZED READ-ONLY WARD RESULTS DATA (WARD-SCOPED BY ROLE) =================
  app.get('/api/ward/results-data', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const isSuperAdmin = authUser.role === 'super_admin';
    const allSchools = readSchoolsIndex();
    const stateCache = new Map<string, SchoolStatePayload>();
    for (const sch of allSchools) {
      const st = readSchoolState(sch.id) || createInitialSchoolState(sch);
      stateCache.set(sch.id, st);
    }

    let allowedSchools = allSchools;
    if (!isSuperAdmin) {
      const ownSchool = allSchools.find((s) => s.id === authUser.schoolId);
      if (!ownSchool || ownSchool.active === false) {
        res.json({ schools: [], schoolStates: {} });
        return;
      }
      const ownState = stateCache.get(ownSchool.id);
      const ownWardKey = normalizeWardKeyServer(ownState?.set?.kata || ownSchool.ward || '');
      allowedSchools = !ownWardKey
        ? [ownSchool]
        : allSchools.filter((sch) => {
            if (sch.id === ownSchool.id) return true;
            if (sch.active === false) return false;
            const st = stateCache.get(sch.id);
            const wKey = normalizeWardKeyServer(st?.set?.kata || sch.ward || '');
            return Boolean(wKey) && wKey === ownWardKey;
          });
    }

    const summaries = allowedSchools.map((sch) => {
      const state = stateCache.get(sch.id);
      return {
        ...sch,
        headPhone: isSuperAdmin ? sch.headPhone : '',
        ward: sch.ward || state?.set?.kata || '',
        studentCount: state?.stu?.length ?? 0,
        subjectCount: state?.subj?.length ?? 0,
        userCount: 0,
      };
    });

    const schoolStates: Record<string, SchoolStatePayload> = {};
    for (const sch of allowedSchools) {
      const st = stateCache.get(sch.id) || createInitialSchoolState(sch);
      const resolvedWard = st.set?.kata || sch.ward || '';
      schoolStates[sch.id] = {
        version: st.version ?? 2,
        set: {
          ...st.set,
          shule: st.set?.shule || sch.name,
          hal: st.set?.hal || sch.council,
          mkoa: st.set?.mkoa || sch.region,
          kata: resolvedWard,
          regNo: st.set?.regNo || sch.regNo,
          headSignature: undefined,
          schoolStamp: undefined,
          teacherSignatures: {},
          teacherNames: {},
          reopeningNote: '',
        },
        subj: Array.isArray(st.subj) ? st.subj : [],
        stu: Array.isArray(st.stu)
          ? st.stu.map((s) => ({
              id: s.id,
              regNo: s.regNo,
              n: s.n,
              x: s.x,
              c: s.c,
            }))
          : [],
        marks: st.marks && typeof st.marks === 'object' ? st.marks : {},
        remarks: {},
        ui: st.ui,
        nid: st.nid ?? 1,
        lastSaved: st.lastSaved,
      };
    }

    res.json({ schools: summaries, schoolStates });
  });

  // ================= NEXTSMS RESULTS DISPATCH (SERVER-SIDE SECRETS) =================
  function normalizeNextSmsPhone(raw: unknown): string {
    const cleaned = String(raw || '').replace(/[^\d+]/g, '');
    if (!cleaned) return '';
    const digits = cleaned.startsWith('+') ? cleaned.slice(1) : cleaned;
    if (/^0[67]\d{8}$/.test(digits)) {
      return `255${digits.slice(1)}`;
    }
    if (/^[67]\d{8}$/.test(digits)) {
      return `255${digits}`;
    }
    if (/^255[67]\d{8}$/.test(digits)) {
      return digits;
    }
    if (/^[1-9]\d{9,14}$/.test(digits)) {
      return digits;
    }
    return '';
  }

  function resolveNextSmsConfig() {
    const username = (process.env.NEXTSMS_USERNAME || '').trim();
    const password = (process.env.NEXTSMS_PASSWORD || '').trim();
    const apiKey = (
      process.env.NEXTSMS_API_KEY ||
      process.env.NEXTSMS_TOKEN ||
      process.env.NEXTSMS_BEARER_TOKEN ||
      ''
    ).trim();
    const rawSender = (process.env.NEXTSMS_SENDER_ID || 'NEXTSMS')
      .trim()
      .replace(/[^a-zA-Z0-9._ -]/g, '')
      .slice(0, 11);
    const senderId = rawSender || 'NEXTSMS';

    const rawBase = (process.env.NEXTSMS_BASE_URL || 'https://messaging-service.co.tz').trim();
    let baseUrl = 'https://messaging-service.co.tz';
    try {
      const parsed = new URL(rawBase);
      const host = parsed.hostname.toLowerCase();
      const isAllowedHost =
        host === 'messaging-service.co.tz' || host.endsWith('.messaging-service.co.tz');
      if (parsed.protocol === 'https:' && isAllowedHost) {
        baseUrl = parsed.origin;
      }
    } catch {
      baseUrl = 'https://messaging-service.co.tz';
    }

    const rawApiVersion = (process.env.NEXTSMS_API_VERSION || 'v1').trim().toLowerCase();
    const apiVersion = rawApiVersion === 'v2' ? 'v2' : 'v1';

    let authHeader = '';
    if (apiKey) {
      if (/^bearer\s+/i.test(apiKey)) {
        authHeader = `Bearer ${apiKey.replace(/^bearer\s+/i, '').trim()}`;
      } else if (/^basic\s+/i.test(apiKey)) {
        authHeader = `Basic ${apiKey.replace(/^basic\s+/i, '').trim()}`;
      } else {
        authHeader = `Bearer ${apiKey}`;
      }
    } else if (password && /^bearer\s+/i.test(password)) {
      authHeader = `Bearer ${password.replace(/^bearer\s+/i, '').trim()}`;
    } else if (password && /^basic\s+/i.test(password)) {
      authHeader = `Basic ${password.replace(/^basic\s+/i, '').trim()}`;
    } else if (username && /^basic\s+/i.test(username)) {
      authHeader = `Basic ${username.replace(/^basic\s+/i, '').trim()}`;
    } else if (username && password) {
      authHeader = `Basic ${Buffer.from(`${username}:${password}`).toString('base64')}`;
    }

    return {
      configured: Boolean(authHeader),
      authHeader,
      senderId,
      baseUrl,
      apiVersion,
    };
  }

  app.get('/api/sms/status', requireAuth, (req: AuthenticatedRequest, res) => {
    const authUser = req.authUser!;
    const cfg = resolveNextSmsConfig();
    const gSettings = readGlobalSettings();
    const allowHeadTeacherSms = Boolean(gSettings.allowHeadTeacherSms);
    const canSend =
      authUser.role === 'super_admin' ||
      (authUser.role === 'head_teacher' && allowHeadTeacherSms);
    res.json({
      configured: cfg.configured,
      senderId: cfg.senderId,
      allowHeadTeacherSms,
      canSend,
    });
  });

  app.post('/api/schools/:schoolId/sms/send-results', requireAuth, async (req: AuthenticatedRequest, res) => {
    const { schoolId } = req.params;
    const authUser = req.authUser!;

    if (!isValidSchoolId(schoolId)) {
      res.status(400).json({ error: 'Kitambulisho cha shule si sahihi.' });
      return;
    }
    const gSettings = readGlobalSettings();
    const allowHeadTeacherSms = Boolean(gSettings.allowHeadTeacherSms);
    const isAuthorizedSmsSender =
      authUser.role === 'super_admin' ||
      (authUser.role === 'head_teacher' && allowHeadTeacherSms);
    if (!isAuthorizedSmsSender) {
      res.status(403).json({
        error:
          authUser.role === 'head_teacher'
            ? 'Admin Mkuu bado hajaruhusu Mwalimu Mkuu kutuma SMS za matokeo kwa wazazi.'
            : 'Admin Mkuu pekee (au Mwalimu Mkuu akiruhusiwa na Admin Mkuu) ndiye anayeruhusiwa kutuma SMS za matokeo kwa wazazi.',
      });
      return;
    }
    if (authUser.role !== 'super_admin' && authUser.schoolId !== schoolId) {
      res.status(403).json({ error: 'Huna ruhusa ya kutuma SMS kwa shule nyingine.' });
      return;
    }

    const school = readSchoolsIndex().find((s) => s.id === schoolId);
    if (!school) {
      res.status(404).json({ error: 'Shule haikupatikana.' });
      return;
    }
    const state = readSchoolState(schoolId) || createInitialSchoolState(school);

    const rawMessages = req.body?.messages;
    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      res.status(400).json({ error: 'Hakuna ujumbe wowote uliotumwa.' });
      return;
    }
    if (rawMessages.length > 200) {
      res.status(400).json({ error: 'Kiwango cha juu ni ujumbe 200 kwa mkupuo mmoja.' });
      return;
    }

    const cfg = resolveNextSmsConfig();
    if (!cfg.configured) {
      res.status(503).json({
        code: 'NEXTSMS_NOT_CONFIGURED',
        error:
          'Huduma ya NextSMS bado haijaunganishwa. Weka NEXTSMS_USERNAME, NEXTSMS_PASSWORD na NEXTSMS_SENDER_ID kwenye mipangilio ya siri (Secrets).',
      });
      return;
    }

    const studentMap = new Map<number, (typeof state.stu)[number]>();
    for (const stu of state.stu || []) {
      studentMap.set(stu.id, stu);
    }
    const allowedClassSet = new Set(authUser.assignedClasses || []);

    type ValidatedSmsItem = {
      studentId: number;
      to: string;
      text: string;
      reference: string;
    };
    const validItems: ValidatedSmsItem[] = [];
    const results: Array<{
      studentId: number;
      to: string;
      status: 'sent' | 'failed';
      messageId?: string;
      detail?: string;
    }> = [];

    for (const entry of rawMessages) {
      if (!entry || typeof entry !== 'object') continue;
      const studentId = Number((entry as { studentId?: unknown }).studentId);
      const rawTo = (entry as { to?: unknown }).to;
      const rawText = (entry as { text?: unknown }).text;

      const stu = studentMap.get(studentId);
      if (!Number.isFinite(studentId) || !stu) {
        results.push({
          studentId: Number.isFinite(studentId) ? studentId : 0,
          to: String(rawTo || ''),
          status: 'failed',
          detail: 'Mwanafunzi hakupatikana katika shule hii.',
        });
        continue;
      }

      const homeroomSet = new Set(authUser.homeroomClasses || []);
      if (
        (authUser.role === 'class_teacher' && !allowedClassSet.has(stu.c)) ||
        (authUser.role === 'subject_teacher' && !homeroomSet.has(stu.c))
      ) {
        results.push({
          studentId,
          to: String(rawTo || ''),
          status: 'failed',
          detail: 'Huna ruhusa ya kutuma SMS kwa darasa hili.',
        });
        continue;
      }

      const to = normalizeNextSmsPhone(rawTo);
      if (!to) {
        results.push({
          studentId,
          to: String(rawTo || ''),
          status: 'failed',
          detail: 'Namba ya simu si sahihi (tumia mfano 07XXXXXXXX au 2557XXXXXXXX).',
        });
        continue;
      }

      const text = typeof rawText === 'string' ? rawText.replace(/\r\n/g, '\n').trim() : '';
      if (!text || text.length > 480) {
        results.push({
          studentId,
          to,
          status: 'failed',
          detail: !text
            ? 'Ujumbe haupaswi kuwa mtupu.'
            : 'Ujumbe umezidi herufi 480.',
        });
        continue;
      }

      validItems.push({
        studentId,
        to,
        text,
        reference: `${schoolId}-${studentId}-${Date.now()}`,
      });
    }

    if (validItems.length === 0) {
      res.status(400).json({
        error: results[0]?.detail || 'Hakuna namba sahihi au ujumbe ulio tayari kutumwa.',
        sentCount: 0,
        failedCount: results.length,
        senderId: cfg.senderId,
        results,
      });
      return;
    }

    const authHeader = cfg.authHeader;
    const BATCH_SIZE = 50;
    let gatewayError = '';

    for (let i = 0; i < validItems.length; i += BATCH_SIZE) {
      const batch = validItems.slice(i, i + BATCH_SIZE);
      const isSingle = batch.length === 1;
      const endpoint = isSingle
        ? `${cfg.baseUrl}/api/sms/${cfg.apiVersion}/text/single`
        : `${cfg.baseUrl}/api/sms/${cfg.apiVersion}/text/multi`;
      const bodyPayload = isSingle
        ? {
            from: cfg.senderId,
            to: batch[0].to,
            text: batch[0].text,
            reference: batch[0].reference,
          }
        : {
            messages: batch.map((m) => ({
              from: cfg.senderId,
              to: m.to,
              text: m.text,
              reference: m.reference,
            })),
          };

      try {
        const upstreamRes = await fetch(endpoint, {
          method: 'POST',
          headers: {
            Authorization: authHeader,
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(bodyPayload),
          signal: AbortSignal.timeout(15000),
        });

        const parsed = (await upstreamRes.json().catch(() => ({}))) as {
          messages?: Array<{
            to?: string;
            messageId?: string;
            status?: { groupName?: string; name?: string; description?: string } | string;
          }>;
          data?: {
            recipients?: Array<{ to?: string; messageId?: string; status?: string }>;
          };
          message?: string;
          error?: string;
        };

        if (!upstreamRes.ok) {
          const rawErr =
            parsed?.message ||
            parsed?.error ||
            `NextSMS error (${upstreamRes.status})`;
          const isAuthFailure =
            upstreamRes.status === 401 ||
            upstreamRes.status === 403 ||
            /not authorized|unauthorized/i.test(rawErr);
          const errMsg = isAuthFailure
            ? `Not Authorized (${upstreamRes.status}): Hakikisha NEXTSMS_USERNAME ni Username sahihi ya NextSMS (au weka NEXTSMS_API_KEY kama unatumia Bearer Token), NEXTSMS_PASSWORD ni sahihi, API imewezeshwa, na Sender ID "${cfg.senderId}" imeidhinishwa kwenye akaunti yako ya NextSMS.`
            : rawErr;
          if (!gatewayError) gatewayError = errMsg;
          for (const item of batch) {
            results.push({
              studentId: item.studentId,
              to: item.to,
              status: 'failed',
              detail: isAuthFailure ? 'Not Authorized' : errMsg,
            });
          }
          continue;
        }

        const responseEntries = Array.isArray(parsed.messages)
          ? parsed.messages
          : Array.isArray(parsed.data?.recipients)
            ? parsed.data.recipients
            : [];

        for (let idx = 0; idx < batch.length; idx++) {
          const item = batch[idx];
          const matched = responseEntries[idx] || responseEntries.find((e) => e?.to === item.to);
          const rawStatus = matched?.status;
          const statusGroup =
            typeof rawStatus === 'string'
              ? rawStatus.toUpperCase()
              : String(rawStatus?.groupName || rawStatus?.name || '').toUpperCase();
          const statusDesc =
            typeof rawStatus === 'string'
              ? rawStatus
              : rawStatus?.description || rawStatus?.name || 'Imetumwa';

          const isAuthText = /not authorized|unauthorized|invalid sender|sender.*not.*approved/i.test(
            statusDesc
          );
          const isRejected =
            isAuthText ||
            statusGroup.includes('REJECTED') ||
            statusGroup.includes('FAILED') ||
            statusGroup.includes('UNDELIVERABLE');

          if (isAuthText && !gatewayError) {
            gatewayError = `Not Authorized: Hakikisha NEXTSMS_USERNAME/NEXTSMS_PASSWORD (au NEXTSMS_API_KEY) ni sahihi, API imewezeshwa, na Sender ID "${cfg.senderId}" imeidhinishwa kwenye akaunti yako ya NextSMS.`;
          }

          results.push({
            studentId: item.studentId,
            to: item.to,
            status: isRejected ? 'failed' : 'sent',
            messageId: matched?.messageId,
            detail: statusDesc,
          });
        }
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'TimeoutError'
            ? 'Muda wa kuwasiliana na NextSMS umeisha.'
            : 'Imeshindikana kuwasiliana na seva ya NextSMS.';
        for (const item of batch) {
          results.push({
            studentId: item.studentId,
            to: item.to,
            status: 'failed',
            detail: msg,
          });
        }
      }
    }

    const sentCount = results.filter((r) => r.status === 'sent').length;
    const failedCount = results.length - sentCount;

    res.json({
      ok: sentCount > 0 && failedCount === 0,
      sentCount,
      failedCount,
      senderId: cfg.senderId,
      gatewayError: gatewayError || undefined,
      results,
    });
  });

  // Dev Vite middleware vs Production static serving (skipped on Vercel where CDN serves dist/)
  if (process.env.NODE_ENV !== 'production' && !IS_VERCEL) {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: hmrDisabled ? false : true,
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    if (hmrDisabled) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) {
            next();
            return;
          }
          const patchedCode = result.code
            .replace(
              'transport.connect(createHMRHandler(handleMessage));',
              '/* HMR WebSocket connection disabled when DISABLE_HMR=true */'
            )
            .replace(
              'else throw new SendBeforeConnectError("send was called before connect");',
              'else return;'
            );
          res.setHeader('Cache-Control', 'no-cache');
          res.type('application/javascript').send(patchedCode);
        } catch {
          next();
        }
      });
    }

    app.use(vite.middlewares);
  } else if (!IS_VERCEL) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        index: false,
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath).toLowerCase();
          if (
            base === 'index.html' ||
            base === 'offline.html' ||
            base === 'sw.js' ||
            base === 'registersw.js' ||
            /^workbox-.*\.js$/i.test(base) ||
            base === 'manifest.webmanifest' ||
            base === 'manifest.json'
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          } else if (
            /\/assets\/index-[A-Za-z0-9_-]+\.(?:js|css)$/i.test(filePath) ||
            /\/assets\/[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.(?:js|css)$/i.test(filePath)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\/assets\/aistudio\//i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      try {
        let html = fs.readFileSync(indexPath, 'utf8');
        const configuredBase = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
        const host = req.get('x-forwarded-host') || req.get('host') || '';
        const proto = req.get('x-forwarded-proto') || req.protocol || 'https';
        const baseUrl = configuredBase || (host ? `${proto}://${host}` : '');
        if (baseUrl) {
          html = html
            .replace(/content="\/og-share\.png"/g, `content="${baseUrl}/og-share.png"`)
            .replace(
              '<meta property="og:type" content="website" />',
              `<meta property="og:type" content="website" />\n    <meta property="og:url" content="${baseUrl}/" />`
            );
        }
        res.type('html').send(html);
      } catch {
        res.sendFile(indexPath);
      }
    });
  }

  if (options.listen !== false) {
    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`Mfumo wa Matokeo server running on http://0.0.0.0:${PORT}`);
    });
  }

  return app;
}

let cachedAppPromise: Promise<express.Express> | null = null;
export function getServerApp(): Promise<express.Express> {
  if (!cachedAppPromise) {
    cachedAppPromise = createApp({ listen: !IS_VERCEL }).catch((err) => {
      cachedAppPromise = null;
      throw err;
    });
  }
  return cachedAppPromise;
}

if (!IS_VERCEL) {
  void getServerApp();
}

export default async function handler(req: Request, res: Response) {
  try {
    const app = await getServerApp();
    return app(req, res);
  } catch (err) {
    console.error('Serverless API initialization failed:', err);
    if (!res.headersSent) {
      res.status(500).json({
        error: 'Seva imeshindwa kuanza. Angalia Vercel Function Logs kwa maelezo zaidi.',
        code: 'SERVER_INIT_ERROR',
      });
    }
  }
}
