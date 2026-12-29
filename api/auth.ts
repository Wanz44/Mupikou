import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  getAuthSessionInfo,
  isHttpsRequest,
  isTrustedCookieRequest,
  loginCompanyAccount,
  registerCompanyAccount,
  resolveActiveSession,
  updateAccountPassword,
} from '../server/auth.ts';

interface VercelLikeRequest {
  method?: string;
  secure?: boolean;
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
}

interface VercelLikeResponse {
  status: (code: number) => VercelLikeResponse;
  json: (body: unknown) => void;
  setHeader?: (name: string, value: string | string[]) => void;
}

export default async function handler(req: VercelLikeRequest, res: VercelLikeResponse) {
  try {
    const isHttps = isHttpsRequest(req);

    if (req.method === 'GET') {
      const session = await resolveActiveSession(req.headers);
      if (!session) {
        if (res.setHeader) {
          res.setHeader('Set-Cookie', buildClearSessionCookieHeader(isHttps));
        }
        res.status(401).json({ ok: false, authenticated: false, error: 'Authentication required.' });
        return;
      }
      const info = await getAuthSessionInfo(req.headers, session);
      if (info.token && res.setHeader) {
        res.setHeader('Set-Cookie', buildSessionCookieHeader(info.token, isHttps));
      }
      res.status(200).json(info);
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

      if (action === 'logout') {
        if (res.setHeader) {
          res.setHeader('Set-Cookie', buildClearSessionCookieHeader(isHttps));
        }
        res.status(200).json({ ok: true });
        return;
      }

      if (action === 'register') {
        const result = await registerCompanyAccount({
          email: payload.email,
          password: payload.password,
          name: payload.name,
          companyName: payload.companyName,
        });
        if (result.ok && res.setHeader) {
          res.setHeader('Set-Cookie', buildSessionCookieHeader(result.token, isHttps));
        }
        res.status(result.status).json(result);
        return;
      }

      if (action === 'login') {
        const result = await loginCompanyAccount({
          email: payload.email,
          password: payload.password,
        });
        if (result.ok && res.setHeader) {
          res.setHeader('Set-Cookie', buildSessionCookieHeader(result.token, isHttps));
        }
        res.status(result.status).json(result);
        return;
      }

      const session = await resolveActiveSession(req.headers);
      if (!session) {
        if (res.setHeader) {
          res.setHeader('Set-Cookie', buildClearSessionCookieHeader(isHttps));
        }
        res.status(401).json({ ok: false, error: 'Authentication required.' });
        return;
      }

      if (action === 'change_password') {
        const result = await updateAccountPassword(session.claims, {
          currentPassword: payload.currentPassword,
          newPassword: payload.newPassword ?? payload.password,
          confirmPassword: payload.confirmPassword,
        });
        if (result.ok && res.setHeader) {
          res.setHeader('Set-Cookie', buildSessionCookieHeader(result.token, isHttps));
        }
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
