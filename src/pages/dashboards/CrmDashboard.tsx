import React, { useState } from 'react';
import { Users, Award, RefreshCw, Warehouse, Truck, Plus, Calendar, Handshake, Briefcase, MoreHorizontal } from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { GroupedBarChart } from '../../components/charts/AuroraCharts';
import { computePipelineSummary, formatCurrency } from '../../utils/platformLogic';
import { translateToken } from '../../utils/i18n';

interface CustomKpiCard {
  id: string;
  title: string;
  value: string;
  subtitle: string;
  tone: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function CrmDashboard() {
  const { deals, navigate, showToast, settings, tr } = useAurora();
  const [customKpis, setCustomKpis] = useState<CustomKpiCard[]>([]);
  const [addingKpi, setAddingKpi] = useState(false);
  const [kpiTitle, setKpiTitle] = useState('');
  const [kpiValue, setKpiValue] = useState('');
  const [kpiSub, setKpiSub] = useState('');

  const summary = computePipelineSummary(deals);

  const baseKpis: CustomKpiCard[] = [
    { id: 'active', title: tr('Active Users', 'Utilisateurs actifs', 'Usuarios activos', 'Aktive Nutzer'), value: '3,050', subtitle: tr('Avg. daily logins', 'Connexions moy. / jour', 'Inicios diarios prom.', 'Tägliche Logins'), tone: 'text-blue-600', icon: Users },
    { id: 'contacts', title: tr('New Contacts', 'Nouveaux contacts', 'Nuevos contactos', 'Neue Kontakte'), value: '105', subtitle: tr('Accounts opened', 'Comptes ouverts', 'Cuentas abiertas', 'Eröffnete Konten'), tone: 'text-amber-500', icon: Award },
    { id: 'renewal', title: tr('Renewal Rate', 'Taux de renouvellement', 'Tasa de renovación', 'Verlängerungsrate'), value: '37%', subtitle: tr('Premium accounts', 'Comptes premium', 'Cuentas premium', 'Premium-Konten'), tone: 'text-emerald-600', icon: RefreshCw },
    { id: 'inventory', title: tr('Inventory', 'Stock disponible', 'Inventario', 'Lagerbestand'), value: '13,200', subtitle: tr('Units in stock', 'Unités en stock', 'Unidades en stock', 'Artikel auf Lager'), tone: 'text-purple-600', icon: Warehouse },
    { id: 'delivered', title: tr('Delivered', 'Livrés', 'Entregados', 'Geliefert'), value: '1,920', subtitle: tr('Unit products', 'Produits expédiés', 'Unidades entregadas', 'Gelieferte Artikel'), tone: 'text-sky-600', icon: Truck },
  ];

  const kpis = [...baseKpis, ...customKpis];

  const handleAddKpi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!kpiTitle.trim() || !kpiValue.trim()) return;
    setCustomKpis((prev) => [
      ...prev,
      {
        id: String(Date.now()),
        title: kpiTitle.trim(),
        value: kpiValue.trim(),
        subtitle: kpiSub.trim() || tr('Custom metric', 'Indicateur personnalisé', 'Métrica personalizada', 'Eigene Kennzahl'),
        tone: 'text-indigo-600',
        icon: Briefcase,
      },
    ]);
    setKpiTitle('');
    setKpiValue('');
    setKpiSub('');
    setAddingKpi(false);
    showToast(
      tr(
        'Displayed locally only (not saved to the server).',
        'Indicateur affiché localement (non enregistré sur le serveur).',
        'Mostrado solo localmente (no guardado en el servidor).',
        'Nur lokal angezeigt (nicht auf dem Server gespeichert).'
      ),
      'warning'
    );
  };

  return (
    <div className="w-full">
      {/* Greeting Header Strip */}
      <div className="p-6 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)] flex flex-wrap items-center justify-between gap-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {tr('Good Evening, Captain!', 'Bonsoir, Captain !', '¡Buenas tardes, Captain!', 'Guten Abend, Captain!')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {tr("See what's happening in real-time", 'Suivez votre activité commerciale en temps réel', 'Actividad comercial en tiempo real', 'Echtzeit-Überblick über Ihr CRM')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 flex items-center justify-center">
              <Handshake className="w-4 h-4" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-bold tabular-nums">310</span>
              <span className="text-xs text-slate-500">{tr('Deals created', 'Affaires créées', 'Negocios creados', 'Erstellte Deals')}</span>
              <span className="text-xs font-semibold text-emerald-600">4.3%</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 flex items-center justify-center">
              <Briefcase className="w-4 h-4" />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-xl font-bold tabular-nums">26</span>
              <span className="text-xs text-slate-500">{tr('Deals closed', 'Affaires conclues', 'Negocios cerrados', 'Abgeschlossen')}</span>
              <span className="text-xs font-semibold text-amber-600">1.9%</span>
            </div>
          </div>

          <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--aurora-surface-subtle)] border border-[var(--aurora-border)] text-xs font-medium text-slate-700 dark:text-slate-200">
            <Calendar className="w-3.5 h-3.5 text-slate-500" />
            <span>{tr('6 Dec, 26 - 13 Dec, 26', '6 déc. 26 - 13 déc. 26', '6 dic. 26 - 13 dic. 26', '6. Dez. - 13. Dez. 26')}</span>
          </div>
        </div>
      </div>

      {/* Main Split: 2x3 KPI Grid + Revenue Generated Bar Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
        <div className="lg:col-span-5 grid grid-cols-2 border-b lg:border-b-0 lg:border-r border-[var(--aurora-border)]">
          {kpis.map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={item.id}
                className={`p-6 border-b border-[var(--aurora-border)] ${
                  idx % 2 === 0 ? 'border-r border-[var(--aurora-border)]' : ''
                } space-y-2`}
              >
                <div className="text-sm font-semibold text-slate-800 dark:text-slate-200">{item.title}</div>
                <div className={`py-1 ${item.tone}`}>
                  <Icon className="w-6 h-6 stroke-[1.75]" />
                </div>
                <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums">{item.value}</div>
                <div className="text-xs text-slate-500 dark:text-slate-400">{item.subtitle}</div>
              </div>
            );
          })}

          <div className="p-6 flex flex-col items-center justify-center text-center">
            <button
              type="button"
              onClick={() => setAddingKpi(true)}
              className="flex flex-col items-center gap-2.5 group"
            >
              <span className="w-11 h-11 rounded-full bg-[var(--aurora-primary)] text-white flex items-center justify-center group-hover:scale-105 transition-transform">
                <Plus className="w-5 h-5" />
              </span>
              <span className="text-xs font-semibold text-[var(--aurora-primary)]">{tr('Add New KPI', 'Ajouter un KPI', 'Añadir KPI', 'KPI hinzufügen')}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 p-6 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{tr('Revenue Generated', 'Chiffre d’affaires généré', 'Ingresos generados', 'Generierter Umsatz')}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Amount of revenue in this month', 'Revenus cumulés pour ce mois', 'Ingresos del mes', 'Umsatz in diesem Monat')}</p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" /> 25e
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> 50e
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-sm bg-blue-500" /> 75e
              </span>
              <MoreHorizontal className="w-4 h-4 text-slate-400" />
            </div>
          </div>

          <GroupedBarChart
            seriesNames={['25th', '50th', '75th']}
            colors={['#CBD5E1', '#10B981', '#3B82F6']}
            groups={[
              { label: '2025 Q1', values: [250, 350, 450] },
              { label: '2025 Q2', values: [180, 280, 380] },
              { label: '2025 Q3', values: [270, 370, 470] },
              { label: '2025 Q4', values: [220, 320, 420] },
              { label: '2026 Q1', values: [120, 200, 300] },
              { label: '2026 Q2', values: [150, 250, 350] },
              { label: '2026 Q3', values: [200, 300, 400] },
            ]}
          />
        </div>
      </div>

      {/* Bottom Deals Pipeline Summary Table */}
      <section className="p-6 bg-[var(--aurora-surface)] space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{tr('Active Deal Pipeline', 'Pipeline commercial actif', 'Pipeline activo', 'Aktive Deal-Pipeline')}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr('Total pipeline', 'Total pipeline', 'Total', 'Gesamt')} {formatCurrency(summary.totalValue)} · {tr('Weighted', 'Pondéré', 'Ponderado', 'Gewichtet')} {formatCurrency(summary.weightedValue)} · {tr('Conversion', 'Conversion', 'Conversión', 'Konversion')} {summary.conversionRate}%
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('/apps/crm/deals')}
            className="px-3.5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
          >
            {tr('Open Deals Board', 'Ouvrir le tableau CRM', 'Abrir tablero', 'Deals öffnen')}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                <th className="py-2.5 px-3">{tr('Deal', 'Affaire', 'Negocio', 'Deal')}</th>
                <th className="py-2.5 px-3">{tr('Company', 'Entreprise', 'Empresa', 'Firma')}</th>
                <th className="py-2.5 px-3">{tr('Stage', 'Étape', 'Etapa', 'Phase')}</th>
                <th className="py-2.5 px-3 text-right">{tr('Value', 'Valeur', 'Valor', 'Wert')}</th>
                <th className="py-2.5 px-3 text-right">{tr('Probability', 'Probabilité', 'Probabilidad', 'Wahrscheinlichkeit')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {deals.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-3 font-semibold text-slate-900 dark:text-white">{d.title}</td>
                  <td className="py-3 px-3 text-slate-600 dark:text-slate-300">{d.company}</td>
                  <td className="py-3 px-3">
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 font-semibold">
                      {translateToken(d.stage, settings.language)}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right font-semibold tabular-nums">{formatCurrency(d.value)}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-slate-500">{d.probability}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {addingKpi && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setAddingKpi(false)} />
          <form
            onSubmit={handleAddKpi}
            className="relative z-10 w-full max-w-sm rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{tr('Add Custom CRM KPI', 'Ajouter un KPI CRM', 'Añadir KPI CRM', 'Benutzerdefinierten KPI hinzufügen')}</h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">{tr('Metric Title', 'Nom de l’indicateur', 'Título', 'Titel')}</label>
                <input
                  type="text"
                  required
                  value={kpiTitle}
                  onChange={(e) => setKpiTitle(e.target.value)}
                  placeholder={tr('e.g. Net Promoter Score', 'ex. Score de satisfaction', 'ej. NPS', 'z. B. NPS')}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">{tr('Value', 'Valeur', 'Valor', 'Wert')}</label>
                <input
                  type="text"
                  required
                  value={kpiValue}
                  onChange={(e) => setKpiValue(e.target.value)}
                  placeholder={tr('e.g. 74', 'ex. 74', 'ej. 74', 'z. B. 74')}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">{tr('Subtitle', 'Sous-titre', 'Subtítulo', 'Untertitel')}</label>
                <input
                  type="text"
                  value={kpiSub}
                  onChange={(e) => setKpiSub(e.target.value)}
                  placeholder={tr('e.g. Enterprise survey', 'ex. Enquête clients', 'ej. Encuesta', 'z. B. Umfrage')}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddingKpi(false)}
                className="px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-medium"
              >
                {tr('Cancel', 'Annuler', 'Cancelar', 'Abbrechen')}
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                {tr('Save KPI', 'Enregistrer', 'Guardar', 'Speichern')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
