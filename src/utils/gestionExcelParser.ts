import * as XLSX from 'xlsx';
import {
  cleanText,
  cleanTextCode,
  formatIsoDateUtc,
  isRealCalendarDate,
  normalizeDepartment,
  normalizeHeader,
  normalizeUnit,
  parseDateString,
  parseStrictQuantity,
} from './stockNormalizers.ts';

export interface ParsedGestionArticle {
  row: number;
  reference: string;
  code_couleur: string;
  designation: string;
  categorie: string;
  seuil_alerte: number;
  stock_initial: number;
  unite: string;
  departement: string;
  emplacement: string;
  remarque: string;
  emplacementFromInventaire: boolean;
  unitNormalizedFrom?: string;
  departmentNormalizedFrom?: string;
}

export interface ParsedGestionMovement {
  sheet: 'ENTREES' | 'SORTIES';
  row: number;
  reference: string;
  type: 'entree' | 'sortie';
  quantite: number;
  date_mouvement: string;
  remarque: string;
}

export interface GestionImportIssue {
  sheet: string;
  row: number;
  severity: 'error' | 'warning';
  field?: string;
  message: string;
  rawValue?: string;
}

export interface GestionWorkbookParseResult {
  fileName: string;
  detectedSheets: {
    articles: string | null;
    entrees: string | null;
    sorties: string | null;
    inventaire: string | null;
  };
  articles: ParsedGestionArticle[];
  entrees: ParsedGestionMovement[];
  sorties: ParsedGestionMovement[];
  emplacementsCount: number;
  emplacementsEnrichedCount: number;
  ignoredMovementRowsWithoutRef: {
    entrees: number;
    sorties: number;
  };
  cleanedStats: {
    unitsNormalized: number;
    departmentsNormalized: number;
  };
  issues: GestionImportIssue[];
  errorCount: number;
  warningCount: number;
}

const MAX_HEADER_SCAN_ROWS = 40;
const MAX_SHEET_ROWS = 25000;
const MAX_FILE_BYTES = 15 * 1024 * 1024;

function findSheetName(
  sheetNames: string[],
  exactNormalizedTargets: string[],
  fallbackMatcher?: (normalized: string) => boolean
): string | null {
  for (const target of exactNormalizedTargets) {
    const match = sheetNames.find((n) => normalizeHeader(n) === target);
    if (match) return match;
  }
  if (fallbackMatcher) {
    const match = sheetNames.find((n) => fallbackMatcher(normalizeHeader(n)));
    if (match) return match;
  }
  return null;
}

function sheetToRows(workbook: XLSX.WorkBook, sheetName: string): unknown[][] {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: true,
    raw: true,
  });
  return rows.slice(0, MAX_SHEET_ROWS);
}

function findColumnIndex(headers: string[], candidates: string[]): number {
  for (const candidate of candidates) {
    const idx = headers.findIndex((h) => h === candidate);
    if (idx >= 0) return idx;
  }
  for (const candidate of candidates) {
    const idx = headers.findIndex((h) => h.includes(candidate));
    if (idx >= 0) return idx;
  }
  return -1;
}

function isRowEmpty(row: unknown[]): boolean {
  for (let i = 0; i < row.length; i += 1) {
    if (cleanText(row[i]) !== '') return false;
  }
  return true;
}

function parseExcelCellDate(raw: unknown): { ok: true; value: string; defaulted?: boolean } | { ok: false; error: string } {
  if (raw === null || raw === undefined || cleanText(raw) === '') {
    return {
      ok: true,
      value: new Date().toISOString().slice(0, 10),
      defaulted: true,
    };
  }

  if (raw instanceof Date) {
    if (Number.isNaN(raw.getTime())) {
      return { ok: false, error: 'Date Excel invalide.' };
    }
    // Use local/UTC components safely; SheetJS cellDates often represent midnight local time
    const y = raw.getFullYear();
    const m = raw.getMonth() + 1;
    const d = raw.getDate();
    if (!isRealCalendarDate(y, m, d)) {
      return { ok: false, error: 'Date Excel invalide.' };
    }
    return { ok: true, value: formatIsoDateUtc(y, m, d) };
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0 && raw < 2958465) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && isRealCalendarDate(parsed.y, parsed.m, parsed.d)) {
      return { ok: true, value: formatIsoDateUtc(parsed.y, parsed.m, parsed.d) };
    }
    return { ok: false, error: `Numéro de série date invalide : ${raw}.` };
  }

  return parseDateString(String(raw));
}

function parseInventaireSheet(
  rows: unknown[][],
  sheetName: string,
  issues: GestionImportIssue[]
): Map<string, string> {
  const emplacementMap = new Map<string, string>();
  let headerRowIdx = -1;
  let refCol = -1;
  let empCol = -1;

  for (let i = 0; i < Math.min(rows.length, MAX_HEADER_SCAN_ROWS); i += 1) {
    const row = Array.isArray(rows[i]) ? rows[i] : [];
    const normalized = row.map(normalizeHeader);
    const hasEmp = findColumnIndex(normalized, ['emplacement', 'depot', 'entrepot', 'zone']);
    const hasRef = findColumnIndex(normalized, [
      'reference article',
      'reference',
      'ref article',
      'code article',
      'ref',
    ]);
    if (hasEmp >= 0 && hasRef >= 0) {
      headerRowIdx = i;
      refCol = hasRef;
      empCol = hasEmp;
      break;
    }
  }

  if (headerRowIdx < 0) {
    issues.push({
      sheet: sheetName,
      row: 0,
      severity: 'warning',
      message: `En-tête contenant une colonne référence et "Emplacement" introuvable dans "${sheetName}".`,
    });
    return emplacementMap;
  }

  for (let i = headerRowIdx + 1; i < rows.length; i += 1) {
    const row = Array.isArray(rows[i]) ? rows[i] : [];
    if (isRowEmpty(row)) continue;
    const ref = cleanTextCode(row[refCol], 80);
    const emp = cleanText(row[empCol], 120);
    if (!ref || !emp) continue;
    emplacementMap.set(ref.toUpperCase(), emp);
  }

  return emplacementMap;
}

function parseArticlesSheet(
  rows: unknown[][],
  sheetName: string,
  emplacementMap: Map<string, string>,
  issues: GestionImportIssue[]
): {
  articles: ParsedGestionArticle[];
  emplacementsEnrichedCount: number;
  unitsNormalized: number;
  departmentsNormalized: number;
} {
  let headerRowIdx = -1;
  let headers: string[] = [];

  for (let i = 0; i < Math.min(rows.length, MAX_HEADER_SCAN_ROWS); i += 1) {
    const row = Array.isArray(rows[i]) ? rows[i] : [];
    const normalized = row.map(normalizeHeader);
    const hasRefArticle = normalized.some((h) => h.includes('reference article'));
    const hasStockInitial = normalized.some((h) => h.includes('stock initial'));
    const hasDesignation = normalized.some((h) => h.includes('designation'));
    if (hasRefArticle && hasStockInitial && hasDesignation) {
      headerRowIdx = i;
      headers = normalized;
      break;
    }
  }

  if (headerRowIdx < 0) {
    issues.push({
      sheet: sheetName,
      row: 0,
      severity: 'error',
      message: `Ligne d'en-tête contenant "Référence Article", "Désignation" et "Stock initial" introuvable dans "${sheetName}".`,
    });
    return {
      articles: [],
      emplacementsEnrichedCount: 0,
      unitsNormalized: 0,
      departmentsNormalized: 0,
    };
  }

  const refCol = findColumnIndex(headers, ['reference article', 'reference', 'ref article', 'ref']);
  const colorCol = findColumnIndex(headers, ['code couleur', 'couleur', 'code']);
  const desCol = findColumnIndex(headers, ['designation', 'description', 'nom article', 'libelle', 'article']);
  const catCol = findColumnIndex(headers, ['categorie', 'famille', 'type']);
  const thresholdCol = findColumnIndex(headers, ['seuil alerte', 'seuil d alerte', 'stock min', 'seuil', 'alerte']);
  const initialCol = findColumnIndex(headers, ['stock initial', 'stock de depart', 'initial']);
  const unitCol = findColumnIndex(headers, ['unite', 'unites', 'unit']);
  const deptCol = findColumnIndex(headers, ['departement', 'service', 'atelier', 'dept']);
  const empCol = findColumnIndex(headers, ['emplacement', 'depot', 'entrepot', 'zone']);
  const noteCol = findColumnIndex(headers, ['remarque', 'observation', 'observations', 'note', 'notes', 'commentaire']);

  const articles: ParsedGestionArticle[] = [];
  let emplacementsEnrichedCount = 0;
  let unitsNormalized = 0;
  let departmentsNormalized = 0;

  for (let i = headerRowIdx + 1; i < rows.length; i += 1) {
    const row = Array.isArray(rows[i]) ? rows[i] : [];
    const excelRow = i + 1;
    if (isRowEmpty(row)) continue;

    const reference = cleanTextCode(refCol >= 0 ? row[refCol] : '', 80);
    if (!reference) {
      // Ignore footer/blank-ref summary rows without failing the sheet
      continue;
    }

    const rawDesignation = desCol >= 0 ? cleanText(row[desCol], 200) : '';
    const designation = rawDesignation || reference;
    if (!rawDesignation) {
      issues.push({
        sheet: sheetName,
        row: excelRow,
        severity: 'warning',
        field: 'designation',
        message: `Désignation absente pour "${reference}" (remplacée par la référence).`,
      });
    }

    const stockInitialParsed = parseStrictQuantity(initialCol >= 0 ? row[initialCol] : 0, {
      allowEmpty: true,
      requirePositive: false,
      fieldLabel: 'Stock initial',
    });
    if (!stockInitialParsed.ok) {
      issues.push({
        sheet: sheetName,
        row: excelRow,
        severity: 'error',
        field: 'stock_initial',
        message: stockInitialParsed.error,
        rawValue: String(initialCol >= 0 ? row[initialCol] ?? '' : ''),
      });
      continue;
    }

    const thresholdParsed = parseStrictQuantity(thresholdCol >= 0 ? row[thresholdCol] : 0, {
      allowEmpty: true,
      requirePositive: false,
      fieldLabel: "Seuil d'alerte",
    });
    if (!thresholdParsed.ok) {
      issues.push({
        sheet: sheetName,
        row: excelRow,
        severity: 'error',
        field: 'seuil_alerte',
        message: thresholdParsed.error,
        rawValue: String(thresholdCol >= 0 ? row[thresholdCol] ?? '' : ''),
      });
      continue;
    }

    const rawUnit = unitCol >= 0 ? cleanText(row[unitCol], 40) : '';
    const unite = normalizeUnit(rawUnit);
    if (!unite) {
      issues.push({
        sheet: sheetName,
        row: excelRow,
        severity: 'error',
        field: 'unite',
        message: `Unité manquante pour la référence "${reference}".`,
        rawValue: rawUnit,
      });
      continue;
    }
    const unitChanged = rawUnit !== '' && unite !== rawUnit;
    if (unitChanged) unitsNormalized += 1;

    const rawDept = deptCol >= 0 ? cleanText(row[deptCol], 100) : '';
    const departement = normalizeDepartment(rawDept);
    const deptChanged = rawDept !== '' && departement !== rawDept;
    if (deptChanged) departmentsNormalized += 1;

    const ownEmplacement = empCol >= 0 ? cleanText(row[empCol], 120) : '';
    const invEmplacement = emplacementMap.get(reference.toUpperCase()) || '';
    const emplacement = ownEmplacement || invEmplacement;
    const emplacementFromInventaire = !ownEmplacement && Boolean(invEmplacement);
    if (emplacementFromInventaire) emplacementsEnrichedCount += 1;

    articles.push({
      row: excelRow,
      reference,
      code_couleur: colorCol >= 0 ? cleanTextCode(row[colorCol], 60) : '',
      designation,
      categorie: catCol >= 0 ? cleanText(row[catCol], 100) : '',
      seuil_alerte: Math.trunc(thresholdParsed.value),
      stock_initial: stockInitialParsed.value,
      unite,
      departement,
      emplacement,
      remarque: noteCol >= 0 ? cleanText(row[noteCol], 500) : '',
      emplacementFromInventaire,
      ...(unitChanged ? { unitNormalizedFrom: rawUnit } : {}),
      ...(deptChanged ? { departmentNormalizedFrom: rawDept } : {}),
    });
  }

  return { articles, emplacementsEnrichedCount, unitsNormalized, departmentsNormalized };
}

function parseMovementsSheet(
  rows: unknown[][],
  sheetName: string,
  target: 'ENTREES' | 'SORTIES',
  issues: GestionImportIssue[]
): { movements: ParsedGestionMovement[]; ignoredWithoutRef: number } {
  const type: 'entree' | 'sortie' = target === 'ENTREES' ? 'entree' : 'sortie';
  let headerRowIdx = -1;
  let headers: string[] = [];

  for (let i = 0; i < Math.min(rows.length, MAX_HEADER_SCAN_ROWS); i += 1) {
    const row = Array.isArray(rows[i]) ? rows[i] : [];
    const normalized = row.map(normalizeHeader);
    const hasRef =
      findColumnIndex(normalized, ['reference article', 'reference', 'ref article', 'code article', 'ref']) >= 0;
    const hasQty =
      findColumnIndex(normalized, [
        'quantite',
        'qte',
        'qty',
        target === 'ENTREES' ? 'entree' : 'sortie',
        target === 'ENTREES' ? 'entrees' : 'sorties',
        'nombre',
      ]) >= 0;
    if (hasRef && hasQty) {
      headerRowIdx = i;
      headers = normalized;
      break;
    }
  }

  if (headerRowIdx < 0) {
    issues.push({
      sheet: sheetName,
      row: 0,
      severity: 'error',
      message: `En-tête contenant une référence et une quantité introuvable dans "${sheetName}".`,
    });
    return { movements: [], ignoredWithoutRef: 0 };
  }

  const refCol = findColumnIndex(headers, ['reference article', 'reference', 'ref article', 'code article', 'ref']);
  const qtyCol = findColumnIndex(headers, [
    'quantite',
    'qte',
    'qty',
    target === 'ENTREES' ? 'quantite entree' : 'quantite sortie',
    target === 'ENTREES' ? 'entree' : 'sortie',
    target === 'ENTREES' ? 'entrees' : 'sorties',
    'nombre',
  ]);
  const dateCol = findColumnIndex(headers, ['date mouvement', 'date entree', 'date sortie', 'date']);
  const noteCol = findColumnIndex(headers, [
    'remarque',
    'observation',
    'observations',
    'motif',
    'bon',
    'fournisseur',
    'client',
    'destination',
    'note',
    'notes',
    'commentaire',
  ]);

  const movements: ParsedGestionMovement[] = [];
  let ignoredWithoutRef = 0;

  for (let i = headerRowIdx + 1; i < rows.length; i += 1) {
    const row = Array.isArray(rows[i]) ? rows[i] : [];
    const excelRow = i + 1;
    if (isRowEmpty(row)) continue;

    const reference = cleanTextCode(refCol >= 0 ? row[refCol] : '', 80);
    if (!reference) {
      ignoredWithoutRef += 1;
      continue;
    }

    const qtyRaw = qtyCol >= 0 ? row[qtyCol] : '';
    const qtyParsed = parseStrictQuantity(qtyRaw, {
      allowEmpty: false,
      requirePositive: true,
      fieldLabel: 'Quantité',
    });
    if (!qtyParsed.ok) {
      issues.push({
        sheet: sheetName,
        row: excelRow,
        severity: 'error',
        field: 'quantite',
        message: qtyParsed.error,
        rawValue: String(qtyRaw ?? ''),
      });
      continue;
    }

    const dateRaw = dateCol >= 0 ? row[dateCol] : '';
    const dateParsed = parseExcelCellDate(dateRaw);
    if (!dateParsed.ok) {
      issues.push({
        sheet: sheetName,
        row: excelRow,
        severity: 'error',
        field: 'date_mouvement',
        message: dateParsed.error,
        rawValue: String(dateRaw ?? ''),
      });
      continue;
    }
    if (dateParsed.defaulted) {
      issues.push({
        sheet: sheetName,
        row: excelRow,
        severity: 'warning',
        field: 'date_mouvement',
        message: `Date absente pour "${reference}", date du jour utilisée (${dateParsed.value}).`,
      });
    }

    movements.push({
      sheet: target,
      row: excelRow,
      reference,
      type,
      quantite: qtyParsed.value,
      date_mouvement: dateParsed.value,
      remarque: noteCol >= 0 ? cleanText(row[noteCol], 450) : '',
    });
  }

  return { movements, ignoredWithoutRef };
}

export function parseGestionWorkbook(buffer: ArrayBuffer | Uint8Array, fileName: string): GestionWorkbookParseResult {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new Error('Fichier trop volumineux (maximum 15 Mo).');
  }

  // SheetJS reads .xlsm safely without executing VBA macros (bookVBA defaults to false)
  const workbook = XLSX.read(bytes, {
    type: 'array',
    cellDates: true,
    cellNF: false,
    cellText: false,
    bookVBA: false,
  });

  const sheetNames = workbook.SheetNames || [];
  const detectedSheets = {
    articles: findSheetName(
      sheetNames,
      ['liste des articles', 'liste articles', 'articles'],
      (h) => h.includes('liste') && h.includes('article')
    ),
    entrees: findSheetName(
      sheetNames,
      ['entrees', 'entree'],
      (h) => h.startsWith('entree')
    ),
    sorties: findSheetName(
      sheetNames,
      ['sorties', 'sortie'],
      (h) => h.startsWith('sortie')
    ),
    inventaire: findSheetName(
      sheetNames,
      ['inventaire', 'etat inventaire'],
      (h) => h.includes('inventaire')
    ),
  };

  const issues: GestionImportIssue[] = [];

  const emplacementMap = detectedSheets.inventaire
    ? parseInventaireSheet(sheetToRows(workbook, detectedSheets.inventaire), detectedSheets.inventaire, issues)
    : new Map<string, string>();

  if (!detectedSheets.inventaire) {
    issues.push({
      sheet: 'INVENTAIRE',
      row: 0,
      severity: 'warning',
      message: 'Feuille "INVENTAIRE" introuvable : les emplacements ne seront pas enrichis depuis cette feuille.',
    });
  }

  let articles: ParsedGestionArticle[] = [];
  let emplacementsEnrichedCount = 0;
  let unitsNormalized = 0;
  let departmentsNormalized = 0;

  if (detectedSheets.articles) {
    const parsedArticles = parseArticlesSheet(
      sheetToRows(workbook, detectedSheets.articles),
      detectedSheets.articles,
      emplacementMap,
      issues
    );
    articles = parsedArticles.articles;
    emplacementsEnrichedCount = parsedArticles.emplacementsEnrichedCount;
    unitsNormalized = parsedArticles.unitsNormalized;
    departmentsNormalized = parsedArticles.departmentsNormalized;
  } else {
    issues.push({
      sheet: 'LISTE DES ARTICLES',
      row: 0,
      severity: 'warning',
      message: 'Feuille "LISTE DES ARTICLES" introuvable.',
    });
  }

  let entrees: ParsedGestionMovement[] = [];
  let ignoredEntrees = 0;
  if (detectedSheets.entrees) {
    const parsed = parseMovementsSheet(sheetToRows(workbook, detectedSheets.entrees), detectedSheets.entrees, 'ENTREES', issues);
    entrees = parsed.movements;
    ignoredEntrees = parsed.ignoredWithoutRef;
  } else {
    issues.push({
      sheet: 'ENTREES',
      row: 0,
      severity: 'warning',
      message: 'Feuille "ENTREES" introuvable.',
    });
  }

  let sorties: ParsedGestionMovement[] = [];
  let ignoredSorties = 0;
  if (detectedSheets.sorties) {
    const parsed = parseMovementsSheet(sheetToRows(workbook, detectedSheets.sorties), detectedSheets.sorties, 'SORTIES', issues);
    sorties = parsed.movements;
    ignoredSorties = parsed.ignoredWithoutRef;
  } else {
    issues.push({
      sheet: 'SORTIES',
      row: 0,
      severity: 'warning',
      message: 'Feuille "SORTIES" introuvable.',
    });
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return {
    fileName,
    detectedSheets,
    articles,
    entrees,
    sorties,
    emplacementsCount: emplacementMap.size,
    emplacementsEnrichedCount,
    ignoredMovementRowsWithoutRef: {
      entrees: ignoredEntrees,
      sorties: ignoredSorties,
    },
    cleanedStats: {
      unitsNormalized,
      departmentsNormalized,
    },
    issues,
    errorCount,
    warningCount,
  };
}

export async function parseGestionWorkbookFile(file: File): Promise<GestionWorkbookParseResult> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error('Fichier trop volumineux (maximum 15 Mo).');
  }
  const buffer = await file.arrayBuffer();
  return parseGestionWorkbook(buffer, file.name);
}
