import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  INITIAL_PRODUCTS,
  INITIAL_ORDERS,
  INITIAL_DEALS,
  INITIAL_KANBAN_TASKS,
  INITIAL_PAYROLL,
  INITIAL_EMAILS,
  INITIAL_NOTIFICATIONS,
  INITIAL_STOCK_MOVEMENTS,
  INITIAL_PURCHASE_ORDERS,
  type KanbanTask,
  type OrderRecord,
} from '../data/seedData';
import {
  applyStockMovement,
  deriveStockStatus,
  getProductThreshold,
  parseCsvStockUpdates,
  transferWarehouseStock,
  type ProductItem,
  type CartItem,
  type DealItem,
  type PayrollRecord,
  type StockMovement,
  type StockMovementType,
  type PurchaseOrder,
  type PurchaseOrderItem,
  type WarehouseName,
} from '../utils/platformLogic';
import {
  DEFAULT_SYNC_META,
  SYNC_META_KEY,
  SYNC_QUEUE_KEY,
  deriveSyncStatusKind,
  enqueueSyncOperation,
  mergeConflictingSnapshots,
  reconcileWorkspaceState,
  removeAckedOperations,
  safeReadJson,
  safeWriteJson,
  type PendingSyncOp,
  type SyncEntity,
  type SyncMeta,
  type SyncStatusKind,
  type WorkspaceSnapshot,
} from '../utils/offlineSync';
import { tx } from '../utils/i18n';

export type NavMenuType = 'combo' | 'sidenav' | 'topnav';
export type SidenavShape = 'default' | 'slim' | 'stacked';
export type ThemeMode = 'light' | 'dark';
export type ThemePreset =
  | 'default-light'
  | 'luxury'
  | 'retro'
  | 'arctic'
  | 'nature'
  | 'ember'
  | 'dracula'
  | 'midnight';

export interface ThemeSettings {
  navigationMenuType: NavMenuType;
  sidenavType: SidenavShape;
  topnavType: 'default' | 'slim' | 'stacked';
  themeMode: ThemeMode;
  themePreset: ThemePreset;
  rtl: boolean;
  language: 'EN' | 'FR' | 'ES' | 'DE';
}

export interface InvoiceRecord {
  id: string;
  client: string;
  email: string;
  issueDate: string;
  dueDate: string;
  status: 'Paid' | 'Pending' | 'Overdue' | 'Draft';
  items: { id: string; description: string; quantity: number; unitPrice: number }[];
  taxRate: number;
  discount: number;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string;
  category: 'Meeting' | 'Release' | 'Deadline' | 'Personal';
}

export interface ProjectRecord {
  id: string;
  name: string;
  client: string;
  lead: string;
  progress: number;
  status: 'Running' | 'Completed' | 'Due Soon';
  deadline: string;
  budget: number;
  tasksTotal: number;
  tasksDone: number;
}

interface StockAdjustOptions {
  type?: StockMovementType;
  warehouse?: WarehouseName;
  reason?: string;
  actor?: string;
  incrementSold?: number;
}

export interface AuthUserInfo {
  id: string;
  email: string;
  name: string;
  companyId: string;
  companyName: string;
  workspaceId: string;
  role: 'owner' | 'member';
}

interface AuthActionResult {
  ok: boolean;
  error?: string;
}

interface AuroraContextValue {
  currentPath: string;
  navigate: (path: string) => void;
  settings: ThemeSettings;
  updateSettings: (patch: Partial<ThemeSettings>) => void;
  resetSettings: () => void;
  customizerOpen: boolean;
  setCustomizerOpen: (v: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (v: boolean) => void;
  authUser: AuthUserInfo | null;
  isAuthenticated: boolean;
  registerCompany: (input: {
    name: string;
    companyName: string;
    email: string;
    password: string;
  }) => Promise<AuthActionResult>;
  loginCompany: (input: { email: string; password: string }) => Promise<AuthActionResult>;
  changePassword: (newPassword: string) => Promise<AuthActionResult>;
  logoutCompany: () => void;
  products: ProductItem[];
  addProduct: (p: Omit<ProductItem, 'id'>) => void;
  stockMovements: StockMovement[];
  purchaseOrders: PurchaseOrder[];
  adjustProductStock: (productId: string, delta: number, options?: StockAdjustOptions) => void;
  updateProductThreshold: (productId: string, threshold: number) => void;
  transferStock: (
    productId: string,
    fromWarehouse: WarehouseName,
    toWarehouse: WarehouseName,
    quantity: number,
    reason?: string
  ) => number;
  createPurchaseOrder: (po: {
    supplier: string;
    expectedDate: string;
    warehouse: WarehouseName;
    items: PurchaseOrderItem[];
  }) => PurchaseOrder;
  receivePurchaseOrder: (poId: string) => void;
  importInventoryCsv: (csvText: string, warehouse?: WarehouseName) => { updatedCount: number; notFoundSkus: string[] };
  restoreOrderStock: (orderId: string, reason?: string) => void;
  orders: OrderRecord[];
  updateOrderStatus: (id: string, status: OrderRecord['status']) => void;
  addOrder: (order: OrderRecord) => void;
  deals: DealItem[];
  moveDealStage: (id: string, stage: DealItem['stage']) => void;
  addDeal: (deal: Omit<DealItem, 'id'>) => void;
  kanbanTasks: KanbanTask[];
  moveKanbanTask: (id: string, column: KanbanTask['column']) => void;
  addKanbanTask: (task: Omit<KanbanTask, 'id'>) => void;
  cart: CartItem[];
  addToCart: (item: CartItem) => void;
  updateCartQty: (productId: string, qty: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  wishlist: string[];
  toggleWishlist: (productId: string) => void;
  notifications: typeof INITIAL_NOTIFICATIONS;
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  emails: typeof INITIAL_EMAILS;
  toggleStarEmail: (id: string) => void;
  markEmailRead: (id: string) => void;
  sendEmail: (to: string, subject: string, body: string) => void;
  payroll: PayrollRecord[];
  updatePayrollStatus: (id: string, status: PayrollRecord['status']) => void;
  invoices: InvoiceRecord[];
  addInvoice: (inv: InvoiceRecord) => void;
  calendarEvents: CalendarEventItem[];
  addCalendarEvent: (ev: Omit<CalendarEventItem, 'id'>) => void;
  projects: ProjectRecord[];
  addProject: (proj: Omit<ProjectRecord, 'id'>) => void;
  timerRunning: boolean;
  setTimerRunning: (v: boolean) => void;
  timerSeconds: number;
  resetTimer: () => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
  tr: (en: string, fr: string, es?: string, de?: string) => string;
  syncState: {
    isOnline: boolean;
    isSyncing: boolean;
    pendingCount: number;
    databaseConfigured: boolean;
    lastSyncedAt: string | null;
    version: number;
    statusKind: SyncStatusKind;
  };
  syncNow: (manual?: boolean) => Promise<void>;
}

const DEFAULT_SETTINGS: ThemeSettings = {
  navigationMenuType: 'combo',
  sidenavType: 'default',
  topnavType: 'default',
  themeMode: 'light',
  themePreset: 'default-light',
  rtl: false,
  language: 'EN',
};

const INITIAL_INVOICES: InvoiceRecord[] = [
  {
    id: 'INV-2026-089',
    client: 'Northstar Labs Inc.',
    email: 'billing@northstar.io',
    issueDate: 'Dec 02, 2026',
    dueDate: 'Dec 22, 2026',
    status: 'Paid',
    items: [
      { id: '1', description: 'Shanty Cotton Seat — Studio Edition', quantity: 12, unitPrice: 981 },
      { id: '2', description: 'White-Glove Commercial Installation', quantity: 1, unitPrice: 650 },
    ],
    taxRate: 8,
    discount: 400,
  },
  {
    id: 'INV-2026-090',
    client: 'Koto Hospitality Group',
    email: 'ap@koto-studio.jp',
    issueDate: 'Dec 08, 2026',
    dueDate: 'Dec 28, 2026',
    status: 'Pending',
    items: [
      { id: '1', description: 'Nordic Velvet Loveseat (Emerald)', quantity: 8, unitPrice: 745 },
      { id: '2', description: 'Rustic Rubber Chair (Ochre)', quantity: 14, unitPrice: 609 },
    ],
    taxRate: 10,
    discount: 0,
  },
  {
    id: 'INV-2026-091',
    client: 'Atelier Laurent SARL',
    email: 'sophia@atelier-laurent.fr',
    issueDate: 'Nov 19, 2026',
    dueDate: 'Dec 05, 2026',
    status: 'Overdue',
    items: [
      { id: '1', description: 'Practical Soft Couch', quantity: 6, unitPrice: 199 },
    ],
    taxRate: 10,
    discount: 50,
  },
];

const INITIAL_EVENTS: CalendarEventItem[] = [
  { id: 'EV-1', title: 'Q4 Ecommerce Inventory Sync', date: '2026-12-13', time: '10:00 AM', category: 'Meeting' },
  { id: 'EV-2', title: 'Mupikou v2.5 Release Readiness', date: '2026-12-15', time: '02:30 PM', category: 'Release' },
  { id: 'EV-3', title: 'Enterprise Deal Review: Koto', date: '2026-12-18', time: '11:00 AM', category: 'Deadline' },
  { id: 'EV-4', title: 'Design System Critique', date: '2026-12-21', time: '04:00 PM', category: 'Meeting' },
];

const INITIAL_PROJECTS: ProjectRecord[] = [
  { id: 'PRJ-1', name: 'Mupikou Storefront Redesign', client: 'Wanzcorporation Commerce', lead: 'Elena Brooks', progress: 78, status: 'Running', deadline: 'Dec 24, 2026', budget: 48000, tasksTotal: 32, tasksDone: 25 },
  { id: 'PRJ-2', name: 'EU Multi-Warehouse Fulfillment', client: 'Logistics Core', lead: 'Marcus Shaw', progress: 92, status: 'Due Soon', deadline: 'Dec 17, 2026', budget: 72000, tasksTotal: 25, tasksDone: 23 },
  { id: 'PRJ-3', name: 'CRM Automated Lead Scoring', client: 'Revenue Ops', lead: 'Nadia Patel', progress: 100, status: 'Completed', deadline: 'Dec 05, 2026', budget: 35000, tasksTotal: 18, tasksDone: 18 },
  { id: 'PRJ-4', name: 'HRM Self-Service Payroll Portal', client: 'People Ops', lead: 'Samira Khan', progress: 64, status: 'Running', deadline: 'Jan 12, 2027', budget: 54000, tasksTotal: 28, tasksDone: 18 },
];

const AuroraContext = createContext<AuroraContextValue | null>(null);

function parseInitialPath(): string {
  const path = window.location.pathname;
  if (!path || path === '/') return '/dashboard/ecommerce';
  return path;
}

const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

function parseInitialSettings(): ThemeSettings {
  try {
    const saved =
      localStorage.getItem('mupikou_theme_settings') ||
      localStorage.getItem('aurora_theme_settings');
    const base = saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : { ...DEFAULT_SETTINGS };
    const params = new URLSearchParams(window.location.search);
    const navType = params.get('navigationMenuType') as NavMenuType | null;
    const sidenav = params.get('sidenavType') as SidenavShape | null;
    const mode = params.get('themeMode') as ThemeMode | null;
    const preset = params.get('themePreset') as ThemePreset | null;
    if (navType && ['combo', 'sidenav', 'topnav'].includes(navType)) base.navigationMenuType = navType;
    if (sidenav && ['default', 'slim', 'stacked'].includes(sidenav)) base.sidenavType = sidenav;
    if (mode && ['light', 'dark'].includes(mode)) base.themeMode = mode;
    if (preset) base.themePreset = preset;
    return base;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadStoredWithFallback<T>(key: string, legacyKey: string | null, fallback: T): T {
  try {
    const raw = localStorage.getItem(key) ?? (legacyKey ? localStorage.getItem(legacyKey) : null);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function formatDynamicDate(d = new Date()): string {
  const mon = SHORT_MONTHS[d.getMonth()] || 'Jan';
  const day = String(d.getDate()).padStart(2, '0');
  return `${mon} ${day}, ${d.getFullYear()}`;
}

function formatNowTimestamp(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${formatDynamicDate(d)} · ${hh}:${mm}`;
}

export function AuroraProvider({ children }: { children: React.ReactNode }) {
  const [currentPath, setCurrentPath] = useState<string>(parseInitialPath);
  const [settings, setSettings] = useState<ThemeSettings>(parseInitialSettings);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [authUser, setAuthUser] = useState<AuthUserInfo | null>(null);
  const authTokenRef = React.useRef<string | null>(null);

  const [products, setProducts] = useState<ProductItem[]>(() =>
    loadStoredWithFallback('mupikou_products', 'aurora_products', INITIAL_PRODUCTS)
  );
  const [stockMovements, setStockMovements] = useState<StockMovement[]>(() =>
    loadStoredWithFallback('mupikou_stock_movements', 'aurora_stock_movements', INITIAL_STOCK_MOVEMENTS)
  );
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>(() =>
    loadStoredWithFallback('mupikou_purchase_orders', 'aurora_purchase_orders', INITIAL_PURCHASE_ORDERS)
  );
  const [orders, setOrders] = useState<OrderRecord[]>(() =>
    loadStoredWithFallback('mupikou_orders', 'aurora_orders', INITIAL_ORDERS)
  );
  const [deals, setDeals] = useState<DealItem[]>(() =>
    loadStoredWithFallback('mupikou_deals', 'aurora_deals', INITIAL_DEALS)
  );
  const [kanbanTasks, setKanbanTasks] = useState<KanbanTask[]>(() =>
    loadStoredWithFallback('mupikou_kanban', 'aurora_kanban', INITIAL_KANBAN_TASKS)
  );
  const [cart, setCart] = useState<CartItem[]>(() =>
    loadStoredWithFallback('mupikou_cart', 'aurora_cart', [
      { productId: '1', name: 'Shanty Cotton Seat', price: 981, quantity: 1, image: INITIAL_PRODUCTS[0].image, variant: 'Charcoal / Steel' },
      { productId: '3', name: 'Rustic Rubber Chair', price: 609, quantity: 1, image: INITIAL_PRODUCTS[2].image, variant: 'Mustard Ochre' },
    ])
  );
  const [wishlist, setWishlist] = useState<string[]>(() =>
    loadStoredWithFallback('mupikou_wishlist', 'aurora_wishlist', ['1', '2', '10'])
  );
  const [notifications, setNotifications] = useState(() =>
    loadStoredWithFallback('mupikou_notifications', null, INITIAL_NOTIFICATIONS)
  );
  const [emails, setEmails] = useState(() =>
    loadStoredWithFallback('mupikou_emails', null, INITIAL_EMAILS)
  );
  const [payroll, setPayroll] = useState<PayrollRecord[]>(() =>
    loadStoredWithFallback('mupikou_payroll', null, INITIAL_PAYROLL)
  );
  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() =>
    loadStoredWithFallback('mupikou_invoices', 'aurora_invoices', INITIAL_INVOICES)
  );
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>(() =>
    loadStoredWithFallback('mupikou_events', 'aurora_events', INITIAL_EVENTS)
  );
  const [projects, setProjects] = useState<ProjectRecord[]>(() =>
    loadStoredWithFallback('mupikou_projects', 'aurora_projects', INITIAL_PROJECTS)
  );

  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(4932);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [pendingQueue, setPendingQueue] = useState<PendingSyncOp[]>(() =>
    typeof window !== 'undefined' ? safeReadJson<PendingSyncOp[]>(window.localStorage, SYNC_QUEUE_KEY, []) : []
  );
  const [syncMeta, setSyncMeta] = useState<SyncMeta>(() =>
    typeof window !== 'undefined'
      ? safeReadJson<SyncMeta>(window.localStorage, SYNC_META_KEY, DEFAULT_SYNC_META)
      : DEFAULT_SYNC_META
  );

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const tr = useCallback(
    (en: string, fr: string, es?: string, de?: string) => tx(settings.language, en, fr, es, de),
    [settings.language]
  );

  const queueSyncOp = useCallback((entity: SyncEntity, action: string, summary: string) => {
    setPendingQueue((prev) => enqueueSyncOperation(prev, { entity, action, summary }));
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 2800);
    return () => clearTimeout(t);
  }, [toastMessage]);

  useEffect(() => {
    if (!timerRunning) return;
    const interval = setInterval(() => setTimerSeconds((s) => s + 1), 1000);
    return () => clearInterval(interval);
  }, [timerRunning]);

  useEffect(() => {
    const onPop = () => setCurrentPath(parseInitialPath());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (settings.themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    root.setAttribute('data-preset', settings.themePreset);
    root.setAttribute('dir', settings.rtl ? 'rtl' : 'ltr');
    try {
      localStorage.setItem('mupikou_theme_settings', JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem('mupikou_products', JSON.stringify(products));
      localStorage.setItem('mupikou_stock_movements', JSON.stringify(stockMovements));
      localStorage.setItem('mupikou_purchase_orders', JSON.stringify(purchaseOrders));
      localStorage.setItem('mupikou_orders', JSON.stringify(orders));
      localStorage.setItem('mupikou_deals', JSON.stringify(deals));
      localStorage.setItem('mupikou_kanban', JSON.stringify(kanbanTasks));
      localStorage.setItem('mupikou_cart', JSON.stringify(cart));
      localStorage.setItem('mupikou_wishlist', JSON.stringify(wishlist));
      localStorage.setItem('mupikou_invoices', JSON.stringify(invoices));
      localStorage.setItem('mupikou_events', JSON.stringify(calendarEvents));
      localStorage.setItem('mupikou_projects', JSON.stringify(projects));
      localStorage.setItem('mupikou_payroll', JSON.stringify(payroll));
      localStorage.setItem('mupikou_notifications', JSON.stringify(notifications));
      localStorage.setItem('mupikou_emails', JSON.stringify(emails));
    } catch {
      // ignore storage quota errors
    }
  }, [
    products,
    stockMovements,
    purchaseOrders,
    orders,
    deals,
    kanbanTasks,
    cart,
    wishlist,
    invoices,
    calendarEvents,
    projects,
    payroll,
    notifications,
    emails,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    safeWriteJson(window.localStorage, SYNC_QUEUE_KEY, pendingQueue);
  }, [pendingQueue]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    safeWriteJson(window.localStorage, SYNC_META_KEY, syncMeta);
  }, [syncMeta]);

  const buildSnapshot = useCallback(
    (): WorkspaceSnapshot => ({
      products,
      stockMovements,
      purchaseOrders,
      orders,
      deals,
      kanbanTasks,
      cart,
      wishlist,
      invoices,
      calendarEvents,
      projects,
      payroll,
      notifications,
      emails,
    }),
    [
      products,
      stockMovements,
      purchaseOrders,
      orders,
      deals,
      kanbanTasks,
      cart,
      wishlist,
      invoices,
      calendarEvents,
      projects,
      payroll,
      notifications,
      emails,
    ]
  );

  const applyRemoteSnapshot = useCallback((remote: WorkspaceSnapshot) => {
    if (Array.isArray(remote.products)) setProducts(remote.products as ProductItem[]);
    if (Array.isArray(remote.stockMovements)) setStockMovements(remote.stockMovements as StockMovement[]);
    if (Array.isArray(remote.purchaseOrders)) setPurchaseOrders(remote.purchaseOrders as PurchaseOrder[]);
    if (Array.isArray(remote.orders)) setOrders(remote.orders as OrderRecord[]);
    if (Array.isArray(remote.deals)) setDeals(remote.deals as DealItem[]);
    if (Array.isArray(remote.kanbanTasks)) setKanbanTasks(remote.kanbanTasks as KanbanTask[]);
    if (Array.isArray(remote.cart)) setCart(remote.cart as CartItem[]);
    if (Array.isArray(remote.wishlist)) setWishlist(remote.wishlist as string[]);
    if (Array.isArray(remote.invoices)) setInvoices(remote.invoices as InvoiceRecord[]);
    if (Array.isArray(remote.calendarEvents)) setCalendarEvents(remote.calendarEvents as CalendarEventItem[]);
    if (Array.isArray(remote.projects)) setProjects(remote.projects as ProjectRecord[]);
    if (Array.isArray(remote.payroll)) setPayroll(remote.payroll as PayrollRecord[]);
    if (Array.isArray(remote.notifications)) setNotifications(remote.notifications as typeof INITIAL_NOTIFICATIONS);
    if (Array.isArray(remote.emails)) setEmails(remote.emails as typeof INITIAL_EMAILS);
  }, []);

  const syncInFlightRef = React.useRef(false);
  const initialHealthDoneRef = React.useRef(false);
  const pendingQueueRef = React.useRef<PendingSyncOp[]>(pendingQueue);
  pendingQueueRef.current = pendingQueue;

  const refreshHealthStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/health');
      if (!res.ok) return;
      const health = (await res.json()) as {
        databaseConfigured?: boolean;
        provider?: 'neon-postgres' | 'local-storage';
      };
      setSyncMeta((prev) => ({
        ...prev,
        databaseConfigured: Boolean(health.databaseConfigured),
        provider: health.databaseConfigured ? 'neon-postgres' : 'local-storage',
      }));
    } catch {
      // Offline or unreachable
    }
  }, []);

  const performSync = useCallback(
    async (options?: { manual?: boolean; tokenOverride?: string; workspaceIdOverride?: string }) => {
      const manual = Boolean(options?.manual);
      if (syncInFlightRef.current) return;
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setIsOnline(false);
        if (manual) {
          showToast(
            tr(
              'Offline: changes saved in localStorage and queued for sync.',
              'Hors ligne : modifications enregistrées en local et mises en file d’attente.',
              'Sin conexión: cambios guardados localmente en cola.',
              'Offline: Änderungen lokal gespeichert und zur Synchronisierung vorgemerkt.'
            )
          );
        }
        return;
      }

      const activeToken = options?.tokenOverride || authTokenRef.current;
      const activeWorkspaceId = options?.workspaceIdOverride || syncMeta.workspaceId;

      if (!activeToken) {
        await refreshHealthStatus();
        if (manual) {
          showToast(
            tr(
              'Changes saved locally. Sign in to your company workspace to sync with the cloud.',
              'Modifications enregistrées localement. Connectez-vous à votre espace entreprise pour synchroniser.',
              'Cambios guardados localmente. Inicia sesión para sincronizar.',
              'Lokal gespeichert. Zum Synchronisieren im Unternehmensbereich anmelden.'
            )
          );
        }
        return;
      }

      syncInFlightRef.current = true;
      setIsSyncing(true);
      try {
        const authHeaders: Record<string, string> = {
          Authorization: `Bearer ${activeToken}`,
        };
        const pullRes = await fetch(`/api/sync?workspaceId=${encodeURIComponent(activeWorkspaceId)}`, {
          headers: authHeaders,
        });
        if (pullRes.status === 401) {
          authTokenRef.current = null;
          setAuthUser(null);
          if (manual) {
            showToast(
              tr(
                'Session expired. Please sign in again.',
                'Session expirée. Veuillez vous reconnecter.',
                'Sesión expirada. Inicia sesión de nuevo.',
                'Sitzung abgelaufen. Bitte erneut anmelden.'
              )
            );
          }
          return;
        }
        if (!pullRes.ok) throw new Error(`Sync fetch status ${pullRes.status}`);

        const pullData = (await pullRes.json()) as {
          ok: boolean;
          configured: boolean;
          mode: 'neon' | 'local-only';
          snapshot: Partial<WorkspaceSnapshot> | null;
          version: number;
          updatedAt: string | null;
        };

        const localSnapshot = buildSnapshot();
        const currentQueue = pendingQueueRef.current;
        const reconciled = reconcileWorkspaceState({
          local: localSnapshot,
          remote: pullData.snapshot,
          pendingQueue: currentQueue,
          localVersion: syncMeta.version,
          remoteVersion: pullData.version || 0,
        });

        if (reconciled.source === 'remote') {
          applyRemoteSnapshot(reconciled.merged);
          setSyncMeta((prev) => ({
            ...prev,
            workspaceId: activeWorkspaceId,
            version: pullData.version || prev.version,
            lastSyncedAt: pullData.updatedAt || new Date().toISOString(),
            databaseConfigured: Boolean(pullData.configured),
            provider: pullData.configured ? 'neon-postgres' : 'local-storage',
          }));
          if (manual) {
            showToast(
              tr(
                'Workspace synchronized from cloud.',
                'Espace synchronisé depuis le cloud.',
                'Espacio sincronizado desde la nube.',
                'Arbeitsbereich aus der Cloud synchronisiert.'
              )
            );
          }
          return;
        }

        if (reconciled.shouldPush || manual) {
          const batchOps = [...currentQueue];
          const ackedIds = new Set(batchOps.map((op) => op.id));
          let baseVersion = Math.max(syncMeta.version, pullData.version || 0);
          let payloadSnapshot = reconciled.merged;

          let pushRes = await fetch('/api/sync', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...authHeaders,
            },
            body: JSON.stringify({
              workspaceId: activeWorkspaceId,
              baseVersion,
              snapshot: payloadSnapshot,
              pendingOperations: batchOps,
            }),
          });

          if (pushRes.status === 409) {
            const conflictData = (await pushRes.json()) as {
              serverVersion?: number;
              serverSnapshot?: Partial<WorkspaceSnapshot> | null;
            };
            const mergedSnapshot = mergeConflictingSnapshots(payloadSnapshot, conflictData.serverSnapshot);
            applyRemoteSnapshot(mergedSnapshot);
            payloadSnapshot = mergedSnapshot;
            baseVersion = conflictData.serverVersion || baseVersion;

            pushRes = await fetch('/api/sync', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...authHeaders,
              },
              body: JSON.stringify({
                workspaceId: activeWorkspaceId,
                baseVersion,
                snapshot: payloadSnapshot,
                pendingOperations: batchOps,
              }),
            });
          }

          if (!pushRes.ok) throw new Error(`Sync push status ${pushRes.status}`);
          const pushData = (await pushRes.json()) as {
            ok: boolean;
            configured: boolean;
            syncedAt: string;
            version: number;
          };

          // Only remove operations that were actually included in this acknowledged batch
          setPendingQueue((prev) => removeAckedOperations(prev, ackedIds));
          setSyncMeta((prev) => ({
            ...prev,
            workspaceId: activeWorkspaceId,
            version: pushData.version || baseVersion + 1,
            lastSyncedAt: pushData.syncedAt || new Date().toISOString(),
            databaseConfigured: Boolean(pushData.configured),
            provider: pushData.configured ? 'neon-postgres' : 'local-storage',
          }));

          if (manual) {
            showToast(
              pushData.configured
                ? tr(
                    'Synced with Neon PostgreSQL & localStorage.',
                    'Synchronisé avec Neon PostgreSQL et localStorage.',
                    'Sincronizado con Neon PostgreSQL y localStorage.',
                    'Mit Neon PostgreSQL und localStorage synchronisiert.'
                  )
                : tr(
                    'Saved locally & synced to session workspace.',
                    'Sauvegardé en local et synchronisé sur l’espace.',
                    'Guardado localmente y sincronizado.',
                    'Lokal gespeichert und mit Sitzung synchronisiert.'
                  )
            );
          }
        } else {
          setSyncMeta((prev) => ({
            ...prev,
            workspaceId: activeWorkspaceId,
            databaseConfigured: Boolean(pullData.configured),
            provider: pullData.configured ? 'neon-postgres' : 'local-storage',
            lastSyncedAt: prev.lastSyncedAt || pullData.updatedAt || new Date().toISOString(),
          }));
          if (manual) {
            showToast(
              tr(
                'Already up to date.',
                'Déjà à jour.',
                'Ya actualizado.',
                'Bereits aktuell.'
              )
            );
          }
        }
      } catch {
        // Keep mutations safely in localStorage queue while offline or unreachable
      } finally {
        syncInFlightRef.current = false;
        setIsSyncing(false);
      }
    },
    [applyRemoteSnapshot, buildSnapshot, refreshHealthStatus, showToast, syncMeta.version, syncMeta.workspaceId, tr]
  );

  const syncNow = useCallback(
    async (manual = false) => {
      await performSync({ manual });
    },
    [performSync]
  );

  const registerCompany = useCallback(
    async (input: { name: string; companyName: string; email: string; password: string }): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'register', ...input }),
        });
        const data = (await res.json()) as { ok: boolean; token?: string; user?: AuthUserInfo; error?: string };
        if (!res.ok || !data.ok || !data.token || !data.user) {
          return { ok: false, error: data.error || 'Registration failed.' };
        }
        authTokenRef.current = data.token;
        setAuthUser(data.user);
        setSyncMeta((prev) => ({
          ...prev,
          workspaceId: data.user!.workspaceId,
          version: 0,
        }));
        void performSync({
          manual: false,
          tokenOverride: data.token,
          workspaceIdOverride: data.user.workspaceId,
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error during registration.' };
      }
    },
    [performSync]
  );

  const loginCompany = useCallback(
    async (input: { email: string; password: string }): Promise<AuthActionResult> => {
      try {
        const res = await fetch('/api/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'login', ...input }),
        });
        const data = (await res.json()) as { ok: boolean; token?: string; user?: AuthUserInfo; error?: string };
        if (!res.ok || !data.ok || !data.token || !data.user) {
          return { ok: false, error: data.error || 'Invalid credentials.' };
        }
        authTokenRef.current = data.token;
        setAuthUser(data.user);
        setSyncMeta((prev) => ({
          ...prev,
          workspaceId: data.user!.workspaceId,
          version: 0,
        }));
        void performSync({
          manual: false,
          tokenOverride: data.token,
          workspaceIdOverride: data.user.workspaceId,
        });
        return { ok: true };
      } catch {
        return { ok: false, error: 'Network error during sign in.' };
      }
    },
    [performSync]
  );

  const changePassword = useCallback(async (newPassword: string): Promise<AuthActionResult> => {
    const token = authTokenRef.current;
    if (!token) {
      return { ok: false, error: 'Please sign in before changing your password.' };
    }
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'change_password', password: newPassword }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error || 'Unable to update password.' };
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Network error while updating password.' };
    }
  }, []);

  const logoutCompany = useCallback(() => {
    authTokenRef.current = null;
    setAuthUser(null);
    setSyncMeta((prev) => ({
      ...prev,
      workspaceId: DEFAULT_SYNC_META.workspaceId,
      version: 0,
    }));
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void performSync({ manual: false });
    };
    const handleOffline = () => {
      setIsOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [performSync]);

  useEffect(() => {
    if (initialHealthDoneRef.current) return;
    initialHealthDoneRef.current = true;
    void refreshHealthStatus();
  }, [refreshHealthStatus]);

  useEffect(() => {
    if (!isOnline || pendingQueue.length === 0 || !authUser) return;
    const timer = setTimeout(() => {
      void performSync({ manual: false });
    }, 900);
    return () => clearTimeout(timer);
  }, [authUser, isOnline, pendingQueue.length, performSync]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigate = useCallback((path: string) => {
    if (path !== window.location.pathname) {
      window.history.pushState({}, '', path);
    }
    setCurrentPath(path);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const updateSettings = useCallback((patch: Partial<ThemeSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetSettings = useCallback(() => {
    setSettings(DEFAULT_SETTINGS);
  }, []);

  const pushLowStockAlertIfNeeded = useCallback((updatedProduct: ProductItem, previousStock: number) => {
    const threshold = getProductThreshold(updatedProduct);
    if (updatedProduct.stock <= threshold && previousStock > threshold) {
      setNotifications((prev) => [
        {
          id: `N-${Date.now()}`,
          title:
            updatedProduct.stock === 0
              ? `Out of stock: ${updatedProduct.name}`
              : `Low stock alert: ${updatedProduct.name}`,
          detail: `${updatedProduct.sku} (${updatedProduct.stock} units remaining, threshold ${threshold})`,
          time: 'Just now',
          unread: true,
          category: 'Inventory',
        },
        ...prev,
      ]);
    }
  }, []);

  const adjustProductStock = useCallback(
    (productId: string, delta: number, options?: StockAdjustOptions) => {
      if (delta === 0 && !options?.incrementSold) return;
      const warehouse: WarehouseName = options?.warehouse || 'Kinshasa';
      const movementType: StockMovementType = options?.type || 'Adjustment';
      const reason =
        options?.reason ||
        (delta > 0
          ? tr('Manual stock increase', 'Augmentation manuelle du stock', 'Aumento manual de stock', 'Manuelle Bestandserhöhung')
          : tr('Manual stock adjustment', 'Ajustement manuel du stock', 'Ajuste manual de stock', 'Manuelle Bestandskorrektur'));
      const actor = options?.actor || 'Captain';

      setProducts((prev) => {
        const target = prev.find((p) => p.id === productId);
        if (!target) return prev;
        const applied = applyStockMovement(target, delta, warehouse);
        const updatedProduct: ProductItem = {
          ...applied.product,
          sold: target.sold + Math.max(0, options?.incrementSold || 0),
        };

        if (applied.actualDelta !== 0) {
          setStockMovements((movPrev) => [
            {
              id: `MOV-${Date.now().toString().slice(-5)}-${Math.floor(Math.random() * 90 + 10)}`,
              date: formatNowTimestamp(),
              productId: target.id,
              sku: target.sku,
              productName: target.name,
              type: movementType,
              delta: applied.actualDelta,
              previousStock: applied.previousStock,
              nextStock: applied.nextStock,
              warehouse,
              reason,
              actor,
            },
            ...movPrev,
          ]);
          pushLowStockAlertIfNeeded(updatedProduct, applied.previousStock);
        }

        return prev.map((p) => (p.id === productId ? updatedProduct : p));
      });
      queueSyncOp('products', 'adjust_stock', `${productId} (${delta >= 0 ? '+' : ''}${delta})`);
    },
    [pushLowStockAlertIfNeeded, queueSyncOp, tr]
  );

  const updateProductThreshold = useCallback(
    (productId: string, threshold: number) => {
      const safeThreshold = Math.max(0, Math.floor(threshold));
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? {
                ...p,
                reorderThreshold: safeThreshold,
                stockStatus: deriveStockStatus(p.stock, safeThreshold),
              }
            : p
        )
      );
      queueSyncOp('products', 'update_threshold', `${productId} -> ${safeThreshold}`);
    },
    [queueSyncOp]
  );

  const transferStock = useCallback(
    (
      productId: string,
      fromWarehouse: WarehouseName,
      toWarehouse: WarehouseName,
      quantity: number,
      reason?: string
    ): number => {
      let moved = 0;
      setProducts((prev) => {
        const target = prev.find((p) => p.id === productId);
        if (!target) return prev;
        const result = transferWarehouseStock(target, fromWarehouse, toWarehouse, quantity);
        moved = result.transferredQty;
        if (moved > 0) {
          setStockMovements((movPrev) => [
            {
              id: `MOV-${Date.now().toString().slice(-5)}`,
              date: formatNowTimestamp(),
              productId: target.id,
              sku: target.sku,
              productName: target.name,
              type: 'Transfer',
              delta: moved,
              previousStock: target.stock,
              nextStock: result.product.stock,
              warehouse: `${fromWarehouse} -> ${toWarehouse}`,
              reason:
                reason ||
                tr(
                  `Inter-warehouse transfer (${moved} units)`,
                  `Transfert inter-entrepôts (${moved} unités)`,
                  `Transferencia entre almacenes (${moved} uds.)`,
                  `Lagerumlagerung (${moved} Stk.)`
                ),
              actor: 'Captain',
            },
            ...movPrev,
          ]);
        }
        return prev.map((p) => (p.id === productId ? result.product : p));
      });
      queueSyncOp('stockMovements', 'transfer_stock', `${productId}: ${fromWarehouse} -> ${toWarehouse}`);
      return moved;
    },
    [queueSyncOp, tr]
  );

  const createPurchaseOrder = useCallback(
    (poInput: {
      supplier: string;
      expectedDate: string;
      warehouse: WarehouseName;
      items: PurchaseOrderItem[];
    }): PurchaseOrder => {
      const totalCost = poInput.items.reduce((sum, item) => sum + item.quantity * item.unitCost, 0);
      const now = new Date();
      const po: PurchaseOrder = {
        id: `PO-${now.getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
        supplier: poInput.supplier,
        createdDate: formatDynamicDate(now),
        expectedDate: poInput.expectedDate,
        warehouse: poInput.warehouse,
        status: 'Ordered',
        items: poInput.items,
        totalCost: Number(totalCost.toFixed(2)),
      };
      setPurchaseOrders((prev) => [po, ...prev]);
      queueSyncOp('purchaseOrders', 'create_po', po.id);
      return po;
    },
    [queueSyncOp]
  );

  const receivePurchaseOrder = useCallback(
    (poId: string) => {
      const targetPo = purchaseOrders.find((po) => po.id === poId);
      if (!targetPo || targetPo.status === 'Received') return;

      setPurchaseOrders((prev) => prev.map((po) => (po.id === poId ? { ...po, status: 'Received' } : po)));
      queueSyncOp('purchaseOrders', 'receive_po', poId);
      for (const line of targetPo.items) {
        adjustProductStock(line.productId, line.quantity, {
          type: 'Inbound',
          warehouse: targetPo.warehouse,
          reason: `${targetPo.id} ${tr('received', 'réceptionné', 'recibido', 'erhalten')} (${targetPo.supplier})`,
          actor: 'Wanz Ops',
        });
      }
    },
    [purchaseOrders, adjustProductStock, queueSyncOp, tr]
  );

  const importInventoryCsv = useCallback(
    (csvText: string, warehouse: WarehouseName = 'Kinshasa'): { updatedCount: number; notFoundSkus: string[] } => {
      const parsed = parseCsvStockUpdates(csvText);
      const notFoundSkus: string[] = [];
      let updatedCount = 0;

      for (const row of parsed) {
        const prod = products.find((p) => p.sku.toLowerCase() === row.sku.toLowerCase());
        if (!prod) {
          notFoundSkus.push(row.sku);
          continue;
        }
        const delta = row.stock - prod.stock;
        if (delta !== 0) {
          adjustProductStock(prod.id, delta, {
            type: 'Adjustment',
            warehouse,
            reason: `${tr('CSV stock sync', 'Synchro stock CSV', 'Sincronización CSV', 'CSV-Bestandsabgleich')} (${row.sku} -> ${row.stock})`,
            actor: tr('CSV Import', 'Import CSV', 'Importación CSV', 'CSV-Import'),
          });
          updatedCount += 1;
        }
      }

      return { updatedCount, notFoundSkus };
    },
    [products, adjustProductStock, tr]
  );

  const addProduct = useCallback(
    (p: Omit<ProductItem, 'id'>) => {
      const id = String(Date.now());
      const threshold = p.reorderThreshold ?? 10;
      const costPrice = p.costPrice ?? Number((p.price * 0.6).toFixed(2));
      const warehouseStock = p.warehouseStock ?? { Kinshasa: p.stock, Lubumbashi: 0, Rotterdam: 0 };
      const newProd: ProductItem = {
        ...p,
        id,
        reorderThreshold: threshold,
        costPrice,
        warehouseStock,
        stockStatus: deriveStockStatus(p.stock, threshold),
      };
      setProducts((prev) => [newProd, ...prev]);
      queueSyncOp('products', 'create_product', p.sku);
      if (p.stock > 0) {
        setStockMovements((prev) => [
          {
            id: `MOV-${Date.now().toString().slice(-5)}`,
            date: formatNowTimestamp(),
            productId: id,
            sku: p.sku,
            productName: p.name,
            type: 'Inbound',
            delta: p.stock,
            previousStock: 0,
            nextStock: p.stock,
            warehouse: 'Kinshasa',
            reason: 'Initial catalog product creation',
            actor: 'Captain',
          },
          ...prev,
        ]);
      }
    },
    [queueSyncOp]
  );

  const restoreOrderStock = useCallback(
    (orderId: string, reason?: string) => {
      const targetOrder = orders.find((o) => o.id === orderId);
      if (!targetOrder?.lineItems?.length) return;
      for (const line of targetOrder.lineItems) {
        adjustProductStock(line.productId, line.quantity, {
          type: 'Return',
          warehouse: 'Kinshasa',
          reason: reason || `Stock restored from ${orderId}`,
          actor: 'System',
        });
      }
    },
    [orders, adjustProductStock]
  );

  const updateOrderStatus = useCallback(
    (id: string, status: OrderRecord['status']) => {
      const existing = orders.find((o) => o.id === id);
      setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
      queueSyncOp('orders', 'update_order_status', `${id} -> ${status}`);
      if (existing && existing.status !== 'Cancelled' && status === 'Cancelled' && existing.lineItems?.length) {
        for (const line of existing.lineItems) {
          adjustProductStock(line.productId, line.quantity, {
            type: 'Return',
            warehouse: 'Kinshasa',
            reason: `Order ${id} cancelled`,
            actor: 'System',
          });
        }
      }
    },
    [orders, adjustProductStock, queueSyncOp]
  );

  const addOrder = useCallback(
    (order: OrderRecord) => {
      setOrders((prev) => [order, ...prev]);
      queueSyncOp('orders', 'create_order', order.id);
      if (order.lineItems?.length) {
        for (const line of order.lineItems) {
          adjustProductStock(line.productId, -Math.abs(line.quantity), {
            type: 'Order',
            warehouse: 'Kinshasa',
            reason: `${tr('Order', 'Commande', 'Pedido', 'Bestellung')} ${order.id} (${order.customer})`,
            actor: tr('System', 'Système', 'Sistema', 'System'),
            incrementSold: line.quantity,
          });
        }
      }
    },
    [adjustProductStock, queueSyncOp, tr]
  );

  const moveDealStage = useCallback(
    (id: string, stage: DealItem['stage']) => {
      const probMap: Record<DealItem['stage'], number> = {
        Lead: 20,
        Qualified: 40,
        Proposal: 65,
        Negotiation: 80,
        'Closed Won': 100,
      };
      setDeals((prev) => prev.map((d) => (d.id === id ? { ...d, stage, probability: probMap[stage] } : d)));
      queueSyncOp('deals', 'move_deal', `${id} -> ${stage}`);
    },
    [queueSyncOp]
  );

  const addDeal = useCallback(
    (deal: Omit<DealItem, 'id'>) => {
      setDeals((prev) => [{ ...deal, id: `DL-${Date.now().toString().slice(-3)}` }, ...prev]);
      queueSyncOp('deals', 'create_deal', deal.title);
    },
    [queueSyncOp]
  );

  const moveKanbanTask = useCallback(
    (id: string, column: KanbanTask['column']) => {
      setKanbanTasks((prev) => prev.map((t) => (t.id === id ? { ...t, column } : t)));
      queueSyncOp('kanbanTasks', 'move_task', `${id} -> ${column}`);
    },
    [queueSyncOp]
  );

  const addKanbanTask = useCallback(
    (task: Omit<KanbanTask, 'id'>) => {
      setKanbanTasks((prev) => [{ ...task, id: `TSK-${Date.now().toString().slice(-4)}` }, ...prev]);
      queueSyncOp('kanbanTasks', 'create_task', task.title);
    },
    [queueSyncOp]
  );

  const addToCart = useCallback(
    (item: CartItem) => {
      setCart((prev) => {
        const existing = prev.find((c) => c.productId === item.productId);
        if (existing) {
          return prev.map((c) =>
            c.productId === item.productId ? { ...c, quantity: c.quantity + item.quantity } : c
          );
        }
        return [...prev, item];
      });
      queueSyncOp('cart', 'add_to_cart', item.productId);
    },
    [queueSyncOp]
  );

  const updateCartQty = useCallback(
    (productId: string, qty: number) => {
      if (qty <= 0) {
        setCart((prev) => prev.filter((c) => c.productId !== productId));
      } else {
        setCart((prev) => prev.map((c) => (c.productId === productId ? { ...c, quantity: qty } : c)));
      }
      queueSyncOp('cart', 'update_cart_qty', `${productId} -> ${qty}`);
    },
    [queueSyncOp]
  );

  const removeFromCart = useCallback(
    (productId: string) => {
      setCart((prev) => prev.filter((c) => c.productId !== productId));
      queueSyncOp('cart', 'remove_from_cart', productId);
    },
    [queueSyncOp]
  );

  const clearCart = useCallback(() => {
    setCart([]);
    queueSyncOp('cart', 'clear_cart', 'cleared');
  }, [queueSyncOp]);

  const toggleWishlist = useCallback(
    (productId: string) => {
      setWishlist((prev) =>
        prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
      );
      queueSyncOp('wishlist', 'toggle_wishlist', productId);
    },
    [queueSyncOp]
  );

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    queueSyncOp('notifications', 'mark_all_read', 'all');
  }, [queueSyncOp]);

  const markNotificationRead = useCallback(
    (id: string) => {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, unread: false } : n)));
      queueSyncOp('notifications', 'mark_read', id);
    },
    [queueSyncOp]
  );

  const toggleStarEmail = useCallback(
    (id: string) => {
      setEmails((prev) => prev.map((e) => (e.id === id ? { ...e, starred: !e.starred } : e)));
      queueSyncOp('emails', 'toggle_star', id);
    },
    [queueSyncOp]
  );

  const markEmailRead = useCallback(
    (id: string) => {
      setEmails((prev) => prev.map((e) => (e.id === id ? { ...e, unread: false } : e)));
      queueSyncOp('emails', 'mark_read', id);
    },
    [queueSyncOp]
  );

  const sendEmail = useCallback(
    (to: string, subject: string, body: string) => {
      setEmails((prev) => [
        {
          id: `EM-${Date.now()}`,
          from: `To: ${to}`,
          email: to,
          subject,
          preview: body.slice(0, 80),
          body,
          time: 'Just now',
          folder: 'sent' as const,
          unread: false,
          starred: false,
        },
        ...prev,
      ]);
      queueSyncOp('emails', 'send_email', to);
    },
    [queueSyncOp]
  );

  const updatePayrollStatus = useCallback(
    (id: string, status: PayrollRecord['status']) => {
      setPayroll((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
      queueSyncOp('payroll', 'update_payroll', `${id} -> ${status}`);
    },
    [queueSyncOp]
  );

  const addInvoice = useCallback(
    (inv: InvoiceRecord) => {
      setInvoices((prev) => [inv, ...prev]);
      queueSyncOp('invoices', 'create_invoice', inv.id);
    },
    [queueSyncOp]
  );

  const addCalendarEvent = useCallback(
    (ev: Omit<CalendarEventItem, 'id'>) => {
      setCalendarEvents((prev) => [...prev, { ...ev, id: `EV-${Date.now()}` }]);
      queueSyncOp('calendarEvents', 'create_event', ev.title);
    },
    [queueSyncOp]
  );

  const addProject = useCallback(
    (proj: Omit<ProjectRecord, 'id'>) => {
      setProjects((prev) => [{ ...proj, id: `PRJ-${Date.now().toString().slice(-3)}` }, ...prev]);
      queueSyncOp('projects', 'create_project', proj.name);
    },
    [queueSyncOp]
  );

  const resetTimer = useCallback(() => {
    setTimerRunning(false);
    setTimerSeconds(0);
  }, []);

  const syncState = React.useMemo(
    () => ({
      isOnline,
      isSyncing,
      pendingCount: pendingQueue.length,
      databaseConfigured: syncMeta.databaseConfigured,
      lastSyncedAt: syncMeta.lastSyncedAt,
      version: syncMeta.version,
      statusKind: deriveSyncStatusKind({
        isOnline,
        pendingCount: pendingQueue.length,
        databaseConfigured: syncMeta.databaseConfigured,
        isSyncing,
      }),
    }),
    [isOnline, isSyncing, pendingQueue.length, syncMeta.databaseConfigured, syncMeta.lastSyncedAt, syncMeta.version]
  );

  return (
    <AuroraContext.Provider
      value={{
        currentPath,
        navigate,
        settings,
        updateSettings,
        resetSettings,
        customizerOpen,
        setCustomizerOpen,
        searchOpen,
        setSearchOpen,
        authUser,
        isAuthenticated: Boolean(authUser),
        registerCompany,
        loginCompany,
        changePassword,
        logoutCompany,
        products,
        addProduct,
        stockMovements,
        purchaseOrders,
        adjustProductStock,
        updateProductThreshold,
        transferStock,
        createPurchaseOrder,
        receivePurchaseOrder,
        importInventoryCsv,
        restoreOrderStock,
        orders,
        updateOrderStatus,
        addOrder,
        deals,
        moveDealStage,
        addDeal,
        kanbanTasks,
        moveKanbanTask,
        addKanbanTask,
        cart,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        wishlist,
        toggleWishlist,
        notifications,
        markAllNotificationsRead,
        markNotificationRead,
        emails,
        toggleStarEmail,
        markEmailRead,
        sendEmail,
        payroll,
        updatePayrollStatus,
        invoices,
        addInvoice,
        calendarEvents,
        addCalendarEvent,
        projects,
        addProject,
        timerRunning,
        setTimerRunning,
        timerSeconds,
        resetTimer,
        toastMessage,
        showToast,
        tr,
        syncState,
        syncNow,
      }}
    >
      {children}
    </AuroraContext.Provider>
  );
}

export function useAurora() {
  const ctx = useContext(AuroraContext);
  if (!ctx) throw new Error('useAurora must be used inside AuroraProvider');
  return ctx;
}
