import { extractSessionToken, isTrustedCookieRequest, verifySessionToken } from '../server/auth.ts';
import {
  createStockArticle,
  createStockMovement,
  importStockArticles,
  importStockWorkbook,
  listStockArticles,
  listStockInventory,
  listStockMovements,
  listStockWarehouses,
  updateStockArticle,
} from '../server/stockStore.ts';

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
    const token = extractSessionToken(req.headers);
    const claims = verifySessionToken(token);
    if (!claims) {
      res.status(401).json({ ok: false, error: 'Authentication required.' });
      return;
    }

    if (req.method === 'GET') {
      const resource = (getQueryParam(req.query, 'resource') || 'articles').toLowerCase();
      const params = {
        q: getQueryParam(req.query, 'q'),
        categorie: getQueryParam(req.query, 'categorie'),
        emplacement: getQueryParam(req.query, 'emplacement'),
        departement: getQueryParam(req.query, 'departement'),
        statut: getQueryParam(req.query, 'statut'),
        type: getQueryParam(req.query, 'type'),
        reference: getQueryParam(req.query, 'reference'),
        page: getQueryParam(req.query, 'page'),
        pageSize: getQueryParam(req.query, 'pageSize'),
      };

      const result =
        resource === 'inventaire'
          ? await listStockInventory(claims, params)
          : resource === 'mouvements'
          ? await listStockMovements(claims, params)
          : resource === 'emplacements'
          ? await listStockWarehouses(claims)
          : await listStockArticles(claims, params);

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

      if (req.method === 'PUT' || req.method === 'PATCH') {
        const refParam = getQueryParam(req.query, 'reference') ?? payload.reference;
        const result = await updateStockArticle(claims, refParam, payload);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      const action = String(payload.action || 'article').toLowerCase();
      const result =
        action === 'mouvement'
          ? await createStockMovement(claims, payload)
          : action === 'import_workbook'
          ? await importStockWorkbook(claims, payload)
          : action === 'import'
          ? await importStockArticles(claims, payload)
          : action === 'article'
          ? await createStockArticle(claims, payload)
          : null;

      if (!result) {
        res.status(400).json({ ok: false, error: 'Action stock non prise en charge.' });
        return;
      }
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
      return;
    }

    res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (error) {
    console.error('Vercel /api/stock error:', error);
    res.status(500).json({ ok: false, error: 'Erreur interne sur le service stock.' });
  }
}
