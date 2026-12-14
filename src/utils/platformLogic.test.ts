import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterAndPaginateProducts,
  calculateCartTotals,
  calculateInvoiceTotals,
  computePipelineSummary,
  calculatePayrollEntry,
  formatDurationSeconds,
  deriveStockStatus,
  applyStockMovement,
  transferWarehouseStock,
  computeInventoryValuation,
  computeRecommendedReorderQty,
  productsToCsv,
  parseCsvStockUpdates,
  type ProductItem,
} from './platformLogic';

const sampleProducts: ProductItem[] = [
  {
    id: '1',
    name: 'Shanty Cotton Seat',
    sku: 'AUR-101',
    category: 'Chair',
    price: 981,
    margin: 981,
    sold: 29536,
    stock: 42,
    stockStatus: 'In Stock',
    reorderThreshold: 12,
    costPrice: 540,
    warehouseStock: { Kinshasa: 18, Lubumbashi: 10, Rotterdam: 14 },
    image: '',
    vendors: [],
    rating: 4.9,
    description: 'Cotton seat',
  },
  {
    id: '2',
    name: 'Practical Soft Couch',
    sku: 'AUR-102',
    category: 'Sofa',
    price: 199,
    margin: 199,
    sold: 27700,
    stock: 18,
    stockStatus: 'In Stock',
    reorderThreshold: 8,
    costPrice: 110,
    warehouseStock: { Kinshasa: 6, Lubumbashi: 6, Rotterdam: 6 },
    image: '',
    vendors: [],
    rating: 4.7,
    description: 'Soft couch',
  },
  {
    id: '3',
    name: 'Rustic Rubber Chair',
    sku: 'AUR-103',
    category: 'Chair',
    price: 609,
    margin: 609,
    sold: 21778,
    stock: 5,
    stockStatus: 'Low Stock',
    reorderThreshold: 10,
    costPrice: 350,
    warehouseStock: { Kinshasa: 2, Lubumbashi: 1, Rotterdam: 2 },
    image: '',
    vendors: [],
    rating: 4.6,
    description: 'Rustic chair',
  },
];

test('filterAndPaginateProducts filters by query and paginates accurately', () => {
  const all = filterAndPaginateProducts(sampleProducts, '', 'All', 1, 2);
  assert.equal(all.total, 3);
  assert.equal(all.totalPages, 2);
  assert.equal(all.items.length, 2);
  assert.equal(all.startIdx, 1);
  assert.equal(all.endIdx, 2);

  const couchSearch = filterAndPaginateProducts(sampleProducts, 'couch', 'All', 1, 6);
  assert.equal(couchSearch.total, 1);
  assert.equal(couchSearch.items[0].name, 'Practical Soft Couch');

  const emptySearch = filterAndPaginateProducts(sampleProducts, 'nonexistent', 'All', 1, 6);
  assert.equal(emptySearch.total, 0);
  assert.equal(emptySearch.startIdx, 0);
});

test('calculateCartTotals waives shipping at $500+ and applies discount and tax', () => {
  const lowTotal = calculateCartTotals(
    [{ productId: '2', name: 'Practical Soft Couch', price: 200, quantity: 1, image: '' }],
    25,
    0.1,
    10
  );
  assert.equal(lowTotal.subtotal, 200);
  assert.equal(lowTotal.discount, 20);
  assert.equal(lowTotal.tax, 18);
  assert.equal(lowTotal.shipping, 25);
  assert.equal(lowTotal.total, 223);

  const freeShipping = calculateCartTotals(
    [{ productId: '1', name: 'Shanty Cotton Seat', price: 600, quantity: 1, image: '' }],
    25,
    0.1,
    0
  );
  assert.equal(freeShipping.shipping, 0);
  assert.equal(freeShipping.total, 660);
});

test('calculateInvoiceTotals computes subtotal, discount, tax, and total', () => {
  const result = calculateInvoiceTotals(
    [
      { id: 'a', description: 'Design', quantity: 2, unitPrice: 500 },
      { id: 'b', description: 'Dev', quantity: 1, unitPrice: 1000 },
    ],
    10,
    200
  );
  assert.equal(result.subtotal, 2000);
  assert.equal(result.discount, 200);
  assert.equal(result.tax, 180);
  assert.equal(result.total, 1980);
});

test('computePipelineSummary calculates total, weighted, closed won, and conversion rate', () => {
  const summary = computePipelineSummary([
    {
      id: 'd1',
      title: 'Enterprise Suite',
      company: 'Acme',
      contact: 'Jane',
      stage: 'Closed Won',
      value: 50000,
      probability: 100,
      closeDate: '2026-12-10',
    },
    {
      id: 'd2',
      title: 'Starter Plan',
      company: 'Beta',
      contact: 'Bob',
      stage: 'Proposal',
      value: 10000,
      probability: 50,
      closeDate: '2026-12-20',
    },
  ]);
  assert.equal(summary.totalValue, 60000);
  assert.equal(summary.weightedValue, 55000);
  assert.equal(summary.closedWonValue, 50000);
  assert.equal(summary.conversionRate, 50);
});

test('calculatePayrollEntry computes gross, tax, and net pay', () => {
  const pay = calculatePayrollEntry({
    id: 'p1',
    name: 'Alex Morgan',
    department: 'Engineering',
    baseSalary: 8000,
    bonus: 1000,
    taxRate: 20,
    deductions: 300,
    status: 'Paid',
  });
  assert.equal(pay.grossPay, 9000);
  assert.equal(pay.taxAmount, 1800);
  assert.equal(pay.netPay, 6900);
});

test('formatDurationSeconds renders HH:MM:SS reliably', () => {
  assert.equal(formatDurationSeconds(0), '00:00:00');
  assert.equal(formatDurationSeconds(3665), '01:01:05');
});

test('deriveStockStatus respects custom reorder threshold boundaries', () => {
  assert.equal(deriveStockStatus(0, 10), 'Out of Stock');
  assert.equal(deriveStockStatus(10, 10), 'Low Stock');
  assert.equal(deriveStockStatus(11, 10), 'In Stock');
  assert.equal(deriveStockStatus(4, 3), 'In Stock');
});

test('applyStockMovement updates total, warehouse split, and status without going negative', () => {
  const res = applyStockMovement(sampleProducts[2], -3, 'Kinshasa');
  assert.equal(res.previousStock, 5);
  assert.equal(res.nextStock, 2);
  assert.equal(res.actualDelta, -3);
  assert.equal(res.product.stockStatus, 'Low Stock');
  assert.equal(res.product.warehouseStock?.Kinshasa, 0);

  const clamped = applyStockMovement(res.product, -99, 'Lubumbashi');
  assert.equal(clamped.nextStock, 0);
  assert.equal(clamped.actualDelta, -2);
  assert.equal(clamped.product.stockStatus, 'Out of Stock');
});

test('transferWarehouseStock moves stock between hubs while keeping global stock constant', () => {
  const { product, transferredQty } = transferWarehouseStock(sampleProducts[0], 'Rotterdam', 'Kinshasa', 6);
  assert.equal(transferredQty, 6);
  assert.equal(product.stock, 42);
  assert.equal(product.warehouseStock?.Rotterdam, 8);
  assert.equal(product.warehouseStock?.Kinshasa, 24);
});

test('computeInventoryValuation and computeRecommendedReorderQty aggregate correctly', () => {
  const val = computeInventoryValuation(sampleProducts);
  assert.equal(val.totalUnits, 65);
  assert.equal(val.totalCostValue, 42 * 540 + 18 * 110 + 5 * 350);
  assert.equal(val.totalRetailValue, 42 * 981 + 18 * 199 + 5 * 609);
  assert.equal(val.potentialMargin, val.totalRetailValue - val.totalCostValue);
  assert.equal(val.alertCount, 1);

  assert.equal(computeRecommendedReorderQty(sampleProducts[0]), 0);
  assert.equal(computeRecommendedReorderQty(sampleProducts[2]), 25);
});

test('productsToCsv and parseCsvStockUpdates roundtrip safely', () => {
  const csv = productsToCsv(sampleProducts);
  assert.ok(csv.includes('AUR-101,Shanty Cotton Seat,Chair,981,540,42,12,In Stock,18,10,14'));

  const parsed = parseCsvStockUpdates('SKU,Stock\nAUR-101, 55\nAUR-103;18\nbad-line\nAUR-102,-5');
  assert.deepEqual(parsed, [
    { sku: 'AUR-101', stock: 55 },
    { sku: 'AUR-103', stock: 18 },
  ]);
});
