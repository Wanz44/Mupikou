import crypto from 'node:crypto';
import { neon, type NeonQueryFunction, type NeonQueryPromise } from '@neondatabase/serverless';
import type { SessionTokenPayload } from './auth.ts';
import { checkUserHasPermission } from './rolesStore.ts';
import {
  buildMovementOccurrenceKey,
  cleanText,
  cleanTextCode,
  normalizeDepartment,
  normalizeUnit,
  parseDateString,
  parseStrictQuantity,
} from '../src/utils/stockNormalizers.ts';

export type StockActionPermission = 'read' | 'create' | 'update' | 'adjust_stock';

export interface StockArticleRow {
  company_id: string;
  reference: string;
  code_couleur: string | null;
  designation: string;
  categorie: string | null;
  seuil_alerte: number;
  stock_initial: number;
  unite: string | null;
  departement: string | null;
  emplacement: string | null;
  remarque: string | null;
  updated_at: string | null;
}

export interface StockInventoryRow extends StockArticleRow {
  entrees: number;
  sorties: number;
  stock_final: number;
  statut: string;
}

export interface StockMovementRow {
  id: number | string;
  company_id: string;
  reference: string;
  type: 'entree' | 'sortie';
  quantite: number;
  date_mouvement: string;
  remarque: string | null;
  cree_par: string | null;
  created_at: string;
  designation?: string | null;
  unite?: string | null;
  emplacement?: string | null;
}

export interface StockUnitSummaryRow {
  unite: string;
  articlesCount: number;
  entrees: number;
  sorties: number;
  stockFinal: number;
}

export interface StockMovementDailyPoint {
  date: string;
  entreesCount: number;
  sortiesCount: number;
}

export interface StockInventorySummary {
  totalArticles: number;
  alertCount: number;
  ruptureCount: number;
  entreesCount: number;
  sortiesCount: number;
  totalMovementsCount: number;
  byUnit: StockUnitSummaryRow[];
  dailyMovements: StockMovementDailyPoint[];
}

export interface StockWarehouseUnitRow {
  emplacement: string;
  departement: string;
  unite: string;
  articles_count: number;
  entrees: number;
  sorties: number;
  stock_final: number;
  alert_count: number;
}

export interface StockWarehouseRow {
  emplacement: string;
  departement: string;
  articles_count: number;
  alert_count: number;
  by_unit: StockUnitSummaryRow[];
}

export function groupWarehouseRowsByUnit(rows: StockWarehouseUnitRow[]): StockWarehouseRow[] {
  const map = new Map<string, StockWarehouseRow>();
  for (const r of rows) {
    const emplacement = r.emplacement || 'Non assigné';
    const departement = r.departement || 'Général';
    const unite = (r.unite || '').trim() || 'Sans unité';
    const key = `${emplacement}\u0000${departement}`;
    let entry = map.get(key);
    if (!entry) {
      entry = {
        emplacement,
        departement,
        articles_count: 0,
        alert_count: 0,
        by_unit: [],
      };
      map.set(key, entry);
    }
    const articlesCount = Number(r.articles_count || 0);
    const alertCount = Number(r.alert_count || 0);
    entry.articles_count += articlesCount;
    entry.alert_count += alertCount;
    entry.by_unit.push({
      unite,
      articlesCount,
      entrees: Number(r.entrees || 0),
      sorties: Number(r.sorties || 0),
      stockFinal: Number(r.stock_final || 0),
    });
  }
  const result = Array.from(map.values());
  for (const w of result) {
    w.by_unit.sort((a, b) => a.unite.localeCompare(b.unite, 'fr'));
  }
  result.sort(
    (a, b) =>
      a.emplacement.localeCompare(b.emplacement, 'fr') ||
      a.departement.localeCompare(b.departement, 'fr')
  );
  return result;
}

export interface StockQueryResult<T> {
  ok: true;
  status: number;
  data: T;
}

export interface StockErrorResult {
  ok: false;
  status: number;
  error: string;
  code?: string;
}

type SqlClient = NeonQueryFunction<false, false>;

function getDatabaseUrl(): string {
  const raw = (process.env.DATABASE_URL || '').trim();
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}

export function isStockDatabaseConfigured(): boolean {
  const dsn = getDatabaseUrl();
  return dsn.startsWith('postgres://') || dsn.startsWith('postgresql://');
}

function getSqlClient(): SqlClient | null {
  const dsn = getDatabaseUrl();
  if (!dsn.startsWith('postgres://') && !dsn.startsWith('postgresql://')) return null;
  return neon(dsn);
}

function parsePositiveInt(raw: unknown, fallback: number, min = 1, max = 100): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

function cleanOptionalText(raw: unknown, maxLen = 200): string | null {
  if (raw === undefined || raw === null) return null;
  const s = String(raw).trim();
  if (!s) return null;
  return s.slice(0, maxLen);
}

function cleanRequiredText(raw: unknown, maxLen = 200): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (!s) return null;
  return s.slice(0, maxLen);
}

function parseNonNegativeNumber(raw: unknown, fallback = 0): number | null {
  if (raw === undefined || raw === null || raw === '') return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function isValidIsoDate(raw: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(raw);
}

interface PgErrorInfo {
  code: string;
  message: string;
  detail: string;
  hint: string;
  table: string;
  column: string;
}

function readPgErrorInfo(err: unknown): PgErrorInfo {
  if (!err || typeof err !== 'object') {
    return { code: '', message: String(err || ''), detail: '', hint: '', table: '', column: '' };
  }
  const e = err as {
    code?: unknown;
    message?: unknown;
    detail?: unknown;
    hint?: unknown;
    table?: unknown;
    column?: unknown;
    cause?: unknown;
    sourceError?: unknown;
  };
  const nested =
    (e.cause && typeof e.cause === 'object' ? e.cause : undefined) ??
    (e.sourceError && typeof e.sourceError === 'object' ? e.sourceError : undefined);
  const c = nested as
    | { code?: unknown; message?: unknown; detail?: unknown; hint?: unknown; table?: unknown; column?: unknown }
    | undefined;
  return {
    code: String(e.code || c?.code || ''),
    message: String(e.message || c?.message || ''),
    detail: String(e.detail || c?.detail || ''),
    hint: String(e.hint || c?.hint || ''),
    table: String(e.table || c?.table || ''),
    column: String(e.column || c?.column || ''),
  };
}

export function mapStockDatabaseError(err: unknown): StockErrorResult {
  const info = readPgErrorInfo(err);
  const { code, message, detail, hint, table, column } = info;
  const combined = `${message} ${detail}`.trim();

  if (/stock insuffisant/i.test(combined)) {
    const cleanMsg = /stock insuffisant/i.test(message) ? message : 'Stock insuffisant';
    return {
      ok: false,
      status: 409,
      code: 'INSUFFICIENT_STOCK',
      error: cleanMsg,
    };
  }
  if (code === '23505') {
    return {
      ok: false,
      status: 409,
      code: 'DUPLICATE_REFERENCE',
      error: 'Une référence d’article identique existe déjà pour cette entreprise.',
    };
  }
  if (code === '23503') {
    return {
      ok: false,
      status: 404,
      code: 'REFERENCE_NOT_FOUND',
      error: 'Article introuvable pour cette référence.',
    };
  }
  if (code === '23514') {
    return {
      ok: false,
      status: 400,
      code: 'CHECK_VIOLATION',
      error: message || 'Valeur invalide rejetée par la base de données.',
    };
  }
  if (code === '22P02') {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_SYNTAX',
      error: `Format de données invalide (${code})${message ? ` : ${message}` : ''}.`,
    };
  }
  if (code === '42P01' || code === '3F000') {
    console.error('[stockStore] Schema/table missing:', { code, message, detail, hint });
    return {
      ok: false,
      status: 500,
      code: 'SCHEMA_MISSING',
      error: `Schéma ou table stock introuvable dans Neon PostgreSQL (${code})${message ? ` : ${message}` : ''}.`,
    };
  }
  if (code === '42703') {
    console.error('[stockStore] Undefined column:', { code, message, table, column, hint });
    return {
      ok: false,
      status: 500,
      code: 'UNDEFINED_COLUMN',
      error: `Colonne introuvable dans le schéma stock (${code})${message ? ` : ${message}` : ''}.`,
    };
  }
  if (code === '42883' || code === '42804' || code === '42P18' || code === '42P08') {
    console.error('[stockStore] SQL type mismatch:', { code, message, detail, hint });
    return {
      ok: false,
      status: 500,
      code: 'SQL_TYPE_MISMATCH',
      error: `Incompatibilité de type SQL sur la base Neon (${code})${message ? ` : ${message}` : ''}.`,
    };
  }
  if (code === '42501') {
    console.error('[stockStore] Insufficient privilege:', { code, message, detail });
    return {
      ok: false,
      status: 500,
      code: 'INSUFFICIENT_PRIVILEGE',
      error: 'Accès refusé par PostgreSQL sur le schéma stock (permissions SQL insuffisantes, code 42501).',
    };
  }
  if (code === '42601') {
    console.error('[stockStore] SQL syntax error:', { code, message, detail });
    return {
      ok: false,
      status: 500,
      code: 'SQL_SYNTAX_ERROR',
      error: 'Erreur de syntaxe SQL lors de la lecture Neon (code 42601).',
    };
  }
  if (code === '28P01' || code === '28000') {
    console.error('[stockStore] Database authentication failed:', { code });
    return {
      ok: false,
      status: 500,
      code: 'DB_AUTH_FAILED',
      error: `Authentification refusée par Neon PostgreSQL (vérifiez DATABASE_URL, code ${code}).`,
    };
  }
  if (code === '3D000') {
    console.error('[stockStore] Database not found:', { code });
    return {
      ok: false,
      status: 500,
      code: 'DB_NOT_FOUND',
      error: 'Base de données introuvable dans DATABASE_URL (code 3D000).',
    };
  }
  if (
    code === '08001' ||
    code === '08006' ||
    code === '08003' ||
    code === '57P01' ||
    code === 'ENOTFOUND' ||
    code === 'ECONNREFUSED' ||
    code === 'ETIMEDOUT' ||
    /fetch failed|network|enotfound|econnrefused|etimedout|connect/i.test(message)
  ) {
    console.error('[stockStore] Neon connection error:', { code, message });
    return {
      ok: false,
      status: 503,
      code: code || 'DB_CONNECTION_ERROR',
      error: `Connexion à Neon PostgreSQL impossible${code ? ` (${code})` : ''}. Vérifiez DATABASE_URL et l’état de la base.`,
    };
  }

  console.error('[stockStore] Unexpected database error:', { code, message, detail, hint, table, column });
  const suffix = code ? ` (code ${code})` : '';
  return {
    ok: false,
    status: 500,
    code: code || 'DATABASE_ERROR',
    error: `Erreur lors de la communication avec la base Neon PostgreSQL${suffix}.`,
  };
}

export async function checkStockPermission(
  sql: SqlClient | null,
  claims: SessionTokenPayload,
  action: StockActionPermission
): Promise<boolean> {
  return checkUserHasPermission(claims, `products:${action}`, sql);
}

function getDbUnavailableError(): StockErrorResult {
  return {
    ok: false,
    status: 503,
    code: 'DATABASE_NOT_CONFIGURED',
    error: 'Base de données Neon non configurée (DATABASE_URL manquant côté serveur).',
  };
}

function getForbiddenError(action: StockActionPermission): StockErrorResult {
  return {
    ok: false,
    status: 403,
    code: 'FORBIDDEN',
    error: `Permission insuffisante : products:${action} requise.`,
  };
}

export async function listStockArticles(
  claims: SessionTokenPayload,
  params: {
    q?: unknown;
    categorie?: unknown;
    emplacement?: unknown;
    departement?: unknown;
    page?: unknown;
    pageSize?: unknown;
  }
): Promise<
  | StockQueryResult<{
      items: StockArticleRow[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
    }>
  | StockErrorResult
> {
  const sql = getSqlClient();
  if (!sql) return getDbUnavailableError();
  if (!(await checkStockPermission(sql, claims, 'read'))) return getForbiddenError('read');

  const companyId = claims.companyId;
  const page = parsePositiveInt(params.page, 1, 1, 10000);
  const pageSize = parsePositiveInt(params.pageSize, 20, 1, 100);
  const offset = (page - 1) * pageSize;

  const q = cleanOptionalText(params.q, 120);
  const searchPattern = q ? `%${q}%` : '';
  const categorie = cleanOptionalText(params.categorie, 100) || '';
  const emplacement = cleanOptionalText(params.emplacement, 100) || '';
  const departement = cleanOptionalText(params.departement, 100) || '';

  try {
    const countRows = (await sql`
      SELECT COUNT(*)::int AS total
      FROM stock.articles
      WHERE company_id = ${companyId}
        AND (${searchPattern}::text = '' OR (
          COALESCE(reference::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(designation::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(code_couleur::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(categorie::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(emplacement::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(departement::text, '') ILIKE ${searchPattern}::text
        ))
        AND (${categorie}::text = '' OR COALESCE(categorie::text, '') = ${categorie}::text)
        AND (${emplacement}::text = '' OR COALESCE(emplacement::text, '') = ${emplacement}::text)
        AND (${departement}::text = '' OR COALESCE(departement::text, '') = ${departement}::text)
    `) as Array<{ total: number }>;

    const items = (await sql`
      SELECT *
      FROM stock.articles
      WHERE company_id = ${companyId}
        AND (${searchPattern}::text = '' OR (
          COALESCE(reference::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(designation::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(code_couleur::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(categorie::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(emplacement::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(departement::text, '') ILIKE ${searchPattern}::text
        ))
        AND (${categorie}::text = '' OR COALESCE(categorie::text, '') = ${categorie}::text)
        AND (${emplacement}::text = '' OR COALESCE(emplacement::text, '') = ${emplacement}::text)
        AND (${departement}::text = '' OR COALESCE(departement::text, '') = ${departement}::text)
      ORDER BY reference ASC
      LIMIT ${pageSize}
      OFFSET ${offset}
    `) as StockArticleRow[];

    const total = Number(countRows[0]?.total || 0);
    return {
      ok: true,
      status: 200,
      data: {
        items,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  } catch (err) {
    return mapStockDatabaseError(err);
  }
}

export async function listStockInventory(
  claims: SessionTokenPayload,
  params: {
    q?: unknown;
    categorie?: unknown;
    emplacement?: unknown;
    departement?: unknown;
    statut?: unknown;
    page?: unknown;
    pageSize?: unknown;
  }
): Promise<
  | StockQueryResult<{
      items: StockInventoryRow[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
      summary: StockInventorySummary;
      alertItems: StockInventoryRow[];
    }>
  | StockErrorResult
> {
  const sql = getSqlClient();
  if (!sql) return getDbUnavailableError();
  if (!(await checkStockPermission(sql, claims, 'read'))) return getForbiddenError('read');

  const companyId = claims.companyId;
  const page = parsePositiveInt(params.page, 1, 1, 10000);
  const pageSize = parsePositiveInt(params.pageSize, 20, 1, 100);
  const offset = (page - 1) * pageSize;

  const q = cleanOptionalText(params.q, 120);
  const searchPattern = q ? `%${q}%` : '';
  const categorie = cleanOptionalText(params.categorie, 100) || '';
  const emplacement = cleanOptionalText(params.emplacement, 100) || '';
  const departement = cleanOptionalText(params.departement, 100) || '';
  const statut = cleanOptionalText(params.statut, 60) || '';

  try {
    const summaryRows = (await sql`
      SELECT
        COUNT(*)::int AS total_articles,
        COUNT(*) FILTER (WHERE COALESCE(stock_final, 0) <= COALESCE(seuil_alerte, 0) AND COALESCE(stock_final, 0) > 0)::int AS alert_count,
        COUNT(*) FILTER (WHERE COALESCE(stock_final, 0) <= 0)::int AS rupture_count
      FROM stock.inventaire
      WHERE company_id = ${companyId}
    `) as Array<{
      total_articles: number;
      alert_count: number;
      rupture_count: number;
    }>;

    const byUnitRows = (await sql`
      SELECT
        COALESCE(NULLIF(TRIM(unite::text), ''), 'Sans unité') AS unite,
        COUNT(*)::int AS articles_count,
        COALESCE(SUM(entrees), 0)::float8 AS entrees,
        COALESCE(SUM(sorties), 0)::float8 AS sorties,
        COALESCE(SUM(stock_final), 0)::float8 AS stock_final
      FROM stock.inventaire
      WHERE company_id = ${companyId}
      GROUP BY COALESCE(NULLIF(TRIM(unite::text), ''), 'Sans unité')
      ORDER BY unite ASC
    `) as Array<{
      unite: string;
      articles_count: number;
      entrees: number;
      sorties: number;
      stock_final: number;
    }>;

    const movCountRows = (await sql`
      SELECT
        COUNT(*)::int AS total_count,
        COUNT(*) FILTER (WHERE LOWER(COALESCE(type::text, '')) = 'entree')::int AS entrees_count,
        COUNT(*) FILTER (WHERE LOWER(COALESCE(type::text, '')) = 'sortie')::int AS sorties_count
      FROM stock.mouvements
      WHERE company_id = ${companyId}
    `) as Array<{
      total_count: number;
      entrees_count: number;
      sorties_count: number;
    }>;

    const dailyRows = (await sql`
      SELECT
        TO_CHAR(date_mouvement::date, 'YYYY-MM-DD') AS date,
        COUNT(*) FILTER (WHERE LOWER(COALESCE(type::text, '')) = 'entree')::int AS entrees_count,
        COUNT(*) FILTER (WHERE LOWER(COALESCE(type::text, '')) = 'sortie')::int AS sorties_count
      FROM stock.mouvements
      WHERE company_id = ${companyId}
        AND date_mouvement >= (CURRENT_DATE - INTERVAL '13 days')
      GROUP BY date_mouvement::date
      ORDER BY date_mouvement::date ASC
    `) as Array<{
      date: string;
      entrees_count: number;
      sorties_count: number;
    }>;

    const alertItems = (await sql`
      SELECT *
      FROM stock.inventaire
      WHERE company_id = ${companyId}
        AND COALESCE(stock_final, 0) <= COALESCE(seuil_alerte, 0)
      ORDER BY stock_final ASC, reference ASC
      LIMIT 10
    `) as StockInventoryRow[];

    const countRows = (await sql`
      SELECT COUNT(*)::int AS total
      FROM stock.inventaire
      WHERE company_id = ${companyId}
        AND (${searchPattern}::text = '' OR (
          COALESCE(reference::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(designation::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(code_couleur::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(categorie::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(emplacement::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(departement::text, '') ILIKE ${searchPattern}::text
        ))
        AND (${categorie}::text = '' OR COALESCE(categorie::text, '') = ${categorie}::text)
        AND (${emplacement}::text = '' OR COALESCE(emplacement::text, '') = ${emplacement}::text)
        AND (${departement}::text = '' OR COALESCE(departement::text, '') = ${departement}::text)
        AND (${statut}::text = '' OR COALESCE(statut::text, '') = ${statut}::text)
    `) as Array<{ total: number }>;

    const items = (await sql`
      SELECT *
      FROM stock.inventaire
      WHERE company_id = ${companyId}
        AND (${searchPattern}::text = '' OR (
          COALESCE(reference::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(designation::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(code_couleur::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(categorie::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(emplacement::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(departement::text, '') ILIKE ${searchPattern}::text
        ))
        AND (${categorie}::text = '' OR COALESCE(categorie::text, '') = ${categorie}::text)
        AND (${emplacement}::text = '' OR COALESCE(emplacement::text, '') = ${emplacement}::text)
        AND (${departement}::text = '' OR COALESCE(departement::text, '') = ${departement}::text)
        AND (${statut}::text = '' OR COALESCE(statut::text, '') = ${statut}::text)
      ORDER BY stock_final ASC, reference ASC
      LIMIT ${pageSize}
      OFFSET ${offset}
    `) as StockInventoryRow[];

    const s = summaryRows[0];
    const mc = movCountRows[0];
    const total = Number(countRows[0]?.total || 0);
    return {
      ok: true,
      status: 200,
      data: {
        items,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        summary: {
          totalArticles: Number(s?.total_articles || 0),
          alertCount: Number(s?.alert_count || 0),
          ruptureCount: Number(s?.rupture_count || 0),
          entreesCount: Number(mc?.entrees_count || 0),
          sortiesCount: Number(mc?.sorties_count || 0),
          totalMovementsCount: Number(mc?.total_count || 0),
          byUnit: byUnitRows.map((row) => ({
            unite: row.unite || 'Sans unité',
            articlesCount: Number(row.articles_count || 0),
            entrees: Number(row.entrees || 0),
            sorties: Number(row.sorties || 0),
            stockFinal: Number(row.stock_final || 0),
          })),
          dailyMovements: dailyRows.map((row) => ({
            date: String(row.date || ''),
            entreesCount: Number(row.entrees_count || 0),
            sortiesCount: Number(row.sorties_count || 0),
          })),
        },
        alertItems,
      },
    };
  } catch (err) {
    return mapStockDatabaseError(err);
  }
}

export async function listStockMovements(
  claims: SessionTokenPayload,
  params: {
    type?: unknown;
    reference?: unknown;
    q?: unknown;
    page?: unknown;
    pageSize?: unknown;
  }
): Promise<
  | StockQueryResult<{
      items: StockMovementRow[];
      total: number;
      page: number;
      pageSize: number;
      totalPages: number;
    }>
  | StockErrorResult
> {
  const sql = getSqlClient();
  if (!sql) return getDbUnavailableError();
  if (!(await checkStockPermission(sql, claims, 'read'))) return getForbiddenError('read');

  const companyId = claims.companyId;
  const page = parsePositiveInt(params.page, 1, 1, 10000);
  const pageSize = parsePositiveInt(params.pageSize, 20, 1, 100);
  const offset = (page - 1) * pageSize;

  const rawType = typeof params.type === 'string' ? params.type.trim().toLowerCase() : '';
  const typeFilter = rawType === 'entree' || rawType === 'sortie' ? rawType : '';
  const referenceFilter = cleanOptionalText(params.reference, 80) || '';
  const q = cleanOptionalText(params.q, 120);
  const searchPattern = q ? `%${q}%` : '';

  try {
    const countRows = (await sql`
      SELECT COUNT(*)::int AS total
      FROM stock.mouvements m
      LEFT JOIN stock.articles a
        ON a.company_id = m.company_id AND a.reference = m.reference
      WHERE m.company_id = ${companyId}
        AND (${typeFilter}::text = '' OR COALESCE(m.type::text, '') = ${typeFilter}::text)
        AND (${referenceFilter}::text = '' OR COALESCE(m.reference::text, '') = ${referenceFilter}::text)
        AND (${searchPattern}::text = '' OR (
          COALESCE(m.reference::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(a.designation::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(m.remarque::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(m.cree_par::text, '') ILIKE ${searchPattern}::text
        ))
    `) as Array<{ total: number }>;

    const items = (await sql`
      SELECT
        m.id,
        m.company_id,
        m.reference,
        m.type,
        m.quantite,
        m.date_mouvement,
        m.remarque,
        m.cree_par,
        m.created_at,
        a.designation,
        a.unite,
        a.emplacement
      FROM stock.mouvements m
      LEFT JOIN stock.articles a
        ON a.company_id = m.company_id AND a.reference = m.reference
      WHERE m.company_id = ${companyId}
        AND (${typeFilter}::text = '' OR COALESCE(m.type::text, '') = ${typeFilter}::text)
        AND (${referenceFilter}::text = '' OR COALESCE(m.reference::text, '') = ${referenceFilter}::text)
        AND (${searchPattern}::text = '' OR (
          COALESCE(m.reference::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(a.designation::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(m.remarque::text, '') ILIKE ${searchPattern}::text
          OR COALESCE(m.cree_par::text, '') ILIKE ${searchPattern}::text
        ))
      ORDER BY m.date_mouvement DESC, m.created_at DESC, m.id DESC
      LIMIT ${pageSize}
      OFFSET ${offset}
    `) as StockMovementRow[];

    const total = Number(countRows[0]?.total || 0);
    return {
      ok: true,
      status: 200,
      data: {
        items,
        total,
        page,
        pageSize,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    };
  } catch (err) {
    return mapStockDatabaseError(err);
  }
}

export async function listStockWarehouses(
  claims: SessionTokenPayload
): Promise<StockQueryResult<{ items: StockWarehouseRow[] }> | StockErrorResult> {
  const sql = getSqlClient();
  if (!sql) return getDbUnavailableError();
  if (!(await checkStockPermission(sql, claims, 'read'))) return getForbiddenError('read');

  try {
    const unitRows = (await sql`
      SELECT
        COALESCE(NULLIF(TRIM(emplacement::text), ''), 'Non assigné') AS emplacement,
        COALESCE(NULLIF(TRIM(departement::text), ''), 'Général') AS departement,
        COALESCE(NULLIF(TRIM(unite::text), ''), 'Sans unité') AS unite,
        COUNT(*)::int AS articles_count,
        COALESCE(SUM(entrees), 0)::float8 AS entrees,
        COALESCE(SUM(sorties), 0)::float8 AS sorties,
        COALESCE(SUM(stock_final), 0)::float8 AS stock_final,
        COUNT(*) FILTER (WHERE COALESCE(stock_final, 0) <= COALESCE(seuil_alerte, 0))::int AS alert_count
      FROM stock.inventaire
      WHERE company_id = ${claims.companyId}
      GROUP BY
        COALESCE(NULLIF(TRIM(emplacement::text), ''), 'Non assigné'),
        COALESCE(NULLIF(TRIM(departement::text), ''), 'Général'),
        COALESCE(NULLIF(TRIM(unite::text), ''), 'Sans unité')
      ORDER BY emplacement ASC, departement ASC, unite ASC
    `) as StockWarehouseUnitRow[];

    return { ok: true, status: 200, data: { items: groupWarehouseRowsByUnit(unitRows) } };
  } catch (err) {
    return mapStockDatabaseError(err);
  }
}

export function validateArticlePayload(
  raw: Record<string, unknown>,
  options: { requireReference: boolean; requireDesignation: boolean }
):
  | {
      ok: true;
      data: {
        reference: string | null;
        code_couleur: string | null;
        designation: string | null;
        categorie: string | null;
        seuil_alerte: number;
        stock_initial: number;
        unite: string | null;
        departement: string | null;
        emplacement: string | null;
        remarque: string | null;
      };
    }
  | { ok: false; error: string } {
  const reference = cleanTextCode(raw.reference, 80);
  if (options.requireReference && !reference) {
    return { ok: false, error: 'La référence de l’article est obligatoire.' };
  }
  const designation = cleanText(raw.designation, 200);
  if (options.requireDesignation && !designation) {
    return { ok: false, error: 'La désignation de l’article est obligatoire.' };
  }
  const seuilParsed = parseStrictQuantity(raw.seuil_alerte, {
    allowEmpty: true,
    requirePositive: false,
    fieldLabel: 'Le seuil d’alerte',
  });
  if (!seuilParsed.ok) {
    return { ok: false, error: seuilParsed.error };
  }
  const initialParsed = parseStrictQuantity(raw.stock_initial, {
    allowEmpty: true,
    requirePositive: false,
    fieldLabel: 'Le stock initial',
  });
  if (!initialParsed.ok) {
    return { ok: false, error: initialParsed.error };
  }

  return {
    ok: true,
    data: {
      reference: reference || null,
      code_couleur: cleanTextCode(raw.code_couleur, 60) || null,
      designation: designation || null,
      categorie: cleanOptionalText(raw.categorie, 100),
      seuil_alerte: Math.trunc(seuilParsed.value),
      stock_initial: initialParsed.value,
      unite: normalizeUnit(raw.unite) || null,
      departement: normalizeDepartment(raw.departement) || null,
      emplacement: cleanOptionalText(raw.emplacement, 120),
      remarque: cleanOptionalText(raw.remarque, 500),
    },
  };
}

export async function createStockArticle(
  claims: SessionTokenPayload,
  body: Record<string, unknown>
): Promise<StockQueryResult<{ item: StockArticleRow }> | StockErrorResult> {
  const sql = getSqlClient();
  if (!sql) return getDbUnavailableError();
  if (!(await checkStockPermission(sql, claims, 'create'))) return getForbiddenError('create');

  const validated = validateArticlePayload(body, {
    requireReference: true,
    requireDesignation: true,
  });
  if (!validated.ok) {
    return { ok: false, status: 400, error: validated.error };
  }

  const d = validated.data;
  try {
    const rows = (await sql`
      INSERT INTO stock.articles (
        company_id,
        reference,
        code_couleur,
        designation,
        categorie,
        seuil_alerte,
        stock_initial,
        unite,
        departement,
        emplacement,
        remarque,
        updated_at
      )
      VALUES (
        ${claims.companyId},
        ${d.reference},
        ${d.code_couleur},
        ${d.designation},
        ${d.categorie},
        ${d.seuil_alerte},
        ${d.stock_initial},
        ${d.unite},
        ${d.departement},
        ${d.emplacement},
        ${d.remarque},
        NOW()
      )
      RETURNING *
    `) as StockArticleRow[];

    return { ok: true, status: 201, data: { item: rows[0] } };
  } catch (err) {
    return mapStockDatabaseError(err);
  }
}

export async function updateStockArticle(
  claims: SessionTokenPayload,
  referenceParam: unknown,
  body: Record<string, unknown>
): Promise<StockQueryResult<{ item: StockArticleRow }> | StockErrorResult> {
  const sql = getSqlClient();
  if (!sql) return getDbUnavailableError();
  if (!(await checkStockPermission(sql, claims, 'update'))) return getForbiddenError('update');

  const reference = cleanRequiredText(referenceParam ?? body.reference, 80);
  if (!reference) {
    return { ok: false, status: 400, error: 'La référence de l’article à modifier est obligatoire.' };
  }

  const validated = validateArticlePayload({ ...body, reference }, {
    requireReference: true,
    requireDesignation: true,
  });
  if (!validated.ok) {
    return { ok: false, status: 400, error: validated.error };
  }

  const d = validated.data;
  try {
    const rows = (await sql`
      UPDATE stock.articles
      SET
        code_couleur = ${d.code_couleur},
        designation = ${d.designation},
        categorie = ${d.categorie},
        seuil_alerte = ${d.seuil_alerte},
        stock_initial = ${d.stock_initial},
        unite = ${d.unite},
        departement = ${d.departement},
        emplacement = ${d.emplacement},
        remarque = ${d.remarque},
        updated_at = NOW()
      WHERE company_id = ${claims.companyId}
        AND reference = ${reference}
      RETURNING *
    `) as StockArticleRow[];

    if (rows.length === 0) {
      return { ok: false, status: 404, error: 'Article introuvable pour cette entreprise.' };
    }
    return { ok: true, status: 200, data: { item: rows[0] } };
  } catch (err) {
    return mapStockDatabaseError(err);
  }
}

export function validateMovementPayload(raw: Record<string, unknown>):
  | {
      ok: true;
      data: {
        reference: string;
        type: 'entree' | 'sortie';
        quantite: number;
        date_mouvement: string;
        remarque: string | null;
      };
    }
  | { ok: false; error: string } {
  const reference = cleanTextCode(raw.reference, 80);
  if (!reference) {
    return { ok: false, error: 'La référence de l’article est obligatoire.' };
  }
  const rawType = typeof raw.type === 'string' ? raw.type.trim().toLowerCase() : '';
  if (rawType !== 'entree' && rawType !== 'sortie') {
    return { ok: false, error: 'Le type de mouvement doit être "entree" ou "sortie".' };
  }
  const qtyParsed = parseStrictQuantity(raw.quantite, {
    allowEmpty: false,
    requirePositive: true,
    fieldLabel: 'La quantité',
  });
  if (!qtyParsed.ok) {
    return { ok: false, error: qtyParsed.error };
  }

  let dateMouvement = new Date().toISOString().slice(0, 10);
  if (typeof raw.date_mouvement === 'string' && raw.date_mouvement.trim()) {
    const trimmedDate = raw.date_mouvement.trim();
    const parsedDate = parseDateString(trimmedDate);
    if (!parsedDate.ok) {
      return { ok: false, error: 'La date du mouvement doit être au format AAAA-MM-JJ.' };
    }
    if (!isValidIsoDate(parsedDate.value)) {
      return { ok: false, error: 'La date du mouvement doit être au format AAAA-MM-JJ.' };
    }
    dateMouvement = parsedDate.value;
  }

  return {
    ok: true,
    data: {
      reference,
      type: rawType,
      quantite: qtyParsed.value,
      date_mouvement: dateMouvement,
      remarque: cleanOptionalText(raw.remarque, 500),
    },
  };
}

export async function createStockMovement(
  claims: SessionTokenPayload,
  body: Record<string, unknown>
): Promise<StockQueryResult<{ item: StockMovementRow }> | StockErrorResult> {
  const sql = getSqlClient();
  if (!sql) return getDbUnavailableError();
  if (!(await checkStockPermission(sql, claims, 'adjust_stock'))) return getForbiddenError('adjust_stock');

  const validated = validateMovementPayload(body);
  if (!validated.ok) {
    return { ok: false, status: 400, error: validated.error };
  }

  const d = validated.data;
  const creePar = (claims.email || claims.name || claims.sub).slice(0, 160);

  try {
    const rows = (await sql`
      INSERT INTO stock.mouvements (
        company_id,
        reference,
        type,
        quantite,
        date_mouvement,
        remarque,
        cree_par
      )
      VALUES (
        ${claims.companyId},
        ${d.reference},
        ${d.type},
        ${d.quantite},
        ${d.date_mouvement},
        ${d.remarque},
        ${creePar}
      )
      RETURNING *
    `) as StockMovementRow[];

    return { ok: true, status: 201, data: { item: rows[0] } };
  } catch (err) {
    return mapStockDatabaseError(err);
  }
}

export async function importStockArticles(
  claims: SessionTokenPayload,
  body: Record<string, unknown>
): Promise<
  | StockQueryResult<{ importedCount: number; errors: Array<{ row: number; error: string }> }>
  | StockErrorResult
> {
  const sql = getSqlClient();
  if (!sql) return getDbUnavailableError();
  if (!(await checkStockPermission(sql, claims, 'adjust_stock'))) return getForbiddenError('adjust_stock');

  if (!Array.isArray(body.rows) || body.rows.length === 0) {
    return { ok: false, status: 400, error: 'Aucune ligne à importer.' };
  }
  if (body.rows.length > 500) {
    return { ok: false, status: 400, error: 'Maximum 500 articles par import.' };
  }

  let importedCount = 0;
  const errors: Array<{ row: number; error: string }> = [];

  for (let i = 0; i < body.rows.length; i += 1) {
    const row = body.rows[i];
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      errors.push({ row: i + 1, error: 'Ligne invalide.' });
      continue;
    }
    const validated = validateArticlePayload(row as Record<string, unknown>, {
      requireReference: true,
      requireDesignation: true,
    });
    if (!validated.ok) {
      errors.push({ row: i + 1, error: validated.error });
      continue;
    }
    const d = validated.data;
    try {
      await sql`
        INSERT INTO stock.articles (
          company_id,
          reference,
          code_couleur,
          designation,
          categorie,
          seuil_alerte,
          stock_initial,
          unite,
          departement,
          emplacement,
          remarque,
          updated_at
        )
        VALUES (
          ${claims.companyId},
          ${d.reference},
          ${d.code_couleur},
          ${d.designation},
          ${d.categorie},
          ${d.seuil_alerte},
          ${d.stock_initial},
          ${d.unite},
          ${d.departement},
          ${d.emplacement},
          ${d.remarque},
          NOW()
        )
        ON CONFLICT (company_id, reference) DO UPDATE SET
          code_couleur = EXCLUDED.code_couleur,
          designation = EXCLUDED.designation,
          categorie = EXCLUDED.categorie,
          seuil_alerte = EXCLUDED.seuil_alerte,
          stock_initial = EXCLUDED.stock_initial,
          unite = EXCLUDED.unite,
          departement = EXCLUDED.departement,
          emplacement = EXCLUDED.emplacement,
          remarque = EXCLUDED.remarque,
          updated_at = NOW()
      `;
      importedCount += 1;
    } catch (err) {
      const mapped = mapStockDatabaseError(err);
      errors.push({ row: i + 1, error: mapped.error });
    }
  }

  return {
    ok: true,
    status: 200,
    data: { importedCount, errors },
  };
}

export interface WorkbookImportSummary {
  articlesCount: number;
  entreesInserted: number;
  entreesSkipped: number;
  sortiesInserted: number;
  sortiesSkipped: number;
  batchCount: number;
}

interface PreparedWorkbookArticle {
  reference: string;
  code_couleur: string | null;
  designation: string;
  categorie: string | null;
  seuil_alerte: number;
  stock_initial: number;
  unite: string | null;
  departement: string | null;
  emplacement: string | null;
  remarque: string | null;
}

interface PreparedWorkbookMovement {
  reference: string;
  type: 'entree' | 'sortie';
  quantite: number;
  date_mouvement: string;
  taggedRemarque: string;
}

export const WORKBOOK_IMPORT_BATCH_SIZE = 200;
const MAX_WORKBOOK_ARTICLES = 5000;
const MAX_WORKBOOK_MOVEMENTS = 10000;

export function chunkArray<T>(items: T[], chunkSize: number): T[][] {
  if (items.length === 0) return [];
  const size = Math.max(1, Math.trunc(chunkSize));
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

/**
 * Generates a deterministic anti-duplication marker stored in stock.mouvements.remarque
 * without modifying the existing Neon schema. Two identical rows in the same workbook
 * receive distinct occurrence indices (#0, #1) so both import once, while re-importing
 * the same file generates identical markers and skips duplicates.
 */
export function buildMovementImportTag(
  companyId: string,
  occurrenceKey: string,
  occurrenceIndex: number
): string {
  const hash = crypto
    .createHash('sha256')
    .update(`${companyId}|v1|${occurrenceKey}|#${occurrenceIndex}`)
    .digest('hex')
    .slice(0, 12);
  return `[IMP:${hash}]`;
}

export function attachImportTag(remarque: string | null, tag: string): string {
  const base = cleanText(remarque ?? '', 460).replace(/\s*\[IMP:[a-f0-9]{12}\]\s*$/i, '').trim();
  return base ? `${base} ${tag}` : tag;
}

export function prepareWorkbookPayload(
  companyId: string,
  body: Record<string, unknown>
):
  | {
      ok: true;
      articles: PreparedWorkbookArticle[];
      entrees: PreparedWorkbookMovement[];
      sorties: PreparedWorkbookMovement[];
    }
  | { ok: false; status: number; error: string } {
  const rawArticles = Array.isArray(body.articles) ? body.articles : [];
  const rawEntrees = Array.isArray(body.entrees) ? body.entrees : [];
  const rawSorties = Array.isArray(body.sorties) ? body.sorties : [];

  if (rawArticles.length === 0 && rawEntrees.length === 0 && rawSorties.length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'Aucune donnée à importer (articles, entrées ou sorties).',
    };
  }
  if (rawArticles.length > MAX_WORKBOOK_ARTICLES) {
    return {
      ok: false,
      status: 400,
      error: `Maximum ${MAX_WORKBOOK_ARTICLES} articles par import.`,
    };
  }
  if (rawEntrees.length + rawSorties.length > MAX_WORKBOOK_MOVEMENTS) {
    return {
      ok: false,
      status: 400,
      error: `Maximum ${MAX_WORKBOOK_MOVEMENTS} mouvements par import.`,
    };
  }

  // Deduplicate articles by reference (case-insensitive) so UNNEST ON CONFLICT never collides within one batch
  const articleMap = new Map<string, PreparedWorkbookArticle>();
  for (let i = 0; i < rawArticles.length; i += 1) {
    const row = rawArticles[i];
    if (!row || typeof row !== 'object' || Array.isArray(row)) {
      return { ok: false, status: 400, error: `Article ligne ${i + 1} : format invalide.` };
    }
    const validated = validateArticlePayload(row as Record<string, unknown>, {
      requireReference: true,
      requireDesignation: true,
    });
    if (!validated.ok) {
      return { ok: false, status: 400, error: `Article ligne ${i + 1} : ${validated.error}` };
    }
    const d = validated.data;
    const key = (d.reference as string).toUpperCase();
    const existing = articleMap.get(key);
    articleMap.set(key, {
      reference: d.reference as string,
      code_couleur: d.code_couleur,
      designation: d.designation as string,
      categorie: d.categorie,
      seuil_alerte: d.seuil_alerte,
      stock_initial: d.stock_initial,
      unite: d.unite,
      departement: d.departement,
      emplacement: d.emplacement || existing?.emplacement || null,
      remarque: d.remarque,
    });
  }

  const occurrenceCounts = new Map<string, number>();

  const prepareMovements = (
    list: unknown[],
    forcedType: 'entree' | 'sortie',
    label: string
  ): { ok: true; items: PreparedWorkbookMovement[] } | { ok: false; error: string } => {
    const items: PreparedWorkbookMovement[] = [];
    for (let i = 0; i < list.length; i += 1) {
      const row = list[i];
      if (!row || typeof row !== 'object' || Array.isArray(row)) {
        return { ok: false, error: `${label} ligne ${i + 1} : format invalide.` };
      }
      const validated = validateMovementPayload({
        ...(row as Record<string, unknown>),
        type: forcedType,
      });
      if (!validated.ok) {
        return { ok: false, error: `${label} ligne ${i + 1} : ${validated.error}` };
      }
      const d = validated.data;
      const cleanNote = (d.remarque ?? '').replace(/\s*\[IMP:[a-f0-9]{12}\]\s*$/i, '').trim();
      const occKey = buildMovementOccurrenceKey({
        type: forcedType,
        reference: d.reference,
        date_mouvement: d.date_mouvement,
        quantite: d.quantite,
        remarque: cleanNote,
      });
      const occIndex = occurrenceCounts.get(occKey) ?? 0;
      occurrenceCounts.set(occKey, occIndex + 1);
      const tag = buildMovementImportTag(companyId, occKey, occIndex);
      items.push({
        reference: d.reference,
        type: forcedType,
        quantite: d.quantite,
        date_mouvement: d.date_mouvement,
        taggedRemarque: attachImportTag(cleanNote, tag),
      });
    }
    return { ok: true, items };
  };

  const entreesRes = prepareMovements(rawEntrees, 'entree', 'Entrée');
  if (!entreesRes.ok) return { ok: false, status: 400, error: entreesRes.error };

  const sortiesRes = prepareMovements(rawSorties, 'sortie', 'Sortie');
  if (!sortiesRes.ok) return { ok: false, status: 400, error: sortiesRes.error };

  return {
    ok: true,
    articles: Array.from(articleMap.values()),
    entrees: entreesRes.items,
    sorties: sortiesRes.items,
  };
}

export async function importStockWorkbook(
  claims: SessionTokenPayload,
  body: Record<string, unknown>
): Promise<StockQueryResult<WorkbookImportSummary> | StockErrorResult> {
  const sql = getSqlClient();
  if (!sql) return getDbUnavailableError();
  if (!(await checkStockPermission(sql, claims, 'adjust_stock'))) return getForbiddenError('adjust_stock');

  const prepared = prepareWorkbookPayload(claims.companyId, body);
  if (!prepared.ok) {
    return { ok: false, status: prepared.status, error: prepared.error };
  }

  const companyId = claims.companyId;
  const creePar = (claims.email || claims.name || claims.sub).slice(0, 160);
  const articleBatches = chunkArray(prepared.articles, WORKBOOK_IMPORT_BATCH_SIZE);
  const entreeBatches = chunkArray(prepared.entrees, WORKBOOK_IMPORT_BATCH_SIZE);
  const sortieBatches = chunkArray(prepared.sorties, WORKBOOK_IMPORT_BATCH_SIZE);

  try {
    // Run advisory lock + articles -> entrees -> sorties inside ONE atomic PostgreSQL transaction
    const results = await sql.transaction((txn) => {
      const queries: NeonQueryPromise<false, false>[] = [
        txn`SELECT pg_advisory_xact_lock(hashtext(${`mupikou_stock_import:${companyId}`}))`,
      ];

      for (const batch of articleBatches) {
        const refs = batch.map((a) => a.reference);
        const colors = batch.map((a) => a.code_couleur);
        const designations = batch.map((a) => a.designation);
        const categories = batch.map((a) => a.categorie);
        const thresholds = batch.map((a) => a.seuil_alerte);
        const initials = batch.map((a) => a.stock_initial);
        const unites = batch.map((a) => a.unite);
        const depts = batch.map((a) => a.departement);
        const emplacements = batch.map((a) => a.emplacement);
        const remarques = batch.map((a) => a.remarque);

        queries.push(txn`
          INSERT INTO stock.articles (
            company_id,
            reference,
            code_couleur,
            designation,
            categorie,
            seuil_alerte,
            stock_initial,
            unite,
            departement,
            emplacement,
            remarque,
            updated_at
          )
          SELECT
            ${companyId},
            u.reference,
            u.code_couleur,
            u.designation,
            u.categorie,
            u.seuil_alerte,
            u.stock_initial,
            u.unite,
            u.departement,
            u.emplacement,
            u.remarque,
            NOW()
          FROM UNNEST(
            ${refs}::text[],
            ${colors}::text[],
            ${designations}::text[],
            ${categories}::text[],
            ${thresholds}::int[],
            ${initials}::float8[],
            ${unites}::text[],
            ${depts}::text[],
            ${emplacements}::text[],
            ${remarques}::text[]
          ) AS u(
            reference,
            code_couleur,
            designation,
            categorie,
            seuil_alerte,
            stock_initial,
            unite,
            departement,
            emplacement,
            remarque
          )
          ON CONFLICT (company_id, reference) DO UPDATE SET
            code_couleur = EXCLUDED.code_couleur,
            designation = EXCLUDED.designation,
            categorie = EXCLUDED.categorie,
            seuil_alerte = EXCLUDED.seuil_alerte,
            stock_initial = EXCLUDED.stock_initial,
            unite = EXCLUDED.unite,
            departement = EXCLUDED.departement,
            emplacement = COALESCE(EXCLUDED.emplacement, stock.articles.emplacement),
            remarque = EXCLUDED.remarque,
            updated_at = NOW()
        `);
      }

      // Entries are strictly inserted BEFORE sorties inside the same transaction
      for (const batch of entreeBatches) {
        const refs = batch.map((m) => m.reference);
        const qtys = batch.map((m) => m.quantite);
        const dates = batch.map((m) => m.date_mouvement);
        const remarques = batch.map((m) => m.taggedRemarque);

        queries.push(txn`
          INSERT INTO stock.mouvements (
            company_id,
            reference,
            type,
            quantite,
            date_mouvement,
            remarque,
            cree_par
          )
          SELECT
            ${companyId},
            u.reference,
            'entree',
            u.quantite,
            u.date_mouvement::date,
            u.remarque,
            ${creePar}
          FROM UNNEST(
            ${refs}::text[],
            ${qtys}::float8[],
            ${dates}::text[],
            ${remarques}::text[]
          ) AS u(reference, quantite, date_mouvement, remarque)
          WHERE NOT EXISTS (
            SELECT 1
            FROM stock.mouvements existing
            WHERE existing.company_id = ${companyId}
              AND existing.reference = u.reference
              AND existing.type = 'entree'
              AND existing.date_mouvement = u.date_mouvement::date
              AND existing.quantite = u.quantite
              AND existing.remarque = u.remarque
          )
          RETURNING id
        `);
      }

      // Sorties run AFTER all entries so DB trigger sees full available balance
      for (const batch of sortieBatches) {
        const refs = batch.map((m) => m.reference);
        const qtys = batch.map((m) => m.quantite);
        const dates = batch.map((m) => m.date_mouvement);
        const remarques = batch.map((m) => m.taggedRemarque);

        queries.push(txn`
          INSERT INTO stock.mouvements (
            company_id,
            reference,
            type,
            quantite,
            date_mouvement,
            remarque,
            cree_par
          )
          SELECT
            ${companyId},
            u.reference,
            'sortie',
            u.quantite,
            u.date_mouvement::date,
            u.remarque,
            ${creePar}
          FROM UNNEST(
            ${refs}::text[],
            ${qtys}::float8[],
            ${dates}::text[],
            ${remarques}::text[]
          ) AS u(reference, quantite, date_mouvement, remarque)
          WHERE NOT EXISTS (
            SELECT 1
            FROM stock.mouvements existing
            WHERE existing.company_id = ${companyId}
              AND existing.reference = u.reference
              AND existing.type = 'sortie'
              AND existing.date_mouvement = u.date_mouvement::date
              AND existing.quantite = u.quantite
              AND existing.remarque = u.remarque
          )
          RETURNING id
        `);
      }

      return queries;
    });

    const entreeOffset = 1 + articleBatches.length;
    const sortieOffset = entreeOffset + entreeBatches.length;

    let entreesInserted = 0;
    for (let i = entreeOffset; i < sortieOffset; i += 1) {
      entreesInserted += Array.isArray(results[i]) ? results[i].length : 0;
    }

    let sortiesInserted = 0;
    for (let i = sortieOffset; i < results.length; i += 1) {
      sortiesInserted += Array.isArray(results[i]) ? results[i].length : 0;
    }

    return {
      ok: true,
      status: 200,
      data: {
        articlesCount: prepared.articles.length,
        entreesInserted,
        entreesSkipped: Math.max(0, prepared.entrees.length - entreesInserted),
        sortiesInserted,
        sortiesSkipped: Math.max(0, prepared.sorties.length - sortiesInserted),
        batchCount: articleBatches.length + entreeBatches.length + sortieBatches.length,
      },
    };
  } catch (err) {
    return mapStockDatabaseError(err);
  }
}
