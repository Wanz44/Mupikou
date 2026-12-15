export const SYNC_QUEUE_KEY = 'mupikou_pending_sync_queue';
export const SYNC_META_KEY = 'mupikou_sync_meta';

export type SyncEntity =
  | 'products'
  | 'stockMovements'
  | 'purchaseOrders'
  | 'orders'
  | 'deals'
  | 'kanbanTasks'
  | 'cart'
  | 'wishlist'
  | 'invoices'
  | 'calendarEvents'
  | 'projects';

export interface PendingSyncOp {
  id: string;
  entity: SyncEntity;
  action: string;
  summary: string;
  timestamp: string;
}

export interface SyncMeta {
  workspaceId: string;
  version: number;
  lastSyncedAt: string | null;
  provider: 'neon-postgres' | 'local-storage';
  databaseConfigured: boolean;
}

export type SyncStatusKind =
  | 'synced'
  | 'syncing'
  | 'pending_offline'
  | 'pending_online'
  | 'local_only';

export interface WorkspaceSnapshot {
  products: unknown[];
  stockMovements: unknown[];
  purchaseOrders: unknown[];
  orders: unknown[];
  deals: unknown[];
  kanbanTasks: unknown[];
  cart: unknown[];
  wishlist: unknown[];
  invoices: unknown[];
  calendarEvents: unknown[];
  projects: unknown[];
}

export const DEFAULT_SYNC_META: SyncMeta = {
  workspaceId: 'mupikou-main',
  version: 0,
  lastSyncedAt: null,
  provider: 'local-storage',
  databaseConfigured: false,
};

export function enqueueSyncOperation(
  queue: PendingSyncOp[],
  op: Omit<PendingSyncOp, 'id' | 'timestamp'> & { id?: string; timestamp?: string },
  maxItems = 150
): PendingSyncOp[] {
  const entry: PendingSyncOp = {
    id: op.id || `OP-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`,
    entity: op.entity,
    action: op.action,
    summary: op.summary,
    timestamp: op.timestamp || new Date().toISOString(),
  };
  const next = [...queue, entry];
  if (next.length > maxItems) {
    return next.slice(next.length - maxItems);
  }
  return next;
}

export function reconcileWorkspaceState<T extends WorkspaceSnapshot>(params: {
  local: T;
  remote: Partial<T> | null;
  pendingQueue: PendingSyncOp[];
  localVersion: number;
  remoteVersion: number;
}): {
  source: 'local' | 'remote';
  merged: T;
  shouldPush: boolean;
} {
  const { local, remote, pendingQueue, localVersion, remoteVersion } = params;

  if (!remote) {
    return {
      source: 'local',
      merged: local,
      shouldPush: pendingQueue.length > 0 || remoteVersion === 0,
    };
  }

  // Offline-first invariant: unsent local edits take precedence over remote state
  // so offline work is never overwritten when connectivity resumes.
  if (pendingQueue.length > 0) {
    return {
      source: 'local',
      merged: local,
      shouldPush: true,
    };
  }

  if (remoteVersion > localVersion) {
    const merged: T = {
      ...local,
      ...(Array.isArray(remote.products) ? { products: remote.products } : {}),
      ...(Array.isArray(remote.stockMovements) ? { stockMovements: remote.stockMovements } : {}),
      ...(Array.isArray(remote.purchaseOrders) ? { purchaseOrders: remote.purchaseOrders } : {}),
      ...(Array.isArray(remote.orders) ? { orders: remote.orders } : {}),
      ...(Array.isArray(remote.deals) ? { deals: remote.deals } : {}),
      ...(Array.isArray(remote.kanbanTasks) ? { kanbanTasks: remote.kanbanTasks } : {}),
      ...(Array.isArray(remote.cart) ? { cart: remote.cart } : {}),
      ...(Array.isArray(remote.wishlist) ? { wishlist: remote.wishlist } : {}),
      ...(Array.isArray(remote.invoices) ? { invoices: remote.invoices } : {}),
      ...(Array.isArray(remote.calendarEvents) ? { calendarEvents: remote.calendarEvents } : {}),
      ...(Array.isArray(remote.projects) ? { projects: remote.projects } : {}),
    };
    return {
      source: 'remote',
      merged,
      shouldPush: false,
    };
  }

  return {
    source: 'local',
    merged: local,
    shouldPush: false,
  };
}

export function deriveSyncStatusKind(params: {
  isOnline: boolean;
  pendingCount: number;
  databaseConfigured: boolean;
  isSyncing: boolean;
}): SyncStatusKind {
  if (params.isSyncing) return 'syncing';
  if (!params.isOnline) return 'pending_offline';
  if (!params.databaseConfigured) return 'local_only';
  if (params.pendingCount > 0) return 'pending_online';
  return 'synced';
}

export function safeReadJson<T>(
  storage: Pick<Storage, 'getItem'> | null | undefined,
  key: string,
  fallback: T
): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function safeWriteJson(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  key: string,
  value: unknown
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
