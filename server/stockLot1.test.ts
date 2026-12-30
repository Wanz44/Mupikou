import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { groupWarehouseRowsByUnit, type StockWarehouseUnitRow } from './stockStore.ts';
import { AURORA_NAV_SECTIONS, filterNavSectionsByPermission } from '../src/data/navigation.ts';

test('groupWarehouseRowsByUnit keeps different units strictly separated per warehouse', () => {
  const rows: StockWarehouseUnitRow[] = [
    {
      emplacement: 'Dépôt Central',
      departement: 'Logistique',
      unite: 'Pcs',
      articles_count: 3,
      alert_count: 1,
      entrees: 50,
      sorties: 30,
      stock_final: 120,
    },
    {
      emplacement: 'Dépôt Central',
      departement: 'Logistique',
      unite: 'Mètres',
      articles_count: 2,
      alert_count: 0,
      entrees: 15,
      sorties: 5,
      stock_final: 50,
    },
    {
      emplacement: 'Dépôt Central',
      departement: 'Logistique',
      unite: 'Kg',
      articles_count: 1,
      alert_count: 1,
      entrees: 10,
      sorties: 30,
      stock_final: 5,
    },
    {
      emplacement: 'Annexe Nord',
      departement: 'Atelier',
      unite: 'Pcs',
      articles_count: 4,
      alert_count: 2,
      entrees: 20,
      sorties: 10,
      stock_final: 90,
    },
  ];

  const grouped = groupWarehouseRowsByUnit(rows);
  assert.equal(grouped.length, 2);

  const central = grouped.find((g) => g.emplacement === 'Dépôt Central');
  assert.ok(central);
  assert.equal(central.articles_count, 6);
  assert.equal(central.alert_count, 2);
  assert.equal(central.by_unit.length, 3);
  assert.deepEqual(
    central.by_unit.map((u) => ({
      unite: u.unite,
      articlesCount: u.articlesCount,
      stockFinal: u.stockFinal,
      entrees: u.entrees,
      sorties: u.sorties,
    })),
    [
      { unite: 'Kg', articlesCount: 1, stockFinal: 5, entrees: 10, sorties: 30 },
      { unite: 'Mètres', articlesCount: 2, stockFinal: 50, entrees: 15, sorties: 5 },
      { unite: 'Pcs', articlesCount: 3, stockFinal: 120, entrees: 50, sorties: 30 },
    ]
  );

  // Confirm no mixed-unit aggregate fields exist on grouped row
  assert.equal('stock_final' in central, false);
  assert.equal('entrees' in central, false);
  assert.equal('sorties' in central, false);
});

test('filterNavSectionsByPermission hides comingSoon items from non-owners', () => {
  const sections = filterNavSectionsByPermission(AURORA_NAV_SECTIONS, () => true, {
    isOwner: false,
  });

  const allItems = sections.flatMap((s) => s.items);
  assert.equal(allItems.some((item) => item.comingSoon), false);
  assert.equal(allItems.some((item) => item.badge === 'Bientôt disponible'), false);

  // Connected modules remain visible when permitted
  assert.ok(allItems.some((item) => item.id === 'stock-dashboard'));
  assert.ok(allItems.some((item) => item.id === 'stock-articles'));
  assert.ok(allItems.some((item) => item.id === 'adm-users'));
  assert.ok(allItems.some((item) => item.id === 'adm-rbac'));
  assert.ok(allItems.some((item) => item.id === 'adm-logs'));
  assert.ok(sections.some((s) => s.id === 'achats'));
  assert.ok(sections.some((s) => s.id === 'ventes'));
  assert.ok(sections.some((s) => s.id === 'operations'));

  // Connected project & collaborative tools are now visible when permitted; only email & files stay hidden
  assert.ok(allItems.some((item) => item.id === 'outils-projets'));
  assert.ok(allItems.some((item) => item.id === 'outils-kanban'));
  assert.ok(allItems.some((item) => item.id === 'outils-temps'));
  assert.ok(allItems.some((item) => item.id === 'outils-calendrier'));
  assert.ok(allItems.some((item) => item.id === 'outils-planificateur'));
  assert.ok(allItems.some((item) => item.id === 'outils-evenements'));
  assert.ok(allItems.some((item) => item.id === 'outils-chat'));
  assert.ok(allItems.some((item) => item.id === 'outils-social'));
  assert.ok(allItems.some((item) => item.id === 'outils-membres'));
  assert.ok(allItems.some((item) => item.id === 'outils-notifications'));
  assert.equal(allItems.some((item) => item.id === 'outils-email'), false);
  assert.equal(allItems.some((item) => item.id === 'outils-fichiers'), false);
});

test('filterNavSectionsByPermission shows comingSoon items with badge to owner only', () => {
  const sections = filterNavSectionsByPermission(AURORA_NAV_SECTIONS, () => true, {
    isOwner: true,
  });

  const allItems = sections.flatMap((s) => s.items);
  const comingSoonItems = allItems.filter((item) => item.comingSoon);
  assert.ok(comingSoonItems.length > 0);
  for (const item of comingSoonItems) {
    assert.equal(item.badge, 'Bientôt disponible');
  }

  // Connected items must NOT carry the coming soon badge
  const stockDashboard = allItems.find((item) => item.id === 'stock-dashboard');
  assert.ok(stockDashboard);
  assert.equal(stockDashboard.badge, undefined);
  const admLogs = allItems.find((item) => item.id === 'adm-logs');
  assert.ok(admLogs);
  assert.equal(admLogs.badge, undefined);
});

test('filterNavSectionsByPermission still enforces RBAC on connected modules for non-owners', () => {
  const sections = filterNavSectionsByPermission(
    AURORA_NAV_SECTIONS,
    (mod) => mod === 'products',
    { isOwner: false }
  );
  const allItems = sections.flatMap((s) => s.items);
  assert.equal(allItems.some((item) => item.id === 'stock-dashboard'), false);
  assert.equal(allItems.some((item) => item.id === 'adm-users'), false);
  assert.ok(allItems.some((item) => item.id === 'stock-articles'));
});

test('Stock pages and EcommerceDashboard contain zero localStorage, mixed-unit totals, or currency/demo data', () => {
  const root = process.cwd();
  const neonStockSrc = fs.readFileSync(path.join(root, 'src/pages/apps/NeonStockPages.tsx'), 'utf8');
  const ecomDashSrc = fs.readFileSync(
    path.join(root, 'src/pages/dashboards/EcommerceDashboard.tsx'),
    'utf8'
  );
  const stockStoreSrc = fs.readFileSync(path.join(root, 'server/stockStore.ts'), 'utf8');

  const forbiddenInStockUi = [
    'localStorage',
    'totalStockFinal',
    'totalEntrees',
    'totalSorties',
    'total_stock_final',
    'TODAY_ORDERS',
    'formatCurrency',
    'ASSETS.',
  ];
  for (const token of forbiddenInStockUi) {
    assert.equal(neonStockSrc.includes(token), false, `NeonStockPages.tsx should not contain ${token}`);
    assert.equal(ecomDashSrc.includes(token), false, `EcommerceDashboard.tsx should not contain ${token}`);
  }

  assert.equal(stockStoreSrc.includes('totalEntrees'), false);
  assert.equal(stockStoreSrc.includes('totalSorties'), false);
  assert.equal(stockStoreSrc.includes('totalStockFinal'), false);
});
