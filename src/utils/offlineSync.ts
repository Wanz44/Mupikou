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
  | 'projects'
  | 'payroll'
  | 'notifications'
  | 'emails'
  | 'roles'
  | 'employees'
  | 'auditLogs'
  | 'manufacturingOrders'
  | 'accountingEntries';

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
  payroll: unknown[];
  notifications: unknown[];
  emails: unknown[];
  roles?: unknown[];
  employees?: unknown[];
  auditLogs?: unknown[];
  manufacturingOrders?: unknown[];
  accountingEntries?: unknown[];
}

export const DEFAULT_SYNC_META: SyncMeta = {
  workspaceId: 'local-preview',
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

/**
 * Removes only the operation IDs acknowledged by the server batch,
 * preserving any newer mutations recorded while the network request was in flight.
 */
export function removeAckedOperations(
  queue: PendingSyncOp[],
  ackedIds: ReadonlySet<string>
): PendingSyncOp[] {
  if (ackedIds.size === 0) return queue;
  return queue.filter((op) => !ackedIds.has(op.id));
}

function mergeArrayById(localArr: unknown[], remoteArr: unknown[] | undefined): unknown[] {
  if (!Array.isArray(remoteArr)) return localArr;
  const localById = new Map<string, unknown>();
  const localNoId: unknown[] = [];

  for (const item of localArr) {
    if (item && typeof item === 'object' && 'id' in item && typeof (item as { id?: unknown }).id === 'string') {
      localById.set((item as { id: string }).id, item);
    } else {
      localNoId.push(item);
    }
  }

  if (localById.size === 0 && localNoId.length > 0) {
    return localArr;
  }

  const seenIds = new Set<string>();
  const merged: unknown[] = [];

  // Keep local items first (preserving local offline edits)
  for (const item of localArr) {
    if (item && typeof item === 'object' && 'id' in item && typeof (item as { id?: unknown }).id === 'string') {
      const id = (item as { id: string }).id;
      seenIds.add(id);
      merged.push(item);
    } else {
      merged.push(item);
    }
  }

  // Append remote-only records added concurrently by another teammate
  for (const rItem of remoteArr) {
    if (rItem && typeof rItem === 'object' && 'id' in rItem && typeof (rItem as { id?: unknown }).id === 'string') {
      const id = (rItem as { id: string }).id;
      if (!seenIds.has(id)) {
        seenIds.add(id);
        merged.push(rItem);
      }
    }
  }

  return merged;
}

export function mergeConflictingSnapshots<T extends WorkspaceSnapshot>(
  local: T,
  remote: Partial<T> | null | undefined
): T {
  if (!remote) return local;
  return {
    ...local,
    products: mergeArrayById(local.products, remote.products),
    stockMovements: mergeArrayById(local.stockMovements, remote.stockMovements),
    purchaseOrders: mergeArrayById(local.purchaseOrders, remote.purchaseOrders),
    orders: mergeArrayById(local.orders, remote.orders),
    deals: mergeArrayById(local.deals, remote.deals),
    kanbanTasks: mergeArrayById(local.kanbanTasks, remote.kanbanTasks),
    cart: local.cart,
    wishlist: Array.isArray(remote.wishlist)
      ? Array.from(new Set([...(local.wishlist as string[]), ...(remote.wishlist as string[])]))
      : local.wishlist,
    invoices: mergeArrayById(local.invoices, remote.invoices),
    calendarEvents: mergeArrayById(local.calendarEvents, remote.calendarEvents),
    projects: mergeArrayById(local.projects, remote.projects),
    payroll: mergeArrayById(local.payroll, remote.payroll),
    notifications: mergeArrayById(local.notifications, remote.notifications),
    emails: mergeArrayById(local.emails, remote.emails),
    ...(local.roles || remote.roles ? { roles: mergeArrayById(local.roles || [], remote.roles) } : {}),
    ...(local.employees || remote.employees ? { employees: mergeArrayById(local.employees || [], remote.employees) } : {}),
    ...(local.auditLogs || remote.auditLogs ? { auditLogs: mergeArrayById(local.auditLogs || [], remote.auditLogs) } : {}),
    ...(local.manufacturingOrders || remote.manufacturingOrders
      ? { manufacturingOrders: mergeArrayById(local.manufacturingOrders || [], remote.manufacturingOrders) }
      : {}),
    ...(local.accountingEntries || remote.accountingEntries
      ? { accountingEntries: mergeArrayById(local.accountingEntries || [], remote.accountingEntries) }
      : {}),
  };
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

  if (pendingQueue.length > 0) {
    const merged = remoteVersion > localVersion ? mergeConflictingSnapshots(local, remote) : local;
    return {
      source: 'local',
      merged,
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
      ...(Array.isArray(remote.payroll) ? { payroll: remote.payroll } : {}),
      ...(Array.isArray(remote.notifications) ? { notifications: remote.notifications } : {}),
      ...(Array.isArray(remote.emails) ? { emails: remote.emails } : {}),
      ...(Array.isArray(remote.roles) ? { roles: remote.roles } : {}),
      ...(Array.isArray(remote.employees) ? { employees: remote.employees } : {}),
      ...(Array.isArray(remote.auditLogs) ? { auditLogs: remote.auditLogs } : {}),
      ...(Array.isArray(remote.manufacturingOrders) ? { manufacturingOrders: remote.manufacturingOrders } : {}),
      ...(Array.isArray(remote.accountingEntries) ? { accountingEntries: remote.accountingEntries } : {}),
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
