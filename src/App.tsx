import React from 'react';
import { AuroraProvider, useAurora } from './context/AuroraContext';
import { AuroraShell } from './components/shell/AuroraShell';
import { ToastViewport } from './components/shell/ToastViewport';
import { GlobalDialog } from './components/shell/GlobalDialog';
import { PwaStatusBanner } from './components/shell/PwaUpdateBanner';
import { RouteGuard } from './components/auth/Can';
import { getFirstAuthorizedPath, getRequiredModuleForPath } from './utils/rbac';
import { ComingSoonView } from './components/shell/ComingSoonView';
import { EcommerceAdminApp } from './pages/apps/EcommerceAdminApp';
import { ErpAdminRbacApp } from './pages/apps/ErpAdminRbacApp';
import { SuperAdminCompaniesPage } from './pages/apps/SuperAdminCompaniesPage';
import { NeonErpResourcePage } from './pages/apps/NeonErpResourcePage';
import { NeonErpDocumentsPage } from './pages/apps/NeonErpDocumentsPage';
import { NeonProductionPage } from './pages/apps/NeonProductionPage';
import { NeonAccountingPage } from './pages/apps/NeonAccountingPage';
import { NeonHrSuitePage } from './pages/apps/NeonHrSuitePage';
import { NeonProjectsSuitePage } from './pages/apps/NeonProjectsSuitePage';
import { NeonEventsSuitePage } from './pages/apps/NeonEventsSuitePage';
import { NeonChatPage } from './pages/apps/NeonChatPage';
import { NeonPublicationsPage } from './pages/apps/NeonPublicationsPage';
import { NeonNotificationsPage } from './pages/apps/NeonNotificationsPage';
import { NeonMembersPage } from './pages/apps/NeonMembersPage';
import {
  NeonAnalyticsDashboardPage,
  NeonCrmDashboardPage,
  NeonEmployeeDashboardPage,
  NeonHiringDashboardPage,
  NeonHrDashboardPage,
  NeonProjectDashboardPage,
  NeonTimeDashboardPage,
} from './pages/apps/NeonDashboardsPage';
import {
  NeonStockArticlesPage,
  NeonStockDashboardPage,
  NeonStockImportPage,
  NeonStockInventoryPage,
  NeonStockMovementsPage,
  NeonStockWarehousesPage,
} from './pages/apps/NeonStockPages';
import {
  AccountSettingsPage,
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
  else if (path === '/achats/fournisseurs') {
    content = (
      <NeonErpResourcePage
        key="fournisseurs"
        resource="fournisseurs"
        title="Fournisseurs"
        subtitle="Données issues en direct de Neon (schéma erp)."
        module="vendors"
      />
    );
  } else if (path === '/achats/bons-de-commande') {
    content = (
      <NeonErpDocumentsPage
        key="bons_commande"
        resource="bons_commande"
        title="Bons de commande"
        subtitle="Totaux calculés côté serveur à partir des lignes (erp.lignes). Réception unique en stock."
        module="vendors"
      />
    );
  } else if (path === '/ventes/commandes') {
    content = (
      <NeonErpDocumentsPage
        key="commandes"
        resource="commandes"
        title="Commandes"
        subtitle="Totaux calculés côté serveur à partir des lignes (erp.lignes), regroupés par devise."
        module="sales"
      />
    );
  } else if (path === '/ventes/factures') {
    content = (
      <NeonErpDocumentsPage
        key="factures"
        resource="factures"
        title="Factures"
        subtitle="Totaux calculés côté serveur à partir des lignes (erp.lignes), regroupés par devise."
        module="sales"
      />
    );
  } else if (path === '/ventes/remboursements') {
    content = (
      <NeonErpDocumentsPage
        key="remboursements"
        resource="remboursements"
        title="Remboursements"
        subtitle="Suivi des factures et commandes remboursées (schéma erp)."
        module="sales"
      />
    );
  } else if (path === '/ventes/clients') {
    content = (
      <NeonErpResourcePage
        key="clients"
        resource="clients"
        title="Clients"
        subtitle="Données issues en direct de Neon (schéma erp)."
        module="clients"
      />
    );
  } else if (path === '/ventes/opportunites') {
    content = (
      <NeonErpResourcePage
        key="opportunites"
        resource="opportunites"
        title="CRM — Opportunités"
        subtitle="Données issues en direct de Neon (erp.opportunites)."
        module="clients"
      />
    );
  } else if (path === '/dashboard/project') content = <NeonProjectDashboardPage />;
  else if (path === '/dashboard/crm') content = <NeonCrmDashboardPage />;
  else if (path === '/dashboard/analytics') content = <NeonAnalyticsDashboardPage />;
  else if (path === '/dashboard/hrm') content = <NeonHrDashboardPage />;
  else if (path === '/dashboard/time-tracker') content = <NeonTimeDashboardPage />;
  else if (path === '/dashboard/hiring') content = <NeonHiringDashboardPage />;
  else if (path === '/dashboard/employee') content = <NeonEmployeeDashboardPage />;
  else if (path === '/apps/production' || path.startsWith('/apps/production/')) {
    content = <NeonProductionPage />;
  } else if (path === '/apps/accounting' || path.startsWith('/apps/accounting/')) {
    content = <NeonAccountingPage />;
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
    } else if (adminSub === 'purchase-orders') {
      content = (
        <NeonErpDocumentsPage
          key="bons_commande"
          resource="bons_commande"
          title="Bons de commande"
          subtitle="Totaux calculés côté serveur à partir des lignes (erp.lignes). Réception unique en stock."
          module="vendors"
        />
      );
    } else if (adminSub === 'order-list' || adminSub === 'order' || adminSub === 'create-order') {
      content = (
        <NeonErpDocumentsPage
          key="commandes"
          resource="commandes"
          title="Commandes"
          subtitle="Totaux calculés côté serveur à partir des lignes (erp.lignes), regroupés par devise."
          module="sales"
        />
      );
    } else if (adminSub === 'invoice-list' || adminSub === 'invoice') {
      content = (
        <NeonErpDocumentsPage
          key="factures"
          resource="factures"
          title="Factures"
          subtitle="Totaux calculés côté serveur à partir des lignes (erp.lignes), regroupés par devise."
          module="sales"
        />
      );
    } else if (adminSub === 'refund') {
      content = (
        <NeonErpDocumentsPage
          key="remboursements"
          resource="remboursements"
          title="Remboursements"
          subtitle="Suivi des factures et commandes remboursées (schéma erp)."
          module="sales"
        />
      );
    } else {
      content = <EcommerceAdminApp subRoute={adminSub} />;
    }
  } else if (path === '/apps/ecommerce/customer' || path.startsWith('/apps/ecommerce/customer/')) {
    content = <ComingSoonView title="Boutique client" />;
  } else if (path.startsWith('/apps/crm/')) {
    const crmSub = path.replace('/apps/crm/', '');
    if (crmSub === 'deals' || crmSub.startsWith('deals/')) {
      content = (
        <NeonErpResourcePage
          key="opportunites"
          resource="opportunites"
          title="CRM — Opportunités"
          subtitle="Données issues en direct de Neon (erp.opportunites)."
          module="clients"
        />
      );
    } else {
      content = (
        <NeonErpResourcePage
          key="clients"
          resource="clients"
          title="Clients"
          subtitle="Données issues en direct de Neon (schéma erp)."
          module="clients"
        />
      );
    }
  } else if (path === '/apps/project' || path.startsWith('/apps/project/')) {
    content = <NeonProjectsSuitePage defaultTab="projets" />;
  } else if (path === '/apps/hrm' || path.startsWith('/apps/hrm/')) {
    const hrSub = path === '/apps/hrm' ? '' : path.replace('/apps/hrm/', '');
    content = (
      <NeonHrSuitePage
        defaultTab={hrSub.startsWith('employee') ? 'employes' : 'paies'}
      />
    );
  } else if (path.startsWith('/apps/invoice/')) {
    content = (
      <NeonErpDocumentsPage
        key="factures"
        resource="factures"
        title="Factures"
        subtitle="Totaux calculés côté serveur à partir des lignes (erp.lignes), regroupés par devise."
        module="sales"
      />
    );
  } else if (path === '/apps/kanban' || path.startsWith('/apps/kanban/')) {
    content = <NeonProjectsSuitePage defaultTab="kanban" />;
  } else if (path === '/apps/hiring' || path.startsWith('/apps/hiring/')) {
    const hiringSub = path === '/apps/hiring' ? '' : path.replace('/apps/hiring/', '');
    content = (
      <NeonHrSuitePage
        defaultTab={
          hiringSub.startsWith('candidate') || hiringSub.startsWith('application')
            ? 'candidatures'
            : 'offres_emploi'
        }
      />
    );
  } else if (path === '/apps/email' || path.startsWith('/apps/email/')) {
    content = <ComingSoonView title="E-mail" />;
  } else if (path === '/apps/chat' || path.startsWith('/apps/chat/')) {
    content = <NeonChatPage />;
  } else if (path === '/apps/calendar' || path.startsWith('/apps/calendar/')) {
    content = <NeonEventsSuitePage defaultTab="calendrier" />;
  } else if (path === '/apps/scheduler' || path.startsWith('/apps/scheduler/')) {
    content = <NeonEventsSuitePage defaultTab="planificateur" />;
  } else if (path === '/apps/file-manager' || path.startsWith('/apps/file-manager/')) {
    content = <ComingSoonView title="Fichiers" />;
  } else if (path === '/apps/social' || path.startsWith('/apps/social/')) {
    content = <NeonPublicationsPage defaultTab="social" />;
  } else if (path === '/apps/events' || path.startsWith('/apps/events/')) {
    content = <NeonEventsSuitePage defaultTab="evenements" />;
  } else if (path === '/apps/members' || path.startsWith('/apps/members/')) {
    content = <NeonMembersPage />;
  } else if (path === '/apps/time-tracker' || path.startsWith('/apps/time-tracker/')) {
    content = <NeonProjectsSuitePage defaultTab="temps" />;
  } else if (path === '/apps/content' || path.startsWith('/apps/content/')) {
    content = <NeonPublicationsPage defaultTab="contenu" />;
  } else if (path === '/pages/account') {
    content = <AccountSettingsPage />;
  } else if (path === '/pages/notifications') {
    content = <NeonNotificationsPage />;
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
      <GlobalDialog />
    </AuroraProvider>
  );
}
