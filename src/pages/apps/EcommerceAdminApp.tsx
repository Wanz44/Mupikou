import React, { useState } from 'react';
import { Plus, Search, CheckCircle2, Printer } from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { ASSETS } from '../../data/seedData';
import { formatCurrency } from '../../utils/platformLogic';
import { translateToken } from '../../utils/i18n';

export function EcommerceAdminApp({ subRoute }: { subRoute: string }) {
  const { products, addProduct, orders, updateOrderStatus, addOrder, invoices, navigate, showToast, settings, tr } = useAurora();
  const lang = settings.language;
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  // New Product form
  const [prodName, setProdName] = useState('');
  const [prodSku, setProdSku] = useState('MPK-NEW-99');
  const [prodCategory, setProdCategory] = useState('Sofa');
  const [prodPrice, setProdPrice] = useState('450');
  const [prodStock, setProdStock] = useState('25');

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

  const filteredProducts = products.filter((p) => {
    const mQ = !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.sku.toLowerCase().includes(search.toLowerCase());
    const mC = categoryFilter === 'All' || p.category === categoryFilter;
    return mQ && mC;
  });

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prodName.trim()) return;
    const priceNum = Number(prodPrice) || 299;
    const stockNum = Number(prodStock) || 15;
    addProduct({
      name: prodName.trim(),
      sku: prodSku.trim(),
      category: prodCategory,
      price: priceNum,
      margin: priceNum,
      sold: 0,
      stock: stockNum,
      stockStatus: stockNum > 10 ? 'In Stock' : stockNum > 0 ? 'Low Stock' : 'Out of Stock',
      image: ASSETS.softCouch,
      vendors: [{ name: 'Captain', initials: 'CP', color: 'bg-blue-500' }],
      rating: 5.0,
      description: tr('Newly listed commercial catalog item.', 'Article nouvellement publié au catalogue.', 'Artículo recién publicado en catálogo.', 'Neu veröffentlichter Katalogartikel.'),
    });
    setProdName('');
    showToast(tr('Product published to catalog', 'Produit publié au catalogue', 'Producto publicado en el catálogo', 'Produkt im Katalog veröffentlicht'));
    navigate('/apps/ecommerce/admin/product-list');
  };

  const handleCreateOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!custName.trim() || !custEmail.trim()) return;
    const prod = products.find((p) => p.id === selectedProdId) || products[0];
    addOrder({
      id: `#AUR-${Math.floor(4822 + Math.random() * 100)}`,
      customer: custName.trim(),
      email: custEmail.trim(),
      date: tr('Dec 13, 2026', '13 déc. 2026', '13 dic. 2026', '13. Dez. 2026'),
      items: qty,
      total: prod.price * qty,
      payment: 'Paid',
      status: 'Processing',
    });
    setCustName('');
    setCustEmail('');
    showToast(tr('Order created and queued for fulfillment', 'Commande créée et envoyée en préparation', 'Pedido creado y en preparación', 'Bestellung erstellt und eingereiht'));
    navigate('/apps/ecommerce/admin/order-list');
  };

  const tabBar = (
    <div className="px-6 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap items-center gap-2">
      {[
        { label: tr('Product List', 'Liste produits', 'Lista de productos', 'Produktliste'), path: '/apps/ecommerce/admin/product-list' },
        { label: tr('Product Listing', 'Publier un produit', 'Publicar producto', 'Produkt veröffentlichen'), path: '/apps/ecommerce/admin/product-listing' },
        { label: tr('Order List', 'Liste commandes', 'Lista de pedidos', 'Bestellliste'), path: '/apps/ecommerce/admin/order-list' },
        { label: tr('Order Details', 'Détails commande', 'Detalles del pedido', 'Bestelldetails'), path: '/apps/ecommerce/admin/order' },
        { label: tr('Create Order', 'Créer commande', 'Crear pedido', 'Bestellung anlegen'), path: '/apps/ecommerce/admin/create-order' },
        { label: tr('Refunds', 'Remboursements', 'Reembolsos', 'Erstattungen'), path: '/apps/ecommerce/admin/refund' },
        { label: tr('Invoice List', 'Liste factures', 'Lista de facturas', 'Rechnungsliste'), path: '/apps/ecommerce/admin/invoice-list' },
        { label: tr('Invoice View', 'Aperçu facture', 'Vista de factura', 'Rechnungsansicht'), path: '/apps/ecommerce/admin/invoice' },
      ].map((t) => {
        const active = `/apps/ecommerce/admin/${subRoute}` === t.path;
        return (
          <button
            key={t.path}
            type="button"
            onClick={() => navigate(t.path)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              active
                ? 'bg-[var(--aurora-primary)] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            {t.label}
          </button>
        );
      })}
    </div>
  );

  if (subRoute === 'product-listing') {
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {tabBar}
        <div className="p-6 max-w-4xl space-y-6">
          <div>
            <h1 className="text-xl font-bold">{tr('Add / Publish Product Listing', 'Ajouter / Publier une fiche produit', 'Añadir / Publicar producto', 'Produkt hinzufügen / veröffentlichen')}</h1>
            <p className="text-xs text-slate-500 mt-1">{tr('Configure SKU, pricing, inventory stock, and catalog category', 'Configurez la référence SKU, le tarif, le niveau de stock et la catégorie', 'Configura SKU, precio, inventario y categoría', 'SKU, Preis, Lagerbestand und Kategorie konfigurieren')}</p>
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
              <label className="block text-xs font-semibold mb-1.5">{tr('Unit Price ($)', 'Prix unitaire ($)', 'Precio unitario ($)', 'Einzelpreis ($)')}</label>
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
              <p className="text-xs text-slate-500">{tr('Manage fulfillment statuses and customer shipments', 'Gérez les statuts d’expédition et les livraisons clients', 'Gestiona estados de entrega y envíos', 'Versandstatus und Lieferungen verwalten')}</p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/apps/ecommerce/admin/create-order')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> {tr('Create Order', 'Créer une commande', 'Crear pedido', 'Bestellung anlegen')}
            </button>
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
                      <select
                        aria-label={`${tr('Order status for', 'Statut de la commande', 'Estado del pedido', 'Bestellstatus für')} ${o.id}`}
                        value={o.status}
                        onChange={(e) => {
                          updateOrderStatus(o.id, e.target.value as typeof o.status);
                          showToast(tr(`Order ${o.id} updated`, `Commande ${o.id} mise à jour`, `Pedido ${o.id} actualizado`, `Bestellung ${o.id} aktualisiert`));
                        }}
                        className="px-2.5 py-1 rounded-md border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-medium"
                      >
                        <option value="Pending">{translateToken('Pending', lang)}</option>
                        <option value="Processing">{translateToken('Processing', lang)}</option>
                        <option value="Shipped">{translateToken('Shipped', lang)}</option>
                        <option value="Delivered">{translateToken('Delivered', lang)}</option>
                        <option value="Cancelled">{translateToken('Cancelled', lang)}</option>
                      </select>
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
              { step: tr('Allocated from Warehouse A (Rotterdam)', 'Allouée depuis l’entrepôt A (Rotterdam)', 'Asignado desde Almacén A (Róterdam)', 'Aus Lager A (Rotterdam) zugewiesen'), time: tr('Dec 13, 10:05 AM', '13 déc., 10h05', '13 dic., 10:05', '13. Dez., 10:05'), done: true },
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
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {tabBar}
        <div className="p-6 max-w-2xl space-y-5">
          <h1 className="text-xl font-bold">{tr('Create Manual Order', 'Créer une commande manuelle', 'Crear pedido manual', 'Manuelle Bestellung anlegen')}</h1>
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
                    <option key={p.id} value={p.id}>
                      {p.name} (${p.price})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">{tr('Qty', 'Qté', 'Cant.', 'Menge')}</label>
                <input
                  type="number"
                  min={1}
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value) || 1)}
                  className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-sm"
                />
              </div>
            </div>
            <button type="submit" className="px-5 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold">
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
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRefunds((prev) => prev.map((x) => (x.id === rf.id ? { ...x, status: 'Approved' } : x)));
                        showToast(tr(`Refund ${rf.id} approved`, `Remboursement ${rf.id} approuvé`, `Reembolso ${rf.id} aprobado`, `Erstattung ${rf.id} genehmigt`));
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                    >
                      {tr('Approve Refund', 'Approuver', 'Aprobar reembolso', 'Genehmigen')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRefunds((prev) => prev.map((x) => (x.id === rf.id ? { ...x, status: 'Declined' } : x)));
                        showToast(tr(`Refund ${rf.id} declined`, `Remboursement ${rf.id} refusé`, `Reembolso ${rf.id} rechazado`, `Erstattung ${rf.id} abgelehnt`));
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
                    >
                      {tr('Decline', 'Refuser', 'Rechazar', 'Ablehnen')}
                    </button>
                  </div>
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

  // Default: Product List
  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      {tabBar}
      <div className="p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold">{tr('Product Inventory List', 'Inventaire des produits', 'Inventario de productos', 'Produktbestand')}</h1>
            <p className="text-xs text-slate-500">{tr('Manage SKUs, pricing margins, stock levels, and categories', 'Gérez les références SKU, marges, niveaux de stock et catégories', 'Gestiona SKUs, márgenes, niveles de stock y categorías', 'SKUs, Margen, Lagerbestände und Kategorien verwalten')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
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
              onClick={() => navigate('/apps/ecommerce/admin/product-listing')}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" /> {tr('Add Product', 'Ajouter un produit', 'Añadir producto', 'Produkt hinzufügen')}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border border-[var(--aurora-border)] rounded-xl">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] text-xs font-semibold text-slate-500">
                <th className="py-3 px-4">{tr('Product', 'Produit', 'Producto', 'Produkt')}</th>
                <th className="py-3 px-4">{tr('SKU', 'SKU', 'SKU', 'SKU')}</th>
                <th className="py-3 px-4">{tr('Category', 'Catégorie', 'Categoría', 'Kategorie')}</th>
                <th className="py-3 px-4 text-right">{tr('Price', 'Prix', 'Precio', 'Preis')}</th>
                <th className="py-3 px-4 text-right">{tr('Stock', 'Stock', 'Stock', 'Bestand')}</th>
                <th className="py-3 px-4 text-right">{tr('Status', 'Statut', 'Estado', 'Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--aurora-border)] text-xs">
              {filteredProducts.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-3 px-4 flex items-center gap-3">
                    <img src={p.image} alt={p.name} referrerPolicy="no-referrer" className="w-9 h-9 rounded-lg object-cover border border-slate-100" />
                    <span className="font-semibold text-slate-900 dark:text-white">{p.name}</span>
                  </td>
                  <td className="py-3 px-4 font-mono-num text-slate-500">{p.sku}</td>
                  <td className="py-3 px-4">{translateToken(p.category, lang)}</td>
                  <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatCurrency(p.price)}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{p.stock}</td>
                  <td className="py-3 px-4 text-right">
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
