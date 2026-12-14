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
