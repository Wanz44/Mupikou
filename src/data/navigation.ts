import type { ErpModule } from '../utils/rbac';

export interface NavItem {
  id: string;
  label: string;
  path?: string;
  icon?: string;
  badge?: string;
  requiredModule?: ErpModule;
  children?: NavItem[];
}

export interface NavSection {
  id: string;
  title: string;
  items: NavItem[];
}

export const AURORA_NAV_SECTIONS: NavSection[] = [
  {
    id: 'homepage',
    title: 'HOMEPAGE',
    items: [
      { id: 'dash-ecommerce', label: 'E-commerce', path: '/dashboard/ecommerce', icon: 'ShoppingCart', requiredModule: 'dashboard' },
      { id: 'dash-project', label: 'Project', path: '/dashboard/project', icon: 'ClipboardList', requiredModule: 'production' },
      { id: 'dash-crm', label: 'CRM', path: '/dashboard/crm', icon: 'PhoneCall', requiredModule: 'clients' },
      { id: 'dash-analytics', label: 'Analytics', path: '/dashboard/analytics', icon: 'TrendingUp', requiredModule: 'analytics' },
      { id: 'dash-hrm', label: 'HRM', path: '/dashboard/hrm', icon: 'Users', requiredModule: 'hr' },
      { id: 'dash-time-tracker', label: 'Time Tracker', path: '/dashboard/time-tracker', icon: 'Clock', requiredModule: 'hr' },
      { id: 'dash-hiring', label: 'Hiring', path: '/dashboard/hiring', icon: 'Briefcase', requiredModule: 'hr' },
      { id: 'dash-employee', label: 'Employee', path: '/dashboard/employee', icon: 'UserCheck', requiredModule: 'hr' },
    ],
  },
  {
    id: 'apps',
    title: 'APPS',
    items: [
      {
        id: 'app-production',
        label: 'Manufacturing',
        badge: 'ERP',
        icon: 'Factory',
        requiredModule: 'production',
        children: [
          { id: 'prod-orders', label: 'Manufacturing Orders', path: '/apps/production/orders', requiredModule: 'production' },
          { id: 'prod-bom', label: 'Bills of Materials', path: '/apps/production/bom', requiredModule: 'production' },
          { id: 'prod-workcenters', label: 'Workcenters', path: '/apps/production/workcenters', requiredModule: 'production' },
        ],
      },
      {
        id: 'app-accounting',
        label: 'Accounting',
        badge: 'ERP',
        icon: 'Landmark',
        requiredModule: 'accounting',
        children: [
          { id: 'acc-treasury', label: 'Treasury & Ledger', path: '/apps/accounting/treasury', requiredModule: 'accounting' },
          { id: 'acc-expenses', label: 'Expense Reports', path: '/apps/accounting/expenses', requiredModule: 'accounting' },
          { id: 'acc-reconciliation', label: 'Bank Reconciliation', path: '/apps/accounting/reconciliation', requiredModule: 'accounting' },
        ],
      },
      {
        id: 'app-admin-rbac',
        label: 'Administration',
        badge: 'RBAC',
        icon: 'ShieldCheck',
        requiredModule: 'admin',
        children: [
          { id: 'adm-rbac', label: 'RBAC Matrix', path: '/apps/admin/rbac', requiredModule: 'admin' },
          { id: 'adm-users', label: 'Employees & Roles', path: '/apps/admin/users', requiredModule: 'admin' },
          { id: 'adm-logs', label: 'Audit Logs', path: '/apps/admin/audit-logs', requiredModule: 'admin' },
        ],
      },
      {
        id: 'app-ecommerce',
        label: 'E-commerce',
        icon: 'Store',
        children: [
          {
            id: 'ecom-admin',
            label: 'Admin',
            children: [
              { id: 'ecom-admin-listing', label: 'Product Listing', path: '/apps/ecommerce/admin/product-listing', requiredModule: 'products' },
              { id: 'ecom-admin-products', label: 'Product List', path: '/apps/ecommerce/admin/product-list', requiredModule: 'products' },
              { id: 'ecom-admin-movements', label: 'Stock Movements', path: '/apps/ecommerce/admin/stock-movements', badge: 'New', requiredModule: 'products' },
              { id: 'ecom-admin-warehouses', label: 'Warehouses', path: '/apps/ecommerce/admin/warehouses', requiredModule: 'products' },
              { id: 'ecom-admin-po', label: 'Purchase Orders', path: '/apps/ecommerce/admin/purchase-orders', requiredModule: 'vendors' },
              { id: 'ecom-admin-orders', label: 'Order List', path: '/apps/ecommerce/admin/order-list', requiredModule: 'sales' },
              { id: 'ecom-admin-order-detail', label: 'Order Details', path: '/apps/ecommerce/admin/order', requiredModule: 'sales' },
              { id: 'ecom-admin-create-order', label: 'Create Order', path: '/apps/ecommerce/admin/create-order', requiredModule: 'sales' },
              { id: 'ecom-admin-refund', label: 'Refund', path: '/apps/ecommerce/admin/refund', requiredModule: 'sales' },
              { id: 'ecom-admin-invoices', label: 'Invoice List', path: '/apps/ecommerce/admin/invoice-list', requiredModule: 'sales' },
              { id: 'ecom-admin-invoice', label: 'Invoice', path: '/apps/ecommerce/admin/invoice', requiredModule: 'sales' },
            ],
          },
          {
            id: 'ecom-customer',
            label: 'Customer',
            requiredModule: 'marketplace',
            children: [
              { id: 'ecom-cust-home', label: 'Homepage', path: '/apps/ecommerce/customer/homepage', requiredModule: 'marketplace' },
              { id: 'ecom-cust-products', label: 'Products', path: '/apps/ecommerce/customer/products', requiredModule: 'marketplace' },
              { id: 'ecom-cust-detail', label: 'Product Details', path: '/apps/ecommerce/customer/product-details/1', requiredModule: 'marketplace' },
              { id: 'ecom-cust-cart', label: 'Cart', path: '/apps/ecommerce/customer/cart', requiredModule: 'marketplace' },
              { id: 'ecom-cust-checkout', label: 'Checkout', path: '/apps/ecommerce/customer/checkout', requiredModule: 'marketplace' },
              { id: 'ecom-cust-payment', label: 'Payment', path: '/apps/ecommerce/customer/payment', requiredModule: 'marketplace' },
              { id: 'ecom-cust-confirm', label: 'Order Confirmation', path: '/apps/ecommerce/customer/order-confirmation', requiredModule: 'marketplace' },
              { id: 'ecom-cust-wishlist', label: 'Wishlist', path: '/apps/ecommerce/customer/wishlist', requiredModule: 'marketplace' },
              { id: 'ecom-cust-orders', label: 'Order List', path: '/apps/ecommerce/customer/order-list', requiredModule: 'marketplace' },
              { id: 'ecom-cust-order-detail', label: 'Order Details', path: '/apps/ecommerce/customer/order-details', requiredModule: 'marketplace' },
              { id: 'ecom-cust-track', label: 'Track Order', path: '/apps/ecommerce/customer/order-track', requiredModule: 'marketplace' },
              { id: 'ecom-cust-account', label: 'Customer Account', path: '/apps/ecommerce/customer/account', requiredModule: 'marketplace' },
            ],
          },
        ],
      },
      {
        id: 'app-crm',
        label: 'CRM',
        icon: 'Contact',
        requiredModule: 'clients',
        children: [
          { id: 'crm-deals', label: 'Deals', path: '/apps/crm/deals', requiredModule: 'clients' },
          { id: 'crm-deal-details', label: 'Deal Details', path: '/apps/crm/deal-details', requiredModule: 'clients' },
          { id: 'crm-lead-details', label: 'Lead Details', path: '/apps/crm/lead-details', requiredModule: 'clients' },
          { id: 'crm-add-contact', label: 'Add Contact', path: '/apps/crm/add-contact', requiredModule: 'clients' },
        ],
      },
      {
        id: 'app-project',
        label: 'Project',
        badge: 'New',
        icon: 'FolderKanban',
        requiredModule: 'production',
        children: [
          { id: 'proj-board', label: 'Project Overview', path: '/apps/project', requiredModule: 'production' },
          { id: 'proj-list', label: 'Project List', path: '/apps/project/list', requiredModule: 'production' },
          { id: 'proj-create', label: 'Create Project', path: '/apps/project/create', requiredModule: 'production' },
          { id: 'proj-team', label: 'Team Member List', path: '/apps/project/team', requiredModule: 'production' },
          { id: 'proj-gantt', label: 'Gantt Chart', path: '/apps/project/gantt', requiredModule: 'production' },
          { id: 'proj-timeline', label: 'Timeline View', path: '/apps/project/timeline', requiredModule: 'production' },
          { id: 'proj-auto', label: 'Automation List', path: '/apps/project/automations', requiredModule: 'production' },
          { id: 'proj-table', label: 'Table View', path: '/apps/project/table', requiredModule: 'production' },
        ],
      },
      {
        id: 'app-hrm',
        label: 'HRM',
        icon: 'Building2',
        requiredModule: 'hr',
        children: [
          { id: 'hrm-payroll-dash', label: 'Payroll Dashboard', path: '/apps/hrm/payroll', requiredModule: 'hr' },
          { id: 'hrm-payroll-run', label: 'Run Payroll', path: '/apps/hrm/payroll/run', requiredModule: 'hr' },
          { id: 'hrm-payroll-review', label: 'Payroll Review', path: '/apps/hrm/payroll/review', requiredModule: 'hr' },
          { id: 'hrm-goals', label: 'Performance Goals', path: '/apps/hrm/performance/goals', requiredModule: 'hr' },
          { id: 'hrm-new-goal', label: 'New Goal', path: '/apps/hrm/performance/new-goal', requiredModule: 'hr' },
          { id: 'hrm-appraisals', label: 'Appraisal List', path: '/apps/hrm/performance/appraisals', requiredModule: 'hr' },
          { id: 'hrm-cycle', label: 'Appraisal Cycle', path: '/apps/hrm/performance/cycle', requiredModule: 'hr' },
          { id: 'hrm-feedback', label: 'Feedback', path: '/apps/hrm/performance/feedback', requiredModule: 'hr' },
        ],
      },
      {
        id: 'app-invoice',
        label: 'Invoice',
        icon: 'FileText',
        requiredModule: 'sales',
        children: [
          { id: 'inv-list', label: 'Invoice List', path: '/apps/invoice/list', requiredModule: 'sales' },
          { id: 'inv-create', label: 'Create Invoice', path: '/apps/invoice/create', requiredModule: 'sales' },
          { id: 'inv-preview', label: 'Invoice Preview', path: '/apps/invoice/preview', requiredModule: 'sales' },
        ],
      },
      {
        id: 'app-email',
        label: 'E-mail',
        icon: 'Mail',
        requiredModule: 'support',
        children: [
          { id: 'email-inbox', label: 'Inbox', path: '/apps/email/inbox', requiredModule: 'support' },
          { id: 'email-starred', label: 'Starred', path: '/apps/email/starred', requiredModule: 'support' },
          { id: 'email-sent', label: 'Sent', path: '/apps/email/sent', requiredModule: 'support' },
          { id: 'email-drafts', label: 'Drafts', path: '/apps/email/drafts', requiredModule: 'support' },
        ],
      },
      {
        id: 'app-events',
        label: 'Events',
        icon: 'CalendarCheck',
        children: [
          { id: 'events-detail', label: 'Event Detail', path: '/apps/events' },
          { id: 'events-create', label: 'Create Event', path: '/apps/events/create' },
        ],
      },
      {
        id: 'app-kanban',
        label: 'Kanban',
        icon: 'Columns3',
        requiredModule: 'production',
        children: [
          { id: 'kanban-board', label: 'Kanban Board', path: '/apps/kanban', requiredModule: 'production' },
          { id: 'kanban-boards', label: 'Boards', path: '/apps/kanban/boards', requiredModule: 'production' },
          { id: 'kanban-create', label: 'Create Board', path: '/apps/kanban/create', requiredModule: 'production' },
        ],
      },
      {
        id: 'app-time-tracker',
        label: 'Time Tracker',
        icon: 'Timer',
        requiredModule: 'hr',
        children: [
          { id: 'tt-sheets', label: 'Time Sheets', path: '/apps/time-tracker/timesheets', requiredModule: 'hr' },
          { id: 'tt-screens', label: 'Screenshots', path: '/apps/time-tracker/screenshots', requiredModule: 'hr' },
          { id: 'tt-apps', label: 'Apps & Sites', path: '/apps/time-tracker/apps-sites', requiredModule: 'hr' },
          { id: 'tt-report', label: 'Report', path: '/apps/time-tracker/report', requiredModule: 'hr' },
        ],
      },
      {
        id: 'app-hiring',
        label: 'Hiring',
        icon: 'UserPlus',
        requiredModule: 'hr',
        children: [
          { id: 'hir-openings', label: 'Job Openings', path: '/apps/hiring/admin/openings', requiredModule: 'hr' },
          { id: 'hir-pipeline', label: 'Hiring Pipeline', path: '/apps/hiring/admin/pipeline', requiredModule: 'hr' },
          { id: 'hir-new', label: 'New Opening', path: '/apps/hiring/admin/new-opening', requiredModule: 'hr' },
          { id: 'hir-candidate', label: 'Candidate Details', path: '/apps/hiring/admin/candidate-details', requiredModule: 'hr' },
          { id: 'hir-jobs', label: 'Candidate Job List', path: '/apps/hiring/candidate/jobs', requiredModule: 'hr' },
          { id: 'hir-apply', label: 'Job Application', path: '/apps/hiring/candidate/apply', requiredModule: 'hr' },
        ],
      },
      {
        id: 'app-member',
        label: 'Member',
        icon: 'UsersRound',
        requiredModule: 'hr',
        children: [
          { id: 'mem-list', label: 'Member List', path: '/apps/members', requiredModule: 'hr' },
          { id: 'mem-profile', label: 'Member Profile', path: '/apps/members/profile', requiredModule: 'hr' },
          { id: 'mem-new', label: 'New Member', path: '/apps/members/new', requiredModule: 'hr' },
        ],
      },
      {
        id: 'app-content',
        label: 'Content',
        icon: 'Newspaper',
        children: [
          { id: 'cnt-hub', label: 'Content Hub', path: '/apps/content' },
          { id: 'cnt-topics', label: 'Topics', path: '/apps/content/topics' },
          { id: 'cnt-blog', label: 'Blog Details', path: '/apps/content/blog/1' },
          { id: 'cnt-video', label: 'Video Details', path: '/apps/content/video/1' },
          { id: 'cnt-podcast', label: 'Podcast Details', path: '/apps/content/podcast/1' },
          { id: 'cnt-create', label: 'Create Blog', path: '/apps/content/create-blog' },
          { id: 'cnt-upload', label: 'Upload Media', path: '/apps/content/upload' },
        ],
      },
      { id: 'app-chat', label: 'Chat', path: '/apps/chat', icon: 'MessageSquare', requiredModule: 'support' },
      { id: 'app-social', label: 'Social', path: '/apps/social', icon: 'Share2' },
      { id: 'app-file-manager', label: 'File manager', path: '/apps/file-manager', icon: 'FolderOpen' },
      { id: 'app-calendar', label: 'Calendar', path: '/apps/calendar', icon: 'Calendar' },
      { id: 'app-scheduler', label: 'Scheduler', path: '/apps/scheduler', icon: 'CalendarRange' },
    ],
  },
  {
    id: 'pages',
    title: 'PAGES',
    items: [
      {
        id: 'page-landing',
        label: 'Landing',
        icon: 'Globe',
        children: [
          { id: 'land-home', label: 'Homepage', path: '/pages/landing' },
          { id: 'land-about', label: 'About Us', path: '/pages/landing/about' },
          { id: 'land-contact', label: 'Contact', path: '/pages/landing/contact' },
          { id: 'land-faq', label: 'Landing FAQ', path: '/pages/landing/faq' },
          { id: 'land-maint', label: 'Maintenance', path: '/pages/landing/maintenance' },
        ],
      },
      { id: 'page-starter', label: 'Starter', path: '/pages/starter', icon: 'LayoutTemplate' },
      { id: 'page-account', label: 'Account', path: '/pages/account', icon: 'Settings' },
      { id: 'page-notifications', label: 'Notifications', path: '/pages/notifications', icon: 'Bell' },
      {
        id: 'page-auth',
        label: 'Authentication',
        icon: 'ShieldCheck',
        children: [
          { id: 'auth-login', label: 'Login', path: '/authentication/default/jwt/login' },
          { id: 'auth-signup', label: 'Sign up', path: '/authentication/default/jwt/sign-up' },
          { id: 'auth-forgot', label: 'Forgot password', path: '/authentication/default/jwt/forgot-password' },
          { id: 'auth-2fa', label: '2FA', path: '/authentication/default/jwt/2FA' },
          { id: 'auth-set-pass', label: 'Set password', path: '/authentication/default/jwt/set-password' },
        ],
      },
      { id: 'page-404', label: 'Error 404', path: '/error/404', icon: 'AlertTriangle' },
    ],
  },
  {
    id: 'misc',
    title: 'MISC',
    items: [
      {
        id: 'misc-pricing',
        label: 'Pricing',
        icon: 'Tag',
        children: [
          { id: 'price-col', label: 'Pricing Column', path: '/pages/pricing-column' },
          { id: 'price-table', label: 'Pricing Table', path: '/pages/pricing-table' },
        ],
      },
      { id: 'misc-faq', label: 'FAQ', path: '/pages/faq', icon: 'HelpCircle' },
      {
        id: 'misc-multilevel',
        label: 'Multi level',
        icon: 'Layers',
        children: [
          { id: 'ml-2-1', label: 'Level two (1)', path: '/pages/starter?lvl=2-1' },
          {
            id: 'ml-2-2',
            label: 'Level two (2)',
            children: [
              { id: 'ml-3-1', label: 'Level three (1)', path: '/pages/starter?lvl=3-1' },
              { id: 'ml-3-2', label: 'Level three (2)', path: '/pages/starter?lvl=3-2' },
              { id: 'ml-3-3', label: 'Level three (3)', path: '/pages/starter?lvl=3-3' },
            ],
          },
        ],
      },
      { id: 'misc-showcase', label: 'Showcase', path: '/showcase', icon: 'Sparkles' },
    ],
  },
  {
    id: 'docs',
    title: 'DOCS',
    items: [
      {
        id: 'docs-guide',
        label: 'Guide',
        icon: 'BookOpen',
        children: [
          { id: 'doc-intro', label: 'Introduction', path: '/documentation/introduction' },
          { id: 'doc-start', label: 'Getting Started', path: '/documentation/getting-started' },
          { id: 'doc-theme', label: 'Theming', path: '/documentation/theming' },
          { id: 'doc-routing', label: 'Routing', path: '/documentation/routing' },
        ],
      },
      {
        id: 'docs-components',
        label: 'Components',
        icon: 'Component',
        children: [
          { id: 'comp-table', label: 'Data Table', path: '/component-docs/data-table', badge: 'New' },
          { id: 'comp-charts', label: 'Charts', path: '/component-docs/echarts' },
          { id: 'comp-datepicker', label: 'Date Range Picker', path: '/component-docs/date-range-picker' },
          { id: 'comp-org', label: 'Organization Chart', path: '/component-docs/org-chart' },
        ],
      },
      { id: 'docs-changelog', label: 'Changelog', path: '/documentation/changelog', icon: 'History' },
      { id: 'docs-migration', label: 'Migration', path: '/documentation/migration', icon: 'GitBranch' },
    ],
  },
];

export function filterNavSectionsByPermission(
  sections: NavSection[],
  canRead: (module: ErpModule) => boolean
): NavSection[] {
  const filterItems = (items: NavItem[]): NavItem[] => {
    const out: NavItem[] = [];
    for (const item of items) {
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
