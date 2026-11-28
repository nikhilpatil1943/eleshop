import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Lock,
  ShoppingBag,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import type { Order, PaymentMethod } from '../../../../shared/types/index.js';
import { formatINR } from '../../../../shared/utils/money.js';
import { useAuth, useCart, useConfig } from '../../contexts/AppContexts';
import { apiRequest } from '../../services/api';
import { SafeProductImage } from '../../components/common/CommonUI';

interface CartDrawerProps {
  onProceedToCheckout: () => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ onProceedToCheckout }) => {
  const { items, drawerOpen, setDrawerOpen, updateQty, removeItem, subtotalPaise } = useCart();

  if (!drawerOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/50">
      <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-slate-900" />
            <h2 className="text-base font-display font-bold text-slate-900">
              Shopping Cart ({items.reduce((s, i) => s + i.quantity, 0)})
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setDrawerOpen(false)}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
            aria-label="Close cart"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {items.length === 0 ? (
            <div className="py-16 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800">Your cart is empty</p>
              <p className="text-xs text-slate-500">
                Browse laptops, custom desktops, monitors, and components to add items.
              </p>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={`${item.productId}-${item.variantId}`}
                className="flex gap-3.5 pb-4 border-b border-slate-100"
              >
                <div className="w-20 h-16 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                  <SafeProductImage src={item.imageUrl} alt={item.productName} />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900 truncate">{item.productName}</h3>
                  <p className="text-xs text-slate-500 truncate">{item.variantLabel}</p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-sm font-bold tabular-nums text-slate-900">
                      {formatINR(item.unitPricePaise * item.quantity)}
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center border border-slate-200 rounded-md">
                        <button
                          type="button"
                          onClick={() => updateQty(item.productId, item.variantId, item.quantity - 1)}
                          className="px-2 py-0.5 text-xs font-semibold hover:bg-slate-100"
                        >
                          −
                        </button>
                        <span className="px-2 text-xs font-mono tabular-nums">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQty(item.productId, item.variantId, item.quantity + 1)}
                          className="px-2 py-0.5 text-xs font-semibold hover:bg-slate-100"
                        >
                          +
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.productId, item.variantId)}
                        className="p-1 text-slate-400 hover:text-red-600"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="p-5 border-t border-slate-200 space-y-3 bg-slate-50">
            <div className="flex items-center justify-between text-sm">
              <span className="text-slate-600">Estimated Subtotal</span>
              <span className="font-display font-bold text-base tabular-nums text-slate-900">
                {formatINR(subtotalPaise)}
              </span>
            </div>
            <p className="text-[11px] text-slate-500">
              Final campaign discounts, coupon codes, and live stock reservation are verified on the
              server at checkout.
            </p>
            <button
              type="button"
              onClick={() => {
                setDrawerOpen(false);
                onProceedToCheckout();
              }}
              className="w-full py-3 px-4 text-sm font-semibold sc-btn-primary"
            >
              Proceed to Checkout
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

interface CheckoutViewProps {
  onBackToShop: () => void;
  onRequireAuth: () => void;
  onOrderCompleted: (order: Order) => void;
}

interface PreviewData {
  items: Array<{
    productId: string;
    variantId: string;
    sku: string;
    productName: string;
    variantLabel: string;
    quantity: number;
    availableStock: number;
    unitPricePaise: number;
    lineTotalPaise: number;
    stockWarning?: string;
  }>;
  totals: {
    subtotalPaise: number;
    campaignSavingsPaise: number;
    couponCode: string | null;
    couponDiscountPaise: number;
    shippingFeePaise: number;
    taxPaise: number;
    grandTotalPaise: number;
    appliedCouponDescription?: string;
  };
}

export const CheckoutView: React.FC<CheckoutViewProps> = ({
  onBackToShop,
  onRequireAuth,
  onOrderCompleted,
}) => {
  const { items, clearCart, showToast } = useCart();
  const { user } = useAuth();
  const { config, capabilities } = useConfig();

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewData | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [address, setAddress] = useState({
    fullName: user?.name || '',
    phone: user?.phone || '',
    line1: user?.addresses?.[0]?.line1 || '',
    line2: user?.addresses?.[0]?.line2 || '',
    city: user?.addresses?.[0]?.city || 'Chalisgaon',
    state: user?.addresses?.[0]?.state || 'Maharashtra',
    pincode: user?.addresses?.[0]?.pincode || '424101',
  });

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    capabilities.onlinePaymentAvailable ? 'razorpay_test' : 'cod'
  );
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Razorpay Test Mode Interactive Modal state
  const [razorpayModal, setRazorpayModal] = useState<{
    order: Order;
    razorpayOrderId: string;
    keyId: string;
    amountPaise: number;
  } | null>(null);
  const [rzpSubMethod, setRzpSubMethod] = useState<'upi' | 'card' | 'netbanking'>('upi');
  const [rzpProcessing, setRzpProcessing] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  useEffect(() => {
    if (user && !address.fullName) {
      setAddress((prev) => ({ ...prev, fullName: user.name, phone: user.phone || prev.phone }));
    }
  }, [user, address.fullName]);

  const fetchPreview = async (code: string | null) => {
    if (items.length === 0) return;
    setPreviewError(null);
    setCouponError(null);
    try {
      const data = await apiRequest<PreviewData>('/api/v1/pricing/cart-preview', {
        method: 'POST',
        body: {
          items: items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
          couponCode: code,
        },
      });
      setPreview(data);
      setAppliedCoupon(data.totals.couponCode);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to calculate cart pricing';
      if (code) {
        setCouponError(msg);
      } else {
        setPreviewError(msg);
      }
    }
  };

  useEffect(() => {
    fetchPreview(appliedCoupon);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setCheckoutError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{
        order: Order;
        razorpaySession: {
          keyId: string;
          razorpayOrderId: string;
          amountPaise: number;
          isTestMode: boolean;
        } | null;
      }>('/api/v1/orders', {
        method: 'POST',
        body: {
          items: items.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            quantity: i.quantity,
          })),
          shippingAddress: address,
          couponCode: appliedCoupon,
          paymentMethod,
        },
      });

      if (paymentMethod === 'cod') {
        clearCart();
        setConfirmedOrder(res.order);
        onOrderCompleted(res.order);
        showToast(`Order ${res.order.orderNumber} placed with Cash on Delivery`);
      } else if (res.razorpaySession) {
        setRazorpayModal({
          order: res.order,
          razorpayOrderId: res.razorpaySession.razorpayOrderId,
          keyId: res.razorpaySession.keyId,
          amountPaise: res.razorpaySession.amountPaise,
        });
      }
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRazorpaySimulate = async (outcome: 'success' | 'failure') => {
    if (!razorpayModal) return;
    setRzpProcessing(true);
    setCheckoutError(null);
    try {
      const authRes = await apiRequest<{
        outcome: 'authorized' | 'failed';
        razorpayOrderId?: string;
        razorpayPaymentId?: string;
        razorpaySignature?: string;
        paymentSubMethod?: 'upi' | 'card' | 'netbanking';
      }>('/api/v1/payments/razorpay/test-authorize', {
        method: 'POST',
        body: {
          orderId: razorpayModal.order.id,
          razorpayOrderId: razorpayModal.razorpayOrderId,
          outcome,
          paymentSubMethod: rzpSubMethod,
        },
      });

      if (authRes.outcome === 'failed') {
        setRazorpayModal(null);
        setCheckoutError(
          'Razorpay Test payment failed as simulated. Reserved branch inventory was released cleanly.'
        );
        fetchPreview(appliedCoupon);
        return;
      }

      // Now call backend HMAC-SHA256 verification endpoint!
      const verifyRes = await apiRequest<{ order: Order; verified: boolean }>(
        '/api/v1/payments/razorpay/verify',
        {
          method: 'POST',
          body: {
            orderId: razorpayModal.order.id,
            razorpayOrderId: authRes.razorpayOrderId,
            razorpayPaymentId: authRes.razorpayPaymentId,
            razorpaySignature: authRes.razorpaySignature,
            paymentSubMethod: rzpSubMethod,
          },
        }
      );

      setRazorpayModal(null);
      clearCart();
      setConfirmedOrder(verifyRes.order);
      onOrderCompleted(verifyRes.order);
      showToast(`Payment verified! Order ${verifyRes.order.orderNumber} confirmed.`);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Payment verification error.');
      setRazorpayModal(null);
    } finally {
      setRzpProcessing(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="sc-surface border p-6 sm:p-8 space-y-5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h1 className="text-2xl font-display font-bold">
                Order #{confirmedOrder.orderNumber} Confirmed
              </h1>
              <p className="text-sm sc-text-muted mt-1">
                {confirmedOrder.paymentMethod === 'razorpay_test'
                  ? 'Razorpay Test Mode payment cryptographically verified via HMAC-SHA256. Branch inventory reserved for dispatch.'
                  : 'Cash on Delivery order placed and branch inventory reserved.'}
              </p>
            </div>
          </div>

          <div className="border-t sc-border pt-4 space-y-2.5 text-sm">
            {confirmedOrder.items.map((item) => (
              <div key={`${item.productId}-${item.variantId}`} className="flex justify-between gap-4">
                <div>
                  <span className="font-semibold">{item.productName}</span>
                  <span className="text-xs sc-text-muted block">
                    {item.variantLabel} · Qty {item.quantity} · SKU {item.sku}
                  </span>
                </div>
                <span className="font-mono font-semibold tabular-nums">
                  {formatINR(item.lineTotalPaise)}
                </span>
              </div>
            ))}
          </div>

          <div className="border-t sc-border pt-4 space-y-1.5 text-sm">
            <div className="flex justify-between sc-text-muted">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatINR(confirmedOrder.subtotalPaise)}</span>
            </div>
            {confirmedOrder.couponDiscountPaise > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Coupon ({confirmedOrder.couponCode})</span>
                <span className="tabular-nums">−{formatINR(confirmedOrder.couponDiscountPaise)}</span>
              </div>
            )}
            <div className="flex justify-between sc-text-muted">
              <span>Shipping</span>
              <span className="tabular-nums">
                {confirmedOrder.shippingFeePaise === 0
                  ? 'Free'
                  : formatINR(confirmedOrder.shippingFeePaise)}
              </span>
            </div>
            <div className="flex justify-between sc-text-muted text-xs">
              <span>Included GST component</span>
              <span className="tabular-nums">{formatINR(confirmedOrder.taxPaise)}</span>
            </div>
            <div className="flex justify-between font-display font-bold text-base pt-2 border-t sc-border">
              <span>Grand Total</span>
              <span className="tabular-nums">{formatINR(confirmedOrder.grandTotalPaise)}</span>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={onBackToShop}
              className="px-5 py-2.5 text-sm font-semibold sc-btn-primary"
            >
              Continue Shopping
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="text-xl font-display font-bold">Your cart is empty</h1>
        <p className="text-sm sc-text-muted">Add hardware items before proceeding to checkout.</p>
        <button
          type="button"
          onClick={onBackToShop}
          className="px-5 py-2.5 text-sm font-semibold sc-btn-primary"
        >
          Browse Catalogue
        </button>
      </div>
    );
  }

  const hasStockIssue = Boolean(preview?.items.some((i) => i.stockWarning));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <button
        type="button"
        onClick={onBackToShop}
        className="inline-flex items-center gap-2 text-sm font-medium sc-text-muted hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        Continue Shopping
      </button>

      <h1 className="text-2xl sm:text-3xl font-display font-bold">Checkout</h1>

      {!user && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-sm text-amber-900">
            <span className="font-semibold">Sign in required to place an order.</span> Sign in or create a
            customer account with email &amp; password to track deliveries and GST invoices.
          </div>
          <button
            type="button"
            onClick={onRequireAuth}
            className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg whitespace-nowrap shrink-0"
          >
            Sign In / Register
          </button>
        </div>
      )}

      {(checkoutError || previewError) && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-800 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{checkoutError || previewError}</span>
        </div>
      )}

      <form onSubmit={handlePlaceOrder} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Shipping Address & Payment Method */}
        <div className="lg:col-span-7 space-y-6">
          <section className="sc-surface border p-6 space-y-4">
            <h2 className="text-base font-display font-bold">1. Delivery Address</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold sc-text-muted mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={address.fullName}
                  onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border sc-border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold sc-text-muted mb-1">Mobile Number</label>
                <input
                  type="tel"
                  required
                  value={address.phone}
                  onChange={(e) => setAddress({ ...address, phone: e.target.value })}
                  placeholder="+91 98XXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm border sc-border rounded-lg"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold sc-text-muted mb-1">
                  Street Address / Landmark
                </label>
                <input
                  type="text"
                  required
                  value={address.line1}
                  onChange={(e) => setAddress({ ...address, line1: e.target.value })}
                  placeholder="House / Flat / Commercial Complex, Road Name"
                  className="w-full px-3.5 py-2.5 text-sm border sc-border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold sc-text-muted mb-1">City</label>
                <input
                  type="text"
                  required
                  value={address.city}
                  onChange={(e) => setAddress({ ...address, city: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border sc-border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold sc-text-muted mb-1">State</label>
                <input
                  type="text"
                  required
                  value={address.state}
                  onChange={(e) => setAddress({ ...address, state: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border sc-border rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold sc-text-muted mb-1">6-Digit PIN Code</label>
                <input
                  type="text"
                  required
                  maxLength={6}
                  pattern="[1-9][0-9]{5}"
                  value={address.pincode}
                  onChange={(e) => setAddress({ ...address, pincode: e.target.value.replace(/\D/g, '') })}
                  className="w-full px-3.5 py-2.5 text-sm font-mono border sc-border rounded-lg"
                />
              </div>
            </div>
          </section>

          <section className="sc-surface border p-6 space-y-4">
            <h2 className="text-base font-display font-bold">2. Payment Method</h2>
            <div className="space-y-3">
              {capabilities.onlinePaymentAvailable ? (
                <label
                  className={`flex items-start gap-3 p-4 border rounded-lg cursor-pointer ${
                    paymentMethod === 'razorpay_test' ? 'border-2 bg-slate-50/70' : 'sc-border'
                  }`}
                  style={paymentMethod === 'razorpay_test' ? { borderColor: 'var(--sc-primary)' } : undefined}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'razorpay_test'}
                    onChange={() => setPaymentMethod('razorpay_test')}
                    className="mt-1"
                  />
                  <div className="space-y-1">
                    <div className="text-sm font-semibold flex items-center gap-2">
                      <CreditCard className="w-4 h-4 sc-text-primary" />
                      {capabilities.onlinePaymentIsMock
                        ? 'Razorpay Development Test Simulator (UPI, Cards, Netbanking)'
                        : 'Razorpay Online Payment (UPI, Cards, Netbanking)'}
                    </div>
                    <p className="text-xs sc-text-muted">
                      {capabilities.onlinePaymentIsMock
                        ? 'Explicit development simulator enabled via MOCK_INTEGRATIONS_ENABLED=true with backend HMAC-SHA256 verification. No real charges are made.'
                        : 'Verified online payment processed via Razorpay with backend HMAC-SHA256 signature verification.'}
                    </p>
                  </div>
                </label>
              ) : (
                <div className="p-3.5 rounded-lg bg-slate-50 border sc-border text-xs sc-text-muted">
                  Online card/UPI checkout is not configured for this store yet. Cash on Delivery is
                  available below for confirmed branch fulfilment.
                </div>
              )}

              {capabilities.codEnabled && (
                <label
                  className={`flex items-start gap-3 p-4 border rounded-lg cursor-pointer ${
                    paymentMethod === 'cod' ? 'border-2 bg-slate-50/70' : 'sc-border'
                  }`}
                  style={paymentMethod === 'cod' ? { borderColor: 'var(--sc-primary)' } : undefined}
                >
                  <input
                    type="radio"
                    name="paymentMethod"
                    checked={paymentMethod === 'cod'}
                    onChange={() => setPaymentMethod('cod')}
                    className="mt-1"
                  />
                  <div className="space-y-1">
                    <div className="text-sm font-semibold">Cash on Delivery (COD)</div>
                    <p className="text-xs sc-text-muted">
                      Pay in cash or UPI upon delivery. Branch inventory is reserved immediately upon
                      order placement.
                    </p>
                  </div>
                </label>
              )}
            </div>
          </section>
        </div>

        {/* Right: Server-Validated Order Summary & Coupon */}
        <aside className="lg:col-span-5 sc-surface border p-6 space-y-5 lg:sticky lg:top-24">
          <h2 className="text-base font-display font-bold">Order Summary</h2>

          <div className="space-y-3 divide-y sc-border">
            {(preview?.items || []).map((item) => (
              <div key={`${item.productId}-${item.variantId}`} className="pt-3 first:pt-0 space-y-1">
                <div className="flex justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-semibold truncate">{item.productName}</p>
                    <p className="text-xs sc-text-muted">
                      {item.variantLabel} × {item.quantity}
                    </p>
                  </div>
                  <span className="font-mono font-semibold tabular-nums shrink-0">
                    {formatINR(item.lineTotalPaise)}
                  </span>
                </div>
                {item.stockWarning && (
                  <p className="text-xs text-red-700 font-medium">{item.stockWarning}</p>
                )}
              </div>
            ))}
          </div>

          {/* Coupon Code */}
          <div className="pt-3 border-t sc-border space-y-2">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Tag className="w-3.5 h-3.5 sc-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  placeholder="Try WELCOME500 or SARWADNYA10"
                  className="w-full pl-8 pr-3 py-2 text-xs font-mono border sc-border rounded-lg"
                />
              </div>
              <button
                type="button"
                onClick={() => fetchPreview(couponInput.trim() || null)}
                className="px-3.5 py-2 text-xs font-semibold border sc-border rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Apply
              </button>
            </div>
            {appliedCoupon && (
              <div className="flex items-center justify-between text-xs text-emerald-700 font-medium">
                <span>Applied: {appliedCoupon}</span>
                <button
                  type="button"
                  onClick={() => {
                    setCouponInput('');
                    setAppliedCoupon(null);
                    fetchPreview(null);
                  }}
                  className="underline"
                >
                  Remove
                </button>
              </div>
            )}
            {couponError && <p className="text-xs text-red-600">{couponError}</p>}
          </div>

          {preview && (
            <div className="pt-3 border-t sc-border space-y-2 text-sm">
              <div className="flex justify-between sc-text-muted">
                <span>Items Subtotal</span>
                <span className="tabular-nums">{formatINR(preview.totals.subtotalPaise)}</span>
              </div>
              {preview.totals.campaignSavingsPaise > 0 && (
                <div className="flex justify-between text-emerald-700 text-xs">
                  <span>Included Campaign Savings</span>
                  <span className="tabular-nums">−{formatINR(preview.totals.campaignSavingsPaise)}</span>
                </div>
              )}
              {preview.totals.couponDiscountPaise > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Coupon Discount ({preview.totals.couponCode})</span>
                  <span className="tabular-nums">−{formatINR(preview.totals.couponDiscountPaise)}</span>
                </div>
              )}
              <div className="flex justify-between sc-text-muted">
                <span>Insured Shipping</span>
                <span className="tabular-nums">
                  {preview.totals.shippingFeePaise === 0
                    ? 'Free'
                    : formatINR(preview.totals.shippingFeePaise)}
                </span>
              </div>
              <div className="flex justify-between text-xs sc-text-muted">
                <span>GST Component (Inclusive)</span>
                <span className="tabular-nums">{formatINR(preview.totals.taxPaise)}</span>
              </div>
              <div className="flex justify-between text-base font-display font-bold pt-2 border-t sc-border">
                <span>Total Payable</span>
                <span className="tabular-nums">{formatINR(preview.totals.grandTotalPaise)}</span>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || hasStockIssue}
            className="w-full py-3 px-4 text-sm font-semibold sc-btn-primary disabled:opacity-50"
          >
            {submitting
              ? 'Reserving Stock & Preparing Order...'
              : paymentMethod === 'razorpay_test'
              ? 'Pay with Razorpay (Test Mode)'
              : 'Place Cash on Delivery Order'}
          </button>
        </aside>
      </form>

      {/* Razorpay Test Mode Interactive Verification Modal */}
      {razorpayModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden">
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-mono text-sky-300">
                  RAZORPAY TEST MODE · NO REAL CHARGE
                </p>
                <h3 className="text-base font-display font-bold">
                  {config?.businessName || 'Sarwadnya Computer'}
                </h3>
              </div>
              <div className="text-right">
                <p className="text-lg font-display font-bold tabular-nums">
                  {formatINR(razorpayModal.amountPaise)}
                </p>
                <p className="text-[11px] font-mono text-slate-300">{razorpayModal.order.orderNumber}</p>
              </div>
            </div>

            <div className="p-6 space-y-5">
              <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                Explicit test gateway mode ({razorpayModal.keyId}). Stock is temporarily reserved while
                payment completes. Clicking <strong>Simulate Success</strong> issues a signed test
                payment ID and verifies HMAC-SHA256 on the backend.
              </div>

              <div className="space-y-2">
                <span className="text-xs font-semibold text-slate-700">Select Test Payment Method</span>
                <div className="grid grid-cols-3 gap-2 text-xs font-medium">
                  {(
                    [
                      { id: 'upi', label: 'UPI (Test)' },
                      { id: 'card', label: 'Card (Test)' },
                      { id: 'netbanking', label: 'Netbanking' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setRzpSubMethod(m.id)}
                      className={`py-2.5 px-2 rounded-lg border transition-colors ${
                        rzpSubMethod === m.id
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] font-mono text-slate-500">
                  Order Ref: {razorpayModal.razorpayOrderId}
                </p>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={rzpProcessing}
                  onClick={() => handleRazorpaySimulate('success')}
                  className="w-full py-3 px-4 text-sm font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg disabled:opacity-50"
                >
                  {rzpProcessing ? 'Verifying Signature...' : 'Simulate Payment Success'}
                </button>
                <button
                  type="button"
                  disabled={rzpProcessing}
                  onClick={() => handleRazorpaySimulate('failure')}
                  className="w-full py-2.5 px-4 text-xs font-semibold border border-red-200 text-red-700 hover:bg-red-50 rounded-lg disabled:opacity-50"
                >
                  Simulate Payment Failure (Tests Reservation Release)
                </button>
              </div>

              <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1.5">
                <Lock className="w-3 h-3" />
                Zero card details stored · Backend HMAC-SHA256 verified
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
