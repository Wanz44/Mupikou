import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  getAuthSessionInfo,
  getPasswordChangeRequiredBlock,
  isHttpsRequest,
  isTrustedCookieRequest,
  listMemoryUsersByCompany,
  loginCompanyAccount,
  resolveActiveSession,
  updateAccountPassword,
} from './server/auth.ts';
import {
  createCompanyWithOwner,
  listCompanies,
  setCompanyActiveStatus,
} from './server/companiesStore.ts';
import {
  getHealthStatus,
  pullWorkspaceSnapshot,
  pushWorkspaceSnapshot,
  validateSyncInput,
} from './server/neonStore.ts';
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
} from './server/stockStore.ts';
import {
  createCompanyMember,
  listCompanyMembersDirectory,
  listCompanyUsers,
  updateCompanyMember,
} from './server/usersStore.ts';
import {
  createCompanyRole,
  deleteCompanyRole,
  isRolesDatabaseConfigured,
  listCompanyRoles,
  updateCompanyRole,
} from './server/rolesStore.ts';
import {
  createErpRecord,
  deleteErpRecord,
  getErpSchemaOverview,
  listErpRecords,
  updateErpRecord,
} from './server/erpStore.ts';
import {
  createErpDocument,
  deleteErpDocument,
  isDocumentResource,
  listErpDocuments,
  receivePurchaseOrder,
  refundErpDocument,
  updateErpDocument,
} from './server/erpDocuments.ts';
import {
  completeManufacturingOrder,
  createAccountingPiece,
  createManufacturingOrder,
  deleteAccountingPiece,
  deleteManufacturingOrder,
  listAccountingEntries,
  listManufacturingOrders,
  updateManufacturingOrder,
} from './server/erpProdAccounting.ts';
import {
  listPayrollRecords,
  listTimeTrackingRecords,
} from './server/erpHrProjects.ts';
import {
  createMessage,
  deleteMessage,
  listMessages,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  updateMessage,
} from './server/erpCollab.ts';
import { getErpDashboard } from './server/erpDashboards.ts';

function isManufacturingResource(resource: string): boolean {
  return resource === 'ordres_fabrication';
}

function isAccountingResource(resource: string): boolean {
  return resource === 'ecritures_comptables' || resource === 'ecritures';
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', async (req, res) => {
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
    try {
      const status = await getHealthStatus();
      res.status(200).json(status);
    } catch {
      res.status(500).json({ ok: false, error: 'Health check failed' });
    }
  });

  app.get('/api/auth', async (req, res) => {
    const isHttps = isHttpsRequest(req);
    const session = await resolveActiveSession(req.headers);
    if (!session) {
      res.setHeader('Set-Cookie', buildClearSessionCookieHeader(isHttps));
      res.status(401).json({ ok: false, authenticated: false, error: 'Authentication required.' });
      return;
    }
    try {
      const info = await getAuthSessionInfo(req.headers, session);
      if (info.token) {
        res.setHeader('Set-Cookie', buildSessionCookieHeader(info.token, isHttps));
      }
      res.status(200).json(info);
    } catch (error) {
      console.error('GET /api/auth failed:', error);
      res.status(500).json({ ok: false, error: 'Failed to check session' });
    }
  });

  app.post('/api/auth', async (req, res) => {
    try {
      if (!isTrustedCookieRequest(req.headers)) {
        res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
        return;
      }
      const payload = req.body as Record<string, unknown> | undefined;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        res.status(400).json({ ok: false, error: 'Request body must be a JSON object.' });
        return;
      }

      const isHttps = isHttpsRequest(req);
      const action = String(payload.action || 'login');
      if (action === 'logout') {
        res.setHeader('Set-Cookie', buildClearSessionCookieHeader(isHttps));
        res.status(200).json({ ok: true });
        return;
      }
      if (action === 'register') {
        res.status(403).json({
          ok: false,
          code: 'PUBLIC_SIGNUP_DISABLED',
          error: 'L’inscription publique est désactivée. Contactez l’administrateur de la plateforme.',
        });
        return;
      }

      if (action === 'login') {
        const result = await loginCompanyAccount({
          email: payload.email,
          password: payload.password,
        });
        if (result.ok) {
          res.setHeader('Set-Cookie', buildSessionCookieHeader(result.token, isHttps));
        }
        res.status(result.status).json(result);
        return;
      }

      const session = await resolveActiveSession(req.headers);
      if (!session) {
        res.setHeader('Set-Cookie', buildClearSessionCookieHeader(isHttps));
        res.status(401).json({ ok: false, error: 'Authentication required.' });
        return;
      }

      if (action === 'change_password') {
        const result = await updateAccountPassword(session.claims, {
          currentPassword: payload.currentPassword,
          newPassword: payload.newPassword ?? payload.password,
          confirmPassword: payload.confirmPassword,
        });
        if (result.ok) {
          res.setHeader('Set-Cookie', buildSessionCookieHeader(result.token, isHttps));
        }
        res.status(result.status).json(result);
        return;
      }

      res.status(400).json({ ok: false, error: 'Unsupported auth action.' });
    } catch (error) {
      console.error('POST /api/auth failed:', error);
      res.status(500).json({ ok: false, error: 'Authentication request failed.' });
    }
  });

  app.get('/api/companies', async (req, res) => {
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
    try {
      const result = await listCompanies(session.claims);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('GET /api/companies failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service entreprises.' });
    }
  });

  app.post('/api/companies', async (req, res) => {
    if (!isTrustedCookieRequest(req.headers)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }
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
    const payload = req.body as Record<string, unknown> | undefined;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ ok: false, error: 'Le corps de requête doit être un objet JSON.' });
      return;
    }
    try {
      const action = String(payload.action || 'create').toLowerCase();
      if (action === 'suspend' || action === 'reactivate' || action === 'toggle_active' || action === 'update') {
        const targetId = typeof req.query.id === 'string' ? req.query.id : payload.id ?? payload.companyId;
        const nextActif = action === 'suspend' ? false : action === 'reactivate' ? true : payload.actif;
        const result = await setCompanyActiveStatus(session.claims, targetId, nextActif);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }
      const result = await createCompanyWithOwner(session.claims, payload);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('POST /api/companies failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service entreprises.' });
    }
  });

  const handleUpdateCompany: express.RequestHandler = async (req, res) => {
    if (!isTrustedCookieRequest(req.headers)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }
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
    const payload = req.body as Record<string, unknown> | undefined;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ ok: false, error: 'Le corps de requête doit être un objet JSON.' });
      return;
    }
    const targetId = typeof req.query.id === 'string' ? req.query.id : payload.id ?? payload.companyId;
    const action = String(payload.action || 'update').toLowerCase();
    const nextActif = action === 'suspend' ? false : action === 'reactivate' ? true : payload.actif;
    try {
      const result = await setCompanyActiveStatus(session.claims, targetId, nextActif);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('PUT/PATCH /api/companies failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service entreprises.' });
    }
  };

  app.put('/api/companies', handleUpdateCompany);
  app.patch('/api/companies', handleUpdateCompany);

  app.get('/api/users', async (req, res) => {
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
    try {
      const result = await listCompanyUsers(session.claims);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('GET /api/users failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service utilisateurs.' });
    }
  });

  app.post('/api/users', async (req, res) => {
    if (!isTrustedCookieRequest(req.headers)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }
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
    const payload = req.body as Record<string, unknown> | undefined;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ ok: false, error: 'Le corps de requête doit être un objet JSON.' });
      return;
    }
    try {
      const action = String(payload.action || 'create').toLowerCase();
      if (action === 'update' || action === 'reset_password' || action === 'toggle_active' || action === 'update_role') {
        const targetId = typeof req.query.id === 'string' ? req.query.id : payload.id ?? payload.userId;
        const result = await updateCompanyMember(session.claims, targetId, payload);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }
      const result = await createCompanyMember(session.claims, payload);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('POST /api/users failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service utilisateurs.' });
    }
  });

  const handleUpdateUser: express.RequestHandler = async (req, res) => {
    if (!isTrustedCookieRequest(req.headers)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }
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
    const payload = req.body as Record<string, unknown> | undefined;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ ok: false, error: 'Le corps de requête doit être un objet JSON.' });
      return;
    }
    const targetId = typeof req.query.id === 'string' ? req.query.id : payload.id ?? payload.userId;
    try {
      const result = await updateCompanyMember(session.claims, targetId, payload);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('PUT/PATCH /api/users failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service utilisateurs.' });
    }
  };

  app.put('/api/users', handleUpdateUser);
  app.patch('/api/users', handleUpdateUser);

  const countAssignedUsersForRole = async (companyId: string, roleId: string): Promise<number> => {
    if (isRolesDatabaseConfigured()) return 0; // DB check runs inside deleteCompanyRole
    return listMemoryUsersByCompany(companyId).filter((u) => u.rbacRoleId === roleId).length;
  };

  app.get('/api/roles', async (req, res) => {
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
    try {
      const result = await listCompanyRoles(session.claims);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('GET /api/roles failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service rôles.' });
    }
  });

  app.post('/api/roles', async (req, res) => {
    if (!isTrustedCookieRequest(req.headers)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }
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
    const payload = req.body as Record<string, unknown> | undefined;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ ok: false, error: 'Le corps de requête doit être un objet JSON.' });
      return;
    }
    try {
      const action = String(payload.action || 'create').toLowerCase();
      if (action === 'update') {
        const roleId = typeof req.query.id === 'string' ? req.query.id : payload.id ?? payload.roleId;
        const result = await updateCompanyRole(session.claims, roleId, payload);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }
      if (action === 'delete') {
        const roleId = typeof req.query.id === 'string' ? req.query.id : payload.id ?? payload.roleId;
        const result = await deleteCompanyRole(session.claims, roleId, countAssignedUsersForRole);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }
      const result = await createCompanyRole(session.claims, payload);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('POST /api/roles failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service rôles.' });
    }
  });

  const handleUpdateRole: express.RequestHandler = async (req, res) => {
    if (!isTrustedCookieRequest(req.headers)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }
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
    const payload = req.body as Record<string, unknown> | undefined;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ ok: false, error: 'Le corps de requête doit être un objet JSON.' });
      return;
    }
    const roleId = typeof req.query.id === 'string' ? req.query.id : payload.id ?? payload.roleId;
    try {
      const result = await updateCompanyRole(session.claims, roleId, payload);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('PUT/PATCH /api/roles failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service rôles.' });
    }
  };

  app.put('/api/roles', handleUpdateRole);
  app.patch('/api/roles', handleUpdateRole);

  app.delete('/api/roles', async (req, res) => {
    if (!isTrustedCookieRequest(req.headers)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }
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
    const bodyObj =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const roleId = typeof req.query.id === 'string' ? req.query.id : bodyObj.id ?? bodyObj.roleId;
    try {
      const result = await deleteCompanyRole(session.claims, roleId, countAssignedUsersForRole);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('DELETE /api/roles failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service rôles.' });
    }
  });

  app.get('/api/sync', async (req, res) => {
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

    try {
      const workspaceId = typeof req.query.workspaceId === 'string' ? req.query.workspaceId : undefined;
      const result = await pullWorkspaceSnapshot(session.claims, workspaceId);
      res.status(result.status).json(result);
    } catch (error) {
      console.error('GET /api/sync failed:', error);
      res.status(500).json({ ok: false, error: 'Failed to load workspace snapshot' });
    }
  });

  app.post('/api/sync', async (req, res) => {
    if (!isTrustedCookieRequest(req.headers)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }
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

    const validated = validateSyncInput(req.body);
    if (!validated.ok) {
      res.status(400).json({ ok: false, error: validated.error });
      return;
    }

    try {
      const result = await pushWorkspaceSnapshot(session.claims, validated.data);
      res.status(result.status).json(result);
    } catch (error) {
      console.error('POST /api/sync failed:', error);
      res.status(500).json({ ok: false, error: 'Failed to sync workspace snapshot' });
    }
  });

  app.get('/api/stock', async (req, res) => {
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

    const resource = typeof req.query.resource === 'string' ? req.query.resource.toLowerCase() : 'articles';
    const params = {
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
      categorie: typeof req.query.categorie === 'string' ? req.query.categorie : undefined,
      emplacement: typeof req.query.emplacement === 'string' ? req.query.emplacement : undefined,
      departement: typeof req.query.departement === 'string' ? req.query.departement : undefined,
      statut: typeof req.query.statut === 'string' ? req.query.statut : undefined,
      type: typeof req.query.type === 'string' ? req.query.type : undefined,
      reference: typeof req.query.reference === 'string' ? req.query.reference : undefined,
      page: typeof req.query.page === 'string' ? req.query.page : undefined,
      pageSize: typeof req.query.pageSize === 'string' ? req.query.pageSize : undefined,
    };

    try {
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
    } catch (error) {
      console.error('GET /api/stock failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service stock.' });
    }
  });

  app.post('/api/stock', async (req, res) => {
    if (!isTrustedCookieRequest(req.headers)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }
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

    const payload = req.body as Record<string, unknown> | undefined;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ ok: false, error: 'Le corps de requête doit être un objet JSON.' });
      return;
    }

    const action = String(payload.action || 'article').toLowerCase();
    try {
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
    } catch (error) {
      console.error('POST /api/stock failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service stock.' });
    }
  });

  const handleUpdateStockArticle: express.RequestHandler = async (req, res) => {
    if (!isTrustedCookieRequest(req.headers)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }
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

    const payload = req.body as Record<string, unknown> | undefined;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ ok: false, error: 'Le corps de requête doit être un objet JSON.' });
      return;
    }

    const refParam = typeof req.query.reference === 'string' ? req.query.reference : payload.reference;
    try {
      const result = await updateStockArticle(claims, refParam, payload);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('PUT/PATCH /api/stock failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service stock.' });
    }
  };

  app.put('/api/stock', handleUpdateStockArticle);
  app.patch('/api/stock', handleUpdateStockArticle);

  // Grouped ERP endpoint backed by Neon schema "erp" (matches Vercel /api/erp.ts)
  app.get('/api/erp', async (req, res) => {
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
    const resource = typeof req.query.resource === 'string' ? req.query.resource.trim().toLowerCase() : '';
    try {
      if (!resource || resource === 'schema') {
        const result = await getErpSchemaOverview(session.claims);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }
      const params = {
        q: typeof req.query.q === 'string' ? req.query.q : undefined,
        id: typeof req.query.id === 'string' ? req.query.id : undefined,
        page: typeof req.query.page === 'string' ? req.query.page : undefined,
        pageSize: typeof req.query.pageSize === 'string' ? req.query.pageSize : undefined,
      };
      if (resource === 'remboursements') {
        const targetRaw = typeof req.query.target === 'string' ? req.query.target.trim().toLowerCase() : 'factures';
        const targetKey = targetRaw === 'commandes' ? 'commandes' : 'factures';
        const result = await listErpDocuments(session.claims, targetKey, params, { refundedOnly: true });
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data, resource: 'remboursements', target: targetKey });
        return;
      }
      if (resource === 'membres') {
        const result = await listCompanyMembersDirectory(session.claims);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, resource: 'membres', ...result.data });
        return;
      }
      if (resource === 'dashboard') {
        const dashType = typeof req.query.type === 'string' ? req.query.type : '';
        const result = await getErpDashboard(session.claims, dashType);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }
      const result = isManufacturingResource(resource)
        ? await listManufacturingOrders(session.claims, params)
        : isAccountingResource(resource)
        ? await listAccountingEntries(session.claims, params)
        : resource === 'paies' || resource === 'fiches_paie'
        ? await listPayrollRecords(session.claims, params, resource)
        : resource === 'temps'
        ? await listTimeTrackingRecords(session.claims, params)
        : resource === 'messages'
        ? await listMessages(session.claims, params)
        : resource === 'notifications'
        ? await listNotifications(session.claims, params)
        : isDocumentResource(resource)
        ? await listErpDocuments(session.claims, resource, params)
        : await listErpRecords(session.claims, resource, params);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('GET /api/erp failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service ERP.' });
    }
  });

  app.post('/api/erp', async (req, res) => {
    if (!isTrustedCookieRequest(req.headers)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }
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
    const payload = req.body as Record<string, unknown> | undefined;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ ok: false, error: 'Le corps de requête doit être un objet JSON.' });
      return;
    }
    const resource = String(typeof req.query.resource === 'string' ? req.query.resource : payload.resource ?? '').trim().toLowerCase();
    const id = typeof req.query.id === 'string' ? req.query.id : payload.id;
    const action = String(payload.action || 'create').toLowerCase();
    try {
      if (action === 'receive') {
        if (resource && resource !== 'bons_commande') {
          res.status(400).json({ ok: false, error: 'La réception de stock est réservée aux bons de commande.' });
          return;
        }
        const result = await receivePurchaseOrder(session.claims, id, payload);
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
        const result = await completeManufacturingOrder(session.claims, id, payload);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }
      if (action === 'refund') {
        const targetRaw = String(payload.target ?? (typeof req.query.target === 'string' ? req.query.target : resource)).trim().toLowerCase();
        if (targetRaw !== 'factures' && targetRaw !== 'commandes') {
          res.status(400).json({ ok: false, error: 'Le remboursement s’applique à une facture ou une commande.' });
          return;
        }
        const result = await refundErpDocument(session.claims, targetRaw, id, payload);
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
        const result = await markNotificationRead(session.claims, id, isRead);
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
        const result = await markAllNotificationsRead(session.claims);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }
      if (action === 'update') {
        if (isAccountingResource(resource)) {
          res.status(400).json({
            ok: false,
            code: 'USE_BALANCED_PIECE',
            error: 'Pour préserver l’équilibre débit = crédit par devise, supprimez la pièce puis saisissez une nouvelle pièce équilibrée.',
          });
          return;
        }
        const result = isManufacturingResource(resource)
          ? await updateManufacturingOrder(session.claims, id, payload)
          : resource === 'messages'
          ? await updateMessage(session.claims, id, payload)
          : isDocumentResource(resource)
          ? await updateErpDocument(session.claims, resource, id, payload)
          : await updateErpRecord(session.claims, resource, id, payload);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }
      if (action === 'delete') {
        const pieceRef = typeof req.query.pieceRef === 'string' ? req.query.pieceRef : payload.pieceRef;
        const result = isManufacturingResource(resource)
          ? await deleteManufacturingOrder(session.claims, id)
          : isAccountingResource(resource)
          ? await deleteAccountingPiece(session.claims, id, pieceRef)
          : resource === 'messages'
          ? await deleteMessage(session.claims, id)
          : isDocumentResource(resource)
          ? await deleteErpDocument(session.claims, resource, id)
          : await deleteErpRecord(session.claims, resource, id);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }
      const result = isManufacturingResource(resource)
        ? await createManufacturingOrder(session.claims, payload)
        : isAccountingResource(resource)
        ? await createAccountingPiece(session.claims, payload)
        : resource === 'messages'
        ? await createMessage(session.claims, payload)
        : isDocumentResource(resource)
        ? await createErpDocument(session.claims, resource, payload)
        : await createErpRecord(session.claims, resource, payload);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('POST /api/erp failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service ERP.' });
    }
  });

  const handleUpdateErpRecord: express.RequestHandler = async (req, res) => {
    if (!isTrustedCookieRequest(req.headers)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }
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
    const payload = req.body as Record<string, unknown> | undefined;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      res.status(400).json({ ok: false, error: 'Le corps de requête doit être un objet JSON.' });
      return;
    }
    const resource = String(typeof req.query.resource === 'string' ? req.query.resource : payload.resource ?? '').trim().toLowerCase();
    const id = typeof req.query.id === 'string' ? req.query.id : payload.id;
    const action = String(payload.action || 'update').toLowerCase();
    try {
      if (action === 'receive') {
        if (resource && resource !== 'bons_commande') {
          res.status(400).json({ ok: false, error: 'La réception de stock est réservée aux bons de commande.' });
          return;
        }
        const result = await receivePurchaseOrder(session.claims, id, payload);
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
        const result = await completeManufacturingOrder(session.claims, id, payload);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }
      if (action === 'refund') {
        const targetRaw = String(payload.target ?? (typeof req.query.target === 'string' ? req.query.target : resource)).trim().toLowerCase();
        if (targetRaw !== 'factures' && targetRaw !== 'commandes') {
          res.status(400).json({ ok: false, error: 'Le remboursement s’applique à une facture ou une commande.' });
          return;
        }
        const result = await refundErpDocument(session.claims, targetRaw, id, payload);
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
        const result = await markNotificationRead(session.claims, id, isRead);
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
        const result = await markAllNotificationsRead(session.claims);
        if (!result.ok) {
          res.status(result.status).json({ ok: false, error: result.error, code: result.code });
          return;
        }
        res.status(result.status).json({ ok: true, ...result.data });
        return;
      }
      if (isAccountingResource(resource)) {
        res.status(400).json({
          ok: false,
          code: 'USE_BALANCED_PIECE',
          error: 'Pour préserver l’équilibre débit = crédit par devise, supprimez la pièce puis saisissez une nouvelle pièce équilibrée.',
        });
        return;
      }
      const result = isManufacturingResource(resource)
        ? await updateManufacturingOrder(session.claims, id, payload)
        : resource === 'messages'
        ? await updateMessage(session.claims, id, payload)
        : isDocumentResource(resource)
        ? await updateErpDocument(session.claims, resource, id, payload)
        : await updateErpRecord(session.claims, resource, id, payload);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('PUT/PATCH /api/erp failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service ERP.' });
    }
  };

  app.put('/api/erp', handleUpdateErpRecord);
  app.patch('/api/erp', handleUpdateErpRecord);

  app.delete('/api/erp', async (req, res) => {
    if (!isTrustedCookieRequest(req.headers)) {
      res.status(403).json({ ok: false, error: 'Cross-origin request rejected.' });
      return;
    }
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
    const bodyObj =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : {};
    const resource = String(typeof req.query.resource === 'string' ? req.query.resource : bodyObj.resource ?? '').trim().toLowerCase();
    const id = typeof req.query.id === 'string' ? req.query.id : bodyObj.id;
    const pieceRef = typeof req.query.pieceRef === 'string' ? req.query.pieceRef : bodyObj.pieceRef;
    try {
      const result = isManufacturingResource(resource)
        ? await deleteManufacturingOrder(session.claims, id)
        : isAccountingResource(resource)
        ? await deleteAccountingPiece(session.claims, id, pieceRef)
        : resource === 'messages'
        ? await deleteMessage(session.claims, id)
        : isDocumentResource(resource)
        ? await deleteErpDocument(session.claims, resource, id)
        : await deleteErpRecord(session.claims, resource, id);
      if (!result.ok) {
        res.status(result.status).json({ ok: false, error: result.error, code: result.code });
        return;
      }
      res.status(result.status).json({ ok: true, ...result.data });
    } catch (error) {
      console.error('DELETE /api/erp failed:', error);
      res.status(500).json({ ok: false, error: 'Erreur interne sur le service ERP.' });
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
