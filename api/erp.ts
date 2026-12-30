import {
  getPasswordChangeRequiredBlock,
  isTrustedCookieRequest,
  resolveActiveSession,
} from '../server/auth.ts';
import {
  createErpRecord,
  deleteErpRecord,
  getErpSchemaOverview,
  listErpRecords,
  updateErpRecord,
} from '../server/erpStore.ts';
import {
  createErpDocument,
  deleteErpDocument,
  isDocumentResource,
  listErpDocuments,
  receivePurchaseOrder,
  refundErpDocument,
  updateErpDocument,
} from '../server/erpDocuments.ts';
import {
  completeManufacturingOrder,
  createAccountingPiece,
  createManufacturingOrder,
  deleteAccountingPiece,
  deleteManufacturingOrder,
  listAccountingEntries,
  listManufacturingOrders,
  updateManufacturingOrder,
} from '../server/erpProdAccounting.ts';
import {
  listPayrollRecords,
  listTimeTrackingRecords,
} from '../server/erpHrProjects.ts';
import {
  createMessage,
  deleteMessage,
  listMessages,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateMessage,
} from '../server/erpCollab.ts';
import { listCompanyMembersDirectory } from '../server/usersStore.ts';
import { getErpDashboard } from '../server/erpDashboards.ts';

function isManufacturingResource(resource: string): boolean {
  return resource === 'ordres_fabrication';
}

function isAccountingResource(resource: string): boolean {
  return resource === 'ecritures_comptables' || resource === 'ecritures';
}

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

function parseJsonBody(raw: unknown): { ok: true; data: Record<string, unknown> } | { ok: false; error: string } {
  let body = raw;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return { ok: false, error: 'Corps JSON invalide.' };
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Le corps de requête doit être un objet JSON.' };
  }
  return { ok: true, data: body as Record<string, unknown> };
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
    const claims = session.claims;
    const method = (req.method || 'GET').toUpperCase();

    if (method === 'GET') {
      const resource = (getQueryParam(req.query, 'resource') || '').trim().toLowerCase();
      if (!resource || resource === 'schema') {
        const result = await getErpSchemaOverview(claims);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      const params = {
        q: getQueryParam(req.query, 'q'),
        id: getQueryParam(req.query, 'id'),
        page: getQueryParam(req.query, 'page'),
        pageSize: getQueryParam(req.query, 'pageSize'),
      };

      if (resource === 'remboursements') {
        const targetRaw = (getQueryParam(req.query, 'target') || 'factures').trim().toLowerCase();
        const targetKey = targetRaw === 'commandes' ? 'commandes' : 'factures';
        const result = await listErpDocuments(claims, targetKey, params, { refundedOnly: true });
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data, resource: 'remboursements', target: targetKey });
        return;
      }

      if (resource === 'membres') {
        const result = await listCompanyMembersDirectory(claims);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, resource: 'membres', ...result.data });
        return;
      }

      if (resource === 'dashboard') {
        const dashType = getQueryParam(req.query, 'type') || '';
        const result = await getErpDashboard(claims, dashType);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      const result = isManufacturingResource(resource)
        ? await listManufacturingOrders(claims, params)
        : isAccountingResource(resource)
        ? await listAccountingEntries(claims, params)
        : resource === 'paies' || resource === 'fiches_paie'
        ? await listPayrollRecords(claims, params, resource)
        : resource === 'temps'
        ? await listTimeTrackingRecords(claims, params)
        : resource === 'messages'
        ? await listMessages(claims, params)
        : resource === 'notifications'
        ? await listNotifications(claims, params)
        : isDocumentResource(resource)
        ? await listErpDocuments(claims, resource, params)
        : await listErpRecords(claims, resource, params);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
      return;
    }

    if (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE') {
      if (!isTrustedCookieRequest(req.headers)) {
        res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
        return;
      }

      if (method === 'DELETE') {
        const bodyObj =
          req.body && typeof req.body === 'object' && !Array.isArray(req.body)
            ? (req.body as Record<string, unknown>)
            : {};
        const resource = String(getQueryParam(req.query, 'resource') ?? bodyObj.resource ?? '').trim().toLowerCase();
        const id = getQueryParam(req.query, 'id') ?? bodyObj.id;
        const pieceRef = getQueryParam(req.query, 'pieceRef') ?? bodyObj.pieceRef;
        const result = isManufacturingResource(resource)
          ? await deleteManufacturingOrder(claims, id)
          : isAccountingResource(resource)
          ? await deleteAccountingPiece(claims, id, pieceRef)
          : resource === 'messages'
          ? await deleteMessage(claims, id)
          : isDocumentResource(resource)
          ? await deleteErpDocument(claims, resource, id)
          : await deleteErpRecord(claims, resource, id);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      const parsed = parseJsonBody(req.body);
      if (!parsed.ok) {
        res.status(400).json({ ok: false, error: parsed.error });
        return;
      }
      const payload = parsed.data;
      const resource = String(getQueryParam(req.query, 'resource') ?? payload.resource ?? '').trim().toLowerCase();
      const id = getQueryParam(req.query, 'id') ?? payload.id;
      const action = String(payload.action || (method === 'PUT' || method === 'PATCH' ? 'update' : 'create')).toLowerCase();

      if (action === 'receive') {
        if (resource && resource !== 'bons_commande') {
          res.status(400).json({ ok: false, error: 'La réception de stock est réservée aux bons de commande.' });
          return;
        }
        const result = await receivePurchaseOrder(claims, id, payload);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      if (action === 'complete') {
        if (resource && !isManufacturingResource(resource)) {
          res.status(400).json({ ok: false, error: "L'action terminer est réservée aux ordres de fabrication." });
          return;
        }
        const result = await completeManufacturingOrder(claims, id, payload);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      if (action === 'refund') {
        const targetRaw = String(payload.target ?? getQueryParam(req.query, 'target') ?? resource).trim().toLowerCase();
        if (targetRaw !== 'factures' && targetRaw !== 'commandes') {
          res.status(400).json({ ok: false, error: 'Le remboursement s’applique à une facture ou une commande.' });
          return;
        }
        const result = await refundErpDocument(claims, targetRaw, id, payload);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      if (action === 'mark_read') {
        if (resource && resource !== 'notifications') {
          res.status(400).json({ ok: false, error: "L'action mark_read est réservée aux notifications." });
          return;
        }
        const isRead = payload.isRead === undefined ? true : Boolean(payload.isRead);
        const result = await markNotificationRead(claims, id, isRead);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      if (action === 'mark_all_read') {
        if (resource && resource !== 'notifications') {
          res.status(400).json({ ok: false, error: "L'action mark_all_read est réservée aux notifications." });
          return;
        }
        const result = await markAllNotificationsRead(claims);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      if (method === 'PUT' || method === 'PATCH' || action === 'update') {
        if (isAccountingResource(resource)) {
          res.status(400).json({
            ok: false,
            code: 'USE_BALANCED_PIECE',
            error: 'Pour préserver l’équilibre débit = crédit par devise, supprimez la pièce puis saisissez une nouvelle pièce équilibrée.',
          });
          return;
        }
        const result = isManufacturingResource(resource)
          ? await updateManufacturingOrder(claims, id, payload)
          : resource === 'messages'
          ? await updateMessage(claims, id, payload)
          : isDocumentResource(resource)
          ? await updateErpDocument(claims, resource, id, payload)
          : await updateErpRecord(claims, resource, id, payload);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      if (action === 'delete') {
        const pieceRef = getQueryParam(req.query, 'pieceRef') ?? payload.pieceRef;
        const result = isManufacturingResource(resource)
          ? await deleteManufacturingOrder(claims, id)
          : isAccountingResource(resource)
          ? await deleteAccountingPiece(claims, id, pieceRef)
          : resource === 'messages'
          ? await deleteMessage(claims, id)
          : isDocumentResource(resource)
          ? await deleteErpDocument(claims, resource, id)
          : await deleteErpRecord(claims, resource, id);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }

      const result = isManufacturingResource(resource)
        ? await createManufacturingOrder(claims, payload)
        : isAccountingResource(resource)
        ? await createAccountingPiece(claims, payload)
        : resource === 'messages'
        ? await createMessage(claims, payload)
        : isDocumentResource(resource)
        ? await createErpDocument(claims, resource, payload)
        : await createErpRecord(claims, resource, payload);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
      return;
    }

    res.status(405).json({ ok: false, error: 'Method not allowed' });
  } catch (error) {
    console.error('Vercel /api/erp error:', error);
    res.status(500).json({ ok: false, error: 'Erreur interne sur le service ERP.' });
  }
}
