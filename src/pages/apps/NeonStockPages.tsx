import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Database,
  Download,
  FileSpreadsheet,
  LayoutDashboard,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { Can } from '../../components/auth/Can';
import { ConfirmDialog } from '../../components/shell/ConfirmDialog';
import { formatStockMovementSuccessMessage } from '../../utils/toast';
import {
  fetchStockArticles,
  fetchStockInventory,
  fetchStockMovements,
  fetchStockWarehouses,
  postStockArticle,
  postStockImport,
  postStockMovement,
  postStockWorkbookImport,
  putStockArticle,
  type ArticleInputPayload,
  type StockArticle,
  type StockInventoryItem,
  type StockInventorySummary,
  type StockMovementRecord,
  type StockWarehouseItem,
  type WorkbookImportResult,
} from '../../utils/stockApi';
import {
  parseGestionWorkbookFile,
  type GestionWorkbookParseResult,
} from '../../utils/gestionExcelParser';
import {
  cleanText,
  cleanTextCode,
  normalizeDepartment,
  normalizeUnit,
  parseStrictQuantity,
} from '../../utils/stockNormalizers';

function readUrlParam(name: string): string {
  if (typeof window === 'undefined') return '';
  return new URLSearchParams(window.location.search).get(name)?.trim() || '';
}

function buildStockHref(basePath: string, params: Record<string, string | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v && v.trim()) sp.set(k, v.trim());
  }
  const qs = sp.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

const STOCK_TABS: Array<{
  label: string;
  path: string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: 'entree' | 'sortie';
}> = [
  { label: 'Tableau de bord', path: '/dashboard/stock', icon: LayoutDashboard },
  { label: 'Articles', path: '/stock/articles', icon: Package },
  { label: 'Entrées', path: '/stock/entrees', icon: ArrowDownLeft, tone: 'entree' },
  { label: 'Sorties', path: '/stock/sorties', icon: ArrowUpRight, tone: 'sortie' },
  { label: 'Inventaire', path: '/stock/inventaire', icon: ClipboardList },
  { label: 'Entrepôts', path: '/stock/entrepots', icon: Building2 },
  { label: 'Import Excel', path: '/stock/import-excel', icon: FileSpreadsheet },
];

function StockSubNav({ activePath }: { activePath: string }) {
  const { navigate } = useAurora();
  return (
    <nav
      aria-label="Navigation du module Stock"
      className="sticky top-0 z-20 px-4 sm:px-6 py-2.5 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)]/95 backdrop-blur-sm flex items-center justify-between gap-3"
    >
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {STOCK_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activePath === tab.path;
          const activeClass =
            tab.tone === 'entree'
              ? 'bg-emerald-600 text-white shadow-sm'
              : tab.tone === 'sortie'
                ? 'bg-rose-600 text-white shadow-sm'
                : 'bg-[var(--aurora-primary)] text-white shadow-sm';
          const inactiveClass =
            tab.tone === 'entree'
              ? 'text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-900/30'
              : tab.tone === 'sortie'
                ? 'text-rose-700 dark:text-rose-300 hover:bg-rose-100/70 dark:hover:bg-rose-900/30'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800';
          return (
            <button
              key={tab.path}
              type="button"
              onClick={() => navigate(tab.path)}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors shrink-0 ${
                active ? activeClass : inactiveClass
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="hidden lg:flex items-center gap-1.5 shrink-0">
        {activePath === '/stock/entrees' ? (
          <button
            type="button"
            onClick={() => navigate(buildStockHref('/stock/sorties', { ref: readUrlParam('ref') || undefined }))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-semibold hover:bg-rose-50 dark:hover:bg-rose-900/20"
          >
            Basculer vers Sorties
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        ) : activePath === '/stock/sorties' ? (
          <button
            type="button"
            onClick={() => navigate(buildStockHref('/stock/entrees', { ref: readUrlParam('ref') || undefined }))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
          >
            Basculer vers Entrées
            <ArrowDownLeft className="w-3.5 h-3.5" />
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => navigate('/stock/entrees')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Entrée
            </button>
            <button
              type="button"
              onClick={() => navigate('/stock/sorties')}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-semibold hover:bg-rose-50 dark:hover:bg-rose-900/20"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              Sortie
            </button>
          </>
        )}
      </div>
    </nav>
  );
}

function StockErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="p-4 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-900/20 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex flex-wrap items-center justify-between gap-3 text-xs"
    >
      <div className="flex items-center gap-2 font-medium">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-rose-300 dark:border-rose-700 font-semibold hover:bg-rose-100 dark:hover:bg-rose-900/40"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Réessayer
        </button>
      )}
    </div>
  );
}

function StockLoadingState({ label = 'Chargement des données depuis Neon...' }: { label?: string }) {
  return (
    <div className="py-16 flex flex-col items-center justify-center gap-3 text-xs text-slate-500">
      <div className="w-7 h-7 rounded-full border-2 border-[var(--aurora-border)] border-t-[var(--aurora-primary)] animate-spin" />
      <span>{label}</span>
    </div>
  );
}

function StockEmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="py-14 px-6 rounded-xl border border-dashed border-[var(--aurora-border)] text-center space-y-3">
      <Database className="w-8 h-8 text-slate-400 mx-auto" />
      <div className="space-y-1">
        <div className="text-sm font-bold text-slate-900 dark:text-white">{title}</div>
        <p className="text-xs text-slate-500 max-w-md mx-auto">{description}</p>
      </div>
      {action}
    </div>
  );
}

function PaginationBar({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (next: number) => void;
}) {
  return (
    <div className="px-4 py-3 border-t border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-center justify-between text-xs text-slate-600 dark:text-slate-300">
      <span className="tabular-nums">
        {total} résultat(s) · Page {page} / {totalPages}
      </span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] disabled:opacity-40"
        >
          <ChevronLeft className="w-3.5 h-3.5" /> Précédent
        </button>
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] disabled:opacity-40"
        >
          Suivant <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

function statutBadgeClass(statut: string, stockFinal: number, seuil: number): string {
  const s = (statut || '').toLowerCase();
  if (stockFinal <= 0 || s.includes('rupture')) {
    return 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300';
  }
  if (stockFinal <= seuil || s.includes('alerte') || s.includes('faible') || s.includes('bas')) {
    return 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300';
  }
  return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300';
}

function formatDateDisplay(raw: string | null | undefined): string {
  if (!raw) return '—';
  const s = String(raw);
  return s.length >= 10 ? s.slice(0, 10) : s;
}

const EMPTY_ARTICLE_FORM: ArticleInputPayload = {
  reference: '',
  code_couleur: '',
  designation: '',
  categorie: '',
  seuil_alerte: 0,
  stock_initial: 0,
  unite: '',
  departement: '',
  emplacement: '',
  remarque: '',
};

export function NeonStockDashboardPage() {
  const { getAuthToken, logoutCompany, navigate, canRead } = useAurora();
  const [summary, setSummary] = useState<StockInventorySummary | null>(null);
  const [alerts, setAlerts] = useState<StockInventoryItem[]>([]);
  const [recentMovements, setRecentMovements] = useState<StockMovementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const token = getAuthToken();

    if (!canRead('products')) {
      setLoading(false);
      setSummary(null);
      setAlerts([]);
      setRecentMovements([]);
      return;
    }

    const [invRes, movRes] = await Promise.all([
      fetchStockInventory(token, { page: 1, pageSize: 1 }, logoutCompany),
      fetchStockMovements(token, { page: 1, pageSize: 6 }, logoutCompany),
    ]);

    if (!invRes.ok) {
      setError(invRes.error.message);
      setLoading(false);
      return;
    }
    setSummary(invRes.data.summary);
    setAlerts(Array.isArray(invRes.data.alertItems) ? invRes.data.alertItems : []);

    if (movRes.ok) {
      setRecentMovements(movRes.data.items);
    } else {
      setRecentMovements([]);
    }
    setLoading(false);
  }, [canRead, getAuthToken, logoutCompany]);

  useEffect(() => {
    void load();
  }, [load]);

  const dailySeries = summary?.dailyMovements ?? [];
  const maxDailyCount = dailySeries.reduce(
    (max, pt) => Math.max(max, pt.entreesCount, pt.sortiesCount),
    0
  );

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      <StockSubNav activePath="/dashboard/stock" />
      <div className="p-4 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Tableau de bord Stock</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Indicateurs calculés en direct sur votre entreprise depuis Neon PostgreSQL. Quantités séparées par unité.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/stock/entrees')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" /> Entrée
            </button>
            <button
              type="button"
              onClick={() => navigate('/stock/sorties')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-900/20"
            >
              <ArrowUpRight className="w-3.5 h-3.5" /> Sortie
            </button>
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Actualiser
            </button>
            <Can I="create" a="products">
              <button
                type="button"
                onClick={() => navigate('/stock/articles')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Nouvel article
              </button>
            </Can>
          </div>
        </div>

        {!canRead('products') ? (
          <StockEmptyState
            title="Accès au module Stock restreint"
            description="Votre rôle actuel ne dispose pas de la permission products:read. Utilisez le menu latéral pour accéder aux modules autorisés."
          />
        ) : error ? (
          <StockErrorBanner message={error} onRetry={() => void load()} />
        ) : loading ? (
          <StockLoadingState />
        ) : !summary || summary.totalArticles === 0 ? (
          <StockEmptyState
            title="Aucune donnée"
            description="Aucun article n’est encore enregistré pour votre entreprise dans Neon PostgreSQL."
            action={
              <Can I="create" a="products">
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => navigate('/stock/articles')}
                    className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
                  >
                    Créer un article
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/stock/import-excel')}
                    className="px-4 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
                  >
                    Import Excel
                  </button>
                </div>
              </Can>
            }
          />
        ) : (
          <>
            {/* Pure server-side counts (never mixing different units) */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() => navigate('/stock/articles')}
                className="text-left p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] hover:border-[var(--aurora-primary)] transition-colors"
              >
                <div className="text-xs text-slate-500">Articles enregistrés</div>
                <div className="text-2xl font-bold tabular-nums mt-1">
                  {summary.totalArticles.toLocaleString('fr-FR')}
                </div>
              </button>
              <button
                type="button"
                onClick={() => navigate('/stock/entrees')}
                className="text-left p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] hover:border-emerald-500 transition-colors"
              >
                <div className="text-xs text-slate-500">Mouvements (entrées / sorties)</div>
                <div className="text-2xl font-bold tabular-nums mt-1">
                  <span className="text-emerald-600">{summary.entreesCount.toLocaleString('fr-FR')}</span>
                  <span className="text-slate-400 font-normal mx-1">/</span>
                  <span className="text-rose-600">{summary.sortiesCount.toLocaleString('fr-FR')}</span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => navigate('/stock/inventaire?statut=alerte')}
                className="text-left p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] hover:border-amber-500 transition-colors"
              >
                <div className="text-xs text-slate-500">Alertes (stock faible)</div>
                <div className="text-2xl font-bold tabular-nums text-amber-600 mt-1">
                  {summary.alertCount.toLocaleString('fr-FR')}
                </div>
              </button>
              <button
                type="button"
                onClick={() => navigate('/stock/inventaire?statut=rupture')}
                className="text-left p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] hover:border-rose-500 transition-colors"
              >
                <div className="text-xs text-slate-500">Ruptures de stock</div>
                <div className="text-2xl font-bold tabular-nums text-rose-600 mt-1">
                  {summary.ruptureCount.toLocaleString('fr-FR')}
                </div>
              </button>
            </div>

            {/* Per-unit totals (never summed across different units) */}
            <div className="rounded-xl border border-[var(--aurora-border)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Synthèse par unité
                </h2>
                <button
                  type="button"
                  onClick={() => navigate('/stock/inventaire')}
                  className="text-xs font-semibold text-[var(--aurora-primary)] hover:underline"
                >
                  Voir l’inventaire
                </button>
              </div>
              {summary.byUnit.length === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <div className="text-xs font-medium text-slate-500">Aucune donnée</div>
                  <button
                    type="button"
                    onClick={() => navigate('/stock/articles')}
                    className="px-3 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
                  >
                    Créer un article
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[var(--aurora-border)] text-slate-500 font-semibold">
                        <th className="py-2.5 px-4">Unité</th>
                        <th className="py-2.5 px-4 text-right">Articles</th>
                        <th className="py-2.5 px-4 text-right">Entrées</th>
                        <th className="py-2.5 px-4 text-right">Sorties</th>
                        <th className="py-2.5 px-4 text-right">Stock final</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--aurora-border)]">
                      {summary.byUnit.map((row) => (
                        <tr key={row.unite} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">{row.unite}</td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-slate-600 dark:text-slate-300">
                            {row.articlesCount.toLocaleString('fr-FR')}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-emerald-600 font-medium">
                            +{row.entrees.toLocaleString('fr-FR')} {row.unite}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums text-rose-600 font-medium">
                            −{row.sorties.toLocaleString('fr-FR')} {row.unite}
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums font-bold text-slate-900 dark:text-white">
                            {row.stockFinal.toLocaleString('fr-FR')} {row.unite}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 14-day movement count activity (server-side counts only) */}
            <div className="rounded-xl border border-[var(--aurora-border)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Nombre de mouvements (14 derniers jours)
                </h2>
                <div className="flex items-center gap-3 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Entrées
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> Sorties
                  </span>
                </div>
              </div>
              {dailySeries.length === 0 || maxDailyCount === 0 ? (
                <div className="p-6 text-center space-y-2">
                  <div className="text-xs font-medium text-slate-500">Aucune donnée sur les 14 derniers jours</div>
                  <button
                    type="button"
                    onClick={() => navigate('/stock/entrees')}
                    className="px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
                  >
                    Enregistrer une entrée
                  </button>
                </div>
              ) : (
                <div className="p-4 flex items-end gap-2 h-44 overflow-x-auto">
                  {dailySeries.map((pt) => {
                    const inH = Math.max(pt.entreesCount > 0 ? 8 : 0, Math.round((pt.entreesCount / maxDailyCount) * 100));
                    const outH = Math.max(pt.sortiesCount > 0 ? 8 : 0, Math.round((pt.sortiesCount / maxDailyCount) * 100));
                    const dayLabel = pt.date.slice(5);
                    return (
                      <div key={pt.date} className="flex-1 min-w-[36px] flex flex-col items-center gap-1.5 h-full">
                        <div className="flex-1 w-full flex items-end justify-center gap-1">
                          <div
                            title={`${pt.date} — ${pt.entreesCount} entrée(s)`}
                            style={{ height: `${inH}%` }}
                            className="w-3 rounded-t bg-emerald-500"
                          />
                          <div
                            title={`${pt.date} — ${pt.sortiesCount} sortie(s)`}
                            style={{ height: `${outH}%` }}
                            className="w-3 rounded-t bg-rose-500"
                          />
                        </div>
                        <span className="text-[10px] font-mono-num text-slate-500">{dayLabel}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl border border-[var(--aurora-border)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Articles sous seuil d’alerte
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate('/stock/inventaire')}
                    className="text-xs font-semibold text-[var(--aurora-primary)] hover:underline"
                  >
                    Voir inventaire
                  </button>
                </div>
                {alerts.length === 0 ? (
                  <div className="p-6 text-center space-y-2">
                    <div className="text-xs font-medium text-slate-500">Aucune donnée — aucune alerte de stock active.</div>
                    <button
                      type="button"
                      onClick={() => navigate('/stock/inventaire')}
                      className="text-xs font-semibold text-[var(--aurora-primary)] hover:underline"
                    >
                      Consulter l’inventaire
                    </button>
                  </div>
                ) : (
                  <table className="w-full text-left text-xs border-collapse">
                    <tbody className="divide-y divide-[var(--aurora-border)]">
                      {alerts.slice(0, 8).map((item) => (
                        <tr
                          key={item.reference}
                          onClick={() => navigate(buildStockHref('/stock/entrees', { ref: item.reference }))}
                          className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                          title="Cliquer pour enregistrer une entrée"
                        >
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-slate-900 dark:text-white">{item.designation}</div>
                            <div className="text-[11px] font-mono-num text-slate-500">
                              {item.reference} · {item.emplacement || '—'}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right tabular-nums">
                            <div className="font-bold">
                              {item.stock_final}
                              {item.unite ? ` ${item.unite}` : ''}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              seuil {item.seuil_alerte}
                              {item.unite ? ` ${item.unite}` : ''}
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statutBadgeClass(
                                item.statut,
                                item.stock_final,
                                item.seuil_alerte
                              )}`}
                            >
                              {item.statut || (item.stock_final <= 0 ? 'Rupture' : 'Alerte')}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              <div className="rounded-xl border border-[var(--aurora-border)] overflow-hidden">
                <div className="px-4 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    Derniers mouvements
                  </h2>
                  <div className="flex items-center gap-3 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => navigate('/stock/entrees')}
                      className="text-emerald-600 hover:underline"
                    >
                      + Entrée
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('/stock/sorties')}
                      className="text-rose-600 hover:underline"
                    >
                      − Sortie
                    </button>
                  </div>
                </div>
                {recentMovements.length === 0 ? (
                  <div className="p-6 text-center space-y-2">
                    <div className="text-xs font-medium text-slate-500">Aucune donnée — aucun mouvement enregistré.</div>
                    <button
                      type="button"
                      onClick={() => navigate('/stock/entrees')}
                      className="px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
                    >
                      Enregistrer une entrée
                    </button>
                  </div>
                ) : (
                  <table className="w-full text-left text-xs border-collapse">
                    <tbody className="divide-y divide-[var(--aurora-border)]">
                      {recentMovements.map((m) => {
                        const targetPath = m.type === 'entree' ? '/stock/entrees' : '/stock/sorties';
                        return (
                          <tr
                            key={String(m.id)}
                            onClick={() => navigate(buildStockHref(targetPath, { ref: m.reference, q: m.reference }))}
                            className="cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                          >
                            <td className="py-2.5 px-4">
                              <div className="font-semibold text-slate-900 dark:text-white">
                                {m.designation || m.reference}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {formatDateDisplay(m.date_mouvement)} · {m.reference}
                              </div>
                            </td>
                            <td className="py-2.5 px-4 text-right tabular-nums font-bold whitespace-nowrap">
                              <span className={m.type === 'entree' ? 'text-emerald-600' : 'text-rose-600'}>
                                {m.type === 'entree' ? '+' : '−'}
                                {m.quantite}
                                {m.unite ? ` ${m.unite}` : ''}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function NeonStockArticlesPage() {
  const { getAuthToken, logoutCompany, navigate, showToast } = useAurora();
  const [items, setItems] = useState<StockArticle[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState(() => readUrlParam('q'));
  const [query, setQuery] = useState(() => readUrlParam('q'));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingRef, setEditingRef] = useState<string | null>(null);
  const [form, setForm] = useState<ArticleInputPayload>(EMPTY_ARTICLE_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchStockArticles(
      getAuthToken(),
      { q: query, page, pageSize: 20 },
      logoutCompany
    );
    if (!res.ok) {
      setError(res.error.message);
      setItems([]);
      setTotal(0);
      setTotalPages(1);
      setLoading(false);
      return;
    }
    setItems(res.data.items);
    setTotal(res.data.total);
    setTotalPages(res.data.totalPages);
    setLoading(false);
  }, [getAuthToken, logoutCompany, page, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setEditingRef(null);
    setForm(EMPTY_ARTICLE_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (article: StockArticle) => {
    setEditingRef(article.reference);
    setForm({
      reference: article.reference,
      code_couleur: article.code_couleur || '',
      designation: article.designation,
      categorie: article.categorie || '',
      seuil_alerte: Number(article.seuil_alerte) || 0,
      stock_initial: Number(article.stock_initial) || 0,
      unite: article.unite || '',
      departement: article.departement || '',
      emplacement: article.emplacement || '',
      remarque: article.remarque || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError(null);
    const labelRef = editingRef || form.reference.trim();
    const toastId = showToast(
      editingRef ? `Mise à jour de l’article ${labelRef}...` : `Ajout de l’article ${labelRef}...`,
      'loading'
    );
    const token = getAuthToken();
    const res = editingRef
      ? await putStockArticle(token, editingRef, form, logoutCompany)
      : await postStockArticle(token, form, logoutCompany);
    setSaving(false);

    if (!res.ok) {
      setFormError(res.error.message);
      showToast(res.error.message, 'error', { id: toastId });
      return;
    }

    setModalOpen(false);
    showToast(
      editingRef
        ? `Article ${editingRef} mis à jour.`
        : `Article ${res.data.item.reference} ajouté au catalogue.`,
      'success',
      { id: toastId }
    );
    await load();
  };

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      <StockSubNav activePath="/stock/articles" />
      <div className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">Articles</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Catalogue des articles stockés dans Neon (stock.articles)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                setQuery(searchInput.trim());
              }}
              className="flex items-center gap-1.5"
            >
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Référence, désignation, catégorie..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs w-64 outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Rechercher
              </button>
            </form>
            <Can I="create" a="products">
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> Nouvel article
              </button>
            </Can>
          </div>
        </div>

        {error && <StockErrorBanner message={error} onRetry={() => void load()} />}

        {loading ? (
          <StockLoadingState />
        ) : !error && items.length === 0 ? (
          <StockEmptyState
            title="Aucune donnée"
            description={
              query
                ? `Aucun article ne correspond à la recherche « ${query} ».`
                : 'Ajoutez votre premier article ou utilisez Import Excel pour alimenter Neon.'
            }
            action={
              <Can I="create" a="products">
                <button
                  type="button"
                  onClick={openCreate}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> Ajouter un article
                </button>
              </Can>
            }
          />
        ) : items.length > 0 ? (
          <div className="border border-[var(--aurora-border)] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-slate-500 font-semibold">
                    <th className="py-3 px-4">Référence</th>
                    <th className="py-3 px-4">Désignation</th>
                    <th className="py-3 px-4">Catégorie / Couleur</th>
                    <th className="py-3 px-4">Département / Emplacement</th>
                    <th className="py-3 px-4 text-right">Stock initial</th>
                    <th className="py-3 px-4 text-right">Seuil alerte</th>
                    <th className="py-3 px-4">Unité</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--aurora-border)]">
                  {items.map((a) => (
                    <tr key={a.reference} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono-num font-bold">
                        <button
                          type="button"
                          onClick={() => navigate(buildStockHref('/stock/inventaire', { q: a.reference }))}
                          className="text-[var(--aurora-primary)] hover:underline"
                          title="Voir dans l'inventaire"
                        >
                          {a.reference}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{a.designation}</div>
                        {a.remarque && <div className="text-[11px] text-slate-500 truncate max-w-xs">{a.remarque}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <div>{a.categorie || '—'}</div>
                        {a.code_couleur && <div className="text-[11px] text-slate-500">{a.code_couleur}</div>}
                      </td>
                      <td className="py-3 px-4">
                        <div>{a.emplacement || '—'}</div>
                        <div className="text-[11px] text-slate-500">{a.departement || '—'}</div>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold">{a.stock_initial}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-500">{a.seuil_alerte}</td>
                      <td className="py-3 px-4">{a.unite || '—'}</td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => navigate(buildStockHref('/stock/entrees', { ref: a.reference }))}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
                            title="Enregistrer une entrée"
                          >
                            <ArrowDownLeft className="w-3 h-3" /> Entrée
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(buildStockHref('/stock/sorties', { ref: a.reference }))}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-50 dark:hover:bg-rose-900/20"
                            title="Enregistrer une sortie"
                          >
                            <ArrowUpRight className="w-3 h-3" /> Sortie
                          </button>
                          <Can I="update" a="products">
                            <button
                              type="button"
                              onClick={() => openEdit(a)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--aurora-border)] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Pencil className="w-3 h-3" /> Modifier
                            </button>
                          </Can>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
          </div>
        ) : null}

        {modalOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="w-full max-w-2xl rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] shadow-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-[var(--aurora-border)] flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {editingRef ? `Modifier l'article ${editingRef}` : 'Ajouter un article'}
                </h2>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Fermer"
                  className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <form onSubmit={handleSave} className="p-6 space-y-4">
                {formError && <StockErrorBanner message={formError} />}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">Référence *</label>
                    <input
                      required
                      disabled={Boolean(editingRef)}
                      value={form.reference}
                      onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))}
                      placeholder="ex. ART-001"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-transparent disabled:opacity-60"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Code couleur</label>
                    <input
                      value={form.code_couleur || ''}
                      onChange={(e) => setForm((f) => ({ ...f, code_couleur: e.target.value }))}
                      placeholder="ex. NOIR-01"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-transparent"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">Désignation *</label>
                    <input
                      required
                      value={form.designation}
                      onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
                      placeholder="Nom complet de l'article"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Catégorie</label>
                    <input
                      value={form.categorie || ''}
                      onChange={(e) => setForm((f) => ({ ...f, categorie: e.target.value }))}
                      placeholder="ex. Quincaillerie"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Unité</label>
                    <input
                      value={form.unite || ''}
                      onChange={(e) => setForm((f) => ({ ...f, unite: e.target.value }))}
                      placeholder="ex. pcs, kg, m"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Stock initial</label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={form.stock_initial ?? 0}
                      onChange={(e) => setForm((f) => ({ ...f, stock_initial: Number(e.target.value) || 0 }))}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-transparent tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Seuil d'alerte</label>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={form.seuil_alerte ?? 0}
                      onChange={(e) => setForm((f) => ({ ...f, seuil_alerte: Number(e.target.value) || 0 }))}
                      className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-transparent tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Département</label>
                    <input
                      value={form.departement || ''}
                      onChange={(e) => setForm((f) => ({ ...f, departement: e.target.value }))}
                      placeholder="ex. Production"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-transparent"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Emplacement / Entrepôt</label>
                    <input
                      value={form.emplacement || ''}
                      onChange={(e) => setForm((f) => ({ ...f, emplacement: e.target.value }))}
                      placeholder="ex. Kinshasa - Zone A"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-transparent"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-semibold mb-1">Remarque</label>
                    <input
                      value={form.remarque || ''}
                      onChange={(e) => setForm((f) => ({ ...f, remarque: e.target.value }))}
                      placeholder="Notes internes optionnelles"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-transparent"
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2 pt-2 border-t border-[var(--aurora-border)]">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold disabled:opacity-60"
                  >
                    {saving ? 'Enregistrement...' : editingRef ? 'Mettre à jour' : 'Enregistrer'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export function NeonStockMovementsPage({ mode }: { mode: 'entree' | 'sortie' }) {
  const { getAuthToken, logoutCompany, navigate, showToast, settings } = useAurora();
  const isEntry = mode === 'entree';
  const activePath = isEntry ? '/stock/entrees' : '/stock/sorties';

  const [movements, setMovements] = useState<StockMovementRecord[]>([]);
  const [articles, setArticles] = useState<StockArticle[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState(() => readUrlParam('q'));
  const [query, setQuery] = useState(() => readUrlParam('q'));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [reference, setReference] = useState(() => readUrlParam('ref'));
  const [quantite, setQuantite] = useState('1');
  const [dateMouvement, setDateMouvement] = useState(() => new Date().toISOString().slice(0, 10));
  const [remarque, setRemarque] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const token = getAuthToken();
    const [movRes, artRes] = await Promise.all([
      fetchStockMovements(token, { type: mode, q: query, page, pageSize: 20 }, logoutCompany),
      fetchStockArticles(token, { page: 1, pageSize: 100 }, logoutCompany),
    ]);

    if (!movRes.ok) {
      setError(movRes.error.message);
      setMovements([]);
      setTotal(0);
      setTotalPages(1);
      setLoading(false);
      return;
    }

    setMovements(movRes.data.items);
    setTotal(movRes.data.total);
    setTotalPages(movRes.data.totalPages);

    if (artRes.ok) {
      setArticles(artRes.data.items);
      setReference((prev) => prev || artRes.data.items[0]?.reference || '');
    }
    setLoading(false);
  }, [getAuthToken, logoutCompany, mode, page, query]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitError(null);
    const cleanRef = reference.trim();
    const qtyNum = Number(quantite);
    const selectedArticle = articles.find((a) => a.reference === cleanRef);
    const toastId = showToast(
      isEntry ? `Enregistrement de l’entrée (${cleanRef})...` : `Enregistrement de la sortie (${cleanRef})...`,
      'loading'
    );

    const res = await postStockMovement(
      getAuthToken(),
      {
        reference: cleanRef,
        type: mode,
        quantite: qtyNum,
        date_mouvement: dateMouvement,
        remarque: remarque.trim(),
      },
      logoutCompany
    );
    setSubmitting(false);

    if (!res.ok) {
      // Preserve exact database message, including "Stock insuffisant"
      setSubmitError(res.error.message);
      showToast(res.error.message, 'error', { id: toastId });
      return;
    }

    // Fetch updated remaining stock directly from server view
    let stockRestant: number | null = null;
    let unite = selectedArticle?.unite || res.data.item.unite || null;
    const invRes = await fetchStockInventory(
      getAuthToken(),
      { q: cleanRef, pageSize: 5 },
      logoutCompany
    );
    if (invRes.ok) {
      const match = invRes.data.items.find((i) => i.reference === cleanRef);
      if (match) {
        stockRestant = Number(match.stock_final);
        unite = match.unite || unite;
      }
    }

    setRemarque('');
    setQuantite('1');
    showToast(
      formatStockMovementSuccessMessage({
        type: mode,
        quantite: qtyNum,
        unite,
        stockRestant,
        lang: settings.language,
      }),
      'success',
      { id: toastId }
    );
    await load();
  };

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      <StockSubNav activePath={activePath} />
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              {isEntry ? (
                <ArrowDownLeft className="w-5 h-5 text-emerald-600" />
              ) : (
                <ArrowUpRight className="w-5 h-5 text-rose-600" />
              )}
              {isEntry ? 'Entrées de stock' : 'Sorties de stock'}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Enregistrement direct dans Neon PostgreSQL (stock.mouvements)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Basculer entre entrées et sorties"
              className="inline-flex rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] p-0.5"
            >
              <button
                type="button"
                onClick={() => navigate(buildStockHref('/stock/entrees', { ref: reference || undefined, q: query || undefined }))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  isEntry ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-emerald-700'
                }`}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" /> Entrées
              </button>
              <button
                type="button"
                onClick={() => navigate(buildStockHref('/stock/sorties', { ref: reference || undefined, q: query || undefined }))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                  !isEntry ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300 hover:text-rose-700'
                }`}
              >
                <ArrowUpRight className="w-3.5 h-3.5" /> Sorties
              </button>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                setQuery(searchInput.trim());
              }}
              className="flex items-center gap-1.5"
            >
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Rechercher référence, remarque..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs w-60 outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
              >
                Filtrer
              </button>
            </form>
            <button
              type="button"
              onClick={() => navigate(buildStockHref('/stock/inventaire', { q: reference || query || undefined }))}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ClipboardList className="w-3.5 h-3.5" /> Inventaire
            </button>
          </div>
        </div>

        {(query || readUrlParam('ref')) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {query && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setQuery('');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--aurora-surface-subtle)] border border-[var(--aurora-border)] font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Filtre : « {query} » <X className="w-3 h-3" />
              </button>
            )}
            {readUrlParam('ref') && reference === readUrlParam('ref') && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--aurora-primary)]/10 text-[var(--aurora-primary)] font-semibold">
                Article présélectionné : {reference}
              </span>
            )}
          </div>
        )}

        <Can I="adjust_stock" a="products">
          <form
            onSubmit={handleSubmit}
            className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] space-y-3"
          >
            {submitError && <StockErrorBanner message={submitError} />}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs">
              <div className="md:col-span-4">
                <label className="block font-semibold mb-1">Article (référence) *</label>
                {articles.length > 0 ? (
                  <select
                    required
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)]"
                  >
                    {reference && !articles.some((a) => a.reference === reference) && (
                      <option value={reference}>{reference}</option>
                    )}
                    {articles.map((a) => (
                      <option key={a.reference} value={a.reference}>
                        {a.reference} — {a.designation}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    required
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Référence de l'article"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)]"
                  />
                )}
              </div>
              <div className="md:col-span-2">
                <label className="block font-semibold mb-1">Quantité *</label>
                <input
                  type="number"
                  required
                  min={0.01}
                  step="any"
                  value={quantite}
                  onChange={(e) => setQuantite(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] tabular-nums"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-semibold mb-1">Date</label>
                <input
                  type="date"
                  value={dateMouvement}
                  onChange={(e) => setDateMouvement(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block font-semibold mb-1">Remarque</label>
                <input
                  type="text"
                  value={remarque}
                  onChange={(e) => setRemarque(e.target.value)}
                  placeholder="Motif / Bon"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)]"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className={`w-full py-2 px-3 rounded-lg text-white font-semibold disabled:opacity-60 ${
                    isEntry ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {submitting ? 'Envoi...' : isEntry ? 'Enregistrer entrée' : 'Enregistrer sortie'}
                </button>
              </div>
            </div>
          </form>
        </Can>

        {error && <StockErrorBanner message={error} onRetry={() => void load()} />}

        {loading ? (
          <StockLoadingState />
        ) : !error && movements.length === 0 ? (
          <StockEmptyState
            title={isEntry ? 'Aucune donnée — aucune entrée enregistrée' : 'Aucune donnée — aucune sortie enregistrée'}
            description="Utilisez le formulaire ci-dessus pour enregistrer un nouveau mouvement dans Neon PostgreSQL."
            action={
              <button
                type="button"
                onClick={() => navigate('/stock/articles')}
                className="px-4 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
              >
                Voir les articles
              </button>
            }
          />
        ) : movements.length > 0 ? (
          <div className="border border-[var(--aurora-border)] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-slate-500 font-semibold">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Référence</th>
                    <th className="py-3 px-4">Désignation</th>
                    <th className="py-3 px-4 text-right">Quantité</th>
                    <th className="py-3 px-4">Remarque</th>
                    <th className="py-3 px-4">Créé par</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--aurora-border)]">
                  {movements.map((m) => (
                    <tr key={String(m.id)} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono-num whitespace-nowrap">{formatDateDisplay(m.date_mouvement)}</td>
                      <td className="py-3 px-4 font-mono-num font-bold">
                        <button
                          type="button"
                          onClick={() => navigate(buildStockHref('/stock/inventaire', { q: m.reference }))}
                          className="text-[var(--aurora-primary)] hover:underline"
                          title="Consulter cet article dans l'inventaire"
                        >
                          {m.reference}
                        </button>
                      </td>
                      <td className="py-3 px-4 font-medium">{m.designation || '—'}</td>
                      <td className="py-3 px-4 text-right tabular-nums font-bold">
                        <span className={isEntry ? 'text-emerald-600' : 'text-rose-600'}>
                          {isEntry ? '+' : '−'}
                          {m.quantite}
                          {m.unite ? ` ${m.unite}` : ''}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{m.remarque || '—'}</td>
                      <td className="py-3 px-4 text-slate-500">{m.cree_par || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function NeonStockInventoryPage() {
  const { getAuthToken, logoutCompany, navigate, showToast } = useAurora();
  const [items, setItems] = useState<StockInventoryItem[]>([]);
  const [summary, setSummary] = useState<StockInventorySummary | null>(null);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState(() => readUrlParam('q'));
  const [query, setQuery] = useState(() => readUrlParam('q'));
  const [statutFilter, setStatutFilter] = useState(() => readUrlParam('statut'));
  const [emplacementFilter, setEmplacementFilter] = useState(() => readUrlParam('emplacement'));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchStockInventory(
      getAuthToken(),
      { q: query, statut: statutFilter, emplacement: emplacementFilter, page, pageSize: 20 },
      logoutCompany
    );
    if (!res.ok) {
      setError(res.error.message);
      setItems([]);
      setSummary(null);
      setTotal(0);
      setTotalPages(1);
      setLoading(false);
      return;
    }
    setItems(res.data.items);
    setSummary(res.data.summary);
    setTotal(res.data.total);
    setTotalPages(res.data.totalPages);
    setLoading(false);
  }, [emplacementFilter, getAuthToken, logoutCompany, page, query, statutFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExportCsv = () => {
    if (items.length === 0) {
      showToast('Aucun article affiché à exporter.', 'warning');
      return;
    }
    const header = 'reference;designation;categorie;emplacement;stock_initial;entrees;sorties;stock_final;statut';
    const rows = items.map((i) =>
      [
        i.reference,
        `"${(i.designation || '').replace(/"/g, '""')}"`,
        i.categorie || '',
        i.emplacement || '',
        i.stock_initial,
        i.entrees,
        i.sorties,
        i.stock_final,
        i.statut || '',
      ].join(';')
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inventaire-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(`Export CSV téléchargé (${items.length} ligne(s)).`, 'success');
  };

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      <StockSubNav activePath="/stock/inventaire" />
      <div className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ClipboardList className="w-5 h-5 text-[var(--aurora-primary)]" />
              Inventaire global
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Vue temps réel stock.inventaire (stock initial + entrées − sorties = stock final)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setPage(1);
                setQuery(searchInput.trim());
              }}
              className="flex items-center gap-1.5"
            >
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Référence, article, emplacement..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs w-60 outline-none"
                />
              </div>
              <button
                type="submit"
                className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
              >
                Rechercher
              </button>
            </form>
            <input
              type="text"
              value={statutFilter}
              onChange={(e) => {
                setPage(1);
                setStatutFilter(e.target.value);
              }}
              placeholder="Filtrer statut..."
              aria-label="Filtrer par statut"
              className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs w-36 outline-none"
            />
            {items.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Exporter CSV
              </button>
            )}
          </div>
        </div>

        {(emplacementFilter || statutFilter || query) && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {emplacementFilter && (
              <button
                type="button"
                onClick={() => {
                  setEmplacementFilter('');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--aurora-primary)]/10 text-[var(--aurora-primary)] font-semibold hover:bg-[var(--aurora-primary)]/20"
              >
                Emplacement : {emplacementFilter} <X className="w-3 h-3" />
              </button>
            )}
            {statutFilter && (
              <button
                type="button"
                onClick={() => {
                  setStatutFilter('');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-300 font-semibold"
              >
                Statut : {statutFilter} <X className="w-3 h-3" />
              </button>
            )}
            {query && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setQuery('');
                  setPage(1);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--aurora-surface-subtle)] border border-[var(--aurora-border)] font-medium"
              >
                Recherche : « {query} » <X className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        {summary && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-3.5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)]">
                <div className="text-[11px] text-slate-500">Articles</div>
                <div className="text-xl font-bold tabular-nums mt-0.5">{summary.totalArticles.toLocaleString('fr-FR')}</div>
              </div>
              <div className="p-3.5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)]">
                <div className="text-[11px] text-slate-500">Mouvements (E / S)</div>
                <div className="text-xl font-bold tabular-nums mt-0.5">
                  <span className="text-emerald-600">{summary.entreesCount}</span>
                  <span className="text-slate-400 font-normal mx-1">/</span>
                  <span className="text-rose-600">{summary.sortiesCount}</span>
                </div>
              </div>
              <div className="p-3.5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)]">
                <div className="text-[11px] text-slate-500">Alertes</div>
                <div className="text-xl font-bold tabular-nums text-amber-600 mt-0.5">{summary.alertCount}</div>
              </div>
              <div className="p-3.5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)]">
                <div className="text-[11px] text-slate-500">Ruptures</div>
                <div className="text-xl font-bold tabular-nums text-rose-600 mt-0.5">{summary.ruptureCount}</div>
              </div>
            </div>
            {summary.byUnit.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {summary.byUnit.map((u) => (
                  <div
                    key={u.unite}
                    className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs flex items-center gap-2"
                  >
                    <span className="font-bold text-slate-800 dark:text-slate-100">{u.unite} :</span>
                    <span className="tabular-nums font-semibold">{u.stockFinal.toLocaleString('fr-FR')}</span>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      (<span className="text-emerald-600">+{u.entrees}</span> /{' '}
                      <span className="text-rose-600">−{u.sorties}</span>)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {error && <StockErrorBanner message={error} onRetry={() => void load()} />}

        {loading ? (
          <StockLoadingState />
        ) : !error && items.length === 0 ? (
          <StockEmptyState
            title="Aucune donnée"
            description="Aucun article ne correspond aux critères sélectionnés dans stock.inventaire."
            action={
              <button
                type="button"
                onClick={() => navigate('/stock/articles')}
                className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                Créer un article
              </button>
            }
          />
        ) : items.length > 0 ? (
          <div className="border border-[var(--aurora-border)] rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-slate-500 font-semibold">
                    <th className="py-3 px-4">Référence</th>
                    <th className="py-3 px-4">Désignation</th>
                    <th className="py-3 px-4">Emplacement</th>
                    <th className="py-3 px-4 text-right">Initial</th>
                    <th className="py-3 px-4 text-right">Entrées</th>
                    <th className="py-3 px-4 text-right">Sorties</th>
                    <th className="py-3 px-4 text-right">Stock final</th>
                    <th className="py-3 px-4 text-right">Seuil</th>
                    <th className="py-3 px-4 text-right">Statut</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--aurora-border)]">
                  {items.map((item) => (
                    <tr key={item.reference} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-mono-num font-bold">
                        <button
                          type="button"
                          onClick={() => navigate(buildStockHref('/stock/articles', { q: item.reference }))}
                          className="text-[var(--aurora-primary)] hover:underline"
                          title="Voir la fiche article"
                        >
                          {item.reference}
                        </button>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 dark:text-white">{item.designation}</div>
                        <div className="text-[11px] text-slate-500">
                          {item.categorie || '—'} {item.code_couleur ? `· ${item.code_couleur}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        {item.emplacement ? (
                          <button
                            type="button"
                            onClick={() => {
                              setEmplacementFilter(item.emplacement || '');
                              setPage(1);
                            }}
                            className="hover:text-[var(--aurora-primary)] hover:underline text-left"
                          >
                            {item.emplacement}
                          </button>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                        {item.stock_initial}
                        {item.unite ? <span className="text-[11px] text-slate-400"> {item.unite}</span> : null}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-emerald-600 whitespace-nowrap">
                        +{item.entrees}
                        {item.unite ? <span className="text-[11px] opacity-75"> {item.unite}</span> : null}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-rose-600 whitespace-nowrap">
                        −{item.sorties}
                        {item.unite ? <span className="text-[11px] opacity-75"> {item.unite}</span> : null}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-bold whitespace-nowrap">
                        {item.stock_final}
                        {item.unite ? <span className="text-[11px] font-medium text-slate-500"> {item.unite}</span> : null}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-slate-500 whitespace-nowrap">
                        {item.seuil_alerte}
                        {item.unite ? <span className="text-[11px] text-slate-400"> {item.unite}</span> : null}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${statutBadgeClass(
                            item.statut,
                            item.stock_final,
                            item.seuil_alerte
                          )}`}
                        >
                          {item.statut}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => navigate(buildStockHref('/stock/entrees', { ref: item.reference }))}
                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-900/20"
                            title="Entrée"
                          >
                            <ArrowDownLeft className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate(buildStockHref('/stock/sorties', { ref: item.reference }))}
                            className="inline-flex items-center gap-0.5 px-2 py-1 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-50 dark:hover:bg-rose-900/20"
                            title="Sortie"
                          >
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar page={page} totalPages={totalPages} total={total} onPageChange={setPage} />
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function NeonStockWarehousesPage() {
  const { getAuthToken, logoutCompany, navigate } = useAurora();
  const [items, setItems] = useState<StockWarehouseItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchStockWarehouses(getAuthToken(), logoutCompany);
    if (!res.ok) {
      setError(res.error.message);
      setItems([]);
      setLoading(false);
      return;
    }
    setItems(res.data.items);
    setLoading(false);
  }, [getAuthToken, logoutCompany]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      <StockSubNav activePath="/stock/entrepots" />
      <div className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[var(--aurora-primary)]" />
              Entrepôts et emplacements
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Répartition des articles et volumes calculée depuis stock.inventaire
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Actualiser
          </button>
        </div>

        {error && <StockErrorBanner message={error} onRetry={() => void load()} />}

        {loading ? (
          <StockLoadingState />
        ) : !error && items.length === 0 ? (
          <StockEmptyState
            title="Aucune donnée"
            description="Renseignez le champ emplacement sur vos articles pour visualiser la répartition par entrepôt."
            action={
              <button
                type="button"
                onClick={() => navigate('/stock/articles')}
                className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                Gérer les articles
              </button>
            }
          />
        ) : items.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((w) => (
              <button
                key={`${w.emplacement}-${w.departement}`}
                type="button"
                onClick={() => navigate(buildStockHref('/stock/inventaire', { emplacement: w.emplacement }))}
                className="text-left p-5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] hover:border-[var(--aurora-primary)] transition-colors space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{w.emplacement}</div>
                    <div className="text-xs text-slate-500">{w.departement}</div>
                  </div>
                  <Building2 className="w-4 h-4 text-[var(--aurora-primary)] shrink-0" />
                </div>
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[var(--aurora-border)] text-xs">
                  <div>
                    <div className="text-slate-500">Articles</div>
                    <div className="font-bold tabular-nums text-base">{w.articles_count}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Alertes</div>
                    <div className={`font-bold tabular-nums text-base ${w.alert_count > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                      {w.alert_count}
                    </div>
                  </div>
                </div>
                {w.by_unit.length > 0 && (
                  <div className="pt-2 border-t border-[var(--aurora-border)] space-y-1.5 text-xs">
                    {w.by_unit.map((u) => (
                      <div key={u.unite} className="flex items-center justify-between gap-2">
                        <span className="font-medium text-slate-600 dark:text-slate-300">{u.unite}</span>
                        <span className="tabular-nums font-semibold">
                          {u.stockFinal.toLocaleString('fr-FR')}
                          <span className="text-[11px] font-normal text-slate-500 ml-1.5">
                            (<span className="text-emerald-600">+{u.entrees}</span> /{' '}
                            <span className="text-rose-600">−{u.sorties}</span>)
                          </span>
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="pt-1 text-[11px] font-semibold text-[var(--aurora-primary)] flex items-center gap-1">
                  Voir l’inventaire <ChevronRight className="w-3.5 h-3.5" />
                </div>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

const PREVIEW_ROWS_LIMIT = 100;

function parseTabularImport(text: string): { rows: ArticleInputPayload[]; errors: Array<{ row: number; error: string }> } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return { rows: [], errors: [] };

  const first = lines[0];
  const sep = first.includes('\t') ? '\t' : first.includes(';') ? ';' : ',';
  const headers = first.split(sep).map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ''));

  const rows: ArticleInputPayload[] = [];
  const errors: Array<{ row: number; error: string }> = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
    const rec: Record<string, string> = {};
    headers.forEach((h, idx) => {
      rec[h] = cols[idx] ?? '';
    });
    const ref = cleanTextCode(rec.reference || rec.ref || '', 80);
    const des = cleanText(rec.designation || rec.nom || '', 200);
    if (!ref || !des) continue;

    const thresholdParsed = parseStrictQuantity(rec.seuil_alerte ?? '', {
      allowEmpty: true,
      requirePositive: false,
      fieldLabel: "Seuil d'alerte",
    });
    if (!thresholdParsed.ok) {
      errors.push({ row: i + 1, error: thresholdParsed.error });
      continue;
    }

    const initialParsed = parseStrictQuantity(rec.stock_initial ?? '', {
      allowEmpty: true,
      requirePositive: false,
      fieldLabel: 'Stock initial',
    });
    if (!initialParsed.ok) {
      errors.push({ row: i + 1, error: initialParsed.error });
      continue;
    }

    rows.push({
      reference: ref,
      designation: des,
      code_couleur: cleanTextCode(rec.code_couleur || rec.couleur || '', 60),
      categorie: cleanText(rec.categorie || '', 100),
      seuil_alerte: Math.trunc(thresholdParsed.value),
      stock_initial: initialParsed.value,
      unite: normalizeUnit(rec.unite || ''),
      departement: normalizeDepartment(rec.departement || ''),
      emplacement: cleanText(rec.emplacement || '', 120),
      remarque: cleanText(rec.remarque || '', 500),
    });
  }
  return { rows, errors };
}

type ImportMode = 'excel' | 'csv';
type ExcelPreviewTab = 'issues' | 'articles' | 'entrees' | 'sorties';

export function NeonStockImportPage() {
  const { getAuthToken, logoutCompany, showToast, navigate } = useAurora();
  const [mode, setMode] = useState<ImportMode>('excel');

  // Excel (GESTION.xlsm) state
  const [parsing, setParsing] = useState(false);
  const [workbookData, setWorkbookData] = useState<GestionWorkbookParseResult | null>(null);
  const [previewTab, setPreviewTab] = useState<ExcelPreviewTab>('articles');
  const [allowImportWithErrors, setAllowImportWithErrors] = useState(false);
  const [excelImporting, setExcelImporting] = useState(false);
  const [excelError, setExcelError] = useState<string | null>(null);
  const [excelResult, setExcelResult] = useState<WorkbookImportResult | null>(null);
  const [confirmExcelOpen, setConfirmExcelOpen] = useState(false);

  // CSV fallback mode state
  const [rawText, setRawText] = useState(
    'reference;designation;code_couleur;categorie;seuil_alerte;stock_initial;unite;departement;emplacement;remarque\n'
  );
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvError, setCsvError] = useState<string | null>(null);
  const [confirmCsvOpen, setConfirmCsvOpen] = useState(false);
  const [csvResult, setCsvResult] = useState<{ importedCount: number; errors: Array<{ row: number; error: string }> } | null>(
    null
  );

  const csvParsed = parseTabularImport(rawText);

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setParsing(true);
    setExcelError(null);
    setExcelResult(null);
    setAllowImportWithErrors(false);

    try {
      const parsed = await parseGestionWorkbookFile(file);
      setWorkbookData(parsed);
      setPreviewTab(parsed.errorCount > 0 ? 'issues' : 'articles');
      if (parsed.errorCount > 0) {
        showToast(
          `Fichier ${file.name} analysé avec ${parsed.errorCount} erreur(s) à vérifier avant import.`,
          'warning'
        );
      } else {
        showToast(
          `Fichier ${file.name} prêt : ${parsed.articles.length} article(s), ${parsed.entrees.length} entrée(s), ${parsed.sorties.length} sortie(s).`,
          'success'
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Impossible de lire ce classeur Excel.';
      setWorkbookData(null);
      setExcelError(msg);
      showToast(msg, 'error');
    } finally {
      setParsing(false);
    }
  };

  const requestExcelImport = () => {
    if (!workbookData) return;
    const totalValid =
      workbookData.articles.length + workbookData.entrees.length + workbookData.sorties.length;
    if (totalValid === 0) {
      setExcelError('Aucune ligne valide à importer.');
      showToast('Aucune ligne valide à importer.', 'warning');
      return;
    }
    if (workbookData.errorCount > 0 && !allowImportWithErrors) {
      setExcelError(
        'Corrigez les erreurs dans votre fichier ou cochez la confirmation pour importer uniquement les lignes valides.'
      );
      showToast('Veuillez d’abord confirmer l’import malgré les erreurs détectées.', 'warning');
      setPreviewTab('issues');
      return;
    }
    setConfirmExcelOpen(true);
  };

  const executeExcelImport = async () => {
    if (!workbookData) return;
    setExcelImporting(true);
    setExcelError(null);
    setExcelResult(null);
    const toastId = showToast('Import Excel transactionnel en cours...', 'loading');

    const res = await postStockWorkbookImport(
      getAuthToken(),
      {
        articles: workbookData.articles.map((a) => ({
          reference: a.reference,
          code_couleur: a.code_couleur,
          designation: a.designation,
          categorie: a.categorie,
          seuil_alerte: a.seuil_alerte,
          stock_initial: a.stock_initial,
          unite: a.unite,
          departement: a.departement,
          emplacement: a.emplacement,
          remarque: a.remarque,
        })),
        entrees: workbookData.entrees.map((m) => ({
          reference: m.reference,
          type: 'entree',
          quantite: m.quantite,
          date_mouvement: m.date_mouvement,
          remarque: m.remarque,
        })),
        sorties: workbookData.sorties.map((m) => ({
          reference: m.reference,
          type: 'sortie',
          quantite: m.quantite,
          date_mouvement: m.date_mouvement,
          remarque: m.remarque,
        })),
      },
      logoutCompany
    );

    setExcelImporting(false);
    setConfirmExcelOpen(false);
    if (!res.ok) {
      setExcelError(res.error.message);
      showToast(res.error.message, 'error', { id: toastId });
      return;
    }

    setExcelResult(res.data);
    const totalImported = res.data.articlesCount + res.data.entreesInserted + res.data.sortiesInserted;
    const totalSkipped =
      res.data.entreesSkipped +
      res.data.sortiesSkipped +
      workbookData.ignoredMovementRowsWithoutRef.entrees +
      workbookData.ignoredMovementRowsWithoutRef.sorties;
    const errorCount = workbookData.errorCount;
    showToast(
      `Import terminé : ${totalImported} importé(s), ${totalSkipped} ignoré(s), ${errorCount} erreur(s).`,
      errorCount > 0 ? 'warning' : 'success',
      { id: toastId }
    );
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    setRawText(text);
    setCsvResult(null);
    setCsvError(null);
  };

  const requestCsvImport = () => {
    if (csvParsed.errors.length > 0) {
      const msg = `Ligne ${csvParsed.errors[0].row} : ${csvParsed.errors[0].error}`;
      setCsvError(msg);
      showToast(msg, 'error');
      return;
    }
    if (csvParsed.rows.length === 0) {
      const msg = 'Aucune ligne valide détectée. Vérifiez les colonnes reference et designation.';
      setCsvError(msg);
      showToast(msg, 'warning');
      return;
    }
    setConfirmCsvOpen(true);
  };

  const executeCsvImport = async () => {
    setCsvImporting(true);
    setCsvError(null);
    setCsvResult(null);
    const toastId = showToast('Import CSV en cours...', 'loading');
    const res = await postStockImport(getAuthToken(), csvParsed.rows, logoutCompany);
    setCsvImporting(false);
    setConfirmCsvOpen(false);
    if (!res.ok) {
      setCsvError(res.error.message);
      showToast(res.error.message, 'error', { id: toastId });
      return;
    }
    setCsvResult(res.data);
    const errCount = res.data.errors.length;
    showToast(
      `Import CSV terminé : ${res.data.importedCount} importé(s), ${errCount} erreur(s).`,
      errCount > 0 ? 'warning' : 'success',
      { id: toastId }
    );
  };

  const totalExcelValid = workbookData
    ? workbookData.articles.length + workbookData.entrees.length + workbookData.sorties.length
    : 0;

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      <StockSubNav activePath="/stock/import-excel" />
      <div className="p-6 max-w-6xl space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-5 h-5 text-[var(--aurora-primary)]" />
              Import Excel vers Neon
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Lecture de <span className="font-semibold">GESTION.xlsm</span> (.xlsm, .xlsx, .xls) avec nettoyage
              automatique, aperçu des erreurs, import transactionnel par lots (entrées avant sorties) et prévention des doublons.
            </p>
          </div>
          <div className="flex items-center rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] p-1 text-xs">
            <button
              type="button"
              onClick={() => setMode('excel')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                mode === 'excel'
                  ? 'bg-[var(--aurora-primary)] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Classeur Excel (.xlsm)
            </button>
            <button
              type="button"
              onClick={() => setMode('csv')}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                mode === 'csv'
                  ? 'bg-[var(--aurora-primary)] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              CSV / Texte tabulé
            </button>
          </div>
        </div>

        <Can
          I="adjust_stock"
          a="products"
          fallback={
            <StockEmptyState
              title="Permission insuffisante"
              description="La permission products:adjust_stock est requise pour importer des articles et mouvements."
            />
          }
        >
          {mode === 'excel' ? (
            <div className="space-y-5">
              <div className="p-5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1 text-xs">
                    <div className="font-bold text-slate-900 dark:text-white">
                      Charger le classeur GESTION.xlsm
                    </div>
                    <p className="text-slate-500">
                      Feuilles lues : <span className="font-medium">LISTE DES ARTICLES</span> (en-tête « Référence Article » &amp; « Stock initial »),{' '}
                      <span className="font-medium">ENTREES</span>, <span className="font-medium">SORTIES</span> et{' '}
                      <span className="font-medium">INVENTAIRE</span> (colonne « Emplacement »).
                    </p>
                  </div>
                  <label className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold cursor-pointer hover:opacity-95 shrink-0">
                    <Upload className="w-4 h-4" />
                    {parsing ? 'Analyse en cours...' : workbookData ? 'Changer de fichier' : 'Choisir GESTION.xlsm'}
                    <input
                      type="file"
                      accept=".xlsm,.xlsx,.xls"
                      disabled={parsing || excelImporting}
                      onChange={handleExcelFileChange}
                      className="hidden"
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-x-6 gap-y-1 text-[11px] text-slate-500 pt-2 border-t border-[var(--aurora-border)]">
                  <span>• Références et codes nettoyés en texte</span>
                  <span>• Unités : Pcs/pcs/Pc → Pcs · variantes Mètres → Mètres</span>
                  <span>• Départements : Cuisne/cuisine → Cuisine · C outure → Couture</span>
                  <span>• Quantités texte (« 462.8 ») converties, valeurs invalides refusées</span>
                </div>
              </div>

              {excelError && <StockErrorBanner message={excelError} />}

              {excelResult && (
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-900/20 dark:border-emerald-800 space-y-2 text-xs">
                  <div className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" />
                    Import transactionnel réussi ({excelResult.batchCount} lot(s) exécuté(s))
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
                    <div className="p-3 rounded-lg bg-white/80 dark:bg-slate-900/40 border border-emerald-200/70 dark:border-emerald-800/60">
                      <div className="text-[11px] text-slate-500">Articles créés / mis à jour</div>
                      <div className="text-lg font-bold tabular-nums text-slate-900 dark:text-white">
                        {excelResult.articlesCount}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-white/80 dark:bg-slate-900/40 border border-emerald-200/70 dark:border-emerald-800/60">
                      <div className="text-[11px] text-slate-500">Entrées</div>
                      <div className="text-lg font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {excelResult.entreesInserted} importée(s)
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {excelResult.entreesSkipped} doublon(s) ignoré(s)
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-white/80 dark:bg-slate-900/40 border border-emerald-200/70 dark:border-emerald-800/60">
                      <div className="text-[11px] text-slate-500">Sorties</div>
                      <div className="text-lg font-bold tabular-nums text-rose-700 dark:text-rose-400">
                        {excelResult.sortiesInserted} importée(s)
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {excelResult.sortiesSkipped} doublon(s) ignoré(s)
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-white/80 dark:bg-slate-900/40 border border-amber-200/70 dark:border-amber-800/60">
                      <div className="text-[11px] text-slate-500">Erreurs détectées</div>
                      <div className="text-lg font-bold tabular-nums text-amber-700 dark:text-amber-400">
                        {workbookData ? workbookData.errorCount : 0}
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {workbookData
                          ? workbookData.ignoredMovementRowsWithoutRef.entrees +
                            workbookData.ignoredMovementRowsWithoutRef.sorties
                          : 0}{' '}
                        ligne(s) sans réf. ignorée(s)
                      </div>
                    </div>
                  </div>
                  {workbookData && workbookData.issues.filter((i) => i.severity === 'error').length > 0 && (
                    <div className="pt-2 border-t border-emerald-200/70 dark:border-emerald-800/60 space-y-1">
                      <div className="text-[11px] font-bold text-rose-700 dark:text-rose-300">
                        Détail des erreurs exclues (numéros de ligne) :
                      </div>
                      <ul className="list-disc pl-5 text-[11px] text-rose-700 dark:text-rose-300 space-y-0.5 max-h-40 overflow-y-auto">
                        {workbookData.issues
                          .filter((i) => i.severity === 'error')
                          .map((issue, idx) => (
                            <li key={`sum-${issue.sheet}-${issue.row}-${idx}`}>
                              [{issue.sheet}] Ligne {issue.row > 0 ? issue.row : '—'} : {issue.message}
                            </li>
                          ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {parsing && <StockLoadingState label="Lecture et nettoyage du classeur Excel..." />}

              {!parsing && !workbookData && (
                <StockEmptyState
                  title="Aucun fichier Excel chargé"
                  description="Sélectionnez GESTION.xlsm (ou un fichier .xlsx / .xls compatible) pour visualiser l'aperçu nettoyé et les éventuelles erreurs avant validation."
                />
              )}

              {!parsing && workbookData && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)]">
                      <div className="text-[11px] text-slate-500">
                        {workbookData.detectedSheets.articles || 'LISTE DES ARTICLES (absente)'}
                      </div>
                      <div className="text-lg font-bold tabular-nums mt-0.5">
                        {workbookData.articles.length} article(s)
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {workbookData.cleanedStats.unitsNormalized} unité(s) · {workbookData.cleanedStats.departmentsNormalized} dép. corrigé(s)
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)]">
                      <div className="text-[11px] text-slate-500">
                        {workbookData.detectedSheets.entrees || 'ENTREES (absente)'}
                      </div>
                      <div className="text-lg font-bold tabular-nums text-emerald-600 mt-0.5">
                        {workbookData.entrees.length} entrée(s)
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {workbookData.ignoredMovementRowsWithoutRef.entrees} ignorée(s) sans réf.
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)]">
                      <div className="text-[11px] text-slate-500">
                        {workbookData.detectedSheets.sorties || 'SORTIES (absente)'}
                      </div>
                      <div className="text-lg font-bold tabular-nums text-rose-600 mt-0.5">
                        {workbookData.sorties.length} sortie(s)
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {workbookData.ignoredMovementRowsWithoutRef.sorties} ignorée(s) sans réf.
                      </div>
                    </div>
                    <div className="p-3.5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)]">
                      <div className="text-[11px] text-slate-500">
                        {workbookData.detectedSheets.inventaire || 'INVENTAIRE (absente)'}
                      </div>
                      <div className="text-lg font-bold tabular-nums mt-0.5">
                        {workbookData.emplacementsCount} emplacement(s)
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {workbookData.emplacementsEnrichedCount} article(s) enrichi(s)
                      </div>
                    </div>
                  </div>

                  <div className="border border-[var(--aurora-border)] rounded-xl overflow-hidden">
                    <div className="px-4 py-2.5 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => setPreviewTab('issues')}
                          className={`px-3 py-1.5 rounded-lg font-semibold ${
                            previewTab === 'issues'
                              ? workbookData.errorCount > 0
                                ? 'bg-rose-600 text-white'
                                : 'bg-[var(--aurora-primary)] text-white'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                          }`}
                        >
                          Erreurs &amp; Alertes ({workbookData.errorCount} err. / {workbookData.warningCount} av.)
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewTab('articles')}
                          className={`px-3 py-1.5 rounded-lg font-semibold ${
                            previewTab === 'articles'
                              ? 'bg-[var(--aurora-primary)] text-white'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                          }`}
                        >
                          Articles ({workbookData.articles.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewTab('entrees')}
                          className={`px-3 py-1.5 rounded-lg font-semibold ${
                            previewTab === 'entrees'
                              ? 'bg-emerald-600 text-white'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                          }`}
                        >
                          Entrées ({workbookData.entrees.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setPreviewTab('sorties')}
                          className={`px-3 py-1.5 rounded-lg font-semibold ${
                            previewTab === 'sorties'
                              ? 'bg-rose-600 text-white'
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                          }`}
                        >
                          Sorties ({workbookData.sorties.length})
                        </button>
                      </div>
                      <span className="text-[11px] text-slate-500">{workbookData.fileName}</span>
                    </div>

                    <div className="overflow-x-auto max-h-96">
                      {previewTab === 'issues' && (
                        workbookData.issues.length === 0 ? (
                          <div className="p-8 text-center text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-2">
                            <CheckCircle2 className="w-4 h-4" />
                            Aucune erreur ni avertissement détecté. Le classeur est prêt à être importé.
                          </div>
                        ) : (
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 bg-[var(--aurora-surface-subtle)] border-b border-[var(--aurora-border)] text-slate-500 font-semibold">
                              <tr>
                                <th className="py-2.5 px-4">Type</th>
                                <th className="py-2.5 px-4">Feuille</th>
                                <th className="py-2.5 px-4">Ligne</th>
                                <th className="py-2.5 px-4">Message</th>
                                <th className="py-2.5 px-4">Valeur brute</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--aurora-border)]">
                              {workbookData.issues.slice(0, PREVIEW_ROWS_LIMIT).map((issue, idx) => (
                                <tr key={`${issue.sheet}-${issue.row}-${idx}`}>
                                  <td className="py-2.5 px-4 font-semibold whitespace-nowrap">
                                    <span
                                      className={
                                        issue.severity === 'error'
                                          ? 'text-rose-600 dark:text-rose-400'
                                          : 'text-amber-600 dark:text-amber-400'
                                      }
                                    >
                                      {issue.severity === 'error' ? 'Erreur' : 'Alerte'}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-4 whitespace-nowrap">{issue.sheet}</td>
                                  <td className="py-2.5 px-4 tabular-nums whitespace-nowrap">
                                    {issue.row > 0 ? issue.row : '—'}
                                  </td>
                                  <td className="py-2.5 px-4">{issue.message}</td>
                                  <td className="py-2.5 px-4 font-mono-num text-slate-500">
                                    {issue.rawValue || '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )
                      )}

                      {previewTab === 'articles' && (
                        workbookData.articles.length === 0 ? (
                          <div className="p-8 text-center text-xs text-slate-500">Aucun article valide extrait.</div>
                        ) : (
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 bg-[var(--aurora-surface-subtle)] border-b border-[var(--aurora-border)] text-slate-500 font-semibold">
                              <tr>
                                <th className="py-2.5 px-3">Ligne</th>
                                <th className="py-2.5 px-3">Référence</th>
                                <th className="py-2.5 px-3">Désignation</th>
                                <th className="py-2.5 px-3 text-right">Stock init.</th>
                                <th className="py-2.5 px-3">Unité</th>
                                <th className="py-2.5 px-3">Département</th>
                                <th className="py-2.5 px-3">Emplacement</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--aurora-border)]">
                              {workbookData.articles.slice(0, PREVIEW_ROWS_LIMIT).map((a) => (
                                <tr key={`${a.reference}-${a.row}`}>
                                  <td className="py-2 px-3 tabular-nums text-slate-500">{a.row}</td>
                                  <td className="py-2 px-3 font-mono-num font-bold text-[var(--aurora-primary)] whitespace-nowrap">
                                    {a.reference}
                                  </td>
                                  <td className="py-2 px-3">{a.designation}</td>
                                  <td className="py-2 px-3 text-right tabular-nums">{a.stock_initial}</td>
                                  <td className="py-2 px-3 whitespace-nowrap">
                                    <span>{a.unite || '—'}</span>
                                    {a.unitNormalizedFrom && (
                                      <span className="ml-1.5 text-[10px] text-amber-600 dark:text-amber-400">
                                        ({a.unitNormalizedFrom})
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 whitespace-nowrap">
                                    <span>{a.departement || '—'}</span>
                                    {a.departmentNormalizedFrom && (
                                      <span className="ml-1.5 text-[10px] text-amber-600 dark:text-amber-400">
                                        ({a.departmentNormalizedFrom})
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2 px-3 whitespace-nowrap">
                                    <span>{a.emplacement || '—'}</span>
                                    {a.emplacementFromInventaire && (
                                      <span className="ml-1.5 text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold">
                                        INV.
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )
                      )}

                      {(previewTab === 'entrees' || previewTab === 'sorties') && (() => {
                        const rows = previewTab === 'entrees' ? workbookData.entrees : workbookData.sorties;
                        const isEntry = previewTab === 'entrees';
                        if (rows.length === 0) {
                          return (
                            <div className="p-8 text-center text-xs text-slate-500">
                              {isEntry ? 'Aucune entrée valide extraite.' : 'Aucune sortie valide extraite.'}
                            </div>
                          );
                        }
                        return (
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 bg-[var(--aurora-surface-subtle)] border-b border-[var(--aurora-border)] text-slate-500 font-semibold">
                              <tr>
                                <th className="py-2.5 px-4">Ligne</th>
                                <th className="py-2.5 px-4">Date</th>
                                <th className="py-2.5 px-4">Référence</th>
                                <th className="py-2.5 px-4 text-right">Quantité</th>
                                <th className="py-2.5 px-4">Remarque</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--aurora-border)]">
                              {rows.slice(0, PREVIEW_ROWS_LIMIT).map((m, idx) => (
                                <tr key={`${m.sheet}-${m.row}-${idx}`}>
                                  <td className="py-2 px-4 tabular-nums text-slate-500">{m.row}</td>
                                  <td className="py-2 px-4 font-mono-num whitespace-nowrap">
                                    {formatDateDisplay(m.date_mouvement)}
                                  </td>
                                  <td className="py-2 px-4 font-mono-num font-bold text-[var(--aurora-primary)] whitespace-nowrap">
                                    {m.reference}
                                  </td>
                                  <td
                                    className={`py-2 px-4 text-right tabular-nums font-bold whitespace-nowrap ${
                                      isEntry ? 'text-emerald-600' : 'text-rose-600'
                                    }`}
                                  >
                                    {isEntry ? '+' : '−'}
                                    {m.quantite}
                                  </td>
                                  <td className="py-2 px-4 text-slate-600 dark:text-slate-300">
                                    {m.remarque || '—'}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1 text-xs">
                      {workbookData.errorCount > 0 ? (
                        <label className="inline-flex items-center gap-2 font-medium text-rose-700 dark:text-rose-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={allowImportWithErrors}
                            onChange={(e) => setAllowImportWithErrors(e.target.checked)}
                            className="rounded border-rose-400"
                          />
                          J'ai vérifié les {workbookData.errorCount} erreur(s) et je confirme l'import des lignes valides uniquement.
                        </label>
                      ) : (
                        <span className="text-slate-600 dark:text-slate-300">
                          Prêt à importer dans une transaction unique : articles, puis entrées, puis sorties (anti-doublon actif).
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate('/stock/inventaire')}
                        className="px-4 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold"
                      >
                        Voir l'inventaire
                      </button>
                      <button
                        type="button"
                        disabled={
                          excelImporting ||
                          totalExcelValid === 0 ||
                          (workbookData.errorCount > 0 && !allowImportWithErrors)
                        }
                        onClick={requestExcelImport}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold disabled:opacity-50"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {excelImporting
                          ? 'Import transactionnel...'
                          : `Valider et importer (${workbookData.articles.length} art., ${workbookData.entrees.length} entr., ${workbookData.sorties.length} sort.)`}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="p-5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <Upload className="w-3.5 h-3.5" />
                  Choisir un fichier CSV / TSV
                  <input type="file" accept=".csv,.tsv,.txt" onChange={handleCsvFileChange} className="hidden" />
                </label>
                <span className="text-xs text-slate-500 tabular-nums">
                  {csvParsed.rows.length} ligne(s) valide(s) · {csvParsed.errors.length} erreur(s)
                </span>
              </div>

              <textarea
                rows={8}
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  setCsvError(null);
                }}
                className="w-full p-3 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] font-mono-num text-xs outline-none"
              />

              {csvError && <StockErrorBanner message={csvError} />}

              {csvResult && (
                <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50 dark:bg-emerald-900/20 text-xs space-y-2">
                  <div className="font-bold text-emerald-700 dark:text-emerald-300">
                    {csvResult.importedCount} article(s) créé(s) ou mis à jour dans Neon PostgreSQL.
                  </div>
                  {csvResult.errors.length > 0 && (
                    <ul className="list-disc pl-5 text-rose-700 dark:text-rose-300 space-y-0.5">
                      {csvResult.errors.map((err) => (
                        <li key={err.row}>
                          Ligne {err.row} : {err.error}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => navigate('/stock/articles')}
                  className="px-4 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
                >
                  Voir les articles
                </button>
                <button
                  type="button"
                  disabled={csvImporting || csvParsed.rows.length === 0 || csvParsed.errors.length > 0}
                  onClick={requestCsvImport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold disabled:opacity-50"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {csvImporting ? 'Import en cours...' : `Importer ${csvParsed.rows.length} article(s)`}
                </button>
              </div>
            </div>
          )}
        </Can>

        <ConfirmDialog
          open={Boolean(workbookData && confirmExcelOpen)}
          title="Confirmer l’import Excel"
          description={
            workbookData ? (
              <div className="space-y-1.5">
                <p>
                  Vous êtes sur le point d’importer dans votre base de données :
                </p>
                <ul className="list-disc pl-5 space-y-0.5 font-medium text-slate-800 dark:text-slate-100">
                  <li>{workbookData.articles.length} article(s)</li>
                  <li>{workbookData.entrees.length} entrée(s) de stock</li>
                  <li>{workbookData.sorties.length} sortie(s) de stock</li>
                </ul>
                {workbookData.errorCount > 0 && (
                  <p className="text-amber-700 dark:text-amber-300 font-medium">
                    {workbookData.errorCount} ligne(s) en erreur seront exclues de l’import.
                  </p>
                )}
              </div>
            ) : null
          }
          confirmLabel="Lancer l’import"
          tone={workbookData && workbookData.errorCount > 0 ? 'warning' : 'primary'}
          icon="upload"
          loading={excelImporting}
          onCancel={() => setConfirmExcelOpen(false)}
          onConfirm={() => void executeExcelImport()}
        />

        <ConfirmDialog
          open={confirmCsvOpen}
          title="Confirmer l’import CSV"
          description={
            <p>
              Voulez-vous importer <strong className="text-slate-900 dark:text-white">{csvParsed.rows.length} article(s)</strong> dans votre catalogue Neon ? Les références existantes seront mises à jour.
            </p>
          }
          confirmLabel="Importer"
          tone="primary"
          icon="upload"
          loading={csvImporting}
          onCancel={() => setConfirmCsvOpen(false)}
          onConfirm={() => void executeCsvImport()}
        />
      </div>
    </div>
  );
}
