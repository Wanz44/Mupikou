import assert from 'node:assert/strict';
import test from 'node:test';
import { saveMemoryUser, type SessionTokenPayload } from './auth.ts';
import {
  clearErpSchemaCache,
  createErpRecord,
  deleteErpRecord,
  listErpRecords,
  setErpDbAdapterForTests,
  updateErpRecord,
  type ErpDbAdapter,
  type ErpQuerySpec,
} from './erpStore.ts';
import {
  createMessage,
  deleteMessage,
  listMessages,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  parseMemberList,
  updateMessage,
} from './erpCollab.ts';
import { listCompanyMembersDirectory } from './usersStore.ts';
import { AURORA_NAV_SECTIONS } from '../src/data/navigation.ts';

interface FakeRow {
  id: string;
  company_id: string;
  [key: string]: unknown;
}

function createFakeCollabDb() {
  const executedSql: string[] = [];
  const tablesData: Record<string, FakeRow[]> = {
    evenements: [],
    messages: [],
    publications: [],
    notifications: [],
    journal_audit: [],
  };

  const schemaRows: Array<Record<string, unknown>> = [
    // evenements
    { table_name: 'evenements', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'evenements', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'evenements', column_name: 'titre', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'evenements', column_name: 'date_debut', data_type: 'timestamp with time zone', udt_name: 'timestamptz', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'evenements', column_name: 'lieu', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    // messages
    { table_name: 'messages', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'messages', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'messages', column_name: 'expediteur_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'messages', column_name: 'destinataire_id', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'messages', column_name: 'canal', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'messages', column_name: 'membres_canal', data_type: 'jsonb', udt_name: 'jsonb', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'messages', column_name: 'contenu', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'messages', column_name: 'lu', data_type: 'boolean', udt_name: 'bool', is_nullable: 'YES', column_default: 'false', is_identity: 'NO' },
    // publications
    { table_name: 'publications', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'publications', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'publications', column_name: 'titre', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'publications', column_name: 'contenu', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    // notifications
    { table_name: 'notifications', column_name: 'id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'notifications', column_name: 'company_id', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'notifications', column_name: 'user_id', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'notifications', column_name: 'titre', data_type: 'text', udt_name: 'text', is_nullable: 'NO', column_default: null, is_identity: 'NO' },
    { table_name: 'notifications', column_name: 'message', data_type: 'text', udt_name: 'text', is_nullable: 'YES', column_default: null, is_identity: 'NO' },
    { table_name: 'notifications', column_name: 'lu', data_type: 'boolean', udt_name: 'bool', is_nullable: 'YES', column_default: 'false', is_identity: 'NO' },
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

    if (/^INSERT INTO/i.test(text)) {
      const colsMatch = text.match(/\(([^)]+)\)\s*VALUES/i);
      const cols = (colsMatch?.[1] || '').split(',').map((c) => c.trim().replace(/"/g, ''));
      const row: FakeRow = { id: '', company_id: '' };
      cols.forEach((c, idx) => {
        row[c] = params[idx];
      });
      store.push(row);
      return [{ ...row }];
    }

    if (/^UPDATE/i.test(text)) {
      const setMatch = text.match(/SET\s+(.+?)\s+WHERE/i);
      const assignments = (setMatch?.[1] || '').split(',').map((part) => part.trim());
      const whereClause = text.slice(text.toUpperCase().indexOf('WHERE'));
      const isMarkAll = tableName === 'notifications' && /COALESCE\("lu",\s*FALSE\)\s*=\s*FALSE/i.test(whereClause);

      if (isMarkAll) {
        const luVal = Boolean(params[0]);
        const companyId = String(params[1]);
        const sub = String(params[2]);
        const email = params[3] ? String(params[3]).toLowerCase() : '';
        const updated: FakeRow[] = [];
        for (const r of store) {
          if (r.company_id !== companyId) continue;
          if (r.lu === true) continue;
          const uid = r.user_id === null || r.user_id === undefined ? '' : String(r.user_id).trim();
          const allowed = !uid || uid === sub || (email && uid.toLowerCase() === email);
          if (!allowed) continue;
          r.lu = luVal;
          updated.push({ ...r });
        }
        return updated;
      }

      const id = String(params[params.length - 1]);
      const companyId = String(params[params.length - 2]);
      const hit = store.find((r) => r.company_id === companyId && r.id === id);
      if (!hit) return [];
      for (const a of assignments) {
        const m = a.match(/"([^"]+)"\s*=\s*\$(\d+)/);
        if (m) hit[m[1]] = params[Number(m[2]) - 1];
      }
      return [{ ...hit }];
    }

    if (/^DELETE/i.test(text)) {
      const companyId = String(params[0]);
      const id = String(params[1]);
      const idx = store.findIndex((r) => r.company_id === companyId && r.id === id);
      if (idx === -1) return [];
      const [removed] = store.splice(idx, 1);
      return [{ ...removed }];
    }

    if (/COUNT\(\*\)::int AS total/i.test(text)) {
      const companyId = String(params[0]);
      return [{ total: store.filter((r) => r.company_id === companyId).length }];
    }

    const companyId = String(params[0]);
    const hasIdFilter = /AND\s+"id"\s*=\s*\$2/i.test(text);
    const rows = store.filter(
      (r) => r.company_id === companyId && (!hasIdFilter || r.id === String(params[1]))
    );
    return rows.map((r) => ({ ...r }));
  };

  const adapter: ErpDbAdapter = {
    query: async (text, params = []) => runSingle(text, params),
    transaction: async (queries: ErpQuerySpec[]) => queries.map((q) => runSingle(q.text, q.params)),
  };

  return { adapter, tablesData, executedSql };
}

function makeClaims(overrides: Partial<SessionTokenPayload>): SessionTokenPayload {
  return {
    sub: 'user-a',
    email: 'a@comp-a.cd',
    name: 'Alice',
    companyId: 'comp-a',
    companyName: 'Company A',
    workspaceId: 'ws-comp-a',
    role: 'member',
    rbacRoleId: 'role_sales',
    permissions: ['dashboard:read'],
    exp: Math.floor(Date.now() / 1000) + 3600,
    ...overrides,
  };
}

test('parseMemberList handles JSON array, Postgres array literal, array, and CSV', () => {
  assert.deepEqual(parseMemberList(['u1', 'u2', 'u1']), ['u1', 'u2']);
  assert.deepEqual(parseMemberList('["u1", "u2"]'), ['u1', 'u2']);
  assert.deepEqual(parseMemberList('{"u1","u2"}'), ['u1', 'u2']);
  assert.deepEqual(parseMemberList('u1, u2; u3'), ['u1', 'u2', 'u3']);
  assert.deepEqual(parseMemberList(null), []);
});

test('erp.messages enforces strict sender/recipient/channel-member visibility even against owner', async () => {
  const db = createFakeCollabDb();
  setErpDbAdapterForTests(db.adapter);
  clearErpSchemaCache();

  try {
    const alice = makeClaims({ sub: 'u-alice', email: 'alice@a.cd', name: 'Alice', companyId: 'comp-a' });
    const bob = makeClaims({ sub: 'u-bob', email: 'bob@a.cd', name: 'Bob', companyId: 'comp-a' });
    const charlie = makeClaims({ sub: 'u-charlie', email: 'charlie@a.cd', name: 'Charlie', companyId: 'comp-a' });
    const owner = makeClaims({
      sub: 'u-owner',
      email: 'owner@a.cd',
      name: 'Owner',
      companyId: 'comp-a',
      role: 'owner',
      rbacRoleId: 'role_admin',
    });
    const otherCompany = makeClaims({
      sub: 'u-alice', // same user ID edge test across tenant!
      email: 'alice@b.cd',
      companyId: 'comp-b',
      role: 'owner',
      rbacRoleId: 'role_admin',
    });

    // Alice sends DM to Bob, attempting to spoof sender as Charlie
    const dmRes = await createMessage(alice, {
      expediteur_id: 'u-charlie',
      destinataire_id: 'u-bob',
      contenu: 'Message confidentiel entre Alice et Bob',
    });
    assert.equal(dmRes.ok, true);
    if (!dmRes.ok) return;
    const dmId = String(dmRes.data.item.id);
    // Spoofed sender MUST be overridden with claims.sub
    assert.equal(dmRes.data.item.expediteur_id, 'u-alice');

    // Audit written WITHOUT leaking private message body
    assert.equal(db.tablesData.journal_audit.length, 1);
    const auditText = JSON.stringify(db.tablesData.journal_audit[0]);
    assert.equal(auditText.includes('Message confidentiel'), false);

    // Sender & recipient can read
    const aliceList = await listMessages(alice);
    assert.equal(aliceList.ok, true);
    if (aliceList.ok) assert.equal(aliceList.data.items.length, 1);

    const bobList = await listMessages(bob);
    assert.equal(bobList.ok, true);
    if (bobList.ok) assert.equal(bobList.data.items.length, 1);

    // Charlie AND Owner CANNOT see the DM in list or by ID
    const charlieList = await listMessages(charlie);
    assert.equal(charlieList.ok, true);
    if (charlieList.ok) assert.equal(charlieList.data.items.length, 0);

    const ownerList = await listMessages(owner);
    assert.equal(ownerList.ok, true);
    if (ownerList.ok) assert.equal(ownerList.data.items.length, 0);

    const ownerById = await listMessages(owner, { id: dmId });
    assert.equal(ownerById.ok, false);
    if (!ownerById.ok) assert.equal(ownerById.status, 403);

    // Cross-company returns 404
    const crossRead = await listMessages(otherCompany, { id: dmId });
    assert.equal(crossRead.ok, false);
    if (!crossRead.ok) assert.equal(crossRead.status, 404);

    // Bob (recipient) can mark read, CANNOT edit content or delete
    const bobRead = await updateMessage(bob, dmId, { lu: true });
    assert.equal(bobRead.ok, true);
    const bobEdit = await updateMessage(bob, dmId, { contenu: 'Alteré' });
    assert.equal(bobEdit.ok, false);
    if (!bobEdit.ok) assert.equal(bobEdit.status, 403);
    const bobDel = await deleteMessage(bob, dmId);
    assert.equal(bobDel.ok, false);
    if (!bobDel.ok) assert.equal(bobDel.status, 403);

    // Owner cannot update or delete private DM either
    const ownerEdit = await updateMessage(owner, dmId, { contenu: 'Modif admin' });
    assert.equal(ownerEdit.ok, false);
    if (!ownerEdit.ok) assert.equal(ownerEdit.status, 403);
    const ownerDel = await deleteMessage(owner, dmId);
    assert.equal(ownerDel.ok, false);
    if (!ownerDel.ok) assert.equal(ownerDel.status, 403);

    // Channel message visible to Alice + Charlie ONLY (not Bob, not Owner)
    const chRes = await createMessage(alice, {
      canal: 'direction-ops',
      membres_canal: ['u-charlie'],
      contenu: 'Note canal privé',
    });
    assert.equal(chRes.ok, true);
    if (!chRes.ok) return;
    const chId = String(chRes.data.item.id);

    const chCharlie = await listMessages(charlie, { id: chId });
    assert.equal(chCharlie.ok, true);
    const chBob = await listMessages(bob, { id: chId });
    assert.equal(chBob.ok, false);
    if (!chBob.ok) assert.equal(chBob.status, 403);
    const chOwner = await listMessages(owner, { id: chId });
    assert.equal(chOwner.ok, false);
    if (!chOwner.ok) assert.equal(chOwner.status, 403);

    // Sender (Alice) can edit and delete own message
    const aliceEdit = await updateMessage(alice, dmId, { contenu: 'Modifié par Alice' });
    assert.equal(aliceEdit.ok, true);
    const aliceDel = await deleteMessage(alice, dmId);
    assert.equal(aliceDel.ok, true);
  } finally {
    setErpDbAdapterForTests(null);
  }
});

test('erp.notifications scopes records to current user + broadcast and writes audit on mark_read / mark_all_read', async () => {
  const db = createFakeCollabDb();
  setErpDbAdapterForTests(db.adapter);
  clearErpSchemaCache();

  try {
    db.tablesData.notifications.push(
      { id: 'n-alice', company_id: 'comp-a', user_id: 'u-alice', titre: 'Pour Alice', lu: false },
      { id: 'n-bob', company_id: 'comp-a', user_id: 'u-bob', titre: 'Pour Bob', lu: false },
      { id: 'n-all', company_id: 'comp-a', user_id: null, titre: 'Annonce équipe', lu: false },
      { id: 'n-other', company_id: 'comp-b', user_id: 'u-alice', titre: 'Autre entreprise', lu: false }
    );

    const alice = makeClaims({ sub: 'u-alice', email: 'alice@a.cd', companyId: 'comp-a' });
    const listRes = await listNotifications(alice);
    assert.equal(listRes.ok, true);
    if (!listRes.ok) return;
    assert.deepEqual(
      listRes.data.items.map((r) => r.id).sort(),
      ['n-alice', 'n-all']
    );
    assert.equal(listRes.data.unreadCount, 2);

    // Alice cannot mark Bob's notification read (403)
    const denyBob = await markNotificationRead(alice, 'n-bob', true);
    assert.equal(denyBob.ok, false);
    if (!denyBob.ok) assert.equal(denyBob.status, 403);

    // Alice gets 404 on another company's notification
    const denyCross = await markNotificationRead(alice, 'n-other', true);
    assert.equal(denyCross.ok, false);
    if (!denyCross.ok) assert.equal(denyCross.status, 404);

    // Mark all visible notifications read for Alice
    const markAll = await markAllNotificationsRead(alice);
    assert.equal(markAll.ok, true);
    if (markAll.ok) assert.equal(markAll.data.updatedCount, 2);
    // Bob's notification must remain unread
    assert.equal(db.tablesData.notifications.find((n) => n.id === 'n-bob')?.lu, false);
    assert.equal(db.tablesData.journal_audit.length, 1);
  } finally {
    setErpDbAdapterForTests(null);
  }
});

test('erp.evenements, erp.publications enforce tenant isolation and journal_audit is read-only admin-only', async () => {
  const db = createFakeCollabDb();
  setErpDbAdapterForTests(db.adapter);
  clearErpSchemaCache();

  try {
    const compA = makeClaims({ sub: 'u-a', companyId: 'comp-a', permissions: ['dashboard:read'] });
    const compB = makeClaims({ sub: 'u-b', companyId: 'comp-b', permissions: ['dashboard:read'] });
    const noPerm = makeClaims({ sub: 'u-x', companyId: 'comp-a', permissions: [] });
    const owner = makeClaims({ sub: 'u-o', companyId: 'comp-a', role: 'owner', rbacRoleId: 'role_admin' });

    const evA = await createErpRecord(compA, 'evenements', { titre: 'Comité lundi', lieu: 'Salle A' });
    assert.equal(evA.ok, true);
    if (!evA.ok) return;
    const evId = String(evA.data.item.id);

    const evBList = await listErpRecords(compB, 'evenements');
    assert.equal(evBList.ok, true);
    if (evBList.ok) assert.equal(evBList.data.items.length, 0);

    const evCrossUpdate = await updateErpRecord(compB, 'evenements', evId, { titre: 'Hack' });
    assert.equal(evCrossUpdate.ok, false);
    if (!evCrossUpdate.ok) assert.equal(evCrossUpdate.status, 404);

    const pubDeny = await createErpRecord(noPerm, 'publications', { titre: 'Interdit' });
    assert.equal(pubDeny.ok, false);
    if (!pubDeny.ok) assert.equal(pubDeny.status, 403);

    // journal_audit: non-admin denied (403), owner can read (200), owner cannot write/delete (405)
    const auditDenied = await listErpRecords(compA, 'journal_audit');
    assert.equal(auditDenied.ok, false);
    if (!auditDenied.ok) assert.equal(auditDenied.status, 403);

    const auditOwner = await listErpRecords(owner, 'journal_audit');
    assert.equal(auditOwner.ok, true);

    const auditWrite = await createErpRecord(owner, 'journal_audit', { action: 'forge' });
    assert.equal(auditWrite.ok, false);
    if (!auditWrite.ok) assert.equal(auditWrite.status, 405);

    const auditDel = await deleteErpRecord(owner, 'journal_audit', 'fake-id');
    assert.equal(auditDel.ok, false);
    if (!auditDel.ok) assert.equal(auditDel.status, 405);
  } finally {
    setErpDbAdapterForTests(null);
  }
});

test('listCompanyMembersDirectory returns same-company members strictly without password fields', async () => {
  saveMemoryUser({
    id: 'mem-dir-a1',
    email: 'dir-a1@comp-dir-a.cd',
    name: 'Dir A1',
    companyId: 'comp-dir-a',
    companyName: 'Dir A',
    workspaceId: 'ws-comp-dir-a',
    role: 'member',
    rbacRoleId: 'role_sales',
    actif: true,
    mustChangePassword: true,
    superAdmin: false,
    passwordHash: 'secret-hash-value',
    failedLoginAttempts: 2,
    lockedUntil: null,
    createdAt: new Date().toISOString(),
  });
  saveMemoryUser({
    id: 'mem-dir-b1',
    email: 'dir-b1@comp-dir-b.cd',
    name: 'Dir B1',
    companyId: 'comp-dir-b',
    companyName: 'Dir B',
    workspaceId: 'ws-comp-dir-b',
    role: 'member',
    rbacRoleId: 'role_sales',
    actif: true,
    mustChangePassword: false,
    superAdmin: false,
    passwordHash: 'other-secret-hash',
    failedLoginAttempts: 0,
    lockedUntil: null,
    createdAt: new Date().toISOString(),
  });

  const allowed = makeClaims({ sub: 'mem-dir-a1', companyId: 'comp-dir-a', permissions: ['dashboard:read'] });
  const res = await listCompanyMembersDirectory(allowed);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.ok(res.data.items.some((u) => u.id === 'mem-dir-a1'));
    assert.equal(res.data.items.some((u) => u.id === 'mem-dir-b1'), false);
    const json = JSON.stringify(res.data.items);
    assert.equal(json.includes('password'), false);
    assert.equal(json.includes('secret-hash-value'), false);
    assert.equal(json.includes('superAdmin'), false);
    assert.equal(json.includes('failedLoginAttempts'), false);
    assert.equal(json.includes('mustChangePassword'), false);
  }

  const noPerm = makeClaims({ sub: 'mem-zero', companyId: 'comp-dir-a', permissions: [] });
  const denied = await listCompanyMembersDirectory(noPerm);
  assert.equal(denied.ok, false);
  if (!denied.ok) assert.equal(denied.status, 403);
});

test('Email and Fichiers stay marked comingSoon in navigation', () => {
  const allItems = AURORA_NAV_SECTIONS.flatMap((s) => s.items);
  const email = allItems.find((i) => i.id === 'outils-email');
  const files = allItems.find((i) => i.id === 'outils-fichiers');
  assert.ok(email);
  assert.equal(email.comingSoon, true);
  assert.ok(files);
  assert.equal(files.comingSoon, true);
});
