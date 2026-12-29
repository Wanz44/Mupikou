import React, { useState } from 'react';
import { Plus, ArrowRight, CheckCircle2, MessageSquare, Zap } from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { formatCurrency } from '../../utils/platformLogic';
import type { DealItem } from '../../utils/platformLogic';
import type { KanbanTask } from '../../data/seedData';
import { translateToken } from '../../utils/i18n';
import { Can } from '../../components/auth/Can';

export function CrmApp({ subRoute }: { subRoute: string }) {
  const { deals, moveDealStage, addDeal, navigate, showToast, settings, tr, can } = useAurora();
  const lang = settings.language;
  const [title, setTitle] = useState('');
  const [company, setCompany] = useState('');
  const [contact, setContact] = useState('');
  const [value, setValue] = useState('45000');

  const stages: DealItem['stage'][] = ['Lead', 'Qualified', 'Proposal', 'Negotiation', 'Closed Won'];

  const handleAddContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !company.trim()) return;
    addDeal({
      title: title.trim(),
      company: company.trim(),
      contact: contact.trim() || tr('Primary Contact', 'Contact principal', 'Contacto principal', 'Hauptkontakt'),
      stage: 'Lead',
      value: Number(value) || 25000,
      probability: 20,
      closeDate: '30 Jan 2027',
    });
    setTitle('');
    setCompany('');
    setContact('');
    showToast(
      tr(
        'CRM deal saved locally (pending server sync).',
        'Opportunité CRM ajoutée localement (en attente de synchronisation serveur).',
        'Oferta CRM guardada localmente.',
        'CRM-Deal lokal gespeichert.'
      ),
      'warning'
    );
    navigate('/apps/crm/deals');
  };

  const navBar = (
    <div className="px-6 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap gap-2">
      {[
        { label: tr('Deals Board', 'Tableau des affaires', 'Tablero de ofertas', 'Deal-Board'), path: '/apps/crm/deals' },
        { label: tr('Deal Details', 'Détails affaire', 'Detalles de oferta', 'Deal-Details'), path: '/apps/crm/deal-details' },
        { label: tr('Lead Details', 'Détails prospect', 'Detalles de prospecto', 'Lead-Details'), path: '/apps/crm/lead-details' },
        ...(can('create', 'clients')
          ? [{ label: tr('Add Contact', 'Ajouter contact', 'Añadir contacto', 'Kontakt hinzufügen'), path: '/apps/crm/add-contact' }]
          : []),
      ].map((t) => (
        <button
          key={t.path}
          type="button"
          onClick={() => navigate(t.path)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
            `/apps/crm/${subRoute}` === t.path ? 'bg-[var(--aurora-primary)] text-white' : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );

  if (subRoute === 'add-contact') {
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {navBar}
        <Can
          I="create"
          a="clients"
          fallback={
            <div className="p-6 text-xs text-slate-500">
              {tr('Permission clients:create required to add CRM contacts.', 'Permission clients:create requise pour créer un contact CRM.', 'Permiso requerido.', 'Berechtigung erforderlich.')}
            </div>
          }
        >
        <div className="p-6 max-w-2xl space-y-5">
          <h1 className="text-xl font-bold">{tr('Add CRM Contact & Opportunity', 'Ajouter un contact et une opportunité CRM', 'Añadir contacto y oportunidad CRM', 'CRM-Kontakt & Chance hinzufügen')}</h1>
          <form onSubmit={handleAddContact} className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Opportunity Title', 'Intitulé de l’opportunité', 'Título de la oportunidad', 'Titel der Verkaufschance')}</label>
              <input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder={tr('e.g. Regional Office Seating', 'ex. Mobilier bureau régional', 'ej. Sillas oficina regional', 'z. B. Büromöbel Regionalbüro')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Company', 'Entreprise', 'Empresa', 'Unternehmen')}</label>
                <input required value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Acme Corp" className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Contact Name', 'Nom du contact', 'Nombre del contacto', 'Kontaktname')}</label>
                <input required value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Jordan Ellis" className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Estimated Deal Value ($)', 'Valeur estimée ($)', 'Valor estimado ($)', 'Geschätzter Wert ($)')}</label>
              <input type="number" required value={value} onChange={(e) => setValue(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            </div>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">
              {tr('Save Opportunity', 'Enregistrer l’opportunité', 'Guardar oportunidad', 'Chance speichern')}
            </button>
          </form>
        </div>
        </Can>
      </div>
    );
  }

  if (subRoute === 'deal-details' || subRoute === 'lead-details') {
    const deal = deals[0];
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {navBar}
        <div className="p-6 max-w-4xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold">{subRoute === 'lead-details' ? `${tr('Lead Profile:', 'Fiche prospect :', 'Perfil del prospecto:', 'Lead-Profil:')} ${deal.contact}` : deal.title}</h1>
              <p className="text-xs text-slate-500 mt-0.5">{deal.company} · {tr('Target Close', 'Clôture visée', 'Cierre previsto', 'Zielabschluss')} {deal.closeDate}</p>
            </div>
            <div className="text-2xl font-bold tabular-nums text-[var(--aurora-primary)]">{formatCurrency(deal.value)}</div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-[var(--aurora-border)]">
              <div className="text-xs text-slate-500">{tr('Stage', 'Étape', 'Etapa', 'Phase')}</div>
              <div className="text-sm font-bold mt-1">{translateToken(deal.stage, lang)}</div>
            </div>
            <div className="p-4 rounded-xl border border-[var(--aurora-border)]">
              <div className="text-xs text-slate-500">{tr('Win Probability', 'Probabilité de succès', 'Probabilidad', 'Gewinnwahrscheinlichkeit')}</div>
              <div className="text-sm font-bold mt-1 tabular-nums">{deal.probability}%</div>
            </div>
            <div className="p-4 rounded-xl border border-[var(--aurora-border)]">
              <div className="text-xs text-slate-500">{tr('Account Owner', 'Responsable du compte', 'Propietario', 'Account-Inhaber')}</div>
              <div className="text-sm font-bold mt-1">Captain</div>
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
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold">{tr('Deals Pipeline', 'Pipeline commercial', 'Embudo de ventas', 'Vertriebspipeline')}</h1>
            <p className="text-xs text-slate-500">{tr('Advance opportunities across sales stages', 'Faites progresser les opportunités dans les étapes de vente', 'Avanza oportunidades por etapa de venta', 'Verkaufschancen durch Phasen bewegen')}</p>
          </div>
          <Can I="create" a="clients">
            <button
              type="button"
              onClick={() => navigate('/apps/crm/add-contact')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> {tr('New Deal', 'Nouvelle affaire', 'Nueva oferta', 'Neuer Deal')}
            </button>
          </Can>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {stages.map((stage) => {
            const stageDeals = deals.filter((d) => d.stage === stage);
            const stageTotal = stageDeals.reduce((s, d) => s + d.value, 0);
            return (
              <div key={stage} className="rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] p-3 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold">{translateToken(stage, lang)} ({stageDeals.length})</span>
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">{formatCurrency(stageTotal)}</span>
                </div>
                <div className="space-y-2.5">
                  {stageDeals.map((d) => {
                    const nextIdx = Math.min(stages.length - 1, stages.indexOf(stage) + 1);
                    return (
                      <div key={d.id} className="p-3 rounded-lg bg-[var(--aurora-surface)] border border-[var(--aurora-border)] space-y-2">
                        <div className="text-xs font-bold text-slate-900 dark:text-white">{d.title}</div>
                        <div className="text-[11px] text-slate-500">{d.company} · {d.contact}</div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-xs font-bold tabular-nums text-[var(--aurora-primary)]">{formatCurrency(d.value)}</span>
                          {stage !== 'Closed Won' && (
                            <Can I="update" a="clients">
                              <button
                                type="button"
                                onClick={() => {
                                  moveDealStage(d.id, stages[nextIdx]);
                                  showToast(
                                    `${d.title} → ${translateToken(stages[nextIdx], lang)} (${tr('pending sync', 'sync en attente', 'sinc. pendiente', 'Sync offen')})`,
                                    'warning'
                                  );
                                }}
                                aria-label={`${tr('Advance', 'Avancer', 'Avanzar', 'Vorwärts')} ${d.title}`}
                                className="p-1 rounded bg-slate-100 dark:bg-slate-800 hover:text-[var(--aurora-primary)]"
                              >
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </Can>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ProjectApp({ subRoute }: { subRoute: string }) {
  const { projects, addProject, navigate, showToast, tr } = useAurora();
  const [name, setName] = useState('');
  const [lead, setLead] = useState('Elena Brooks');
  const [automations, setAutomations] = useState([
    { id: 'AUT-1', titleEn: 'Notify Slack channel when milestone reaches 100%', titleFr: 'Notifier Slack lorsqu’un jalon atteint 100 %', trigger: 'Progress = 100%', enabled: true },
    { id: 'AUT-2', titleEn: 'Escalate tasks overdue by more than 48 hours', titleFr: 'Escalader les tâches en retard de plus de 48 heures', trigger: 'Due Date < Today - 2d', enabled: true },
    { id: 'AUT-3', titleEn: 'Auto-assign QA lead when task enters Review', titleFr: 'Assigner le responsable QA lors du passage en révision', trigger: 'Column = Review', enabled: false },
  ]);

  const navBar = (
    <div className="px-6 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap gap-2">
      {[
        { label: tr('Overview', 'Aperçu', 'Resumen', 'Übersicht'), path: '/apps/project' },
        { label: tr('Project List', 'Liste projets', 'Lista de proyectos', 'Projektliste'), path: '/apps/project/list' },
        { label: tr('Create Project', 'Créer un projet', 'Crear proyecto', 'Projekt erstellen'), path: '/apps/project/create' },
        { label: tr('Gantt Chart', 'Gantt', 'Diagrama Gantt', 'Gantt'), path: '/apps/project/gantt' },
        { label: tr('Timeline', 'Chronologie', 'Línea temporal', 'Zeitachse'), path: '/apps/project/timeline' },
        { label: tr('Team', 'Équipe', 'Equipo', 'Team'), path: '/apps/project/team' },
        { label: tr('Automations', 'Automatisations', 'Automatizaciones', 'Automatisierungen'), path: '/apps/project/automations' },
        { label: tr('Table View', 'Vue tableau', 'Vista tabla', 'Tabellenansicht'), path: '/apps/project/table' },
      ].map((t) => (
        <button
          key={t.path}
          type="button"
          onClick={() => navigate(t.path)}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
            (subRoute === '' && t.path === '/apps/project') || `/apps/project/${subRoute}` === t.path
              ? 'bg-[var(--aurora-primary)] text-white'
              : 'text-slate-600 dark:text-slate-300'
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
        <div className="p-6 max-w-xl space-y-5">
          <h1 className="text-xl font-bold">{tr('Create Project', 'Créer un projet', 'Crear proyecto', 'Projekt erstellen')}</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!name.trim()) return;
              addProject({
                name: name.trim(),
                client: 'Wanzcorporation Internal',
                lead,
                progress: 0,
                status: 'Running',
                deadline: '15 Feb 2027',
                budget: 38000,
                tasksTotal: 15,
                tasksDone: 0,
              });
              setName('');
              showToast(
                tr(
                  'Project added locally (pending server sync).',
                  'Projet ajouté localement (en attente de synchronisation serveur).',
                  'Proyecto añadido localmente.',
                  'Projekt lokal hinzugefügt.'
                ),
                'warning'
              );
              navigate('/apps/project/list');
            }}
            className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Project Name', 'Nom du projet', 'Nombre del proyecto', 'Projektname')}</label>
              <input required value={name} onChange={(e) => setName(e.target.value)} placeholder={tr('e.g. EU Carrier API v3', 'ex. API Transporteurs UE v3', 'ej. API Transportistas UE v3', 'z. B. EU-Versand-API v3')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Lead Owner', 'Chef de projet', 'Responsable', 'Projektleiter')}</label>
              <input required value={lead} onChange={(e) => setLead(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            </div>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">
              {tr('Launch Project', 'Lancer le projet', 'Lanzar proyecto', 'Projekt starten')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (subRoute === 'automations') {
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {navBar}
        <div className="p-6 max-w-3xl space-y-4">
          <h1 className="text-xl font-bold">{tr('Workflow Automations', 'Automatisations des flux', 'Automatizaciones de flujo', 'Workflow-Automatisierungen')}</h1>
          <div className="border border-[var(--aurora-border)] rounded-xl divide-y divide-[var(--aurora-border)]">
            {automations.map((a) => (
              <div key={a.id} className="p-4 flex items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Zap className="w-4 h-4 text-[var(--aurora-primary)] mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold">{tr(a.titleEn, a.titleFr)}</div>
                    <div className="text-xs text-slate-500">{tr('Trigger:', 'Déclencheur :', 'Disparador:', 'Auslöser:')} {a.trigger}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAutomations((prev) => prev.map((x) => (x.id === a.id ? { ...x, enabled: !x.enabled } : x)));
                    showToast(
                      a.enabled
                        ? tr('Simulation only: automation paused locally.', 'Action simulée : automatisation mise en pause localement uniquement.', 'Simulación: automatización pausada solo localmente.', 'Simulation: Automatisierung nur lokal pausiert.')
                        : tr('Simulation only: automation activated locally.', 'Action simulée : automatisation activée localement uniquement.', 'Simulación: automatización activada solo localmente.', 'Simulation: Automatisierung nur lokal aktiviert.'),
                      'warning'
                    );
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    a.enabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {a.enabled ? tr('Active', 'Actif', 'Activo', 'Aktiv') : tr('Paused', 'En pause', 'Pausado', 'Pausiert')}
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      {navBar}
      <div className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-xl font-bold">
            {subRoute === 'gantt'
              ? tr('Interactive Gantt Schedule', 'Planning Gantt interactif', 'Cronograma Gantt interactivo', 'Interaktiver Gantt-Plan')
              : subRoute === 'timeline'
              ? tr('Milestone Timeline', 'Chronologie des jalons', 'Línea de hitos', 'Meilenstein-Zeitachse')
              : subRoute === 'team'
              ? tr('Project Team Directory', 'Annuaire de l’équipe projet', 'Equipo del proyecto', 'Projektteam-Verzeichnis')
              : tr('Project Management', 'Gestion des projets', 'Gestión de proyectos', 'Projektmanagement')}
          </h1>
          <button
            type="button"
            onClick={() => navigate('/apps/project/create')}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5" /> {tr('New Project', 'Nouveau projet', 'Nuevo proyecto', 'Neues Projekt')}
          </button>
        </div>

        <div className="border border-[var(--aurora-border)] rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">{tr('Project', 'Projet', 'Proyecto', 'Projekt')}</th>
                <th className="py-3 px-4">{tr('Lead', 'Responsable', 'Líder', 'Leiter')}</th>
                <th className="py-3 px-4">{tr('Deadline', 'Échéance', 'Fecha límite', 'Frist')}</th>
                <th className="py-3 px-4">{tr('Progress', 'Progression', 'Progreso', 'Fortschritt')}</th>
                <th className="py-3 px-4 text-right">{tr('Budget', 'Budget', 'Presupuesto', 'Budget')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {projects.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4 font-semibold">{p.name}</td>
                  <td className="py-3 px-4">{p.lead}</td>
                  <td className="py-3 px-4 text-slate-500">{p.deadline}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <div className="w-28 h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-[var(--aurora-primary)]" style={{ width: `${p.progress}%` }} />
                      </div>
                      <span className="tabular-nums font-semibold">{p.progress}%</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right tabular-nums font-semibold">{formatCurrency(p.budget)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function KanbanApp({ subRoute }: { subRoute: string }) {
  const { kanbanTasks, moveKanbanTask, addKanbanTask, navigate, showToast, settings, tr } = useAurora();
  const lang = settings.language;
  const [newTitle, setNewTitle] = useState('');
  const [newCol, setNewCol] = useState<KanbanTask['column']>('todo');

  const columns: { id: KanbanTask['column']; label: string }[] = [
    { id: 'todo', label: tr('To Do', 'À faire', 'Por hacer', 'Zu erledigen') },
    { id: 'in_progress', label: tr('In Progress', 'En cours', 'En progreso', 'In Arbeit') },
    { id: 'review', label: tr('In Review', 'En révision', 'En revisión', 'In Prüfung') },
    { id: 'done', label: tr('Completed', 'Terminé', 'Completado', 'Abgeschlossen') },
  ];

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    addKanbanTask({
      title: newTitle.trim(),
      column: newCol,
      priority: 'Medium',
      tag: tr('General', 'Général', 'General', 'Allgemein'),
      assignee: 'Captain',
      dueDate: tr('Dec 22', '22 déc.', '22 dic.', '22. Dez.'),
      comments: 0,
    });
    setNewTitle('');
    showToast(
      tr(
        'Task added locally (pending server sync).',
        'Tâche ajoutée localement (en attente de synchronisation serveur).',
        'Tarea añadida localmente.',
        'Aufgabe lokal hinzugefügt.'
      ),
      'warning'
    );
  };

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      <div className="px-6 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap gap-2">
        {[
          { label: tr('Kanban Board', 'Tableau Kanban', 'Tablero Kanban', 'Kanban-Board'), path: '/apps/kanban' },
          { label: tr('All Boards', 'Tous les tableaux', 'Todos los tableros', 'Alle Boards'), path: '/apps/kanban/boards' },
          { label: tr('Create Board', 'Créer un tableau', 'Crear tablero', 'Board erstellen'), path: '/apps/kanban/create' },
        ].map((t) => (
          <button
            key={t.path}
            type="button"
            onClick={() => navigate(t.path)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              (subRoute === '' && t.path === '/apps/kanban') || `/apps/kanban/${subRoute}` === t.path
                ? 'bg-[var(--aurora-primary)] text-white'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold">
              {subRoute === 'boards'
                ? tr('Kanban Boards Directory', 'Répertoire des tableaux Kanban', 'Directorio de tableros Kanban', 'Kanban-Boards-Übersicht')
                : subRoute === 'create'
                ? tr('Create New Board', 'Créer un nouveau tableau', 'Crear nuevo tablero', 'Neues Board erstellen')
                : tr('Q4 Operations Kanban Board', 'Tableau Kanban Opérations T4', 'Tablero Kanban Operaciones Q4', 'Q4-Betriebs-Kanban-Board')}
            </h1>
            <p className="text-xs text-slate-500">{tr('Add tasks or advance cards across workflow stages', 'Ajoutez des tâches ou déplacez les cartes entre les étapes', 'Añade tareas o avanza tarjetas entre etapas', 'Aufgaben hinzufügen oder Karten weiterbewegen')}</p>
          </div>
          <form onSubmit={handleAddTask} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder={tr('New task title...', 'Titre de la tâche...', 'Título de la tarea...', 'Aufgabentitel...')}
              aria-label={tr('New Kanban task title', 'Titre de la nouvelle tâche Kanban', 'Título de nueva tarea', 'Neuer Kanban-Aufgabentitel')}
              className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs w-56 outline-none"
            />
            <select
              value={newCol}
              onChange={(e) => setNewCol(e.target.value as KanbanTask['column'])}
              aria-label={tr('Target Kanban column', 'Colonne cible Kanban', 'Columna objetivo', 'Zielspalte')}
              className="px-2.5 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs"
            >
              {columns.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
            <button type="submit" className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">
              <Plus className="w-3.5 h-3.5" /> {tr('Add Task', 'Ajouter tâche', 'Añadir tarea', 'Hinzufügen')}
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {columns.map((col) => {
            const colTasks = kanbanTasks.filter((t) => t.column === col.id);
            const nextColIdx = Math.min(columns.length - 1, columns.findIndex((c) => c.id === col.id) + 1);
            return (
              <div key={col.id} className="rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">{col.label}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--aurora-surface)] border border-[var(--aurora-border)] text-[11px] font-semibold tabular-nums">
                    {colTasks.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {colTasks.map((task) => (
                    <div key={task.id} className="p-3.5 rounded-xl bg-[var(--aurora-surface)] border border-[var(--aurora-border)] space-y-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[var(--aurora-primary)]">{task.tag}</span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-semibold ${
                            task.priority === 'High'
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                              : task.priority === 'Medium'
                              ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {translateToken(task.priority, lang)}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">{task.title}</div>
                      <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                        <span className="flex items-center gap-1">
                          <MessageSquare className="w-3 h-3" /> {task.comments} · {task.dueDate}
                        </span>
                        {col.id !== 'done' ? (
                          <button
                            type="button"
                            onClick={() => {
                              moveKanbanTask(task.id, columns[nextColIdx].id);
                              showToast(
                                `${tr('Moved locally to', 'Déplacée localement vers', 'Movido localmente a', 'Lokal verschoben nach')} ${columns[nextColIdx].label}`,
                                'warning'
                              );
                            }}
                            aria-label={`${tr('Move forward', 'Avancer', 'Mover', 'Verschieben')} ${task.title}`}
                            className="inline-flex items-center gap-1 text-[var(--aurora-primary)] font-semibold hover:underline"
                          >
                            {tr('Move', 'Avancer', 'Mover', 'Weiter')} <ArrowRight className="w-3 h-3" />
                          </button>
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
