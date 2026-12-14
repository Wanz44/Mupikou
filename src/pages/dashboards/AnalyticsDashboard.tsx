import React, { useState } from 'react';
import { DualLineComparisonChart, MarketShareDonut } from '../../components/charts/AuroraCharts';
import { useAurora } from '../../context/AuroraContext';

const ANALYTICS_SERIES: Record<string, { labelsEn: string[]; labelsFr: string[]; sessions: number[]; bounce: number[] }> = {
  '7D': {
    labelsEn: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    labelsFr: ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'],
    sessions: [18400, 21200, 24900, 22400, 28600, 19800, 23100],
    bounce: [14200, 15800, 17900, 16500, 19200, 15000, 16900],
  },
  '30D': {
    labelsEn: ['W1', 'W2', 'W3', 'W4', 'W5', 'W6', 'W7'],
    labelsFr: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7'],
    sessions: [82000, 91000, 88000, 104000, 112000, 108000, 126000],
    bounce: [61000, 65000, 64000, 72000, 76000, 74000, 81000],
  },
};

export function AnalyticsDashboard() {
  const { settings, tr } = useAurora();
  const [range, setRange] = useState<'7D' | '30D'>('7D');
  const series = ANALYTICS_SERIES[range];
  const labels = settings.language === 'FR' ? series.labelsFr : series.labelsEn;

  const channels = [
    { name: tr('Organic Search', 'Recherche organique', 'Búsqueda orgánica', 'Organische Suche'), pct: '42%', color: 'bg-blue-600' },
    { name: tr('Direct', 'Accès direct', 'Directo', 'Direkt'), pct: '26%', color: 'bg-emerald-500' },
    { name: tr('Referral', 'Référents', 'Referidos', 'Empfehlung'), pct: '19%', color: 'bg-sky-400' },
    { name: tr('Social', 'Réseaux sociaux', 'Social', 'Social Media'), pct: '13%', color: 'bg-slate-400' },
  ];

  return (
    <div className="w-full">
      <div className="p-6 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{tr('Analytics Overview', 'Vue d’ensemble analytique', 'Resumen analítico', 'Analyse-Übersicht')}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('Acquisition, session velocity, conversion funnels, and device telemetry', 'Acquisition, trafic des sessions, tunnels de conversion et télémétrie', 'Adquisición, sesiones y conversión', 'Akquise, Sitzungen und Konversion')}
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--aurora-surface-subtle)] border border-[var(--aurora-border)]">
          {(['7D', '30D'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                range === r
                  ? 'bg-[var(--aurora-surface)] text-[var(--aurora-primary)] shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {r === '7D'
                ? tr('Last 7 days', '7 derniers jours', 'Últimos 7 días', 'Letzte 7 Tage')
                : tr('Last 30 days', '30 derniers jours', 'Últimos 30 días', 'Letzte 30 Tage')}
            </button>
          ))}
        </div>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
        {[
          { label: tr('Total Sessions', 'Sessions totales', 'Sesiones totales', 'Sitzungen gesamt'), value: '158,420', delta: '+12.4%' },
          { label: tr('Unique Visitors', 'Visiteurs uniques', 'Visitantes únicos', 'Eindeutige Besucher'), value: '94,180', delta: '+8.1%' },
          { label: tr('Avg. Session Duration', 'Durée moy. session', 'Duración media', 'Ø Sitzungsdauer'), value: '04m 38s', delta: '+18s' },
          { label: tr('Bounce Rate', 'Taux de rebond', 'Tasa de rebote', 'Absprungrate'), value: '28.4%', delta: '-2.3%' },
        ].map((stat, idx) => (
          <div
            key={stat.label}
            className={`p-6 border-b lg:border-b-0 ${idx < 3 ? 'border-r border-[var(--aurora-border)]' : ''}`}
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{stat.label}</div>
            <div className="text-2xl font-bold text-slate-900 dark:text-white tabular-nums mt-2">{stat.value}</div>
            <div className="text-xs font-semibold text-emerald-600 mt-1 tabular-nums">{stat.delta} {tr('vs prior', 'vs période préc.', 'vs anterior', 'ggü. Vorperiode')}</div>
          </div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
        <div className="lg:col-span-8 p-6 border-b lg:border-b-0 lg:border-r border-[var(--aurora-border)] space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{tr('Traffic & Engagement', 'Trafic et engagement', 'Tráfico y participación', 'Traffic & Engagement')}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Sessions compared to engaged visits', 'Sessions totales comparées aux visites engagées', 'Sesiones frente a visitas', 'Sitzungen im Vergleich zu aktiven Besuchen')}</p>
          </div>
          <DualLineComparisonChart
            labels={labels}
            current={series.sessions}
            previous={series.bounce}
            currentLabel={tr('Total sessions', 'Sessions totales', 'Sesiones totales', 'Sitzungen')}
            previousLabel={tr('Engaged visits', 'Visites engagées', 'Visitas activas', 'Aktive Besuche')}
          />
        </div>

        <div className="lg:col-span-4 p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">{tr('Channel Attribution', 'Attribution des canaux', 'Atribución de canales', 'Kanal-Attribution')}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Share by acquisition source', 'Part par source d’acquisition', 'Cuota por fuente', 'Anteil nach Quelle')}</p>
          </div>
          <MarketShareDonut
            totalLabel="158.4K"
            subtitle={tr('Total sessions', 'Sessions totales', 'Sesiones totales', 'Sitzungen')}
            segments={[
              { label: 'Organic Search', pct: 42, color: '#2563EB' },
              { label: 'Direct', pct: 26, color: '#10B981' },
              { label: 'Referral', pct: 19, color: '#60A5FA' },
              { label: 'Social', pct: 13, color: '#94A3B8' },
            ]}
          />
          <div className="space-y-2 pt-2 text-xs">
            {channels.map((s) => (
              <div key={s.name} className="flex items-center justify-between">
                <span className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
                  <span className={`w-2.5 h-2.5 rounded-sm ${s.color}`} />
                  {s.name}
                </span>
                <span className="font-semibold tabular-nums">{s.pct}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top Landing Pages */}
      <section className="p-6 bg-[var(--aurora-surface)] space-y-4">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">{tr('Top Landing Pages', 'Pages les plus performantes', 'Páginas principales', 'Top-Zielseiten')}</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Highest-converting routes this cycle', 'Itinéraires au meilleur taux de conversion', 'Rutas con mayor conversión', 'Routen mit höchster Konversion')}</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                <th className="py-2.5 px-3">{tr('Path', 'Chemin', 'Ruta', 'Pfad')}</th>
                <th className="py-2.5 px-3 text-right">{tr('Pageviews', 'Pages vues', 'Vistas', 'Seitenaufrufe')}</th>
                <th className="py-2.5 px-3 text-right">{tr('Avg. Time', 'Temps moyen', 'Tiempo prom.', 'Ø Zeit')}</th>
                <th className="py-2.5 px-3 text-right">{tr('Conversion', 'Conversion', 'Conversión', 'Konversion')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {[
                { path: '/apps/ecommerce/customer/homepage', views: '48,210', time: '03m 45s', conv: '4.8%' },
                { path: '/apps/ecommerce/customer/products', views: '34,905', time: '05m 12s', conv: '6.2%' },
                { path: '/pages/pricing-column', views: '19,440', time: '02m 54s', conv: '7.9%' },
                { path: '/apps/hiring/candidate/jobs', views: '12,830', time: '04m 05s', conv: '5.1%' },
              ].map((row) => (
                <tr key={row.path} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-3 font-mono-num text-[var(--aurora-primary)]">{row.path}</td>
                  <td className="py-3 px-3 text-right tabular-nums">{row.views}</td>
                  <td className="py-3 px-3 text-right tabular-nums text-slate-500">{row.time}</td>
                  <td className="py-3 px-3 text-right font-semibold tabular-nums text-emerald-600">{row.conv}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
