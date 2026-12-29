import {
  getPasswordChangeRequiredBlock,
  isTrustedCookieRequest,
  listMemoryUsersByCompany,
  resolveActiveSession,
} from '../server/auth.ts';
import {
  createCompanyRole,
  deleteCompanyRole,
  isRolesDatabaseConfigured,
  listCompanyRoles,
  updateCompanyRole,
} from '../server/rolesStore.ts';

interface VercelLikeRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (body: unknown) => void;
}

function getQueryParam(query: VercelLikeRequest['query'], key: string): string | undefined {
  const val = query?.[key];
  return Array.isArray(val) ? val[0] : val;
}

async function countAssignedUsersInMemory(companyId: string, roleId: string): Promise<number> {
  if (isRolesDatabaseConfigured()) return 0; // DB check runs inside deleteCompanyRole
  return listMemoryUsersByCompany(companyId).filter((u) => u.rbacRoleId === roleId).length;
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  try {
    const session = await resolveActiveSession(req.headers);
    if (!session) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }
    const pwBlock = getPasswordChangeRequiredBlock(session);
    if (pwBlock) {
      res.status(pwBlock.status).json(pwBlock.body);
      return;
    }

    if (req.method === 'GET') {
      const result = await listCompanyRoles(session.claims);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
      return;
    }

    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
      if (!isTrustedCookieRequest(req.headers)) {
        res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
        return;
      }

      if (req.method === 'DELETE') {
        const bodyObj =
          req.body && typeof req.body === 'object' && !Array.isArray(req.body)
            ? (req.body as Record<string, unknown>)
            : {};
        const roleId = getQueryParam(req.query, 'id') ?? bodyObj.id ?? bodyObj.roleId;
        const result = await deleteCompanyRole(session.claims, roleId, countAssignedUsersInMemory);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      let body = req.body;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          res.status(400).json({ ok: false, error: 'Corps JSON invalide.' });
          return;
        }
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ ok: false, error: 'Le corps de requête doit être un objet JSON.' });
        return;
      }

      const payload = body as Record<string, unknown>;

      if (req.method === 'PUT' || req.method === 'PATCH') {
        const roleId = getQueryParam(req.query, 'id') ?? payload.id ?? payload.roleId;
        const result = await updateCompanyRole(session.claims, roleId, payload);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      const action = String(payload.action || 'create').toLowerCase();
      if (action === 'update') {
        const roleId = getQueryParam(req.query, 'id') ?? payload.id ?? payload.roleId;
        const result = await updateCompanyRole(session.claims, roleId, payload);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }
      if (action === 'delete') {
        const roleId = getQueryParam(req.query, 'id') ?? payload.id ?? payload.roleId;
        const result = await deleteCompanyRole(session.claims, roleId, countAssignedUsersInMemory);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      const result = await createCompanyRole(session.claims, payload);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
      return;
    }

    res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (error) {
    console.error('Vercel /api/roles error:', error);
    res.status(500).json({ ok: false, error: 'Erreur interne sur le service rôles.' });
  }
}
