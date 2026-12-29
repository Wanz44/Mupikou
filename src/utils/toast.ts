export type ToastType = 'success' | 'error' | 'warning' | 'loading';

export type AppLanguage = 'EN' | 'FR' | 'ES' | 'DE';

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  /** Duration in milliseconds before auto-dismiss. null/undefined keeps the toast open until dismissed. */
  durationMs: number | null;
}

export interface ShowToastOptions {
  /** Reuse an existing toast id (for example to replace a loading toast with success/error). */
  id?: string;
  /** Override auto-dismiss duration in ms. Use null to keep open until dismissed. */
  durationMs?: number | null;
}

export function getDefaultToastDuration(type: ToastType): number | null {
  switch (type) {
    case 'success':
      return 4000;
    case 'warning':
      return 6000;
    case 'error':
    case 'loading':
      return null;
  }
}

function pickLang(lang: AppLanguage | undefined, fr: string, en: string, es?: string, de?: string): string {
  if (lang === 'EN') return en;
  if (lang === 'ES') return es || en;
  if (lang === 'DE') return de || en;
  return fr;
}

const TECHNICAL_ERROR_PATTERNS = [
  /\b(select|insert|update|delete|drop|alter|create\s+table)\b[\s\S]{0,60}\b(from|into|set|table|where)\b/i,
  /\brelation\s+"[^"]+"/i,
  /\bcolumn\s+"[^"]+"/i,
  /\bsyntax\s+error\s+at\s+or\s+near/i,
  /\bpostgres(ql)?:\/\//i,
  /\b(econnrefused|enotfound|etimedout|econnreset)\b/i,
  /\b(sqlstate|pg_|neon_?db|drizzle|prisma)\b/i,
  /\b(typeerror|referenceerror|syntaxerror)\s*:/i,
  /\bstack\s*trace\b|\bat\s+\w+\s*\(/i,
  /\bduplicate\s+key\s+value\s+violates\b/i,
  /\bviolates\s+(foreign\s+key|unique|not-null|check)\s+constraint\b/i,
];

/**
 * Converts raw server or runtime errors into clear, actionable messages without exposing SQL or technical internals.
 */
export function formatUserErrorMessage(raw: unknown, lang: AppLanguage = 'FR'): string {
  const message =
    typeof raw === 'string'
      ? raw.trim()
      : raw instanceof Error
        ? raw.message.trim()
        : '';

  if (!message) {
    return pickLang(
      lang,
      'L’opération n’a pas pu être effectuée. Veuillez réessayer.',
      'The operation could not be completed. Please try again.',
      'No se pudo completar la operación. Inténtalo de nuevo.',
      'Der Vorgang konnte nicht abgeschlossen werden. Bitte erneut versuchen.'
    );
  }

  // Known business / user-friendly messages to keep clear and actionable
  if (/stock\s+insuffisant/i.test(message)) {
    return pickLang(
      lang,
      'Stock insuffisant pour cette sortie. Vérifiez la quantité disponible ou enregistrez d’abord une entrée.',
      'Insufficient stock for this withdrawal. Check available stock or record an entry first.',
      'Stock insuficiente para esta salida. Revisa la cantidad disponible o registra una entrada.',
      'Unzureichender Bestand für diese Entnahme. Verfügbare Menge prüfen oder zuerst einen Zugang erfassen.'
    );
  }

  if (/duplicate\s+key|unique\s+constraint/i.test(message)) {
    return pickLang(
      lang,
      'Cet élément existe déjà. Utilisez une référence ou une adresse e-mail différente.',
      'This record already exists. Please use a different reference or email address.',
      'Este registro ya existe. Usa una referencia o correo diferente.',
      'Dieser Eintrag existiert bereits. Bitte eine andere Referenz oder E-Mail verwenden.'
    );
  }

  if (/foreign\s+key/i.test(message)) {
    return pickLang(
      lang,
      'Cette donnée est liée à d’autres enregistrements. Vérifiez les références associées avant de réessayer.',
      'This record is linked to other data. Check related references before retrying.',
      'Este dato está vinculado a otros registros. Verifica las referencias asociadas.',
      'Dieser Datensatz ist mit anderen Einträgen verknüpft. Bitte Referenzen prüfen.'
    );
  }

  if (/database_url|base\s+neon.*non\s+configur|database_not_configured|econnrefused|enotfound|etimedout/i.test(message)) {
    return pickLang(
      lang,
      'Connexion à la base de données indisponible pour le moment. Vérifiez la configuration ou réessayez dans quelques instants.',
      'Database connection is currently unavailable. Check the configuration or retry shortly.',
      'La conexión a la base de datos no está disponible. Verifica la configuración o reintenta.',
      'Datenbankverbindung derzeit nicht verfügbar. Konfiguration prüfen oder später erneut versuchen.'
    );
  }

  if (/failed\s+to\s+fetch|networkerror|network\s+error|impossible\s+de\s+joindre/i.test(message)) {
    return pickLang(
      lang,
      'Serveur injoignable. Vérifiez votre connexion Internet puis réessayez.',
      'Unable to reach the server. Check your internet connection and try again.',
      'No se puede conectar con el servidor. Verifica tu conexión e inténtalo de nuevo.',
      'Server nicht erreichbar. Internetverbindung prüfen und erneut versuchen.'
    );
  }

  if (/session\s+expir|unauthorized|authentication\s+required|401/i.test(message)) {
    return pickLang(
      lang,
      'Votre session a expiré. Reconnectez-vous pour continuer.',
      'Your session has expired. Please sign in again to continue.',
      'Tu sesión ha expirado. Inicia sesión de nuevo para continuar.',
      'Ihre Sitzung ist abgelaufen. Bitte melden Sie sich erneut an.'
    );
  }

  if (/permission|acc[eè]s\s+refus|forbidden|non\s+autoris/i.test(message)) {
    return pickLang(
      lang,
      'Accès refusé : votre rôle ne permet pas cette action. Contactez un administrateur si nécessaire.',
      'Access denied: your role does not allow this action. Contact an administrator if needed.',
      'Acceso denegado: tu rol no permite esta acción. Contacta a un administrador.',
      'Zugriff verweigert: Ihre Rolle erlaubt diese Aktion nicht. Wenden Sie sich an einen Administrator.'
    );
  }

  if (/json\s+invalide|unexpected\s+token/i.test(message)) {
    return pickLang(
      lang,
      'La réponse reçue est invalide. Rechargez la page puis réessayez.',
      'Received an invalid response. Reload the page and try again.',
      'Respuesta no válida. Recarga la página e inténtalo de nuevo.',
      'Ungültige Antwort erhalten. Seite neu laden und erneut versuchen.'
    );
  }

  // Filter out any raw SQL, stack traces, or internal technical errors
  if (TECHNICAL_ERROR_PATTERNS.some((re) => re.test(message)) || /\berreur\s+interne\b|\binternal\s+server\s+error\b/i.test(message)) {
    return pickLang(
      lang,
      'Une erreur est survenue lors du traitement de votre demande. Réessayez dans un instant ou contactez un administrateur.',
      'An error occurred while processing your request. Try again shortly or contact an administrator.',
      'Ocurrió un error al procesar tu solicitud. Inténtalo de nuevo o contacta a un administrador.',
      'Bei der Verarbeitung Ihrer Anfrage ist ein Fehler aufgetreten. Bitte erneut versuchen oder einen Administrator kontaktieren.'
    );
  }

  return message;
}

export function formatStockMovementSuccessMessage(params: {
  type: 'entree' | 'sortie';
  quantite: number;
  unite?: string | null;
  stockRestant?: number | null;
  reference?: string;
  lang?: AppLanguage;
}): string {
  const { type, quantite, unite, stockRestant, reference, lang = 'FR' } = params;
  const qtyText = Number.isInteger(quantite) ? String(quantite) : String(Number(quantite.toFixed(3)));
  const unitText = unite && unite.trim() ? ` ${unite.trim()}` : '';
  const hasRemaining = typeof stockRestant === 'number' && Number.isFinite(stockRestant);
  const remText = hasRemaining
    ? Number.isInteger(stockRestant)
      ? String(stockRestant)
      : String(Number(stockRestant.toFixed(3)))
    : '';
  const refSuffix = reference ? ` (${reference})` : '';

  if (type === 'entree') {
    const base = pickLang(
      lang,
      `Entrée de ${qtyText}${unitText} enregistrée${refSuffix}.`,
      `Stock entry of ${qtyText}${unitText} recorded${refSuffix}.`,
      `Entrada de ${qtyText}${unitText} registrada${refSuffix}.`,
      `Zugang von ${qtyText}${unitText} erfasst${refSuffix}.`
    );
    if (!hasRemaining) return base;
    return `${base} ${pickLang(
      lang,
      `Stock restant : ${remText}.`,
      `Remaining stock: ${remText}.`,
      `Stock restante: ${remText}.`,
      `Restbestand: ${remText}.`
    )}`;
  }

  const base = pickLang(
    lang,
    `Sortie de ${qtyText}${unitText} enregistrée${refSuffix}.`,
    `Stock withdrawal of ${qtyText}${unitText} recorded${refSuffix}.`,
    `Salida de ${qtyText}${unitText} registrada${refSuffix}.`,
    `Entnahme von ${qtyText}${unitText} erfasst${refSuffix}.`
  );
  if (!hasRemaining) return base;
  return `${base} ${pickLang(
    lang,
    `Stock restant : ${remText}.`,
    `Remaining stock: ${remText}.`,
    `Stock restante: ${remText}.`,
    `Restbestand: ${remText}.`
  )}`;
}
