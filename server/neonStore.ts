import { neon, type NeonQueryFunction } from '@neondatabase/serverless';
import type { SessionTokenPayload } from './auth.ts';
import { INITIAL_ERP_ROLES } from '../src/utils/rbac.ts';

export const WORKSPACE_SNAPSHOT_KEYS = [
  'products',
  'stockMovements',
  'purchaseOrders',
  'orders',
  'deals',
  'kanbanTasks',
  'cart',
  'wishlist',
  'invoices',
  'calendarEvents',
  'projects',
  'payroll',
  'notifications',
  'emails',
  'roles',
  'employees',
  'auditLogs',
  'manufacturingOrders',
  'accountingEntries',
] as const;

export type WorkspaceSnapshotKey = (typeof WORKSPACE_SNAPSHOT_KEYS)[number];

export interface PendingSyncOperationPayload {
  id: string;
  entity: string;
  action: string;
  summary: string;
  timestamp: string;
}

export interface WorkspaceSyncInput {
  workspaceId?: string;
  baseVersion?: number;
  snapshot: Partial<Record<WorkspaceSnapshotKey, unknown[]>>;
  pendingOperations?: PendingSyncOperationPayload[];
}

interface MemoryWorkspaceRow {
  workspaceId: string;
  companyId: string;
  snapshot: Partial<Record<WorkspaceSnapshotKey, unknown[]>>;
  version: number;
  updatedAt: string;
}

const MAX_PAYLOAD_BYTES = 4_500_000;
const MAX_PENDING_OPS = 200;

let schemaReadyPromise: Promise<void> | null = null;
let lastInitializedDsn: string | null = null;

// In-memory multi-tenant workspace mirror when DATABASE_URL is not configured
const memoryWorkspaces = new Map<string, MemoryWorkspaceRow>();

export function getDatabaseUrl(): string {
  return (process.env.DATABASE_URL || '').trim();
}

export function isDatabaseConfigured(): boolean {
  const dsn = getDatabaseUrl();
  return dsn.startsWith('postgres://') || dsn.startsWith('postgresql://');
}

export function sanitizeWorkspaceId(raw?: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(trimmed)) return '';
  return trimmed;
}

export function resolveAuthorizedWorkspaceId(
  claims: SessionTokenPayload,
  requestedWorkspaceId?: unknown
): { ok: true; workspaceId: string } | { ok: false; status: 403; error: string } {
  const expectedWorkspaceId = claims.workspaceId || `ws_${claims.companyId}`;
  const requested = sanitizeWorkspaceId(requestedWorkspaceId);
  if (requested && requested !== expectedWorkspaceId) {
    return {
      ok: false,
      status: 403,
      error: 'Access denied: workspace does not belong to your company.',
    };
  }
  return { ok: true, workspaceId: expectedWorkspaceId };
}

export function validateSyncInput(body: unknown): { ok: true; data: WorkspaceSyncInput } | { ok: false; error: string } {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Request body must be a JSON object.' };
  }

  let serializedSize = 0;
  try {
    serializedSize = Buffer.byteLength(JSON.stringify(body), 'utf8');
  } catch {
    return { ok: false, error: 'Unable to serialize request payload.' };
  }
  if (serializedSize > MAX_PAYLOAD_BYTES) {
    return { ok: false, error: 'Payload exceeds maximum allowed size.' };
  }

  const record = body as Record<string, unknown>;
  if (!record.snapshot || typeof record.snapshot !== 'object' || Array.isArray(record.snapshot)) {
    return { ok: false, error: 'Snapshot object is required.' };
  }

  const rawSnapshot = record.snapshot as Record<string, unknown>;
  const cleanSnapshot: Partial<Record<WorkspaceSnapshotKey, unknown[]>> = {};

  for (const key of WORKSPACE_SNAPSHOT_KEYS) {
    if (key in rawSnapshot && rawSnapshot[key] !== undefined) {
      if (!Array.isArray(rawSnapshot[key])) {
        return { ok: false, error: `Snapshot field "${key}" must be an array.` };
      }
      cleanSnapshot[key] = rawSnapshot[key] as unknown[];
    }
  }

  const pendingOps: PendingSyncOperationPayload[] = [];
  if (record.pendingOperations !== undefined) {
    if (!Array.isArray(record.pendingOperations)) {
      return { ok: false, error: 'pendingOperations must be an array.' };
    }
    for (const op of record.pendingOperations.slice(0, MAX_PENDING_OPS)) {
      if (!op || typeof op !== 'object') continue;
      const o = op as Record<string, unknown>;
      pendingOps.push({
        id: String(o.id || `OP-${Date.now()}`).slice(0, 80),
        entity: String(o.entity || 'workspace').slice(0, 40),
        action: String(o.action || 'update').slice(0, 40),
        summary: String(o.summary || '').slice(0, 200),
        timestamp: String(o.timestamp || new Date().toISOString()).slice(0, 64),
      });
    }
  }

  const baseVersion =
    typeof record.baseVersion === 'number' && Number.isFinite(record.baseVersion) && record.baseVersion >= 0
      ? Math.floor(record.baseVersion)
      : 0;

  return {
    ok: true,
    data: {
      workspaceId: sanitizeWorkspaceId(record.workspaceId) || undefined,
      baseVersion,
      snapshot: cleanSnapshot,
      pendingOperations: pendingOps,
    },
  };
}

function getSqlClient() {
  const dsn = getDatabaseUrl();
  if (!dsn) return null;
  return neon(dsn);
}

async function ensureNeonSchema(): Promise<NeonQueryFunction<false, false> | null> {
  const dsn = getDatabaseUrl();
  if (!isDatabaseConfigured()) return null;

  const sql = neon(dsn);
  if (schemaReadyPromise && lastInitializedDsn === dsn) {
    await schemaReadyPromise;
    return sql;
  }

  lastInitializedDsn = dsn;
  schemaReadyPromise = (async () => {
    await sql`
      CREATE TABLE IF NOT EXISTS mupikou_workspaces (
        workspace_id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL,
        snapshot JSONB NOT NULL,
        version BIGINT NOT NULL DEFAULT 1,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`
      ALTER TABLE mupikou_workspaces
      ADD COLUMN IF NOT EXISTS company_id TEXT NOT NULL DEFAULT ''
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS mupikou_sync_logs (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        company_id TEXT NOT NULL DEFAULT '',
        actor_user_id TEXT NOT NULL DEFAULT '',
        entity TEXT NOT NULL,
        action TEXT NOT NULL,
        summary TEXT NOT NULL,
        client_timestamp TEXT NOT NULL,
        synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`
      ALTER TABLE mupikou_sync_logs
      ADD COLUMN IF NOT EXISTS company_id TEXT NOT NULL DEFAULT ''
    `;
    await sql`
      ALTER TABLE mupikou_sync_logs
      ADD COLUMN IF NOT EXISTS actor_user_id TEXT NOT NULL DEFAULT ''
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS mupikou_roles (
        id TEXT NOT NULL,
        company_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (company_id, id)
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS mupikou_permissions (
        id TEXT PRIMARY KEY,
        module TEXT NOT NULL,
        action TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT ''
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS mupikou_role_permissions (
        company_id TEXT NOT NULL,
        role_id TEXT NOT NULL,
        permission_id TEXT NOT NULL,
        PRIMARY KEY (company_id, role_id, permission_id)
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS mupikou_audit_logs (
        id TEXT PRIMARY KEY,
        company_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        action TEXT NOT NULL,
        module TEXT NOT NULL,
        details TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });

  await schemaReadyPromise;
  return sql;
}

export const SNAPSHOT_KEY_REQUIRED_PERMISSIONS: Record<WorkspaceSnapshotKey, string[]> = {
  products: ['products:create', 'products:update', 'products:delete', 'products:adjust_stock'],
  stockMovements: ['products:adjust_stock'],
  purchaseOrders: ['vendors:create', 'vendors:update', 'vendors:delete'],
  orders: ['sales:create', 'sales:update', 'sales:delete'],
  invoices: ['sales:create', 'sales:update', 'sales:delete'],
  deals: ['clients:create', 'clients:update', 'clients:delete'],
  manufacturingOrders: ['production:create', 'production:update', 'production:approve', 'production:delete'],
  projects: ['production:create', 'production:update', 'production:delete'],
  kanbanTasks: ['production:create', 'production:update', 'production:delete'],
  accountingEntries: ['accounting:create', 'accounting:update'],
  payroll: ['hr:create', 'hr:update', 'hr:delete'],
  emails: ['support:create', 'support:update', 'support:delete'],
  notifications: ['support:update', 'admin:update'],
  cart: ['sales:create', 'sales:update', 'marketplace:sync'],
  wishlist: ['sales:create', 'sales:update', 'marketplace:sync'],
  calendarEvents: ['production:update', 'sales:update', 'clients:update', 'hr:update', 'admin:update'],
  roles: ['admin:create', 'admin:update', 'admin:delete'],
  employees: ['admin:create', 'admin:update', 'admin:delete'],
  auditLogs: ['admin:create', 'admin:update', 'admin:delete'],
};

function getMemberEffectivePermissions(
  claims: SessionTokenPayload,
  existingSnapshot: Partial<Record<WorkspaceSnapshotKey, unknown[]>> | null | undefined
): Set<string> {
  const roleId = claims.rbacRoleId || 'role_sales';
  if (existingSnapshot && Array.isArray(existingSnapshot.roles)) {
    const roleRow = existingSnapshot.roles.find(
      (r): r is { id?: unknown; permissionIds?: unknown } =>
        Boolean(r && typeof r === 'object' && (r as { id?: unknown }).id === roleId)
    );
    if (roleRow && Array.isArray(roleRow.permissionIds)) {
      return new Set(roleRow.permissionIds.filter((p): p is string => typeof p === 'string'));
    }
  }
  const preset = INITIAL_ERP_ROLES.find((r) => r.id === roleId);
  return new Set(preset?.permissionIds || []);
}

export function checkMemberSnapshotWritePermissions(
  claims: SessionTokenPayload,
  existingSnapshot: Partial<Record<WorkspaceSnapshotKey, unknown[]>> | null | undefined,
  incomingSnapshot: Partial<Record<WorkspaceSnapshotKey, unknown[]>>
): { ok: true } | { ok: false; status: 403; error: string } {
  if (claims.role === 'owner' || claims.rbacRoleId === 'role_admin') {
    return { ok: true };
  }

  if (!existingSnapshot) {
    return {
      ok: false,
      status: 403,
      error: 'RBAC refusé : seul le propriétaire ou un administrateur peut initialiser les données de l’entreprise.',
    };
  }

  const perms = getMemberEffectivePermissions(claims, existingSnapshot);
  for (const key of WORKSPACE_SNAPSHOT_KEYS) {
    if (!(key in incomingSnapshot) || incomingSnapshot[key] === undefined) continue;
    const prevJson = JSON.stringify(existingSnapshot[key] ?? []);
    const nextJson = JSON.stringify(incomingSnapshot[key]);
    if (prevJson === nextJson) continue;

    const requiredAny = SNAPSHOT_KEY_REQUIRED_PERMISSIONS[key];
    const allowed = requiredAny.some((perm) => perms.has(perm));
    if (!allowed) {
      return {
        ok: false,
        status: 403,
        error: `RBAC refusé : permission insuffisante pour modifier « ${key} ».`,
      };
    }
  }

  return { ok: true };
}

export async function getHealthStatus() {
  const configured = isDatabaseConfigured();
  if (!configured) {
    return {
      ok: true,
      databaseConfigured: false,
      connected: false,
      provider: 'local-storage' as const,
      timestamp: new Date().toISOString(),
    };
  }

  try {
    const sql = getSqlClient();
    if (sql) {
      await sql`SELECT 1`;
    }
    return {
      ok: true,
      databaseConfigured: true,
      connected: true,
      provider: 'neon-postgres' as const,
      timestamp: new Date().toISOString(),
    };
  } catch {
    return {
      ok: true,
      databaseConfigured: true,
      connected: false,
      provider: 'neon-postgres' as const,
      timestamp: new Date().toISOString(),
    };
  }
}

export async function pullWorkspaceSnapshot(claims: SessionTokenPayload, requestedWorkspaceId?: string) {
  const resolved = resolveAuthorizedWorkspaceId(claims, requestedWorkspaceId);
  if (!resolved.ok) {
    return { ok: false as const, status: resolved.status, error: resolved.error };
  }

  const workspaceId = resolved.workspaceId;
  if (!isDatabaseConfigured()) {
    const mem = memoryWorkspaces.get(workspaceId);
    if (!mem || mem.companyId !== claims.companyId) {
      return {
        ok: true as const,
        status: 200 as const,
        configured: false,
        mode: 'local-only' as const,
        workspaceId,
        companyId: claims.companyId,
        snapshot: null,
        version: 0,
        updatedAt: null,
      };
    }
    return {
      ok: true as const,
      status: 200 as const,
      configured: false,
      mode: 'local-only' as const,
      workspaceId,
      companyId: claims.companyId,
      snapshot: mem.snapshot,
      version: mem.version,
      updatedAt: mem.updatedAt,
    };
  }

  const sql = await ensureNeonSchema();
  if (!sql) {
    return {
      ok: true as const,
      status: 200 as const,
      configured: false,
      mode: 'local-only' as const,
      workspaceId,
      companyId: claims.companyId,
      snapshot: null,
      version: 0,
      updatedAt: null,
    };
  }

  const rows = (await sql`
    SELECT snapshot, version, updated_at, company_id
    FROM mupikou_workspaces
    WHERE workspace_id = ${workspaceId}
    LIMIT 1
  `) as Array<{ snapshot: Record<string, unknown>; version: string | number; updated_at: string; company_id: string }>;

  if (rows.length === 0) {
    return {
      ok: true as const,
      status: 200 as const,
      configured: true,
      mode: 'neon' as const,
      workspaceId,
      companyId: claims.companyId,
      snapshot: null,
      version: 0,
      updatedAt: null,
    };
  }

  const row = rows[0];
  if (row.company_id && row.company_id !== claims.companyId) {
    return { ok: false as const, status: 403 as const, error: 'Access denied for this company workspace.' };
  }

  return {
    ok: true as const,
    status: 200 as const,
    configured: true,
    mode: 'neon' as const,
    workspaceId,
    companyId: claims.companyId,
    snapshot: row.snapshot,
    version: Number(row.version) || 1,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}

export async function pushWorkspaceSnapshot(claims: SessionTokenPayload, input: WorkspaceSyncInput) {
  const resolved = resolveAuthorizedWorkspaceId(claims, input.workspaceId);
  if (!resolved.ok) {
    return { ok: false as const, status: resolved.status, error: resolved.error };
  }

  const workspaceId = resolved.workspaceId;
  const ops = input.pendingOperations || [];
  const nowIso = new Date().toISOString();
  const expectedBase = Math.max(0, input.baseVersion || 0);

  if (!isDatabaseConfigured()) {
    const existing = memoryWorkspaces.get(workspaceId);
    if (existing) {
      if (existing.companyId !== claims.companyId) {
        return { ok: false as const, status: 403 as const, error: 'Access denied for this company workspace.' };
      }
      const rbacCheck = checkMemberSnapshotWritePermissions(claims, existing.snapshot, input.snapshot);
      if (!rbacCheck.ok) {
        return rbacCheck;
      }
      if (existing.version !== expectedBase) {
        return {
          ok: false as const,
          status: 409 as const,
          conflict: true,
          error: 'Workspace version conflict detected. Reconcile before pushing.',
          serverVersion: existing.version,
          serverUpdatedAt: existing.updatedAt,
          serverSnapshot: existing.snapshot,
        };
      }
      const nextVersion = existing.version + 1;
      memoryWorkspaces.set(workspaceId, {
        workspaceId,
        companyId: claims.companyId,
        snapshot: input.snapshot,
        version: nextVersion,
        updatedAt: nowIso,
      });
      return {
        ok: true as const,
        status: 200 as const,
        configured: false,
        mode: 'local-only' as const,
        workspaceId,
        companyId: claims.companyId,
        syncedAt: nowIso,
        version: nextVersion,
        appliedOperations: ops.length,
      };
    }

    const bootstrapCheck = checkMemberSnapshotWritePermissions(claims, null, input.snapshot);
    if (!bootstrapCheck.ok) {
      return bootstrapCheck;
    }

    memoryWorkspaces.set(workspaceId, {
      workspaceId,
      companyId: claims.companyId,
      snapshot: input.snapshot,
      version: 1,
      updatedAt: nowIso,
    });
    return {
      ok: true as const,
      status: 200 as const,
      configured: false,
      mode: 'local-only' as const,
      workspaceId,
      companyId: claims.companyId,
      syncedAt: nowIso,
      version: 1,
      appliedOperations: ops.length,
    };
  }

  const sql = await ensureNeonSchema();
  if (!sql) {
    return {
      ok: true as const,
      status: 200 as const,
      configured: false,
      mode: 'local-only' as const,
      workspaceId,
      companyId: claims.companyId,
      syncedAt: nowIso,
      version: Math.max(1, expectedBase + 1),
      appliedOperations: ops.length,
    };
  }

  if (claims.role === 'member' && claims.rbacRoleId !== 'role_admin') {
    const precheckRows = (await sql`
      SELECT company_id, snapshot
      FROM mupikou_workspaces
      WHERE workspace_id = ${workspaceId}
      LIMIT 1
    `) as Array<{ company_id: string; snapshot: Partial<Record<WorkspaceSnapshotKey, unknown[]>> }>;
    const pre = precheckRows[0];
    if (pre && pre.company_id && pre.company_id !== claims.companyId) {
      return { ok: false as const, status: 403 as const, error: 'Access denied for this company workspace.' };
    }
    const rbacCheck = checkMemberSnapshotWritePermissions(claims, pre ? pre.snapshot : null, input.snapshot);
    if (!rbacCheck.ok) {
      return rbacCheck;
    }
  }

  const snapshotJson = JSON.stringify(input.snapshot);

  // Optimistic concurrency:
  // 1) Try conditional update matching current version & company_id
  const updated = (await sql`
    UPDATE mupikou_workspaces
    SET snapshot = ${snapshotJson}::jsonb,
        version = version + 1,
        updated_at = NOW()
    WHERE workspace_id = ${workspaceId}
      AND company_id = ${claims.companyId}
      AND version = ${expectedBase}
    RETURNING version, updated_at
  `) as Array<{ version: string | number; updated_at: string }>;

  let finalRow = updated[0];

  if (!finalRow) {
    // 2) Check whether row exists at all (initial insert vs concurrent conflict)
    const existingRows = (await sql`
      SELECT company_id, snapshot, version, updated_at
      FROM mupikou_workspaces
      WHERE workspace_id = ${workspaceId}
      LIMIT 1
    `) as Array<{ company_id: string; snapshot: Record<string, unknown>; version: string | number; updated_at: string }>;

    if (existingRows.length === 0) {
      const inserted = (await sql`
        INSERT INTO mupikou_workspaces (workspace_id, company_id, snapshot, version, updated_at)
        VALUES (${workspaceId}, ${claims.companyId}, ${snapshotJson}::jsonb, 1, NOW())
        ON CONFLICT (workspace_id) DO NOTHING
        RETURNING version, updated_at
      `) as Array<{ version: string | number; updated_at: string }>;

      if (inserted.length > 0) {
        finalRow = inserted[0];
      } else {
        // Race on concurrent initial creation -> return conflict with server row
        const afterRace = (await sql`
          SELECT company_id, snapshot, version, updated_at
          FROM mupikou_workspaces
          WHERE workspace_id = ${workspaceId}
          LIMIT 1
        `) as Array<{ company_id: string; snapshot: Record<string, unknown>; version: string | number; updated_at: string }>;
        const raced = afterRace[0];
        if (raced && raced.company_id !== claims.companyId) {
          return { ok: false as const, status: 403 as const, error: 'Access denied for this company workspace.' };
        }
        return {
          ok: false as const,
          status: 409 as const,
          conflict: true,
          error: 'Workspace version conflict detected. Reconcile before pushing.',
          serverVersion: Number(raced?.version) || 1,
          serverUpdatedAt: raced?.updated_at ? new Date(raced.updated_at).toISOString() : nowIso,
          serverSnapshot: raced?.snapshot || null,
        };
      }
    } else {
      const existing = existingRows[0];
      if (existing.company_id && existing.company_id !== claims.companyId) {
        return { ok: false as const, status: 403 as const, error: 'Access denied for this company workspace.' };
      }
      return {
        ok: false as const,
        status: 409 as const,
        conflict: true,
        error: 'Workspace version conflict detected. Reconcile before pushing.',
        serverVersion: Number(existing.version) || 1,
        serverUpdatedAt: existing.updated_at ? new Date(existing.updated_at).toISOString() : nowIso,
        serverSnapshot: existing.snapshot,
      };
    }
  }

  for (const op of ops) {
    await sql`
      INSERT INTO mupikou_sync_logs (id, workspace_id, company_id, actor_user_id, entity, action, summary, client_timestamp)
      VALUES (${op.id}, ${workspaceId}, ${claims.companyId}, ${claims.sub}, ${op.entity}, ${op.action}, ${op.summary}, ${op.timestamp})
      ON CONFLICT (id) DO NOTHING
    `;
  }

  // Mirror normalized RBAC roles & AuditLogs into SQL tables for relational audit queries
  if (Array.isArray(input.snapshot.roles)) {
    for (const rawRole of input.snapshot.roles.slice(0, 50)) {
      if (!rawRole || typeof rawRole !== 'object') continue;
      const roleObj = rawRole as { id?: unknown; name?: unknown; descriptionFr?: unknown; permissionIds?: unknown };
      const roleId = typeof roleObj.id === 'string' ? roleObj.id.slice(0, 64) : '';
      const roleName = typeof roleObj.name === 'string' ? roleObj.name.slice(0, 80) : '';
      if (!roleId || !roleName) continue;
      await sql`
        INSERT INTO mupikou_roles (id, company_id, name, description, updated_at)
        VALUES (${roleId}, ${claims.companyId}, ${roleName}, ${String(roleObj.descriptionFr || '').slice(0, 240)}, NOW())
        ON CONFLICT (company_id, id) DO UPDATE
        SET name = EXCLUDED.name, description = EXCLUDED.description, updated_at = NOW()
      `;
      if (Array.isArray(roleObj.permissionIds)) {
        for (const pId of roleObj.permissionIds.slice(0, 80)) {
          if (typeof pId !== 'string') continue;
          await sql`
            INSERT INTO mupikou_role_permissions (company_id, role_id, permission_id)
            VALUES (${claims.companyId}, ${roleId}, ${pId.slice(0, 80)})
            ON CONFLICT (company_id, role_id, permission_id) DO NOTHING
          `;
        }
      }
    }
  }

  if (Array.isArray(input.snapshot.auditLogs)) {
    for (const rawLog of input.snapshot.auditLogs.slice(0, 50)) {
      if (!rawLog || typeof rawLog !== 'object') continue;
      const logObj = rawLog as {
        id?: unknown;
        userId?: unknown;
        userName?: unknown;
        action?: unknown;
        module?: unknown;
        details?: unknown;
      };
      const logId = typeof logObj.id === 'string' ? `${claims.companyId}_${logObj.id}`.slice(0, 96) : '';
      if (!logId) continue;
      await sql`
        INSERT INTO mupikou_audit_logs (id, company_id, user_id, user_name, action, module, details)
        VALUES (
          ${logId},
          ${claims.companyId},
          ${String(logObj.userId || claims.sub).slice(0, 64)},
          ${String(logObj.userName || claims.name).slice(0, 100)},
          ${String(logObj.action || 'update').slice(0, 64)},
          ${String(logObj.module || 'admin').slice(0, 40)},
          ${String(logObj.details || '').slice(0, 300)}
        )
        ON CONFLICT (id) DO NOTHING
      `;
    }
  }

  return {
    ok: true as const,
    status: 200 as const,
    configured: true,
    mode: 'neon' as const,
    workspaceId,
    companyId: claims.companyId,
    syncedAt: finalRow?.updated_at ? new Date(finalRow.updated_at).toISOString() : nowIso,
    version: Number(finalRow?.version) || expectedBase + 1,
    appliedOperations: ops.length,
  };
}

export function clearMemoryWorkspacesForTests(): void {
  memoryWorkspaces.clear();
}
