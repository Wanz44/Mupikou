import type { SessionTokenPayload } from './auth.ts';
import { hasPermissionId } from '../src/utils/rbac.ts';
import { resolvePermissionsForUser } from './rolesStore.ts';
import {
  ERP_RESOURCES,
  getDefaultAdapter,
  hasRequiredColumns,
  isNumericColumn,
  loadErpSchema,
  mapPgError,
  pickFirstExistingColumn,
  quoteIdent,
  resolveTableForResource,
  type ErpColumnMeta,
  type ErpDbAdapter,
  type ErpResult,
  type ErpTableMeta,
} from './erpStore.ts';
import { computeLineTotals, normalizeCurrencyCode } from './erpDocuments.ts';

export type DashboardType =
  | 'project'
  | 'crm'
  | 'analytics'
  | 'hrm'
  | 'time'
  | 'hiring'
  | 'employee';

export type TimeDurationUnit = 'minutes' | 'hours' | 'seconds' | 'unknown';

export interface CountBucket {
  label: string;
  count: number;
}

export interface CurrencyTotalBucket {
  currency: string;
  count: number;
  totalAmount: number;
}

export interface DocumentCurrencyBucket {
  currency: string;
  documentCount: number;
  totalHt: number;
  taxAmount: number;
  totalTtc: number;
}

export interface CurrencyBalanceBucket {
  currency: string;
  count: number;
  totalDebit: number;
  totalCredit: number;
  balanced: boolean;
}

export interface UnitStockBucket {
  unite: string;
  articlesCount: number;
  entrees: number;
  sorties: number;
  stockFinal: number;
}

export interface DurationBucket {
  label: string;
  entryCount: number;
  totalValue: number;
  unit: TimeDurationUnit;
}

export interface DateCountPoint {
  date: string;
  count: number;
}

export interface DateDurationPoint {
  date: string;
  entryCount: number;
  totalValue: number;
  unit: TimeDurationUnit;
}

export interface ProjectDashboardData {
  type: 'project';
  hasData: boolean;
  generatedAt: string;
  tables: { projets: string | null; taches: string | null; temps: string | null };
  totals: {
    projets: number;
    taches: number;
    tempsEntries: number;
  };
  projetsByStatus: CountBucket[];
  tachesByStatus: CountBucket[];
  tachesByPriority: CountBucket[];
  timeSummary: {
    unit: TimeDurationUnit;
    column: string | null;
    totalValue: number;
    entryCount: number;
  } | null;
}

export interface CrmDashboardData {
  type: 'crm';
  hasData: boolean;
  generatedAt: string;
  tables: { clients: string | null; opportunites: string | null };
  totals: {
    clients: number;
    opportunites: number;
  };
  clientsByStatus: CountBucket[];
  opportunitesByStage: CountBucket[];
  pipelineByCurrency: CurrencyTotalBucket[];
}

export interface HrDashboardData {
  type: 'hrm';
  hasData: boolean;
  generatedAt: string;
  tables: { employes: string | null; paies: string | null };
  totals: {
    employes: number;
    paies: number;
  };
  employesByStatus: CountBucket[];
  employesByDepartment: CountBucket[];
  employesByContract: CountBucket[];
  paiesByStatus: CountBucket[];
  paiesByCurrency: CurrencyTotalBucket[];
}

export interface TimeDashboardData {
  type: 'time';
  hasData: boolean;
  generatedAt: string;
  tables: { temps: string | null; projets: string | null; taches: string | null };
  totals: {
    entries: number;
    projets: number;
    taches: number;
  };
  durationSummary: {
    unit: TimeDurationUnit;
    column: string | null;
    totalValue: number;
    entryCount: number;
  } | null;
  byProject: DurationBucket[];
  byUser: DurationBucket[];
  dailySeries: DateDurationPoint[];
}

export interface HiringDashboardData {
  type: 'hiring';
  hasData: boolean;
  generatedAt: string;
  tables: { offres_emploi: string | null; candidatures: string | null };
  totals: {
    offres: number;
    candidatures: number;
  };
  offresByStatus: CountBucket[];
  offresByDepartment: CountBucket[];
  candidaturesByStatus: CountBucket[];
  candidaturesByOffer: CountBucket[];
}

export interface EmployeeDashboardData {
  type: 'employee';
  hasData: boolean;
  generatedAt: string;
  tables: {
    employes: string | null;
    paies: string | null;
    taches: string | null;
    temps: string | null;
  };
  productionAllowed: boolean;
  totals: {
    employes: number;
    paies: number;
    taches: number | null;
    tempsEntries: number | null;
  };
  employesByStatus: CountBucket[];
  employesByDepartment: CountBucket[];
  employesByPosition: CountBucket[];
  paiesByCurrency: CurrencyTotalBucket[];
  tachesByStatus: CountBucket[] | null;
  timeSummary: {
    unit: TimeDurationUnit;
    column: string | null;
    totalValue: number;
    entryCount: number;
  } | null;
}

export interface AnalyticsDashboardData {
  type: 'analytics';
  hasData: boolean;
  generatedAt: string;
  sections: {
    stock: {
      allowed: boolean;
      available: boolean;
      totalArticles: number;
      alertCount: number;
      ruptureCount: number;
      entreesCount: number;
      sortiesCount: number;
      totalMovementsCount: number;
      byUnit: UnitStockBucket[];
    };
    sales: {
      allowed: boolean;
      commandesCount: number;
      facturesCount: number;
      commandesByCurrency: DocumentCurrencyBucket[];
      facturesByCurrency: DocumentCurrencyBucket[];
    };
    purchases: {
      allowed: boolean;
      fournisseursCount: number;
      bonsCommandeCount: number;
      bonsCommandeByCurrency: DocumentCurrencyBucket[];
    };
    crm: {
      allowed: boolean;
      clientsCount: number;
      opportunitesCount: number;
      pipelineByCurrency: CurrencyTotalBucket[];
    };
    production: {
      allowed: boolean;
      ordresCount: number;
      projetsCount: number;
      tachesCount: number;
      tempsEntriesCount: number;
      ordresByStatus: CountBucket[];
      timeSummary: {
        unit: TimeDurationUnit;
        totalValue: number;
        entryCount: number;
      } | null;
    };
    accounting: {
      allowed: boolean;
      ecrituresCount: number;
      balanceByCurrency: CurrencyBalanceBucket[];
    };
    hr: {
      allowed: boolean;
      employesCount: number;
      paiesCount: number;
      offresCount: number;
      candidaturesCount: number;
      paiesByCurrency: CurrencyTotalBucket[];
    };
  };
}

export type DashboardPayload =
  | ProjectDashboardData
  | CrmDashboardData
  | AnalyticsDashboardData
  | HrDashboardData
  | TimeDashboardData
  | HiringDashboardData
  | EmployeeDashboardData;

const DASHBOARD_TYPES = new Set<DashboardType>([
  'project',
  'crm',
  'analytics',
  'hrm',
  'time',
  'hiring',
  'employee',
]);

const DASHBOARD_PERMISSION_MAP: Record<DashboardType, string> = {
  project: 'production:read',
  time: 'production:read',
  crm: 'clients:read',
  hrm: 'hr:read',
  hiring: 'hr:read',
  employee: 'hr:read',
  analytics: 'analytics:read',
};

export function resolveDashboardType(raw: unknown): DashboardType | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'time-tracker' || normalized === 'temps') return 'time';
  if (normalized === 'projets' || normalized === 'projects') return 'project';
  if (normalized === 'hr' || normalized === 'rh') return 'hrm';
  if (normalized === 'recrutement') return 'hiring';
  if (normalized === 'employe' || normalized === 'employees') return 'employee';
  if (normalized === 'analytique') return 'analytics';
  return DASHBOARD_TYPES.has(normalized as DashboardType)
    ? (normalized as DashboardType)
    : null;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function cleanLabel(raw: unknown, fallback = 'Non défini'): string {
  if (raw === null || raw === undefined) return fallback;
  const s = String(raw).trim();
  return s ? s.slice(0, 80) : fallback;
}

function normalizeCurrency(raw: unknown): string {
  if (typeof raw !== 'string') return 'Sans devise';
  const cleaned = raw.trim().toUpperCase();
  return cleaned ? cleaned.slice(0, 12) : 'Sans devise';
}

export function detectDurationUnit(colName: string | null): TimeDurationUnit {
  if (!colName) return 'unknown';
  const n = colName.toLowerCase();
  if (n.includes('min')) return 'minutes';
  if (n.includes('sec')) return 'seconds';
  if (n.includes('heur') || n.includes('hour')) return 'hours';
  return 'unknown';
}

/**
 * Counts records grouped by a real column value.
 */
export function countByColumn(
  rows: Array<Record<string, unknown>>,
  colName: string | null,
  emptyLabel = 'Non défini',
  limit = 12
): CountBucket[] {
  if (!colName || rows.length === 0) return [];
  const map = new Map<string, number>();
  for (const row of rows) {
    const label = cleanLabel(row[colName], emptyLabel);
    map.set(label, (map.get(label) || 0) + 1);
  }
  return Array.from(map.entries())
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'fr'))
    .slice(0, limit);
}

/**
 * Sums numeric amounts strictly per currency (never mixes currencies).
 */
export function sumByCurrency(
  rows: Array<Record<string, unknown>>,
  amountCol: string | null,
  currencyCol: string | null
): CurrencyTotalBucket[] {
  if (!amountCol || rows.length === 0) return [];
  const map = new Map<string, CurrencyTotalBucket>();
  for (const row of rows) {
    const val = Number(row[amountCol]);
    if (!Number.isFinite(val)) continue;
    const currency = currencyCol ? normalizeCurrency(row[currencyCol]) : 'Sans devise';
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

/**
 * Sums logged durations strictly in the column's real unit.
 */
export function sumDurationByGroup(
  rows: Array<Record<string, unknown>>,
  groupCol: string | null,
  durationCol: string | null,
  unit: TimeDurationUnit,
  limit = 10
): DurationBucket[] {
  if (!groupCol || !durationCol || rows.length === 0) return [];
  const map = new Map<string, DurationBucket>();
  for (const row of rows) {
    const val = Number(row[durationCol]);
    if (!Number.isFinite(val)) continue;
    const label = cleanLabel(row[groupCol], 'Non assigné');
    let bucket = map.get(label);
    if (!bucket) {
      bucket = { label, entryCount: 0, totalValue: 0, unit };
      map.set(label, bucket);
    }
    bucket.entryCount += 1;
    bucket.totalValue = round2(bucket.totalValue + val);
  }
  return Array.from(map.values())
    .sort((a, b) => b.totalValue - a.totalValue || a.label.localeCompare(b.label, 'fr'))
    .slice(0, limit);
}

/**
 * Builds a real daily duration series (last 30 active dates present in rows — never invented zeros).
 */
export function buildDailyDurationSeries(
  rows: Array<Record<string, unknown>>,
  dateCol: string | null,
  durationCol: string | null,
  unit: TimeDurationUnit,
  limit = 14
): DateDurationPoint[] {
  if (!dateCol || !durationCol || rows.length === 0) return [];
  const map = new Map<string, DateDurationPoint>();
  for (const row of rows) {
    const rawDate = row[dateCol];
    if (rawDate === null || rawDate === undefined || rawDate === '') continue;
    const dateStr = String(rawDate).trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) continue;
    const val = Number(row[durationCol]);
    if (!Number.isFinite(val)) continue;
    let bucket = map.get(dateStr);
    if (!bucket) {
      bucket = { date: dateStr, entryCount: 0, totalValue: 0, unit };
      map.set(dateStr, bucket);
    }
    bucket.entryCount += 1;
    bucket.totalValue = round2(bucket.totalValue + val);
  }
  return Array.from(map.values())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-limit);
}

function getNumericColumn(table: ErpTableMeta | null, candidates: string[]): ErpColumnMeta | null {
  if (!table) return null;
  const col = pickFirstExistingColumn(table, candidates);
  return col && isNumericColumn(col) ? col : null;
}

function pickColName(table: ErpTableMeta | null, candidates: string[]): string | null {
  if (!table) return null;
  return pickFirstExistingColumn(table, candidates)?.name ?? null;
}

async function fetchCompanyRows(
  adapter: ErpDbAdapter,
  schema: 'erp' | 'stock',
  table: ErpTableMeta | null,
  companyId: string,
  columnNames?: Array<string | null>
): Promise<Array<Record<string, unknown>>> {
  if (!table || !hasRequiredColumns(table)) return [];
  const uniqueCols = Array.from(
    new Set(
      (columnNames
        ? ['id', ...columnNames.filter((c): c is string => Boolean(c && table.columnMap.has(c)))]
        : table.columns.filter((c) => c.name !== 'company_id').map((c) => c.name))
    )
  );
  if (uniqueCols.length === 0) return [];
  const selectSql = uniqueCols.map((c) => quoteIdent(c)).join(', ');
  return adapter.query(
    `SELECT ${selectSql} FROM ${quoteIdent(schema)}.${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1`,
    [companyId]
  );
}

async function countCompanyRows(
  adapter: ErpDbAdapter,
  table: ErpTableMeta | null,
  companyId: string
): Promise<number> {
  if (!table || !hasRequiredColumns(table)) return 0;
  const rows = await adapter.query(
    `SELECT COUNT(*)::int AS total FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1`,
    [companyId]
  );
  return Number(rows[0]?.total || 0);
}

async function resolveUserPermissions(claims: SessionTokenPayload): Promise<{
  isAdmin: boolean;
  can: (permId: string) => boolean;
}> {
  if (claims.role === 'owner' || claims.rbacRoleId === 'role_admin') {
    return { isAdmin: true, can: () => true };
  }
  const perms = Array.isArray(claims.permissions)
    ? claims.permissions
    : await resolvePermissionsForUser(claims);
  return {
    isAdmin: false,
    can: (permId: string) => hasPermissionId(perms, permId),
  };
}

function summarizeTimeRows(
  rows: Array<Record<string, unknown>>,
  durationCol: ErpColumnMeta | null
): {
  unit: TimeDurationUnit;
  column: string | null;
  totalValue: number;
  entryCount: number;
} | null {
  if (!durationCol) return null;
  let totalValue = 0;
  let entryCount = 0;
  for (const r of rows) {
    const v = Number(r[durationCol.name]);
    if (!Number.isFinite(v)) continue;
    totalValue += v;
    entryCount += 1;
  }
  return {
    unit: detectDurationUnit(durationCol.name),
    column: durationCol.name,
    totalValue: round2(totalValue),
    entryCount,
  };
}

async function computeDocumentTotalsByCurrency(
  adapter: ErpDbAdapter,
  tables: Map<string, ErpTableMeta>,
  docTable: ErpTableMeta | null,
  documentType: 'bon_commande' | 'commande' | 'facture',
  companyId: string
): Promise<{ count: number; byCurrency: DocumentCurrencyBucket[] }> {
  if (!docTable || !hasRequiredColumns(docTable)) {
    return { count: 0, byCurrency: [] };
  }
  const currencyCol = pickColName(docTable, ['devise', 'currency', 'monnaie', 'code_devise']);
  const docs = await fetchCompanyRows(adapter, 'erp', docTable, companyId, [currencyCol]);
  if (docs.length === 0) {
    return { count: 0, byCurrency: [] };
  }

  const linesTable = tables.get('lignes') || null;
  if (!linesTable || !hasRequiredColumns(linesTable)) {
    return { count: docs.length, byCurrency: [] };
  }
  const docTypeCol = pickColName(linesTable, ['document_type', 'type_document', 'doc_type']);
  const docIdCol = pickColName(linesTable, ['document_id', 'doc_id', 'parent_id']);
  const qtyCol = getNumericColumn(linesTable, ['quantite', 'qty', 'quantity', 'qte']);
  const priceCol = getNumericColumn(linesTable, ['prix_unitaire', 'unit_price', 'prix', 'pu', 'tarif']);
  const taxCol = getNumericColumn(linesTable, ['tva', 'taxe', 'tax_rate', 'taux_tva']);
  const discCol = getNumericColumn(linesTable, ['remise', 'discount']);

  if (!docTypeCol || !docIdCol || !qtyCol || !priceCol) {
    return { count: docs.length, byCurrency: [] };
  }

  const lineCols = [docIdCol, qtyCol.name, priceCol.name, taxCol?.name ?? null, discCol?.name ?? null]
    .filter((c): c is string => Boolean(c));
  const lineRows = await adapter.query(
    `SELECT ${lineCols.map((c) => quoteIdent(c)).join(', ')}
     FROM "erp".${quoteIdent(linesTable.name)}
     WHERE ${quoteIdent('company_id')} = $1
       AND LOWER(TRIM(${quoteIdent(docTypeCol)}::text)) = $2`,
    [companyId, documentType]
  );

  const linesByDoc = new Map<string, Array<Record<string, unknown>>>();
  for (const line of lineRows) {
    const key = String(line[docIdCol] ?? '').trim();
    if (!key) continue;
    const arr = linesByDoc.get(key) || [];
    arr.push(line);
    linesByDoc.set(key, arr);
  }

  const byCurrencyMap = new Map<string, DocumentCurrencyBucket>();
  for (const doc of docs) {
    const docId = String(doc.id ?? '').trim();
    const cur = currencyCol ? normalizeCurrencyCode(doc[currencyCol]) : 'Sans devise';
    const docLines = linesByDoc.get(docId) || [];
    let ht = 0;
    let tax = 0;
    let ttc = 0;
    for (const l of docLines) {
      const calc = computeLineTotals({
        quantite: Number(l[qtyCol.name]) || 0,
        prix_unitaire: Number(l[priceCol.name]) || 0,
        tva: taxCol ? Number(l[taxCol.name]) || 0 : 0,
        remise: discCol ? Number(l[discCol.name]) || 0 : 0,
      });
      ht += calc.lineHt;
      tax += calc.lineTax;
      ttc += calc.lineTtc;
    }
    let bucket = byCurrencyMap.get(cur);
    if (!bucket) {
      bucket = { currency: cur, documentCount: 0, totalHt: 0, taxAmount: 0, totalTtc: 0 };
      byCurrencyMap.set(cur, bucket);
    }
    bucket.documentCount += 1;
    bucket.totalHt = round2(bucket.totalHt + ht);
    bucket.taxAmount = round2(bucket.taxAmount + tax);
    bucket.totalTtc = round2(bucket.totalTtc + ttc);
  }

  return {
    count: docs.length,
    byCurrency: Array.from(byCurrencyMap.values()).sort((a, b) =>
      a.currency.localeCompare(b.currency, 'fr')
    ),
  };
}

async function computeStockAnalytics(
  adapter: ErpDbAdapter,
  companyId: string
): Promise<AnalyticsDashboardData['sections']['stock']> {
  try {
    const invRows = await adapter.query(
      `SELECT
         COUNT(*)::int AS total_articles,
         COUNT(*) FILTER (WHERE COALESCE(stock_final, 0) > 0 AND COALESCE(stock_final, 0) <= COALESCE(seuil_alerte, 0))::int AS alert_count,
         COUNT(*) FILTER (WHERE COALESCE(stock_final, 0) <= 0)::int AS rupture_count
       FROM "stock"."inventaire"
       WHERE "company_id" = $1`,
      [companyId]
    );
    const byUnitRows = await adapter.query(
      `SELECT
         COALESCE(NULLIF(TRIM(unite::text), ''), 'Sans unité') AS unite,
         COUNT(*)::int AS articles_count,
         COALESCE(SUM(entrees), 0) AS entrees,
         COALESCE(SUM(sorties), 0) AS sorties,
         COALESCE(SUM(stock_final), 0) AS stock_final
       FROM "stock"."inventaire"
       WHERE "company_id" = $1
       GROUP BY COALESCE(NULLIF(TRIM(unite::text), ''), 'Sans unité')
       ORDER BY unite ASC`,
      [companyId]
    );
    const movRows = await adapter.query(
      `SELECT
         COUNT(*)::int AS total_count,
         COUNT(*) FILTER (WHERE LOWER(COALESCE(type::text, '')) = 'entree')::int AS entrees_count,
         COUNT(*) FILTER (WHERE LOWER(COALESCE(type::text, '')) = 'sortie')::int AS sorties_count
       FROM "stock"."mouvements"
       WHERE "company_id" = $1`,
      [companyId]
    );

    const inv = invRows[0];
    const mov = movRows[0];
    return {
      allowed: true,
      available: true,
      totalArticles: Number(inv?.total_articles || 0),
      alertCount: Number(inv?.alert_count || 0),
      ruptureCount: Number(inv?.rupture_count || 0),
      entreesCount: Number(mov?.entrees_count || 0),
      sortiesCount: Number(mov?.sorties_count || 0),
      totalMovementsCount: Number(mov?.total_count || 0),
      byUnit: byUnitRows.map((r) => ({
        unite: String(r.unite || 'Sans unité'),
        articlesCount: Number(r.articles_count || 0),
        entrees: round2(Number(r.entrees || 0)),
        sorties: round2(Number(r.sorties || 0)),
        stockFinal: round2(Number(r.stock_final || 0)),
      })),
    };
  } catch (err) {
    const e = (err && typeof err === 'object' ? err : {}) as { code?: unknown; cause?: { code?: unknown } };
    const code = String(e.code || e.cause?.code || '');
    if (code === '42P01' || code === '3F000' || code === '42703') {
      return {
        allowed: true,
        available: false,
        totalArticles: 0,
        alertCount: 0,
        ruptureCount: 0,
        entreesCount: 0,
        sortiesCount: 0,
        totalMovementsCount: 0,
        byUnit: [],
      };
    }
    throw err;
  }
}

async function computeAccountingBalances(
  adapter: ErpDbAdapter,
  table: ErpTableMeta | null,
  companyId: string
): Promise<{ count: number; balances: CurrencyBalanceBucket[] }> {
  if (!table || !hasRequiredColumns(table)) {
    return { count: 0, balances: [] };
  }
  const debitCol = getNumericColumn(table, ['debit', 'montant_debit']);
  const creditCol = getNumericColumn(table, ['credit', 'montant_credit']);
  const currencyCol = pickColName(table, ['devise', 'currency', 'monnaie', 'code_devise']);
  const rows = await fetchCompanyRows(adapter, 'erp', table, companyId, [
    debitCol?.name ?? null,
    creditCol?.name ?? null,
    currencyCol,
  ]);
  if (rows.length === 0 || !debitCol || !creditCol) {
    return { count: rows.length, balances: [] };
  }
  const map = new Map<string, CurrencyBalanceBucket>();
  for (const r of rows) {
    const cur = currencyCol ? normalizeCurrency(r[currencyCol]) : 'Sans devise';
    const d = Number(r[debitCol.name]) || 0;
    const c = Number(r[creditCol.name]) || 0;
    let bucket = map.get(cur);
    if (!bucket) {
      bucket = { currency: cur, count: 0, totalDebit: 0, totalCredit: 0, balanced: true };
      map.set(cur, bucket);
    }
    bucket.count += 1;
    bucket.totalDebit = round2(bucket.totalDebit + d);
    bucket.totalCredit = round2(bucket.totalCredit + c);
  }
  const balances = Array.from(map.values())
    .map((b) => ({
      ...b,
      balanced: Math.abs(b.totalDebit - b.totalCredit) < 0.005,
    }))
    .sort((a, b) => a.currency.localeCompare(b.currency, 'fr'));
  return { count: rows.length, balances };
}

/**
 * Main server-side entry point returning real PostgreSQL aggregates scoped to claims.companyId.
 */
export async function getErpDashboard(
  claims: SessionTokenPayload,
  rawType: unknown
): Promise<ErpResult<DashboardPayload>> {
  const type = resolveDashboardType(rawType);
  if (!type) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_DASHBOARD_TYPE',
      error: 'Type de tableau de bord inconnu.',
    };
  }

  const perms = await resolveUserPermissions(claims);
  const requiredPerm = DASHBOARD_PERMISSION_MAP[type];
  if (!perms.can(requiredPerm)) {
    return {
      ok: false,
      status: 403,
      code: 'PERMISSION_DENIED',
      error: `Permission insuffisante (${requiredPerm}) pour consulter ce tableau de bord.`,
    };
  }

  const conn = getDefaultAdapter();
  if (!conn) {
    return {
      ok: false,
      status: 503,
      code: 'DB_NOT_CONFIGURED',
      error: 'Base de données Neon non configurée (DATABASE_URL manquant).',
    };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const companyId = claims.companyId;
    const generatedAt = new Date().toISOString();

    if (type === 'project') {
      const projetsTable = resolveTableForResource(tables, ERP_RESOURCES.projets);
      const tachesTable = resolveTableForResource(tables, ERP_RESOURCES.taches);
      const tempsTable = resolveTableForResource(tables, ERP_RESOURCES.temps);

      const pStatus = pickColName(projetsTable, ['statut', 'status', 'etat']);
      const tStatus = pickColName(tachesTable, ['statut', 'status', 'etat', 'colonne']);
      const tPriority = pickColName(tachesTable, ['priorite', 'priority']);
      const durationCol = getNumericColumn(tempsTable, [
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

      const [projRows, taskRows, timeRows] = await Promise.all([
        fetchCompanyRows(conn.adapter, 'erp', projetsTable, companyId, [pStatus]),
        fetchCompanyRows(conn.adapter, 'erp', tachesTable, companyId, [tStatus, tPriority]),
        fetchCompanyRows(conn.adapter, 'erp', tempsTable, companyId, [durationCol?.name ?? null]),
      ]);

      const hasData = projRows.length > 0 || taskRows.length > 0 || timeRows.length > 0;
      return {
        ok: true,
        status: 200,
        data: {
          type: 'project',
          hasData,
          generatedAt,
          tables: {
            projets: projetsTable?.name ?? null,
            taches: tachesTable?.name ?? null,
            temps: tempsTable?.name ?? null,
          },
          totals: {
            projets: projRows.length,
            taches: taskRows.length,
            tempsEntries: timeRows.length,
          },
          projetsByStatus: countByColumn(projRows, pStatus),
          tachesByStatus: countByColumn(taskRows, tStatus),
          tachesByPriority: countByColumn(taskRows, tPriority),
          timeSummary: summarizeTimeRows(timeRows, durationCol),
        },
      };
    }

    if (type === 'crm') {
      const clientsTable = resolveTableForResource(tables, ERP_RESOURCES.clients);
      const oppsTable = resolveTableForResource(tables, ERP_RESOURCES.opportunites);

      const cStatus = pickColName(clientsTable, ['statut', 'status', 'type', 'segment']);
      const oStage = pickColName(oppsTable, ['etape', 'stage', 'statut', 'status', 'etat']);
      const oAmount = getNumericColumn(oppsTable, ['montant', 'valeur', 'amount', 'value', 'budget', 'total']);
      const oCurrency = pickColName(oppsTable, ['devise', 'currency', 'monnaie', 'code_devise']);

      const [clientRows, oppRows] = await Promise.all([
        fetchCompanyRows(conn.adapter, 'erp', clientsTable, companyId, [cStatus]),
        fetchCompanyRows(conn.adapter, 'erp', oppsTable, companyId, [oStage, oAmount?.name ?? null, oCurrency]),
      ]);

      const hasData = clientRows.length > 0 || oppRows.length > 0;
      return {
        ok: true,
        status: 200,
        data: {
          type: 'crm',
          hasData,
          generatedAt,
          tables: {
            clients: clientsTable?.name ?? null,
            opportunites: oppsTable?.name ?? null,
          },
          totals: {
            clients: clientRows.length,
            opportunites: oppRows.length,
          },
          clientsByStatus: countByColumn(clientRows, cStatus),
          opportunitesByStage: countByColumn(oppRows, oStage),
          pipelineByCurrency: sumByCurrency(oppRows, oAmount?.name ?? null, oCurrency),
        },
      };
    }

    if (type === 'hrm') {
      const empTable = resolveTableForResource(tables, ERP_RESOURCES.employes);
      const payTable = resolveTableForResource(tables, ERP_RESOURCES.paies);

      const eStatus = pickColName(empTable, ['statut', 'status', 'etat']);
      const eDept = pickColName(empTable, ['departement', 'department', 'service', 'equipe']);
      const eContract = pickColName(empTable, ['type_contrat', 'contrat', 'contract_type']);
      const pStatus = pickColName(payTable, ['statut', 'status', 'etat']);
      const pAmount = getNumericColumn(payTable, [
        'salaire_net',
        'net_a_payer',
        'montant_net',
        'net',
        'montant',
        'total',
        'salaire_brut',
        'salaire',
      ]);
      const pCurrency = pickColName(payTable, ['devise', 'currency', 'monnaie', 'code_devise']);

      const [empRows, payRows] = await Promise.all([
        fetchCompanyRows(conn.adapter, 'erp', empTable, companyId, [eStatus, eDept, eContract]),
        fetchCompanyRows(conn.adapter, 'erp', payTable, companyId, [pStatus, pAmount?.name ?? null, pCurrency]),
      ]);

      const hasData = empRows.length > 0 || payRows.length > 0;
      return {
        ok: true,
        status: 200,
        data: {
          type: 'hrm',
          hasData,
          generatedAt,
          tables: {
            employes: empTable?.name ?? null,
            paies: payTable?.name ?? null,
          },
          totals: {
            employes: empRows.length,
            paies: payRows.length,
          },
          employesByStatus: countByColumn(empRows, eStatus),
          employesByDepartment: countByColumn(empRows, eDept),
          employesByContract: countByColumn(empRows, eContract),
          paiesByStatus: countByColumn(payRows, pStatus),
          paiesByCurrency: sumByCurrency(payRows, pAmount?.name ?? null, pCurrency),
        },
      };
    }

    if (type === 'time') {
      const tempsTable = resolveTableForResource(tables, ERP_RESOURCES.temps);
      const projetsTable = resolveTableForResource(tables, ERP_RESOURCES.projets);
      const tachesTable = resolveTableForResource(tables, ERP_RESOURCES.taches);

      const durationCol = getNumericColumn(tempsTable, [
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
      const projectCol = pickColName(tempsTable, ['projet_id', 'project_id', 'projet', 'project']);
      const userCol = pickColName(tempsTable, [
        'utilisateur',
        'employe',
        'user_id',
        'user_name',
        'employe_id',
        'collaborateur',
      ]);
      const dateCol = pickColName(tempsTable, ['date_travail', 'date_saisie', 'date', 'debut', 'created_at']);
      const unit = detectDurationUnit(durationCol?.name ?? null);

      const [timeRows, projetsCount, tachesCount] = await Promise.all([
        fetchCompanyRows(conn.adapter, 'erp', tempsTable, companyId, [
          durationCol?.name ?? null,
          projectCol,
          userCol,
          dateCol,
        ]),
        countCompanyRows(conn.adapter, projetsTable, companyId),
        countCompanyRows(conn.adapter, tachesTable, companyId),
      ]);

      return {
        ok: true,
        status: 200,
        data: {
          type: 'time',
          hasData: timeRows.length > 0,
          generatedAt,
          tables: {
            temps: tempsTable?.name ?? null,
            projets: projetsTable?.name ?? null,
            taches: tachesTable?.name ?? null,
          },
          totals: {
            entries: timeRows.length,
            projets: projetsCount,
            taches: tachesCount,
          },
          durationSummary: summarizeTimeRows(timeRows, durationCol),
          byProject: sumDurationByGroup(timeRows, projectCol, durationCol?.name ?? null, unit),
          byUser: sumDurationByGroup(timeRows, userCol, durationCol?.name ?? null, unit),
          dailySeries: buildDailyDurationSeries(timeRows, dateCol, durationCol?.name ?? null, unit),
        },
      };
    }

    if (type === 'hiring') {
      const offersTable = resolveTableForResource(tables, ERP_RESOURCES.offres_emploi);
      const appsTable = resolveTableForResource(tables, ERP_RESOURCES.candidatures);

      const oStatus = pickColName(offersTable, ['statut', 'status', 'etat']);
      const oDept = pickColName(offersTable, ['departement', 'department', 'service']);
      const aStatus = pickColName(appsTable, ['statut', 'status', 'etape', 'stage', 'etat']);
      const aOffer = pickColName(appsTable, ['offre_id', 'poste', 'offre', 'job_id', 'job_title']);

      const [offerRows, appRows] = await Promise.all([
        fetchCompanyRows(conn.adapter, 'erp', offersTable, companyId, [oStatus, oDept]),
        fetchCompanyRows(conn.adapter, 'erp', appsTable, companyId, [aStatus, aOffer]),
      ]);

      return {
        ok: true,
        status: 200,
        data: {
          type: 'hiring',
          hasData: offerRows.length > 0 || appRows.length > 0,
          generatedAt,
          tables: {
            offres_emploi: offersTable?.name ?? null,
            candidatures: appsTable?.name ?? null,
          },
          totals: {
            offres: offerRows.length,
            candidatures: appRows.length,
          },
          offresByStatus: countByColumn(offerRows, oStatus),
          offresByDepartment: countByColumn(offerRows, oDept),
          candidaturesByStatus: countByColumn(appRows, aStatus),
          candidaturesByOffer: countByColumn(appRows, aOffer),
        },
      };
    }

    if (type === 'employee') {
      const empTable = resolveTableForResource(tables, ERP_RESOURCES.employes);
      const payTable = resolveTableForResource(tables, ERP_RESOURCES.paies);
      const productionAllowed = perms.can('production:read');
      const tachesTable = productionAllowed ? resolveTableForResource(tables, ERP_RESOURCES.taches) : null;
      const tempsTable = productionAllowed ? resolveTableForResource(tables, ERP_RESOURCES.temps) : null;

      const eStatus = pickColName(empTable, ['statut', 'status', 'etat']);
      const eDept = pickColName(empTable, ['departement', 'department', 'service', 'equipe']);
      const ePos = pickColName(empTable, ['poste', 'fonction', 'role', 'title', 'position']);
      const pAmount = getNumericColumn(payTable, [
        'salaire_net',
        'net_a_payer',
        'montant_net',
        'net',
        'montant',
        'total',
        'salaire_brut',
        'salaire',
      ]);
      const pCurrency = pickColName(payTable, ['devise', 'currency', 'monnaie', 'code_devise']);
      const tStatus = pickColName(tachesTable, ['statut', 'status', 'etat', 'colonne']);
      const durationCol = getNumericColumn(tempsTable, [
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

      const [empRows, payRows, taskRows, timeRows] = await Promise.all([
        fetchCompanyRows(conn.adapter, 'erp', empTable, companyId, [eStatus, eDept, ePos]),
        fetchCompanyRows(conn.adapter, 'erp', payTable, companyId, [pAmount?.name ?? null, pCurrency]),
        productionAllowed
          ? fetchCompanyRows(conn.adapter, 'erp', tachesTable, companyId, [tStatus])
          : Promise.resolve([]),
        productionAllowed
          ? fetchCompanyRows(conn.adapter, 'erp', tempsTable, companyId, [durationCol?.name ?? null])
          : Promise.resolve([]),
      ]);

      const hasData =
        empRows.length > 0 ||
        payRows.length > 0 ||
        (productionAllowed && (taskRows.length > 0 || timeRows.length > 0));

      return {
        ok: true,
        status: 200,
        data: {
          type: 'employee',
          hasData,
          generatedAt,
          tables: {
            employes: empTable?.name ?? null,
            paies: payTable?.name ?? null,
            taches: tachesTable?.name ?? null,
            temps: tempsTable?.name ?? null,
          },
          productionAllowed,
          totals: {
            employes: empRows.length,
            paies: payRows.length,
            taches: productionAllowed ? taskRows.length : null,
            tempsEntries: productionAllowed ? timeRows.length : null,
          },
          employesByStatus: countByColumn(empRows, eStatus),
          employesByDepartment: countByColumn(empRows, eDept),
          employesByPosition: countByColumn(empRows, ePos),
          paiesByCurrency: sumByCurrency(payRows, pAmount?.name ?? null, pCurrency),
          tachesByStatus: productionAllowed ? countByColumn(taskRows, tStatus) : null,
          timeSummary: productionAllowed ? summarizeTimeRows(timeRows, durationCol) : null,
        },
      };
    }

    // type === 'analytics': cross-module overview strictly filtered by user's real permissions
    const allowStock = perms.can('products:read');
    const allowSales = perms.can('sales:read');
    const allowPurchases = perms.can('vendors:read');
    const allowCrm = perms.can('clients:read');
    const allowProd = perms.can('production:read');
    const allowAcc = perms.can('accounting:read');
    const allowHr = perms.can('hr:read');

    const [
      stockSection,
      commandesAgg,
      facturesAgg,
      fournisseursCount,
      bonsAgg,
      clientsCount,
      oppRows,
      ofRows,
      projetsCount,
      tachesCount,
      timeRows,
      accAgg,
      empCount,
      payRows,
      offresCount,
      candCount,
    ] = await Promise.all([
      allowStock
        ? computeStockAnalytics(conn.adapter, companyId)
        : Promise.resolve({
            allowed: false,
            available: false,
            totalArticles: 0,
            alertCount: 0,
            ruptureCount: 0,
            entreesCount: 0,
            sortiesCount: 0,
            totalMovementsCount: 0,
            byUnit: [],
          }),
      allowSales
        ? computeDocumentTotalsByCurrency(
            conn.adapter,
            tables,
            resolveTableForResource(tables, ERP_RESOURCES.commandes),
            'commande',
            companyId
          )
        : Promise.resolve({ count: 0, byCurrency: [] }),
      allowSales
        ? computeDocumentTotalsByCurrency(
            conn.adapter,
            tables,
            resolveTableForResource(tables, ERP_RESOURCES.factures),
            'facture',
            companyId
          )
        : Promise.resolve({ count: 0, byCurrency: [] }),
      allowPurchases
        ? countCompanyRows(conn.adapter, resolveTableForResource(tables, ERP_RESOURCES.fournisseurs), companyId)
        : Promise.resolve(0),
      allowPurchases
        ? computeDocumentTotalsByCurrency(
            conn.adapter,
            tables,
            resolveTableForResource(tables, ERP_RESOURCES.bons_commande),
            'bon_commande',
            companyId
          )
        : Promise.resolve({ count: 0, byCurrency: [] }),
      allowCrm
        ? countCompanyRows(conn.adapter, resolveTableForResource(tables, ERP_RESOURCES.clients), companyId)
        : Promise.resolve(0),
      allowCrm
        ? (() => {
            const oppsTable = resolveTableForResource(tables, ERP_RESOURCES.opportunites);
            const oAmount = getNumericColumn(oppsTable, ['montant', 'valeur', 'amount', 'value', 'budget', 'total']);
            const oCurrency = pickColName(oppsTable, ['devise', 'currency', 'monnaie', 'code_devise']);
            return fetchCompanyRows(conn.adapter, 'erp', oppsTable, companyId, [oAmount?.name ?? null, oCurrency]);
          })()
        : Promise.resolve([]),
      allowProd
        ? (() => {
            const ofTable = resolveTableForResource(tables, ERP_RESOURCES.ordres_fabrication);
            const sCol = pickColName(ofTable, ['statut', 'status', 'etat']);
            return fetchCompanyRows(conn.adapter, 'erp', ofTable, companyId, [sCol]);
          })()
        : Promise.resolve([]),
      allowProd
        ? countCompanyRows(conn.adapter, resolveTableForResource(tables, ERP_RESOURCES.projets), companyId)
        : Promise.resolve(0),
      allowProd
        ? countCompanyRows(conn.adapter, resolveTableForResource(tables, ERP_RESOURCES.taches), companyId)
        : Promise.resolve(0),
      allowProd
        ? (() => {
            const tempsTable = resolveTableForResource(tables, ERP_RESOURCES.temps);
            const durationCol = getNumericColumn(tempsTable, [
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
            return fetchCompanyRows(conn.adapter, 'erp', tempsTable, companyId, [durationCol?.name ?? null]);
          })()
        : Promise.resolve([]),
      allowAcc
        ? computeAccountingBalances(
            conn.adapter,
            resolveTableForResource(tables, ERP_RESOURCES.ecritures_comptables),
            companyId
          )
        : Promise.resolve({ count: 0, balances: [] }),
      allowHr
        ? countCompanyRows(conn.adapter, resolveTableForResource(tables, ERP_RESOURCES.employes), companyId)
        : Promise.resolve(0),
      allowHr
        ? (() => {
            const payTable = resolveTableForResource(tables, ERP_RESOURCES.paies);
            const pAmount = getNumericColumn(payTable, [
              'salaire_net',
              'net_a_payer',
              'montant_net',
              'net',
              'montant',
              'total',
              'salaire_brut',
              'salaire',
            ]);
            const pCurrency = pickColName(payTable, ['devise', 'currency', 'monnaie', 'code_devise']);
            return fetchCompanyRows(conn.adapter, 'erp', payTable, companyId, [pAmount?.name ?? null, pCurrency]);
          })()
        : Promise.resolve([]),
      allowHr
        ? countCompanyRows(conn.adapter, resolveTableForResource(tables, ERP_RESOURCES.offres_emploi), companyId)
        : Promise.resolve(0),
      allowHr
        ? countCompanyRows(conn.adapter, resolveTableForResource(tables, ERP_RESOURCES.candidatures), companyId)
        : Promise.resolve(0),
    ]);

    const oppsTable = allowCrm ? resolveTableForResource(tables, ERP_RESOURCES.opportunites) : null;
    const oAmount = getNumericColumn(oppsTable, ['montant', 'valeur', 'amount', 'value', 'budget', 'total']);
    const oCurrency = pickColName(oppsTable, ['devise', 'currency', 'monnaie', 'code_devise']);

    const ofTable = allowProd ? resolveTableForResource(tables, ERP_RESOURCES.ordres_fabrication) : null;
    const ofStatusCol = pickColName(ofTable, ['statut', 'status', 'etat']);
    const tempsTable = allowProd ? resolveTableForResource(tables, ERP_RESOURCES.temps) : null;
    const durationCol = getNumericColumn(tempsTable, [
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
    const payTable = allowHr ? resolveTableForResource(tables, ERP_RESOURCES.paies) : null;
    const pAmount = getNumericColumn(payTable, [
      'salaire_net',
      'net_a_payer',
      'montant_net',
      'net',
      'montant',
      'total',
      'salaire_brut',
      'salaire',
    ]);
    const pCurrency = pickColName(payTable, ['devise', 'currency', 'monnaie', 'code_devise']);

    const prodTimeSummary = allowProd ? summarizeTimeRows(timeRows, durationCol) : null;

    const hasData =
      stockSection.totalArticles > 0 ||
      stockSection.totalMovementsCount > 0 ||
      commandesAgg.count > 0 ||
      facturesAgg.count > 0 ||
      fournisseursCount > 0 ||
      bonsAgg.count > 0 ||
      clientsCount > 0 ||
      oppRows.length > 0 ||
      ofRows.length > 0 ||
      projetsCount > 0 ||
      tachesCount > 0 ||
      timeRows.length > 0 ||
      accAgg.count > 0 ||
      empCount > 0 ||
      payRows.length > 0 ||
      offresCount > 0 ||
      candCount > 0;

    return {
      ok: true,
      status: 200,
      data: {
        type: 'analytics',
        hasData,
        generatedAt,
        sections: {
          stock: stockSection,
          sales: {
            allowed: allowSales,
            commandesCount: commandesAgg.count,
            facturesCount: facturesAgg.count,
            commandesByCurrency: commandesAgg.byCurrency,
            facturesByCurrency: facturesAgg.byCurrency,
          },
          purchases: {
            allowed: allowPurchases,
            fournisseursCount,
            bonsCommandeCount: bonsAgg.count,
            bonsCommandeByCurrency: bonsAgg.byCurrency,
          },
          crm: {
            allowed: allowCrm,
            clientsCount,
            opportunitesCount: oppRows.length,
            pipelineByCurrency: sumByCurrency(oppRows, oAmount?.name ?? null, oCurrency),
          },
          production: {
            allowed: allowProd,
            ordresCount: ofRows.length,
            projetsCount,
            tachesCount,
            tempsEntriesCount: timeRows.length,
            ordresByStatus: countByColumn(ofRows, ofStatusCol),
            timeSummary: prodTimeSummary
              ? {
                  unit: prodTimeSummary.unit,
                  totalValue: prodTimeSummary.totalValue,
                  entryCount: prodTimeSummary.entryCount,
                }
              : null,
          },
          accounting: {
            allowed: allowAcc,
            ecrituresCount: accAgg.count,
            balanceByCurrency: accAgg.balances,
          },
          hr: {
            allowed: allowHr,
            employesCount: empCount,
            paiesCount: payRows.length,
            offresCount,
            candidaturesCount: candCount,
            paiesByCurrency: sumByCurrency(payRows, pAmount?.name ?? null, pCurrency),
          },
        },
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}
