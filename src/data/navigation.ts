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
      { id: 'achats-fournisseurs', label: 'Fournisseurs', path: '/achats/fournisseurs', icon: 'UsersRound', requiredModule: 'vendors', comingSoon: true },
      { id: 'achats-bons-commande', label: 'Bons de commande', path: '/achats/bons-de-commande', icon: 'ClipboardList', requiredModule: 'vendors', comingSoon: true },
    ],
  },
  {
    id: 'ventes',
    title: 'VENTES',
    items: [
      { id: 'ventes-commandes', label: 'Commandes', path: '/ventes/commandes', icon: 'ShoppingCart', requiredModule: 'sales', comingSoon: true },
      { id: 'ventes-factures', label: 'Factures', path: '/ventes/factures', icon: 'FileText', requiredModule: 'sales', comingSoon: true },
      { id: 'ventes-clients', label: 'Clients (CRM)', path: '/ventes/clients', icon: 'Contact', requiredModule: 'clients', comingSoon: true },
    ],
  },
  {
    id: 'operations',
    title: 'OPÉRATIONS',
    items: [
      { id: 'op-production', label: 'Production', path: '/apps/production/orders', icon: 'Factory', requiredModule: 'production', comingSoon: true },
      { id: 'op-comptabilite', label: 'Comptabilité', path: '/apps/accounting/treasury', icon: 'Landmark', requiredModule: 'accounting', comingSoon: true },
      { id: 'op-rh', label: 'Ressources humaines', path: '/apps/hrm/payroll', icon: 'Users', requiredModule: 'hr', comingSoon: true },
    ],
  },
  {
    id: 'outils',
    title: 'OUTILS',
    items: [
      { id: 'outils-projets', label: 'Projets', path: '/apps/project', icon: 'FolderKanban', requiredModule: 'production', comingSoon: true },
      { id: 'outils-kanban', label: 'Kanban', path: '/apps/kanban', icon: 'Columns3', requiredModule: 'production', comingSoon: true },
      { id: 'outils-calendrier', label: 'Calendrier', path: '/apps/calendar', icon: 'Calendar', comingSoon: true },
      { id: 'outils-email', label: 'E-mail', path: '/apps/email/inbox', icon: 'Mail', requiredModule: 'support', comingSoon: true },
      { id: 'outils-chat', label: 'Chat', path: '/apps/chat', icon: 'MessageSquare', requiredModule: 'support', comingSoon: true },
      { id: 'outils-fichiers', label: 'Fichiers', path: '/apps/file-manager', icon: 'FolderOpen', comingSoon: true },
    ],
  },
  {
    id: 'administration',
    title: 'ADMINISTRATION',
    items: [
      { id: 'adm-users', label: 'Utilisateurs', path: '/apps/admin/users', icon: 'UserCheck', requiredModule: 'admin' },
      { id: 'adm-rbac', label: 'Rôles', path: '/apps/admin/rbac', icon: 'ShieldCheck', requiredModule: 'admin' },
      { id: 'adm-logs', label: "Journal d'audit", path: '/apps/admin/audit-logs', icon: 'History', requiredModule: 'admin', comingSoon: true },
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
