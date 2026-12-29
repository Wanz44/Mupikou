import React, { useMemo, useState } from 'react';
import {
  Landmark,
  Plus,
  CheckCircle2,
  Clock,
  Download,
  TrendingUp,
  ArrowDownRight,
  ArrowUpRight,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { Can } from '../../components/auth/Can';
import { computeAccountingSummary, type AccountingEntry } from '../../utils/rbac';
import { formatCurrency } from '../../utils/platformLogic';

export function AccountingApp({ subRoute }: { subRoute: string }) {
  const { accountingEntries, createAccountingEntry, toggleReconcileEntry, navigate, showToast, tr } = useAurora();

  const [entryType, setEntryType] = useState<AccountingEntry['type']>('Expense');
  const [category, setCategory] = useState('Notes de frais & Déplacements');
  const [reference, setReference] = useState('NDF-2026-88');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('320');
  const [account, setAccount] = useState<AccountingEntry['account']>('Rawbank Kinshasa');
  const [filterMode, setFilterMode] = useState<'all' | 'expenses' | 'unreconciled'>('all');

  const summary = useMemo(() => computeAccountingSummary(accountingEntries), [accountingEntries]);
  const activeTab = subRoute || 'treasury';

  const visibleEntries = useMemo(() => {
    if (activeTab === 'expenses' || filterMode === 'expenses') {
      return accountingEntries.filter((e) => e.type === 'Expense');
    }
    if (activeTab === 'reconciliation' || filterMode === 'unreconciled') {
      return accountingEntries.filter((e) => !e.reconciled);
    }
    return accountingEntries;
  }, [accountingEntries, activeTab, filterMode]);

  const handleExportLedger = () => {
    const header = 'ID,Date,Type,Category,Reference,Description,Amount,Account,Reconciled,CreatedBy';
    const rows = accountingEntries.map(
      (e) =>
        `"${e.id}","${e.date}","${e.type}","${e.category}","${e.reference}","${e.description.replace(/"/g, '""')}",${e.amount},"${e.account}",${e.reconciled},"${e.createdBy}"`
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mupikou-accounting-ledger.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(tr('Accounting ledger exported to CSV', 'Journal comptable exporté en CSV', 'Libro contable exportado', 'Buchungsjournal als CSV exportiert'));
  };

  const handleSubmitEntry = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) return;
    createAccountingEntry({
      type: entryType,
      category,
      reference,
      description,
      amount: Number(amount) || 0,
      account,
    });
    setDescription('');
    showToast(
      tr(
        'Accounting entry saved locally (pending server sync).',
        'Écriture enregistrée localement (en attente de synchronisation serveur).',
        'Asiento guardado localmente (pendiente de sincronización).',
        'Buchung lokal gespeichert (Synchronisation ausstehend).'
      ),
      'warning'
    );
  };

  const tabBar = (
    <div className="px-6 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap items-center gap-2">
      {[
        { id: 'treasury', label: tr('Treasury & Ledger', 'Trésorerie & Grand Livre', 'Tesorería y Diario', 'Finanzen & Journal'), path: '/apps/accounting/treasury' },
        { id: 'expenses', label: tr('Expense Reports', 'Notes de frais & Charges', 'Notas de gastos', 'Spesen & Ausgaben'), path: '/apps/accounting/expenses' },
        { id: 'reconciliation', label: tr('Bank Reconciliation', 'Rapprochement bancaire', 'Conciliación bancaria', 'Kontenabstimmung'), path: '/apps/accounting/reconciliation' },
      ].map((t) => {
        const current = activeTab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              setFilterMode('all');
              navigate(t.path);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              current
                ? 'bg-[var(--aurora-primary)] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      {tabBar}
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Landmark className="w-5 h-5 text-[var(--aurora-primary)]" />
              {tr('Accounting, Treasury & Margins', 'Comptabilité, Trésorerie & Marges', 'Contabilidad, Tesorería y Márgenes', 'Buchhaltung, Finanzen & Margen')}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {tr(
                'Monitor company cashflow across Rawbank Kinshasa, Equity BCDC, and ING Rotterdam, post expenses, and reconcile statements',
                'Suivez la trésorerie entre Rawbank Kinshasa, Equity BCDC et ING Rotterdam, saisissez les frais et validez le rapprochement bancaire',
                'Supervisa tesorería, registra gastos y realiza conciliaciones bancarias',
                'Überwachen Sie Cashflow, erfassen Sie Ausgaben und stimmen Sie Bankkonten ab'
              )}
            </p>
          </div>
          <Can I="export" a="accounting">
            <button
              type="button"
              onClick={handleExportLedger}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> {tr('Export Ledger CSV', 'Exporter CSV', 'Exportar CSV', 'CSV exportieren')}
            </button>
          </Can>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between">
            <div>
              <div className="text-xs text-slate-500">{tr('Cash Inflows', 'Encaissements', 'Ingresos', 'Einnahmen')}</div>
              <div className="text-2xl font-bold tabular-nums mt-1 text-emerald-600">{formatCurrency(summary.totalIncome)}</div>
            </div>
            <ArrowUpRight className="w-5 h-5 text-emerald-600" />
          </div>
          <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between">
            <div>
              <div className="text-xs text-slate-500">{tr('Operating & Mfg Expenses', 'Charges & Production', 'Gastos operativos', 'Ausgaben')}</div>
              <div className="text-2xl font-bold tabular-nums mt-1 text-rose-600">{formatCurrency(summary.totalExpenses)}</div>
            </div>
            <ArrowDownRight className="w-5 h-5 text-rose-600" />
          </div>
          <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between">
            <div>
              <div className="text-xs text-slate-500">{tr('Net Cashflow & Margin', 'Trésorerie nette & Marge', 'Flujo neto y margen', 'Netto-Cashflow & Marge')}</div>
              <div className="text-2xl font-bold tabular-nums mt-1">{formatCurrency(summary.netCashflow)}</div>
              <div className="text-xs font-semibold text-emerald-600 mt-1 tabular-nums">{summary.marginPct}% {tr('net margin', 'marge nette', 'margen neto', 'Nettomarge')}</div>
            </div>
            <TrendingUp className="w-5 h-5 text-[var(--aurora-primary)]" />
          </div>
          <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between">
            <div>
              <div className="text-xs text-slate-500">{tr('Bank Reconciliation', 'Rapprochement bancaire', 'Conciliación', 'Kontenabstimmung')}</div>
              <div className="text-2xl font-bold tabular-nums mt-1">{summary.reconciledCount}/{accountingEntries.length}</div>
              <div className="text-xs text-amber-600 mt-1 tabular-nums">{summary.unreconciledCount} {tr('pending check', 'à rapprocher', 'pendientes', 'offen')}</div>
            </div>
            <Clock className="w-5 h-5 text-amber-600" />
          </div>
        </div>

        <Can I="create" a="accounting">
          <form
            onSubmit={handleSubmitEntry}
            className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Entry Type', 'Type', 'Tipo', 'Typ')}</label>
              <select
                value={entryType}
                onChange={(e) => setEntryType(e.target.value as AccountingEntry['type'])}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
              >
                <option value="Expense">{tr('Expense', 'Charge / Note de frais', 'Gasto', 'Ausgabe')}</option>
                <option value="Income">{tr('Income', 'Encaissement', 'Ingreso', 'Einnahme')}</option>
                <option value="Treasury Transfer">{tr('Treasury Transfer', 'Virement interne', 'Transferencia', 'Umbuchung')}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Bank Account', 'Compte bancaire', 'Cuenta', 'Bankkonto')}</label>
              <select
                value={account}
                onChange={(e) => setAccount(e.target.value as AccountingEntry['account'])}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
              >
                <option value="Rawbank Kinshasa">Rawbank Kinshasa</option>
                <option value="Equity BCDC">Equity BCDC</option>
                <option value="ING Rotterdam">ING Rotterdam</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Category', 'Catégorie', 'Categoría', 'Kategorie')}</label>
              <input
                type="text"
                required
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Reference', 'Référence', 'Referencia', 'Referenz')}</label>
              <input
                type="text"
                required
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Amount ($)', 'Montant ($)', 'Importe ($)', 'Betrag ($)')}</label>
              <input
                type="number"
                min={1}
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs tabular-nums"
              />
            </div>
            <div className="md:col-span-6 flex flex-wrap gap-3 items-center">
              <input
                type="text"
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={tr('Description (e.g. Fuel & delivery charges Kinshasa)...', 'Libellé de l’écriture ou note de frais...', 'Descripción...', 'Buchungstext...')}
                className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" /> {tr('Post Entry', 'Enregistrer l’écriture', 'Registrar asiento', 'Buchung erfassen')}
              </button>
            </div>
          </form>
        </Can>

        {activeTab === 'treasury' && (
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: tr('All Entries', 'Toutes les écritures', 'Todos', 'Alle') },
              { id: 'expenses', label: tr('Expenses Only', 'Charges & Frais', 'Solo gastos', 'Nur Ausgaben') },
              { id: 'unreconciled', label: tr('Unreconciled', 'À rapprocher', 'Sin conciliar', 'Unabgestimmt') },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterMode(f.id as typeof filterMode)}
                className={`px-3 py-1 rounded-lg border text-xs font-semibold ${
                  filterMode === f.id
                    ? 'bg-[var(--aurora-primary-soft)] border-[var(--aurora-primary)] text-[var(--aurora-primary)]'
                    : 'border-[var(--aurora-border)] text-slate-600 dark:text-slate-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        )}

        <div className="overflow-x-auto border border-[var(--aurora-border)] rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">{tr('Date & Ref', 'Date & Réf.', 'Fecha y Ref.', 'Datum & Ref.')}</th>
                <th className="py-3 px-4">{tr('Category & Details', 'Catégorie & Libellé', 'Categoría y Detalle', 'Kategorie & Text')}</th>
                <th className="py-3 px-4">{tr('Account', 'Compte', 'Cuenta', 'Konto')}</th>
                <th className="py-3 px-4 text-right">{tr('Amount', 'Montant', 'Importe', 'Betrag')}</th>
                <th className="py-3 px-4 text-right">{tr('Reconciliation', 'Rapprochement', 'Conciliación', 'Abstimmung')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {visibleEntries.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 whitespace-nowrap">
                    <div className="font-mono-num font-semibold text-[var(--aurora-primary)]">{entry.reference}</div>
                    <div className="text-[11px] text-slate-500">{entry.date}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900 dark:text-white">{entry.description}</div>
                    <div className="text-[11px] text-slate-500">{entry.category} · {entry.createdBy}</div>
                  </td>
                  <td className="py-3 px-4 font-medium whitespace-nowrap">{entry.account}</td>
                  <td
                    className={`py-3 px-4 text-right font-bold tabular-nums whitespace-nowrap ${
                      entry.type === 'Income'
                        ? 'text-emerald-600'
                        : entry.type === 'Expense'
                        ? 'text-rose-600'
                        : 'text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {entry.type === 'Income' ? '+' : entry.type === 'Expense' ? '−' : ''}
                    {formatCurrency(entry.amount)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <Can
                      I="update"
                      a="accounting"
                      fallback={
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            entry.reconciled
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {entry.reconciled ? tr('Reconciled', 'Rapproché', 'Conciliado', 'Abgestimmt') : tr('Pending', 'En attente', 'Pendiente', 'Offen')}
                        </span>
                      }
                    >
                      <button
                        type="button"
                        onClick={() => {
                          toggleReconcileEntry(entry.id);
                          showToast(
                            tr(
                              'Reconciliation status updated locally (pending server sync).',
                              'Statut de rapprochement modifié localement (en attente de synchronisation serveur).',
                              'Estado actualizado localmente.',
                              'Status lokal aktualisiert.'
                            ),
                            'warning'
                          );
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                          entry.reconciled
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                            : 'border-amber-200 bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {entry.reconciled
                          ? tr('Reconciled', 'Rapproché', 'Conciliado', 'Abgestimmt')
                          : tr('Mark Reconciled', 'Rapprocher', 'Conciliar', 'Abstimmen')}
                      </button>
                    </Can>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
