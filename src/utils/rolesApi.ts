export interface CompanyRoleItem {
  id: string;
  name: string;
  description: string;
  isSystem: boolean;
  isLocked: boolean;
  savedInDb: boolean;
  permissionIds: string[];
  updatedAt: string | null;
}

export interface RolesApiError {
  status: number;
  code?: string;
  message: string;
}

async function requestRolesApi<T>(
  url: string,
  token: string | null,
  options: RequestInit = {},
  onUnauthorized?: () => void
): Promise<{ ok: true; data: T } | { ok: false; error: RolesApiError }> {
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

export function fetchCompanyRoles(token: string | null, onUnauthorized?: () => void) {
  return requestRolesApi<{ items: CompanyRoleItem[]; databaseConfigured: boolean }>(
    '/api/roles',
    token,
    {},
    onUnauthorized
  );
}

export function createCompanyRoleApi(
  token: string | null,
  payload: { name: string; description?: string; permissionIds: string[] },
  onUnauthorized?: () => void
) {
  return requestRolesApi<{ item: CompanyRoleItem }>(
    '/api/roles',
    token,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    onUnauthorized
  );
}

export function updateCompanyRoleApi(
  token: string | null,
  roleId: string,
  payload: { name?: string; description?: string; permissionIds?: string[] },
  onUnauthorized?: () => void
) {
  return requestRolesApi<{ item: CompanyRoleItem }>(
    `/api/roles?id=${encodeURIComponent(roleId)}`,
    token,
    {
      method: 'PUT',
      body: JSON.stringify({ id: roleId, ...payload }),
    },
    onUnauthorized
  );
}

export function deleteCompanyRoleApi(
  token: string | null,
  roleId: string,
  onUnauthorized?: () => void
) {
  return requestRolesApi<{ deletedId: string }>(
    `/api/roles?id=${encodeURIComponent(roleId)}`,
    token,
    {
      method: 'DELETE',
    },
    onUnauthorized
  );
}
