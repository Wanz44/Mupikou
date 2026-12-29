import {
  getPasswordChangeRequiredBlock,
  isTrustedCookieRequest,
  resolveActiveSession,
} from '../server/auth.ts';
import {
  createCompanyWithOwner,
  listCompanies,
  setCompanyActiveStatus,
} from '../server/companiesStore.ts';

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
      const result = await listCompanies(session.claims);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
      return;
    }

    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
      if (!isTrustedCookieRequest(req.headers)) {
        res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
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
      const targetId = getQueryParam(req.query, 'id') ?? payload.id ?? payload.companyId;
      const action = String(payload.action || (req.method === 'POST' ? 'create' : 'update')).toLowerCase();

      if (req.method === 'PUT' || req.method === 'PATCH' || action === 'suspend' || action === 'reactivate' || action === 'toggle_active' || action === 'update') {
        const nextActif =
          action === 'suspend'
            ? false
            : action === 'reactivate'
              ? true
              : payload.actif;
        const result = await setCompanyActiveStatus(session.claims, targetId, nextActif);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      const result = await createCompanyWithOwner(session.claims, payload);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
      return;
    }

    res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (error) {
    console.error('Vercel /api/companies error:', error);
    res.status(500).json({ ok: false, error: 'Erreur interne sur le service entreprises.' });
  }
}
