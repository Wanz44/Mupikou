export interface CompanySummaryItem {
  id: string;
  name: string;
  actif: boolean;
  createdAt: string;
  userCount: number;
  ownerName: string | null;
  ownerEmail: string | null;
  isCurrentUserCompany: boolean;
}

export interface CompaniesApiError {
  status: number;
  code?: string;
  message: string;
}

async function requestCompaniesApi<T>(
  url: string,
  token: string | null,
  options: RequestInit = {},
  onUnauthorized?: () => void
): Promise<{ ok: true; data: T } | { ok: false; error: CompaniesApiError }> {
  if (!token) {
    return {
      ok: false,
      error: { status: 401, code: 'UNAUTHENTICATED', message: 'Session requise. Veuillez vous reconnecter.' },
    };
  }

  try {
    const res = await fetch(url, {
      ...options,
      credentials: 'same-origin',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });

    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;

    if (res.status === 401) {
      onUnauthorized?.();
      return {
        ok: false,
        error: {
          status: 401,
          code: 'UNAUTHORIZED',
          message: String(json.error || 'Session expirée ou compte désactivé. Veuillez vous reconnecter.'),
        },
      };
    }

    if (!res.ok || json.ok === false) {
      return {
        ok: false,
        error: {
          status: res.status,
          code: typeof json.code === 'string' ? json.code : undefined,
          message: String(json.error || `Erreur serveur (${res.status}).`),
        },
      };
    }

    return { ok: true, data: json as T };
  } catch {
    return {
      ok: false,
      error: {
        status: 0,
        code: 'NETWORK_ERROR',
        message: 'Impossible de joindre le serveur. Vérifiez votre connexion.',
      },
    };
  }
}

export function fetchCompanies(token: string | null, onUnauthorized?: () => void) {
  return requestCompaniesApi<{ items: CompanySummaryItem[]; databaseConfigured: boolean }>(
    '/api/companies',
    token,
    {},
    onUnauthorized
  );
}

export function createCompany(
  token: string | null,
  payload: { companyName: string; ownerName: string; ownerEmail: string; temporaryPassword: string },
  onUnauthorized?: () => void
) {
  return requestCompaniesApi<{ item: CompanySummaryItem }>(
    '/api/companies',
    token,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    onUnauthorized
  );
}

export function setCompanyStatus(
  token: string | null,
  companyId: string,
  actif: boolean,
  onUnauthorized?: () => void
) {
  return requestCompaniesApi<{ item: CompanySummaryItem }>(
    `/api/companies?id=${encodeURIComponent(companyId)}`,
    token,
    {
      method: 'PATCH',
      body: JSON.stringify({ id: companyId, actif }),
    },
    onUnauthorized
  );
}
