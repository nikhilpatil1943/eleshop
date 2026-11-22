import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Cpu,
  Heart,
  Package,
  Truck,
  User,
  Wrench,
  XCircle,
} from 'lucide-react';
import type { Order, Product, ProductWithDetails } from '../../../../shared/types/index.js';
import { formatINR } from '../../../../shared/utils/money.js';
import { useAuth, useCart, useConfig } from '../../contexts/AppContexts';
import { apiRequest } from '../../services/api';
import { ProductCard } from './ProductCard';

export const CustomerAccountView: React.FC<{
  onBack: () => void;
  onSelectProduct: (slug: string) => void;
  onRequireAuth: () => void;
}> = ({ onBack, onSelectProduct, onRequireAuth }) => {
  const { user, logout } = useAuth();
  const { isFeatureActive } = useConfig();
  const { showToast } = useCart();

  const [tab, setTab] = useState<'orders' | 'wishlist' | 'profile'>('orders');
  const [orders, setOrders] = useState<Order[]>([]);
  const [wishlistProducts, setWishlistProducts] = useState<ProductWithDetails[]>([]);
  const [loading, setLoading] = useState(true);

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const ordRes = await apiRequest<{ orders: Order[] }>('/api/v1/orders/my');
      setOrders(ordRes.orders);
      if (isFeatureActive('wishlist') && user.wishlistProductIds.length > 0) {
        const prodRes = await apiRequest<{ items: ProductWithDetails[] }>('/api/v1/catalog/products?limit=48');
        setWishlistProducts(
          prodRes.items.filter((p) => user.wishlistProductIds.includes(p.id))
        );
      } else {
        setWishlistProducts([]);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, user?.wishlistProductIds.length]);

  const handleCancelOrder = async (orderId: string) => {
    try {
      await apiRequest(`/api/v1/orders/${orderId}/cancel`, {
        method: 'POST',
        body: { reason: 'Cancelled by customer from My Orders' },
      });
      showToast('Order cancelled and reserved inventory released');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to cancel order');
    }
  };

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-xl font-display font-bold">Sign in to view your account</h1>
        <p className="text-sm sc-text-muted">
          Track orders, download GST invoice details, and manage saved addresses.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="px-5 py-2.5 text-sm font-semibold sc-btn-primary"
        >
          Sign In / Create Account
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium sc-text-muted hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Storefront
          </button>
          <h1 className="text-2xl font-display font-bold">My Account</h1>
          <p className="text-sm sc-text-muted">
            {user.name} · {user.email} · Role: {user.role.replace('_', ' ')}
          </p>
        </div>

        <button
          type="button"
          onClick={logout}
          className="px-4 py-2 text-xs font-semibold border sc-border rounded-lg hover:bg-slate-50"
        >
          Sign Out
        </button>
      </div>

      {/* Segmented tabs */}
      <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg text-xs font-medium">
        <button
          type="button"
          onClick={() => setTab('orders')}
          className={`px-4 py-2 rounded-md inline-flex items-center gap-1.5 transition-colors ${
            tab === 'orders' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          Orders ({orders.length})
        </button>
        {isFeatureActive('wishlist') && (
          <button
            type="button"
            onClick={() => setTab('wishlist')}
            className={`px-4 py-2 rounded-md inline-flex items-center gap-1.5 transition-colors ${
              tab === 'wishlist' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Heart className="w-3.5 h-3.5" />
            Wishlist ({user.wishlistProductIds.length})
          </button>
        )}
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`px-4 py-2 rounded-md inline-flex items-center gap-1.5 transition-colors ${
            tab === 'profile' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <User className="w-3.5 h-3.5" />
          Profile
        </button>
      </div>

      {tab === 'orders' && (
        <div className="space-y-4">
          {loading ? (
            <div className="sc-surface border p-8 text-sm sc-text-muted">Loading order history...</div>
          ) : orders.length === 0 ? (
            <div className="sc-surface border p-10 text-center space-y-2">
              <p className="text-sm font-semibold">No orders placed yet</p>
              <p className="text-xs sc-text-muted">
                Your confirmed orders and delivery tracking updates will appear here.
              </p>
            </div>
          ) : (
            orders.map((order) => (
              <div key={order.id} className="sc-surface border p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b sc-border">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 text-sm font-display font-bold">
                      <span className="font-mono">{order.orderNumber}</span>
                      <span className="text-xs font-normal sc-text-muted">
                        · {new Date(order.createdAt).toLocaleDateString('en-IN')}
                      </span>
                    </div>
                    <p className="text-xs sc-text-muted">
                      Status: <strong className="text-slate-900 uppercase">{order.status.replace(/_/g, ' ')}</strong> ·
                      Payment:{' '}
                      <strong className="text-slate-900 uppercase">
                        {order.paymentMethod === 'razorpay_test' ? 'Razorpay Test' : 'COD'} ({order.paymentStatus})
                      </strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-base font-display font-bold tabular-nums">
                      {formatINR(order.grandTotalPaise)}
                    </span>
                    {!order.stockDeducted &&
                      order.status !== 'cancelled' &&
                      order.status !== 'refunded' && (
                        <button
                          type="button"
                          onClick={() => handleCancelOrder(order.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Cancel
                        </button>
                      )}
                  </div>
                </div>

                <div className="space-y-2">
                  {order.items.map((item) => (
                    <div key={`${item.productId}-${item.variantId}`} className="flex justify-between gap-4 text-sm">
                      <div>
                        <span className="font-medium">{item.productName}</span>
                        <span className="text-xs sc-text-muted block">
                          {item.variantLabel} · Qty {item.quantity} · SKU {item.sku}
                        </span>
                      </div>
                      <span className="font-mono text-sm tabular-nums">{formatINR(item.lineTotalPaise)}</span>
                    </div>
                  ))}
                </div>

                {order.shipment && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 text-xs space-y-1">
                    <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <Truck className="w-3.5 h-3.5 text-blue-700" />
                      Shipment AWB: <span className="font-mono">{order.shipment.awbCode}</span> ·{' '}
                      {order.shipment.courierName}
                      {order.shipment.isSimulated && ' (Simulated Tracking)'}
                    </p>
                    <p className="text-slate-600">
                      Current status: {order.shipment.status.replace(/_/g, ' ')} · ETA{' '}
                      {order.shipment.estimatedDeliveryDate}
                    </p>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'wishlist' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {wishlistProducts.length === 0 ? (
            <div className="col-span-full sc-surface border p-10 text-center text-sm sc-text-muted">
              No products saved to your wishlist yet.
            </div>
          ) : (
            wishlistProducts.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                onSelect={onSelectProduct}
                onRequireAuth={onRequireAuth}
              />
            ))
          )}
        </div>
      )}

      {tab === 'profile' && (
        <div className="sc-surface border p-6 max-w-xl space-y-3 text-sm">
          <h2 className="font-display font-bold text-base">Account Details</h2>
          <div className="grid grid-cols-3 gap-2 py-2 border-b sc-border">
            <span className="sc-text-muted">Name</span>
            <span className="col-span-2 font-medium">{user.name}</span>
          </div>
          <div className="grid grid-cols-3 gap-2 py-2 border-b sc-border">
            <span className="sc-text-muted">Email</span>
            <span className="col-span-2 font-mono text-xs sm:text-sm">{user.email}</span>
          </div>
          <div className="grid grid-cols-3 gap-2 py-2">
            <span className="sc-text-muted">Account Role</span>
            <span className="col-span-2 font-medium capitalize">{user.role.replace('_', ' ')}</span>
          </div>
        </div>
      )}
    </div>
  );
};

// ==================== OPTIONAL FEATURE-FLAGGED CUSTOMER MODULES ====================

export const OptionalPcBuilderView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { addItem, showToast } = useCart();
  const [components, setComponents] = useState<Product[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<{ components: Product[] }>('/api/v1/modules/pc-builder/components')
      .then((res) => setComponents(res.components))
      .catch((err) => setError(err instanceof Error ? err.message : 'PC Builder is disabled.'));
  }, []);

  const togglePart = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectedParts = components.filter((c) => selectedIds.includes(c.id));
  const totalPaise = selectedParts.reduce(
    (sum, p) => sum + (p.variants[0]?.sellingPricePaise || 0),
    0
  );

  const handleAddBuildToCart = () => {
    selectedParts.forEach((p) => {
      const v = p.variants[0];
      if (!v) return;
      addItem({
        productId: p.id,
        variantId: v.id,
        sku: v.sku,
        productName: p.name,
        variantLabel: v.label,
        imageUrl: p.images[0]?.url || '',
        unitPricePaise: v.sellingPricePaise,
        mrpPaise: v.mrpPaise,
        maxAvailable: 5,
      });
    });
    showToast(`Added ${selectedParts.length} PC Builder component(s) to cart`);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-medium sc-text-muted hover:underline"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Storefront
      </button>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-display font-bold flex items-center gap-2">
            <Cpu className="w-6 h-6 sc-text-primary" />
            Custom PC Builder
          </h1>
          <p className="text-sm sc-text-muted">
            Optional module enabled by shop owner. Select components to estimate your build total.
            Hardware compatibility is verified by our technicians prior to assembly.
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs sc-text-muted">Estimated Build Total</p>
          <p className="text-xl font-display font-bold tabular-nums">{formatINR(totalPaise)}</p>
        </div>
      </div>

      {error ? (
        <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>
      ) : (
        <div className="space-y-3">
          {components.map((part) => {
            const v = part.variants[0];
            const picked = selectedIds.includes(part.id);
            return (
              <div
                key={part.id}
                onClick={() => togglePart(part.id)}
                className={`sc-surface border p-4 flex items-center justify-between gap-4 cursor-pointer ${
                  picked ? 'border-2' : ''
                }`}
                style={picked ? { borderColor: 'var(--sc-primary)' } : undefined}
              >
                <div>
                  <p className="text-xs sc-text-muted">{String(part.specifications.componentType || part.categorySlug)}</p>
                  <p className="text-sm font-semibold">{part.name}</p>
                  <p className="text-xs sc-text-muted">{v?.label}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold tabular-nums">{formatINR(v?.sellingPricePaise || 0)}</p>
                  <span className="text-xs font-semibold sc-text-primary">
                    {picked ? 'Selected' : 'Select'}
                  </span>
                </div>
              </div>
            );
          })}
          {selectedParts.length > 0 && (
            <button
              type="button"
              onClick={handleAddBuildToCart}
              className="px-6 py-3 text-sm font-semibold sc-btn-primary"
            >
              Add {selectedParts.length} Selected Components to Cart
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export const OptionalRepairBookingView: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const { user } = useAuth();
  const { config } = useConfig();
  const { showToast } = useCart();

  const [form, setForm] = useState({
    customerName: user?.name || '',
    customerEmail: user?.email || '',
    customerPhone: user?.phone || '',
    subject: 'Laptop / Desktop Hardware Diagnostic',
    preferredDate: new Date(Date.now() + 2 * 86400_000).toISOString().slice(0, 10),
    message: '',
  });
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/enquiries', {
        method: 'POST',
        body: { type: 'repair_booking', ...form },
      });
      setSubmitted(true);
      showToast('Repair appointment request logged');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to book repair');
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-medium sc-text-muted hover:underline"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Back to Storefront
      </button>
      <div className="space-y-1">
        <h1 className="text-2xl font-display font-bold flex items-center gap-2">
          <Wrench className="w-6 h-6 sc-text-primary" />
          Book Hardware Repair — {config?.branch.city} Branch
        </h1>
        <p className="text-sm sc-text-muted">
          Schedule an in-store diagnostic for screen replacement, SSD/RAM upgrades, thermal servicing, or
          OS recovery.
        </p>
      </div>

      {submitted ? (
        <div className="sc-surface border p-6 space-y-3">
          <p className="text-sm font-semibold text-emerald-700">Repair booking request received!</p>
          <p className="text-xs sc-text-muted">
            Our technicians in {config?.branch.city} have received your request in the Shop Portal.
          </p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="sc-surface border p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <input
              type="text"
              required
              value={form.customerName}
              onChange={(e) => setForm({ ...form, customerName: e.target.value })}
              placeholder="Full Name"
              className="px-3.5 py-2.5 text-sm border sc-border rounded-lg"
            />
            <input
              type="tel"
              required
              value={form.customerPhone}
              onChange={(e) => setForm({ ...form, customerPhone: e.target.value })}
              placeholder="Mobile Number"
              className="px-3.5 py-2.5 text-sm border sc-border rounded-lg"
            />
            <input
              type="email"
              required
              value={form.customerEmail}
              onChange={(e) => setForm({ ...form, customerEmail: e.target.value })}
              placeholder="Email Address"
              className="px-3.5 py-2.5 text-sm border sc-border rounded-lg"
            />
            <input
              type="date"
              required
              value={form.preferredDate}
              onChange={(e) => setForm({ ...form, preferredDate: e.target.value })}
              className="px-3.5 py-2.5 text-sm border sc-border rounded-lg"
            />
          </div>
          <input
            type="text"
            required
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
            placeholder="Service type (e.g. SSD Upgrade / Battery Replacement)"
            className="w-full px-3.5 py-2.5 text-sm border sc-border rounded-lg"
          />
          <textarea
            required
            rows={4}
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            placeholder="Describe your laptop/desktop model and hardware symptom..."
            className="w-full px-3.5 py-2.5 text-sm border sc-border rounded-lg"
          />
          <button type="submit" className="px-5 py-2.5 text-sm font-semibold sc-btn-primary">
            Submit Repair Request
          </button>
        </form>
      )}
    </div>
  );
};
