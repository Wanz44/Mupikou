import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  Users,
  KeyRound,
  ScrollText,
  Plus,
  UserCheck,
  Trash2,
  Search,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { Can } from '../../components/auth/Can';
import { ERP_MODULES_META, ERP_PERMISSIONS, type ErpModule } from '../../utils/rbac';

export function ErpAdminRbacApp({ subRoute }: { subRoute: string }) {
  const {
    roles,
    employees,
    activeEmployee,
    activeRole,
    switchActiveEmployee,
    createRole,
    toggleRolePermission,
    deleteCustomRole,
    createEmployee,
    updateEmployeeRole,
    toggleEmployeeStatus,
    auditLogs,
    navigate,
    showToast,
    tr,
    can,
  } = useAurora();

  const activeTab = subRoute || 'rbac';

  // New employee state
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empDept, setEmpDept] = useState('Ventes & CRM');
  const [empLoc, setEmpLoc] = useState('Kinshasa');
  const [empRoleId, setEmpRoleId] = useState(roles[3]?.id || 'role_sales');

  // New role state
  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [selectedRoleId, setSelectedRoleId] = useState(roles[0]?.id || 'role_admin');

  // Audit log filter
  const [logSearch, setLogSearch] = useState('');
  const [logModule, setLogModule] = useState<'all' | ErpModule>('all');

  const corePermCount = useMemo(() => ERP_PERMISSIONS.filter((p) => p.tier === 'core').length, []);
  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) || roles[0],
    [roles, selectedRoleId]
  );

  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return auditLogs.filter((l) => {
      const mMod = logModule === 'all' || l.module === logModule;
      const mQ =
        !q ||
        l.userName.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.details.toLowerCase().includes(q);
      return mMod && mQ;
    });
  }, [auditLogs, logModule, logSearch]);

  const handleCreateEmployee = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createEmployee({
      name: empName,
      email: empEmail,
      roleId: empRoleId,
      department: empDept,
      location: empLoc,
    });
    if (created) {
      setEmpName('');
      setEmpEmail('');
      showToast(tr(`Employee ${created.name} added`, `Employé ${created.name} ajouté`, `Empleado añadido`, `Mitarbeiter hinzugefügt`));
    }
  };

  const handleCreateRole = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createRole({
      name: roleName,
      descriptionEn: roleDesc,
      descriptionFr: roleDesc,
      permissionIds: ['dashboard:read', 'products:read', 'sales:read'],
    });
    if (created) {
      setRoleName('');
      setRoleDesc('');
      setSelectedRoleId(created.id);
      showToast(tr(`Role "${created.name}" created`, `Rôle « ${created.name} » créé`, `Rol creado`, `Rolle erstellt`));
    }
  };

  const tabBar = (
    <div className="px-6 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap items-center gap-2">
      {[
        { id: 'rbac', label: tr('RBAC Access Matrix', 'Matrice RBAC (Rôles & Permissions)', 'Matriz RBAC', 'RBAC-Rechtematrix'), path: '/apps/admin/rbac' },
        { id: 'users', label: tr('Employees & Profiles', 'Utilisateurs & Employés', 'Usuarios y Empleados', 'Mitarbeiter & Profile'), path: '/apps/admin/users' },
        { id: 'audit-logs', label: tr('Audit Logs', 'Journaux d’audit (AuditLog)', 'Registros de auditoría', 'Audit-Protokolle'), path: '/apps/admin/audit-logs' },
      ].map((t) => {
        const isCurrent = activeTab === t.id;
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => navigate(t.path)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              isCurrent
                ? 'bg-[var(--aurora-primary)] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      {tabBar}
      <div className="p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[var(--aurora-primary)]" />
              {tr('System Administration & 3-Tier RBAC', 'Administration Système & Sécurité RBAC', 'Administración y RBAC', 'Systemadministration & RBAC')}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {tr(
                `3-tier security model (Users → Roles → Permissions) · ${corePermCount} core storefront/ERP permissions + Manufacturing, Finance & HR extensions (${ERP_PERMISSIONS.length} total)`,
                `Modèle à 3 niveaux (Utilisateurs → Rôles → Permissions) · ${corePermCount} permissions cœur + extensions Production, Finance & RH (${ERP_PERMISSIONS.length} au total)`,
                `Modelo de 3 niveles · ${ERP_PERMISSIONS.length} permisos granulares`,
                `3-stufiges RBAC-Modell · ${ERP_PERMISSIONS.length} Berechtigungen`
              )}
            </p>
          </div>
          <div className="text-xs text-right">
            <div className="text-slate-500">{tr('Active Session Profile', 'Session active', 'Sesión activa', 'Aktive Sitzung')}</div>
            <div className="font-bold text-slate-900 dark:text-white">
              {activeEmployee.name} · <span className="text-[var(--aurora-primary)]">{activeRole.name}</span> ({activeRole.permissionIds.length}/{ERP_PERMISSIONS.length})
            </div>
          </div>
        </div>

        {/* Summary Strip (clean unboxed metrics, no pill clutter) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between">
            <div>
              <div className="text-xs text-slate-500">{tr('Company Employees', 'Employés enregistrés', 'Empleados', 'Mitarbeiter')}</div>
              <div className="text-2xl font-bold tabular-nums mt-1">{employees.length}</div>
              <div className="text-xs text-slate-500 mt-1">
                {employees.filter((e) => e.status === 'Active').length} {tr('active accounts', 'comptes actifs', 'activos', 'aktiv')}
              </div>
            </div>
            <Users className="w-5 h-5 text-[var(--aurora-primary)]" />
          </div>
          <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between">
            <div>
              <div className="text-xs text-slate-500">{tr('Configured Roles', 'Rôles métier', 'Roles configurados', 'Rollen')}</div>
              <div className="text-2xl font-bold tabular-nums mt-1">{roles.length}</div>
              <div className="text-xs text-slate-500 mt-1">
                {ERP_MODULES_META.length} {tr('ERP modules governed', 'modules ERP protégés', 'módulos ERP', 'ERP-Module')}
              </div>
            </div>
            <KeyRound className="w-5 h-5 text-sky-600" />
          </div>
          <div className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex items-start justify-between">
            <div>
              <div className="text-xs text-slate-500">{tr('Audit Trail Events', 'Événements audités', 'Eventos auditados', 'Audit-Einträge')}</div>
              <div className="text-2xl font-bold tabular-nums mt-1">{auditLogs.length}</div>
              <div className="text-xs text-slate-500 mt-1">{tr('Synced with Neon & localStorage', 'Synchronisés Neon & local', 'Sincronizado', 'Synchronisiert')}</div>
            </div>
            <ScrollText className="w-5 h-5 text-emerald-600" />
          </div>
        </div>

        {activeTab === 'users' ? (
          <div className="space-y-6">
            <Can I="create" a="admin">
              <form
                onSubmit={handleCreateEmployee}
                className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] grid grid-cols-1 md:grid-cols-6 gap-3 items-end"
              >
                <div>
                  <label className="block text-xs font-semibold mb-1">{tr('Full Name', 'Nom complet', 'Nombre', 'Name')}</label>
                  <input
                    type="text"
                    required
                    value={empName}
                    onChange={(e) => setEmpName(e.target.value)}
                    placeholder="Jean Dupont"
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{tr('Work Email', 'E-mail professionnel', 'Correo', 'E-Mail')}</label>
                  <input
                    type="email"
                    required
                    value={empEmail}
                    onChange={(e) => setEmpEmail(e.target.value)}
                    placeholder="j.dupont@mupikou.io"
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{tr('Role', 'Rôle RBAC', 'Rol', 'Rolle')}</label>
                  <select
                    value={empRoleId}
                    onChange={(e) => setEmpRoleId(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>{r.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{tr('Department', 'Service', 'Departamento', 'Abteilung')}</label>
                  <input
                    type="text"
                    value={empDept}
                    onChange={(e) => setEmpDept(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">{tr('Hub', 'Site', 'Sede', 'Standort')}</label>
                  <input
                    type="text"
                    value={empLoc}
                    onChange={(e) => setEmpLoc(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                  />
                </div>
                <div>
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" /> {tr('Add Employee', 'Ajouter employé', 'Añadir', 'Hinzufügen')}
                  </button>
                </div>
              </form>
            </Can>

            <div className="overflow-x-auto border border-[var(--aurora-border)] rounded-xl">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                    <th className="py-3 px-4">{tr('Employee', 'Employé', 'Empleado', 'Mitarbeiter')}</th>
                    <th className="py-3 px-4">{tr('Department / Hub', 'Service / Site', 'Departamento', 'Abteilung')}</th>
                    <th className="py-3 px-4">{tr('Assigned Role', 'Rôle attribué', 'Rol asignado', 'Zugewiesene Rolle')}</th>
                    <th className="py-3 px-4">{tr('Status', 'Statut', 'Estado', 'Status')}</th>
                    <th className="py-3 px-4 text-right">{tr('Actions', 'Actions', 'Acciones', 'Aktionen')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
                  {employees.map((emp) => {
                    const roleObj = roles.find((r) => r.id === emp.roleId);
                    const isCurrent = emp.id === activeEmployee.id;
                    return (
                      <tr key={emp.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900 dark:text-white">{emp.name}</div>
                          <div className="text-[11px] text-slate-500">{emp.email}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-medium">{emp.department}</div>
                          <div className="text-[11px] text-slate-500">{emp.location}</div>
                        </td>
                        <td className="py-3 px-4">
                          <Can
                            I="update"
                            a="admin"
                            fallback={<span className="font-semibold">{roleObj?.name || emp.roleId}</span>}
                          >
                            <select
                              aria-label={`Role for ${emp.name}`}
                              value={emp.roleId}
                              onChange={(e) => {
                                updateEmployeeRole(emp.id, e.target.value);
                                showToast(tr('Employee role updated', 'Rôle employé mis à jour', 'Rol actualizado', 'Rolle aktualisiert'));
                              }}
                              className="px-2.5 py-1 rounded-md border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-medium"
                            >
                              {roles.map((r) => (
                                <option key={r.id} value={r.id}>{r.name}</option>
                              ))}
                            </select>
                          </Can>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded-full font-semibold ${
                              emp.status === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                            }`}
                          >
                            {emp.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => switchActiveEmployee(emp.id)}
                              disabled={isCurrent}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold ${
                                isCurrent
                                  ? 'bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]'
                                  : 'border border-[var(--aurora-border)] hover:bg-slate-100 dark:hover:bg-slate-800'
                              }`}
                            >
                              <UserCheck className="w-3 h-3" />
                              {isCurrent ? tr('Active', 'Actif', 'Activo', 'Aktiv') : tr('Switch Profile', 'Tester ce profil', 'Probar perfil', 'Profil testen')}
                            </button>
                            {emp.id !== 'emp_01' && (
                              <Can I="update" a="admin">
                                <button
                                  type="button"
                                  onClick={() => toggleEmployeeStatus(emp.id)}
                                  className="px-2.5 py-1 rounded-md border border-[var(--aurora-border)] text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  {emp.status === 'Active' ? tr('Suspend', 'Suspendre', 'Suspender', 'Sperren') : tr('Activate', 'Activer', 'Activar', 'Aktivieren')}
                                </button>
                              </Can>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : activeTab === 'audit-logs' ? (
          <Can
            I="read_logs"
            a="admin"
            fallback={
              <div className="p-6 rounded-xl border border-[var(--aurora-border)] text-xs text-slate-500">
                {tr('admin:read_logs permission required to inspect audit trails.', 'Permission admin:read_logs requise pour consulter les journaux d’audit.', 'Permiso requerido.', 'Berechtigung erforderlich.')}
              </div>
            }
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={logSearch}
                    onChange={(e) => setLogSearch(e.target.value)}
                    placeholder={tr('Filter by actor, action, details...', 'Filtrer par employé, action, détail...', 'Filtrar registros...', 'Protokolle filtern...')}
                    className="pl-8 pr-3 py-1.5 w-72 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs outline-none"
                  />
                </div>
                <select
                  value={logModule}
                  onChange={(e) => setLogModule(e.target.value as 'all' | ErpModule)}
                  className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs"
                >
                  <option value="all">{tr('All Modules', 'Tous les modules', 'Todos los módulos', 'Alle Module')}</option>
                  {ERP_MODULES_META.map((m) => (
                    <option key={m.id} value={m.id}>{tr(m.labelEn, m.labelFr)}</option>
                  ))}
                </select>
              </div>

              <div className="overflow-x-auto border border-[var(--aurora-border)] rounded-xl">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                      <th className="py-3 px-4">{tr('Timestamp', 'Horodatage', 'Fecha/Hora', 'Zeitstempel')}</th>
                      <th className="py-3 px-4">{tr('Actor & Role', 'Utilisateur & Rôle', 'Usuario y Rol', 'Benutzer & Rolle')}</th>
                      <th className="py-3 px-4">{tr('Module', 'Module', 'Módulo', 'Modul')}</th>
                      <th className="py-3 px-4">{tr('Action', 'Action', 'Acción', 'Aktion')}</th>
                      <th className="py-3 px-4">{tr('Details', 'Détails', 'Detalles', 'Details')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
                    {filteredLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-mono-num text-slate-500 whitespace-nowrap">{log.timestamp}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-semibold text-slate-900 dark:text-white">{log.userName}</div>
                          <div className="text-[11px] text-slate-500">{log.roleName}</div>
                        </td>
                        <td className="py-3 px-4 font-mono-num text-[var(--aurora-primary)]">{log.module}</td>
                        <td className="py-3 px-4 font-mono-num font-semibold">{log.action}</td>
                        <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </Can>
        ) : (
          <div className="space-y-6">
            {/* Role selector & New Custom Role */}
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap gap-2">
                {roles.map((r) => {
                  const isSel = selectedRole?.id === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRoleId(r.id)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                        isSel
                          ? 'bg-[var(--aurora-primary)] border-[var(--aurora-primary)] text-white'
                          : 'border-[var(--aurora-border)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      {r.name} ({r.permissionIds.length})
                    </button>
                  );
                })}
              </div>
              {selectedRole && !selectedRole.isSystem && (
                <Can I="delete" a="admin">
                  <button
                    type="button"
                    onClick={() => {
                      deleteCustomRole(selectedRole.id);
                      setSelectedRoleId('role_admin');
                      showToast(tr('Custom role deleted', 'Rôle personnalisé supprimé', 'Rol eliminado', 'Rolle gelöscht'));
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 text-xs font-semibold"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> {tr('Delete Role', 'Supprimer ce rôle', 'Eliminar rol', 'Rolle löschen')}
                  </button>
                </Can>
              )}
            </div>

            <Can I="create" a="admin">
              <form
                onSubmit={handleCreateRole}
                className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap items-end gap-3"
              >
                <div className="min-w-[180px]">
                  <label className="block text-xs font-semibold mb-1">{tr('New Custom Role', 'Créer un rôle personnalisé', 'Nuevo rol', 'Neue Rolle')}</label>
                  <input
                    type="text"
                    required
                    value={roleName}
                    onChange={(e) => setRoleName(e.target.value)}
                    placeholder={tr('e.g. Quality Inspector', 'ex. Contrôleur Qualité', 'ej. Inspector Calidad', 'z. B. Qualitätsprüfer')}
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                  />
                </div>
                <div className="flex-1 min-w-[220px]">
                  <label className="block text-xs font-semibold mb-1">{tr('Description', 'Description du périmètre', 'Descripción', 'Beschreibung')}</label>
                  <input
                    type="text"
                    value={roleDesc}
                    onChange={(e) => setRoleDesc(e.target.value)}
                    placeholder={tr('Role scope summary...', 'Périmètre de responsabilité...', 'Resumen...', 'Aufgabenbereich...')}
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> {tr('Create Role', 'Créer le rôle', 'Crear rol', 'Rolle erstellen')}
                </button>
              </form>
            </Can>

            {selectedRole && (
              <div className="border border-[var(--aurora-border)] rounded-xl overflow-hidden">
                <div className="px-4 py-3 bg-[var(--aurora-surface-subtle)] border-b border-[var(--aurora-border)] flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900 dark:text-white">{selectedRole.name}</div>
                    <div className="text-xs text-slate-500">{tr(selectedRole.descriptionEn, selectedRole.descriptionFr)}</div>
                  </div>
                  <div className="text-xs font-semibold tabular-nums text-[var(--aurora-primary)]">
                    {selectedRole.permissionIds.length} / {ERP_PERMISSIONS.length} {tr('permissions active', 'permissions actives', 'permisos activos', 'Berechtigungen')}
                  </div>
                </div>
                <div className="divide-y divide-[var(--aurora-border)]">
                  {ERP_MODULES_META.map((mod) => {
                    const modPerms = ERP_PERMISSIONS.filter((p) => p.module === mod.id);
                    return (
                      <div key={mod.id} className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        <div className="min-w-[210px]">
                          <div className="text-xs font-bold text-slate-900 dark:text-white">
                            {tr(mod.labelEn, mod.labelFr)}
                          </div>
                          <div className="text-[11px] font-mono-num text-slate-500">
                            {mod.id} · {mod.tier === 'core' ? 'Core RBAC' : 'ERP Module'}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {modPerms.map((perm) => {
                            const checked = selectedRole.permissionIds.includes(perm.id);
                            const isLockedAdmin = (selectedRole.id === 'role_admin' && perm.module === 'admin') || !can('update', 'admin');
                            return (
                              <label
                                key={perm.id}
                                title={tr(perm.descriptionEn, perm.descriptionFr)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer select-none transition-colors ${
                                  checked
                                    ? 'bg-[var(--aurora-primary-soft)] border-[var(--aurora-primary)] text-[var(--aurora-primary)] font-semibold'
                                    : 'border-[var(--aurora-border)] text-slate-600 dark:text-slate-300'
                                } ${isLockedAdmin ? 'opacity-70 cursor-not-allowed' : ''}`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={isLockedAdmin}
                                  onChange={() => {
                                    toggleRolePermission(selectedRole.id, perm.id);
                                    showToast(`${perm.id} ${checked ? tr('revoked', 'retirée') : tr('granted', 'accordée')}`);
                                  }}
                                  className="rounded border-slate-300"
                                />
                                <span className="font-mono-num">{perm.action}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
