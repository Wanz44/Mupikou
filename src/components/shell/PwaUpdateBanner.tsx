import React from 'react';
import { RefreshCw, WifiOff, X } from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { useServiceWorkerUpdate } from '../../utils/pwa';

export function PwaStatusBanner() {
  const { syncState, tr } = useAurora();
  const { updateAvailable, pendingReloadAfterBlur, applyUpdate, dismissUpdate } =
    useServiceWorkerUpdate();

  const isOffline = !syncState.isOnline;

  return (
    <>
      {isOffline && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 sm:right-auto z-[85] max-w-sm flex items-start gap-2.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/95 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:text-amber-100 shadow-lg backdrop-blur-sm"
        >
          <WifiOff className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <div className="leading-relaxed">
            {tr(
              'Offline — Stock entries cannot be saved until you reconnect.',
              'Hors connexion — Aucune saisie de stock ne peut être enregistrée sans connexion.'
            )}
          </div>
        </div>
      )}

      {updateAvailable && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed ${isOffline ? 'bottom-20' : 'bottom-4'} left-4 right-4 sm:right-auto z-[86] max-w-sm flex items-center gap-3 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-[var(--aurora-surface)] px-3.5 py-3 text-xs shadow-xl`}
        >
          <RefreshCw className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <div className="flex-1 min-w-0">
            <div className="font-semibold text-slate-900 dark:text-white">
              {tr('New version available', 'Nouvelle version disponible')}
            </div>
            {pendingReloadAfterBlur && (
              <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
                {tr(
                  'Waiting until you finish editing to reload.',
                  'Mise à jour différée pendant votre saisie.'
                )}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={applyUpdate}
            className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
          >
            {tr('Update', 'Mettre à jour')}
          </button>
          <button
            type="button"
            onClick={dismissUpdate}
            aria-label={tr('Later', 'Plus tard')}
            className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </>
  );
}
