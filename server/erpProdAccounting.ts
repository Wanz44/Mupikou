import type { SessionTokenPayload } from './auth.ts';
import { hasPermissionId } from '../src/utils/rbac.ts';
import { resolvePermissionsForUser } from './rolesStore.ts';
import {
  ERP_RESOURCES,
  ERP_SYSTEM_COLUMNS,
  buildAtomicDocWithLinesCte,
  buildAuditInsertQuery,
  checkErpPermission,
  coerceColumnValue,
  generateIdForColumn,
  getDefaultAdapter,
  hasRequiredColumns,
  isBooleanColumn,
  isTextColumn,
  loadErpSchema,
  mapPgError,
  parseAtomicDocWithLinesRow,
  pickFirstExistingColumn,
  quoteIdent,
  resolveTableForResource,
  serializeColumnsForClient,
  stripCompanyId,
  type AtomicLineInsertSpec,
  type ErpColumnMeta,
  type ErpQuerySpec,
  type ErpResult,
  type ErpTableMeta,
} from './erpStore.ts';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function normalizeCurrency(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toUpperCase().slice(0, 12);
}

// ============================================================================
// PRODUCTION (erp.ordres_fabrication + erp.lignes document_type='fabrication')
// ============================================================================

export const MANUFACTURING_DOCUMENT_TYPE = 'fabrication';

interface ManufacturingLineMapping {
  documentTypeCol: ErpColumnMeta;
  documentIdCol: ErpColumnMeta;
  refCol: ErpColumnMeta | null;
  descCol: ErpColumnMeta | null;
  unitCol: ErpColumnMeta | null;
  qtyCol: ErpColumnMeta | null;
}

function resolveManufacturingLinesColumns(table: ErpTableMeta): ManufacturingLineMapping | null {
  const documentTypeCol = pickFirstExistingColumn(table, ['document_type', 'type_document', 'doc_type']);
  const documentIdCol = pickFirstExistingColumn(table, ['document_id', 'id_document', 'parent_id', 'doc_id']);
  if (!documentTypeCol || !documentIdCol) return null;
  return {
    documentTypeCol,
    documentIdCol,
    refCol: pickFirstExistingColumn(table, ['reference', 'article_ref', 'ref_article', 'sku', 'code_article', 'composant_ref']),
    descCol: pickFirstExistingColumn(table, ['designation', 'description', 'libelle', 'nom', 'produit', 'article', 'composant']),
    unitCol: pickFirstExistingColumn(table, ['unite', 'unit']),
    qtyCol: pickFirstExistingColumn(table, ['quantite', 'qty', 'quantity', 'qte']),
  };
}

function isStatusCompleted(value: unknown): boolean {
  const s = String(value || '').trim().toLowerCase();
  return (
    s === 'termine' ||
    s === 'terminé' ||
    s === 'terminee' ||
    s === 'terminée' ||
    s === 'completed' ||
    s === 'complete' ||
    s === 'cloture' ||
    s === 'clôturé' ||
    s === 'fini' ||
    s === 'done'
  );
}

function buildOfMovementTag(ofId: string): string {
  return `[OF:${ofId}]`;
}

export interface ManufacturingUnitSummary {
  unit: string;
  totalQty: number;
}

export interface ManufacturingOrderItem extends Record<string, unknown> {
  lines: Array<Record<string, unknown>>;
  _computed: {
    componentCount: number;
    completed: boolean;
    qtyByUnit: ManufacturingUnitSummary[];
  };
}

export interface ManufacturingListResponse {
  resource: 'ordres_fabrication';
  documentType: 'fabrication';
  labelFr: string;
  table: string;
  hasLinesTable: boolean;
  statusColumn: string | null;
  readOnly: boolean;
  columns: ReturnType<typeof serializeColumnsForClient>;
  items: ManufacturingOrderItem[];
  total: number;
  page: number;
  pageSize: number;
}

interface NormalizedComponentLine {
  reference: string | null;
  designation: string | null;
  unite: string | null;
  quantite: number;
  raw: Record<string, unknown>;
}

function normalizeComponentLines(
  rawLines: unknown,
  cols: ManufacturingLineMapping
): { ok: true; lines: NormalizedComponentLine[] } | { ok: false; error: string } {
  if (!Array.isArray(rawLines)) {
    return { ok: false, error: 'La liste des composants doit être un tableau.' };
  }
  const out: NormalizedComponentLine[] = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const entry = rawLines[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { ok: false, error: `Composant ligne ${i + 1} invalide.` };
    }
    const obj = entry as Record<string, unknown>;
    const rawQty =
      obj.quantite ?? obj.qty ?? obj.quantity ?? obj.qte ?? (cols.qtyCol ? obj[cols.qtyCol.name] : undefined);
    const qty = Number(String(rawQty ?? '').replace(',', '.'));
    if (!Number.isFinite(qty) || qty <= 0) {
      return { ok: false, error: `Composant ligne ${i + 1} : la quantité doit être strictement positive.` };
    }
    const ref = obj.reference ?? obj.article_ref ?? obj.ref_article ?? obj.sku ?? obj.composant_ref ?? null;
    const desc = obj.designation ?? obj.description ?? obj.libelle ?? obj.nom ?? null;
    const unit = obj.unite ?? obj.unit ?? null;
    out.push({
      reference: ref !== null && ref !== undefined && String(ref).trim() ? String(ref).trim().slice(0, 120) : null,
      designation: desc !== null && desc !== undefined && String(desc).trim() ? String(desc).trim().slice(0, 250) : null,
      unite: unit !== null && unit !== undefined && String(unit).trim() ? String(unit).trim().slice(0, 40) : null,
      quantite: round2(qty),
      raw: obj,
    });
  }
  return { ok: true, lines: out };
}

function groupComponentQtyByUnit(
  lines: Array<Record<string, unknown>>,
  cols: ManufacturingLineMapping | null
): ManufacturingUnitSummary[] {
  if (!cols || !cols.qtyCol) return [];
  const map = new Map<string, number>();
  for (const l of lines) {
    const rawUnit = cols.unitCol ? String(l[cols.unitCol.name] ?? '').trim() : '';
    const unit = rawUnit || 'Unité';
    const qty = Number(l[cols.qtyCol.name]);
    if (!Number.isFinite(qty)) continue;
    map.set(unit, round2((map.get(unit) || 0) + qty));
  }
  return Array.from(map.entries())
    .map(([unit, totalQty]) => ({ unit, totalQty }))
    .sort((a, b) => a.unit.localeCompare(b.unit, 'fr'));
}

function buildFabricationLineSpec(
  linesTable: ErpTableMeta,
  cols: ManufacturingLineMapping,
  companyId: string,
  line: NormalizedComponentLine,
  lineIndex: number
): { ok: true; spec: AtomicLineInsertSpec } | { ok: false; error: string } {
  const colNames: string[] = [];
  const values: unknown[] = [];
  const used = new Set<string>();

  const push = (colName: string, value: unknown) => {
    if (used.has(colName) || !linesTable.columnMap.has(colName)) return;
    used.add(colName);
    colNames.push(colName);
    values.push(value);
  };

  const idCol = linesTable.columnMap.get('id');
  if (idCol) {
    const gen = generateIdForColumn(idCol, 'FAB');
    if (!gen.auto) push('id', gen.value);
  }
  push('company_id', companyId);
  push(cols.documentTypeCol.name, MANUFACTURING_DOCUMENT_TYPE);
  used.add(cols.documentIdCol.name);
  if (cols.refCol && line.reference !== undefined) push(cols.refCol.name, line.reference);
  if (cols.descCol && line.designation !== undefined) push(cols.descCol.name, line.designation);
  if (cols.unitCol && line.unite !== undefined) push(cols.unitCol.name, line.unite);
  if (cols.qtyCol) push(cols.qtyCol.name, line.quantite);

  // Copy and validate any additional real non-system columns present in erp.lignes
  for (const col of linesTable.columns) {
    if (used.has(col.name) || ERP_SYSTEM_COLUMNS.has(col.name)) continue;
    if (!Object.prototype.hasOwnProperty.call(line.raw, col.name)) continue;
    const coerced = coerceColumnValue(col, line.raw[col.name]);
    if (!coerced.ok) {
      return { ok: false, error: `Composant ligne ${lineIndex + 1} : ${coerced.error}` };
    }
    push(col.name, coerced.value);
  }

  return {
    ok: true,
    spec: {
      cols: colNames,
      values,
      documentIdCol: cols.documentIdCol.name,
    },
  };
}

function buildFabricationLineInsertQuery(
  linesTable: ErpTableMeta,
  cols: ManufacturingLineMapping,
  companyId: string,
  ofId: string,
  line: NormalizedComponentLine
): ErpQuerySpec {
  const insertCols: string[] = [];
  const placeholders: string[] = [];
  const params: unknown[] = [];
  const used = new Set<string>();

  const push = (colName: string, value: unknown) => {
    if (used.has(colName) || !linesTable.columnMap.has(colName)) return;
    used.add(colName);
    insertCols.push(quoteIdent(colName));
    params.push(value);
    placeholders.push(`$${params.length}`);
  };

  const idCol = linesTable.columnMap.get('id');
  if (idCol) {
    const gen = generateIdForColumn(idCol, 'FAB');
    if (!gen.auto) push('id', gen.value);
  }
  push('company_id', companyId);
  push(cols.documentTypeCol.name, MANUFACTURING_DOCUMENT_TYPE);
  push(cols.documentIdCol.name, ofId);
  if (cols.refCol && line.reference !== undefined) push(cols.refCol.name, line.reference);
  if (cols.descCol && line.designation !== undefined) push(cols.descCol.name, line.designation);
  if (cols.unitCol && line.unite !== undefined) push(cols.unitCol.name, line.unite);
  if (cols.qtyCol) push(cols.qtyCol.name, line.quantite);

  // Copy any additional real non-system columns present in erp.lignes
  for (const col of linesTable.columns) {
    if (used.has(col.name) || ERP_SYSTEM_COLUMNS.has(col.name)) continue;
    if (!Object.prototype.hasOwnProperty.call(line.raw, col.name)) continue;
    const coerced = coerceColumnValue(col, line.raw[col.name]);
    if (coerced.ok) {
      push(col.name, coerced.value);
    }
  }

  return {
    text: `INSERT INTO "erp".${quoteIdent(linesTable.name)} (${insertCols.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`,
    params,
  };
}

export async function listManufacturingOrders(
  claims: SessionTokenPayload,
  params: { q?: string; id?: string; page?: string | number; pageSize?: string | number } = {}
): Promise<ErpResult<ManufacturingListResponse>> {
  const resource = ERP_RESOURCES.ordres_fabrication;
  const perm = await checkErpPermission(claims, resource, 'read');
  if (!perm.ok) return perm;

  const conn = getDefaultAdapter();
  if (!conn) {
    return { ok: false, status: 503, code: 'DB_NOT_CONFIGURED', error: 'Base de données Neon non configurée (DATABASE_URL manquant).' };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    if (!table) {
      return { ok: false, status: 404, code: 'TABLE_NOT_FOUND', error: 'La table erp.ordres_fabrication est introuvable.' };
    }
    if (!hasRequiredColumns(table)) {
      return { ok: false, status: 500, code: 'INVALID_TABLE_STRUCTURE', error: `La table erp.${table.name} ne possède pas id et company_id.` };
    }

    const statusCol = pickFirstExistingColumn(table, ['statut', 'status', 'etat']);
    const doneFlagCol = pickFirstExistingColumn(table, ['termine', 'est_termine', 'complete', 'completed']);
    const doneAtCol = pickFirstExistingColumn(table, ['termine_le', 'date_fin_reelle', 'completed_at']);

    const page = Math.min(10_000, Math.max(1, Math.trunc(Number(params.page) || 1)));
    const pageSize = Math.min(100, Math.max(1, Math.trunc(Number(params.pageSize) || 25)));
    const offset = (page - 1) * pageSize;

    const whereParts: string[] = [`${quoteIdent('company_id')} = $1`];
    const queryParams: unknown[] = [claims.companyId];

    if (params.id && String(params.id).trim()) {
      queryParams.push(String(params.id).trim());
      whereParts.push(`${quoteIdent('id')} = $${queryParams.length}`);
    }

    const q = (params.q || '').trim();
    if (q) {
      const textCols = table.columns.filter((c) => c.name !== 'company_id' && isTextColumn(c));
      if (textCols.length > 0) {
        queryParams.push(`%${q}%`);
        const pIdx = queryParams.length;
        whereParts.push(`(${textCols.map((c) => `COALESCE(${quoteIdent(c.name)}::text, '') ILIKE $${pIdx}`).join(' OR ')})`);
      }
    }

    const whereSql = whereParts.join(' AND ');
    const orderCol = table.columnMap.has('created_at') ? quoteIdent('created_at') : quoteIdent('id');
    const selectCols = table.columns
      .filter((c) => c.name !== 'company_id')
      .map((c) => quoteIdent(c.name))
      .join(', ');

    const countRows = await conn.adapter.query(
      `SELECT COUNT(*)::int AS total FROM "erp".${quoteIdent(table.name)} WHERE ${whereSql}`,
      queryParams
    );
    const total = Number(countRows[0]?.total || 0);

    const listParams = [...queryParams, pageSize, offset];
    const headerRows = await conn.adapter.query(
      `SELECT ${selectCols}
       FROM "erp".${quoteIdent(table.name)}
       WHERE ${whereSql}
       ORDER BY ${orderCol} DESC
       LIMIT $${listParams.length - 1}
       OFFSET $${listParams.length}`,
      listParams
    );

    const linesTable = tables.get('lignes') || null;
    const linesCols = linesTable && hasRequiredColumns(linesTable) ? resolveManufacturingLinesColumns(linesTable) : null;
    const linesByOfId = new Map<string, Array<Record<string, unknown>>>();

    if (linesTable && linesCols && headerRows.length > 0) {
      const lineRows = await conn.adapter.query(
        `SELECT *
         FROM "erp".${quoteIdent(linesTable.name)}
         WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent(linesCols.documentTypeCol.name)} = $2`,
        [claims.companyId, MANUFACTURING_DOCUMENT_TYPE]
      );
      for (const lr of lineRows) {
        const docId = String(lr[linesCols.documentIdCol.name] ?? '');
        if (!docId) continue;
        let arr = linesByOfId.get(docId);
        if (!arr) {
          arr = [];
          linesByOfId.set(docId, arr);
        }
        arr.push(stripCompanyId(lr));
      }
    }

    const items: ManufacturingOrderItem[] = headerRows.map((row) => {
      const idStr = String(row.id ?? '');
      const docLines = linesByOfId.get(idStr) || [];
      const completed =
        (statusCol && isStatusCompleted(row[statusCol.name])) ||
        Boolean(doneFlagCol && row[doneFlagCol.name]) ||
        Boolean(doneAtCol && row[doneAtCol.name]);
      return {
        ...row,
        lines: docLines,
        _computed: {
          componentCount: docLines.length,
          completed,
          qtyByUnit: groupComponentQtyByUnit(docLines, linesCols),
        },
      };
    });

    return {
      ok: true,
      status: 200,
      data: {
        resource: 'ordres_fabrication',
        documentType: MANUFACTURING_DOCUMENT_TYPE,
        labelFr: resource.labelFr,
        table: table.name,
        hasLinesTable: Boolean(linesTable && linesCols),
        statusColumn: statusCol?.name ?? null,
        readOnly: false,
        columns: serializeColumnsForClient(table),
        items,
        total,
        page,
        pageSize,
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function createManufacturingOrder(
  claims: SessionTokenPayload,
  payload: Record<string, unknown>
): Promise<ErpResult<{ resource: 'ordres_fabrication'; table: string; item: ManufacturingOrderItem }>> {
  const resource = ERP_RESOURCES.ordres_fabrication;
  const perm = await checkErpPermission(claims, resource, 'create');
  if (!perm.ok) return perm;

  const conn = getDefaultAdapter();
  if (!conn) {
    return { ok: false, status: 503, code: 'DB_NOT_CONFIGURED', error: 'Base de données Neon non configurée (DATABASE_URL manquant).' };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    const auditTable = tables.get('journal_audit');
    const linesTable = tables.get('lignes') || null;
    const linesCols = linesTable && hasRequiredColumns(linesTable) ? resolveManufacturingLinesColumns(linesTable) : null;

    if (!table || !hasRequiredColumns(table)) {
      return { ok: false, status: table ? 500 : 404, code: 'TABLE_NOT_FOUND', error: 'Table erp.ordres_fabrication introuvable.' };
    }
    if (!auditTable) {
      return { ok: false, status: 503, code: 'AUDIT_TABLE_MISSING', error: 'Table erp.journal_audit introuvable. Écriture annulée.' };
    }
    if (!linesTable || !linesCols) {
      return { ok: false, status: 503, code: 'LINES_TABLE_MISSING', error: 'Table erp.lignes introuvable ou colonnes document_type/document_id manquantes.' };
    }

    const parsedLines = normalizeComponentLines(payload.lines ?? [], linesCols);
    if (!parsedLines.ok) {
      return { ok: false, status: 400, code: 'INVALID_LINES', error: parsedLines.error };
    }

    const rawFields =
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : payload;

    const headerValues = new Map<string, unknown>();
    for (const col of table.columns) {
      if (ERP_SYSTEM_COLUMNS.has(col.name)) continue;
      if (!Object.prototype.hasOwnProperty.call(rawFields, col.name)) {
        if (!col.isNullable && !col.hasDefault && !col.isIdentity) {
          return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `Le champ obligatoire « ${col.name} » est manquant.` };
        }
        continue;
      }
      const coerced = coerceColumnValue(col, rawFields[col.name]);
      if (!coerced.ok) {
        return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: coerced.error };
      }
      headerValues.set(col.name, coerced.value);
    }

    const idCol = table.columnMap.get('id')!;
    const generated = generateIdForColumn(idCol, 'OF');

    const headerRawCols: string[] = [];
    const headerParams: unknown[] = [];
    const pushHeader = (colName: string, value: unknown) => {
      headerRawCols.push(colName);
      headerParams.push(value);
    };
    if (!generated.auto) pushHeader('id', generated.value);
    pushHeader('company_id', claims.companyId);
    for (const [k, v] of headerValues.entries()) pushHeader(k, v);

    // Validate all component lines (including extra real columns on erp.lignes) before hitting the DB
    const lineSpecs: AtomicLineInsertSpec[] = [];
    for (let idx = 0; idx < parsedLines.lines.length; idx += 1) {
      const built = buildFabricationLineSpec(linesTable, linesCols, claims.companyId, parsedLines.lines[idx], idx);
      if (!built.ok) {
        return { ok: false, status: 400, code: 'INVALID_LINES', error: built.error };
      }
      lineSpecs.push(built.spec);
    }

    let createdHeader: Record<string, unknown> | undefined;
    let createdLines: Array<Record<string, unknown>> = [];

    if (generated.auto) {
      // Single atomic writable CTE: Neon generates doc.id (identity/default) and every component line + audit references doc.id
      const cteSpec = buildAtomicDocWithLinesCte({
        headerTable: table,
        headerCols: headerRawCols,
        headerParams,
        linesTable,
        lines: lineSpecs,
        auditTable,
        claims,
        resource,
        auditSummary: `Création ordre de fabrication — ${parsedLines.lines.length} composant(s)`,
        auditDetails: { componentCount: parsedLines.lines.length },
      });
      const cteRows = await conn.adapter.query(cteSpec.text, cteSpec.params);
      const parsedCte = parseAtomicDocWithLinesRow(cteRows[0]);
      if (!parsedCte.doc) {
        return { ok: false, status: 500, code: 'CREATE_FAILED', error: 'Création non confirmée par la base de données.' };
      }
      createdHeader = parsedCte.doc;
      createdLines = parsedCte.lines.map((row) => stripCompanyId(row));
    } else {
      const ofId = generated.value;
      const insertCols = headerRawCols.map((c) => quoteIdent(c));
      const insertPlaceholders = headerRawCols.map((_, idx) => `$${idx + 1}`);
      const queries: ErpQuerySpec[] = [
        {
          text: `INSERT INTO "erp".${quoteIdent(table.name)} (${insertCols.join(', ')}) VALUES (${insertPlaceholders.join(', ')}) RETURNING *`,
          params: headerParams,
        },
      ];
      for (const line of parsedLines.lines) {
        queries.push(buildFabricationLineInsertQuery(linesTable, linesCols, claims.companyId, ofId, line));
      }
      queries.push(
        buildAuditInsertQuery(
          auditTable,
          claims,
          resource,
          table.name,
          'create',
          ofId,
          `Création ordre de fabrication (${ofId}) — ${parsedLines.lines.length} composant(s)`,
          { componentCount: parsedLines.lines.length }
        )
      );

      const txResults = await conn.adapter.transaction(queries);
      createdHeader = txResults[0]?.[0];
      if (!createdHeader) {
        return { ok: false, status: 500, code: 'CREATE_FAILED', error: 'Création non confirmée par la base de données.' };
      }
      createdLines = parsedLines.lines.map((_, idx) => stripCompanyId(txResults[1 + idx]?.[0] || {}));
    }

    return {
      ok: true,
      status: 201,
      data: {
        resource: 'ordres_fabrication',
        table: table.name,
        item: {
          ...stripCompanyId(createdHeader),
          lines: createdLines,
          _computed: {
            componentCount: createdLines.length,
            completed: false,
            qtyByUnit: groupComponentQtyByUnit(createdLines, linesCols),
          },
        },
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function updateManufacturingOrder(
  claims: SessionTokenPayload,
  rawId: unknown,
  payload: Record<string, unknown>
): Promise<ErpResult<{ resource: 'ordres_fabrication'; table: string; item: ManufacturingOrderItem }>> {
  const resource = ERP_RESOURCES.ordres_fabrication;
  const perm = await checkErpPermission(claims, resource, 'update');
  if (!perm.ok) return perm;

  const id = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId).trim() : '';
  if (!id) {
    return { ok: false, status: 400, code: 'ID_REQUIRED', error: "Identifiant de l'ordre de fabrication requis." };
  }

  const conn = getDefaultAdapter();
  if (!conn) {
    return { ok: false, status: 503, code: 'DB_NOT_CONFIGURED', error: 'Base de données Neon non configurée (DATABASE_URL manquant).' };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    const auditTable = tables.get('journal_audit');
    const linesTable = tables.get('lignes');
    const linesCols = linesTable && hasRequiredColumns(linesTable) ? resolveManufacturingLinesColumns(linesTable) : null;

    if (!table || !hasRequiredColumns(table)) {
      return { ok: false, status: 404, code: 'TABLE_NOT_FOUND', error: 'Table erp.ordres_fabrication introuvable.' };
    }
    if (!auditTable) {
      return { ok: false, status: 503, code: 'AUDIT_TABLE_MISSING', error: 'Table erp.journal_audit introuvable.' };
    }
    if (!linesTable || !linesCols) {
      return { ok: false, status: 503, code: 'LINES_TABLE_MISSING', error: 'Table erp.lignes introuvable.' };
    }

    const existingRows = await conn.adapter.query(
      `SELECT * FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
      [claims.companyId, id]
    );
    if (existingRows.length === 0) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Ordre de fabrication introuvable dans votre entreprise.' };
    }
    const existing = existingRows[0];

    const statusCol = pickFirstExistingColumn(table, ['statut', 'status', 'etat']);
    const doneFlagCol = pickFirstExistingColumn(table, ['termine', 'est_termine', 'complete', 'completed']);
    const doneAtCol = pickFirstExistingColumn(table, ['termine_le', 'date_fin_reelle', 'completed_at']);
    const isCompleted =
      (statusCol && isStatusCompleted(existing[statusCol.name])) ||
      Boolean(doneFlagCol && existing[doneFlagCol.name]) ||
      Boolean(doneAtCol && existing[doneAtCol.name]);

    const replacingLines = Object.prototype.hasOwnProperty.call(payload, 'lines');
    if (replacingLines && isCompleted) {
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_COMPLETED',
        error: 'Cet ordre de fabrication est déjà terminé : ses composants ne peuvent plus être modifiés.',
      };
    }

    let parsedLinesList: NormalizedComponentLine[] | null = null;
    if (replacingLines) {
      const parsed = normalizeComponentLines(payload.lines, linesCols);
      if (!parsed.ok) {
        return { ok: false, status: 400, code: 'INVALID_LINES', error: parsed.error };
      }
      parsedLinesList = parsed.lines;
    }

    const rawFields =
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : payload;

    const setParts: string[] = [];
    const updateParams: unknown[] = [];
    for (const col of table.columns) {
      if (ERP_SYSTEM_COLUMNS.has(col.name)) continue;
      if (!Object.prototype.hasOwnProperty.call(rawFields, col.name)) continue;
      // Prevent marking completed directly via plain update (must use complete action so stock moves atomically)
      if (col.name === statusCol?.name && isStatusCompleted(rawFields[col.name]) && !isCompleted) {
        return {
          ok: false,
          status: 400,
          code: 'USE_COMPLETE_ACTION',
          error: 'Utilisez l’action « Terminer l’ordre » afin de sortir les composants du stock atomiquement.',
        };
      }
      const coerced = coerceColumnValue(col, rawFields[col.name]);
      if (!coerced.ok) {
        return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: coerced.error };
      }
      updateParams.push(coerced.value);
      setParts.push(`${quoteIdent(col.name)} = $${updateParams.length}`);
    }
    if (table.columnMap.has('updated_at')) {
      setParts.push(`${quoteIdent('updated_at')} = NOW()`);
    }

    const queries: ErpQuerySpec[] = [];
    if (setParts.length > 0) {
      updateParams.push(claims.companyId, id);
      queries.push({
        text: `UPDATE "erp".${quoteIdent(table.name)} SET ${setParts.join(', ')} WHERE ${quoteIdent('company_id')} = $${updateParams.length - 1} AND ${quoteIdent('id')} = $${updateParams.length} RETURNING *`,
        params: updateParams,
      });
    } else {
      queries.push({
        text: `SELECT * FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
        params: [claims.companyId, id],
      });
    }

    if (parsedLinesList !== null) {
      queries.push({
        text: `DELETE FROM "erp".${quoteIdent(linesTable.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent(linesCols.documentTypeCol.name)} = $2 AND ${quoteIdent(linesCols.documentIdCol.name)} = $3`,
        params: [claims.companyId, MANUFACTURING_DOCUMENT_TYPE, id],
      });
      for (const line of parsedLinesList) {
        queries.push(buildFabricationLineInsertQuery(linesTable, linesCols, claims.companyId, id, line));
      }
    }

    queries.push(
      buildAuditInsertQuery(
        auditTable,
        claims,
        resource,
        table.name,
        'update',
        id,
        `Modification ordre de fabrication (${id})`,
        { componentCount: parsedLinesList?.length ?? null }
      )
    );

    const txResults = await conn.adapter.transaction(queries);
    const updatedHeader = txResults[0]?.[0];
    if (!updatedHeader) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Ordre de fabrication introuvable dans votre entreprise.' };
    }

    const returnedLines =
      parsedLinesList !== null
        ? parsedLinesList.map((_, idx) => stripCompanyId(txResults[2 + idx]?.[0] || {}))
        : (
            await conn.adapter.query(
              `SELECT * FROM "erp".${quoteIdent(linesTable.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent(linesCols.documentTypeCol.name)} = $2 AND ${quoteIdent(linesCols.documentIdCol.name)} = $3`,
              [claims.companyId, MANUFACTURING_DOCUMENT_TYPE, id]
            )
          ).map(stripCompanyId);

    return {
      ok: true,
      status: 200,
      data: {
        resource: 'ordres_fabrication',
        table: table.name,
        item: {
          ...stripCompanyId(updatedHeader),
          lines: returnedLines,
          _computed: {
            componentCount: returnedLines.length,
            completed: isCompleted,
            qtyByUnit: groupComponentQtyByUnit(returnedLines, linesCols),
          },
        },
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function deleteManufacturingOrder(
  claims: SessionTokenPayload,
  rawId: unknown
): Promise<ErpResult<{ resource: 'ordres_fabrication'; table: string; deletedId: string }>> {
  const resource = ERP_RESOURCES.ordres_fabrication;
  const perm = await checkErpPermission(claims, resource, 'delete');
  if (!perm.ok) return perm;

  const id = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId).trim() : '';
  if (!id) {
    return { ok: false, status: 400, code: 'ID_REQUIRED', error: 'Identifiant requis pour la suppression.' };
  }

  const conn = getDefaultAdapter();
  if (!conn) {
    return { ok: false, status: 503, code: 'DB_NOT_CONFIGURED', error: 'Base de données Neon non configurée (DATABASE_URL manquant).' };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    const auditTable = tables.get('journal_audit');
    const linesTable = tables.get('lignes');
    const linesCols = linesTable && hasRequiredColumns(linesTable) ? resolveManufacturingLinesColumns(linesTable) : null;

    if (!table || !hasRequiredColumns(table)) {
      return { ok: false, status: 404, code: 'TABLE_NOT_FOUND', error: 'Table erp.ordres_fabrication introuvable.' };
    }
    if (!auditTable) {
      return { ok: false, status: 503, code: 'AUDIT_TABLE_MISSING', error: 'Table erp.journal_audit introuvable.' };
    }

    const existingRows = await conn.adapter.query(
      `SELECT ${quoteIdent('id')} FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
      [claims.companyId, id]
    );
    if (existingRows.length === 0) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Ordre de fabrication introuvable dans votre entreprise.' };
    }

    const queries: ErpQuerySpec[] = [];
    if (linesTable && linesCols) {
      queries.push({
        text: `DELETE FROM "erp".${quoteIdent(linesTable.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent(linesCols.documentTypeCol.name)} = $2 AND ${quoteIdent(linesCols.documentIdCol.name)} = $3`,
        params: [claims.companyId, MANUFACTURING_DOCUMENT_TYPE, id],
      });
    }
    queries.push({
      text: `DELETE FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 RETURNING ${quoteIdent('id')}`,
      params: [claims.companyId, id],
    });
    queries.push(
      buildAuditInsertQuery(
        auditTable,
        claims,
        resource,
        table.name,
        'delete',
        id,
        `Suppression ordre de fabrication (${id}) et de ses composants`,
        { deletedId: id }
      )
    );

    const txResults = await conn.adapter.transaction(queries);
    const deleteIdx = linesTable && linesCols ? 1 : 0;
    const deleted = txResults[deleteIdx]?.[0];
    if (!deleted) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Ordre de fabrication introuvable dans votre entreprise.' };
    }
    return { ok: true, status: 200, data: { resource: 'ordres_fabrication', table: table.name, deletedId: String(deleted.id) } };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

/**
 * Completes a manufacturing order idempotently: creates stock.mouvements 'sortie' entries
 * for every component EXACTLY ONCE inside one atomic transaction with erp.journal_audit.
 */
export async function completeManufacturingOrder(
  claims: SessionTokenPayload,
  rawId: unknown,
  payload: Record<string, unknown> = {}
): Promise<
  ErpResult<{
    ofId: string;
    movementsCreated: number;
    references: string[];
    alreadyCompleted: false;
  }>
> {
  const resource = ERP_RESOURCES.ordres_fabrication;
  const prodPerm = await checkErpPermission(claims, resource, 'update');
  if (!prodPerm.ok) return prodPerm;

  // Completing an OF consumes raw material stock -> also enforce products:adjust_stock
  if (claims.role !== 'owner' && claims.rbacRoleId !== 'role_admin') {
    const perms = Array.isArray(claims.permissions)
      ? claims.permissions
      : await resolvePermissionsForUser(claims);
    if (!hasPermissionId(perms, 'products:adjust_stock')) {
      return {
        ok: false,
        status: 403,
        code: 'PERMISSION_DENIED',
        error: 'Permission insuffisante (products:adjust_stock) pour sortir les composants du stock.',
      };
    }
  }

  const ofId = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId).trim() : '';
  if (!ofId) {
    return { ok: false, status: 400, code: 'ID_REQUIRED', error: "Identifiant de l'ordre de fabrication requis." };
  }

  const conn = getDefaultAdapter();
  if (!conn) {
    return { ok: false, status: 503, code: 'DB_NOT_CONFIGURED', error: 'Base de données Neon non configurée (DATABASE_URL manquant).' };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const ofTable = resolveTableForResource(tables, resource);
    const linesTable = tables.get('lignes');
    const linesCols = linesTable && hasRequiredColumns(linesTable) ? resolveManufacturingLinesColumns(linesTable) : null;
    const auditTable = tables.get('journal_audit');

    if (!ofTable || !hasRequiredColumns(ofTable)) {
      return { ok: false, status: 404, code: 'TABLE_NOT_FOUND', error: 'Table erp.ordres_fabrication introuvable.' };
    }
    if (!linesTable || !linesCols) {
      return { ok: false, status: 503, code: 'LINES_TABLE_MISSING', error: 'Table erp.lignes introuvable.' };
    }
    if (!auditTable) {
      return { ok: false, status: 503, code: 'AUDIT_TABLE_MISSING', error: 'Table erp.journal_audit introuvable.' };
    }

    const ofRows = await conn.adapter.query(
      `SELECT * FROM "erp".${quoteIdent(ofTable.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
      [claims.companyId, ofId]
    );
    if (ofRows.length === 0) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Ordre de fabrication introuvable dans votre entreprise.' };
    }
    const ofRow = ofRows[0];

    const statusCol = pickFirstExistingColumn(ofTable, ['statut', 'status', 'etat']);
    const doneFlagCol = pickFirstExistingColumn(ofTable, ['termine', 'est_termine', 'complete', 'completed']);
    const doneAtCol = pickFirstExistingColumn(ofTable, ['termine_le', 'date_fin_reelle', 'completed_at']);
    const numberCol = pickFirstExistingColumn(ofTable, ['numero', 'reference', 'code', 'lot']);

    if (
      (statusCol && isStatusCompleted(ofRow[statusCol.name])) ||
      Boolean(doneFlagCol && ofRow[doneFlagCol.name]) ||
      Boolean(doneAtCol && ofRow[doneAtCol.name])
    ) {
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_COMPLETED',
        error: 'Cet ordre de fabrication a déjà été terminé.',
      };
    }

    const tag = buildOfMovementTag(ofId);
    const existingMovements = await conn.adapter.query(
      `SELECT id FROM "stock"."mouvements" WHERE company_id = $1 AND type = 'sortie' AND remarque LIKE $2 LIMIT 1`,
      [claims.companyId, `%${tag}%`]
    );
    if (existingMovements.length > 0) {
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_COMPLETED',
        error: 'Les sorties de stock existent déjà pour cet ordre de fabrication.',
      };
    }

    const lineRows = await conn.adapter.query(
      `SELECT * FROM "erp".${quoteIdent(linesTable.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent(linesCols.documentTypeCol.name)} = $2 AND ${quoteIdent(linesCols.documentIdCol.name)} = $3`,
      [claims.companyId, MANUFACTURING_DOCUMENT_TYPE, ofId]
    );
    if (lineRows.length === 0) {
      return {
        ok: false,
        status: 400,
        code: 'EMPTY_LINES',
        error: "Cet ordre de fabrication ne contient aucun composant à sortir du stock.",
      };
    }
    if (!linesCols.refCol || !linesCols.qtyCol) {
      return {
        ok: false,
        status: 400,
        code: 'LINES_REFERENCE_MISSING',
        error: 'La table erp.lignes ne contient pas de colonne référence ou quantité.',
      };
    }

    const qtyByRef = new Map<string, number>();
    for (let i = 0; i < lineRows.length; i += 1) {
      const ref = String(lineRows[i][linesCols.refCol.name] ?? '').trim();
      const qty = Number(lineRows[i][linesCols.qtyCol.name]);
      if (!ref || !Number.isFinite(qty) || qty <= 0) {
        return {
          ok: false,
          status: 400,
          code: 'INVALID_COMPONENT_LINE',
          error: `Composant ligne ${i + 1} : référence article et quantité positive requises pour la sortie de stock.`,
        };
      }
      qtyByRef.set(ref, round2((qtyByRef.get(ref) || 0) + qty));
    }
    const componentStockLines = Array.from(qtyByRef.entries()).map(([reference, quantite]) => ({
      reference,
      quantite,
    }));

    const rawDate = typeof payload.date_mouvement === 'string' ? payload.date_mouvement.trim().slice(0, 10) : '';
    const dateMouvement = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10);
    const ofLabel = numberCol && ofRow[numberCol.name] ? String(ofRow[numberCol.name]) : ofId;
    const noteExtra = typeof payload.remarque === 'string' && payload.remarque.trim() ? ` — ${payload.remarque.trim().slice(0, 180)}` : '';
    const remarque = `${tag} Sortie composants ordre de fabrication ${ofLabel}${noteExtra}`;
    const creePar = (claims.name || claims.email || claims.sub).slice(0, 120);

    const queries: ErpQuerySpec[] = [];

    // 1) Conditional atomic OF status update
    const setParts: string[] = [];
    const whereExtra: string[] = [];
    if (statusCol) {
      setParts.push(`${quoteIdent(statusCol.name)} = 'termine'`);
      whereExtra.push(
        `LOWER(COALESCE(${quoteIdent(statusCol.name)}::text, '')) NOT IN ('termine', 'terminé', 'terminee', 'terminée', 'completed', 'complete', 'cloture', 'clôturé', 'fini', 'done')`
      );
    }
    if (doneFlagCol && isBooleanColumn(doneFlagCol)) {
      setParts.push(`${quoteIdent(doneFlagCol.name)} = true`);
      whereExtra.push(`COALESCE(${quoteIdent(doneFlagCol.name)}, false) = false`);
    }
    if (doneAtCol) {
      setParts.push(`${quoteIdent(doneAtCol.name)} = NOW()`);
      whereExtra.push(`${quoteIdent(doneAtCol.name)} IS NULL`);
    }
    if (ofTable.columnMap.has('updated_at')) {
      setParts.push(`${quoteIdent('updated_at')} = NOW()`);
    }
    if (setParts.length > 0) {
      const condSql = whereExtra.length > 0 ? ` AND ${whereExtra.join(' AND ')}` : '';
      queries.push({
        text: `UPDATE "erp".${quoteIdent(ofTable.name)} SET ${setParts.join(', ')} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2${condSql} RETURNING *`,
        params: [claims.companyId, ofId],
      });
    }

    // 2) Guarded stock.mouvements 'sortie' inserts (EXACTLY ONCE per OF & component reference)
    const lineTagPattern = `%${tag}%`;
    for (const sl of componentStockLines) {
      const perLineRemark = `${remarque} (${sl.reference})`;
      queries.push({
        text: `INSERT INTO "stock"."mouvements" (company_id, reference, type, quantite, date_mouvement, remarque, cree_par)
               SELECT $1, $2, 'sortie', $3, $4::date, $5, $6
               WHERE NOT EXISTS (
                 SELECT 1 FROM "stock"."mouvements"
                 WHERE company_id = $1 AND reference = $2 AND type = 'sortie' AND remarque LIKE $7
               )
               RETURNING *`,
        params: [claims.companyId, sl.reference, sl.quantite, dateMouvement, perLineRemark.slice(0, 400), creePar, lineTagPattern],
      });
    }

    // 3) Atomic audit log
    queries.push(
      buildAuditInsertQuery(
        auditTable,
        claims,
        resource,
        ofTable.name,
        'update',
        ofId,
        `Fin ordre de fabrication ${ofLabel} : ${componentStockLines.length} sortie(s) créée(s) dans stock.mouvements`,
        {
          actionType: 'complete_manufacturing_order',
          date_mouvement: dateMouvement,
          references: componentStockLines.map((l) => l.reference),
          movementsCreated: componentStockLines.length,
        }
      )
    );

    const txResults = await conn.adapter.transaction(queries);
    const hasOfUpdate = setParts.length > 0;
    if (hasOfUpdate && (!txResults[0] || txResults[0].length === 0)) {
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_COMPLETED',
        error: 'Cet ordre de fabrication a déjà été terminé.',
      };
    }

    const startIdx = hasOfUpdate ? 1 : 0;
    let createdCount = 0;
    for (let i = 0; i < componentStockLines.length; i += 1) {
      if ((txResults[startIdx + i] || []).length > 0) createdCount += 1;
    }
    if (createdCount === 0) {
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_COMPLETED',
        error: 'Les sorties de stock existent déjà pour cet ordre de fabrication.',
      };
    }

    return {
      ok: true,
      status: 200,
      data: {
        ofId,
        movementsCreated: createdCount,
        references: componentStockLines.map((l) => l.reference),
        alreadyCompleted: false,
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

// ============================================================================
// COMPTABILITÉ (erp.ecritures) — Équilibre débit = crédit strict par devise
// ============================================================================

export interface AccountingLineInput {
  devise: string;
  debit: number;
  credit: number;
  compte?: string | null;
  libelle?: string | null;
  date_ecriture?: string | null;
  raw: Record<string, unknown>;
}

export interface CurrencyBalanceSummary {
  currency: string;
  lineCount: number;
  totalDebit: number;
  totalCredit: number;
  difference: number;
  balanced: boolean;
}

/**
 * Pure validator enforcing total debit === total credit STRICTLY per currency.
 * Never sums across different currencies.
 */
export function validateAccountingBalanceByCurrency(
  rawLines: unknown
):
  | { ok: true; lines: AccountingLineInput[]; balanceByCurrency: CurrencyBalanceSummary[] }
  | { ok: false; code: string; error: string; balanceByCurrency?: CurrencyBalanceSummary[] } {
  if (!Array.isArray(rawLines) || rawLines.length === 0) {
    return {
      ok: false,
      code: 'EMPTY_LINES',
      error: 'Une pièce comptable doit contenir au moins deux lignes équilibrées.',
    };
  }

  const lines: AccountingLineInput[] = [];
  const byCurrency = new Map<string, CurrencyBalanceSummary>();

  for (let i = 0; i < rawLines.length; i += 1) {
    const entry = rawLines[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { ok: false, code: 'INVALID_LINE', error: `Ligne ${i + 1} invalide.` };
    }
    const obj = entry as Record<string, unknown>;
    const currency = normalizeCurrency(obj.devise ?? obj.currency ?? obj.monnaie ?? obj.code_devise);
    if (!currency) {
      return {
        ok: false,
        code: 'CURRENCY_REQUIRED',
        error: `Ligne ${i + 1} : la devise est obligatoire.`,
      };
    }

    const rawDebit = obj.debit ?? obj.montant_debit ?? 0;
    const rawCredit = obj.credit ?? obj.montant_credit ?? 0;
    const debit = Number(String(rawDebit === '' || rawDebit === null ? 0 : rawDebit).replace(',', '.'));
    const credit = Number(String(rawCredit === '' || rawCredit === null ? 0 : rawCredit).replace(',', '.'));

    if (!Number.isFinite(debit) || debit < 0 || !Number.isFinite(credit) || credit < 0) {
      return {
        ok: false,
        code: 'INVALID_AMOUNT',
        error: `Ligne ${i + 1} : débit et crédit doivent être des nombres positifs ou nuls.`,
      };
    }
    const dRounded = round2(debit);
    const cRounded = round2(credit);
    if (dRounded === 0 && cRounded === 0) {
      return {
        ok: false,
        code: 'ZERO_LINE',
        error: `Ligne ${i + 1} : saisissez un montant débit ou crédit strictement positif.`,
      };
    }

    const compte = obj.compte ?? obj.code_compte ?? obj.numero_compte ?? obj.account ?? null;
    const libelle = obj.libelle ?? obj.description ?? obj.designation ?? obj.notes ?? null;
    const dateVal = obj.date_ecriture ?? obj.date ?? null;

    lines.push({
      devise: currency,
      debit: dRounded,
      credit: cRounded,
      compte: compte !== null && compte !== undefined && String(compte).trim() ? String(compte).trim().slice(0, 80) : null,
      libelle: libelle !== null && libelle !== undefined && String(libelle).trim() ? String(libelle).trim().slice(0, 250) : null,
      date_ecriture: dateVal !== null && dateVal !== undefined && String(dateVal).trim() ? String(dateVal).trim().slice(0, 10) : null,
      raw: obj,
    });

    let bucket = byCurrency.get(currency);
    if (!bucket) {
      bucket = {
        currency,
        lineCount: 0,
        totalDebit: 0,
        totalCredit: 0,
        difference: 0,
        balanced: true,
      };
      byCurrency.set(currency, bucket);
    }
    bucket.lineCount += 1;
    bucket.totalDebit = round2(bucket.totalDebit + dRounded);
    bucket.totalCredit = round2(bucket.totalCredit + cRounded);
  }

  const summaries = Array.from(byCurrency.values()).sort((a, b) => a.currency.localeCompare(b.currency, 'fr'));
  const imbalanced: CurrencyBalanceSummary[] = [];
  for (const s of summaries) {
    s.difference = round2(s.totalDebit - s.totalCredit);
    s.balanced = Math.abs(s.difference) < 0.005;
    if (!s.balanced) imbalanced.push(s);
  }

  if (imbalanced.length > 0) {
    const detail = imbalanced
      .map(
        (s) =>
          `${s.currency} : débit ${s.totalDebit.toFixed(2)} ≠ crédit ${s.totalCredit.toFixed(2)} (écart ${s.difference > 0 ? '+' : ''}${s.difference.toFixed(2)})`
      )
      .join(' ; ');
    return {
      ok: false,
      code: 'UNBALANCED_ENTRY',
      error: `Pièce comptable refusée : total débit ≠ total crédit — ${detail}.`,
      balanceByCurrency: summaries,
    };
  }

  return { ok: true, lines, balanceByCurrency: summaries };
}

interface AccountingColumnMapping {
  pieceCol: ErpColumnMeta | null;
  dateCol: ErpColumnMeta | null;
  compteCol: ErpColumnMeta | null;
  libelleCol: ErpColumnMeta | null;
  debitCol: ErpColumnMeta | null;
  creditCol: ErpColumnMeta | null;
  currencyCol: ErpColumnMeta | null;
}

function resolveAccountingColumns(table: ErpTableMeta): AccountingColumnMapping {
  return {
    pieceCol: pickFirstExistingColumn(table, ['numero_piece', 'piece_id', 'reference_piece', 'piece', 'reference']),
    dateCol: pickFirstExistingColumn(table, ['date_ecriture', 'date', 'date_piece']),
    compteCol: pickFirstExistingColumn(table, ['compte', 'code_compte', 'numero_compte', 'account']),
    libelleCol: pickFirstExistingColumn(table, ['libelle', 'description', 'designation', 'notes']),
    debitCol: pickFirstExistingColumn(table, ['debit', 'montant_debit']),
    creditCol: pickFirstExistingColumn(table, ['credit', 'montant_credit']),
    currencyCol: pickFirstExistingColumn(table, ['devise', 'currency', 'monnaie', 'code_devise']),
  };
}

export interface AccountingListResponse {
  resource: 'ecritures_comptables';
  labelFr: string;
  table: string;
  columns: ReturnType<typeof serializeColumnsForClient>;
  columnMapping: {
    piece: string | null;
    date: string | null;
    compte: string | null;
    libelle: string | null;
    debit: string | null;
    credit: string | null;
    currency: string | null;
  };
  items: Array<Record<string, unknown>>;
  balanceByCurrency: CurrencyBalanceSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listAccountingEntries(
  claims: SessionTokenPayload,
  params: { q?: string; id?: string; page?: string | number; pageSize?: string | number } = {}
): Promise<ErpResult<AccountingListResponse>> {
  const resource = ERP_RESOURCES.ecritures_comptables;
  const perm = await checkErpPermission(claims, resource, 'read');
  if (!perm.ok) return perm;

  const conn = getDefaultAdapter();
  if (!conn) {
    return { ok: false, status: 503, code: 'DB_NOT_CONFIGURED', error: 'Base de données Neon non configurée (DATABASE_URL manquant).' };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    if (!table) {
      return { ok: false, status: 404, code: 'TABLE_NOT_FOUND', error: 'La table erp.ecritures est introuvable.' };
    }
    if (!hasRequiredColumns(table)) {
      return { ok: false, status: 500, code: 'INVALID_TABLE_STRUCTURE', error: `La table erp.${table.name} ne possède pas id et company_id.` };
    }

    const mapping = resolveAccountingColumns(table);
    const page = Math.min(10_000, Math.max(1, Math.trunc(Number(params.page) || 1)));
    const pageSize = Math.min(100, Math.max(1, Math.trunc(Number(params.pageSize) || 50)));
    const offset = (page - 1) * pageSize;

    const whereParts: string[] = [`${quoteIdent('company_id')} = $1`];
    const queryParams: unknown[] = [claims.companyId];

    if (params.id && String(params.id).trim()) {
      queryParams.push(String(params.id).trim());
      whereParts.push(`${quoteIdent('id')} = $${queryParams.length}`);
    }

    const q = (params.q || '').trim();
    if (q) {
      const textCols = table.columns.filter((c) => c.name !== 'company_id' && isTextColumn(c));
      if (textCols.length > 0) {
        queryParams.push(`%${q}%`);
        const pIdx = queryParams.length;
        whereParts.push(`(${textCols.map((c) => `COALESCE(${quoteIdent(c.name)}::text, '') ILIKE $${pIdx}`).join(' OR ')})`);
      }
    }

    const whereSql = whereParts.join(' AND ');
    const orderCol = table.columnMap.has('created_at') ? quoteIdent('created_at') : quoteIdent('id');
    const selectCols = table.columns
      .filter((c) => c.name !== 'company_id')
      .map((c) => quoteIdent(c.name))
      .join(', ');

    const countRows = await conn.adapter.query(
      `SELECT COUNT(*)::int AS total FROM "erp".${quoteIdent(table.name)} WHERE ${whereSql}`,
      queryParams
    );
    const total = Number(countRows[0]?.total || 0);

    const listParams = [...queryParams, pageSize, offset];
    const rows = await conn.adapter.query(
      `SELECT ${selectCols}
       FROM "erp".${quoteIdent(table.name)}
       WHERE ${whereSql}
       ORDER BY ${orderCol} DESC
       LIMIT $${listParams.length - 1}
       OFFSET $${listParams.length}`,
      listParams
    );

    const bucketMap = new Map<string, CurrencyBalanceSummary>();
    for (const row of rows) {
      const currency = mapping.currencyCol
        ? normalizeCurrency(row[mapping.currencyCol.name]) || 'Sans devise'
        : 'Sans devise';
      const debit = mapping.debitCol ? Number(row[mapping.debitCol.name]) || 0 : 0;
      const credit = mapping.creditCol ? Number(row[mapping.creditCol.name]) || 0 : 0;
      let b = bucketMap.get(currency);
      if (!b) {
        b = { currency, lineCount: 0, totalDebit: 0, totalCredit: 0, difference: 0, balanced: true };
        bucketMap.set(currency, b);
      }
      b.lineCount += 1;
      b.totalDebit = round2(b.totalDebit + debit);
      b.totalCredit = round2(b.totalCredit + credit);
    }
    const balanceByCurrency = Array.from(bucketMap.values())
      .map((b) => {
        const diff = round2(b.totalDebit - b.totalCredit);
        return { ...b, difference: diff, balanced: Math.abs(diff) < 0.005 };
      })
      .sort((a, b) => a.currency.localeCompare(b.currency, 'fr'));

    return {
      ok: true,
      status: 200,
      data: {
        resource: 'ecritures_comptables',
        labelFr: resource.labelFr,
        table: table.name,
        columns: serializeColumnsForClient(table),
        columnMapping: {
          piece: mapping.pieceCol?.name ?? null,
          date: mapping.dateCol?.name ?? null,
          compte: mapping.compteCol?.name ?? null,
          libelle: mapping.libelleCol?.name ?? null,
          debit: mapping.debitCol?.name ?? null,
          credit: mapping.creditCol?.name ?? null,
          currency: mapping.currencyCol?.name ?? null,
        },
        items: rows,
        balanceByCurrency,
        total,
        page,
        pageSize,
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function createAccountingPiece(
  claims: SessionTokenPayload,
  payload: Record<string, unknown>
): Promise<
  ErpResult<{
    resource: 'ecritures_comptables';
    table: string;
    pieceRef: string | null;
    items: Array<Record<string, unknown>>;
    balanceByCurrency: CurrencyBalanceSummary[];
  }>
> {
  const resource = ERP_RESOURCES.ecritures_comptables;
  const perm = await checkErpPermission(claims, resource, 'create');
  if (!perm.ok) return perm;

  // Support either `payload.lines` (multi-line piece) or a single entry object (which will be rejected unless balanced)
  const rawLines = Array.isArray(payload.lines)
    ? payload.lines
    : [payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data) ? payload.data : payload];

  const validated = validateAccountingBalanceByCurrency(rawLines);
  if (!validated.ok) {
    return { ok: false, status: 400, code: validated.code, error: validated.error };
  }

  const conn = getDefaultAdapter();
  if (!conn) {
    return { ok: false, status: 503, code: 'DB_NOT_CONFIGURED', error: 'Base de données Neon non configurée (DATABASE_URL manquant).' };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    const auditTable = tables.get('journal_audit');

    if (!table || !hasRequiredColumns(table)) {
      return { ok: false, status: table ? 500 : 404, code: 'TABLE_NOT_FOUND', error: 'Table erp.ecritures introuvable.' };
    }
    if (!auditTable) {
      return { ok: false, status: 503, code: 'AUDIT_TABLE_MISSING', error: 'Table erp.journal_audit introuvable. Écriture annulée.' };
    }

    const mapping = resolveAccountingColumns(table);
    if (!mapping.debitCol || !mapping.creditCol || !mapping.currencyCol) {
      return {
        ok: false,
        status: 500,
        code: 'ACCOUNTING_COLUMNS_MISSING',
        error: `La table erp.${table.name} doit contenir les colonnes débit, crédit et devise.`,
      };
    }

    const rawPiece =
      typeof payload.pieceRef === 'string' && payload.pieceRef.trim()
        ? payload.pieceRef.trim().slice(0, 80)
        : typeof payload.numero_piece === 'string' && payload.numero_piece.trim()
        ? payload.numero_piece.trim().slice(0, 80)
        : typeof payload.reference === 'string' && payload.reference.trim()
        ? payload.reference.trim().slice(0, 80)
        : `PC-${Date.now()}`;
    const pieceRef = mapping.pieceCol ? rawPiece : null;
    const defaultDate =
      typeof payload.date_ecriture === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(payload.date_ecriture.trim())
        ? payload.date_ecriture.trim()
        : new Date().toISOString().slice(0, 10);

    const idCol = table.columnMap.get('id')!;
    const queries: ErpQuerySpec[] = [];

    for (let i = 0; i < validated.lines.length; i += 1) {
      const line = validated.lines[i];
      const insertCols: string[] = [];
      const placeholders: string[] = [];
      const params: unknown[] = [];
      const used = new Set<string>();
      const push = (colName: string, value: unknown) => {
        if (used.has(colName) || !table.columnMap.has(colName)) return;
        used.add(colName);
        insertCols.push(quoteIdent(colName));
        params.push(value);
        placeholders.push(`$${params.length}`);
      };

      const gen = generateIdForColumn(idCol, 'ECR');
      if (!gen.auto) push('id', gen.value);
      push('company_id', claims.companyId);
      if (mapping.pieceCol && pieceRef) push(mapping.pieceCol.name, pieceRef);
      if (mapping.dateCol) push(mapping.dateCol.name, line.date_ecriture || defaultDate);
      if (mapping.compteCol && line.compte !== undefined) push(mapping.compteCol.name, line.compte);
      if (mapping.libelleCol && line.libelle !== undefined) push(mapping.libelleCol.name, line.libelle);
      push(mapping.currencyCol.name, line.devise);
      push(mapping.debitCol.name, line.debit);
      push(mapping.creditCol.name, line.credit);

      // Copy any extra real non-system columns present on line.raw
      for (const col of table.columns) {
        if (used.has(col.name) || ERP_SYSTEM_COLUMNS.has(col.name)) continue;
        if (!Object.prototype.hasOwnProperty.call(line.raw, col.name)) {
          if (!col.isNullable && !col.hasDefault && !col.isIdentity) {
            return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `Ligne ${i + 1} : le champ obligatoire « ${col.name} » est manquant.` };
          }
          continue;
        }
        const coerced = coerceColumnValue(col, line.raw[col.name]);
        if (!coerced.ok) {
          return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: `Ligne ${i + 1} : ${coerced.error}` };
        }
        push(col.name, coerced.value);
      }

      queries.push({
        text: `INSERT INTO "erp".${quoteIdent(table.name)} (${insertCols.join(', ')}) VALUES (${placeholders.join(', ')}) RETURNING *`,
        params,
      });
    }

    const summaryText = validated.balanceByCurrency
      .map((b) => `${b.currency} : ${b.totalDebit.toFixed(2)} / ${b.totalCredit.toFixed(2)}`)
      .join(' ; ');

    queries.push(
      buildAuditInsertQuery(
        auditTable,
        claims,
        resource,
        table.name,
        'create',
        pieceRef,
        `Pièce comptable équilibrée${pieceRef ? ` (${pieceRef})` : ''} — ${validated.lines.length} ligne(s) — ${summaryText}`,
        { pieceRef, lineCount: validated.lines.length, balanceByCurrency: validated.balanceByCurrency }
      )
    );

    const txResults = await conn.adapter.transaction(queries);
    const createdItems = validated.lines.map((_, idx) => stripCompanyId(txResults[idx]?.[0] || {}));

    return {
      ok: true,
      status: 201,
      data: {
        resource: 'ecritures_comptables',
        table: table.name,
        pieceRef,
        items: createdItems,
        balanceByCurrency: validated.balanceByCurrency,
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function deleteAccountingPiece(
  claims: SessionTokenPayload,
  rawId: unknown,
  pieceRefParam?: unknown
): Promise<ErpResult<{ resource: 'ecritures_comptables'; table: string; deletedCount: number; deletedRef: string }>> {
  const resource = ERP_RESOURCES.ecritures_comptables;
  const perm = await checkErpPermission(claims, resource, 'delete');
  if (!perm.ok) return perm;

  const pieceRef = typeof pieceRefParam === 'string' ? pieceRefParam.trim() : '';
  const id = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId).trim() : '';
  if (!pieceRef && !id) {
    return { ok: false, status: 400, code: 'ID_REQUIRED', error: 'Identifiant de pièce ou d’écriture requis.' };
  }

  const conn = getDefaultAdapter();
  if (!conn) {
    return { ok: false, status: 503, code: 'DB_NOT_CONFIGURED', error: 'Base de données Neon non configurée (DATABASE_URL manquant).' };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    const auditTable = tables.get('journal_audit');

    if (!table || !hasRequiredColumns(table)) {
      return { ok: false, status: 404, code: 'TABLE_NOT_FOUND', error: 'Table erp.ecritures introuvable.' };
    }
    if (!auditTable) {
      return { ok: false, status: 503, code: 'AUDIT_TABLE_MISSING', error: 'Table erp.journal_audit introuvable.' };
    }

    const mapping = resolveAccountingColumns(table);
    let targetPieceRef = pieceRef;

    if (!targetPieceRef && id && mapping.pieceCol) {
      const existing = await conn.adapter.query(
        `SELECT ${quoteIdent(mapping.pieceCol.name)} AS piece_ref FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
        [claims.companyId, id]
      );
      if (existing.length === 0) {
        return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Écriture introuvable dans votre entreprise.' };
      }
      targetPieceRef = String(existing[0]?.piece_ref ?? '').trim();
    }

    const usePieceDelete = Boolean(mapping.pieceCol && targetPieceRef);
    const deleteSpec: ErpQuerySpec = usePieceDelete
      ? {
          text: `DELETE FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent(mapping.pieceCol!.name)} = $2 RETURNING ${quoteIdent('id')}`,
          params: [claims.companyId, targetPieceRef],
        }
      : {
          text: `DELETE FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 RETURNING ${quoteIdent('id')}`,
          params: [claims.companyId, id],
        };

    const refLabel = usePieceDelete ? targetPieceRef : id;
    const auditSpec = buildAuditInsertQuery(
      auditTable,
      claims,
      resource,
      table.name,
      'delete',
      refLabel,
      `Suppression pièce comptable (${refLabel})`,
      { deletedRef: refLabel }
    );

    const txResults = await conn.adapter.transaction([deleteSpec, auditSpec]);
    const deletedCount = (txResults[0] || []).length;
    if (deletedCount === 0) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Écriture ou pièce introuvable dans votre entreprise.' };
    }

    return {
      ok: true,
      status: 200,
      data: { resource: 'ecritures_comptables', table: table.name, deletedCount, deletedRef: refLabel },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}
