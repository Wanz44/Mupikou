import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Database,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  X,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import type { ErpModule } from '../../utils/rbac';
import {
  createErpItem,
  deleteErpItem,
  fetchErpList,
  updateErpItem,
  type ErpColumnInfo,
} from '../../utils/erpApi';

interface NeonErpResourcePageProps {
  resource: string;
  title: string;
  subtitle?: string;
  module: ErpModule;
  readOnly?: boolean;
  embedded?: boolean;
}

function formatColumnLabel(name: string): string {
  const cleaned = name.replace(/_/g, ' ').trim();
  if (!cleaned) return name;
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

function isNumericType(dataType: string): boolean {
  return (
    dataType === 'integer' ||
    dataType === 'bigint' ||
    dataType === 'smallint' ||
    dataType === 'numeric' ||
    dataType === 'decimal' ||
    dataType === 'real' ||
    dataType === 'double precision'
  );
}

function isBooleanType(dataType: string, udtName: string): boolean {
  return dataType === 'boolean' || udtName === 'bool';
}

function isJsonType(dataType: string, udtName: string): boolean {
  return dataType === 'json' || dataType === 'jsonb' || udtName === 'json' || udtName === 'jsonb';
}

function isDateType(dataType: string): boolean {
  return dataType === 'date';
}

function isTimestampType(dataType: string): boolean {
  return dataType.startsWith('timestamp');
}

function formatCellValue(value: unknown, col: ErpColumnInfo): string {
  if (value === null || value === undefined || value === '') return '—';
  if (isBooleanType(col.dataType, col.udtName)) return value ? 'Oui' : 'Non';
  if (isJsonType(col.dataType, col.udtName)) {
    try {
      return typeof value === 'string' ? value : JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  if (isTimestampType(col.dataType)) {
    const d = new Date(String(value));
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString('fr-FR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  if (isDateType(col.dataType)) {
    const raw = String(value).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const [y, m, d] = raw.split('-');
      return `${d}/${m}/${y}`;
    }
  }
  return String(value);
}

function toInputValue(value: unknown, col: ErpColumnInfo): string | boolean {
  if (isBooleanType(col.dataType, col.udtName)) {
    return Boolean(value);
  }
  if (value === null || value === undefined) return '';
  if (isJsonType(col.dataType, col.udtName)) {
    return typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  }
  if (isDateType(col.dataType)) {
    return String(value).slice(0, 10);
  }
  if (isTimestampType(col.dataType)) {
    const d = new Date(String(value));
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString().slice(0, 16);
    }
  }
  return String(value);
}

export function NeonErpResourcePage({
  resource,
  title,
  subtitle,
  module,
  readOnly = false,
  embedded = false,
}: NeonErpResourcePageProps) {
  const { getAuthToken, can, showToast, tr } = useAurora();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableName, setTableName] = useState<string | null>(null);
  const [serverReadOnly, setServerReadOnly] = useState(readOnly);
  const [columns, setColumns] = useState<ErpColumnInfo[]>([]);
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [searchDraft, setSearchDraft] = useState('');
  const [activeSearch, setActiveSearch] = useState('');

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingRow, setEditingRow] = useState<Record<string, unknown> | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Record<string, unknown> | null>(null);
  const [deleting, setDeleting] = useState(false);

  const effectiveReadOnly = readOnly || serverReadOnly;
  const canCreate = !effectiveReadOnly && can('create', module);
  const canUpdate = !effectiveReadOnly && can('update', module);
  const deleteAction = module === 'accounting' ? 'update' : 'delete';
  const canDelete = !effectiveReadOnly && can(deleteAction, module);

  const editableColumns = useMemo(
    () => columns.filter((col) => col.editable),
    [columns]
  );

  const visibleColumns = useMemo(
    () => columns.filter((col) => col.name !== 'company_id'),
    [columns]
  );

  const loadData = useCallback(
    async (targetPage: number, query: string) => {
      setLoading(true);
      setError(null);
      const res = await fetchErpList(
        resource,
        { q: query, page: targetPage, pageSize },
        getAuthToken()
      );
      if (!res.ok) {
        setError(res.error);
        setItems([]);
        setTotal(0);
        setLoading(false);
        return;
      }
      setTableName(res.data.table);
      setServerReadOnly(Boolean(res.data.readOnly));
      setColumns(Array.isArray(res.data.columns) ? res.data.columns : []);
      setItems(Array.isArray(res.data.items) ? res.data.items : []);
      setTotal(Number(res.data.total) || 0);
      setPage(Number(res.data.page) || targetPage);
      setLoading(false);
    },
    [getAuthToken, pageSize, resource]
  );

  useEffect(() => {
    setPage(1);
    setSearchDraft('');
    setActiveSearch('');
    void loadData(1, '');
  }, [loadData]);

  const openCreateModal = () => {
    const initial: Record<string, string | boolean> = {};
    for (const col of editableColumns) {
      initial[col.name] = isBooleanType(col.dataType, col.udtName) ? false : '';
    }
    setFormValues(initial);
    setEditingRow(null);
    setFormError(null);
    setModalMode('create');
  };

  const openEditModal = (row: Record<string, unknown>) => {
    const initial: Record<string, string | boolean> = {};
    for (const col of editableColumns) {
      initial[col.name] = toInputValue(row[col.name], col);
    }
    setFormValues(initial);
    setEditingRow(row);
    setFormError(null);
    setModalMode('edit');
  };

  const closeModal = () => {
    if (submitting) return;
    setModalMode(null);
    setEditingRow(null);
    setFormError(null);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !modalMode) return;
    setFormError(null);

    const payload: Record<string, unknown> = {};
    for (const col of editableColumns) {
      const raw = formValues[col.name];
      if (isBooleanType(col.dataType, col.udtName)) {
        payload[col.name] = Boolean(raw);
        continue;
      }
      const str = typeof raw === 'string' ? raw.trim() : '';
      if (!str) {
        if (modalMode === 'create' && !col.isNullable && !col.hasDefault && !col.isIdentity) {
          setFormError(`Le champ « ${formatColumnLabel(col.name)} » est obligatoire.`);
          return;
        }
        payload[col.name] = null;
        continue;
      }
      if (isNumericType(col.dataType)) {
        const num = Number(str.replace(',', '.'));
        if (!Number.isFinite(num)) {
          setFormError(`Le champ « ${formatColumnLabel(col.name)} » doit être un nombre valide.`);
          return;
        }
        payload[col.name] = num;
      } else if (isJsonType(col.dataType, col.udtName)) {
        try {
          payload[col.name] = JSON.parse(str);
        } catch {
          setFormError(`Le champ « ${formatColumnLabel(col.name)} » doit contenir du JSON valide.`);
          return;
        }
      } else {
        payload[col.name] = str;
      }
    }

    setSubmitting(true);
    try {
      if (modalMode === 'create') {
        const res = await createErpItem(resource, payload, getAuthToken());
        if (!res.ok) {
          setFormError(res.error);
          showToast(res.error, 'error');
          return;
        }
        showToast(
          tr('Record created successfully.', `Enregistrement ajouté dans ${title}.`),
          'success'
        );
      } else if (editingRow && editingRow.id !== undefined) {
        const res = await updateErpItem(
          resource,
          editingRow.id as string | number,
          payload,
          getAuthToken()
        );
        if (!res.ok) {
          setFormError(res.error);
          showToast(res.error, 'error');
          return;
        }
        showToast(
          tr('Record updated successfully.', `Enregistrement mis à jour dans ${title}.`),
          'success'
        );
      }
      setModalMode(null);
      setEditingRow(null);
      await loadData(page, activeSearch);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteTarget.id === undefined || deleting) return;
    setDeleting(true);
    try {
      const res = await deleteErpItem(
        resource,
        deleteTarget.id as string | number,
        getAuthToken()
      );
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast(
        tr('Record deleted successfully.', `Enregistrement supprimé de ${title}.`),
        'success'
      );
      setDeleteTarget(null);
      const nextPage = items.length === 1 && page > 1 ? page - 1 : page;
      await loadData(nextPage, activeSearch);
    } finally {
      setDeleting(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchDraft.trim();
    setActiveSearch(q);
    void loadData(1, q);
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className={embedded ? 'space-y-4' : 'p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-5'}>
      {!embedded && (
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
                {title}
              </h1>
              {tableName && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                  <Database className="w-3 h-3" /> erp.{tableName}
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                {subtitle}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadData(page, activeSearch)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {tr('Refresh', 'Actualiser')}
            </button>
            {canCreate && (
              <button
                type="button"
                onClick={openCreateModal}
                disabled={loading || editableColumns.length === 0 || Boolean(error)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                {tr('New record', 'Nouveau')}
              </button>
            )}
          </div>
        </div>
      )}

      {effectiveReadOnly && (
        <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/70 dark:bg-sky-900/20 px-4 py-3 flex items-center gap-2.5 text-xs text-sky-800 dark:text-sky-200">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>
            {tr(
              'Read-only audit log: every creation, update, and deletion across ERP modules is recorded here automatically inside the database transaction.',
              "Journal en lecture seule : chaque création, modification ou suppression dans le schéma « erp » y est écrite automatiquement dans la même transaction."
            )}
          </span>
        </div>
      )}

      <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] overflow-hidden shadow-sm">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--aurora-border)] flex flex-wrap items-center justify-between gap-3 bg-[var(--aurora-surface-subtle)]">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 min-w-[220px] max-w-md">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder={tr('Search records...', 'Rechercher...')}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {tr('Filter', 'Filtrer')}
            </button>
          </form>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            {embedded && (
              <button
                type="button"
                onClick={() => void loadData(page, activeSearch)}
                disabled={loading}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
                {tr('Refresh', 'Actualiser')}
              </button>
            )}
            <span className="font-mono-num">
              {total} {total > 1 ? 'enregistrements' : 'enregistrement'}
            </span>
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--aurora-primary)]" role="status" />
            <span className="text-xs font-medium">
              {tr('Loading data from Neon...', 'Chargement des données depuis Neon...')}
            </span>
          </div>
        ) : error ? (
          <div className="py-14 px-6 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              {tr('Unable to load data', 'Impossible de charger les données')}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md leading-relaxed">
              {error}
            </p>
            <button
              type="button"
              onClick={() => void loadData(page, activeSearch)}
              className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {tr('Retry', 'Réessayer')}
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 px-6 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              {tr('No data', 'Aucune donnée')}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
              {activeSearch
                ? tr(
                    'No record matches your search.',
                    'Aucun enregistrement ne correspond à votre recherche.'
                  )
                : tr(
                    'No records exist yet for your company in this table.',
                    "Aucun enregistrement n'est encore enregistré pour votre entreprise."
                  )}
            </p>
            {canCreate && !activeSearch && editableColumns.length > 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                {tr('Create first record', 'Ajouter un enregistrement')}
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {visibleColumns.map((col) => (
                    <th key={col.name} className="py-3 px-4 whitespace-nowrap">
                      {formatColumnLabel(col.name)}
                    </th>
                  ))}
                  {(canUpdate || canDelete) && (
                    <th className="py-3 px-4 text-right whitespace-nowrap">
                      {tr('Actions', 'Actions')}
                    </th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
                {items.map((row, idx) => (
                  <tr
                    key={String(row.id ?? idx)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    {visibleColumns.map((col) => (
                      <td
                        key={col.name}
                        className={`py-3 px-4 max-w-[260px] truncate text-slate-700 dark:text-slate-200 ${
                          col.name === 'id' || isNumericType(col.dataType) || isDateType(col.dataType) || isTimestampType(col.dataType)
                            ? 'font-mono-num whitespace-nowrap'
                            : ''
                        }`}
                        title={formatCellValue(row[col.name], col)}
                      >
                        {formatCellValue(row[col.name], col)}
                      </td>
                    ))}
                    {(canUpdate || canDelete) && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canUpdate && (
                            <button
                              type="button"
                              onClick={() => openEditModal(row)}
                              aria-label={tr('Edit', 'Modifier')}
                              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(row)}
                              aria-label={tr('Delete', 'Supprimer')}
                              className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && total > 0 && (
          <div className="px-4 sm:px-5 py-3 border-t border-[var(--aurora-border)] flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Page {page} / {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => void loadData(page - 1, activeSearch)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-slate-700 dark:text-slate-200 disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Préc.
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => void loadData(page + 1, activeSearch)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-slate-700 dark:text-slate-200 disabled:opacity-40"
              >
                Suiv. <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="erp-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--aurora-border)]">
              <h2 id="erp-modal-title" className="text-sm font-bold text-slate-900 dark:text-white">
                {modalMode === 'create'
                  ? `Nouveau — ${title}`
                  : `Modifier — ${title}`}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                disabled={submitting}
                aria-label="Fermer"
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitForm} className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
                >
                  {formError}
                </div>
              )}

              {editableColumns.map((col) => {
                const required = !col.isNullable && !col.hasDefault && !col.isIdentity && modalMode === 'create';
                const val = formValues[col.name];
                const inputId = `erp-field-${col.name}`;

                if (isBooleanType(col.dataType, col.udtName)) {
                  return (
                    <label
                      key={col.name}
                      htmlFor={inputId}
                      className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                    >
                      <input
                        id={inputId}
                        type="checkbox"
                        checked={Boolean(val)}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [col.name]: e.target.checked }))
                        }
                        className="rounded border-slate-300 text-[var(--aurora-primary)]"
                      />
                      <span>{formatColumnLabel(col.name)}</span>
                    </label>
                  );
                }

                return (
                  <div key={col.name}>
                    <label
                      htmlFor={inputId}
                      className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1"
                    >
                      {formatColumnLabel(col.name)}
                      {required && <span className="text-rose-500 ml-0.5">*</span>}
                    </label>
                    {isJsonType(col.dataType, col.udtName) ? (
                      <textarea
                        id={inputId}
                        rows={4}
                        value={typeof val === 'string' ? val : ''}
                        required={required}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [col.name]: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-mono text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30"
                      />
                    ) : (
                      <input
                        id={inputId}
                        type={
                          isNumericType(col.dataType)
                            ? 'number'
                            : isDateType(col.dataType)
                            ? 'date'
                            : isTimestampType(col.dataType)
                            ? 'datetime-local'
                            : 'text'
                        }
                        step={
                          col.dataType === 'numeric' ||
                          col.dataType === 'decimal' ||
                          col.dataType === 'real' ||
                          col.dataType === 'double precision'
                            ? 'any'
                            : undefined
                        }
                        value={typeof val === 'string' ? val : ''}
                        required={required}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [col.name]: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30"
                      />
                    )}
                  </div>
                );
              })}

              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {submitting
                    ? 'Enregistrement...'
                    : modalMode === 'create'
                    ? 'Créer'
                    : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[85] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="erp-delete-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 id="erp-delete-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Confirmer la suppression
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Voulez-vous vraiment supprimer cet enregistrement ({String(deleteTarget.id ?? '')}) ?
              Cette action est enregistrée dans le journal d&apos;audit.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {deleting ? 'Suppression...' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
