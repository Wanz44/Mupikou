import crypto from 'node:crypto';
import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import type { SessionTokenPayload } from './auth.ts';
import { hasPermissionId, type ErpModule } from '../src/utils/rbac.ts';
import { resolvePermissionsForUser } from './rolesStore.ts';

export type ErpCrudAction = 'read' | 'create' | 'update' | 'delete';

export interface ErpColumnMeta {
  name: string;
  dataType: string;
  udtName: string;
  isNullable: boolean;
  hasDefault: boolean;
  isIdentity: boolean;
}

export interface ErpTableMeta {
  name: string;
  columns: ErpColumnMeta[];
  columnMap: Map<string, ErpColumnMeta>;
}

export interface ErpResourceDefinition {
  key: string;
  labelFr: string;
  labelEn: string;
  module: ErpModule;
  readPermission: string;
  createPermission?: string;
  updatePermission?: string;
  deletePermission?: string;
  readOnly?: boolean;
  candidates: readonly string[];
}

export const ERP_SYSTEM_COLUMNS = new Set(['id', 'company_id', 'created_at', 'updated_at']);

export const ERP_RESOURCES: Record<string, ErpResourceDefinition> = {
  journal_audit: {
    key: 'journal_audit',
    labelFr: "Journal d'audit",
    labelEn: 'Audit log',
    module: 'admin',
    readPermission: 'admin:read_logs',
    readOnly: true,
    candidates: ['journal_audit'],
  },
  fournisseurs: {
    key: 'fournisseurs',
    labelFr: 'Fournisseurs',
    labelEn: 'Suppliers',
    module: 'vendors',
    readPermission: 'vendors:read',
    createPermission: 'vendors:create',
    updatePermission: 'vendors:update',
    deletePermission: 'vendors:delete',
    candidates: ['fournisseurs', 'suppliers', 'vendors'],
  },
  bons_commande: {
    key: 'bons_commande',
    labelFr: 'Bons de commande',
    labelEn: 'Purchase orders',
    module: 'vendors',
    readPermission: 'vendors:read',
    createPermission: 'vendors:create',
    updatePermission: 'vendors:update',
    deletePermission: 'vendors:delete',
    candidates: ['bons_commande', 'bons_de_commande', 'achats', 'purchase_orders'],
  },
  clients: {
    key: 'clients',
    labelFr: 'Clients',
    labelEn: 'Clients',
    module: 'clients',
    readPermission: 'clients:read',
    createPermission: 'clients:create',
    updatePermission: 'clients:update',
    deletePermission: 'clients:delete',
    candidates: ['clients', 'customers', 'contacts_crm'],
  },
  opportunites: {
    key: 'opportunites',
    labelFr: 'CRM — Opportunités',
    labelEn: 'CRM — Opportunities',
    module: 'clients',
    readPermission: 'clients:read',
    createPermission: 'clients:create',
    updatePermission: 'clients:update',
    deletePermission: 'clients:delete',
    candidates: ['opportunites', 'opportunities', 'deals'],
  },
  commandes: {
    key: 'commandes',
    labelFr: 'Commandes',
    labelEn: 'Orders',
    module: 'sales',
    readPermission: 'sales:read',
    createPermission: 'sales:create',
    updatePermission: 'sales:update',
    deletePermission: 'sales:delete',
    candidates: ['commandes', 'commandes_clients', 'orders'],
  },
  factures: {
    key: 'factures',
    labelFr: 'Factures',
    labelEn: 'Invoices',
    module: 'sales',
    readPermission: 'sales:read',
    createPermission: 'sales:create',
    updatePermission: 'sales:update',
    deletePermission: 'sales:delete',
    candidates: ['factures', 'invoices'],
  },
  ordres_fabrication: {
    key: 'ordres_fabrication',
    labelFr: 'Ordres de fabrication',
    labelEn: 'Manufacturing orders',
    module: 'production',
    readPermission: 'production:read',
    createPermission: 'production:create',
    updatePermission: 'production:update',
    deletePermission: 'production:delete',
    candidates: ['ordres_fabrication', 'ordres_de_fabrication', 'production', 'manufacturing_orders'],
  },
  ecritures_comptables: {
    key: 'ecritures_comptables',
    labelFr: 'Écritures comptables',
    labelEn: 'Accounting entries',
    module: 'accounting',
    readPermission: 'accounting:read',
    createPermission: 'accounting:create',
    updatePermission: 'accounting:update',
    deletePermission: 'accounting:update',
    candidates: ['ecritures', 'ecritures_comptables', 'comptabilite', 'accounting_entries'],
  },
  employes: {
    key: 'employes',
    labelFr: 'Employés',
    labelEn: 'Employees',
    module: 'hr',
    readPermission: 'hr:read',
    createPermission: 'hr:create',
    updatePermission: 'hr:update',
    deletePermission: 'hr:delete',
    candidates: ['employes', 'employees', 'personnel', 'employes_rh'],
  },
  paies: {
    key: 'paies',
    labelFr: 'Paie',
    labelEn: 'Payroll',
    module: 'hr',
    readPermission: 'hr:read',
    createPermission: 'hr:create',
    updatePermission: 'hr:update',
    deletePermission: 'hr:delete',
    candidates: ['paies', 'fiches_paie', 'paie', 'bulletins_paie', 'payroll'],
  },
  fiches_paie: {
    key: 'fiches_paie',
    labelFr: 'Ressources humaines & paie',
    labelEn: 'HR & payroll',
    module: 'hr',
    readPermission: 'hr:read',
    createPermission: 'hr:create',
    updatePermission: 'hr:update',
    deletePermission: 'hr:delete',
    candidates: ['paies', 'fiches_paie', 'paie', 'bulletins_paie', 'payroll', 'employes_rh'],
  },
  offres_emploi: {
    key: 'offres_emploi',
    labelFr: "Offres d'emploi",
    labelEn: 'Job postings',
    module: 'hr',
    readPermission: 'hr:read',
    createPermission: 'hr:create',
    updatePermission: 'hr:update',
    deletePermission: 'hr:delete',
    candidates: ['offres_emploi', 'offres', 'postes', 'job_postings', 'recrutement'],
  },
  candidatures: {
    key: 'candidatures',
    labelFr: 'Candidatures',
    labelEn: 'Applications',
    module: 'hr',
    readPermission: 'hr:read',
    createPermission: 'hr:create',
    updatePermission: 'hr:update',
    deletePermission: 'hr:delete',
    candidates: ['candidatures', 'candidats', 'applications', 'candidates'],
  },
  projets: {
    key: 'projets',
    labelFr: 'Projets',
    labelEn: 'Projects',
    module: 'production',
    readPermission: 'production:read',
    createPermission: 'production:create',
    updatePermission: 'production:update',
    deletePermission: 'production:delete',
    candidates: ['projets', 'projects'],
  },
  taches: {
    key: 'taches',
    labelFr: 'Tâches (Kanban)',
    labelEn: 'Tasks (Kanban)',
    module: 'production',
    readPermission: 'production:read',
    createPermission: 'production:create',
    updatePermission: 'production:update',
    deletePermission: 'production:delete',
    candidates: ['taches', 'kanban', 'tasks', 'taches_kanban'],
  },
  temps: {
    key: 'temps',
    labelFr: 'Suivi du temps',
    labelEn: 'Time tracking',
    module: 'production',
    readPermission: 'production:read',
    createPermission: 'production:create',
    updatePermission: 'production:update',
    deletePermission: 'production:delete',
    candidates: ['temps', 'suivi_temps', 'pointages', 'feuilles_temps', 'time_entries'],
  },
  evenements: {
    key: 'evenements',
    labelFr: 'Événements & Calendrier',
    labelEn: 'Events & Calendar',
    module: 'dashboard',
    readPermission: 'dashboard:read',
    createPermission: 'dashboard:read',
    updatePermission: 'dashboard:read',
    deletePermission: 'dashboard:read',
    candidates: ['evenements', 'events', 'calendrier', 'calendar_events'],
  },
  messages: {
    key: 'messages',
    labelFr: 'Chat & Messages',
    labelEn: 'Chat & Messages',
    module: 'support',
    readPermission: 'dashboard:read',
    createPermission: 'dashboard:read',
    updatePermission: 'dashboard:read',
    deletePermission: 'dashboard:read',
    candidates: ['messages', 'chat_messages', 'discussions'],
  },
  publications: {
    key: 'publications',
    labelFr: 'Social & Contenu',
    labelEn: 'Social & Content',
    module: 'dashboard',
    readPermission: 'dashboard:read',
    createPermission: 'dashboard:read',
    updatePermission: 'dashboard:read',
    deletePermission: 'dashboard:read',
    candidates: ['publications', 'posts', 'contenus', 'social_posts'],
  },
  notifications: {
    key: 'notifications',
    labelFr: 'Notifications',
    labelEn: 'Notifications',
    module: 'dashboard',
    readPermission: 'dashboard:read',
    createPermission: 'dashboard:read',
    updatePermission: 'dashboard:read',
    deletePermission: 'dashboard:read',
    candidates: ['notifications', 'alertes'],
  },
};

export const ERP_RESOURCE_KEYS = Object.keys(ERP_RESOURCES);

export interface ErpQuerySpec {
  text: string;
  params: unknown[];
}

export interface ErpDbAdapter {
  query: (text: string, params?: unknown[]) => Promise<Array<Record<string, unknown>>>;
  transaction: (queries: ErpQuerySpec[]) => Promise<Array<Array<Record<string, unknown>>>>;
}

export type ErpResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string; code?: string };

const IDENT_RE = /^[a-zA-Z_][a-zA-Z0-9_]*$/;
const SCHEMA_CACHE_TTL_MS = 5 * 60 * 1000;

interface SchemaCacheEntry {
  expiresAt: number;
  tables: Map<string, ErpTableMeta>;
}

const schemaCache = new Map<string, SchemaCacheEntry>();
let testAdapterOverride: ErpDbAdapter | null = null;
let testSqlClientFn: ((dsn: string) => NeonQueryFunction<false, false>) | null = null;

export function setErpDbAdapterForTests(adapter: ErpDbAdapter | null): void {
  testAdapterOverride = adapter;
  schemaCache.clear();
}

export function clearErpSchemaCache(): void {
  schemaCache.clear();
}

function getDatabaseUrl(): string {
  const raw = (process.env.DATABASE_URL || '').trim();
  if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
    return raw.slice(1, -1).trim();
  }
  return raw;
}

export function isErpDatabaseConfigured(): boolean {
  if (testAdapterOverride) return true;
  const dsn = getDatabaseUrl();
  return dsn.startsWith('postgres://') || dsn.startsWith('postgresql://');
}

export function getDefaultAdapter(): { key: string; adapter: ErpDbAdapter } | null {
  if (testAdapterOverride) {
    return { key: '__test_adapter__', adapter: testAdapterOverride };
  }
  const dsn = getDatabaseUrl();
  if (!dsn.startsWith('postgres://') && !dsn.startsWith('postgresql://')) {
    return null;
  }
  const sql = (testSqlClientFn || neon)(dsn);
  return {
    key: dsn,
    adapter: {
      query: async (text: string, params: unknown[] = []) => {
        const rows = await sql.query(text, params);
        return (Array.isArray(rows) ? rows : []) as Array<Record<string, unknown>>;
      },
      transaction: async (queries: ErpQuerySpec[]) => {
        const results = await sql.transaction((txn) =>
          queries.map((q) => txn.query(q.text, q.params))
        );
        return (Array.isArray(results) ? results : []) as Array<Array<Record<string, unknown>>>;
      },
    },
  };
}

export function quoteIdent(ident: string): string {
  if (!IDENT_RE.test(ident)) {
    throw new Error(`Identifiant SQL invalide: ${ident}`);
  }
  return `"${ident}"`;
}

function parsePositiveInt(raw: unknown, fallback: number, min = 1, max = 100): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(n)));
}

export function mapPgError(err: unknown, cacheKey?: string): { ok: false; status: number; code: string; error: string } {
  const e = (err && typeof err === 'object' ? err : {}) as {
    code?: unknown;
    message?: unknown;
    detail?: unknown;
    cause?: { code?: unknown; message?: unknown; detail?: unknown };
  };
  const code = String(e.code || e.cause?.code || '');
  const message = String(e.message || e.cause?.message || '');

  if (code === '42703' || code === '42P01') {
    if (cacheKey) schemaCache.delete(cacheKey);
    return {
      ok: false,
      status: 500,
      code: 'SCHEMA_MISMATCH',
      error: 'La structure de la table ERP a changé ou est introuvable. Veuillez réessayer.',
    };
  }
  if (code === '3F000') {
    return {
      ok: false,
      status: 503,
      code: 'SCHEMA_MISSING',
      error: 'Le schéma "erp" est introuvable dans la base de données Neon.',
    };
  }
  if (code === '23505') {
    return {
      ok: false,
      status: 409,
      code: 'DUPLICATE_RECORD',
      error: 'Un enregistrement avec cette valeur unique existe déjà pour votre entreprise.',
    };
  }
  if (code === '23503') {
    return {
      ok: false,
      status: 409,
      code: 'FOREIGN_KEY_VIOLATION',
      error: 'Impossible de terminer cette opération car cet enregistrement est lié à d’autres données.',
    };
  }
  if (code === '23502') {
    return {
      ok: false,
      status: 400,
      code: 'REQUIRED_FIELD_MISSING',
      error: 'Un champ obligatoire n’est pas renseigné.',
    };
  }
  if (code === '22P02' || code === '22007' || code === '22003') {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_FIELD_VALUE',
      error: 'Le format d’une valeur saisie est invalide pour ce champ.',
    };
  }
  if (code === '42501') {
    return {
      ok: false,
      status: 500,
      code: 'DB_PERMISSION_ERROR',
      error: 'Accès refusé par la base de données sur le schéma ERP.',
    };
  }
  if (code === '28P01' || code === '3D000' || code === 'ENOTFOUND' || /fetch failed/i.test(message)) {
    return {
      ok: false,
      status: 503,
      code: 'DATABASE_UNAVAILABLE',
      error: 'Base de données Neon momentanément indisponible. Réessayez dans un instant.',
    };
  }
  return {
    ok: false,
    status: 500,
    code: 'DATABASE_ERROR',
    error: 'Une erreur est survenue lors de l’opération sur les données ERP.',
  };
}

/**
 * Loads existing tables and columns strictly from information_schema.columns for schema "erp".
 * Never runs DDL (no CREATE/ALTER/DROP).
 */
export async function loadErpSchema(
  adapter: ErpDbAdapter,
  cacheKey: string,
  forceRefresh = false
): Promise<Map<string, ErpTableMeta>> {
  const now = Date.now();
  const cached = schemaCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > now) {
    return cached.tables;
  }

  const rows = await adapter.query(
    `SELECT table_name, column_name, data_type, udt_name, is_nullable, column_default, is_identity
     FROM information_schema.columns
     WHERE table_schema = $1
     ORDER BY table_name, ordinal_position`,
    ['erp']
  );

  const tables = new Map<string, ErpTableMeta>();
  for (const row of rows) {
    const tableName = String(row.table_name || '');
    const columnName = String(row.column_name || '');
    if (!IDENT_RE.test(tableName) || !IDENT_RE.test(columnName)) continue;

    let table = tables.get(tableName);
    if (!table) {
      table = { name: tableName, columns: [], columnMap: new Map() };
      tables.set(tableName, table);
    }
    const meta: ErpColumnMeta = {
      name: columnName,
      dataType: String(row.data_type || '').toLowerCase(),
      udtName: String(row.udt_name || '').toLowerCase(),
      isNullable: String(row.is_nullable || '').toUpperCase() === 'YES',
      hasDefault: row.column_default !== null && row.column_default !== undefined && String(row.column_default).trim() !== '',
      isIdentity: String(row.is_identity || '').toUpperCase() === 'YES',
    };
    table.columns.push(meta);
    table.columnMap.set(columnName, meta);
  }

  schemaCache.set(cacheKey, { expiresAt: now + SCHEMA_CACHE_TTL_MS, tables });
  return tables;
}

export function resolveErpResource(rawResource: unknown): ErpResourceDefinition | null {
  if (typeof rawResource !== 'string') return null;
  const key = rawResource.trim().toLowerCase();
  return ERP_RESOURCES[key] || null;
}

export function resolveTableForResource(
  tables: Map<string, ErpTableMeta>,
  resource: ErpResourceDefinition
): ErpTableMeta | null {
  for (const candidate of resource.candidates) {
    const hit = tables.get(candidate);
    if (hit) return hit;
  }
  return null;
}

export function hasRequiredColumns(table: ErpTableMeta): boolean {
  return table.columnMap.has('id') && table.columnMap.has('company_id');
}

function getRequiredPermissionId(resource: ErpResourceDefinition, action: ErpCrudAction): string | null {
  if (action === 'read') return resource.readPermission;
  if (resource.readOnly) return null;
  if (action === 'create') return resource.createPermission || null;
  if (action === 'update') return resource.updatePermission || null;
  if (action === 'delete') return resource.deletePermission || null;
  return null;
}

export async function checkErpPermission(
  claims: SessionTokenPayload,
  resource: ErpResourceDefinition,
  action: ErpCrudAction
): Promise<{ ok: true } | { ok: false; status: 403 | 405; code: string; error: string }> {
  if (resource.readOnly && action !== 'read') {
    return {
      ok: false,
      status: 405,
      code: 'READ_ONLY_RESOURCE',
      error: `La ressource « ${resource.labelFr} » est en lecture seule.`,
    };
  }

  const requiredPerm = getRequiredPermissionId(resource, action);
  if (!requiredPerm) {
    return {
      ok: false,
      status: 403,
      code: 'PERMISSION_DENIED',
      error: `Action non autorisée sur « ${resource.labelFr} ».`,
    };
  }

  if (claims.role === 'owner' || claims.rbacRoleId === 'role_admin') {
    return { ok: true };
  }

  const permissions = Array.isArray(claims.permissions)
    ? claims.permissions
    : await resolvePermissionsForUser(claims);
  if (!hasPermissionId(permissions, requiredPerm)) {
    return {
      ok: false,
      status: 403,
      code: 'PERMISSION_DENIED',
      error: `Permission insuffisante (${requiredPerm}) pour accéder à « ${resource.labelFr} ».`,
    };
  }
  return { ok: true };
}

export function isTextColumn(col: ErpColumnMeta): boolean {
  return (
    col.dataType === 'text' ||
    col.dataType === 'character varying' ||
    col.dataType === 'character' ||
    col.udtName === 'varchar' ||
    col.udtName === 'text'
  );
}

export function isNumericColumn(col: ErpColumnMeta): boolean {
  return (
    col.dataType === 'integer' ||
    col.dataType === 'bigint' ||
    col.dataType === 'smallint' ||
    col.dataType === 'numeric' ||
    col.dataType === 'decimal' ||
    col.dataType === 'real' ||
    col.dataType === 'double precision'
  );
}

export function isBooleanColumn(col: ErpColumnMeta): boolean {
  return col.dataType === 'boolean' || col.udtName === 'bool';
}

export function isJsonColumn(col: ErpColumnMeta): boolean {
  return col.dataType === 'json' || col.dataType === 'jsonb' || col.udtName === 'json' || col.udtName === 'jsonb';
}

export function isDateColumn(col: ErpColumnMeta): boolean {
  return col.dataType === 'date';
}

export function isTimestampColumn(col: ErpColumnMeta): boolean {
  return col.dataType.startsWith('timestamp');
}

export function coerceColumnValue(
  col: ErpColumnMeta,
  raw: unknown
): { ok: true; value: unknown } | { ok: false; error: string } {
  if (raw === null || raw === undefined || raw === '') {
    if (raw === '' && isTextColumn(col) && !col.isNullable) {
      return { ok: false, error: `Le champ « ${col.name} » est obligatoire.` };
    }
    if (!col.isNullable && !col.hasDefault && !col.isIdentity) {
      return { ok: false, error: `Le champ « ${col.name} » est obligatoire.` };
    }
    return { ok: true, value: null };
  }

  if (isNumericColumn(col)) {
    const num = typeof raw === 'number' ? raw : Number(String(raw).replace(',', '.'));
    if (!Number.isFinite(num)) {
      return { ok: false, error: `Le champ « ${col.name} » doit être un nombre valide.` };
    }
    if (col.dataType === 'integer' || col.dataType === 'bigint' || col.dataType === 'smallint') {
      if (!Number.isInteger(num)) {
        return { ok: false, error: `Le champ « ${col.name} » doit être un nombre entier.` };
      }
    }
    return { ok: true, value: num };
  }

  if (isBooleanColumn(col)) {
    if (typeof raw === 'boolean') return { ok: true, value: raw };
    if (raw === 'true' || raw === '1' || raw === 1) return { ok: true, value: true };
    if (raw === 'false' || raw === '0' || raw === 0) return { ok: true, value: false };
    return { ok: false, error: `Le champ « ${col.name} » doit être un booléen.` };
  }

  if (isJsonColumn(col)) {
    if (typeof raw === 'string') {
      try {
        JSON.parse(raw);
        return { ok: true, value: raw };
      } catch {
        return { ok: false, error: `Le champ « ${col.name} » doit être un JSON valide.` };
      }
    }
    try {
      return { ok: true, value: JSON.stringify(raw) };
    } catch {
      return { ok: false, error: `Le champ « ${col.name} » doit être sérialisable en JSON.` };
    }
  }

  if (isDateColumn(col)) {
    const s = String(raw).trim().slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
      return { ok: false, error: `Le champ « ${col.name} » doit être une date au format AAAA-MM-JJ.` };
    }
    return { ok: true, value: s };
  }

  if (isTimestampColumn(col)) {
    const s = String(raw).trim();
    const d = new Date(s);
    if (Number.isNaN(d.getTime())) {
      return { ok: false, error: `Le champ « ${col.name} » doit être une date/heure valide.` };
    }
    return { ok: true, value: d.toISOString() };
  }

  if (col.udtName === 'uuid') {
    const s = String(raw).trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s)) {
      return { ok: false, error: `Le champ « ${col.name} » doit être un identifiant UUID valide.` };
    }
    return { ok: true, value: s };
  }

  if (typeof raw === 'object') {
    return { ok: false, error: `Le champ « ${col.name} » doit être une valeur texte.` };
  }
  return { ok: true, value: String(raw).trim().slice(0, 2000) };
}

export function generateIdForColumn(col: ErpColumnMeta, prefix: string): { auto: true } | { auto: false; value: string } {
  if (col.isIdentity || col.hasDefault) {
    return { auto: true };
  }
  if (col.udtName === 'uuid' || col.dataType === 'uuid') {
    return { auto: false, value: crypto.randomUUID() };
  }
  if (isNumericColumn(col)) {
    return { auto: true };
  }
  const safePrefix = prefix.replace(/[^a-z0-9]/gi, '').slice(0, 8).toUpperCase() || 'ERP';
  return { auto: false, value: `${safePrefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}` };
}

export function pickFirstExistingColumn(table: ErpTableMeta, candidates: string[]): ErpColumnMeta | null {
  for (const name of candidates) {
    const col = table.columnMap.get(name);
    if (col) return col;
  }
  return null;
}

function sanitizeAuditPayload(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (/password|mdp|secret|token|hash/i.test(k)) continue;
    if (/salaire|salary|iban|rib|compte_bancaire|secu|ssn|nin|prime|indemnite|net_a_payer|montant_net|montant_brut/i.test(k)) {
      out[k] = '[MASQUÉ]';
      continue;
    }
    out[k] = v;
  }
  return out;
}

export function buildAuditInsertQuery(
  auditTable: ErpTableMeta,
  claims: SessionTokenPayload,
  resource: ErpResourceDefinition,
  targetTableName: string,
  action: 'create' | 'update' | 'delete',
  recordId: string | null,
  summary: string,
  detailsData: Record<string, unknown>
): ErpQuerySpec {
  const cols: string[] = [];
  const placeholders: string[] = [];
  const params: unknown[] = [];
  const pushParam = (colName: string, value: unknown) => {
    cols.push(quoteIdent(colName));
    params.push(value);
    placeholders.push(`$${params.length}`);
  };

  const idCol = auditTable.columnMap.get('id');
  if (idCol) {
    const generated = generateIdForColumn(idCol, 'AUD');
    if (!generated.auto) {
      pushParam('id', generated.value);
    }
  }

  if (auditTable.columnMap.has('company_id')) {
    pushParam('company_id', claims.companyId);
  }
  const userIdCol = pickFirstExistingColumn(auditTable, [
    'user_id',
    'utilisateur_id',
    'actor_id',
    'acteur_id',
    'auteur_id',
  ]);
  if (userIdCol) {
    pushParam(userIdCol.name, claims.sub);
  }
  const userNameCol = pickFirstExistingColumn(auditTable, [
    'user_name',
    'utilisateur_nom',
    'utilisateur',
    'actor_name',
    'acteur',
    'auteur',
  ]);
  if (userNameCol) {
    pushParam(userNameCol.name, (claims.name || claims.email || claims.sub).slice(0, 120));
  }
  const actionCol = pickFirstExistingColumn(auditTable, ['action', 'type_action', 'operation']);
  if (actionCol) {
    pushParam(actionCol.name, action);
  }
  const moduleCol = pickFirstExistingColumn(auditTable, ['module']);
  if (moduleCol) {
    pushParam(moduleCol.name, resource.module);
  }
  const entityCol = pickFirstExistingColumn(auditTable, [
    'ressource',
    'resource',
    'entite',
    'entity',
    'table_cible',
    'table_nom',
    'cible_type',
  ]);
  if (entityCol) {
    pushParam(entityCol.name, targetTableName);
  }
  const recordIdCol = pickFirstExistingColumn(auditTable, [
    'entite_id',
    'entity_id',
    'record_id',
    'cible_id',
    'reference_id',
    'target_id',
  ]);
  if (recordIdCol && recordId !== null) {
    pushParam(recordIdCol.name, recordId.slice(0, 120));
  }
  const detailsCol = pickFirstExistingColumn(auditTable, [
    'details',
    'description',
    'message',
    'resume',
    'libelle',
  ]);
  if (detailsCol) {
    if (isJsonColumn(detailsCol)) {
      pushParam(
        detailsCol.name,
        JSON.stringify({
          summary,
          resource: resource.key,
          table: targetTableName,
          recordId,
          ...sanitizeAuditPayload(detailsData),
        })
      );
    } else {
      pushParam(detailsCol.name, summary.slice(0, 500));
    }
  }
  const dataCol = pickFirstExistingColumn(auditTable, [
    'donnees',
    'details_json',
    'payload',
    'metadata',
    'meta',
    'apres',
    'valeur_apres',
    'data',
    'changements',
  ]);
  if (dataCol && dataCol.name !== detailsCol?.name) {
    const safeObj = {
      resource: resource.key,
      table: targetTableName,
      recordId,
      ...sanitizeAuditPayload(detailsData),
    };
    pushParam(dataCol.name, isJsonColumn(dataCol) ? JSON.stringify(safeObj) : JSON.stringify(safeObj).slice(0, 1000));
  }

  return {
    text: `INSERT INTO "erp".${quoteIdent(auditTable.name)} (${cols.join(', ')}) VALUES (${placeholders.join(', ')})`,
    params,
  };
}

export function buildDocIdCastExpr(cteName: string, targetCol?: ErpColumnMeta | null): string {
  const base = `${cteName}.${quoteIdent('id')}`;
  if (!targetCol) return base;
  const udt = targetCol.udtName.toLowerCase();
  const dt = targetCol.dataType.toLowerCase();
  if (isTextColumn(targetCol)) return `CAST(${base} AS text)`;
  if (udt === 'uuid' || dt === 'uuid') return `CAST(${base} AS uuid)`;
  if (udt === 'int8' || dt === 'bigint') return `CAST(${base} AS bigint)`;
  if (udt === 'int4' || dt === 'integer') return `CAST(${base} AS integer)`;
  if (udt === 'int2' || dt === 'smallint') return `CAST(${base} AS smallint)`;
  if (udt === 'numeric' || dt === 'numeric' || dt === 'decimal') return `CAST(${base} AS numeric)`;
  return base;
}

export function castPlaceholderForColumn(placeholder: string, col?: ErpColumnMeta | null): string {
  if (!col) return placeholder;
  const udt = col.udtName.toLowerCase();
  const dt = col.dataType.toLowerCase();
  if (udt === 'jsonb' || dt === 'jsonb') return `${placeholder}::jsonb`;
  if (udt === 'json' || dt === 'json') return `${placeholder}::json`;
  if (udt === 'uuid' || dt === 'uuid') return `${placeholder}::uuid`;
  if (udt === 'date' || dt === 'date') return `${placeholder}::date`;
  if (udt === 'timestamptz' || dt === 'timestamp with time zone') return `${placeholder}::timestamptz`;
  if (udt === 'timestamp' || dt === 'timestamp without time zone') return `${placeholder}::timestamp`;
  if (udt === 'bool' || dt === 'boolean') return `${placeholder}::boolean`;
  if (udt === 'int8' || dt === 'bigint') return `${placeholder}::bigint`;
  if (udt === 'int4' || dt === 'integer') return `${placeholder}::integer`;
  if (udt === 'int2' || dt === 'smallint') return `${placeholder}::smallint`;
  if (udt === 'numeric' || dt === 'numeric' || dt === 'decimal') return `${placeholder}::numeric`;
  if (udt === 'float8' || dt === 'double precision') return `${placeholder}::double precision`;
  if (udt === 'float4' || dt === 'real') return `${placeholder}::real`;
  return placeholder;
}

export interface AtomicLineInsertSpec {
  cols: string[];
  values: unknown[];
  documentIdCol: string;
}

function buildAuditInsertCteSpec(
  auditTable: ErpTableMeta,
  claims: SessionTokenPayload,
  resource: ErpResourceDefinition,
  targetTableName: string,
  action: 'create' | 'update' | 'delete',
  summary: string,
  detailsData: Record<string, unknown>,
  baseParamOffset: number,
  cteName = 'mutated'
): { sqlFragment: string; params: unknown[] } {
  const cols: string[] = [];
  const selectExprs: string[] = [];
  const params: unknown[] = [];
  const pushParam = (colName: string, value: unknown) => {
    cols.push(quoteIdent(colName));
    params.push(value);
    const colMeta = auditTable.columnMap.get(colName);
    selectExprs.push(castPlaceholderForColumn(`$${baseParamOffset + params.length}`, colMeta));
  };

  const idCol = auditTable.columnMap.get('id');
  if (idCol) {
    const generated = generateIdForColumn(idCol, 'AUD');
    if (!generated.auto) {
      pushParam('id', generated.value);
    }
  }
  if (auditTable.columnMap.has('company_id')) {
    pushParam('company_id', claims.companyId);
  }
  const userIdCol = pickFirstExistingColumn(auditTable, [
    'user_id',
    'utilisateur_id',
    'actor_id',
    'acteur_id',
    'auteur_id',
  ]);
  if (userIdCol) pushParam(userIdCol.name, claims.sub);

  const userNameCol = pickFirstExistingColumn(auditTable, [
    'user_name',
    'utilisateur_nom',
    'utilisateur',
    'actor_name',
    'acteur',
    'auteur',
  ]);
  if (userNameCol) pushParam(userNameCol.name, (claims.name || claims.email || claims.sub).slice(0, 120));

  const actionCol = pickFirstExistingColumn(auditTable, ['action', 'type_action', 'operation']);
  if (actionCol) pushParam(actionCol.name, action);

  const moduleCol = pickFirstExistingColumn(auditTable, ['module']);
  if (moduleCol) pushParam(moduleCol.name, resource.module);

  const entityCol = pickFirstExistingColumn(auditTable, [
    'ressource',
    'resource',
    'entite',
    'entity',
    'table_cible',
    'table_nom',
    'cible_type',
  ]);
  if (entityCol) pushParam(entityCol.name, targetTableName);

  const recordIdCol = pickFirstExistingColumn(auditTable, [
    'entite_id',
    'entity_id',
    'record_id',
    'cible_id',
    'reference_id',
    'target_id',
  ]);
  if (recordIdCol) {
    cols.push(quoteIdent(recordIdCol.name));
    selectExprs.push(buildDocIdCastExpr(cteName, recordIdCol));
  }

  const detailsCol = pickFirstExistingColumn(auditTable, [
    'details',
    'description',
    'message',
    'resume',
    'libelle',
  ]);
  if (detailsCol) {
    if (isJsonColumn(detailsCol)) {
      pushParam(
        detailsCol.name,
        JSON.stringify({
          summary,
          resource: resource.key,
          table: targetTableName,
          ...sanitizeAuditPayload(detailsData),
        })
      );
    } else {
      pushParam(detailsCol.name, summary.slice(0, 500));
    }
  }

  const dataCol = pickFirstExistingColumn(auditTable, [
    'donnees',
    'details_json',
    'payload',
    'metadata',
    'meta',
    'apres',
    'valeur_apres',
    'data',
    'changements',
  ]);
  if (dataCol && dataCol.name !== detailsCol?.name) {
    const safeObj = {
      resource: resource.key,
      table: targetTableName,
      ...sanitizeAuditPayload(detailsData),
    };
    pushParam(dataCol.name, isJsonColumn(dataCol) ? JSON.stringify(safeObj) : JSON.stringify(safeObj).slice(0, 1000));
  }

  return {
    sqlFragment: `INSERT INTO "erp".${quoteIdent(auditTable.name)} (${cols.join(', ')}) SELECT ${selectExprs.join(', ')} FROM ${cteName}`,
    params,
  };
}

/**
 * Builds a single atomic PostgreSQL writable CTE inserting:
 *   1. header row into "erp".<headerTable.name> (RETURNING *)
 *   2. every line into "erp".<linesTable.name> referencing doc.id directly (RETURNING *)
 *   3. audit log entry into "erp".<auditTable.name> referencing doc.id directly
 *
 * If ANY insert fails (constraint, type, NOT NULL, trigger), PostgreSQL rolls back the
 * entire statement atomically so no orphan header or partial lines can exist.
 */
export function buildAtomicDocWithLinesCte(opts: {
  headerTable: ErpTableMeta;
  headerCols: string[];
  headerParams: unknown[];
  linesTable: ErpTableMeta;
  lines: AtomicLineInsertSpec[];
  auditTable: ErpTableMeta;
  claims: SessionTokenPayload;
  resource: ErpResourceDefinition;
  auditSummary: string;
  auditDetails: Record<string, unknown>;
}): ErpQuerySpec {
  const params: unknown[] = [...opts.headerParams];
  const headerPlaceholders = opts.headerCols.map((_, idx) => `$${idx + 1}`);
  const ctes: string[] = [
    `doc AS (INSERT INTO "erp".${quoteIdent(opts.headerTable.name)} (${opts.headerCols.map((c) => quoteIdent(c)).join(', ')}) VALUES (${headerPlaceholders.join(', ')}) RETURNING *)`,
  ];

  const lineCteNames: string[] = [];
  opts.lines.forEach((line, idx) => {
    const cteName = `line_${idx}`;
    lineCteNames.push(cteName);
    const colList: string[] = [];
    const exprList: string[] = [];
    line.cols.forEach((colName, cIdx) => {
      colList.push(quoteIdent(colName));
      params.push(line.values[cIdx]);
      const colMeta = opts.linesTable.columnMap.get(colName);
      exprList.push(castPlaceholderForColumn(`$${params.length}`, colMeta));
    });
    const docIdColMeta = opts.linesTable.columnMap.get(line.documentIdCol);
    colList.push(quoteIdent(line.documentIdCol));
    exprList.push(buildDocIdCastExpr('doc', docIdColMeta));
    ctes.push(
      `${cteName} AS (INSERT INTO "erp".${quoteIdent(opts.linesTable.name)} (${colList.join(', ')}) SELECT ${exprList.join(', ')} FROM doc RETURNING *)`
    );
  });

  const auditCte = buildAuditInsertCteSpec(
    opts.auditTable,
    opts.claims,
    opts.resource,
    opts.headerTable.name,
    'create',
    opts.auditSummary,
    opts.auditDetails,
    params.length,
    'doc'
  );
  params.push(...auditCte.params);
  ctes.push(`audited AS (${auditCte.sqlFragment})`);

  const linesJsonExpr =
    lineCteNames.length === 0
      ? `'[]'::json`
      : `json_build_array(${lineCteNames.map((name) => `(SELECT row_to_json(${name}.*) FROM ${name})`).join(', ')})`;

  const text = `WITH ${ctes.join(', ')} SELECT row_to_json(doc.*) AS doc_row, ${linesJsonExpr} AS line_rows FROM doc`;
  return { text, params };
}

export function parseAtomicDocWithLinesRow(
  row: Record<string, unknown> | undefined
): { doc: Record<string, unknown> | null; lines: Array<Record<string, unknown>> } {
  if (!row) return { doc: null, lines: [] };
  const rawDoc = row.doc_row;
  const parsedDoc =
    typeof rawDoc === 'string'
      ? (JSON.parse(rawDoc) as Record<string, unknown>)
      : rawDoc && typeof rawDoc === 'object' && !Array.isArray(rawDoc)
      ? (rawDoc as Record<string, unknown>)
      : null;

  const rawLines = row.line_rows;
  const parsedLinesRaw =
    typeof rawLines === 'string'
      ? JSON.parse(rawLines)
      : rawLines;
  const lines = Array.isArray(parsedLinesRaw)
    ? parsedLinesRaw.filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object' && !Array.isArray(l)))
    : [];

  return { doc: parsedDoc, lines };
}

export function serializeColumnsForClient(table: ErpTableMeta) {
  return table.columns.map((c) => ({
    name: c.name,
    dataType: c.dataType,
    udtName: c.udtName,
    isNullable: c.isNullable,
    hasDefault: c.hasDefault,
    isIdentity: c.isIdentity,
    editable: !ERP_SYSTEM_COLUMNS.has(c.name),
  }));
}

export interface ErpSchemaOverviewItem {
  resource: string;
  labelFr: string;
  labelEn: string;
  module: ErpModule;
  connected: boolean;
  readOnly: boolean;
  table: string | null;
  columns: ReturnType<typeof serializeColumnsForClient>;
}

/**
 * Returns real introspected ERP tables & columns that the current session is allowed to read.
 */
export async function getErpSchemaOverview(
  claims: SessionTokenPayload
): Promise<ErpResult<{ resources: ErpSchemaOverviewItem[]; allErpTables: string[] }>> {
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
    const resources: ErpSchemaOverviewItem[] = [];
    for (const def of Object.values(ERP_RESOURCES)) {
      const perm = await checkErpPermission(claims, def, 'read');
      if (!perm.ok) continue;
      const table = resolveTableForResource(tables, def);
      const validTable = table && hasRequiredColumns(table) ? table : null;
      resources.push({
        resource: def.key,
        labelFr: def.labelFr,
        labelEn: def.labelEn,
        module: def.module,
        connected: Boolean(validTable),
        readOnly: Boolean(def.readOnly),
        table: validTable ? validTable.name : null,
        columns: validTable ? serializeColumnsForClient(validTable) : [],
      });
    }
    return {
      ok: true,
      status: 200,
      data: {
        resources,
        allErpTables: claims.role === 'owner' || claims.rbacRoleId === 'role_admin'
          ? Array.from(tables.keys()).sort()
          : [],
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export interface ErpListParams {
  q?: string;
  id?: string;
  page?: string | number;
  pageSize?: string | number;
}

export async function listErpRecords(
  claims: SessionTokenPayload,
  rawResource: unknown,
  params: ErpListParams = {}
): Promise<
  ErpResult<{
    resource: string;
    labelFr: string;
    table: string;
    readOnly: boolean;
    columns: ReturnType<typeof serializeColumnsForClient>;
    items: Array<Record<string, unknown>>;
    total: number;
    page: number;
    pageSize: number;
  }>
> {
  const resource = resolveErpResource(rawResource);
  if (!resource) {
    return { ok: false, status: 400, code: 'UNKNOWN_RESOURCE', error: 'Ressource ERP inconnue.' };
  }
  const perm = await checkErpPermission(claims, resource, 'read');
  if (!perm.ok) return perm;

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
    const table = resolveTableForResource(tables, resource);
    if (!table) {
      return {
        ok: false,
        status: 404,
        code: 'TABLE_NOT_FOUND',
        error: `La table correspondant à « ${resource.labelFr} » est introuvable dans le schéma "erp".`,
      };
    }
    if (!hasRequiredColumns(table)) {
      return {
        ok: false,
        status: 500,
        code: 'INVALID_TABLE_STRUCTURE',
        error: `La table erp.${table.name} ne possède pas les colonnes requises (id, company_id).`,
      };
    }

    const page = parsePositiveInt(params.page, 1, 1, 10_000);
    const pageSize = parsePositiveInt(params.pageSize, 25, 1, 100);
    const offset = (page - 1) * pageSize;

    const whereParts: string[] = [`${quoteIdent('company_id')} = $1`];
    const queryParams: unknown[] = [claims.companyId];

    if (params.id && String(params.id).trim()) {
      queryParams.push(String(params.id).trim());
      whereParts.push(`${quoteIdent('id')} = $${queryParams.length}`);
    }

    const q = (params.q || '').trim();
    if (q) {
      const textCols = table.columns.filter((c) => c.name !== 'company_id' && isTextColumn(c));
      if (textCols.length > 0) {
        queryParams.push(`%${q}%`);
        const pIdx = queryParams.length;
        const orClauses = textCols.map((c) => `COALESCE(${quoteIdent(c.name)}::text, '') ILIKE $${pIdx}`);
        whereParts.push(`(${orClauses.join(' OR ')})`);
      }
    }

    const whereSql = whereParts.join(' AND ');
    const orderCol = table.columnMap.has('created_at')
      ? quoteIdent('created_at')
      : quoteIdent('id');
    const selectCols = table.columns
      .filter((c) => c.name !== 'company_id')
      .map((c) => quoteIdent(c.name))
      .join(', ');

    const countRows = await conn.adapter.query(
      `SELECT COUNT(*)::int AS total FROM "erp".${quoteIdent(table.name)} WHERE ${whereSql}`,
      queryParams
    );
    const total = Number(countRows[0]?.total || 0);

    const listParams = [...queryParams, pageSize, offset];
    const rows = await conn.adapter.query(
      `SELECT ${selectCols}
       FROM "erp".${quoteIdent(table.name)}
       WHERE ${whereSql}
       ORDER BY ${orderCol} DESC
       LIMIT $${listParams.length - 1}
       OFFSET $${listParams.length}`,
      listParams
    );

    return {
      ok: true,
      status: 200,
      data: {
        resource: resource.key,
        labelFr: resource.labelFr,
        table: table.name,
        readOnly: Boolean(resource.readOnly),
        columns: serializeColumnsForClient(table),
        items: rows,
        total,
        page,
        pageSize,
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

function extractEditableValues(
  table: ErpTableMeta,
  payload: Record<string, unknown>,
  mode: 'create' | 'update'
): { ok: true; values: Array<{ col: ErpColumnMeta; value: unknown }>; fieldNames: string[] } | { ok: false; error: string } {
  const rawFields =
    payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
      ? (payload.data as Record<string, unknown>)
      : payload;

  const values: Array<{ col: ErpColumnMeta; value: unknown }> = [];
  const fieldNames: string[] = [];

  for (const col of table.columns) {
    // System columns are strictly controlled by the server session / database
    if (ERP_SYSTEM_COLUMNS.has(col.name)) continue;

    const hasProp = Object.prototype.hasOwnProperty.call(rawFields, col.name);
    if (!hasProp) {
      if (mode === 'create' && !col.isNullable && !col.hasDefault && !col.isIdentity) {
        return { ok: false, error: `Le champ obligatoire « ${col.name} » est manquant.` };
      }
      continue;
    }

    const coerced = coerceColumnValue(col, rawFields[col.name]);
    if (!coerced.ok) {
      return { ok: false, error: coerced.error };
    }
    values.push({ col, value: coerced.value });
    fieldNames.push(col.name);
  }

  if (mode === 'update' && values.length === 0) {
    return { ok: false, error: 'Aucun champ valide à modifier.' };
  }

  return { ok: true, values, fieldNames };
}

export function stripCompanyId(row: Record<string, unknown>): Record<string, unknown> {
  const copy = { ...row };
  delete copy.company_id;
  return copy;
}

export async function createErpRecord(
  claims: SessionTokenPayload,
  rawResource: unknown,
  payload: Record<string, unknown>
): Promise<ErpResult<{ resource: string; table: string; item: Record<string, unknown> }>> {
  const resource = resolveErpResource(rawResource);
  if (!resource) {
    return { ok: false, status: 400, code: 'UNKNOWN_RESOURCE', error: 'Ressource ERP inconnue.' };
  }
  const perm = await checkErpPermission(claims, resource, 'create');
  if (!perm.ok) return perm;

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
    const table = resolveTableForResource(tables, resource);
    if (!table) {
      return {
        ok: false,
        status: 404,
        code: 'TABLE_NOT_FOUND',
        error: `La table correspondant à « ${resource.labelFr} » est introuvable dans le schéma "erp".`,
      };
    }
    if (!hasRequiredColumns(table)) {
      return {
        ok: false,
        status: 500,
        code: 'INVALID_TABLE_STRUCTURE',
        error: `La table erp.${table.name} ne possède pas les colonnes requises (id, company_id).`,
      };
    }

    const auditTable = tables.get('journal_audit');
    if (!auditTable) {
      return {
        ok: false,
        status: 503,
        code: 'AUDIT_TABLE_MISSING',
        error: 'La table erp.journal_audit est introuvable. Écriture annulée pour préserver la traçabilité.',
      };
    }

    const extracted = extractEditableValues(table, payload, 'create');
    if (!extracted.ok) {
      return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: extracted.error };
    }

    const insertCols: string[] = [];
    const insertPlaceholders: string[] = [];
    const insertParams: unknown[] = [];
    const pushInsert = (colName: string, value: unknown) => {
      insertCols.push(quoteIdent(colName));
      insertParams.push(value);
      insertPlaceholders.push(`$${insertParams.length}`);
    };

    const idCol = table.columnMap.get('id')!;
    const generatedId = generateIdForColumn(idCol, resource.key);
    if (!generatedId.auto) {
      pushInsert('id', generatedId.value);
    }
    pushInsert('company_id', claims.companyId);

    const changedObj: Record<string, unknown> = {};
    for (const item of extracted.values) {
      pushInsert(item.col.name, item.value);
      changedObj[item.col.name] = item.value;
    }

    const insertSql = `INSERT INTO "erp".${quoteIdent(table.name)} (${insertCols.join(', ')}) VALUES (${insertPlaceholders.join(', ')}) RETURNING *`;
    const summary = `Création dans erp.${table.name}`;

    if (!generatedId.auto) {
      const auditSpec = buildAuditInsertQuery(
        auditTable,
        claims,
        resource,
        table.name,
        'create',
        generatedId.value,
        `${summary} (${generatedId.value})`,
        changedObj
      );
      const txResults = await conn.adapter.transaction([
        { text: insertSql, params: insertParams },
        auditSpec,
      ]);
      const created = txResults[0]?.[0];
      if (!created) {
        return { ok: false, status: 500, code: 'CREATE_FAILED', error: 'Création non confirmée par la base de données.' };
      }
      return {
        ok: true,
        status: 201,
        data: { resource: resource.key, table: table.name, item: stripCompanyId(created) },
      };
    }

    // Auto-generated numeric/identity/default ID: single atomic writable CTE statement
    const cteAudit = buildAuditInsertCteSpec(
      auditTable,
      claims,
      resource,
      table.name,
      'create',
      summary,
      changedObj,
      insertParams.length
    );
    const cteRows = await conn.adapter.query(
      `WITH mutated AS (${insertSql}), audited AS (${cteAudit.sqlFragment}) SELECT * FROM mutated`,
      [...insertParams, ...cteAudit.params]
    );
    const created = cteRows[0];
    if (!created) {
      return { ok: false, status: 500, code: 'CREATE_FAILED', error: 'Création non confirmée par la base de données.' };
    }
    return {
      ok: true,
      status: 201,
      data: { resource: resource.key, table: table.name, item: stripCompanyId(created) },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function updateErpRecord(
  claims: SessionTokenPayload,
  rawResource: unknown,
  rawId: unknown,
  payload: Record<string, unknown>
): Promise<ErpResult<{ resource: string; table: string; item: Record<string, unknown> }>> {
  const resource = resolveErpResource(rawResource);
  if (!resource) {
    return { ok: false, status: 400, code: 'UNKNOWN_RESOURCE', error: 'Ressource ERP inconnue.' };
  }
  const perm = await checkErpPermission(claims, resource, 'update');
  if (!perm.ok) return perm;

  const id = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId).trim() : '';
  if (!id) {
    return { ok: false, status: 400, code: 'ID_REQUIRED', error: 'Identifiant requis pour la modification.' };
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
    const table = resolveTableForResource(tables, resource);
    if (!table) {
      return {
        ok: false,
        status: 404,
        code: 'TABLE_NOT_FOUND',
        error: `La table correspondant à « ${resource.labelFr} » est introuvable dans le schéma "erp".`,
      };
    }
    if (!hasRequiredColumns(table)) {
      return {
        ok: false,
        status: 500,
        code: 'INVALID_TABLE_STRUCTURE',
        error: `La table erp.${table.name} ne possède pas les colonnes requises (id, company_id).`,
      };
    }

    const auditTable = tables.get('journal_audit');
    if (!auditTable) {
      return {
        ok: false,
        status: 503,
        code: 'AUDIT_TABLE_MISSING',
        error: 'La table erp.journal_audit est introuvable. Modification annulée pour préserver la traçabilité.',
      };
    }

    const extracted = extractEditableValues(table, payload, 'update');
    if (!extracted.ok) {
      return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: extracted.error };
    }

    // Strict tenant check before transaction so cross-company IDs always return 404 without writing audit logs
    const existingRows = await conn.adapter.query(
      `SELECT ${quoteIdent('id')} FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
      [claims.companyId, id]
    );
    if (existingRows.length === 0) {
      return {
        ok: false,
        status: 404,
        code: 'NOT_FOUND',
        error: 'Enregistrement introuvable dans votre entreprise.',
      };
    }

    const setParts: string[] = [];
    const updateParams: unknown[] = [];
    const changedObj: Record<string, unknown> = {};
    for (const item of extracted.values) {
      updateParams.push(item.value);
      setParts.push(`${quoteIdent(item.col.name)} = $${updateParams.length}`);
      changedObj[item.col.name] = item.value;
    }
    if (table.columnMap.has('updated_at')) {
      setParts.push(`${quoteIdent('updated_at')} = NOW()`);
    }

    updateParams.push(claims.companyId);
    const companyIdx = updateParams.length;
    updateParams.push(id);
    const idIdx = updateParams.length;

    const updateSpec: ErpQuerySpec = {
      text: `UPDATE "erp".${quoteIdent(table.name)} SET ${setParts.join(', ')} WHERE ${quoteIdent('company_id')} = $${companyIdx} AND ${quoteIdent('id')} = $${idIdx} RETURNING *`,
      params: updateParams,
    };

    const auditSpec = buildAuditInsertQuery(
      auditTable,
      claims,
      resource,
      table.name,
      'update',
      id,
      `Modification dans erp.${table.name} (${id})`,
      changedObj
    );

    const txResults = await conn.adapter.transaction([updateSpec, auditSpec]);
    const updated = txResults[0]?.[0];
    if (!updated) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Enregistrement introuvable dans votre entreprise.' };
    }

    return {
      ok: true,
      status: 200,
      data: { resource: resource.key, table: table.name, item: stripCompanyId(updated) },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function deleteErpRecord(
  claims: SessionTokenPayload,
  rawResource: unknown,
  rawId: unknown
): Promise<ErpResult<{ resource: string; table: string; deletedId: string }>> {
  const resource = resolveErpResource(rawResource);
  if (!resource) {
    return { ok: false, status: 400, code: 'UNKNOWN_RESOURCE', error: 'Ressource ERP inconnue.' };
  }
  const perm = await checkErpPermission(claims, resource, 'delete');
  if (!perm.ok) return perm;

  const id = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId).trim() : '';
  if (!id) {
    return { ok: false, status: 400, code: 'ID_REQUIRED', error: 'Identifiant requis pour la suppression.' };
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
    const table = resolveTableForResource(tables, resource);
    if (!table) {
      return {
        ok: false,
        status: 404,
        code: 'TABLE_NOT_FOUND',
        error: `La table correspondant à « ${resource.labelFr} » est introuvable dans le schéma "erp".`,
      };
    }
    if (!hasRequiredColumns(table)) {
      return {
        ok: false,
        status: 500,
        code: 'INVALID_TABLE_STRUCTURE',
        error: `La table erp.${table.name} ne possède pas les colonnes requises (id, company_id).`,
      };
    }

    const auditTable = tables.get('journal_audit');
    if (!auditTable) {
      return {
        ok: false,
        status: 503,
        code: 'AUDIT_TABLE_MISSING',
        error: 'La table erp.journal_audit est introuvable. Suppression annulée pour préserver la traçabilité.',
      };
    }

    // Strict tenant check before transaction so cross-company IDs always return 404 without writing audit logs
    const existingRows = await conn.adapter.query(
      `SELECT ${quoteIdent('id')} FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
      [claims.companyId, id]
    );
    if (existingRows.length === 0) {
      return {
        ok: false,
        status: 404,
        code: 'NOT_FOUND',
        error: 'Enregistrement introuvable dans votre entreprise.',
      };
    }

    const deleteSpec: ErpQuerySpec = {
      text: `DELETE FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 RETURNING ${quoteIdent('id')}`,
      params: [claims.companyId, id],
    };

    const auditSpec = buildAuditInsertQuery(
      auditTable,
      claims,
      resource,
      table.name,
      'delete',
      id,
      `Suppression dans erp.${table.name} (${id})`,
      { deletedId: id }
    );

    const txResults = await conn.adapter.transaction([deleteSpec, auditSpec]);
    const deleted = txResults[0]?.[0];
    if (!deleted) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Enregistrement introuvable dans votre entreprise.' };
    }

    return {
      ok: true,
      status: 200,
      data: { resource: resource.key, table: table.name, deletedId: String(deleted.id) },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}
