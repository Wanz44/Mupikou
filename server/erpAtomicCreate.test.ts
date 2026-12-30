import assert from 'node:assert/strict';
import test from 'node:test';
import { saveMemoryUser, type SessionTokenPayload } from './auth.ts';
import {
  ERP_RESOURCES,
  buildAtomicDocWithLinesCte,
  buildDocIdCastExpr,
  castPlaceholderForColumn,
  clearErpSchemaCache,
  parseAtomicDocWithLinesRow,
  setErpDbAdapterForTests,
  type ErpColumnMeta,
  type ErpDbAdapter,
  type ErpQuerySpec,
  type ErpTableMeta,
} from './erpStore.ts';
import { createErpDocument } from './erpDocuments.ts';
import { createManufacturingOrder } from './erpProdAccounting.ts';

function idCol(table: string, dataType = 'bigint', udtName = 'int8'): Record<string, unknown> {
  return {
    table_name: table,
    column_name: 'id',
    data_type: dataType,
    udt_name: udtName,
    is_nullable: 'NO',
    column_default: null,
    is_identity: 'YES',
  };
}

function col(
  table: string,
  name: string,
  dataType = 'text',
  udtName = 'text',
  isNullable = 'YES',
  columnDefault: string | null = null
): Record<string, unknown> {
  return {
    table_name: table,
    column_name: name,
    data_type: dataType,
    udt_name: udtName,
    is_nullable: isNullable,
    column_default: columnDefault,
    is_identity: 'NO',
  };
}

interface SimStore {
  bons_commande: Array<Record<string, unknown>>;
  commandes: Array<Record<string, unknown>>;
  factures: Array<Record<string, unknown>>;
  ordres_fabrication: Array<Record<string, unknown>>;
  lignes: Array<Record<string, unknown>>;
  journal_audit: Array<Record<string, unknown>>;
}

/**
 * Simulates Neon PostgreSQL tables with IDENTITY primary keys and atomic single-CTE execution.
 * If ANY line CTE fails a simulated constraint (e.g. reference === 'FAIL_DB_CHECK'), the entire
 * statement rolls back to the pre-statement snapshot — matching real PostgreSQL atomicity.
 */
function createIdentityCteDb(options?: { documentIdType?: 'bigint' | 'text' }) {
  const docIdType = options?.documentIdType ?? 'bigint';
  const docIdUdt = docIdType === 'bigint' ? 'int8' : 'text';
  const executedQueries: ErpQuerySpec[] = [];
  const nextId: Record<keyof SimStore, number> = {
    bons_commande: 100,
    commandes: 200,
    factures: 300,
    ordres_fabrication: 400,
    lignes: 1000,
    journal_audit: 5000,
  };
  const store: SimStore = {
    bons_commande: [],
    commandes: [],
    factures: [],
    ordres_fabrication: [],
    lignes: [],
    journal_audit: [],
  };

  const schemaRows: Array<Record<string, unknown>> = [
    // bons_commande
    idCol('bons_commande'),
    col('bons_commande', 'company_id', 'text', 'text', 'NO'),
    col('bons_commande', 'numero', 'text', 'text', 'NO'),
    col('bons_commande', 'devise', 'text', 'text', 'NO'),
    col('bons_commande', 'total_ht', 'numeric', 'numeric', 'YES', '0'),
    col('bons_commande', 'montant_tva', 'numeric', 'numeric', 'YES', '0'),
    col('bons_commande', 'total_ttc', 'numeric', 'numeric', 'YES', '0'),
    // commandes
    idCol('commandes'),
    col('commandes', 'company_id', 'text', 'text', 'NO'),
    col('commandes', 'numero', 'text', 'text', 'NO'),
    col('commandes', 'devise', 'text', 'text', 'NO'),
    col('commandes', 'total_ht', 'numeric', 'numeric', 'YES', '0'),
    col('commandes', 'montant_tva', 'numeric', 'numeric', 'YES', '0'),
    col('commandes', 'total_ttc', 'numeric', 'numeric', 'YES', '0'),
    // factures
    idCol('factures'),
    col('factures', 'company_id', 'text', 'text', 'NO'),
    col('factures', 'numero', 'text', 'text', 'NO'),
    col('factures', 'devise', 'text', 'text', 'NO'),
    col('factures', 'total_ht', 'numeric', 'numeric', 'YES', '0'),
    col('factures', 'montant_tva', 'numeric', 'numeric', 'YES', '0'),
    col('factures', 'total_ttc', 'numeric', 'numeric', 'YES', '0'),
    // ordres_fabrication
    idCol('ordres_fabrication'),
    col('ordres_fabrication', 'company_id', 'text', 'text', 'NO'),
    col('ordres_fabrication', 'numero', 'text', 'text', 'NO'),
    col('ordres_fabrication', 'produit', 'text', 'text', 'YES'),
    col('ordres_fabrication', 'statut', 'text', 'text', 'YES', "'planifie'"),
    // lignes (identity PK, document_id can be bigint or text)
    idCol('lignes'),
    col('lignes', 'company_id', 'text', 'text', 'NO'),
    col('lignes', 'document_type', 'text', 'text', 'NO'),
    col('lignes', 'document_id', docIdType, docIdUdt, 'NO'),
    col('lignes', 'reference', 'text', 'text', 'YES'),
    col('lignes', 'designation', 'text', 'text', 'YES'),
    col('lignes', 'unite', 'text', 'text', 'YES'),
    col('lignes', 'quantite', 'numeric', 'numeric', 'NO'),
    col('lignes', 'prix_unitaire', 'numeric', 'numeric', 'YES', '0'),
    col('lignes', 'tva', 'numeric', 'numeric', 'YES', '0'),
    col('lignes', 'remise', 'numeric', 'numeric', 'YES', '0'),
    col('lignes', 'total_ligne', 'numeric', 'numeric', 'YES', '0'),
    col('lignes', 'rang', 'integer', 'int4', 'YES'),
    // journal_audit (identity PK)
    idCol('journal_audit'),
    col('journal_audit', 'company_id', 'text', 'text', 'NO'),
    col('journal_audit', 'user_id', 'text', 'text', 'YES'),
    col('journal_audit', 'action', 'text', 'text', 'NO'),
    col('journal_audit', 'module', 'text', 'text', 'YES'),
    col('journal_audit', 'entite', 'text', 'text', 'YES'),
    col('journal_audit', 'entite_id', 'text', 'text', 'YES'),
    col('journal_audit', 'details', 'text', 'text', 'YES'),
    col('journal_audit', 'donnees', 'jsonb', 'jsonb', 'YES'),
  ];

  const parseColsList = (raw: string) =>
    raw.split(',').map((s) => s.trim().replace(/^"|"$/g, ''));

  const runQuery = async (text: string, params: unknown[] = []): Promise<Array<Record<string, unknown>>> => {
    executedQueries.push({ text, params });
    assert.equal(/\b(CREATE|ALTER|DROP)\s+TABLE\b/i.test(text), false, `DDL forbidden: ${text}`);

    if (text.includes('information_schema.columns')) return schemaRows;

    // Parse single atomic CTE: WITH doc AS (...), line_0 AS (...), ..., audited AS (...) SELECT ...
    if (/^WITH\s+doc\s+AS\s+\(/i.test(text)) {
      const snapshot: SimStore = JSON.parse(JSON.stringify(store));
      const seqSnapshot = { ...nextId };
      try {
        // 1. doc CTE
        const docMatch = text.match(
          /doc AS \(INSERT INTO "erp"\."([a-z0-9_]+)" \(([^)]+)\) VALUES \(([^)]+)\) RETURNING \*\)/i
        );
        assert.ok(docMatch, `Expected doc CTE in: ${text}`);
        const headerTable = docMatch[1] as keyof SimStore;
        const headerCols = parseColsList(docMatch[2]);
        const headerPlaceholders = docMatch[3].split(',').map((s) => s.trim());
        assert.equal(headerCols.includes('id'), false, 'Header INSERT must NOT pass id for identity column');

        const generatedDocId = ++nextId[headerTable];
        const docRow: Record<string, unknown> = { id: generatedDocId };
        headerCols.forEach((colName, idx) => {
          const pIdx = Number(headerPlaceholders[idx].replace(/^\$/, '').replace(/::.+$/, '')) - 1;
          docRow[colName] = params[pIdx];
        });
        store[headerTable].push(docRow);

        // 2. line_N CTEs
        const lineRows: Array<Record<string, unknown>> = [];
        const lineRegex =
          /line_(\d+) AS \(INSERT INTO "erp"\."lignes" \(([^)]+)\) SELECT (.+?) FROM doc RETURNING \*\)/gi;
        let lm: RegExpExecArray | null;
        while ((lm = lineRegex.exec(text)) !== null) {
          const lineCols = parseColsList(lm[2]);
          const lineExprs = lm[3].split(',').map((s) => s.trim());
          assert.equal(lineCols.includes('id'), false, 'Line INSERT must NOT pass id for identity column');
          assert.equal(lineCols.length, lineExprs.length);

          const lineRow: Record<string, unknown> = { id: ++nextId.lignes };
          lineCols.forEach((colName, idx) => {
            const expr = lineExprs[idx];
            if (/CAST\(doc\."id" AS text\)/i.test(expr)) {
              lineRow[colName] = String(generatedDocId);
            } else if (/CAST\(doc\."id" AS (bigint|integer|smallint|numeric)\)/i.test(expr) || expr === 'doc."id"') {
              lineRow[colName] = generatedDocId;
            } else {
              const pMatch = expr.match(/^\$(\d+)/);
              assert.ok(pMatch, `Unexpected select expr: ${expr}`);
              lineRow[colName] = params[Number(pMatch[1]) - 1];
            }
          });

          // Simulate PostgreSQL CHECK constraint failure on a specific line
          if (lineRow.reference === 'FAIL_DB_CHECK') {
            const err = new Error('new row for relation "lignes" violates check constraint "chk_ref_valide"') as Error & {
              code: string;
            };
            err.code = '23514';
            throw err;
          }

          store.lignes.push(lineRow);
          lineRows.push({ ...lineRow });
        }

        // 3. audited CTE
        const auditMatch = text.match(
          /audited AS \(INSERT INTO "erp"\."journal_audit" \(([^)]+)\) SELECT (.+?) FROM doc\)/i
        );
        assert.ok(auditMatch, `Expected audited CTE in: ${text}`);
        const auditCols = parseColsList(auditMatch[1]);
        const auditExprs = auditMatch[2].split(',').map((s) => s.trim());
        const auditRow: Record<string, unknown> = { id: ++nextId.journal_audit };
        auditCols.forEach((colName, idx) => {
          const expr = auditExprs[idx];
          if (/CAST\(doc\."id" AS text\)/i.test(expr)) {
            auditRow[colName] = String(generatedDocId);
          } else {
            const pMatch = expr.match(/^\$(\d+)/);
            assert.ok(pMatch, `Unexpected audit expr: ${expr}`);
            auditRow[colName] = params[Number(pMatch[1]) - 1];
          }
        });
        store.journal_audit.push(auditRow);

        return [{ doc_row: { ...docRow }, line_rows: lineRows }];
      } catch (err) {
        // Atomic rollback matching PostgreSQL statement rollback semantics
        (Object.keys(store) as Array<keyof SimStore>).forEach((k) => {
          store[k] = snapshot[k];
          nextId[k] = seqSnapshot[k];
        });
        throw err;
      }
    }

    throw new Error(`Unexpected SQL in atomic identity test: ${text}`);
  };

  const adapter: ErpDbAdapter = {
    query: runQuery,
    transaction: async (specs: ErpQuerySpec[]) => {
      const out: Array<Array<Record<string, unknown>>> = [];
      for (const s of specs) out.push(await runQuery(s.text, s.params));
      return out;
    },
  };

  return { adapter, store, executedQueries };
}

function registerOwner(companyId: string): SessionTokenPayload {
  const id = `u-atomic-${companyId}`;
  saveMemoryUser({
    id,
    email: `${id}@test.local`,
    name: 'Admin Atomic',
    passwordHash: 'hashed',
    role: 'owner',
    rbacRoleId: 'role_admin',
    workspaceId: `ws-${companyId}`,
    companyId,
    companyName: companyId,
    actif: true,
    mustChangePassword: false,
    superAdmin: false,
    failedLoginAttempts: 0,
    lockedUntil: null,
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  return {
    sub: id,
    email: `${id}@test.local`,
    name: 'Admin Atomic',
    role: 'owner',
    rbacRoleId: 'role_admin',
    workspaceId: `ws-${companyId}`,
    companyId,
    companyName: companyId,
    exp: Math.floor(Date.now() / 1000) + 3600,
  };
}

test('CTE helper casts document_id, parameters, and keeps placeholder order exact', () => {
  const mkCol = (name: string, dataType: string, udtName: string): ErpColumnMeta => ({
    name,
    dataType,
    udtName,
    isNullable: true,
    hasDefault: false,
    isIdentity: false,
  });

  assert.equal(buildDocIdCastExpr('doc', mkCol('document_id', 'text', 'text')), 'CAST(doc."id" AS text)');
  assert.equal(buildDocIdCastExpr('doc', mkCol('document_id', 'bigint', 'int8')), 'CAST(doc."id" AS bigint)');
  assert.equal(buildDocIdCastExpr('doc', mkCol('document_id', 'uuid', 'uuid')), 'CAST(doc."id" AS uuid)');
  assert.equal(castPlaceholderForColumn('$3', mkCol('quantite', 'numeric', 'numeric')), '$3::numeric');
  assert.equal(castPlaceholderForColumn('$4', mkCol('donnees', 'jsonb', 'jsonb')), '$4::jsonb');
  assert.equal(castPlaceholderForColumn('$5', mkCol('rang', 'integer', 'int4')), '$5::integer');

  const headerCols = [mkCol('id', 'bigint', 'int8'), mkCol('company_id', 'text', 'text'), mkCol('numero', 'text', 'text')];
  const headerTable: ErpTableMeta = { name: 'factures', columns: headerCols, columnMap: new Map(headerCols.map((c) => [c.name, c])) };
  const lineCols = [
    mkCol('id', 'bigint', 'int8'),
    mkCol('company_id', 'text', 'text'),
    mkCol('document_type', 'text', 'text'),
    mkCol('document_id', 'bigint', 'int8'),
    mkCol('quantite', 'numeric', 'numeric'),
  ];
  const linesTable: ErpTableMeta = { name: 'lignes', columns: lineCols, columnMap: new Map(lineCols.map((c) => [c.name, c])) };
  const auditCols = [mkCol('id', 'bigint', 'int8'), mkCol('company_id', 'text', 'text'), mkCol('entite_id', 'text', 'text')];
  const auditTable: ErpTableMeta = { name: 'journal_audit', columns: auditCols, columnMap: new Map(auditCols.map((c) => [c.name, c])) };

  const spec = buildAtomicDocWithLinesCte({
    headerTable,
    headerCols: ['company_id', 'numero'],
    headerParams: ['c1', 'FAC-1'],
    linesTable,
    lines: [
      { cols: ['company_id', 'document_type', 'quantite'], values: ['c1', 'facture', 2], documentIdCol: 'document_id' },
      { cols: ['company_id', 'document_type', 'quantite'], values: ['c1', 'facture', 5], documentIdCol: 'document_id' },
    ],
    auditTable,
    claims: registerOwner('c-cte-unit'),
    resource: ERP_RESOURCES.factures,
    auditSummary: 'Test',
    auditDetails: {},
  });

  assert.match(spec.text, /^WITH doc AS \(INSERT INTO "erp"\."factures"/);
  assert.match(spec.text, /line_0 AS \(INSERT INTO "erp"\."lignes"/);
  assert.match(spec.text, /line_1 AS \(INSERT INTO "erp"\."lignes"/);
  assert.match(spec.text, /CAST\(doc\."id" AS bigint\)/);
  assert.match(spec.text, /audited AS \(INSERT INTO "erp"\."journal_audit"/);
  assert.match(spec.text, /CAST\(doc\."id" AS text\)/);
  assert.match(spec.text, /json_build_array\(\(SELECT row_to_json\(line_0\.\*\) FROM line_0\), \(SELECT row_to_json\(line_1\.\*\) FROM line_1\)\)/);
  assert.equal(spec.params.length, 9); // 2 header + 3 line0 + 3 line1 + 1 audit company_id

  const parsed = parseAtomicDocWithLinesRow({
    doc_row: JSON.stringify({ id: 77 }),
    line_rows: JSON.stringify([{ id: 1, document_id: 77 }, { id: 2, document_id: 77 }]),
  });
  assert.equal(parsed.doc?.id, 77);
  assert.equal(parsed.lines.length, 2);
});

test('bons_commande, commandes, factures, and ordres_fabrication create with identity ID and multiple lines in ONE atomic CTE', async () => {
  const db = createIdentityCteDb({ documentIdType: 'bigint' });
  clearErpSchemaCache();
  setErpDbAdapterForTests(db.adapter);
  const owner = registerOwner('comp-atomic-1');

  for (const resKey of ['bons_commande', 'commandes', 'factures'] as const) {
    const beforeCount = db.executedQueries.length;
    const res = await createErpDocument(owner, resKey, {
      data: { numero: `${resKey.toUpperCase()}-001`, devise: 'USD' },
      lines: [
        { reference: 'ART-1', designation: 'Article 1', unite: 'Pcs', quantite: 2, prix_unitaire: 100, tva: 16, remise: 0, rang: 1 },
        { reference: 'ART-2', designation: 'Article 2', unite: 'Pcs', quantite: 3, prix_unitaire: 50, tva: 16, remise: 10, rang: 2 },
      ],
    });
    assert.equal(res.ok, true, `${resKey} should succeed: ${JSON.stringify(res)}`);
    if (res.ok) {
      assert.equal(res.status, 201);
      const docId = res.data.item.id;
      assert.equal(typeof docId, 'number');
      assert.equal(res.data.item.lines.length, 2);
      assert.equal(res.data.item.lines[0].document_id, docId);
      assert.equal(res.data.item.lines[1].document_id, docId);
      // Verify server totals: line1 HT=200 tax=32 ttc=232, line2 HT=(3*50)-10=140 tax=22.4 ttc=162.4
      assert.equal(res.data.item._computed.subtotalHt, 340);
      assert.equal(res.data.item._computed.taxAmount, 54.4);
      assert.equal(res.data.item._computed.totalTtc, 394.4);

      // Verify exactly ONE write CTE query executed (besides schema introspection on first call)
      const writeQueries = db.executedQueries.slice(beforeCount).filter((q) => /^WITH\s+doc\s+AS/i.test(q.text));
      assert.equal(writeQueries.length, 1, `${resKey} must execute a single atomic CTE query`);

      // Verify audit recorded real DB-generated id
      const lastAudit = db.store.journal_audit[db.store.journal_audit.length - 1];
      assert.equal(lastAudit.entite, resKey);
      assert.equal(lastAudit.entite_id, String(docId));
    }
  }

  // ordres_fabrication with multiple component lines
  const beforeOf = db.executedQueries.length;
  const ofRes = await createManufacturingOrder(owner, {
    data: { numero: 'OF-2026-01', produit: 'Table en bois' },
    lines: [
      { reference: 'BOIS-01', designation: 'Planche', unite: 'Pcs', quantite: 4, rang: 1 },
      { reference: 'VIS-01', designation: 'Vis', unite: 'Kg', quantite: 1.5, rang: 2 },
    ],
  });
  assert.equal(ofRes.ok, true, `ordres_fabrication should succeed: ${JSON.stringify(ofRes)}`);
  if (ofRes.ok) {
    assert.equal(ofRes.status, 201);
    const ofId = ofRes.data.item.id;
    assert.equal(typeof ofId, 'number');
    assert.equal(ofRes.data.item.lines.length, 2);
    assert.equal(ofRes.data.item.lines[0].document_id, ofId);
    assert.equal(ofRes.data.item.lines[1].document_id, ofId);
    assert.deepEqual(ofRes.data.item._computed.qtyByUnit, [
      { unit: 'Kg', totalQty: 1.5 },
      { unit: 'Pcs', totalQty: 4 },
    ]);
    const writeQueries = db.executedQueries.slice(beforeOf).filter((q) => /^WITH\s+doc\s+AS/i.test(q.text));
    assert.equal(writeQueries.length, 1);
    const lastAudit = db.store.journal_audit[db.store.journal_audit.length - 1];
    assert.equal(lastAudit.entite, 'ordres_fabrication');
    assert.equal(lastAudit.entite_id, String(ofId));
  }
});

test('works seamlessly when erp.lignes.document_id is text while header id is bigint identity', async () => {
  const db = createIdentityCteDb({ documentIdType: 'text' });
  clearErpSchemaCache();
  setErpDbAdapterForTests(db.adapter);
  const owner = registerOwner('comp-atomic-text');

  const res = await createErpDocument(owner, 'factures', {
    data: { numero: 'FAC-TEXT-1', devise: 'EUR' },
    lines: [
      { reference: 'A', designation: 'Item A', quantite: 1, prix_unitaire: 250, tva: 0, remise: 0 },
      { reference: 'B', designation: 'Item B', quantite: 2, prix_unitaire: 75, tva: 0, remise: 0 },
    ],
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.item.lines[0].document_id, String(res.data.item.id));
    assert.equal(res.data.item.lines[1].document_id, String(res.data.item.id));
  }
});

test('rolls back completely when a line fails validation OR fails a DB constraint inside the CTE', async () => {
  const db = createIdentityCteDb({ documentIdType: 'bigint' });
  clearErpSchemaCache();
  setErpDbAdapterForTests(db.adapter);
  const owner = registerOwner('comp-atomic-rb');

  // 1. Validation failure on line 2 (invalid quantity) -> zero DB write queries
  const invalidQtyDoc = await createErpDocument(owner, 'commandes', {
    data: { numero: 'CMD-BAD-1', devise: 'USD' },
    lines: [
      { reference: 'OK', designation: 'Valide', quantite: 2, prix_unitaire: 10 },
      { reference: 'BAD', designation: 'Invalide', quantite: -5, prix_unitaire: 10 },
    ],
  });
  assert.equal(invalidQtyDoc.ok, false);
  if (!invalidQtyDoc.ok) {
    assert.equal(invalidQtyDoc.status, 400);
    assert.equal(invalidQtyDoc.code, 'INVALID_LINES');
  }
  assert.equal(db.store.commandes.length, 0);
  assert.equal(db.store.lignes.length, 0);
  assert.equal(db.store.journal_audit.length, 0);

  // 2. Validation failure on extra real column (`rang` expects integer, receives text) -> zero DB write queries
  const invalidExtraColOf = await createManufacturingOrder(owner, {
    data: { numero: 'OF-BAD-COL', produit: 'Chaise' },
    lines: [
      { reference: 'BOIS', quantite: 2, rang: 1 },
      { reference: 'VIS', quantite: 5, rang: 'pas-un-entier' },
    ],
  });
  assert.equal(invalidExtraColOf.ok, false);
  if (!invalidExtraColOf.ok) {
    assert.equal(invalidExtraColOf.status, 400);
    assert.equal(invalidExtraColOf.code, 'INVALID_LINES');
  }
  assert.equal(db.store.ordres_fabrication.length, 0);
  assert.equal(db.store.lignes.length, 0);
  assert.equal(db.store.journal_audit.length, 0);

  // 3. DB-level constraint failure on line 2 inside atomic CTE (factures) -> full rollback (0 header, 0 lines, 0 audit)
  const dbFailDoc = await createErpDocument(owner, 'factures', {
    data: { numero: 'FAC-RB-1', devise: 'USD' },
    lines: [
      { reference: 'OK-LINE', designation: 'Première ligne OK', quantite: 1, prix_unitaire: 100 },
      { reference: 'FAIL_DB_CHECK', designation: 'Déclenche violation CHECK', quantite: 1, prix_unitaire: 50 },
    ],
  });
  assert.equal(dbFailDoc.ok, false);
  assert.equal(db.store.factures.length, 0, 'Header must be rolled back');
  assert.equal(db.store.lignes.length, 0, 'First line must also be rolled back');
  assert.equal(db.store.journal_audit.length, 0, 'Audit row must also be rolled back');

  // 4. DB-level constraint failure on line 2 inside atomic CTE (ordres_fabrication) -> full rollback
  const dbFailOf = await createManufacturingOrder(owner, {
    data: { numero: 'OF-RB-1', produit: 'Armoire' },
    lines: [
      { reference: 'OK-COMP', designation: 'Composant valide', quantite: 3 },
      { reference: 'FAIL_DB_CHECK', designation: 'Composant invalide DB', quantite: 1 },
    ],
  });
  assert.equal(dbFailOf.ok, false);
  assert.equal(db.store.ordres_fabrication.length, 0, 'OF header must be rolled back');
  assert.equal(db.store.lignes.length, 0, 'First component line must also be rolled back');
  assert.equal(db.store.journal_audit.length, 0, 'Audit row must also be rolled back');
});
