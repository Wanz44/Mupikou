import {
  extractBearerToken,
  getAuthSessionInfo,
  loginCompanyAccount,
  registerCompanyAccount,
  updateAccountPassword,
  verifySessionToken,
} from '../server/auth.ts';

interface VercelLikeRequest {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (body: unknown) => void;
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  try {
    const authHeader = req.headers?.authorization;

    if (req.method === 'GET') {
      const token = extractBearerToken(authHeader);
      const claims = verifySessionToken(token);
      if (!claims) {
        res.status(401).json({ ok: false, authenticated: false, error: 'Authentication required.' });
        return;
      }
      const info = await getAuthSessionInfo(authHeader);
      res.status(200).json(info);
      return;
    }

    if (req.method === 'POST') {
      let body = req.body;
      if (typeof body === 'string') {
        try {
          body = JSON.parse(body);
        } catch {
          res.status(400).json({ ok: false, error: 'Invalid JSON payload.' });
          return;
        }
      }

      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        res.status(400).json({ ok: false, error: 'Request body must be a JSON object.' });
        return;
      }

      const payload = body as Record<string, unknown>;
      const action = String(payload.action || 'login');

      if (action === 'register') {
        const result = await registerCompanyAccount({
          email: payload.email,
          password: payload.password,
          name: payload.name,
          companyName: payload.companyName,
        });
        res.status(result.status).json(result);
        return;
      }

      if (action === 'login') {
        const result = await loginCompanyAccount({
          email: payload.email,
          password: payload.password,
        });
        res.status(result.status).json(result);
        return;
      }

      const token = extractBearerToken(authHeader);
      const claims = verifySessionToken(token);
      if (!claims) {
        res.status(401).json({ ok: false, error: 'Authentication required.' });
        return;
      }

      if (action === 'change_password') {
        const result = await updateAccountPassword(claims, payload.password);
        res.status(result.status).json(result);
        return;
      }

      res.status(400).json({ ok: false, error: 'Unsupported auth action.' });
      return;
    }

    res.status(405).json({ ok: false, error: 'Method not allowed.' });
  } catch (error) {
    console.error('Vercel /api/auth error:', error);
    res.status(500).json({ ok: false, error: 'Authentication request failed.' });
  }
}
