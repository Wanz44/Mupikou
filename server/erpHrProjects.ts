import type { SessionTokenPayload } from './auth.ts';
import {
  ERP_RESOURCES,
  checkErpPermission,
  getDefaultAdapter,
  hasRequiredColumns,
  isNumericColumn,
  isTextColumn,
  listErpRecords,
  loadErpSchema,
  mapPgError,
  pickFirstExistingColumn,
  quoteIdent,
  resolveTableForResource,
  serializeColumnsForClient,
  type ErpColumnMeta,
  type ErpListParams,
  type ErpResult,
  type ErpTableMeta,
} from './erpStore.ts';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function normalizeCurrency(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().slice(0, 12);
}

// ============================================================================
// PAIE (erp.paies) — Résumé strictement séparé par devise + permission hr:read
// ============================================================================

export interface PayrollCurrencySummary {
  currency: string;
  count: number;
  totalAmount: number;
}

export interface PayrollColumnMapping {
  amount: string | null;
  currency: string | null;
  status: string | null;
  period: string | null;
}

function resolvePayrollColumns(table: ErpTableMeta): PayrollColumnMapping {
  const amountCol = pickFirstExistingColumn(table, [
    'salaire_net',
    'net_a_payer',
    'montant_net',
    'net',
    'montant',
    'total',
    'salaire_brut',
    'salaire',
  ]);
  const currencyCol = pickFirstExistingColumn(table, ['devise', 'currency', 'monnaie', 'code_devise']);
  const statusCol = pickFirstExistingColumn(table, ['statut', 'status', 'etat']);
  const periodCol = pickFirstExistingColumn(table, ['periode', 'mois', 'period', 'date_paie']);
  return {
    amount: amountCol && isNumericColumn(amountCol) ? amountCol.name : null,
    currency: currencyCol?.name ?? null,
    status: statusCol?.name ?? null,
    period: periodCol?.name ?? null,
  };
}

/**
 * Computes payroll totals STRICTLY per currency — never mixes USD, CDF, EUR, etc.
 */
export function summarizePayrollByCurrency(
  rows: Array<Record<string, unknown>>,
  mapping: PayrollColumnMapping
): PayrollCurrencySummary[] {
  if (!mapping.amount) return [];
  const map = new Map<string, PayrollCurrencySummary>();
  for (const row of rows) {
    const val = Number(row[mapping.amount]);
    if (!Number.isFinite(val)) continue;
    const currency = mapping.currency
      ? normalizeCurrency(row[mapping.currency]) || 'Sans devise'
      : 'Sans devise';
    let bucket = map.get(currency);
    if (!bucket) {
      bucket = { currency, count: 0, totalAmount: 0 };
      map.set(currency, bucket);
    }
    bucket.count += 1;
    bucket.totalAmount = round2(bucket.totalAmount + val);
  }
  return Array.from(map.values()).sort((a, b) => a.currency.localeCompare(b.currency, 'fr'));
}

export interface PayrollListResponse {
  resource: string;
  labelFr: string;
  table: string;
  readOnly: boolean;
  columns: ReturnType<typeof serializeColumnsForClient>;
  columnMapping: PayrollColumnMapping;
  items: Array<Record<string, unknown>>;
  totalsByCurrency: PayrollCurrencySummary[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listPayrollRecords(
  claims: SessionTokenPayload,
  params: ErpListParams = {},
  resourceKey: 'paies' | 'fiches_paie' = 'paies'
): Promise<ErpResult<PayrollListResponse>> {
  const resource = ERP_RESOURCES[resourceKey];
  const perm = await checkErpPermission(claims, resource, 'read');
  if (!perm.ok) return perm;

  const baseRes = await listErpRecords(claims, resourceKey, params);
  if (!baseRes.ok) return baseRes;

  const conn = getDefaultAdapter();
  if (!conn) {
    return { ok: false, status: 503, code: 'DB_NOT_CONFIGURED', error: 'Base de données Neon non configurée (DATABASE_URL manquant).' };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    const mapping = table
      ? resolvePayrollColumns(table)
      : { amount: null, currency: null, status: null, period: null };

    // Compute per-currency totals across the full filtered company dataset (never mixing currencies)
    let totalsByCurrency: PayrollCurrencySummary[] = [];
    if (table && hasRequiredColumns(table) && mapping.amount) {
      const whereParts: string[] = [`${quoteIdent('company_id')} = $1`];
      const qParams: unknown[] = [claims.companyId];
      const q = (params.q || '').trim();
      if (q) {
        const textCols = table.columns.filter((c) => c.name !== 'company_id' && isTextColumn(c));
        if (textCols.length > 0) {
          qParams.push(`%${q}%`);
          const pIdx = qParams.length;
          whereParts.push(`(${textCols.map((c) => `COALESCE(${quoteIdent(c.name)}::text, '') ILIKE $${pIdx}`).join(' OR ')})`);
        }
      }
      const groupExpr = mapping.currency
        ? `COALESCE(NULLIF(UPPER(TRIM(${quoteIdent(mapping.currency)}::text)), ''), 'Sans devise')`
        : `'Sans devise'`;
      const aggRows = await conn.adapter.query(
        `SELECT ${groupExpr} AS currency, COUNT(*)::int AS count, COALESCE(SUM(${quoteIdent(mapping.amount)}), 0) AS total_amount
         FROM "erp".${quoteIdent(table.name)}
         WHERE ${whereParts.join(' AND ')}
         GROUP BY ${groupExpr}
         ORDER BY currency ASC`,
        qParams
      );
      totalsByCurrency = aggRows.map((r) => ({
        currency: String(r.currency || 'Sans devise'),
        count: Number(r.count) || 0,
        totalAmount: round2(Number(r.total_amount) || 0),
      }));
    }

    return {
      ok: true,
      status: 200,
      data: {
        ...baseRes.data,
        columnMapping: mapping,
        totalsByCurrency,
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

// ============================================================================
// SUIVI DU TEMPS (erp.temps) — Total strictement dans l'unité réelle de la table
// ============================================================================

export type TimeDurationUnit = 'minutes' | 'hours' | 'seconds' | 'unknown';

export interface TimeColumnMapping {
  duration: string | null;
  durationUnit: TimeDurationUnit;
  project: string | null;
  task: string | null;
  user: string | null;
  date: string | null;
  note: string | null;
}

export interface TimeDurationSummary {
  unit: TimeDurationUnit;
  column: string;
  totalValue: number;
  entryCount: number;
}

function detectTimeUnit(col: ErpColumnMeta): TimeDurationUnit {
  const n = col.name.toLowerCase();
  if (n.includes('min')) return 'minutes';
  if (n.includes('sec')) return 'seconds';
  if (n.includes('heur') || n.includes('hour')) return 'hours';
  return 'unknown';
}

function resolveTimeColumns(table: ErpTableMeta): TimeColumnMapping {
  const durationCol = pickFirstExistingColumn(table, [
    'duree_minutes',
    'minutes',
    'duree_heures',
    'heures',
    'hours',
    'duree_secondes',
    'secondes',
    'duration_minutes',
    'duration_hours',
    'duration',
    'duree',
  ]);
  return {
    duration: durationCol && isNumericColumn(durationCol) ? durationCol.name : null,
    durationUnit: durationCol && isNumericColumn(durationCol) ? detectTimeUnit(durationCol) : 'unknown',
    project: pickFirstExistingColumn(table, ['projet_id', 'project_id', 'projet', 'project'])?.name ?? null,
    task: pickFirstExistingColumn(table, ['tache_id', 'task_id', 'tache', 'task'])?.name ?? null,
    user: pickFirstExistingColumn(table, ['utilisateur', 'employe', 'user_id', 'user_name', 'employe_id', 'collaborateur'])?.name ?? null,
    date: pickFirstExistingColumn(table, ['date_travail', 'date_saisie', 'date', 'debut', 'created_at'])?.name ?? null,
    note: pickFirstExistingColumn(table, ['description', 'commentaire', 'notes', 'note', 'libelle'])?.name ?? null,
  };
}

export interface TimeListResponse {
  resource: 'temps';
  labelFr: string;
  table: string;
  readOnly: boolean;
  columns: ReturnType<typeof serializeColumnsForClient>;
  columnMapping: TimeColumnMapping;
  items: Array<Record<string, unknown>>;
  durationSummary: TimeDurationSummary | null;
  total: number;
  page: number;
  pageSize: number;
}

export async function listTimeTrackingRecords(
  claims: SessionTokenPayload,
  params: ErpListParams = {}
): Promise<ErpResult<TimeListResponse>> {
  const resource = ERP_RESOURCES.temps;
  const perm = await checkErpPermission(claims, resource, 'read');
  if (!perm.ok) return perm;

  const baseRes = await listErpRecords(claims, 'temps', params);
  if (!baseRes.ok) return baseRes;

  const conn = getDefaultAdapter();
  if (!conn) {
    return { ok: false, status: 503, code: 'DB_NOT_CONFIGURED', error: 'Base de données Neon non configurée (DATABASE_URL manquant).' };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    const mapping = table
      ? resolveTimeColumns(table)
      : { duration: null, durationUnit: 'unknown' as TimeDurationUnit, project: null, task: null, user: null, date: null, note: null };

    let durationSummary: TimeDurationSummary | null = null;
    if (table && hasRequiredColumns(table) && mapping.duration) {
      const whereParts: string[] = [`${quoteIdent('company_id')} = $1`];
      const qParams: unknown[] = [claims.companyId];
      const q = (params.q || '').trim();
      if (q) {
        const textCols = table.columns.filter((c) => c.name !== 'company_id' && isTextColumn(c));
        if (textCols.length > 0) {
          qParams.push(`%${q}%`);
          const pIdx = qParams.length;
          whereParts.push(`(${textCols.map((c) => `COALESCE(${quoteIdent(c.name)}::text, '') ILIKE $${pIdx}`).join(' OR ')})`);
        }
      }
      const aggRows = await conn.adapter.query(
        `SELECT COUNT(*)::int AS cnt, COALESCE(SUM(${quoteIdent(mapping.duration)}), 0) AS total_val
         FROM "erp".${quoteIdent(table.name)}
         WHERE ${whereParts.join(' AND ')}`,
        qParams
      );
      durationSummary = {
        unit: mapping.durationUnit,
        column: mapping.duration,
        totalValue: round2(Number(aggRows[0]?.total_val) || 0),
        entryCount: Number(aggRows[0]?.cnt) || 0,
      };
    }

    return {
      ok: true,
      status: 200,
      data: {
        ...baseRes.data,
        resource: 'temps',
        columnMapping: mapping,
        durationSummary,
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}
