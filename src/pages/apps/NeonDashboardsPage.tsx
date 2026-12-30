import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  Database,
  FolderKanban,
  Landmark,
  LayoutTemplate,
  Package,
  RefreshCw,
  ShoppingCart,
  TrendingUp,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import {
  fetchErpDashboard,
  type AnalyticsDashboardData,
  type CountBucket,
  type CrmDashboardData,
  type CurrencyBalanceBucket,
  type CurrencyTotalBucket,
  type DashboardPayload,
  type DashboardType,
  type DateDurationPoint,
  type DocumentCurrencyBucket,
  type DurationBucket,
  type EmployeeDashboardData,
  type HiringDashboardData,
  type HrDashboardData,
  type ProjectDashboardData,
  type TimeDashboardData,
  type TimeDurationUnit,
  type UnitStockBucket,
} from '../../utils/erpApi';

function formatNumber(val: number): string {
  return new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(
    Number.isFinite(val) ? val : 0
  );
}

function formatMoney(val: number, currency: string): string {
  const code = (currency || 'NON_SPECIFIE').toUpperCase();
  const formatted = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(val) ? val : 0);
  if (code === 'NON_SPECIFIE' || code === 'N/A' || code === 'INCONNUE') {
    return `${formatted} (devise non précisée)`;
  }
  return `${formatted} ${code}`;
}

function formatUnitLabel(unit: TimeDurationUnit | null | undefined, column?: string | null): string {
  if (unit === 'minutes') return 'min';
  if (unit === 'hours') return 'h';
  if (unit === 'seconds') return 's';
  return column ? `(${column})` : 'unité brute';
}

function formatDuration(val: number, unit: TimeDurationUnit | null | undefined, column?: string | null): string {
  return `${formatNumber(val)} ${formatUnitLabel(unit, column)}`;
}

function useDashboardData<T extends DashboardPayload>(type: DashboardType) {
  const [data, setData] = React.useState<T | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchErpDashboard<T>(type);
      if (!res.ok) {
        setData(null);
        setError(res.error || 'Impossible de charger les indicateurs depuis le serveur.');
        return;
      }
      setData(res.data);
    } catch {
      setData(null);
      setError('Erreur réseau lors du chargement du tableau de bord.');
    } finally {
      setLoading(false);
    }
  }, [type]);

  React.useEffect(() => {
    void load();
  }, [load]);

  return { data, loading, error, reload: load };
}

function DashboardHeader({
  title,
  subtitle,
  icon: Icon,
  loading,
  onRefresh,
  actions,
}: {
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  loading: boolean;
  onRefresh: () => void;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-[var(--aurora-surface)] border border-[var(--aurora-border)] flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5 text-[var(--aurora-primary)]" />
        </div>
        <div className="space-y-0.5">
          <h1 className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
            {title}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[var(--aurora-surface-subtle)] disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>
    </div>
  );
}

function DashboardActionButton({
  label,
  path,
  primary = false,
}: {
  label: string;
  path: string;
  primary?: boolean;
}) {
  const { navigate } = useAurora();
  return (
    <button
      type="button"
      onClick={() => navigate(path)}
      className={
        primary
          ? 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold hover:opacity-90'
          : 'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-[var(--aurora-surface-subtle)]'
      }
    >
      <span>{label}</span>
      <ArrowRight className="w-3.5 h-3.5" />
    </button>
  );
}

function LoadingDashboardState() {
  return (
    <div className="py-16 flex flex-col items-center justify-center gap-3 text-xs text-slate-500 rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
      <div className="w-7 h-7 rounded-full border-2 border-[var(--aurora-border)] border-t-[var(--aurora-primary)] animate-spin" />
      <span>Calcul des agrégats côté serveur...</span>
    </div>
  );
}

function ErrorDashboardState({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="p-4 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-900/20 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-3 text-xs"
    >
      <div className="flex items-center gap-2 font-medium">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>{message}</span>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-rose-300 dark:border-rose-700 font-semibold hover:bg-rose-100 dark:hover:bg-rose-900/40"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        Réessayer
      </button>
    </div>
  );
}

function EmptyDashboardState({
  description,
  actions,
}: {
  description: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="py-14 px-6 rounded-2xl border border-dashed border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-center space-y-3">
      <Database className="w-8 h-8 text-slate-400 mx-auto" />
      <div className="space-y-1">
        <div className="text-sm font-bold text-slate-900 dark:text-white">Aucune donnée</div>
        <p className="text-xs text-slate-500 max-w-md mx-auto">{description}</p>
      </div>
      {actions && <div className="flex flex-wrap items-center justify-center gap-2 pt-1">{actions}</div>}
    </div>
  );
}

function KpiCard({
  label,
  value,
  hint,
  accentClass = 'text-slate-900 dark:text-white',
}: {
  label: string;
  value: string;
  hint?: string;
  accentClass?: string;
}) {
  return (
    <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] space-y-1">
      <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </div>
      <div className={`text-2xl font-bold tabular-nums ${accentClass}`}>{value}</div>
      {hint && <div className="text-[11px] text-slate-500 dark:text-slate-400">{hint}</div>}
    </div>
  );
}

function BarTrack({ pct, fillClass = 'fill-[var(--aurora-primary)]' }: { pct: number; fillClass?: string }) {
  const safePct = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  return (
    <svg className="w-full h-2 rounded-full overflow-hidden" viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true">
      <rect x="0" y="0" width="100" height="4" className="fill-slate-100 dark:fill-slate-800" />
      {safePct > 0 && <rect x="0" y="0" width={safePct} height="4" className={fillClass} />}
    </svg>
  );
}

function SectionCard({
  title,
  subtitle,
  children,
  action,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] overflow-hidden">
      <div className="px-4 py-3 border-b border-[var(--aurora-border)] flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h2>
          {subtitle && <p className="text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

function InlineEmpty({ label = 'Aucune donnée' }: { label?: string }) {
  return <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">{label}</div>;
}

function HorizontalBarList({
  items,
  fillClass,
}: {
  items: CountBucket[];
  fillClass?: string;
}) {
  if (items.length === 0) return <InlineEmpty />;
  const max = Math.max(...items.map((item) => item.count), 1);
  return (
    <div className="space-y-3">
      {items.map((item) => {
        const pct = (item.count / max) * 100;
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                {item.label}
              </span>
              <span className="font-bold tabular-nums text-slate-900 dark:text-white shrink-0">
                {formatNumber(item.count)}
              </span>
            </div>
            <BarTrack pct={pct} fillClass={fillClass} />
          </div>
        );
      })}
    </div>
  );
}

function DurationBarList({
  items,
  fillClass = 'fill-sky-600 dark:fill-sky-400',
}: {
  items: DurationBucket[];
  fillClass?: string;
}) {
  if (items.length === 0) return <InlineEmpty />;
  const max = Math.max(...items.map((item) => item.totalValue), 1);
  return (
    <div className="space-y-3">
      {items.map((item) => {
        const pct = (item.totalValue / max) * 100;
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-200 truncate">
                {item.label}
              </span>
              <span className="font-semibold tabular-nums text-slate-900 dark:text-white shrink-0">
                {formatDuration(item.totalValue, item.unit)} ({item.entryCount})
              </span>
            </div>
            <BarTrack pct={pct} fillClass={fillClass} />
          </div>
        );
      })}
    </div>
  );
}

function DailyDurationTable({ points }: { points: DateDurationPoint[] }) {
  if (points.length === 0) return <InlineEmpty />;
  const max = Math.max(...points.map((p) => p.totalValue), 1);
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-[11px] text-slate-500 border-b border-[var(--aurora-border)]">
            <th className="py-2 pr-3 font-semibold">Date</th>
            <th className="py-2 pr-3 font-semibold">Saisies</th>
            <th className="py-2 pr-3 font-semibold">Total</th>
            <th className="py-2 font-semibold w-1/2">Répartition</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--aurora-border)]">
          {points.map((p) => (
            <tr key={p.date}>
              <td className="py-2 pr-3 font-mono text-slate-700 dark:text-slate-200">{p.date}</td>
              <td className="py-2 pr-3 tabular-nums text-slate-700 dark:text-slate-300">{p.entryCount}</td>
              <td className="py-2 pr-3 tabular-nums font-semibold text-slate-900 dark:text-white">
                {formatDuration(p.totalValue, p.unit)}
              </td>
              <td className="py-2">
                <BarTrack pct={(p.totalValue / max) * 100} fillClass="fill-sky-600 dark:fill-sky-400" />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function CurrencyTotalsTable({
  items,
  countLabel = 'Lignes',
}: {
  items: CurrencyTotalBucket[];
  countLabel?: string;
}) {
  if (items.length === 0) return <InlineEmpty />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-[11px] text-slate-500 border-b border-[var(--aurora-border)]">
            <th className="py-2 pr-3 font-semibold">Devise</th>
            <th className="py-2 pr-3 font-semibold text-right">{countLabel}</th>
            <th className="py-2 font-semibold text-right">Total</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--aurora-border)]">
          {items.map((row) => (
            <tr key={row.currency}>
              <td className="py-2 pr-3 font-bold text-slate-900 dark:text-white">{row.currency}</td>
              <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                {formatNumber(row.count)}
              </td>
              <td className="py-2 text-right tabular-nums font-semibold text-slate-900 dark:text-white">
                {formatMoney(row.totalAmount, row.currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DocumentCurrencyTable({ items }: { items: DocumentCurrencyBucket[] }) {
  if (items.length === 0) return <InlineEmpty />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-[11px] text-slate-500 border-b border-[var(--aurora-border)]">
            <th className="py-2 pr-3 font-semibold">Devise</th>
            <th className="py-2 pr-3 font-semibold text-right">Docs</th>
            <th className="py-2 pr-3 font-semibold text-right">HT</th>
            <th className="py-2 pr-3 font-semibold text-right">Taxe</th>
            <th className="py-2 font-semibold text-right">TTC</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--aurora-border)]">
          {items.map((row) => (
            <tr key={row.currency}>
              <td className="py-2 pr-3 font-bold text-slate-900 dark:text-white">{row.currency}</td>
              <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                {formatNumber(row.documentCount)}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums text-slate-700 dark:text-slate-200">
                {formatMoney(row.totalHt, row.currency)}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums text-slate-700 dark:text-slate-200">
                {formatMoney(row.taxAmount, row.currency)}
              </td>
              <td className="py-2 text-right tabular-nums font-bold text-slate-900 dark:text-white">
                {formatMoney(row.totalTtc, row.currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function BalanceCurrencyTable({ items }: { items: CurrencyBalanceBucket[] }) {
  if (items.length === 0) return <InlineEmpty />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-[11px] text-slate-500 border-b border-[var(--aurora-border)]">
            <th className="py-2 pr-3 font-semibold">Devise</th>
            <th className="py-2 pr-3 font-semibold text-right">Écritures</th>
            <th className="py-2 pr-3 font-semibold text-right">Débit</th>
            <th className="py-2 pr-3 font-semibold text-right">Crédit</th>
            <th className="py-2 font-semibold text-right">Équilibre</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--aurora-border)]">
          {items.map((row) => (
            <tr key={row.currency}>
              <td className="py-2 pr-3 font-bold text-slate-900 dark:text-white">{row.currency}</td>
              <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                {formatNumber(row.count)}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums text-slate-700 dark:text-slate-200">
                {formatMoney(row.totalDebit, row.currency)}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums text-slate-700 dark:text-slate-200">
                {formatMoney(row.totalCredit, row.currency)}
              </td>
              <td className="py-2 text-right font-semibold">
                <span
                  className={
                    row.balanced
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-700 dark:text-rose-400'
                  }
                >
                  {row.balanced ? 'Équilibré' : 'Déséquilibré'}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function UnitStockTable({ items }: { items: UnitStockBucket[] }) {
  if (items.length === 0) return <InlineEmpty />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead>
          <tr className="text-left text-[11px] text-slate-500 border-b border-[var(--aurora-border)]">
            <th className="py-2 pr-3 font-semibold">Unité</th>
            <th className="py-2 pr-3 font-semibold text-right">Articles</th>
            <th className="py-2 pr-3 font-semibold text-right">Entrées</th>
            <th className="py-2 pr-3 font-semibold text-right">Sorties</th>
            <th className="py-2 font-semibold text-right">Stock final</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--aurora-border)]">
          {items.map((row) => (
            <tr key={row.unite}>
              <td className="py-2 pr-3 font-bold text-slate-900 dark:text-white">{row.unite}</td>
              <td className="py-2 pr-3 text-right tabular-nums text-slate-600 dark:text-slate-300">
                {formatNumber(row.articlesCount)}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                {formatNumber(row.entrees)} {row.unite}
              </td>
              <td className="py-2 pr-3 text-right tabular-nums text-rose-700 dark:text-rose-400">
                {formatNumber(row.sorties)} {row.unite}
              </td>
              <td className="py-2 text-right tabular-nums font-bold text-slate-900 dark:text-white">
                {formatNumber(row.stockFinal)} {row.unite}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ============================================================================
// 1. Tableau de bord Projet
// ============================================================================

export function NeonProjectDashboardPage() {
  const { data, loading, error, reload } = useDashboardData<ProjectDashboardData>('project');

  return (
    <div className="space-y-6">
      <DashboardHeader
        title="Tableau de bord Projet"
        subtitle="Agrégats calculés côté serveur depuis erp.projets, erp.taches et erp.temps."
        icon={FolderKanban}
        loading={loading}
        onRefresh={() => void reload()}
        actions={
          <>
            <DashboardActionButton label="Projets" path="/apps/project" />
            <DashboardActionButton label="Kanban" path="/apps/kanban" />
          </>
        }
      />

      {loading && <LoadingDashboardState />}
      {!loading && error && <ErrorDashboardState message={error} onRetry={() => void reload()} />}
      {!loading && !error && data && !data.hasData && (
        <EmptyDashboardState
          description="Aucun projet, aucune tâche et aucune saisie de temps n'ont encore été enregistrés pour votre entreprise."
          actions={
            <>
              <DashboardActionButton label="Ouvrir les projets" path="/apps/project" primary />
              <DashboardActionButton label="Ouvrir le kanban" path="/apps/kanban" />
            </>
          }
        />
      )}
      {!loading && !error && data && data.hasData && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard label="Projets" value={formatNumber(data.totals.projets)} />
            <KpiCard label="Tâches" value={formatNumber(data.totals.taches)} />
            <KpiCard label="Saisies de temps" value={formatNumber(data.totals.tempsEntries)} />
            <KpiCard
              label="Temps total enregistré"
              value={
                data.timeSummary
                  ? formatDuration(data.timeSummary.totalValue, data.timeSummary.unit, data.timeSummary.column)
                  : '—'
              }
              hint={
                data.timeSummary
                  ? `${formatNumber(data.timeSummary.entryCount)} entrée(s) avec durée`
                  : 'Aucune colonne de durée disponible'
              }
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard title="Projets par statut" subtitle={data.tables.projets || undefined}>
              <HorizontalBarList items={data.projetsByStatus} />
            </SectionCard>
            <SectionCard title="Tâches par statut" subtitle={data.tables.taches || undefined}>
              <HorizontalBarList items={data.tachesByStatus} fillClass="fill-emerald-600 dark:fill-emerald-400" />
            </SectionCard>
            <SectionCard title="Tâches par priorité" subtitle={data.tables.taches || undefined}>
              <HorizontalBarList items={data.tachesByPriority} fillClass="fill-amber-600 dark:fill-amber-400" />
            </SectionCard>
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================================
// 2. Tableau de bord CRM
// ============================================================================

export function NeonCrmDashboardPage() {
  const { data, loading, error, reload } = useDashboardData<CrmDashboardData>('crm');

  return (
    <div className="space-y-6">
      <DashboardHeader
        title="Tableau de bord CRM"
        subtitle="Agrégats calculés côté serveur depuis erp.clients et erp.opportunites, sans mélange de devises."
        icon={TrendingUp}
        loading={loading}
        onRefresh={() => void reload()}
        actions={
          <>
            <DashboardActionButton label="Clients" path="/ventes/clients" />
            <DashboardActionButton label="Opportunités" path="/ventes/opportunites" />
          </>
        }
      />

      {loading && <LoadingDashboardState />}
      {!loading && error && <ErrorDashboardState message={error} onRetry={() => void reload()} />}
      {!loading && !error && data && !data.hasData && (
        <EmptyDashboardState
          description="Aucun client ni aucune opportunité CRM n'ont encore été enregistrés pour votre entreprise."
          actions={
            <>
              <DashboardActionButton label="Ajouter un client" path="/ventes/clients" primary />
              <DashboardActionButton label="Voir les opportunités" path="/ventes/opportunites" />
            </>
          }
        />
      )}
      {!loading && !error && data && data.hasData && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <KpiCard label="Clients" value={formatNumber(data.totals.clients)} />
            <KpiCard label="Opportunités" value={formatNumber(data.totals.opportunites)} />
            <KpiCard
              label="Devises actives"
              value={formatNumber(data.pipelineByCurrency.length)}
              hint="Chaque devise est affichée séparément"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="Clients par statut" subtitle={data.tables.clients || undefined}>
              <HorizontalBarList items={data.clientsByStatus} />
            </SectionCard>
            <SectionCard title="Opportunités par étape" subtitle={data.tables.opportunites || undefined}>
              <HorizontalBarList items={data.opportunitesByStage} fillClass="fill-indigo-600 dark:fill-indigo-400" />
            </SectionCard>
          </div>

          <SectionCard
            title="Pipeline commercial par devise"
            subtitle="Montants strictement regroupés par devise depuis erp.opportunites."
          >
            <CurrencyTotalsTable items={data.pipelineByCurrency} countLabel="Opportunités" />
          </SectionCard>
        </>
      )}
    </div>
  );
}

// ============================================================================
// 3. Tableau de bord Analytique (cross-module, filtré par permissions)
// ============================================================================

export function NeonAnalyticsDashboardPage() {
  const { data, loading, error, reload } = useDashboardData<AnalyticsDashboardData>('analytics');

  const allowedSectionCount = data
    ? Object.values(data.sections).filter((sec) => sec.allowed).length
    : 0;

  return (
    <div className="space-y-6">
      <DashboardHeader
        title="Tableau de bord Analytique"
        subtitle="Synthèse inter-modules calculée côté serveur. Seules les sections autorisées par votre rôle sont affichées."
        icon={LayoutTemplate}
        loading={loading}
        onRefresh={() => void reload()}
      />

      {loading && <LoadingDashboardState />}
      {!loading && error && <ErrorDashboardState message={error} onRetry={() => void reload()} />}
      {!loading && !error && data && !data.hasData && (
        <EmptyDashboardState
          description={
            allowedSectionCount === 0
              ? 'Votre rôle ne dispose actuellement d’aucun accès en lecture aux modules opérationnels.'
              : 'Aucune donnée enregistrée dans les modules accessibles à votre compte.'
          }
          actions={<DashboardActionButton label="Aller au stock" path="/stock/articles" primary />}
        />
      )}
      {!loading && !error && data && data.hasData && (
        <div className="space-y-6">
          {data.sections.stock.allowed && (
            <SectionCard
              title="Stock & mouvements"
              subtitle="Quantités regroupées par unité depuis stock.inventaire et stock.mouvements (aucune valeur financière)."
              action={<DashboardActionButton label="Stock" path="/dashboard/stock" />}
            >
              {!data.sections.stock.available ? (
                <InlineEmpty label="Tables de stock indisponibles sur cet environnement." />
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                    <KpiCard label="Articles" value={formatNumber(data.sections.stock.totalArticles)} />
                    <KpiCard
                      label="En alerte"
                      value={formatNumber(data.sections.stock.alertCount)}
                      accentClass="text-amber-700 dark:text-amber-400"
                    />
                    <KpiCard
                      label="Ruptures"
                      value={formatNumber(data.sections.stock.ruptureCount)}
                      accentClass="text-rose-700 dark:text-rose-400"
                    />
                    <KpiCard label="Entrées" value={formatNumber(data.sections.stock.entreesCount)} />
                    <KpiCard label="Sorties" value={formatNumber(data.sections.stock.sortiesCount)} />
                  </div>
                  <UnitStockTable items={data.sections.stock.byUnit} />
                </div>
              )}
            </SectionCard>
          )}

          {data.sections.sales.allowed && (
            <SectionCard
              title="Ventes"
              subtitle="Totaux calculés côté serveur depuis erp.lignes, par devise."
              action={<DashboardActionButton label="Factures" path="/ventes/factures" />}
            >
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <KpiCard label="Commandes" value={formatNumber(data.sections.sales.commandesCount)} />
                  <KpiCard label="Factures" value={formatNumber(data.sections.sales.facturesCount)} />
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div>
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                      <ShoppingCart className="w-3.5 h-3.5" /> Commandes par devise
                    </div>
                    <DocumentCurrencyTable items={data.sections.sales.commandesByCurrency} />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-2 flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5" /> Factures par devise
                    </div>
                    <DocumentCurrencyTable items={data.sections.sales.facturesByCurrency} />
                  </div>
                </div>
              </div>
            </SectionCard>
          )}

          {data.sections.purchases.allowed && (
            <SectionCard
              title="Achats"
              subtitle="Fournisseurs et bons de commande agrégés par devise."
              action={<DashboardActionButton label="Bons de commande" path="/achats/bons-de-commande" />}
            >
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <KpiCard label="Fournisseurs" value={formatNumber(data.sections.purchases.fournisseursCount)} />
                  <KpiCard label="Bons de commande" value={formatNumber(data.sections.purchases.bonsCommandeCount)} />
                </div>
                <DocumentCurrencyTable items={data.sections.purchases.bonsCommandeByCurrency} />
              </div>
            </SectionCard>
          )}

          {data.sections.crm.allowed && (
            <SectionCard
              title="CRM"
              subtitle="Clients et pipeline d’opportunités par devise."
              action={<DashboardActionButton label="Détails CRM" path="/dashboard/crm" />}
            >
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <KpiCard label="Clients" value={formatNumber(data.sections.crm.clientsCount)} />
                  <KpiCard label="Opportunités" value={formatNumber(data.sections.crm.opportunitesCount)} />
                </div>
                <CurrencyTotalsTable items={data.sections.crm.pipelineByCurrency} countLabel="Opportunités" />
              </div>
            </SectionCard>
          )}

          {data.sections.production.allowed && (
            <SectionCard
              title="Production & Projets"
              subtitle="Ordres de fabrication, projets, tâches et temps."
              action={<DashboardActionButton label="Tableau de bord Projet" path="/dashboard/project" />}
            >
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <KpiCard label="Ordres de fabrication" value={formatNumber(data.sections.production.ordresCount)} />
                  <KpiCard label="Projets" value={formatNumber(data.sections.production.projetsCount)} />
                  <KpiCard label="Tâches" value={formatNumber(data.sections.production.tachesCount)} />
                  <KpiCard
                    label="Temps enregistré"
                    value={
                      data.sections.production.timeSummary
                        ? formatDuration(
                            data.sections.production.timeSummary.totalValue,
                            data.sections.production.timeSummary.unit
                          )
                        : '—'
                    }
                    hint={`${formatNumber(data.sections.production.tempsEntriesCount)} saisie(s)`}
                  />
                </div>
                <HorizontalBarList items={data.sections.production.ordresByStatus} />
              </div>
            </SectionCard>
          )}

          {data.sections.accounting.allowed && (
            <SectionCard
              title="Comptabilité"
              subtitle="Contrôle d’équilibre débit / crédit par devise."
              action={
                <DashboardActionButton label="Écritures" path="/apps/accounting/treasury" />
              }
            >
              <div className="space-y-4">
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <Landmark className="w-4 h-4 text-[var(--aurora-primary)]" />
                  <span className="tabular-nums font-semibold">
                    {formatNumber(data.sections.accounting.ecrituresCount)} écriture(s)
                  </span>
                </div>
                <BalanceCurrencyTable items={data.sections.accounting.balanceByCurrency} />
              </div>
            </SectionCard>
          )}

          {data.sections.hr.allowed && (
            <SectionCard
              title="Ressources Humaines"
              subtitle="Effectifs, paie et recrutement (visible uniquement avec la permission RH)."
              action={<DashboardActionButton label="Tableau de bord RH" path="/dashboard/hrm" />}
            >
              <div className="space-y-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <KpiCard label="Employés" value={formatNumber(data.sections.hr.employesCount)} />
                  <KpiCard label="Fiches de paie" value={formatNumber(data.sections.hr.paiesCount)} />
                  <KpiCard label="Offres d'emploi" value={formatNumber(data.sections.hr.offresCount)} />
                  <KpiCard label="Candidatures" value={formatNumber(data.sections.hr.candidaturesCount)} />
                </div>
                <CurrencyTotalsTable items={data.sections.hr.paiesByCurrency} countLabel="Bulletins" />
              </div>
            </SectionCard>
          )}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. Tableau de bord RH
// ============================================================================

export function NeonHrDashboardPage() {
  const { data, loading, error, reload } = useDashboardData<HrDashboardData>('hrm');

  return (
    <div className="space-y-6">
      <DashboardHeader
        title="Tableau de bord RH"
        subtitle="Effectifs et paies calculés côté serveur depuis erp.employes et erp.paies (permission RH requise)."
        icon={Users}
        loading={loading}
        onRefresh={() => void reload()}
        actions={
          <>
            <DashboardActionButton label="Employés" path="/apps/hrm/employees" />
            <DashboardActionButton label="Paie" path="/apps/hrm/payroll" />
          </>
        }
      />

      {loading && <LoadingDashboardState />}
      {!loading && error && <ErrorDashboardState message={error} onRetry={() => void reload()} />}
      {!loading && !error && data && !data.hasData && (
        <EmptyDashboardState
          description="Aucun employé ni aucune fiche de paie n'ont encore été enregistrés pour votre entreprise."
          actions={
            <>
              <DashboardActionButton label="Gérer les employés" path="/apps/hrm/employees" primary />
              <DashboardActionButton label="Ouvrir la paie" path="/apps/hrm/payroll" />
            </>
          }
        />
      )}
      {!loading && !error && data && data.hasData && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <KpiCard label="Employés" value={formatNumber(data.totals.employes)} />
            <KpiCard label="Fiches de paie" value={formatNumber(data.totals.paies)} />
            <KpiCard
              label="Devises de paie"
              value={formatNumber(data.paiesByCurrency.length)}
              hint="Aucun mélange de devises"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard title="Employés par statut" subtitle={data.tables.employes || undefined}>
              <HorizontalBarList items={data.employesByStatus} />
            </SectionCard>
            <SectionCard title="Employés par département" subtitle={data.tables.employes || undefined}>
              <HorizontalBarList items={data.employesByDepartment} fillClass="fill-emerald-600 dark:fill-emerald-400" />
            </SectionCard>
            <SectionCard title="Employés par contrat" subtitle={data.tables.employes || undefined}>
              <HorizontalBarList items={data.employesByContract} fillClass="fill-indigo-600 dark:fill-indigo-400" />
            </SectionCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="Fiches de paie par statut" subtitle={data.tables.paies || undefined}>
              <HorizontalBarList items={data.paiesByStatus} fillClass="fill-amber-600 dark:fill-amber-400" />
            </SectionCard>
            <SectionCard title="Masse salariale par devise" subtitle="Totaux séparés par devise.">
              <CurrencyTotalsTable items={data.paiesByCurrency} countLabel="Bulletins" />
            </SectionCard>
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================================
// 5. Tableau de bord Suivi du temps
// ============================================================================

export function NeonTimeDashboardPage() {
  const { data, loading, error, reload } = useDashboardData<TimeDashboardData>('time');

  return (
    <div className="space-y-6">
      <DashboardHeader
        title="Tableau de bord Temps"
        subtitle="Agrégats calculés côté serveur depuis erp.temps avec respect strict de l'unité de durée."
        icon={Clock}
        loading={loading}
        onRefresh={() => void reload()}
        actions={<DashboardActionButton label="Suivi du temps" path="/apps/time-tracker" />}
      />

      {loading && <LoadingDashboardState />}
      {!loading && error && <ErrorDashboardState message={error} onRetry={() => void reload()} />}
      {!loading && !error && data && !data.hasData && (
        <EmptyDashboardState
          description="Aucune saisie de temps enregistrée pour votre entreprise."
          actions={<DashboardActionButton label="Enregistrer du temps" path="/apps/time-tracker" primary />}
        />
      )}
      {!loading && !error && data && data.hasData && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard label="Saisies" value={formatNumber(data.totals.entries)} />
            <KpiCard
              label="Durée cumulée"
              value={
                data.durationSummary
                  ? formatDuration(
                      data.durationSummary.totalValue,
                      data.durationSummary.unit,
                      data.durationSummary.column
                    )
                  : '—'
              }
              hint={
                data.durationSummary
                  ? `Unité : ${formatUnitLabel(data.durationSummary.unit, data.durationSummary.column)}`
                  : 'Colonne durée absente'
              }
            />
            <KpiCard label="Projets" value={formatNumber(data.totals.projets)} />
            <KpiCard label="Tâches" value={formatNumber(data.totals.taches)} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="Répartition par projet" subtitle={data.tables.temps || undefined}>
              <DurationBarList items={data.byProject} />
            </SectionCard>
            <SectionCard title="Répartition par utilisateur" subtitle={data.tables.temps || undefined}>
              <DurationBarList items={data.byUser} fillClass="fill-indigo-600 dark:fill-indigo-400" />
            </SectionCard>
          </div>

          <SectionCard title="Série quotidienne" subtitle="Cumuls par date sans conversion arbitraire d'unité.">
            <DailyDurationTable points={data.dailySeries} />
          </SectionCard>
        </>
      )}
    </div>
  );
}

// ============================================================================
// 6. Tableau de bord Recrutement
// ============================================================================

export function NeonHiringDashboardPage() {
  const { data, loading, error, reload } = useDashboardData<HiringDashboardData>('hiring');

  return (
    <div className="space-y-6">
      <DashboardHeader
        title="Tableau de bord Recrutement"
        subtitle="Offres et candidatures agrégées côté serveur depuis erp.offres_emploi et erp.candidatures."
        icon={UserPlus}
        loading={loading}
        onRefresh={() => void reload()}
        actions={<DashboardActionButton label="Offres & candidatures" path="/apps/hiring/jobs" />}
      />

      {loading && <LoadingDashboardState />}
      {!loading && error && <ErrorDashboardState message={error} onRetry={() => void reload()} />}
      {!loading && !error && data && !data.hasData && (
        <EmptyDashboardState
          description="Aucune offre d'emploi ni aucune candidature n'ont encore été enregistrées pour votre entreprise."
          actions={<DashboardActionButton label="Ouvrir le recrutement" path="/apps/hiring/jobs" primary />}
        />
      )}
      {!loading && !error && data && data.hasData && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <KpiCard label="Offres d'emploi" value={formatNumber(data.totals.offres)} />
            <KpiCard label="Candidatures" value={formatNumber(data.totals.candidatures)} />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="Offres par statut" subtitle={data.tables.offres_emploi || undefined}>
              <HorizontalBarList items={data.offresByStatus} />
            </SectionCard>
            <SectionCard title="Offres par département" subtitle={data.tables.offres_emploi || undefined}>
              <HorizontalBarList items={data.offresByDepartment} fillClass="fill-emerald-600 dark:fill-emerald-400" />
            </SectionCard>
            <SectionCard title="Candidatures par statut" subtitle={data.tables.candidatures || undefined}>
              <HorizontalBarList items={data.candidaturesByStatus} fillClass="fill-indigo-600 dark:fill-indigo-400" />
            </SectionCard>
            <SectionCard title="Candidatures par offre" subtitle={data.tables.candidatures || undefined}>
              <HorizontalBarList items={data.candidaturesByOffer} fillClass="fill-amber-600 dark:fill-amber-400" />
            </SectionCard>
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================================
// 7. Tableau de bord Employé
// ============================================================================

export function NeonEmployeeDashboardPage() {
  const { data, loading, error, reload } = useDashboardData<EmployeeDashboardData>('employee');

  return (
    <div className="space-y-6">
      <DashboardHeader
        title="Tableau de bord Employé"
        subtitle="Vue RH calculée côté serveur depuis erp.employes et erp.paies (données tâches/temps si autorisées)."
        icon={UserCheck}
        loading={loading}
        onRefresh={() => void reload()}
        actions={
          <>
            <DashboardActionButton label="Employés" path="/apps/hrm/employees" />
            <DashboardActionButton label="Paie" path="/apps/hrm/payroll" />
          </>
        }
      />

      {loading && <LoadingDashboardState />}
      {!loading && error && <ErrorDashboardState message={error} onRetry={() => void reload()} />}
      {!loading && !error && data && !data.hasData && (
        <EmptyDashboardState
          description="Aucune donnée employé ou paie enregistrée pour votre entreprise."
          actions={<DashboardActionButton label="Ajouter un employé" path="/apps/hrm/employees" primary />}
        />
      )}
      {!loading && !error && data && data.hasData && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <KpiCard label="Employés" value={formatNumber(data.totals.employes)} />
            <KpiCard label="Fiches de paie" value={formatNumber(data.totals.paies)} />
            {data.productionAllowed && data.totals.taches !== null && (
              <KpiCard label="Tâches" value={formatNumber(data.totals.taches)} />
            )}
            {data.productionAllowed && data.totals.tempsEntries !== null && (
              <KpiCard
                label="Temps enregistré"
                value={
                  data.timeSummary
                    ? formatDuration(
                        data.timeSummary.totalValue,
                        data.timeSummary.unit,
                        data.timeSummary.column
                      )
                    : '—'
                }
                hint={`${formatNumber(data.totals.tempsEntries)} saisie(s)`}
              />
            )}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <SectionCard title="Effectifs par statut" subtitle={data.tables.employes || undefined}>
              <HorizontalBarList items={data.employesByStatus} />
            </SectionCard>
            <SectionCard title="Effectifs par département" subtitle={data.tables.employes || undefined}>
              <HorizontalBarList items={data.employesByDepartment} fillClass="fill-emerald-600 dark:fill-emerald-400" />
            </SectionCard>
            <SectionCard title="Effectifs par poste" subtitle={data.tables.employes || undefined}>
              <HorizontalBarList items={data.employesByPosition} fillClass="fill-indigo-600 dark:fill-indigo-400" />
            </SectionCard>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <SectionCard title="Paie par devise" subtitle="Totaux séparés par devise.">
              <CurrencyTotalsTable items={data.paiesByCurrency} countLabel="Bulletins" />
            </SectionCard>
            {data.productionAllowed && data.tachesByStatus !== null && (
              <SectionCard title="Tâches par statut" subtitle={data.tables.taches || undefined}>
                <HorizontalBarList items={data.tachesByStatus} fillClass="fill-amber-600 dark:fill-amber-400" />
              </SectionCard>
            )}
          </div>
        </>
      )}
    </div>
  );
}
