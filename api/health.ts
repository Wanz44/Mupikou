import { getHealthStatus } from '../server/neonStore.ts';

interface VercelLikeRequest {
  method?: string;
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

  try {
    const status = await getHealthStatus();
    res.status(200).json(status);
  } catch {
    res.status(500).json({ ok: false, error: 'Health check failed' });
  }
}
