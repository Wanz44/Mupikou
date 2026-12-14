import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  INITIAL_PRODUCTS,
  INITIAL_ORDERS,
  INITIAL_DEALS,
  INITIAL_KANBAN_TASKS,
  INITIAL_PAYROLL,
  INITIAL_EMAILS,
  INITIAL_NOTIFICATIONS,
  type KanbanTask,
} from '../data/seedData';
import type { ProductItem, CartItem, DealItem, PayrollRecord } from '../utils/platformLogic';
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
  products: ProductItem[];
  addProduct: (p: Omit<ProductItem, 'id'>) => void;
  orders: typeof INITIAL_ORDERS;
  updateOrderStatus: (id: string, status: typeof INITIAL_ORDERS[number]['status']) => void;
  addOrder: (order: typeof INITIAL_ORDERS[number]) => void;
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

function parseInitialSettings(): ThemeSettings {
  try {
    const saved = localStorage.getItem('aurora_theme_settings');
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

function loadStored<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function AuroraProvider({ children }: { children: React.ReactNode }) {
  const [currentPath, setCurrentPath] = useState<string>(parseInitialPath);
  const [settings, setSettings] = useState<ThemeSettings>(parseInitialSettings);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const [products, setProducts] = useState<ProductItem[]>(() => loadStored('aurora_products', INITIAL_PRODUCTS));
  const [orders, setOrders] = useState(() => loadStored('aurora_orders', INITIAL_ORDERS));
  const [deals, setDeals] = useState<DealItem[]>(() => loadStored('aurora_deals', INITIAL_DEALS));
  const [kanbanTasks, setKanbanTasks] = useState<KanbanTask[]>(() => loadStored('aurora_kanban', INITIAL_KANBAN_TASKS));
  const [cart, setCart] = useState<CartItem[]>(() =>
    loadStored('aurora_cart', [
      { productId: '1', name: 'Shanty Cotton Seat', price: 981, quantity: 1, image: INITIAL_PRODUCTS[0].image, variant: 'Charcoal / Steel' },
      { productId: '3', name: 'Rustic Rubber Chair', price: 609, quantity: 1, image: INITIAL_PRODUCTS[2].image, variant: 'Mustard Ochre' },
    ])
  );
  const [wishlist, setWishlist] = useState<string[]>(() => loadStored('aurora_wishlist', ['1', '2', '10']));
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);
  const [emails, setEmails] = useState(INITIAL_EMAILS);
  const [payroll, setPayroll] = useState<PayrollRecord[]>(INITIAL_PAYROLL);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() => loadStored('aurora_invoices', INITIAL_INVOICES));
  const [calendarEvents, setCalendarEvents] = useState<CalendarEventItem[]>(() => loadStored('aurora_events', INITIAL_EVENTS));
  const [projects, setProjects] = useState<ProjectRecord[]>(() => loadStored('aurora_projects', INITIAL_PROJECTS));

  const [timerRunning, setTimerRunning] = useState(false);
  const [timerSeconds, setTimerSeconds] = useState(4932);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  const tr = useCallback(
    (en: string, fr: string, es?: string, de?: string) => tx(settings.language, en, fr, es, de),
    [settings.language]
  );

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
      localStorage.setItem('aurora_theme_settings', JSON.stringify(settings));
    } catch {
      // ignore storage quota errors
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem('aurora_products', JSON.stringify(products));
      localStorage.setItem('aurora_orders', JSON.stringify(orders));
      localStorage.setItem('aurora_deals', JSON.stringify(deals));
      localStorage.setItem('aurora_kanban', JSON.stringify(kanbanTasks));
      localStorage.setItem('aurora_cart', JSON.stringify(cart));
      localStorage.setItem('aurora_wishlist', JSON.stringify(wishlist));
      localStorage.setItem('aurora_invoices', JSON.stringify(invoices));
      localStorage.setItem('aurora_events', JSON.stringify(calendarEvents));
      localStorage.setItem('aurora_projects', JSON.stringify(projects));
    } catch {
      // ignore storage quota errors
    }
  }, [products, orders, deals, kanbanTasks, cart, wishlist, invoices, calendarEvents, projects]);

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

  const addProduct = useCallback((p: Omit<ProductItem, 'id'>) => {
    setProducts((prev) => [{ ...p, id: String(Date.now()) }, ...prev]);
  }, []);

  const updateOrderStatus = useCallback((id: string, status: typeof INITIAL_ORDERS[number]['status']) => {
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status } : o)));
  }, []);

  const addOrder = useCallback((order: typeof INITIAL_ORDERS[number]) => {
    setOrders((prev) => [order, ...prev]);
  }, []);

  const moveDealStage = useCallback((id: string, stage: DealItem['stage']) => {
    const probMap: Record<DealItem['stage'], number> = {
      Lead: 20,
      Qualified: 40,
      Proposal: 65,
      Negotiation: 80,
      'Closed Won': 100,
    };
    setDeals((prev) => prev.map((d) => (d.id === id ? { ...d, stage, probability: probMap[stage] } : d)));
  }, []);

  const addDeal = useCallback((deal: Omit<DealItem, 'id'>) => {
    setDeals((prev) => [{ ...deal, id: `DL-${Date.now().toString().slice(-3)}` }, ...prev]);
  }, []);

  const moveKanbanTask = useCallback((id: string, column: KanbanTask['column']) => {
    setKanbanTasks((prev) => prev.map((t) => (t.id === id ? { ...t, column } : t)));
  }, []);

  const addKanbanTask = useCallback((task: Omit<KanbanTask, 'id'>) => {
    setKanbanTasks((prev) => [{ ...task, id: `TSK-${Date.now().toString().slice(-4)}` }, ...prev]);
  }, []);

  const addToCart = useCallback((item: CartItem) => {
    setCart((prev) => {
      const existing = prev.find((c) => c.productId === item.productId);
      if (existing) {
        return prev.map((c) =>
          c.productId === item.productId ? { ...c, quantity: c.quantity + item.quantity } : c
        );
      }
      return [...prev, item];
    });
  }, []);

  const updateCartQty = useCallback((productId: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((c) => c.productId !== productId));
    } else {
      setCart((prev) => prev.map((c) => (c.productId === productId ? { ...c, quantity: qty } : c)));
    }
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((c) => c.productId !== productId));
  }, []);

  const clearCart = useCallback(() => setCart([]), []);

  const toggleWishlist = useCallback((productId: string) => {
    setWishlist((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
  }, []);

  const markNotificationRead = useCallback((id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, unread: false } : n)));
  }, []);

  const toggleStarEmail = useCallback((id: string) => {
    setEmails((prev) => prev.map((e) => (e.id === id ? { ...e, starred: !e.starred } : e)));
  }, []);

  const markEmailRead = useCallback((id: string) => {
    setEmails((prev) => prev.map((e) => (e.id === id ? { ...e, unread: false } : e)));
  }, []);

  const sendEmail = useCallback((to: string, subject: string, body: string) => {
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
  }, []);

  const updatePayrollStatus = useCallback((id: string, status: PayrollRecord['status']) => {
    setPayroll((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
  }, []);

  const addInvoice = useCallback((inv: InvoiceRecord) => {
    setInvoices((prev) => [inv, ...prev]);
  }, []);

  const addCalendarEvent = useCallback((ev: Omit<CalendarEventItem, 'id'>) => {
    setCalendarEvents((prev) => [...prev, { ...ev, id: `EV-${Date.now()}` }]);
  }, []);

  const addProject = useCallback((proj: Omit<ProjectRecord, 'id'>) => {
    setProjects((prev) => [{ ...proj, id: `PRJ-${Date.now().toString().slice(-3)}` }, ...prev]);
  }, []);

  const resetTimer = useCallback(() => {
    setTimerRunning(false);
    setTimerSeconds(0);
  }, []);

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
        products,
        addProduct,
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
