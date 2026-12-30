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
import { listPayrollRecords, listTimeTrackingRecords } from './erpHrProjects.ts';
import { INITIAL_ERP_ROLES, getRequiredModuleForPath } from '../src/utils/rbac.ts';

interface FakeRow {
  id: string;
  company_id: string;
  [key: string]: unknown;
}

function createFakeHrProjectsDb() {
  const executedSql: string[] = [];
  const tablesData: Record<string, FakeRow[]> = {
    employes: [],
    paies: [],
    offres_emploi: [],
    candidatures: [],
    projets: [],
    taches: [],
    temps: [],
    journal_audit: [],
  };

  const schemaRows: Array<Record<string, unknown>> = [
    // employes
    { table_name: 'employes', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'employes', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'employes', column_name: 'nom', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'employes', column_name: 'poste', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'employes', column_name: 'salaire_base', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    // paies
    { table_name: 'paies', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'paies', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'paies', column_name: 'employe_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'paies', column_name: 'periode', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'paies', column_name: 'salaire_net', data_type: 'numeric', udt_name: 'numeric', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'paies', column_name: 'devise', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    // offres_emploi
    { table_name: 'offres_emploi', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'offres_emploi', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'offres_emploi', column_name: 'titre', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    // candidatures
    { table_name: 'candidatures', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'candidatures', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'candidatures', column_name: 'nom_candidat', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    // projets
    { table_name: 'projets', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'projets', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'projets', column_name: 'nom', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    // taches
    { table_name: 'taches', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'taches', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'taches', column_name: 'titre', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'taches', column_name: 'statut', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    // temps
    { table_name: 'temps', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'temps', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'temps', column_name: 'duree_minutes', data_type: 'integer', udt_name: 'int4', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'temps', column_name: 'description', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    // journal_audit
    { table_name: 'journal_audit', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'user_id', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'action', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'module', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'entite', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'entite_id', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'details', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'journal_audit', column_name: 'donnees', data_type: 'jsonb', udt_name: 'jsonb', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
  ];

  const runSingle = (text: string, params: unknown[] = []): Array<Record<string, unknown>> => {
    executedSql.push(text);
    assert.equal(/\b(CREATE|ALTER|DROP)\s+TABLE\b/i.test(text), false, `DDL forbidden: ${text}`);

    if (text.includes('information_schema.columns')) return schemaRows;

    const tableMatch =
      text.match(/FROM\s+"erp"\."([a-z0-9_]+)"/i) ||
      text.match(/INTO\s+"erp"\."([a-z0-9_]+)"/i) ||
      text.match(/UPDATE\s+"erp"\."([a-z0-9_]+)"/i) ||
      text.match(/DELETE\s+FROM\s+"erp"\."([a-z0-9_]+)"/i);
    const tableName = tableMatch?.[1] || '';
    const store = tablesData[tableName];
    if (!store) throw new Error(`Missing table ${tableName}`);

    // Payroll GROUP BY currency aggregate
    if (/GROUP BY/i.test(text) && /total_amount/i.test(text)) {
      const companyId = String(params[0]);
      const buckets = new Map<string, { currency: string; count: number; total_amount: number }>();
      for (const r of store) {
        if (r.company_id !== companyId) continue;
        const cur = String(r.devise || '').trim().toUpperCase() || 'Sans devise';
        const curBucket = buckets.get(cur) || { currency: cur, count: 0, total_amount: 0 };
        curBucket.count += 1;
        curBucket.total_amount += Number(r.salaire_net) || 0;
        buckets.set(cur, curBucket);
      }
      return Array.from(buckets.values()).sort((a, b) => a.currency.localeCompare(b.currency));
    }

    // Time tracking SUM aggregate
    if (/SUM\("duree_minutes"\)/i.test(text)) {
      const companyId = String(params[0]);
      const rows = store.filter((r) => r.company_id === companyId);
      return [{ cnt: rows.length, total_val: rows.reduce((s, r) => s + (Number(r.duree_minutes) || 0), 0) }];
    }

    if (/^SELECT COUNT\(\*\)/i.test(text)) {
      const companyId = String(params[0]);
      return [{ total: store.filter((r) => r.company_id === companyId).length }];
    }

    if (/^SELECT /i.test(text)) {
      const companyId = String(params[0]);
      const idFilter = /"id"\s*=\s*\$2/.test(text) ? String(params[1]) : null;
      return store
        .filter((r) => r.company_id === companyId && (!idFilter || r.id === idFilter))
        .map((r) => {
          const copy = { ...r };
          delete (copy as { company_id?: unknown }).company_id;
          return copy;
        });
    }

    if (/^INSERT INTO /i.test(text)) {
      const colsMatch = text.match(/\(([^)]+)\)\s+VALUES/i);
      const colNames = colsMatch ? colsMatch[1].split(',').map((c) => c.trim().replace(/"/g, '')) : [];
      const row: FakeRow = { id: '', company_id: '' };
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
        if (m) target[m[1]] = params[Number(m[2]) - 1];
      }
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

    throw new Error(`Unhandled SQL: ${text}`);
  };

  const adapter: ErpDbAdapter = {
    query: async (text, params = []) => runSingle(text, params),
    transaction: async (queries: ErpQuerySpec[]) => queries.map((q) => runSingle(q.text, q.params)),
  };
  return { adapter, tablesData, executedSql };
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

function rolePerms(roleId: string): string[] {
  return INITIAL_ERP_ROLES.find((r) => r.id === roleId)?.permissionIds || [];
}

test('RH, Paie et Recrutement refusent strictement tout rôle sans permission HR et masquent les salaires dans audit', async () => {
  const db = createFakeHrProjectsDb();
  setErpDbAdapterForTests(db.adapter);
  try {
    const hrUser = makeClaims({ sub: 'u_hr', permissions: rolePerms('role_hr') });
    const prodUser = makeClaims({ sub: 'u_prod', permissions: rolePerms('role_production') });
    const warehouseUser = makeClaims({ sub: 'u_wh', permissions: rolePerms('role_warehouse') });
    const salesUser = makeClaims({ sub: 'u_sales', permissions: rolePerms('role_sales') });
    const accountingUser = makeClaims({ sub: 'u_acc', permissions: rolePerms('role_accounting') });
    const zeroUser = makeClaims({ sub: 'u_zero', permissions: [] });

    // HR creates employee & payroll in USD and CDF
    const emp = await createErpRecord(hrUser, 'employes', { nom: 'Alice', poste: 'Analyste', salaire_base: 1800 });
    assert.equal(emp.ok, true);
    if (!emp.ok) return;

    const pUsd = await createErpRecord(hrUser, 'paies', {
      employe_id: String(emp.data.item.id),
      periode: '2026-12',
      salaire_net: 1500,
      devise: 'USD',
    });
    assert.equal(pUsd.ok, true);

    const pCdf = await createErpRecord(hrUser, 'paies', {
      employe_id: String(emp.data.item.id),
      periode: '2026-12',
      salaire_net: 450000,
      devise: 'CDF',
    });
    assert.equal(pCdf.ok, true);

    // Salary values MUST be masked inside erp.journal_audit metadata
    const auditPayJson = String(db.tablesData.journal_audit[1].donnees || '');
    assert.equal(auditPayJson.includes('1500'), false);
    assert.equal(auditPayJson.includes('[MASQUÉ]'), true);

    // Non-HR roles get 403 on ALL HR/Payroll/Recruitment resources
    for (const deniedUser of [prodUser, warehouseUser, salesUser, zeroUser]) {
      for (const resKey of ['employes', 'paies', 'fiches_paie', 'offres_emploi', 'candidatures']) {
        const res = resKey === 'paies' ? await listPayrollRecords(deniedUser) : await listErpRecords(deniedUser, resKey);
        assert.equal(res.ok, false, `${deniedUser.sub} must be denied ${resKey}`);
        assert.equal(res.status, 403);
      }
      const schema = await getErpSchemaOverview(deniedUser);
      assert.equal(schema.ok, true);
      if (schema.ok) {
        const keys = new Set(schema.data.resources.map((r) => r.resource));
        assert.equal(keys.has('employes'), false);
        assert.equal(keys.has('paies'), false);
        assert.equal(keys.has('offres_emploi'), false);
        assert.equal(keys.has('candidatures'), false);
      }
    }

    // Comptable (has hr:read, NOT hr:create/update/delete) can READ payroll per currency, cannot mutate
    const accRead = await listPayrollRecords(accountingUser);
    assert.equal(accRead.ok, true);
    if (accRead.ok) {
      assert.deepEqual(accRead.data.totalsByCurrency, [
        { currency: 'CDF', count: 1, totalAmount: 450000 },
        { currency: 'USD', count: 1, totalAmount: 1500 },
      ]);
    }
    const accWrite = await createErpRecord(accountingUser, 'paies', { employe_id: 'x', salaire_net: 1, devise: 'USD' });
    assert.equal(accWrite.ok, false);
    assert.equal(accWrite.status, 403);

    // Recruitment CRUD works for HR
    const job = await createErpRecord(hrUser, 'offres_emploi', { titre: 'Chef atelier' });
    assert.equal(job.ok, true);
    const cand = await createErpRecord(hrUser, 'candidatures', { nom_candidat: 'Jean' });
    assert.equal(cand.ok, true);
  } finally {
    setErpDbAdapterForTests(null);
    clearErpSchemaCache();
  }
});

test('Projets, Kanban et Suivi du temps assurent isolation inter-entreprises, RBAC et cumul de durée', async () => {
  const db = createFakeHrProjectsDb();
  setErpDbAdapterForTests(db.adapter);
  try {
    const prodA = makeClaims({ sub: 'prod_a', companyId: 'comp_a', permissions: rolePerms('role_production') });
    const prodB = makeClaims({ sub: 'prod_b', companyId: 'comp_b', permissions: rolePerms('role_production') });
    const salesA = makeClaims({ sub: 'sales_a', companyId: 'comp_a', permissions: rolePerms('role_sales') });
    const hrA = makeClaims({ sub: 'hr_a', companyId: 'comp_a', permissions: rolePerms('role_hr') });

    const projA = await createErpRecord(prodA, 'projets', { nom: 'Ligne A' });
    assert.equal(projA.ok, true);
    const taskA = await createErpRecord(prodA, 'taches', { titre: 'Découpe bois', statut: 'a_faire' });
    assert.equal(taskA.ok, true);
    if (!taskA.ok) return;
    const taskIdA = String(taskA.data.item.id);

    // Move Kanban card status
    const moved = await updateErpRecord(prodA, 'taches', taskIdA, { statut: 'en_cours' });
    assert.equal(moved.ok, true);
    assert.equal(db.tablesData.taches.find((t) => t.id === taskIdA)?.statut, 'en_cours');

    // Time tracking entries for company A and B
    await createErpRecord(prodA, 'temps', { duree_minutes: 90, description: 'Assemblage' });
    await createErpRecord(prodA, 'temps', { duree_minutes: 45, description: 'Contrôle' });
    await createErpRecord(prodB, 'temps', { duree_minutes: 300, description: 'Autre entreprise' });

    const timeA = await listTimeTrackingRecords(prodA);
    assert.equal(timeA.ok, true);
    if (timeA.ok) {
      assert.deepEqual(timeA.data.durationSummary, {
        unit: 'minutes',
        column: 'duree_minutes',
        totalValue: 135,
        entryCount: 2,
      });
    }

    // Company B cannot touch Company A's task
    const crossUpd = await updateErpRecord(prodB, 'taches', taskIdA, { statut: 'termine' });
    assert.equal(crossUpd.ok, false);
    assert.equal(crossUpd.status, 404);
    const crossDel = await deleteErpRecord(prodB, 'taches', taskIdA);
    assert.equal(crossDel.ok, false);
    assert.equal(crossDel.status, 404);

    // Sales and HR cannot access projects, kanban tasks, or time tracking
    for (const denied of [salesA, hrA]) {
      for (const resKey of ['projets', 'taches', 'temps']) {
        const res = resKey === 'temps' ? await listTimeTrackingRecords(denied) : await listErpRecords(denied, resKey);
        assert.equal(res.ok, false);
        assert.equal(res.status, 403);
      }
    }

    // Route-to-module mapping matches new suites
    assert.equal(getRequiredModuleForPath('/apps/hrm/employees'), 'hr');
    assert.equal(getRequiredModuleForPath('/apps/hrm/payroll'), 'hr');
    assert.equal(getRequiredModuleForPath('/apps/hiring/jobs'), 'hr');
    assert.equal(getRequiredModuleForPath('/apps/hiring/candidates'), 'hr');
    assert.equal(getRequiredModuleForPath('/apps/project'), 'production');
    assert.equal(getRequiredModuleForPath('/apps/kanban'), 'production');
    assert.equal(getRequiredModuleForPath('/apps/time-tracker'), 'production');
  } finally {
    setErpDbAdapterForTests(null);
    clearErpSchemaCache();
  }
});
