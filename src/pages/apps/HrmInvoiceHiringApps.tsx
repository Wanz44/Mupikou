import React, { useState } from 'react';
import { Plus, Trash2, Printer, CheckCircle2, Briefcase } from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { calculateInvoiceTotals, calculatePayrollEntry, formatCurrency, type InvoiceLineItem } from '../../utils/platformLogic';
import { translateToken } from '../../utils/i18n';
import { Can } from '../../components/auth/Can';

export function HrmApp({ subRoute }: { subRoute: string }) {
  const { payroll, updatePayrollStatus, navigate, showToast, settings, tr, can } = useAurora();
  const lang = settings.language;
  const [goals, setGoals] = useState([
    { id: 'G-1', titleEn: 'Reduce order dispatch SLA under 4 hours', titleFr: 'Réduire le délai d’expédition sous 4 heures', owner: 'Operations', progress: 84, status: 'On Track' },
    { id: 'G-2', titleEn: 'Ship v2.5 Mupikou Design System tokens', titleFr: 'Déployer les jetons Design System Mupikou v2.5', owner: 'Product Design', progress: 100, status: 'Achieved' },
    { id: 'G-3', titleEn: 'Expand enterprise CRM win rate to 35%', titleFr: 'Porter le taux de succès CRM à 35 %', owner: 'Revenue Ops', progress: 68, status: 'In Progress' },
  ]);
  const [newGoalTitle, setNewGoalTitle] = useState('');

  const navBar = (
    <div className="px-6 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap gap-2">
      {[
        { label: tr('Payroll Dashboard', 'Tableau de paie', 'Panel de nómina', 'Lohnübersicht'), path: '/apps/hrm/payroll' },
        { label: tr('Run Payroll', 'Lancer la paie', 'Ejecutar nómina', 'Lohnlauf starten'), path: '/apps/hrm/payroll/run' },
        { label: tr('Payroll Review', 'Revue de paie', 'Revisión de nómina', 'Lohnprüfung'), path: '/apps/hrm/payroll/review' },
        { label: tr('Goals', 'Objectifs', 'Objetivos', 'Ziele'), path: '/apps/hrm/performance/goals' },
        ...(can('create', 'hr')
          ? [{ label: tr('New Goal', 'Nouvel objectif', 'Nuevo objetivo', 'Neues Ziel'), path: '/apps/hrm/performance/new-goal' }]
          : []),
        { label: tr('Appraisals', 'Évaluations', 'Evaluaciones', 'Bewertungen'), path: '/apps/hrm/performance/appraisals' },
        { label: tr('Cycle', 'Cycle', 'Ciclo', 'Zyklus'), path: '/apps/hrm/performance/cycle' },
        { label: tr('Feedback', 'Retours', 'Comentarios', 'Feedback'), path: '/apps/hrm/performance/feedback' },
      ].map((t) => (
        <button
          key={t.path}
          type="button"
          onClick={() => navigate(t.path)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
            `/apps/hrm/${subRoute}` === t.path ? 'bg-[var(--aurora-primary)] text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );

  if (subRoute.startsWith('performance')) {
    if (subRoute === 'performance/new-goal') {
      return (
        <div className="w-full bg-[var(--aurora-surface)]">
          {navBar}
          <div className="p-6 max-w-xl space-y-5">
            <h1 className="text-xl font-bold">{tr('Create Performance Goal', 'Créer un objectif de performance', 'Crear objetivo', 'Leistungsziel erstellen')}</h1>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newGoalTitle.trim()) return;
                setGoals((g) => [{ id: `G-${Date.now()}`, titleEn: newGoalTitle.trim(), titleFr: newGoalTitle.trim(), owner: 'Captain', progress: 10, status: 'In Progress' }, ...g]);
                setNewGoalTitle('');
                showToast(
                  tr(
                    'Simulation only: goal is local only (not saved to the server).',
                    'Action simulée : objectif affiché localement (non enregistré sur le serveur).',
                    'Simulación: objetivo no guardado en el servidor.',
                    'Simulation: Ziel nicht auf dem Server gespeichert.'
                  ),
                  'warning'
                );
                navigate('/apps/hrm/performance/goals');
              }}
              className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4"
            >
              <label className="block text-xs font-semibold">{tr('Objective Title', 'Intitulé de l’objectif', 'Título del objetivo', 'Zieltitel')}</label>
              <input required value={newGoalTitle} onChange={(e) => setNewGoalTitle(e.target.value)} placeholder={tr('e.g. Mentor 2 junior engineers', 'ex. Accompagner 2 développeurs juniors', 'ej. Mentorizar 2 ingenieros', 'z. B. 2 Junior-Entwickler betreuen')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
              <button type="submit" className="px-5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">
                {tr('Save Goal', 'Enregistrer l’objectif', 'Guardar objetivo', 'Ziel speichern')}
              </button>
            </form>
          </div>
        </div>
      );
    }

    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {navBar}
        <div className="p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold">{tr('Performance Management & OKRs', 'Gestion de la performance & OKR', 'Gestión de desempeño y OKRs', 'Leistungsmanagement & OKRs')}</h1>
            <Can I="create" a="hr">
              <button
                type="button"
                onClick={() => navigate('/apps/hrm/performance/new-goal')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> {tr('New Goal', 'Nouvel objectif', 'Nuevo objetivo', 'Neues Ziel')}
              </button>
            </Can>
          </div>
          <div className="border border-[var(--aurora-border)] rounded-xl divide-y divide-[var(--aurora-border)]">
            {goals.map((g) => (
              <div key={g.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold">{tr(g.titleEn, g.titleFr)}</div>
                  <div className="text-xs text-slate-500">{tr('Team:', 'Équipe :', 'Equipo:', 'Team:')} {g.owner} · {translateToken(g.status, lang)}</div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-32 h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full bg-emerald-500" style={{ width: `${g.progress}%` }} />
                  </div>
                  <span className="text-xs font-bold tabular-nums">{g.progress}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Payroll views
  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      {navBar}
      <div className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold">
              {subRoute === 'payroll/run'
                ? tr('Run December 2026 Payroll', 'Exécuter la paie de décembre 2026', 'Ejecutar nómina de diciembre 2026', 'Lohnlauf Dezember 2026')
                : subRoute === 'payroll/review'
                ? tr('Payroll Audit & Review', 'Contrôle et révision de la paie', 'Auditoría y revisión de nómina', 'Lohnprüfung & Revision')
                : tr('HRM Payroll Ledger', 'Registre de paie RH', 'Libro de nómina', 'Lohn- und Gehaltsjournal')}
            </h1>
            <p className="text-xs text-slate-500">{tr('Calculated gross salary, tax withholding, deductions, and net disbursement', 'Salaire brut calculé, retenues fiscales, déductions et versement net', 'Salario bruto, impuestos, deducciones y pago neto', 'Berechnetes Brutto, Steuern, Abzüge und Nettoauszahlung')}</p>
          </div>
          <Can I="update" a="hr">
            <button
              type="button"
              onClick={() => {
                payroll.forEach((p) => updatePayrollStatus(p.id, 'Paid'));
                showToast(
                  tr(
                    'Payroll marked Paid locally (use Sync to send to server).',
                    'Paie marquée « Payée » localement (en attente de synchronisation serveur).',
                    'Nómina marcada como pagada localmente.',
                    'Lohnabrechnung lokal als bezahlt markiert.'
                  ),
                  'warning'
                );
              }}
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
            >
              {tr('Approve & Disburse All', 'Tout approuver et verser', 'Aprobar y pagar todo', 'Alle freigeben & auszahlen')}
            </button>
          </Can>
        </div>

        <div className="overflow-x-auto border border-[var(--aurora-border)] rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">{tr('Employee', 'Employé', 'Empleado', 'Mitarbeiter')}</th>
                <th className="py-3 px-4">{tr('Department', 'Département', 'Departamento', 'Abteilung')}</th>
                <th className="py-3 px-4 text-right">{tr('Gross Pay', 'Salaire brut', 'Salario bruto', 'Bruttolohn')}</th>
                <th className="py-3 px-4 text-right">{tr('Taxes', 'Impôts', 'Impuestos', 'Steuern')}</th>
                <th className="py-3 px-4 text-right">{tr('Net Pay', 'Salaire net', 'Salario neto', 'Nettolohn')}</th>
                <th className="py-3 px-4 text-right">{tr('Status', 'Statut', 'Estado', 'Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {payroll.map((rec) => {
                const calc = calculatePayrollEntry(rec);
                return (
                  <tr key={rec.id}>
                    <td className="py-3 px-4 font-semibold">{rec.name}</td>
                    <td className="py-3 px-4 text-slate-500">{rec.department}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{formatCurrency(calc.grossPay)}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-500">−{formatCurrency(calc.taxAmount)}</td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums">{formatCurrency(calc.netPay)}</td>
                    <td className="py-3 px-4 text-right">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          rec.status === 'Paid' ? 'bg-emerald-50 text-emerald-700' : rec.status === 'Pending' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {translateToken(rec.status, lang)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function InvoiceApp({ subRoute }: { subRoute: string }) {
  const { invoices, addInvoice, navigate, showToast, settings, tr, can } = useAurora();
  const lang = settings.language;
  const [client, setClient] = useState('Northstar Labs Inc.');
  const [email, setEmail] = useState('billing@northstar.io');
  const [taxRate, setTaxRate] = useState(10);
  const [discount, setDiscount] = useState(0);
  const [lines, setLines] = useState<InvoiceLineItem[]>([
    { id: '1', description: 'Mupikou Enterprise License (Annual)', quantity: 1, unitPrice: 2400 },
    { id: '2', description: 'Shanty Cotton Seat — Studio Edition', quantity: 4, unitPrice: 981 },
  ]);

  const totals = calculateInvoiceTotals(lines, taxRate, discount);

  const navBar = (
    <div className="px-6 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap gap-2">
      {[
        { label: tr('Invoice List', 'Liste des factures', 'Lista de facturas', 'Rechnungsliste'), path: '/apps/invoice/list' },
        ...(can('create', 'sales')
          ? [{ label: tr('Create Invoice', 'Créer une facture', 'Crear factura', 'Rechnung erstellen'), path: '/apps/invoice/create' }]
          : []),
        { label: tr('Invoice Preview', 'Aperçu facture', 'Vista de factura', 'Rechnungsvorschau'), path: '/apps/invoice/preview' },
      ].map((t) => (
        <button
          key={t.path}
          type="button"
          onClick={() => navigate(t.path)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
            `/apps/invoice/${subRoute}` === t.path ? 'bg-[var(--aurora-primary)] text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );

  if (subRoute === 'create') {
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {navBar}
        <Can
          I="create"
          a="sales"
          fallback={
            <div className="p-6 text-xs text-slate-500">
              {tr('Permission sales:create required to issue invoices.', 'Permission sales:create requise pour émettre une facture.', 'Permiso requerido.', 'Berechtigung erforderlich.')}
            </div>
          }
        >
        <div className="p-6 max-w-4xl space-y-6">
          <h1 className="text-xl font-bold">{tr('Create Invoice', 'Créer une facture', 'Crear factura', 'Rechnung erstellen')}</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addInvoice({
                id: `INV-2026-${Math.floor(100 + Math.random() * 899)}`,
                client,
                email,
                issueDate: tr('Dec 13, 2026', '13 déc. 2026', '13 dic. 2026', '13. Dez. 2026'),
                dueDate: tr('Jan 12, 2027', '12 janv. 2027', '12 ene. 2027', '12. Jan. 2027'),
                status: 'Pending',
                items: lines,
                taxRate,
                discount,
              });
              showToast(
                tr(
                  'Invoice added locally (pending server sync).',
                  'Facture ajoutée localement (en attente de synchronisation serveur).',
                  'Factura añadida localmente.',
                  'Rechnung lokal hinzugefügt.'
                ),
                'warning'
              );
              navigate('/apps/invoice/list');
            }}
            className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-5"
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Client Name', 'Nom du client', 'Nombre del cliente', 'Kundenname')}</label>
                <input required value={client} onChange={(e) => setClient(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Client Email', 'E-mail du client', 'Correo del cliente', 'Kunden-E-Mail')}</label>
                <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
              </div>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold">{tr('Line Items', 'Lignes de facturation', 'Conceptos', 'Positionen')}</span>
                <button
                  type="button"
                  onClick={() => setLines((prev) => [...prev, { id: String(Date.now()), description: '', quantity: 1, unitPrice: 100 }])}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--aurora-primary)]"
                >
                  <Plus className="w-3.5 h-3.5" /> {tr('Add Line', 'Ajouter une ligne', 'Añadir línea', 'Zeile hinzufügen')}
                </button>
              </div>
              {lines.map((line) => (
                <div key={line.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    required
                    value={line.description}
                    onChange={(e) =>
                      setLines((prev) => prev.map((l) => (l.id === line.id ? { ...l, description: e.target.value } : l)))
                    }
                    placeholder={tr('Description', 'Description', 'Descripción', 'Beschreibung')}
                    className="col-span-6 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs"
                  />
                  <input
                    type="number"
                    min={1}
                    value={line.quantity}
                    onChange={(e) =>
                      setLines((prev) => prev.map((l) => (l.id === line.id ? { ...l, quantity: Number(e.target.value) || 0 } : l)))
                    }
                    className="col-span-2 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs tabular-nums"
                  />
                  <input
                    type="number"
                    min={0}
                    value={line.unitPrice}
                    onChange={(e) =>
                      setLines((prev) => prev.map((l) => (l.id === line.id ? { ...l, unitPrice: Number(e.target.value) || 0 } : l)))
                    }
                    className="col-span-3 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={() => setLines((prev) => prev.filter((l) => l.id !== line.id))}
                    aria-label={tr('Remove line', 'Supprimer la ligne', 'Eliminar línea', 'Zeile entfernen')}
                    className="col-span-1 text-slate-400 hover:text-rose-600 flex justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 border-t border-[var(--aurora-border)] pt-4 items-end">
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Tax (%)', 'TVA (%)', 'Impuesto (%)', 'Steuer (%)')}</label>
                <input type="number" min={0} value={taxRate} onChange={(e) => setTaxRate(Number(e.target.value) || 0)} className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Discount ($)', 'Remise ($)', 'Descuento ($)', 'Rabatt ($)')}</label>
                <input type="number" min={0} value={discount} onChange={(e) => setDiscount(Number(e.target.value) || 0)} className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs" />
              </div>
              <div className="md:col-span-2 text-right space-y-1 text-xs tabular-nums">
                <div>{tr('Subtotal:', 'Sous-total :', 'Subtotal:', 'Zwischensumme:')} <strong>{formatCurrency(totals.subtotal)}</strong></div>
                <div>{tr('Tax:', 'TVA :', 'Impuesto:', 'Steuer:')} <strong>{formatCurrency(totals.tax)}</strong></div>
                <div className="text-base font-bold text-[var(--aurora-primary)]">{tr('Total:', 'Total :', 'Total:', 'Gesamt:')} {formatCurrency(totals.total)}</div>
              </div>
            </div>

            <div className="flex justify-end">
              <button type="submit" className="px-5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">
                {tr('Save & Issue Invoice', 'Enregistrer et émettre la facture', 'Guardar y emitir factura', 'Speichern & ausstellen')}
              </button>
            </div>
          </form>
        </div>
        </Can>
      </div>
    );
  }

  if (subRoute === 'preview') {
    const inv = invoices[0];
    const calc = calculateInvoiceTotals(inv.items, inv.taxRate, inv.discount);
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {navBar}
        <div className="p-6 max-w-3xl mx-auto space-y-5">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold">{tr('Invoice Preview', 'Aperçu de la facture', 'Vista previa de factura', 'Rechnungsvorschau')}</h1>
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold">
              <Printer className="w-3.5 h-3.5" /> {tr('Print', 'Imprimer', 'Imprimir', 'Drucken')}
            </button>
          </div>
          <div className="p-8 rounded-2xl border border-[var(--aurora-border)] space-y-6">
            <div className="flex justify-between items-start">
              <div>
                <div className="text-lg font-bold">Mupikou Commerce — Wanzcorporation</div>
                <div className="text-xs text-slate-500">548 Market St, San Francisco, CA</div>
              </div>
              <div className="text-right">
                <div className="font-mono-num text-sm font-bold">{inv.id}</div>
                <div className="text-xs text-slate-500">{tr('Issued', 'Émise', 'Emitida', 'Ausgestellt')} {inv.issueDate} · {tr('Due', 'Échéance', 'Venc.', 'Fällig')} {inv.dueDate}</div>
              </div>
            </div>
            <div className="text-xs">
              <span className="text-slate-500">{tr('Billed To:', 'Facturé à :', 'Facturado a:', 'Rechnung an:')}</span> <strong>{inv.client}</strong> ({inv.email})
            </div>
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--aurora-border)] text-slate-500">
                  <th className="py-2">{tr('Description', 'Description', 'Descripción', 'Beschreibung')}</th>
                  <th className="py-2 text-right">{tr('Qty', 'Qté', 'Cant.', 'Menge')}</th>
                  <th className="py-2 text-right">{tr('Unit Price', 'Prix unitaire', 'Precio unit.', 'Einzelpreis')}</th>
                  <th className="py-2 text-right">{tr('Amount', 'Montant', 'Importe', 'Betrag')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aurora-border)]">
                {inv.items.map((it) => (
                  <tr key={it.id}>
                    <td className="py-2.5">{it.description}</td>
                    <td className="py-2.5 text-right tabular-nums">{it.quantity}</td>
                    <td className="py-2.5 text-right tabular-nums">{formatCurrency(it.unitPrice)}</td>
                    <td className="py-2.5 text-right font-semibold tabular-nums">{formatCurrency(it.quantity * it.unitPrice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="text-right space-y-1 text-xs tabular-nums border-t border-[var(--aurora-border)] pt-4">
              <div>{tr('Subtotal:', 'Sous-total :', 'Subtotal:', 'Zwischensumme:')} {formatCurrency(calc.subtotal)}</div>
              <div>{tr('Discount:', 'Remise :', 'Descuento:', 'Rabatt:')} −{formatCurrency(calc.discount)}</div>
              <div>{tr('Tax', 'TVA', 'Impuesto', 'Steuer')} ({inv.taxRate}%): {formatCurrency(calc.tax)}</div>
              <div className="text-lg font-bold pt-1">{tr('Total Due:', 'Net à payer :', 'Total a pagar:', 'Gesamtbetrag:')} {formatCurrency(calc.total)}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      {navBar}
      <div className="p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">{tr('Invoice Directory', 'Répertoire des factures', 'Directorio de facturas', 'Rechnungsverzeichnis')}</h1>
          <Can I="create" a="sales">
            <button
              type="button"
              onClick={() => navigate('/apps/invoice/create')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> {tr('New Invoice', 'Nouvelle facture', 'Nueva factura', 'Neue Rechnung')}
            </button>
          </Can>
        </div>
        <div className="border border-[var(--aurora-border)] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">{tr('Invoice', 'Facture', 'Factura', 'Rechnung')}</th>
                <th className="py-3 px-4">{tr('Client', 'Client', 'Cliente', 'Kunde')}</th>
                <th className="py-3 px-4">{tr('Due Date', 'Échéance', 'Vencimiento', 'Fälligkeitsdatum')}</th>
                <th className="py-3 px-4 text-right">{tr('Amount', 'Montant', 'Importe', 'Betrag')}</th>
                <th className="py-3 px-4 text-right">{tr('Status', 'Statut', 'Estado', 'Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {invoices.map((inv) => {
                const c = calculateInvoiceTotals(inv.items, inv.taxRate, inv.discount);
                return (
                  <tr key={inv.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono-num font-bold text-[var(--aurora-primary)]">
                      <button type="button" onClick={() => navigate('/apps/invoice/preview')} className="hover:underline">
                        {inv.id}
                      </button>
                    </td>
                    <td className="py-3 px-4 font-medium">{inv.client}</td>
                    <td className="py-3 px-4 text-slate-500">{inv.dueDate}</td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums">{formatCurrency(c.total)}</td>
                    <td className="py-3 px-4 text-right">
                      <span className={`px-2 py-0.5 rounded-full font-semibold ${inv.status === 'Paid' ? 'bg-emerald-50 text-emerald-700' : inv.status === 'Overdue' ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-700'}`}>
                        {translateToken(inv.status, lang)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function HiringApp({ subRoute }: { subRoute: string }) {
  const { navigate, showToast, settings, tr } = useAurora();
  const lang = settings.language;
  const [jobs, setJobs] = useState([
    { id: 'JOB-1', title: 'Senior Frontend Architect', dept: 'Engineering', location: 'Remote (EU/US)', applicants: 84, status: 'Active' },
    { id: 'JOB-2', title: 'Supply Chain Operations Lead', dept: 'Logistics', location: 'Rotterdam', applicants: 41, status: 'Active' },
    { id: 'JOB-3', title: 'Product Designer, Design Systems', dept: 'Design', location: 'San Francisco', applicants: 112, status: 'Closing Soon' },
  ]);
  const [newRole, setNewRole] = useState('');

  const navBar = (
    <div className="px-6 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap gap-2">
      {[
        { label: tr('Job Openings', 'Offres d’emploi', 'Ofertas de empleo', 'Stellenangebote'), path: '/apps/hiring/admin/openings' },
        { label: tr('Hiring Pipeline', 'Pipeline recrutement', 'Embudo de selección', 'Bewerber-Pipeline'), path: '/apps/hiring/admin/pipeline' },
        { label: tr('New Opening', 'Nouvelle offre', 'Nueva vacante', 'Neue Stelle'), path: '/apps/hiring/admin/new-opening' },
        { label: tr('Candidate Details', 'Profil candidat', 'Perfil candidato', 'Kandidatendetails'), path: '/apps/hiring/admin/candidate-details' },
        { label: tr('Candidate Job Board', 'Portail candidats', 'Portal de candidatos', 'Jobportal'), path: '/apps/hiring/candidate/jobs' },
        { label: tr('Apply Now', 'Postuler', 'Postularse', 'Jetzt bewerben'), path: '/apps/hiring/candidate/apply' },
      ].map((t) => (
        <button
          key={t.path}
          type="button"
          onClick={() => navigate(t.path)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
            `/apps/hiring/${subRoute}` === t.path ? 'bg-[var(--aurora-primary)] text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );

  if (subRoute === 'admin/new-opening') {
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {navBar}
        <div className="p-6 max-w-xl space-y-4">
          <h1 className="text-xl font-bold">{tr('Publish Job Opening', 'Publier une offre d’emploi', 'Publicar oferta de empleo', 'Stellenangebot veröffentlichen')}</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newRole.trim()) return;
              setJobs((prev) => [{ id: `JOB-${Date.now()}`, title: newRole.trim(), dept: 'Engineering', location: 'Remote', applicants: 0, status: 'Active' }, ...prev]);
              setNewRole('');
              showToast(
                tr(
                  'Simulation only: job opening is local only (not saved to the server).',
                  'Action simulée : offre d’emploi locale uniquement (non enregistrée sur le serveur).',
                  'Simulación: oferta no guardada en el servidor.',
                  'Simulation: Stelle nicht auf dem Server gespeichert.'
                ),
                'warning'
              );
              navigate('/apps/hiring/admin/openings');
            }}
            className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4"
          >
            <input required value={newRole} onChange={(e) => setNewRole(e.target.value)} placeholder={tr('Role Title (e.g. Staff Backend Engineer)', 'Intitulé du poste (ex. Ingénieur Backend Senior)', 'Título del puesto', 'Stellentitel')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            <button type="submit" className="px-5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">{tr('Publish Role', 'Publier le poste', 'Publicar puesto', 'Stelle veröffentlichen')}</button>
          </form>
        </div>
      </div>
    );
  }

  if (subRoute === 'candidate/apply') {
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {navBar}
        <div className="p-6 max-w-xl space-y-4">
          <h1 className="text-xl font-bold">{tr('Candidate Job Application', 'Candidature en ligne', 'Solicitud de empleo', 'Bewerbung absenden')}</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              showToast(
                tr(
                  'Simulation only: application was not sent to the server.',
                  'Action simulée : candidature non envoyée au serveur.',
                  'Simulación: solicitud no enviada al servidor.',
                  'Simulation: Bewerbung nicht gesendet.'
                ),
                'warning'
              );
              navigate('/apps/hiring/candidate/jobs');
            }}
            className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4"
          >
            <input required placeholder={tr('Full Name', 'Nom complet', 'Nombre completo', 'Vollständiger Name')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            <input required type="email" placeholder={tr('Email Address', 'Adresse e-mail', 'Correo electrónico', 'E-Mail-Adresse')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            <input placeholder={tr('Portfolio / LinkedIn URL', 'Lien Portfolio / LinkedIn', 'URL de Portfolio / LinkedIn', 'Portfolio- / LinkedIn-URL')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            <button type="submit" className="px-5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">{tr('Submit Application', 'Envoyer ma candidature', 'Enviar solicitud', 'Bewerbung abschicken')}</button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      {navBar}
      <div className="p-6 space-y-5">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold">
            {subRoute.includes('pipeline')
              ? tr('Candidate Hiring Pipeline', 'Pipeline de recrutement', 'Embudo de selección', 'Bewerber-Pipeline')
              : subRoute.includes('candidate-details')
              ? tr('Candidate Profile: Maya Lin', 'Profil candidat : Maya Lin', 'Perfil de candidato: Maya Lin', 'Kandidatenprofil: Maya Lin')
              : tr('Open Positions & Talent Acquisition', 'Postes ouverts & Acquisition de talents', 'Vacantes abiertas', 'Offene Stellen & Recruiting')}
          </h1>
          <button
            type="button"
            onClick={() => navigate('/apps/hiring/admin/new-opening')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> {tr('New Opening', 'Nouvelle offre', 'Nueva vacante', 'Neue Stelle')}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {jobs.map((j) => (
            <div key={j.id} className="p-5 rounded-xl border border-[var(--aurora-border)] space-y-3">
              <div className="flex items-center justify-between">
                <Briefcase className="w-4 h-4 text-[var(--aurora-primary)]" />
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-semibold">{translateToken(j.status, lang)}</span>
              </div>
              <div className="text-base font-bold">{j.title}</div>
              <div className="text-xs text-slate-500">{j.dept} · {j.location}</div>
              <div className="pt-2 border-t border-[var(--aurora-border)] flex items-center justify-between text-xs">
                <span className="font-semibold tabular-nums">{j.applicants} {tr('applicants', 'candidats', 'candidatos', 'Bewerber')}</span>
                <button
                  type="button"
                  onClick={() => navigate('/apps/hiring/candidate/apply')}
                  className="font-semibold text-[var(--aurora-primary)] hover:underline inline-flex items-center gap-1"
                >
                  {tr('Apply', 'Postuler', 'Postularse', 'Bewerben')} <CheckCircle2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
