export interface ParsedNumberResult {
  ok: true;
  value: number;
}

export interface ParsedNumberError {
  ok: false;
  error: string;
}

export type ParseQuantityResult = ParsedNumberResult | ParsedNumberError;

export function stripInvisibleSpaces(raw: string): string {
  return raw.replace(/[\u00A0\u202F\u200B-\u200D\uFEFF]/g, ' ');
}

export function cleanText(raw: unknown, maxLen = 500): string {
  if (raw === null || raw === undefined) return '';
  const str = stripInvisibleSpaces(String(raw)).replace(/\s+/g, ' ').trim();
  return str.slice(0, maxLen);
}

/**
 * Normalizes references and codes as text, removing superfluous spaces.
 * Prevents trailing ".0" when Excel stores numeric codes as floats.
 */
export function cleanTextCode(raw: unknown, maxLen = 80): string {
  if (raw === null || raw === undefined) return '';
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) return '';
    return String(raw).trim().slice(0, maxLen);
  }
  const str = stripInvisibleSpaces(String(raw)).replace(/\s+/g, ' ').trim();
  return str.slice(0, maxLen);
}

export function normalizeHeader(raw: unknown): string {
  return stripInvisibleSpaces(String(raw ?? ''))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['"`´’]/g, ' ')
    .replace(/[°:;.,/\\()\[\]{}\-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeLookupKey(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Unit cleaning rules:
 * - Pcs / pcs / Pc (and piece variants) -> "Pcs"
 * - All variants of Mètres (m, ml, mt, mts, metre, metres, mètre, mètres, meter...) -> "Mètres"
 */
export function normalizeUnit(raw: unknown): string {
  const cleaned = cleanText(raw, 40);
  if (!cleaned) return '';

  const compact = normalizeLookupKey(cleaned);
  if (
    compact === 'pc' ||
    compact === 'pcs' ||
    compact === 'pce' ||
    compact === 'pces' ||
    compact === 'piece' ||
    compact === 'pieces'
  ) {
    return 'Pcs';
  }

  if (
    compact === 'm' ||
    compact === 'ml' ||
    compact === 'mt' ||
    compact === 'mts' ||
    compact === 'mtr' ||
    compact === 'mtrs' ||
    compact === 'metre' ||
    compact === 'metres' ||
    compact === 'meter' ||
    compact === 'meters' ||
    compact === 'metr' ||
    compact === 'metreslineaires' ||
    compact === 'metrelineaire'
  ) {
    return 'Mètres';
  }

  return cleaned;
}

/**
 * Department cleaning rules:
 * - "Cuisne" and "cuisine" (any case/spacing typo) -> "Cuisine"
 * - "C outure" (extra spaces / case) -> "Couture"
 */
export function normalizeDepartment(raw: unknown): string {
  const cleaned = cleanText(raw, 100);
  if (!cleaned) return '';

  const compact = normalizeLookupKey(cleaned);
  if (compact === 'cuisine' || compact === 'cuisne' || compact === 'cuissine' || compact === 'cuizine') {
    return 'Cuisine';
  }
  if (compact === 'couture' || compact === 'coutur') {
    return 'Couture';
  }

  return cleaned;
}

/**
 * Strict quantity parser supporting numeric values and text numbers like "462.8",
 * "462,8", "1 200,5", "1,200.50". Rejects invalid text and out-of-range values.
 */
export function parseStrictQuantity(
  raw: unknown,
  options: { allowEmpty?: boolean; requirePositive?: boolean; fieldLabel?: string } = {}
): ParseQuantityResult {
  const label = options.fieldLabel || 'Quantité';

  if (raw === null || raw === undefined) {
    return options.allowEmpty
      ? { ok: true, value: 0 }
      : { ok: false, error: `${label} manquante.` };
  }

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw)) {
      return { ok: false, error: `${label} invalide (${String(raw)}).` };
    }
    if (options.requirePositive ? raw <= 0 : raw < 0) {
      return {
        ok: false,
        error: options.requirePositive
          ? `${label} doit être strictement supérieure à 0 (reçu : ${raw}).`
          : `${label} doit être positive ou nulle (reçu : ${raw}).`,
      };
    }
    return { ok: true, value: raw };
  }

  const rawText = stripInvisibleSpaces(String(raw)).trim();
  if (!rawText) {
    return options.allowEmpty
      ? { ok: true, value: 0 }
      : { ok: false, error: `${label} manquante.` };
  }

  // Strip internal spaces (e.g. "1 200,5")
  let normalized = rawText.replace(/\s+/g, '');

  const hasComma = normalized.includes(',');
  const hasDot = normalized.includes('.');
  if (hasComma && hasDot) {
    // Whichever separator appears last is the decimal mark
    if (normalized.lastIndexOf(',') > normalized.lastIndexOf('.')) {
      normalized = normalized.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = normalized.replace(/,/g, '');
    }
  } else if (hasComma) {
    normalized = normalized.replace(',', '.');
  }

  if (!/^[+-]?\d+(?:\.\d+)?$/.test(normalized)) {
    return { ok: false, error: `${label} invalide : "${rawText}".` };
  }

  const value = Number(normalized);
  if (!Number.isFinite(value)) {
    return { ok: false, error: `${label} invalide : "${rawText}".` };
  }
  if (options.requirePositive ? value <= 0 : value < 0) {
    return {
      ok: false,
      error: options.requirePositive
        ? `${label} doit être strictement supérieure à 0 (reçu : "${rawText}").`
        : `${label} doit être positive ou nulle (reçu : "${rawText}").`,
    };
  }

  return { ok: true, value };
}

export function isRealCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export function formatIsoDateUtc(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseDateString(raw: string): { ok: true; value: string } | { ok: false; error: string } {
  const s = stripInvisibleSpaces(raw).trim();
  if (!s) return { ok: false, error: 'Date vide.' };

  // ISO YYYY-MM-DD or YYYY-MM-DDTHH:mm...
  const isoMatch = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (!isRealCalendarDate(y, m, d)) {
      return { ok: false, error: `Date invalide : "${s}".` };
    }
    return { ok: true, value: formatIsoDateUtc(y, m, d) };
  }

  // French DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  const frMatch = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:\s.*)?$/);
  if (frMatch) {
    const d = Number(frMatch[1]);
    const m = Number(frMatch[2]);
    let y = Number(frMatch[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    if (!isRealCalendarDate(y, m, d)) {
      return { ok: false, error: `Date invalide : "${s}".` };
    }
    return { ok: true, value: formatIsoDateUtc(y, m, d) };
  }

  return { ok: false, error: `Format de date non reconnu : "${s}".` };
}

export function canonicalQuantityString(value: number): string {
  // Normalize floating noise (e.g. 462.80000000000001 -> "462.8")
  return Number(value.toFixed(6)).toString();
}

export function buildMovementOccurrenceKey(input: {
  type: 'entree' | 'sortie';
  reference: string;
  date_mouvement: string;
  quantite: number;
  remarque: string;
}): string {
  return [
    input.type,
    cleanTextCode(input.reference).toUpperCase(),
    input.date_mouvement.trim(),
    canonicalQuantityString(input.quantite),
    cleanText(input.remarque, 460).toLowerCase(),
  ].join('|');
}
