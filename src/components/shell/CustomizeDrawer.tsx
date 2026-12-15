import React from 'react';
import { X, RotateCcw, Sun, Moon, Settings, Globe, Database, RefreshCw, WifiOff, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useAurora, type NavMenuType, type SidenavShape, type ThemePreset } from '../../context/AuroraContext';

const PRESETS: { id: ThemePreset; label: string; color: string }[] = [
  { id: 'default-light', label: 'Default', color: '#2563EB' },
  { id: 'luxury', label: 'Luxury', color: '#9333EA' },
  { id: 'retro', label: 'Retro', color: '#D97706' },
  { id: 'arctic', label: 'Arctic', color: '#0284C7' },
  { id: 'nature', label: 'Nature', color: '#059669' },
  { id: 'ember', label: 'Ember', color: '#E11D48' },
  { id: 'dracula', label: 'Dracula', color: '#7C3AED' },
  { id: 'midnight', label: 'Midnight', color: '#4F46E5' },
];

const CUSTOMIZER_COPY = {
  EN: {
    btn: 'CUSTOMIZE',
    title: 'Mupikou Customizer',
    sub: 'Configure language, layout, and theme',
    lang: 'Language / Langue',
    themeMode: 'Theme Mode',
    light: 'Light',
    dark: 'Dark',
    navMenu: 'Navigation Menu',
    sidenavShape: 'Sidenav Shape',
    presets: 'Color Presets',
    direction: 'Text Direction',
  },
  FR: {
    btn: 'PERSONNALISER',
    title: 'Personnalisation Mupikou',
    sub: 'Configurer la langue, la disposition et le thème',
    lang: 'Langue / Language',
    themeMode: 'Mode d’affichage',
    light: 'Clair',
    dark: 'Sombre',
    navMenu: 'Menu de navigation',
    sidenavShape: 'Format du menu latéral',
    presets: 'Palettes de couleurs',
    direction: 'Sens de lecture',
  },
  ES: {
    btn: 'PERSONALIZAR',
    title: 'Personalizador Mupikou',
    sub: 'Configura idioma, diseño y tema',
    lang: 'Idioma / Language',
    themeMode: 'Modo de tema',
    light: 'Claro',
    dark: 'Oscuro',
    navMenu: 'Menú de navegación',
    sidenavShape: 'Forma lateral',
    presets: 'Paletas de color',
    direction: 'Dirección del texto',
  },
  DE: {
    btn: 'ANPASSEN',
    title: 'Mupikou Anpasser',
    sub: 'Sprache, Layout und Theme konfigurieren',
    lang: 'Sprache / Language',
    themeMode: 'Designmodus',
    light: 'Hell',
    dark: 'Dunkel',
    navMenu: 'Navigationsmenü',
    sidenavShape: 'Seitenleiste',
    presets: 'Farbpaletten',
    direction: 'Textrichtung',
  },
} as const;

const NAV_MODE_LABELS: Record<string, Record<NavMenuType, string>> = {
  EN: { combo: 'Combo', sidenav: 'Sidenav', topnav: 'Topnav' },
  FR: { combo: 'Mixte', sidenav: 'Latéral', topnav: 'Supérieur' },
  ES: { combo: 'Mixto', sidenav: 'Lateral', topnav: 'Superior' },
  DE: { combo: 'Kombi', sidenav: 'Seitlich', topnav: 'Oben' },
};

const SIDENAV_SHAPE_LABELS: Record<string, Record<SidenavShape, string>> = {
  EN: { default: 'Default', slim: 'Slim', stacked: 'Stacked' },
  FR: { default: 'Standard', slim: 'Compact', stacked: 'Empilé' },
  ES: { default: 'Estándar', slim: 'Compacto', stacked: 'Apilado' },
  DE: { default: 'Standard', slim: 'Schmal', stacked: 'Gestapelt' },
};

const PRESET_NAMES: Record<string, Record<ThemePreset, string>> = {
  EN: { 'default-light': 'Default', luxury: 'Luxury', retro: 'Retro', arctic: 'Arctic', nature: 'Nature', ember: 'Ember', dracula: 'Dracula', midnight: 'Midnight' },
  FR: { 'default-light': 'Classique', luxury: 'Luxe', retro: 'Rétro', arctic: 'Arctique', nature: 'Nature', ember: 'Braise', dracula: 'Dracula', midnight: 'Minuit' },
  ES: { 'default-light': 'Clásico', luxury: 'Lujo', retro: 'Retro', arctic: 'Ártico', nature: 'Natura', ember: 'Brasa', dracula: 'Dracula', midnight: 'Medianoche' },
  DE: { 'default-light': 'Standard', luxury: 'Luxus', retro: 'Retro', arctic: 'Arktis', nature: 'Natur', ember: 'Glut', dracula: 'Dracula', midnight: 'Mitternacht' },
};

export function CustomizeDrawer() {
  const {
    settings,
    updateSettings,
    resetSettings,
    customizerOpen,
    setCustomizerOpen,
    showToast,
    tr,
    syncState,
    syncNow,
    authUser,
    isAuthenticated,
    navigate,
  } = useAurora();
  const c = CUSTOMIZER_COPY[settings.language] || CUSTOMIZER_COPY.EN;
  const navModes = NAV_MODE_LABELS[settings.language] || NAV_MODE_LABELS.EN;
  const shapeLabels = SIDENAV_SHAPE_LABELS[settings.language] || SIDENAV_SHAPE_LABELS.EN;
  const presetNames = PRESET_NAMES[settings.language] || PRESET_NAMES.EN;

  return (
    <>
      <button
        type="button"
        onClick={() => setCustomizerOpen(true)}
        aria-label="Open theme customizer"
        className="hidden sm:flex fixed right-0 top-1/2 -translate-y-1/2 z-30 items-center gap-1.5 rounded-l-lg border border-r-0 border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-3 text-[11px] font-semibold tracking-wider text-slate-700 dark:text-slate-200 shadow-sm hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        style={{ writingMode: 'vertical-rl' }}
      >
        <Settings className="w-3.5 h-3.5 text-[var(--aurora-primary)] rotate-90 mb-1" />
        {c.btn}
      </button>

      {customizerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]"
            onClick={() => setCustomizerOpen(false)}
          />
          <aside
            aria-label="Theme Customizer"
            className="relative z-10 w-80 max-w-full h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-xl"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">{c.title}</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{c.sub}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    resetSettings();
                    showToast(tr('Settings reset', 'Paramètres réinitialisés', 'Ajustes restablecidos', 'Einstellungen zurückgesetzt'));
                  }}
                  aria-label="Reset theme settings"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setCustomizerOpen(false)}
                  aria-label="Close customizer"
                  className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5 flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[var(--aurora-primary)]" /> {c.lang}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { code: 'FR' as const, label: 'Français (FR)' },
                    { code: 'EN' as const, label: 'English (EN)' },
                    { code: 'ES' as const, label: 'Español (ES)' },
                    { code: 'DE' as const, label: 'Deutsch (DE)' },
                  ].map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => {
                        updateSettings({ language: item.code });
                        showToast(
                          item.code === 'FR'
                            ? 'Langue passée en Français'
                            : item.code === 'ES'
                            ? 'Idioma cambiado a Español'
                            : item.code === 'DE'
                            ? 'Sprache auf Deutsch geändert'
                            : 'Language switched to English'
                        );
                      }}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                        settings.language === item.code
                          ? 'border-[var(--aurora-primary)] bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">{c.themeMode}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateSettings({ themeMode: 'light' })}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                      settings.themeMode === 'light'
                        ? 'border-[var(--aurora-primary)] bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Sun className="w-3.5 h-3.5" /> {c.light}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ themeMode: 'dark' })}
                    className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors ${
                      settings.themeMode === 'dark'
                        ? 'border-[var(--aurora-primary)] bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Moon className="w-3.5 h-3.5" /> {c.dark}
                  </button>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">{c.navMenu}</p>
                <div className="grid grid-cols-3 gap-2">
                  {(['combo', 'sidenav', 'topnav'] as NavMenuType[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updateSettings({ navigationMenuType: mode })}
                      className={`py-2 px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                        settings.navigationMenuType === mode
                          ? 'border-[var(--aurora-primary)] bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {navModes[mode]}
                    </button>
                  ))}
                </div>
              </div>

              {settings.navigationMenuType !== 'topnav' && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">{c.sidenavShape}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {(['default', 'slim', 'stacked'] as SidenavShape[]).map((shape) => (
                      <button
                        key={shape}
                        type="button"
                        onClick={() => updateSettings({ sidenavType: shape })}
                        className={`py-2 px-2.5 rounded-lg border text-xs font-semibold transition-colors ${
                          settings.sidenavType === shape
                            ? 'border-[var(--aurora-primary)] bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {shapeLabels[shape]}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">{c.presets}</p>
                <div className="grid grid-cols-2 gap-2">
                  {PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => updateSettings({ themePreset: preset.id })}
                      className={`flex items-center gap-2.5 py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                        settings.themePreset === preset.id
                          ? 'border-[var(--aurora-primary)] bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full shrink-0" style={{ backgroundColor: preset.color }} />
                      <span className="truncate">{presetNames[preset.id] || preset.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">{c.direction}</p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => updateSettings({ rtl: false })}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                      !settings.rtl
                        ? 'border-[var(--aurora-primary)] bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tr('Left → Right', 'Gauche → Droite', 'Izq. → Der.', 'Links → Rechts')}
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSettings({ rtl: true })}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold ${
                      settings.rtl
                        ? 'border-[var(--aurora-primary)] bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)]'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {tr('Right → Left', 'Droite → Gauche', 'Der. → Izq.', 'Rechts → Links')}
                  </button>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5 flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-[var(--aurora-primary)]" />
                  {tr(
                    'Database & Offline Sync',
                    'Base de données & Hors-ligne',
                    'Base de datos y sin conexión',
                    'Datenbank & Offline-Sync'
                  )}
                </p>
                <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                      {!syncState.isOnline ? (
                        <WifiOff className="w-3.5 h-3.5 text-amber-500" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      )}
                      {syncState.databaseConfigured
                        ? 'Neon PostgreSQL + LocalStorage'
                        : tr('LocalStorage (Offline-Ready)', 'LocalStorage (Prêt hors-ligne)', 'LocalStorage (Modo local)', 'LocalStorage (Offline-bereit)')}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                      {!syncState.isOnline
                        ? tr('Offline', 'Hors ligne', 'Sin conexión', 'Offline')
                        : syncState.databaseConfigured
                        ? tr('Online', 'En ligne', 'En línea', 'Online')
                        : tr('Local', 'Local', 'Local', 'Lokal')}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                    <span>
                      {tr('Company Workspace:', 'Espace entreprise :', 'Empresa:', 'Unternehmen:')}
                    </span>
                    <strong className="text-slate-700 dark:text-slate-200 truncate max-w-[140px]">
                      {isAuthenticated && authUser
                        ? authUser.companyName
                        : tr('Local Preview', 'Aperçu local', 'Vista local', 'Lokale Vorschau')}
                    </strong>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center justify-between">
                    <span>
                      {tr('Queued edits:', 'En file d’attente :', 'Pendientes:', 'Warteschlange:')}
                    </span>
                    <strong className="tabular-nums text-slate-700 dark:text-slate-200">
                      {syncState.pendingCount}
                    </strong>
                  </div>
                  {!isAuthenticated && (
                    <button
                      type="button"
                      onClick={() => {
                        setCustomizerOpen(false);
                        navigate('/authentication/default/jwt/login');
                      }}
                      className="w-full py-2 px-3 rounded-lg border border-[var(--aurora-primary)] text-[var(--aurora-primary)] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[var(--aurora-primary-soft)] transition-colors"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {tr('Sign in to Sync', 'Connexion pour synchroniser', 'Iniciar sesión para sincronizar', 'Anmelden zum Sync')}
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={syncState.isSyncing}
                    onClick={() => void syncNow(true)}
                    className="w-full py-2 px-3 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold flex items-center justify-center gap-1.5 hover:opacity-95 disabled:opacity-60 transition-opacity"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncState.isSyncing ? 'animate-spin' : ''}`} />
                    {syncState.isSyncing
                      ? tr('Syncing...', 'Synchronisation...', 'Sincronizando...', 'Synchronisiere...')
                      : tr('Sync Now', 'Synchroniser maintenant', 'Sincronizar ahora', 'Jetzt synchronisieren')}
                  </button>
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
