import {
  pullWorkspaceSnapshot,
  pushWorkspaceSnapshot,
  validateSyncInput,
} from '../server/neonStore.ts';

interface VercelLikeRequest {
  method?: string;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (body: unknown) => void;
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  try {
    if (req.method === 'GET') {
      const rawId = req.query?.workspaceId;
      const workspaceId = Array.isArray(rawId) ? rawId[0] : rawId;
      const result = await pullWorkspaceSnapshot(workspaceId);
      res.status(200).json(result);
      return;
    }

    if (req.method === 'POST') {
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
      const result = await pushWorkspaceSnapshot(validated.data);
      res.status(200).json(result);
      return;
    }

    res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (error) {
    console.error('Vercel /api/sync error:', error);
    res.status(500).json({ ok: false, error: 'Sync operation failed' });
  }
}
