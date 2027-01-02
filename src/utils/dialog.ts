import { formatUserErrorMessage, type AppLanguage, type ToastType } from './toast.ts';

export type AlertDialogTone = 'success' | 'error' | 'warning';
export type ConfirmDialogTone = 'danger' | 'warning' | 'primary';
export type ConfirmDialogIcon = 'trash' | 'warning' | 'key' | 'power' | 'upload' | 'logout';

export interface AlertDialogItem {
  kind: 'alert';
  id: string;
  tone: AlertDialogTone;
  title: string;
  message: string;
  okLabel: string;
  onClose?: () => void;
}

export interface ConfirmDialogItem {
  kind: 'confirm';
  id: string;
  tone: ConfirmDialogTone;
  icon: ConfirmDialogIcon;
  title: string;
  message: string;
  details?: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void | Promise<void>;
  onCancel?: () => void;
}

export type DialogItem = AlertDialogItem | ConfirmDialogItem;

export interface CreateAlertDialogInput {
  id?: string;
  tone: AlertDialogTone;
  title?: string;
  message: string;
  okLabel?: string;
  lang?: AppLanguage;
  onClose?: () => void;
}

export interface CreateConfirmDialogInput {
  id?: string;
  tone?: ConfirmDialogTone;
  icon?: ConfirmDialogIcon;
  title: string;
  message: string;
  details?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  lang?: AppLanguage;
  onConfirm: () => void | Promise<void>;
  onCancel?: () => void;
}

let dialogSeq = 0;

function nextDialogId(prefix: string): string {
  dialogSeq += 1;
  return `${prefix}-${Date.now()}-${dialogSeq}`;
}

export function getDefaultAlertTitle(tone: AlertDialogTone, lang: AppLanguage = 'FR'): string {
  if (tone === 'success') {
    if (lang === 'EN') return 'Success';
    if (lang === 'ES') return 'Éxito';
    if (lang === 'DE') return 'Erfolg';
    return 'Succès';
  }
  if (tone === 'warning') {
    if (lang === 'EN') return 'Warning';
    if (lang === 'ES') return 'Aviso';
    if (lang === 'DE') return 'Hinweis';
    return 'Avertissement';
  }
  if (lang === 'EN') return 'Error';
  if (lang === 'ES') return 'Error';
  if (lang === 'DE') return 'Fehler';
  return 'Erreur';
}

export function getDefaultConfirmLabel(lang: AppLanguage = 'FR'): string {
  if (lang === 'EN') return 'Confirm';
  if (lang === 'ES') return 'Confirmar';
  if (lang === 'DE') return 'Bestätigen';
  return 'Confirmer';
}

export function getDefaultCancelLabel(lang: AppLanguage = 'FR'): string {
  if (lang === 'EN') return 'Cancel';
  if (lang === 'ES') return 'Cancelar';
  if (lang === 'DE') return 'Abbrechen';
  return 'Annuler';
}

export function createAlertDialog(input: CreateAlertDialogInput): AlertDialogItem {
  const lang = input.lang ?? 'FR';
  const cleanMessage =
    input.tone === 'error'
      ? formatUserErrorMessage(input.message, lang)
      : input.message.trim() ||
        (input.tone === 'success'
          ? lang === 'EN'
            ? 'Operation completed successfully.'
            : 'Opération effectuée avec succès.'
          : lang === 'EN'
            ? 'Please check this information.'
            : 'Veuillez vérifier cette information.');

  return {
    kind: 'alert',
    id: input.id || nextDialogId('alert'),
    tone: input.tone,
    title: input.title?.trim() || getDefaultAlertTitle(input.tone, lang),
    message: cleanMessage,
    okLabel: input.okLabel?.trim() || 'OK',
    onClose: input.onClose,
  };
}

export function createConfirmDialog(input: CreateConfirmDialogInput): ConfirmDialogItem {
  const lang = input.lang ?? 'FR';
  return {
    kind: 'confirm',
    id: input.id || nextDialogId('confirm'),
    tone: input.tone ?? 'warning',
    icon: input.icon ?? 'warning',
    title: input.title.trim(),
    message: input.message.trim(),
    details: input.details?.trim() || undefined,
    confirmLabel: input.confirmLabel?.trim() || getDefaultConfirmLabel(lang),
    cancelLabel: input.cancelLabel?.trim() || getDefaultCancelLabel(lang),
    onConfirm: input.onConfirm,
    onCancel: input.onCancel,
  };
}

/**
 * Adds a dialog to the queue. Replaces an existing alert with the same id to avoid duplicates.
 * Keeps FIFO order so sequential confirmations and result alerts are never lost.
 */
export function enqueueDialog(queue: DialogItem[], item: DialogItem): DialogItem[] {
  const existingIdx = queue.findIndex((d) => d.id === item.id);
  if (existingIdx >= 0) {
    const next = [...queue];
    next[existingIdx] = item;
    return next;
  }
  return [...queue, item];
}

export function dequeueDialog(queue: DialogItem[], id?: string): DialogItem[] {
  if (queue.length === 0) return queue;
  if (!id) return queue.slice(1);
  return queue.filter((item) => item.id !== id);
}

/**
 * Determines whether a notification type should open the centered global dialog (Succès / Erreur + OK)
 * instead of a transient toast banner.
 */
export function shouldShowAlertDialogForToast(type: ToastType): type is 'success' | 'error' {
  return type === 'success' || type === 'error';
}
