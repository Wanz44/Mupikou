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
  type ErpResourceDefinition,
  type ErpResult,
  type ErpTableMeta,
} from './erpStore.ts';

export type ErpDocumentType = 'bon_commande' | 'commande' | 'facture';
export type ErpDocumentResourceKey = 'bons_commande' | 'commandes' | 'factures';

export const DOCUMENT_TYPE_BY_RESOURCE: Record<ErpDocumentResourceKey, ErpDocumentType> = {
  bons_commande: 'bon_commande',
  commandes: 'commande',
  factures: 'facture',
};

export function isDocumentResource(raw: unknown): raw is ErpDocumentResourceKey {
  return raw === 'bons_commande' || raw === 'commandes' || raw === 'factures';
}

export const SERVER_COMPUTED_TOTAL_COLUMNS = new Set([
  'sous_total',
  'sous_total_ht',
  'subtotal',
  'subtotal_ht',
  'total_ht',
  'montant_ht',
  'tva',
  'total_tva',
  'montant_tva',
  'taxe',
  'tax_amount',
  'total',
  'total_ttc',
  'montant_total',
  'montant_ttc',
  'grand_total',
]);

export interface NormalizedLineInput {
  reference?: string | null;
  designation?: string | null;
  unite?: string | null;
  quantite: number;
  prix_unitaire: number;
  tva: number;
  remise: number;
  raw: Record<string, unknown>;
}

export interface ComputedLineTotals {
  lineHt: number;
  lineTax: number;
  lineTtc: number;
}

export interface ComputedDocumentTotals {
  subtotalHt: number;
  taxAmount: number;
  totalTtc: number;
  lineCount: number;
}

export interface CurrencyTotalsSummary {
  currency: string;
  documentCount: number;
  totalHt: number;
  taxAmount: number;
  totalTtc: number;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function normalizeCurrencyCode(raw: unknown): string {
  if (typeof raw !== 'string') return 'Sans devise';
  const cleaned = raw.trim().toUpperCase();
  if (!cleaned) return 'Sans devise';
  return cleaned.slice(0, 12);
}

/**
 * Pure server-side line calculation. Never trusts client-provided totals.
 */
export function computeLineTotals(line: {
  quantite: number;
  prix_unitaire: number;
  tva?: number;
  remise?: number;
}): ComputedLineTotals {
  const qty = Math.max(0, Number(line.quantite) || 0);
  const pu = Math.max(0, Number(line.prix_unitaire) || 0);
  const taxRate = Math.max(0, Number(line.tva) || 0);
  const discount = Math.max(0, Number(line.remise) || 0);

  const gross = qty * pu;
  const lineHt = round2(Math.max(0, gross - discount));
  const lineTax = round2(lineHt * (taxRate / 100));
  const lineTtc = round2(lineHt + lineTax);
  return { lineHt, lineTax, lineTtc };
}

/**
 * Pure server-side document total calculation from lines.
 */
export function computeDocumentTotals(
  lines: ReadonlyArray<{ quantite: number; prix_unitaire: number; tva?: number; remise?: number }>
): ComputedDocumentTotals {
  let subtotalHt = 0;
  let taxAmount = 0;
  let totalTtc = 0;
  for (const line of lines) {
    const t = computeLineTotals(line);
    subtotalHt += t.lineHt;
    taxAmount += t.lineTax;
    totalTtc += t.lineTtc;
  }
  return {
    subtotalHt: round2(subtotalHt),
    taxAmount: round2(taxAmount),
    totalTtc: round2(totalTtc),
    lineCount: lines.length,
  };
}

/**
 * Groups document totals strictly per currency code. Never sums different currencies together.
 */
export function groupDocumentTotalsByCurrency(
  docs: ReadonlyArray<{ currency: string; subtotalHt: number; taxAmount: number; totalTtc: number }>
): CurrencyTotalsSummary[] {
  const map = new Map<string, CurrencyTotalsSummary>();
  for (const doc of docs) {
    const currency = normalizeCurrencyCode(doc.currency);
    let entry = map.get(currency);
    if (!entry) {
      entry = {
        currency,
        documentCount: 0,
        totalHt: 0,
        taxAmount: 0,
        totalTtc: 0,
      };
      map.set(currency, entry);
    }
    entry.documentCount += 1;
    entry.totalHt = round2(entry.totalHt + (Number(doc.subtotalHt) || 0));
    entry.taxAmount = round2(entry.taxAmount + (Number(doc.taxAmount) || 0));
    entry.totalTtc = round2(entry.totalTtc + (Number(doc.totalTtc) || 0));
  }
  return Array.from(map.values()).sort((a, b) => a.currency.localeCompare(b.currency, 'fr'));
}

interface LinesColumnMapping {
  documentTypeCol: ErpColumnMeta;
  documentIdCol: ErpColumnMeta;
  qtyCol: ErpColumnMeta | null;
  unitPriceCol: ErpColumnMeta | null;
  taxCol: ErpColumnMeta | null;
  discountCol: ErpColumnMeta | null;
  lineTotalCol: ErpColumnMeta | null;
  lineTaxAmountCol: ErpColumnMeta | null;
  lineTtcCol: ErpColumnMeta | null;
  refCol: ErpColumnMeta | null;
  descCol: ErpColumnMeta | null;
  unitCol: ErpColumnMeta | null;
}

function resolveLinesColumns(table: ErpTableMeta): LinesColumnMapping | null {
  const documentTypeCol = pickFirstExistingColumn(table, ['document_type', 'type_document', 'doc_type']);
  const documentIdCol = pickFirstExistingColumn(table, ['document_id', 'id_document', 'parent_id', 'doc_id']);
  if (!documentTypeCol || !documentIdCol) return null;
  return {
    documentTypeCol,
    documentIdCol,
    qtyCol: pickFirstExistingColumn(table, ['quantite', 'qty', 'quantity', 'qte']),
    unitPriceCol: pickFirstExistingColumn(table, ['prix_unitaire', 'prix', 'unit_price', 'tarif', 'pu', 'montant_unitaire']),
    taxCol: pickFirstExistingColumn(table, ['tva', 'taux_tva', 'tax_rate', 'taux_taxe', 'taxe']),
    discountCol: pickFirstExistingColumn(table, ['remise', 'discount', 'montant_remise']),
    lineTotalCol: pickFirstExistingColumn(table, ['total_ligne', 'montant_ht', 'sous_total', 'total_ht', 'total', 'montant']),
    lineTaxAmountCol: pickFirstExistingColumn(table, ['montant_tva', 'tax_amount', 'total_tva']),
    lineTtcCol: pickFirstExistingColumn(table, ['total_ttc', 'montant_ttc']),
    refCol: pickFirstExistingColumn(table, ['reference', 'article_ref', 'ref_article', 'sku', 'code_article']),
    descCol: pickFirstExistingColumn(table, ['designation', 'description', 'libelle', 'nom', 'produit', 'article']),
    unitCol: pickFirstExistingColumn(table, ['unite', 'unit']),
  };
}

function readNumberFromRow(row: Record<string, unknown>, col: ErpColumnMeta | null): number {
  if (!col) return 0;
  const val = Number(row[col.name]);
  return Number.isFinite(val) ? val : 0;
}

function readLineNumbers(
  row: Record<string, unknown>,
  cols: LinesColumnMapping
): { quantite: number; prix_unitaire: number; tva: number; remise: number } {
  return {
    quantite: readNumberFromRow(row, cols.qtyCol),
    prix_unitaire: readNumberFromRow(row, cols.unitPriceCol),
    tva: readNumberFromRow(row, cols.taxCol),
    remise: readNumberFromRow(row, cols.discountCol),
  };
}

function detectCurrencyColumn(table: ErpTableMeta): ErpColumnMeta | null {
  return pickFirstExistingColumn(table, ['devise', 'currency', 'monnaie', 'code_devise']);
}

function detectStatusColumn(table: ErpTableMeta): ErpColumnMeta | null {
  return pickFirstExistingColumn(table, ['statut', 'status', 'etat']);
}

function detectNumberColumn(table: ErpTableMeta): ErpColumnMeta | null {
  return pickFirstExistingColumn(table, ['numero', 'reference', 'code', 'num_document']);
}

function applyComputedTotalsToHeaderMap(
  headerTable: ErpTableMeta,
  totals: ComputedDocumentTotals,
  setField: (col: ErpColumnMeta, value: unknown) => void
): void {
  const htCol = pickFirstExistingColumn(headerTable, ['sous_total', 'sous_total_ht', 'subtotal', 'subtotal_ht', 'total_ht', 'montant_ht']);
  const taxCol = pickFirstExistingColumn(headerTable, ['montant_tva', 'total_tva', 'tax_amount', 'tva']);
  const ttcCol = pickFirstExistingColumn(headerTable, ['total_ttc', 'montant_ttc', 'montant_total', 'grand_total', 'total']);
  if (htCol) setField(htCol, totals.subtotalHt);
  if (taxCol) setField(taxCol, totals.taxAmount);
  if (ttcCol && ttcCol.name !== htCol?.name) setField(ttcCol, totals.totalTtc);
}

function normalizeIncomingLines(
  rawLines: unknown,
  cols: LinesColumnMapping
): { ok: true; lines: NormalizedLineInput[] } | { ok: false; error: string } {
  if (!Array.isArray(rawLines)) {
    return { ok: false, error: 'La liste des lignes doit être un tableau.' };
  }
  const normalized: NormalizedLineInput[] = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const entry = rawLines[i];
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      return { ok: false, error: `Ligne ${i + 1} invalide.` };
    }
    const obj = entry as Record<string, unknown>;
    const rawQty =
      obj.quantite ?? obj.qty ?? obj.quantity ?? obj.qte ?? (cols.qtyCol ? obj[cols.qtyCol.name] : undefined);
    const qty = Number(String(rawQty ?? '').replace(',', '.'));
    if (!Number.isFinite(qty) || qty <= 0) {
      return { ok: false, error: `Ligne ${i + 1} : la quantité doit être strictement positive.` };
    }

    const rawPu =
      obj.prix_unitaire ?? obj.prix ?? obj.unit_price ?? obj.tarif ?? obj.pu ?? (cols.unitPriceCol ? obj[cols.unitPriceCol.name] : 0);
    const pu = Number(String(rawPu ?? 0).replace(',', '.'));
    if (!Number.isFinite(pu) || pu < 0) {
      return { ok: false, error: `Ligne ${i + 1} : le prix unitaire doit être positif ou nul.` };
    }

    const rawTax = obj.tva ?? obj.taux_tva ?? obj.tax_rate ?? obj.taxe ?? (cols.taxCol ? obj[cols.taxCol.name] : 0);
    const tax = Number(String(rawTax ?? 0).replace(',', '.'));
    if (!Number.isFinite(tax) || tax < 0 || tax > 100) {
      return { ok: false, error: `Ligne ${i + 1} : le taux de TVA doit être compris entre 0 et 100.` };
    }

    const rawDisc = obj.remise ?? obj.discount ?? (cols.discountCol ? obj[cols.discountCol.name] : 0);
    const disc = Number(String(rawDisc ?? 0).replace(',', '.'));
    if (!Number.isFinite(disc) || disc < 0) {
      return { ok: false, error: `Ligne ${i + 1} : la remise doit être positive ou nulle.` };
    }

    const ref = obj.reference ?? obj.article_ref ?? obj.ref_article ?? obj.sku ?? null;
    const desc = obj.designation ?? obj.description ?? obj.libelle ?? obj.nom ?? null;
    const unit = obj.unite ?? obj.unit ?? null;

    normalized.push({
      reference: ref !== null && ref !== undefined && String(ref).trim() ? String(ref).trim().slice(0, 120) : null,
      designation: desc !== null && desc !== undefined && String(desc).trim() ? String(desc).trim().slice(0, 250) : null,
      unite: unit !== null && unit !== undefined && String(unit).trim() ? String(unit).trim().slice(0, 40) : null,
      quantite: qty,
      prix_unitaire: pu,
      tva: tax,
      remise: disc,
      raw: obj,
    });
  }
  return { ok: true, lines: normalized };
}

function buildDocumentLineSpec(
  linesTable: ErpTableMeta,
  cols: LinesColumnMapping,
  companyId: string,
  documentType: ErpDocumentType,
  line: NormalizedLineInput,
  lineIndex: number
): { ok: true; spec: AtomicLineInsertSpec } | { ok: false; error: string } {
  const computed = computeLineTotals(line);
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
    const gen = generateIdForColumn(idCol, 'LIG');
    if (!gen.auto) push('id', gen.value);
  }
  push('company_id', companyId);
  push(cols.documentTypeCol.name, documentType);
  used.add(cols.documentIdCol.name);
  if (cols.refCol && line.reference !== undefined) push(cols.refCol.name, line.reference);
  if (cols.descCol && line.designation !== undefined) push(cols.descCol.name, line.designation);
  if (cols.unitCol && line.unite !== undefined) push(cols.unitCol.name, line.unite);
  if (cols.qtyCol) push(cols.qtyCol.name, line.quantite);
  if (cols.unitPriceCol) push(cols.unitPriceCol.name, line.prix_unitaire);
  if (cols.taxCol) push(cols.taxCol.name, line.tva);
  if (cols.discountCol) push(cols.discountCol.name, line.remise);
  if (cols.lineTotalCol) push(cols.lineTotalCol.name, computed.lineHt);
  if (cols.lineTaxAmountCol) push(cols.lineTaxAmountCol.name, computed.lineTax);
  if (cols.lineTtcCol) push(cols.lineTtcCol.name, computed.lineTtc);

  // Copy and validate any additional real non-system, non-computed columns supplied on line.raw
  for (const col of linesTable.columns) {
    if (used.has(col.name) || ERP_SYSTEM_COLUMNS.has(col.name) || SERVER_COMPUTED_TOTAL_COLUMNS.has(col.name)) continue;
    if (!Object.prototype.hasOwnProperty.call(line.raw, col.name)) continue;
    const coerced = coerceColumnValue(col, line.raw[col.name]);
    if (!coerced.ok) {
      return { ok: false, error: `Ligne ${lineIndex + 1} : ${coerced.error}` };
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

function buildLineInsertQuery(
  linesTable: ErpTableMeta,
  cols: LinesColumnMapping,
  companyId: string,
  documentType: ErpDocumentType,
  documentId: string,
  line: NormalizedLineInput
): ErpQuerySpec {
  const computed = computeLineTotals(line);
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
    const gen = generateIdForColumn(idCol, 'LIG');
    if (!gen.auto) push('id', gen.value);
  }
  push('company_id', companyId);
  push(cols.documentTypeCol.name, documentType);
  push(cols.documentIdCol.name, documentId);
  if (cols.refCol && line.reference !== undefined) push(cols.refCol.name, line.reference);
  if (cols.descCol && line.designation !== undefined) push(cols.descCol.name, line.designation);
  if (cols.unitCol && line.unite !== undefined) push(cols.unitCol.name, line.unite);
  if (cols.qtyCol) push(cols.qtyCol.name, line.quantite);
  if (cols.unitPriceCol) push(cols.unitPriceCol.name, line.prix_unitaire);
  if (cols.taxCol) push(cols.taxCol.name, line.tva);
  if (cols.discountCol) push(cols.discountCol.name, line.remise);
  if (cols.lineTotalCol) push(cols.lineTotalCol.name, computed.lineHt);
  if (cols.lineTaxAmountCol) push(cols.lineTaxAmountCol.name, computed.lineTax);
  if (cols.lineTtcCol) push(cols.lineTtcCol.name, computed.lineTtc);

  // Copy any additional real non-system, non-computed columns supplied on line.raw
  for (const col of linesTable.columns) {
    if (used.has(col.name) || ERP_SYSTEM_COLUMNS.has(col.name) || SERVER_COMPUTED_TOTAL_COLUMNS.has(col.name)) continue;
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

function isStatusReceived(value: unknown): boolean {
  const s = String(value || '').trim().toLowerCase();
  return s === 'recu' || s === 'reçu' || s === 'received' || s === 'livre' || s === 'livré' || s === 'receptionne' || s === 'réceptionné';
}

function isStatusRefunded(value: unknown): boolean {
  const s = String(value || '').trim().toLowerCase();
  return s === 'rembourse' || s === 'remboursé' || s === 'refunded' || s === 'remboursement';
}

function buildPoMovementTag(poId: string): string {
  return `[PO:${poId}]`;
}

export interface ErpDocumentListItem extends Record<string, unknown> {
  lines: Array<Record<string, unknown>>;
  _computed: {
    currency: string;
    subtotalHt: number;
    taxAmount: number;
    totalTtc: number;
    lineCount: number;
    received?: boolean;
    refunded?: boolean;
  };
}

export interface ErpDocumentListResponse {
  resource: ErpDocumentResourceKey;
  documentType: ErpDocumentType;
  labelFr: string;
  table: string;
  hasLinesTable: boolean;
  currencyColumn: string | null;
  statusColumn: string | null;
  readOnly: boolean;
  columns: ReturnType<typeof serializeColumnsForClient>;
  items: ErpDocumentListItem[];
  totalsByCurrency: CurrencyTotalsSummary[];
  total: number;
  page: number;
  pageSize: number;
}

export async function listErpDocuments(
  claims: SessionTokenPayload,
  resourceKey: ErpDocumentResourceKey,
  params: { q?: string; id?: string; page?: string | number; pageSize?: string | number } = {},
  options: { refundedOnly?: boolean } = {}
): Promise<ErpResult<ErpDocumentListResponse>> {
  const resource = ERP_RESOURCES[resourceKey];
  const documentType = DOCUMENT_TYPE_BY_RESOURCE[resourceKey];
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
      return {
        ok: false,
        status: 404,
        code: 'TABLE_NOT_FOUND',
        error: `La table correspondant à « ${resource.labelFr} » est introuvable dans le schéma "erp".`,
      };
    }
    if (!hasRequiredColumns(table)) {
      return {
        ok: false,
        status: 500,
        code: 'INVALID_TABLE_STRUCTURE',
        error: `La table erp.${table.name} ne possède pas les colonnes requises (id, company_id).`,
      };
    }

    const currencyCol = detectCurrencyColumn(table);
    const statusCol = detectStatusColumn(table);
    const receivedFlagCol = pickFirstExistingColumn(table, ['recu', 'est_recu', 'receptionne']);
    const receivedAtCol = pickFirstExistingColumn(table, ['recu_le', 'date_reception', 'received_at']);
    const refundedFlagCol = pickFirstExistingColumn(table, ['rembourse', 'est_rembourse', 'refunded']);

    const page = Math.min(10_000, Math.max(1, Math.trunc(Number(params.page) || 1)));
    const pageSize = Math.min(100, Math.max(1, Math.trunc(Number(params.pageSize) || 25)));
    const offset = (page - 1) * pageSize;

    const whereParts: string[] = [`${quoteIdent('company_id')} = $1`];
    const queryParams: unknown[] = [claims.companyId];

    if (params.id && String(params.id).trim()) {
      queryParams.push(String(params.id).trim());
      whereParts.push(`${quoteIdent('id')} = $${queryParams.length}`);
    }

    if (options.refundedOnly) {
      const conds: string[] = [];
      if (statusCol) {
        conds.push(`LOWER(COALESCE(${quoteIdent(statusCol.name)}::text, '')) IN ('rembourse', 'remboursé', 'refunded', 'remboursement')`);
      }
      if (refundedFlagCol && isBooleanColumn(refundedFlagCol)) {
        conds.push(`COALESCE(${quoteIdent(refundedFlagCol.name)}, false) = true`);
      }
      if (conds.length === 0) {
        return {
          ok: true,
          status: 200,
          data: {
            resource: resourceKey,
            documentType,
            labelFr: resource.labelFr,
            table: table.name,
            hasLinesTable: Boolean(tables.get('lignes')),
            currencyColumn: currencyCol?.name ?? null,
            statusColumn: statusCol?.name ?? null,
            readOnly: false,
            columns: serializeColumnsForClient(table),
            items: [],
            totalsByCurrency: [],
            total: 0,
            page,
            pageSize,
          },
        };
      }
      whereParts.push(`(${conds.join(' OR ')})`);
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
    const linesCols = linesTable && hasRequiredColumns(linesTable) ? resolveLinesColumns(linesTable) : null;
    const linesByDocId = new Map<string, Array<Record<string, unknown>>>();

    if (linesTable && linesCols && headerRows.length > 0) {
      const lineRows = await conn.adapter.query(
        `SELECT *
         FROM "erp".${quoteIdent(linesTable.name)}
         WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent(linesCols.documentTypeCol.name)} = $2`,
        [claims.companyId, documentType]
      );
      for (const lr of lineRows) {
        const docId = String(lr[linesCols.documentIdCol.name] ?? '');
        if (!docId) continue;
        let arr = linesByDocId.get(docId);
        if (!arr) {
          arr = [];
          linesByDocId.set(docId, arr);
        }
        arr.push(stripCompanyId(lr));
      }
    }

    const items: ErpDocumentListItem[] = headerRows.map((row) => {
      const idStr = String(row.id ?? '');
      const docLines = linesByDocId.get(idStr) || [];
      const computed =
        linesCols && docLines.length > 0
          ? computeDocumentTotals(docLines.map((l) => readLineNumbers(l, linesCols)))
          : { subtotalHt: 0, taxAmount: 0, totalTtc: 0, lineCount: 0 };

      const currency = currencyCol ? normalizeCurrencyCode(row[currencyCol.name]) : 'Sans devise';
      const received =
        (statusCol && isStatusReceived(row[statusCol.name])) ||
        Boolean(receivedFlagCol && row[receivedFlagCol.name]) ||
        Boolean(receivedAtCol && row[receivedAtCol.name]);
      const refunded =
        (statusCol && isStatusRefunded(row[statusCol.name])) ||
        Boolean(refundedFlagCol && row[refundedFlagCol.name]);

      return {
        ...row,
        lines: docLines,
        _computed: {
          currency,
          ...computed,
          received,
          refunded,
        },
      };
    });

    const totalsByCurrency = groupDocumentTotalsByCurrency(
      items.map((item) => ({
        currency: item._computed.currency,
        subtotalHt: item._computed.subtotalHt,
        taxAmount: item._computed.taxAmount,
        totalTtc: item._computed.totalTtc,
      }))
    );

    return {
      ok: true,
      status: 200,
      data: {
        resource: resourceKey,
        documentType,
        labelFr: resource.labelFr,
        table: table.name,
        hasLinesTable: Boolean(linesTable && linesCols),
        currencyColumn: currencyCol?.name ?? null,
        statusColumn: statusCol?.name ?? null,
        readOnly: false,
        columns: serializeColumnsForClient(table).map((c) => ({
          ...c,
          editable: c.editable && !SERVER_COMPUTED_TOTAL_COLUMNS.has(c.name),
        })),
        items,
        totalsByCurrency,
        total,
        page,
        pageSize,
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function createErpDocument(
  claims: SessionTokenPayload,
  resourceKey: ErpDocumentResourceKey,
  payload: Record<string, unknown>
): Promise<ErpResult<{ resource: ErpDocumentResourceKey; table: string; item: ErpDocumentListItem }>> {
  const resource = ERP_RESOURCES[resourceKey];
  const documentType = DOCUMENT_TYPE_BY_RESOURCE[resourceKey];
  const perm = await checkErpPermission(claims, resource, 'create');
  if (!perm.ok) return perm;

  const conn = getDefaultAdapter();
  if (!conn) {
    return { ok: false, status: 503, code: 'DB_NOT_CONFIGURED', error: 'Base de données Neon non configurée (DATABASE_URL manquant).' };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const table = resolveTableForResource(tables, resource);
    if (!table || !hasRequiredColumns(table)) {
      return {
        ok: false,
        status: table ? 500 : 404,
        code: table ? 'INVALID_TABLE_STRUCTURE' : 'TABLE_NOT_FOUND',
        error: `La table correspondant à « ${resource.labelFr} » est indisponible dans le schéma "erp".`,
      };
    }

    const auditTable = tables.get('journal_audit');
    if (!auditTable) {
      return {
        ok: false,
        status: 503,
        code: 'AUDIT_TABLE_MISSING',
        error: 'La table erp.journal_audit est introuvable. Écriture annulée.',
      };
    }

    const linesTable = tables.get('lignes') || null;
    const linesCols = linesTable && hasRequiredColumns(linesTable) ? resolveLinesColumns(linesTable) : null;
    if (!linesTable || !linesCols) {
      return {
        ok: false,
        status: 503,
        code: 'LINES_TABLE_MISSING',
        error: 'La table erp.lignes est introuvable ou ne contient pas document_type / document_id.',
      };
    }

    const rawLines = payload.lines ?? [];
    const parsedLines = normalizeIncomingLines(rawLines, linesCols);
    if (!parsedLines.ok) {
      return { ok: false, status: 400, code: 'INVALID_LINES', error: parsedLines.error };
    }
    const computed = computeDocumentTotals(parsedLines.lines);

    const rawFields =
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : payload;

    const currencyCol = detectCurrencyColumn(table);
    const headerValues = new Map<string, unknown>();

    for (const col of table.columns) {
      if (ERP_SYSTEM_COLUMNS.has(col.name) || SERVER_COMPUTED_TOTAL_COLUMNS.has(col.name)) continue;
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
      headerValues.set(col.name, col.name === currencyCol?.name ? normalizeCurrencyCode(coerced.value) : coerced.value);
    }

    // Require currency whenever the header table exposes a currency column
    if (currencyCol) {
      const curVal = String(headerValues.get(currencyCol.name) || '').trim();
      if (!curVal || curVal === 'SANS DEVISE') {
        return { ok: false, status: 400, code: 'CURRENCY_REQUIRED', error: 'La devise est obligatoire.' };
      }
    }

    // Override any total columns strictly with server-calculated totals from erp.lignes
    applyComputedTotalsToHeaderMap(table, computed, (col, value) => {
      headerValues.set(col.name, value);
    });

    const idCol = table.columnMap.get('id')!;
    const generated = generateIdForColumn(idCol, documentType.slice(0, 3).toUpperCase());
    const currencyDisplay = currencyCol ? normalizeCurrencyCode(headerValues.get(currencyCol.name)) : 'Sans devise';

    const headerRawCols: string[] = [];
    const headerParams: unknown[] = [];
    const pushHeader = (colName: string, value: unknown) => {
      headerRawCols.push(colName);
      headerParams.push(value);
    };
    if (!generated.auto) {
      pushHeader('id', generated.value);
    }
    pushHeader('company_id', claims.companyId);
    for (const [k, v] of headerValues.entries()) {
      pushHeader(k, v);
    }

    // Validate all lines (including extra real columns on erp.lignes) before hitting the DB
    const lineSpecs: AtomicLineInsertSpec[] = [];
    for (let idx = 0; idx < parsedLines.lines.length; idx += 1) {
      const built = buildDocumentLineSpec(linesTable, linesCols, claims.companyId, documentType, parsedLines.lines[idx], idx);
      if (!built.ok) {
        return { ok: false, status: 400, code: 'INVALID_LINES', error: built.error };
      }
      lineSpecs.push(built.spec);
    }

    let createdHeader: Record<string, unknown> | undefined;
    let createdLines: Array<Record<string, unknown>> = [];

    if (generated.auto) {
      // Single atomic writable CTE: Neon generates doc.id (identity/default) and every line + audit references doc.id
      const cteSpec = buildAtomicDocWithLinesCte({
        headerTable: table,
        headerCols: headerRawCols,
        headerParams,
        linesTable,
        lines: lineSpecs,
        auditTable,
        claims,
        resource,
        auditSummary: `Création ${resource.labelFr} — Total TTC : ${computed.totalTtc} ${currencyDisplay} (${computed.lineCount} ligne(s))`,
        auditDetails: {
          currency: currencyDisplay,
          subtotalHt: computed.subtotalHt,
          taxAmount: computed.taxAmount,
          totalTtc: computed.totalTtc,
          lineCount: computed.lineCount,
        },
      });
      const cteRows = await conn.adapter.query(cteSpec.text, cteSpec.params);
      const parsedCte = parseAtomicDocWithLinesRow(cteRows[0]);
      if (!parsedCte.doc) {
        return { ok: false, status: 500, code: 'CREATE_FAILED', error: 'Création non confirmée par la base de données.' };
      }
      createdHeader = parsedCte.doc;
      createdLines = parsedCte.lines.map((row) => stripCompanyId(row));
    } else {
      const docId = generated.value;
      const insertCols = headerRawCols.map((c) => quoteIdent(c));
      const insertPlaceholders = headerRawCols.map((_, idx) => `$${idx + 1}`);
      const queries: ErpQuerySpec[] = [
        {
          text: `INSERT INTO "erp".${quoteIdent(table.name)} (${insertCols.join(', ')}) VALUES (${insertPlaceholders.join(', ')}) RETURNING *`,
          params: headerParams,
        },
      ];
      for (const line of parsedLines.lines) {
        queries.push(buildLineInsertQuery(linesTable, linesCols, claims.companyId, documentType, docId, line));
      }
      queries.push(
        buildAuditInsertQuery(
          auditTable,
          claims,
          resource,
          table.name,
          'create',
          docId,
          `Création ${resource.labelFr} (${docId}) — Total TTC : ${computed.totalTtc} ${currencyDisplay} (${computed.lineCount} ligne(s))`,
          {
            currency: currencyDisplay,
            subtotalHt: computed.subtotalHt,
            taxAmount: computed.taxAmount,
            totalTtc: computed.totalTtc,
            lineCount: computed.lineCount,
          }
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
        resource: resourceKey,
        table: table.name,
        item: {
          ...stripCompanyId(createdHeader),
          lines: createdLines,
          _computed: {
            currency: currencyDisplay,
            ...computed,
          },
        },
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function updateErpDocument(
  claims: SessionTokenPayload,
  resourceKey: ErpDocumentResourceKey,
  rawId: unknown,
  payload: Record<string, unknown>
): Promise<ErpResult<{ resource: ErpDocumentResourceKey; table: string; item: ErpDocumentListItem }>> {
  const resource = ERP_RESOURCES[resourceKey];
  const documentType = DOCUMENT_TYPE_BY_RESOURCE[resourceKey];
  const perm = await checkErpPermission(claims, resource, 'update');
  if (!perm.ok) return perm;

  const id = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId).trim() : '';
  if (!id) {
    return { ok: false, status: 400, code: 'ID_REQUIRED', error: 'Identifiant requis pour la modification.' };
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
    const linesCols = linesTable && hasRequiredColumns(linesTable) ? resolveLinesColumns(linesTable) : null;

    if (!table || !hasRequiredColumns(table)) {
      return { ok: false, status: 404, code: 'TABLE_NOT_FOUND', error: `Table introuvable pour « ${resource.labelFr} ».` };
    }
    if (!auditTable) {
      return { ok: false, status: 503, code: 'AUDIT_TABLE_MISSING', error: 'La table erp.journal_audit est introuvable.' };
    }
    if (!linesTable || !linesCols) {
      return { ok: false, status: 503, code: 'LINES_TABLE_MISSING', error: 'La table erp.lignes est introuvable.' };
    }

    const existingRows = await conn.adapter.query(
      `SELECT * FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
      [claims.companyId, id]
    );
    if (existingRows.length === 0) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Document introuvable dans votre entreprise.' };
    }
    const existingRow = existingRows[0];

    const replacingLines = Object.prototype.hasOwnProperty.call(payload, 'lines');
    let parsedLinesList: NormalizedLineInput[] | null = null;
    if (replacingLines) {
      const parsedLines = normalizeIncomingLines(payload.lines, linesCols);
      if (!parsedLines.ok) {
        return { ok: false, status: 400, code: 'INVALID_LINES', error: parsedLines.error };
      }
      parsedLinesList = parsedLines.lines;
    }

    let computed: ComputedDocumentTotals;
    if (parsedLinesList !== null) {
      computed = computeDocumentTotals(parsedLinesList);
    } else {
      const existingLines = await conn.adapter.query(
        `SELECT * FROM "erp".${quoteIdent(linesTable.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent(linesCols.documentTypeCol.name)} = $2 AND ${quoteIdent(linesCols.documentIdCol.name)} = $3`,
        [claims.companyId, documentType, id]
      );
      computed = computeDocumentTotals(existingLines.map((l) => readLineNumbers(l, linesCols)));
    }

    const rawFields =
      payload.data && typeof payload.data === 'object' && !Array.isArray(payload.data)
        ? (payload.data as Record<string, unknown>)
        : payload;

    const currencyCol = detectCurrencyColumn(table);
    const updateValues = new Map<string, unknown>();

    for (const col of table.columns) {
      if (ERP_SYSTEM_COLUMNS.has(col.name) || SERVER_COMPUTED_TOTAL_COLUMNS.has(col.name)) continue;
      if (!Object.prototype.hasOwnProperty.call(rawFields, col.name)) continue;
      const coerced = coerceColumnValue(col, rawFields[col.name]);
      if (!coerced.ok) {
        return { ok: false, status: 400, code: 'VALIDATION_ERROR', error: coerced.error };
      }
      updateValues.set(col.name, col.name === currencyCol?.name ? normalizeCurrencyCode(coerced.value) : coerced.value);
    }

    applyComputedTotalsToHeaderMap(table, computed, (col, value) => {
      updateValues.set(col.name, value);
    });

    const setParts: string[] = [];
    const updateParams: unknown[] = [];
    for (const [k, v] of updateValues.entries()) {
      updateParams.push(v);
      setParts.push(`${quoteIdent(k)} = $${updateParams.length}`);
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
        params: [claims.companyId, documentType, id],
      });
      for (const line of parsedLinesList) {
        queries.push(buildLineInsertQuery(linesTable, linesCols, claims.companyId, documentType, id, line));
      }
    }

    const currencyDisplay = currencyCol
      ? normalizeCurrencyCode(updateValues.get(currencyCol.name) ?? existingRow[currencyCol.name])
      : 'Sans devise';

    queries.push(
      buildAuditInsertQuery(
        auditTable,
        claims,
        resource,
        table.name,
        'update',
        id,
        `Modification ${resource.labelFr} (${id}) — Total TTC : ${computed.totalTtc} ${currencyDisplay}`,
        {
          currency: currencyDisplay,
          subtotalHt: computed.subtotalHt,
          taxAmount: computed.taxAmount,
          totalTtc: computed.totalTtc,
          lineCount: computed.lineCount,
        }
      )
    );

    const txResults = await conn.adapter.transaction(queries);
    const updatedHeader = txResults[0]?.[0];
    if (!updatedHeader) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Document introuvable dans votre entreprise.' };
    }

    const returnedLines =
      parsedLinesList !== null
        ? parsedLinesList.map((_, idx) => stripCompanyId(txResults[2 + idx]?.[0] || {}))
        : (
            await conn.adapter.query(
              `SELECT * FROM "erp".${quoteIdent(linesTable.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent(linesCols.documentTypeCol.name)} = $2 AND ${quoteIdent(linesCols.documentIdCol.name)} = $3`,
              [claims.companyId, documentType, id]
            )
          ).map(stripCompanyId);

    return {
      ok: true,
      status: 200,
      data: {
        resource: resourceKey,
        table: table.name,
        item: {
          ...stripCompanyId(updatedHeader),
          lines: returnedLines,
          _computed: {
            currency: currencyDisplay,
            ...computed,
          },
        },
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

export async function deleteErpDocument(
  claims: SessionTokenPayload,
  resourceKey: ErpDocumentResourceKey,
  rawId: unknown
): Promise<ErpResult<{ resource: ErpDocumentResourceKey; table: string; deletedId: string }>> {
  const resource = ERP_RESOURCES[resourceKey];
  const documentType = DOCUMENT_TYPE_BY_RESOURCE[resourceKey];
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
    const linesCols = linesTable && hasRequiredColumns(linesTable) ? resolveLinesColumns(linesTable) : null;

    if (!table || !hasRequiredColumns(table)) {
      return { ok: false, status: 404, code: 'TABLE_NOT_FOUND', error: `Table introuvable pour « ${resource.labelFr} ».` };
    }
    if (!auditTable) {
      return { ok: false, status: 503, code: 'AUDIT_TABLE_MISSING', error: 'La table erp.journal_audit est introuvable.' };
    }

    const existingRows = await conn.adapter.query(
      `SELECT ${quoteIdent('id')} FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
      [claims.companyId, id]
    );
    if (existingRows.length === 0) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Document introuvable dans votre entreprise.' };
    }

    const queries: ErpQuerySpec[] = [];
    if (linesTable && linesCols) {
      queries.push({
        text: `DELETE FROM "erp".${quoteIdent(linesTable.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent(linesCols.documentTypeCol.name)} = $2 AND ${quoteIdent(linesCols.documentIdCol.name)} = $3`,
        params: [claims.companyId, documentType, id],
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
        `Suppression ${resource.labelFr} (${id}) et de ses lignes`,
        { deletedId: id }
      )
    );

    const txResults = await conn.adapter.transaction(queries);
    const deleteIdx = linesTable && linesCols ? 1 : 0;
    const deleted = txResults[deleteIdx]?.[0];
    if (!deleted) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Document introuvable dans votre entreprise.' };
    }

    return {
      ok: true,
      status: 200,
      data: { resource: resourceKey, table: table.name, deletedId: String(deleted.id) },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

/**
 * Receives a purchase order idempotently: creates stock.mouvements entry lines EXACTLY ONCE
 * inside a single atomic transaction with PO status update and erp.journal_audit log.
 */
export async function receivePurchaseOrder(
  claims: SessionTokenPayload,
  rawId: unknown,
  payload: Record<string, unknown> = {}
): Promise<
  ErpResult<{
    poId: string;
    movementsCreated: number;
    references: string[];
    alreadyReceived: false;
  }>
> {
  const poResource = ERP_RESOURCES.bons_commande;
  const vendorPerm = await checkErpPermission(claims, poResource, 'update');
  if (!vendorPerm.ok) return vendorPerm;

  // Also enforce products:adjust_stock since this creates entries in stock.mouvements
  if (claims.role !== 'owner' && claims.rbacRoleId !== 'role_admin') {
    const perms = Array.isArray(claims.permissions)
      ? claims.permissions
      : await resolvePermissionsForUser(claims);
    if (!hasPermissionId(perms, 'products:adjust_stock')) {
      return {
        ok: false,
        status: 403,
        code: 'PERMISSION_DENIED',
        error: 'Permission insuffisante (products:adjust_stock) pour réceptionner un bon de commande en stock.',
      };
    }
  }

  const poId = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId).trim() : '';
  if (!poId) {
    return { ok: false, status: 400, code: 'ID_REQUIRED', error: 'Identifiant du bon de commande requis.' };
  }

  const conn = getDefaultAdapter();
  if (!conn) {
    return { ok: false, status: 503, code: 'DB_NOT_CONFIGURED', error: 'Base de données Neon non configurée (DATABASE_URL manquant).' };
  }

  try {
    const tables = await loadErpSchema(conn.adapter, conn.key);
    const poTable = resolveTableForResource(tables, poResource);
    const linesTable = tables.get('lignes');
    const linesCols = linesTable && hasRequiredColumns(linesTable) ? resolveLinesColumns(linesTable) : null;
    const auditTable = tables.get('journal_audit');

    if (!poTable || !hasRequiredColumns(poTable)) {
      return { ok: false, status: 404, code: 'TABLE_NOT_FOUND', error: 'Table erp.bons_commande introuvable.' };
    }
    if (!linesTable || !linesCols) {
      return { ok: false, status: 503, code: 'LINES_TABLE_MISSING', error: 'Table erp.lignes introuvable.' };
    }
    if (!auditTable) {
      return { ok: false, status: 503, code: 'AUDIT_TABLE_MISSING', error: 'Table erp.journal_audit introuvable.' };
    }

    const poRows = await conn.adapter.query(
      `SELECT * FROM "erp".${quoteIdent(poTable.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
      [claims.companyId, poId]
    );
    if (poRows.length === 0) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Bon de commande introuvable dans votre entreprise.' };
    }
    const po = poRows[0];

    const statusCol = detectStatusColumn(poTable);
    const receivedFlagCol = pickFirstExistingColumn(poTable, ['recu', 'est_recu', 'receptionne']);
    const receivedAtCol = pickFirstExistingColumn(poTable, ['recu_le', 'date_reception', 'received_at']);
    const numberCol = detectNumberColumn(poTable);

    if (
      (statusCol && isStatusReceived(po[statusCol.name])) ||
      Boolean(receivedFlagCol && po[receivedFlagCol.name]) ||
      Boolean(receivedAtCol && po[receivedAtCol.name])
    ) {
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_RECEIVED',
        error: 'Ce bon de commande a déjà été réceptionné.',
      };
    }

    const tag = buildPoMovementTag(poId);
    const existingMovements = await conn.adapter.query(
      `SELECT id FROM "stock"."mouvements" WHERE company_id = $1 AND type = 'entree' AND remarque LIKE $2 LIMIT 1`,
      [claims.companyId, `%${tag}%`]
    );
    if (existingMovements.length > 0) {
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_RECEIVED',
        error: 'Une entrée de stock existe déjà pour ce bon de commande.',
      };
    }

    const lineRows = await conn.adapter.query(
      `SELECT * FROM "erp".${quoteIdent(linesTable.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent(linesCols.documentTypeCol.name)} = $2 AND ${quoteIdent(linesCols.documentIdCol.name)} = $3`,
      [claims.companyId, 'bon_commande', poId]
    );
    if (lineRows.length === 0) {
      return {
        ok: false,
        status: 400,
        code: 'EMPTY_LINES',
        error: 'Ce bon de commande ne contient aucune ligne à réceptionner.',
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

    const stockQtyByRef = new Map<string, number>();
    for (let i = 0; i < lineRows.length; i += 1) {
      const ref = String(lineRows[i][linesCols.refCol.name] ?? '').trim();
      const qty = Number(lineRows[i][linesCols.qtyCol.name]);
      if (!ref || !Number.isFinite(qty) || qty <= 0) {
        return {
          ok: false,
          status: 400,
          code: 'INVALID_LINE_FOR_RECEIPT',
          error: `Ligne ${i + 1} : référence article et quantité positive requises pour créer l’entrée de stock.`,
        };
      }
      stockQtyByRef.set(ref, round2((stockQtyByRef.get(ref) || 0) + qty));
    }
    const stockLines: Array<{ reference: string; quantite: number }> = Array.from(
      stockQtyByRef.entries()
    ).map(([reference, quantite]) => ({ reference, quantite }));

    const rawDate = typeof payload.date_mouvement === 'string' ? payload.date_mouvement.trim().slice(0, 10) : '';
    const dateMouvement = /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : new Date().toISOString().slice(0, 10);
    const poLabel = numberCol && po[numberCol.name] ? String(po[numberCol.name]) : poId;
    const noteExtra = typeof payload.remarque === 'string' && payload.remarque.trim() ? ` — ${payload.remarque.trim().slice(0, 180)}` : '';
    const remarque = `${tag} Réception bon de commande ${poLabel}${noteExtra}`;
    const creePar = (claims.name || claims.email || claims.sub).slice(0, 120);

    const queries: ErpQuerySpec[] = [];

    // 1) Conditional PO status update (guards against race conditions)
    const setParts: string[] = [];
    const whereExtra: string[] = [];
    if (statusCol) {
      setParts.push(`${quoteIdent(statusCol.name)} = 'recu'`);
      whereExtra.push(`LOWER(COALESCE(${quoteIdent(statusCol.name)}::text, '')) NOT IN ('recu', 'reçu', 'received', 'livre', 'livré', 'receptionne', 'réceptionné')`);
    }
    if (receivedFlagCol && isBooleanColumn(receivedFlagCol)) {
      setParts.push(`${quoteIdent(receivedFlagCol.name)} = true`);
      whereExtra.push(`COALESCE(${quoteIdent(receivedFlagCol.name)}, false) = false`);
    }
    if (receivedAtCol) {
      setParts.push(`${quoteIdent(receivedAtCol.name)} = NOW()`);
      whereExtra.push(`${quoteIdent(receivedAtCol.name)} IS NULL`);
    }
    if (poTable.columnMap.has('updated_at')) {
      setParts.push(`${quoteIdent('updated_at')} = NOW()`);
    }
    if (setParts.length > 0) {
      const condSql = whereExtra.length > 0 ? ` AND ${whereExtra.join(' AND ')}` : '';
      queries.push({
        text: `UPDATE "erp".${quoteIdent(poTable.name)} SET ${setParts.join(', ')} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2${condSql} RETURNING *`,
        params: [claims.companyId, poId],
      });
    }

    // 2) Guarded stock.mouvements inserts (NEVER duplicate tag for the same PO)
    const lineTagPattern = `%${tag}%`;
    for (const sl of stockLines) {
      const perLineRemark = `${remarque} (${sl.reference})`;
      queries.push({
        text: `INSERT INTO "stock"."mouvements" (company_id, reference, type, quantite, date_mouvement, remarque, cree_par)
               SELECT $1, $2, 'entree', $3, $4::date, $5, $6
               WHERE NOT EXISTS (
                 SELECT 1 FROM "stock"."mouvements"
                 WHERE company_id = $1 AND reference = $2 AND type = 'entree' AND remarque LIKE $7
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
        poResource,
        poTable.name,
        'update',
        poId,
        `Réception bon de commande ${poLabel} : ${stockLines.length} entrée(s) créée(s) dans stock.mouvements`,
        {
          actionType: 'receive_purchase_order',
          date_mouvement: dateMouvement,
          references: stockLines.map((l) => l.reference),
          movementsCreated: stockLines.length,
        }
      )
    );

    const txResults = await conn.adapter.transaction(queries);
    const hasPoUpdate = setParts.length > 0;
    if (hasPoUpdate && (!txResults[0] || txResults[0].length === 0)) {
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_RECEIVED',
        error: 'Ce bon de commande a déjà été réceptionné.',
      };
    }

    const startIdx = hasPoUpdate ? 1 : 0;
    let createdCount = 0;
    for (let i = 0; i < stockLines.length; i += 1) {
      if ((txResults[startIdx + i] || []).length > 0) createdCount += 1;
    }

    if (createdCount === 0) {
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_RECEIVED',
        error: 'Une entrée de stock existe déjà pour ce bon de commande.',
      };
    }

    return {
      ok: true,
      status: 200,
      data: {
        poId,
        movementsCreated: createdCount,
        references: stockLines.map((l) => l.reference),
        alreadyReceived: false,
      },
    };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}

/**
 * Marks a factura/commande refunded atomically with erp.journal_audit log (prevents double refund).
 */
export async function refundErpDocument(
  claims: SessionTokenPayload,
  targetResourceKey: 'factures' | 'commandes',
  rawId: unknown,
  payload: Record<string, unknown> = {}
): Promise<ErpResult<{ resource: string; id: string; refunded: true }>> {
  const resource: ErpResourceDefinition = ERP_RESOURCES[targetResourceKey];
  const perm = await checkErpPermission(claims, resource, 'update');
  if (!perm.ok) return perm;

  const id = typeof rawId === 'string' || typeof rawId === 'number' ? String(rawId).trim() : '';
  if (!id) {
    return { ok: false, status: 400, code: 'ID_REQUIRED', error: 'Identifiant du document requis.' };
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
      return { ok: false, status: 404, code: 'TABLE_NOT_FOUND', error: `Table introuvable pour « ${resource.labelFr} ».` };
    }
    if (!auditTable) {
      return { ok: false, status: 503, code: 'AUDIT_TABLE_MISSING', error: 'Table erp.journal_audit introuvable.' };
    }

    const existingRows = await conn.adapter.query(
      `SELECT * FROM "erp".${quoteIdent(table.name)} WHERE ${quoteIdent('company_id')} = $1 AND ${quoteIdent('id')} = $2 LIMIT 1`,
      [claims.companyId, id]
    );
    if (existingRows.length === 0) {
      return { ok: false, status: 404, code: 'NOT_FOUND', error: 'Document introuvable dans votre entreprise.' };
    }
    const existing = existingRows[0];

    const statusCol = detectStatusColumn(table);
    const refundedFlagCol = pickFirstExistingColumn(table, ['rembourse', 'est_rembourse', 'refunded']);
    const motifCol = pickFirstExistingColumn(table, ['motif_remboursement', 'raison_remboursement', 'notes', 'remarque']);
    const refundDateCol = pickFirstExistingColumn(table, ['date_remboursement', 'rembourse_le', 'refunded_at']);

    if (
      (statusCol && isStatusRefunded(existing[statusCol.name])) ||
      Boolean(refundedFlagCol && existing[refundedFlagCol.name])
    ) {
      return { ok: false, status: 409, code: 'ALREADY_REFUNDED', error: 'Ce document a déjà été remboursé.' };
    }

    const setParts: string[] = [];
    const params: unknown[] = [];
    if (statusCol) {
      setParts.push(`${quoteIdent(statusCol.name)} = 'rembourse'`);
    }
    if (refundedFlagCol && isBooleanColumn(refundedFlagCol)) {
      setParts.push(`${quoteIdent(refundedFlagCol.name)} = true`);
    }
    if (refundDateCol) {
      setParts.push(`${quoteIdent(refundDateCol.name)} = NOW()`);
    }
    const motif = typeof payload.motif === 'string' ? payload.motif.trim().slice(0, 300) : '';
    if (motifCol && motif) {
      params.push(motif);
      setParts.push(`${quoteIdent(motifCol.name)} = $${params.length}`);
    }
    if (table.columnMap.has('updated_at')) {
      setParts.push(`${quoteIdent('updated_at')} = NOW()`);
    }
    if (setParts.length === 0) {
      return {
        ok: false,
        status: 400,
        code: 'NO_REFUND_COLUMN',
        error: `La table erp.${table.name} ne dispose pas de colonne statut/remboursement.`,
      };
    }

    const refundWhereExtra: string[] = [];
    if (statusCol) {
      refundWhereExtra.push(
        `LOWER(COALESCE(${quoteIdent(statusCol.name)}::text, '')) NOT IN ('rembourse', 'remboursé', 'refunded', 'remboursement')`
      );
    }
    if (refundedFlagCol && isBooleanColumn(refundedFlagCol)) {
      refundWhereExtra.push(`COALESCE(${quoteIdent(refundedFlagCol.name)}, false) = false`);
    }
    const extraSql = refundWhereExtra.length > 0 ? ` AND ${refundWhereExtra.join(' AND ')}` : '';

    params.push(claims.companyId, id);
    const updateSpec: ErpQuerySpec = {
      text: `UPDATE "erp".${quoteIdent(table.name)} SET ${setParts.join(', ')} WHERE ${quoteIdent('company_id')} = $${params.length - 1} AND ${quoteIdent('id')} = $${params.length}${extraSql} RETURNING *`,
      params,
    };
    const auditSpec = buildAuditInsertQuery(
      auditTable,
      claims,
      resource,
      table.name,
      'update',
      id,
      `Remboursement enregistré pour ${resource.labelFr} (${id})${motif ? ` — ${motif}` : ''}`,
      { actionType: 'refund', motif: motif || null }
    );

    const txResults = await conn.adapter.transaction([updateSpec, auditSpec]);
    if (!txResults[0] || txResults[0].length === 0) {
      return { ok: false, status: 409, code: 'ALREADY_REFUNDED', error: 'Ce document a déjà été remboursé.' };
    }
    return { ok: true, status: 200, data: { resource: targetResourceKey, id, refunded: true } };
  } catch (err) {
    return mapPgError(err, conn.key);
  }
}
