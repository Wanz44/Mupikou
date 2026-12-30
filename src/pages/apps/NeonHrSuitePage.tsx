import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Database,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { NeonErpResourcePage } from './NeonErpResourcePage';
import {
  createErpItem,
  deleteErpItem,
  fetchPayrollList,
  updateErpItem,
  type ErpColumnInfo,
  type PayrollCurrencySummary,
} from '../../utils/erpApi';

export type HrTab = 'employes' | 'paies' | 'offres_emploi' | 'candidatures';

interface NeonHrSuitePageProps {
  defaultTab?: HrTab;
}

const HR_TABS: Array<{ id: HrTab; label: string; table: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'employes', label: 'Employés', table: 'erp.employes', icon: Users },
  { id: 'paies', label: 'Paie', table: 'erp.paies', icon: Banknote },
  { id: 'offres_emploi', label: "Offres d'emploi", table: 'erp.offres_emploi', icon: Briefcase },
  { id: 'candidatures', label: 'Candidatures', table: 'erp.candidatures', icon: UserPlus },
];

function formatColumnLabel(name: string): string {
  const cleaned = name.replace(/_/g, ' ').trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : name;
}

function isNumericType(dataType: string): boolean {
  return ['integer', 'bigint', 'smallint', 'numeric', 'decimal', 'real', 'double precision'].includes(dataType);
}

function isBooleanType(dataType: string, udtName: string): boolean {
  return dataType === 'boolean' || udtName === 'bool';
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
  if (isTimestampType(col.dataType)) {
    const d = new Date(String(value));
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString('fr-FR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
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
  if (isBooleanType(col.dataType, col.udtName)) return Boolean(value);
  if (value === null || value === undefined) return '';
  if (isDateType(col.dataType)) return String(value).slice(0, 10);
  if (isTimestampType(col.dataType)) {
    const d = new Date(String(value));
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 16);
  }
  return String(value);
}

function formatMoney(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${safe.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

function NeonPayrollTab() {
  const { getAuthToken, can, showToast } = useAurora();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableName, setTableName] = useState<string | null>(null);
  const [columns, setColumns] = useState<ErpColumnInfo[]>([]);
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [totalsByCurrency, setTotalsByCurrency] = useState<PayrollCurrencySummary[]>([]);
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

  const canCreate = can('create', 'hr');
  const canUpdate = can('update', 'hr');
  const canDelete = can('delete', 'hr');

  const editableColumns = useMemo(() => columns.filter((c) => c.editable), [columns]);
  const visibleColumns = useMemo(() => columns.filter((c) => c.name !== 'company_id'), [columns]);

  const loadData = useCallback(
    async (targetPage: number, query: string) => {
      setLoading(true);
      setError(null);
      const res = await fetchPayrollList({ q: query, page: targetPage, pageSize }, getAuthToken());
      if (!res.ok) {
        setError(res.error);
        setItems([]);
        setTotalsByCurrency([]);
        setTotal(0);
        setLoading(false);
        return;
      }
      setTableName(res.data.table);
      setColumns(Array.isArray(res.data.columns) ? res.data.columns : []);
      setItems(Array.isArray(res.data.items) ? res.data.items : []);
      setTotalsByCurrency(Array.isArray(res.data.totalsByCurrency) ? res.data.totalsByCurrency : []);
      setTotal(Number(res.data.total) || 0);
      setPage(Number(res.data.page) || targetPage);
      setLoading(false);
    },
    [getAuthToken]
  );

  useEffect(() => {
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
      } else {
        payload[col.name] = str;
      }
    }

    setSubmitting(true);
    try {
      if (modalMode === 'create') {
        const res = await createErpItem('paies', payload, getAuthToken());
        if (!res.ok) {
          setFormError(res.error);
          showToast(res.error, 'error');
          return;
        }
        showToast('Bulletin de paie enregistré.', 'success');
      } else if (editingRow && editingRow.id !== undefined) {
        const res = await updateErpItem('paies', editingRow.id as string | number, payload, getAuthToken());
        if (!res.ok) {
          setFormError(res.error);
          showToast(res.error, 'error');
          return;
        }
        showToast('Bulletin de paie mis à jour.', 'success');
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
      const res = await deleteErpItem('paies', deleteTarget.id as string | number, getAuthToken());
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast('Bulletin de paie supprimé.', 'success');
      setDeleteTarget(null);
      const nextPage = items.length === 1 && page > 1 ? page - 1 : page;
      await loadData(nextPage, activeSearch);
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-4">
      {!loading && !error && totalsByCurrency.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {totalsByCurrency.map((t) => (
            <div
              key={t.currency}
              className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] px-4 py-3.5 shadow-sm"
            >
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total paie — {t.currency}
              </div>
              <div className="mt-1 text-lg font-bold font-mono-num text-slate-900 dark:text-white">
                {formatMoney(t.totalAmount, t.currency)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                {t.count} {t.count > 1 ? 'bulletins' : 'bulletin'}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] overflow-hidden shadow-sm">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--aurora-border)] flex flex-wrap items-center justify-between gap-3 bg-[var(--aurora-surface-subtle)]">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = searchDraft.trim();
              setActiveSearch(q);
              void loadData(1, q);
            }}
            className="flex items-center gap-2 flex-1 min-w-[220px] max-w-md"
          >
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="Rechercher un bulletin..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              Filtrer
            </button>
          </form>
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            {tableName && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                <Database className="w-3 h-3" /> erp.{tableName}
              </span>
            )}
            <button
              type="button"
              onClick={() => void loadData(page, activeSearch)}
              disabled={loading}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
            {canCreate && (
              <button
                type="button"
                onClick={openCreateModal}
                disabled={loading || editableColumns.length === 0 || Boolean(error)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                Nouveau bulletin
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--aurora-primary)]" role="status" />
            <span className="text-xs font-medium">Chargement de la paie depuis Neon...</span>
          </div>
        ) : error ? (
          <div className="py-14 px-6 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Impossible de charger les données</div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">{error}</p>
            <button
              type="button"
              onClick={() => void loadData(page, activeSearch)}
              className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Réessayer
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 px-6 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
              <Banknote className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Aucune donnée</div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
              {activeSearch
                ? 'Aucun bulletin ne correspond à votre recherche.'
                : "Aucun bulletin de paie n'est encore enregistré pour votre entreprise."}
            </p>
            {canCreate && !activeSearch && editableColumns.length > 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" /> Ajouter un bulletin de paie
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {visibleColumns.map((col) => (
                    <th key={col.name} className="py-3 px-4 whitespace-nowrap">{formatColumnLabel(col.name)}</th>
                  ))}
                  {(canUpdate || canDelete) && <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
                {items.map((row, idx) => (
                  <tr key={String(row.id ?? idx)} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    {visibleColumns.map((col) => (
                      <td
                        key={col.name}
                        className={`py-3 px-4 max-w-[240px] truncate text-slate-700 dark:text-slate-200 ${
                          col.name === 'id' || isNumericType(col.dataType) || isDateType(col.dataType)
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
                              aria-label="Modifier"
                              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(row)}
                              aria-label="Supprimer"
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
            <span>Page {page} / {totalPages}</span>
            <div className="flex items-center gap-1.5">
              <button type="button" disabled={page <= 1} onClick={() => void loadData(page - 1, activeSearch)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] disabled:opacity-40">
                <ChevronLeft className="w-3.5 h-3.5" /> Préc.
              </button>
              <button type="button" disabled={page >= totalPages} onClick={() => void loadData(page + 1, activeSearch)} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] disabled:opacity-40">
                Suiv. <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {modalMode && (
        <div className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4" onClick={() => !submitting && setModalMode(null)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--aurora-border)]">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {modalMode === 'create' ? 'Nouveau bulletin de paie' : 'Modifier le bulletin de paie'}
              </h2>
              <button type="button" onClick={() => !submitting && setModalMode(null)} disabled={submitting} aria-label="Fermer" className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitForm} className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
              {formError && (
                <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}
              {editableColumns.map((col) => {
                const required = !col.isNullable && !col.hasDefault && !col.isIdentity && modalMode === 'create';
                const val = formValues[col.name];
                if (isBooleanType(col.dataType, col.udtName)) {
                  return (
                    <label key={col.name} className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer">
                      <input type="checkbox" checked={Boolean(val)} onChange={(e) => setFormValues((prev) => ({ ...prev, [col.name]: e.target.checked }))} />
                      <span>{formatColumnLabel(col.name)}</span>
                    </label>
                  );
                }
                return (
                  <div key={col.name}>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {formatColumnLabel(col.name)}{required && <span className="text-rose-500 ml-0.5">*</span>}
                    </label>
                    <input
                      type={isNumericType(col.dataType) ? 'number' : isDateType(col.dataType) ? 'date' : isTimestampType(col.dataType) ? 'datetime-local' : 'text'}
                      step={col.dataType === 'numeric' || col.dataType === 'decimal' || col.dataType === 'real' || col.dataType === 'double precision' ? 'any' : undefined}
                      value={typeof val === 'string' ? val : ''}
                      required={required}
                      onChange={(e) => setFormValues((prev) => ({ ...prev, [col.name]: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30"
                    />
                  </div>
                );
              })}
              <div className="pt-2 flex items-center justify-end gap-2">
                <button type="button" onClick={() => setModalMode(null)} disabled={submitting} className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold disabled:opacity-50">Annuler</button>
                <button type="submit" disabled={submitting} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold disabled:opacity-50">
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {submitting ? 'Enregistrement...' : modalMode === 'create' ? 'Créer' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-[85] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4" onClick={() => !deleting && setDeleteTarget(null)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">Confirmer la suppression</h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Voulez-vous vraiment supprimer ce bulletin de paie ({String(deleteTarget.id ?? '')}) ? Cette action est journalisée.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} disabled={deleting} className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold disabled:opacity-50">Annuler</button>
              <button type="button" onClick={() => void handleConfirmDelete()} disabled={deleting} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50">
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

export function NeonHrSuitePage({ defaultTab = 'employes' }: NeonHrSuitePageProps) {
  const { can } = useAurora();
  const [activeTab, setActiveTab] = useState<HrTab>(defaultTab);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  if (!can('read', 'hr')) {
    return (
      <div className="p-6 max-w-xl mx-auto mt-10 rounded-2xl border border-rose-200 dark:border-rose-900/50 bg-[var(--aurora-surface)] text-center space-y-3">
        <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h1 className="text-base font-bold text-slate-900 dark:text-white">Accès réservé RH</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          La paie, les fiches employés et le recrutement nécessitent la permission <span className="font-mono">hr:read</span>. Contactez votre administrateur.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              RH, Paie &amp; Recrutement
            </h1>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-900/30 border border-sky-200 dark:border-sky-800 text-[11px] font-semibold text-sky-700 dark:text-sky-300">
              <ShieldCheck className="w-3 h-3" /> Accès RH
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Données sensibles issues en direct de Neon (erp.employes, paies, offres_emploi, candidatures).
          </p>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-[var(--aurora-border)] pb-3">
        {HR_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[var(--aurora-primary)] text-white shadow-sm'
                  : 'border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'employes' && (
        <NeonErpResourcePage
          key="employes"
          resource="employes"
          title="Employés"
          module="hr"
          embedded
        />
      )}
      {activeTab === 'paies' && <NeonPayrollTab />}
      {activeTab === 'offres_emploi' && (
        <NeonErpResourcePage
          key="offres_emploi"
          resource="offres_emploi"
          title="Offres d'emploi"
          module="hr"
          embedded
        />
      )}
      {activeTab === 'candidatures' && (
        <NeonErpResourcePage
          key="candidatures"
          resource="candidatures"
          title="Candidatures"
          module="hr"
          embedded
        />
      )}
    </div>
  );
}
