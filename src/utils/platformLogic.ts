export type WarehouseName = 'Kinshasa' | 'Lubumbashi' | 'Rotterdam';

export const WAREHOUSE_NAMES: WarehouseName[] = ['Kinshasa', 'Lubumbashi', 'Rotterdam'];

export type StockMovementType = 'Inbound' | 'Order' | 'Return' | 'Adjustment' | 'Transfer';

export interface StockMovement {
  id: string;
  date: string;
  productId: string;
  sku: string;
  productName: string;
  type: StockMovementType;
  delta: number;
  previousStock: number;
  nextStock: number;
  warehouse: string;
  reason: string;
  actor: string;
}

export type PurchaseOrderStatus = 'Draft' | 'Ordered' | 'Received';

export interface PurchaseOrderItem {
  productId: string;
  sku: string;
  productName: string;
  quantity: number;
  unitCost: number;
}

export interface PurchaseOrder {
  id: string;
  supplier: string;
  createdDate: string;
  expectedDate: string;
  warehouse: WarehouseName;
  status: PurchaseOrderStatus;
  items: PurchaseOrderItem[];
  totalCost: number;
}

export interface ProductItem {
  id: string;
  name: string;
  sku: string;
  category: string;
  price: number;
  margin: number;
  sold: number;
  stock: number;
  stockStatus: 'In Stock' | 'Low Stock' | 'Out of Stock';
  reorderThreshold?: number;
  costPrice?: number;
  warehouseStock?: Partial<Record<WarehouseName, number>>;
  image: string;
  vendors: { name: string; initials: string; color: string }[];
  rating: number;
  description: string;
}

export interface CartItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  image: string;
  variant?: string;
}

export interface InvoiceLineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export interface DealItem {
  id: string;
  title: string;
  company: string;
  contact: string;
  stage: 'Lead' | 'Qualified' | 'Proposal' | 'Negotiation' | 'Closed Won';
  value: number;
  probability: number;
  closeDate: string;
}

export interface PayrollRecord {
  id: string;
  name: string;
  department: string;
  baseSalary: number;
  bonus: number;
  taxRate: number;
  deductions: number;
  status: 'Paid' | 'Pending' | 'Review';
}

export function getProductThreshold(product: ProductItem): number {
  return Math.max(0, product.reorderThreshold ?? 10);
}

export function getProductCostPrice(product: ProductItem): number {
  return Number((product.costPrice ?? product.price * 0.6).toFixed(2));
}

export function getWarehouseBreakdown(product: ProductItem): Record<WarehouseName, number> {
  if (product.warehouseStock) {
    return {
      Kinshasa: Math.max(0, product.warehouseStock.Kinshasa ?? 0),
      Lubumbashi: Math.max(0, product.warehouseStock.Lubumbashi ?? 0),
      Rotterdam: Math.max(0, product.warehouseStock.Rotterdam ?? 0),
    };
  }
  return {
    Kinshasa: 0,
    Lubumbashi: 0,
    Rotterdam: Math.max(0, product.stock),
  };
}

export function deriveStockStatus(stock: number, reorderThreshold = 10): ProductItem['stockStatus'] {
  if (stock <= 0) return 'Out of Stock';
  if (stock <= Math.max(0, reorderThreshold)) return 'Low Stock';
  return 'In Stock';
}

export function applyStockMovement(
  product: ProductItem,
  delta: number,
  warehouse: WarehouseName = 'Kinshasa'
): {
  product: ProductItem;
  previousStock: number;
  nextStock: number;
  actualDelta: number;
} {
  const previousStock = Math.max(0, product.stock);
  const threshold = getProductThreshold(product);
  const breakdown = getWarehouseBreakdown(product);

  let remainingDelta = Math.trunc(delta);
  if (remainingDelta >= 0) {
    breakdown[warehouse] += remainingDelta;
  } else {
    let toDeduct = Math.min(previousStock, Math.abs(remainingDelta));
    const fromTarget = Math.min(breakdown[warehouse], toDeduct);
    breakdown[warehouse] -= fromTarget;
    toDeduct -= fromTarget;

    if (toDeduct > 0) {
      for (const hub of WAREHOUSE_NAMES) {
        if (toDeduct === 0) break;
        const take = Math.min(breakdown[hub], toDeduct);
        breakdown[hub] -= take;
        toDeduct -= take;
      }
    }
  }

  const nextStock = breakdown.Kinshasa + breakdown.Lubumbashi + breakdown.Rotterdam;
  const actualDelta = nextStock - previousStock;

  return {
    product: {
      ...product,
      stock: nextStock,
      stockStatus: deriveStockStatus(nextStock, threshold),
      warehouseStock: breakdown,
    },
    previousStock,
    nextStock,
    actualDelta,
  };
}

export function transferWarehouseStock(
  product: ProductItem,
  fromWarehouse: WarehouseName,
  toWarehouse: WarehouseName,
  quantity: number
): { product: ProductItem; transferredQty: number } {
  const breakdown = getWarehouseBreakdown(product);
  if (fromWarehouse === toWarehouse || quantity <= 0) {
    return { product: { ...product, warehouseStock: breakdown }, transferredQty: 0 };
  }
  const available = breakdown[fromWarehouse];
  const transferredQty = Math.min(available, Math.floor(quantity));
  if (transferredQty <= 0) {
    return { product: { ...product, warehouseStock: breakdown }, transferredQty: 0 };
  }
  breakdown[fromWarehouse] -= transferredQty;
  breakdown[toWarehouse] += transferredQty;
  const total = breakdown.Kinshasa + breakdown.Lubumbashi + breakdown.Rotterdam;
  return {
    product: {
      ...product,
      stock: total,
      stockStatus: deriveStockStatus(total, getProductThreshold(product)),
      warehouseStock: breakdown,
    },
    transferredQty,
  };
}

export function computeInventoryValuation(products: ProductItem[]): {
  totalUnits: number;
  totalCostValue: number;
  totalRetailValue: number;
  potentialMargin: number;
  inStockCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  alertCount: number;
} {
  let totalUnits = 0;
  let totalCostValue = 0;
  let totalRetailValue = 0;
  let inStockCount = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  for (const p of products) {
    const qty = Math.max(0, p.stock);
    const cost = getProductCostPrice(p);
    totalUnits += qty;
    totalCostValue += qty * cost;
    totalRetailValue += qty * p.price;

    if (p.stockStatus === 'In Stock') inStockCount += 1;
    else if (p.stockStatus === 'Low Stock') lowStockCount += 1;
    else outOfStockCount += 1;
  }

  return {
    totalUnits,
    totalCostValue: Number(totalCostValue.toFixed(2)),
    totalRetailValue: Number(totalRetailValue.toFixed(2)),
    potentialMargin: Number((totalRetailValue - totalCostValue).toFixed(2)),
    inStockCount,
    lowStockCount,
    outOfStockCount,
    alertCount: lowStockCount + outOfStockCount,
  };
}

export function computeRecommendedReorderQty(product: ProductItem, targetMultiplier = 3): number {
  const threshold = getProductThreshold(product);
  if (product.stock > threshold) return 0;
  const targetStock = Math.max(threshold * targetMultiplier, 15);
  return Math.max(1, targetStock - Math.max(0, product.stock));
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function productsToCsv(products: ProductItem[]): string {
  const headers = [
    'SKU',
    'Name',
    'Category',
    'Price',
    'CostPrice',
    'Stock',
    'ReorderThreshold',
    'Status',
    'Kinshasa',
    'Lubumbashi',
    'Rotterdam',
  ];
  const rows = products.map((p) => {
    const hubs = getWarehouseBreakdown(p);
    return [
      p.sku,
      p.name,
      p.category,
      p.price,
      getProductCostPrice(p),
      p.stock,
      getProductThreshold(p),
      p.stockStatus,
      hubs.Kinshasa,
      hubs.Lubumbashi,
      hubs.Rotterdam,
    ]
      .map(escapeCsvCell)
      .join(',');
  });
  return [headers.join(','), ...rows].join('\n');
}

export function parseCsvStockUpdates(csvText: string): { sku: string; stock: number }[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const updates: { sku: string; stock: number }[] = [];

  for (const line of lines) {
    const parts = line.split(/[;,]/).map((s) => s.trim().replace(/^"|"$/g, ''));
    if (parts.length < 2) continue;
    const sku = parts[0];
    if (!sku || sku.toLowerCase() === 'sku') continue;
    const numeric = Number(parts[1]);
    if (!Number.isFinite(numeric) || numeric < 0) continue;
    updates.push({ sku, stock: Math.floor(numeric) });
  }
  return updates;
}

export function filterAndPaginateProducts(
  products: ProductItem[],
  query: string,
  category: string,
  page: number,
  pageSize: number
): { items: ProductItem[]; total: number; totalPages: number; startIdx: number; endIdx: number } {
  const q = query.trim().toLowerCase();
  const filtered = products.filter((p) => {
    const matchesQuery =
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q);
    const matchesCat = !category || category === 'All' || p.category === category;
    return matchesQuery && matchesCat;
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const items = filtered.slice(startIdx, startIdx + pageSize);
  const endIdx = Math.min(startIdx + items.length, total);

  return { items, total, totalPages, startIdx: total === 0 ? 0 : startIdx + 1, endIdx };
}

export function calculateCartTotals(
  items: CartItem[],
  shippingFee = 25,
  taxRate = 0.08,
  discountPercent = 0
): { subtotal: number; discount: number; tax: number; shipping: number; total: number; itemCount: number } {
  const subtotal = items.reduce((sum, item) => sum + item.price * Math.max(0, item.quantity), 0);
  const itemCount = items.reduce((sum, item) => sum + Math.max(0, item.quantity), 0);
  const clampedDiscount = Math.min(Math.max(0, discountPercent), 100);
  const discount = Number(((subtotal * clampedDiscount) / 100).toFixed(2));
  const taxable = Math.max(0, subtotal - discount);
  const tax = Number((taxable * taxRate).toFixed(2));
  const shipping = items.length === 0 ? 0 : subtotal >= 500 ? 0 : shippingFee;
  const total = Number((taxable + tax + shipping).toFixed(2));

  return { subtotal: Number(subtotal.toFixed(2)), discount, tax, shipping, total, itemCount };
}

export function calculateInvoiceTotals(
  lines: InvoiceLineItem[],
  taxRate = 10,
  discountAmount = 0
): { subtotal: number; tax: number; discount: number; total: number } {
  const subtotal = lines.reduce(
    (sum, line) => sum + Math.max(0, line.quantity) * Math.max(0, line.unitPrice),
    0
  );
  const discount = Math.min(Math.max(0, discountAmount), subtotal);
  const afterDiscount = Math.max(0, subtotal - discount);
  const tax = Number(((afterDiscount * Math.max(0, taxRate)) / 100).toFixed(2));
  const total = Number((afterDiscount + tax).toFixed(2));
  return {
    subtotal: Number(subtotal.toFixed(2)),
    tax,
    discount: Number(discount.toFixed(2)),
    total,
  };
}

export function computePipelineSummary(deals: DealItem[]): {
  totalValue: number;
  weightedValue: number;
  closedWonValue: number;
  conversionRate: number;
} {
  if (deals.length === 0) {
    return { totalValue: 0, weightedValue: 0, closedWonValue: 0, conversionRate: 0 };
  }
  const totalValue = deals.reduce((s, d) => s + d.value, 0);
  const weightedValue = Number(
    deals.reduce((s, d) => s + d.value * (d.probability / 100), 0).toFixed(2)
  );
  const closedWon = deals.filter((d) => d.stage === 'Closed Won');
  const closedWonValue = closedWon.reduce((s, d) => s + d.value, 0);
  const conversionRate = Number(((closedWon.length / deals.length) * 100).toFixed(1));
  return { totalValue, weightedValue, closedWonValue, conversionRate };
}

export function calculatePayrollEntry(record: PayrollRecord): {
  grossPay: number;
  taxAmount: number;
  netPay: number;
} {
  const grossPay = Number((record.baseSalary + record.bonus).toFixed(2));
  const taxAmount = Number(((grossPay * record.taxRate) / 100).toFixed(2));
  const netPay = Number(Math.max(0, grossPay - taxAmount - record.deductions).toFixed(2));
  return { grossPay, taxAmount, netPay };
}

export function formatDurationSeconds(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return [hrs, mins, secs].map((v) => String(v).padStart(2, '0')).join(':');
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amount);
}
