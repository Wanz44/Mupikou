import { neon, type NeonQueryFunction } from '@neondatabase/serverless';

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

const MAX_PAYLOAD_BYTES = 4_500_000;
const MAX_PENDING_OPS = 200;

let schemaReadyPromise: Promise<void> | null = null;
let lastInitializedDsn: string | null = null;

export function getDatabaseUrl(): string {
  return (process.env.DATABASE_URL || '').trim();
}

export function isDatabaseConfigured(): boolean {
  const dsn = getDatabaseUrl();
  return dsn.startsWith('postgres://') || dsn.startsWith('postgresql://');
}

export function sanitizeWorkspaceId(raw?: unknown): string {
  if (typeof raw !== 'string') return 'mupikou-main';
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(trimmed)) return 'mupikou-main';
  return trimmed;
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
      workspaceId: sanitizeWorkspaceId(record.workspaceId),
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
        snapshot JSONB NOT NULL,
        version BIGINT NOT NULL DEFAULT 1,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
    await sql`
      CREATE TABLE IF NOT EXISTS mupikou_sync_logs (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        entity TEXT NOT NULL,
        action TEXT NOT NULL,
        summary TEXT NOT NULL,
        client_timestamp TEXT NOT NULL,
        synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `;
  })().catch((err) => {
    schemaReadyPromise = null;
    throw err;
  });

  await schemaReadyPromise;
  return sql;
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

export async function pullWorkspaceSnapshot(rawWorkspaceId?: string) {
  const workspaceId = sanitizeWorkspaceId(rawWorkspaceId);
  if (!isDatabaseConfigured()) {
    return {
      ok: true,
      configured: false,
      mode: 'local-only' as const,
      workspaceId,
      snapshot: null,
      version: 0,
      updatedAt: null,
    };
  }

  const sql = await ensureNeonSchema();
  if (!sql) {
    return {
      ok: true,
      configured: false,
      mode: 'local-only' as const,
      workspaceId,
      snapshot: null,
      version: 0,
      updatedAt: null,
    };
  }

  const rows = (await sql`
    SELECT snapshot, version, updated_at
    FROM mupikou_workspaces
    WHERE workspace_id = ${workspaceId}
    LIMIT 1
  `) as Array<{ snapshot: Record<string, unknown>; version: string | number; updated_at: string }>;

  if (rows.length === 0) {
    return {
      ok: true,
      configured: true,
      mode: 'neon' as const,
      workspaceId,
      snapshot: null,
      version: 0,
      updatedAt: null,
    };
  }

  const row = rows[0];
  return {
    ok: true,
    configured: true,
    mode: 'neon' as const,
    workspaceId,
    snapshot: row.snapshot,
    version: Number(row.version) || 1,
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : new Date().toISOString(),
  };
}

export async function pushWorkspaceSnapshot(input: WorkspaceSyncInput) {
  const workspaceId = sanitizeWorkspaceId(input.workspaceId);
  const ops = input.pendingOperations || [];
  const nowIso = new Date().toISOString();

  if (!isDatabaseConfigured()) {
    return {
      ok: true,
      configured: false,
      mode: 'local-only' as const,
      workspaceId,
      syncedAt: nowIso,
      version: Math.max(1, input.baseVersion || 1),
      appliedOperations: ops.length,
    };
  }

  const sql = await ensureNeonSchema();
  if (!sql) {
    return {
      ok: true,
      configured: false,
      mode: 'local-only' as const,
      workspaceId,
      syncedAt: nowIso,
      version: Math.max(1, input.baseVersion || 1),
      appliedOperations: ops.length,
    };
  }

  const snapshotJson = JSON.stringify(input.snapshot);
  const requestedBase = Math.max(0, input.baseVersion || 0);

  const upserted = (await sql`
    INSERT INTO mupikou_workspaces (workspace_id, snapshot, version, updated_at)
    VALUES (${workspaceId}, ${snapshotJson}::jsonb, ${requestedBase + 1}, NOW())
    ON CONFLICT (workspace_id)
    DO UPDATE SET
      snapshot = EXCLUDED.snapshot,
      version = GREATEST(mupikou_workspaces.version, ${requestedBase}) + 1,
      updated_at = NOW()
    RETURNING version, updated_at
  `) as Array<{ version: string | number; updated_at: string }>;

  for (const op of ops) {
    await sql`
      INSERT INTO mupikou_sync_logs (id, workspace_id, entity, action, summary, client_timestamp)
      VALUES (${op.id}, ${workspaceId}, ${op.entity}, ${op.action}, ${op.summary}, ${op.timestamp})
      ON CONFLICT (id) DO NOTHING
    `;
  }

  const row = upserted[0];
  return {
    ok: true,
    configured: true,
    mode: 'neon' as const,
    workspaceId,
    syncedAt: row?.updated_at ? new Date(row.updated_at).toISOString() : nowIso,
    version: Number(row?.version) || requestedBase + 1,
    appliedOperations: ops.length,
  };
}
