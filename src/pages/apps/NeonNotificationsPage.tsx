import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  Check,
  Database,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import {
  fetchNotificationsList,
  markAllNotificationsReadItem,
  markNotificationReadItem,
  type NotificationColumnMapping,
} from '../../utils/erpApi';

export function NeonNotificationsPage() {
  const { getAuthToken, showToast } = useAurora();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableName, setTableName] = useState<string | null>(null);
  const [mapping, setMapping] = useState<NotificationColumnMapping>({
    user: null,
    read: null,
    title: null,
    message: null,
    type: null,
  });
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [markingAll, setMarkingAll] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchNotificationsList({ page: 1, pageSize: 100 }, getAuthToken());
    if (!res.ok) {
      setError(res.error);
      setItems([]);
      setUnreadCount(0);
      setLoading(false);
      return;
    }
    setTableName(res.data.table);
    setMapping(res.data.columnMapping);
    setItems(Array.isArray(res.data.items) ? res.data.items : []);
    setUnreadCount(Number(res.data.unreadCount) || 0);
    setLoading(false);
  }, [getAuthToken]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id: string | number, nextRead: boolean) => {
    const key = String(id);
    setBusyId(key);
    try {
      const res = await markNotificationReadItem(id, nextRead, getAuthToken());
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast(nextRead ? 'Notification marquée comme lue.' : 'Notification marquée non lue.', 'success');
      await loadNotifications();
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkAllRead = async () => {
    if (markingAll) return;
    setMarkingAll(true);
    try {
      const res = await markAllNotificationsReadItem(getAuthToken());
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast(
        `${res.data.updatedCount} notification(s) marquée(s) comme lue(s).`,
        'success'
      );
      await loadNotifications();
    } finally {
      setMarkingAll(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1200px] mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Notifications
            </h1>
            {tableName && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                <Database className="w-3 h-3" /> erp.{tableName}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Notifications réelles de votre entreprise et de votre compte (Neon).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadNotifications()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
          {mapping.read && unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void handleMarkAllRead()}
              disabled={markingAll}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold disabled:opacity-50"
            >
              {markingAll ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CheckCheck className="w-4 h-4" />
              )}
              Tout marquer lu ({unreadCount})
            </button>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-700 dark:text-slate-200">
            {unreadCount} non lue(s)
          </span>
          <span className="font-mono-num text-slate-500">
            {items.length} notification(s)
          </span>
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--aurora-primary)]" role="status" />
            <span className="text-xs font-medium">Chargement des notifications depuis Neon...</span>
          </div>
        ) : error ? (
          <div className="py-14 px-6 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Impossible de charger les notifications
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">{error}</p>
            <button
              type="button"
              onClick={() => void loadNotifications()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Réessayer
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 px-6 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
              <Bell className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Aucune donnée</div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
              Aucune notification n&apos;est enregistrée dans erp.notifications pour votre compte.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--aurora-border)]">
            {items.map((row) => {
              const id = row.id as string | number;
              const readVal = mapping.read ? row[mapping.read] : true;
              const isRead = Boolean(readVal);
              const title = mapping.title && row[mapping.title] ? String(row[mapping.title]) : 'Notification';
              const body = mapping.message && row[mapping.message] ? String(row[mapping.message]) : '';
              const type = mapping.type && row[mapping.type] ? String(row[mapping.type]) : '';
              const created = row.created_at ? new Date(String(row.created_at)) : null;

              return (
                <div
                  key={String(id)}
                  className={`p-4 sm:px-5 flex flex-wrap items-start justify-between gap-3 ${
                    isRead ? '' : 'bg-[var(--aurora-primary-soft)]/30'
                  }`}
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {!isRead && <span className="w-2 h-2 rounded-full bg-[var(--aurora-primary)] shrink-0" />}
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{title}</span>
                      {type && (
                        <span className="px-2 py-0.5 rounded-md border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          {type}
                        </span>
                      )}
                    </div>
                    {body && <p className="text-xs text-slate-600 dark:text-slate-300">{body}</p>}
                    {created && !Number.isNaN(created.getTime()) && (
                      <div className="text-[11px] font-mono-num text-slate-400">
                        {created.toLocaleString('fr-FR', {
                          year: 'numeric',
                          month: 'short',
                          day: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </div>
                    )}
                  </div>

                  {mapping.read && !isRead && (
                    <button
                      type="button"
                      disabled={busyId === String(id)}
                      onClick={() => void handleMarkRead(id, true)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                    >
                      {busyId === String(id) ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      Marquer lu
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
