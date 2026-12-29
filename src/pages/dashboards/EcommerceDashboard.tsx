import React, { useState, useMemo } from 'react';
import {
  Eye,
  DollarSign,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  Search,
  MoreHorizontal,
  Truck,
  RefreshCw,
  CheckSquare,
  Rocket,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { Can } from '../../components/auth/Can';
import { TODAY_ORDERS } from '../../data/seedData';
import { computeInventoryValuation, filterAndPaginateProducts, formatCurrency } from '../../utils/platformLogic';
import { computeAccountingSummary, computeManufacturingMetrics } from '../../utils/rbac';
import { ECOM_I18N, translateToken } from '../../utils/i18n';
import {
  MiniSparkline,
  MiniBarChart,
  DualLineComparisonChart,
  MarketShareDonut,
  WorldClientsMap,
} from '../../components/charts/AuroraCharts';

const PROMO_SLIDES = [
  {
    title: 'Manage your stock clearly.',
    body: 'Track entries, exits, inventory levels, and Excel imports inside your isolated company workspace.',
    cta: 'Open Stock',
    target: '/stock/articles',
    icon: Rocket,
  },
  {
    title: 'Automate your order workflows.',
    body: 'Sync multi-warehouse inventory levels, carrier tracking, and automated customer alerts in real time.',
    cta: 'Explore Automation',
    target: '/apps/project/automations',
    icon: Sparkles,
  },
  {
    title: 'Track revenue per visitor live.',
    body: 'Measure conversion lift across product categories and seasonal promotional campaigns.',
    cta: 'View Analytics',
    target: '/dashboard/analytics',
    icon: TrendingUp,
  },
];

const REVENUE_SERIES: Record<string, { labels: string[]; current: number[]; previous: number[] }> = {
  'Last month': {
    labels: ['Nov 29', 'Dec 01', 'Dec 03', 'Dec 05', 'Dec 07', 'Dec 09', 'Dec 11', 'Dec 13'],
    current: [28000, 31500, 31000, 39500, 32200, 33600, 29400, 36800],
    previous: [28800, 33200, 28600, 28500, 31400, 31100, 31000, 32900],
  },
  'Last quarter': {
    labels: ['Sep W1', 'Sep W3', 'Oct W1', 'Oct W3', 'Nov W1', 'Nov W3', 'Dec W1', 'Dec W2'],
    current: [84000, 91000, 88500, 102000, 96000, 114000, 108500, 121000],
    previous: [72000, 76000, 81000, 79000, 86000, 90000, 92000, 95500],
  },
  'Last year': {
    labels: ['Jan', 'Mar', 'May', 'Jul', 'Sep', 'Oct', 'Nov', 'Dec'],
    current: [210000, 245000, 238000, 290000, 312000, 340000, 368000, 415000],
    previous: [185000, 202000, 215000, 228000, 251000, 265000, 289000, 310000],
  },
};

const CLIENT_COUNTRIES = [
  { name: 'Japan', clients: '44K', value: 44, lat: 36.2048, lng: 138.2529 },
  { name: 'Greenland', clients: '41K', value: 41, lat: 71.7069, lng: -42.6043 },
  { name: 'India', clients: '38K', value: 38, lat: 20.5937, lng: 78.9629 },
  { name: 'Egypt', clients: '27K', value: 27, lat: 26.8206, lng: 30.8025 },
  { name: 'Mexico', clients: '19K', value: 19, lat: 23.6345, lng: -102.5528 },
  { name: 'Angola', clients: '13K', value: 13, lat: -11.2027, lng: 17.8739 },
  { name: 'Colombia', clients: '11K', value: 11, lat: 4.5709, lng: -74.2973 },
  { name: 'Finland', clients: '7K', value: 7, lat: 61.9241, lng: 25.7482 },
];

export function EcommerceDashboard() {
  const {
    products,
    deals,
    payroll,
    manufacturingOrders,
    accountingEntries,
    activeEmployee,
    activeRole,
    canRead,
    navigate,
    showToast,
    settings,
    tr,
  } = useAurora();
  const t = ECOM_I18N[settings.language] || ECOM_I18N.EN;
  const [slideIdx, setSlideIdx] = useState(0);
  const [revenueRange, setRevenueRange] = useState<'Last month' | 'Last quarter' | 'Last year'>('Last month');
  const [productSearch, setProductSearch] = useState('');
  const [page, setPage] = useState(1);
  const [showAllProducts, setShowAllProducts] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [activityFilter, setActivityFilter] = useState('Last month');
  const [clientFilter, setClientFilter] = useState('Last month');
  const [selectedCountryName, setSelectedCountryName] = useState<string | null>(null);

  const mfgMetrics = useMemo(() => computeManufacturingMetrics(manufacturingOrders), [manufacturingOrders]);
  const accSummary = useMemo(() => computeAccountingSummary(accountingEntries), [accountingEntries]);
  const stockValuation = useMemo(() => computeInventoryValuation(products), [products]);

  const roleFocus = useMemo(() => {
    if (activeRole.id === 'role_production') {
      return {
        eyebrow: tr('Production Control View', 'Vue Responsable Production', 'Vista de Producción', 'Produktionsansicht'),
        headline: tr(
          `${mfgMetrics.efficiencyPct}% workshop completion across ${mfgMetrics.totalOrders} Manufacturing Orders`,
          `Rendement atelier à ${mfgMetrics.efficiencyPct}% sur ${mfgMetrics.totalOrders} ordres de fabrication`,
          `${mfgMetrics.efficiencyPct}% eficiencia en ${mfgMetrics.totalOrders} órdenes`,
          `${mfgMetrics.efficiencyPct}% Werkstatteffizienz bei ${mfgMetrics.totalOrders} Aufträgen`
        ),
        ctaLabel: tr('Open Production Console', 'Ouvrir Atelier & OF', 'Abrir Producción', 'Produktion öffnen'),
        ctaPath: '/apps/production/orders',
        kpis: [
          { label: tr('In Progress OF', 'OF en cours', 'OF en curso', 'Laufende OF'), value: String(mfgMetrics.inProgressCount) },
          { label: tr('QC Ready', 'Prêts contrôle QC', 'Listos QC', 'QS-bereit'), value: String(mfgMetrics.qcReadyCount) },
          { label: tr('Low Stock Materials', 'Alertes composants', 'Alertas stock', 'Warnungen'), value: String(stockValuation.alertCount) },
        ],
      };
    }
    if (activeRole.id === 'role_warehouse') {
      return {
        eyebrow: tr('Warehouse & Logistics View', 'Vue Magasinier & Entrepôts', 'Vista Almacén', 'Lageransicht'),
        headline: tr(
          `${stockValuation.totalUnits.toLocaleString()} units across Kinshasa, Lubumbashi & Rotterdam hubs`,
          `${stockValuation.totalUnits.toLocaleString()} unités gérées entre Kinshasa, Lubumbashi et Rotterdam`,
          `${stockValuation.totalUnits.toLocaleString()} unidades en almacenes`,
          `${stockValuation.totalUnits.toLocaleString()} Einheiten in Lagern`
        ),
        ctaLabel: tr('Manage Warehouses', 'Gérer les entrepôts', 'Gestionar almacenes', 'Lager verwalten'),
        ctaPath: '/apps/ecommerce/admin/warehouses',
        kpis: [
          { label: tr('Low / Out of Stock', 'Seuils critiques', 'Stock bajo', 'Warnungen'), value: String(stockValuation.alertCount) },
          { label: tr('Stock Value', 'Valeur stock', 'Valoración', 'Bestandswert'), value: formatCurrency(stockValuation.totalCostValue) },
          { label: tr('OF Pending Materials', 'OF à servir', 'OF pendientes', 'Offene OF'), value: String(mfgMetrics.totalOrders - mfgMetrics.completedCount) },
        ],
      };
    }
    if (activeRole.id === 'role_sales') {
      const pipelineVal = deals.reduce((s, d) => s + d.value, 0);
      return {
        eyebrow: tr('Commercial & CRM View', 'Vue Commercial & Ventes', 'Vista Comercial', 'Vertriebsansicht'),
        headline: tr(
          `${formatCurrency(pipelineVal)} active CRM pipeline across ${deals.length} enterprise opportunities`,
          `${formatCurrency(pipelineVal)} de pipeline CRM actif sur ${deals.length} opportunités`,
          `${formatCurrency(pipelineVal)} en pipeline comercial`,
          `${formatCurrency(pipelineVal)} aktive Vertriebspipeline`
        ),
        ctaLabel: tr('Open CRM Deals', 'Ouvrir Pipeline CRM', 'Abrir CRM', 'CRM öffnen'),
        ctaPath: '/apps/crm/deals',
        kpis: [
          { label: tr('Active Deals', 'Affaires en cours', 'Ofertas activas', 'Aktive Deals'), value: String(deals.length) },
          { label: tr('In-Stock SKUs', 'SKUs disponibles', 'SKUs en stock', 'Verfügbare SKUs'), value: String(stockValuation.inStockCount) },
          { label: tr('Pipeline Total', 'Valeur pipeline', 'Valor pipeline', 'Pipelinewert'), value: formatCurrency(pipelineVal) },
        ],
      };
    }
    if (activeRole.id === 'role_accounting') {
      return {
        eyebrow: tr('Finance & Accounting View', 'Vue Comptabilité & Trésorerie', 'Vista Contable', 'Finanzansicht'),
        headline: tr(
          `Net cashflow ${formatCurrency(accSummary.netCashflow)} (${accSummary.marginPct}% net margin)`,
          `Trésorerie nette de ${formatCurrency(accSummary.netCashflow)} (${accSummary.marginPct} % de marge nette)`,
          `Flujo neto ${formatCurrency(accSummary.netCashflow)}`,
          `Netto-Cashflow ${formatCurrency(accSummary.netCashflow)}`
        ),
        ctaLabel: tr('Open Accounting Ledger', 'Ouvrir Comptabilité', 'Abrir Contabilidad', 'Buchhaltung öffnen'),
        ctaPath: '/apps/accounting/treasury',
        kpis: [
          { label: tr('Cash Inflows', 'Encaissements', 'Ingresos', 'Einnahmen'), value: formatCurrency(accSummary.totalIncome) },
          { label: tr('Expenses', 'Charges', 'Gastos', 'Ausgaben'), value: formatCurrency(accSummary.totalExpenses) },
          { label: tr('To Reconcile', 'À rapprocher', 'Por conciliar', 'Offen'), value: String(accSummary.unreconciledCount) },
        ],
      };
    }
    if (activeRole.id === 'role_hr') {
      const pendingPay = payroll.filter((p) => p.status !== 'Paid').length;
      return {
        eyebrow: tr('Human Resources View', 'Vue Ressources Humaines', 'Vista RRHH', 'Personalansicht'),
        headline: tr(
          `${payroll.length} payroll records tracked · ${pendingPay} pending disbursement`,
          `${payroll.length} fiches de paie suivies · ${pendingPay} versement(s) en attente`,
          `${payroll.length} nóminas registradas`,
          `${payroll.length} Gehaltsabrechnungen erfasst`
        ),
        ctaLabel: tr('Open Payroll & HR', 'Ouvrir Paie & RH', 'Abrir Nómina', 'Personal öffnen'),
        ctaPath: '/apps/hrm/payroll',
        kpis: [
          { label: tr('Headcount', 'Effectifs paie', 'Plantilla', 'Mitarbeiter'), value: String(payroll.length) },
          { label: tr('Pending Payroll', 'Paies en attente', 'Pendientes', 'Ausstehend'), value: String(pendingPay) },
          { label: tr('Paid This Cycle', 'Versées', 'Pagadas', 'Bezahlt'), value: String(payroll.length - pendingPay) },
        ],
      };
    }
    return {
      eyebrow: tr('Executive ERP Overview', 'Vue Direction Générale (ERP Complet)', 'Vista Ejecutiva ERP', 'Geschäftsführung ERP'),
      headline: tr(
        `Net cashflow ${formatCurrency(accSummary.netCashflow)} · ${mfgMetrics.totalOrders} OF · ${stockValuation.alertCount} stock alerts`,
        `Trésorerie nette ${formatCurrency(accSummary.netCashflow)} · ${mfgMetrics.totalOrders} OF actifs · ${stockValuation.alertCount} alerte(s) stock`,
        `Flujo neto ${formatCurrency(accSummary.netCashflow)} · ${mfgMetrics.totalOrders} OF`,
        `Netto-Cashflow ${formatCurrency(accSummary.netCashflow)} · ${mfgMetrics.totalOrders} OF`
      ),
      ctaLabel: tr('Manage RBAC Roles', 'Gérer Rôles & RBAC', 'Gestionar RBAC', 'RBAC verwalten'),
      ctaPath: '/apps/admin/rbac',
      kpis: [
        { label: tr('Net Margin', 'Marge nette', 'Margen neto', 'Nettomarge'), value: `${accSummary.marginPct}%` },
        { label: tr('Mfg Efficiency', 'Rendement OF', 'Eficiencia OF', 'OF-Effizienz'), value: `${mfgMetrics.efficiencyPct}%` },
        { label: tr('Inventory Value', 'Valeur stock', 'Valor stock', 'Lagerwert'), value: formatCurrency(stockValuation.totalRetailValue) },
      ],
    };
  }, [activeRole.id, accSummary, deals, mfgMetrics, payroll, stockValuation, tr]);

  const pageSize = showAllProducts ? products.length : 6;
  const paginated = useMemo(
    () => filterAndPaginateProducts(products, productSearch, 'All', page, pageSize),
    [products, productSearch, page, pageSize]
  );

  const activeSlide = PROMO_SLIDES[slideIdx];
  const activeSlideCopy = t.promoSlides[slideIdx] || t.promoSlides[0];
  const SlideIcon = activeSlide.icon;
  const chartData = REVENUE_SERIES[revenueRange];

  const toggleSelectAll = () => {
    if (selectedIds.length === paginated.items.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(paginated.items.map((p) => p.id));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="w-full">
      {/* Role-Adaptive ERP Context Strip */}
      <div className="px-6 py-4 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-0.5">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--aurora-primary)]">
            {roleFocus.eyebrow} · {activeEmployee.name} ({activeRole.name})
          </div>
          <div className="text-sm font-bold text-slate-900 dark:text-white">
            {roleFocus.headline}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          {roleFocus.kpis.map((k) => (
            <div key={k.label} className="text-right">
              <div className="text-[11px] text-slate-500">{k.label}</div>
              <div className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">{k.value}</div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => navigate(roleFocus.ctaPath)}
            className="px-3.5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap"
          >
            {roleFocus.ctaLabel}
          </button>
        </div>
      </div>
      {/* Top Split Grid: Left Summary Column + Right KPI/Promo/Revenue */}
      <div className="grid grid-cols-1 xl:grid-cols-12 border-b border-[var(--aurora-border)]">
        {/* Left Column: Greeting + Today's Updates & 16 Orders */}
        <section className="xl:col-span-4 border-b xl:border-b-0 xl:border-r border-[var(--aurora-border)] p-6 space-y-6 bg-[var(--aurora-surface)]">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.dateLabel}</p>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-white tracking-tight mt-1">
              {t.greeting}
            </h1>
          </div>

          <div className="border-t border-b border-[var(--aurora-border)] py-5 space-y-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.updatesYesterday}</p>
            <div className="space-y-3.5">
              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <Eye className="w-4 h-4" />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">2,110</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{t.visitors}</span>
                </div>
              </div>

              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <DollarSign className="w-4 h-4" />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">$8.2M</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{t.earnings}</span>
                </div>
              </div>

              <div className="flex items-center gap-3.5">
                <div className="w-9 h-9 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <ShoppingBag className="w-4 h-4" />
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-xl font-bold text-slate-900 dark:text-white tabular-nums">1,124</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{t.orders}</span>
                </div>
              </div>
            </div>
          </div>

          {canRead('sales') ? (
            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{t.ordersToday}</p>
              <div className="space-y-2.5">
                {TODAY_ORDERS.map((ord) => (
                  <button
                    key={ord.id}
                    type="button"
                    onClick={() => navigate('/apps/ecommerce/admin/order')}
                    className="w-full flex items-center justify-between gap-3 rounded-xl bg-[var(--aurora-surface-subtle)] hover:bg-slate-100/90 dark:hover:bg-slate-800/80 px-3 py-2.5 transition-colors text-left"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={ord.image}
                        alt={ord.name}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-lg object-cover bg-white shrink-0 border border-slate-100 dark:border-slate-700"
                      />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{ord.name}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">${ord.price}</div>
                      </div>
                    </div>
                    <span
                      title={translateToken(ord.status, settings.language)}
                      className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                        ord.tone === 'amber'
                          ? 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400'
                          : ord.tone === 'blue'
                          ? 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400'
                          : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400'
                      }`}
                    >
                      {ord.tone === 'amber' ? (
                        <RefreshCw className="w-3.5 h-3.5" />
                      ) : ord.tone === 'blue' ? (
                        <Truck className="w-3.5 h-3.5" />
                      ) : (
                        <CheckSquare className="w-3.5 h-3.5" />
                      )}
                    </span>
                  </button>
                ))}
              </div>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => navigate('/apps/ecommerce/admin/order-list')}
                  className="text-xs font-semibold text-[var(--aurora-primary)] hover:underline inline-flex items-center gap-1"
                >
                  {t.allOrders} <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                {tr('Operational Permissions Active', 'Périmètre d’accès actif', 'Permisos activos', 'Aktive Berechtigungen')}
              </p>
              <div className="p-3.5 rounded-xl bg-[var(--aurora-surface-subtle)] border border-[var(--aurora-border)] space-y-1.5 text-xs">
                <div className="font-semibold text-slate-900 dark:text-white">{activeRole.name}</div>
                <p className="text-slate-500 dark:text-slate-400 leading-relaxed">
                  {tr(activeRole.descriptionEn, activeRole.descriptionFr)}
                </p>
              </div>
            </div>
          )}
        </section>

        {/* Right Column: KPIs + Promo Carousel + Revenue Generated */}
        <div className="xl:col-span-8 flex flex-col">
          {/* Top 2 KPI Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 border-b border-[var(--aurora-border)]">
            <div className="p-6 border-b md:border-b-0 md:border-r border-[var(--aurora-border)] flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.monthlyEarnings}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.totalProfitGained}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    showToast(
                      tr(
                        'Simulation only: no report file was generated.',
                        'Action simulée : aucun fichier d’export n’a été généré sur cette vue.',
                        'Simulación: no se generó ningún archivo de exportación.',
                        'Simulation: Es wurde keine Exportdatei erstellt.'
                      ),
                      'warning'
                    )
                  }
                  aria-label="Monthly earnings options"
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-end justify-between gap-4">
                <div>
                  <div className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
                    $25,049
                  </div>
                  <div className="flex items-center gap-2 mt-2 text-xs">
                    <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 font-semibold tabular-nums">
                      +4.33%
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">{t.vsLastMonth}</span>
                  </div>
                </div>
                <MiniSparkline data={[14, 21, 17, 19, 13, 25]} color="#2563EB" />
              </div>
            </div>

            <div className="p-6 flex flex-col justify-between gap-4">
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.visitorValue}</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{t.avgIncomeVisit}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    showToast(
                      tr(
                        'Simulation only: visitor metrics are static demo data.',
                        'Action simulée : ces indicateurs visiteurs ne sont pas connectés au serveur.',
                        'Simulación: estas métricas no están conectadas al servidor.',
                        'Simulation: Besuchermetriken sind nicht mit dem Server verbunden.'
                      ),
                      'warning'
                    )
                  }
                  aria-label="Visitor value options"
                  className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <MoreHorizontal className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-end justify-between gap-4">
                <div>
                  <div className="text-3xl font-bold text-slate-900 dark:text-white tabular-nums tracking-tight">
                    $63.02
                  </div>
                  <div className="flex items-center gap-2 mt-2 text-xs">
                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 font-semibold tabular-nums">
                      -1.03%
                    </span>
                    <span className="text-slate-500 dark:text-slate-400">{t.vsLastMonth}</span>
                  </div>
                </div>
                <MiniBarChart data={[72, 46, 32, 85, 52, 40, 34, 48, 66, 36, 95, 58]} />
              </div>
            </div>
          </div>

          {/* Promotional Carousel Card */}
          <div className="p-6 border-b border-[var(--aurora-border)]">
            <div
              className="rounded-2xl p-6 sm:p-8 relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
              style={{
                background: 'linear-gradient(135deg, var(--aurora-hero-from) 0%, var(--aurora-hero-to) 100%)',
              }}
            >
              <div className="space-y-4 max-w-md relative z-10">
                <div className="flex items-center gap-1.5">
                  {PROMO_SLIDES.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSlideIdx(idx)}
                      aria-label={`Slide ${idx + 1}`}
                      className={`h-1 rounded-full transition-all ${
                        idx === slideIdx ? 'w-6 bg-emerald-700 dark:bg-emerald-400' : 'w-3 bg-emerald-700/25'
                      }`}
                    />
                  ))}
                </div>
                <h2 className="text-2xl font-bold text-emerald-950 dark:text-emerald-100 leading-snug">
                  {activeSlideCopy.title}
                </h2>
                <p className="text-sm text-emerald-800/85 dark:text-emerald-200/80 leading-relaxed">
                  {activeSlideCopy.body}
                </p>
                <button
                  type="button"
                  onClick={() => navigate(activeSlide.target)}
                  className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] hover:bg-[var(--aurora-primary-hover)] text-white text-xs font-semibold transition-colors"
                >
                  {activeSlideCopy.cta}
                </button>
              </div>

              <div className="flex flex-col items-end justify-between self-stretch gap-4 ml-auto">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSlideIdx((i) => (i - 1 + PROMO_SLIDES.length) % PROMO_SLIDES.length)}
                    aria-label="Previous slide"
                    className="w-7 h-7 rounded-full bg-white/70 dark:bg-slate-800/70 text-emerald-800 dark:text-emerald-200 flex items-center justify-center hover:bg-white transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlideIdx((i) => (i + 1) % PROMO_SLIDES.length)}
                    aria-label="Next slide"
                    className="w-7 h-7 rounded-full bg-white/70 dark:bg-slate-800/70 text-emerald-800 dark:text-emerald-200 flex items-center justify-center hover:bg-white transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <div className="w-28 h-28 rounded-2xl bg-white/40 dark:bg-slate-900/30 flex items-center justify-center text-blue-500/80">
                  <SlideIcon className="w-14 h-14 stroke-[1.5]" />
                </div>
              </div>
            </div>
          </div>

          {/* Revenue Generated Dual Line Chart */}
          <div className="p-6 flex-1 flex flex-col justify-between gap-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.revenueGenerated}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t.revenueDesc}
                </p>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-slate-300" /> {t.lastYear}
                </span>
                <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-[var(--aurora-primary)]" /> {t.thisYear}
                </span>
              </div>
            </div>

            <div>
              <select
                aria-label="Revenue timeframe"
                value={revenueRange}
                onChange={(e) => setRevenueRange(e.target.value as typeof revenueRange)}
                className="rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none"
              >
                <option value="Last month">{t.rangeLastMonth}</option>
                <option value="Last quarter">{t.rangeLastQuarter}</option>
                <option value="Last year">{t.rangeLastYear}</option>
              </select>
            </div>

            <DualLineComparisonChart
              labels={chartData.labels}
              current={chartData.current}
              previous={chartData.previous}
              currentLabel={t.thisYear}
              previousLabel={t.lastYear}
            />
          </div>
        </div>
      </div>

      {/* Top Products Table Section */}
      <section className="p-6 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.topProducts}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.topProductsDesc}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => {
                  setProductSearch(e.target.value);
                  setPage(1);
                }}
                placeholder={t.searchProducts}
                aria-label="Search top products"
                className="pl-8 pr-3 py-1.5 w-52 rounded-lg bg-[var(--aurora-surface-subtle)] border border-[var(--aurora-border)] text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400 outline-none focus:border-[var(--aurora-primary)]"
              />
            </div>
            <Can I="read" a="products">
              <button
                type="button"
                onClick={() => navigate('/apps/ecommerce/admin/product-list')}
                aria-label="Open full product list"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </Can>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500 dark:text-slate-400">
                <th className="py-3 px-3 w-10">
                  <input
                    type="checkbox"
                    aria-label="Select all visible products"
                    checked={paginated.items.length > 0 && selectedIds.length === paginated.items.length}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300"
                  />
                </th>
                <th className="py-3 px-3">{t.colProduct}</th>
                <th className="py-3 px-3">{t.colVendors}</th>
                <th className="py-3 px-3">{t.colMargin}</th>
                <th className="py-3 px-3">{t.colSold}</th>
                <th className="py-3 px-3 text-right">{t.colStock}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-sm">
              {paginated.items.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs text-slate-500">
                    {t.noMatchingProducts} &ldquo;{productSearch}&rdquo;.
                  </td>
                </tr>
              ) : (
                paginated.items.map((prod) => (
                  <tr key={prod.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${prod.name}`}
                        checked={selectedIds.includes(prod.id)}
                        onChange={() => toggleSelect(prod.id)}
                        className="rounded border-slate-300"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <button
                        type="button"
                        onClick={() => navigate(`/apps/ecommerce/customer/product-details/${prod.id}`)}
                        className="flex items-center gap-3 text-left group"
                      >
                        <img
                          src={prod.image}
                          alt={prod.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover bg-slate-50 border border-slate-100 dark:border-slate-700 shrink-0"
                        />
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-200 group-hover:text-[var(--aurora-primary)]">
                          {prod.name}
                        </span>
                      </button>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center -space-x-2">
                        {prod.vendors.slice(0, 4).map((v) => (
                          <span
                            key={v.name}
                            title={v.name}
                            className={`w-6 h-6 rounded-full ${v.color} text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-slate-900`}
                          >
                            {v.initials}
                          </span>
                        ))}
                        {prod.vendors.length > 4 && (
                          <span className="w-6 h-6 rounded-full bg-blue-500 text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-white dark:ring-slate-900">
                            +{prod.vendors.length - 4}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                      ${prod.margin.toFixed(2)}
                    </td>
                    <td className="py-3 px-3 text-xs font-medium text-slate-700 dark:text-slate-300 tabular-nums">
                      {prod.sold.toLocaleString()}
                    </td>
                    <td className="py-3 px-3 text-right">
                      <div className="inline-flex items-center gap-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                            prod.stockStatus === 'In Stock'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                              : prod.stockStatus === 'Low Stock'
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                          }`}
                        >
                          {prod.stockStatus === 'In Stock' ? t.inStock : prod.stockStatus === 'Low Stock' ? t.lowStock : t.outOfStock}
                        </span>
                        <Can I="update" a="products">
                          <button
                            type="button"
                            onClick={() => navigate('/apps/ecommerce/admin/product-listing')}
                            aria-label={`Manage ${prod.name}`}
                            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                        </Can>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span>
              {t.showing} <strong className="text-slate-800 dark:text-slate-200">{paginated.startIdx}-{paginated.endIdx}</strong> {t.outOf}{' '}
              <strong className="text-slate-800 dark:text-slate-200">{paginated.total}</strong> {t.items}
            </span>
            <button
              type="button"
              onClick={() => {
                setShowAllProducts((s) => !s);
                setPage(1);
              }}
              className="font-semibold text-[var(--aurora-primary)] hover:underline"
            >
              {showAllProducts ? t.showLess : t.showAll}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded-md border border-[var(--aurora-border)] disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {t.previous}
            </button>
            <button
              type="button"
              disabled={page >= paginated.totalPages}
              onClick={() => setPage((p) => Math.min(paginated.totalPages, p + 1))}
              className="px-2.5 py-1 rounded-md border border-[var(--aurora-border)] disabled:opacity-40 text-[var(--aurora-primary)] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {t.next}
            </button>
          </div>
        </div>
      </section>

      {/* Storage Usage Segmented Bar */}
      <section className="p-6 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)] space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.storageUsage}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.storageDesc}</p>
          </div>
          <button
            type="button"
            onClick={() =>
              showToast(
                tr(
                  'Simulation only: warehouse allocation is not synchronized with the server.',
                  'Action simulée : la répartition des entrepôts n’est pas synchronisée avec le serveur.',
                  'Simulación: la asignación de almacén no se sincroniza con el servidor.',
                  'Simulation: Lagerzuweisung wird nicht mit dem Server synchronisiert.'
                ),
                'warning'
              )
            }
            aria-label="Storage usage options"
            className="text-slate-400 hover:text-slate-700"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
        </div>

        <div className="w-full h-2.5 rounded-full overflow-hidden flex gap-0.5 bg-slate-100 dark:bg-slate-800">
          <div className="h-full bg-sky-300" style={{ width: '34%' }} title={`${translateToken('Bed', settings.language)}: 34%`} />
          <div className="h-full bg-slate-300 dark:bg-slate-600" style={{ width: '26%' }} title={`${translateToken('Table', settings.language)}: 26%`} />
          <div className="h-full bg-slate-200 dark:bg-slate-700" style={{ width: '27%' }} title={`${translateToken('Couch', settings.language)}: 27%`} />
          <div className="h-full bg-[var(--aurora-primary)]" style={{ width: '13%' }} title={`${translateToken('Unoccupied', settings.language)}: 13%`} />
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-600 dark:text-slate-300">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-sky-300" /> {translateToken('Bed', settings.language)} (34%)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-300 dark:bg-slate-600" /> {translateToken('Table', settings.language)} (26%)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-slate-200 dark:bg-slate-700" /> {translateToken('Couch', settings.language)} (27%)
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[var(--aurora-primary)]" /> {translateToken('Unoccupied', settings.language)} (13%)
          </span>
        </div>
      </section>

      {/* Market Share + Recent Activities Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[var(--aurora-border)]">
        <section className="lg:col-span-5 p-6 border-b lg:border-b-0 lg:border-r border-[var(--aurora-border)] space-y-6 bg-[var(--aurora-surface)]">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.marketShare}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.marketShareDesc}</p>
            </div>
            <MoreHorizontal className="w-4 h-4 text-slate-400" />
          </div>

          <MarketShareDonut
            totalLabel="$6,322.32"
            subtitle={t.totalTransactions}
            segments={[
              { label: 'Alligator', pct: 29.7, color: '#60A5FA' },
              { label: 'CheckMark', pct: 31.9, color: '#CBD5E1' },
              { label: 'Stripes', pct: 23.0, color: '#3B82F6' },
              { label: 'Head & Mead', pct: 15.4, color: '#94A3B8' },
            ]}
          />

          <div className="divide-y divide-[var(--aurora-border)]">
            {[
              { brand: 'Alligator', pct: '29.7%', delta: '6.01%', up: true, bar: 'bg-sky-400' },
              { brand: 'CheckMark', pct: '31.9%', delta: '4.12%', up: true, bar: 'bg-emerald-500' },
              { brand: 'Stripes', pct: '23%', delta: '-3.91%', up: false, bar: 'bg-blue-500' },
              { brand: 'Head & Mead', pct: '14.4%', delta: '0.01%', up: true, bar: 'bg-rose-500' },
            ].map((row) => (
              <div key={row.brand} className="flex items-center justify-between py-2.5 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className={`w-1 h-4 rounded-full ${row.bar}`} />
                  <span className="font-medium text-slate-800 dark:text-slate-200">{row.brand}</span>
                </div>
                <div className="flex items-center gap-3 tabular-nums">
                  <span className="font-semibold text-slate-800 dark:text-slate-200">{row.pct}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full font-semibold text-[11px] ${
                      row.up
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                        : 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                    }`}
                  >
                    {row.delta}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 p-6 space-y-5 bg-[var(--aurora-surface)]">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.recentActivities}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.recentActivitiesDesc}</p>
            </div>
            <select
              aria-label="Recent activities filter"
              value={activityFilter}
              onChange={(e) => setActivityFilter(e.target.value)}
              className="rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none"
            >
              <option value="Last month">{t.rangeLastMonth}</option>
              <option value="This week">{t.thisWeek}</option>
              <option value="Today">{t.today}</option>
            </select>
          </div>

          <div className="space-y-4">
            {t.activities.map((act, idx) => (
              <div key={idx} className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-7 h-7 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 mt-0.5 text-xs font-bold">
                    $
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">{act.title}</div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">{act.desc}</p>
                  </div>
                </div>
                <span className="text-[11px] text-slate-400 whitespace-nowrap shrink-0">{act.time}</span>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Most Clients World Map + Country Bar Chart */}
      <section className="p-6 bg-[var(--aurora-surface)] space-y-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{t.mostClients}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.mostClientsDesc}
            </p>
          </div>
          <select
            aria-label="Client location timeframe"
            value={clientFilter}
            onChange={(e) => setClientFilter(e.target.value)}
            className="rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none"
          >
            <option value="Last month">{t.rangeLastMonth}</option>
            <option value="Last quarter">{t.rangeLastQuarter}</option>
            <option value="All time">{t.allTime}</option>
          </select>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-end">
          <div className="lg:col-span-6">
            <WorldClientsMap
              highlightedCountries={CLIENT_COUNTRIES}
              clientsSuffix={t.clientsSuffix}
              formatCountry={(name) => translateToken(name, settings.language)}
              isDark={settings.themeMode === 'dark'}
              selectedCountryName={selectedCountryName}
              onSelectCountry={setSelectedCountryName}
              labels={{
                street: tr('GPS Map', 'Carte GPS', 'Mapa GPS', 'GPS-Karte'),
                satellite: tr('Satellite', 'Satellite', 'Satélite', 'Satellit'),
                reset: tr('Global', 'Global', 'Global', 'Global'),
                locate: tr('My GPS', 'Ma position', 'Mi GPS', 'Mein GPS'),
                gpsUnavailable: tr('GPS unavailable', 'GPS indisponible', 'GPS no disponible', 'GPS nicht verfügbar'),
              }}
            />
          </div>
          <div className="lg:col-span-6">
            <div className="flex items-end justify-between gap-3 h-48 pt-6 border-b border-[var(--aurora-border)]">
              {CLIENT_COUNTRIES.map((c) => {
                const heightPct = Math.round((c.value / 46) * 100);
                const isSelected = selectedCountryName === c.name;
                return (
                  <button
                    key={c.name}
                    type="button"
                    onClick={() => setSelectedCountryName(c.name)}
                    title={`${translateToken(c.name, settings.language)} (${c.lat.toFixed(2)}, ${c.lng.toFixed(2)})`}
                    className="flex-1 flex flex-col items-center justify-end h-full group focus:outline-none"
                  >
                    <span className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 mb-1 tabular-nums">
                      {c.clients}
                    </span>
                    <div
                      className={`w-full max-w-[24px] rounded-t-md transition-all ${
                        isSelected
                          ? 'bg-emerald-500 dark:bg-emerald-400'
                          : 'bg-blue-400/80 dark:bg-blue-500/80 group-hover:bg-blue-600'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </button>
                );
              })}
            </div>
            <div className="flex justify-between gap-3 pt-2">
              {CLIENT_COUNTRIES.map((c) => (
                <div key={c.name} className="flex-1 text-center text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {translateToken(c.name, settings.language)}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
