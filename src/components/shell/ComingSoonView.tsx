import React from 'react';
import { Clock, ArrowLeft, Lock } from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { getFirstAuthorizedPath } from '../../utils/rbac';

interface ComingSoonViewProps {
  title: string;
}

export function ComingSoonView({ title }: ComingSoonViewProps) {
  const { authUser, navigate, tr } = useAurora();
  const isOwner = authUser?.role === 'owner';
  const fallbackPath = getFirstAuthorizedPath(authUser?.permissions) || '/dashboard/stock';

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto">
      <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-6 sm:p-10 text-center shadow-sm">
        <div className="mx-auto w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 flex items-center justify-center mb-4">
          {isOwner ? <Clock className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
        </div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white mb-2">
          {isOwner
            ? tr('Coming soon', 'Bientôt disponible', 'Próximamente', 'Demnächst verfügbar')
            : tr('Module unavailable', 'Module non disponible', 'Módulo no disponible', 'Modul nicht verfügbar')}
        </h1>
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300 mb-2">{title}</p>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-6 leading-relaxed">
          {isOwner
            ? tr(
                'This module is not yet connected to your database. No simulated data is displayed.',
                "Ce module n'est pas encore connecté à votre base de données. Aucune donnée simulée n'est affichée.",
                'Este módulo aún no está conectado a su base de datos.',
                'Dieses Modul ist noch nicht mit Ihrer Datenbank verbunden.'
              )
            : tr(
                'This module is not yet enabled for your workspace.',
                "Ce module n'est pas encore activé pour votre espace.",
                'Este módulo aún no está habilitado.',
                'Dieses Modul ist noch nicht aktiviert.'
              )}
        </p>
        <button
          type="button"
          onClick={() => navigate(fallbackPath)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs sm:text-sm font-semibold transition-opacity"
        >
          <ArrowLeft className="w-4 h-4" />
          {tr(
            'Back to Stock dashboard',
            'Retour au tableau de bord Stock',
            'Volver al panel de Stock',
            'Zurück zum Stock-Dashboard'
          )}
        </button>
      </div>
    </div>
  );
}
