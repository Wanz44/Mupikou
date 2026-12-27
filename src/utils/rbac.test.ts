import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ERP_PERMISSIONS,
  INITIAL_ERP_ROLES,
  INITIAL_MANUFACTURING_ORDERS,
  INITIAL_ACCOUNTING_ENTRIES,
  canReadModule,
  computeAccountingSummary,
  computeManufacturingMetrics,
  getRequiredModuleForPath,
  hasPermission,
} from './rbac.ts';

test('3-tier RBAC core contains 32 core permissions plus ERP manufacturing, accounting, and HR permissions', () => {
  const corePerms = ERP_PERMISSIONS.filter((p) => p.tier === 'core');
  const erpPerms = ERP_PERMISSIONS.filter((p) => p.tier === 'erp');
  assert.equal(corePerms.length, 32);
  assert.equal(erpPerms.length, 13);
  assert.equal(ERP_PERMISSIONS.length, 45);
});

test('Access matrix enforces strict isolation across Administrateur, Responsable Production, Magasinier, Commercial, Comptable, and RH', () => {
  const byId = new Map(INITIAL_ERP_ROLES.map((r) => [r.id, r]));

  const admin = byId.get('role_admin')!;
  const prod = byId.get('role_production')!;
  const warehouse = byId.get('role_warehouse')!;
  const sales = byId.get('role_sales')!;
  const accounting = byId.get('role_accounting')!;
  const hr = byId.get('role_hr')!;

  // Administrateur has full access everywhere
  assert.equal(hasPermission(admin, 'read_logs', 'admin'), true);
  assert.equal(hasPermission(admin, 'approve', 'production'), true);
  assert.equal(hasPermission(admin, 'update', 'accounting'), true);
  assert.equal(hasPermission(admin, 'delete', 'hr'), true);

  // Responsable Production can manage production & stock, read sales, but NOT accounting/HR/admin
  assert.equal(hasPermission(prod, 'approve', 'production'), true);
  assert.equal(hasPermission(prod, 'adjust_stock', 'products'), true);
  assert.equal(canReadModule(prod, 'sales'), true);
  assert.equal(canReadModule(prod, 'accounting'), false);
  assert.equal(canReadModule(prod, 'hr'), false);
  assert.equal(canReadModule(prod, 'admin'), false);

  // Magasinier can manage stock & POs, read production needs, cannot access sales/accounting/HR/admin
  assert.equal(hasPermission(warehouse, 'adjust_stock', 'products'), true);
  assert.equal(canReadModule(warehouse, 'production'), true);
  assert.equal(hasPermission(warehouse, 'create', 'production'), false);
  assert.equal(canReadModule(warehouse, 'sales'), false);
  assert.equal(canReadModule(warehouse, 'accounting'), false);

  // Commercial has full sales/CRM/support/marketplace, read-only stock & accounting, no production/admin/HR
  assert.equal(hasPermission(sales, 'create', 'sales'), true);
  assert.equal(hasPermission(sales, 'read', 'products'), true);
  assert.equal(hasPermission(sales, 'adjust_stock', 'products'), false);
  assert.equal(hasPermission(sales, 'update', 'products'), false);
  assert.equal(canReadModule(sales, 'production'), false);
  assert.equal(canReadModule(sales, 'admin'), false);

  // Comptable has full accounting, read-only sales/HR/products, no production/admin
  assert.equal(hasPermission(accounting, 'update', 'accounting'), true);
  assert.equal(canReadModule(accounting, 'hr'), true);
  assert.equal(hasPermission(accounting, 'update', 'hr'), false);
  assert.equal(canReadModule(accounting, 'production'), false);
  assert.equal(canReadModule(accounting, 'admin'), false);

  // RH has HR only + dashboard + analytics read
  assert.equal(hasPermission(hr, 'update', 'hr'), true);
  assert.equal(canReadModule(hr, 'sales'), false);
  assert.equal(canReadModule(hr, 'accounting'), false);
  assert.equal(canReadModule(hr, 'admin'), false);
});

test('Route-to-module mapping classifies ERP, Store, Production, Accounting, and Admin paths', () => {
  assert.equal(getRequiredModuleForPath('/dashboard/ecommerce'), 'dashboard');
  assert.equal(getRequiredModuleForPath('/dashboard/stock'), 'dashboard');
  assert.equal(getRequiredModuleForPath('/stock/articles'), 'products');
  assert.equal(getRequiredModuleForPath('/stock/entrees'), 'products');
  assert.equal(getRequiredModuleForPath('/stock/sorties'), 'products');
  assert.equal(getRequiredModuleForPath('/stock/inventaire'), 'products');
  assert.equal(getRequiredModuleForPath('/stock/entrepots'), 'products');
  assert.equal(getRequiredModuleForPath('/stock/import-excel'), 'products');
  assert.equal(getRequiredModuleForPath('/achats/fournisseurs'), 'vendors');
  assert.equal(getRequiredModuleForPath('/achats/bons-de-commande'), 'vendors');
  assert.equal(getRequiredModuleForPath('/ventes/commandes'), 'sales');
  assert.equal(getRequiredModuleForPath('/ventes/factures'), 'sales');
  assert.equal(getRequiredModuleForPath('/ventes/clients'), 'clients');
  assert.equal(getRequiredModuleForPath('/apps/ecommerce/admin/product-list'), 'products');
  assert.equal(getRequiredModuleForPath('/apps/ecommerce/admin/purchase-orders'), 'vendors');
  assert.equal(getRequiredModuleForPath('/apps/ecommerce/admin/order-list'), 'sales');
  assert.equal(getRequiredModuleForPath('/apps/production'), 'production');
  assert.equal(getRequiredModuleForPath('/apps/accounting'), 'accounting');
  assert.equal(getRequiredModuleForPath('/apps/admin/rbac'), 'admin');
  assert.equal(getRequiredModuleForPath('/apps/hrm/payroll'), 'hr');
  assert.equal(getRequiredModuleForPath('/apps/crm/deals'), 'clients');
});

test('Manufacturing and accounting summary helpers compute deterministic KPIs', () => {
  const mfg = computeManufacturingMetrics(INITIAL_MANUFACTURING_ORDERS);
  assert.equal(mfg.totalOrders, 4);
  assert.equal(mfg.totalPlanned, 57);
  assert.equal(mfg.totalCompleted, 38);
  assert.equal(mfg.efficiencyPct, 67);
  assert.ok(mfg.estimatedBomCost > 0);

  const acc = computeAccountingSummary(INITIAL_ACCOUNTING_ENTRIES);
  assert.equal(acc.totalIncome, 20416);
  assert.equal(acc.totalExpenses, 7230);
  assert.equal(acc.netCashflow, 13186);
  assert.equal(acc.reconciledCount, 3);
  assert.equal(acc.unreconciledCount, 2);
});
