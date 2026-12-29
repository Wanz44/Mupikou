import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  CheckCircle2,
  Printer,
  Download,
  Upload,
  AlertTriangle,
  PackagePlus,
} from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { Can } from '../../components/auth/Can';
import { ASSETS } from '../../data/seedData';
import {
  WAREHOUSE_NAMES,
  formatCurrency,
  getProductCostPrice,
  getProductThreshold,
  getWarehouseBreakdown,
  productsToCsv,
  type WarehouseName,
} from '../../utils/platformLogic';
import { translateToken } from '../../utils/i18n';
import {
  PurchaseOrdersView,
  StockMovementsView,
  StockValuationStrip,
  WarehousesTransferView,
} from './StockManagementViews';

export function EcommerceAdminApp({ subRoute }: { subRoute: string }) {
  const {
    products,
    addProduct,
    adjustProductStock,
    updateProductThreshold,
    importInventoryCsv,
    restoreOrderStock,
    orders,
    updateOrderStatus,
    addOrder,
    invoices,
    navigate,
    showToast,
    settings,
    tr,
    can,
    canRead,
  } = useAurora();
  const lang = settings.language;
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [alertsOnly, setAlertsOnly] = useState(false);

  // CSV Import panel state
  const [csvDrawerOpen, setCsvDrawerOpen] = useState(subRoute === 'import-excel');
  const [csvText, setCsvText] = useState('SKU,Stock\nAUR-SM-12,18\nAUR-RR-03,24');
  const [csvWarehouse, setCsvWarehouse] = useState<WarehouseName>('Kinshasa');

  React.useEffect(() => {
    if (subRoute === 'import-excel') {
      setCsvDrawerOpen(true);
    }
  }, [subRoute]);

  // New Product form
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('MPK-NEW-99');
  const [prodCategory, setProdCategory] = useState('Sofa');
  const [prodPrice, setProdPrice] = useState('450');
  const [prodCostPrice, setProdCostPrice] = useState('260');
  const [prodStock, setProdStock] = useState('25');
  const [prodThreshold, setProdThreshold] = useState('10');
  const [prodWarehouse, setProdWarehouse] = useState<WarehouseName>('Kinshasa');

  // Create order form
  const [custName, setCustName] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id || '1');
  const [qty, setQty] = useState(1);

  // Refund queue
  const [refunds, setRefunds] = useState([
    { id: 'RF-204', orderId: '#AUR-4816', customer: 'Lukas Weber', reason: 'Damaged leg in transit', amount: 981, status: 'Pending' },
    { id: 'RF-203', customer: 'Claire Dubois', orderId: '#AUR-4799', reason: 'Color mismatch', amount: 427, status: 'Approved' },
  ]);

  const alertCount = useMemo(
    () => products.filter((p) => p.stock <= getProductThreshold(p)).length,
    [products]
  );

  const filteredProducts = products.filter((p) => {
    const mQ =
      !search ||
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.sku.toLowerCase().includes(search.toLowerCase());
    const mC = categoryFilter === 'All' || p.category === categoryFilter;
    const mAlert = !alertsOnly || p.stock <= getProductThreshold(p);
    return mQ && mC && mAlert;
  });

  const handleExportCsv = () => {
    const csv = productsToCsv(products);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'mupikou-inventory.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(
      tr(
        'Inventory exported to CSV',
        'Inventaire exporté en CSV',
        'Inventario exportado a CSV',
        'Bestand als CSV exportiert'
      )
    );
  };

  const handleApplyCsvImport = (e: React.FormEvent) => {
    e.preventDefault();
    const { updatedCount, notFoundSkus } = importInventoryCsv(csvText, csvWarehouse);
    if (updatedCount > 0) {
      showToast(
        tr(
          `${updatedCount} SKU(s) updated locally (pending server sync).`,
          `${updatedCount} référence(s) mise(s) à jour localement (en attente de synchronisation).`,
          `${updatedCount} SKU(s) actualizados localmente.`,
          `${updatedCount} SKU(s) lokal aktualisiert.`
        ),
        'warning'
      );
      setCsvDrawerOpen(false);
    } else if (notFoundSkus.length > 0) {
      showToast(
        tr(
          `Unknown SKU(s): ${notFoundSkus.join(', ')}. Verify references and retry.`,
          `SKU inconnu(s) : ${notFoundSkus.join(', ')}. Vérifiez les références puis réessayez.`,
          `SKU(s) no encontrado(s): ${notFoundSkus.join(', ')}`,
          `Unbekannte SKU(s): ${notFoundSkus.join(', ')}`
        ),
        'error'
      );
    } else {
      showToast(
        tr(
          'No stock changes detected in CSV',
          'Aucune modification de stock détectée dans le CSV',
          'Sin cambios de stock en el CSV',
          'Keine Bestandsänderungen in der CSV erkannt'
        ),
        'warning'
      );
    }
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return;
    const priceNum = Number(prodPrice) || 299;
    const costNum = Number(prodCostPrice) || Math.round(priceNum * 0.6);
    const stockNum = Math.max(0, Number(prodStock) || 0);
    const thresholdNum = Math.max(0, Number(prodThreshold) || 10);
    const warehouseStock = {
      Kinshasa: prodWarehouse === 'Kinshasa' ? stockNum : 0,
      Lubumbashi: prodWarehouse === 'Lubumbashi' ? stockNum : 0,
      Rotterdam: prodWarehouse === 'Rotterdam' ? stockNum : 0,
    };

    addProduct({
      name: prodName.trim(),
      sku: prodSku.trim(),
      category: prodCategory,
      price: priceNum,
      costPrice: costNum,
      margin: priceNum,
      sold: 0,
      stock: stockNum,
      reorderThreshold: thresholdNum,
      stockStatus: stockNum <= 0 ? 'Out of Stock' : stockNum <= thresholdNum ? 'Low Stock' : 'In Stock',
      warehouseStock,
      image: ASSETS.softCouch,
      vendors: [{ name: 'Captain', initials: 'CP', color: 'bg-blue-500' }],
      rating: 5.0,
      description: tr(
        'Newly listed commercial catalog item.',
        'Article nouvellement publié au catalogue.',
        'Artículo recién publicado en catálogo.',
        'Neu veröffentlichter Katalogartikel.'
      ),
    });
    setProdName('');
    showToast(
      tr(
        'Product added locally (pending server sync).',
        'Produit ajouté localement (en attente de synchronisation serveur).',
        'Producto añadido localmente.',
        'Produkt lokal hinzugefügt.'
      ),
      'warning'
    );
    navigate('/apps/ecommerce/admin/product-list');
  };

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim() || !custEmail.trim()) return;
    const prod = products.find((p) => p.id === selectedProdId) || products[0];
    if (!prod) return;
    const safeQty = Math.max(1, Math.min(qty, Math.max(1, prod.stock || qty)));

    addOrder({
      id: `#MPK-${Math.floor(4822 + Math.random() * 100)}`,
      customer: custName.trim(),
      email: custEmail.trim(),
      date: new Date().toLocaleDateString(undefined, { month: 'short', day: '2-digit', year: 'numeric' }),
      items: safeQty,
      total: prod.price * safeQty,
      payment: 'Paid',
      status: 'Processing',
      lineItems: [
        {
          productId: prod.id,
          name: prod.name,
          quantity: safeQty,
          unitPrice: prod.price,
        },
      ],
    });
    setCustName('');
    setCustEmail('');
    showToast(
      tr(
        `Order created locally (${safeQty} unit(s), pending server sync).`,
        `Commande créée localement (${safeQty} unité(s), en attente de synchronisation serveur).`,
        `Pedido creado localmente (${safeQty} unidad(es)).`,
        `Bestellung lokal erstellt (${safeQty} Stk.).`
      ),
      'warning'
    );
    navigate('/apps/ecommerce/admin/order-list');
  };

  const tabBar = (
    <div className="px-6 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap items-center gap-2">
      {[
        { label: tr('Product List', 'Liste produits', 'Lista de productos', 'Produktliste'), path: '/apps/ecommerce/admin/product-list', allowed: canRead('products') },
        { label: tr('Product Listing', 'Publier un produit', 'Publicar producto', 'Produkt veröffentlichen'), path: '/apps/ecommerce/admin/product-listing', allowed: can('create', 'products') },
        { label: tr('Stock Movements', 'Mouvements de stock', 'Movimientos de stock', 'Lagerbewegungen'), path: '/apps/ecommerce/admin/stock-movements', allowed: canRead('products') },
        { label: tr('Warehouses', 'Entrepôts', 'Almacenes', 'Lagerhäuser'), path: '/apps/ecommerce/admin/warehouses', allowed: canRead('products') },
        {
          label: tr('Purchase Orders', 'Réapprovisionnement', 'Órdenes de compra', 'Bestellaufträge'),
          path: '/apps/ecommerce/admin/purchase-orders',
          badge: alertCount > 0 ? alertCount : undefined,
          allowed: canRead('vendors'),
        },
        { label: tr('Order List', 'Liste commandes', 'Lista de pedidos', 'Bestellliste'), path: '/apps/ecommerce/admin/order-list', allowed: canRead('sales') },
        { label: tr('Order Details', 'Détails commande', 'Detalles del pedido', 'Bestelldetails'), path: '/apps/ecommerce/admin/order', allowed: canRead('sales') },
        { label: tr('Create Order', 'Créer commande', 'Crear pedido', 'Bestellung anlegen'), path: '/apps/ecommerce/admin/create-order', allowed: can('create', 'sales') },
        { label: tr('Refunds', 'Remboursements', 'Reembolsos', 'Erstattungen'), path: '/apps/ecommerce/admin/refund', allowed: canRead('sales') },
        { label: tr('Invoice List', 'Liste factures', 'Lista de facturas', 'Rechnungsliste'), path: '/apps/ecommerce/admin/invoice-list', allowed: canRead('sales') },
        { label: tr('Invoice View', 'Aperçu facture', 'Vista de factura', 'Rechnungsansicht'), path: '/apps/ecommerce/admin/invoice', allowed: canRead('sales') },
      ]
        .filter((t) => t.allowed)
        .map((t) => {
          const active = `/apps/ecommerce/admin/${subRoute}` === t.path;
          return (
            <button
              key={t.path}
              type="button"
              onClick={() => navigate(t.path)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[var(--aurora-primary)] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
              }`}
            >
              {t.label}
              {t.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                    active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
    </div>
  );

  if (subRoute === 'stock-in') {
    return <StockMovementsView tabBar={tabBar} initialFilter="Inbound" />;
  }

  if (subRoute === 'stock-out') {
    return <StockMovementsView tabBar={tabBar} initialFilter="Order" />;
  }

  if (subRoute === 'stock-movements') {
    return <StockMovementsView tabBar={tabBar} initialFilter="All" />;
  }

  if (subRoute === 'warehouses') {
    return <WarehousesTransferView tabBar={tabBar} />;
  }

  if (subRoute === 'purchase-orders') {
    return <PurchaseOrdersView tabBar={tabBar} />;
  }

  if (subRoute === 'product-listing') {
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {tabBar}
        <div className="p-6 max-w-4xl space-y-6">
          <div>
            <h1 className="text-xl font-bold">
              {tr('Add / Publish Product Listing', 'Ajouter / Publier une fiche produit', 'Añadir / Publicar producto', 'Produkt hinzufügen / veröffentlichen')}
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              {tr(
                'Configure SKU, purchase cost, pricing, reorder threshold, and initial hub allocation',
                'Configurez la référence SKU, le coût d’achat, le tarif, le seuil d’alerte et l’entrepôt initial',
                'Configura SKU, coste, precio, umbral de alerta y almacén inicial',
                'SKU, Einkaufspreis, Verkaufspreis, Schwellenwert und Lager konfigurieren'
              )}
            </p>
          </div>
          <form onSubmit={handleCreateProduct} className="grid grid-cols-1 md:grid-cols-2 gap-4 p-6 rounded-xl border border-[var(--aurora-border)]">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">{tr('Product Title', 'Nom du produit', 'Nombre del producto', 'Produktname')}</label>
              <input
                type="text"
                required
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder={tr('e.g. Oslo Linen Lounge Sofa', 'ex. Canapé Oslo en lin', 'ej. Sofá Oslo de lino', 'z. B. Oslo Leinen-Sofa')}
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">{tr('SKU', 'Référence SKU', 'SKU', 'SKU')}</label>
              <input
                type="text"
                required
                value={prodSku}
                onChange={(e) => setProdSku(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">{tr('Category', 'Catégorie', 'Categoría', 'Kategorie')}</label>
              <select
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-sm outline-none"
              >
                <option value="Sofa">{translateToken('Sofa', lang)}</option>
                <option value="Chair">{translateToken('Chair', lang)}</option>
                <option value="Bed">{translateToken('Bed', lang)}</option>
                <option value="Table">{translateToken('Table', lang)}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">{tr('Unit Price ($)', 'Prix de vente ($)', 'Precio venta ($)', 'Verkaufspreis ($)')}</label>
              <input
                type="number"
                min="1"
                required
                value={prodPrice}
                onChange={(e) => setProdPrice(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">{tr('Purchase Cost ($)', 'Coût d’achat ($)', 'Coste unitario ($)', 'Einkaufspreis ($)')}</label>
              <input
                type="number"
                min="1"
                required
                value={prodCostPrice}
                onChange={(e) => setProdCostPrice(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">{tr('Initial Stock Units', 'Stock initial (unités)', 'Stock inicial (unidades)', 'Anfangsbestand (Einheiten)')}</label>
              <input
                type="number"
                min="0"
                required
                value={prodStock}
                onChange={(e) => setProdStock(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5">{tr('Alert Threshold', 'Seuil d’alerte', 'Umbral mínimo', 'Meldebestand')}</label>
              <input
                type="number"
                min="0"
                required
                value={prodThreshold}
                onChange={(e) => setProdThreshold(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-sm outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1.5">{tr('Initial Warehouse', 'Entrepôt initial', 'Almacén inicial', 'Eingangslager')}</label>
              <select
                value={prodWarehouse}
                onChange={(e) => setProdWarehouse(e.target.value as WarehouseName)}
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-sm outline-none"
              >
                {WAREHOUSE_NAMES.map((w) => (
                  <option key={w} value={w}>
                    {w}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2 flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/apps/ecommerce/admin/product-list')}
                className="px-4 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
              >
                {tr('Cancel', 'Annuler', 'Cancelar', 'Abbrechen')}
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                {tr('Publish Product', 'Publier le produit', 'Publicar producto', 'Produkt veröffentlichen')}
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  if (subRoute === 'order-list') {
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {tabBar}
        <div className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold">{tr('Admin Order List', 'Gestion des commandes', 'Lista de pedidos', 'Bestellverwaltung')}</h1>
              <p className="text-xs text-slate-500">
                {tr(
                  'Manage fulfillment statuses — cancelling a linked order automatically restores inventory',
                  'Gérez les statuts d’expédition — annuler une commande liée réintègre automatiquement le stock',
                  'Gestiona envíos: cancelar un pedido restaura automáticamente el stock',
                  'Versandstatus verwalten — Stornierung bucht Bestand automatisch zurück'
                )}
              </p>
            </div>
            <Can I="create" a="sales">
              <button
                type="button"
                onClick={() => navigate('/apps/ecommerce/admin/create-order')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> {tr('Create Order', 'Créer une commande', 'Crear pedido', 'Bestellung anlegen')}
              </button>
            </Can>
          </div>
          <div className="overflow-x-auto border border-[var(--aurora-border)] rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4">{tr('Order ID', 'N° Commande', 'ID Pedido', 'Bestell-Nr.')}</th>
                  <th className="py-3 px-4">{tr('Customer', 'Client', 'Cliente', 'Kunde')}</th>
                  <th className="py-3 px-4">{tr('Date', 'Date', 'Fecha', 'Datum')}</th>
                  <th className="py-3 px-4">{tr('Items', 'Articles', 'Artículos', 'Artikel')}</th>
                  <th className="py-3 px-4">{tr('Total', 'Total', 'Total', 'Gesamt')}</th>
                  <th className="py-3 px-4">{tr('Status', 'Statut', 'Estado', 'Status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4 font-mono-num font-semibold text-[var(--aurora-primary)]">
                      <button type="button" onClick={() => navigate('/apps/ecommerce/admin/order')} className="hover:underline">
                        {o.id}
                      </button>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900 dark:text-white">{o.customer}</div>
                      <div className="text-slate-500">{o.email}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-500">{o.date}</td>
                    <td className="py-3 px-4 tabular-nums">{o.items}</td>
                    <td className="py-3 px-4 font-semibold tabular-nums">{formatCurrency(o.total)}</td>
                    <td className="py-3 px-4">
                      <Can
                        I="update"
                        a="sales"
                        fallback={<span className="font-semibold">{translateToken(o.status, lang)}</span>}
                      >
                        <select
                          aria-label={`${tr('Order status for', 'Statut de la commande', 'Estado del pedido', 'Bestellstatus für')} ${o.id}`}
                          value={o.status}
                          onChange={(e) => {
                            const nextStatus = e.target.value as typeof o.status;
                            updateOrderStatus(o.id, nextStatus);
                            showToast(
                              nextStatus === 'Cancelled' && o.lineItems?.length
                                ? tr(
                                    `Order ${o.id} cancelled locally (pending server sync).`,
                                    `Commande ${o.id} annulée localement (en attente de synchronisation serveur).`,
                                    `Pedido ${o.id} cancelado localmente.`,
                                    `Bestellung ${o.id} lokal storniert.`
                                  )
                                : tr(
                                    `Order ${o.id} updated locally (pending server sync).`,
                                    `Commande ${o.id} modifiée localement (en attente de synchronisation serveur).`,
                                    `Pedido ${o.id} actualizado localmente.`,
                                    `Bestellung ${o.id} lokal aktualisiert.`
                                  ),
                              'warning'
                            );
                          }}
                          className="px-2.5 py-1 rounded-md border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-medium"
                        >
                          <option value="Pending">{translateToken('Pending', lang)}</option>
                          <option value="Processing">{translateToken('Processing', lang)}</option>
                          <option value="Shipped">{translateToken('Shipped', lang)}</option>
                          <option value="Delivered">{translateToken('Delivered', lang)}</option>
                          <option value="Cancelled">{translateToken('Cancelled', lang)}</option>
                        </select>
                      </Can>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (subRoute === 'order') {
    const order = orders[0];
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {tabBar}
        <div className="p-6 max-w-4xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold">{tr('Order Details', 'Détails de la commande', 'Detalles del pedido', 'Bestelldetails')} {order.id}</h1>
              <p className="text-xs text-slate-500">{tr('Placed', 'Passée le', 'Realizado el', 'Aufgegeben am')} {order.date} · {order.customer} ({order.email})</p>
            </div>
            <span className="px-3 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-semibold">{translateToken(order.status, lang)}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl border border-[var(--aurora-border)]">
              <div className="text-xs font-semibold text-slate-500 mb-1">{tr('Shipping Address', 'Adresse de livraison', 'Dirección de envío', 'Lieferadresse')}</div>
              <div className="text-xs leading-relaxed">24 Rue du Faubourg Saint-Honoré, 75008 Paris, France</div>
            </div>
            <div className="p-4 rounded-xl border border-[var(--aurora-border)]">
              <div className="text-xs font-semibold text-slate-500 mb-1">{tr('Payment Method', 'Mode de paiement', 'Método de pago', 'Zahlungsmethode')}</div>
              <div className="text-xs leading-relaxed">Corporate Visa •••• 4829 ({translateToken(order.payment, lang)})</div>
            </div>
            <div className="p-4 rounded-xl border border-[var(--aurora-border)]">
              <div className="text-xs font-semibold text-slate-500 mb-1">{tr('Order Total', 'Total commande', 'Total del pedido', 'Bestellsumme')}</div>
              <div className="text-lg font-bold tabular-nums">{formatCurrency(order.total)}</div>
            </div>
          </div>

          <div className="p-5 rounded-xl border border-[var(--aurora-border)] space-y-3">
            <h2 className="text-sm font-bold">{tr('Fulfillment Timeline', 'Suivi d’expédition', 'Cronología de envío', 'Versandverlauf')}</h2>
            {[
              { step: tr('Order placed & payment authorized', 'Commande validée & paiement autorisé', 'Pedido realizado y pago autorizado', 'Bestellung aufgegeben & Zahlung autorisiert'), time: tr('Dec 13, 09:12 AM', '13 déc., 09h12', '13 dic., 09:12', '13. Dez., 09:12'), done: true },
              { step: tr('Allocated from Hub Kinshasa / Rotterdam', 'Allouée depuis l’entrepôt Kinshasa / Rotterdam', 'Asignado desde almacén Kinshasa / Róterdam', 'Aus Lager Kinshasa / Rotterdam zugewiesen'), time: tr('Dec 13, 10:05 AM', '13 déc., 10h05', '13 dic., 10:05', '13. Dez., 10:05'), done: true },
              { step: tr('Carrier pickup scheduled', 'Enlèvement transporteur planifié', 'Recogida programada', 'Abholung durch Spediteur geplant'), time: tr('Dec 13, 02:00 PM', '13 déc., 14h00', '13 dic., 14:00', '13. Dez., 14:00'), done: false },
            ].map((s) => (
              <div key={s.step} className="flex items-center justify-between text-xs py-1.5">
                <span className="flex items-center gap-2">
                  <CheckCircle2 className={`w-4 h-4 ${s.done ? 'text-emerald-600' : 'text-slate-300'}`} />
                  {s.step}
                </span>
                <span className="text-slate-500">{s.time}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (subRoute === 'create-order') {
    const selectedProd = products.find((p) => p.id === selectedProdId) || products[0];
    const insufficient = selectedProd && qty > selectedProd.stock;

    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {tabBar}
        <div className="p-6 max-w-2xl space-y-5">
          <div>
            <h1 className="text-xl font-bold">{tr('Create Manual Order', 'Créer une commande manuelle', 'Crear pedido manual', 'Manuelle Bestellung anlegen')}</h1>
            <p className="text-xs text-slate-500 mt-1">
              {tr(
                'Submitting this order automatically deducts inventory and logs an audit movement',
                'La validation déduit automatiquement le stock disponible et enregistre un mouvement d’audit',
                'Al enviar el pedido se descuenta automáticamente del inventario',
                'Das Absenden zieht die Menge automatisch vom Lagerbestand ab'
              )}
            </p>
          </div>
          <form onSubmit={handleCreateOrder} className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Customer Name', 'Nom du client', 'Nombre del cliente', 'Kundenname')}</label>
              <input
                type="text"
                required
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder={tr('e.g. Jean-Luc Moreau', 'ex. Jean-Luc Moreau', 'ej. Jean-Luc Moreau', 'z. B. Jean-Luc Moreau')}
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-sm outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">{tr('Customer Email', 'E-mail du client', 'Correo del cliente', 'Kunden-E-Mail')}</label>
              <input
                type="email"
                required
                value={custEmail}
                onChange={(e) => setCustEmail(e.target.value)}
                placeholder="jl.moreau@studio.fr"
                className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-sm outline-none"
              />
            </div>
            <div className="grid grid-cols-3 gap-4">
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">{tr('Product', 'Produit', 'Producto', 'Produkt')}</label>
                <select
                  value={selectedProdId}
                  onChange={(e) => setSelectedProdId(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-sm"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id} disabled={p.stock <= 0}>
                      {p.name} (${p.price}) · {tr('Stock', 'Stock', 'Stock', 'Bestand')}: {p.stock}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Qty', 'Qté', 'Cant.', 'Menge')}</label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, selectedProd?.stock || 1)}
                  value={qty}
                  onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-sm"
                />
              </div>
            </div>
            {insufficient && (
              <div className="p-3 rounded-lg bg-amber-50 text-amber-800 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                {tr(
                  `Only ${selectedProd.stock} unit(s) currently available in stock.`,
                  `Seulement ${selectedProd.stock} unité(s) disponible(s) en stock.`,
                  `Solo quedan ${selectedProd.stock} unidad(es) en stock.`,
                  `Nur ${selectedProd.stock} Einheit(en) auf Lager.`
                )}
              </div>
            )}
            <button
              type="submit"
              disabled={!selectedProd || selectedProd.stock <= 0}
              className="px-5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold disabled:opacity-40"
            >
              {tr('Submit Order', 'Valider la commande', 'Enviar pedido', 'Bestellung absenden')}
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (subRoute === 'refund') {
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {tabBar}
        <div className="p-6 space-y-5">
          <h1 className="text-xl font-bold">{tr('Refund Requests', 'Demandes de remboursement', 'Solicitudes de reembolso', 'Erstattungsanträge')}</h1>
          <div className="border border-[var(--aurora-border)] rounded-xl divide-y divide-[var(--aurora-border)]">
            {refunds.map((rf) => (
              <div key={rf.id} className="p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-semibold">{rf.id} · {tr('Order', 'Commande', 'Pedido', 'Bestellung')} {rf.orderId} ({rf.customer})</div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {tr('Reason', 'Motif', 'Motivo', 'Grund')}: {rf.reason === 'Damaged leg in transit' ? tr('Damaged leg in transit', 'Pied endommagé pendant le transport', 'Pata dañada en tránsito', 'Transportschaden am Standbein') : tr('Color mismatch', 'Couleur non conforme', 'Color diferente', 'Farbabweichung')} · {tr('Amount', 'Montant', 'Importe', 'Betrag')}: {formatCurrency(rf.amount)}
                  </div>
                </div>
                {rf.status === 'Pending' ? (
                  <Can
                    I="update"
                    a="sales"
                    fallback={<span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 text-xs font-semibold">{translateToken(rf.status, lang)}</span>}
                  >
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRefunds((prev) => prev.map((x) => (x.id === rf.id ? { ...x, status: 'Approved' } : x)));
                          restoreOrderStock(rf.orderId, `Refund ${rf.id} approved`);
                          showToast(
                            tr(
                              `Refund ${rf.id} approved locally (pending server sync).`,
                              `Remboursement ${rf.id} approuvé localement (en attente de synchronisation serveur).`,
                              `Reembolso ${rf.id} aprobado localmente.`,
                              `Erstattung ${rf.id} lokal genehmigt.`
                            ),
                            'warning'
                          );
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        {tr('Approve Refund', 'Approuver', 'Aprobar reembolso', 'Genehmigen')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRefunds((prev) => prev.map((x) => (x.id === rf.id ? { ...x, status: 'Declined' } : x)));
                          showToast(
                            tr(
                              `Refund ${rf.id} declined locally (not saved to the server).`,
                              `Action simulée : remboursement ${rf.id} refusé localement.`,
                              `Reembolso ${rf.id} rechazado localmente.`,
                              `Erstattung ${rf.id} lokal abgelehnt.`
                            ),
                            'warning'
                          );
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
                      >
                        {tr('Decline', 'Refuser', 'Rechazar', 'Ablehnen')}
                      </button>
                    </div>
                  </Can>
                ) : (
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-semibold">{translateToken(rf.status, lang)}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (subRoute === 'invoice-list' || subRoute === 'invoice') {
    const inv = invoices[0];
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {tabBar}
        <div className="p-6 space-y-5">
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold">
              {subRoute === 'invoice'
                ? `${tr('E-commerce Invoice', 'Facture E-commerce', 'Factura E-commerce', 'E-Commerce-Rechnung')} ${inv.id}`
                : tr('Storefront Invoices', 'Factures de la boutique', 'Facturas de la tienda', 'Shop-Rechnungen')}
            </h1>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5" /> {tr('Print Invoice', 'Imprimer la facture', 'Imprimir factura', 'Rechnung drucken')}
            </button>
          </div>
          <div className="border border-[var(--aurora-border)] rounded-xl overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                  <th className="py-3 px-4">{tr('Invoice', 'Facture', 'Factura', 'Rechnung')}</th>
                  <th className="py-3 px-4">{tr('Client', 'Client', 'Cliente', 'Kunde')}</th>
                  <th className="py-3 px-4">{tr('Issued', 'Émise le', 'Emitida', 'Ausgestellt')}</th>
                  <th className="py-3 px-4">{tr('Due', 'Échéance', 'Vencimiento', 'Fällig')}</th>
                  <th className="py-3 px-4">{tr('Status', 'Statut', 'Estado', 'Status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
                {invoices.map((item) => (
                  <tr key={item.id}>
                    <td className="py-3 px-4 font-mono-num font-semibold text-[var(--aurora-primary)]">{item.id}</td>
                    <td className="py-3 px-4 font-medium">{item.client}</td>
                    <td className="py-3 px-4 text-slate-500">{item.issueDate}</td>
                    <td className="py-3 px-4 text-slate-500">{item.dueDate}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-semibold">{translateToken(item.status, lang)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Default: Enhanced Product Inventory List
  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      {tabBar}
      <div className="p-6 space-y-5">
        <StockValuationStrip onFilterAlerts={() => setAlertsOnly((prev) => !prev)} alertsOnly={alertsOnly} />

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold">{tr('Product Inventory List', 'Inventaire des produits', 'Inventario de productos', 'Produktbestand')}</h1>
            <p className="text-xs text-slate-500">
              {tr(
                'Adjust stock inline, edit SKU alert thresholds, inspect multi-warehouse balances, or sync via CSV',
                'Ajustez le stock en direct, modifiez les seuils d’alerte, suivez les entrepôts ou importez en CSV',
                'Ajusta el stock en línea, edita umbrales, consulta almacenes o sincroniza vía CSV',
                'Bestand direkt anpassen, Schwellenwerte ändern, Lager prüfen oder per CSV abgleichen'
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={tr('Search SKU or title...', 'Rechercher SKU ou nom...', 'Buscar SKU o título...', 'SKU oder Name suchen...')}
                className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs outline-none"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label={tr('Filter category', 'Filtrer par catégorie', 'Filtrar categoría', 'Kategorie filtern')}
              className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs"
            >
              <option value="All">{tr('All Categories', 'Toutes catégories', 'Todas las categorías', 'Alle Kategorien')}</option>
              <option value="Sofa">{translateToken('Sofa', lang)}</option>
              <option value="Chair">{translateToken('Chair', lang)}</option>
              <option value="Bed">{translateToken('Bed', lang)}</option>
            </select>
            <button
              type="button"
              onClick={() => setAlertsOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold ${
                alertsOnly
                  ? 'border-amber-500 bg-amber-50 text-amber-800'
                  : 'border-[var(--aurora-border)] text-slate-600 dark:text-slate-300'
              }`}
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              {tr('Low Stock', 'Alertes', 'Alertas', 'Warnungen')} ({alertCount})
            </button>
            <Can I="export" a="analytics">
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                {tr('Export CSV', 'Exporter CSV', 'Exportar CSV', 'CSV-Export')}
              </button>
            </Can>
            <Can I="adjust_stock" a="products">
              <button
                type="button"
                onClick={() => setCsvDrawerOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Upload className="w-3.5 h-3.5" />
                {tr('Import CSV', 'Importer CSV', 'Importar CSV', 'CSV-Import')}
              </button>
            </Can>
            <Can I="create" a="products">
              <button
                type="button"
                onClick={() => navigate('/apps/ecommerce/admin/product-listing')}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                <Plus className="w-3.5 h-3.5" /> {tr('Add Product', 'Ajouter un produit', 'Añadir producto', 'Produkt hinzufügen')}
              </button>
            </Can>
          </div>
        </div>

        {csvDrawerOpen && (
          <form
            onSubmit={handleApplyCsvImport}
            className="p-4 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold">
                {tr('Bulk CSV Stock Sync (SKU,NewStock)', 'Synchronisation CSV en masse (SKU,NouveauStock)', 'Sincronización masiva CSV (SKU,Stock)', 'CSV-Massenabgleich (SKU,Bestand)')}
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span>{tr('Target Hub:', 'Entrepôt cible :', 'Almacén:', 'Ziellager:')}</span>
                <select
                  value={csvWarehouse}
                  onChange={(e) => setCsvWarehouse(e.target.value as WarehouseName)}
                  className="px-2.5 py-1 rounded-md border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs"
                >
                  {WAREHOUSE_NAMES.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <textarea
              rows={3}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              aria-label={tr('CSV stock data', 'Données stock CSV', 'Datos CSV', 'CSV-Bestandsdaten')}
              className="w-full p-2.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] font-mono-num text-xs outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCsvDrawerOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
              >
                {tr('Close', 'Fermer', 'Cerrar', 'Schließen')}
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                {tr('Apply CSV Stock', 'Appliquer le CSV', 'Aplicar CSV', 'CSV anwenden')}
              </button>
            </div>
          </form>
        )}

        <div className="overflow-x-auto border border-[var(--aurora-border)] rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">{tr('Product & Warehouses', 'Produit & Entrepôts', 'Producto y almacenes', 'Produkt & Lager')}</th>
                <th className="py-3 px-4">{tr('SKU', 'SKU', 'SKU', 'SKU')}</th>
                <th className="py-3 px-4">{tr('Category', 'Catégorie', 'Categoría', 'Kategorie')}</th>
                <th className="py-3 px-4 text-right">{tr('Price / Cost', 'Prix / Coût', 'Precio / Coste', 'Preis / Einkauf')}</th>
                <th className="py-3 px-4 text-center">{tr('Stock Adjust', 'Ajuster Stock', 'Ajustar Stock', 'Bestand')}</th>
                <th className="py-3 px-4 text-center">{tr('Threshold', 'Seuil alerte', 'Umbral', 'Meldeschwelle')}</th>
                <th className="py-3 px-4 text-right">{tr('Status', 'Statut', 'Estado', 'Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {filteredProducts.map((p) => {
                const hubs = getWarehouseBreakdown(p);
                const threshold = getProductThreshold(p);
                const cost = getProductCostPrice(p);
                return (
                  <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        <img
                          src={p.image}
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover border border-slate-100 shrink-0"
                        />
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">{p.name}</div>
                          <div className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                            KIN: {hubs.Kinshasa} · LUB: {hubs.Lubumbashi} · RTM: {hubs.Rotterdam}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono-num text-slate-500">{p.sku}</td>
                    <td className="py-3 px-4">{translateToken(p.category, lang)}</td>
                    <td className="py-3 px-4 text-right tabular-nums">
                      <div className="font-semibold">{formatCurrency(p.price)}</div>
                      <div className="text-[11px] text-slate-500">{tr('Cost', 'Coût', 'Coste', 'EK')}: {formatCurrency(cost)}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-1.5">
                        <Can I="adjust_stock" a="products">
                          <button
                            type="button"
                            aria-label={`${tr('Decrease stock for', 'Réduire le stock de', 'Reducir stock de', 'Bestand verringern für')} ${p.name}`}
                            onClick={() => {
                              adjustProductStock(p.id, -1, {
                                type: 'Adjustment',
                                warehouse: 'Kinshasa',
                                reason: tr('Inline adjustment (-1)', 'Ajustement direct (-1)', 'Ajuste directo (-1)', 'Direktkorrektur (-1)'),
                              });
                            }}
                            disabled={p.stock <= 0}
                            className="w-6 h-6 rounded border border-[var(--aurora-border)] font-bold hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35"
                          >
                            −
                          </button>
                        </Can>
                        <span className="w-9 text-center font-bold tabular-nums">{p.stock}</span>
                        <Can I="adjust_stock" a="products">
                          <button
                            type="button"
                            aria-label={`${tr('Increase stock for', 'Augmenter le stock de', 'Aumentar stock de', 'Bestand erhöhen für')} ${p.name}`}
                            onClick={() => {
                              adjustProductStock(p.id, 1, {
                                type: 'Adjustment',
                                warehouse: 'Kinshasa',
                                reason: tr('Inline adjustment (+1)', 'Ajustement direct (+1)', 'Ajuste directo (+1)', 'Direktkorrektur (+1)'),
                              });
                            }}
                            className="w-6 h-6 rounded border border-[var(--aurora-border)] font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            +
                          </button>
                        </Can>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <Can
                        I="update"
                        a="products"
                        fallback={<span className="tabular-nums font-medium text-slate-600 dark:text-slate-300">{threshold}</span>}
                      >
                        <input
                          type="number"
                          min={0}
                          aria-label={`${tr('Reorder threshold for', 'Seuil d’alerte pour', 'Umbral para', 'Meldebestand für')} ${p.name}`}
                          value={threshold}
                          onChange={(e) => updateProductThreshold(p.id, Number(e.target.value) || 0)}
                          className="w-14 px-2 py-1 rounded border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-center tabular-nums text-xs"
                        />
                      </Can>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            p.stockStatus === 'In Stock'
                              ? 'bg-emerald-50 text-emerald-700'
                              : p.stockStatus === 'Low Stock'
                              ? 'bg-amber-50 text-amber-700'
                              : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {translateToken(p.stockStatus, lang)}
                        </span>
                        {p.stockStatus !== 'In Stock' && (
                          <Can I="create" a="vendors">
                            <button
                              type="button"
                              onClick={() => navigate('/apps/ecommerce/admin/purchase-orders')}
                              title={tr('Restock via Purchase Order', 'Réapprovisionner', 'Reponer', 'Nachbestellen')}
                              aria-label={`${tr('Restock', 'Réapprovisionner', 'Reponer', 'Nachbestellen')} ${p.name}`}
                              className="p-1 rounded-md text-[var(--aurora-primary)] hover:bg-[var(--aurora-primary-soft)]"
                            >
                              <PackagePlus className="w-3.5 h-3.5" />
                            </button>
                          </Can>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
