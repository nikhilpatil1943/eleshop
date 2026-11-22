import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Lock,
  Plus,
  Truck,
} from 'lucide-react';
import type {
  Campaign,
  Coupon,
  Enquiry,
  FeatureKey,
  HomepageSectionConfig,
  Order,
  OrderStatus,
  UserPublic,
  UserRole,
} from '../../../../shared/types/index.js';
import { formatINR, rupeesToPaise } from '../../../../shared/utils/money.js';
import { useCart, useConfig } from '../../contexts/AppContexts';
import { apiRequest } from '../../services/api';

// ==================== ORDERS & FULFILMENT PANEL ====================

export const AdminOrdersPanel: React.FC = () => {
  const { showToast } = useCart();
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ orders: Order[] }>(`/api/v1/admin/orders?status=${statusFilter}`);
      setOrders(res.orders);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleTransition = async (
    orderId: string,
    status: OrderStatus,
    extra?: { restockCondition?: 'sellable' | 'damaged'; createShipment?: boolean; note?: string }
  ) => {
    try {
      await apiRequest(`/api/v1/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: { status, ...extra },
      });
      showToast(`Order moved to ${status.replace(/_/g, ' ')}`);
      loadOrders();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update order');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-display font-bold text-slate-900">Orders &amp; Fulfilment</h1>
          <p className="text-sm text-slate-600">
            Dispatch converts stock reservations into physical deductions and generates AWB tracking.
            Cancelling pre-dispatch releases reservations automatically.
          </p>
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
        >
          <option value="all">All Order Statuses</option>
          <option value="placed">Placed</option>
          <option value="confirmed">Confirmed</option>
          <option value="dispatched">Dispatched</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      <div className="space-y-4">
        {loading ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
            Loading orders...
          </div>
        ) : orders.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
            No orders found for this filter.
          </div>
        ) : (
          orders.map((order) => (
            <div key={order.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-3 border-b border-slate-100">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sm text-slate-900">
                      {order.orderNumber}
                    </span>
                    <span className="text-slate-500">
                      · {order.customerName} ({order.customerEmail})
                    </span>
                  </div>
                  <p className="text-slate-600">
                    Status: <strong className="uppercase text-slate-900">{order.status.replace(/_/g, ' ')}</strong> ·
                    Payment:{' '}
                    <strong className="uppercase text-slate-900">
                      {order.paymentMethod === 'razorpay_test' ? 'Razorpay Test' : 'COD'} ({order.paymentStatus})
                    </strong>{' '}
                    · Stock Deducted: <strong>{order.stockDeducted ? 'Yes' : 'Reserved Only'}</strong>
                  </p>
                </div>

                <div className="text-right">
                  <p className="text-base font-display font-bold tabular-nums text-slate-900">
                    {formatINR(order.grandTotalPaise)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    GST incl. {formatINR(order.taxPaise)} · {order.shippingAddress.city}{' '}
                    {order.shippingAddress.pincode}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                {order.items.map((item) => (
                  <div key={`${item.productId}-${item.variantId}`} className="flex justify-between gap-4">
                    <span className="text-slate-800">
                      {item.productName} ({item.variantLabel}) × {item.quantity}{' '}
                      <span className="font-mono text-slate-400">[{item.sku}]</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold">
                      {formatINR(item.lineTotalPaise)}
                    </span>
                  </div>
                ))}
              </div>

              {order.shipment && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 text-slate-700">
                    <Truck className="w-3.5 h-3.5 text-blue-700" />
                    AWB <strong className="font-mono">{order.shipment.awbCode}</strong> ·{' '}
                    {order.shipment.courierName}
                  </span>
                  <span className="capitalize font-semibold text-slate-900">
                    {order.shipment.status.replace(/_/g, ' ')}
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                {order.status === 'placed' && (
                  <button
                    type="button"
                    onClick={() => handleTransition(order.id, 'confirmed')}
                    className="px-3 py-1.5 font-semibold bg-slate-900 text-white rounded-md"
                  >
                    Confirm Order
                  </button>
                )}
                {(order.status === 'placed' || order.status === 'confirmed' || order.status === 'packed') && (
                  <button
                    type="button"
                    onClick={() =>
                      handleTransition(order.id, 'dispatched', {
                        createShipment: true,
                        note: 'Dispatched from Chalisgaon branch; reservation converted to stock deduction.',
                      })
                    }
                    className="px-3 py-1.5 font-semibold bg-blue-800 text-white rounded-md"
                  >
                    Dispatch &amp; Deduct Stock
                  </button>
                )}
                {order.status === 'dispatched' && (
                  <button
                    type="button"
                    onClick={() => handleTransition(order.id, 'delivered')}
                    className="px-3 py-1.5 font-semibold bg-emerald-700 text-white rounded-md"
                  >
                    Mark Delivered
                  </button>
                )}
                {!order.stockDeducted && order.status !== 'cancelled' && order.status !== 'refunded' && (
                  <button
                    type="button"
                    onClick={() => handleTransition(order.id, 'cancelled')}
                    className="px-3 py-1.5 font-semibold text-red-700 border border-red-200 rounded-md hover:bg-red-50"
                  >
                    Cancel &amp; Release Reservation
                  </button>
                )}
                {(order.status === 'delivered' || order.status === 'dispatched') && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        handleTransition(order.id, 'returned_inspected', {
                          restockCondition: 'sellable',
                        })
                      }
                      className="px-3 py-1.5 font-semibold border border-slate-300 rounded-md hover:bg-slate-50"
                    >
                      Return (Inspected Sellable → Restock)
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleTransition(order.id, 'returned_inspected', {
                          restockCondition: 'damaged',
                        })
                      }
                      className="px-3 py-1.5 font-semibold border border-amber-300 text-amber-800 rounded-md hover:bg-amber-50"
                    >
                      Return (Damaged → No Restock)
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

// ==================== PRICING, CAMPAIGNS & COUPONS PANEL ====================

export const AdminPricingPanel: React.FC = () => {
  const { categories } = useConfig();
  const { showToast } = useCart();

  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);

  const [cmpForm, setCmpForm] = useState({
    name: '',
    discountType: 'percentage' as 'percentage' | 'fixed',
    discountValue: 10,
    maxDiscountRupees: 3000,
    scope: 'category' as 'all' | 'category' | 'brand' | 'product',
    targetSlug: 'laptops',
  });

  const [cpnForm, setCpnForm] = useState({
    code: '',
    description: '',
    discountType: 'fixed' as 'percentage' | 'fixed',
    discountValue: 1000,
    minOrderRupees: 15000,
  });

  const loadPricing = async () => {
    const [c1, c2] = await Promise.all([
      apiRequest<{ campaigns: Campaign[] }>('/api/v1/pricing/campaigns'),
      apiRequest<{ coupons: Coupon[] }>('/api/v1/pricing/coupons'),
    ]);
    setCampaigns(c1.campaigns);
    setCoupons(c2.coupons);
  };

  useEffect(() => {
    loadPricing();
  }, []);

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/pricing/campaigns', {
        method: 'POST',
        body: {
          name: cmpForm.name,
          description: `${cmpForm.name} promotional campaign`,
          discountType: cmpForm.discountType,
          discountValue:
            cmpForm.discountType === 'percentage'
              ? cmpForm.discountValue
              : rupeesToPaise(cmpForm.discountValue),
          maxDiscountPaise: rupeesToPaise(cmpForm.maxDiscountRupees),
          scope: cmpForm.scope,
          targetSlugs: cmpForm.scope === 'all' ? [] : [cmpForm.targetSlug],
          priority: 25,
          stackable: false,
          active: true,
          startsAt: new Date(Date.now() - 3600_000).toISOString(),
          endsAt: new Date(Date.now() + 90 * 86400_000).toISOString(),
        },
      });
      setCmpForm({ ...cmpForm, name: '' });
      showToast('Promotional campaign created');
      loadPricing();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create campaign');
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/pricing/coupons', {
        method: 'POST',
        body: {
          code: cpnForm.code.toUpperCase(),
          description: cpnForm.description || `Coupon ${cpnForm.code.toUpperCase()}`,
          discountType: cpnForm.discountType,
          discountValue:
            cpnForm.discountType === 'percentage'
              ? cpnForm.discountValue
              : rupeesToPaise(cpnForm.discountValue),
          minOrderPaise: rupeesToPaise(cpnForm.minOrderRupees),
          maxDiscountPaise: rupeesToPaise(5000),
          categorySlugs: [],
          newCustomerOnly: false,
          perCustomerLimit: 2,
          active: true,
          expiresAt: new Date(Date.now() + 180 * 86400_000).toISOString(),
        },
      });
      setCpnForm({ ...cpnForm, code: '', description: '' });
      showToast('Coupon created');
      loadPricing();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to create coupon');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-display font-bold text-slate-900">Pricing, Campaigns &amp; Coupons</h1>
        <p className="text-sm text-slate-600">
          All discounts are evaluated on the backend in integer paise with deterministic priority rules.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Campaigns */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
          <h2 className="text-sm font-display font-bold text-slate-900">Promotional Campaigns</h2>
          <form onSubmit={handleCreateCampaign} className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
            <input
              type="text"
              required
              value={cmpForm.name}
              onChange={(e) => setCmpForm({ ...cmpForm, name: e.target.value })}
              placeholder="e.g. Diwali Mega Sale — 10% OFF Laptops"
              className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
            />
            <div className="grid grid-cols-3 gap-2">
              <select
                value={cmpForm.scope}
                onChange={(e) => setCmpForm({ ...cmpForm, scope: e.target.value as typeof cmpForm.scope })}
                className="px-2 py-1.5 border border-slate-300 rounded bg-white"
              >
                <option value="all">All Products</option>
                <option value="category">Category</option>
              </select>
              {cmpForm.scope === 'category' && (
                <select
                  value={cmpForm.targetSlug}
                  onChange={(e) => setCmpForm({ ...cmpForm, targetSlug: e.target.value })}
                  className="px-2 py-1.5 border border-slate-300 rounded bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <input
                type="number"
                min={1}
                max={80}
                value={cmpForm.discountValue}
                onChange={(e) => setCmpForm({ ...cmpForm, discountValue: Number(e.target.value) })}
                placeholder="% off"
                className="px-2 py-1.5 font-mono border border-slate-300 rounded bg-white"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3.5 py-1.5 font-semibold text-white bg-slate-900 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Launch Campaign
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {campaigns.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-slate-900">{c.name}</p>
                  <p className="text-slate-500">
                    {c.discountType === 'percentage' ? `${c.discountValue}% off` : formatINR(c.discountValue)}{' '}
                    · Scope: {c.scope} {c.targetSlugs.join(', ')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/v1/pricing/campaigns/${c.id}/toggle`, { method: 'PATCH' });
                    loadPricing();
                  }}
                  className={`px-3 py-1 font-semibold rounded border ${
                    c.active
                      ? 'border-emerald-300 text-emerald-800 bg-emerald-50'
                      : 'border-slate-300 text-slate-600'
                  }`}
                >
                  {c.active ? 'Active' : 'Paused'}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Coupons */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
          <h2 className="text-sm font-display font-bold text-slate-900">Checkout Coupons</h2>
          <form onSubmit={handleCreateCoupon} className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={cpnForm.code}
                onChange={(e) => setCpnForm({ ...cpnForm, code: e.target.value.toUpperCase() })}
                placeholder="CODE (e.g. FEST1000)"
                className="px-3 py-2 font-mono border border-slate-300 rounded bg-white"
              />
              <input
                type="number"
                required
                min={1}
                value={cpnForm.discountValue}
                onChange={(e) => setCpnForm({ ...cpnForm, discountValue: Number(e.target.value) })}
                placeholder="Value (₹ or %)"
                className="px-3 py-2 font-mono border border-slate-300 rounded bg-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={cpnForm.discountType}
                onChange={(e) =>
                  setCpnForm({ ...cpnForm, discountType: e.target.value as 'fixed' | 'percentage' })
                }
                className="px-2 py-1.5 border border-slate-300 rounded bg-white"
              >
                <option value="fixed">Fixed ₹ Discount</option>
                <option value="percentage">Percentage % Discount</option>
              </select>
              <input
                type="number"
                min={0}
                value={cpnForm.minOrderRupees}
                onChange={(e) => setCpnForm({ ...cpnForm, minOrderRupees: Number(e.target.value) })}
                placeholder="Min order ₹"
                className="px-3 py-1.5 font-mono border border-slate-300 rounded bg-white"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3.5 py-1.5 font-semibold text-white bg-slate-900 rounded-md"
            >
              <Plus className="w-3.5 h-3.5" />
              Create Coupon
            </button>
          </form>

          <div className="divide-y divide-slate-100">
            {coupons.map((cpn) => (
              <div key={cpn.id} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-mono font-bold text-slate-900">{cpn.code}</p>
                  <p className="text-slate-500">
                    {cpn.description} · Used {cpn.redemptionCount}x
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await apiRequest(`/api/v1/pricing/coupons/${cpn.id}/toggle`, { method: 'PATCH' });
                    loadPricing();
                  }}
                  className={`px-3 py-1 font-semibold rounded border ${
                    cpn.active
                      ? 'border-emerald-300 text-emerald-800 bg-emerald-50'
                      : 'border-slate-300 text-slate-600'
                  }`}
                >
                  {cpn.active ? 'Active' : 'Disabled'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

// ==================== WEBSITE LAYOUT & SHOP FEATURE FLAGS PANEL ====================

const FEATURE_META: Array<{ key: FeatureKey; label: string; desc: string }> = [
  { key: 'wishlist', label: 'Customer Wishlist', desc: 'Allows shoppers to bookmark hardware products.' },
  { key: 'customerReviews', label: 'Customer Reviews & Ratings', desc: 'Displays buyer feedback and review forms on product pages.' },
  { key: 'pcBuilder', label: 'Custom PC Builder (Optional)', desc: 'Enables interactive PC Builder route & component selector API.' },
  { key: 'repairBooking', label: 'Repair Booking (Optional)', desc: 'Enables hardware repair appointment scheduling for Chalisgaon branch.' },
  { key: 'productComparison', label: 'Laptop Comparison (Optional)', desc: 'Side-by-side specification comparison matrix.' },
  { key: 'refurbishedProducts', label: 'Refurbished Products (Optional)', desc: 'Exposes graded refurbished laptops/desktops in catalogue.' },
  { key: 'quotationSystem', label: 'Quotation Requests (Optional)', desc: 'Enables B2B / institutional quotation enquiries.' },
  { key: 'warrantyManagement', label: 'Warranty Tracker (Optional)', desc: 'Customer warranty claim tracking.' },
  { key: 'notifyMeWhenAvailable', label: 'Notify Me When Available', desc: 'Restock alerts for out-of-stock SKUs.' },
  { key: 'loyaltyProgram', label: 'Loyalty & Referrals (Platform Gated)', desc: 'Requires Platform Super-Admin approval before shop activation.' },
];

export const AdminStorefrontAndFeaturesPanel: React.FC = () => {
  const { config, refreshConfig } = useConfig();
  const { showToast } = useCart();

  const [sections, setSections] = useState<HomepageSectionConfig[]>(config?.homepageSections || []);
  const [announcementText, setAnnouncementText] = useState(config?.announcementText || '');
  const [announcementEnabled, setAnnouncementEnabled] = useState(config?.announcementEnabled ?? true);
  const [showExactStock, setShowExactStock] = useState(
    config?.inventorySettings.showExactStockToCustomer ?? false
  );
  const [codEnabled, setCodEnabled] = useState(config?.integrations.codEnabled ?? true);

  if (!config) return null;

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    setSections(copy.map((s, i) => ({ ...s, order: i + 1 })));
  };

  const handleSaveLayout = async () => {
    try {
      await apiRequest('/api/v1/config/shop', {
        method: 'PUT',
        body: {
          homepageSections: sections,
          announcementText,
          announcementEnabled,
          codEnabled,
          inventorySettings: { showExactStockToCustomer: showExactStock },
        },
      });
      await refreshConfig();
      showToast('Storefront layout and business settings saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save settings');
    }
  };

  const toggleShopFeature = async (key: FeatureKey, nextVal: boolean) => {
    try {
      await apiRequest('/api/v1/config/features/shop', {
        method: 'PUT',
        body: { shopEnabled: { [key]: nextVal } },
      });
      await refreshConfig();
      showToast(`${key} ${nextVal ? 'enabled' : 'disabled'} for storefront`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Feature locked by Platform Admin');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-display font-bold text-slate-900">
          Storefront Layout &amp; Feature Modules
        </h1>
        <p className="text-sm text-slate-600">
          Control homepage section visibility and order, or activate optional modules permitted by the
          Platform Super-Admin.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Homepage Section Builder */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-bold text-slate-900">Homepage Sections</h2>
            <button
              type="button"
              onClick={handleSaveLayout}
              className="px-3.5 py-1.5 font-semibold text-white bg-slate-900 rounded-md"
            >
              Save Layout &amp; Settings
            </button>
          </div>

          <div className="space-y-2">
            {sections.map((sec, idx) => (
              <div
                key={sec.id}
                className="flex items-center justify-between gap-3 p-3 border border-slate-200 rounded-lg"
              >
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sec.visible}
                    onChange={(e) => {
                      const next = [...sections];
                      next[idx] = { ...sec, visible: e.target.checked };
                      setSections(next);
                    }}
                  />
                  <div>
                    <p className="font-semibold text-slate-900">{sec.label}</p>
                    <p className="text-[11px] text-slate-500">{sec.title}</p>
                  </div>
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => moveSection(idx, -1)}
                    className="p-1 border border-slate-200 rounded hover:bg-slate-50"
                    aria-label="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveSection(idx, 1)}
                    className="p-1 border border-slate-200 rounded hover:bg-slate-50"
                    aria-label="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="pt-3 border-t border-slate-200 space-y-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Announcement Strip Copy</label>
              <input
                type="text"
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={announcementEnabled}
                onChange={(e) => setAnnouncementEnabled(e.target.checked)}
              />
              <span>Show announcement bar on storefront</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={showExactStock}
                onChange={(e) => setShowExactStock(e.target.checked)}
              />
              <span>Display exact unit stock count to public customers</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={codEnabled}
                onChange={(e) => setCodEnabled(e.target.checked)}
              />
              <span>Enable Cash on Delivery (COD) checkout</span>
            </label>
          </div>
        </section>

        {/* Shop-Level Feature Flags */}
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
          <div>
            <h2 className="text-sm font-display font-bold text-slate-900">Shop Feature Modules</h2>
            <p className="text-slate-500 mt-0.5">
              Optional modules stay hidden in navigation and blocked at the API layer until enabled.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {FEATURE_META.map((feat) => {
              const allowed = config.features.platformAllowed[feat.key];
              const enabled = config.features.shopEnabled[feat.key];
              return (
                <div key={feat.key} className="py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                      {feat.label}
                      {!allowed && <Lock className="w-3 h-3 text-slate-400" />}
                    </p>
                    <p className="text-[11px] text-slate-500">{feat.desc}</p>
                  </div>
                  <button
                    type="button"
                    disabled={!allowed}
                    onClick={() => toggleShopFeature(feat.key, !enabled)}
                    className={`px-3 py-1.5 font-semibold rounded-md border whitespace-nowrap ${
                      !allowed
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                        : enabled
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {!allowed ? 'Platform Locked' : enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

// ==================== ENQUIRIES & STAFF RBAC PANEL ====================

export const AdminEnquiriesAndStaffPanel: React.FC = () => {
  const { showToast } = useCart();
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [users, setUsers] = useState<UserPublic[]>([]);
  const [staffForm, setStaffForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'product_manager' as UserRole,
  });

  const loadData = async () => {
    const [eRes, uRes] = await Promise.all([
      apiRequest<{ enquiries: Enquiry[] }>('/api/v1/admin/enquiries'),
      apiRequest<{ users: UserPublic[] }>('/api/v1/admin/users').catch(() => ({ users: [] })),
    ]);
    setEnquiries(eRes.enquiries);
    setUsers(uRes.users);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/v1/auth/staff', {
        method: 'POST',
        body: staffForm,
      });
      setStaffForm({ name: '', email: '', password: '', role: 'product_manager' });
      showToast('Role-scoped staff account created');
      loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to create staff account');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-display font-bold text-slate-900">
          Customer Enquiries &amp; Staff Accounts
        </h1>
        <p className="text-sm text-slate-600">
          Respond to product/repair enquiries and issue role-restricted staff accounts.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
          <h2 className="text-sm font-display font-bold text-slate-900">
            Customer Enquiries ({enquiries.length})
          </h2>
          {enquiries.length === 0 ? (
            <p className="text-slate-500">No enquiries yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {enquiries.map((enq) => (
                <div key={enq.id} className="py-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{enq.subject}</span>
                    <select
                      value={enq.status}
                      onChange={async (e) => {
                        await apiRequest(`/api/v1/admin/enquiries/${enq.id}/status`, {
                          method: 'PATCH',
                          body: { status: e.target.value },
                        });
                        loadData();
                      }}
                      className="px-2 py-0.5 border border-slate-300 rounded bg-white"
                    >
                      <option value="new">New</option>
                      <option value="in_progress">In Progress</option>
                      <option value="quoted">Quoted</option>
                      <option value="resolved">Resolved</option>
                    </select>
                  </div>
                  <p className="text-slate-600">{enq.message}</p>
                  <p className="text-[11px] text-slate-500">
                    {enq.customerName} · {enq.customerEmail} · {enq.customerPhone}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
          <h2 className="text-sm font-display font-bold text-slate-900">
            Users &amp; Role-Based Staff Access ({users.length})
          </h2>
          <form onSubmit={handleAddStaff} className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2.5">
            <p className="font-semibold text-slate-800">Add Staff Member</p>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={staffForm.name}
                onChange={(e) => setStaffForm({ ...staffForm, name: e.target.value })}
                placeholder="Staff Name"
                className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
              />
              <select
                value={staffForm.role}
                onChange={(e) => setStaffForm({ ...staffForm, role: e.target.value as UserRole })}
                className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
              >
                <option value="product_manager">Product Manager</option>
                <option value="order_manager">Order Manager</option>
                <option value="staff">Branch Staff</option>
                <option value="admin">Shop Admin</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="email"
                required
                value={staffForm.email}
                onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                placeholder="staff@shop.com"
                className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
              />
              <input
                type="password"
                required
                minLength={8}
                value={staffForm.password}
                onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                placeholder="Min 8 chars"
                className="px-2.5 py-1.5 border border-slate-300 rounded bg-white"
              />
            </div>
            <button type="submit" className="px-3.5 py-1.5 font-semibold text-white bg-slate-900 rounded-md">
              Create Staff Account
            </button>
          </form>

          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {users.map((u) => (
              <div key={u.id} className="py-2 flex items-center justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-900">{u.name}</p>
                  <p className="font-mono text-[11px] text-slate-500">{u.email}</p>
                </div>
                <span className="font-semibold capitalize text-slate-700">
                  {u.role.replace('_', ' ')}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
