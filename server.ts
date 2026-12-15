import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  getHealthStatus,
  pullWorkspaceSnapshot,
  pushWorkspaceSnapshot,
  validateSyncInput,
} from './server/neonStore.ts';

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', async (_req, res) => {
    try {
      const status = await getHealthStatus();
      res.status(200).json(status);
    } catch {
      res.status(500).json({ ok: false, error: 'Health check failed' });
    }
  });

  app.get('/api/sync', async (req, res) => {
    try {
      const workspaceId = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
      const result = await pullWorkspaceSnapshot(workspaceId);
      res.status(200).json(result);
    } catch (error) {
      console.error('GET /api/sync failed:', error);
      res.status(500).json({ ok: false, error: 'Failed to load workspace snapshot' });
    }
  });

  app.post('/api/sync', async (req, res) => {
    const validated = validateSyncInput(req.body);
    if (!validated.ok) {
      res.status(400).json({ ok: false, error: validated.error });
      return;
    }

    try {
      const result = await pushWorkspaceSnapshot(validated.data);
      res.status(200).json(result);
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
