import React from 'react';
import { AuroraProvider, useAurora } from './context/AuroraContext';
import { AuroraShell } from './components/shell/AuroraShell';
import { ToastViewport } from './components/shell/ToastViewport';
import { PwaStatusBanner } from './components/shell/PwaUpdateBanner';
import { RouteGuard } from './components/auth/Can';
import { getFirstAuthorizedPath, getRequiredModuleForPath } from './utils/rbac';
import { ComingSoonView } from './components/shell/ComingSoonView';
import { EcommerceAdminApp } from './pages/apps/EcommerceAdminApp';
import { EcommerceStoreApp } from './pages/apps/EcommerceStoreApp';
import { CrmApp, ProjectApp, KanbanApp } from './pages/apps/CrmAndProjectApps';
import { HrmApp, InvoiceApp, HiringApp } from './pages/apps/HrmInvoiceHiringApps';
import { ManufacturingApp } from './pages/apps/ManufacturingApp';
import { AccountingApp } from './pages/apps/AccountingApp';
import { ErpAdminRbacApp } from './pages/apps/ErpAdminRbacApp';
import { SuperAdminCompaniesPage } from './pages/apps/SuperAdminCompaniesPage';
import {
  NeonStockArticlesPage,
  NeonStockDashboardPage,
  NeonStockImportPage,
  NeonStockInventoryPage,
  NeonStockMovementsPage,
  NeonStockWarehousesPage,
} from './pages/apps/NeonStockPages';
import {
  EmailApp,
  ChatApp,
  CalendarAndSchedulerApp,
  FileManagerApp,
  SocialAndContentApps,
} from './pages/apps/WorkspaceAndCommsApps';
import {
  AccountSettingsPage,
  NotificationsPage,
  PricingPage,
  FaqPage,
  AuthPage,
  LandingAndDocsPages,
} from './pages/misc/PagesSuite';

function AuroraRouteSwitch() {
  const { currentPath, isAuthenticated, authChecking, authUser, navigate, tr } = useAurora();
  const isAuthRoute = currentPath.startsWith('/authentication/');
  const mustChangePassword = Boolean(isAuthenticated && authUser?.mustChangePassword);
  const path =
    currentPath === '/'
      ? getFirstAuthorizedPath(authUser?.permissions) || '/pages/account'
      : currentPath;

  React.useEffect(() => {
    if (authChecking) return;
    if (!isAuthenticated && !isAuthRoute) {
      navigate('/authentication/default/jwt/login');
      return;
    }
    if (mustChangePassword && currentPath !== '/authentication/default/jwt/set-password') {
      navigate('/authentication/default/jwt/set-password');
      return;
    }
    if (
      currentPath === '/authentication/default/jwt/2FA' ||
      currentPath === '/authentication/default/jwt/sign-up'
    ) {
      navigate('/authentication/default/jwt/login');
    }
  }, [authChecking, isAuthenticated, isAuthRoute, mustChangePassword, currentPath, navigate]);

  if (
    authChecking ||
    (!isAuthenticated && !isAuthRoute) ||
    (mustChangePassword && currentPath !== '/authentication/default/jwt/set-password')
  ) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--aurora-surface-subtle)] text-slate-600 dark:text-slate-300">
        <div
          className="w-8 h-8 rounded-full border-2 border-[var(--aurora-border)] border-t-[var(--aurora-primary)] animate-spin"
          role="status"
          aria-label={tr('Checking session...', 'Vérification de la session...', 'Verificando sesión...', 'Sitzung wird geprüft...')}
        />
        <span className="text-xs font-medium">
          {tr('Checking session...', 'Vérification de la session...', 'Verificando sesión...', 'Sitzung wird geprüft...')}
        </span>
      </div>
    );
  }

  // Standalone Auth & Error 404 routes
  if (isAuthRoute) {
    const mode = currentPath.split('/').pop() || 'login';
    return <AuthPage mode={mode === '2FA' || mode === 'sign-up' ? 'login' : mode} />;
  }
  if (path === '/error/404') {
    return <AuthPage mode="404" />;
  }

  let content: React.ReactNode = <NeonStockDashboardPage />;

  if (path === '/dashboard/ecommerce') content = <NeonStockDashboardPage />;
  else if (path === '/dashboard/stock') content = <NeonStockDashboardPage />;
  else if (path === '/stock/articles') content = <NeonStockArticlesPage />;
  else if (path === '/stock/entrees') content = <NeonStockMovementsPage key="entree" mode="entree" />;
  else if (path === '/stock/sorties') content = <NeonStockMovementsPage key="sortie" mode="sortie" />;
  else if (path === '/stock/inventaire') content = <NeonStockInventoryPage />;
  else if (path === '/stock/entrepots') content = <NeonStockWarehousesPage />;
  else if (path === '/stock/import-excel') content = <NeonStockImportPage />;
  else if (path === '/achats/fournisseurs' || path === '/achats/bons-de-commande') {
    content = <EcommerceAdminApp subRoute="purchase-orders" />;
  } else if (path === '/ventes/commandes') content = <EcommerceAdminApp subRoute="order-list" />;
  else if (path === '/ventes/factures') content = <InvoiceApp subRoute="list" />;
  else if (path === '/ventes/clients') content = <CrmApp subRoute="deals" />;
  else if (path === '/dashboard/project') content = <ComingSoonView title="Tableau de bord Projets" />;
  else if (path === '/dashboard/crm') content = <ComingSoonView title="Tableau de bord CRM" />;
  else if (path === '/dashboard/analytics') content = <ComingSoonView title="Tableau de bord Analytics" />;
  else if (path === '/dashboard/hrm') content = <ComingSoonView title="Tableau de bord RH" />;
  else if (path === '/dashboard/time-tracker') content = <ComingSoonView title="Suivi du temps" />;
  else if (path === '/dashboard/hiring') content = <ComingSoonView title="Tableau de bord Recrutement" />;
  else if (path === '/dashboard/employee') content = <ComingSoonView title="Espace Employé" />;
  else if (path === '/apps/production' || path.startsWith('/apps/production/')) {
    content = (
      <ManufacturingApp
        subRoute={path === '/apps/production' ? 'orders' : path.replace('/apps/production/', '')}
      />
    );
  } else if (path === '/apps/accounting' || path.startsWith('/apps/accounting/')) {
    content = (
      <AccountingApp
        subRoute={path === '/apps/accounting' ? 'treasury' : path.replace('/apps/accounting/', '')}
      />
    );
  } else if (path === '/apps/admin' || path.startsWith('/apps/admin/')) {
    content = (
      <ErpAdminRbacApp
        subRoute={path === '/apps/admin' ? 'rbac' : path.replace('/apps/admin/', '')}
      />
    );
  } else if (path.startsWith('/apps/ecommerce/admin/')) {
    const adminSub = path.replace('/apps/ecommerce/admin/', '');
    if (
      adminSub === 'product-list' ||
      adminSub === 'product-listing' ||
      adminSub === 'add-product' ||
      adminSub === 'edit-product'
    ) {
      content = <NeonStockArticlesPage />;
    } else if (adminSub === 'stock-in') {
      content = <NeonStockMovementsPage key="entree" mode="entree" />;
    } else if (adminSub === 'stock-out') {
      content = <NeonStockMovementsPage key="sortie" mode="sortie" />;
    } else if (adminSub === 'stock-movements' || adminSub === 'stock-inventory') {
      content = <NeonStockInventoryPage />;
    } else if (adminSub === 'warehouses') {
      content = <NeonStockWarehousesPage />;
    } else if (adminSub === 'import-excel') {
      content = <NeonStockImportPage />;
    } else {
      content = <EcommerceAdminApp subRoute={adminSub} />;
    }
  } else if (path.startsWith('/apps/ecommerce/customer/')) {
    const rest = path.replace('/apps/ecommerce/customer/', '');
    const parts = rest.split('/');
    content = <EcommerceStoreApp subRoute={parts[0]} paramId={parts[1]} />;
  } else if (path.startsWith('/apps/crm/')) {
    content = <CrmApp subRoute={path.replace('/apps/crm/', '')} />;
  } else if (path === '/apps/project' || path.startsWith('/apps/project/')) {
    content = <ProjectApp subRoute={path === '/apps/project' ? '' : path.replace('/apps/project/', '')} />;
  } else if (path.startsWith('/apps/hrm/')) {
    content = <HrmApp subRoute={path.replace('/apps/hrm/', '')} />;
  } else if (path.startsWith('/apps/invoice/')) {
    content = <InvoiceApp subRoute={path.replace('/apps/invoice/', '')} />;
  } else if (path === '/apps/kanban' || path.startsWith('/apps/kanban/')) {
    content = <KanbanApp subRoute={path === '/apps/kanban' ? '' : path.replace('/apps/kanban/', '')} />;
  } else if (path.startsWith('/apps/hiring/')) {
    content = <HiringApp subRoute={path.replace('/apps/hiring/', '')} />;
  } else if (path === '/apps/email' || path.startsWith('/apps/email/')) {
    content = <EmailApp label={path.split('/')[3] || 'inbox'} />;
  } else if (path === '/apps/chat' || path.startsWith('/apps/chat/')) {
    content = <ChatApp />;
  } else if (path === '/apps/calendar') {
    content = <CalendarAndSchedulerApp mode="calendar" />;
  } else if (path === '/apps/scheduler') {
    content = <CalendarAndSchedulerApp mode="scheduler" />;
  } else if (path === '/apps/file-manager' || path.startsWith('/apps/file-manager/')) {
    content = <FileManagerApp />;
  } else if (path === '/apps/social') {
    content = <SocialAndContentApps mode="social" subRoute="" />;
  } else if (path === '/apps/events' || path.startsWith('/apps/events/')) {
    content = <SocialAndContentApps mode="events" subRoute={path === '/apps/events' ? '' : path.replace('/apps/events/', '')} />;
  } else if (path === '/apps/members' || path.startsWith('/apps/members/')) {
    content = <SocialAndContentApps mode="members" subRoute={path === '/apps/members' ? '' : path.replace('/apps/members/', '')} />;
  } else if (path.startsWith('/apps/time-tracker/')) {
    content = <SocialAndContentApps mode="time-tracker" subRoute={path.replace('/apps/time-tracker/', '')} />;
  } else if (path === '/apps/content' || path.startsWith('/apps/content/')) {
    content = <SocialAndContentApps mode="content" subRoute={path === '/apps/content' ? '' : path.replace('/apps/content/', '')} />;
  } else if (path === '/pages/account') {
    content = <AccountSettingsPage />;
  } else if (path === '/pages/notifications') {
    content = <NotificationsPage />;
  } else if (path === '/pages/pricing-column') {
    content = <PricingPage mode="column" />;
  } else if (path === '/pages/pricing-table') {
    content = <PricingPage mode="table" />;
  } else if (path.startsWith('/pages/faq')) {
    content = <FaqPage />;
  } else if (path === '/pages/landing' || path.startsWith('/pages/landing/')) {
    const landingSub = path === '/pages/landing' ? '' : path.replace('/pages/landing/', '');
    content = <LandingAndDocsPages pageType="landing" subRoute={landingSub} />;
  } else if (path === '/pages/starter') {
    content = <LandingAndDocsPages pageType="starter" />;
  } else if (path === '/showcase') {
    content = <LandingAndDocsPages pageType="showcase" />;
  } else if (path.startsWith('/documentation/') || path.startsWith('/component-docs/')) {
    content = <LandingAndDocsPages pageType="docs" subRoute={path.split('/').pop()} />;
  } else {
    content = <AuthPage mode="404" />;
  }

  if (path === '/apps/super-admin/companies' || path.startsWith('/apps/super-admin/')) {
    return (
      <AuroraShell>
        <SuperAdminCompaniesPage />
      </AuroraShell>
    );
  }

  const requiredModule = getRequiredModuleForPath(path);
  return (
    <AuroraShell>
      <RouteGuard module={requiredModule}>{content}</RouteGuard>
    </AuroraShell>
  );
}

export default function App() {
  return (
    <AuroraProvider>
      <AuroraRouteSwitch />
      <PwaStatusBanner />
      <ToastViewport />
    </AuroraProvider>
  );
}
