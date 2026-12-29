import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  Eye,
  EyeOff,
  Plus,
  Power,
  RefreshCw,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import {
  createCompany,
  fetchCompanies,
  setCompanyStatus,
  type CompanySummaryItem,
} from '../../utils/companiesApi';
import { ConfirmDialog } from '../../components/shell/ConfirmDialog';
import { formatUserErrorMessage } from '../../utils/toast';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SuperAdminCompaniesPage() {
  const { authUser, getAuthToken, showToast, refreshSession, settings, tr } = useAurora();
  const isSuperAdmin = Boolean(authUser?.superAdmin);

  const [companies, setCompanies] = useState<CompanySummaryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [companyName, setCompanyName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [showTempPassword, setShowTempPassword] = useState(false);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [formBannerError, setFormBannerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [busyId, setBusyId] = useState<string | null>(null);
  const [pendingToggle, setPendingToggle] = useState<CompanySummaryItem | null>(null);

  const loadCompanies = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoading(true);
    setErrorMsg(null);
    const res = await fetchCompanies(getAuthToken(), () => {
      void refreshSession();
    });
    if (res.ok) {
      setCompanies(Array.isArray(res.data.items) ? res.data.items : []);
    } else {
      setErrorMsg(formatUserErrorMessage(res.error.message, settings.language));
    }
    setLoading(false);
  }, [getAuthToken, isSuperAdmin, refreshSession, settings.language]);

  useEffect(() => {
    void loadCompanies();
  }, [loadCompanies]);

  if (!isSuperAdmin) {
    return (
      <div className="p-6 max-w-2xl mx-auto">
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 p-6 space-y-2 text-rose-800 dark:text-rose-200"
        >
          <div className="flex items-center gap-2 font-bold text-base">
            <ShieldAlert className="w-5 h-5" />
            {tr('Access restricted', 'Accès réservé au super administrateur')}
          </div>
          <p className="text-xs leading-relaxed">
            {tr(
              'Only platform super administrators can view or manage companies.',
              'Seul le super administrateur de la plateforme peut consulter, créer, suspendre ou réactiver des entreprises.'
            )}
          </p>
        </div>
      </div>
    );
  }

  const resetCreateForm = () => {
    setCompanyName('');
    setOwnerName('');
    setOwnerEmail('');
    setTemporaryPassword('');
    setShowTempPassword(false);
    setFormErrors({});
    setFormBannerError(null);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setFormErrors({});
    setFormBannerError(null);

    const errs: Record<string, string> = {};
    if (companyName.trim().length < 2) {
      errs.companyName = tr('Company name must be at least 2 characters.', 'Le nom de l’entreprise doit contenir au moins 2 caractères.');
    }
    if (ownerName.trim().length < 2) {
      errs.ownerName = tr('Owner name must be at least 2 characters.', 'Le nom de l’administrateur doit contenir au moins 2 caractères.');
    }
    if (!EMAIL_RE.test(ownerEmail.trim())) {
      errs.ownerEmail = tr('Enter a valid email address.', 'Saisissez une adresse e-mail valide.');
    }
    if (temporaryPassword.length < 8) {
      errs.temporaryPassword = tr('Temporary password must be at least 8 characters.', 'Le mot de passe temporaire doit contenir au moins 8 caractères.');
    }

    if (Object.keys(errs).length > 0) {
      setFormErrors(errs);
      return;
    }

    setSubmitting(true);
    const toastId = showToast(
      tr('Creating company...', 'Création de l’entreprise en cours...'),
      'loading'
    );
    try {
      const res = await createCompany(
        getAuthToken(),
        {
          companyName: companyName.trim(),
          ownerName: ownerName.trim(),
          ownerEmail: ownerEmail.trim(),
          temporaryPassword,
        },
        () => {
          void refreshSession();
        }
      );
      if (!res.ok) {
        const msg = formatUserErrorMessage(res.error.message, settings.language);
        if (res.error.status === 409) {
          setFormErrors({ ownerEmail: msg });
        } else {
          setFormBannerError(msg);
        }
        showToast(msg, 'error', { id: toastId });
        return;
      }

      setCompanies((prev) => [res.data.item, ...prev]);
      setCreateOpen(false);
      resetCreateForm();
      showToast(
        tr(
          `Company "${res.data.item.name}" created. Owner must change password on first login.`,
          `Entreprise « ${res.data.item.name} » créée avec son administrateur. Il devra changer son mot de passe à la première connexion.`
        ),
        'success',
        { id: toastId }
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleCompanyStatus = async (company: CompanySummaryItem) => {
    if (busyId) return;
    const nextActif = !company.actif;
    setBusyId(company.id);
    const toastId = showToast(
      nextActif
        ? tr('Reactivating company...', 'Réactivation de l’entreprise...')
        : tr('Suspending company...', 'Suspension de l’entreprise...'),
      'loading'
    );
    try {
      const res = await setCompanyStatus(getAuthToken(), company.id, nextActif, () => {
        void refreshSession();
      });
      if (!res.ok) {
        const msg = formatUserErrorMessage(res.error.message, settings.language);
        showToast(msg, 'error', { id: toastId });
        return;
      }
      setCompanies((prev) => prev.map((c) => (c.id === company.id ? res.data.item : c)));
      showToast(
        nextActif
          ? tr(`Company "${company.name}" reactivated.`, `Entreprise « ${company.name} » réactivée.`)
          : tr(`Company "${company.name}" suspended. Its users can no longer sign in.`, `Entreprise « ${company.name} » suspendue. Ses utilisateurs ne peuvent plus accéder à l’application.`),
        'success',
        { id: toastId }
      );
    } finally {
      setBusyId(null);
      setPendingToggle(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--aurora-primary)]">
            <Building2 className="w-3.5 h-3.5" />
            {tr('Platform Administration', 'Administration plateforme')}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            {tr('Companies', 'Entreprises')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {tr(
              'Create, suspend, or reactivate tenant companies and their initial administrator accounts.',
              'Créez, suspendez ou réactivez les entreprises et leurs comptes administrateurs initiaux.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadCompanies()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 min-h-[40px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            {tr('Refresh', 'Actualiser')}
          </button>
          <button
            type="button"
            onClick={() => {
              resetCreateForm();
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold hover:opacity-95 min-h-[40px]"
          >
            <Plus className="w-4 h-4" />
            {tr('New company', 'Nouvelle entreprise')}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 px-4 py-3 text-xs font-medium text-rose-700 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      <div className="rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-[11px] uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3 font-semibold">{tr('Company', 'Entreprise')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Status', 'Statut')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Administrator', 'Administrateur')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Users', 'Utilisateurs')}</th>
                <th className="px-4 py-3 font-semibold">{tr('Created', 'Créée le')}</th>
                <th className="px-4 py-3 font-semibold text-right">{tr('Actions', 'Actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    {tr('Loading companies...', 'Chargement des entreprises...')}
                  </td>
                </tr>
              ) : companies.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                    {tr('No companies found.', 'Aucune entreprise enregistrée.')}
                  </td>
                </tr>
              ) : (
                companies.map((company) => {
                  const isBusy = busyId === company.id;
                  const createdLabel = company.createdAt
                    ? new Date(company.createdAt).toLocaleDateString('fr-FR')
                    : '—';
                  return (
                    <tr key={company.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3.5">
                        <div className="font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                          <span>{company.name}</span>
                          {company.isCurrentUserCompany && (
                            <span className="px-1.5 py-0.5 rounded bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)] text-[10px] font-semibold">
                              {tr('Current', 'Votre entreprise')}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono">{company.id}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            company.actif
                              ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                          }`}
                        >
                          {company.actif ? tr('Active', 'Active') : tr('Suspended', 'Suspendue')}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="font-medium text-slate-800 dark:text-slate-200">
                          {company.ownerName || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">{company.ownerEmail || '—'}</div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1 font-mono-num text-slate-700 dark:text-slate-300">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          {company.userCount}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-500 font-mono-num">{createdLabel}</td>
                      <td className="px-4 py-3.5 text-right">
                        {company.actif ? (
                          <button
                            type="button"
                            disabled={company.isCurrentUserCompany || isBusy}
                            title={
                              company.isCurrentUserCompany
                                ? tr('You cannot suspend your own company.', 'Vous ne pouvez pas suspendre votre propre entreprise.')
                                : undefined
                            }
                            onClick={() => setPendingToggle(company)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-900/30 font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Power className="w-3.5 h-3.5" />
                            {tr('Suspend', 'Suspendre')}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleToggleCompanyStatus(company)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-900/30 font-semibold disabled:opacity-40"
                          >
                            <Power className="w-3.5 h-3.5" />
                            {tr('Reactivate', 'Réactiver')}
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create company modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-[70] bg-slate-900/60 backdrop-blur-[1px] flex items-center justify-center p-4"
          onClick={() => {
            if (!submitting) setCreateOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-company-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--aurora-border)] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Building2 className="w-4 h-4 text-[var(--aurora-primary)]" />
                <h2 id="create-company-title" className="text-sm font-bold text-slate-900 dark:text-white">
                  {tr('Create company', 'Créer une entreprise')}
                </h2>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setCreateOpen(false)}
                aria-label={tr('Close', 'Fermer')}
                className="p-1 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} noValidate className="p-5 space-y-4">
              {formBannerError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-900/20 text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {formBannerError}
                </div>
              )}

              <div>
                <label htmlFor="sa-company-name" className="block text-xs font-semibold mb-1.5">
                  {tr('Company name', 'Nom de l’entreprise')}
                </label>
                <input
                  id="sa-company-name"
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="ex. Société Lumière SARL"
                  className={`w-full min-h-[42px] px-3.5 py-2 rounded-lg border bg-transparent text-sm outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30 ${
                    formErrors.companyName ? 'border-rose-400' : 'border-[var(--aurora-border)]'
                  }`}
                />
                {formErrors.companyName && (
                  <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {formErrors.companyName}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="sa-owner-name" className="block text-xs font-semibold mb-1.5">
                  {tr('Initial administrator name', 'Nom de l’administrateur initial')}
                </label>
                <input
                  id="sa-owner-name"
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="ex. Aminata Diallo"
                  className={`w-full min-h-[42px] px-3.5 py-2 rounded-lg border bg-transparent text-sm outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30 ${
                    formErrors.ownerName ? 'border-rose-400' : 'border-[var(--aurora-border)]'
                  }`}
                />
                {formErrors.ownerName && (
                  <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {formErrors.ownerName}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="sa-owner-email" className="block text-xs font-semibold mb-1.5">
                  {tr('Administrator email', 'E-mail de l’administrateur')}
                </label>
                <input
                  id="sa-owner-email"
                  type="email"
                  value={ownerEmail}
                  onChange={(e) => setOwnerEmail(e.target.value)}
                  placeholder="admin@entreprise.com"
                  className={`w-full min-h-[42px] px-3.5 py-2 rounded-lg border bg-transparent text-sm outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30 ${
                    formErrors.ownerEmail ? 'border-rose-400' : 'border-[var(--aurora-border)]'
                  }`}
                />
                {formErrors.ownerEmail && (
                  <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {formErrors.ownerEmail}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="sa-temp-password" className="block text-xs font-semibold mb-1.5">
                  {tr('Temporary password (min. 8 characters)', 'Mot de passe temporaire (min. 8 caractères)')}
                </label>
                <div className="relative">
                  <input
                    id="sa-temp-password"
                    type={showTempPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={temporaryPassword}
                    onChange={(e) => setTemporaryPassword(e.target.value)}
                    placeholder="••••••••"
                    className={`w-full min-h-[42px] pl-3.5 pr-11 py-2 rounded-lg border bg-transparent text-sm outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30 ${
                      formErrors.temporaryPassword ? 'border-rose-400' : 'border-[var(--aurora-border)]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowTempPassword((v) => !v)}
                    aria-label={showTempPassword ? tr('Hide password', 'Masquer') : tr('Show password', 'Afficher')}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    {showTempPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {formErrors.temporaryPassword && (
                  <p role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {formErrors.temporaryPassword}
                  </p>
                )}
                <p className="mt-1 text-[11px] text-slate-500">
                  {tr(
                    'The administrator will be forced to change this password on first login.',
                    'L’administrateur devra changer ce mot de passe dès sa première connexion.'
                  )}
                </p>
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
                >
                  {tr('Cancel', 'Annuler')}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60"
                >
                  {submitting ? tr('Creating...', 'Création...') : tr('Create company', 'Créer l’entreprise')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(pendingToggle)}
        title={tr('Suspend company?', 'Suspendre cette entreprise ?')}
        description={
          pendingToggle ? (
            <>
              <p>
                {tr(
                  `Users from "${pendingToggle.name}" will immediately lose access and be unable to sign in until reactivated.`,
                  `Les utilisateurs de « ${pendingToggle.name} » perdront immédiatement l’accès à l’application et ne pourront plus se connecter tant que l’entreprise restera suspendue.`
                )}
              </p>
              <p className="text-[11px] text-slate-500">
                {tr('Company data is preserved.', 'Les données de l’entreprise sont conservées.')}
              </p>
            </>
          ) : null
        }
        confirmLabel={tr('Suspend', 'Suspendre')}
        cancelLabel={tr('Cancel', 'Annuler')}
        tone="danger"
        icon="power"
        loading={Boolean(pendingToggle && busyId === pendingToggle.id)}
        onConfirm={() => {
          if (pendingToggle) void handleToggleCompanyStatus(pendingToggle);
        }}
        onCancel={() => setPendingToggle(null)}
      />
    </div>
  );
}
