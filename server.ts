import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  extractBearerToken,
  getAuthSessionInfo,
  loginCompanyAccount,
  registerCompanyAccount,
  updateAccountPassword,
  verifySessionToken,
} from './server/auth.ts';
import {
  getHealthStatus,
  pullWorkspaceSnapshot,
  pushWorkspaceSnapshot,
  validateSyncInput,
} from './server/neonStore.ts';

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      const status = await getHealthStatus();
      res.status(200).json(status);
    } catch {
      res.status(500).json({ ok: false, error: 'Health check failed' });
    }
  });

  app.get('/api/auth', async (req, res) => {
    try {
      const info = await getAuthSessionInfo(req.headers.authorization);
      res.status(200).json(info);
    } catch (error) {
      console.error('GET /api/auth failed:', error);
      res.status(500).json({ ok: false, error: 'Failed to check session' });
    }
  });

  app.post('/api/auth', async (req, res) => {
    try {
      const payload = req.body as Record<string, unknown> | undefined;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        res.status(400).json({ ok: false, error: 'Request body must be a JSON object.' });
        return;
      }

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

      if (action === 'change_password') {
        const token = extractBearerToken(req.headers.authorization);
        const claims = verifySessionToken(token);
        if (!claims) {
          res.status(401).json({ ok: false, error: 'Authentication required.' });
          return;
        }
        const result = await updateAccountPassword(claims, payload.password);
        res.status(result.status).json(result);
        return;
      }

      res.status(400).json({ ok: false, error: 'Unsupported auth action.' });
    } catch (error) {
      console.error('POST /api/auth failed:', error);
      res.status(500).json({ ok: false, error: 'Authentication request failed.' });
    }
  });

  app.get('/api/sync', async (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    const claims = verifySessionToken(token);
    if (!claims) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }

    try {
      const workspaceId = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
      const result = await pullWorkspaceSnapshot(claims, workspaceId);
      res.status(result.status).json(result);
    } catch (error) {
      console.error('GET /api/sync failed:', error);
      res.status(500).json({ ok: false, error: 'Failed to load workspace snapshot' });
    }
  });

  app.post('/api/sync', async (req, res) => {
    const token = extractBearerToken(req.headers.authorization);
    const claims = verifySessionToken(token);
    if (!claims) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }

    const validated = validateSyncInput(req.body);
    if (!validated.ok) {
      res.status(400).json({ ok: false, error: validated.error });
      return;
    }

    try {
      const result = await pushWorkspaceSnapshot(claims, validated.data);
      res.status(result.status).json(result);
    } catch (error) {
      console.error('POST /api/sync failed:', error);
      res.status(500).json({ ok: false, error: 'Failed to sync workspace snapshot' });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return app;
}

const port = Number(process.env.PORT) || 3000;
createApp()
  .then((app) => {
    app.listen(port, '0.0.0.0', () => {
      console.log(`Mupikou server listening on http://0.0.0.0:${port}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start Mupikou server:', err);
    process.exit(1);
  });
