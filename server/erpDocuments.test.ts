import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { SessionTokenPayload } from './auth.ts';
import {
  clearErpSchemaCache,
  setErpDbAdapterForTests,
  type ErpDbAdapter,
  type ErpQuerySpec,
} from './erpStore.ts';
import {
  computeDocumentTotals,
  computeLineTotals,
  createErpDocument,
  groupDocumentTotalsByCurrency,
  listErpDocuments,
  receivePurchaseOrder,
  refundErpDocument,
  updateErpDocument,
} from './erpDocuments.ts';
import { AURORA_NAV_SECTIONS, flattenNavItems } from '../src/data/navigation.ts';
import { getRequiredModuleForPath } from '../src/utils/rbac.ts';

interface FakeRow {
  [key: string]: unknown;
  id: string;
  company_id: string;
}

function createFakeDocsDb() {
  const executedSql: string[] = [];
  const transactionsRun: ErpQuerySpec[][] = [];
  const tablesData: Record<string, FakeRow[]> = {
    bons_commande: [],
    commandes: [],
    factures: [],
    lignes: [],
    opportunites: [],
    journal_audit: [],
  };
  const stockMovements: Array<Record<string, unknown>> = [];
  let seq = 1;

  const schemaRows: Array<Record<string, unknown>> = [
    // erp.bons_commande
    { table_name: 'bons_commande', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'bons_commande', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'bons_commande', column_name: 'numero', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'bons_commande', column_name: 'devise', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'bons_commande', column_name: 'statut', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: "'brouillon'", is_identity: 'NO' },
    { table_name: 'bons_commande', column_name: 'total_ht', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'YES', column_default: '0', is_identity: 'NO' },
    { table_name: 'bons_commande', column_name: 'montant_tva', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'YES', column_default: '0', is_identity: 'NO' },
    { table_name: 'bons_commande', column_name: 'total_ttc', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'YES', column_default: '0', is_identity: 'NO' },
    { table_name: 'bons_commande', column_name: 'recu', data_type: 'boolean', udt_name: 'bool', is_nullable: 'YES', column_default: 'false', is_identity: 'NO' },
    { table_name: 'bons_commande', column_name: 'created_at', data_type: 'timestamp with time zone', udt_name: 'timestamptz', is_nullable: 'NO', column_default: 'now()', is_identity: 'NO' },
    { table_name: 'bons_commande', column_name: 'updated_at', data_type: 'timestamp with time zone', udt_name: 'timestamptz', is_nullable: 'NO', column_default: 'now()', is_identity: 'NO' },
    // erp.factures
    { table_name: 'factures', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'factures', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'factures', column_name: 'numero', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'factures', column_name: 'devise', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'factures', column_name: 'statut', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: "'emise'", is_identity: 'NO' },
    { table_name: 'factures', column_name: 'total_ht', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'YES', column_default: '0', is_identity: 'NO' },
    { table_name: 'factures', column_name: 'montant_tva', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'YES', column_default: '0', is_identity: 'NO' },
    { table_name: 'factures', column_name: 'total_ttc', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'YES', column_default: '0', is_identity: 'NO' },
    { table_name: 'factures', column_name: 'rembourse', data_type: 'boolean', udt_name: 'bool', is_nullable: 'YES', column_default: 'false', is_identity: 'NO' },
    { table_name: 'factures', column_name: 'motif_remboursement', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'factures', column_name: 'created_at', data_type: 'timestamp with time zone', udt_name: 'timestamptz', is_nullable: 'NO', column_default: 'now()', is_identity: 'NO' },
    { table_name: 'factures', column_name: 'updated_at', data_type: 'timestamp with time zone', udt_name: 'timestamptz', is_nullable: 'NO', column_default: 'now()', is_identity: 'NO' },
    // erp.lignes
    { table_name: 'lignes', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'document_type', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'document_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'reference', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'designation', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'unite', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'quantite', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'NO', column_default: '1', is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'prix_unitaire', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'NO', column_default: '0', is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'tva', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'YES', column_default: '0', is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'remise', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'YES', column_default: '0', is_identity: 'NO' },
    { table_name: 'lignes', column_name: 'total_ligne', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'YES', column_default: '0', is_identity: 'NO' },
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

  const likeToRegex = (pattern: string) => {
    const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*');
    return new RegExp(`^${escaped}$`, 'i');
  };

  const runSingle = (text: string, params: unknown[] = []): Array<Record<string, unknown>> => {
    executedSql.push(text);
    assert.equal(/\b(CREATE|ALTER|DROP)\s+TABLE\b/i.test(text), false, `DDL forbidden: ${text}`);

    if (text.includes('information_schema.columns')) {
      return schemaRows;
    }

    // stock.mouvements guarded INSERT ... SELECT ... WHERE NOT EXISTS
    // (must run BEFORE the SELECT check because the subquery also contains FROM "stock"."mouvements")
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
        (m) =>
          m.company_id === companyId &&
          m.reference === reference &&
          m.type === 'entree' &&
          rx.test(String(m.remarque || ''))
      );
      if (exists) return [];
      const row = {
        id: `MOV-${seq++}`,
        company_id: companyId,
        reference,
        type: 'entree',
        quantite,
        date_mouvement: dateMouvement,
        remarque,
        cree_par: creePar,
      };
      stockMovements.push(row);
      return [{ ...row }];
    }

    // stock.mouvements SELECT
    if (/FROM\s+"stock"\."mouvements"/i.test(text)) {
      const companyId = String(params[0]);
      const likePat = String(params[1]);
      const rx = likeToRegex(likePat);
      return stockMovements.filter(
        (m) => m.company_id === companyId && m.type === 'entree' && rx.test(String(m.remarque || ''))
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

    const matchesRefunded = (r: FakeRow) =>
      ['rembourse', 'remboursé', 'refunded', 'remboursement'].includes(String(r.statut || '').toLowerCase()) ||
      r.rembourse === true;

    if (/^SELECT COUNT\(\*\)/i.test(text)) {
      const companyId = String(params[0]);
      const idFilter = /"id"\s*=\s*\$2/.test(text) ? String(params[1]) : null;
      const onlyRefunded = text.includes("'remboursement'");
      const matched = store.filter(
        (r) =>
          r.company_id === companyId &&
          (!idFilter || r.id === idFilter) &&
          (!onlyRefunded || matchesRefunded(r))
      );
      return [{ total: matched.length }];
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
      const idFilter = /"id"\s*=\s*\$2/.test(text) ? String(params[1]) : null;
      const onlyRefunded = text.includes("'remboursement'");
      return store
        .filter(
          (r) =>
            r.company_id === companyId &&
            (!idFilter || r.id === idFilter) &&
            (!onlyRefunded || matchesRefunded(r))
        )
        .map((r) => {
          const copy = { ...r };
          if (!/^SELECT \*/i.test(text)) {
            delete (copy as { company_id?: unknown }).company_id;
          }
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
      if (!row.statut && (tableName === 'bons_commande' || tableName === 'factures')) {
        row.statut = tableName === 'bons_commande' ? 'brouillon' : 'emise';
      }
      store.push(row);
      return [{ ...row }];
    }

    if (/^UPDATE /i.test(text)) {
      const companyId = text.includes('WHERE "company_id" = $1 AND "id" = $2')
        ? String(params[0])
        : String(params[params.length - 2]);
      const id = text.includes('WHERE "company_id" = $1 AND "id" = $2')
        ? String(params[1])
        : String(params[params.length - 1]);
      const target = store.find((r) => r.company_id === companyId && r.id === id);
      if (!target) return [];

      // Atomic status guards for PO receipt / refund
      if (/NOT IN \('recu'/i.test(text)) {
        const s = String(target.statut || '').toLowerCase();
        if (['recu', 'reçu', 'received', 'livre', 'livré', 'receptionne', 'réceptionné'].includes(s)) return [];
      }
      if (/COALESCE\("recu", false\) = false/i.test(text) && target.recu === true) return [];
      if (/NOT IN \('rembourse'/i.test(text) && matchesRefunded(target)) return [];
      if (/COALESCE\("rembourse", false\) = false/i.test(text) && target.rembourse === true) return [];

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
        if (mBool) {
          target[mBool[1]] = mBool[2].toLowerCase() === 'true';
        }
      }
      target.updated_at = new Date().toISOString();
      return [{ ...target }];
    }

    if (/^DELETE FROM /i.test(text)) {
      const companyId = String(params[0]);
      if (tableName === 'lignes') {
        const docType = String(params[1]);
        const docId = String(params[2]);
        const kept = store.filter(
          (r) => !(r.company_id === companyId && r.document_type === docType && r.document_id === docId)
        );
        const removedCount = store.length - kept.length;
        tablesData.lignes = kept;
        return removedCount > 0 ? [{ id: docId }] : [];
      }
      const id = String(params[1]);
      const idx = store.findIndex((r) => r.company_id === companyId && r.id === id);
      if (idx === -1) return [];
      const [removed] = store.splice(idx, 1);
      return [{ id: removed.id }];
    }

    throw new Error(`Unhandled SQL in fake docs DB: ${text}`);
  };

  const adapter: ErpDbAdapter = {
    query: async (text, params = []) => runSingle(text, params),
    transaction: async (queries) => {
      transactionsRun.push(queries);
      const backupDocs = JSON.parse(JSON.stringify(tablesData)) as typeof tablesData;
      const backupMoves = JSON.parse(JSON.stringify(stockMovements)) as typeof stockMovements;
      try {
        return queries.map((q) => runSingle(q.text, q.params));
      } catch (err) {
        for (const k of Object.keys(tablesData)) tablesData[k] = backupDocs[k];
        stockMovements.length = 0;
        stockMovements.push(...backupMoves);
        throw err;
      }
    },
  };

  return { adapter, tablesData, stockMovements, executedSql, transactionsRun };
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

test('Server-side line totals and strict currency separation never mix USD and CDF', () => {
  const line = computeLineTotals({ quantite: 3, prix_unitaire: 100, tva: 16, remise: 20 });
  assert.deepEqual(line, { lineHt: 280, lineTax: 44.8, lineTtc: 324.8 });

  const doc = computeDocumentTotals([
    { quantite: 2, prix_unitaire: 50, tva: 10, remise: 0 },
    { quantite: 1, prix_unitaire: 100, tva: 16, remise: 10 },
  ]);
  assert.deepEqual(doc, { subtotalHt: 190, taxAmount: 24.4, totalTtc: 214.4, lineCount: 2 });

  const grouped = groupDocumentTotalsByCurrency([
    { currency: 'usd', subtotalHt: 100, taxAmount: 16, totalTtc: 116 },
    { currency: 'CDF', subtotalHt: 280000, taxAmount: 44800, totalTtc: 324800 },
    { currency: 'USD', subtotalHt: 50, taxAmount: 8, totalTtc: 58 },
  ]);
  assert.equal(grouped.length, 2);
  assert.deepEqual(grouped[0], { currency: 'CDF', documentCount: 1, totalHt: 280000, taxAmount: 44800, totalTtc: 324800 });
  assert.deepEqual(grouped[1], { currency: 'USD', documentCount: 2, totalHt: 150, taxAmount: 24, totalTtc: 174 });
});

test('createErpDocument and updateErpDocument strip spoofed totals, recompute from erp.lignes, and audit atomically', async () => {
  const db = createFakeDocsDb();
  setErpDbAdapterForTests(db.adapter);
  try {
    const ownerA = makeClaims({ sub: 'owner_a', companyId: 'comp_a', role: 'owner', rbacRoleId: 'role_admin' });
    const ownerB = makeClaims({ sub: 'owner_b', companyId: 'comp_b', role: 'owner', rbacRoleId: 'role_admin' });

    // Require currency
    const noCur = await createErpDocument(ownerA, 'factures', {
      data: { numero: 'FAC-000', devise: '' },
      lines: [{ reference: 'ART-1', quantite: 1, prix_unitaire: 50, tva: 0, remise: 0 }],
    });
    assert.equal(noCur.ok, false);
    assert.equal(noCur.status, 400);

    // Spoofed totals (total_ttc: 1) MUST be ignored
    const createdUsd = await createErpDocument(ownerA, 'factures', {
      data: { numero: 'FAC-001', devise: 'usd', total_ht: 1, total_ttc: 1, montant_tva: 0, company_id: 'comp_b' },
      lines: [
        { reference: 'ART-1', designation: 'Produit A', quantite: 2, prix_unitaire: 100, tva: 16, remise: 0 },
        { reference: 'ART-2', designation: 'Produit B', quantite: 1, prix_unitaire: 50, tva: 16, remise: 10 },
      ],
    });
    assert.equal(createdUsd.ok, true);
    if (!createdUsd.ok) return;
    assert.equal(createdUsd.data.item._computed.currency, 'USD');
    assert.equal(createdUsd.data.item._computed.subtotalHt, 240);
    assert.equal(createdUsd.data.item._computed.taxAmount, 38.4);
    assert.equal(createdUsd.data.item._computed.totalTtc, 278.4);
    assert.equal(createdUsd.data.item.total_ttc, 278.4);
    assert.equal(db.tablesData.factures[0].company_id, 'comp_a');
    assert.equal(db.tablesData.lignes.length, 2);
    assert.equal(db.tablesData.journal_audit.length, 1);

    // Second invoice in CDF to confirm totalsByCurrency never mixes currencies
    const createdCdf = await createErpDocument(ownerA, 'factures', {
      data: { numero: 'FAC-002', devise: 'CDF' },
      lines: [{ reference: 'ART-3', quantite: 1, prix_unitaire: 100000, tva: 16, remise: 0 }],
    });
    assert.equal(createdCdf.ok, true);

    const listedA = await listErpDocuments(ownerA, 'factures');
    assert.equal(listedA.ok, true);
    if (!listedA.ok) return;
    assert.equal(listedA.data.items.length, 2);
    assert.equal(listedA.data.totalsByCurrency.length, 2);
    assert.equal(listedA.data.totalsByCurrency.find((t) => t.currency === 'USD')?.totalTtc, 278.4);
    assert.equal(listedA.data.totalsByCurrency.find((t) => t.currency === 'CDF')?.totalTtc, 116000);

    // Cross-company update denied (404)
    const crossUpdate = await updateErpDocument(ownerB, 'factures', createdUsd.data.item.id, {
      data: { total_ttc: 0 },
      lines: [],
    });
    assert.equal(crossUpdate.ok, false);
    assert.equal(crossUpdate.status, 404);

    // Owner A updates lines -> totals recomputed cleanly
    const updated = await updateErpDocument(ownerA, 'factures', createdUsd.data.item.id, {
      data: { total_ttc: 999999 },
      lines: [{ reference: 'ART-1', quantite: 5, prix_unitaire: 20, tva: 10, remise: 0 }],
    });
    assert.equal(updated.ok, true);
    if (!updated.ok) return;
    assert.equal(updated.data.item._computed.subtotalHt, 100);
    assert.equal(updated.data.item._computed.taxAmount, 10);
    assert.equal(updated.data.item._computed.totalTtc, 110);
  } finally {
    setErpDbAdapterForTests(null);
    clearErpSchemaCache();
  }
});

test('receivePurchaseOrder requires both vendors:update and products:adjust_stock, enforces tenant isolation, and creates stock.mouvements ONCE', async () => {
  const db = createFakeDocsDb();
  setErpDbAdapterForTests(db.adapter);
  try {
    const ownerA = makeClaims({ sub: 'owner_a', companyId: 'comp_a', role: 'owner', rbacRoleId: 'role_admin' });
    const ownerB = makeClaims({ sub: 'owner_b', companyId: 'comp_b', role: 'owner', rbacRoleId: 'role_admin' });
    const onlyVendor = makeClaims({ sub: 'u_v', companyId: 'comp_a', permissions: ['vendors:read', 'vendors:update'] });
    const onlyStock = makeClaims({ sub: 'u_s', companyId: 'comp_a', permissions: ['products:adjust_stock'] });
    const receiver = makeClaims({
      sub: 'u_ok',
      companyId: 'comp_a',
      permissions: ['vendors:read', 'vendors:update', 'products:adjust_stock'],
    });

    const po = await createErpDocument(ownerA, 'bons_commande', {
      data: { numero: 'BC-2026-01', devise: 'USD' },
      lines: [
        { reference: 'SKU-A', quantite: 10, prix_unitaire: 5, tva: 0, remise: 0 },
        { reference: 'SKU-A', quantite: 5, prix_unitaire: 5, tva: 0, remise: 0 },
        { reference: 'SKU-B', quantite: 3, prix_unitaire: 12, tva: 0, remise: 0 },
      ],
    });
    assert.equal(po.ok, true);
    if (!po.ok) return;
    const poId = String(po.data.item.id);

    // Permission refusals
    const d1 = await receivePurchaseOrder(onlyVendor, poId);
    assert.equal(d1.ok, false);
    assert.equal(d1.status, 403);
    const d2 = await receivePurchaseOrder(onlyStock, poId);
    assert.equal(d2.ok, false);
    assert.equal(d2.status, 403);

    // Cross-company refusal
    const cross = await receivePurchaseOrder(ownerB, poId);
    assert.equal(cross.ok, false);
    assert.equal(cross.status, 404);
    assert.equal(db.stockMovements.length, 0);

    // Authorized first receipt aggregates duplicate SKU-A (10 + 5 = 15) and inserts SKU-B (3)
    const first = await receivePurchaseOrder(receiver, poId, { date_mouvement: '2026-12-20', remarque: 'BL-99' });
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.data.movementsCreated, 2);
    assert.equal(db.stockMovements.length, 2);
    assert.equal(db.stockMovements.find((m) => m.reference === 'SKU-A')?.quantite, 15);
    assert.equal(db.stockMovements.find((m) => m.reference === 'SKU-B')?.quantite, 3);
    assert.equal(db.tablesData.bons_commande[0].statut, 'recu');

    // Second receipt attempt MUST fail with 409 ALREADY_RECEIVED and zero extra stock movement
    const second = await receivePurchaseOrder(receiver, poId);
    assert.equal(second.ok, false);
    assert.equal(second.status, 409);
    assert.equal(second.code, 'ALREADY_RECEIVED');
    assert.equal(db.stockMovements.length, 2);
  } finally {
    setErpDbAdapterForTests(null);
    clearErpSchemaCache();
  }
});

test('refundErpDocument enforces sales:update, prevents double refund, filters refundedOnly, and isolates companies', async () => {
  const db = createFakeDocsDb();
  setErpDbAdapterForTests(db.adapter);
  try {
    const ownerA = makeClaims({ sub: 'owner_a', companyId: 'comp_a', role: 'owner', rbacRoleId: 'role_admin' });
    const ownerB = makeClaims({ sub: 'owner_b', companyId: 'comp_b', role: 'owner', rbacRoleId: 'role_admin' });
    const readOnlySales = makeClaims({ sub: 'u_ro', companyId: 'comp_a', permissions: ['sales:read'] });

    const inv = await createErpDocument(ownerA, 'factures', {
      data: { numero: 'FAC-100', devise: 'EUR' },
      lines: [{ reference: 'SRV-1', quantite: 1, prix_unitaire: 200, tva: 20, remise: 0 }],
    });
    assert.equal(inv.ok, true);
    if (!inv.ok) return;
    const invId = String(inv.data.item.id);

    const denied = await refundErpDocument(readOnlySales, 'factures', invId, { motif: 'Non autorisé' });
    assert.equal(denied.ok, false);
    assert.equal(denied.status, 403);

    const cross = await refundErpDocument(ownerB, 'factures', invId, { motif: 'Autre entreprise' });
    assert.equal(cross.ok, false);
    assert.equal(cross.status, 404);

    const refunded = await refundErpDocument(ownerA, 'factures', invId, { motif: 'Retour client' });
    assert.equal(refunded.ok, true);
    assert.equal(db.tablesData.factures[0].statut, 'rembourse');

    const doubleRefund = await refundErpDocument(ownerA, 'factures', invId, { motif: 'Doublon' });
    assert.equal(doubleRefund.ok, false);
    assert.equal(doubleRefund.status, 409);
    assert.equal(doubleRefund.code, 'ALREADY_REFUNDED');

    const listRefundedA = await listErpDocuments(ownerA, 'factures', {}, { refundedOnly: true });
    assert.equal(listRefundedA.ok, true);
    if (listRefundedA.ok) {
      assert.equal(listRefundedA.data.items.length, 1);
      assert.equal(listRefundedA.data.totalsByCurrency[0].currency, 'EUR');
      assert.equal(listRefundedA.data.totalsByCurrency[0].totalTtc, 240);
    }

    const listRefundedB = await listErpDocuments(ownerB, 'factures', {}, { refundedOnly: true });
    assert.equal(listRefundedB.ok, true);
    if (listRefundedB.ok) {
      assert.equal(listRefundedB.data.items.length, 0);
    }
  } finally {
    setErpDbAdapterForTests(null);
    clearErpSchemaCache();
  }
});

test('Customer storefront remains masked and CRM opportunities use clients module permission', () => {
  const flatNav = flattenNavItems(AURORA_NAV_SECTIONS);
  assert.equal(
    flatNav.some((item) => item.path.includes('/apps/ecommerce/customer')),
    false,
    'Customer storefront must remain hidden from navigation'
  );
  assert.equal(flatNav.some((item) => item.path === '/ventes/remboursements'), true);
  assert.equal(flatNav.some((item) => item.path === '/ventes/opportunites'), true);
  assert.equal(getRequiredModuleForPath('/ventes/opportunites'), 'clients');
  assert.equal(getRequiredModuleForPath('/ventes/remboursements'), 'sales');

  const appSource = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
  assert.equal(appSource.includes('<EcommerceStoreApp'), false, 'Customer storefront component must not be rendered');
  assert.equal(appSource.includes('ComingSoonView title="Boutique client"'), true);
});
