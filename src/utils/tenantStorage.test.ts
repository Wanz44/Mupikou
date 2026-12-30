import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUSINESS_STORAGE_SUFFIXES,
  THEME_SETTINGS_KEY,
  buildEmptyBusinessState,
  clearTenantStorage,
  hasBusinessSnapshotData,
  isSyncAllowedForScope,
  loadTenantBusinessState,
  makeTenantScopeKey,
  makeTenantStorageKey,
  saveTenantBusinessState,
  type TenantScope,
} from './tenantStorage';
import { INITIAL_ERP_ROLES } from './rbac';

function createMockLocalStorage() {
  const map = new Map<string, string>();
  return {
    map,
    get length() {
      return map.size;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    getItem(k: string) {
      return map.get(k) ?? null;
    },
    setItem(k: string, v: string) {
      map.set(k, v);
    },
    removeItem(k: string) {
      map.delete(k);
    },
  };
}

test('two companies on the same browser localStorage share NOTHING and ignore legacy mupikou_*/aurora_* keys', () => {
  const storage = createMockLocalStorage();

  // Pre-populate legacy mupikou_* and aurora_* keys in the same browser
  storage.setItem('mupikou_products', JSON.stringify([{ id: 'LEGACY-1', name: 'Old Mupikou' }]));
  storage.setItem('aurora_products', JSON.stringify([{ id: 'LEGACY-2', name: 'Old Aurora' }]));
  storage.setItem('mupikou_orders', JSON.stringify([{ id: 'ORD-LEGACY' }]));
  storage.setItem('mupikou_pending_sync_queue', JSON.stringify([{ id: 'OP-LEGACY' }]));
  storage.setItem('mupikou_sync_meta', JSON.stringify({ workspaceId: 'ws_legacy', version: 99 }));
  storage.setItem('mupikou_erp_employees', JSON.stringify([{ id: 'EMP-LEGACY' }]));
  storage.setItem(THEME_SETTINGS_KEY, JSON.stringify({ themeMode: 'dark' }));

  const scopeA: TenantScope = { companyId: 'comp_alpha', userId: 'usr_alice' };
  const scopeB: TenantScope = { companyId: 'comp_beta', userId: 'usr_bob' };
  const scopeA2: TenantScope = { companyId: 'comp_alpha', userId: 'usr_charlie' };

  // Brand-new Company A starts completely empty (ignores legacy mupikou_*/aurora_* and no INITIAL_* business data)
  const initialA = loadTenantBusinessState(storage, scopeA, 'ws_alpha');
  assert.deepEqual(initialA.products, []);
  assert.deepEqual(initialA.stockMovements, []);
  assert.deepEqual(initialA.purchaseOrders, []);
  assert.deepEqual(initialA.orders, []);
  assert.deepEqual(initialA.deals, []);
  assert.deepEqual(initialA.kanbanTasks, []);
  assert.deepEqual(initialA.cart, []);
  assert.deepEqual(initialA.wishlist, []);
  assert.deepEqual(initialA.invoices, []);
  assert.deepEqual(initialA.calendarEvents, []);
  assert.deepEqual(initialA.projects, []);
  assert.deepEqual(initialA.payroll, []);
  assert.deepEqual(initialA.notifications, []);
  assert.deepEqual(initialA.emails, []);
  assert.deepEqual(initialA.employees, []);
  assert.deepEqual(initialA.auditLogs, []);
  assert.deepEqual(initialA.manufacturingOrders, []);
  assert.deepEqual(initialA.accountingEntries, []);
  assert.deepEqual(initialA.pendingQueue, []);
  assert.equal(initialA.activeEmployeeId, '');
  assert.equal(initialA.syncMeta.workspaceId, 'ws_alpha');
  assert.equal(initialA.syncMeta.version, 0);
  // System roles are preserved
  assert.equal(initialA.roles.length, INITIAL_ERP_ROLES.length);
  assert.equal(hasBusinessSnapshotData(initialA), false);

  // Company A / Alice writes business data
  saveTenantBusinessState(storage, scopeA, {
    products: [{ id: 'A-1', name: 'Produit Alpha' }],
    stockMovements: [{ id: 'MV-A1' }],
    purchaseOrders: [{ id: 'PO-A1' }],
    orders: [{ id: 'ORD-A1', customer: 'Client Alpha' }],
    deals: [{ id: 'DL-A1' }],
    kanbanTasks: [{ id: 'KB-A1' }],
    cart: [{ productId: 'A-1', quantity: 2 }],
    wishlist: ['A-1'],
    invoices: [{ id: 'INV-A1' }],
    calendarEvents: [{ id: 'EV-A1' }],
    projects: [{ id: 'PRJ-A1' }],
    payroll: [{ id: 'PAY-A1' }],
    notifications: [{ id: 'N-A1' }],
    emails: [{ id: 'EM-A1' }],
    employees: [{ id: 'EMP-A1' }],
    activeEmployeeId: 'EMP-A1',
    auditLogs: [{ id: 'AUD-A1' }],
    manufacturingOrders: [{ id: 'OF-A1' }],
    accountingEntries: [{ id: 'ACC-A1' }],
    pendingQueue: [{ id: 'OP-A1', entity: 'products', action: 'create', summary: 'Alpha', timestamp: '2026-12-28T00:00:00Z' }],
    syncMeta: { workspaceId: 'ws_alpha', version: 3, lastSyncedAt: '2026-12-28T00:00:00Z', provider: 'neon-postgres', databaseConfigured: true },
  });

  // All written keys for Company A are strictly prefixed by companyId AND userId;
  // migrated ERP schema collections must NEVER be written to localStorage.
  const erpManagedSuffixes = new Set([
    'purchase_orders',
    'orders',
    'deals',
    'invoices',
    'payroll',
    'audit_logs',
    'manufacturing_orders',
    'accounting_entries',
  ]);
  const prefixA = `tenant:${makeTenantScopeKey(scopeA.companyId, scopeA.userId)}:`;
  for (const suffix of BUSINESS_STORAGE_SUFFIXES) {
    const fullKey = makeTenantStorageKey(scopeA, suffix);
    assert.equal(fullKey.startsWith(prefixA), true);
    if (erpManagedSuffixes.has(suffix)) {
      assert.equal(storage.getItem(fullKey), null, `${suffix} must not be stored in localStorage`);
    } else {
      assert.equal(storage.getItem(fullKey) !== null, true);
    }
  }

  // Company B / Bob logs in on the EXACT same browser -> sees NOTHING from Company A or legacy keys
  const loadedB = loadTenantBusinessState(storage, scopeB, 'ws_beta');
  assert.deepEqual(loadedB.products, []);
  assert.deepEqual(loadedB.orders, []);
  assert.deepEqual(loadedB.stockMovements, []);
  assert.deepEqual(loadedB.cart, []);
  assert.deepEqual(loadedB.wishlist, []);
  assert.deepEqual(loadedB.employees, []);
  assert.deepEqual(loadedB.auditLogs, []);
  assert.deepEqual(loadedB.pendingQueue, []);
  assert.equal(loadedB.syncMeta.workspaceId, 'ws_beta');
  assert.equal(loadedB.syncMeta.version, 0);
  assert.equal(loadedB.roles.length, INITIAL_ERP_ROLES.length);

  // Even a second user (Charlie) inside Company A has isolated localStorage keys from Alice
  const loadedA2 = loadTenantBusinessState(storage, scopeA2, 'ws_alpha');
  assert.deepEqual(loadedA2.products, []);
  assert.deepEqual(loadedA2.pendingQueue, []);

  // Company B saves its own data without touching Company A
  saveTenantBusinessState(storage, scopeB, {
    ...buildEmptyBusinessState('ws_beta'),
    products: [{ id: 'B-1', name: 'Produit Beta' }],
    orders: [{ id: 'ORD-B1', customer: 'Client Beta' }],
  });

  // Reloading A and B confirms complete isolation
  assert.deepEqual(loadTenantBusinessState(storage, scopeA, 'ws_alpha').products, [{ id: 'A-1', name: 'Produit Alpha' }]);
  assert.deepEqual(loadTenantBusinessState(storage, scopeB, 'ws_beta').products, [{ id: 'B-1', name: 'Produit Beta' }]);

  // Logging out Alice wipes ALL of Alice's keys, keeps Bob's keys and UI theme untouched
  clearTenantStorage(storage, scopeA);
  for (const suffix of BUSINESS_STORAGE_SUFFIXES) {
    assert.equal(storage.getItem(makeTenantStorageKey(scopeA, suffix)), null);
  }
  assert.deepEqual(loadTenantBusinessState(storage, scopeA, 'ws_alpha').products, []);
  assert.deepEqual(loadTenantBusinessState(storage, scopeB, 'ws_beta').products, [{ id: 'B-1', name: 'Produit Beta' }]);
  assert.equal(storage.getItem(THEME_SETTINGS_KEY), JSON.stringify({ themeMode: 'dark' }));
});

test('isSyncAllowedForScope blocks sync until connected company workspace is loaded and matches active user', () => {
  const scopeA = makeTenantScopeKey('comp_a', 'usr_a');
  const scopeB = makeTenantScopeKey('comp_b', 'usr_b');

  assert.equal(isSyncAllowedForScope({ authScope: null, loadedScope: null, hasToken: false }), false);
  assert.equal(isSyncAllowedForScope({ authScope: scopeA, loadedScope: null, hasToken: true }), false);
  assert.equal(isSyncAllowedForScope({ authScope: scopeA, loadedScope: scopeB, hasToken: true }), false);
  assert.equal(isSyncAllowedForScope({ authScope: scopeA, loadedScope: scopeA, hasToken: false }), false);
  assert.equal(isSyncAllowedForScope({ authScope: scopeA, loadedScope: scopeA, hasToken: true }), true);
});
