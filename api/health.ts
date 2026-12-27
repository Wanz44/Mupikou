import { extractBearerToken, verifySessionToken } from '../server/auth.ts';
import { getHealthStatus } from '../server/neonStore.ts';

interface VercelLikeRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (body: unknown) => void;
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  if (req.method && req.method !== 'GET') {
    res.status(405).json({ ok: false, error: 'Method not allowed' });
    return;
  }

  const token = extractBearerToken(req.headers?.authorization);
  const claims = verifySessionToken(token);
  if (!claims) {
    res.status(401).json({ ok: false, error: 'Authentication required.' });
    return;
  }

  try {
    const status = await getHealthStatus();
    res.status(200).json(status);
  } catch {
    res.status(500).json({ ok: false, error: 'Health check failed' });
  }
}
