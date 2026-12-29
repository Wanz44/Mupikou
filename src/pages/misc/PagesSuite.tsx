import React, { useState } from 'react';
import { Check, ArrowRight, Bell, ShieldCheck, AlertTriangle, Globe, Eye, EyeOff, KeyRound, LogOut, Building2, Info } from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { ASSETS } from '../../data/seedData';
import { translateNotification, type AppLanguage } from '../../utils/i18n';
import { formatUserErrorMessage } from '../../utils/toast';
import { getFirstAuthorizedPath } from '../../utils/rbac';

export function AccountSettingsPage() {
  const { settings, updateSettings, showToast, tr, authUser, isAuthenticated, navigate } = useAurora();
  const [tab, setTab] = useState<'profile' | 'security' | 'billing'>('profile');
  const [name, setName] = useState(authUser?.name || 'Captain');
  const [email, setEmail] = useState(authUser?.email || 'captain@mupikou.io');

  React.useEffect(() => {
    if (authUser) {
      setName(authUser.name);
      setEmail(authUser.email);
    }
  }, [authUser]);

  const tabs: { id: 'profile' | 'security' | 'billing'; label: string }[] = [
    { id: 'profile', label: tr('Profile', 'Profil', 'Perfil', 'Profil') },
    { id: 'security', label: tr('Security', 'Sécurité', 'Seguridad', 'Sicherheit') },
    { id: 'billing', label: tr('Billing', 'Facturation', 'Facturación', 'Abrechnung') },
  ];

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6 bg-[var(--aurora-surface)]">
      <div>
        <h1 className="text-xl font-bold">{tr('Account Settings', 'Paramètres du compte', 'Configuración de cuenta', 'Kontoeinstellungen')}</h1>
        <p className="text-xs text-slate-500">{tr('Manage profile identity, security authentication, and billing plan', 'Gérez votre identité, l’authentification sécurisée et votre abonnement', 'Gestiona tu perfil, seguridad y plan de facturación', 'Profil, Sicherheitseinstellungen und Tarif verwalten')}</p>
      </div>

      <div className="flex gap-2 border-b border-[var(--aurora-border)] pb-3">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
              tab === t.id ? 'bg-[var(--aurora-primary)] text-white' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            showToast(
              tr(
                'Simulation only: profile changes are not saved to the server yet.',
                'Action simulée : les modifications du profil ne sont pas encore enregistrées sur le serveur.',
                'Simulación: los cambios del perfil aún no se guardan en el servidor.',
                'Simulation: Profiländerungen werden noch nicht auf dem Server gespeichert.'
              ),
              'warning'
            );
          }}
          className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4"
        >
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-4">
              <img src={ASSETS.avatarCaptain} alt="Captain" referrerPolicy="no-referrer" className="w-16 h-16 rounded-full object-cover border border-slate-200" />
              <div>
                <div className="text-sm font-bold">{name}</div>
                <div className="text-xs text-slate-500">
                  {authUser?.companyName
                    ? `${authUser.companyName} · ${tr('Workspace Administrator', 'Administrateur de l’espace', 'Administrador del espacio', 'Workspace-Administrator')}`
                    : tr('Workspace Administrator', 'Administrateur de l’espace', 'Administrador del espacio', 'Workspace-Administrator')}
                </div>
              </div>
            </div>
            {!isAuthenticated && (
              <button
                type="button"
                onClick={() => navigate('/authentication/default/jwt/login')}
                className="px-3.5 py-2 rounded-lg border border-[var(--aurora-primary)] text-[var(--aurora-primary)] text-xs font-semibold hover:bg-[var(--aurora-primary-soft)]"
              >
                {tr('Sign In / Create Company', 'Connexion / Créer entreprise', 'Iniciar sesión / Crear empresa', 'Anmelden / Unternehmen erstellen')}
              </button>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Display Name', 'Nom affiché', 'Nombre visible', 'Anzeigename')}</label>
              <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Email', 'E-mail', 'Correo', 'E-Mail')}</label>
              <input value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
            </div>
          </div>
          <div className="pt-2 border-t border-[var(--aurora-border)]">
            <label className="flex items-center gap-1.5 text-xs font-semibold mb-2">
              <Globe className="w-3.5 h-3.5 text-[var(--aurora-primary)]" /> {tr('Platform Language', 'Langue de la plateforme', 'Idioma de la plataforma', 'Plattformsprache')}
            </label>
            <div className="flex flex-wrap gap-2">
              {([
                { code: 'FR', label: 'Français (FR)' },
                { code: 'EN', label: 'English (EN)' },
                { code: 'ES', label: 'Español (ES)' },
                { code: 'DE', label: 'Deutsch (DE)' },
              ] as { code: AppLanguage; label: string }[]).map((lang) => (
                <button
                  key={lang.code}
                  type="button"
                  onClick={() => {
                    updateSettings({ language: lang.code });
                    showToast(`${tr('Language:', 'Langue :', 'Idioma:', 'Sprache:')} ${lang.label}`);
                  }}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors ${
                    settings.language === lang.code
                      ? 'border-[var(--aurora-primary)] bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]'
                      : 'border-[var(--aurora-border)] text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>
          <button type="submit" className="px-5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">
            {tr('Save Changes', 'Enregistrer les modifications', 'Guardar cambios', 'Änderungen speichern')}
          </button>
        </form>
      )}

      {tab === 'security' && (
        <div className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold">{tr('Account password', 'Mot de passe du compte', 'Contraseña de la cuenta', 'Kontopasswort')}</div>
              <div className="text-xs text-slate-500">
                {tr(
                  'Change your password using your current password. If you forgot it, contact your administrator.',
                  'Modifiez votre mot de passe avec votre mot de passe actuel. En cas d’oubli, contactez votre administrateur.',
                  'Cambia tu contraseña con la contraseña actual. Si la olvidaste, contacta a tu administrador.',
                  'Ändern Sie Ihr Passwort mit dem aktuellen Passwort. Bei Verlust wenden Sie sich an Ihren Administrator.'
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => navigate('/authentication/default/jwt/set-password')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold min-h-[40px] shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {tr('Change my password', 'Changer mon mot de passe', 'Cambiar mi contraseña', 'Passwort ändern')}
            </button>
          </div>
          <div className="pt-3 border-t border-[var(--aurora-border)] flex items-start gap-2 text-xs text-slate-500">
            <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />
            <span>
              {tr(
                'Forgot your password? Contact your company administrator to issue a temporary password.',
                'Mot de passe oublié ? Contactez votre administrateur d’entreprise pour obtenir un mot de passe temporaire.',
                '¿Olvidaste tu contraseña? Contacta al administrador de tu empresa.',
                'Passwort vergessen? Kontaktieren Sie Ihren Administrator.'
              )}
            </span>
          </div>
        </div>
      )}

      {tab === 'billing' && (
        <div className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-3">
          <div className="text-sm font-bold">{tr('Enterprise Scale Plan — $99 / month', 'Forfait Enterprise Scale — 99 $ / mois', 'Plan Enterprise Scale — $99 / mes', 'Enterprise Scale Plan — $99 / Monat')}</div>
          <div className="text-xs text-slate-500">{tr('Next renewal on Jan 01, 2027 · Visa ending in 4829', 'Prochain renouvellement le 01 janv. 2027 · Visa se terminant par 4829', 'Próxima renovación 01 ene. 2027 · Visa terminada en 4829', 'Nächste Verlängerung am 01. Jan. 2027 · Visa •••• 4829')}</div>
        </div>
      )}
    </div>
  );
}

export function NotificationsPage() {
  const { notifications, markAllNotificationsRead, markNotificationRead, settings, tr } = useAurora();
  return (
    <div className="p-6 max-w-4xl mx-auto space-y-5 bg-[var(--aurora-surface)]">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">{tr('Notifications Center', 'Centre de notifications', 'Centro de notificaciones', 'Benachrichtigungszentrale')}</h1>
          <p className="text-xs text-slate-500">{tr('System alerts across orders, inventory, CRM, and payroll', 'Alertes système sur les commandes, stocks, CRM et paie', 'Alertas del sistema sobre pedidos, stock, CRM y nómina', 'Systemmeldungen zu Bestellungen, Bestand, CRM & Lohn')}</p>
        </div>
        <button
          type="button"
          onClick={markAllNotificationsRead}
          className="px-3.5 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
        >
          {tr('Mark all as read', 'Tout marquer comme lu', 'Marcar todo como leído', 'Alle als gelesen markieren')}
        </button>
      </div>

      <div className="border border-[var(--aurora-border)] rounded-xl divide-y divide-[var(--aurora-border)]">
        {notifications.map((n) => {
          const tn = translateNotification(n, settings.language);
          return (
            <div key={n.id} className="p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-full bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)] flex items-center justify-center shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-semibold">{tn.title}</div>
                  <div className="text-xs text-slate-500">{tn.detail} · {tn.category} · {tn.time}</div>
                </div>
              </div>
              {n.unread ? (
                <button
                  type="button"
                  onClick={() => markNotificationRead(n.id)}
                  className="text-xs font-semibold text-[var(--aurora-primary)] hover:underline shrink-0"
                >
                  {tr('Mark read', 'Marquer lu', 'Marcar leído', 'Gelesen')}
                </button>
              ) : (
                <span className="text-xs text-slate-400">{tr('Read', 'Lu', 'Leído', 'Gelesen')}</span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function PricingPage({ mode }: { mode: 'column' | 'table' }) {
  const { showToast, tr } = useAurora();
  const [annual, setAnnual] = useState(true);
  const plans = [
    {
      name: tr('Starter', 'Démarrage', 'Inicial', 'Starter'),
      audience: tr('For early-stage teams', 'Pour les petites équipes', 'Para equipos iniciales', 'Für junge Teams'),
      monthly: 29,
      annual: 24,
      limits: [
        tr('5 team seats', '5 utilisateurs inclus', '5 usuarios', '5 Benutzer'),
        tr('10,000 monthly orders', '10 000 commandes / mois', '10.000 pedidos / mes', '10.000 Bestellungen / Monat'),
        tr('Core analytics', 'Analytiques essentiels', 'Analítica básica', 'Basis-Analysen'),
      ],
    },
    {
      name: tr('Growth', 'Croissance', 'Crecimiento', 'Wachstum'),
      audience: tr('For scaling commerce & CRM', 'Pour développer e-commerce & CRM', 'Para escalar comercio y CRM', 'Für wachsenden Handel & CRM'),
      monthly: 79,
      annual: 64,
      featured: true,
      limits: [
        tr('25 team seats', '25 utilisateurs inclus', '25 usuarios', '25 Benutzer'),
        tr('100,000 monthly orders', '100 000 commandes / mois', '100.000 pedidos / mes', '100.000 Bestellungen / Monat'),
        tr('Multi-warehouse + Automations', 'Multi-entrepôts + Automatisations', 'Multialmacén + Automatización', 'Multi-Lager + Automatisierung'),
      ],
    },
    {
      name: tr('Enterprise', 'Entreprise', 'Empresa', 'Enterprise'),
      audience: tr('For global operations', 'Pour les opérations internationales', 'Para operaciones globales', 'Für globale Betriebe'),
      monthly: 199,
      annual: 159,
      limits: [
        tr('Unlimited seats', 'Utilisateurs illimités', 'Usuarios ilimitados', 'Unbegrenzte Benutzer'),
        tr('Unlimited orders', 'Commandes illimitées', 'Pedidos ilimitados', 'Unbegrenzte Bestellungen'),
        tr('Dedicated SLA + SSO', 'SLA dédié + SSO', 'SLA dedicado + SSO', 'Dediziertes SLA + SSO'),
      ],
    },
  ];

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-8 bg-[var(--aurora-surface)]">
      <div className="text-center space-y-3">
        <h1 className="text-2xl font-bold">{tr('Transparent Platform Pricing', 'Tarification transparente', 'Precios transparentes', 'Transparente Preise')}</h1>
        <p className="text-xs text-slate-500">{tr('Switch between monthly and annual billing cycles', 'Basculez entre la facturation mensuelle et annuelle', 'Cambia entre facturación mensual y anual', 'Zwischen monatlicher und jährlicher Abrechnung wechseln')}</p>
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--aurora-surface-subtle)] border border-[var(--aurora-border)]">
          <button
            type="button"
            onClick={() => setAnnual(false)}
            className={`px-3 py-1 rounded-md text-xs font-semibold ${!annual ? 'bg-[var(--aurora-surface)] shadow-xs text-[var(--aurora-primary)]' : 'text-slate-500'}`}
          >
            {tr('Monthly', 'Mensuel', 'Mensual', 'Monatlich')}
          </button>
          <button
            type="button"
            onClick={() => setAnnual(true)}
            className={`px-3 py-1 rounded-md text-xs font-semibold ${annual ? 'bg-[var(--aurora-surface)] shadow-xs text-[var(--aurora-primary)]' : 'text-slate-500'}`}
          >
            {tr('Annual (Save 20%)', 'Annuel (-20 %)', 'Anual (Ahorra 20 %)', 'Jährlich (20 % sparen)')}
          </button>
        </div>
      </div>

      {mode === 'table' ? (
        <div className="border border-[var(--aurora-border)] rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)]">
                <th className="py-3.5 px-4 font-bold">{tr('Feature', 'Fonctionnalité', 'Característica', 'Funktion')}</th>
                {plans.map((p) => (
                  <th key={p.name} className="py-3.5 px-4 font-bold">
                    {p.name} (${annual ? p.annual : p.monthly}/{tr('mo', 'mois', 'mes', 'Mo')})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)]">
              {[
                [tr('Team Seats', 'Utilisateurs', 'Usuarios', 'Benutzer'), tr('5 seats', '5 postes', '5 puestos', '5 Plätze'), tr('25 seats', '25 postes', '25 puestos', '25 Plätze'), tr('Unlimited', 'Illimité', 'Ilimitado', 'Unbegrenzt')],
                [tr('Monthly Orders', 'Commandes / mois', 'Pedidos / mes', 'Bestellungen / Mo'), '10,000', '100,000', tr('Unlimited', 'Illimité', 'Ilimitado', 'Unbegrenzt')],
                [tr('Custom Theme Presets', 'Thèmes prédéfinis', 'Temas personalizados', 'Theme-Vorlagen'), tr('4 presets', '4 thèmes', '4 temas', '4 Vorlagen'), tr('All 8 presets', 'Tous les 8 thèmes', 'Los 8 temas', 'Alle 8 Vorlagen'), tr('Custom CSS tokens', 'Jetons CSS sur mesure', 'Tokens CSS propios', 'Eigene CSS-Tokens')],
                [tr('API Rate Limit', 'Quota API', 'Límite API', 'API-Limit'), '60 req/min', '600 req/min', '5,000 req/min'],
              ].map((row) => (
                <tr key={row[0]}>
                  <td className="py-3 px-4 font-semibold">{row[0]}</td>
                  <td className="py-3 px-4">{row[1]}</td>
                  <td className="py-3 px-4">{row[2]}</td>
                  <td className="py-3 px-4">{row[3]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((p) => (
            <div
              key={p.name}
              className={`p-6 rounded-2xl border space-y-5 flex flex-col justify-between ${
                p.featured ? 'border-[var(--aurora-primary)] bg-[var(--aurora-primary-soft)]/25' : 'border-[var(--aurora-border)]'
              }`}
            >
              <div className="space-y-3">
                <div className="text-sm font-bold">{p.name}</div>
                <div className="text-xs text-slate-500">{p.audience}</div>
                <div className="text-3xl font-bold tabular-nums">
                  ${annual ? p.annual : p.monthly}
                  <span className="text-xs font-normal text-slate-500"> / {tr('month', 'mois', 'mes', 'Monat')}</span>
                </div>
                <ul className="space-y-2 pt-2 text-xs">
                  {p.limits.map((lim) => (
                    <li key={lim} className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" /> {lim}
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() =>
                  showToast(
                    tr(
                      `Simulation only: plan ${p.name} selection is not connected to billing.`,
                      `Action simulée : le choix de l’offre ${p.name} n’est pas encore enregistré (facturation non connectée).`,
                      `Simulación: la selección del plan ${p.name} no está conectada a facturación.`,
                      `Simulation: Die Auswahl von ${p.name} ist noch nicht mit der Abrechnung verbunden.`
                    ),
                    'warning'
                  )
                }
                className={`w-full py-2.5 rounded-xl text-xs font-semibold ${
                  p.featured ? 'bg-[var(--aurora-primary)] text-white' : 'border border-[var(--aurora-border)]'
                }`}
              >
                {tr('Choose', 'Choisir', 'Elegir', 'Wählen')} {p.name}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function FaqPage() {
  const { tr } = useAurora();
  const [cat, setCat] = useState<'AWS' | 'Billing' | 'Security' | 'API'>('AWS');
  const faqs: Record<string, { q: string; a: string }[]> = {
    AWS: [
      {
        q: tr('How are multi-region warehouses synced?', 'Comment les entrepôts multi-régions sont-ils synchronisés ?', '¿Cómo se sincronizan los almacenes?', 'Wie werden Lager synchronisiert?'),
        a: tr('Inventory changes stream to regional read replicas within 250ms.', 'Les mouvements de stock sont répliqués sur les nœuds régionaux en moins de 250 ms.', 'Los cambios de stock se replican en menos de 250 ms.', 'Bestandsänderungen werden in unter 250 ms repliziert.'),
      },
      {
        q: tr('Does Mupikou support S3 asset backups?', 'Mupikou prend-il en charge les sauvegardes S3 ?', '¿Admite Mupikou copias S3?', 'Unterstützt Mupikou S3-Backups?'),
        a: tr('Yes, automated daily snapshots archive invoices and uploaded media to encrypted buckets.', 'Oui, des sauvegardes quotidiennes chiffrent et archivent factures et médias.', 'Sí, las instantáneas diarias archivan facturas y archivos cifrados.', 'Ja, tägliche Snapshots sichern Rechnungen und Medien verschlüsselt.'),
      },
    ],
    Billing: [
      {
        q: tr('Can I switch between monthly and annual billing?', 'Puis-je passer d’une facturation mensuelle à annuelle ?', '¿Puedo cambiar entre mensual y anual?', 'Kann ich zwischen monatlich und jährlich wechseln?'),
        a: tr('Yes, unused monthly credits prorate automatically toward annual plans.', 'Oui, les crédits mensuels restants sont déduits au prorata lors du passage annuel.', 'Sí, los créditos no utilizados se prorratean automáticamente.', 'Ja, ungenutztes Guthaben wird automatisch verrechnet.'),
      },
    ],
    Security: [
      {
        q: tr('Is SAML / 2FA enforced for admins?', 'La 2FA / SAML est-elle obligatoire pour les administrateurs ?', '¿Es obligatoria la 2FA para administradores?', 'Ist SAML / 2FA für Admins vorgeschrieben?'),
        a: tr('Admins can require WebAuthn hardware keys or TOTP 2FA across the workspace.', 'Les administrateurs peuvent imposer clés WebAuthn ou TOTP 2FA à tout l’espace.', 'Los administradores pueden exigir claves WebAuthn o TOTP 2FA.', 'Admins können WebAuthn oder TOTP 2FA für alle erzwingen.'),
      },
    ],
    API: [
      {
        q: tr('Are webhooks signed?', 'Les webhooks sont-ils signés ?', '¿Están firmados los webhooks?', 'Sind Webhooks signiert?'),
        a: tr('Every outbound webhook payload includes an HMAC-SHA256 verification header.', 'Chaque webhook sortant inclut un en-tête de vérification HMAC-SHA256.', 'Cada webhook saliente incluye firma HMAC-SHA256.', 'Jeder ausgehende Webhook enthält eine HMAC-SHA256-Signatur.'),
      },
    ],
  };

  const catLabels: Record<'AWS' | 'Billing' | 'Security' | 'API', string> = {
    AWS: 'Cloud / AWS',
    Billing: tr('Billing', 'Facturation', 'Facturación', 'Abrechnung'),
    Security: tr('Security', 'Sécurité', 'Seguridad', 'Sicherheit'),
    API: 'API',
  };

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6 bg-[var(--aurora-surface)]">
      <h1 className="text-xl font-bold">{tr('Frequently Asked Questions', 'Foire aux questions (FAQ)', 'Preguntas frecuentes', 'Häufig gestellte Fragen')}</h1>
      <div className="flex gap-2">
        {(['AWS', 'Billing', 'Security', 'API'] as const).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold ${
              cat === c ? 'bg-[var(--aurora-primary)] text-white' : 'bg-[var(--aurora-surface-subtle)] text-slate-600'
            }`}
          >
            {catLabels[c]}
          </button>
        ))}
      </div>
      <div className="border border-[var(--aurora-border)] rounded-xl divide-y divide-[var(--aurora-border)]">
        {faqs[cat].map((item) => (
          <div key={item.q} className="p-5 space-y-1.5">
            <div className="text-sm font-bold">{item.q}</div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AuthPage({ mode }: { mode: string }) {
  const {
    navigate,
    showToast,
    tr,
    settings,
    loginCompany,
    registerCompany,
    changePassword,
    logoutCompany,
    isAuthenticated,
    authUser,
  } = useAurora();

  // Treat removed simulated 2FA route as login
  const effectiveMode = mode === '2FA' ? 'login' : mode;

  const [name, setName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const resetErrors = () => {
    setErrorMsg(null);
    setFieldErrors({});
  };

  const clearFieldError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const navigateToFirstAllowedPage = (permissions: string[] | undefined) => {
    const target = getFirstAuthorizedPath(permissions);
    if (target) {
      navigate(target);
      return;
    }
    showToast(
      tr(
        'Your role currently has no authorized module. Contact your administrator.',
        'Votre rôle n’a actuellement accès à aucun module. Contactez votre administrateur.',
        'Tu rol no tiene acceso a ningún módulo. Contacta a tu administrador.',
        'Ihre Rolle hat derzeit keinen Zugriff auf ein Modul. Kontaktieren Sie Ihren Administrator.'
      ),
      'warning'
    );
    navigate('/pages/account');
  };

  if (effectiveMode === '404') {
    return (
      <div className="min-h-dvh flex flex-col items-center justify-center p-6 text-center bg-[var(--aurora-bg)] space-y-4">
        <AlertTriangle className="w-12 h-12 text-amber-500" />
        <h1 className="text-3xl sm:text-4xl font-bold">{tr('404 — Page Not Found', '404 — Page introuvable', '404 — Página no encontrada', '404 — Seite nicht gefunden')}</h1>
        <p className="text-sm text-slate-500 max-w-md">{tr('The requested route does not exist in this workspace.', 'La page demandée n’existe pas dans cet espace de travail.', 'La ruta solicitada no existe.', 'Die angeforderte Seite existiert nicht.')}</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-5 py-2.5 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold min-h-[44px]"
        >
          {tr('Back to Workspace', 'Retour à l’espace', 'Volver al espacio', 'Zurück zum Arbeitsbereich')}
        </button>
      </div>
    );
  }

  const mustChange = Boolean(authUser?.mustChangePassword);

  const modeLabel =
    effectiveMode === 'login'
      ? tr('Sign in', 'Connexion', 'Iniciar sesión', 'Anmelden')
      : effectiveMode === 'sign-up'
      ? tr('Create Company Workspace', 'Créer une nouvelle entreprise', 'Crear nueva empresa', 'Neues Unternehmen erstellen')
      : effectiveMode === 'forgot-password'
      ? tr('Forgot Password', 'Mot de passe oublié', 'Recuperar contraseña', 'Passwort vergessen')
      : mustChange
      ? tr('Password Change Required', 'Changement de mot de passe obligatoire', 'Cambio de contraseña obligatorio', 'Passwortänderung erforderlich')
      : tr('Change Password', 'Changer le mot de passe', 'Cambiar contraseña', 'Passwort ändern');

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    resetErrors();

    const nextFieldErrors: Record<string, string> = {};

    if (effectiveMode === 'sign-up') {
      if (name.trim().length < 2) {
        nextFieldErrors.name = tr(
          'Enter your full name (at least 2 characters).',
          'Saisissez votre nom complet (au moins 2 caractères).',
          'Ingresa tu nombre completo (mín. 2 caracteres).',
          'Bitte Ihren vollständigen Namen eingeben (mind. 2 Zeichen).'
        );
      }
      if (companyName.trim().length < 2) {
        nextFieldErrors.companyName = tr(
          'Enter your company name (at least 2 characters).',
          'Saisissez le nom de l’entreprise (au moins 2 caractères).',
          'Ingresa el nombre de la empresa (mín. 2 caracteres).',
          'Bitte Firmennamen eingeben (mind. 2 Zeichen).'
        );
      }
      if (!emailPattern.test(email.trim())) {
        nextFieldErrors.email = tr(
          'Enter a valid email address.',
          'Saisissez une adresse e-mail valide.',
          'Ingresa un correo electrónico válido.',
          'Bitte eine gültige E-Mail-Adresse eingeben.'
        );
      }
      if (password.length < 8) {
        nextFieldErrors.password = tr(
          'Password must be at least 8 characters.',
          'Le mot de passe doit contenir au moins 8 caractères.',
          'La contraseña debe tener al menos 8 caracteres.',
          'Das Passwort muss mindestens 8 Zeichen lang sein.'
        );
      }
    } else if (effectiveMode === 'set-password') {
      if (!isAuthenticated) {
        const msg = tr('Please sign in first to update your password.', 'Veuillez d’abord vous connecter pour modifier votre mot de passe.', 'Inicia sesión primero.', 'Bitte zuerst anmelden.');
        setErrorMsg(msg);
        showToast(msg, 'warning');
        return;
      }
      if (!currentPassword) {
        nextFieldErrors.currentPassword = tr(
          'Enter your current password.',
          'Saisissez votre ancien mot de passe.',
          'Ingresa tu contraseña actual.',
          'Bitte aktuelles Passwort eingeben.'
        );
      }
      if (newPassword.length < 8) {
        nextFieldErrors.newPassword = tr(
          'New password must be at least 8 characters.',
          'Le nouveau mot de passe doit contenir au moins 8 caractères.',
          'La nueva contraseña debe tener al menos 8 caracteres.',
          'Das neue Passwort muss mindestens 8 Zeichen lang sein.'
        );
      } else if (currentPassword && newPassword === currentPassword) {
        nextFieldErrors.newPassword = tr(
          'New password must differ from your current password.',
          'Le nouveau mot de passe doit être différent de l’ancien.',
          'La nueva contraseña debe ser diferente a la actual.',
          'Das neue Passwort muss sich vom alten unterscheiden.'
        );
      }
      if (!confirmPassword) {
        nextFieldErrors.confirmPassword = tr(
          'Please confirm your new password.',
          'Confirmez votre nouveau mot de passe.',
          'Confirma tu nueva contraseña.',
          'Bitte neues Passwort bestätigen.'
        );
      } else if (newPassword && confirmPassword !== newPassword) {
        nextFieldErrors.confirmPassword = tr(
          'The two new passwords do not match.',
          'Les deux nouveaux mots de passe ne correspondent pas.',
          'Las dos contraseñas nuevas no coinciden.',
          'Die beiden neuen Passwörter stimmen nicht überein.'
        );
      }
    } else {
      // login
      if (!emailPattern.test(email.trim())) {
        nextFieldErrors.email = tr(
          'Enter a valid email address.',
          'Saisissez une adresse e-mail valide.',
          'Ingresa un correo electrónico válido.',
          'Bitte eine gültige E-Mail-Adresse eingeben.'
        );
      }
      if (!password) {
        nextFieldErrors.password = tr(
          'Enter your password.',
          'Saisissez votre mot de passe.',
          'Ingresa tu contraseña.',
          'Bitte Ihr Passwort eingeben.'
        );
      }
    }

    if (Object.keys(nextFieldErrors).length > 0) {
      setFieldErrors(nextFieldErrors);
      return;
    }

    setSubmitting(true);
    let toastId = '';
    try {
      if (effectiveMode === 'sign-up') {
        toastId = showToast(
          tr('Creating company workspace...', 'Création de l’espace entreprise en cours...', 'Creando espacio de empresa...', 'Arbeitsbereich wird erstellt...'),
          'loading'
        );
        const res = await registerCompany({
          name: name.trim(),
          companyName: companyName.trim(),
          email: email.trim(),
          password,
        });
        if (!res.ok) {
          const safeErr = formatUserErrorMessage(
            res.error || tr('Unable to create account.', 'Impossible de créer le compte.', 'No se pudo crear la cuenta.', 'Konto konnte nicht erstellt werden.'),
            settings.language
          );
          if (res.status === 409) {
            setFieldErrors({ email: safeErr });
          } else {
            setErrorMsg(safeErr);
          }
          showToast(safeErr, 'error', { id: toastId });
          return;
        }
        showToast(
          tr(
            `Workspace created for ${companyName.trim()}.`,
            `Espace entreprise créé pour ${companyName.trim()}.`,
            `Espacio creado para ${companyName.trim()}.`,
            `Arbeitsbereich für ${companyName.trim()} erstellt.`
          ),
          'success',
          { id: toastId }
        );
        navigateToFirstAllowedPage(res.user?.permissions);
        return;
      }

      if (effectiveMode === 'set-password') {
        toastId = showToast(
          tr('Updating password...', 'Mise à jour du mot de passe en cours...', 'Actualizando contraseña...', 'Passwort wird aktualisiert...'),
          'loading'
        );
        const res = await changePassword({
          currentPassword,
          newPassword,
          confirmPassword,
        });
        if (!res.ok) {
          const safeErr = formatUserErrorMessage(
            res.error || tr('Unable to update password.', 'Impossible de modifier le mot de passe.', 'No se pudo actualizar.', 'Passwort konnte nicht geändert werden.'),
            settings.language
          );
          if (/ancien|actuel|current/i.test(safeErr)) {
            setFieldErrors({ currentPassword: safeErr });
          } else if (/identique|correspondent|match/i.test(safeErr)) {
            setFieldErrors({ confirmPassword: safeErr });
          } else if (/différent|8 caractères|length/i.test(safeErr)) {
            setFieldErrors({ newPassword: safeErr });
          } else {
            setErrorMsg(safeErr);
          }
          showToast(safeErr, 'error', { id: toastId });
          return;
        }
        showToast(
          tr('Password updated successfully.', 'Mot de passe mis à jour avec succès.', 'Contraseña actualizada correctamente.', 'Passwort erfolgreich aktualisiert.'),
          'success',
          { id: toastId }
        );
        setCurrentPassword('');
        setNewPassword('');
        setConfirmPassword('');
        navigateToFirstAllowedPage(res.user?.permissions);
        return;
      }

      // Default: login
      toastId = showToast(
        tr('Signing in...', 'Connexion en cours...', 'Iniciando sesión...', 'Anmeldung läuft...'),
        'loading'
      );
      const res = await loginCompany({ email: email.trim(), password });
      if (!res.ok) {
        const safeErr = formatUserErrorMessage(
          res.error || tr('Invalid email or password.', 'E-mail ou mot de passe incorrect.', 'Correo o contraseña incorrectos.', 'Ungültige E-Mail oder Passwort.'),
          settings.language
        );
        if (res.code === 'ACCOUNT_LOCKED' || res.code === 'ACCOUNT_DISABLED') {
          setErrorMsg(safeErr);
        } else {
          setFieldErrors({ password: safeErr });
        }
        showToast(safeErr, 'error', { id: toastId });
        return;
      }

      if (res.user?.mustChangePassword) {
        showToast(
          tr(
            'Please choose a new password to activate your account.',
            'Veuillez choisir un nouveau mot de passe pour accéder à votre espace.',
            'Elige una nueva contraseña para continuar.',
            'Bitte wählen Sie ein neues Passwort, um fortzufahren.'
          ),
          'warning',
          { id: toastId }
        );
        navigate('/authentication/default/jwt/set-password');
        return;
      }

      showToast(
        tr(
          `Signed in to ${res.user?.companyName || 'your workspace'}.`,
          `Connecté à ${res.user?.companyName || 'votre entreprise'}.`,
          `Conectado a ${res.user?.companyName || 'tu espacio'}.`,
          `Angemeldet bei ${res.user?.companyName || 'Ihrem Unternehmen'}.`
        ),
        'success',
        { id: toastId }
      );
      navigateToFirstAllowedPage(res.user?.permissions);
    } finally {
      setSubmitting(false);
    }
  };

  if (effectiveMode === 'forgot-password') {
    return (
      <div className="min-h-dvh flex items-center justify-center p-4 sm:p-6 bg-[var(--aurora-surface-subtle)]">
        <div className="w-full max-w-md rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-6 sm:p-8 space-y-6 shadow-sm">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-lg font-bold text-[var(--aurora-primary)]">
              <ShieldCheck className="w-5 h-5" /> mupikou
            </div>
            <h1 className="text-xl font-bold pt-2">{modeLabel}</h1>
          </div>
          <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/70 dark:border-blue-800 dark:bg-blue-900/20 text-sm text-slate-700 dark:text-slate-200 space-y-1.5">
            <div className="font-semibold flex items-center gap-2">
              <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
              {tr('Contact your administrator', 'Contactez votre administrateur', 'Contacta a tu administrador', 'Kontaktieren Sie Ihren Administrator')}
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {tr(
                'Password resets are managed by your company administrator. Once reset, you will receive a temporary password and be asked to choose a new one at login.',
                'La réinitialisation des mots de passe est gérée par l’administrateur de votre entreprise. Il vous fournira un mot de passe temporaire et vous pourrez choisir un nouveau mot de passe à la connexion.',
                'Tu administrador gestiona el restablecimiento de contraseñas y te entregará una clave temporal.',
                'Ihr Administrator verwaltet Passwort-Resets und stellt Ihnen ein temporäres Passwort bereit.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              resetErrors();
              navigate('/authentication/default/jwt/login');
            }}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-[var(--aurora-primary)] text-white text-sm font-semibold"
          >
            {tr('Back to sign in', 'Retour à la connexion', 'Volver a iniciar sesión', 'Zurück zur Anmeldung')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh flex items-center justify-center p-4 sm:p-6 bg-[var(--aurora-surface-subtle)]">
      <div className="w-full max-w-md rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface)] p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-lg font-bold text-[var(--aurora-primary)]">
            <ShieldCheck className="w-5 h-5" /> mupikou
          </div>
          <h1 className="text-xl font-bold pt-2">{modeLabel}</h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {effectiveMode === 'sign-up'
              ? tr('Create an isolated workspace for your company.', 'Créez un espace isolé pour votre entreprise.', 'Crea un espacio aislado para tu empresa.', 'Erstellen Sie einen isolierten Bereich für Ihr Unternehmen.')
              : effectiveMode === 'set-password'
              ? tr(
                  'Enter your current password and choose a new password.',
                  'Saisissez votre ancien mot de passe puis le nouveau deux fois.',
                  'Ingresa tu contraseña actual y la nueva dos veces.',
                  'Aktuelles Passwort und das neue Passwort zweimal eingeben.'
                )
              : tr(
                  'Employee? Use the access provided by your administrator.',
                  'Employé ? Utilisez l\'accès fourni par votre administrateur.',
                  '¿Empleado? Usa el acceso proporcionado por tu administrador.',
                  'Mitarbeiter? Nutzen Sie die Zugangsdaten Ihres Administrators.'
                )}
          </p>
        </div>

        {effectiveMode === 'set-password' && mustChange && (
          <div
            role="status"
            className="p-3 rounded-xl border border-amber-200 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-medium"
          >
            {tr(
              'You must change your temporary password before accessing the application.',
              'Pour sécuriser votre compte, vous devez remplacer votre mot de passe temporaire avant d’accéder à l’application.',
              'Debes cambiar tu contraseña temporal antes de continuar.',
              'Bitte ändern Sie Ihr temporäres Passwort, bevor Sie fortfahren.'
            )}
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="p-3 rounded-xl border border-rose-200 bg-rose-50 dark:bg-rose-900/20 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {effectiveMode === 'sign-up' && (
            <>
              <div>
                <label htmlFor="auth-name" className="block text-xs font-semibold mb-1.5">
                  {tr('Full Name', 'Nom complet', 'Nombre completo', 'Vollständiger Name')}
                </label>
                <input
                  id="auth-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  aria-invalid={Boolean(fieldErrors.name)}
                  aria-describedby={fieldErrors.name ? 'auth-name-error' : undefined}
                  onChange={(e) => {
                    setName(e.target.value);
                    clearFieldError('name');
                  }}
                  placeholder="ex. Kofi Mensah"
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-transparent text-base sm:text-sm outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30 ${
                    fieldErrors.name ? 'border-rose-400 dark:border-rose-600' : 'border-[var(--aurora-border)]'
                  }`}
                />
                {fieldErrors.name && (
                  <p id="auth-name-error" role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {fieldErrors.name}
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="auth-company" className="block text-xs font-semibold mb-1.5">
                  {tr('Company Name', 'Nom de l’entreprise', 'Nombre de la empresa', 'Firmenname')}
                </label>
                <input
                  id="auth-company"
                  name="organization"
                  type="text"
                  autoComplete="organization"
                  value={companyName}
                  aria-invalid={Boolean(fieldErrors.companyName)}
                  aria-describedby={fieldErrors.companyName ? 'auth-company-error' : undefined}
                  onChange={(e) => {
                    setCompanyName(e.target.value);
                    clearFieldError('companyName');
                  }}
                  placeholder="ex. Wanzcorporation SARL"
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-transparent text-base sm:text-sm outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30 ${
                    fieldErrors.companyName ? 'border-rose-400 dark:border-rose-600' : 'border-[var(--aurora-border)]'
                  }`}
                />
                {fieldErrors.companyName && (
                  <p id="auth-company-error" role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {fieldErrors.companyName}
                  </p>
                )}
              </div>
            </>
          )}

          {(effectiveMode === 'login' || effectiveMode === 'sign-up') && (
            <>
              <div>
                <label htmlFor="auth-email" className="block text-xs font-semibold mb-1.5">
                  {tr('Email', 'Adresse e-mail', 'Correo electrónico', 'E-Mail')}
                </label>
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={email}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? 'auth-email-error' : undefined}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    clearFieldError('email');
                    setErrorMsg(null);
                  }}
                  placeholder="vous@entreprise.com"
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-lg border bg-transparent text-base sm:text-sm outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30 ${
                    fieldErrors.email ? 'border-rose-400 dark:border-rose-600' : 'border-[var(--aurora-border)]'
                  }`}
                />
                {fieldErrors.email && (
                  <p id="auth-email-error" role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-semibold mb-1.5">
                  {effectiveMode === 'sign-up'
                    ? tr('Password (min. 8 characters)', 'Mot de passe (min. 8 caractères)', 'Contraseña (mín. 8 caracteres)', 'Passwort (min. 8 Zeichen)')
                    : tr('Password', 'Mot de passe', 'Contraseña', 'Passwort')}
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={effectiveMode === 'sign-up' ? 'new-password' : 'current-password'}
                    value={password}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'auth-password-error' : undefined}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      clearFieldError('password');
                      setErrorMsg(null);
                    }}
                    placeholder="••••••••"
                    className={`w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-lg border bg-transparent text-base sm:text-sm outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30 ${
                      fieldErrors.password ? 'border-rose-400 dark:border-rose-600' : 'border-[var(--aurora-border)]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? tr('Hide password', 'Masquer le mot de passe') : tr('Show password', 'Afficher le mot de passe')}
                    aria-pressed={showPassword}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldErrors.password && (
                  <p id="auth-password-error" role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {fieldErrors.password}
                  </p>
                )}
              </div>
            </>
          )}

          {effectiveMode === 'set-password' && (
            <>
              <div>
                <label htmlFor="auth-current-password" className="block text-xs font-semibold mb-1.5">
                  {tr('Current password', 'Ancien mot de passe', 'Contraseña actual', 'Aktuelles Passwort')}
                </label>
                <div className="relative">
                  <input
                    id="auth-current-password"
                    name="currentPassword"
                    type={showCurrentPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={currentPassword}
                    aria-invalid={Boolean(fieldErrors.currentPassword)}
                    aria-describedby={fieldErrors.currentPassword ? 'auth-current-password-error' : undefined}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      clearFieldError('currentPassword');
                    }}
                    placeholder="••••••••"
                    className={`w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-lg border bg-transparent text-base sm:text-sm outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30 ${
                      fieldErrors.currentPassword ? 'border-rose-400 dark:border-rose-600' : 'border-[var(--aurora-border)]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword((v) => !v)}
                    aria-label={showCurrentPassword ? tr('Hide password', 'Masquer le mot de passe') : tr('Show password', 'Afficher le mot de passe')}
                    aria-pressed={showCurrentPassword}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    {showCurrentPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldErrors.currentPassword && (
                  <p id="auth-current-password-error" role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {fieldErrors.currentPassword}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="auth-new-password" className="block text-xs font-semibold mb-1.5">
                  {tr('New password (min. 8 characters)', 'Nouveau mot de passe (min. 8 caractères)', 'Nueva contraseña (mín. 8 caracteres)', 'Neues Passwort (min. 8 Zeichen)')}
                </label>
                <div className="relative">
                  <input
                    id="auth-new-password"
                    name="newPassword"
                    type={showNewPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={newPassword}
                    aria-invalid={Boolean(fieldErrors.newPassword)}
                    aria-describedby={fieldErrors.newPassword ? 'auth-new-password-error' : undefined}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      clearFieldError('newPassword');
                    }}
                    placeholder="••••••••"
                    className={`w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-lg border bg-transparent text-base sm:text-sm outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30 ${
                      fieldErrors.newPassword ? 'border-rose-400 dark:border-rose-600' : 'border-[var(--aurora-border)]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPassword((v) => !v)}
                    aria-label={showNewPassword ? tr('Hide password', 'Masquer le mot de passe') : tr('Show password', 'Afficher le mot de passe')}
                    aria-pressed={showNewPassword}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldErrors.newPassword && (
                  <p id="auth-new-password-error" role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {fieldErrors.newPassword}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="auth-confirm-password" className="block text-xs font-semibold mb-1.5">
                  {tr('Confirm new password', 'Confirmer le nouveau mot de passe', 'Confirmar nueva contraseña', 'Neues Passwort bestätigen')}
                </label>
                <div className="relative">
                  <input
                    id="auth-confirm-password"
                    name="confirmPassword"
                    type={showConfirmPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    aria-invalid={Boolean(fieldErrors.confirmPassword)}
                    aria-describedby={fieldErrors.confirmPassword ? 'auth-confirm-password-error' : undefined}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      clearFieldError('confirmPassword');
                    }}
                    placeholder="••••••••"
                    className={`w-full min-h-[44px] pl-3.5 pr-11 py-2.5 rounded-lg border bg-transparent text-base sm:text-sm outline-none focus:ring-2 focus:ring-[var(--aurora-primary)]/30 ${
                      fieldErrors.confirmPassword ? 'border-rose-400 dark:border-rose-600' : 'border-[var(--aurora-border)]'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    aria-label={showConfirmPassword ? tr('Hide password', 'Masquer le mot de passe') : tr('Show password', 'Afficher le mot de passe')}
                    aria-pressed={showConfirmPassword}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-2 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {fieldErrors.confirmPassword && (
                  <p id="auth-confirm-password-error" role="alert" className="mt-1 text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {fieldErrors.confirmPassword}
                  </p>
                )}
              </div>
            </>
          )}

          {effectiveMode === 'login' && (
            <p className="text-xs text-slate-500 text-right">
              {tr('Forgot password?', 'Mot de passe oublié ?')}{' '}
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {tr('Contact your administrator', 'Contactez votre administrateur')}
              </span>
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[44px] py-2.5 rounded-xl bg-[var(--aurora-primary)] text-white text-sm font-semibold disabled:opacity-60 transition-opacity"
          >
            {submitting
              ? tr('Please wait...', 'Validation en cours...', 'Validando...', 'Bitte warten...')
              : effectiveMode === 'sign-up'
              ? tr('Create new company', 'Créer la nouvelle entreprise', 'Crear nueva empresa', 'Neues Unternehmen erstellen')
              : effectiveMode === 'set-password'
              ? tr('Save new password', 'Enregistrer le nouveau mot de passe', 'Guardar nueva contraseña', 'Neues Passwort speichern')
              : tr('Sign in', 'Se connecter', 'Iniciar sesión', 'Anmelden')}
          </button>
        </form>

        {effectiveMode === 'login' && (
          <div className="pt-4 border-t border-[var(--aurora-border)] space-y-2.5">
            <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400 text-center">
              {tr('New company?', 'Nouvelle entreprise ?', '¿Nueva empresa?', 'Neues Unternehmen?')}
            </div>
            <button
              type="button"
              onClick={() => {
                resetErrors();
                navigate('/authentication/default/jwt/sign-up');
              }}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors"
            >
              <Building2 className="w-4 h-4 text-[var(--aurora-primary)]" />
              {tr('Create a new company', 'Créer une nouvelle entreprise', 'Crear una nueva empresa', 'Neues Unternehmen erstellen')}
            </button>
          </div>
        )}

        {effectiveMode === 'sign-up' && (
          <div className="pt-3 border-t border-[var(--aurora-border)] text-center">
            <button
              type="button"
              onClick={() => {
                resetErrors();
                navigate('/authentication/default/jwt/login');
              }}
              className="text-xs font-semibold text-[var(--aurora-primary)] hover:underline min-h-[36px]"
            >
              {tr('Already have an account? Sign in', 'Déjà inscrit ? Se connecter', '¿Ya tienes cuenta? Inicia sesión', 'Bereits ein Konto? Anmelden')}
            </button>
          </div>
        )}

        {effectiveMode === 'set-password' && (
          <div className="pt-3 border-t border-[var(--aurora-border)] flex items-center justify-between gap-2 text-xs">
            {mustChange ? (
              <button
                type="button"
                onClick={() => {
                  logoutCompany();
                  navigate('/authentication/default/jwt/login');
                }}
                className="inline-flex items-center gap-1.5 font-semibold text-rose-600 dark:text-rose-400 hover:underline min-h-[36px]"
              >
                <LogOut className="w-3.5 h-3.5" />
                {tr('Sign out', 'Se déconnecter', 'Cerrar sesión', 'Abmelden')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigateToFirstAllowedPage(authUser?.permissions)}
                className="font-semibold text-[var(--aurora-primary)] hover:underline min-h-[36px]"
              >
                {tr('Back to app', 'Retour à l’application', 'Volver a la app', 'Zurück zur App')}
              </button>
            )}
          </div>
        )}

        <div className="pt-3 border-t border-[var(--aurora-border)] text-center text-[11px] text-slate-500">
          Mupikou · {tr('Created by', 'Créé par', 'Creado por', 'Erstellt von')}{' '}
          <a href="https://wanzcorporation.vercel.app/" target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--aurora-primary)] hover:underline">
            Wanzcorporation
          </a>
        </div>
      </div>
    </div>
  );
}

export function LandingAndDocsPages({ pageType, subRoute }: { pageType: 'landing' | 'starter' | 'showcase' | 'docs'; subRoute?: string }) {
  const { navigate, showToast, tr } = useAurora();
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMsg, setContactMsg] = useState('');
  const [dateStart, setDateStart] = useState('2026-12-01');
  const [dateEnd, setDateEnd] = useState('2026-12-13');
  const [tableFilter, setTableFilter] = useState('');

  if (pageType === 'landing') {
    const subNav = (
      <div className="flex flex-wrap items-center gap-2 border-b border-[var(--aurora-border)] pb-4">
        {[
          { label: tr('Overview', 'Aperçu', 'Resumen', 'Übersicht'), path: '/pages/landing' },
          { label: tr('About Us', 'À propos', 'Sobre nosotros', 'Über uns'), path: '/pages/landing/about' },
          { label: tr('Contact', 'Contact', 'Contacto', 'Kontakt'), path: '/pages/landing/contact' },
          { label: tr('Landing FAQ', 'FAQ Vitrine', 'FAQ', 'FAQ'), path: '/pages/landing/faq' },
          { label: tr('Maintenance', 'Maintenance', 'Mantenimiento', 'Wartung'), path: '/pages/landing/maintenance' },
        ].map((item) => {
          const isActive = (subRoute || '') === (item.path === '/pages/landing' ? '' : item.path.replace('/pages/landing/', ''));
          return (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                isActive ? 'bg-[var(--aurora-primary)] text-white' : 'bg-[var(--aurora-surface-subtle)] text-slate-600 dark:text-slate-300'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>
    );

    if (subRoute === 'about') {
      return (
        <div className="p-8 max-w-5xl mx-auto space-y-8 bg-[var(--aurora-surface)]">
          {subNav}
          <div className="space-y-3 max-w-2xl">
            <h1 className="text-3xl font-bold">{tr('Mupikou — Built by Wanzcorporation', 'Mupikou — Conçu par Wanzcorporation', 'Mupikou — Creado por Wanzcorporation', 'Mupikou — Entwickelt von Wanzcorporation')}</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {tr('Mupikou is an enterprise management platform created by the Congolese technology company', 'Mupikou est une plateforme de gestion d’entreprise créée par l’entreprise technologique congolaise', 'Mupikou es una plataforma empresarial creada por la empresa congoleña', 'Mupikou ist eine Unternehmensplattform des kongolesischen Technologieunternehmens')}{' '}
              <a href="https://wanzcorporation.vercel.app/" target="_blank" rel="noopener noreferrer" className="font-semibold text-[var(--aurora-primary)] hover:underline">
                Wanzcorporation
              </a>
              {tr(', uniting storefront analytics, regional inventory routing, CRM pipelines, and automated payroll across 42 countries.', ', réunissant analytiques e-commerce, routage de stocks, pipelines CRM et paie automatisée dans 42 pays.', ', uniendo analítica, inventario, CRM y nómina en 42 países.', ', die E-Commerce, Lagerrouting, CRM und Lohnabrechnung in 42 Ländern vereint.')}
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {[
              { metric: '42+', label: tr('Countries Served', 'Pays couverts', 'Países atendidos', 'Länder abgedeckt') },
              { metric: '$1.8B', label: tr('Annual GMV Processed', 'Volume d’affaires annuel', 'GMV anual procesado', 'Jährliches Volumen') },
              { metric: '99.98%', label: tr('Platform Uptime SLA', 'Disponibilité plateforme', 'Disponibilidad SLA', 'Verfügbarkeit SLA') },
            ].map((stat) => (
              <div key={stat.label} className="p-6 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)]">
                <div className="text-2xl font-bold tabular-nums text-[var(--aurora-primary)]">{stat.metric}</div>
                <div className="text-xs text-slate-500 mt-1">{stat.label}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              { name: 'Captain', role: tr('Chief Product Officer', 'Directeur Produit', 'Director de Producto', 'Produktvorstand'), hub: 'San Francisco' },
              { name: 'Elena Brooks', role: tr('VP of Design Systems', 'VP Design Systems', 'VP Sistemas de Diseño', 'VP Design-Systeme'), hub: 'London' },
              { name: 'Marcus Shaw', role: tr('Head of Logistics Engineering', 'Directeur Ingénierie Logistique', 'Director de Logística', 'Leiter Logistik-Engineering'), hub: 'Rotterdam' },
            ].map((leader) => (
              <div key={leader.name} className="p-5 rounded-xl border border-[var(--aurora-border)] space-y-1">
                <div className="text-sm font-bold">{leader.name}</div>
                <div className="text-xs font-semibold text-[var(--aurora-primary)]">{leader.role}</div>
                <div className="text-xs text-slate-500">{leader.hub}</div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (subRoute === 'contact') {
      return (
        <div className="p-8 max-w-5xl mx-auto space-y-8 bg-[var(--aurora-surface)]">
          {subNav}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
            <div className="md:col-span-5 space-y-4">
              <h1 className="text-2xl font-bold">{tr('Get in touch with Mupikou · Wanzcorporation', 'Contacter Mupikou · Wanzcorporation', 'Contacta con Mupikou · Wanzcorporation', 'Kontakt zu Mupikou · Wanzcorporation')}</h1>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {tr('Speak with our enterprise solutions architects for custom warehouse integrations, SSO onboarding, or dedicated SLAs.', 'Échangez avec nos architectes solutions pour intégrer vos entrepôts, le SSO ou un accompagnement dédié.', 'Habla con nuestros arquitectos para integraciones y soporte.', 'Sprechen Sie mit unseren Lösungsarchitekten für Integrationen.')}
              </p>
              <div className="space-y-3 pt-2 text-xs">
                <div className="p-4 rounded-xl border border-[var(--aurora-border)]">
                  <div className="font-bold">{tr('Wanzcorporation (DR Congo)', 'Wanzcorporation (RD Congo)', 'Wanzcorporation (RD Congo)', 'Wanzcorporation (DR Kongo)')}</div>
                  <a href="https://wanzcorporation.vercel.app/" target="_blank" rel="noopener noreferrer" className="text-[var(--aurora-primary)] hover:underline mt-0.5 inline-block">
                    wanzcorporation.vercel.app
                  </a>
                </div>
                <div className="p-4 rounded-xl border border-[var(--aurora-border)]">
                  <div className="font-bold">{tr('Rotterdam Logistics Hub', 'Centre logistique de Rotterdam', 'Centro logístico Róterdam', 'Logistikzentrum Rotterdam')}</div>
                  <div className="text-slate-500 mt-0.5">Wilhelminakade 179, 3072 AP Rotterdam</div>
                </div>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!contactName.trim() || !contactEmail.trim()) return;
                setContactName('');
                setContactEmail('');
                setContactMsg('');
                showToast(
                  tr(
                    'Simulation only: this message was not sent to the server.',
                    'Action simulée : ce message n’a pas été envoyé au serveur.',
                    'Simulación: este mensaje no se envió al servidor.',
                    'Simulation: Diese Nachricht wurde nicht an den Server gesendet.'
                  ),
                  'warning'
                );
              }}
              className="md:col-span-7 p-6 rounded-2xl border border-[var(--aurora-border)] space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Full Name', 'Nom complet', 'Nombre completo', 'Vollständiger Name')}</label>
                <input required value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Jordan Ellis" className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Work Email', 'E-mail professionnel', 'Correo corporativo', 'Geschäftliche E-Mail')}</label>
                <input required type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} placeholder="jordan@company.com" className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Message', 'Message', 'Mensaje', 'Nachricht')}</label>
                <textarea required rows={3} value={contactMsg} onChange={(e) => setContactMsg(e.target.value)} placeholder={tr('Tell us about your team size and workflows...', 'Décrivez la taille de votre équipe et vos besoins...', 'Cuéntanos sobre tu equipo y flujos...', 'Erzählen Sie uns über Ihr Team...')} className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
              </div>
              <button type="submit" className="px-5 py-2.5 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold">
                {tr('Send Inquiry', 'Envoyer la demande', 'Enviar consulta', 'Anfrage senden')}
              </button>
            </form>
          </div>
        </div>
      );
    }

    if (subRoute === 'faq') {
      return (
        <div className="p-8 max-w-5xl mx-auto space-y-6 bg-[var(--aurora-surface)]">
          {subNav}
          <FaqPage />
        </div>
      );
    }

    if (subRoute === 'maintenance') {
      return (
        <div className="p-8 max-w-4xl mx-auto space-y-6 bg-[var(--aurora-surface)]">
          {subNav}
          <div className="p-10 rounded-2xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-center space-y-4">
            <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
            <h1 className="text-2xl font-bold">{tr('Scheduled Platform Maintenance Window', 'Fenêtre de maintenance planifiée', 'Mantenimiento programado', 'Geplantes Wartungsfenster')}</h1>
            <p className="text-xs text-slate-600 dark:text-slate-300 max-w-lg mx-auto leading-relaxed">
              {tr('Regional warehouse telemetry indexing is undergoing routine optimization. Storefront checkout and core dashboards remain online with zero downtime.', 'L’indexation de télémétrie des entrepôts est en cours d’optimisation. La boutique et les tableaux de bord restent en ligne sans interruption.', 'La indexación de almacenes está en optimización. La tienda sigue en línea.', 'Die Lager-Telemetrie wird optimiert. Shop und Dashboards bleiben online.')}
            </p>
            <div className="flex justify-center gap-3 pt-2">
              <button type="button" onClick={() => navigate('/dashboard/ecommerce')} className="px-5 py-2 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold">
                {tr('Return to Live Dashboard', 'Retour au tableau de bord', 'Volver al panel en vivo', 'Zurück zum Live-Dashboard')}
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="p-8 max-w-5xl mx-auto space-y-8 bg-[var(--aurora-surface)]">
        {subNav}
        <div className="rounded-2xl p-10 space-y-5" style={{ background: 'linear-gradient(135deg, var(--aurora-hero-from), var(--aurora-hero-to))' }}>
          <h1 className="text-3xl font-bold text-emerald-950 dark:text-emerald-100 max-w-xl">
            {tr('One Unified Platform for Commerce, CRM, Projects & People', 'Une plateforme unifiée pour Commerce, CRM, Projets & RH', 'Una plataforma unificada para Comercio, CRM, Proyectos y Personas', 'Eine einheitliche Plattform für Handel, CRM, Projekte & Personal')}
          </h1>
          <p className="text-sm text-emerald-800/85 dark:text-emerald-200/80 max-w-xl">
            {tr('Mupikou, created by Congolese enterprise', 'Mupikou, créée par l’entreprise congolaise', 'Mupikou, creada por la empresa congoleña', 'Mupikou, erstellt vom kongolesischen Unternehmen')}{' '}
            <a href="https://wanzcorporation.vercel.app/" target="_blank" rel="noopener noreferrer" className="underline font-semibold">
              Wanzcorporation
            </a>
            {tr(', combines real-time analytics, inventory operations, deal pipelines, and team collaboration in one cohesive workspace.', ', réunit analytiques en temps réel, gestion des stocks, pipelines commerciaux et collaboration d’équipe dans un espace unique.', ', combina analítica en tiempo real, inventario, ventas y colaboración.', ', vereint Echtzeit-Analysen, Lagerbetrieb, Vertriebspipelines und Zusammenarbeit.')}
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => navigate('/dashboard/ecommerce')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold"
            >
              {tr('Open Live Dashboard', 'Ouvrir le tableau de bord', 'Abrir panel en vivo', 'Live-Dashboard öffnen')} <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/apps/ecommerce/customer/homepage')}
              className="px-5 py-2.5 rounded-xl border border-emerald-700/20 bg-white/80 text-emerald-950 text-xs font-semibold"
            >
              {tr('Explore Storefront', 'Explorer la boutique', 'Explorar tienda', 'Shop entdecken')}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[
            { title: tr('8 Executive Dashboards', '8 Tableaux de bord direction', '8 Paneles ejecutivos', '8 Management-Dashboards'), desc: tr('E-commerce, Project, CRM, Analytics, HRM, Time Tracker, Hiring, and Employee hubs.', 'E-commerce, Projets, CRM, Analytique, RH, Suivi du temps, Recrutement et Employés.', 'E-commerce, Proyectos, CRM, Analítica, RRHH, Tiempo y Empleados.', 'E-Commerce, Projekte, CRM, Analysen, Personal, Zeiterfassung & Recruiting.'), path: '/dashboard/analytics' },
            { title: tr('17 Operational Apps', '17 Applications métiers', '17 Aplicaciones operativas', '17 Betriebs-Apps'), desc: tr('From multi-step storefront checkout to Kanban boards, invoices, email, and chat.', 'De la boutique complète aux tableaux Kanban, factures, e-mail et messagerie.', 'Desde tienda hasta tableros Kanban, facturas, correo y chat.', 'Vom Shop-Checkout bis zu Kanban, Rechnungen, E-Mail & Chat.'), path: '/apps/kanban' },
            { title: tr('8 Theme Presets & RTL', '8 Thèmes & Mode RTL', '8 Temas y RTL', '8 Design-Vorlagen & RTL'), desc: tr('Instant runtime switching between Light/Dark mode, Combo/Sidenav/Topnav, and presets.', 'Basculement instantané entre mode Clair/Sombre, menus Mixte/Latéral/Supérieur et palettes.', 'Cambio instantáneo entre claro/oscuro y menús.', 'Sofortiger Wechsel zwischen Hell/Dunkel, Menüs und Farbpaletten.'), path: '/showcase' },
          ].map((feat) => (
            <button
              key={feat.title}
              type="button"
              onClick={() => navigate(feat.path)}
              className="text-left p-5 rounded-xl border border-[var(--aurora-border)] hover:border-[var(--aurora-primary)] space-y-2 transition-colors"
            >
              <div className="text-sm font-bold">{feat.title}</div>
              <p className="text-xs text-slate-500 leading-relaxed">{feat.desc}</p>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (pageType === 'showcase') {
    return (
      <div className="p-6 space-y-6 bg-[var(--aurora-surface)]">
        <div>
          <h1 className="text-xl font-bold">{tr('Mupikou Module Showcase', 'Vitrine des modules Mupikou', 'Vitrina de módulos Mupikou', 'Mupikou Modul-Übersicht')}</h1>
          <p className="text-xs text-slate-500">{tr('Jump directly into any dashboard or workspace app', 'Accédez directement à n’importe quel tableau de bord ou application', 'Accede directamente a cualquier panel o aplicación', 'Direkt zu jedem Dashboard oder Modul springen')}</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { name: tr('E-commerce Dashboard', 'Tableau E-commerce', 'Panel E-commerce', 'E-Commerce-Dashboard'), path: '/dashboard/ecommerce' },
            { name: tr('Project Management', 'Gestion de projets', 'Gestión de proyectos', 'Projektmanagement'), path: '/dashboard/project' },
            { name: tr('CRM Analytics', 'Analytique CRM', 'Analítica CRM', 'CRM-Analysen'), path: '/dashboard/crm' },
            { name: tr('Analytics Overview', 'Vue Analytique', 'Resumen Analítico', 'Analyse-Übersicht'), path: '/dashboard/analytics' },
            { name: tr('Kanban Board', 'Tableau Kanban', 'Tablero Kanban', 'Kanban-Board'), path: '/apps/kanban' },
            { name: tr('Storefront Catalog', 'Catalogue boutique', 'Catálogo de tienda', 'Shop-Katalog'), path: '/apps/ecommerce/customer/homepage' },
            { name: tr('Invoice Builder', 'Créateur de factures', 'Creador de facturas', 'Rechnungs-Editor'), path: '/apps/invoice/create' },
            { name: tr('HRM Payroll', 'Paie RH', 'Nómina RRHH', 'Lohnabrechnung'), path: '/apps/hrm/payroll' },
            { name: tr('Team Chat', 'Messagerie d’équipe', 'Chat de equipo', 'Team-Chat'), path: '/apps/chat' },
            { name: tr('Email Inbox', 'Boîte de réception', 'Bandeja de correo', 'E-Mail-Posteingang'), path: '/apps/email/inbox' },
            { name: tr('Calendar & Schedule', 'Calendrier & Planning', 'Calendario y agenda', 'Kalender & Planer'), path: '/apps/calendar' },
            { name: tr('Hiring Pipeline', 'Pipeline recrutement', 'Embudo de selección', 'Recruiting-Pipeline'), path: '/apps/hiring/admin/openings' },
          ].map((card) => (
            <button
              key={card.path}
              type="button"
              onClick={() => navigate(card.path)}
              className="p-5 rounded-xl border border-[var(--aurora-border)] hover:border-[var(--aurora-primary)] text-left space-y-1.5 transition-colors"
            >
              <div className="text-sm font-bold">{card.name}</div>
              <div className="text-xs text-[var(--aurora-primary)]">{card.path}</div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (pageType === 'starter') {
    const lvl = new URLSearchParams(window.location.search).get('lvl');
    return (
      <div className="p-6 bg-[var(--aurora-surface)]">
        <div className="p-10 rounded-2xl border border-dashed border-[var(--aurora-border)] text-center space-y-3">
          <h1 className="text-xl font-bold">
            {lvl ? `${tr('Multi-Level Route Preview', 'Aperçu de route multi-niveaux', 'Vista previa multinivel', 'Mehrstufige Route')} (${lvl})` : tr('Starter Page Template', 'Modèle de page de départ', 'Plantilla de inicio', 'Startvorlage')}
          </h1>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {tr('Clean scaffold ready for custom widgets, tables, or domain workflows inside the Mupikou shell.', 'Structure prête à accueillir vos widgets, tableaux ou flux métiers dans l’interface Mupikou.', 'Plantilla lista para widgets, tablas o flujos en Mupikou.', 'Saubere Vorlage für eigene Widgets, Tabellen und Workflows.')}
          </p>
          <button
            type="button"
            onClick={() => navigate('/dashboard/ecommerce')}
            className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
          >
            {tr('Go to E-commerce Dashboard', 'Aller au tableau E-commerce', 'Ir al panel E-commerce', 'Zum E-Commerce-Dashboard')}
          </button>
        </div>
      </div>
    );
  }

  // Documentation & Component Docs routes
  const docTabs = [
    { id: 'introduction', label: tr('Introduction', 'Introduction', 'Introducción', 'Einführung'), path: '/documentation/introduction' },
    { id: 'getting-started', label: tr('Getting Started', 'Démarrage rapide', 'Primeros pasos', 'Erste Schritte'), path: '/documentation/getting-started' },
    { id: 'theming', label: tr('Theming & Presets', 'Thèmes & Palettes', 'Temas y paletas', 'Themes & Vorlagen'), path: '/documentation/theming' },
    { id: 'routing', label: tr('Routing', 'Routage', 'Rutas', 'Routing'), path: '/documentation/routing' },
    { id: 'data-table', label: tr('Data Table', 'Tableau de données', 'Tabla de datos', 'Datentabelle'), path: '/component-docs/data-table' },
    { id: 'echarts', label: tr('Charts', 'Graphiques', 'Gráficos', 'Diagramme'), path: '/component-docs/echarts' },
    { id: 'date-range-picker', label: tr('Date Range Picker', 'Sélecteur de dates', 'Selector de fechas', 'Datumsbereich'), path: '/component-docs/date-range-picker' },
    { id: 'org-chart', label: tr('Org Chart', 'Organigramme', 'Organigrama', 'Organigramm'), path: '/component-docs/org-chart' },
    { id: 'changelog', label: tr('Changelog', 'Journal des versions', 'Historial de cambios', 'Änderungsprotokoll'), path: '/documentation/changelog' },
    { id: 'migration', label: tr('Migration', 'Migration', 'Migración', 'Migration'), path: '/documentation/migration' },
  ];
  const activeDoc = subRoute || 'introduction';
  const activeDocTab = docTabs.find((t) => t.id === activeDoc);

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6 bg-[var(--aurora-surface)]">
      <div className="flex flex-wrap gap-2 border-b border-[var(--aurora-border)] pb-4">
        {docTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => navigate(t.path)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              activeDoc === t.id ? 'bg-[var(--aurora-primary)] text-white' : 'bg-[var(--aurora-surface-subtle)] text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {activeDoc === 'data-table' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-xl font-bold">{tr('Component: Data Table', 'Composant : Tableau de données', 'Componente: Tabla de datos', 'Komponente: Datentabelle')}</h1>
              <p className="text-xs text-slate-500">{tr('Interactive filtering and tabular numeric alignment', 'Filtrage interactif et alignement numérique tabulaire', 'Filtrado interactivo y alineación numérica', 'Interaktive Filterung und tabellarische Ausrichtung')}</p>
            </div>
            <input
              value={tableFilter}
              onChange={(e) => setTableFilter(e.target.value)}
              placeholder={tr('Filter components...', 'Filtrer les modules...', 'Filtrar módulos...', 'Module filtern...')}
              className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs"
            />
          </div>
          <div className="border border-[var(--aurora-border)] rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] font-semibold text-slate-500">
                  <th className="py-3 px-4">{tr('Module', 'Module', 'Módulo', 'Modul')}</th>
                  <th className="py-3 px-4">{tr('Owner', 'Responsable', 'Propietario', 'Verantwortlich')}</th>
                  <th className="py-3 px-4 text-right">{tr('Records', 'Enregistrements', 'Registros', 'Einträge')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aurora-border)]">
                {[
                  { mod: tr('Product Catalog', 'Catalogue produits', 'Catálogo de productos', 'Produktkatalog'), owner: tr('E-commerce Admin', 'Admin E-commerce', 'Admin E-commerce', 'E-Commerce-Admin'), count: '12,480' },
                  { mod: tr('Enterprise Deals', 'Affaires entreprises', 'Ofertas corporativas', 'Enterprise-Deals'), owner: tr('CRM Pipeline', 'Pipeline CRM', 'Embudo CRM', 'CRM-Pipeline'), count: '342' },
                  { mod: tr('Payroll Ledger', 'Registre de paie', 'Libro de nómina', 'Lohnjournal'), owner: tr('HRM Ops', 'Opérations RH', 'Operaciones RRHH', 'Personalbetrieb'), count: '184' },
                ]
                  .filter((r) => !tableFilter || r.mod.toLowerCase().includes(tableFilter.toLowerCase()))
                  .map((r) => (
                    <tr key={r.mod}>
                      <td className="py-3 px-4 font-semibold">{r.mod}</td>
                      <td className="py-3 px-4 text-slate-500">{r.owner}</td>
                      <td className="py-3 px-4 text-right tabular-nums font-bold">{r.count}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeDoc === 'date-range-picker' && (
        <div className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4 max-w-xl">
          <h1 className="text-xl font-bold">{tr('Component: Date Range Picker', 'Composant : Sélecteur de période', 'Componente: Selector de fechas', 'Komponente: Datumsbereich')}</h1>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Start Date', 'Date de début', 'Fecha inicial', 'Startdatum')}</label>
              <input type="date" value={dateStart} onChange={(e) => setDateStart(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] text-xs" />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('End Date', 'Date de fin', 'Fecha final', 'Enddatum')}</label>
              <input type="date" value={dateEnd} onChange={(e) => setDateEnd(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--aurora-border)] text-xs" />
            </div>
          </div>
          <div className="text-xs text-slate-600 dark:text-slate-300">
            {tr('Selected reporting window:', 'Période sélectionnée :', 'Ventana seleccionada:', 'Ausgewählter Zeitraum:')} <strong className="font-mono-num">{dateStart}</strong> → <strong className="font-mono-num">{dateEnd}</strong>
          </div>
        </div>
      )}

      {activeDoc === 'org-chart' && (
        <div className="space-y-5">
          <h1 className="text-xl font-bold">{tr('Component: Organization Chart', 'Composant : Organigramme', 'Componente: Organigrama', 'Komponente: Organigramm')}</h1>
          <div className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-6 text-center">
            <div className="inline-block px-5 py-3 rounded-xl border-2 border-[var(--aurora-primary)] bg-[var(--aurora-primary-soft)]">
              <div className="text-sm font-bold">Captain</div>
              <div className="text-xs text-slate-600 dark:text-slate-300">{tr('Workspace Director', 'Directeur de l’espace', 'Director del espacio', 'Workspace-Direktor')}</div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 max-w-3xl mx-auto">
              {[
                { name: 'Elena Brooks', title: 'Design Lead', team: tr('4 Designers', '4 Designers', '4 Diseñadores', '4 Designer') },
                { name: 'Marcus Shaw', title: 'VP Operations', team: tr('12 Fulfillment Leads', '12 Responsables logistiques', '12 Líderes logísticos', '12 Logistikleiter') },
                { name: 'Nadia Patel', title: 'Revenue Operations', team: tr('6 Account Executives', '6 Chargés de comptes', '6 Ejecutivos de cuenta', '6 Account-Manager') },
              ].map((node) => (
                <div key={node.name} className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)]">
                  <div className="text-sm font-bold">{node.name}</div>
                  <div className="text-xs text-[var(--aurora-primary)] font-semibold">{node.title}</div>
                  <div className="text-[11px] text-slate-500 mt-1">{node.team}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {activeDoc === 'changelog' && (
        <div className="space-y-4">
          <h1 className="text-xl font-bold">{tr('Release Changelog', 'Journal des versions', 'Historial de versiones', 'Änderungsprotokoll')}</h1>
          <div className="border border-[var(--aurora-border)] rounded-xl divide-y divide-[var(--aurora-border)]">
            {[
              { ver: 'v2.4.1', date: tr('Dec 13, 2026', '13 déc. 2026', '13 dic. 2026', '13. Dez. 2026'), notes: tr('Refined mobile navigation spacing, added dark-mode badge tokens for Kanban boards, and expanded E-commerce storefront checkout.', 'Affinage de l’espacement mobile, badges mode sombre pour Kanban, traduction intégrale FR/EN/ES/DE et identité Mupikou · Wanzcorporation.', 'Navegación móvil mejorada, insignias Kanban en modo oscuro y traducción completa.', 'Mobile Navigation verbessert, Dark-Mode-Kanban-Badges und vollständige Übersetzung.') },
              { ver: 'v2.4.0', date: tr('Nov 28, 2026', '28 nov. 2026', '28 nov. 2026', '28. Nov. 2026'), notes: tr('Added Time Tracker, Hiring Candidate Portal, and 8 CSS preset themes.', 'Ajout du suivi du temps, portail candidats et 8 palettes de thèmes CSS.', 'Añadido Control Horario, Portal de Candidatos y 8 temas CSS.', 'Zeiterfassung, Bewerberportal und 8 CSS-Farbvorlagen hinzugefügt.') },
              { ver: 'v2.3.0', date: tr('Oct 14, 2026', '14 oct. 2026', '14 oct. 2026', '14. Okt. 2026'), notes: tr('Introduced Combo navigation shell, global command search (⌘K), and world client vector map.', 'Introduction du menu mixte, recherche globale (⌘K) et carte vectorielle des clients.', 'Menú combinado, búsqueda global y mapa mundial de clientes.', 'Kombi-Navigation, globale Suche und Kunden-Weltkarte eingeführt.') },
            ].map((rel) => (
              <div key={rel.ver} className="p-5 space-y-1">
                <div className="flex items-center gap-3">
                  <span className="font-mono-num text-xs font-bold px-2 py-0.5 rounded bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]">{rel.ver}</span>
                  <span className="text-xs text-slate-500">{rel.date}</span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 pt-1">{rel.notes}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeDoc !== 'data-table' && activeDoc !== 'date-range-picker' && activeDoc !== 'org-chart' && activeDoc !== 'changelog' && (
        <div className="space-y-5">
          <h1 className="text-xl font-bold">{tr('Documentation', 'Documentation', 'Documentación', 'Dokumentation')} — {activeDocTab?.label || activeDoc.replace(/-/g, ' ')}</h1>
          <div className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            <p>
              <strong>Mupikou v2.4.1</strong> ({tr('by', 'par', 'por', 'von')}{' '}
              <a href="https://wanzcorporation.vercel.app/" target="_blank" rel="noopener noreferrer" className="text-[var(--aurora-primary)] hover:underline">
                Wanzcorporation
              </a>
              ) {tr(
                'provides 8 executive dashboards, 17 operational app suites, 8 color presets, Light/Dark themes, multilingual EN/FR/ES/DE switching, and Combo/Sidenav/Topnav layouts.',
                'propose 8 tableaux de bord direction, 17 applications opérationnelles, 8 palettes de couleurs, mode Clair/Sombre, bascule multilingue FR/EN/ES/DE et menus Mixte/Latéral/Supérieur.',
                'ofrece 8 paneles ejecutivos, 17 aplicaciones operativas, 8 temas, modo claro/oscuro y cambio multilingüe.',
                'bietet 8 Management-Dashboards, 17 Betriebs-Apps, 8 Farbvorlagen, Hell-/Dunkel-Modus und Mehrsprachigkeit.'
              )}
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
              {['default-light', 'luxury', 'retro', 'arctic', 'nature', 'ember', 'dracula', 'midnight'].map((preset) => (
                <div key={preset} className="p-3 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold capitalize">
                  {preset}
                </div>
              ))}
            </div>
            <p>
              {tr(
                'Use the floating CUSTOMIZE drawer on the right edge to switch navigation layouts, sidenav shapes, theme presets, or RTL mode at runtime.',
                'Utilisez le panneau flottant PERSONNALISER sur le bord droit pour changer la disposition des menus, la forme du menu latéral, les palettes ou le sens RTL en direct.',
                'Usa el panel lateral PERSONALIZAR para cambiar el diseño, los temas o el modo RTL al instante.',
                'Nutzen Sie den schwebenden ANPASSEN-Bereich am rechten Rand, um Layouts, Themes oder RTL jederzeit umzuschalten.'
              )}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
