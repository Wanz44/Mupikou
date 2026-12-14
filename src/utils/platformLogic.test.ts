import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterAndPaginateProducts,
  calculateCartTotals,
  calculateInvoiceTotals,
  computePipelineSummary,
  calculatePayrollEntry,
  formatDurationSeconds,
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
