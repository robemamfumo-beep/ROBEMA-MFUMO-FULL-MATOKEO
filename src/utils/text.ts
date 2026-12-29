import React from 'react';

/**
 * Converts input or textarea text to UPPERCASE immediately while keeping the
 * user's caret position intact during mid-string edits.
 */
export function withUppercaseTarget<T extends HTMLInputElement | HTMLTextAreaElement>(
  e: React.ChangeEvent<T>
): string {
  const el = e.target;
  const start = el.selectionStart;
  const end = el.selectionEnd;
  const upper = el.value.toUpperCase();
  if (el.value !== upper) {
    el.value = upper;
    if (start !== null && end !== null) {
      try {
        el.setSelectionRange(start, end);
      } catch {
        // Ignore if input type doesn't support selection range
      }
    }
  }
  return upper;
}

export type CouncilKind = 'WILAYA' | 'MANISPAA';

/**
 * Infers whether a council string represents a District (WILAYA) or Municipal (MANISPAA) council.
 */
export function inferCouncilType(hal?: string, explicit?: CouncilKind): CouncilKind {
  if (explicit === 'MANISPAA' || explicit === 'WILAYA') return explicit;
  const clean = (hal || '').trim().toUpperCase();
  if (/\b(MANISPAA|MUNICIPAL)\b/.test(clean)) return 'MANISPAA';
  return 'WILAYA';
}

/**
 * Strips leading council prefixes so the bare area/council name (e.g. "MOROGORO", "UBUNGO")
 * can be cleanly re-formatted without duplicate words.
 */
export function stripCouncilPrefix(hal?: string): string {
  const clean = (hal || '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (!clean) return '';
  return clean
    .replace(/^HALMASHAURI\s+YA\s+(?:WILAYA|MANISPAA)\s+(?:YA\s+)?/i, '')
    .replace(/^(?:WILAYA|MANISPAA)\s+(?:YA\s+)?/i, '')
    .replace(/^HALMASHAURI\s+YA\s+/i, '')
    .trim();
}

/**
 * Formats the Council line cleanly in official protocol:
 * Swahili: "HALMASHAURI YA MANISPAA YA MOROGORO" / "HALMASHAURI YA WILAYA YA UBUNGO"
 * English: "MOROGORO MUNICIPAL COUNCIL" / "UBUNGO DISTRICT COUNCIL"
 */
export function formatCouncilHeader(
  hal: string,
  mkoa: string,
  fallback = '',
  councilType?: CouncilKind,
  lang: 'sw' | 'en' = 'sw'
): string {
  const halClean = (hal || '').trim().replace(/\s+/g, ' ').toUpperCase();
  const mkoaClean = (mkoa || '').trim().replace(/\s+/g, ' ').toUpperCase();
  const resolvedType = inferCouncilType(halClean, councilType);

  if (lang === 'en') {
    if (halClean) {
      if (/^HALMASHAURI\s+YA\s+JIJI\s+(?:LA\s+)?/i.test(halClean)) {
        const bareCity = halClean.replace(/^HALMASHAURI\s+YA\s+JIJI\s+(?:LA\s+)?/i, '').trim();
        return bareCity ? `${bareCity} CITY COUNCIL` : 'CITY COUNCIL';
      }
      if (/^HALMASHAURI\s+YA\s+MJI\s+(?:WA\s+|YA\s+)?/i.test(halClean)) {
        const bareTown = halClean.replace(/^HALMASHAURI\s+YA\s+MJI\s+(?:WA\s+|YA\s+)?/i, '').trim();
        return bareTown ? `${bareTown} TOWN COUNCIL` : 'TOWN COUNCIL';
      }
      if (/\b(CITY|TOWN|DISTRICT|MUNICIPAL)\s+COUNCIL\b/i.test(halClean)) {
        return halClean;
      }
      const bare = stripCouncilPrefix(halClean);
      const enSuffix = resolvedType === 'MANISPAA' ? 'MUNICIPAL COUNCIL' : 'DISTRICT COUNCIL';
      if (!bare) return enSuffix;
      return `${bare} ${enSuffix}`;
    }
    if (mkoaClean) {
      const bareRegion = mkoaClean
        .replace(/^MKOA\s+(?:WA\s+)?/i, '')
        .replace(/\s+REGION$/i, '')
        .trim();
      return bareRegion ? `${bareRegion} REGION` : 'REGION';
    }
    return fallback;
  }

  const typeLabel =
    resolvedType === 'MANISPAA' ? 'HALMASHAURI YA MANISPAA YA' : 'HALMASHAURI YA WILAYA YA';

  if (halClean) {
    // Preserve explicit City/Town/English council strings if no explicit Swahili type override
    if (
      !councilType &&
      /^(CITY\s+COUNCIL|TOWN\s+COUNCIL|DISTRICT\s+COUNCIL|MUNICIPAL\s+COUNCIL|HALMASHAURI\s+YA\s+(?:MJI|JIJI))\b/i.test(
        halClean
      )
    ) {
      return halClean;
    }
    const bare = stripCouncilPrefix(halClean);
    if (!bare) {
      return resolvedType === 'MANISPAA' ? 'HALMASHAURI YA MANISPAA' : 'HALMASHAURI YA WILAYA';
    }
    return `${typeLabel} ${bare}`;
  }

  if (mkoaClean) {
    return /^MKOA\b/i.test(mkoaClean) ? mkoaClean : `${typeLabel} ${mkoaClean}`;
  }
  return fallback;
}

/**
 * Formats the school name line cleanly in UPPERCASE in the selected language.
 * Swahili: "SHULE YA MSINGI KINOLE"
 * English: "KINOLE PRIMARY SCHOOL"
 */
export function formatSchoolNameHeader(
  shule: string,
  fallback?: string,
  lang: 'sw' | 'en' = 'sw'
): string {
  const defaultFallback = lang === 'en' ? 'PRIMARY SCHOOL' : 'SHULE YA MSINGI';
  const clean = (shule || '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (!clean) return fallback ?? defaultFallback;

  if (lang === 'en') {
    if (/^SHULE\s+YA\s+MSINGI\s+/i.test(clean)) {
      const bare = clean.replace(/^SHULE\s+YA\s+MSINGI\s+/i, '').trim();
      return bare ? `${bare} PRIMARY SCHOOL` : 'PRIMARY SCHOOL';
    }
    if (/^SHULE\s+YA\s+SEKONDARI\s+/i.test(clean)) {
      const bare = clean.replace(/^SHULE\s+YA\s+SEKONDARI\s+/i, '').trim();
      return bare ? `${bare} SECONDARY SCHOOL` : 'SECONDARY SCHOOL';
    }
    if (/^SHULE\s+YA\s+AWALI\s+/i.test(clean)) {
      const bare = clean.replace(/^SHULE\s+YA\s+AWALI\s+/i, '').trim();
      return bare ? `${bare} PRE-PRIMARY SCHOOL` : 'PRE-PRIMARY SCHOOL';
    }
    if (/\b(PRIMARY\s+SCHOOL|SECONDARY\s+SCHOOL|PRE-PRIMARY\s+SCHOOL|ACADEMY|SCHOOL)$/i.test(clean)) {
      return clean;
    }
    if (/^PRIMARY\s+SCHOOL\s+/i.test(clean)) {
      const bare = clean.replace(/^PRIMARY\s+SCHOOL\s+/i, '').trim();
      return bare ? `${bare} PRIMARY SCHOOL` : 'PRIMARY SCHOOL';
    }
    return `${clean} PRIMARY SCHOOL`;
  }

  if (/^(SHULE\s+YA\s+|PRIMARY\s+SCHOOL|SECONDARY\s+SCHOOL|SCHOOL\b)/i.test(clean)) {
    return clean;
  }
  if (/\b(PRIMARY\s+SCHOOL|SECONDARY\s+SCHOOL|ACADEMY)$/i.test(clean)) {
    return clean;
  }
  return `SHULE YA MSINGI ${clean}`;
}

/**
 * Formats the dynamic exam subtitle line based on exam type, period, class, and year.
 * Examples (Swahili):
 * - m1, Class VII, 2026: "MATOKEO YA MUHULA WA KWANZA KWA DARASA LA VII MWAKA 2026"
 * - wiki, Class VII, 2026: "MATOKEO YA MTIHANI WA WIKI KWA DARASA LA VII MWAKA 2026"
 * - mwezi, "Machi", Class V, 2026: "MATOKEO YA MTIHANI WA MWEZI (MACHI) KWA DARASA LA V MWAKA 2026"
 */
export function formatResultsHeading(
  examLabel: string,
  kipindi: string,
  classNameValue: string,
  mwaka: number,
  lang: 'sw' | 'en',
  examType?: string
): string {
  const cleanKipindi = (kipindi || '').trim().replace(/\s+/g, ' ').toUpperCase();
  const cleanClass = (classNameValue || '').trim().toUpperCase();
  const kipindiPart = cleanKipindi ? ` (${cleanKipindi})` : '';

  if (lang === 'sw') {
    let phrase = (examLabel || '').trim().replace(/\s+/g, ' ').toUpperCase();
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
  }

  let enPhrase = (examLabel || '').trim().replace(/\s+/g, ' ').toUpperCase();
  if (examType === 'm1') enPhrase = 'FIRST TERM';
  else if (examType === 'm2') enPhrase = 'SECOND TERM';
  else if (examType === 'wiki') enPhrase = 'WEEKLY TEST';
  else if (examType === 'mwezi') enPhrase = 'MONTHLY TEST';
  else if (examType === 'nusu') enPhrase = 'MID-TERM';
  else if (examType === 'mock') enPhrase = 'MOCK EXAM';

  return `${enPhrase}${kipindiPart} RESULTS FOR CLASS ${cleanClass} YEAR ${mwaka}`;
}

export function normalizeEmailInput(email: string): string {
  return (email || '')
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u00A0]/g, '')
    .replace(/\s+/g, '')
    .replace(/^@+/, '')
    .toLowerCase();
}

export function normalizeLoginIdentifier(identifier: string): string {
  return (identifier || '')
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u00A0]/g, '')
    .replace(/\s+/g, '')
    .replace(/^@+/, '')
    .toLowerCase();
}

export function isValidEmail(email: string): boolean {
  const clean = normalizeEmailInput(email);
  if (clean.length < 5 || clean.length > 160) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(clean);
}

export function isValidAdminUsername(identifier: string): boolean {
  const clean = normalizeEmailInput(identifier);
  if (clean.length < 3 || clean.length > 160) return false;
  if (isValidEmail(clean)) return true;
  return /^[a-z0-9][a-z0-9._-]{2,159}$/.test(clean);
}

export function isValidCapitalStartPassword(password: string): boolean {
  return typeof password === 'string' && password.length >= 6 && /^[A-Z]/.test(password);
}

export function makeCapitalStartPassword(prefixText = 'Robema'): string {
  const clean = prefixText
    .replace(/shule ya msingi|primary school/gi, '')
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 6);
  const rawBase = clean ? clean[0].toUpperCase() + clean.slice(1).toLowerCase() : 'Robema';
  const safeBase = /^[A-Z]/.test(rawBase) ? rawBase : `R${rawBase}`;
  const padded = safeBase.length >= 3 ? safeBase : `${safeBase}Ab`;
  const digits = Math.floor(1000 + Math.random() * 8999);
  return `${padded}@${digits}`;
}

export function normalizePhoneInput(phone: string): string {
  return (phone || '')
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u00A0]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isValidPhoneNumber(phone: string): boolean {
  const clean = normalizePhoneInput(phone);
  if (!clean) return false;
  if (!/^[0-9\s\-()]+$/.test(clean)) return false;
  const digits = clean.replace(/\D/g, '');
  return digits.length === 10;
}

export function canonicalizePhoneDigits(phone: string): string {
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

export function toE164PhoneNumber(phone: string): string {
  const clean = normalizePhoneInput(phone);
  if (!clean) return '';
  if (clean.startsWith('+')) {
    const digits = clean.replace(/\D/g, '');
    return digits.length >= 9 && digits.length <= 15 ? `+${digits}` : '';
  }
  const canonical = canonicalizePhoneDigits(clean);
  return canonical ? `+${canonical}` : '';
}

export function formatTelHref(phone?: string): string | null {
  const clean = normalizePhoneInput(phone || '');
  if (!clean) return null;
  const stripped = clean.replace(/[\s\-()]/g, '');
  return stripped ? `tel:${stripped}` : null;
}

export function formatWhatsAppHref(phone?: string, text?: string): string | null {
  const clean = normalizePhoneInput(phone || '');
  if (!clean) return null;
  let digits = clean.replace(/\D/g, '');
  if (!digits) return null;
  // Convert local Tanzanian format 07xxxxxxxx / 06xxxxxxxx -> 2557xxxxxxxx
  if (digits.startsWith('0') && digits.length >= 9 && digits.length <= 10) {
    digits = `255${digits.slice(1)}`;
  }
  if (digits.length < 7 || digits.length > 15) return null;
  const base = `https://wa.me/${digits}`;
  return text ? `${base}?text=${encodeURIComponent(text)}` : base;
}

export function hasAnySupportContact(c?: {
  phone?: string;
  whatsapp?: string;
  email?: string;
  note?: string;
}): boolean {
  if (!c) return false;
  return Boolean(
    (c.phone || '').trim() ||
      (c.whatsapp || '').trim() ||
      (c.email || '').trim() ||
      (c.note || '').trim()
  );
}

/**
 * Formats the current local date as DD/MM/YYYY (e.g., 20/12/2026) so the
 * Head Teacher date line updates automatically every day.
 */
export function formatCurrentDateDDMMYYYY(date: Date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

