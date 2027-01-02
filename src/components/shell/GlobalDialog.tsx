import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  LogOut,
  Power,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';

/**
 * Single global centered dialog rendered once inside App.tsx above every other UI element
 * (z-[200]), including modals, drawers, PWA banners, and authentication screens.
 *
 * - Alert mode: "Succès" / "Erreur" / "Avertissement" + clear message + OK button.
 * - Confirm mode: "Annuler" / "Confirmer" before logout, delete, deactivate, or import.
 *
 * Designed mobile-first for 360 px viewports with wrapping text and full-width touch buttons.
 */
export function GlobalDialog() {
  const { activeDialog, closeDialog, confirmActiveDialog, tr } = useAurora();
  const [confirmBusy, setConfirmBusy] = useState(false);

  // Reset busy state when switching dialogs
  useEffect(() => {
    setConfirmBusy(false);
  }, [activeDialog?.id]);

  // Escape closes alerts or cancels confirmation dialogs when not busy
  useEffect(() => {
    if (!activeDialog || confirmBusy) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeDialog(activeDialog.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDialog, confirmBusy, closeDialog]);

  if (!activeDialog) return null;

  const isConfirm = activeDialog.kind === 'confirm';

  const Icon = isConfirm
    ? activeDialog.icon === 'trash'
      ? Trash2
      : activeDialog.icon === 'key'
        ? KeyRound
        : activeDialog.icon === 'power'
          ? Power
          : activeDialog.icon === 'upload'
            ? Upload
            : activeDialog.icon === 'logout'
              ? LogOut
              : AlertTriangle
    : activeDialog.tone === 'success'
      ? CheckCircle2
      : activeDialog.tone === 'warning'
        ? AlertTriangle
        : AlertCircle;

  const headerIconClass =
    activeDialog.tone === 'success'
      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
      : activeDialog.tone === 'error' || activeDialog.tone === 'danger'
        ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
        : activeDialog.tone === 'warning'
          ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
          : 'bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]';

  const accentBorderClass =
    activeDialog.tone === 'success'
      ? 'border-emerald-300 dark:border-emerald-800'
      : activeDialog.tone === 'error' || activeDialog.tone === 'danger'
        ? 'border-rose-300 dark:border-rose-800'
        : activeDialog.tone === 'warning'
          ? 'border-amber-300 dark:border-amber-800'
          : 'border-[var(--aurora-border)]';

  const primaryBtnClass =
    activeDialog.tone === 'success'
      ? 'bg-emerald-600 hover:bg-emerald-700 text-white focus-visible:ring-emerald-500'
      : activeDialog.tone === 'error' || activeDialog.tone === 'danger'
        ? 'bg-rose-600 hover:bg-rose-700 text-white focus-visible:ring-rose-500'
        : activeDialog.tone === 'warning'
          ? 'bg-amber-600 hover:bg-amber-700 text-white focus-visible:ring-amber-500'
          : 'bg-[var(--aurora-primary)] hover:opacity-95 text-white focus-visible:ring-[var(--aurora-primary)]';

  const handleConfirmClick = async () => {
    if (confirmBusy || !isConfirm) return;
    setConfirmBusy(true);
    try {
      await confirmActiveDialog(activeDialog.id);
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <div
      data-testid="global-dialog-backdrop"
      className="fixed inset-0 z-[200] bg-slate-950/65 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onClick={() => {
        if (!confirmBusy) closeDialog(activeDialog.id);
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="global-dialog-title"
        aria-describedby="global-dialog-desc"
        data-testid="global-dialog"
        data-dialog-kind={activeDialog.kind}
        data-dialog-tone={activeDialog.tone}
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md max-h-[calc(100dvh-1.5rem)] overflow-y-auto rounded-2xl border ${accentBorderClass} bg-[var(--aurora-surface)] shadow-2xl`}
      >
        <div className="px-4 sm:px-5 py-4 border-b border-[var(--aurora-border)] flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${headerIconClass}`}>
              <Icon className="w-5 h-5" aria-hidden="true" />
            </div>
            <h2
              id="global-dialog-title"
              className="text-base font-bold text-slate-900 dark:text-white leading-snug break-words"
            >
              {activeDialog.title}
            </h2>
          </div>
          <button
            type="button"
            disabled={confirmBusy}
            onClick={() => closeDialog(activeDialog.id)}
            aria-label={tr('Close', 'Fermer', 'Cerrar', 'Schließen')}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          id="global-dialog-desc"
          className="px-4 sm:px-5 py-4 text-sm text-slate-700 dark:text-slate-200 leading-relaxed space-y-2 break-words"
        >
          <p>{activeDialog.message}</p>
          {isConfirm && activeDialog.details && (
            <p className="text-xs text-slate-500 dark:text-slate-400">{activeDialog.details}</p>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3.5 border-t border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
          {isConfirm ? (
            <>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => closeDialog(activeDialog.id)}
                autoFocus={activeDialog.tone === 'danger'}
                data-testid="global-dialog-cancel"
                className="w-full sm:w-auto min-h-[42px] px-4 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
              >
                {activeDialog.cancelLabel}
              </button>
              <button
                type="button"
                disabled={confirmBusy}
                onClick={() => void handleConfirmClick()}
                autoFocus={activeDialog.tone !== 'danger'}
                data-testid="global-dialog-confirm"
                className={`w-full sm:w-auto min-h-[42px] px-5 py-2 rounded-xl text-xs font-semibold disabled:opacity-60 focus:outline-none focus-visible:ring-2 ${primaryBtnClass}`}
              >
                {confirmBusy
                  ? tr('Processing...', 'Traitement...', 'Procesando...', 'Verarbeitung...')
                  : activeDialog.confirmLabel}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => closeDialog(activeDialog.id)}
              autoFocus
              data-testid="global-dialog-ok"
              className={`w-full sm:w-auto min-h-[42px] px-6 py-2 rounded-xl text-xs font-semibold focus:outline-none focus-visible:ring-2 ${primaryBtnClass}`}
            >
              {activeDialog.okLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
