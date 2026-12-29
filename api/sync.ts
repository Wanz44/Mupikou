import {
  getPasswordChangeRequiredBlock,
  isTrustedCookieRequest,
  resolveActiveSession,
} from '../server/auth.ts';
import {
  pullWorkspaceSnapshot,
  pushWorkspaceSnapshot,
  validateSyncInput,
} from '../server/neonStore.ts';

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
      const rawId = req.query?.workspaceId;
      const workspaceId = Array.isArray(rawId) ? rawId[0] : rawId;
      const result = await pullWorkspaceSnapshot(session.claims, workspaceId);
      res.status(result.status).json(result);
      return;
    }

    if (req.method === 'POST') {
      if (!isTrustedCookieRequest(req.headers)) {
        res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
        return;
      }
      let body = req.body;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          res.status(400).json({ ok: false, error: 'Invalid JSON payload' });
          return;
        }
      }
      const validated = validateSyncInput(body);
      if (!validated.ok) {
        res.status(400).json({ ok: false, error: validated.error });
        return;
      }
      const result = await pushWorkspaceSnapshot(session.claims, validated.data);
      res.status(result.status).json(result);
      return;
    }

    res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (error) {
    console.error('Vercel /api/sync error:', error);
    res.status(500).json({ ok: false, error: 'Sync operation failed' });
  }
}
