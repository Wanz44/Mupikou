import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Loader2,
  PackageCheck,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import type { ErpModule } from '../../utils/rbac';
import {
  createErpDocumentItem,
  deleteErpItem,
  fetchErpDocuments,
  receivePurchaseOrderItem,
  refundErpDocumentItem,
  updateErpDocumentItem,
  type ErpColumnInfo,
  type ErpCurrencyTotals,
  type ErpDocumentItem,
  type ErpDocumentLineInput,
} from '../../utils/erpApi';

export type ErpDocumentPageResource = 'bons_commande' | 'commandes' | 'factures' | 'remboursements';

interface NeonErpDocumentsPageProps {
  resource: ErpDocumentPageResource;
  title: string;
  subtitle?: string;
  module: ErpModule;
}

interface EditableLineDraft {
  key: string;
  reference: string;
  designation: string;
  unite: string;
  quantite: string;
  prix_unitaire: string;
  tva: string;
  remise: string;
}

function makeEmptyLine(): EditableLineDraft {
  return {
    key: `ln-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    reference: '',
    designation: '',
    unite: '',
    quantite: '1',
    prix_unitaire: '0',
    tva: '0',
    remise: '0',
  };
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

function isDateType(dataType: string): boolean {
  return dataType === 'date';
}

function isTimestampType(dataType: string): boolean {
  return dataType.startsWith('timestamp');
}

function formatMoney(amount: number, currency: string): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  const formatted = safeAmount.toLocaleString('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${formatted} ${currency}`;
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
    if (line[key] !== undefined && line[key] !== null) {
      return String(line[key]);
    }
  }
  return '';
}

function previewLinesTotals(lines: EditableLineDraft[]): {
  ht: number;
  tax: number;
  ttc: number;
} {
  let ht = 0;
  let tax = 0;
  let ttc = 0;
  for (const ln of lines) {
    const qty = Math.max(0, Number(ln.quantite.replace(',', '.')) || 0);
    const pu = Math.max(0, Number(ln.prix_unitaire.replace(',', '.')) || 0);
    const tva = Math.max(0, Number(ln.tva.replace(',', '.')) || 0);
    const rem = Math.max(0, Number(ln.remise.replace(',', '.')) || 0);
    const lHt = Math.max(0, qty * pu - rem);
    const lTax = lHt * (tva / 100);
    ht += lHt;
    tax += lTax;
    ttc += lHt + lTax;
  }
  const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
  return { ht: r2(ht), tax: r2(tax), ttc: r2(ttc) };
}

const HIDDEN_HEADER_COLUMNS = new Set([
  'company_id',
  'sous_total',
  'sous_total_ht',
  'subtotal',
  'subtotal_ht',
  'total_ht',
  'montant_ht',
  'tva',
  'total_tva',
  'montant_tva',
  'taxe',
  'tax_amount',
  'total',
  'total_ttc',
  'montant_total',
  'montant_ttc',
  'grand_total',
]);

export function NeonErpDocumentsPage({
  resource,
  title,
  subtitle,
  module,
}: NeonErpDocumentsPageProps) {
  const { getAuthToken, can, showToast, tr } = useAurora();

  const isRefundView = resource === 'remboursements';
  const [refundTarget, setRefundTarget] = useState<'factures' | 'commandes'>('factures');
  const effectiveDocResource: 'bons_commande' | 'commandes' | 'factures' = isRefundView
    ? refundTarget
    : resource;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableName, setTableName] = useState<string | null>(null);
  const [currencyColName, setCurrencyColName] = useState<string | null>(null);
  const [columns, setColumns] = useState<ErpColumnInfo[]>([]);
  const [items, setItems] = useState<ErpDocumentItem[]>([]);
  const [totalsByCurrency, setTotalsByCurrency] = useState<ErpCurrencyTotals[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const [searchDraft, setSearchDraft] = useState('');
  const [activeSearch, setActiveSearch] = useState('');

  // Create / Edit modal state
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingRow, setEditingRow] = useState<ErpDocumentItem | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  const [lineDrafts, setLineDrafts] = useState<EditableLineDraft[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Receive PO modal state
  const [receiveTarget, setReceiveTarget] = useState<ErpDocumentItem | null>(null);
  const [receiveDate, setReceiveDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [receiveNote, setReceiveNote] = useState('');
  const [receiving, setReceiving] = useState(false);

  // Refund modal state
  const [refundDocTarget, setRefundDocTarget] = useState<ErpDocumentItem | null>(null);
  const [refundMotif, setRefundMotif] = useState('');
  const [refunding, setRefunding] = useState(false);

  // Delete modal state
  const [deleteTarget, setDeleteTarget] = useState<ErpDocumentItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = !isRefundView && can('create', module);
  const canUpdate = !isRefundView && can('update', module);
  const canDelete = !isRefundView && can('delete', module);
  const canReceivePo =
    resource === 'bons_commande' && can('update', 'vendors') && can('adjust_stock', 'products');
  const canRefundDoc =
    (resource === 'factures' || resource === 'commandes') && can('update', 'sales');

  const editableColumns = useMemo(() => columns.filter((col) => col.editable), [columns]);
  const visibleColumns = useMemo(
    () => columns.filter((col) => !HIDDEN_HEADER_COLUMNS.has(col.name)),
    [columns]
  );

  const loadData = useCallback(
    async (targetPage: number, query: string) => {
      setLoading(true);
      setError(null);
      const res = await fetchErpDocuments(
        resource,
        {
          q: query,
          page: targetPage,
          pageSize,
          target: isRefundView ? refundTarget : undefined,
        },
        getAuthToken()
      );
      if (!res.ok) {
        setError(res.error);
        setItems([]);
        setTotalsByCurrency([]);
        setTotal(0);
        setLoading(false);
        return;
      }
      setTableName(res.data.table);
      setCurrencyColName(res.data.currencyColumn);
      setColumns(Array.isArray(res.data.columns) ? res.data.columns : []);
      setItems(Array.isArray(res.data.items) ? res.data.items : []);
      setTotalsByCurrency(Array.isArray(res.data.totalsByCurrency) ? res.data.totalsByCurrency : []);
      setTotal(Number(res.data.total) || 0);
      setPage(Number(res.data.page) || targetPage);
      setLoading(false);
    },
    [getAuthToken, isRefundView, pageSize, refundTarget, resource]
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
    setLineDrafts([makeEmptyLine()]);
    setEditingRow(null);
    setFormError(null);
    setModalMode('create');
  };

  const openEditModal = (row: ErpDocumentItem) => {
    const initial: Record<string, string | boolean> = {};
    for (const col of editableColumns) {
      initial[col.name] = toInputValue(row[col.name], col);
    }
    setFormValues(initial);
    const existingLines = Array.isArray(row.lines) ? row.lines : [];
    setLineDrafts(
      existingLines.length > 0
        ? existingLines.map((ln, idx) => ({
            key: `existing-${idx}-${String(ln.id ?? idx)}`,
            reference: pickLineField(ln, ['reference', 'article_ref', 'ref_article', 'sku', 'code_article']),
            designation: pickLineField(ln, ['designation', 'description', 'libelle', 'nom', 'produit', 'article']),
            unite: pickLineField(ln, ['unite', 'unit']),
            quantite: pickLineField(ln, ['quantite', 'qty', 'quantity', 'qte']) || '1',
            prix_unitaire: pickLineField(ln, ['prix_unitaire', 'prix', 'unit_price', 'tarif', 'pu', 'montant_unitaire']) || '0',
            tva: pickLineField(ln, ['tva', 'taux_tva', 'tax_rate', 'taux_taxe', 'taxe']) || '0',
            remise: pickLineField(ln, ['remise', 'discount', 'montant_remise']) || '0',
          }))
        : []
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
    if (submitting || !modalMode || isRefundView) return;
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

    if (currencyColName) {
      const cur = String(payload[currencyColName] ?? '').trim();
      if (!cur) {
        setFormError('La devise est obligatoire.');
        return;
      }
    }

    const parsedLines: ErpDocumentLineInput[] = [];
    for (let i = 0; i < lineDrafts.length; i += 1) {
      const d = lineDrafts[i];
      const qty = Number(d.quantite.replace(',', '.'));
      if (!Number.isFinite(qty) || qty <= 0) {
        setFormError(`Ligne ${i + 1} : la quantité doit être strictement positive.`);
        return;
      }
      const pu = Number((d.prix_unitaire || '0').replace(',', '.'));
      if (!Number.isFinite(pu) || pu < 0) {
        setFormError(`Ligne ${i + 1} : le prix unitaire doit être positif ou nul.`);
        return;
      }
      const tva = Number((d.tva || '0').replace(',', '.'));
      if (!Number.isFinite(tva) || tva < 0 || tva > 100) {
        setFormError(`Ligne ${i + 1} : le taux de TVA doit être entre 0 et 100.`);
        return;
      }
      const remise = Number((d.remise || '0').replace(',', '.'));
      if (!Number.isFinite(remise) || remise < 0) {
        setFormError(`Ligne ${i + 1} : la remise doit être positive ou nulle.`);
        return;
      }
      parsedLines.push({
        reference: d.reference.trim() || null,
        designation: d.designation.trim() || null,
        unite: d.unite.trim() || null,
        quantite: qty,
        prix_unitaire: pu,
        tva,
        remise,
      });
    }

    setSubmitting(true);
    try {
      if (modalMode === 'create') {
        const res = await createErpDocumentItem(
          effectiveDocResource,
          payload,
          parsedLines,
          getAuthToken()
        );
        if (!res.ok) {
          setFormError(res.error);
          showToast(res.error, 'error');
          return;
        }
        const c = res.data.item._computed;
        showToast(
          `Document créé. Total TTC calculé par le serveur : ${formatMoney(c.totalTtc, c.currency)}.`,
          'success'
        );
      } else if (editingRow && editingRow.id !== undefined) {
        const res = await updateErpDocumentItem(
          effectiveDocResource,
          editingRow.id as string | number,
          payload,
          parsedLines,
          getAuthToken()
        );
        if (!res.ok) {
          setFormError(res.error);
          showToast(res.error, 'error');
          return;
        }
        const c = res.data.item._computed;
        showToast(
          `Document mis à jour. Total TTC : ${formatMoney(c.totalTtc, c.currency)}.`,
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

  const handleConfirmReceive = async () => {
    if (!receiveTarget || receiveTarget.id === undefined || receiving) return;
    setReceiving(true);
    try {
      const res = await receivePurchaseOrderItem(
        receiveTarget.id as string | number,
        {
          date_mouvement: receiveDate.trim() || undefined,
          remarque: receiveNote.trim() || undefined,
        },
        getAuthToken()
      );
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast(
        `Bon de commande réceptionné : ${res.data.movementsCreated} entrée(s) ajoutée(s) dans le stock.`,
        'success'
      );
      setReceiveTarget(null);
      setReceiveNote('');
      await loadData(page, activeSearch);
    } finally {
      setReceiving(false);
    }
  };

  const handleConfirmRefund = async () => {
    if (!refundDocTarget || refundDocTarget.id === undefined || refunding) return;
    setRefunding(true);
    try {
      const targetKey = resource === 'commandes' ? 'commandes' : 'factures';
      const res = await refundErpDocumentItem(
        targetKey,
        refundDocTarget.id as string | number,
        refundMotif,
        getAuthToken()
      );
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast('Remboursement enregistré et inscrit au journal d’audit.', 'success');
      setRefundDocTarget(null);
      setRefundMotif('');
      await loadData(page, activeSearch);
    } finally {
      setRefunding(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteTarget.id === undefined || deleting) return;
    setDeleting(true);
    try {
      const res = await deleteErpItem(
        effectiveDocResource,
        deleteTarget.id as string | number,
        getAuthToken()
      );
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast(`Document supprimé de ${title}.`, 'success');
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
  const formCurrencyLabel =
    currencyColName && typeof formValues[currencyColName] === 'string' && formValues[currencyColName].trim()
      ? String(formValues[currencyColName]).trim().toUpperCase()
      : 'Devise';
  const livePreview = previewLinesTotals(lineDrafts);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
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
          {isRefundView && (
            <div className="inline-flex rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-0.5 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setRefundTarget('factures')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  refundTarget === 'factures'
                    ? 'bg-[var(--aurora-primary)] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Factures
              </button>
              <button
                type="button"
                onClick={() => setRefundTarget('commandes')}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  refundTarget === 'commandes'
                    ? 'bg-[var(--aurora-primary)] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Commandes
              </button>
            </div>
          )}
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
              {tr('New document', 'Nouveau document')}
            </button>
          )}
        </div>
      </div>

      {/* Per-currency server-computed totals strip (never mixes currencies) */}
      {!loading && !error && totalsByCurrency.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {totalsByCurrency.map((summary) => (
            <div
              key={summary.currency}
              className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] px-4 py-3.5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total page — {summary.currency}
                </span>
                <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                  {summary.documentCount} doc.
                </span>
              </div>
              <div className="mt-1.5 text-lg font-bold font-mono-num text-slate-900 dark:text-white">
                {formatMoney(summary.totalTtc, summary.currency)}
              </div>
              <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                <span>HT : {formatMoney(summary.totalHt, summary.currency)}</span>
                <span>TVA : {formatMoney(summary.taxAmount, summary.currency)}</span>
              </div>
            </div>
          ))}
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
                placeholder={tr('Search documents...', 'Rechercher un document...')}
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
          <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
            {total} {total > 1 ? 'documents' : 'document'}
          </span>
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--aurora-primary)]" role="status" />
            <span className="text-xs font-medium">Chargement des documents depuis Neon...</span>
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
                ? 'Aucun document ne correspond à votre recherche.'
                : isRefundView
                ? `Aucun remboursement enregistré pour les ${refundTarget}.`
                : "Aucun document n'est encore enregistré pour votre entreprise."}
            </p>
            {canCreate && !activeSearch && editableColumns.length > 0 && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Créer un premier document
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
                  <th className="py-3 px-4 whitespace-nowrap text-right">Lignes</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Total HT</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">TVA</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">Total TTC</th>
                  {(canUpdate || canDelete || canReceivePo || canRefundDoc) && (
                    <th className="py-3 px-4 text-right whitespace-nowrap">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
                {items.map((row, idx) => {
                  const c = row._computed;
                  return (
                    <tr
                      key={String(row.id ?? idx)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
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
                      <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {c.lineCount}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap text-slate-700 dark:text-slate-200">
                        {formatMoney(c.subtotalHt, c.currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {formatMoney(c.taxAmount, c.currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num font-semibold whitespace-nowrap text-slate-900 dark:text-white">
                        {formatMoney(c.totalTtc, c.currency)}
                        {resource === 'bons_commande' && c.received && (
                          <span className="ml-2 inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="w-3 h-3" /> Reçu
                          </span>
                        )}
                        {(resource === 'factures' || resource === 'commandes' || isRefundView) && c.refunded && (
                          <span className="ml-2 inline-flex items-center gap-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                            <RotateCcw className="w-3 h-3" /> Remboursé
                          </span>
                        )}
                      </td>
                      {(canUpdate || canDelete || canReceivePo || canRefundDoc) && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {canReceivePo && !c.received && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReceiveDate(new Date().toISOString().slice(0, 10));
                                  setReceiveNote('');
                                  setReceiveTarget(row);
                                }}
                                aria-label="Réceptionner en stock"
                                title="Réceptionner en stock"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 text-[11px] font-semibold"
                              >
                                <PackageCheck className="w-3.5 h-3.5" />
                                Réceptionner
                              </button>
                            )}
                            {canRefundDoc && !c.refunded && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRefundMotif('');
                                  setRefundDocTarget(row);
                                }}
                                aria-label="Rembourser"
                                title="Enregistrer un remboursement"
                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 text-[11px] font-semibold"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Rembourser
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

      {/* Create / Edit Document Modal with Lines */}
      {modalMode && (
        <div
          className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="erp-doc-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--aurora-border)]">
              <h2 id="erp-doc-modal-title" className="text-sm font-bold text-slate-900 dark:text-white">
                {modalMode === 'create' ? `Nouveau — ${title}` : `Modifier — ${title}`}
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
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300"
                >
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {editableColumns.map((col) => {
                  const required =
                    col.name === currencyColName ||
                    (!col.isNullable && !col.hasDefault && !col.isIdentity && modalMode === 'create');
                  const val = formValues[col.name];
                  const inputId = `erp-doc-field-${col.name}`;

                  if (isBooleanType(col.dataType, col.udtName)) {
                    return (
                      <label
                        key={col.name}
                        htmlFor={inputId}
                        className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer pt-5"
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
                        placeholder={col.name === currencyColName ? 'ex: USD, EUR, CDF' : undefined}
                        value={typeof val === 'string' ? val : ''}
                        required={required}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [col.name]: e.target.value }))
                        }
                        className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30"
                      />
                    </div>
                  );
                })}
              </div>

              {/* Lines editor */}
              <div className="space-y-2.5 border-t border-[var(--aurora-border)] pt-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                      Lignes du document (erp.lignes)
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Les totaux HT, TVA et TTC définitifs sont toujours recalculés par le serveur.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLineDrafts((prev) => [...prev, makeEmptyLine()])}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Plus className="w-3.5 h-3.5" /> Ajouter une ligne
                  </button>
                </div>

                {lineDrafts.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                    Aucune ligne ajoutée.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-[var(--aurora-border)]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[var(--aurora-surface-subtle)] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                        <tr>
                          <th className="py-2 px-2">Référence</th>
                          <th className="py-2 px-2">Désignation</th>
                          <th className="py-2 px-2">Unité</th>
                          <th className="py-2 px-2 w-20">Qté</th>
                          <th className="py-2 px-2 w-24">Prix u.</th>
                          <th className="py-2 px-2 w-20">TVA %</th>
                          <th className="py-2 px-2 w-24">Remise</th>
                          <th className="py-2 px-2 w-10" />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--aurora-border)]">
                        {lineDrafts.map((ln) => (
                          <tr key={ln.key}>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={ln.reference}
                                onChange={(e) =>
                                  setLineDrafts((prev) =>
                                    prev.map((x) => (x.key === ln.key ? { ...x, reference: e.target.value } : x))
                                  )
                                }
                                placeholder="REF-01"
                                className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={ln.designation}
                                onChange={(e) =>
                                  setLineDrafts((prev) =>
                                    prev.map((x) => (x.key === ln.key ? { ...x, designation: e.target.value } : x))
                                  )
                                }
                                placeholder="Article / Service"
                                className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="text"
                                value={ln.unite}
                                onChange={(e) =>
                                  setLineDrafts((prev) =>
                                    prev.map((x) => (x.key === ln.key ? { ...x, unite: e.target.value } : x))
                                  )
                                }
                                placeholder="Pcs"
                                className="w-20 px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={ln.quantite}
                                onChange={(e) =>
                                  setLineDrafts((prev) =>
                                    prev.map((x) => (x.key === ln.key ? { ...x, quantite: e.target.value } : x))
                                  )
                                }
                                className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-mono-num"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={ln.prix_unitaire}
                                onChange={(e) =>
                                  setLineDrafts((prev) =>
                                    prev.map((x) => (x.key === ln.key ? { ...x, prix_unitaire: e.target.value } : x))
                                  )
                                }
                                className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-mono-num"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                max="100"
                                value={ln.tva}
                                onChange={(e) =>
                                  setLineDrafts((prev) =>
                                    prev.map((x) => (x.key === ln.key ? { ...x, tva: e.target.value } : x))
                                  )
                                }
                                className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-mono-num"
                              />
                            </td>
                            <td className="p-1.5">
                              <input
                                type="number"
                                step="any"
                                min="0"
                                value={ln.remise}
                                onChange={(e) =>
                                  setLineDrafts((prev) =>
                                    prev.map((x) => (x.key === ln.key ? { ...x, remise: e.target.value } : x))
                                  )
                                }
                                className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-mono-num"
                              />
                            </td>
                            <td className="p-1.5 text-center">
                              <button
                                type="button"
                                onClick={() => setLineDrafts((prev) => prev.filter((x) => x.key !== ln.key))}
                                aria-label="Retirer la ligne"
                                className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="flex flex-wrap justify-end gap-x-5 gap-y-1 text-xs font-mono-num pt-1 text-slate-600 dark:text-slate-300">
                  <span>Aperçu HT : {formatMoney(livePreview.ht, formCurrencyLabel)}</span>
                  <span>TVA : {formatMoney(livePreview.tax, formCurrencyLabel)}</span>
                  <span className="font-bold text-slate-900 dark:text-white">
                    TTC : {formatMoney(livePreview.ttc, formCurrencyLabel)}
                  </span>
                </div>
              </div>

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
                  {submitting ? 'Enregistrement...' : modalMode === 'create' ? 'Créer' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Receive PO Confirmation Modal */}
      {receiveTarget && (
        <div
          className="fixed inset-0 z-[85] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !receiving && setReceiveTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="erp-receive-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2.5 text-emerald-600 dark:text-emerald-400">
              <PackageCheck className="w-5 h-5 shrink-0" />
              <h2 id="erp-receive-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Réceptionner le bon de commande
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Une entrée dans <span className="font-mono">stock.mouvements</span> sera créée une seule fois pour chaque référence du bon ({String(receiveTarget.id ?? '')}).
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Date de réception
                </label>
                <input
                  type="date"
                  value={receiveDate}
                  onChange={(e) => setReceiveDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                  Remarque (optionnel)
                </label>
                <input
                  type="text"
                  value={receiveNote}
                  onChange={(e) => setReceiveNote(e.target.value)}
                  placeholder="N° de bordereau de livraison..."
                  className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReceiveTarget(null)}
                disabled={receiving}
                className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmReceive()}
                disabled={receiving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {receiving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {receiving ? 'Réception...' : 'Confirmer la réception'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Refund Confirmation Modal */}
      {refundDocTarget && (
        <div
          className="fixed inset-0 z-[85] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !refunding && setRefundDocTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="erp-refund-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2.5 text-amber-600 dark:text-amber-400">
              <RotateCcw className="w-5 h-5 shrink-0" />
              <h2 id="erp-refund-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Confirmer le remboursement
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Le document ({String(refundDocTarget.id ?? '')}) sera marqué comme remboursé et journalisé dans <span className="font-mono">erp.journal_audit</span>.
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                Motif (optionnel)
              </label>
              <input
                type="text"
                value={refundMotif}
                onChange={(e) => setRefundMotif(e.target.value)}
                placeholder="Ex. : retour client, erreur de facturation..."
                className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefundDocTarget(null)}
                disabled={refunding}
                className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmRefund()}
                disabled={refunding}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {refunding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {refunding ? 'Enregistrement...' : 'Confirmer le remboursement'}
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
            aria-labelledby="erp-doc-delete-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 id="erp-doc-delete-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Confirmer la suppression
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Voulez-vous vraiment supprimer ce document ({String(deleteTarget.id ?? '')}) et ses lignes ?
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
