import assert from 'node:assert/strict';
import test from 'node:test';
import type { SessionTokenPayload } from './auth.ts';
import {
  clearErpSchemaCache,
  createErpRecord,
  deleteErpRecord,
  getErpSchemaOverview,
  listErpRecords,
  setErpDbAdapterForTests,
  updateErpRecord,
  type ErpDbAdapter,
  type ErpQuerySpec,
} from './erpStore.ts';
import { WORKSPACE_SNAPSHOT_KEYS } from './neonStore.ts';

interface FakeTableRow {
  [key: string]: unknown;
  id: string;
  company_id: string;
}

function createFakeErpDb(options: { includeAuditTable?: boolean } = {}) {
  const includeAuditTable = options.includeAuditTable !== false;
  const executedSql: string[] = [];
  const transactionsRun: ErpQuerySpec[][] = [];
  const tablesData: Record<string, FakeTableRow[]> = {
    fournisseurs: [],
    clients: [],
    journal_audit: [],
  };

  const schemaRows: Array<Record<string, unknown>> = [
    // erp.fournisseurs
    { table_name: 'fournisseurs', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'fournisseurs', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'fournisseurs', column_name: 'nom', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'fournisseurs', column_name: 'email', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'fournisseurs', column_name: 'created_at', data_type: 'timestamp with time zone', udt_name: 'timestamptz', is_nullable: 'NO', column_default: 'now()', is_identity: 'NO' },
    { table_name: 'fournisseurs', column_name: 'updated_at', data_type: 'timestamp with time zone', udt_name: 'timestamptz', is_nullable: 'NO', column_default: 'now()', is_identity: 'NO' },
    // erp.clients
    { table_name: 'clients', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'clients', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'clients', column_name: 'nom', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
  ];

  if (includeAuditTable) {
    schemaRows.push(
      { table_name: 'journal_audit', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
      { table_name: 'journal_audit', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
      { table_name: 'journal_audit', column_name: 'user_id', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
      { table_name: 'journal_audit', column_name: 'action', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
      { table_name: 'journal_audit', column_name: 'module', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
      { table_name: 'journal_audit', column_name: 'entite', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
      { table_name: 'journal_audit', column_name: 'entite_id', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
      { table_name: 'journal_audit', column_name: 'details', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
      { table_name: 'journal_audit', column_name: 'created_at', data_type: 'timestamp with time zone', udt_name: 'timestamptz', is_nullable: 'NO', column_default: 'now()', is_identity: 'NO' }
    );
  }

  const runSingle = (text: string, params: unknown[] = []): Array<Record<string, unknown>> => {
    executedSql.push(text);
    assert.equal(/\b(CREATE|ALTER|DROP)\s+TABLE\b/i.test(text), false, `DDL must never run: ${text}`);

    if (text.includes('information_schema.columns')) {
      return schemaRows;
    }

    const tableMatch = text.match(/FROM\s+"erp"\."([a-z0-9_]+)"/i) ||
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
      const matched = store.filter(
        (r) => r.company_id === companyId && (!idFilter || r.id === idFilter)
      );
      return [{ total: matched.length }];
    }

    if (/^SELECT /i.test(text)) {
      const companyId = String(params[0]);
      const idFilter = /"id"\s*=\s*\$2/.test(text) ? String(params[1]) : null;
      const matched = store.filter(
        (r) => r.company_id === companyId && (!idFilter || r.id === idFilter)
      );
      return matched.map((r) => {
        const copy = { ...r };
        delete (copy as { company_id?: unknown }).company_id;
        return copy;
      });
    }

    if (/^INSERT INTO /i.test(text)) {
      const colsMatch = text.match(/\(([^)]+)\)\s+VALUES/i);
      const colNames = colsMatch ? colsMatch[1].split(',').map((c) => c.trim().replace(/"/g, '')) : [];
      const row: FakeTableRow = { id: '', company_id: '', created_at: new Date().toISOString() };
      colNames.forEach((col, i) => {
        row[col] = params[i];
      });
      store.push(row);
      return [{ ...row }];
    }

    if (/^UPDATE /i.test(text)) {
      const setMatch = text.match(/SET\s+(.+)\s+WHERE/i);
      const companyId = String(params[params.length - 2]);
      const id = String(params[params.length - 1]);
      const target = store.find((r) => r.company_id === companyId && r.id === id);
      if (!target) return [];
      const assignments = setMatch ? setMatch[1].split(',').map((s) => s.trim()) : [];
      for (const a of assignments) {
        const m = a.match(/^"([a-z0-9_]+)"\s*=\s*\$(\d+)$/i);
        if (m) {
          target[m[1]] = params[Number(m[2]) - 1];
        }
      }
      target.updated_at = new Date().toISOString();
      return [{ ...target }];
    }

    if (/^DELETE FROM /i.test(text)) {
      const companyId = String(params[0]);
      const id = String(params[1]);
      const idx = store.findIndex((r) => r.company_id === companyId && r.id === id);
      if (idx === -1) return [];
      const [removed] = store.splice(idx, 1);
      return [{ id: removed.id }];
    }

    throw new Error(`Unhandled SQL in fake ERP DB: ${text}`);
  };

  const adapter: ErpDbAdapter = {
    query: async (text, params = []) => runSingle(text, params),
    transaction: async (queries) => {
      transactionsRun.push(queries);
      // Rollback snapshot
      const backup = JSON.parse(JSON.stringify(tablesData)) as typeof tablesData;
      try {
        return queries.map((q) => runSingle(q.text, q.params));
      } catch (err) {
        for (const k of Object.keys(tablesData)) {
          tablesData[k] = backup[k];
        }
        throw err;
      }
    },
  };

  return { adapter, tablesData, executedSql, transactionsRun };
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

test('ERP API enforces strict two-company isolation and writes erp.journal_audit atomically on create, update, and delete', async () => {
  const db = createFakeErpDb();
  setErpDbAdapterForTests(db.adapter);
  try {
    const ownerA = makeClaims({ sub: 'owner_a', companyId: 'comp_a', role: 'owner', rbacRoleId: 'role_admin' });
    const ownerB = makeClaims({ sub: 'owner_b', companyId: 'comp_b', role: 'owner', rbacRoleId: 'role_admin' });

    // Owner A creates supplier while attempting to spoof company_id and inject unknown column
    const createdA = await createErpRecord(ownerA, 'fournisseurs', {
      company_id: 'comp_b',
      nom: 'Fournisseur Alpha',
      email: 'alpha@example.com',
      'evil; DROP TABLE erp.fournisseurs;--': 'boom',
    });
    assert.equal(createdA.ok, true);
    if (!createdA.ok) return;
    const idA = String(createdA.data.item.id);
    assert.equal('company_id' in createdA.data.item, false);
    assert.equal(db.tablesData.fournisseurs[0].company_id, 'comp_a');
    assert.equal(db.executedSql.some((s) => s.includes('evil;')), false);

    // Owner A's create ran in ONE transaction with erp.journal_audit insert
    assert.equal(db.transactionsRun.length, 1);
    assert.equal(db.tablesData.journal_audit.length, 1);
    assert.equal(db.tablesData.journal_audit[0].company_id, 'comp_a');
    assert.equal(db.tablesData.journal_audit[0].action, 'create');
    assert.equal(db.tablesData.journal_audit[0].entite, 'fournisseurs');
    assert.equal(db.tablesData.journal_audit[0].entite_id, idA);
    assert.equal(db.tablesData.journal_audit[0].user_id, 'owner_a');

    // Owner B creates its own supplier
    const createdB = await createErpRecord(ownerB, 'fournisseurs', { nom: 'Fournisseur Beta' });
    assert.equal(createdB.ok, true);
    if (!createdB.ok) return;
    const idB = String(createdB.data.item.id);

    // Isolation on LIST: Company A sees only A; Company B sees only B
    const listA = await listErpRecords(ownerA, 'fournisseurs');
    assert.equal(listA.ok, true);
    if (!listA.ok) return;
    assert.equal(listA.data.items.length, 1);
    assert.equal(listA.data.items[0].nom, 'Fournisseur Alpha');

    const listB = await listErpRecords(ownerB, 'fournisseurs');
    assert.equal(listB.ok, true);
    if (!listB.ok) return;
    assert.equal(listB.data.items.length, 1);
    assert.equal(listB.data.items[0].nom, 'Fournisseur Beta');

    // Cross-company read by ID returns empty
    const crossRead = await listErpRecords(ownerA, 'fournisseurs', { id: idB });
    assert.equal(crossRead.ok, true);
    if (!crossRead.ok) return;
    assert.equal(crossRead.data.items.length, 0);

    // Cross-company UPDATE & DELETE are strictly refused (404) without writing audit logs
    const auditCountBefore = db.tablesData.journal_audit.length;
    const crossUpdate = await updateErpRecord(ownerA, 'fournisseurs', idB, { nom: 'Piraté' });
    assert.equal(crossUpdate.ok, false);
    assert.equal(crossUpdate.status, 404);
    const crossDelete = await deleteErpRecord(ownerA, 'fournisseurs', idB);
    assert.equal(crossDelete.ok, false);
    assert.equal(crossDelete.status, 404);
    assert.equal(db.tablesData.fournisseurs.find((r) => r.id === idB)?.nom, 'Fournisseur Beta');
    assert.equal(db.tablesData.journal_audit.length, auditCountBefore);

    // Legitimate UPDATE and DELETE by Owner A write audit rows atomically
    const updA = await updateErpRecord(ownerA, 'fournisseurs', idA, { nom: 'Fournisseur Alpha v2', company_id: 'comp_b' });
    assert.equal(updA.ok, true);
    assert.equal(db.tablesData.fournisseurs.find((r) => r.id === idA)?.company_id, 'comp_a');
    assert.equal(db.tablesData.journal_audit.filter((a) => a.action === 'update' && a.company_id === 'comp_a').length, 1);

    const delA = await deleteErpRecord(ownerA, 'fournisseurs', idA);
    assert.equal(delA.ok, true);
    assert.equal(db.tablesData.journal_audit.filter((a) => a.action === 'delete' && a.company_id === 'comp_a').length, 1);

    // Audit log isolation: Company B cannot see Company A's audit entries
    const auditB = await listErpRecords(ownerB, 'journal_audit');
    assert.equal(auditB.ok, true);
    if (!auditB.ok) return;
    assert.equal(auditB.data.items.length, 1);
    assert.equal(auditB.data.items[0].entite_id, idB);
  } finally {
    setErpDbAdapterForTests(null);
    clearErpSchemaCache();
  }
});

test('ERP API refuses unauthorized roles, zero-permission roles, and writes to read-only journal_audit', async () => {
  const db = createFakeErpDb();
  setErpDbAdapterForTests(db.adapter);
  try {
    const zeroPerm = makeClaims({ sub: 'u_zero', permissions: [] });
    const vendorsReadOnly = makeClaims({ sub: 'u_read', permissions: ['vendors:read'] });

    // Zero-permission role refused everywhere
    const r0 = await listErpRecords(zeroPerm, 'fournisseurs');
    assert.equal(r0.ok, false);
    assert.equal(r0.status, 403);
    const s0 = await getErpSchemaOverview(zeroPerm);
    assert.equal(s0.ok, true);
    if (s0.ok) assert.equal(s0.data.resources.length, 0);

    // Read-only vendors member can list fournisseurs, cannot create/update/delete, cannot read clients or audit log
    const readOk = await listErpRecords(vendorsReadOnly, 'fournisseurs');
    assert.equal(readOk.ok, true);

    const createDenied = await createErpRecord(vendorsReadOnly, 'fournisseurs', { nom: 'Interdit' });
    assert.equal(createDenied.ok, false);
    assert.equal(createDenied.status, 403);

    const updateDenied = await updateErpRecord(vendorsReadOnly, 'fournisseurs', 'f1', { nom: 'Interdit' });
    assert.equal(updateDenied.ok, false);
    assert.equal(updateDenied.status, 403);

    const deleteDenied = await deleteErpRecord(vendorsReadOnly, 'fournisseurs', 'f1');
    assert.equal(deleteDenied.ok, false);
    assert.equal(deleteDenied.status, 403);

    const clientsDenied = await listErpRecords(vendorsReadOnly, 'clients');
    assert.equal(clientsDenied.ok, false);
    assert.equal(clientsDenied.status, 403);

    const auditDenied = await listErpRecords(vendorsReadOnly, 'journal_audit');
    assert.equal(auditDenied.ok, false);
    assert.equal(auditDenied.status, 403);

    // Even owner cannot mutate journal_audit directly
    const owner = makeClaims({ role: 'owner', rbacRoleId: 'role_admin' });
    const auditWrite = await createErpRecord(owner, 'journal_audit', { action: 'forge' });
    assert.equal(auditWrite.ok, false);
    assert.equal(auditWrite.status, 405);
  } finally {
    setErpDbAdapterForTests(null);
    clearErpSchemaCache();
  }
});

test('ERP API aborts mutations cleanly if erp.journal_audit is missing and returns 503 when DATABASE_URL is unset', async () => {
  const dbNoAudit = createFakeErpDb({ includeAuditTable: false });
  setErpDbAdapterForTests(dbNoAudit.adapter);
  try {
    const owner = makeClaims({ role: 'owner', rbacRoleId: 'role_admin' });
    const res = await createErpRecord(owner, 'fournisseurs', { nom: 'Sans Audit' });
    assert.equal(res.ok, false);
    assert.equal(res.status, 503);
    assert.equal(dbNoAudit.tablesData.fournisseurs.length, 0);
  } finally {
    setErpDbAdapterForTests(null);
    clearErpSchemaCache();
  }

  // Without test adapter and without DATABASE_URL -> 503 (never fake fallback)
  const prevUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    const owner = makeClaims({ role: 'owner', rbacRoleId: 'role_admin' });
    const res = await listErpRecords(owner, 'fournisseurs');
    assert.equal(res.ok, false);
    assert.equal(res.status, 503);
    assert.equal(res.code, 'DB_NOT_CONFIGURED');
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
  }
});

test('Migrated ERP collections are excluded from WORKSPACE_SNAPSHOT_KEYS', () => {
  const snapshotSet = new Set<string>(WORKSPACE_SNAPSHOT_KEYS);
  for (const key of [
    'purchaseOrders',
    'orders',
    'deals',
    'invoices',
    'payroll',
    'auditLogs',
    'manufacturingOrders',
    'accountingEntries',
  ]) {
    assert.equal(snapshotSet.has(key), false, `${key} must be removed from WORKSPACE_SNAPSHOT_KEYS`);
  }
});
