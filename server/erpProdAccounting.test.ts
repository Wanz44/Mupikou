import assert from 'node:assert/strict';
import test from 'node:test';
import type { SessionTokenPayload } from './auth.ts';
import {
  clearErpSchemaCache,
  setErpDbAdapterForTests,
  type ErpDbAdapter,
  type ErpQuerySpec,
} from './erpStore.ts';
import {
  completeManufacturingOrder,
  createAccountingPiece,
  createManufacturingOrder,
  deleteAccountingPiece,
  listAccountingEntries,
  listManufacturingOrders,
  updateManufacturingOrder,
  validateAccountingBalanceByCurrency,
} from './erpProdAccounting.ts';

interface FakeRow {
  [key: string]: unknown;
  id: string;
  company_id: string;
}

function createFakeProdAccDb() {
  const tablesData: Record<string, FakeRow[]> = {
    ordres_fabrication: [],
    lignes: [],
    ecritures: [],
    journal_audit: [],
  };
  const stockMovements: Array<Record<string, unknown>> = [];
  let seq = 1;

  const schemaRows: Array<Record<string, unknown>> = [
    // erp.ordres_fabrication
    { table_name: 'ordres_fabrication', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'ordres_fabrication', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'ordres_fabrication', column_name: 'numero', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'ordres_fabrication', column_name: 'produit', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'ordres_fabrication', column_name: 'statut', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: "'planifie'", is_identity: 'NO' },
    { table_name: 'ordres_fabrication', column_name: 'termine', data_type: 'boolean', udt_name: 'bool', is_nullable: 'YES', column_default: 'false', is_identity: 'NO' },
    { table_name: 'ordres_fabrication', column_name: 'created_at', data_type: 'timestamp with time zone', udt_name: 'timestamptz', is_nullable: 'NO', column_default: 'now()', is_identity: 'NO' },
    { table_name: 'ordres_fabrication', column_name: 'updated_at', data_type: 'timestamp with time zone', udt_name: 'timestamptz', is_nullable: 'NO', column_default: 'now()', is_identity: 'NO' },
    // erp.lignes
    { table_name: 'lignes', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'document_type', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'document_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'reference', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'designation', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'unite', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'quantite', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'NO', column_default: '1', is_identity: 'NO' },
    // erp.ecritures
    { table_name: 'ecritures', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'ecritures', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'ecritures', column_name: 'numero_piece', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'ecritures', column_name: 'date_ecriture', data_type: 'date', udt_name: 'date', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'ecritures', column_name: 'compte', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'ecritures', column_name: 'libelle', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'ecritures', column_name: 'devise', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'ecritures', column_name: 'debit', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'NO', column_default: '0', is_identity: 'NO' },
    { table_name: 'ecritures', column_name: 'credit', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'NO', column_default: '0', is_identity: 'NO' },
    { table_name: 'ecritures', column_name: 'created_at', data_type: 'timestamp with time zone', udt_name: 'timestamptz', is_nullable: 'NO', column_default: 'now()', is_identity: 'NO' },
    // erp.journal_audit
    { table_name: 'journal_audit', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'user_id', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'action', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'module', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'entite', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'entite_id', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'details', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'created_at', data_type: 'timestamp with time zone', udt_name: 'timestamptz', is_nullable: 'NO', column_default: 'now()', is_identity: 'NO' },
  ];

  const likeToRegex = (pattern: string) =>
    new RegExp(`^${pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*')}$`, 'i');

  const runSingle = (text: string, params: unknown[] = []): Array<Record<string, unknown>> => {
    assert.equal(/\b(CREATE|ALTER|DROP)\s+TABLE\b/i.test(text), false, `DDL forbidden: ${text}`);
    if (text.includes('information_schema.columns')) return schemaRows;

    // INSERT INTO stock.mouvements must be checked BEFORE FROM stock.mouvements (subquery)
    if (/^INSERT\s+INTO\s+"stock"\."mouvements"/i.test(text)) {
      const companyId = String(params[0]);
      const reference = String(params[1]);
      const quantite = Number(params[2]);
      const dateMouvement = String(params[3]);
      const remarque = String(params[4]);
      const creePar = String(params[5]);
      const pattern = String(params[6]);
      const rx = likeToRegex(pattern);
      const exists = stockMovements.some(
        (m) => m.company_id === companyId && m.reference === reference && m.type === 'sortie' && rx.test(String(m.remarque || ''))
      );
      if (exists) return [];
      const row = {
        id: `MOV-${seq++}`,
        company_id: companyId,
        reference,
        type: 'sortie',
        quantite,
        date_mouvement: dateMouvement,
        remarque,
        cree_par: creePar,
      };
      stockMovements.push(row);
      return [{ ...row }];
    }

    if (/FROM\s+"stock"\."mouvements"/i.test(text)) {
      const companyId = String(params[0]);
      const rx = likeToRegex(String(params[1]));
      return stockMovements.filter(
        (m) => m.company_id === companyId && m.type === 'sortie' && rx.test(String(m.remarque || ''))
      );
    }

    const tableMatch =
      text.match(/FROM\s+"erp"\."([a-z0-9_]+)"/i) ||
      text.match(/INTO\s+"erp"\."([a-z0-9_]+)"/i) ||
      text.match(/UPDATE\s+"erp"\."([a-z0-9_]+)"/i) ||
      text.match(/DELETE\s+FROM\s+"erp"\."([a-z0-9_]+)"/i);
    const tableName = tableMatch?.[1] || '';
    const store = tablesData[tableName];
    if (!store) {
      const err = new Error(`relation "erp.${tableName}" does not exist`) as Error & { code: string };
      err.code = '42P01';
      throw err;
    }

    if (/^SELECT COUNT\(\*\)/i.test(text)) {
      const companyId = String(params[0]);
      const idFilter = /"id"\s*=\s*\$2/.test(text) ? String(params[1]) : null;
      return [{ total: store.filter((r) => r.company_id === companyId && (!idFilter || r.id === idFilter)).length }];
    }

    if (/^SELECT /i.test(text)) {
      const companyId = String(params[0]);
      if (tableName === 'lignes') {
        const docType = String(params[1]);
        const docId = params.length >= 3 && /"document_id"\s*=\s*\$3/.test(text) ? String(params[2]) : null;
        return store
          .filter((r) => r.company_id === companyId && r.document_type === docType && (!docId || r.document_id === docId))
          .map((r) => ({ ...r }));
      }
      if (tableName === 'ecritures' && /"numero_piece"\s+AS\s+piece_ref/i.test(text)) {
        const found = store.find((r) => r.company_id === companyId && r.id === String(params[1]));
        return found ? [{ piece_ref: found.numero_piece }] : [];
      }
      const idFilter = /"id"\s*=\s*\$2/.test(text) ? String(params[1]) : null;
      return store
        .filter((r) => r.company_id === companyId && (!idFilter || r.id === idFilter))
        .map((r) => {
          const copy = { ...r };
          if (!/^SELECT \*/i.test(text)) delete (copy as { company_id?: unknown }).company_id;
          return copy;
        });
    }

    if (/^INSERT INTO /i.test(text)) {
      const colsMatch = text.match(/\(([^)]+)\)\s+VALUES/i);
      const colNames = colsMatch ? colsMatch[1].split(',').map((c) => c.trim().replace(/"/g, '')) : [];
      const row: FakeRow = { id: '', company_id: '', created_at: new Date().toISOString() };
      colNames.forEach((col, i) => {
        row[col] = params[i];
      });
      if (!row.statut && tableName === 'ordres_fabrication') row.statut = 'planifie';
      store.push(row);
      return [{ ...row }];
    }

    if (/^UPDATE /i.test(text)) {
      const companyId = text.includes('WHERE "company_id" = $1 AND "id" = $2') ? String(params[0]) : String(params[params.length - 2]);
      const id = text.includes('WHERE "company_id" = $1 AND "id" = $2') ? String(params[1]) : String(params[params.length - 1]);
      const target = store.find((r) => r.company_id === companyId && r.id === id);
      if (!target) return [];

      if (/NOT IN \('termine'/i.test(text)) {
        const s = String(target.statut || '').toLowerCase();
        if (['termine', 'terminé', 'completed', 'cloture', 'clôturé', 'fini', 'done'].includes(s)) return [];
      }
      if (/COALESCE\("termine", false\) = false/i.test(text) && target.termine === true) return [];

      const setMatch = text.match(/SET\s+(.+)\s+WHERE/i);
      const assignments = setMatch ? setMatch[1].split(',').map((s) => s.trim()) : [];
      for (const a of assignments) {
        const mParam = a.match(/^"([a-z0-9_]+)"\s*=\s*\$(\d+)$/i);
        if (mParam) {
          target[mParam[1]] = params[Number(mParam[2]) - 1];
          continue;
        }
        const mStr = a.match(/^"([a-z0-9_]+)"\s*=\s*'([^']*)'$/i);
        if (mStr) {
          target[mStr[1]] = mStr[2];
          continue;
        }
        const mBool = a.match(/^"([a-z0-9_]+)"\s*=\s*(true|false)$/i);
        if (mBool) target[mBool[1]] = mBool[2].toLowerCase() === 'true';
      }
      target.updated_at = new Date().toISOString();
      return [{ ...target }];
    }

    if (/^DELETE FROM /i.test(text)) {
      const companyId = String(params[0]);
      if (tableName === 'lignes') {
        const docType = String(params[1]);
        const docId = String(params[2]);
        tablesData.lignes = store.filter(
          (r) => !(r.company_id === companyId && r.document_type === docType && r.document_id === docId)
        );
        return [{ id: docId }];
      }
      if (tableName === 'ecritures' && /"numero_piece"\s*=\s*\$2/.test(text)) {
        const ref = String(params[1]);
        const removed = store.filter((r) => r.company_id === companyId && r.numero_piece === ref);
        tablesData.ecritures = store.filter((r) => !(r.company_id === companyId && r.numero_piece === ref));
        return removed.map((r) => ({ id: r.id }));
      }
      const id = String(params[1]);
      const idx = store.findIndex((r) => r.company_id === companyId && r.id === id);
      if (idx === -1) return [];
      const [removed] = store.splice(idx, 1);
      return [{ id: removed.id }];
    }

    throw new Error(`Unhandled SQL in fake prod/acc DB: ${text}`);
  };

  const adapter: ErpDbAdapter = {
    query: async (text, params = []) => runSingle(text, params),
    transaction: async (queries: ErpQuerySpec[]) => {
      const backupTables = JSON.parse(JSON.stringify(tablesData)) as typeof tablesData;
      const backupMoves = JSON.parse(JSON.stringify(stockMovements)) as typeof stockMovements;
      try {
        return queries.map((q) => runSingle(q.text, q.params));
      } catch (err) {
        for (const k of Object.keys(tablesData)) tablesData[k] = backupTables[k];
        stockMovements.length = 0;
        stockMovements.push(...backupMoves);
        throw err;
      }
    },
  };

  return { adapter, tablesData, stockMovements };
}

function makeClaims(overrides: Partial<SessionTokenPayload>): SessionTokenPayload {
  return {
    sub: 'usr_1',
    email: 'user@example.com',
    name: 'Test User',
    role: 'member',
    rbacRoleId: 'role_custom',
    companyId: 'comp_a',
    companyName: 'Entreprise A',
    workspaceId: 'ws_comp_a',
    permissions: [],
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...overrides,
  };
}

test('completeManufacturingOrder requires production:update + products:adjust_stock, isolates tenants, aggregates duplicate refs, and writes stock.mouvements sortie ONCE', async () => {
  const db = createFakeProdAccDb();
  setErpDbAdapterForTests(db.adapter);
  try {
    const ownerA = makeClaims({ sub: 'owner_a', companyId: 'comp_a', role: 'owner', rbacRoleId: 'role_admin' });
    const ownerB = makeClaims({ sub: 'owner_b', companyId: 'comp_b', role: 'owner', rbacRoleId: 'role_admin' });
    const onlyProd = makeClaims({ sub: 'u_p', companyId: 'comp_a', permissions: ['production:read', 'production:update'] });
    const onlyStock = makeClaims({ sub: 'u_s', companyId: 'comp_a', permissions: ['products:adjust_stock'] });
    const finisher = makeClaims({
      sub: 'u_ok',
      companyId: 'comp_a',
      permissions: ['production:read', 'production:update', 'products:adjust_stock'],
    });

    const created = await createManufacturingOrder(ownerA, {
      data: { numero: 'OF-2026-01', produit: 'Chaise chêne' },
      lines: [
        { reference: 'MAT-BOIS', designation: 'Chêne', unite: 'Kg', quantite: 10 },
        { reference: 'MAT-BOIS', designation: 'Chêne renfort', unite: 'Kg', quantite: 5 },
        { reference: 'MAT-VIS', designation: 'Vis', unite: 'Pcs', quantite: 24 },
      ],
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const ofId = String(created.data.item.id);
    assert.equal(db.tablesData.lignes.every((l) => l.document_type === 'fabrication'), true);
    assert.equal(created.data.item._computed.qtyByUnit.length, 2);

    // Direct status change to 'termine' via plain update MUST be rejected
    const directDone = await updateManufacturingOrder(ownerA, ofId, { data: { statut: 'termine' } });
    assert.equal(directDone.ok, false);
    assert.equal(directDone.status, 400);

    // RBAC refusals
    assert.equal((await completeManufacturingOrder(onlyProd, ofId)).status, 403);
    assert.equal((await completeManufacturingOrder(onlyStock, ofId)).status, 403);

    // Cross-company refusal
    assert.equal((await completeManufacturingOrder(ownerB, ofId)).status, 404);
    assert.equal(db.stockMovements.length, 0);

    // Authorized completion creates 2 aggregated 'sortie' movements (MAT-BOIS = 15, MAT-VIS = 24)
    const first = await completeManufacturingOrder(finisher, ofId, { date_mouvement: '2026-12-29', remarque: 'Lot fini' });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.data.movementsCreated, 2);
    assert.equal(db.stockMovements.length, 2);
    assert.equal(db.stockMovements.every((m) => m.type === 'sortie'), true);
    assert.equal(db.stockMovements.find((m) => m.reference === 'MAT-BOIS')?.quantite, 15);
    assert.equal(db.stockMovements.find((m) => m.reference === 'MAT-VIS')?.quantite, 24);
    assert.equal(db.tablesData.ordres_fabrication[0].statut, 'termine');

    // Second completion attempt MUST return 409 ALREADY_COMPLETED with zero extra stock movement
    const second = await completeManufacturingOrder(finisher, ofId);
    assert.equal(second.ok, false);
    assert.equal(second.status, 409);
    assert.equal(second.code, 'ALREADY_COMPLETED');
    assert.equal(db.stockMovements.length, 2);

    // Modifying components after completion is refused (409)
    const lockedLines = await updateManufacturingOrder(ownerA, ofId, { lines: [] });
    assert.equal(lockedLines.ok, false);
    assert.equal(lockedLines.status, 409);

    // Company B sees zero manufacturing orders from Company A
    const listB = await listManufacturingOrders(ownerB);
    assert.equal(listB.ok, true);
    if (listB.ok) assert.equal(listB.data.items.length, 0);
  } finally {
    setErpDbAdapterForTests(null);
    clearErpSchemaCache();
  }
});

test('validateAccountingBalanceByCurrency strictly enforces debit = credit per currency without mixing USD and CDF', () => {
  // Unbalanced single currency -> refused
  const unbal = validateAccountingBalanceByCurrency([
    { devise: 'USD', debit: 100, credit: 0 },
    { devise: 'USD', debit: 0, credit: 90 },
  ]);
  assert.equal(unbal.ok, false);
  if (!unbal.ok) assert.equal(unbal.code, 'UNBALANCED_ENTRY');

  // Globally equal numerically (100 === 100) BUT across different currencies -> REFUSED!
  const crossCur = validateAccountingBalanceByCurrency([
    { devise: 'USD', debit: 100, credit: 0 },
    { devise: 'CDF', debit: 0, credit: 100 },
  ]);
  assert.equal(crossCur.ok, false);
  if (!crossCur.ok) assert.equal(crossCur.code, 'UNBALANCED_ENTRY');

  // Balanced in BOTH USD and CDF independently -> ACCEPTED!
  const balanced = validateAccountingBalanceByCurrency([
    { devise: 'usd', debit: 100.1, credit: 0 },
    { devise: 'USD', debit: 0.2, credit: 0 },
    { devise: 'USD', debit: 0, credit: 100.3 },
    { devise: 'cdf', debit: 280000, credit: 0 },
    { devise: 'CDF', debit: 0, credit: 280000 },
  ]);
  assert.equal(balanced.ok, true);
  if (balanced.ok) {
    assert.equal(balanced.balanceByCurrency.length, 2);
    assert.equal(balanced.balanceByCurrency[0].currency, 'CDF');
    assert.equal(balanced.balanceByCurrency[0].balanced, true);
    assert.equal(balanced.balanceByCurrency[1].currency, 'USD');
    assert.equal(balanced.balanceByCurrency[1].totalDebit, 100.3);
    assert.equal(balanced.balanceByCurrency[1].totalCredit, 100.3);
  }
});

test('createAccountingPiece rejects unbalanced entries atomically, enforces RBAC and isolates two companies', async () => {
  const db = createFakeProdAccDb();
  setErpDbAdapterForTests(db.adapter);
  try {
    const ownerA = makeClaims({ sub: 'owner_a', companyId: 'comp_a', role: 'owner', rbacRoleId: 'role_admin' });
    const ownerB = makeClaims({ sub: 'owner_b', companyId: 'comp_b', role: 'owner', rbacRoleId: 'role_admin' });
    const readOnly = makeClaims({ sub: 'u_ro', companyId: 'comp_a', permissions: ['accounting:read'] });

    // Unbalanced piece writes NOTHING to erp.ecritures or erp.journal_audit
    const bad = await createAccountingPiece(ownerA, {
      pieceRef: 'PC-BAD',
      lines: [
        { compte: '411000', devise: 'USD', debit: 500, credit: 0 },
        { compte: '701000', devise: 'USD', debit: 0, credit: 499 },
      ],
    });
    assert.equal(bad.ok, false);
    assert.equal(bad.status, 400);
    assert.equal(bad.code, 'UNBALANCED_ENTRY');
    assert.equal(db.tablesData.ecritures.length, 0);
    assert.equal(db.tablesData.journal_audit.length, 0);

    // RBAC refusal
    const denied = await createAccountingPiece(readOnly, {
      pieceRef: 'PC-DENY',
      lines: [
        { compte: '411000', devise: 'USD', debit: 100, credit: 0 },
        { compte: '701000', devise: 'USD', debit: 0, credit: 100 },
      ],
    });
    assert.equal(denied.ok, false);
    assert.equal(denied.status, 403);

    // Valid balanced multi-currency piece committed atomically with audit log
    const good = await createAccountingPiece(ownerA, {
      pieceRef: 'PC-2026-01',
      date_ecriture: '2026-12-29',
      lines: [
        { compte: '512000', libelle: 'Encaissement USD', devise: 'USD', debit: 1000, credit: 0 },
        { compte: '411000', libelle: 'Client USD', devise: 'USD', debit: 0, credit: 1000 },
        { compte: '571000', libelle: 'Caisse CDF', devise: 'CDF', debit: 50000, credit: 0 },
        { compte: '411000', libelle: 'Client CDF', devise: 'CDF', debit: 0, credit: 50000 },
      ],
    });
    assert.equal(good.ok, true);
    assert.equal(db.tablesData.ecritures.length, 4);
    assert.equal(db.tablesData.journal_audit.length, 1);

    // Isolation: Company B sees zero entries from Company A and cannot delete PC-2026-01
    const listB = await listAccountingEntries(ownerB);
    assert.equal(listB.ok, true);
    if (listB.ok) assert.equal(listB.data.items.length, 0);
    const crossDel = await deleteAccountingPiece(ownerB, '', 'PC-2026-01');
    assert.equal(crossDel.ok, false);
    assert.equal(crossDel.status, 404);
    assert.equal(db.tablesData.ecritures.length, 4);

    // Company A deletes entire piece atomically (all 4 lines removed together)
    const delA = await deleteAccountingPiece(ownerA, '', 'PC-2026-01');
    assert.equal(delA.ok, true);
    if (delA.ok) assert.equal(delA.data.deletedCount, 4);
    assert.equal(db.tablesData.ecritures.length, 0);
  } finally {
    setErpDbAdapterForTests(null);
    clearErpSchemaCache();
  }
});
