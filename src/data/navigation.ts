export interface NavItem {
  id: string;
  label: string;
  path?: string;
  icon?: string;
  badge?: string;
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
      { id: 'dash-ecommerce', label: 'E-commerce', path: '/dashboard/ecommerce', icon: 'ShoppingCart' },
      { id: 'dash-project', label: 'Project', path: '/dashboard/project', icon: 'ClipboardList' },
      { id: 'dash-crm', label: 'CRM', path: '/dashboard/crm', icon: 'PhoneCall' },
      { id: 'dash-analytics', label: 'Analytics', path: '/dashboard/analytics', icon: 'TrendingUp' },
      { id: 'dash-hrm', label: 'HRM', path: '/dashboard/hrm', icon: 'Users' },
      { id: 'dash-time-tracker', label: 'Time Tracker', path: '/dashboard/time-tracker', icon: 'Clock' },
      { id: 'dash-hiring', label: 'Hiring', path: '/dashboard/hiring', icon: 'Briefcase' },
      { id: 'dash-employee', label: 'Employee', path: '/dashboard/employee', icon: 'UserCheck' },
    ],
  },
  {
    id: 'apps',
    title: 'APPS',
    items: [
      {
        id: 'app-ecommerce',
        label: 'E-commerce',
        icon: 'Store',
        children: [
          {
            id: 'ecom-admin',
            label: 'Admin',
            children: [
              { id: 'ecom-admin-listing', label: 'Product Listing', path: '/apps/ecommerce/admin/product-listing' },
              { id: 'ecom-admin-products', label: 'Product List', path: '/apps/ecommerce/admin/product-list' },
              { id: 'ecom-admin-movements', label: 'Stock Movements', path: '/apps/ecommerce/admin/stock-movements', badge: 'New' },
              { id: 'ecom-admin-warehouses', label: 'Warehouses', path: '/apps/ecommerce/admin/warehouses' },
              { id: 'ecom-admin-po', label: 'Purchase Orders', path: '/apps/ecommerce/admin/purchase-orders' },
              { id: 'ecom-admin-orders', label: 'Order List', path: '/apps/ecommerce/admin/order-list' },
              { id: 'ecom-admin-order-detail', label: 'Order Details', path: '/apps/ecommerce/admin/order' },
              { id: 'ecom-admin-create-order', label: 'Create Order', path: '/apps/ecommerce/admin/create-order' },
              { id: 'ecom-admin-refund', label: 'Refund', path: '/apps/ecommerce/admin/refund' },
              { id: 'ecom-admin-invoices', label: 'Invoice List', path: '/apps/ecommerce/admin/invoice-list' },
              { id: 'ecom-admin-invoice', label: 'Invoice', path: '/apps/ecommerce/admin/invoice' },
            ],
          },
          {
            id: 'ecom-customer',
            label: 'Customer',
            children: [
              { id: 'ecom-cust-home', label: 'Homepage', path: '/apps/ecommerce/customer/homepage' },
              { id: 'ecom-cust-products', label: 'Products', path: '/apps/ecommerce/customer/products' },
              { id: 'ecom-cust-detail', label: 'Product Details', path: '/apps/ecommerce/customer/product-details/1' },
              { id: 'ecom-cust-cart', label: 'Cart', path: '/apps/ecommerce/customer/cart' },
              { id: 'ecom-cust-checkout', label: 'Checkout', path: '/apps/ecommerce/customer/checkout' },
              { id: 'ecom-cust-payment', label: 'Payment', path: '/apps/ecommerce/customer/payment' },
              { id: 'ecom-cust-confirm', label: 'Order Confirmation', path: '/apps/ecommerce/customer/order-confirmation' },
              { id: 'ecom-cust-wishlist', label: 'Wishlist', path: '/apps/ecommerce/customer/wishlist' },
              { id: 'ecom-cust-orders', label: 'Order List', path: '/apps/ecommerce/customer/order-list' },
              { id: 'ecom-cust-order-detail', label: 'Order Details', path: '/apps/ecommerce/customer/order-details' },
              { id: 'ecom-cust-track', label: 'Track Order', path: '/apps/ecommerce/customer/order-track' },
              { id: 'ecom-cust-account', label: 'Customer Account', path: '/apps/ecommerce/customer/account' },
            ],
          },
        ],
      },
      {
        id: 'app-crm',
        label: 'CRM',
        icon: 'Contact',
        children: [
          { id: 'crm-deals', label: 'Deals', path: '/apps/crm/deals' },
          { id: 'crm-deal-details', label: 'Deal Details', path: '/apps/crm/deal-details' },
          { id: 'crm-lead-details', label: 'Lead Details', path: '/apps/crm/lead-details' },
          { id: 'crm-add-contact', label: 'Add Contact', path: '/apps/crm/add-contact' },
        ],
      },
      {
        id: 'app-project',
        label: 'Project',
        badge: 'New',
        icon: 'FolderKanban',
        children: [
          { id: 'proj-board', label: 'Project Overview', path: '/apps/project' },
          { id: 'proj-list', label: 'Project List', path: '/apps/project/list' },
          { id: 'proj-create', label: 'Create Project', path: '/apps/project/create' },
          { id: 'proj-team', label: 'Team Member List', path: '/apps/project/team' },
          { id: 'proj-gantt', label: 'Gantt Chart', path: '/apps/project/gantt' },
          { id: 'proj-timeline', label: 'Timeline View', path: '/apps/project/timeline' },
          { id: 'proj-auto', label: 'Automation List', path: '/apps/project/automations' },
          { id: 'proj-table', label: 'Table View', path: '/apps/project/table' },
        ],
      },
      {
        id: 'app-hrm',
        label: 'HRM',
        icon: 'Building2',
        children: [
          { id: 'hrm-payroll-dash', label: 'Payroll Dashboard', path: '/apps/hrm/payroll' },
          { id: 'hrm-payroll-run', label: 'Run Payroll', path: '/apps/hrm/payroll/run' },
          { id: 'hrm-payroll-review', label: 'Payroll Review', path: '/apps/hrm/payroll/review' },
          { id: 'hrm-goals', label: 'Performance Goals', path: '/apps/hrm/performance/goals' },
          { id: 'hrm-new-goal', label: 'New Goal', path: '/apps/hrm/performance/new-goal' },
          { id: 'hrm-appraisals', label: 'Appraisal List', path: '/apps/hrm/performance/appraisals' },
          { id: 'hrm-cycle', label: 'Appraisal Cycle', path: '/apps/hrm/performance/cycle' },
          { id: 'hrm-feedback', label: 'Feedback', path: '/apps/hrm/performance/feedback' },
        ],
      },
      {
        id: 'app-invoice',
        label: 'Invoice',
        icon: 'FileText',
        children: [
          { id: 'inv-list', label: 'Invoice List', path: '/apps/invoice/list' },
          { id: 'inv-create', label: 'Create Invoice', path: '/apps/invoice/create' },
          { id: 'inv-preview', label: 'Invoice Preview', path: '/apps/invoice/preview' },
        ],
      },
      {
        id: 'app-email',
        label: 'E-mail',
        icon: 'Mail',
        children: [
          { id: 'email-inbox', label: 'Inbox', path: '/apps/email/inbox' },
          { id: 'email-starred', label: 'Starred', path: '/apps/email/starred' },
          { id: 'email-sent', label: 'Sent', path: '/apps/email/sent' },
          { id: 'email-drafts', label: 'Drafts', path: '/apps/email/drafts' },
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
        children: [
          { id: 'kanban-board', label: 'Kanban Board', path: '/apps/kanban' },
          { id: 'kanban-boards', label: 'Boards', path: '/apps/kanban/boards' },
          { id: 'kanban-create', label: 'Create Board', path: '/apps/kanban/create' },
        ],
      },
      {
        id: 'app-time-tracker',
        label: 'Time Tracker',
        icon: 'Timer',
        children: [
          { id: 'tt-sheets', label: 'Time Sheets', path: '/apps/time-tracker/timesheets' },
          { id: 'tt-screens', label: 'Screenshots', path: '/apps/time-tracker/screenshots' },
          { id: 'tt-apps', label: 'Apps & Sites', path: '/apps/time-tracker/apps-sites' },
          { id: 'tt-report', label: 'Report', path: '/apps/time-tracker/report' },
        ],
      },
      {
        id: 'app-hiring',
        label: 'Hiring',
        icon: 'UserPlus',
        children: [
          { id: 'hir-openings', label: 'Job Openings', path: '/apps/hiring/admin/openings' },
          { id: 'hir-pipeline', label: 'Hiring Pipeline', path: '/apps/hiring/admin/pipeline' },
          { id: 'hir-new', label: 'New Opening', path: '/apps/hiring/admin/new-opening' },
          { id: 'hir-candidate', label: 'Candidate Details', path: '/apps/hiring/admin/candidate-details' },
          { id: 'hir-jobs', label: 'Candidate Job List', path: '/apps/hiring/candidate/jobs' },
          { id: 'hir-apply', label: 'Job Application', path: '/apps/hiring/candidate/apply' },
        ],
      },
      {
        id: 'app-member',
        label: 'Member',
        icon: 'UsersRound',
        children: [
          { id: 'mem-list', label: 'Member List', path: '/apps/members' },
          { id: 'mem-profile', label: 'Member Profile', path: '/apps/members/profile' },
          { id: 'mem-new', label: 'New Member', path: '/apps/members/new' },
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
      { id: 'app-chat', label: 'Chat', path: '/apps/chat', icon: 'MessageSquare' },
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
