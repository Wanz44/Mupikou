import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Building2,
  ClipboardCheck,
  PackageCheck,
  PackagePlus,
  Search,
  TrendingUp,
  AlertTriangle,
  Boxes,
  DollarSign,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { Can } from '../../components/auth/Can';
import {
  WAREHOUSE_NAMES,
  computeInventoryValuation,
  computeRecommendedReorderQty,
  formatCurrency,
  getProductCostPrice,
  getProductThreshold,
  getWarehouseBreakdown,
  type StockMovementType,
  type WarehouseName,
} from '../../utils/platformLogic';
import { translateToken } from '../../utils/i18n';

export function StockValuationStrip({
  onFilterAlerts,
  alertsOnly,
}: {
  onFilterAlerts?: () => void;
  alertsOnly?: boolean;
}) {
  const { products, tr } = useAurora();
  const valuation = useMemo(() => computeInventoryValuation(products), [products]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-slate-500">
            {tr('Total Stock Units', 'Unités en stock', 'Unidades en stock', 'Gesamtbestand')}
          </div>
          <div className="text-2xl font-bold tabular-nums mt-1">{valuation.totalUnits.toLocaleString()}</div>
          <div className="text-xs text-slate-500 mt-1">
            {valuation.inStockCount} {tr('healthy', 'sains', 'óptimos', 'ok')} · {valuation.lowStockCount}{' '}
            {tr('low', 'faibles', 'bajos', 'niedrig')} · {valuation.outOfStockCount}{' '}
            {tr('empty', 'épuisés', 'agotados', 'leer')}
          </div>
        </div>
        <div className="p-2 rounded-lg bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]">
          <Boxes className="w-4 h-4" />
        </div>
      </div>

      <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-slate-500">
            {tr('Purchase Cost Value', 'Valeur au coût d’achat', 'Valor a coste', 'Einkaufswert')}
          </div>
          <div className="text-2xl font-bold tabular-nums mt-1">{formatCurrency(valuation.totalCostValue)}</div>
          <div className="text-xs text-slate-500 mt-1">
            {tr('Capital immobilized in hubs', 'Capital immobilisé en entrepôt', 'Capital en almacenes', 'Gebundenes Kapital')}
          </div>
        </div>
        <div className="p-2 rounded-lg bg-sky-500/10 text-sky-600">
          <DollarSign className="w-4 h-4" />
        </div>
      </div>

      <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-slate-500">
            {tr('Retail Valuation & Margin', 'Valeur vente & marge', 'Valor venta y margen', 'Verkaufswert & Marge')}
          </div>
          <div className="text-2xl font-bold tabular-nums mt-1">{formatCurrency(valuation.totalRetailValue)}</div>
          <div className="text-xs font-semibold text-emerald-600 mt-1 tabular-nums">
            +{formatCurrency(valuation.potentialMargin)} {tr('gross margin', 'marge brute', 'margen bruto', 'Bruttomarge')}
          </div>
        </div>
        <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-600">
          <TrendingUp className="w-4 h-4" />
        </div>
      </div>

      <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between gap-3">
        <div>
          <div className="text-xs font-medium text-slate-500">
            {tr('Replenishment Alerts', 'Alertes de réappro', 'Alertas de reposición', 'Bestandswarnungen')}
          </div>
          <div className="text-2xl font-bold tabular-nums mt-1 text-amber-600">{valuation.alertCount}</div>
          {onFilterAlerts ? (
            <button
              type="button"
              onClick={onFilterAlerts}
              className="mt-1 text-xs font-semibold text-[var(--aurora-primary)] hover:underline"
            >
              {alertsOnly
                ? tr('Show all SKUs', 'Afficher tous les produits', 'Mostrar todos', 'Alle anzeigen')
                : tr('Filter alert SKUs', 'Filtrer les alertes', 'Filtrar alertas', 'Warnungen filtern')}
            </button>
          ) : (
            <div className="text-xs text-slate-500 mt-1">
              {tr('SKUs at or below threshold', 'Produits sous le seuil', 'SKUs bajo umbral', 'SKUs unter Schwellenwert')}
            </div>
          )}
        </div>
        <div className="p-2 rounded-lg bg-amber-500/15 text-amber-600">
          <AlertTriangle className="w-4 h-4" />
        </div>
      </div>
    </div>
  );
}

export function StockMovementsView({
  tabBar,
  initialFilter = 'All',
}: {
  tabBar: React.ReactNode;
  initialFilter?: 'All' | StockMovementType;
}) {
  const { products, stockMovements, adjustProductStock, settings, showToast, tr } = useAurora();
  const lang = settings.language;

  const [typeFilter, setTypeFilter] = useState<'All' | StockMovementType>(initialFilter);
  const [query, setQuery] = useState('');
  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '1');
  const [warehouse, setWarehouse] = useState<WarehouseName>('Kinshasa');
  const [movType, setMovType] = useState<'Inbound' | 'Adjustment' | 'Return'>(
    initialFilter === 'Inbound' ? 'Inbound' : 'Adjustment'
  );
  const [deltaStr, setDeltaStr] = useState('5');
  const [reason, setReason] = useState('');

  React.useEffect(() => {
    setTypeFilter(initialFilter);
    setMovType(initialFilter === 'Inbound' ? 'Inbound' : 'Adjustment');
  }, [initialFilter]);

  const filteredMovements = useMemo(() => {
    const q = query.trim().toLowerCase();
    return stockMovements.filter((m) => {
      const mType = typeFilter === 'All' || m.type === typeFilter;
      const mQuery =
        !q ||
        m.productName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.reason.toLowerCase().includes(q) ||
        m.warehouse.toLowerCase().includes(q);
      return mType && mQuery;
    });
  }, [stockMovements, typeFilter, query]);

  const handleRecordMovement = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Math.trunc(Number(deltaStr));
    if (!Number.isFinite(numeric) || numeric === 0) return;
    const prod = products.find((p) => p.id === selectedProdId);
    if (!prod) return;

    adjustProductStock(prod.id, numeric, {
      type: movType,
      warehouse,
      reason:
        reason.trim() ||
        tr('Manual inventory adjustment', 'Ajustement manuel d’inventaire', 'Ajuste manual de inventario', 'Manuelle Bestandskorrektur'),
      actor: 'Captain',
    });
    setReason('');
    showToast(
      tr(
        `Movement saved locally for ${prod.sku} (pending server sync).`,
        `Mouvement enregistré localement pour ${prod.sku} (en attente de synchronisation).`,
        `Movimiento guardado localmente para ${prod.sku}.`,
        `Bewegung lokal für ${prod.sku} gespeichert.`
      ),
      'warning'
    );
  };

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      {tabBar}
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold">
              {tr('Stock Movement Audit Log', 'Journal des mouvements de stock', 'Registro de movimientos de stock', 'Lagerbewegungsprotokoll')}
            </h1>
            <p className="text-xs text-slate-500">
              {tr(
                'Full traceability across orders, restocks, returns, manual adjustments, and warehouse transfers',
                'Traçabilité complète des commandes, réceptions, retours, ajustements manuels et transferts',
                'Trazabilidad total de pedidos, entradas, devoluciones, ajustes y transferencias',
                'Vollständige Rückverfolgbarkeit von Bestellungen, Wareneingängen und Umlagerungen'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={tr('Search SKU, reason...', 'Rechercher SKU, motif...', 'Buscar SKU, motivo...', 'SKU, Grund suchen...')}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs outline-none"
              />
            </div>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'All' | StockMovementType)}
              aria-label={tr('Filter movement type', 'Filtrer par type', 'Filtrar tipo', 'Typ filtern')}
              className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs"
            >
              <option value="All">{translateToken('All', lang)}</option>
              <option value="Inbound">{translateToken('Inbound', lang)}</option>
              <option value="Order">{translateToken('Order', lang)}</option>
              <option value="Return">{translateToken('Return', lang)}</option>
              <option value="Adjustment">{translateToken('Adjustment', lang)}</option>
              <option value="Transfer">{translateToken('Transfer', lang)}</option>
            </select>
          </div>
        </div>

        <Can I="adjust_stock" a="products">
          <form
            onSubmit={handleRecordMovement}
            className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
          >
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1">{tr('Product', 'Produit', 'Producto', 'Produkt')}</label>
              <select
                value={selectedProdId}
                onChange={(e) => setSelectedProdId(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} · {p.name} ({p.stock})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Type', 'Type', 'Tipo', 'Typ')}</label>
              <select
                value={movType}
                onChange={(e) => setMovType(e.target.value as 'Inbound' | 'Adjustment' | 'Return')}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
              >
                <option value="Adjustment">{translateToken('Adjustment', lang)}</option>
                <option value="Inbound">{translateToken('Inbound', lang)}</option>
                <option value="Return">{translateToken('Return', lang)}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Warehouse', 'Entrepôt', 'Almacén', 'Lager')}</label>
              <select
                value={warehouse}
                onChange={(e) => setWarehouse(e.target.value as WarehouseName)}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
              >
                {WAREHOUSE_NAMES.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Delta (+/-)', 'Variation (+/-)', 'Variación (+/-)', 'Änderung (+/-)')}</label>
              <input
                type="number"
                required
                value={deltaStr}
                onChange={(e) => setDeltaStr(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs tabular-nums"
              />
            </div>
            <div className="md:col-span-6 flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[200px]">
                <label className="block text-xs font-semibold mb-1">{tr('Reason', 'Motif', 'Motivo', 'Grund')}</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder={tr('e.g. Physical inventory count adjustment', 'ex. Régularisation suite à inventaire physique', 'ej. Ajuste tras conteo físico', 'z. B. Korrektur nach Inventur')}
                  className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold whitespace-nowrap"
              >
                {tr('Record Movement', 'Enregistrer le mouvement', 'Registrar movimiento', 'Bewegung buchen')}
              </button>
            </div>
          </form>
        </Can>

        <div className="overflow-x-auto border border-[var(--aurora-border)] rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">{tr('Date', 'Date', 'Fecha', 'Datum')}</th>
                <th className="py-3 px-4">{tr('Product', 'Produit', 'Producto', 'Produkt')}</th>
                <th className="py-3 px-4">{tr('Type', 'Type', 'Tipo', 'Typ')}</th>
                <th className="py-3 px-4 text-right">{tr('Qty', 'Qté', 'Cant.', 'Menge')}</th>
                <th className="py-3 px-4 text-right">{tr('Before -> After', 'Avant -> Après', 'Antes -> Después', 'Vorher -> Nachher')}</th>
                <th className="py-3 px-4">{tr('Warehouse', 'Entrepôt', 'Almacén', 'Lager')}</th>
                <th className="py-3 px-4">{tr('Reason', 'Motif', 'Motivo', 'Grund')}</th>
                <th className="py-3 px-4">{tr('Actor', 'Opérateur', 'Responsable', 'Benutzer')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {filteredMovements.map((m) => {
                const badgeClass =
                  m.type === 'Inbound' || m.type === 'Return'
                    ? 'bg-emerald-50 text-emerald-700'
                    : m.type === 'Order'
                    ? 'bg-blue-50 text-blue-700'
                    : m.type === 'Transfer'
                    ? 'bg-violet-50 text-violet-700'
                    : 'bg-amber-50 text-amber-700';
                return (
                  <tr key={m.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{m.date}</td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{m.productName}</div>
                      <div className="font-mono-num text-slate-500">{m.sku}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full font-semibold ${badgeClass}`}>
                        {translateToken(m.type, lang)}
                      </span>
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-bold tabular-nums ${
                        m.type === 'Transfer'
                          ? 'text-violet-600'
                          : m.delta >= 0
                          ? 'text-emerald-600'
                          : 'text-rose-600'
                      }`}
                    >
                      {m.type === 'Transfer' ? `${m.delta}` : m.delta >= 0 ? `+${m.delta}` : m.delta}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-slate-600 dark:text-slate-300">
                      {m.previousStock} → <strong>{m.nextStock}</strong>
                    </td>
                    <td className="py-3 px-4 font-medium whitespace-nowrap">{m.warehouse}</td>
                    <td className="py-3 px-4 text-slate-500">{m.reason}</td>
                    <td className="py-3 px-4 text-slate-500 whitespace-nowrap">{m.actor}</td>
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

export function WarehousesTransferView({ tabBar }: { tabBar: React.ReactNode }) {
  const { products, transferStock, settings, showToast, tr } = useAurora();
  const lang = settings.language;

  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '1');
  const [fromHub, setFromHub] = useState<WarehouseName>('Rotterdam');
  const [toHub, setToHub] = useState<WarehouseName>('Kinshasa');
  const [qty, setQty] = useState('4');
  const [reason, setReason] = useState('');

  const hubSummary = useMemo(() => {
    const totals: Record<WarehouseName, { units: number; value: number }> = {
      Kinshasa: { units: 0, value: 0 },
      Lubumbashi: { units: 0, value: 0 },
      Rotterdam: { units: 0, value: 0 },
    };
    for (const p of products) {
      const split = getWarehouseBreakdown(p);
      for (const hub of WAREHOUSE_NAMES) {
        totals[hub].units += split[hub];
        totals[hub].value += split[hub] * p.price;
      }
    }
    return totals;
  }, [products]);

  const activeProduct = products.find((p) => p.id === selectedProdId) || products[0];
  const activeBreakdown = activeProduct ? getWarehouseBreakdown(activeProduct) : { Kinshasa: 0, Lubumbashi: 0, Rotterdam: 0 };
  const maxAvailable = activeBreakdown[fromHub] || 0;

  const handleTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeProduct) return;
    if (fromHub === toHub) {
      showToast(
        tr(
          'Source and destination warehouses must differ.',
          'Les entrepôts source et destination doivent être différents. Choisissez un autre entrepôt.',
          'Los almacenes deben ser distintos.',
          'Quell- und Ziellager müssen unterschiedlich sein.'
        ),
        'warning'
      );
      return;
    }
    const moved = transferStock(activeProduct.id, fromHub, toHub, Number(qty) || 1, reason.trim() || undefined);
    if (moved > 0) {
      setReason('');
      showToast(
        tr(
          `Transfer of ${moved} unit(s) saved locally (${fromHub} -> ${toHub}, pending sync).`,
          `Transfert de ${moved} unité(s) enregistré localement (${fromHub} -> ${toHub}, sync en attente).`,
          `Transferencia de ${moved} unidad(es) guardada localmente.`,
          `Umlagerung von ${moved} Stk. lokal gespeichert.`
        ),
        'warning'
      );
    } else {
      showToast(
        tr(
          `Insufficient stock in ${fromHub}. Check available quantity before transferring.`,
          `Stock insuffisant à ${fromHub}. Vérifiez la quantité disponible avant de transférer.`,
          `Stock insuficiente en ${fromHub}.`,
          `Unzureichender Bestand in ${fromHub}.`
        ),
        'error'
      );
    }
  };

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      {tabBar}
      <div className="p-6 space-y-6">
        <div>
          <h1 className="text-xl font-bold">
            {tr('Multi-Warehouse Stock & Transfers', 'Gestion multi-entrepôts & transferts', 'Stock multialmacén y transferencias', 'Multi-Lager-Bestand & Umlagerung')}
          </h1>
          <p className="text-xs text-slate-500">
            {tr(
              'Monitor regional inventory across Kinshasa, Lubumbashi, and Rotterdam hubs and balance stock in real time',
              'Suivez vos stocks entre Kinshasa, Lubumbashi et Rotterdam et équilibrez vos disponibilités en temps réel',
              'Supervisa el inventario regional en Kinshasa, Lubumbashi y Róterdam',
              'Überwachen Sie regionale Bestände zwischen Kinshasa, Lubumbashi und Rotterdam'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {WAREHOUSE_NAMES.map((hub) => (
            <div key={hub} className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <Building2 className="w-4 h-4 text-[var(--aurora-primary)]" /> {hub}
                </span>
                <span className="text-xs text-slate-500">
                  {hub === 'Rotterdam'
                    ? tr('EU Hub', 'Hub UE', 'Centro UE', 'EU-Hub')
                    : tr('RDC Hub', 'Hub RDC', 'Centro RDC', 'RDC-Hub')}
                </span>
              </div>
              <div className="text-2xl font-bold tabular-nums">
                {hubSummary[hub].units.toLocaleString()} {tr('units', 'unités', 'uds.', 'Stk.')}
              </div>
              <div className="text-xs text-slate-500 tabular-nums">
                {tr('Retail value:', 'Valeur vente :', 'Valor venta:', 'Verkaufswert:')} {formatCurrency(hubSummary[hub].value)}
              </div>
            </div>
          ))}
        </div>

        <Can I="adjust_stock" a="products">
          <form
            onSubmit={handleTransfer}
            className="p-5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] space-y-4"
          >
            <div className="flex items-center gap-2 text-sm font-bold">
              <ArrowLeftRight className="w-4 h-4 text-[var(--aurora-primary)]" />
              {tr('Inter-Warehouse Transfer', 'Transfert inter-entrepôts', 'Transferencia entre almacenes', 'Lager-Umlagerung')}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold mb-1">{tr('Product', 'Produit', 'Producto', 'Produkt')}</label>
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
                <label className="block text-xs font-semibold mb-1">
                  {tr('From Hub', 'Entrepôt source', 'Origen', 'Von Lager')} ({maxAvailable})
                </label>
                <select
                  value={fromHub}
                  onChange={(e) => setFromHub(e.target.value as WarehouseName)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                >
                  {WAREHOUSE_NAMES.map((w) => (
                    <option key={w} value={w}>
                      {w} ({activeBreakdown[w]})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('To Hub', 'Destination', 'Destino', 'Nach Lager')}</label>
                <select
                  value={toHub}
                  onChange={(e) => setToHub(e.target.value as WarehouseName)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                >
                  {WAREHOUSE_NAMES.map((w) => (
                    <option key={w} value={w}>
                      {w} ({activeBreakdown[w]})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Quantity', 'Quantité', 'Cantidad', 'Menge')}</label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, maxAvailable)}
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={tr('Transfer note (optional)...', 'Note de transfert (optionnel)...', 'Nota de transferencia...', 'Notiz (optional)...')}
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
              />
              <button
                type="submit"
                disabled={maxAvailable <= 0 || fromHub === toHub}
                className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold disabled:opacity-40"
              >
                {tr('Execute Transfer', 'Exécuter le transfert', 'Ejecutar transferencia', 'Umlagerung ausführen')}
              </button>
            </div>
          </form>
        </Can>

        <div className="overflow-x-auto border border-[var(--aurora-border)] rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">{tr('SKU & Product', 'SKU & Produit', 'SKU y producto', 'SKU & Produkt')}</th>
                <th className="py-3 px-4 text-right">Kinshasa</th>
                <th className="py-3 px-4 text-right">Lubumbashi</th>
                <th className="py-3 px-4 text-right">Rotterdam</th>
                <th className="py-3 px-4 text-right">{tr('Total', 'Total', 'Total', 'Gesamt')}</th>
                <th className="py-3 px-4 text-right">{tr('Status', 'Statut', 'Estado', 'Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {products.map((p) => {
                const hubs = getWarehouseBreakdown(p);
                return (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-semibold">{p.name}</div>
                      <div className="font-mono-num text-slate-500">{p.sku}</div>
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums">{hubs.Kinshasa}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{hubs.Lubumbashi}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{hubs.Rotterdam}</td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums">{p.stock}</td>
                    <td className="py-3 px-4 text-right">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          p.stockStatus === 'In Stock'
                            ? 'bg-emerald-50 text-emerald-700'
                            : p.stockStatus === 'Low Stock'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-rose-50 text-rose-700'
                        }`}
                      >
                        {translateToken(p.stockStatus, lang)}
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

export function PurchaseOrdersView({ tabBar }: { tabBar: React.ReactNode }) {
  const { products, purchaseOrders, createPurchaseOrder, receivePurchaseOrder, settings, showToast, tr } = useAurora();
  const lang = settings.language;

  const lowStockProducts = useMemo(
    () => products.filter((p) => p.stock <= getProductThreshold(p)),
    [products]
  );

  const [supplier, setSupplier] = useState('Wanz Timber & Upholstery Congo');
  const [warehouse, setWarehouse] = useState<WarehouseName>('Kinshasa');
  const [expectedDate, setExpectedDate] = useState('Dec 20, 2026');
  const [selectedProdId, setSelectedProdId] = useState(lowStockProducts[0]?.id || products[0]?.id || '1');
  const [quantity, setQuantity] = useState(20);

  const handleQuickReorder = (productId: string) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod) return;
    const recQty = computeRecommendedReorderQty(prod);
    const created = createPurchaseOrder({
      supplier: supplier.trim() || 'Wanz Timber & Upholstery Congo',
      expectedDate: 'Dec 21, 2026',
      warehouse,
      items: [
        {
          productId: prod.id,
          sku: prod.sku,
          productName: prod.name,
          quantity: recQty || 15,
          unitCost: getProductCostPrice(prod),
        },
      ],
    });
    showToast(
      tr(
        `Purchase Order ${created.id} saved locally (pending server sync).`,
        `Bon de commande ${created.id} ajouté localement (en attente de synchronisation).`,
        `Orden de compra ${created.id} guardada localmente.`,
        `Bestellauftrag ${created.id} lokal gespeichert.`
      ),
      'warning'
    );
  };

  const handleCreatePO = (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === selectedProdId);
    if (!prod) return;
    const created = createPurchaseOrder({
      supplier: supplier.trim() || 'Atelier Nord Industries',
      expectedDate: expectedDate.trim() || 'Dec 22, 2026',
      warehouse,
      items: [
        {
          productId: prod.id,
          sku: prod.sku,
          productName: prod.name,
          quantity: Math.max(1, quantity),
          unitCost: getProductCostPrice(prod),
        },
      ],
    });
    showToast(
      tr(
        `Purchase Order ${created.id} saved locally (pending server sync).`,
        `Bon de commande ${created.id} enregistré localement (en attente de synchronisation).`,
        `Orden de compra ${created.id} guardada localmente.`,
        `Bestellauftrag ${created.id} lokal gespeichert.`
      ),
      'warning'
    );
  };

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      {tabBar}
      <div className="p-6 space-y-6">
        <div>
          <h1 className="text-xl font-bold">
            {tr('Replenishment & Purchase Orders', 'Réapprovisionnement & Bons de commande', 'Reposición y órdenes de compra', 'Nachschub & Bestellaufträge')}
          </h1>
          <p className="text-xs text-slate-500">
            {tr(
              'Identify SKUs below threshold, issue supplier restock orders, and receive shipments directly into hub stock',
              'Identifiez les articles sous seuil, émettez des bons fournisseurs et réceptionnez les livraisons en entrepôt',
              'Detecta artículos bajo umbral, crea pedidos a proveedores y recibe envíos en almacén',
              'Erkennen Sie niedrige Bestände, erstellen Sie Lieferantenbestellungen und buchen Sie Wareneingänge'
            )}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--aurora-border)] overflow-hidden">
          <div className="px-4 py-3 bg-[var(--aurora-surface-subtle)] border-b border-[var(--aurora-border)] flex items-center justify-between">
            <span className="text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              {tr('Suggested Restocks', 'Suggestions de réapprovisionnement', 'Sugerencias de reposición', 'Bestellvorschläge')} ({lowStockProducts.length})
            </span>
          </div>
          {lowStockProducts.length === 0 ? (
            <div className="p-5 text-xs text-slate-500">
              {tr('All catalog SKUs are above their safety reorder thresholds.', 'Tous les articles sont au-dessus de leur seuil de sécurité.', 'Todos los SKUs están por encima del umbral.', 'Alle SKUs liegen über dem Sicherheitsbestand.')}
            </div>
          ) : (
            <div className="divide-y divide-[var(--aurora-border)]">
              {lowStockProducts.map((p) => {
                const rec = computeRecommendedReorderQty(p);
                const threshold = getProductThreshold(p);
                const estCost = rec * getProductCostPrice(p);
                return (
                  <div key={p.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-semibold text-sm">
                        {p.name} <span className="font-mono-num text-xs text-slate-500">({p.sku})</span>
                      </div>
                      <div className="text-slate-500 mt-0.5">
                        {tr('Stock:', 'Stock :', 'Stock:', 'Bestand:')} <strong>{p.stock}</strong> ·{' '}
                        {tr('Threshold:', 'Seuil :', 'Umbral:', 'Schwelle:')} {threshold} ·{' '}
                        {tr('Suggested PO:', 'Qté conseillée :', 'Sugerido:', 'Vorschlag:')}{' '}
                        <strong className="text-[var(--aurora-primary)]">+{rec}</strong> ({formatCurrency(estCost)})
                      </div>
                    </div>
                    <Can I="create" a="vendors">
                      <button
                        type="button"
                        onClick={() => handleQuickReorder(p.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        {tr('Create Restock PO', 'Créer bon de commande', 'Crear orden', 'Bestellung anlegen')}
                      </button>
                    </Can>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <Can I="create" a="vendors">
          <form
            onSubmit={handleCreatePO}
            className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] grid grid-cols-1 md:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Supplier', 'Fournisseur', 'Proveedor', 'Lieferant')}</label>
              <input
                type="text"
                required
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Product', 'Produit', 'Producto', 'Produkt')}</label>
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
              <label className="block text-xs font-semibold mb-1">{tr('Destination Hub', 'Entrepôt cible', 'Almacén destino', 'Ziellager')}</label>
              <select
                value={warehouse}
                onChange={(e) => setWarehouse(e.target.value as WarehouseName)}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
              >
                {WAREHOUSE_NAMES.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Order Qty', 'Quantité', 'Cantidad', 'Menge')}</label>
              <input
                type="number"
                min={1}
                required
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Expected Date', 'Date prévue', 'Fecha estimada', 'Lieferdatum')}</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={expectedDate}
                  onChange={(e) => setExpectedDate(e.target.value)}
                  aria-label={tr('Expected date', 'Date prévue', 'Fecha estimada', 'Lieferdatum')}
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                />
                <button type="submit" className="px-3.5 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold whitespace-nowrap">
                  {tr('Issue PO', 'Émettre', 'Emitir', 'Senden')}
                </button>
              </div>
            </div>
          </form>
        </Can>

        <div className="overflow-x-auto border border-[var(--aurora-border)] rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">{tr('PO #', 'N° BC', 'N.º OC', 'Bestell-Nr.')}</th>
                <th className="py-3 px-4">{tr('Supplier', 'Fournisseur', 'Proveedor', 'Lieferant')}</th>
                <th className="py-3 px-4">{tr('Items', 'Articles', 'Artículos', 'Positionen')}</th>
                <th className="py-3 px-4">{tr('Warehouse', 'Entrepôt', 'Almacén', 'Lager')}</th>
                <th className="py-3 px-4 text-right">{tr('Total Cost', 'Coût total', 'Coste total', 'Gesamtkosten')}</th>
                <th className="py-3 px-4">{tr('Status', 'Statut', 'Estado', 'Status')}</th>
                <th className="py-3 px-4 text-right">{tr('Action', 'Action', 'Acción', 'Aktion')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {purchaseOrders.map((po) => (
                <tr key={po.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 font-mono-num font-semibold text-[var(--aurora-primary)]">{po.id}</td>
                  <td className="py-3 px-4">
                    <div className="font-semibold">{po.supplier}</div>
                    <div className="text-slate-500">{tr('ETA:', 'Prévue :', 'ETA:', 'Erwartet:')} {po.expectedDate}</div>
                  </td>
                  <td className="py-3 px-4">
                    {po.items.map((item) => (
                      <div key={item.productId} className="text-slate-600 dark:text-slate-300">
                        {item.quantity}× {item.productName} ({item.sku})
                      </div>
                    ))}
                  </td>
                  <td className="py-3 px-4 font-medium">{po.warehouse}</td>
                  <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatCurrency(po.totalCost)}</td>
                  <td className="py-3 px-4">
                    <span
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        po.status === 'Received'
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {translateToken(po.status, lang)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {po.status !== 'Received' ? (
                      <Can
                        I="update"
                        a="vendors"
                        fallback={<span className="text-slate-400">{tr('Ordered', 'Commandé', 'Pedido', 'Bestellt')}</span>}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            receivePurchaseOrder(po.id);
                            showToast(
                              tr(
                                `Shipment ${po.id} received locally into ${po.warehouse} (pending sync).`,
                                `Livraison ${po.id} réceptionnée localement à ${po.warehouse} (sync en attente).`,
                                `Envío ${po.id} recibido localmente.`,
                                `Lieferung ${po.id} lokal eingebucht.`
                              ),
                              'warning'
                            );
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:opacity-95"
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          {tr('Receive Shipment', 'Réceptionner', 'Recibir envío', 'Wareneingang')}
                        </button>
                      </Can>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                        <ClipboardCheck className="w-3.5 h-3.5" />
                        {tr('Stocked', 'En stock', 'Almacenado', 'Eingelagert')}
                      </span>
                    )}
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
