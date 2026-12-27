import assert from 'node:assert/strict';
import test from 'node:test';
import * as XLSX from 'xlsx';
import { parseGestionWorkbook } from './gestionExcelParser.ts';
import {
  cleanTextCode,
  normalizeDepartment,
  normalizeUnit,
  parseStrictQuantity,
} from './stockNormalizers.ts';

test('normalizers clean codes, units, departments, and strict quantities', () => {
  assert.equal(cleanTextCode('  REF   001\u00A0A  '), 'REF 001 A');

  assert.equal(normalizeUnit('Pcs'), 'Pcs');
  assert.equal(normalizeUnit('pcs'), 'Pcs');
  assert.equal(normalizeUnit('Pc'), 'Pcs');
  assert.equal(normalizeUnit(' pièce '), 'Pcs');
  assert.equal(normalizeUnit('m'), 'Mètres');
  assert.equal(normalizeUnit('ML'), 'Mètres');
  assert.equal(normalizeUnit('metre'), 'Mètres');
  assert.equal(normalizeUnit('mètres'), 'Mètres');
  assert.equal(normalizeUnit('METRES'), 'Mètres');
  assert.equal(normalizeUnit('kg'), 'kg');

  assert.equal(normalizeDepartment('Cuisne'), 'Cuisine');
  assert.equal(normalizeDepartment('cuisine'), 'Cuisine');
  assert.equal(normalizeDepartment('  cuisne '), 'Cuisine');
  assert.equal(normalizeDepartment('C outure'), 'Couture');
  assert.equal(normalizeDepartment('couture'), 'Couture');
  assert.equal(normalizeDepartment('Logistique'), 'Logistique');

  const dotQty = parseStrictQuantity('462.8', { requirePositive: true });
  assert.equal(dotQty.ok, true);
  if (dotQty.ok) assert.equal(dotQty.value, 462.8);

  const commaQty = parseStrictQuantity('1 200,5', { requirePositive: true });
  assert.equal(commaQty.ok, true);
  if (commaQty.ok) assert.equal(commaQty.value, 1200.5);

  assert.equal(parseStrictQuantity('abc', { requirePositive: true }).ok, false);
  assert.equal(parseStrictQuantity('N/A', { allowEmpty: true }).ok, false);
  assert.equal(parseStrictQuantity('0', { requirePositive: true }).ok, false);
  assert.equal(parseStrictQuantity('-4', { allowEmpty: true }).ok, false);
});

test('parseGestionWorkbook parses GESTION.xlsm layout, cleans data, enriches emplacements, and collects errors', () => {
  const wb = XLSX.utils.book_new();

  const articlesSheet = XLSX.utils.aoa_to_sheet([
    ['MUPIKOU - SUIVI DE STOCK'],
    ['Mise à jour manuelle'],
    [
      'Référence Article',
      'Code couleur',
      'Désignation',
      'Catégorie',
      'Seuil alerte',
      'Stock initial',
      'Unité',
      'Département',
      'Emplacement',
      'Remarque',
    ],
    [
      '  ART  001 ',
      '  NOIR   01 ',
      'Tissu coton',
      'Textile',
      '10',
      '462.8',
      'pcs',
      'C outure',
      '',
      'Lot A',
    ],
    [
      'ART-002',
      'BLANC',
      'Ruban satin',
      'Mercerie',
      5,
      '120,5',
      'metre',
      'Cuisne',
      'Zone B',
      '',
    ],
    [
      'ART-003',
      'ROUGE',
      'Bol inox',
      'Ustensiles',
      3,
      'invalid',
      'Pc',
      'cuisine',
      '',
      '',
    ],
    [
      'ART-004',
      'VERT',
      'Cordon tressé',
      'Mercerie',
      2,
      '15',
      'mètres',
      'cuisine',
      '',
      '',
    ],
  ]);
  XLSX.utils.book_append_sheet(wb, articlesSheet, 'LISTE DES ARTICLES');

  const entreesSheet = XLSX.utils.aoa_to_sheet([
    ['JOURNAL DES ENTREES'],
    ['Date', 'Référence', 'Quantité', 'Remarque'],
    ['12/05/2026', '  ART  001 ', '462.8', 'Réception fournisseur'],
    ['13/05/2026', '', '50', 'Ligne sans référence à ignorer'],
    ['14/05/2026', 'ART-002', 'N/A', 'Quantité invalide'],
  ]);
  XLSX.utils.book_append_sheet(wb, entreesSheet, 'ENTREES');

  const sortiesSheet = XLSX.utils.aoa_to_sheet([
    ['Date', 'Référence', 'Quantité', 'Remarque'],
    ['15/05/2026', 'ART-001', '10,5', 'Atelier couture'],
    ['16/05/2026', '   ', '12', 'Ligne vide à ignorer'],
    ['17/05/2026', 'ART-002', '0', 'Doit être refusée'],
    ['18/05/2026', 'ART-004', '2', 'Cuisine'],
  ]);
  XLSX.utils.book_append_sheet(wb, sortiesSheet, 'SORTIES');

  const inventaireSheet = XLSX.utils.aoa_to_sheet([
    ['INVENTAIRE GLOBAL'],
    ['Référence Article', 'Emplacement', 'Stock final'],
    ['ART 001', 'Entrepôt Central - A1', 915.1],
    ['ART-004', 'Magasin Cuisine', 13],
  ]);
  XLSX.utils.book_append_sheet(wb, inventaireSheet, 'INVENTAIRE');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsed = parseGestionWorkbook(out, 'GESTION.xlsm');

  assert.equal(parsed.detectedSheets.articles, 'LISTE DES ARTICLES');
  assert.equal(parsed.detectedSheets.entrees, 'ENTREES');
  assert.equal(parsed.detectedSheets.sorties, 'SORTIES');
  assert.equal(parsed.detectedSheets.inventaire, 'INVENTAIRE');

  // ART-003 rejected due to invalid stock_initial "invalid"
  assert.equal(parsed.articles.length, 3);
  const a1 = parsed.articles.find((a) => a.reference === 'ART 001');
  assert.ok(a1);
  assert.equal(a1.code_couleur, 'NOIR 01');
  assert.equal(a1.stock_initial, 462.8);
  assert.equal(a1.unite, 'Pcs');
  assert.equal(a1.departement, 'Couture');
  assert.equal(a1.emplacement, 'Entrepôt Central - A1');
  assert.equal(a1.emplacementFromInventaire, true);

  const a2 = parsed.articles.find((a) => a.reference === 'ART-002');
  assert.ok(a2);
  assert.equal(a2.stock_initial, 120.5);
  assert.equal(a2.unite, 'Mètres');
  assert.equal(a2.departement, 'Cuisine');
  assert.equal(a2.emplacement, 'Zone B');
  assert.equal(a2.emplacementFromInventaire, false);

  const a4 = parsed.articles.find((a) => a.reference === 'ART-004');
  assert.ok(a4);
  assert.equal(a4.unite, 'Mètres');
  assert.equal(a4.departement, 'Cuisine');
  assert.equal(a4.emplacement, 'Magasin Cuisine');
  assert.equal(a4.emplacementFromInventaire, true);

  assert.equal(parsed.emplacementsCount, 2);
  assert.equal(parsed.emplacementsEnrichedCount, 2);

  // Movements: blank references ignored, invalid quantities rejected
  assert.equal(parsed.entrees.length, 1);
  assert.equal(parsed.entrees[0].reference, 'ART 001');
  assert.equal(parsed.entrees[0].quantite, 462.8);
  assert.equal(parsed.entrees[0].date_mouvement, '2026-05-12');
  assert.equal(parsed.ignoredMovementRowsWithoutRef.entrees, 1);

  assert.equal(parsed.sorties.length, 2);
  assert.equal(parsed.sorties[0].reference, 'ART-001');
  assert.equal(parsed.sorties[0].quantite, 10.5);
  assert.equal(parsed.sorties[0].date_mouvement, '2026-05-15');
  assert.equal(parsed.ignoredMovementRowsWithoutRef.sorties, 1);

  // 3 blocking errors: ART-003 stock_initial="invalid", ENTREES qty="N/A", SORTIES qty="0"
  assert.equal(parsed.errorCount, 3);
});

test('parseArticlesSheet ignores top form row missing Désignation and detects real header row', () => {
  const wb = XLSX.utils.book_new();

  const articlesSheet = XLSX.utils.aoa_to_sheet([
    ['MUPIKOU - FORMULAIRE DE SAISIE'],
    [''],
    [''],
    [''],
    [''],
    [''],
    // Row 7: top entry form contains "Référence Article" and "Stock initial" WITHOUT "Désignation"
    ['Référence Article :', 'ART-FORM', '', 'Stock initial :', '99'],
    ['Catégorie :', 'Divers'],
    [''],
    // Row 10: real table header row with all 3 required columns
    [
      'Référence Article',
      'Désignation',
      'Stock initial',
      'Unité',
      'Département',
    ],
    ['ART-REAL-1', 'Fil nylon', '25', 'pcs', 'C outure'],
    ['ART-REAL-2', 'Louche inox', '12', 'Pc', 'Cuisne'],
  ]);
  XLSX.utils.book_append_sheet(wb, articlesSheet, 'LISTE DES ARTICLES');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsed = parseGestionWorkbook(out, 'GESTION.xlsm');

  assert.equal(parsed.articles.length, 2);
  assert.equal(parsed.articles[0].row, 11);
  assert.equal(parsed.articles[0].reference, 'ART-REAL-1');
  assert.equal(parsed.articles[0].designation, 'Fil nylon');
  assert.equal(parsed.articles[0].stock_initial, 25);
  assert.equal(parsed.articles[0].unite, 'Pcs');
  assert.equal(parsed.articles[0].departement, 'Couture');
  assert.equal(parsed.articles[1].row, 12);
  assert.equal(parsed.articles[1].reference, 'ART-REAL-2');
  assert.equal(parsed.articles[1].departement, 'Cuisine');
  assert.equal(parsed.errorCount, 0);

  // Also ensure a sheet that never has "Désignation" on the header row reports an error
  const wbNoDes = XLSX.utils.book_new();
  const sheetNoDes = XLSX.utils.aoa_to_sheet([
    ['Référence Article', 'Stock initial', 'Unité'],
    ['ART-1', '10', 'pcs'],
  ]);
  XLSX.utils.book_append_sheet(wbNoDes, sheetNoDes, 'LISTE DES ARTICLES');
  const outNoDes = XLSX.write(wbNoDes, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsedNoDes = parseGestionWorkbook(outNoDes, 'GESTION.xlsm');

  assert.equal(parsedNoDes.articles.length, 0);
  assert.equal(parsedNoDes.errorCount, 1);
  const headerErr = parsedNoDes.issues.find((i) => i.severity === 'error');
  assert.ok(headerErr);
  assert.match(headerErr.message, /Désignation/);
});

test('parseArticlesSheet rejects articles with empty unit and reports sheet, row, and reference', () => {
  const wb = XLSX.utils.book_new();
  const articlesSheet = XLSX.utils.aoa_to_sheet([
    ['Référence Article', 'Désignation', 'Stock initial', 'Unité', 'Département'],
    ['ART-OK', 'Ciseaux couture', '10', 'pcs', 'Couture'],
    ['ART-NO-UNIT', 'Aiguille', '50', '', 'Couture'],
    ['ART-SPACES-UNIT', 'Spatule', '5', '   ', 'Cuisine'],
  ]);
  XLSX.utils.book_append_sheet(wb, articlesSheet, 'LISTE DES ARTICLES');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsed = parseGestionWorkbook(out, 'GESTION.xlsm');

  assert.equal(parsed.articles.length, 1);
  assert.equal(parsed.articles[0].reference, 'ART-OK');
  assert.equal(parsed.errorCount, 2);

  const unitErrors = parsed.issues.filter((i) => i.severity === 'error' && i.field === 'unite');
  assert.equal(unitErrors.length, 2);
  assert.equal(unitErrors[0].sheet, 'LISTE DES ARTICLES');
  assert.equal(unitErrors[0].row, 3);
  assert.match(unitErrors[0].message, /ART-NO-UNIT/);
  assert.equal(unitErrors[1].sheet, 'LISTE DES ARTICLES');
  assert.equal(unitErrors[1].row, 4);
  assert.match(unitErrors[1].message, /ART-SPACES-UNIT/);
});
