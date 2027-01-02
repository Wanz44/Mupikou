import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  ShoppingCart,
  ClipboardList,
  PhoneCall,
  TrendingUp,
  Users,
  Clock,
  Briefcase,
  UserCheck,
  Store,
  Contact,
  FolderKanban,
  Building2,
  FileText,
  Mail,
  CalendarCheck,
  Columns3,
  Timer,
  UserPlus,
  UsersRound,
  Newspaper,
  MessageSquare,
  Share2,
  FolderOpen,
  Calendar,
  CalendarRange,
  Globe,
  LayoutTemplate,
  Settings,
  Bell,
  ShieldCheck,
  AlertTriangle,
  X,
  Tag,
  HelpCircle,
  Layers,
  Sparkles,
  BookOpen,
  Component,
  History,
  GitBranch,
  ChevronDown,
  ChevronRight,
  Search,
  Palette,
  Menu,
  Check,
  LogOut,
  User,
  Factory,
  Landmark,
  Download,
  Share,
} from 'lucide-react';
import {
  AURORA_NAV_SECTIONS,
  filterNavSectionsByPermission,
  flattenNavItems,
  type NavItem,
} from '../../data/navigation';
import { ASSETS } from '../../data/seedData';
import { useAurora } from '../../context/AuroraContext';
import { translateNavLabel, translateNotification, translateSectionTitle } from '../../utils/i18n';
import { CustomizeDrawer } from './CustomizeDrawer';
import { usePWAInstall } from '../../utils/pwa';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  ShoppingCart,
  ClipboardList,
  PhoneCall,
  TrendingUp,
  Users,
  Clock,
  Briefcase,
  UserCheck,
  Store,
  Contact,
  FolderKanban,
  Building2,
  FileText,
  Mail,
  CalendarCheck,
  Columns3,
  Timer,
  UserPlus,
  UsersRound,
  Newspaper,
  MessageSquare,
  Share2,
  FolderOpen,
  Calendar,
  CalendarRange,
  Globe,
  LayoutTemplate,
  Settings,
  Bell,
  ShieldCheck,
  AlertTriangle,
  Tag,
  HelpCircle,
  Layers,
  Sparkles,
  BookOpen,
  Component,
  History,
  GitBranch,
  Factory,
  Landmark,
};

function AuroraBrandLogo() {
  return (
    <svg viewBox="0 0 32 32" className="w-7 h-7 shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id="auroraGradA" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
        <linearGradient id="auroraGradB" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#34D399" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <path d="M8 5 L24 9 L14 17 L8 13 Z" fill="url(#auroraGradA)" />
      <path d="M14 17 L24 9 L24 19 L14 27 Z" fill="url(#auroraGradB)" opacity="0.9" />
      <path d="M8 19 L14 27 L8 27 Z" fill="#10B981" opacity="0.75" />
    </svg>
  );
}

function SidebarNavItem({
  item,
  depth = 0,
  slim = false,
  onNavigate,
}: {
  item: NavItem;
  depth?: number;
  slim?: boolean;
  onNavigate: () => void;
}) {
  const { currentPath, navigate, settings } = useAurora();
  const hasChildren = Boolean(item.children && item.children.length > 0);
  const isChildActive = useMemo(() => {
    const check = (node: NavItem): boolean => {
      if (node.path && currentPath === node.path) return true;
      return Boolean(node.children?.some(check));
    };
    return check(item);
  }, [currentPath, item]);

  const [open, setOpen] = useState(isChildActive);
  const Icon = item.icon ? ICON_MAP[item.icon] : null;
  const isActive = item.path === currentPath;
  const displayLabel = translateNavLabel(item.label, settings.language);

  if (hasChildren) {
    return (
      <div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className={`w-full flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
            isChildActive
              ? 'text-[var(--aurora-primary)] bg-[var(--aurora-primary-soft)]/50'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
          }`}
          style={{ paddingLeft: slim ? undefined : `${12 + depth * 12}px` }}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            {Icon && <Icon className="w-4 h-4 shrink-0" />}
            {!slim && <span className="truncate">{displayLabel}</span>}
            {!slim && item.badge && (
              <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                {item.badge}
              </span>
            )}
          </span>
          {!slim && (
            <ChevronDown
              className={`w-3.5 h-3.5 shrink-0 text-slate-400 transition-transform ${
                open ? 'rotate-180' : ''
              }`}
            />
          )}
        </button>
        {open && !slim && (
          <div className="mt-0.5 space-y-0.5">
            {item.children!.map((child) => (
              <SidebarNavItem
                key={child.id}
                item={child}
                depth={depth + 1}
                slim={slim}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <a
      href={item.path || '#'}
      onClick={(e) => {
        e.preventDefault();
        if (item.path) {
          navigate(item.path);
          onNavigate();
        }
      }}
      className={`flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
        isActive
          ? 'bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)] font-semibold'
          : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/70'
      }`}
      style={{ paddingLeft: slim ? undefined : `${12 + depth * 12}px` }}
    >
      <span className="flex items-center gap-2.5 min-w-0">
        {Icon ? (
          <Icon className="w-4 h-4 shrink-0" />
        ) : (
          <span className="w-1.5 h-1.5 rounded-full bg-current opacity-40 ml-1 shrink-0" />
        )}
        {!slim && <span className="truncate">{displayLabel}</span>}
      </span>
      {!slim && item.badge && (
        <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
          {item.badge}
        </span>
      )}
    </a>
  );
}

export function AuroraShell({ children }: { children: React.ReactNode }) {
  const {
    currentPath,
    navigate,
    settings,
    updateSettings,
    searchOpen,
    setSearchOpen,
    notifications,
    markAllNotificationsRead,
    showToast,
    showDialog,
    requestConfirm,
    tr,
    authUser,
    isAuthenticated,
    logoutCompany,
    canRead,
    activeEmployee,
    activeRole,
    employees,
    roles,
    switchActiveEmployee,
  } = useAurora();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [openTopMenu, setOpenTopMenu] = useState<string | null>(null);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [iosInstallOpen, setIosInstallOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const topbarRef = useRef<HTMLDivElement>(null);
  const { isInstallable, isInstalled, isIOS, install: installPwa } = usePWAInstall();

  const visibleSections = useMemo(() => {
    const sections = filterNavSectionsByPermission(AURORA_NAV_SECTIONS, canRead, {
      isOwner: authUser?.role === 'owner',
    });
    if (authUser?.superAdmin) {
      return [
        ...sections,
        {
          id: 'super-admin',
          title: 'PLATEFORME',
          items: [
            {
              id: 'super-admin-companies',
              label: 'Entreprises',
              path: '/apps/super-admin/companies',
              icon: 'Building2',
            },
          ],
        },
      ];
    }
    return sections;
  }, [authUser?.role, authUser?.superAdmin, canRead]);
  const flatPages = useMemo(() => flattenNavItems(visibleSections), [visibleSections]);
  const filteredPages = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return flatPages.slice(0, 14);
    return flatPages.filter((p) => {
      const tLabel = translateNavLabel(p.label, settings.language).toLowerCase();
      return (
        p.label.toLowerCase().includes(q) ||
        tLabel.includes(q) ||
        p.section.toLowerCase().includes(q) ||
        p.path.toLowerCase().includes(q)
      );
    });
  }, [flatPages, searchQuery, settings.language]);

  const unreadCount = notifications.filter((n) => n.unread).length;
  const showSidebar = settings.navigationMenuType !== 'topnav';
  const showTopnavLinks = settings.navigationMenuType === 'combo' || settings.navigationMenuType === 'topnav';
  const isSlim = settings.sidenavType === 'slim';

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (topbarRef.current && !topbarRef.current.contains(e.target as Node)) {
        setOpenTopMenu(null);
        setNotifOpen(false);
        setProfileOpen(false);
        setLangOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const SHELL_I18N = {
    EN: {
      homepage: 'Homepage',
      apps: 'Apps',
      pages: 'Pages',
      misc: 'Misc',
      docs: 'Docs',
      searchPlaceholder: 'Search pages, dashboards, or apps...',
      markAllRead: 'Mark all read',
      viewAllNotifs: 'View all notifications',
      accountSettings: 'Account Settings',
      notifications: 'Notifications',
      signOut: 'Sign Out',
      footerText: 'Created with',
      madeBy: 'by Congolese company',
    },
    FR: {
      homepage: 'Accueil',
      apps: 'Applications',
      pages: 'Pages',
      misc: 'Divers',
      docs: 'Docs',
      searchPlaceholder: 'Rechercher une page, un tableau ou une app...',
      markAllRead: 'Tout marquer comme lu',
      viewAllNotifs: 'Voir toutes les notifications',
      accountSettings: 'Paramètres du compte',
      notifications: 'Notifications',
      signOut: 'Déconnexion',
      footerText: 'Créé avec',
      madeBy: 'par l’entreprise congolaise',
    },
    ES: {
      homepage: 'Inicio',
      apps: 'Aplicaciones',
      pages: 'Páginas',
      misc: 'Varios',
      docs: 'Docs',
      searchPlaceholder: 'Buscar páginas, paneles o apps...',
      markAllRead: 'Marcar todo como leído',
      viewAllNotifs: 'Ver todas las notificaciones',
      accountSettings: 'Configuración de cuenta',
      notifications: 'Notificaciones',
      signOut: 'Cerrar sesión',
      footerText: 'Creado con',
      madeBy: 'por la empresa congoleña',
    },
    DE: {
      homepage: 'Startseite',
      apps: 'Apps',
      pages: 'Seiten',
      misc: 'Sonstiges',
      docs: 'Doku',
      searchPlaceholder: 'Seiten, Dashboards oder Apps suchen...',
      markAllRead: 'Alle als gelesen markieren',
      viewAllNotifs: 'Alle Benachrichtigungen anzeigen',
      accountSettings: 'Kontoeinstellungen',
      notifications: 'Benachrichtigungen',
      signOut: 'Abmelden',
      footerText: 'Erstellt mit',
      madeBy: 'vom kongolesischen Unternehmen',
    },
  } as const;
  const copy = SHELL_I18N[settings.language] || SHELL_I18N.EN;

  const topCategories = [
    { key: 'homepage', label: copy.homepage, sectionId: 'homepage' },
    { key: 'apps', label: copy.apps, sectionId: 'apps' },
    { key: 'pages', label: copy.pages, sectionId: 'pages' },
    { key: 'misc', label: copy.misc, sectionId: 'misc' },
    { key: 'docs', label: copy.docs, sectionId: 'docs' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--aurora-bg)] text-[var(--aurora-text)]">
      {/* Top Navigation Header */}
      <header
        ref={topbarRef}
        className="sticky top-0 z-30 h-16 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)] px-2.5 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4"
      >
        <div className="flex items-center gap-2 sm:gap-6 min-w-0">
          <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 sm:p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                navigate('/');
              }}
              className="flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0"
            >
              <AuroraBrandLogo />
              <span className="text-[17px] sm:text-[22px] font-bold tracking-tight text-slate-900 dark:text-white leading-none">
                mupikou
              </span>
            </a>
            {isAuthenticated && authUser && (
              <div
                aria-label={tr('Active company and role', 'Entreprise et rôle actifs', 'Empresa y rol activos', 'Unternehmen und Rolle')}
                className="flex flex-col min-w-0 max-w-[140px] sm:max-w-[260px] pl-2 sm:pl-3 border-l border-[var(--aurora-border)] leading-tight"
              >
                <span className="text-[11px] sm:text-xs font-bold text-slate-900 dark:text-white truncate">
                  {authUser.companyName}
                </span>
                <span className="text-[10px] sm:text-[11px] font-medium text-[var(--aurora-primary)] truncate">
                  {authUser.roleName || activeRole.name}
                </span>
              </div>
            )}
          </div>

          {showTopnavLinks && (
            <nav aria-label="Primary top navigation" className="hidden lg:flex items-center gap-1">
              {topCategories.map((cat) => {
                const section = visibleSections.find((s) => s.id === cat.sectionId);
                if (!section) return null;
                const isOpen = openTopMenu === cat.key;
                const isActiveCat = section.items.some(
                  (it) => it.path === currentPath || it.children?.some((c) => c.path === currentPath)
                );
                return (
                  <div key={cat.key} className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenTopMenu(isOpen ? null : cat.key)}
                      aria-expanded={isOpen}
                      className={`flex items-center gap-1 px-3 py-2 rounded-lg text-[13.5px] font-medium whitespace-nowrap transition-colors ${
                        isActiveCat || isOpen
                          ? 'text-[var(--aurora-primary)]'
                          : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <span>{cat.label}</span>
                      <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                    </button>

                    {isOpen && section && (
                      <div className="absolute left-0 top-full mt-2 w-72 max-h-[75vh] overflow-y-auto rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-2 shadow-lg z-40">
                        {section.items.map((item) =>
                          item.path ? (
                            <a
                              key={item.id}
                              href={item.path}
                              onClick={(e) => {
                                e.preventDefault();
                                navigate(item.path!);
                                setOpenTopMenu(null);
                              }}
                              className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium ${
                                currentPath === item.path
                                  ? 'bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]'
                                  : 'text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              <span>{translateNavLabel(item.label, settings.language)}</span>
                              {item.badge && (
                                <span className="px-1.5 py-0.5 text-[10px] rounded bg-amber-100 text-amber-700">
                                  {item.badge}
                                </span>
                              )}
                            </a>
                          ) : (
                            <div key={item.id} className="py-1 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                              <div className="px-3 py-1 text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                                {translateNavLabel(item.label, settings.language)}
                              </div>
                              {item.children?.map((sub) =>
                                sub.path ? (
                                  <a
                                    key={sub.id}
                                    href={sub.path}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      navigate(sub.path!);
                                      setOpenTopMenu(null);
                                    }}
                                    className="flex items-center justify-between px-3 py-1.5 rounded-md text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                                  >
                                    <span>{translateNavLabel(sub.label, settings.language)}</span>
                                    <ChevronRight className="w-3 h-3 opacity-40" />
                                  </a>
                                ) : (
                                  <div key={sub.id} className="pl-3">
                                    <div className="px-2 py-1 text-[11px] font-semibold text-slate-500">{translateNavLabel(sub.label, settings.language)}</div>
                                    {sub.children?.map((leaf) => (
                                      <a
                                        key={leaf.id}
                                        href={leaf.path || '#'}
                                        onClick={(e) => {
                                          e.preventDefault();
                                          if (leaf.path) navigate(leaf.path);
                                          setOpenTopMenu(null);
                                        }}
                                        className="block px-3 py-1 rounded-md text-xs text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                                      >
                                        {translateNavLabel(leaf.label, settings.language)}
                                      </a>
                                    ))}
                                  </div>
                                )
                              )}
                            </div>
                          )
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </nav>
          )}
        </div>

        {/* Topbar Right Controls */}
        <div className="flex items-center gap-1 sm:gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Open global search"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors"
          >
            <Search className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setLangOpen((v) => !v);
                setNotifOpen(false);
                setProfileOpen(false);
              }}
              aria-label="Select language"
              title="Changer de langue (EN / FR / ES / DE)"
              className="h-8 sm:h-9 px-2 sm:px-3 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center gap-1 sm:gap-1.5 text-[11px] sm:text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-[var(--aurora-primary)] shrink-0" />
              <span>{settings.language}</span>
              <ChevronDown className="w-3 h-3 opacity-60 hidden sm:inline" />
            </button>
            {langOpen && (
              <div className="absolute right-0 mt-2 w-36 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-1.5 shadow-lg z-40">
                {(['EN', 'FR', 'ES', 'DE'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    onClick={() => {
                      updateSettings({ language: lang });
                      setLangOpen(false);
                      showToast(
                        lang === 'FR'
                          ? 'Langue passée en Français'
                          : lang === 'ES'
                          ? 'Idioma cambiado a Español'
                          : lang === 'DE'
                          ? 'Sprache auf Deutsch geändert'
                          : 'Language switched to English'
                      );
                    }}
                    className="w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <span>
                      {lang === 'EN' ? 'English' : lang === 'FR' ? 'Français' : lang === 'ES' ? 'Español' : 'Deutsch'}
                    </span>
                    {settings.language === lang && <Check className="w-3.5 h-3.5 text-[var(--aurora-primary)]" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() =>
              updateSettings({ themeMode: settings.themeMode === 'light' ? 'dark' : 'light' })
            }
            aria-label="Toggle light and dark theme"
            className="w-8 h-8 sm:w-9 sm:h-9 rounded-full border border-purple-400/50 bg-purple-50/60 dark:bg-purple-900/20 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-purple-100/70 dark:hover:bg-purple-900/40 transition-colors"
          >
            <Palette className="w-4 h-4" />
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setNotifOpen((v) => !v);
                setProfileOpen(false);
                setLangOpen(false);
              }}
              aria-label="Open notifications"
              className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute top-1 right-1.5 w-2 h-2 rounded-full bg-rose-500 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] shadow-lg z-40 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--aurora-border)]">
                  <span className="text-xs font-bold text-slate-900 dark:text-white">
                    {copy.notifications} ({unreadCount})
                  </span>
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="text-xs font-medium text-[var(--aurora-primary)] hover:underline"
                  >
                    {copy.markAllRead}
                  </button>
                </div>
                <div className="divide-y divide-[var(--aurora-border)] max-h-72 overflow-y-auto">
                  {notifications.map((n) => {
                    const tn = translateNotification(n, settings.language);
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setNotifOpen(false);
                          navigate('/pages/notifications');
                        }}
                        className="w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {tn.title}
                          </span>
                          <span className="text-[11px] text-slate-400 shrink-0">{tn.time}</span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-1">{tn.detail}</p>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen(false);
                    navigate('/pages/notifications');
                  }}
                  className="w-full py-2.5 text-center text-xs font-semibold text-[var(--aurora-primary)] border-t border-[var(--aurora-border)] hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {copy.viewAllNotifs}
                </button>
              </div>
            )}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => {
                setProfileOpen((v) => !v);
                setNotifOpen(false);
                setLangOpen(false);
              }}
              aria-label="Open user profile menu"
              className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700"
            >
              <img
                src={ASSETS.avatarCaptain}
                alt="Captain profile"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </button>
            {profileOpen && (
              <div className="absolute right-0 mt-2 w-72 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-2 shadow-lg z-40">
                <div className="px-3 py-2 border-b border-[var(--aurora-border)] mb-1">
                  <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {authUser?.name || activeEmployee.name}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {authUser?.email || activeEmployee.email}
                  </div>
                  <div className="text-[11px] font-semibold text-[var(--aurora-primary)] truncate mt-0.5">
                    {activeRole.name} · {authUser?.companyName || activeEmployee.department}
                  </div>
                </div>
                <div className="px-3 py-1.5 border-b border-[var(--aurora-border)] mb-1">
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                    {tr('Active ERP Role View', 'Vue Rôle ERP active', 'Vista de Rol ERP', 'Aktive ERP-Rolle')}
                  </label>
                  <select
                    aria-label={tr('Switch active employee role', 'Changer le rôle employé actif', 'Cambiar rol', 'Rolle wechseln')}
                    value={activeEmployee.id}
                    onChange={(e) => {
                      switchActiveEmployee(e.target.value);
                      setProfileOpen(false);
                    }}
                    className="w-full px-2 py-1 rounded-md border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    {employees.map((emp) => {
                      const r = roles.find((role) => role.id === emp.roleId);
                      return (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} ({r?.name || emp.roleId})
                        </option>
                      );
                    })}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    navigate('/pages/account');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <User className="w-3.5 h-3.5" /> {copy.accountSettings}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    navigate('/pages/notifications');
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Bell className="w-3.5 h-3.5" /> {copy.notifications}
                </button>
                {!isInstalled && (isInstallable || isIOS) && (
                  <button
                    type="button"
                    onClick={async () => {
                      setProfileOpen(false);
                      if (isInstallable) {
                        const outcome = await installPwa();
                        if (outcome === 'accepted') {
                          showToast(
                            tr(
                              'Application installed successfully.',
                              'Application Mupikou installée.',
                              'Aplicación instalada.',
                              'App installiert.'
                            ),
                            'success'
                          );
                        }
                      } else if (isIOS) {
                        setIosInstallOpen(true);
                      }
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
                  >
                    <Download className="w-3.5 h-3.5" />{' '}
                    {tr('Install app', "Installer l'application", 'Instalar aplicación', 'App installieren')}
                  </button>
                )}
                <button
                  type="button"
                  disabled={loggingOut}
                  onClick={() => {
                    if (loggingOut) return;
                    setProfileOpen(false);
                    if (!isAuthenticated) {
                      navigate('/authentication/default/jwt/login');
                      return;
                    }
                    requestConfirm({
                      title: tr('Sign out?', 'Confirmer la déconnexion', '¿Cerrar sesión?', 'Abmelden?'),
                      message: tr(
                        'Do you want to close your current session?',
                        'Voulez-vous vraiment fermer votre session ?',
                        '¿Deseas cerrar tu sesión actual?',
                        'Möchten Sie Ihre aktuelle Sitzung beenden?'
                      ),
                      confirmLabel: tr('Confirm', 'Confirmer', 'Confirmar', 'Bestätigen'),
                      cancelLabel: tr('Cancel', 'Annuler', 'Cancelar', 'Abbrechen'),
                      tone: 'danger',
                      icon: 'logout',
                      onConfirm: async () => {
                        setLoggingOut(true);
                        try {
                          const res = await logoutCompany();
                          if (res.ok) {
                            showDialog({
                              id: 'logout-success',
                              tone: 'success',
                              title: tr('Success', 'Succès', 'Éxito', 'Erfolg'),
                              message: tr(
                                'Signed out successfully.',
                                'Déconnexion réussie',
                                'Sesión cerrada correctamente.',
                                'Erfolgreich abgemeldet.'
                              ),
                            });
                          } else {
                            showDialog({
                              tone: 'error',
                              title: tr('Error', 'Erreur', 'Error', 'Fehler'),
                              message:
                                res.error ||
                                tr(
                                  'Unable to close your session on the server. Please try again.',
                                  'Impossible de fermer la session côté serveur. Veuillez réessayer.',
                                  'No se pudo cerrar la sesión en el servidor.',
                                  'Sitzung konnte auf dem Server nicht beendet werden.'
                                ),
                            });
                          }
                        } finally {
                          setLoggingOut(false);
                        }
                      },
                    });
                  }}
                  className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20 disabled:opacity-50"
                >
                  <LogOut className="w-3.5 h-3.5" />{' '}
                  {isAuthenticated
                    ? loggingOut
                      ? tr('Signing out...', 'Déconnexion...', 'Cerrando sesión...', 'Abmelden...')
                      : copy.signOut
                    : tr('Sign In', 'Connexion', 'Iniciar sesión', 'Anmelden')}
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Body */}
      <div className="flex-1 flex min-w-0">
        {showSidebar && (
          <aside
            aria-label="Sidebar navigation"
            className={`hidden lg:flex flex-col shrink-0 border-r border-[var(--aurora-border)] bg-[var(--aurora-surface)] transition-all duration-200 ${
              isSlim ? 'w-[72px]' : 'w-[260px]'
            }`}
          >
            <div className="flex-1 overflow-y-auto px-3 py-5 space-y-6 sticky top-16 max-h-[calc(100vh-4rem)]">
              {visibleSections.map((section) => (
                <div key={section.id}>
                  {!isSlim && (
                    <div className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-slate-400 dark:text-slate-500">
                      {translateSectionTitle(section.title, settings.language)}
                    </div>
                  )}
                  <div className="space-y-0.5">
                    {section.items.map((item) => (
                      <SidebarNavItem
                        key={item.id}
                        item={item}
                        slim={isSlim}
                        onNavigate={() => {}}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </aside>
        )}

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
            <aside className="relative z-10 w-72 max-w-[85vw] h-full bg-[var(--aurora-surface)] border-r border-[var(--aurora-border)] flex flex-col">
              <div className="flex items-center justify-between px-4 h-16 border-b border-[var(--aurora-border)]">
                <span className="flex items-center gap-2 font-bold text-lg">
                  <AuroraBrandLogo /> mupikou
                </span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close mobile menu"
                  className="p-2 rounded-lg text-slate-500"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="px-4 py-2.5 border-b border-[var(--aurora-border)] flex items-center justify-between gap-2 bg-[var(--aurora-surface-subtle)]">
                <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                  <Globe className="w-3.5 h-3.5 text-[var(--aurora-primary)]" /> {tr('Language:', 'Langue :', 'Idioma:', 'Sprache:')}
                </span>
                <div className="flex gap-1">
                  {(['FR', 'EN', 'ES', 'DE'] as const).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => updateSettings({ language: lang })}
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        settings.language === lang
                          ? 'bg-[var(--aurora-primary)] text-white'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {lang}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
                {visibleSections.map((section) => (
                  <div key={section.id}>
                    <div className="px-3 mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400">
                      {translateSectionTitle(section.title, settings.language)}
                    </div>
                    <div className="space-y-0.5">
                      {section.items.map((item) => (
                        <SidebarNavItem
                          key={item.id}
                          item={item}
                          onNavigate={() => setMobileMenuOpen(false)}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </aside>
          </div>
        )}

        {/* Viewport Content + Footer */}
        <div className="flex-1 flex flex-col min-w-0">
          <main className="flex-1 min-w-0">{children}</main>
          <footer className="border-t border-[var(--aurora-border)] bg-[var(--aurora-surface)] px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div>
              {copy.footerText} <strong className="text-slate-800 dark:text-slate-200">Mupikou</strong> {copy.madeBy}{' '}
              <a
                href="https://wanzcorporation.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[var(--aurora-primary)] hover:underline"
              >
                Wanzcorporation
              </a>{' '}
              | {new Date().getFullYear()} ©
            </div>
            <div className="font-mono-num">v2.4.1</div>
          </footer>
        </div>
      </div>

      {/* Global Search Modal */}
      {searchOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4">
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]" onClick={() => setSearchOpen(false)} />
          <div
            role="dialog"
            aria-label="Global navigation search"
            className="relative z-10 w-full max-w-lg rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--aurora-border)]">
              <Search className="w-4 h-4 text-slate-400" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={copy.searchPlaceholder}
                className="flex-1 bg-transparent text-sm outline-none text-slate-900 dark:text-white placeholder:text-slate-400"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                className="text-xs px-2 py-1 rounded border border-[var(--aurora-border)] text-slate-500"
              >
                {tr('Esc', 'Échap', 'Esc', 'Esc')}
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
              {filteredPages.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  {tr('No matching routes found.', 'Aucune page correspondante trouvée.', 'No se encontraron rutas.', 'Keine passenden Routen gefunden.')}
                </div>
              ) : (
                filteredPages.map((item) => (
                  <button
                    key={item.path}
                    type="button"
                    onClick={() => {
                      navigate(item.path);
                      setSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-left hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  >
                    <div>
                      <div className="text-sm font-medium text-slate-900 dark:text-white">{translateNavLabel(item.label, settings.language)}</div>
                      <div className="text-[11px] text-slate-400">{item.path}</div>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-400">{translateSectionTitle(item.section, settings.language)}</span>
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {iosInstallOpen && (
        <div
          className="fixed inset-0 z-[85] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => setIosInstallOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span id="ios-install-title">
                  {tr('Install on iPhone', "Installer l'application sur iPhone")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIosInstallOpen(false)}
                aria-label={tr('Close', 'Fermer')}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-900/20 p-3.5 text-xs text-slate-700 dark:text-slate-200 space-y-2 leading-relaxed">
              <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                Safari &gt; Partager &gt; Sur l&apos;écran d&apos;accueil
              </p>
              <ol className="list-decimal list-inside space-y-1">
                <li>{tr('Open Mupikou in Safari.', 'Ouvrez Mupikou dans Safari.')}</li>
                <li className="inline-flex items-center gap-1 flex-wrap">
                  <span>{tr('Tap the Share button', 'Appuyez sur Partager')}</span>
                  <Share className="w-3.5 h-3.5 inline text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  <span>.</span>
                </li>
                <li>{tr('Select "Add to Home Screen".', "Choisissez « Sur l'écran d'accueil ».")}</li>
              </ol>
            </div>
            <button
              type="button"
              onClick={() => setIosInstallOpen(false)}
              className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              {tr('Got it', 'Compris')}
            </button>
          </div>
        </div>
      )}

      <CustomizeDrawer />
    </div>
  );
}
