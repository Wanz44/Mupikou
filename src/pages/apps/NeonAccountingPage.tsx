import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Database,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import {
  createAccountingPieceItem,
  deleteAccountingPieceItem,
  fetchAccountingEntries,
  type AccountingLineInput,
  type CurrencyBalanceSummary,
  type ErpColumnInfo,
} from '../../utils/erpApi';

interface PieceLineDraft {
  key: string;
  compte: string;
  libelle: string;
  devise: string;
  debit: string;
  credit: string;
}

function makeEmptyLine(defaultCurrency = ''): PieceLineDraft {
  return {
    key: `ecr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    compte: '',
    libelle: '',
    devise: defaultCurrency,
    debit: '',
    credit: '',
  };
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function formatMoney(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${safe.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${currency}`;
}

function formatColumnLabel(name: string): string {
  const cleaned = name.replace(/_/g, ' ').trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : name;
}

function formatCellValue(value: unknown, col: ErpColumnInfo): string {
  if (value === null || value === undefined || value === '') return '—';
  if (col.dataType === 'boolean' || col.udtName === 'bool') return value ? 'Oui' : 'Non';
  if (col.dataType.startsWith('timestamp')) {
    const d = new Date(String(value));
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString('fr-FR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    }
  }
  if (col.dataType === 'date') {
    const raw = String(value).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const [y, m, d] = raw.split('-');
      return `${d}/${m}/${y}`;
    }
  }
  return String(value);
}

function computeDraftBalances(drafts: PieceLineDraft[]): CurrencyBalanceSummary[] {
  const map = new Map<string, CurrencyBalanceSummary>();
  for (const d of drafts) {
    const cur = d.devise.trim().toUpperCase();
    if (!cur) continue;
    const debit = Math.max(0, Number((d.debit || '0').replace(',', '.')) || 0);
    const credit = Math.max(0, Number((d.credit || '0').replace(',', '.')) || 0);
    let b = map.get(cur);
    if (!b) {
      b = { currency: cur, lineCount: 0, totalDebit: 0, totalCredit: 0, difference: 0, balanced: true };
      map.set(cur, b);
    }
    b.lineCount += 1;
    b.totalDebit = round2(b.totalDebit + debit);
    b.totalCredit = round2(b.totalCredit + credit);
  }
  return Array.from(map.values())
    .map((b) => {
      const diff = round2(b.totalDebit - b.totalCredit);
      return { ...b, difference: diff, balanced: Math.abs(diff) < 0.005 };
    })
    .sort((a, b) => a.currency.localeCompare(b.currency, 'fr'));
}

export function NeonAccountingPage() {
  const { getAuthToken, can, showToast } = useAurora();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableName, setTableName] = useState<string | null>(null);
  const [columns, setColumns] = useState<ErpColumnInfo[]>([]);
  const [pieceColName, setPieceColName] = useState<string | null>(null);
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [balanceByCurrency, setBalanceByCurrency] = useState<CurrencyBalanceSummary[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const pageSize = 50;

  const [searchDraft, setSearchDraft] = useState('');
  const [activeSearch, setActiveSearch] = useState('');

  // Create balanced piece modal
  const [createOpen, setCreateOpen] = useState(false);
  const [pieceRef, setPieceRef] = useState('');
  const [pieceDate, setPieceDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [lineDrafts, setLineDrafts] = useState<PieceLineDraft[]>([makeEmptyLine('USD'), makeEmptyLine('USD')]);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Delete piece modal
  const [deleteTarget, setDeleteTarget] = useState<{ id: string | number; pieceRef?: string } | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = can('create', 'accounting');
  const canDelete = can('update', 'accounting');

  const visibleColumns = useMemo(() => columns.filter((col) => col.name !== 'company_id'), [columns]);
  const draftBalances = useMemo(() => computeDraftBalances(lineDrafts), [lineDrafts]);

  const loadData = useCallback(
    async (targetPage: number, query: string) => {
      setLoading(true);
      setError(null);
      const res = await fetchAccountingEntries({ q: query, page: targetPage, pageSize }, getAuthToken());
      if (!res.ok) {
        setError(res.error);
        setItems([]);
        setBalanceByCurrency([]);
        setTotal(0);
        setLoading(false);
        return;
      }
      setTableName(res.data.table);
      setColumns(Array.isArray(res.data.columns) ? res.data.columns : []);
      setPieceColName(res.data.columnMapping?.piece ?? null);
      setItems(Array.isArray(res.data.items) ? res.data.items : []);
      setBalanceByCurrency(Array.isArray(res.data.balanceByCurrency) ? res.data.balanceByCurrency : []);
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
    setPieceRef('');
    setPieceDate(new Date().toISOString().slice(0, 10));
    setLineDrafts([makeEmptyLine('USD'), makeEmptyLine('USD')]);
    setFormError(null);
    setCreateOpen(true);
  };

  const handleSubmitPiece = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormError(null);

    const parsedLines: AccountingLineInput[] = [];
    for (let i = 0; i < lineDrafts.length; i += 1) {
      const d = lineDrafts[i];
      const cur = d.devise.trim().toUpperCase();
      if (!cur) {
        setFormError(`Ligne ${i + 1} : la devise est obligatoire.`);
        return;
      }
      const debit = Number((d.debit || '0').replace(',', '.'));
      const credit = Number((d.credit || '0').replace(',', '.'));
      if (!Number.isFinite(debit) || debit < 0 || !Number.isFinite(credit) || credit < 0) {
        setFormError(`Ligne ${i + 1} : débit et crédit doivent être des montants positifs ou nuls.`);
        return;
      }
      if (debit === 0 && credit === 0) {
        setFormError(`Ligne ${i + 1} : saisissez un montant débit ou crédit strictement positif.`);
        return;
      }
      parsedLines.push({
        compte: d.compte.trim() || null,
        libelle: d.libelle.trim() || null,
        devise: cur,
        debit,
        credit,
        date_ecriture: pieceDate.trim() || undefined,
      });
    }

    setSubmitting(true);
    try {
      const res = await createAccountingPieceItem(
        {
          pieceRef: pieceRef.trim() || undefined,
          date_ecriture: pieceDate.trim() || undefined,
          lines: parsedLines,
        },
        getAuthToken()
      );
      if (!res.ok) {
        setFormError(res.error);
        showToast(res.error, 'error');
        return;
      }
      const summary = res.data.balanceByCurrency
        .map((b) => formatMoney(b.totalDebit, b.currency))
        .join(' · ');
      showToast(
        `Pièce comptable équilibrée enregistrée${res.data.pieceRef ? ` (${res.data.pieceRef})` : ''} : ${summary}.`,
        'success'
      );
      setCreateOpen(false);
      await loadData(1, activeSearch);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      const res = await deleteAccountingPieceItem(deleteTarget.id, deleteTarget.pieceRef, getAuthToken());
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast(
        `Pièce supprimée (${res.data.deletedCount} ligne(s)).`,
        'success'
      );
      setDeleteTarget(null);
      await loadData(page, activeSearch);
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
              Comptabilité — Écritures
            </h1>
            {tableName && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                <Database className="w-3 h-3" /> erp.{tableName}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Toute pièce comptable est vérifiée côté serveur et refusée si total débit ≠ total crédit dans une devise.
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
              disabled={loading || Boolean(error)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              Nouvelle pièce équilibrée
            </button>
          )}
        </div>
      </div>

      {/* Balance strip strictly per currency */}
      {!loading && !error && balanceByCurrency.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {balanceByCurrency.map((b) => (
            <div
              key={b.currency}
              className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] px-4 py-3.5 shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Balance page — {b.currency}
                </span>
                {b.balanced ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Équilibrée
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    <AlertTriangle className="w-3.5 h-3.5" /> Écart : {formatMoney(b.difference, b.currency)}
                  </span>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap justify-between gap-2 text-xs font-mono-num text-slate-800 dark:text-slate-100">
                <span>Débit : {formatMoney(b.totalDebit, b.currency)}</span>
                <span>Crédit : {formatMoney(b.totalCredit, b.currency)}</span>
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
                placeholder="Rechercher une écriture..."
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
            {total} {total > 1 ? 'lignes' : 'ligne'}
          </span>
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 dark:text-slate-400">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--aurora-primary)]" role="status" />
            <span className="text-xs font-medium">Chargement des écritures depuis Neon...</span>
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
                ? 'Aucune écriture ne correspond à votre recherche.'
                : "Aucune écriture comptable n'est encore enregistrée pour votre entreprise."}
            </p>
            {canCreate && !activeSearch && (
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Saisir une première pièce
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
                  {canDelete && (
                    <th className="py-3 px-4 text-right whitespace-nowrap">Supprimer pièce</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
                {items.map((row, idx) => {
                  const rowPieceRef = pieceColName ? String(row[pieceColName] ?? '').trim() : '';
                  return (
                    <tr key={String(row.id ?? idx)} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      {visibleColumns.map((col) => (
                        <td
                          key={col.name}
                          className={`py-3 px-4 max-w-[240px] truncate text-slate-700 dark:text-slate-200 ${
                            col.name === 'id' || col.name === 'debit' || col.name === 'credit' || col.dataType === 'numeric' || col.dataType === 'date'
                              ? 'font-mono-num whitespace-nowrap'
                              : ''
                          }`}
                          title={formatCellValue(row[col.name], col)}
                        >
                          {formatCellValue(row[col.name], col)}
                        </td>
                      ))}
                      {canDelete && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteTarget({
                                id: (row.id ?? '') as string | number,
                                pieceRef: rowPieceRef || undefined,
                              })
                            }
                            aria-label="Supprimer la pièce"
                            className="p-1.5 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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

      {/* Create Balanced Piece Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !submitting && setCreateOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="erp-acc-modal-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--aurora-border)]">
              <h2 id="erp-acc-modal-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Nouvelle pièce comptable (débit = crédit par devise)
              </h2>
              <button
                type="button"
                onClick={() => !submitting && setCreateOpen(false)}
                disabled={submitting}
                aria-label="Fermer"
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPiece} className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
              {formError && (
                <div role="alert" className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
                  {formError}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    N° de pièce (optionnel)
                  </label>
                  <input
                    type="text"
                    value={pieceRef}
                    onChange={(e) => setPieceRef(e.target.value)}
                    placeholder="Généré automatiquement si vide"
                    className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                    Date d&apos;écriture
                  </label>
                  <input
                    type="date"
                    value={pieceDate}
                    onChange={(e) => setPieceDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                    Lignes de la pièce
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      const lastCur = lineDrafts[lineDrafts.length - 1]?.devise || 'USD';
                      setLineDrafts((prev) => [...prev, makeEmptyLine(lastCur)]);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Plus className="w-3.5 h-3.5" /> Ajouter une ligne
                  </button>
                </div>

                <div className="overflow-x-auto rounded-xl border border-[var(--aurora-border)]">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-[var(--aurora-surface-subtle)] text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      <tr>
                        <th className="py-2 px-2 w-28">Compte</th>
                        <th className="py-2 px-2">Libellé</th>
                        <th className="py-2 px-2 w-24">Devise *</th>
                        <th className="py-2 px-2 w-28">Débit</th>
                        <th className="py-2 px-2 w-28">Crédit</th>
                        <th className="py-2 px-2 w-10" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--aurora-border)]">
                      {lineDrafts.map((ln) => (
                        <tr key={ln.key}>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={ln.compte}
                              onChange={(e) => setLineDrafts((prev) => prev.map((x) => (x.key === ln.key ? { ...x, compte: e.target.value } : x)))}
                              placeholder="411000"
                              className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-mono-num"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              value={ln.libelle}
                              onChange={(e) => setLineDrafts((prev) => prev.map((x) => (x.key === ln.key ? { ...x, libelle: e.target.value } : x)))}
                              placeholder="Description..."
                              className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="text"
                              required
                              value={ln.devise}
                              onChange={(e) => setLineDrafts((prev) => prev.map((x) => (x.key === ln.key ? { ...x, devise: e.target.value } : x)))}
                              placeholder="USD"
                              className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs uppercase font-mono-num"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={ln.debit}
                              onChange={(e) => setLineDrafts((prev) => prev.map((x) => (x.key === ln.key ? { ...x, debit: e.target.value } : x)))}
                              placeholder="0.00"
                              className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-mono-num"
                            />
                          </td>
                          <td className="p-1.5">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              value={ln.credit}
                              onChange={(e) => setLineDrafts((prev) => prev.map((x) => (x.key === ln.key ? { ...x, credit: e.target.value } : x)))}
                              placeholder="0.00"
                              className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-mono-num"
                            />
                          </td>
                          <td className="p-1.5 text-center">
                            <button
                              type="button"
                              disabled={lineDrafts.length <= 1}
                              onClick={() => setLineDrafts((prev) => prev.filter((x) => x.key !== ln.key))}
                              aria-label="Retirer la ligne"
                              className="p-1 rounded-lg text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20 disabled:opacity-30"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Live per-currency balance preview */}
                {draftBalances.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {draftBalances.map((b) => (
                      <div
                        key={b.currency}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-mono-num ${
                          b.balanced
                            ? 'border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-900/20 text-emerald-800 dark:text-emerald-200'
                            : 'border-rose-200 dark:border-rose-800 bg-rose-50/70 dark:bg-rose-900/20 text-rose-800 dark:text-rose-200'
                        }`}
                      >
                        <span className="font-bold">{b.currency}</span>
                        <span>Débit : {formatMoney(b.totalDebit, b.currency)}</span>
                        <span>Crédit : {formatMoney(b.totalCredit, b.currency)}</span>
                        <span className="font-semibold">
                          {b.balanced ? 'Équilibrée' : `Écart : ${b.difference > 0 ? '+' : ''}${b.difference.toFixed(2)} ${b.currency}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <button type="button" onClick={() => !submitting && setCreateOpen(false)} disabled={submitting} className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50">
                  Annuler
                </button>
                <button type="submit" disabled={submitting} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold disabled:opacity-50">
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {submitting ? 'Validation...' : 'Enregistrer la pièce'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Piece Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[85] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="erp-acc-delete-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 shadow-2xl space-y-4"
          >
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 id="erp-acc-delete-title" className="text-sm font-bold text-slate-900 dark:text-white">
                Supprimer la pièce comptable
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              Toutes les lignes de la pièce ({deleteTarget.pieceRef || String(deleteTarget.id)}) seront supprimées ensemble pour préserver l&apos;équilibre du journal.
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
