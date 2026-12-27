import assert from 'node:assert/strict';
import test from 'node:test';
import type { SessionTokenPayload } from './auth.ts';
import {
  buildMovementImportTag,
  checkStockPermission,
  chunkArray,
  createStockArticle,
  createStockMovement,
  importStockArticles,
  importStockWorkbook,
  isStockDatabaseConfigured,
  listStockArticles,
  listStockInventory,
  listStockMovements,
  listStockWarehouses,
  mapStockDatabaseError,
  prepareWorkbookPayload,
  updateStockArticle,
  validateArticlePayload,
  validateMovementPayload,
} from './stockStore.ts';

function makeClaims(overrides: Partial<SessionTokenPayload> = {}): SessionTokenPayload {
  return {
    sub: 'user_1',
    email: 'chef@mupikou.test',
    name: 'Chef Test',
    role: 'member',
    rbacRoleId: 'role_warehouse',
    companyId: 'cmp_test',
    companyName: 'Mupikou Test',
    workspaceId: 'ws_test',
    exp: Date.now() + 3600_000,
    ...overrides,
  };
}

test('mapStockDatabaseError preserves exact "Stock insuffisant" message from database', () => {
  const direct = mapStockDatabaseError({ code: 'P0001', message: 'Stock insuffisant' });
  assert.equal(direct.ok, false);
  assert.equal(direct.status, 409);
  assert.equal(direct.code, 'INSUFFICIENT_STOCK');
  assert.equal(direct.error, 'Stock insuffisant');

  const detailed = mapStockDatabaseError({
    code: 'P0001',
    message: 'Stock insuffisant pour la référence ART-100 (disponible: 2, demandé: 5)',
  });
  assert.equal(detailed.status, 409);
  assert.equal(detailed.code, 'INSUFFICIENT_STOCK');
  assert.match(detailed.error, /Stock insuffisant/);

  const nestedCause = mapStockDatabaseError({
    cause: { code: 'P0001', detail: 'Stock insuffisant' },
  });
  assert.equal(nestedCause.status, 409);
  assert.equal(nestedCause.code, 'INSUFFICIENT_STOCK');
  assert.equal(nestedCause.error, 'Stock insuffisant');
});

test('mapStockDatabaseError maps standard PostgreSQL error codes', () => {
  const dup = mapStockDatabaseError({ code: '23505', message: 'duplicate key value' });
  assert.equal(dup.status, 409);
  assert.equal(dup.code, 'DUPLICATE_REFERENCE');

  const fk = mapStockDatabaseError({ code: '23503', message: 'violates foreign key' });
  assert.equal(fk.status, 404);
  assert.equal(fk.code, 'REFERENCE_NOT_FOUND');

  const check = mapStockDatabaseError({ code: '23514', message: 'quantite > 0 violated' });
  assert.equal(check.status, 400);
  assert.equal(check.code, 'CHECK_VIOLATION');

  const syntax = mapStockDatabaseError({ code: '22P02', message: 'invalid input syntax' });
  assert.equal(syntax.status, 400);
  assert.equal(syntax.code, 'INVALID_SYNTAX');

  const missingTable = mapStockDatabaseError({ code: '42P01', message: 'relation does not exist' });
  assert.equal(missingTable.status, 500);
  assert.equal(missingTable.code, 'SCHEMA_MISSING');

  const missingSchema = mapStockDatabaseError({ code: '3F000', message: 'schema does not exist' });
  assert.equal(missingSchema.status, 500);
  assert.equal(missingSchema.code, 'SCHEMA_MISSING');

  const missingCol = mapStockDatabaseError({ code: '42703', message: 'column "updated_at" does not exist' });
  assert.equal(missingCol.status, 500);
  assert.equal(missingCol.code, 'UNDEFINED_COLUMN');
  assert.match(missingCol.error, /42703/);

  const typeMismatch = mapStockDatabaseError({ code: '42883', message: 'operator does not exist' });
  assert.equal(typeMismatch.status, 500);
  assert.equal(typeMismatch.code, 'SQL_TYPE_MISMATCH');
  assert.match(typeMismatch.error, /42883/);

  const privilege = mapStockDatabaseError({ code: '42501', message: 'permission denied for view inventaire' });
  assert.equal(privilege.status, 500);
  assert.equal(privilege.code, 'INSUFFICIENT_PRIVILEGE');
  assert.match(privilege.error, /42501/);

  const authFail = mapStockDatabaseError({ code: '28P01', message: 'password authentication failed' });
  assert.equal(authFail.status, 500);
  assert.equal(authFail.code, 'DB_AUTH_FAILED');

  const dbNotFound = mapStockDatabaseError({ code: '3D000', message: 'database does not exist' });
  assert.equal(dbNotFound.status, 500);
  assert.equal(dbNotFound.code, 'DB_NOT_FOUND');

  const netErr = mapStockDatabaseError({ sourceError: { code: 'ENOTFOUND', message: 'fetch failed' } });
  assert.equal(netErr.status, 503);
  assert.equal(netErr.code, 'ENOTFOUND');

  const unknown = mapStockDatabaseError({ code: 'XX999', message: 'boom' });
  assert.equal(unknown.status, 500);
  assert.equal(unknown.code, 'XX999');
  assert.match(unknown.error, /XX999/);
});

test('validateArticlePayload validates required fields and non-negative numeric values', () => {
  const valid = validateArticlePayload(
    {
      reference: '  ART-001  ',
      designation: '  Pâte cacao premium ',
      seuil_alerte: '12.9',
      stock_initial: '40.5',
      unite: 'kg',
      emplacement: 'Entrepôt A',
    },
    { requireReference: true, requireDesignation: true }
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.reference, 'ART-001');
    assert.equal(valid.data.designation, 'Pâte cacao premium');
    assert.equal(valid.data.seuil_alerte, 12);
    assert.equal(valid.data.stock_initial, 40.5);
  }

  const missingRef = validateArticlePayload(
    { designation: 'Article sans réf' },
    { requireReference: true, requireDesignation: true }
  );
  assert.equal(missingRef.ok, false);

  const missingDes = validateArticlePayload(
    { reference: 'ART-002' },
    { requireReference: true, requireDesignation: true }
  );
  assert.equal(missingDes.ok, false);

  const negStock = validateArticlePayload(
    { reference: 'ART-003', designation: 'Test', stock_initial: -1 },
    { requireReference: true, requireDesignation: true }
  );
  assert.equal(negStock.ok, false);

  const negThreshold = validateArticlePayload(
    { reference: 'ART-004', designation: 'Test', seuil_alerte: -5 },
    { requireReference: true, requireDesignation: true }
  );
  assert.equal(negThreshold.ok, false);
});

test('validateMovementPayload enforces type, positive quantity and ISO date', () => {
  const okEntree = validateMovementPayload({
    reference: 'ART-010',
    type: 'entree',
    quantite: 25,
    date_mouvement: '2026-12-27',
    remarque: 'Réception fournisseur',
  });
  assert.equal(okEntree.ok, true);
  if (okEntree.ok) {
    assert.equal(okEntree.data.type, 'entree');
    assert.equal(okEntree.data.quantite, 25);
    assert.equal(okEntree.data.date_mouvement, '2026-12-27');
  }

  const badType = validateMovementPayload({
    reference: 'ART-010',
    type: 'transfert',
    quantite: 5,
  });
  assert.equal(badType.ok, false);

  const zeroQty = validateMovementPayload({
    reference: 'ART-010',
    type: 'sortie',
    quantite: 0,
  });
  assert.equal(zeroQty.ok, false);

  const negQty = validateMovementPayload({
    reference: 'ART-010',
    type: 'sortie',
    quantite: -3,
  });
  assert.equal(negQty.ok, false);

  const frDate = validateMovementPayload({
    reference: 'ART-010',
    type: 'sortie',
    quantite: 2,
    date_mouvement: '27/12/2026',
  });
  assert.equal(frDate.ok, true);
  if (frDate.ok) {
    assert.equal(frDate.data.date_mouvement, '2026-12-27');
  }

  const badDate = validateMovementPayload({
    reference: 'ART-010',
    type: 'sortie',
    quantite: 2,
    date_mouvement: '31/02/2026',
  });
  assert.equal(badDate.ok, false);
});

test('checkStockPermission enforces RBAC permissions for stock actions', async () => {
  const owner = makeClaims({ role: 'owner', rbacRoleId: 'role_sales' });
  assert.equal(await checkStockPermission(null, owner, 'create'), true);
  assert.equal(await checkStockPermission(null, owner, 'adjust_stock'), true);

  const admin = makeClaims({ role: 'member', rbacRoleId: 'role_admin' });
  assert.equal(await checkStockPermission(null, admin, 'update'), true);

  const warehouse = makeClaims({ role: 'member', rbacRoleId: 'role_warehouse' });
  assert.equal(await checkStockPermission(null, warehouse, 'read'), true);
  assert.equal(await checkStockPermission(null, warehouse, 'adjust_stock'), true);

  const sales = makeClaims({ role: 'member', rbacRoleId: 'role_sales' });
  assert.equal(await checkStockPermission(null, sales, 'read'), true);
  assert.equal(await checkStockPermission(null, sales, 'create'), false);
  assert.equal(await checkStockPermission(null, sales, 'update'), false);
  assert.equal(await checkStockPermission(null, sales, 'adjust_stock'), false);

  const hr = makeClaims({ role: 'member', rbacRoleId: 'role_hr' });
  assert.equal(await checkStockPermission(null, hr, 'read'), false);
  assert.equal(await checkStockPermission(null, hr, 'adjust_stock'), false);
});

test('stock store endpoints return 503 when DATABASE_URL is unset', async () => {
  const previousUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    assert.equal(isStockDatabaseConfigured(), false);
    const claims = makeClaims({ role: 'owner', rbacRoleId: 'role_admin' });

    const results = await Promise.all([
      listStockArticles(claims, {}),
      listStockInventory(claims, {}),
      listStockMovements(claims, {}),
      listStockWarehouses(claims),
      createStockArticle(claims, { reference: 'ART-1', designation: 'Test' }),
      updateStockArticle(claims, 'ART-1', { designation: 'Test Modifié' }),
      createStockMovement(claims, { reference: 'ART-1', type: 'entree', quantite: 1 }),
      importStockArticles(claims, { rows: [{ reference: 'ART-1', designation: 'Test' }] }),
      importStockWorkbook(claims, {
        articles: [{ reference: 'ART-1', designation: 'Test' }],
        entrees: [{ reference: 'ART-1', quantite: 10, date_mouvement: '2026-05-12' }],
        sorties: [{ reference: 'ART-1', quantite: 4, date_mouvement: '2026-05-13' }],
      }),
    ]);

    for (const res of results) {
      assert.equal(res.ok, false);
      assert.equal(res.status, 503);
      assert.equal(res.code, 'DATABASE_NOT_CONFIGURED');
    }
  } finally {
    if (previousUrl !== undefined) {
      process.env.DATABASE_URL = previousUrl;
    } else {
      delete process.env.DATABASE_URL;
    }
  }
});

test('prepareWorkbookPayload normalizes fields, deduplicates articles, and builds deterministic anti-duplication tags', () => {
  assert.equal(chunkArray([1, 2, 3, 4, 5], 2).length, 3);

  const payload = {
    articles: [
      {
        reference: '  ART  001 ',
        designation: 'Tissu',
        unite: 'pcs',
        departement: 'C outure',
        stock_initial: '462.8',
        emplacement: 'Zone A',
      },
      {
        reference: 'ART 001',
        designation: 'Tissu coton',
        unite: 'Pc',
        departement: 'Cuisne',
        stock_initial: '500',
        emplacement: '',
      },
    ],
    entrees: [
      { reference: 'ART 001', quantite: '10', date_mouvement: '12/05/2026', remarque: 'BL 1' },
      { reference: 'ART 001', quantite: 10, date_mouvement: '2026-05-12', remarque: 'BL 1' },
    ],
    sorties: [
      { reference: 'ART 001', quantite: '2,5', date_mouvement: '13/05/2026', remarque: 'Atelier' },
    ],
  };

  const first = prepareWorkbookPayload('cmp_a', payload);
  const second = prepareWorkbookPayload('cmp_a', payload);
  const otherTenant = prepareWorkbookPayload('cmp_b', payload);

  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(otherTenant.ok, true);
  if (!first.ok || !second.ok || !otherTenant.ok) return;

  // Duplicate article references merged, keeping non-empty emplacement
  assert.equal(first.articles.length, 1);
  assert.equal(first.articles[0].reference, 'ART 001');
  assert.equal(first.articles[0].unite, 'Pcs');
  assert.equal(first.articles[0].departement, 'Cuisine');
  assert.equal(first.articles[0].emplacement, 'Zone A');
  assert.equal(first.articles[0].stock_initial, 500);

  // Two identical rows in same workbook receive distinct deterministic tags
  assert.notEqual(first.entrees[0].taggedRemarque, first.entrees[1].taggedRemarque);
  // Re-importing the exact same workbook produces identical tags so DB skips duplicates
  assert.equal(first.entrees[0].taggedRemarque, second.entrees[0].taggedRemarque);
  assert.equal(first.entrees[1].taggedRemarque, second.entrees[1].taggedRemarque);
  assert.equal(first.sorties[0].taggedRemarque, second.sorties[0].taggedRemarque);
  // Tags are isolated per company_id
  assert.notEqual(first.entrees[0].taggedRemarque, otherTenant.entrees[0].taggedRemarque);

  // Direct tag helper matches deterministically
  assert.equal(
    buildMovementImportTag('cmp_a', 'entree|ART 001|2026-05-12|10|bl 1', 0),
    buildMovementImportTag('cmp_a', 'entree|ART 001|2026-05-12|10|bl 1', 0)
  );
  assert.notEqual(
    buildMovementImportTag('cmp_a', 'entree|ART 001|2026-05-12|10|bl 1', 0),
    buildMovementImportTag('cmp_a', 'entree|ART 001|2026-05-12|10|bl 1', 1)
  );
});

test('prepareWorkbookPayload rejects invalid movement quantities', () => {
  const invalid = prepareWorkbookPayload('cmp_a', {
    entrees: [{ reference: 'ART-1', quantite: 'abc', date_mouvement: '2026-05-12' }],
  });
  assert.equal(invalid.ok, false);
  if (!invalid.ok) {
    assert.equal(invalid.status, 400);
    assert.match(invalid.error, /invalide/i);
  }
});
