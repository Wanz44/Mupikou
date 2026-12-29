export interface CompanyUserItem {
  id: string;
  email: string;
  name: string;
  companyId: string;
  role: 'owner' | 'member';
  rbacRoleId: string;
  actif: boolean;
  mustChangePassword?: boolean;
  createdAt: string;
}

export interface UsersApiError {
  status: number;
  code?: string;
  message: string;
}

async function requestUsersApi<T>(
  url: string,
  token: string | null,
  options: RequestInit = {},
  onUnauthorized?: () => void
): Promise<{ ok: true; data: T } | { ok: false; error: UsersApiError }> {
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

export function fetchCompanyUsers(token: string | null, onUnauthorized?: () => void) {
  return requestUsersApi<{ items: CompanyUserItem[]; databaseConfigured: boolean }>(
    '/api/users',
    token,
    {},
    onUnauthorized
  );
}

export function createCompanyUser(
  token: string | null,
  payload: { name: string; email: string; rbacRoleId: string; password: string },
  onUnauthorized?: () => void
) {
  return requestUsersApi<{ item: CompanyUserItem }>(
    '/api/users',
    token,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    onUnauthorized
  );
}

export function updateCompanyUser(
  token: string | null,
  userId: string,
  patch: { rbacRoleId?: string; actif?: boolean; password?: string },
  onUnauthorized?: () => void
) {
  return requestUsersApi<{ item: CompanyUserItem }>(
    `/api/users?id=${encodeURIComponent(userId)}`,
    token,
    {
      method: 'PATCH',
      body: JSON.stringify({ id: userId, ...patch }),
    },
    onUnauthorized
  );
}
