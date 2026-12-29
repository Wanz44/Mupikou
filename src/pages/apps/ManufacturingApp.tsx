import React, { useMemo, useState } from 'react';
import {
  Factory,
  Plus,
  CheckCircle2,
  Play,
  Trash2,
  Layers,
  Wrench,
  Gauge,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { Can } from '../../components/auth/Can';
import { ConfirmDialog } from '../../components/shell/ConfirmDialog';
import { computeManufacturingMetrics } from '../../utils/rbac';
import { WAREHOUSE_NAMES, formatCurrency, type WarehouseName } from '../../utils/platformLogic';

export function ManufacturingApp({ subRoute }: { subRoute: string }) {
  const {
    products,
    manufacturingOrders,
    createManufacturingOrder,
    advanceManufacturingOrder,
    completeManufacturingOrder,
    deleteManufacturingOrder,
    navigate,
    showToast,
    tr,
  } = useAurora();

  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '1');
  const [qty, setQty] = useState('12');
  const [workcenter, setWorkcenter] = useState('Ligne Sellerie Kinshasa-A');
  const [warehouse, setWarehouse] = useState<WarehouseName>('Kinshasa');
  const [scheduledDate, setScheduledDate] = useState('Dec 24, 2026');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Planned' | 'In Progress' | 'QC Ready' | 'Completed'>('All');
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const metrics = useMemo(() => computeManufacturingMetrics(manufacturingOrders), [manufacturingOrders]);

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'All') return manufacturingOrders;
    return manufacturingOrders.filter((o) => o.status === statusFilter);
  }, [manufacturingOrders, statusFilter]);

  const activeTab = subRoute || 'orders';

  const tabBar = (
    <div className="px-6 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap items-center gap-2">
      {[
        { id: 'orders', label: tr('Manufacturing Orders (OF)', 'Ordres de fabrication (OF)', 'Órdenes de fabricación', 'Fertigungsaufträge'), path: '/apps/production/orders' },
        { id: 'bom', label: tr('Bills of Materials (BOM)', 'Nomenclatures & Matières', 'Listas de materiales', 'Stücklisten (BOM)'), path: '/apps/production/bom' },
        { id: 'workcenters', label: tr('Workcenters & Routing', 'Postes & Gammes opératoires', 'Centros de trabajo', 'Arbeitsplätze'), path: '/apps/production/workcenters' },
      ].map((t) => {
        const isCurrent = activeTab === t.id || (activeTab === 'orders' && t.id === 'orders');
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => navigate(t.path)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              isCurrent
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

  const handleCreateOf = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createManufacturingOrder({
      productId: selectedProdId,
      quantity: Math.max(1, Number(qty) || 1),
      workcenter,
      warehouse,
      scheduledDate,
    });
    if (created) {
      showToast(
        tr(
          `Manufacturing Order ${created.id} saved locally (pending server sync).`,
          `Ordre de fabrication ${created.id} ajouté localement (en attente de synchronisation serveur).`,
          `Orden ${created.id} guardada localmente.`,
          `Fertigungsauftrag ${created.id} lokal gespeichert.`
        ),
        'warning'
      );
    }
  };

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      {tabBar}
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Factory className="w-5 h-5 text-[var(--aurora-primary)]" />
              {tr('Manufacturing & Production Control', 'Fabrication & Pilotage Production', 'Control de Fabricación y Producción', 'Fertigung & Produktionssteuerung')}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {tr(
                'Schedule Manufacturing Orders (OF), track routing stages, consume raw materials, and release QC-approved goods into warehouse inventory',
                'Planifiez les ordres de fabrication (OF), suivez les gammes opératoires et intégrez automatiquement les produits finis en stock',
                'Programa órdenes de fabricación, sigue etapas y añade productos terminados al stock',
                'Planen Sie Fertigungsaufträge, verfolgen Sie Arbeitsgänge und buchen Sie Fertigware ins Lager'
              )}
            </p>
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between">
            <div>
              <div className="text-xs text-slate-500">{tr('Active Manufacturing Orders', 'Ordres de fabrication (OF)', 'Órdenes activas', 'Fertigungsaufträge')}</div>
              <div className="text-2xl font-bold tabular-nums mt-1">{metrics.totalOrders}</div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {metrics.inProgressCount} {tr('in progress', 'en cours', 'en curso', 'laufend')} · {metrics.qcReadyCount} {tr('QC ready', 'prêts QC', 'listos QC', 'QS-bereit')}
              </div>
            </div>
            <Factory className="w-5 h-5 text-[var(--aurora-primary)]" />
          </div>

          <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between">
            <div>
              <div className="text-xs text-slate-500">{tr('Workshop Efficiency', 'Rendement ateliers', 'Eficiencia planta', 'Anlageneffizienz')}</div>
              <div className="text-2xl font-bold tabular-nums mt-1">{metrics.efficiencyPct}%</div>
              <div className="text-xs text-slate-500 mt-1 tabular-nums">
                {metrics.totalCompleted} / {metrics.totalPlanned} {tr('units completed', 'unités produites', 'uds. completadas', 'Einheiten fertig')}
              </div>
            </div>
            <Gauge className="w-5 h-5 text-emerald-600" />
          </div>

          <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between">
            <div>
              <div className="text-xs text-slate-500">{tr('Estimated BOM Valuation', 'Coût matières engagé (BOM)', 'Valoración BOM', 'Geschätzte BOM-Kosten')}</div>
              <div className="text-2xl font-bold tabular-nums mt-1">{formatCurrency(metrics.estimatedBomCost)}</div>
              <div className="text-xs text-slate-500 mt-1">{tr('Raw material & assembly cost', 'Matières premières & assemblage', 'Materiales y montaje', 'Material- & Montagekosten')}</div>
            </div>
            <Layers className="w-5 h-5 text-sky-600" />
          </div>

          <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between">
            <div>
              <div className="text-xs text-slate-500">{tr('Completed Batches', 'Lots clôturés', 'Lotes completados', 'Abgeschlossene Lose')}</div>
              <div className="text-2xl font-bold tabular-nums mt-1 text-emerald-600">{metrics.completedCount}</div>
              <div className="text-xs text-slate-500 mt-1">{tr('Released into hub inventory', 'Transférés en stock fini', 'En inventario final', 'Ins Lager gebucht')}</div>
            </div>
            <Wrench className="w-5 h-5 text-amber-600" />
          </div>
        </div>

        {activeTab === 'bom' ? (
          <div className="space-y-4">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {tr('Bills of Materials & Raw Material Consumption', 'Nomenclatures (BOM) & Besoins en matières premières', 'Listas de materiales', 'Stücklisten & Rohstoffbedarf')}
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {manufacturingOrders.map((ofItem) => {
                const batchBomCost = ofItem.bom.reduce((s, b) => s + b.qtyPerUnit * b.unitCost * ofItem.quantity, 0);
                return (
                  <div key={ofItem.id} className="p-5 rounded-xl border border-[var(--aurora-border)] space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-mono-num font-bold text-[var(--aurora-primary)]">{ofItem.id} · {ofItem.sku}</div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">{ofItem.productName} ({ofItem.quantity}×)</div>
                      </div>
                      <div className="text-right tabular-nums">
                        <div className="text-xs text-slate-500">{tr('Batch BOM', 'Coût lot', 'Coste lote', 'Loskosten')}</div>
                        <div className="text-sm font-bold">{formatCurrency(batchBomCost)}</div>
                      </div>
                    </div>
                    <div className="overflow-x-auto border border-[var(--aurora-border)] rounded-lg">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-slate-500">
                            <th className="py-2 px-3">{tr('Material', 'Matière / Composant', 'Material', 'Material')}</th>
                            <th className="py-2 px-3 text-right">{tr('Per Unit', 'Qté/u', 'Por ud.', 'Pro Stk.')}</th>
                            <th className="py-2 px-3 text-right">{tr('Total Req.', 'Total requis', 'Total req.', 'Gesamtbedarf')}</th>
                            <th className="py-2 px-3 text-right">{tr('Subtotal', 'Sous-total', 'Subtotal', 'Summe')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--aurora-border)]">
                          {ofItem.bom.map((line) => (
                            <tr key={line.materialSku}>
                              <td className="py-2 px-3">
                                <div className="font-medium">{line.materialName}</div>
                                <div className="font-mono-num text-[11px] text-slate-500">{line.materialSku}</div>
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums">{line.qtyPerUnit}</td>
                              <td className="py-2 px-3 text-right font-semibold tabular-nums">
                                {(line.qtyPerUnit * ofItem.quantity).toFixed(1)}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums">
                                {formatCurrency(line.qtyPerUnit * line.unitCost * ofItem.quantity)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : activeTab === 'workcenters' ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              {
                name: 'Ligne Sellerie Kinshasa-A',
                lead: 'Marie Kabila',
                capacity: '88%',
                activeOf: manufacturingOrders.filter((o) => o.workcenter.includes('Kinshasa-A')).length,
                focus: tr('Cotton & Velvet Upholstery', 'Tapisserie coton, velours & sellerie', 'Tapicería y costura', 'Polsterei & Textilien'),
              },
              {
                name: 'Atelier Menuiserie Kinshasa-B',
                lead: 'Jean-Paul Kasongo',
                capacity: '76%',
                activeOf: manufacturingOrders.filter((o) => o.workcenter.includes('Kinshasa-B')).length,
                focus: tr('Oak & Walnut Framing', 'Usinage chêne massif & noyer', 'Carpintería madera', 'Holzbearbeitung & Rahmen'),
              },
              {
                name: 'Ligne Capitonnage Lubumbashi',
                lead: 'Aline Tshisekedi',
                capacity: '62%',
                activeOf: manufacturingOrders.filter((o) => o.workcenter.includes('Lubumbashi')).length,
                focus: tr('Regional Assembly & Finishing', 'Assemblage régional & vernis', 'Ensamblaje regional', 'Regionale Endmontage'),
              },
            ].map((wc) => (
              <div key={wc.name} className="p-5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] space-y-2.5">
                <div className="text-sm font-bold text-slate-900 dark:text-white">{wc.name}</div>
                <div className="text-xs text-slate-500">{wc.focus}</div>
                <div className="pt-2 border-t border-[var(--aurora-border)] flex items-center justify-between text-xs">
                  <span className="text-slate-500">{tr('Supervisor:', 'Chef d’atelier :', 'Supervisor:', 'Leitung:')} {wc.lead}</span>
                  <span className="font-bold tabular-nums text-[var(--aurora-primary)]">{wc.capacity}</span>
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  {wc.activeOf} {tr('assigned order(s)', 'ordre(s) affecté(s)', 'orden(es)', 'Aufträge')}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <>
            <Can I="create" a="production">
              <form
                onSubmit={handleCreateOf}
                className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
              >
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1">{tr('Finished Product', 'Produit fini à fabriquer', 'Producto a fabricar', 'Endprodukt')}</label>
                  <select
                    value={selectedProdId}
                    onChange={(e) => setSelectedProdId(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} · {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{tr('Batch Qty', 'Quantité lot', 'Cantidad', 'Menge')}</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={qty}
                    onChange={(e) => setQty(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{tr('Workcenter', 'Atelier / Ligne', 'Centro', 'Arbeitsplatz')}</label>
                  <input
                    type="text"
                    required
                    value={workcenter}
                    onChange={(e) => setWorkcenter(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{tr('Target Hub', 'Entrepôt cible', 'Almacén', 'Ziellager')}</label>
                  <select
                    value={warehouse}
                    onChange={(e) => setWarehouse(e.target.value as WarehouseName)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                  >
                    {WAREHOUSE_NAMES.map((w) => (
                      <option key={w} value={w}>{w}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{tr('Due Date', 'Échéance', 'Fecha', 'Termin')}</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={scheduledDate}
                      onChange={(e) => setScheduledDate(e.target.value)}
                      className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" /> {tr('Create OF', 'Créer OF', 'Crear OF', 'OF anlegen')}
                    </button>
                  </div>
                </div>
              </form>
            </Can>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(['All', 'Planned', 'In Progress', 'QC Ready', 'Completed'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                      statusFilter === st
                        ? 'bg-[var(--aurora-primary-soft)] border-[var(--aurora-primary)] text-[var(--aurora-primary)]'
                        : 'border-[var(--aurora-border)] text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {st === 'All'
                      ? tr('All', 'Tous', 'Todos', 'Alle')
                      : st === 'Planned'
                      ? tr('Planned', 'Planifié', 'Planificado', 'Geplant')
                      : st === 'In Progress'
                      ? tr('In Progress', 'En cours', 'En progreso', 'In Arbeit')
                      : st === 'QC Ready'
                      ? tr('QC Ready', 'Prêt QC', 'Listo QC', 'QS-bereit')
                      : tr('Completed', 'Terminé', 'Completado', 'Abgeschlossen')}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto border border-[var(--aurora-border)] rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                    <th className="py-3 px-4">{tr('OF # & Product', 'N° OF & Produit', 'N.º OF y Producto', 'OF-Nr. & Produkt')}</th>
                    <th className="py-3 px-4">{tr('Workcenter / Hub', 'Atelier / Entrepôt', 'Centro / Almacén', 'Arbeitsplatz / Lager')}</th>
                    <th className="py-3 px-4">{tr('Current Stage', 'Étape gamme', 'Etapa actual', 'Arbeitsgang')}</th>
                    <th className="py-3 px-4 text-right">{tr('Progress', 'Avancement', 'Progreso', 'Fortschritt')}</th>
                    <th className="py-3 px-4">{tr('Status', 'Statut', 'Estado', 'Status')}</th>
                    <th className="py-3 px-4 text-right">{tr('Actions', 'Actions', 'Acciones', 'Aktionen')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
                  {filteredOrders.map((ofItem) => {
                    const pct = Math.round((ofItem.completedQty / Math.max(1, ofItem.quantity)) * 100);
                    return (
                      <tr key={ofItem.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-mono-num font-bold text-[var(--aurora-primary)]">{ofItem.id}</div>
                          <div className="font-semibold text-slate-900 dark:text-white">{ofItem.productName}</div>
                          <div className="text-[11px] text-slate-500">{ofItem.sku} · {ofItem.scheduledDate}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium">{ofItem.workcenter}</div>
                          <div className="text-[11px] text-slate-500">{ofItem.warehouse} · {ofItem.supervisor}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium">{ofItem.routingSteps[ofItem.currentStepIndex]}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {tr('Step', 'Étape', 'Paso', 'Schritt')} {ofItem.currentStepIndex + 1}/{ofItem.routingSteps.length}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums">
                          <div className="font-bold">{ofItem.completedQty} / {ofItem.quantity} ({pct}%)</div>
                          <div className="w-24 ml-auto mt-1 h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                            <div className="h-full bg-[var(--aurora-primary)]" style={{ width: `${pct}%` }} />
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${
                              ofItem.status === 'Completed'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                                : ofItem.status === 'QC Ready'
                                ? 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300'
                                : ofItem.status === 'In Progress'
                                ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {ofItem.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {ofItem.status !== 'Completed' && ofItem.status !== 'QC Ready' && (
                              <Can I="update" a="production">
                                <button
                                  type="button"
                                  onClick={() => {
                                    advanceManufacturingOrder(ofItem.id);
                                    showToast(
                                      tr(
                                        `${ofItem.id} advanced locally (pending server sync).`,
                                        `${ofItem.id} avancé localement (en attente de synchronisation serveur).`,
                                        `${ofItem.id} avanzado localmente.`,
                                        `${ofItem.id} lokal fortgeschritten.`
                                      ),
                                      'warning'
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--aurora-border)] hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold"
                                >
                                  <Play className="w-3 h-3" /> {tr('Advance', 'Avancer', 'Avanzar', 'Weiter')}
                                </button>
                              </Can>
                            )}
                            {ofItem.status !== 'Completed' && (
                              <Can I="approve" a="production">
                                <button
                                  type="button"
                                  onClick={() => {
                                    completeManufacturingOrder(ofItem.id);
                                    showToast(
                                      tr(
                                        `${ofItem.id} approved locally: +${ofItem.quantity} units pending server sync (${ofItem.warehouse}).`,
                                        `${ofItem.id} validé localement : +${ofItem.quantity} unités en attente de synchronisation (${ofItem.warehouse}).`,
                                        `${ofItem.id} aprobado localmente.`,
                                        `${ofItem.id} lokal freigegeben.`
                                      ),
                                      'warning'
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-600 text-white font-semibold"
                                >
                                  <CheckCircle2 className="w-3 h-3" /> {tr('Approve QC', 'Valider QC', 'Aprobar QC', 'QS freigeben')}
                                </button>
                              </Can>
                            )}
                            <Can I="delete" a="production">
                              <button
                                type="button"
                                aria-label={`Delete ${ofItem.id}`}
                                onClick={() => setPendingDeleteId(ofItem.id)}
                                className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </Can>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      <ConfirmDialog
        open={pendingDeleteId !== null}
        title={tr('Delete manufacturing order?', 'Supprimer cet ordre de fabrication ?', '¿Eliminar orden de fabricación?', 'Fertigungsauftrag löschen?')}
        description={
          pendingDeleteId
            ? tr(
                `Order ${pendingDeleteId} will be removed locally.`,
                `L’ordre ${pendingDeleteId} sera supprimé localement (en attente de synchronisation serveur).`,
                `La orden ${pendingDeleteId} se eliminará localmente.`,
                `Auftrag ${pendingDeleteId} wird lokal entfernt.`
              )
            : ''
        }
        confirmLabel={tr('Delete', 'Supprimer', 'Eliminar', 'Löschen')}
        cancelLabel={tr('Cancel', 'Annuler', 'Cancelar', 'Abbrechen')}
        tone="danger"
        icon="trash"
        onCancel={() => setPendingDeleteId(null)}
        onConfirm={() => {
          if (!pendingDeleteId) return;
          const id = pendingDeleteId;
          deleteManufacturingOrder(id);
          setPendingDeleteId(null);
          showToast(
            tr(
              `${id} removed locally (pending server sync).`,
              `${id} supprimé localement (en attente de synchronisation serveur).`,
              `${id} eliminado localmente.`,
              `${id} lokal entfernt.`
            ),
            'warning'
          );
        }}
      />
    </div>
  );
}
