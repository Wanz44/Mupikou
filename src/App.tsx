import React from 'react';
import { AuroraProvider, useAurora } from './context/AuroraContext';
import { AuroraShell } from './components/shell/AuroraShell';
import { RouteGuard } from './components/auth/Can';
import { getRequiredModuleForPath } from './utils/rbac';
import { EcommerceDashboard } from './pages/dashboards/EcommerceDashboard';
import { ProjectDashboard } from './pages/dashboards/ProjectDashboard';
import { CrmDashboard } from './pages/dashboards/CrmDashboard';
import { AnalyticsDashboard } from './pages/dashboards/AnalyticsDashboard';
import {
  HrmDashboard,
  TimeTrackerDashboard,
  HiringDashboard,
  EmployeeDashboard,
} from './pages/dashboards/WorkforceDashboards';
import { EcommerceAdminApp } from './pages/apps/EcommerceAdminApp';
import { EcommerceStoreApp } from './pages/apps/EcommerceStoreApp';
import { CrmApp, ProjectApp, KanbanApp } from './pages/apps/CrmAndProjectApps';
import { HrmApp, InvoiceApp, HiringApp } from './pages/apps/HrmInvoiceHiringApps';
import { ManufacturingApp } from './pages/apps/ManufacturingApp';
import { AccountingApp } from './pages/apps/AccountingApp';
import { ErpAdminRbacApp } from './pages/apps/ErpAdminRbacApp';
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
  const { currentPath } = useAurora();
  const path = currentPath === '/' ? '/dashboard/ecommerce' : currentPath;

  // Standalone Auth & Error 404 routes
  if (path.startsWith('/authentication/')) {
    const mode = path.split('/').pop() || 'login';
    return <AuthPage mode={mode} />;
  }
  if (path === '/error/404') {
    return <AuthPage mode="404" />;
  }

  let content: React.ReactNode = <EcommerceDashboard />;

  if (path === '/dashboard/ecommerce') content = <EcommerceDashboard />;
  else if (path === '/dashboard/project') content = <ProjectDashboard />;
  else if (path === '/dashboard/crm') content = <CrmDashboard />;
  else if (path === '/dashboard/analytics') content = <AnalyticsDashboard />;
  else if (path === '/dashboard/hrm') content = <HrmDashboard />;
  else if (path === '/dashboard/time-tracker') content = <TimeTrackerDashboard />;
  else if (path === '/dashboard/hiring') content = <HiringDashboard />;
  else if (path === '/dashboard/employee') content = <EmployeeDashboard />;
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
    content = <EcommerceAdminApp subRoute={path.replace('/apps/ecommerce/admin/', '')} />;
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
    </AuroraProvider>
  );
}
