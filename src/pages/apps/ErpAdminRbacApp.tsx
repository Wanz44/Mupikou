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
  Save,
  CheckSquare,
  Square,
  RotateCcw,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { Can } from '../../components/auth/Can';
import { ConfirmDialog } from '../../components/shell/ConfirmDialog';
import {
  ERP_MODULES_META,
  ERP_PERMISSIONS,
  hasPermissionId,
  type ErpModule,
} from '../../utils/rbac';
import {
  createCompanyUser,
  fetchCompanyUsers,
  updateCompanyUser,
  type CompanyUserItem,
} from '../../utils/usersApi';
import {
  createCompanyRoleApi,
  deleteCompanyRoleApi,
  fetchCompanyRoles,
  updateCompanyRoleApi,
  type CompanyRoleItem,
} from '../../utils/rolesApi';

function AdminUsersNeonPanel({ onRolesCount }: { onRolesCount?: (count: number) => void }) {
  const { authUser, getAuthToken, logoutCompany, showToast } = useAurora();
  const canManage = authUser?.role === 'owner' || authUser?.rbacRoleId === 'role_admin';

  const [users, setUsers] = useState<CompanyUserItem[]>([]);
  const [companyRoles, setCompanyRoles] = useState<CompanyRoleItem[]>([]);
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
  const [deactivateTarget, setDeactivateTarget] = useState<CompanyUserItem | null>(null);
  const [resetTarget, setResetTarget] = useState<CompanyUserItem | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetSaving, setResetSaving] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!canManage) {
      setLoading(false);
      setUsers([]);
      setCompanyRoles([]);
      return;
    }
    setLoading(true);
    setError(null);
    const token = getAuthToken();
    const [usersRes, rolesRes] = await Promise.all([
      fetchCompanyUsers(token, logoutCompany),
      fetchCompanyRoles(token, logoutCompany),
    ]);
    if (!usersRes.ok) {
      setError(usersRes.error.message);
      setUsers([]);
      setLoading(false);
      return;
    }
    setUsers(usersRes.data.items);
    setDbConfigured(usersRes.data.databaseConfigured);
    if (rolesRes.ok) {
      setCompanyRoles(rolesRes.data.items);
      onRolesCount?.(rolesRes.data.items.length);
      if (
        rolesRes.data.items.length > 0 &&
        !rolesRes.data.items.some((r) => r.id === rbacRoleId)
      ) {
        const preferred =
          rolesRes.data.items.find((r) => r.id === 'role_sales') || rolesRes.data.items[0];
        setRbacRoleId(preferred.id);
      }
    } else {
      setError(rolesRes.error.message);
    }
    setLoading(false);
  }, [canManage, getAuthToken, logoutCompany, onRolesCount, rbacRoleId]);

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    if (password.length < 8) {
      setCreateError('Le mot de passe temporaire doit contenir au moins 8 caractères.');
      return;
    }
    setCreating(true);
    const toastId = showToast('Création du compte utilisateur en cours...', 'loading');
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
      showToast(res.error.message, 'error', { id: toastId });
      return;
    }
    const roleLabel =
      companyRoles.find((r) => r.id === res.data.item.rbacRoleId)?.name ||
      res.data.item.rbacRoleId;
    setName('');
    setEmail('');
    setPassword('');
    showToast(
      `Utilisateur « ${res.data.item.name} » créé avec le rôle « ${roleLabel} ».`,
      'success',
      { id: toastId }
    );
    await loadData();
  };

  const handleRoleChange = async (user: CompanyUserItem, nextRoleId: string) => {
    setBusyUserId(user.id);
    setError(null);
    const toastId = showToast(`Mise à jour du rôle de ${user.name}...`, 'loading');
    const res = await updateCompanyUser(
      getAuthToken(),
      user.id,
      { rbacRoleId: nextRoleId },
      logoutCompany
    );
    setBusyUserId(null);
    if (!res.ok) {
      setError(res.error.message);
      showToast(res.error.message, 'error', { id: toastId });
      return;
    }
    const nextRoleLabel =
      companyRoles.find((r) => r.id === nextRoleId)?.name || nextRoleId;
    setUsers((prev) => prev.map((u) => (u.id === user.id ? res.data.item : u)));
    showToast(`Rôle de ${user.name} mis à jour : ${nextRoleLabel}.`, 'success', { id: toastId });
  };

  const executeToggleActive = async (user: CompanyUserItem) => {
    setBusyUserId(user.id);
    setError(null);
    const toastId = showToast(
      user.actif ? `Désactivation du compte ${user.name}...` : `Réactivation du compte ${user.name}...`,
      'loading'
    );
    const res = await updateCompanyUser(
      getAuthToken(),
      user.id,
      { actif: !user.actif },
      logoutCompany
    );
    setBusyUserId(null);
    setDeactivateTarget(null);
    if (!res.ok) {
      setError(res.error.message);
      showToast(res.error.message, 'error', { id: toastId });
      return;
    }
    setUsers((prev) => prev.map((u) => (u.id === user.id ? res.data.item : u)));
    showToast(
      res.data.item.actif
        ? `Compte de ${user.name} réactivé.`
        : `Compte de ${user.name} désactivé. L’accès est immédiatement révoqué.`,
      res.data.item.actif ? 'success' : 'warning',
      { id: toastId }
    );
  };

  const handleToggleActive = (user: CompanyUserItem) => {
    if (user.actif) {
      setDeactivateTarget(user);
      return;
    }
    void executeToggleActive(user);
  };

  const handleResetPasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);
    if (resetPassword.length < 8) {
      setResetError('Le nouveau mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    setConfirmResetOpen(true);
  };

  const executeResetPassword = async () => {
    if (!resetTarget) return;
    setResetSaving(true);
    const toastId = showToast(`Réinitialisation du mot de passe de ${resetTarget.name}...`, 'loading');
    const res = await updateCompanyUser(
      getAuthToken(),
      resetTarget.id,
      { password: resetPassword },
      logoutCompany
    );
    setResetSaving(false);
    setConfirmResetOpen(false);
    if (!res.ok) {
      setResetError(res.error.message);
      showToast(res.error.message, 'error', { id: toastId });
      return;
    }
    showToast(`Mot de passe réinitialisé pour ${resetTarget.name}.`, 'success', { id: toastId });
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
            {users.length} compte(s) · {activeCount} actif(s) · {companyRoles.length} rôle(s) disponible(s)
            {dbConfigured === false
              ? ' · Mode aperçu mémoire (DATABASE_URL non configuré)'
              : dbConfigured === true
                ? ' · Synchronisé avec Neon PostgreSQL (mupikou_users)'
                : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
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
                disabled={companyRoles.length === 0}
                className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)]"
              >
                {companyRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}{r.isSystem ? '' : ' (personnalisé)'}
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
                disabled={creating || companyRoles.length === 0}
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
            onClick={() => void loadData()}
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
                const roleMeta = companyRoles.find((r) => r.id === u.rbacRoleId);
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
                            disabled={busy || companyRoles.length === 0}
                            value={u.rbacRoleId}
                            onChange={(e) => void handleRoleChange(u, e.target.value)}
                            className="px-2.5 py-1 rounded-md border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-medium disabled:opacity-60"
                          >
                            {!roleMeta && (
                              <option value={u.rbacRoleId}>{u.rbacRoleId}</option>
                            )}
                            {companyRoles.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}{r.isSystem ? '' : ' (personnalisé)'}
                              </option>
                            ))}
                          </select>
                        </Can>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            u.actif
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                          }`}
                        >
                          {u.actif ? 'Actif' : 'Désactivé'}
                        </span>
                        {u.mustChangePassword && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800">
                            MDP à changer
                          </span>
                        )}
                      </div>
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

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        title="Désactiver ce compte utilisateur ?"
        description={
          deactivateTarget ? (
            <>
              Le compte de <strong className="text-slate-900 dark:text-white">{deactivateTarget.name}</strong> ({deactivateTarget.email}) sera immédiatement désactivé. Cet utilisateur ne pourra plus se connecter tant qu’un administrateur ne le réactive pas.
            </>
          ) : null
        }
        confirmLabel="Désactiver le compte"
        tone="danger"
        icon="power"
        loading={Boolean(deactivateTarget && busyUserId === deactivateTarget.id)}
        onCancel={() => setDeactivateTarget(null)}
        onConfirm={() => {
          if (deactivateTarget) void executeToggleActive(deactivateTarget);
        }}
      />

      <ConfirmDialog
        open={Boolean(resetTarget && confirmResetOpen)}
        title="Confirmer la réinitialisation du mot de passe"
        description={
          resetTarget ? (
            <>
              Voulez-vous remplacer immédiatement le mot de passe de{' '}
              <strong className="text-slate-900 dark:text-white">{resetTarget.name}</strong> ({resetTarget.email}) ? Son ancien mot de passe ne fonctionnera plus.
            </>
          ) : null
        }
        confirmLabel="Réinitialiser le mot de passe"
        tone="warning"
        icon="key"
        loading={resetSaving}
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => void executeResetPassword()}
      />
    </div>
  );
}

function AdminRolesNeonPanel({ onRolesCount }: { onRolesCount?: (count: number) => void }) {
  const { authUser, activeRole, getAuthToken, logoutCompany, refreshSession, showToast, tr } = useAurora();
  const canManage = authUser?.role === 'owner' || authUser?.rbacRoleId === 'role_admin';

  const [roles, setRoles] = useState<CompanyRoleItem[]>([]);
  const [dbConfigured, setDbConfigured] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [draftPermissionIds, setDraftPermissionIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const [roleName, setRoleName] = useState('');
  const [roleDesc, setRoleDesc] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const loadRoles = useCallback(async (preferredId?: string) => {
    if (!canManage) {
      setLoading(false);
      setRoles([]);
      return;
    }
    setLoading(true);
    setError(null);
    const res = await fetchCompanyRoles(getAuthToken(), logoutCompany);
    if (!res.ok) {
      setError(res.error.message);
      setRoles([]);
      setLoading(false);
      return;
    }
    const items = res.data.items;
    setRoles(items);
    onRolesCount?.(items.length);
    setDbConfigured(res.data.databaseConfigured);
    const nextSelected =
      (preferredId && items.find((r) => r.id === preferredId)) ||
      items.find((r) => r.id === selectedRoleId) ||
      items[0];
    if (nextSelected) {
      setSelectedRoleId(nextSelected.id);
      setDraftPermissionIds([...nextSelected.permissionIds]);
    } else {
      setSelectedRoleId('');
      setDraftPermissionIds([]);
    }
    setLoading(false);
  }, [canManage, getAuthToken, logoutCompany, onRolesCount, selectedRoleId]);

  useEffect(() => {
    void loadRoles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canManage]);

  const selectedRole = useMemo(
    () => roles.find((r) => r.id === selectedRoleId) || null,
    [roles, selectedRoleId]
  );

  const selectRole = (role: CompanyRoleItem) => {
    setSelectedRoleId(role.id);
    setDraftPermissionIds([...role.permissionIds]);
    setError(null);
  };

  const isDirty = useMemo(() => {
    if (!selectedRole) return false;
    const saved = new Set(selectedRole.permissionIds);
    const draft = new Set(draftPermissionIds);
    if (saved.size !== draft.size) return true;
    for (const id of draft) {
      if (!saved.has(id)) return true;
    }
    return false;
  }, [selectedRole, draftPermissionIds]);

  const handleToggleDraftPermission = (permId: string) => {
    if (!selectedRole || selectedRole.isLocked) return;
    if (!draftPermissionIds.includes(permId) && !hasPermissionId(activeRole.permissionIds, permId)) {
      return;
    }
    setDraftPermissionIds((prev) =>
      prev.includes(permId) ? prev.filter((id) => id !== permId) : [...prev, permId]
    );
  };

  const handleSelectAll = () => {
    if (!selectedRole || selectedRole.isLocked) return;
    const grantable = ERP_PERMISSIONS.map((p) => p.id).filter((id) =>
      hasPermissionId(activeRole.permissionIds, id)
    );
    setDraftPermissionIds(grantable);
  };

  const handleClearAll = () => {
    if (!selectedRole || selectedRole.isLocked) return;
    setDraftPermissionIds([]);
  };

  const handleSavePermissions = async () => {
    if (!selectedRole || selectedRole.isLocked) return;
    setSaving(true);
    setError(null);
    const toastId = showToast(`Enregistrement des permissions de « ${selectedRole.name} »...`, 'loading');
    const res = await updateCompanyRoleApi(
      getAuthToken(),
      selectedRole.id,
      { permissionIds: draftPermissionIds },
      logoutCompany
    );
    setSaving(false);
    if (!res.ok) {
      setError(res.error.message);
      showToast(res.error.message, 'error', { id: toastId });
      return;
    }
    const updated = res.data.item;
    setRoles((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
    setDraftPermissionIds([...updated.permissionIds]);
    showToast(
      `Permissions de « ${updated.name} » enregistrées (${updated.permissionIds.length}/${ERP_PERMISSIONS.length}).`,
      'success',
      { id: toastId }
    );
    await refreshSession();
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);
    const trimmed = roleName.trim();
    if (trimmed.length < 2) {
      setCreateError('Le nom du rôle doit contenir au moins 2 caractères.');
      return;
    }
    setCreating(true);
    const toastId = showToast(`Création du rôle « ${trimmed} »...`, 'loading');
    const res = await createCompanyRoleApi(
      getAuthToken(),
      {
        name: trimmed,
        description: roleDesc.trim(),
        permissionIds: [],
      },
      logoutCompany
    );
    setCreating(false);
    if (!res.ok) {
      setCreateError(res.error.message);
      showToast(res.error.message, 'error', { id: toastId });
      return;
    }
    setRoleName('');
    setRoleDesc('');
    showToast(
      `Rôle « ${res.data.item.name} » créé. Cochez ses permissions puis enregistrez.`,
      'success',
      { id: toastId }
    );
    await loadRoles(res.data.item.id);
  };

  const handleDeleteRole = async () => {
    if (!selectedRole || selectedRole.isSystem || selectedRole.isLocked) return;
    setDeleting(true);
    setError(null);
    const toastId = showToast(`Suppression du rôle « ${selectedRole.name} »...`, 'loading');
    const res = await deleteCompanyRoleApi(getAuthToken(), selectedRole.id, logoutCompany);
    setDeleting(false);
    setConfirmDeleteOpen(false);
    if (!res.ok) {
      setError(res.error.message);
      showToast(res.error.message, 'error', { id: toastId });
      return;
    }
    showToast(`Rôle « ${selectedRole.name} » supprimé.`, 'success', { id: toastId });
    await loadRoles('role_admin');
  };

  if (!canManage) {
    return (
      <div
        role="alert"
        className="p-6 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-900/20 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2"
      >
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span>Accès refusé : la gestion des rôles et permissions est réservée au propriétaire ou au rôle Administrateur.</span>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-white">
            Rôles & Permissions personnalisables
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {roles.length} rôle(s) · {ERP_PERMISSIONS.length} permissions réparties sur {ERP_MODULES_META.length} modules
            {dbConfigured === false
              ? ' · Mode aperçu mémoire (DATABASE_URL non configuré)'
              : dbConfigured === true
                ? ' · Source unique : Neon PostgreSQL (mupikou_roles & mupikou_role_permissions)'
                : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadRoles()}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Actualiser
        </button>
      </div>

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
            onClick={() => void loadRoles()}
            className="px-3 py-1 rounded-lg border border-rose-300 dark:border-rose-700 font-semibold"
          >
            Réessayer
          </button>
        </div>
      )}

      <form
        onSubmit={handleCreateRole}
        className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] space-y-3"
      >
        <div className="text-xs font-bold text-slate-900 dark:text-white">
          Créer un rôle personnalisé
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
        <div className="flex flex-wrap items-end gap-3 text-xs">
          <div className="min-w-[200px]">
            <label className="block font-semibold mb-1">Nom du rôle *</label>
            <input
              type="text"
              required
              minLength={2}
              value={roleName}
              onChange={(e) => setRoleName(e.target.value)}
              placeholder="ex. Contrôleur Qualité"
              className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)]"
            />
          </div>
          <div className="flex-1 min-w-[220px]">
            <label className="block font-semibold mb-1">Description</label>
            <input
              type="text"
              value={roleDesc}
              onChange={(e) => setRoleDesc(e.target.value)}
              placeholder="Périmètre de responsabilité..."
              className="w-full px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)]"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white font-semibold disabled:opacity-60"
          >
            <Plus className="w-3.5 h-3.5" />
            {creating ? 'Création...' : 'Créer le rôle'}
          </button>
        </div>
      </form>

      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-slate-500">
          <div className="w-6 h-6 rounded-full border-2 border-[var(--aurora-border)] border-t-[var(--aurora-primary)] animate-spin" />
          <span>Chargement des rôles et permissions...</span>
        </div>
      ) : roles.length === 0 ? (
        <div className="py-10 px-6 rounded-xl border border-dashed border-[var(--aurora-border)] text-center text-xs text-slate-500">
          Aucun rôle disponible pour votre entreprise.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Role selector */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {roles.map((r) => {
                const isSel = selectedRole?.id === r.id;
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => selectRole(r)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                      isSel
                        ? 'bg-[var(--aurora-primary)] border-[var(--aurora-primary)] text-white'
                        : 'border-[var(--aurora-border)] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {r.isLocked && <Lock className="w-3 h-3" />}
                    <span>{r.name}</span>
                    <span className={isSel ? 'text-white/80' : 'text-slate-400'}>
                      ({r.permissionIds.length}/{ERP_PERMISSIONS.length})
                    </span>
                  </button>
                );
              })}
            </div>
            {selectedRole && !selectedRole.isSystem && !selectedRole.isLocked && (
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDeleteOpen(true)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-900/20 disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? 'Suppression...' : 'Supprimer ce rôle'}
              </button>
            )}
          </div>

          {selectedRole && (
            <div className="border border-[var(--aurora-border)] rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-[var(--aurora-surface-subtle)] border-b border-[var(--aurora-border)] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                    <span>{selectedRole.name}</span>
                    {selectedRole.isLocked ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                        <Lock className="w-3 h-3" /> Verrouillé (non modifiable)
                      </span>
                    ) : selectedRole.savedInDb ? (
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        Personnalisé en base
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-slate-500">
                        Préréglage initial
                      </span>
                    )}
                  </div>
                  {selectedRole.description && (
                    <div className="text-xs text-slate-500 mt-0.5">{selectedRole.description}</div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-semibold tabular-nums text-[var(--aurora-primary)] mr-1">
                    {draftPermissionIds.length} / {ERP_PERMISSIONS.length} cochée(s)
                  </span>
                  {!selectedRole.isLocked && (
                    <>
                      <button
                        type="button"
                        onClick={handleSelectAll}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--aurora-border)] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <CheckSquare className="w-3.5 h-3.5" /> Tout cocher
                      </button>
                      <button
                        type="button"
                        onClick={handleClearAll}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--aurora-border)] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Square className="w-3.5 h-3.5" /> Tout décocher
                      </button>
                      {isDirty && (
                        <button
                          type="button"
                          onClick={() => setDraftPermissionIds([...selectedRole.permissionIds])}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--aurora-border)] font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <RotateCcw className="w-3.5 h-3.5" /> Annuler
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={saving || !isDirty}
                        onClick={() => void handleSavePermissions()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white font-semibold disabled:opacity-50"
                      >
                        <Save className="w-3.5 h-3.5" />
                        {saving ? 'Enregistrement...' : 'Enregistrer les permissions'}
                      </button>
                    </>
                  )}
                </div>
              </div>

              {!selectedRole.isLocked && draftPermissionIds.length === 0 && (
                <div className="px-4 py-2.5 bg-amber-50 dark:bg-amber-900/20 border-b border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    Aucune permission sélectionnée : si vous enregistrez ce rôle, il n’aura aucun accès (ni menu, ni pages, ni API).
                  </span>
                </div>
              )}

              {!selectedRole.isLocked && isDirty && (
                <div className="px-4 py-2 bg-sky-50 dark:bg-sky-900/20 border-b border-sky-200 dark:border-sky-800 text-xs text-sky-800 dark:text-sky-300">
                  Modifications non enregistrées. Cliquez sur « Enregistrer les permissions » pour remplacer atomiquement les droits du rôle.
                </div>
              )}

              <div className="divide-y divide-[var(--aurora-border)]">
                {ERP_MODULES_META.map((mod) => {
                  const modPerms = ERP_PERMISSIONS.filter((p) => p.module === mod.id);
                  const checkedCount = modPerms.filter((p) => draftPermissionIds.includes(p.id)).length;
                  return (
                    <div key={mod.id} className="p-4 flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                      <div className="min-w-[230px]">
                        <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>{tr(mod.labelEn, mod.labelFr)}</span>
                          <span className="text-[11px] font-normal text-slate-500 tabular-nums">
                            {checkedCount}/{modPerms.length}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono-num text-slate-500 mt-0.5">
                          {mod.id} · {mod.tier === 'core' ? 'Cœur' : 'Extension ERP'}
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2 flex-1 lg:justify-end">
                        {modPerms.map((perm) => {
                          const checked = draftPermissionIds.includes(perm.id);
                          const callerHolds = hasPermissionId(activeRole.permissionIds, perm.id);
                          const disabled = selectedRole.isLocked || (!checked && !callerHolds);
                          return (
                            <label
                              key={perm.id}
                              title={tr(perm.descriptionEn, perm.descriptionFr)}
                              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs select-none transition-colors ${
                                checked
                                  ? 'bg-[var(--aurora-primary-soft)] border-[var(--aurora-primary)] text-[var(--aurora-primary)] font-semibold'
                                  : 'border-[var(--aurora-border)] text-slate-600 dark:text-slate-300'
                              } ${disabled ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50'}`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={disabled}
                                onChange={() => handleToggleDraftPermission(perm.id)}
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

      <ConfirmDialog
        open={Boolean(selectedRole && confirmDeleteOpen)}
        title="Supprimer ce rôle personnalisé ?"
        description={
          selectedRole ? (
            <>
              Êtes-vous sûr de vouloir supprimer définitivement le rôle{' '}
              <strong className="text-slate-900 dark:text-white">{selectedRole.name}</strong> ? Cette action est impossible si des utilisateurs y sont encore rattachés.
            </>
          ) : null
        }
        confirmLabel="Supprimer le rôle"
        tone="danger"
        icon="trash"
        loading={deleting}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => void handleDeleteRole()}
      />
    </div>
  );
}

export function ErpAdminRbacApp({ subRoute }: { subRoute: string }) {
  const {
    employees,
    activeEmployee,
    activeRole,
    auditLogs,
    navigate,
    tr,
  } = useAurora();

  const activeTab = subRoute || 'rbac';
  const [rolesCount, setRolesCount] = useState<number | null>(null);

  // Audit log filter
  const [logSearch, setLogSearch] = useState('');
  const [logModule, setLogModule] = useState<'all' | ErpModule>('all');

  const corePermCount = useMemo(() => ERP_PERMISSIONS.filter((p) => p.tier === 'core').length, []);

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
                `3-tier security model (Users → Roles → Permissions) · ${corePermCount} core permissions + extensions (${ERP_PERMISSIONS.length} total)`,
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

        {/* Summary Strip */}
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
              <div className="text-2xl font-bold tabular-nums mt-1">{rolesCount ?? '—'}</div>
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
          <AdminUsersNeonPanel onRolesCount={setRolesCount} />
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
          <AdminRolesNeonPanel onRolesCount={setRolesCount} />
        )}
      </div>
    </div>
  );
}
