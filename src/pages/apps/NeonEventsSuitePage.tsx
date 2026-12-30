import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Clock,
  Database,
  List,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { fetchErpList, type ErpColumnInfo } from '../../utils/erpApi';
import { NeonErpResourcePage } from './NeonErpResourcePage';

export type EventsSuiteTab = 'calendrier' | 'planificateur' | 'evenements';

interface NeonEventsSuitePageProps {
  defaultTab?: EventsSuiteTab;
}

function pickCol(columns: ErpColumnInfo[], candidates: string[]): string | null {
  for (const name of candidates) {
    if (columns.some((c) => c.name === name)) return name;
  }
  return null;
}

function parseEventDate(raw: unknown): Date | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const s = String(raw).trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(`${s}T00:00:00`) : new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
}

function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function NeonEventsSuitePage({ defaultTab = 'calendrier' }: NeonEventsSuitePageProps) {
  const { getAuthToken, navigate } = useAurora();
  const [activeTab, setActiveTab] = useState<EventsSuiteTab>(defaultTab);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableName, setTableName] = useState<string | null>(null);
  const [columns, setColumns] = useState<ErpColumnInfo[]>([]);
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [monthCursor, setMonthCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    setError(null);
    const res = await fetchErpList('evenements', { page: 1, pageSize: 100 }, getAuthToken());
    if (!res.ok) {
      setError(res.error);
      setItems([]);
      setLoading(false);
      return;
    }
    setTableName(res.data.table);
    setColumns(Array.isArray(res.data.columns) ? res.data.columns : []);
    setItems(Array.isArray(res.data.items) ? res.data.items : []);
    setLoading(false);
  }, [getAuthToken]);

  useEffect(() => {
    if (activeTab !== 'evenements') {
      void loadEvents();
    }
  }, [activeTab, loadEvents]);

  const mapping = useMemo(
    () => ({
      title: pickCol(columns, ['titre', 'title', 'nom', 'name', 'libelle', 'sujet']),
      start: pickCol(columns, ['date_debut', 'debut', 'start_date', 'start_at', 'date_evenement', 'date', 'created_at']),
      end: pickCol(columns, ['date_fin', 'fin', 'end_date', 'end_at']),
      location: pickCol(columns, ['lieu', 'location', 'salle', 'adresse']),
      type: pickCol(columns, ['type', 'categorie', 'category', 'statut', 'status']),
      description: pickCol(columns, ['description', 'details', 'notes', 'note']),
    }),
    [columns]
  );

  const parsedEvents = useMemo(() => {
    return items
      .map((row) => ({
        row,
        id: String(row.id ?? ''),
        title: mapping.title ? String(row[mapping.title] ?? 'Événement') : `Événement #${String(row.id ?? '')}`,
        start: mapping.start ? parseEventDate(row[mapping.start]) : null,
        end: mapping.end ? parseEventDate(row[mapping.end]) : null,
        location: mapping.location && row[mapping.location] ? String(row[mapping.location]) : '',
        type: mapping.type && row[mapping.type] ? String(row[mapping.type]) : '',
        description: mapping.description && row[mapping.description] ? String(row[mapping.description]) : '',
      }))
      .sort((a, b) => (a.start?.getTime() ?? 0) - (b.start?.getTime() ?? 0));
  }, [items, mapping]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, typeof parsedEvents>();
    for (const ev of parsedEvents) {
      if (!ev.start) continue;
      const key = dateKey(ev.start);
      const list = map.get(key) || [];
      list.push(ev);
      map.set(key, list);
    }
    return map;
  }, [parsedEvents]);

  const calendarCells = useMemo(() => {
    const year = monthCursor.getFullYear();
    const month = monthCursor.getMonth();
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Monday first
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ date: Date; inMonth: boolean }> = [];
    for (let i = startOffset - 1; i >= 0; i--) {
      cells.push({ date: new Date(year, month, -i), inMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ date: new Date(year, month, d), inMonth: true });
    }
    while (cells.length % 7 !== 0) {
      const next = cells.length - (startOffset + daysInMonth) + 1;
      cells.push({ date: new Date(year, month + 1, next), inMonth: false });
    }
    return cells;
  }, [monthCursor]);

  const tabs: Array<{ id: EventsSuiteTab; label: string; path: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'calendrier', label: 'Calendrier', path: '/apps/calendar', icon: Calendar },
    { id: 'planificateur', label: 'Planificateur', path: '/apps/scheduler', icon: CalendarRange },
    { id: 'evenements', label: 'Événements', path: '/apps/events', icon: List },
  ];

  const todayKey = dateKey(new Date());

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              Calendrier, Planificateur & Événements
            </h1>
            {tableName && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                <Database className="w-3 h-3" /> erp.{tableName}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Données issues en direct de Neon (schéma erp). Aucune donnée simulée.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab !== 'evenements' && (
            <>
              <button
                type="button"
                onClick={() => void loadEvents()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Actualiser
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('evenements');
                  navigate('/apps/events');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Gérer les événements
              </button>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-[var(--aurora-border)] pb-3">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                navigate(tab.path);
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[var(--aurora-primary)] text-white'
                  : 'border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'evenements' ? (
        <NeonErpResourcePage
          resource="evenements"
          title="Événements"
          subtitle="Gestion complète des événements enregistrés dans erp.evenements."
          module="dashboard"
          embedded
        />
      ) : loading ? (
        <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
          <Loader2 className="w-6 h-6 animate-spin text-[var(--aurora-primary)]" role="status" />
          <span className="text-xs font-medium">Chargement des événements depuis Neon...</span>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] py-14 px-6 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-slate-900 dark:text-white">
            Impossible de charger les événements
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">{error}</p>
          <button
            type="button"
            onClick={() => void loadEvents()}
            className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] hover:opacity-90 text-white text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Réessayer
          </button>
        </div>
      ) : activeTab === 'calendrier' ? (
        <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() =>
                setMonthCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
              }
              aria-label="Mois précédent"
              className="p-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="text-sm font-bold text-slate-900 dark:text-white capitalize">
              {monthCursor.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
            </div>
            <button
              type="button"
              onClick={() =>
                setMonthCursor((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
              }
              aria-label="Mois suivant"
              className="p-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {parsedEvents.length === 0 ? (
            <div className="py-14 px-6 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
                <Calendar className="w-5 h-5" />
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Aucune donnée</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                Aucun événement n&apos;est encore enregistré dans erp.evenements pour votre entreprise.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('evenements');
                  navigate('/apps/events');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Ajouter un événement
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <div className="min-w-[700px]">
                <div className="grid grid-cols-7 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-[11px] font-semibold uppercase text-slate-500">
                  {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => (
                    <div key={d} className="py-2 px-3 text-center">
                      {d}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 divide-x divide-y divide-[var(--aurora-border)]">
                  {calendarCells.map(({ date, inMonth }) => {
                    const key = dateKey(date);
                    const dayEvents = eventsByDay.get(key) || [];
                    const isToday = key === todayKey;
                    return (
                      <div
                        key={key}
                        className={`min-h-[104px] p-2 ${
                          inMonth
                            ? 'bg-[var(--aurora-surface)]'
                            : 'bg-[var(--aurora-surface-subtle)]/50 text-slate-400'
                        }`}
                      >
                        <div
                          className={`text-xs font-semibold mb-1.5 inline-flex items-center justify-center w-6 h-6 rounded-full ${
                            isToday ? 'bg-[var(--aurora-primary)] text-white' : ''
                          }`}
                        >
                          {date.getDate()}
                        </div>
                        <div className="space-y-1">
                          {dayEvents.map((ev) => (
                            <div
                              key={ev.id}
                              title={`${ev.title}${ev.location ? ` · ${ev.location}` : ''}`}
                              className="px-2 py-1 rounded-md bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)] text-[11px] font-medium truncate"
                            >
                              {ev.title}
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-center justify-between">
            <div className="text-sm font-bold text-slate-900 dark:text-white">
              Agenda chronologique
            </div>
            <span className="text-xs font-mono-num text-slate-500">
              {parsedEvents.length} {parsedEvents.length > 1 ? 'événements' : 'événement'}
            </span>
          </div>
          {parsedEvents.length === 0 ? (
            <div className="py-16 px-6 flex flex-col items-center justify-center text-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
                <CalendarRange className="w-5 h-5" />
              </div>
              <div className="text-sm font-semibold text-slate-900 dark:text-white">Aucune donnée</div>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md">
                Aucun événement planifié pour votre entreprise dans erp.evenements.
              </p>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('evenements');
                  navigate('/apps/events');
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                Planifier un événement
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[var(--aurora-border)]">
              {parsedEvents.map((ev) => (
                <div key={ev.id} className="p-4 sm:px-5 flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">{ev.title}</span>
                      {ev.type && (
                        <span className="px-2 py-0.5 rounded-md border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          {ev.type}
                        </span>
                      )}
                    </div>
                    {ev.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300">{ev.description}</p>
                    )}
                    <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 font-mono-num">
                        <Clock className="w-3.5 h-3.5" />
                        {ev.start
                          ? ev.start.toLocaleString('fr-FR', {
                              year: 'numeric',
                              month: 'short',
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Date non précisée'}
                        {ev.end
                          ? ` → ${ev.end.toLocaleString('fr-FR', {
                              year: 'numeric',
                              month: 'short',
                              day: '2-digit',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}`
                          : ''}
                      </span>
                      {ev.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {ev.location}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
