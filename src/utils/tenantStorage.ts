import { INITIAL_ERP_ROLES, type ErpRole } from './rbac';
import {
  DEFAULT_SYNC_META,
  SYNC_META_KEY,
  SYNC_QUEUE_KEY,
  type PendingSyncOp,
  type SyncMeta,
} from './offlineSync';

export const THEME_SETTINGS_KEY = 'erp_theme_settings';
export const TENANT_STORAGE_PREFIX = 'tenant';

export interface TenantScope {
  companyId: string;
  userId: string;
}

export const BUSINESS_STORAGE_SUFFIXES = [
  'products',
  'stock_movements',
  'purchase_orders',
  'orders',
  'deals',
  'kanban',
  'cart',
  'wishlist',
  'invoices',
  'events',
  'projects',
  'payroll',
  'notifications',
  'emails',
  'erp_employees',
  'active_employee_id',
  'audit_logs',
  'manufacturing_orders',
  'accounting_entries',
  SYNC_QUEUE_KEY,
  SYNC_META_KEY,
] as const;

export type TenantStorageSuffix = (typeof BUSINESS_STORAGE_SUFFIXES)[number];

export interface TenantBusinessState<
  TProduct = unknown,
  TMovement = unknown,
  TPO = unknown,
  TOrder = unknown,
  TDeal = unknown,
  TKanban = unknown,
  TCart = unknown,
  TInvoice = unknown,
  TEvent = unknown,
  TProject = unknown,
  TPayroll = unknown,
  TNotification = unknown,
  TEmail = unknown,
  TEmployee = unknown,
  TAudit = unknown,
  TManufacturing = unknown,
  TAccounting = unknown,
> {
  products: TProduct[];
  stockMovements: TMovement[];
  purchaseOrders: TPO[];
  orders: TOrder[];
  deals: TDeal[];
  kanbanTasks: TKanban[];
  cart: TCart[];
  wishlist: string[];
  invoices: TInvoice[];
  calendarEvents: TEvent[];
  projects: TProject[];
  payroll: TPayroll[];
  notifications: TNotification[];
  emails: TEmail[];
  roles: ErpRole[];
  employees: TEmployee[];
  activeEmployeeId: string;
  auditLogs: TAudit[];
  manufacturingOrders: TManufacturing[];
  accountingEntries: TAccounting[];
  pendingQueue: PendingSyncOp[];
  syncMeta: SyncMeta;
}

export function makeTenantScopeKey(companyId: string, userId: string): string {
  return `${encodeURIComponent(companyId)}:${encodeURIComponent(userId)}`;
}

export function makeTenantStorageKey(scope: TenantScope, suffix: TenantStorageSuffix): string {
  return `${TENANT_STORAGE_PREFIX}:${makeTenantScopeKey(scope.companyId, scope.userId)}:${suffix}`;
}

export function isSyncAllowedForScope(params: {
  authScope: string | null;
  loadedScope: string | null;
  hasToken: boolean;
}): boolean {
  return Boolean(
    params.hasToken &&
      params.authScope &&
      params.loadedScope &&
      params.authScope === params.loadedScope
  );
}

export function buildEmptyBusinessState(workspaceId = DEFAULT_SYNC_META.workspaceId): TenantBusinessState {
  return {
    products: [],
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
    payroll: [],
    notifications: [],
    emails: [],
    roles: INITIAL_ERP_ROLES.map((r) => ({ ...r, permissionIds: [...r.permissionIds] })),
    employees: [],
    activeEmployeeId: '',
    auditLogs: [],
    manufacturingOrders: [],
    accountingEntries: [],
    pendingQueue: [],
    syncMeta: {
      ...DEFAULT_SYNC_META,
      workspaceId,
    },
  };
}

function readJsonArray<T>(storage: Pick<Storage, 'getItem'> | null | undefined, key: string): T[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function readJsonString(storage: Pick<Storage, 'getItem'> | null | undefined, key: string): string {
  if (!storage) return '';
  try {
    const raw = storage.getItem(key);
    if (!raw) return '';
    const parsed = JSON.parse(raw);
    return typeof parsed === 'string' ? parsed : '';
  } catch {
    return '';
  }
}

function readJsonMeta(
  storage: Pick<Storage, 'getItem'> | null | undefined,
  key: string,
  workspaceId: string
): SyncMeta {
  const base: SyncMeta = { ...DEFAULT_SYNC_META, workspaceId };
  if (!storage) return base;
  try {
    const raw = storage.getItem(key);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<SyncMeta>;
    if (!parsed || typeof parsed !== 'object') return base;
    return {
      ...base,
      ...parsed,
      workspaceId,
      version: typeof parsed.version === 'number' && parsed.version >= 0 ? parsed.version : 0,
    };
  } catch {
    return base;
  }
}

export function loadTenantBusinessState(
  storage: Pick<Storage, 'getItem'> | null | undefined,
  scope: TenantScope,
  workspaceId = DEFAULT_SYNC_META.workspaceId
): TenantBusinessState {
  if (!storage || !scope.companyId || !scope.userId) {
    return buildEmptyBusinessState(workspaceId);
  }
  const key = (suffix: TenantStorageSuffix) => makeTenantStorageKey(scope, suffix);
  return {
    products: readJsonArray(storage, key('products')),
    stockMovements: readJsonArray(storage, key('stock_movements')),
    purchaseOrders: readJsonArray(storage, key('purchase_orders')),
    orders: readJsonArray(storage, key('orders')),
    deals: readJsonArray(storage, key('deals')),
    kanbanTasks: readJsonArray(storage, key('kanban')),
    cart: readJsonArray(storage, key('cart')),
    wishlist: readJsonArray<string>(storage, key('wishlist')),
    invoices: readJsonArray(storage, key('invoices')),
    calendarEvents: readJsonArray(storage, key('events')),
    projects: readJsonArray(storage, key('projects')),
    payroll: readJsonArray(storage, key('payroll')),
    notifications: readJsonArray(storage, key('notifications')),
    emails: readJsonArray(storage, key('emails')),
    // System roles are kept in memory; Neon mupikou_roles is the single source of truth
    roles: INITIAL_ERP_ROLES.map((r) => ({ ...r, permissionIds: [...r.permissionIds] })),
    employees: readJsonArray(storage, key('erp_employees')),
    activeEmployeeId: readJsonString(storage, key('active_employee_id')),
    auditLogs: readJsonArray(storage, key('audit_logs')),
    manufacturingOrders: readJsonArray(storage, key('manufacturing_orders')),
    accountingEntries: readJsonArray(storage, key('accounting_entries')),
    pendingQueue: readJsonArray<PendingSyncOp>(storage, key(SYNC_QUEUE_KEY)),
    syncMeta: readJsonMeta(storage, key(SYNC_META_KEY), workspaceId),
  };
}

export function saveTenantBusinessState(
  storage: Pick<Storage, 'setItem'> | null | undefined,
  scope: TenantScope,
  state: Omit<TenantBusinessState, 'roles'>
): void {
  if (!storage || !scope.companyId || !scope.userId) return;
  const set = (suffix: TenantStorageSuffix, value: unknown) => {
    try {
      storage.setItem(makeTenantStorageKey(scope, suffix), JSON.stringify(value));
    } catch {
      // ignore storage quota errors
    }
  };
  set('products', state.products);
  set('stock_movements', state.stockMovements);
  set('purchase_orders', state.purchaseOrders);
  set('orders', state.orders);
  set('deals', state.deals);
  set('kanban', state.kanbanTasks);
  set('cart', state.cart);
  set('wishlist', state.wishlist);
  set('invoices', state.invoices);
  set('events', state.calendarEvents);
  set('projects', state.projects);
  set('payroll', state.payroll);
  set('notifications', state.notifications);
  set('emails', state.emails);
  set('erp_employees', state.employees);
  set('active_employee_id', state.activeEmployeeId);
  set('audit_logs', state.auditLogs);
  set('manufacturing_orders', state.manufacturingOrders);
  set('accounting_entries', state.accountingEntries);
  set(SYNC_QUEUE_KEY, state.pendingQueue);
  set(SYNC_META_KEY, state.syncMeta);
}

export function clearTenantStorage(
  storage: (Pick<Storage, 'removeItem'> & Partial<Pick<Storage, 'length' | 'key'>>) | null | undefined,
  scope: TenantScope | null
): void {
  if (!storage || !scope || !scope.companyId || !scope.userId) return;
  try {
    for (const suffix of BUSINESS_STORAGE_SUFFIXES) {
      storage.removeItem(makeTenantStorageKey(scope, suffix));
    }
    if (typeof storage.length === 'number' && typeof storage.key === 'function') {
      const prefix = `${TENANT_STORAGE_PREFIX}:${makeTenantScopeKey(scope.companyId, scope.userId)}:`;
      const keysToRemove: string[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (k && k.startsWith(prefix)) keysToRemove.push(k);
      }
      for (const k of keysToRemove) {
        storage.removeItem(k);
      }
    }
  } catch {
    // ignore storage errors
  }
}

export function hasBusinessSnapshotData(snapshot: {
  products?: unknown[];
  stockMovements?: unknown[];
  purchaseOrders?: unknown[];
  orders?: unknown[];
  deals?: unknown[];
  kanbanTasks?: unknown[];
  cart?: unknown[];
  wishlist?: unknown[];
  invoices?: unknown[];
  calendarEvents?: unknown[];
  projects?: unknown[];
  payroll?: unknown[];
  notifications?: unknown[];
  emails?: unknown[];
  employees?: unknown[];
  auditLogs?: unknown[];
  manufacturingOrders?: unknown[];
  accountingEntries?: unknown[];
}): boolean {
  return [
    snapshot.products,
    snapshot.stockMovements,
    snapshot.purchaseOrders,
    snapshot.orders,
    snapshot.deals,
    snapshot.kanbanTasks,
    snapshot.cart,
    snapshot.wishlist,
    snapshot.invoices,
    snapshot.calendarEvents,
    snapshot.projects,
    snapshot.payroll,
    snapshot.notifications,
    snapshot.emails,
    snapshot.employees,
    snapshot.auditLogs,
    snapshot.manufacturingOrders,
    snapshot.accountingEntries,
  ].some((arr) => Array.isArray(arr) && arr.length > 0);
}
