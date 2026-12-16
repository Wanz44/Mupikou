import React from 'react';
import { Lock, ArrowLeft } from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { ERP_MODULES_META, type ErpAction, type ErpModule } from '../../utils/rbac';

interface CanProps {
  I: ErpAction;
  a: ErpModule;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function Can({ I, a, fallback = null, children }: CanProps) {
  const { can } = useAurora();
  if (!can(I, a)) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
}

export function RouteGuard({
  module,
  children,
}: {
  module: ErpModule | null;
  children: React.ReactNode;
}) {
  const { canRead, activeEmployee, activeRole, navigate, tr } = useAurora();

  if (!module || canRead(module)) {
    return <>{children}</>;
  }

  const modMeta = ERP_MODULES_META.find((m) => m.id === module);
  const modTitle = modMeta ? tr(modMeta.labelEn, modMeta.labelFr) : module;

  return (
    <div className="min-h-[70vh] flex items-center justify-center p-6 bg-[var(--aurora-surface)]">
      <div className="max-w-md w-full rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] p-7 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-full bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            {tr('Module Access Restricted', 'Accès restreint à ce module', 'Acceso restringido al módulo', 'Modulzugriff eingeschränkt')}
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {tr(
              `Your active role (${activeRole.name}) does not hold "${module}:read" permission for ${modTitle}.`,
              `Votre rôle actif (${activeRole.name}) ne dispose pas de la permission « ${module}:read » requise pour accéder à « ${modTitle} ».`,
              `Tu rol activo (${activeRole.name}) no tiene permiso "${module}:read" para ${modTitle}.`,
              `Ihre aktive Rolle (${activeRole.name}) besitzt keine Berechtigung „${module}:read“ für ${modTitle}.`
            )}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {activeEmployee.name} · {activeEmployee.department}
          </p>
        </div>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => navigate('/dashboard/ecommerce')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold hover:opacity-95"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {tr('Return to Dashboard', 'Retour au tableau de bord', 'Volver al panel', 'Zurück zum Dashboard')}
          </button>
        </div>
      </div>
    </div>
  );
}
