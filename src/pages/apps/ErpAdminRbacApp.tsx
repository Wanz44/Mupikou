import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Users,
  KeyRound,
  ScrollText,
  Plus,
  Trash2,
  Search,
  RefreshCw,
  AlertTriangle,
  Lock,
  Power,
  X,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { Can } from '../../components/auth/Can';
import {
  ERP_MODULES_META,
  ERP_PERMISSIONS,
  INITIAL_ERP_ROLES,
  type ErpModule,
} from '../../utils/rbac';
import {
  createCompanyUser,
  fetchCompanyUsers,
  updateCompanyUser,
  type CompanyUserItem,
} from '../../utils/usersApi';

function AdminUsersNeonPanel() {
  const { authUser, getAuthToken, logoutCompany, showToast } = useAurora();
  const canManage = authUser?.role === 'owner' || authUser?.rbacRoleId === 'role_admin';

  const [users, setUsers] = useState<CompanyUserItem[]>([]);
  const [dbConfigured, setDbConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [rbacRoleId, setRbacRoleId] = useState('role_sales');
  const [password, setPassword] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [resetTarget, setResetTarget] = useState<CompanyUserItem | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSaving, setResetSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      setUsers([]);
      return;
    }
    setLoading(true);
    setError(null);
    const res = await fetchCompanyUsers(getAuthToken(), logoutCompany);
    if (!res.ok) {
      setError(res.error.message);
      setUsers([]);
      setLoading(false);
      return;
    }
    setUsers(res.data.items);
    setDbConfigured(res.data.databaseConfigured);
    setLoading(false);
  }, [canManage, getAuthToken, logoutCompany]);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (password.length < 8) {
      setCreateError('Le mot de passe temporaire doit contenir au moins 8 caractères.');
      return;
    }
    setCreating(true);
    const res = await createCompanyUser(
      getAuthToken(),
      {
        name: name.trim(),
        email: email.trim(),
        rbacRoleId,
        password,
      },
      logoutCompany
    );
    setCreating(false);
    if (!res.ok) {
      setCreateError(res.error.message);
      return;
    }
    setName('');
    setEmail('');
    setPassword('');
    showToast(`Utilisateur ${res.data.item.name} créé avec succès.`);
    await loadUsers();
  };

  const handleRoleChange = async (user: CompanyUserItem, nextRoleId: string) => {
    setBusyUserId(user.id);
    setError(null);
    const res = await updateCompanyUser(
      getAuthToken(),
      user.id,
      { rbacRoleId: nextRoleId },
      logoutCompany
    );
    setBusyUserId(null);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === user.id ? res.data.item : u)));
    showToast(`Rôle de ${user.name} mis à jour.`);
  };

  const handleToggleActive = async (user: CompanyUserItem) => {
    setBusyUserId(user.id);
    setError(null);
    const res = await updateCompanyUser(
      getAuthToken(),
      user.id,
      { actif: !user.actif },
      logoutCompany
    );
    setBusyUserId(null);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === user.id ? res.data.item : u)));
    showToast(
      res.data.item.actif
        ? `Compte ${user.name} réactivé.`
        : `Compte ${user.name} désactivé.`
    );
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    if (resetPassword.length < 8) {
      setResetError('Le nouveau mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    setResetSaving(true);
    const res = await updateCompanyUser(
      getAuthToken(),
      resetTarget.id,
      { password: resetPassword },
      logoutCompany
    );
    setResetSaving(false);
    if (!res.ok) {
      setResetError(res.error.message);
      return;
    }
    showToast(`Mot de passe réinitialisé pour ${resetTarget.name}.`);
    setResetTarget(null);
    setResetPassword('');
  };

  if (!canManage) {
    return (
      <div
        role="alert"
        className="p-6 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-900/20 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2"
      >
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>Accès refusé : la gestion des utilisateurs est réservée au propriétaire ou au rôle Administrateur.</span>
      </div>
    );
  }

  const activeCount = users.filter((u) => u.actif).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Comptes utilisateurs de l’entreprise
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {users.length} compte(s) · {activeCount} actif(s)
            {dbConfigured === false
              ? ' · Mode aperçu mémoire (DATABASE_URL non configuré)'
              : dbConfigured === true
                ? ' · Synchronisé avec Neon PostgreSQL (mupikou_users)'
                : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadUsers()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Actualiser
        </button>
      </div>

      <Can I="create" a="admin">
        <form
          onSubmit={handleCreate}
          className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] space-y-3"
        >
          <div className="text-xs font-bold text-slate-900 dark:text-white">
            Ajouter un membre à mon entreprise
          </div>
          {createError && (
            <div
              role="alert"
              className="p-3 rounded-lg border border-rose-200 bg-rose-50 dark:bg-rose-900/20 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{createError}</span>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs">
            <div className="md:col-span-3">
              <label className="block font-semibold mb-1">Nom complet *</label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ex. Jean Dupont"
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)]"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block font-semibold mb-1">E-mail professionnel *</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="j.dupont@entreprise.cd"
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)]"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">Rôle RBAC *</label>
              <select
                value={rbacRoleId}
                onChange={(e) => setRbacRoleId(e.target.value)}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)]"
              >
                {INITIAL_ERP_ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1">Mot de passe temporaire *</label>
              <input
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 8 caractères"
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)]"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={creating}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white font-semibold disabled:opacity-60"
              >
                <Plus className="w-3.5 h-3.5" />
                {creating ? 'Création...' : 'Créer membre'}
              </button>
            </div>
          </div>
        </form>
      </Can>

      {error && (
        <div
          role="alert"
          className="p-4 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-900/20 dark:border-rose-800 text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2 font-medium">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadUsers()}
            className="px-3 py-1 rounded-lg border border-rose-300 dark:border-rose-700 font-semibold"
          >
            Réessayer
          </button>
        </div>
      )}

      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
          <div className="w-6 h-6 rounded-full border-2 border-[var(--aurora-border)] border-t-[var(--aurora-primary)] animate-spin" />
          <span>Chargement des utilisateurs...</span>
        </div>
      ) : users.length === 0 ? (
        <div className="py-10 px-6 rounded-xl border border-dashed border-[var(--aurora-border)] text-center text-xs text-slate-500">
          Aucun utilisateur trouvé pour votre entreprise.
        </div>
      ) : (
        <div className="overflow-x-auto border border-[var(--aurora-border)] rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">Utilisateur</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Rôle RBAC</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {users.map((u) => {
                const isOwner = u.role === 'owner';
                const isSelf = u.id === authUser?.id;
                const roleMeta = INITIAL_ERP_ROLES.find((r) => r.id === u.rbacRoleId);
                const busy = busyUserId === u.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {u.name} {isSelf ? <span className="text-[11px] text-slate-500">(Vous)</span> : null}
                      </div>
                      <div className="text-[11px] text-slate-500">{u.email}</div>
                    </td>
                    <td className="py-3 px-4 font-medium">
                      {isOwner ? (
                        <span className="inline-flex items-center gap-1 text-[var(--aurora-primary)] font-semibold">
                          <Lock className="w-3 h-3" /> Propriétaire
                        </span>
                      ) : (
                        'Membre'
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {isOwner ? (
                        <span className="font-semibold">{roleMeta?.name || 'Administrateur'}</span>
                      ) : (
                        <Can
                          I="update"
                          a="admin"
                          fallback={<span className="font-semibold">{roleMeta?.name || u.rbacRoleId}</span>}
                        >
                          <select
                            aria-label={`Rôle pour ${u.name}`}
                            disabled={busy}
                            value={u.rbacRoleId}
                            onChange={(e) => void handleRoleChange(u, e.target.value)}
                            className="px-2.5 py-1 rounded-md border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-medium disabled:opacity-60"
                          >
                            {INITIAL_ERP_ROLES.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        </Can>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full font-semibold ${
                          u.actif
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                        }`}
                      >
                        {u.actif ? 'Actif' : 'Désactivé'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isOwner ? (
                        <span className="text-[11px] text-slate-400">Compte protégé</span>
                      ) : (
                        <Can I="update" a="admin">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => {
                                setResetTarget(u);
                                setResetPassword('');
                                setResetError(null);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[var(--aurora-border)] font-medium hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-60"
                            >
                              <KeyRound className="w-3 h-3" /> Réinitialiser MDP
                            </button>
                            {!isSelf && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleToggleActive(u)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-medium disabled:opacity-60 ${
                                  u.actif
                                    ? 'border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-900/20'
                                    : 'border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/20'
                                }`}
                              >
                                <Power className="w-3 h-3" />
                                {u.actif ? 'Désactiver' : 'Activer'}
                              </button>
                            )}
                          </div>
                        </Can>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {resetTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--aurora-border)] flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Réinitialiser le mot de passe
              </h3>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                aria-label="Fermer"
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleResetPasswordSubmit} className="p-5 space-y-4 text-xs">
              <p className="text-slate-600 dark:text-slate-300">
                Définissez un nouveau mot de passe temporaire pour{' '}
                <strong className="text-slate-900 dark:text-white">{resetTarget.name}</strong> ({resetTarget.email}).
              </p>
              {resetError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg border border-rose-200 bg-rose-50 dark:bg-rose-900/20 dark:border-rose-800 text-rose-700 dark:text-rose-300"
                >
                  {resetError}
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Nouveau mot de passe (min. 8 caractères) *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] bg-transparent"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--aurora-border)]">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-1.5 rounded-lg border border-[var(--aurora-border)] font-semibold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={resetSaving}
                  className="px-4 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white font-semibold disabled:opacity-60"
                >
                  {resetSaving ? 'Enregistrement...' : 'Enregistrer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export function ErpAdminRbacApp({ subRoute }: { subRoute: string }) {
  const {
    roles,
    employees,
    activeEmployee,
    activeRole,
    createRole,
    toggleRolePermission,
    deleteCustomRole,
    auditLogs,
    navigate,
    showToast,
    tr,
    can,
  } = useAurora();

  const activeTab = subRoute || 'rbac';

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
          <AdminUsersNeonPanel />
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
