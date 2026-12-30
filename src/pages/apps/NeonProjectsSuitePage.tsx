import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Columns3,
  Database,
  FolderKanban,
  LayoutGrid,
  List,
  Loader2,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { NeonErpResourcePage } from './NeonErpResourcePage';
import {
  createErpItem,
  deleteErpItem,
  fetchErpList,
  fetchTimeTrackingList,
  updateErpItem,
  type ErpColumnInfo,
  type TimeDurationSummary,
  type TimeDurationUnit,
} from '../../utils/erpApi';

export type ProjectsTab = 'projets' | 'kanban' | 'temps';

interface NeonProjectsSuitePageProps {
  defaultTab?: ProjectsTab;
}

const SUITE_TABS: Array<{ id: ProjectsTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'projets', label: 'Projets', icon: FolderKanban },
  { id: 'kanban', label: 'Kanban', icon: Columns3 },
  { id: 'temps', label: 'Suivi du temps', icon: Clock },
];

const DEFAULT_KANBAN_STATUSES: Array<{ value: string; label: string }> = [
  { value: 'a_faire', label: 'À faire' },
  { value: 'en_cours', label: 'En cours' },
  { value: 'en_revision', label: 'En révision' },
  { value: 'termine', label: 'Terminé' },
];

function formatColumnLabel(name: string): string {
  const cleaned = name.replace(/_/g, ' ').trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : name;
}

function isNumericType(dataType: string): boolean {
  return ['integer', 'bigint', 'smallint', 'numeric', 'decimal', 'real', 'double precision'].includes(dataType);
}

function isBooleanType(dataType: string, udtName: string): boolean {
  return dataType === 'boolean' || udtName === 'bool';
}

function isDateType(dataType: string): boolean {
  return dataType === 'date';
}

function isTimestampType(dataType: string): boolean {
  return dataType.startsWith('timestamp');
}

function pickCol(columns: ErpColumnInfo[], candidates: string[]): string | null {
  for (const name of candidates) {
    if (columns.some((c) => c.name === name)) return name;
  }
  return null;
}

function formatCellValue(value: unknown, col: ErpColumnInfo): string {
  if (value === null || value === undefined || value === '') return '—';
  if (isBooleanType(col.dataType, col.udtName)) return value ? 'Oui' : 'Non';
  if (isTimestampType(col.dataType)) {
    const d = new Date(String(value));
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString('fr-FR', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    }
  }
  if (isDateType(col.dataType)) {
    const raw = String(value).slice(0, 10);
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
      const [y, m, d] = raw.split('-');
      return `${d}/${m}/${y}`;
    }
  }
  return String(value);
}

function toInputValue(value: unknown, col: ErpColumnInfo): string | boolean {
  if (isBooleanType(col.dataType, col.udtName)) return Boolean(value);
  if (value === null || value === undefined) return '';
  if (isDateType(col.dataType)) return String(value).slice(0, 10);
  if (isTimestampType(col.dataType)) {
    const d = new Date(String(value));
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 16);
  }
  return String(value);
}

function formatDurationTotal(value: number, unit: TimeDurationUnit): string {
  const safe = Number.isFinite(value) ? value : 0;
  if (unit === 'minutes') {
    const totalMin = Math.round(safe);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min`;
  }
  if (unit === 'seconds') {
    const totalSec = Math.round(safe);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    return h > 0 ? `${h} h ${String(m).padStart(2, '0')} min` : `${m} min ${totalSec % 60} s`;
  }
  if (unit === 'hours') {
    return `${safe.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} h`;
  }
  return safe.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
}

function formatChrono(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatStatusLabel(value: string): string {
  const found = DEFAULT_KANBAN_STATUSES.find((s) => s.value.toLowerCase() === value.toLowerCase());
  if (found) return found.label;
  return formatColumnLabel(value);
}

function NeonKanbanTab() {
  const { getAuthToken, can, showToast } = useAurora();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableName, setTableName] = useState<string | null>(null);
  const [columns, setColumns] = useState<ErpColumnInfo[]>([]);
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [viewMode, setViewMode] = useState<'board' | 'table'>('board');
  const [searchDraft, setSearchDraft] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [movingId, setMovingId] = useState<string | null>(null);

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingRow, setEditingRow] = useState<Record<string, unknown> | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Record<string, unknown> | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = can('create', 'production');
  const canUpdate = can('update', 'production');
  const canDelete = can('delete', 'production');

  const editableColumns = useMemo(() => columns.filter((c) => c.editable), [columns]);
  const statusCol = useMemo(() => pickCol(columns, ['statut', 'status', 'etat', 'colonne', 'etape']), [columns]);
  const titleCol = useMemo(() => pickCol(columns, ['titre', 'title', 'nom', 'libelle', 'name']), [columns]);
  const priorityCol = useMemo(() => pickCol(columns, ['priorite', 'priority']), [columns]);
  const assigneeCol = useMemo(() => pickCol(columns, ['assigne', 'assignee', 'responsable', 'utilisateur']), [columns]);
  const projectCol = useMemo(() => pickCol(columns, ['projet_id', 'project_id', 'projet']), [columns]);
  const dueCol = useMemo(() => pickCol(columns, ['date_echeance', 'echeance', 'due_date']), [columns]);

  const loadData = useCallback(
    async (query: string) => {
      setLoading(true);
      setError(null);
      const res = await fetchErpList('taches', { q: query, page: 1, pageSize: 100 }, getAuthToken());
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
    },
    [getAuthToken]
  );

  useEffect(() => {
    void loadData('');
  }, [loadData]);

  const lanes = useMemo(() => {
    const order = DEFAULT_KANBAN_STATUSES.map((s) => s.value);
    const seen = new Set(order.map((v) => v.toLowerCase()));
    const dynamic: string[] = [...order];
    if (statusCol) {
      for (const row of items) {
        const val = String(row[statusCol] ?? '').trim();
        if (val && !seen.has(val.toLowerCase())) {
          seen.add(val.toLowerCase());
          dynamic.push(val);
        }
      }
    }
    return dynamic.map((statusValue) => ({
      value: statusValue,
      label: formatStatusLabel(statusValue),
      tasks: statusCol
        ? items.filter((r) => String(r[statusCol] ?? '').trim().toLowerCase() === statusValue.toLowerCase() || (statusValue === 'a_faire' && !String(r[statusCol] ?? '').trim()))
        : items,
    }));
  }, [items, statusCol]);

  const openCreateModal = (initialStatus?: string) => {
    const initial: Record<string, string | boolean> = {};
    for (const col of editableColumns) {
      initial[col.name] = isBooleanType(col.dataType, col.udtName) ? false : '';
    }
    if (statusCol && initialStatus && editableColumns.some((c) => c.name === statusCol)) {
      initial[statusCol] = initialStatus;
    }
    setFormValues(initial);
    setEditingRow(null);
    setFormError(null);
    setModalMode('create');
  };

  const openEditModal = (row: Record<string, unknown>) => {
    const initial: Record<string, string | boolean> = {};
    for (const col of editableColumns) {
      initial[col.name] = toInputValue(row[col.name], col);
    }
    setFormValues(initial);
    setEditingRow(row);
    setFormError(null);
    setModalMode('edit');
  };

  const handleMoveStatus = async (row: Record<string, unknown>, nextStatus: string) => {
    if (!statusCol || !canUpdate || row.id === undefined) return;
    const idStr = String(row.id);
    setMovingId(idStr);
    try {
      const res = await updateErpItem('taches', row.id as string | number, { [statusCol]: nextStatus }, getAuthToken());
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast(`Tâche déplacée vers « ${formatStatusLabel(nextStatus)} ».`, 'success');
      await loadData(activeSearch);
    } finally {
      setMovingId(null);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !modalMode) return;
    setFormError(null);
    const payload: Record<string, unknown> = {};
    for (const col of editableColumns) {
      const raw = formValues[col.name];
      if (isBooleanType(col.dataType, col.udtName)) {
        payload[col.name] = Boolean(raw);
        continue;
      }
      const str = typeof raw === 'string' ? raw.trim() : '';
      if (!str) {
        if (modalMode === 'create' && !col.isNullable && !col.hasDefault && !col.isIdentity) {
          setFormError(`Le champ « ${formatColumnLabel(col.name)} » est obligatoire.`);
          return;
        }
        payload[col.name] = null;
        continue;
      }
      if (isNumericType(col.dataType)) {
        const num = Number(str.replace(',', '.'));
        if (!Number.isFinite(num)) {
          setFormError(`Le champ « ${formatColumnLabel(col.name)} » doit être un nombre valide.`);
          return;
        }
        payload[col.name] = num;
      } else {
        payload[col.name] = str;
      }
    }

    setSubmitting(true);
    try {
      if (modalMode === 'create') {
        const res = await createErpItem('taches', payload, getAuthToken());
        if (!res.ok) {
          setFormError(res.error);
          showToast(res.error, 'error');
          return;
        }
        showToast('Tâche créée.', 'success');
      } else if (editingRow && editingRow.id !== undefined) {
        const res = await updateErpItem('taches', editingRow.id as string | number, payload, getAuthToken());
        if (!res.ok) {
          setFormError(res.error);
          showToast(res.error, 'error');
          return;
        }
        showToast('Tâche mise à jour.', 'success');
      }
      setModalMode(null);
      setEditingRow(null);
      await loadData(activeSearch);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteTarget.id === undefined || deleting) return;
    setDeleting(true);
    try {
      const res = await deleteErpItem('taches', deleteTarget.id as string | number, getAuthToken());
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast('Tâche supprimée.', 'success');
      setDeleteTarget(null);
      await loadData(activeSearch);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] px-4 py-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const q = searchDraft.trim();
            setActiveSearch(q);
            void loadData(q);
          }}
          className="flex items-center gap-2 flex-1 min-w-[200px] max-w-md"
        >
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Rechercher une tâche..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30"
            />
          </div>
          <button type="submit" className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold">
            Filtrer
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {tableName && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
              <Database className="w-3 h-3" /> erp.{tableName}
            </span>
          )}
          <div className="inline-flex rounded-lg border border-[var(--aurora-border)] overflow-hidden">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 ${viewMode === 'board' ? 'bg-[var(--aurora-primary)] text-white' : 'bg-[var(--aurora-surface)] text-slate-600 dark:text-slate-300'}`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1 ${viewMode === 'table' ? 'bg-[var(--aurora-primary)] text-white' : 'bg-[var(--aurora-surface)] text-slate-600 dark:text-slate-300'}`}
            >
              <List className="w-3.5 h-3.5" /> Liste
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadData(activeSearch)}
            disabled={loading}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-medium disabled:opacity-50"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Actualiser
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={() => openCreateModal(statusCol ? 'a_faire' : undefined)}
              disabled={loading || editableColumns.length === 0 || Boolean(error)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold disabled:opacity-50"
            >
              <Plus className="w-3.5 h-3.5" /> Nouvelle tâche
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500 rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
          <Loader2 className="w-6 h-6 animate-spin text-[var(--aurora-primary)]" role="status" />
          <span className="text-xs font-medium">Chargement des tâches depuis Neon...</span>
        </div>
      ) : error ? (
        <div className="py-14 px-6 flex flex-col items-center justify-center text-center gap-3 rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
          <div className="w-11 h-11 rounded-2xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-slate-900 dark:text-white">Impossible de charger les tâches</div>
          <p className="text-xs text-slate-500 max-w-md">{error}</p>
          <button type="button" onClick={() => void loadData(activeSearch)} className="px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold">
            Réessayer
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="py-16 px-6 flex flex-col items-center justify-center text-center gap-3 rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)]">
          <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-500 flex items-center justify-center">
            <Columns3 className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-slate-900 dark:text-white">Aucune donnée</div>
          <p className="text-xs text-slate-500 max-w-md">
            {activeSearch ? 'Aucune tâche ne correspond à votre recherche.' : "Aucune tâche n'est encore enregistrée pour votre entreprise."}
          </p>
          {canCreate && !activeSearch && editableColumns.length > 0 && (
            <button type="button" onClick={() => openCreateModal(statusCol ? 'a_faire' : undefined)} className="px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Ajouter une tâche
            </button>
          )}
        </div>
      ) : viewMode === 'board' && statusCol ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
          {lanes.map((lane) => (
            <div key={lane.value} className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] p-3 space-y-2.5 min-h-[180px]">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                  {lane.label}
                </span>
                <span className="text-[11px] font-mono-num text-slate-500">{lane.tasks.length}</span>
              </div>

              <div className="space-y-2">
                {lane.tasks.map((task, idx) => {
                  const taskId = String(task.id ?? idx);
                  const titleText = titleCol ? String(task[titleCol] ?? '') || taskId : taskId;
                  return (
                    <div key={taskId} className="rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-3 space-y-2 shadow-sm">
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white leading-snug break-words">
                          {titleText}
                        </div>
                        {(canUpdate || canDelete) && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            {canUpdate && (
                              <button type="button" onClick={() => openEditModal(task)} aria-label="Modifier" className="p-1 rounded text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800">
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                            {canDelete && (
                              <button type="button" onClick={() => setDeleteTarget(task)} aria-label="Supprimer" className="p-1 rounded text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-900/20">
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="space-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                        {projectCol && task[projectCol] ? <div>Projet : {String(task[projectCol])}</div> : null}
                        {priorityCol && task[priorityCol] ? <div>Priorité : {String(task[priorityCol])}</div> : null}
                        {assigneeCol && task[assigneeCol] ? <div>Assigné : {String(task[assigneeCol])}</div> : null}
                        {dueCol && task[dueCol] ? <div className="font-mono-num">Échéance : {String(task[dueCol]).slice(0, 10)}</div> : null}
                      </div>

                      {canUpdate && (
                        <select
                          aria-label="Déplacer la tâche"
                          value={String(task[statusCol] ?? lane.value)}
                          disabled={movingId === taskId}
                          onChange={(e) => void handleMoveStatus(task, e.target.value)}
                          className="w-full px-2 py-1 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-[11px] font-medium text-slate-700 dark:text-slate-200 disabled:opacity-50"
                        >
                          {lanes.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })}
              </div>
              {canCreate && (
                <button
                  type="button"
                  onClick={() => openCreateModal(lane.value)}
                  className="w-full py-1.5 rounded-lg border border-dashed border-[var(--aurora-border)] text-[11px] font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-[var(--aurora-surface)] inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3 h-3" /> Ajouter
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {columns.filter((c) => c.name !== 'company_id').map((col) => (
                  <th key={col.name} className="py-3 px-4 whitespace-nowrap">{formatColumnLabel(col.name)}</th>
                ))}
                {(canUpdate || canDelete) && <th className="py-3 px-4 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {items.map((row, idx) => (
                <tr key={String(row.id ?? idx)} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  {columns.filter((c) => c.name !== 'company_id').map((col) => (
                    <td key={col.name} className="py-3 px-4 max-w-[220px] truncate">{formatCellValue(row[col.name], col)}</td>
                  ))}
                  {(canUpdate || canDelete) && (
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {canUpdate && <button type="button" onClick={() => openEditModal(row)} aria-label="Modifier" className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil className="w-3.5 h-3.5" /></button>}
                        {canDelete && <button type="button" onClick={() => setDeleteTarget(row)} aria-label="Supprimer" className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20"><Trash2 className="w-3.5 h-3.5" /></button>}
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {modalMode && (
        <div className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4" onClick={() => !submitting && setModalMode(null)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--aurora-border)]">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                {modalMode === 'create' ? 'Nouvelle tâche' : 'Modifier la tâche'}
              </h2>
              <button type="button" onClick={() => !submitting && setModalMode(null)} aria-label="Fermer" className="p-1 rounded-lg text-slate-500"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSubmitForm} className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
              {formError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-900/20 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">{formError}</div>}
              {editableColumns.map((col) => {
                const required = !col.isNullable && !col.hasDefault && !col.isIdentity && modalMode === 'create';
                const val = formValues[col.name];
                if (isBooleanType(col.dataType, col.udtName)) {
                  return (
                    <label key={col.name} className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input type="checkbox" checked={Boolean(val)} onChange={(e) => setFormValues((prev) => ({ ...prev, [col.name]: e.target.checked }))} />
                      <span>{formatColumnLabel(col.name)}</span>
                    </label>
                  );
                }
                return (
                  <div key={col.name}>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {formatColumnLabel(col.name)}{required && <span className="text-rose-500 ml-0.5">*</span>}
                    </label>
                    <input
                      type={isNumericType(col.dataType) ? 'number' : isDateType(col.dataType) ? 'date' : isTimestampType(col.dataType) ? 'datetime-local' : 'text'}
                      step={col.dataType === 'numeric' || col.dataType === 'decimal' || col.dataType === 'real' || col.dataType === 'double precision' ? 'any' : undefined}
                      value={typeof val === 'string' ? val : ''}
                      required={required}
                      onChange={(e) => setFormValues((prev) => ({ ...prev, [col.name]: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30"
                    />
                  </div>
                );
              })}
              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setModalMode(null)} disabled={submitting} className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold">Annuler</button>
                <button type="submit" disabled={submitting} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold disabled:opacity-50">
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {submitting ? 'Enregistrement...' : modalMode === 'create' ? 'Créer' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-[85] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4" onClick={() => !deleting && setDeleteTarget(null)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-2.5 text-rose-600"><AlertTriangle className="w-5 h-5" /><h2 className="text-sm font-bold text-slate-900 dark:text-white">Confirmer la suppression</h2></div>
            <p className="text-xs text-slate-600 dark:text-slate-300">Supprimer la tâche ({String(deleteTarget.id ?? '')}) ? Cette action est journalisée.</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} disabled={deleting} className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold">Annuler</button>
              <button type="button" onClick={() => void handleConfirmDelete()} disabled={deleting} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold disabled:opacity-50">
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function NeonTimeTrackerTab() {
  const { getAuthToken, can, showToast } = useAurora();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tableName, setTableName] = useState<string | null>(null);
  const [columns, setColumns] = useState<ErpColumnInfo[]>([]);
  const [durationCol, setDurationCol] = useState<string | null>(null);
  const [durationUnit, setDurationUnit] = useState<TimeDurationUnit>('unknown');
  const [durationSummary, setDurationSummary] = useState<TimeDurationSummary | null>(null);
  const [items, setItems] = useState<Array<Record<string, unknown>>>([]);
  const [searchDraft, setSearchDraft] = useState('');
  const [activeSearch, setActiveSearch] = useState('');

  // Client-only stopwatch helper (only pre-fills the creation modal — never pretends to save)
  const [running, setRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const startRef = useRef<number | null>(null);

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingRow, setEditingRow] = useState<Record<string, unknown> | null>(null);
  const [formValues, setFormValues] = useState<Record<string, string | boolean>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Record<string, unknown> | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = can('create', 'production');
  const canUpdate = can('update', 'production');
  const canDelete = can('delete', 'production');
  const editableColumns = useMemo(() => columns.filter((c) => c.editable), [columns]);
  const visibleColumns = useMemo(() => columns.filter((c) => c.name !== 'company_id'), [columns]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      if (startRef.current !== null) {
        setElapsedSec(Math.floor((Date.now() - startRef.current) / 1000));
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const loadData = useCallback(
    async (query: string) => {
      setLoading(true);
      setError(null);
      const res = await fetchTimeTrackingList({ q: query, page: 1, pageSize: 50 }, getAuthToken());
      if (!res.ok) {
        setError(res.error);
        setItems([]);
        setDurationSummary(null);
        setLoading(false);
        return;
      }
      setTableName(res.data.table);
      setColumns(Array.isArray(res.data.columns) ? res.data.columns : []);
      setDurationCol(res.data.columnMapping?.duration ?? null);
      setDurationUnit(res.data.columnMapping?.durationUnit ?? 'unknown');
      setDurationSummary(res.data.durationSummary ?? null);
      setItems(Array.isArray(res.data.items) ? res.data.items : []);
      setLoading(false);
    },
    [getAuthToken]
  );

  useEffect(() => {
    void loadData('');
  }, [loadData]);

  const openCreateModal = (prefillSeconds?: number) => {
    const initial: Record<string, string | boolean> = {};
    for (const col of editableColumns) {
      initial[col.name] = isBooleanType(col.dataType, col.udtName) ? false : '';
    }
    if (prefillSeconds !== undefined && prefillSeconds > 0 && durationCol) {
      if (durationUnit === 'minutes') initial[durationCol] = String(Math.max(1, Math.round(prefillSeconds / 60)));
      else if (durationUnit === 'hours') initial[durationCol] = (prefillSeconds / 3600).toFixed(2);
      else initial[durationCol] = String(prefillSeconds);
    }
    setFormValues(initial);
    setEditingRow(null);
    setFormError(null);
    setModalMode('create');
  };

  const openEditModal = (row: Record<string, unknown>) => {
    const initial: Record<string, string | boolean> = {};
    for (const col of editableColumns) {
      initial[col.name] = toInputValue(row[col.name], col);
    }
    setFormValues(initial);
    setEditingRow(row);
    setFormError(null);
    setModalMode('edit');
  };

  const handleToggleTimer = () => {
    if (!running) {
      startRef.current = Date.now() - elapsedSec * 1000;
      setRunning(true);
    } else {
      const measured = elapsedSec;
      setRunning(false);
      startRef.current = null;
      setElapsedSec(0);
      openCreateModal(measured);
    }
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || !modalMode) return;
    setFormError(null);
    const payload: Record<string, unknown> = {};
    for (const col of editableColumns) {
      const raw = formValues[col.name];
      if (isBooleanType(col.dataType, col.udtName)) {
        payload[col.name] = Boolean(raw);
        continue;
      }
      const str = typeof raw === 'string' ? raw.trim() : '';
      if (!str) {
        if (modalMode === 'create' && !col.isNullable && !col.hasDefault && !col.isIdentity) {
          setFormError(`Le champ « ${formatColumnLabel(col.name)} » est obligatoire.`);
          return;
        }
        payload[col.name] = null;
        continue;
      }
      if (isNumericType(col.dataType)) {
        const num = Number(str.replace(',', '.'));
        if (!Number.isFinite(num)) {
          setFormError(`Le champ « ${formatColumnLabel(col.name)} » doit être un nombre valide.`);
          return;
        }
        payload[col.name] = num;
      } else {
        payload[col.name] = str;
      }
    }

    setSubmitting(true);
    try {
      if (modalMode === 'create') {
        const res = await createErpItem('temps', payload, getAuthToken());
        if (!res.ok) {
          setFormError(res.error);
          showToast(res.error, 'error');
          return;
        }
        showToast('Temps enregistré.', 'success');
      } else if (editingRow && editingRow.id !== undefined) {
        const res = await updateErpItem('temps', editingRow.id as string | number, payload, getAuthToken());
        if (!res.ok) {
          setFormError(res.error);
          showToast(res.error, 'error');
          return;
        }
        showToast('Saisie de temps mise à jour.', 'success');
      }
      setModalMode(null);
      setEditingRow(null);
      await loadData(activeSearch);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteTarget.id === undefined || deleting) return;
    setDeleting(true);
    try {
      const res = await deleteErpItem('temps', deleteTarget.id as string | number, getAuthToken());
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      showToast('Saisie de temps supprimée.', 'success');
      setDeleteTarget(null);
      await loadData(activeSearch);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {!loading && !error && durationSummary && (
          <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] px-4 py-3.5 shadow-sm">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total enregistré ({durationSummary.column})</div>
            <div className="mt-1 text-xl font-bold font-mono-num text-slate-900 dark:text-white">
              {formatDurationTotal(durationSummary.totalValue, durationSummary.unit)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">{durationSummary.entryCount} saisie(s)</div>
          </div>
        )}
        {canCreate && (
          <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] px-4 py-3.5 shadow-sm flex items-center justify-between gap-3">
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Chronomètre</div>
              <div className="text-xl font-bold font-mono-num text-slate-900 dark:text-white">{formatChrono(elapsedSec)}</div>
              <div className="text-[11px] text-slate-500">L&apos;enregistrement n&apos;a lieu qu&apos;après validation serveur.</div>
            </div>
            <button
              type="button"
              onClick={handleToggleTimer}
              disabled={loading || Boolean(error) || editableColumns.length === 0}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white disabled:opacity-50 ${running ? 'bg-rose-600 hover:bg-rose-700' : 'bg-[var(--aurora-primary)] hover:opacity-90'}`}
            >
              {running ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {running ? 'Arrêter & saisir' : 'Démarrer'}
            </button>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] overflow-hidden shadow-sm">
        <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--aurora-border)] flex flex-wrap items-center justify-between gap-3 bg-[var(--aurora-surface-subtle)]">
          <form onSubmit={(e) => { e.preventDefault(); const q = searchDraft.trim(); setActiveSearch(q); void loadData(q); }} className="flex items-center gap-2 flex-1 min-w-[200px] max-w-md">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="text" value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)} placeholder="Rechercher une saisie..." className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs" />
            </div>
            <button type="submit" className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold">Filtrer</button>
          </form>
          <div className="flex flex-wrap items-center gap-2">
            {tableName && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-[11px] font-mono text-emerald-700 dark:text-emerald-300">
                <Database className="w-3 h-3" /> erp.{tableName}
              </span>
            )}
            <button type="button" onClick={() => void loadData(activeSearch)} disabled={loading} className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-medium disabled:opacity-50">
              <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} /> Actualiser
            </button>
            {canCreate && (
              <button type="button" onClick={() => openCreateModal()} disabled={loading || editableColumns.length === 0 || Boolean(error)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold disabled:opacity-50">
                <Plus className="w-3.5 h-3.5" /> Nouvelle saisie
              </button>
            )}
          </div>
        </div>

        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[var(--aurora-primary)]" role="status" />
            <span className="text-xs">Chargement du suivi du temps...</span>
          </div>
        ) : error ? (
          <div className="py-14 px-6 flex flex-col items-center justify-center text-center gap-3">
            <AlertTriangle className="w-6 h-6 text-rose-500" />
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Impossible de charger les données</div>
            <p className="text-xs text-slate-500 max-w-md">{error}</p>
            <button type="button" onClick={() => void loadData(activeSearch)} className="px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold">Réessayer</button>
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 px-6 flex flex-col items-center justify-center text-center gap-3">
            <Clock className="w-6 h-6 text-slate-400" />
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Aucune donnée</div>
            <p className="text-xs text-slate-500 max-w-md">
              {activeSearch ? 'Aucune saisie ne correspond à votre recherche.' : "Aucune saisie de temps n'est encore enregistrée pour votre entreprise."}
            </p>
            {canCreate && !activeSearch && editableColumns.length > 0 && (
              <button type="button" onClick={() => openCreateModal()} className="px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold inline-flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Enregistrer du temps
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  {visibleColumns.map((col) => <th key={col.name} className="py-3 px-4 whitespace-nowrap">{formatColumnLabel(col.name)}</th>)}
                  {(canUpdate || canDelete) && <th className="py-3 px-4 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
                {items.map((row, idx) => (
                  <tr key={String(row.id ?? idx)} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    {visibleColumns.map((col) => <td key={col.name} className="py-3 px-4 max-w-[240px] truncate">{formatCellValue(row[col.name], col)}</td>)}
                    {(canUpdate || canDelete) && (
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {canUpdate && <button type="button" onClick={() => openEditModal(row)} aria-label="Modifier" className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><Pencil className="w-3.5 h-3.5" /></button>}
                          {canDelete && <button type="button" onClick={() => setDeleteTarget(row)} aria-label="Supprimer" className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-900/20"><Trash2 className="w-3.5 h-3.5" /></button>}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalMode && (
        <div className="fixed inset-0 z-[80] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4" onClick={() => !submitting && setModalMode(null)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-lg max-h-[88vh] flex flex-col rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[var(--aurora-border)]">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">{modalMode === 'create' ? 'Nouvelle saisie de temps' : 'Modifier la saisie'}</h2>
              <button type="button" onClick={() => !submitting && setModalMode(null)} aria-label="Fermer" className="p-1 rounded-lg text-slate-500"><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSubmitForm} className="flex-1 overflow-y-auto px-5 py-4 space-y-3.5">
              {formError && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-900/20 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">{formError}</div>}
              {editableColumns.map((col) => {
                const required = !col.isNullable && !col.hasDefault && !col.isIdentity && modalMode === 'create';
                const val = formValues[col.name];
                if (isBooleanType(col.dataType, col.udtName)) {
                  return (
                    <label key={col.name} className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                      <input type="checkbox" checked={Boolean(val)} onChange={(e) => setFormValues((prev) => ({ ...prev, [col.name]: e.target.checked }))} />
                      <span>{formatColumnLabel(col.name)}</span>
                    </label>
                  );
                }
                return (
                  <div key={col.name}>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-200 mb-1">
                      {formatColumnLabel(col.name)}{required && <span className="text-rose-500 ml-0.5">*</span>}
                    </label>
                    <input
                      type={isNumericType(col.dataType) ? 'number' : isDateType(col.dataType) ? 'date' : isTimestampType(col.dataType) ? 'datetime-local' : 'text'}
                      step={col.dataType === 'numeric' || col.dataType === 'decimal' || col.dataType === 'real' || col.dataType === 'double precision' ? 'any' : undefined}
                      value={typeof val === 'string' ? val : ''}
                      required={required}
                      onChange={(e) => setFormValues((prev) => ({ ...prev, [col.name]: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30"
                    />
                  </div>
                );
              })}
              <div className="pt-2 flex justify-end gap-2">
                <button type="button" onClick={() => setModalMode(null)} disabled={submitting} className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold">Annuler</button>
                <button type="submit" disabled={submitting} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold disabled:opacity-50">
                  {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {submitting ? 'Enregistrement...' : modalMode === 'create' ? 'Enregistrer' : 'Mettre à jour'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-[85] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4" onClick={() => !deleting && setDeleteTarget(null)}>
          <div role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-5 shadow-2xl space-y-4">
            <div className="flex items-center gap-2.5 text-rose-600"><AlertTriangle className="w-5 h-5" /><h2 className="text-sm font-bold text-slate-900 dark:text-white">Confirmer la suppression</h2></div>
            <p className="text-xs text-slate-600 dark:text-slate-300">Supprimer cette saisie de temps ({String(deleteTarget.id ?? '')}) ? Cette action est journalisée.</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} disabled={deleting} className="px-4 py-2 rounded-xl border border-[var(--aurora-border)] text-xs font-semibold">Annuler</button>
              <button type="button" onClick={() => void handleConfirmDelete()} disabled={deleting} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold disabled:opacity-50">
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />} Supprimer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function NeonProjectsSuitePage({ defaultTab = 'projets' }: NeonProjectsSuitePageProps) {
  const [activeTab, setActiveTab] = useState<ProjectsTab>(defaultTab);

  useEffect(() => {
    setActiveTab(defaultTab);
  }, [defaultTab]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
          Projets, Kanban &amp; Suivi du temps
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
          Données issues en direct de Neon (erp.projets, erp.taches, erp.temps).
        </p>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-[var(--aurora-border)] pb-3">
        {SUITE_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[var(--aurora-primary)] text-white shadow-sm'
                  : 'border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'projets' && (
        <NeonErpResourcePage
          key="projets"
          resource="projets"
          title="Projets"
          module="production"
          embedded
        />
      )}
      {activeTab === 'kanban' && <NeonKanbanTab />}
      {activeTab === 'temps' && <NeonTimeTrackerTab />}
    </div>
  );
}
