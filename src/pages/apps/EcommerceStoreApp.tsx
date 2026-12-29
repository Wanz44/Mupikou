import React, { useState } from 'react';
import { ShoppingCart, Heart, Star, Truck, CheckCircle2, Trash2, ArrowRight } from 'lucide-react';
import { useAurora } from '../../context/AuroraContext';
import { calculateCartTotals, formatCurrency } from '../../utils/platformLogic';
import { translateToken } from '../../utils/i18n';

export function EcommerceStoreApp({ subRoute, paramId }: { subRoute: string; paramId?: string }) {
  const {
    products,
    cart,
    addToCart,
    updateCartQty,
    removeFromCart,
    clearCart,
    wishlist,
    toggleWishlist,
    orders,
    addOrder,
    navigate,
    showToast,
    settings,
    tr,
  } = useAurora();
  const lang = settings.language;

  const [category, setCategory] = useState('All');
  const [promoCode, setPromoCode] = useState('');
  const [discountPct, setDiscountPct] = useState(0);
  const [checkoutDoneOrder, setCheckoutDoneOrder] = useState('#AUR-4899');

  const cartSummary = calculateCartTotals(cart, 25, 0.08, discountPct);
  const activeProduct = products.find((p) => p.id === paramId) || products[0];

  const storeBar = (
    <div className="px-6 py-3 border-b border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {[
          { label: tr('Store Home', 'Accueil boutique', 'Inicio tienda', 'Shop-Startseite'), path: '/apps/ecommerce/customer/homepage' },
          { label: tr('All Products', 'Tous les produits', 'Todos los productos', 'Alle Produkte'), path: '/apps/ecommerce/customer/products' },
          { label: tr('Wishlist', 'Favoris', 'Favoritos', 'Wunschliste'), path: '/apps/ecommerce/customer/wishlist' },
          { label: tr('My Orders', 'Mes commandes', 'Mis pedidos', 'Meine Bestellungen'), path: '/apps/ecommerce/customer/order-list' },
          { label: tr('Track Order', 'Suivre un colis', 'Rastrear pedido', 'Sendungsverfolgung'), path: '/apps/ecommerce/customer/order-track' },
          { label: tr('Account', 'Compte client', 'Cuenta', 'Kundenkonto'), path: '/apps/ecommerce/customer/account' },
        ].map((link) => (
          <button
            key={link.path}
            type="button"
            onClick={() => navigate(link.path)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              `/apps/ecommerce/customer/${subRoute}` === link.path
                ? 'bg-[var(--aurora-primary)] text-white'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
            }`}
          >
            {link.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={() => navigate('/apps/ecommerce/customer/cart')}
        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs font-semibold"
      >
        <ShoppingCart className="w-3.5 h-3.5 text-[var(--aurora-primary)]" />
        {tr('Cart', 'Panier', 'Carrito', 'Warenkorb')} ({cartSummary.itemCount}) · {formatCurrency(cartSummary.total)}
      </button>
    </div>
  );

  if (subRoute === 'product-details') {
    const isFav = wishlist.includes(activeProduct.id);
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {storeBar}
        <div className="p-6 max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-8">
          <div className="rounded-2xl border border-[var(--aurora-border)] bg-slate-50 p-6 flex items-center justify-center">
            <img
              src={activeProduct.image}
              alt={activeProduct.name}
              referrerPolicy="no-referrer"
              className="w-full max-h-96 object-contain rounded-xl"
            />
          </div>
          <div className="space-y-5">
            <div>
              <div className="text-xs font-semibold text-[var(--aurora-primary)]">{translateToken(activeProduct.category, lang)} · {activeProduct.sku}</div>
              <h1 className="text-2xl font-bold mt-1">{activeProduct.name}</h1>
              <div className="flex items-center gap-2 mt-2 text-xs text-slate-500">
                <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                <span className="font-semibold text-slate-800 dark:text-slate-200">{activeProduct.rating}</span>
                <span>· {activeProduct.sold.toLocaleString()} {tr('sold', 'vendus', 'vendidos', 'verkauft')}</span>
                <span>· {translateToken(activeProduct.stockStatus, lang)}</span>
              </div>
            </div>

            <div className="text-3xl font-bold tabular-nums">{formatCurrency(activeProduct.price)}</div>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{activeProduct.description}</p>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  addToCart({
                    productId: activeProduct.id,
                    name: activeProduct.name,
                    price: activeProduct.price,
                    quantity: 1,
                    image: activeProduct.image,
                  });
                  showToast(
                    `${tr('Added to local cart:', 'Ajouté au panier local :', 'Añadido al carrito local:', 'In lokalen Warenkorb:')} ${activeProduct.name}`,
                    'warning'
                  );
                }}
                className="flex-1 px-5 py-3 rounded-xl bg-[var(--aurora-primary)] text-white text-sm font-semibold hover:opacity-95"
              >
                {tr('Add to Cart', 'Ajouter au panier', 'Añadir al carrito', 'In den Warenkorb')}
              </button>
              <button
                type="button"
                onClick={() => toggleWishlist(activeProduct.id)}
                aria-label={tr('Toggle wishlist', 'Ajouter aux favoris', 'Cambiar favoritos', 'Wunschliste umschalten')}
                className={`px-4 py-3 rounded-xl border ${
                  isFav ? 'border-rose-500 text-rose-500 bg-rose-50' : 'border-[var(--aurora-border)]'
                }`}
              >
                <Heart className={`w-4 h-4 ${isFav ? 'fill-rose-500' : ''}`} />
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (subRoute === 'cart') {
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {storeBar}
        <div className="p-6 max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-4">
            <h1 className="text-xl font-bold">{tr('Shopping Cart', 'Panier', 'Carrito de compras', 'Warenkorb')} ({cartSummary.itemCount})</h1>
            {cart.length === 0 ? (
              <div className="p-10 rounded-xl border border-[var(--aurora-border)] text-center space-y-3">
                <p className="text-sm text-slate-500">{tr('Your cart is currently empty.', 'Votre panier est actuellement vide.', 'Tu carrito está vacío.', 'Ihr Warenkorb ist leer.')}</p>
                <button
                  type="button"
                  onClick={() => navigate('/apps/ecommerce/customer/products')}
                  className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
                >
                  {tr('Browse Furniture', 'Parcourir le mobilier', 'Explorar muebles', 'Möbel entdecken')}
                </button>
              </div>
            ) : (
              <div className="border border-[var(--aurora-border)] rounded-xl divide-y divide-[var(--aurora-border)]">
                {cart.map((item) => (
                  <div key={item.productId} className="p-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      <img src={item.image} alt={item.name} referrerPolicy="no-referrer" className="w-16 h-16 rounded-lg object-cover border border-slate-100" />
                      <div>
                        <div className="text-sm font-semibold">{item.name}</div>
                        <div className="text-xs text-slate-500 tabular-nums">{formatCurrency(item.price)} {tr('each', 'l’unité', 'cada uno', 'pro Stück')}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex items-center border border-[var(--aurora-border)] rounded-lg">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, item.quantity - 1)}
                          className="px-2.5 py-1 text-xs font-bold"
                        >
                          −
                        </button>
                        <span className="px-2.5 text-xs font-semibold tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.productId, item.quantity + 1)}
                          className="px-2.5 py-1 text-xs font-bold"
                        >
                          +
                        </button>
                      </div>
                      <div className="w-20 text-right text-sm font-bold tabular-nums">
                        {formatCurrency(item.price * item.quantity)}
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(item.productId)}
                        aria-label={`${tr('Remove', 'Retirer', 'Eliminar', 'Entfernen')} ${item.name}`}
                        className="p-1.5 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 p-5 rounded-xl border border-[var(--aurora-border)] bg-[var(--aurora-surface-subtle)] h-fit space-y-4">
            <h2 className="text-base font-bold">{tr('Order Summary', 'Résumé de commande', 'Resumen del pedido', 'Bestellübersicht')}</h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value)}
                placeholder={tr('Promo code (AURORA10)', 'Code promo (AURORA10)', 'Código promo (AURORA10)', 'Gutscheincode (AURORA10)')}
                className="flex-1 px-3 py-1.5 rounded-lg border border-[var(--aurora-border)] bg-[var(--aurora-surface)] text-xs outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  if (promoCode.trim().toUpperCase() === 'AURORA10') {
                    setDiscountPct(10);
                    showToast(
                      tr(
                        '10% promo applied locally (demo checkout).',
                        'Code promo -10 % appliqué localement (paiement simulé).',
                        'Descuento del 10 % aplicado localmente.',
                        '10 % Rabatt lokal angewendet.'
                      ),
                      'warning'
                    );
                  } else {
                    showToast(tr('Try promo code AURORA10', 'Code promo invalide. Essayez AURORA10.', 'Código inválido. Prueba AURORA10.', 'Ungültiger Code. AURORA10 testen.'), 'warning');
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold"
              >
                {tr('Apply', 'Appliquer', 'Aplicar', 'Anwenden')}
              </button>
            </div>
            <div className="space-y-2 text-xs border-t border-[var(--aurora-border)] pt-3 tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-500">{tr('Subtotal', 'Sous-total', 'Subtotal', 'Zwischensumme')}</span>
                <span>{formatCurrency(cartSummary.subtotal)}</span>
              </div>
              {cartSummary.discount > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>{tr('Discount (10%)', 'Remise (10 %)', 'Descuento (10 %)', 'Rabatt (10 %)')}</span>
                  <span>−{formatCurrency(cartSummary.discount)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-slate-500">{tr('Tax (8%)', 'TVA (8 %)', 'Impuesto (8 %)', 'Steuer (8 %)')}</span>
                <span>{formatCurrency(cartSummary.tax)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">{tr('Shipping', 'Livraison', 'Envío', 'Versand')}</span>
                <span>{cartSummary.shipping === 0 ? tr('Free ($500+)', 'Gratuite ($500+)', 'Gratis ($500+)', 'Kostenlos ($500+)') : formatCurrency(cartSummary.shipping)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold border-t border-[var(--aurora-border)] pt-2">
                <span>{tr('Total', 'Total', 'Total', 'Gesamt')}</span>
                <span>{formatCurrency(cartSummary.total)}</span>
              </div>
            </div>
            <button
              type="button"
              disabled={cart.length === 0}
              onClick={() => navigate('/apps/ecommerce/customer/checkout')}
              className="w-full py-2.5 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold disabled:opacity-40"
            >
              {tr('Proceed to Checkout', 'Passer à la validation', 'Ir al pago', 'Zur Kasse')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (subRoute === 'checkout' || subRoute === 'payment') {
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {storeBar}
        <div className="p-6 max-w-3xl mx-auto space-y-6">
          <h1 className="text-xl font-bold">
            {subRoute === 'payment'
              ? tr('Payment Authorization', 'Autorisation de paiement', 'Autorización de pago', 'Zahlungsautorisierung')
              : tr('Checkout & Shipping', 'Validation & Livraison', 'Finalización y envío', 'Kasse & Versand')}
          </h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (subRoute === 'checkout') {
                navigate('/apps/ecommerce/customer/payment');
              } else {
                const newId = `#AUR-${Math.floor(4900 + Math.random() * 90)}`;
                if (cart.length > 0) {
                  addOrder({
                    id: newId,
                    customer: 'Captain',
                    email: 'captain@mupikou.io',
                    date: tr('Dec 13, 2026', '13 déc. 2026', '13 dic. 2026', '13. Dez. 2026'),
                    items: cartSummary.itemCount,
                    total: cartSummary.total,
                    payment: 'Paid',
                    status: 'Processing',
                    lineItems: cart.map((c) => ({
                      productId: c.productId,
                      name: c.name,
                      quantity: c.quantity,
                      unitPrice: c.price,
                    })),
                  });
                }
                setCheckoutDoneOrder(newId);
                clearCart();
                navigate('/apps/ecommerce/customer/order-confirmation');
              }
            }}
            className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4"
          >
            {subRoute === 'checkout' ? (
              <>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <input required placeholder={tr('Full Name', 'Nom complet', 'Nombre completo', 'Vollständiger Name')} defaultValue="Captain" className="px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
                  <input required placeholder={tr('Email Address', 'Adresse e-mail', 'Correo electrónico', 'E-Mail-Adresse')} defaultValue="captain@mupikou.io" className="px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
                </div>
                <input required placeholder={tr('Street Address', 'Adresse postale', 'Dirección', 'Straße und Hausnummer')} defaultValue="742 Evergreen Terrace" className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
                <div className="grid grid-cols-2 gap-4">
                  <input required placeholder={tr('City', 'Ville', 'Ciudad', 'Stadt')} defaultValue="San Francisco" className="px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
                  <input required placeholder={tr('Postal Code', 'Code postal', 'Código postal', 'Postleitzahl')} defaultValue="94107" className="px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
                </div>
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold">
                  {tr('Continue to Payment', 'Continuer vers le paiement', 'Continuar al pago', 'Weiter zur Zahlung')} ({formatCurrency(cartSummary.total)})
                </button>
              </>
            ) : (
              <>
                <input required placeholder={tr('Card Number', 'Numéro de carte', 'Número de tarjeta', 'Kartennummer')} defaultValue="4242 •••• •••• 4242" className="w-full px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm font-mono-num" />
                <div className="grid grid-cols-2 gap-4">
                  <input required placeholder={tr('MM/YY', 'MM/AA', 'MM/AA', 'MM/JJ')} defaultValue="08/29" className="px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
                  <input required placeholder="CVC" defaultValue="842" className="px-3.5 py-2 rounded-lg border border-[var(--aurora-border)] text-sm" />
                </div>
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-semibold">
                  {tr('Pay', 'Payer', 'Pagar', 'Zahlen')} {formatCurrency(cartSummary.total)} {tr('Now', 'maintenant', 'ahora', 'jetzt')}
                </button>
              </>
            )}
          </form>
        </div>
      </div>
    );
  }

  if (subRoute === 'order-confirmation') {
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {storeBar}
        <div className="p-12 max-w-lg mx-auto text-center space-y-4">
          <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="text-2xl font-bold">{tr('Order Confirmed!', 'Commande confirmée !', '¡Pedido confirmado!', 'Bestellung bestätigt!')}</h1>
          <p className="text-sm text-slate-500">
            {tr('Thank you for shopping with Mupikou. Order', 'Merci pour votre achat sur Mupikou. La commande', 'Gracias por comprar en Mupikou. El pedido', 'Vielen Dank für Ihren Einkauf bei Mupikou. Bestellung')}{' '}
            <strong className="text-slate-900 dark:text-white">{checkoutDoneOrder}</strong>{' '}
            {tr('is being prepared.', 'est en cours de préparation.', 'se está preparando.', 'wird vorbereitet.')}
          </p>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/apps/ecommerce/customer/order-track')}
              className="px-4 py-2 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
            >
              {tr('Track Shipment', 'Suivre la livraison', 'Rastrear envío', 'Sendung verfolgen')}
            </button>
            <button
              type="button"
              onClick={() => navigate('/apps/ecommerce/customer/products')}
              className="px-4 py-2 rounded-lg border border-[var(--aurora-border)] text-xs font-semibold"
            >
              {tr('Continue Shopping', 'Continuer vos achats', 'Seguir comprando', 'Weiter einkaufen')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (subRoute === 'wishlist') {
    const favProducts = products.filter((p) => wishlist.includes(p.id));
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {storeBar}
        <div className="p-6 space-y-5">
          <h1 className="text-xl font-bold">{tr('Saved Wishlist', 'Favoris enregistrés', 'Lista de favoritos', 'Gespeicherte Wunschliste')} ({favProducts.length})</h1>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {favProducts.map((p) => (
              <div key={p.id} className="rounded-xl border border-[var(--aurora-border)] p-4 space-y-3">
                <img src={p.image} alt={p.name} referrerPolicy="no-referrer" className="w-full h-44 object-contain bg-slate-50 rounded-lg" />
                <div className="text-sm font-semibold">{p.name}</div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold tabular-nums">{formatCurrency(p.price)}</span>
                  <button
                    type="button"
                    onClick={() => addToCart({ productId: p.id, name: p.name, price: p.price, quantity: 1, image: p.image })}
                    className="px-3 py-1.5 rounded-lg bg-[var(--aurora-primary)] text-white text-xs font-semibold"
                  >
                    {tr('Move to Cart', 'Mettre au panier', 'Mover al carrito', 'In den Warenkorb')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (subRoute === 'order-track' || subRoute === 'order-list' || subRoute === 'order-details' || subRoute === 'account') {
    return (
      <div className="w-full bg-[var(--aurora-surface)]">
        {storeBar}
        <div className="p-6 max-w-4xl space-y-6">
          <h1 className="text-xl font-bold">
            {subRoute === 'order-track'
              ? tr('Live Order Tracking (#AUR-4820)', 'Suivi de commande en direct (#AUR-4820)', 'Rastreo en vivo (#AUR-4820)', 'Live-Sendungsverfolgung (#AUR-4820)')
              : subRoute === 'account'
              ? tr('Customer Storefront Account', 'Compte client de la boutique', 'Cuenta del cliente', 'Kundenkonto')
              : tr('Your Orders', 'Vos commandes', 'Tus pedidos', 'Ihre Bestellungen')}
          </h1>
          {subRoute === 'order-track' && (
            <div className="p-6 rounded-xl border border-[var(--aurora-border)] space-y-4">
              <div className="flex items-center gap-3 text-sm font-semibold">
                <Truck className="w-5 h-5 text-[var(--aurora-primary)]" />
                {tr('In Transit — Estimated Delivery Dec 15, 2026', 'En transit — Livraison estimée le 15 déc. 2026', 'En tránsito — Entrega estimada 15 dic. 2026', 'Unterwegs — Voraussichtliche Lieferung 15. Dez. 2026')}
              </div>
              <div className="grid grid-cols-4 gap-2 pt-2">
                {['Confirmed', 'Packed', 'In Transit', 'Delivered'].map((st, idx) => (
                  <div key={st} className="space-y-2">
                    <div className={`h-2 rounded-full ${idx <= 2 ? 'bg-[var(--aurora-primary)]' : 'bg-slate-200'}`} />
                    <div className="text-xs font-medium">{translateToken(st, lang)}</div>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="border border-[var(--aurora-border)] rounded-xl divide-y divide-[var(--aurora-border)]">
            {orders.slice(0, 4).map((o) => (
              <div key={o.id} className="p-4 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono-num font-bold text-[var(--aurora-primary)]">{o.id}</span>
                  <span className="text-slate-500 ml-3">{o.date} · {o.items} {tr('item(s)', 'article(s)', 'artículo(s)', 'Artikel')}</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="font-bold tabular-nums">{formatCurrency(o.total)}</span>
                  <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 font-semibold">{translateToken(o.status, lang)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Homepage & Products Catalog
  const displayProducts = category === 'All' ? products : products.filter((p) => p.category === category);

  return (
    <div className="w-full bg-[var(--aurora-surface)]">
      {storeBar}
      <div className="p-6 space-y-6">
        {subRoute === 'homepage' && (
          <div
            className="rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6"
            style={{ background: 'linear-gradient(135deg, var(--aurora-hero-from), var(--aurora-hero-to))' }}
          >
            <div className="space-y-3 max-w-lg">
              <h1 className="text-3xl font-bold text-emerald-950 dark:text-emerald-100">
                {tr('Architectural Seating for Modern Workspaces', 'Assises architecturales pour espaces de travail modernes', 'Asientos arquitectónicos para oficinas modernas', 'Architektonisches Sitzmobiliar für moderne Arbeitswelten')}
              </h1>
              <p className="text-sm text-emerald-800/85 dark:text-emerald-200/80">
                {tr('Explore curated upholstery, solid walnut frames, and complimentary shipping on orders over $500.', 'Découvrez nos revêtements sur mesure, structures en noyer massif et la livraison offerte dès 500 $.', 'Descubre tapizados selectos, madera de nogal macizo y envío gratuito desde $500.', 'Entdecken Sie edle Polster, Massivholzrahmen und kostenlosen Versand ab $500.')}
              </p>
              <button
                type="button"
                onClick={() => navigate('/apps/ecommerce/customer/products')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--aurora-primary)] text-white text-xs font-semibold"
              >
                {tr('Shop Collection', 'Découvrir la collection', 'Ver colección', 'Kollektion entdecken')} <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <img
              src={products[1].image}
              alt={products[1].name}
              referrerPolicy="no-referrer"
              className="w-56 h-44 object-contain rounded-xl bg-white/80 p-3"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-lg font-bold">{tr('Furniture Catalog', 'Catalogue mobilier', 'Catálogo de muebles', 'Möbelkatalog')} ({displayProducts.length})</h2>
          <div className="flex items-center gap-1.5">
            {['All', 'Sofa', 'Chair', 'Bed'].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  category === cat
                    ? 'bg-[var(--aurora-primary)] text-white'
                    : 'bg-[var(--aurora-surface-subtle)] text-slate-600 dark:text-slate-300'
                }`}
              >
                {translateToken(cat, lang)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {displayProducts.map((p) => (
            <div key={p.id} className="rounded-xl border border-[var(--aurora-border)] p-4 flex flex-col justify-between gap-3 hover:border-[var(--aurora-primary)]/50 transition-colors">
              <button
                type="button"
                onClick={() => navigate(`/apps/ecommerce/customer/product-details/${p.id}`)}
                className="text-left space-y-2.5"
              >
                <div className="h-44 rounded-lg bg-slate-50 p-3 flex items-center justify-center">
                  <img src={p.image} alt={p.name} referrerPolicy="no-referrer" className="max-h-full object-contain" />
                </div>
                <div className="text-xs text-slate-500">{translateToken(p.category, lang)}</div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">{p.name}</div>
              </button>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--aurora-border)]">
                <span className="text-sm font-bold tabular-nums">{formatCurrency(p.price)}</span>
                <button
                  type="button"
                  onClick={() => {
                    addToCart({ productId: p.id, name: p.name, price: p.price, quantity: 1, image: p.image });
                    showToast(
                      `${tr('Added to local cart:', 'Ajouté au panier local :', 'Añadido al carrito local:', 'In lokalen Warenkorb:')} ${p.name}`,
                      'warning'
                    );
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[var(--aurora-primary-soft)] text-[var(--aurora-primary)] text-xs font-semibold hover:bg-[var(--aurora-primary)] hover:text-white transition-colors"
                >
                  {tr('Add to Cart', 'Ajouter au panier', 'Añadir al carrito', 'In den Warenkorb')}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
