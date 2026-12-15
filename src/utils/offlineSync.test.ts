import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SYNC_META,
  deriveSyncStatusKind,
  enqueueSyncOperation,
  mergeConflictingSnapshots,
  reconcileWorkspaceState,
  removeAckedOperations,
  safeReadJson,
  safeWriteJson,
  type PendingSyncOp,
  type WorkspaceSnapshot,
} from './offlineSync';

function makeSnapshot(seed: string): WorkspaceSnapshot {
  return {
    products: [{ id: seed, name: `Product ${seed}` }],
    stockMovements: [],
    purchaseOrders: [],
    orders: [],
    deals: [],
    kanbanTasks: [],
    cart: [],
    wishlist: [],
    invoices: [],
    calendarEvents: [],
    projects: [],
    payroll: [{ id: `PAY-${seed}`, status: 'Pending' }],
    notifications: [{ id: `N-${seed}`, unread: true }],
    emails: [{ id: `EM-${seed}`, subject: 'Update' }],
  };
}

test('enqueueSyncOperation appends entries and caps queue size', () => {
  let queue: PendingSyncOp[] = [];
  for (let i = 1; i <= 5; i += 1) {
    queue = enqueueSyncOperation(
      queue,
      {
        id: `op-${i}`,
        entity: 'products',
        action: 'adjust_stock',
        summary: `Item ${i}`,
        timestamp: '2026-12-13T10:00:00.000Z',
      },
      3
    );
  }
  assert.equal(queue.length, 3);
  assert.deepEqual(
    queue.map((q) => q.id),
    ['op-3', 'op-4', 'op-5']
  );
});

test('removeAckedOperations deletes only sent operations and preserves concurrent in-flight edits', () => {
  const queue: PendingSyncOp[] = [
    { id: 'op-1', entity: 'products', action: 'a', summary: 's1', timestamp: 't1' },
    { id: 'op-2', entity: 'orders', action: 'b', summary: 's2', timestamp: 't2' },
    { id: 'op-3', entity: 'payroll', action: 'c', summary: 's3', timestamp: 't3' },
  ];
  const acked = new Set(['op-1', 'op-2']);
  const remaining = removeAckedOperations(queue, acked);
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].id, 'op-3');
});

test('mergeConflictingSnapshots preserves local edits while incorporating concurrent remote additions', () => {
  const local = makeSnapshot('local-1');
  const remote = makeSnapshot('remote-2');
  const merged = mergeConflictingSnapshots(local, remote);
  assert.equal(merged.products.length, 2);
  assert.equal(merged.payroll.length, 2);
  assert.equal(merged.emails.length, 2);
});

test('reconcileWorkspaceState merges concurrent remote items while preserving unsent local edits', () => {
  const local = makeSnapshot('local-edited');
  const remote = makeSnapshot('remote-newer');
  const pendingQueue: PendingSyncOp[] = [
    {
      id: 'op-1',
      entity: 'products',
      action: 'adjust_stock',
      summary: 'Offline adjustment',
      timestamp: '2026-12-13T10:05:00.000Z',
    },
  ];

  const result = reconcileWorkspaceState({
    local,
    remote,
    pendingQueue,
    localVersion: 2,
    remoteVersion: 5,
  });

  assert.equal(result.source, 'local');
  assert.equal(result.shouldPush, true);
  assert.equal(result.merged.products.length, 2);
});

test('reconcileWorkspaceState hydrates newer remote Neon state when queue is empty', () => {
  const local = makeSnapshot('local-stale');
  const remote = makeSnapshot('remote-fresh');

  const result = reconcileWorkspaceState({
    local,
    remote,
    pendingQueue: [],
    localVersion: 2,
    remoteVersion: 4,
  });

  assert.equal(result.source, 'remote');
  assert.equal(result.shouldPush, false);
  assert.deepEqual(result.merged.products, remote.products);
  assert.deepEqual(result.merged.payroll, remote.payroll);
});

test('reconcileWorkspaceState pushes initial local seed when remote has no snapshot yet', () => {
  const local = makeSnapshot('initial');
  const result = reconcileWorkspaceState({
    local,
    remote: null,
    pendingQueue: [],
    localVersion: 0,
    remoteVersion: 0,
  });

  assert.equal(result.source, 'local');
  assert.equal(result.shouldPush, true);
});

test('deriveSyncStatusKind reflects online, offline, database configuration, and syncing states', () => {
  assert.equal(
    deriveSyncStatusKind({ isOnline: true, pendingCount: 2, databaseConfigured: true, isSyncing: true }),
    'syncing'
  );
  assert.equal(
    deriveSyncStatusKind({ isOnline: false, pendingCount: 3, databaseConfigured: true, isSyncing: false }),
    'pending_offline'
  );
  assert.equal(
    deriveSyncStatusKind({ isOnline: true, pendingCount: 2, databaseConfigured: false, isSyncing: false }),
    'local_only'
  );
  assert.equal(
    deriveSyncStatusKind({ isOnline: true, pendingCount: 2, databaseConfigured: true, isSyncing: false }),
    'pending_online'
  );
  assert.equal(
    deriveSyncStatusKind({ isOnline: true, pendingCount: 0, databaseConfigured: true, isSyncing: false }),
    'synced'
  );
});

test('safeReadJson and safeWriteJson handle storage gracefully even on failures', () => {
  const mem = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  assert.equal(safeWriteJson(mockStorage, 'meta', DEFAULT_SYNC_META), true);
  assert.deepEqual(safeReadJson(mockStorage, 'meta', DEFAULT_SYNC_META), DEFAULT_SYNC_META);
  assert.deepEqual(safeReadJson(null, 'missing', { fallback: true }), { fallback: true });
});
