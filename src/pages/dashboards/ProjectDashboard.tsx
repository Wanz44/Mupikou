import React, { useState } from 'react';
import { FolderKanban, CheckCircle2, Hourglass, Plus, Calendar, MoreHorizontal } from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';

export function ProjectDashboard() {
  const { projects, addProject, navigate, showToast, tr } = useAurora();
  const [month, setMonth] = useState('December');
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState('');
  const [newLead, setNewLead] = useState('Elena Brooks');

  const runningCount = projects.filter((p) => p.status === 'Running').length + 5;
  const completedCount = projects.filter((p) => p.status === 'Completed').length + 23;
  const dueSoonCount = projects.filter((p) => p.status === 'Due Soon').length + 22;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    addProject({
      name: newName.trim(),
      client: 'Enterprise Workspace',
      lead: newLead,
      progress: 15,
      status: 'Running',
      deadline: 'Jan 25, 2027',
      budget: 42000,
      tasksTotal: 20,
      tasksDone: 3,
    });
    setNewName('');
    setShowAdd(false);
    showToast(
      tr(
        'Project added locally (pending server sync).',
        'Projet ajouté localement (en attente de synchronisation serveur).',
        'Proyecto añadido localmente.',
        'Projekt lokal hinzugefügt.'
      ),
      'warning'
    );
  };

  const timelineBars = [
    { label: tr('Storefront v3', 'Boutique v3', 'Tienda v3', 'Shop v3'), start: 8, width: 42, color: 'bg-blue-500' },
    { label: tr('Warehouse Sync', 'Sync Entrepôt', 'Sinc. Almacén', 'Lagersync'), start: 22, width: 48, color: 'bg-emerald-500' },
    { label: tr('CRM Lead Engine', 'Moteur Prospects CRM', 'Motor Leads CRM', 'CRM-Lead-Engine'), start: 12, width: 35, color: 'bg-indigo-500' },
    { label: tr('Payroll Portal', 'Portail Paie', 'Portal Nómina', 'Lohnportal'), start: 35, width: 52, color: 'bg-amber-500' },
    { label: tr('Mobile Checkout', 'Paiement Mobile', 'Pago Móvil', 'Mobiler Checkout'), start: 18, width: 60, color: 'bg-sky-500' },
  ];

  return (
    <div className="w-full">
      {/* Top 3 KPI Strip */}
      <div className="grid grid-cols-1 md:grid-cols-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
        <div className="p-6 border-b md:border-b-0 md:border-r border-[var(--aurora-border)] flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 flex items-center justify-center shrink-0">
            <FolderKanban className="w-5 h-5" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {tr('Running', 'En cours', 'En curso', 'Laufend')} : {runningCount}
            </div>
            <div className="flex items-center gap-2 mt-1 text-xs">
              <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                {tr('2 less', '2 de moins', '2 menos', '2 weniger')}
              </span>
              <span className="text-slate-500 dark:text-slate-400">{tr('than last month', 'que le mois dernier', 'que el mes pasado', 'als letzten Monat')}</span>
            </div>
          </div>
        </div>

        <div className="p-6 border-b md:border-b-0 md:border-r border-[var(--aurora-border)] flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {tr('Completed', 'Terminés', 'Completados', 'Abgeschlossen')} : {completedCount}
            </div>
            <div className="flex items-center gap-2 mt-1 text-xs">
              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 font-semibold">
                {tr('5 more', '5 de plus', '5 más', '5 mehr')}
              </span>
              <span className="text-slate-500 dark:text-slate-400">{tr('than last week', 'que la semaine dernière', 'que la semana pasada', 'als letzte Woche')}</span>
            </div>
          </div>
        </div>

        <div className="p-6 flex items-center gap-4">
          <div className="w-11 h-11 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-600 flex items-center justify-center shrink-0">
            <Hourglass className="w-5 h-5" />
          </div>
          <div>
            <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
              {tr('Due Soon', 'Échéance proche', 'Por vencer', 'Bald fällig')} : {dueSoonCount}
            </div>
            <div className="flex items-center gap-2 mt-1 text-xs">
              <span className="text-slate-500 dark:text-slate-400">{tr('Deadline :', 'Échéance :', 'Fecha límite :', 'Frist :')}</span>
              <span className="font-semibold text-amber-600">03 Mar</span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Split: Project Timeline + Project Deadlines */}
      <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
        <section className="lg:col-span-8 p-6 border-b lg:border-b-0 lg:border-r border-[var(--aurora-border)] space-y-5">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">{tr('Project timeline', 'Chronologie des projets', 'Línea temporal del proyecto', 'Projekt-Zeitplan')}</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Status of completion for all projects', 'État d’avancement de tous les projets', 'Estado de avance de los proyectos', 'Fortschritt aller Projekte')}</p>
            </div>
            <select
              aria-label="Timeline month"
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              className="rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
            >
              <option value="December">{tr('December', 'Décembre', 'Diciembre', 'Dezember')}</option>
              <option value="January">{tr('January', 'Janvier', 'Enero', 'Januar')}</option>
              <option value="February">{tr('February', 'Février', 'Febrero', 'Februar')}</option>
            </select>
          </div>

          <div className="border border-[var(--aurora-border)] rounded-xl overflow-hidden">
            <div className="grid grid-cols-12 bg-[var(--aurora-surface-subtle)] border-b border-[var(--aurora-border)] px-4 py-2.5 text-xs font-semibold text-slate-500">
              <div className="col-span-4">{tr('Project', 'Projet', 'Proyecto', 'Projekt')}</div>
              <div className="col-span-8 flex justify-between px-2 tabular-nums">
                <span>{tr('W1', 'S1', 'S1', 'W1')}</span>
                <span>{tr('W2', 'S2', 'S2', 'W2')}</span>
                <span>{tr('W3', 'S3', 'S3', 'W3')}</span>
                <span>{tr('W4', 'S4', 'S4', 'W4')}</span>
              </div>
            </div>
            <div className="divide-y divide-[var(--aurora-border)]">
              {timelineBars.map((bar) => (
                <div key={bar.label} className="grid grid-cols-12 items-center px-4 py-3.5">
                  <div className="col-span-4 text-xs font-semibold text-slate-800 dark:text-slate-200 truncate pr-2">
                    {bar.label}
                  </div>
                  <div className="col-span-8 relative h-6 bg-slate-100/70 dark:bg-slate-800/50 rounded-md overflow-hidden">
                    <div
                      className={`absolute top-1 bottom-1 rounded-full ${bar.color}`}
                      style={{ left: `${bar.start}%`, width: `${bar.width}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="lg:col-span-4 p-6 space-y-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{tr('Project deadlines', 'Échéances des projets', 'Plazos del proyecto', 'Projektfristen')}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Status of completion for all tasks', 'État d’achèvement de toutes les tâches', 'Estado de tareas', 'Status aller Aufgaben')}</p>
          </div>

          <div className="flex justify-center py-2">
            <div className="relative w-40 h-40">
              <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90">
                <circle cx="80" cy="80" r="66" fill="none" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeWidth="10" />
                <circle cx="80" cy="80" r="66" fill="none" stroke="#3B82F6" strokeWidth="10" strokeDasharray="280 420" strokeLinecap="round" />
                <circle cx="80" cy="80" r="50" fill="none" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeWidth="10" />
                <circle cx="80" cy="80" r="50" fill="none" stroke="#10B981" strokeWidth="10" strokeDasharray="190 320" strokeLinecap="round" />
                <circle cx="80" cy="80" r="34" fill="none" stroke="currentColor" className="text-slate-100 dark:text-slate-800" strokeWidth="10" />
                <circle cx="80" cy="80" r="34" fill="none" stroke="#F59E0B" strokeWidth="10" strokeDasharray="110 220" strokeLinecap="round" />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                23
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl bg-[var(--aurora-surface-subtle)] p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">{tr('Complete on deadline: 14', 'Terminés à temps : 14', 'A tiempo: 14', 'Fristgerecht: 14')}</div>
                <div className="flex items-center gap-2 mt-1 text-xs">
                  <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-semibold">-18%</span>
                  <span className="text-slate-500">{tr('than previous 17 projects', 'par rapport aux 17 précédents', 'vs 17 anteriores', 'als vorherige 17')}</span>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[var(--aurora-surface-subtle)] p-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white">{tr('Complete after deadline: 6', 'Terminés hors délai : 6', 'Con retraso: 6', 'Nach Frist: 6')}</div>
                <div className="flex items-center gap-2 mt-1 text-xs">
                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 font-semibold">+20%</span>
                  <span className="text-slate-500">{tr('than previous 5 projects', 'par rapport aux 5 précédents', 'vs 5 anteriores', 'als vorherige 5')}</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Bottom Split: Product Roadmap + Scheduled Meetings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 bg-[var(--aurora-surface)]">
        <section className="lg:col-span-8 p-6 border-b lg:border-b-0 lg:border-r border-[var(--aurora-border)] space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{tr('Product roadmap', 'Feuille de route produit', 'Hoja de ruta', 'Produkt-Roadmap')}</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Status of completion for all tasks', 'État d’avancement de toutes les tâches', 'Estado de tareas', 'Aufgabenstatus')}</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAdd((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)] text-xs font-semibold hover:opacity-90"
              >
                <Plus className="w-3.5 h-3.5" /> {tr('Add new', 'Ajouter', 'Añadir', 'Neu')}
              </button>
              <button
                type="button"
                onClick={() => navigate('/apps/project/list')}
                aria-label="More project options"
                className="p-1.5 text-slate-400 hover:text-slate-700"
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>
            </div>
          </div>

          {showAdd && (
            <form onSubmit={handleAdd} className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap gap-3">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={tr('New roadmap initiative...', 'Nouveau projet ou initiative...', 'Nueva iniciativa...', 'Neues Projekt...')}
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs outline-none"
              />
              <input
                type="text"
                value={newLead}
                onChange={(e) => setNewLead(e.target.value)}
                placeholder={tr('Project lead', 'Responsable', 'Líder', 'Projektleiter')}
                className="w-40 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs outline-none"
              />
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                {tr('Create', 'Créer', 'Crear', 'Erstellen')}
              </button>
            </form>
          )}

          <div className="divide-y divide-[var(--aurora-border)]">
            {projects.map((p) => (
              <div key={p.id} className="py-3.5 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{p.name}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {tr('Lead', 'Resp.', 'Líder', 'Leiter')}: {p.lead} · {tr('Due', 'Échéance', 'Vence', 'Frist')} {p.deadline} · {p.tasksDone}/{p.tasksTotal} {tr('tasks', 'tâches', 'tareas', 'Aufgaben')}
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="w-32 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--aurora-primary)]"
                      style={{ width: `${p.progress}%` }}
                    />
                  </div>
                  <span className="text-xs font-semibold tabular-nums w-10 text-right">{p.progress}%</span>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-4 p-6 space-y-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">{tr('Scheduled meetings', 'Réunions planifiées', 'Reuniones programadas', 'Geplante Termine')}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Track progress for scheduled meetings', 'Suivez vos prochaines réunions d’équipe', 'Seguimiento de reuniones', 'Termine im Blick behalten')}</p>
          </div>
          <div className="space-y-3">
            {[
              { title: tr('Q4 Design Critique', 'Revue Design T4', 'Revisión Diseño T4', 'Q4 Design-Review'), time: '10:30 – 11:15', attendees: 6 },
              { title: tr('Supply Chain Sync', 'Point Chaîne Logistique', 'Sinc. Logística', 'Supply-Chain-Sync'), time: '13:00 – 13:45', attendees: 4 },
              { title: tr('Sprint 24 Retrospective', 'Rétrospective Sprint 24', 'Retrospectiva Sprint 24', 'Sprint 24 Retrospektive'), time: '16:00 – 17:00', attendees: 9 },
            ].map((m) => (
              <div key={m.title} className="p-3.5 rounded-xl border border-[var(--aurora-border)] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)] flex items-center justify-center">
                    <Calendar className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">{m.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{m.time}</div>
                  </div>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">{m.attendees} {tr('joined', 'participants', 'asistentes', 'Teilnehmer')}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
