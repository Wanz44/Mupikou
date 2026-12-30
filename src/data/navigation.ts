import type { ErpModule } from '../utils/rbac';

export interface NavItem {
  id: string;
  label: string;
  path?: string;
  icon?: string;
  badge?: string;
  requiredModule?: ErpModule;
  comingSoon?: boolean;
  children?: NavItem[];
}

export interface NavSection {
  id: string;
  title: string;
  items: NavItem[];
}

export const AURORA_NAV_SECTIONS: NavSection[] = [
  {
    id: 'tableaux-de-bord',
    title: 'TABLEAUX DE BORD',
    items: [
      { id: 'dash-analytics', label: 'Analytique', path: '/dashboard/analytics', icon: 'LayoutTemplate', requiredModule: 'analytics' },
      { id: 'dash-crm', label: 'CRM', path: '/dashboard/crm', icon: 'TrendingUp', requiredModule: 'clients' },
      { id: 'dash-project', label: 'Projet', path: '/dashboard/project', icon: 'FolderKanban', requiredModule: 'production' },
      { id: 'dash-time', label: 'Temps', path: '/dashboard/time-tracker', icon: 'Clock', requiredModule: 'production' },
      { id: 'dash-hrm', label: 'RH', path: '/dashboard/hrm', icon: 'Users', requiredModule: 'hr' },
      { id: 'dash-hiring', label: 'Recrutement', path: '/dashboard/hiring', icon: 'UserPlus', requiredModule: 'hr' },
      { id: 'dash-employee', label: 'Employé', path: '/dashboard/employee', icon: 'UserCheck', requiredModule: 'hr' },
    ],
  },
  {
    id: 'stock',
    title: 'STOCK',
    items: [
      { id: 'stock-dashboard', label: 'Tableau de bord', path: '/dashboard/stock', icon: 'LayoutTemplate', requiredModule: 'dashboard' },
      { id: 'stock-articles', label: 'Articles', path: '/stock/articles', icon: 'Store', requiredModule: 'products' },
      { id: 'stock-entrees', label: 'Entrées', path: '/stock/entrees', icon: 'ClipboardList', requiredModule: 'products' },
      { id: 'stock-sorties', label: 'Sorties', path: '/stock/sorties', icon: 'ShoppingCart', requiredModule: 'products' },
      { id: 'stock-inventaire', label: 'Inventaire', path: '/stock/inventaire', icon: 'History', requiredModule: 'products' },
      { id: 'stock-entrepots', label: 'Entrepôts et emplacements', path: '/stock/entrepots', icon: 'Building2', requiredModule: 'products' },
      { id: 'stock-import-excel', label: 'Import Excel', path: '/stock/import-excel', icon: 'FileText', requiredModule: 'products' },
    ],
  },
  {
    id: 'achats',
    title: 'ACHATS',
    items: [
      { id: 'achats-fournisseurs', label: 'Fournisseurs', path: '/achats/fournisseurs', icon: 'UsersRound', requiredModule: 'vendors' },
      { id: 'achats-bons-commande', label: 'Bons de commande', path: '/achats/bons-de-commande', icon: 'ClipboardList', requiredModule: 'vendors' },
    ],
  },
  {
    id: 'ventes',
    title: 'VENTES',
    items: [
      { id: 'ventes-commandes', label: 'Commandes', path: '/ventes/commandes', icon: 'ShoppingCart', requiredModule: 'sales' },
      { id: 'ventes-factures', label: 'Factures', path: '/ventes/factures', icon: 'FileText', requiredModule: 'sales' },
      { id: 'ventes-remboursements', label: 'Remboursements', path: '/ventes/remboursements', icon: 'History', requiredModule: 'sales' },
      { id: 'ventes-clients', label: 'Clients', path: '/ventes/clients', icon: 'Contact', requiredModule: 'clients' },
      { id: 'ventes-opportunites', label: 'CRM — Opportunités', path: '/ventes/opportunites', icon: 'FolderKanban', requiredModule: 'clients' },
    ],
  },
  {
    id: 'operations',
    title: 'OPÉRATIONS',
    items: [
      { id: 'op-production', label: 'Production', path: '/apps/production/orders', icon: 'Factory', requiredModule: 'production' },
      { id: 'op-comptabilite', label: 'Comptabilité', path: '/apps/accounting/treasury', icon: 'Landmark', requiredModule: 'accounting' },
      { id: 'op-rh-employes', label: 'Employés', path: '/apps/hrm/employees', icon: 'Users', requiredModule: 'hr' },
      { id: 'op-rh', label: 'Paie', path: '/apps/hrm/payroll', icon: 'FileText', requiredModule: 'hr' },
      { id: 'op-rh-recrutement', label: 'Recrutement', path: '/apps/hiring/jobs', icon: 'UserPlus', requiredModule: 'hr' },
    ],
  },
  {
    id: 'outils',
    title: 'OUTILS',
    items: [
      { id: 'outils-projets', label: 'Projets', path: '/apps/project', icon: 'FolderKanban', requiredModule: 'production' },
      { id: 'outils-kanban', label: 'Kanban', path: '/apps/kanban', icon: 'Columns3', requiredModule: 'production' },
      { id: 'outils-temps', label: 'Suivi du temps', path: '/apps/time-tracker', icon: 'Clock', requiredModule: 'production' },
      { id: 'outils-calendrier', label: 'Calendrier', path: '/apps/calendar', icon: 'Calendar', requiredModule: 'dashboard' },
      { id: 'outils-planificateur', label: 'Planificateur', path: '/apps/scheduler', icon: 'CalendarRange', requiredModule: 'dashboard' },
      { id: 'outils-evenements', label: 'Événements', path: '/apps/events', icon: 'CalendarCheck', requiredModule: 'dashboard' },
      { id: 'outils-chat', label: 'Chat', path: '/apps/chat', icon: 'MessageSquare', requiredModule: 'dashboard' },
      { id: 'outils-social', label: 'Social & Contenu', path: '/apps/social', icon: 'Share2', requiredModule: 'dashboard' },
      { id: 'outils-membres', label: 'Membres', path: '/apps/members', icon: 'Users', requiredModule: 'dashboard' },
      { id: 'outils-notifications', label: 'Notifications', path: '/pages/notifications', icon: 'Bell', requiredModule: 'dashboard' },
      { id: 'outils-email', label: 'E-mail', path: '/apps/email/inbox', icon: 'Mail', requiredModule: 'support', comingSoon: true },
      { id: 'outils-fichiers', label: 'Fichiers', path: '/apps/file-manager', icon: 'FolderOpen', comingSoon: true },
    ],
  },
  {
    id: 'administration',
    title: 'ADMINISTRATION',
    items: [
      { id: 'adm-users', label: 'Utilisateurs', path: '/apps/admin/users', icon: 'UserCheck', requiredModule: 'admin' },
      { id: 'adm-rbac', label: 'Rôles', path: '/apps/admin/rbac', icon: 'ShieldCheck', requiredModule: 'admin' },
      { id: 'adm-logs', label: "Journal d'audit", path: '/apps/admin/audit-logs', icon: 'History', requiredModule: 'admin' },
    ],
  },
];

export interface FilterNavOptions {
  isOwner?: boolean;
}

export function filterNavSectionsByPermission(
  sections: NavSection[],
  canRead: (module: ErpModule) => boolean,
  options?: FilterNavOptions
): NavSection[] {
  const isOwner = Boolean(options?.isOwner);

  const filterItems = (items: NavItem[]): NavItem[] => {
    const out: NavItem[] = [];
    for (const item of items) {
      if (item.comingSoon) {
        if (!isOwner) continue;
        if (item.children && item.children.length > 0) {
          const filteredChildren = filterItems(item.children);
          if (filteredChildren.length === 0) continue;
          out.push({ ...item, badge: 'Bientôt disponible', children: filteredChildren });
        } else {
          out.push({ ...item, badge: 'Bientôt disponible' });
        }
        continue;
      }
      if (item.requiredModule && !canRead(item.requiredModule)) {
        continue;
      }
      if (item.children && item.children.length > 0) {
        const filteredChildren = filterItems(item.children);
        if (filteredChildren.length === 0) continue;
        out.push({ ...item, children: filteredChildren });
      } else {
        out.push(item);
      }
    }
    return out;
  };

  return sections
    .map((sec) => ({
      ...sec,
      items: filterItems(sec.items),
    }))
    .filter((sec) => sec.items.length > 0);
}

export function flattenNavItems(sections: NavSection[] = AURORA_NAV_SECTIONS): { label: string; path: string; section: string }[] {
  const results: { label: string; path: string; section: string }[] = [];
  const walk = (items: NavItem[], section: string) => {
    for (const item of items) {
      if (item.path) {
        results.push({ label: item.label, path: item.path, section });
      }
      if (item.children) {
        walk(item.children, section);
      }
    }
  };
  for (const s of sections) {
    walk(s.items, s.title);
  }
  return results;
}
