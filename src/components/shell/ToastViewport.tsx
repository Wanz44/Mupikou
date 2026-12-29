import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Loader2, X } from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';

export function ToastViewport() {
  const { toasts, dismissToast, tr } = useAurora();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-4 inset-x-4 sm:top-auto sm:bottom-5 sm:right-5 sm:left-auto z-[90] flex flex-col gap-2.5 sm:w-full sm:max-w-sm pointer-events-none"
    >
      {toasts.map((toast) => {
        const isError = toast.type === 'error';
        const isWarning = toast.type === 'warning';
        const isLoading = toast.type === 'loading';
        const Icon = isError
          ? AlertCircle
          : isWarning
            ? AlertTriangle
            : isLoading
              ? Loader2
              : CheckCircle2;

        const styleClass = isError
          ? 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/95 text-rose-900 dark:text-rose-100'
          : isWarning
            ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/95 text-amber-900 dark:text-amber-100'
            : isLoading
              ? 'border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/95 text-sky-900 dark:text-sky-100'
              : 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/95 text-emerald-900 dark:text-emerald-100';

        const iconClass = isError
          ? 'text-rose-600 dark:text-rose-400'
          : isWarning
            ? 'text-amber-600 dark:text-amber-400'
            : isLoading
              ? 'text-sky-600 dark:text-sky-400 animate-spin'
              : 'text-emerald-600 dark:text-emerald-400';

        return (
          <div
            key={toast.id}
            role={isError ? 'alert' : 'status'}
            aria-live={isError ? 'assertive' : 'polite'}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-xs font-medium shadow-lg backdrop-blur-sm transition-all ${styleClass}`}
          >
            <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${iconClass}`} aria-hidden="true" />
            <div className="flex-1 leading-relaxed break-words">{toast.message}</div>
            {!isLoading && (
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label={tr(
                  'Close notification',
                  'Fermer la notification',
                  'Cerrar notificación',
                  'Benachrichtigung schließen'
                )}
                className="p-0.5 rounded-md opacity-70 hover:opacity-100 hover:bg-black/5 dark:hover:bg-white/10 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
