import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Loader2,
  PackageMinus,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import {
  completeManufacturingOrderItem,
  createManufacturingOrderItem,
  deleteErpItem,
  fetchManufacturingOrders,
  updateManufacturingOrderItem,
  type ErpColumnInfo,
  type ManufacturingOrderItem,
  type ManufacturingOrderLineInput,
} from '../../utils/erpApi';

interface ComponentDraft {
  key: string;
  reference: string;
  designation: string;
  unite: string;
  quantite: string;
}

function makeEmptyComponent(): ComponentDraft {
  return {
    key: `cmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    reference: '',
    designation: '',
    unite: '',
    quantite: '1',
  };
}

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
  if (isBooleanType(col.dataType, col.udtName)) return Boolean(value);
  if (value === null || value === undefined) return '';
  if (isDateType(col.dataType)) return String(value).slice(0, 10);
  if (isTimestampType(col.dataType)) {
    const d = new Date(String(value));
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 16);
  }
  return String(value);
}

function pickLineField(line: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    if (line[key] !== undefined && line[key] !== null) return String(line[key]);
  }
  return '';
}

export function NeonProductionPage() {
  const { getAuthToken, can, showToast } = useAurora();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableName, setTableName] = useState<string | null>(null);
  const [columns, setColumns] = useState<ErpColumnInfo[]>([]);
  const [items, setItems] = useState<ManufacturingOrderItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [searchDraft, setSearchDraft] = useState('');
  const [activeSearch, setActiveSearch] = useState('');

  // Create / Edit modal
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingRow, setEditingRow] = useState<ManufacturingOrderItem | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  const [componentDrafts, setComponentDrafts] = useState<ComponentDraft[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Complete OF modal
  const [completeTarget, setCompleteTarget] = useState<ManufacturingOrderItem | null>(null);
  const [completeDate, setCompleteDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [completeNote, setCompleteNote] = useState('');
  const [completing, setCompleting] = useState(false);

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<ManufacturingOrderItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = can('create', 'production');
  const canUpdate = can('update', 'production');
  const canDelete = can('delete', 'production');
  const canComplete = can('update', 'production') && can('adjust_stock', 'products');

  const editableColumns = useMemo(() => columns.filter((col) => col.editable), [columns]);
  const visibleColumns = useMemo(() => columns.filter((col) => col.name !== 'company_id'), [columns]);

  const loadData = useCallback(
    async (targetPage: number, query: string) => {
      setLoading(true);
      setError(null);
      const res = await fetchManufacturingOrders({ q: query, page: targetPage, pageSize }, getAuthToken());
      if (!res.ok) {
        setError(res.error);
        setItems([]);
        setTotal(0);
        setLoading(false);
        return;
      }
      setTableName(res.data.table);
      setColumns(Array.isArray(res.data.columns) ? res.data.columns : []);
      setItems(Array.isArray(res.data.items) ? res.data.items : []);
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
    setComponentDrafts([makeEmptyComponent()]);
    setEditingRow(null);
    setFormError(null);
    setModalMode('create');
  };

  const openEditModal = (row: ManufacturingOrderItem) => {
    const initial: Record<string, string | boolean> = {};
    for (const col of editableColumns) {
      initial[col.name] = toInputValue(row[col.name], col);
    }
    setFormValues(initial);
    const existingLines = Array.isArray(row.lines) ? row.lines : [];
    setComponentDrafts(
      existingLines.map((ln, idx) => ({
        key: `cmp-existing-${idx}-${String(ln.id ?? idx)}`,
        reference: pickLineField(ln, ['reference', 'article_ref', 'ref_article', 'sku', 'code_article', 'composant_ref']),
        designation: pickLineField(ln, ['designation', 'description', 'libelle', 'nom', 'produit', 'article', 'composant']),
        unite: pickLineField(ln, ['unite', 'unit']),
        quantite: pickLineField(ln, ['quantite', 'qty', 'quantity', 'qte']) || '1',
      }))
    );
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
      } else {
        payload[col.name] = str;
      }
    }

    const lines: ManufacturingOrderLineInput[] = [];
    for (let i = 0; i < componentDrafts.length; i += 1) {
      const d = componentDrafts[i];
      const qty = Number(d.quantite.replace(',', '.'));
      if (!Number.isFinite(qty) || qty <= 0) {
        setFormError(`Composant ligne ${i + 1} : la quantité doit être strictement positive.`);
        return;
      }
      lines.push({
        reference: d.reference.trim() || null,
        designation: d.designation.trim() || null,
        unite: d.unite.trim() || null,
        quantite: qty,
      });
    }

    setSubmitting(true);
    try {
      if (modalMode === 'create') {
        const res = await createManufacturingOrderItem(payload, lines, getAuthToken());
        if (!res.ok) {
          setFormError(res.error);
          showToast(res.error, 'error');
          return;
        }
        showToast(
          `Ordre de fabrication créé (${res.data.item._computed.componentCount} composant(s)).`,
          'success'
        );
      } else if (editingRow && editingRow.id !== undefined) {
        const res = await updateManufacturingOrderItem(
          editingRow.id as string | number,
          payload,
          editingRow._computed.completed ? undefined : lines,
          getAuthToken()
        );
        if (!res.ok) {
          setFormError(res.error);
          showToast(res.error, 'error');
          return;
        }
        showToast('Ordre de fabrication mis à jour.', 'success');
      }
      setModalMode(null);
      setEditingRow(null);
      await loadData(page, activeSearch);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmComplete = async () => {
    if (!completeTarget || completeTarget.id === undefined || completing) return;
    setCompleting(true);
    try {
      const res = await completeManufacturingOrderItem(
        completeTarget.id as string | number,
        {
          date_mouvement: completeDate.trim() || undefined,
          remarque: completeNote.trim() || undefined,
        },
        getAuthToken()
      );
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast(
        `Ordre terminé : ${res.data.movementsCreated} sortie(s) de composants enregistrée(s) dans le stock.`,
        'success'
      );
      setCompleteTarget(null);
      setCompleteNote('');
      await loadData(page, activeSearch);
    } finally {
      setCompleting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteTarget.id === undefined || deleting) return;
    setDeleting(true);
    try {
      const res = await deleteErpItem('ordres_fabrication', deleteTarget.id as string | number, getAuthToken());
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast('Ordre de fabrication supprimé.', 'success');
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
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Production — Ordres de fabrication
            </h1>
            {tableName && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                <Database className="w-3 h-3" /> erp.{tableName}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Composants lus dans erp.lignes (document_type = « fabrication »). Terminer un ordre sort les composants du stock une seule fois.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadData(page, activeSearch)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={openCreateModal}
              disabled={loading || editableColumns.length === 0 || Boolean(error)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Nouvel ordre
            </button>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] overflow-hidden shadow-sm">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--aurora-border)] flex flex-wrap items-center justify-between gap-3 bg-[var(--aurora-surface-subtle)]">
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 min-w-[220px] max-w-md">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="Rechercher un ordre..."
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
          <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
            {total} {total > 1 ? 'ordres' : 'ordre'}
          </span>
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--aurora-primary)]" role="status" />
            <span className="text-xs font-medium">Chargement des ordres depuis Neon...</span>
          </div>
        ) : error ? (
          <div className="py-14 px-6 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Impossible de charger les données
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
              Réessayer
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 px-6 flex flex-col items-center justify-center text-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">
              Aucune donnée
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
              {activeSearch
                ? 'Aucun ordre ne correspond à votre recherche.'
                : "Aucun ordre de fabrication n'est encore enregistré pour votre entreprise."}
            </p>
            {canCreate && !activeSearch && editableColumns.length > 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Créer un ordre de fabrication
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
                  <th className="py-3 px-4 whitespace-nowrap">Composants (par unité)</th>
                  <th className="py-3 px-4 whitespace-nowrap">État</th>
                  {(canUpdate || canDelete || canComplete) && (
                    <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
                {items.map((row, idx) => {
                  const c = row._computed;
                  return (
                    <tr key={String(row.id ?? idx)} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      {visibleColumns.map((col) => (
                        <td
                          key={col.name}
                          className={`py-3 px-4 max-w-[220px] truncate text-slate-700 dark:text-slate-200 ${
                            col.name === 'id' || isNumericType(col.dataType) || isDateType(col.dataType) || isTimestampType(col.dataType)
                              ? 'font-mono-num whitespace-nowrap'
                              : ''
                          }`}
                          title={formatCellValue(row[col.name], col)}
                        >
                          {formatCellValue(row[col.name], col)}
                        </td>
                      ))}
                      <td className="py-3 px-4 whitespace-nowrap font-mono-num text-slate-600 dark:text-slate-300">
                        {c.componentCount === 0
                          ? '0'
                          : c.qtyByUnit.map((u) => `${u.totalQty} ${u.unit}`).join(' · ')}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {c.completed ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Terminé
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            En cours
                          </span>
                        )}
                      </td>
                      {(canUpdate || canDelete || canComplete) && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {canComplete && !c.completed && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCompleteDate(new Date().toISOString().slice(0, 10));
                                  setCompleteNote('');
                                  setCompleteTarget(row);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-[11px] font-semibold"
                              >
                                <PackageMinus className="w-3.5 h-3.5" />
                                Terminer
                              </button>
                            )}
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
                  );
                })}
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

      {/* Create / Edit OF Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="erp-of-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--aurora-border)]">
              <h2 id="erp-of-modal-title" className="text-sm font-bold text-slate-900 dark:text-white">
                {modalMode === 'create' ? 'Nouvel ordre de fabrication' : 'Modifier l’ordre de fabrication'}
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

            <form onSubmit={handleSubmitForm} className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {formError && (
                <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {editableColumns.map((col) => {
                  const required = !col.isNullable && !col.hasDefault && !col.isIdentity && modalMode === 'create';
                  const val = formValues[col.name];
                  const inputId = `erp-of-field-${col.name}`;
                  if (isBooleanType(col.dataType, col.udtName)) {
                    return (
                      <label key={col.name} htmlFor={inputId} className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer pt-5">
                        <input
                          id={inputId}
                          type="checkbox"
                          checked={Boolean(val)}
                          onChange={(e) => setFormValues((prev) => ({ ...prev, [col.name]: e.target.checked }))}
                          className="rounded border-slate-300 text-[var(--aurora-primary)]"
                        />
                        <span>{formatColumnLabel(col.name)}</span>
                      </label>
                    );
                  }
                  return (
                    <div key={col.name}>
                      <label htmlFor={inputId} className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                        {formatColumnLabel(col.name)}
                        {required && <span className="text-rose-500 ml-0.5">*</span>}
                      </label>
                      <input
                        id={inputId}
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
              </div>

              <div className="space-y-2.5 border-t border-[var(--aurora-border)] pt-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Composants à consommer (erp.lignes · fabrication)
                    </h3>
                    {editingRow?._computed.completed && (
                      <p className="text-[11px] text-amber-600 dark:text-amber-400">
                        Ordre déjà terminé : la liste des composants est figée.
                      </p>
                    )}
                  </div>
                  {!editingRow?._computed.completed && (
                    <button
                      type="button"
                      onClick={() => setComponentDrafts((prev) => [...prev, makeEmptyComponent()])}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Plus className="w-3.5 h-3.5" /> Ajouter un composant
                    </button>
                  )}
                </div>

                {componentDrafts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                    Aucun composant renseigné.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[var(--aurora-border)]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[var(--aurora-surface-subtle)] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="py-2 px-2">Référence stock</th>
                          <th className="py-2 px-2">Désignation</th>
                          <th className="py-2 px-2 w-24">Unité</th>
                          <th className="py-2 px-2 w-24">Quantité</th>
                          {!editingRow?._computed.completed && <th className="py-2 px-2 w-10" />}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--aurora-border)]">
                        {componentDrafts.map((cmp) => (
                          <tr key={cmp.key}>
                            <td className="p-1.5">
                              <input
                                type="text"
                                disabled={Boolean(editingRow?._computed.completed)}
                                value={cmp.reference}
                                onChange={(e) => setComponentDrafts((prev) => prev.map((x) => (x.key === cmp.key ? { ...x, reference: e.target.value } : x)))}
                                placeholder="MAT-01"
                                className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs disabled:opacity-60"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                disabled={Boolean(editingRow?._computed.completed)}
                                value={cmp.designation}
                                onChange={(e) => setComponentDrafts((prev) => prev.map((x) => (x.key === cmp.key ? { ...x, designation: e.target.value } : x)))}
                                placeholder="Composant"
                                className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs disabled:opacity-60"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                disabled={Boolean(editingRow?._computed.completed)}
                                value={cmp.unite}
                                onChange={(e) => setComponentDrafts((prev) => prev.map((x) => (x.key === cmp.key ? { ...x, unite: e.target.value } : x)))}
                                placeholder="Kg, Pcs..."
                                className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs disabled:opacity-60"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                disabled={Boolean(editingRow?._computed.completed)}
                                value={cmp.quantite}
                                onChange={(e) => setComponentDrafts((prev) => prev.map((x) => (x.key === cmp.key ? { ...x, quantite: e.target.value } : x)))}
                                className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-mono-num disabled:opacity-60"
                              />
                            </td>
                            {!editingRow?._computed.completed && (
                              <td className="p-1.5 text-center">
                                <button
                                  type="button"
                                  onClick={() => setComponentDrafts((prev) => prev.filter((x) => x.key !== cmp.key))}
                                  aria-label="Retirer"
                                  className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button type="button" onClick={closeModal} disabled={submitting} className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50">
                  Annuler
                </button>
                <button type="submit" disabled={submitting} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold disabled:opacity-50">
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {submitting ? 'Enregistrement...' : modalMode === 'create' ? 'Créer' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Complete OF Confirmation Modal */}
      {completeTarget && (
        <div
          className="fixed inset-0 z-[85] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !completing && setCompleteTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="erp-of-complete-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400">
              <PackageMinus className="w-5 h-5 shrink-0" />
              <h2 id="erp-of-complete-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Terminer l&apos;ordre de fabrication
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Une sortie dans <span className="font-mono">stock.mouvements</span> sera créée une seule fois pour chaque référence composant de l&apos;ordre ({String(completeTarget.id ?? '')}).
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Date de sortie
                </label>
                <input
                  type="date"
                  value={completeDate}
                  onChange={(e) => setCompleteDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Remarque (optionnel)
                </label>
                <input
                  type="text"
                  value={completeNote}
                  onChange={(e) => setCompleteNote(e.target.value)}
                  placeholder="Observation atelier..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setCompleteTarget(null)} disabled={completing} className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50">
                Annuler
              </button>
              <button type="button" onClick={() => void handleConfirmComplete()} disabled={completing} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50">
                {completing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {completing ? 'Validation...' : 'Confirmer et sortir du stock'}
              </button>
            </div>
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
            aria-labelledby="erp-of-delete-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 id="erp-of-delete-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Confirmer la suppression
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Voulez-vous vraiment supprimer l&apos;ordre ({String(deleteTarget.id ?? '')}) et ses composants ?
              Cette action est enregistrée dans le journal d&apos;audit.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} disabled={deleting} className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50">
                Annuler
              </button>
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
