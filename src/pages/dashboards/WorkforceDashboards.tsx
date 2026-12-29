import React, { useState } from 'react';
import { Play, Pause, RotateCcw, Users, UserCheck, Briefcase, Clock, Check, X } from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { formatDurationSeconds, formatCurrency, calculatePayrollEntry } from '../../utils/platformLogic';
import { translateToken } from '../../utils/i18n';

export function HrmDashboard() {
  const { payroll, navigate, showToast, settings, tr } = useAurora();
  const [leaveRequests, setLeaveRequests] = useState([
    { id: 'LR-1', employee: 'Elena Brooks', typeEn: 'Annual Leave', typeFr: 'Congé annuel', dates: '22 déc. – 26 déc.', days: 4, status: 'Pending' },
    { id: 'LR-2', employee: 'Lucas Meyer', typeEn: 'Sick Leave', typeFr: 'Arrêt maladie', dates: '15 déc. – 16 déc.', days: 2, status: 'Pending' },
    { id: 'LR-3', employee: 'Nadia Patel', typeEn: 'Remote Work', typeFr: 'Télétravail', dates: '19 déc. – 21 déc.', days: 3, status: 'Approved' },
  ]);

  const totalPayroll = payroll.reduce((sum, r) => sum + calculatePayrollEntry(r).netPay, 0);

  const handleLeave = (id: string, status: 'Approved' | 'Declined') => {
    setLeaveRequests((prev) => prev.map((l) => (l.id === id ? { ...l, status } : l)));
    showToast(
      status === 'Approved'
        ? tr(
            'Simulation only: leave approval is not saved to the server.',
            'Action simulée : approbation du congé non enregistrée sur le serveur.',
            'Simulación: aprobación no guardada en el servidor.',
            'Simulation: Genehmigung nicht auf dem Server gespeichert.'
          )
        : tr(
            'Simulation only: leave decline is not saved to the server.',
            'Action simulée : refus du congé non enregistré sur le serveur.',
            'Simulación: rechazo no guardado en el servidor.',
            'Simulation: Ablehnung nicht auf dem Server gespeichert.'
          ),
      'warning'
    );
  };

  return (
    <div className="w-full">
      <div className="p-6 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{tr('HRM Overview', 'Vue d’ensemble RH & Paie', 'Resumen de RRHH', 'Personalübersicht')}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tr('Workforce headcount, attendance health, leave queue, and monthly payroll snapshot', 'Effectifs, taux de présence, demandes de congés et paie mensuelle', 'Plantilla, asistencia, permisos y nómina', 'Belegschaft, Anwesenheit, Urlaub und Lohnabrechnung')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/apps/hrm/payroll')}
          className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
        >
          {tr('Manage Payroll', 'Gérer la paie', 'Gestionar nómina', 'Lohnabrechnung verwalten')}
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
        {[
          { label: tr('Total Employees', 'Effectif total', 'Total empleados', 'Mitarbeiter gesamt'), value: '248', sub: tr('+6 joined this month', '+6 arrivées ce mois-ci', '+6 este mes', '+6 diesen Monat'), icon: Users },
          { label: tr('Attendance Rate', 'Taux de présence', 'Tasa de asistencia', 'Anwesenheitsrate'), value: '96.4%', sub: tr('239 present today', '239 présents aujourd’hui', '239 presentes hoy', '239 heute anwesend'), icon: UserCheck },
          { label: tr('Open Requisitions', 'Postes ouverts', 'Vacantes abiertas', 'Offene Stellen'), value: '14', sub: tr('5 in final stage', '5 en phase finale', '5 en fase final', '5 in Endrunde'), icon: Briefcase },
          { label: tr('Net Payroll Cycle', 'Masse salariale nette', 'Nómina neta', 'Nettolohnzyklus'), value: formatCurrency(totalPayroll), sub: tr('Dec 2026 run', 'Cycle déc. 2026', 'Ciclo dic. 2026', 'Dez. 2026'), icon: Clock },
        ].map((card, i) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className={`p-6 ${i < 3 ? 'border-r border-[var(--aurora-border)]' : ''}`}>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500">{card.label}</span>
                <Icon className="w-4 h-4 text-[var(--aurora-primary)]" />
              </div>
              <div className="text-2xl font-bold tabular-nums mt-2">{card.value}</div>
              <div className="text-xs text-slate-500 mt-1">{card.sub}</div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 bg-[var(--aurora-surface)]">
        <div className="lg:col-span-7 p-6 border-b lg:border-b-0 lg:border-r border-[var(--aurora-border)] space-y-4">
          <h2 className="text-base font-bold">{tr('Pending Leave Requests', 'Demandes de congés en attente', 'Solicitudes pendientes', 'Offene Urlaubsanträge')}</h2>
          <div className="divide-y divide-[var(--aurora-border)]">
            {leaveRequests.map((lr) => (
              <div key={lr.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{lr.employee}</div>
                  <div className="text-xs text-slate-500">
                    {tr(lr.typeEn, lr.typeFr)} · {lr.dates} ({lr.days} {tr('days', 'jours', 'días', 'Tage')})
                  </div>
                </div>
                {lr.status === 'Pending' ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleLeave(lr.id, 'Approved')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
                    >
                      <Check className="w-3.5 h-3.5" /> {tr('Approve', 'Approuver', 'Aprobar', 'Genehmigen')}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleLeave(lr.id, 'Declined')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100"
                    >
                      <X className="w-3.5 h-3.5" /> {tr('Decline', 'Refuser', 'Rechazar', 'Ablehnen')}
                    </button>
                  </div>
                ) : (
                  <span
                    className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                      lr.status === 'Approved' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    {translateToken(lr.status, settings.language)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 p-6 space-y-4">
          <h2 className="text-base font-bold">{tr('Department Distribution', 'Répartition par département', 'Distribución por departamento', 'Abteilungsverteilung')}</h2>
          <div className="space-y-3">
            {[
              { dept: tr('Engineering', 'Ingénierie', 'Ingeniería', 'Entwicklung'), count: 84, pct: 34 },
              { dept: tr('Product & Design', 'Produit & Design', 'Producto y Diseño', 'Produkt & Design'), count: 42, pct: 17 },
              { dept: tr('Operations & Logistics', 'Opérations & Logistique', 'Operaciones y Logística', 'Betrieb & Logistik'), count: 56, pct: 23 },
              { dept: tr('Sales & CRM', 'Ventes & CRM', 'Ventas y CRM', 'Vertrieb & CRM'), count: 38, pct: 15 },
              { dept: tr('Finance & People', 'Finance & RH', 'Finanzas y Personas', 'Finanzen & Personal'), count: 28, pct: 11 },
            ].map((d) => (
              <div key={d.dept} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-700 dark:text-slate-300">{d.dept}</span>
                  <span className="tabular-nums text-slate-500">{d.count} {tr('staff', 'collab.', 'pers.', 'Mitarb.')} ({d.pct}%)</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div className="h-full bg-[var(--aurora-primary)] rounded-full" style={{ width: `${d.pct * 2.5}%` }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function TimeTrackerDashboard() {
  const { timerRunning, setTimerRunning, timerSeconds, resetTimer, showToast, tr } = useAurora();
  const [activeTask, setActiveTask] = useState('Mupikou Storefront Checkout QA');

  const days = [
    { day: tr('Mon', 'Lun', 'Lun', 'Mo'), hrs: 34 },
    { day: tr('Tue', 'Mar', 'Mar', 'Di'), hrs: 41 },
    { day: tr('Wed', 'Mer', 'Mié', 'Mi'), hrs: 38 },
    { day: tr('Thu', 'Jeu', 'Jue', 'Do'), hrs: 44 },
    { day: tr('Fri', 'Ven', 'Vie', 'Fr'), hrs: 27 },
    { day: tr('Sat', 'Sam', 'Sáb', 'Sa'), hrs: 8 },
    { day: tr('Sun', 'Dim', 'Dom', 'So'), hrs: 4 },
  ];

  return (
    <div className="w-full">
      <div className="p-6 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{tr('Time Tracker Dashboard', 'Tableau de suivi du temps', 'Control de tiempo', 'Zeiterfassung')}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Live focus timer, billable utilization, and weekly team hours', 'Chronomètre en direct, taux facturable et heures hebdomadaires', 'Temporizador en vivo y horas semanales', 'Live-Timer und Wochenstunden')}</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="text"
            value={activeTask}
            onChange={(e) => setActiveTask(e.target.value)}
            aria-label="Current tracked task"
            className="px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs w-60 outline-none"
          />
          <div className="px-4 py-2 rounded-lg bg-slate-900 text-white font-mono-num text-sm font-bold">
            {formatDurationSeconds(timerSeconds)}
          </div>
          <button
            type="button"
            onClick={() => setTimerRunning(!timerRunning)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
          >
            {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {timerRunning ? tr('Pause', 'Pause', 'Pausar', 'Pause') : tr('Start Timer', 'Démarrer', 'Iniciar', 'Starten')}
          </button>
          <button
            type="button"
            onClick={() => {
              resetTimer();
              showToast(
                tr(
                  'Timer reset locally (not saved to the server).',
                  'Chronomètre réinitialisé localement (non enregistré sur le serveur).',
                  'Temporizador reiniciado localmente (no guardado).',
                  'Timer lokal zurückgesetzt (nicht gespeichert).'
                ),
                'warning'
              );
            }}
            aria-label="Reset timer"
            className="p-2 rounded-lg border border-[var(--aurora-border)] text-slate-600 dark:text-slate-300"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
        {[
          { label: tr('Tracked This Week', 'Suivi cette semaine', 'Esta semana', 'Diese Woche'), value: '184h 20m', sub: tr('+6h vs target', '+6 h vs objectif', '+6h vs meta', '+6h ggü. Ziel') },
          { label: tr('Billable Ratio', 'Taux facturable', 'Tasa facturable', 'Abrechenbare Zeit'), value: '82.5%', sub: tr('$18,450 billable value', '18 450 $ facturables', '$18,450 facturables', '18.450 $ abrechenbar') },
          { label: tr('Active Members Now', 'Membres actifs en ligne', 'Miembros activos', 'Aktive Mitglieder'), value: '19 / 24', sub: tr('5 on scheduled break', '5 en pause planifiée', '5 en descanso', '5 in geplanter Pause') },
        ].map((item, idx) => (
          <div key={item.label} className={`p-6 ${idx < 2 ? 'border-b md:border-b-0 md:border-r border-[var(--aurora-border)]' : ''}`}>
            <div className="text-xs text-slate-500">{item.label}</div>
            <div className="text-2xl font-bold tabular-nums mt-1.5">{item.value}</div>
            <div className="text-xs text-emerald-600 mt-1">{item.sub}</div>
          </div>
        ))}
      </div>

      <div className="p-6 bg-[var(--aurora-surface)] space-y-4">
        <h2 className="text-base font-bold">{tr('Weekly Hours by Day', 'Heures hebdomadaires par jour', 'Horas por día', 'Wochenstunden nach Tag')}</h2>
        <div className="grid grid-cols-7 gap-3 h-48 items-end pt-6 border-b border-[var(--aurora-border)]">
          {days.map((d) => (
            <div key={d.day} className="flex flex-col items-center justify-end h-full">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1 tabular-nums">{d.hrs}h</span>
              <div
                className="w-full max-w-[36px] rounded-t-md bg-[var(--aurora-primary)]"
                style={{ height: `${Math.round((d.hrs / 48) * 100)}%` }}
              />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-3 text-center text-xs text-slate-500">
          {days.map((d) => (
            <div key={d.day}>{d.day}</div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function HiringDashboard() {
  const { navigate, tr } = useAurora();
  return (
    <div className="w-full">
      <div className="p-6 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{tr('Hiring & Recruitment', 'Recrutement & Talents', 'Contratación', 'Recruiting')}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Open roles, candidate funnel velocity, and upcoming interviews', 'Postes ouverts, progression des candidatures et entretiens', 'Vacantes, embudo y entrevistas', 'Offene Stellen und Bewerber-Funnel')}</p>
        </div>
        <button
          type="button"
          onClick={() => navigate('/apps/hiring/admin/pipeline')}
          className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
        >
          {tr('Open Hiring Pipeline', 'Ouvrir le pipeline', 'Abrir embudo', 'Pipeline öffnen')}
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
        {[
          { label: tr('Active Job Openings', 'Offres actives', 'Ofertas activas', 'Aktive Stellen'), value: '14' },
          { label: tr('Total Applicants', 'Candidats reçus', 'Total candidatos', 'Bewerber gesamt'), value: '482' },
          { label: tr('Interviews Scheduled', 'Entretiens planifiés', 'Entrevistas programadas', 'Geplante Interviews'), value: '28' },
          { label: tr('Offer Acceptance', 'Taux d’acceptation', 'Aceptación de ofertas', 'Annahmequote'), value: '89%' },
        ].map((s, i) => (
          <div key={s.label} className={`p-6 ${i < 3 ? 'border-r border-[var(--aurora-border)]' : ''}`}>
            <div className="text-xs text-slate-500">{s.label}</div>
            <div className="text-2xl font-bold tabular-nums mt-2">{s.value}</div>
          </div>
        ))}
      </div>

      <div className="p-6 bg-[var(--aurora-surface)] space-y-4">
        <h2 className="text-base font-bold">{tr('Active Hiring Funnel', 'Tunnel de recrutement actif', 'Embudo de selección', 'Aktiver Recruiting-Funnel')}</h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[
            { stage: tr('Applied', 'Candidatures', 'Postulados', 'Beworben'), count: 482, pct: 100 },
            { stage: tr('Screening', 'Pré-sélection', 'Filtro inicial', 'Vorauswahl'), count: 164, pct: 68 },
            { stage: tr('Technical Interview', 'Entretien technique', 'Entrevista técnica', 'Fachinterview'), count: 52, pct: 40 },
            { stage: tr('Final Offer', 'Offre finale', 'Oferta final', 'Finales Angebot'), count: 16, pct: 20 },
          ].map((f) => (
            <div key={f.stage} className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] space-y-2">
              <div className="text-xs font-semibold text-slate-500">{f.stage}</div>
              <div className="text-2xl font-bold tabular-nums">{f.count}</div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div className="h-full bg-[var(--aurora-primary)]" style={{ width: `${f.pct}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function EmployeeDashboard() {
  const { showToast, tr } = useAurora();
  const [clockedIn, setClockedIn] = useState(true);
  const [tasks, setTasks] = useState([
    { id: '1', en: 'Review Q4 inventory margin sheet', fr: 'Vérifier la feuille de marge des stocks T4', done: false },
    { id: '2', en: 'Approve Atelier Laurent fulfillment manifest', fr: 'Approuver le bordereau d’expédition Atelier Laurent', done: true },
    { id: '3', en: 'Submit annual performance self-reflection', fr: 'Soumettre l’auto-évaluation annuelle', done: false },
  ]);

  return (
    <div className="w-full">
      <div className="p-6 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">{tr('Employee Workspace — Captain', 'Espace Employé — Captain', 'Espacio Empleado — Captain', 'Mitarbeiterbereich — Captain')}</h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">{tr('Principal Product Director · San Francisco Hub', 'Directeur Produit Principal · Pôle Mupikou', 'Director de Producto', 'Leitender Produktdirektor')}</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setClockedIn((c) => !c);
            showToast(
              clockedIn
                ? tr(
                    'Simulation only: clock-out is not saved to the server.',
                    'Action simulée : pointage de sortie non enregistré sur le serveur.',
                    'Simulación: salida no guardada en el servidor.',
                    'Simulation: Ausstempeln nicht auf dem Server gespeichert.'
                  )
                : tr(
                    'Simulation only: clock-in is not saved to the server.',
                    'Action simulée : pointage d’entrée non enregistré sur le serveur.',
                    'Simulación: entrada no guardada en el servidor.',
                    'Simulation: Einstempeln nicht auf dem Server gespeichert.'
                  ),
              'warning'
            );
          }}
          className={`px-4 py-2 rounded-lg text-xs font-semibold text-white ${
            clockedIn ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
          }`}
        >
          {clockedIn ? tr('Clock Out (08:42 AM)', 'Pointer la sortie (08:42)', 'Marcar salida (08:42)', 'Ausstempeln (08:42)') : tr('Clock In Now', 'Pointer l’entrée', 'Marcar entrada', 'Einstempeln')}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
        <div className="p-6 border-b md:border-b-0 md:border-r border-[var(--aurora-border)]">
          <div className="text-xs text-slate-500">{tr('Remaining Annual Leave', 'Congés payés restants', 'Días de vacaciones', 'Resturlaub')}</div>
          <div className="text-2xl font-bold tabular-nums mt-1.5">14 {tr('Days', 'Jours', 'Días', 'Tage')}</div>
          <div className="text-xs text-slate-500 mt-1">{tr('6 days used in 2026', '6 jours utilisés en 2026', '6 días usados en 2026', '6 Tage genutzt in 2026')}</div>
        </div>
        <div className="p-6 border-b md:border-b-0 md:border-r border-[var(--aurora-border)]">
          <div className="text-xs text-slate-500">{tr('Latest Payslip (Nov 2026)', 'Dernier bulletin (nov. 2026)', 'Última nómina (nov. 2026)', 'Letzte Abrechnung (Nov. 2026)')}</div>
          <div className="text-2xl font-bold tabular-nums mt-1.5">$8,420.00</div>
          <div className="text-xs text-emerald-600 mt-1">{tr('Direct deposit settled', 'Virement effectué', 'Depósito liquidado', 'Überweisung ausgeführt')}</div>
        </div>
        <div className="p-6">
          <div className="text-xs text-slate-500">{tr('Quarterly OKR Progress', 'Avancement OKR trimestriels', 'Progreso OKR trimestral', 'Quartals-OKR-Fortschritt')}</div>
          <div className="text-2xl font-bold tabular-nums mt-1.5">86%</div>
          <div className="text-xs text-slate-500 mt-1">{tr('On track for Dec 31', 'Dans les temps pour le 31 déc.', 'En plazo al 31 dic.', 'Im Plan bis 31. Dez.')}</div>
        </div>
      </div>

      <div className="p-6 bg-[var(--aurora-surface)] space-y-4">
        <h2 className="text-base font-bold">{tr('My Action Items', 'Mes tâches à traiter', 'Mis tareas pendientes', 'Meine Aufgaben')}</h2>
        <div className="divide-y divide-[var(--aurora-border)]">
          {tasks.map((t) => (
            <label key={t.id} className="flex items-center gap-3 py-3 cursor-pointer">
              <input
                type="checkbox"
                checked={t.done}
                onChange={() =>
                  setTasks((prev) => prev.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))
                }
                className="rounded border-slate-300"
              />
              <span className={`text-sm ${t.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}`}>
                {tr(t.en, t.fr)}
              </span>
            </label>
          ))}
        </div>
      </div>
    </div>
  );
}
