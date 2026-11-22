import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  MapPin,
  MessageSquare,
  Shield,
  ShoppingCart,
  Star,
  Truck,
  ZoomIn,
  X,
} from 'lucide-react';
import type { ProductWithDetails, Review } from '../../../../shared/types/index.js';
import { formatINR } from '../../../../shared/utils/money.js';
import { useAuth, useCart, useConfig } from '../../contexts/AppContexts';
import { apiRequest } from '../../services/api';
import { PriceBlock, SafeProductImage, StockStatusLabel } from '../../components/common/CommonUI';
import { ProductCard } from './ProductCard';

interface ProductDetailViewProps {
  slug: string;
  onBack: () => void;
  onSelectProduct: (slug: string) => void;
  onBuyNow: () => void;
  onRequireAuth: () => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  slug,
  onBack,
  onSelectProduct,
  onBuyNow,
  onRequireAuth,
}) => {
  const { config, isFeatureActive } = useConfig();
  const { user } = useAuth();
  const { addItem, showToast } = useCart();

  const [product, setProduct] = useState<ProductWithDetails | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [related, setRelated] = useState<ProductWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [qty, setQty] = useState(1);
  const [zoomOpen, setZoomOpen] = useState(false);

  // PIN code serviceability check
  const [pincode, setPincode] = useState('424101');
  const [pinResult, setPinResult] = useState<{
    estimatedDays: string;
    codAvailable: boolean;
    disclaimer: string;
  } | null>(null);
  const [pinError, setPinError] = useState<string | null>(null);

  // Product Enquiry modal
  const [enquiryOpen, setEnquiryOpen] = useState(false);
  const [enqForm, setEnqForm] = useState({
    customerName: user?.name || '',
    customerEmail: user?.email || '',
    customerPhone: user?.phone || '',
    message: '',
  });
  const [enqSent, setEnqSent] = useState(false);

  // Review submission
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revSubmitting, setRevSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    apiRequest<{ product: ProductWithDetails; reviews: Review[]; related: ProductWithDetails[] }>(
      `/api/v1/catalog/products/${encodeURIComponent(slug)}`
    )
      .then((data) => {
        if (!active) return;
        setProduct(data.product);
        setReviews(data.reviews);
        setRelated(data.related);
        const firstAvail =
          data.product.variants.find((v) => v.available > 0 && v.active) || data.product.variants[0];
        setSelectedVariantId(firstAvail?.id || '');
        setQty(1);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load product.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [slug]);

  const checkPincode = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError(null);
    try {
      const res = await apiRequest<{
        estimatedDays: string;
        codAvailable: boolean;
        disclaimer: string;
      }>(`/api/v1/shipping/serviceability/${encodeURIComponent(pincode.trim())}`);
      setPinResult(res);
    } catch (err) {
      setPinResult(null);
      setPinError(err instanceof Error ? err.message : 'Invalid PIN code');
    }
  };

  const handleEnquirySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    try {
      await apiRequest('/api/v1/enquiries', {
        method: 'POST',
        body: {
          type: 'product_enquiry',
          customerName: enqForm.customerName,
          customerEmail: enqForm.customerEmail,
          customerPhone: enqForm.customerPhone,
          productId: product.id,
          productName: product.name,
          subject: `Product Enquiry: ${product.name}`,
          message: enqForm.message,
        },
      });
      setEnqSent(true);
      showToast('Enquiry sent to Sarwadnya Computer team');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not send enquiry');
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    if (!user) {
      onRequireAuth();
      return;
    }
    setRevSubmitting(true);
    try {
      const res = await apiRequest<{ review: Review }>('/api/v1/reviews', {
        method: 'POST',
        body: { productId: product.id, rating: revRating, title: revTitle, comment: revComment },
      });
      setReviews((prev) => [res.review, ...prev]);
      setRevTitle('');
      setRevComment('');
      showToast('Review published');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to submit review');
    } finally {
      setRevSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 animate-pulse">
          <div className="lg:col-span-6 aspect-[4/3] bg-slate-200 rounded-xl" />
          <div className="lg:col-span-6 space-y-4">
            <div className="h-5 w-40 bg-slate-200 rounded" />
            <div className="h-8 w-3/4 bg-slate-200 rounded" />
            <div className="h-20 w-full bg-slate-200 rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-base font-medium text-red-700">{error || 'Product not found'}</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 text-sm font-semibold sc-btn-primary"
        >
          Return to Catalogue
        </button>
      </div>
    );
  }

  const selectedVariant =
    product.variants.find((v) => v.id === selectedVariantId) || product.variants[0];
  const isOut = selectedVariant.stockStatus === 'out_of_stock' && !selectedVariant.allowBackorder;
  const activeImageUrl = selectedVariant.imageUrl || product.images[0]?.url || '';
  const pSettings = config?.pricingSettings;
  const invSettings = config?.inventorySettings;
  const reviewsEnabled = isFeatureActive('customerReviews');

  const handleAddToCart = (openCheckoutAfter = false) => {
    if (isOut) return;
    addItem(
      {
        productId: product.id,
        variantId: selectedVariant.id,
        sku: selectedVariant.sku,
        productName: product.name,
        variantLabel: selectedVariant.label,
        imageUrl: activeImageUrl,
        unitPricePaise: selectedVariant.effectivePrice.finalUnitPricePaise,
        mrpPaise: selectedVariant.effectivePrice.mrpPaise,
        maxAvailable: selectedVariant.available,
      },
      qty
    );
    if (openCheckoutAfter) onBuyNow();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium sc-text-muted hover:underline"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to {product.categoryName}
      </button>

      {/* Contiguous Product Showcase & Purchase Module */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Sticky Media Gallery */}
        <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-3">
          <div className="relative aspect-[4/3] sc-surface border overflow-hidden group">
            <SafeProductImage
              src={activeImageUrl}
              alt={product.name}
              className="w-full h-full object-cover"
            />
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/95 text-slate-800 border border-slate-200 rounded-lg hover:bg-white"
            >
              <ZoomIn className="w-3.5 h-3.5" />
              Zoom
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs sc-text-muted px-1">
            <span className="font-mono">SKU: {selectedVariant.sku}</span>
            <span>·</span>
            <span>{product.warrantySummary}</span>
          </div>
        </div>

        {/* Contiguous Purchase Module */}
        <div className="lg:col-span-6 sc-surface border p-6 sm:p-8 space-y-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs sc-text-muted">
              <span>{product.brandName}</span>
              <span>·</span>
              <span>{product.categoryName}</span>
              {product.modelNumber && (
                <>
                  <span>·</span>
                  <span className="font-mono">{product.modelNumber}</span>
                </>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold leading-tight">
              {product.name}
            </h1>
            <p className="text-sm sc-text-muted leading-relaxed">{product.shortDescription}</p>
          </div>

          <div className="py-4 border-y sc-border space-y-2">
            <PriceBlock
              mrpPaise={selectedVariant.effectivePrice.mrpPaise}
              finalPricePaise={selectedVariant.effectivePrice.finalUnitPricePaise}
              discountPercent={selectedVariant.effectivePrice.discountPercentFromMrp}
              savingsPaise={selectedVariant.effectivePrice.totalSavingsPaise}
              showMrp={pSettings?.showMrp ?? true}
              showStrikethrough={pSettings?.showStrikethrough ?? true}
              showDiscountPercent={pSettings?.showDiscountPercent ?? true}
              showSavingsAmount={pSettings?.showSavingsAmount ?? true}
              size="lg"
            />
            {selectedVariant.effectivePrice.appliedCampaignName && (
              <p className="text-xs font-semibold sc-text-primary">
                Active Promotion: {selectedVariant.effectivePrice.appliedCampaignName} (Saves{' '}
                {formatINR(selectedVariant.effectivePrice.campaignDiscountPaise)} extra)
              </p>
            )}
            <p className="text-xs sc-text-muted">
              {pSettings?.taxInclusiveLabel || 'Inclusive of all taxes (GST invoice provided)'}
            </p>
          </div>

          {/* Variant Selector */}
          {product.variants.length > 0 && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wide sc-text-muted">
                  Configuration
                </span>
                <StockStatusLabel
                  status={selectedVariant.stockStatus}
                  available={selectedVariant.available}
                  showExactCount={invSettings?.showExactStockToCustomer ?? false}
                  labels={{
                    inStock: invSettings?.inStockLabel || 'In Stock',
                    lowStock: invSettings?.lowStockLabel || 'Limited Stock',
                    outOfStock: invSettings?.outOfStockLabel || 'Out of Stock',
                  }}
                />
              </div>
              <div className="grid grid-cols-1 gap-2">
                {product.variants.map((v) => {
                  const active = v.id === selectedVariant.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariantId(v.id);
                        setQty(1);
                      }}
                      className={`flex items-center justify-between gap-3 px-4 py-3 text-left border rounded-lg transition-colors ${
                        active ? 'border-2 bg-slate-50/80' : 'sc-border hover:bg-slate-50/40'
                      }`}
                      style={active ? { borderColor: 'var(--sc-primary)' } : undefined}
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold truncate">{v.label}</div>
                        <div className="text-xs font-mono sc-text-muted">{v.sku}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-sm font-bold tabular-nums">
                          {formatINR(v.effectivePrice.finalUnitPricePaise)}
                        </div>
                        <div className="text-[11px] sc-text-muted">
                          {v.stockStatus === 'out_of_stock'
                            ? 'Out of stock'
                            : v.stockStatus === 'low_stock'
                            ? 'Limited stock'
                            : 'Available'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity & Primary Purchase CTAs */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
            {!isOut && (
              <div className="inline-flex items-center border sc-border rounded-lg h-11 shrink-0">
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="px-3.5 h-full text-sm font-semibold hover:bg-slate-100"
                  aria-label="Decrease quantity"
                >
                  −
                </button>
                <span className="px-4 text-sm font-mono font-semibold tabular-nums">{qty}</span>
                <button
                  type="button"
                  onClick={() => setQty((q) => Math.min(Math.max(1, selectedVariant.available), q + 1))}
                  className="px-3.5 h-full text-sm font-semibold hover:bg-slate-100"
                  aria-label="Increase quantity"
                >
                  +
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={isOut}
              onClick={() => handleAddToCart(false)}
              className="flex-1 h-11 px-5 text-sm font-semibold sc-btn-primary inline-flex items-center justify-center gap-2 disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap"
            >
              <ShoppingCart className="w-4 h-4" />
              {isOut ? 'Currently Out of Stock' : 'Add to Cart'}
            </button>

            {!isOut && (
              <button
                type="button"
                onClick={() => handleAddToCart(true)}
                className="h-11 px-5 text-sm font-semibold border sc-border rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                Buy Now
              </button>
            )}
          </div>

          {isOut && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
              This configuration is currently out of stock at our {config?.branch.city} branch. Orders are
              blocked to prevent overselling. Contact us below for restock timing.
            </p>
          )}

          {/* PIN Code Serviceability */}
          <div className="pt-4 border-t sc-border space-y-2.5">
            <form onSubmit={checkPincode} className="flex items-center gap-2">
              <div className="relative flex-1">
                <MapPin className="w-4 h-4 sc-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  maxLength={6}
                  value={pincode}
                  onChange={(e) => setPincode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit PIN code"
                  className="w-full pl-9 pr-3 py-2 text-sm border sc-border rounded-lg font-mono"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold border sc-border rounded-lg hover:bg-slate-50 whitespace-nowrap"
              >
                Check Delivery
              </button>
            </form>
            {pinResult && (
              <div className="text-xs space-y-1 bg-slate-50 border border-slate-200 rounded-lg p-3">
                <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-emerald-700" />
                  Estimated Delivery: {pinResult.estimatedDays} ·{' '}
                  {pinResult.codAvailable ? 'COD Available' : 'Prepaid Only'}
                </p>
                <p className="text-[11px] text-slate-500">{pinResult.disclaimer}</p>
              </div>
            )}
            {pinError && <p className="text-xs text-red-600">{pinError}</p>}
          </div>

          {/* Trust & Enquiry Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs sc-text-muted">
            <span className="inline-flex items-center gap-1.5">
              <Shield className="w-4 h-4 sc-text-primary" />
              {product.warrantySummary}
            </span>
            <button
              type="button"
              onClick={() => {
                setEnqSent(false);
                setEnquiryOpen(true);
              }}
              className="inline-flex items-center gap-1.5 font-semibold sc-text-primary hover:underline"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Ask About This Product
            </button>
          </div>
        </div>
      </div>

      {/* Overview & Structured Technical Specifications */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-5 space-y-3">
          <h2 className="text-xl font-display font-bold">Overview</h2>
          <p className="text-sm leading-relaxed sc-text-muted">{product.fullDescription}</p>
          <div className="pt-3 space-y-2 text-xs sc-text-muted">
            <p className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-700 shrink-0" />
              Official manufacturer warranty with GST tax invoice
            </p>
            <p className="flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-700 shrink-0" />
              GST Rate: {product.gstRatePercent}% (included in displayed price)
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 sc-surface border overflow-hidden">
          <div className="px-6 py-4 border-b sc-border">
            <h2 className="text-base font-display font-bold">Technical Specifications</h2>
          </div>
          <dl className="divide-y sc-border">
            {Object.entries(product.specifications).map(([key, value]) => (
              <div
                key={key}
                className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-6 py-3 text-sm"
              >
                <dt className="font-medium sc-text-muted capitalize">
                  {key.replace(/([A-Z])/g, ' $1').trim()}
                </dt>
                <dd className="sm:col-span-2 font-medium">
                  {Array.isArray(value) ? value.join(', ') : String(value)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      {/* Customer Reviews (Feature-Flag Controlled) */}
      {reviewsEnabled && (
        <section className="space-y-6 pt-4 border-t sc-border">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2 className="text-xl font-display font-bold">Customer Reviews</h2>
              <p className="text-sm sc-text-muted">
                {reviews.length} review(s) · Average {product.averageRating || '—'} / 5
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7 space-y-4">
              {reviews.length === 0 ? (
                <p className="text-sm sc-text-muted">No reviews yet. Be the first to review this product.</p>
              ) : (
                reviews.map((rev) => (
                  <div key={rev.id} className="sc-surface border p-5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-semibold text-sm">{rev.customerName}</span>
                        {rev.verifiedPurchase && (
                          <span className="text-emerald-700 font-medium">· Verified Purchase</span>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        {rev.rating}/5
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold">{rev.title}</h3>
                    <p className="text-sm sc-text-muted leading-relaxed">{rev.comment}</p>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleReviewSubmit} className="lg:col-span-5 sc-surface border p-5 space-y-3 h-fit">
              <h3 className="text-sm font-display font-bold">Write a Review</h3>
              <div>
                <label className="block text-xs font-medium sc-text-muted mb-1">Rating</label>
                <select
                  value={revRating}
                  onChange={(e) => setRevRating(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border sc-border rounded-lg bg-white"
                >
                  {[5, 4, 3, 2, 1].map((r) => (
                    <option key={r} value={r}>
                      {r} Stars
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                required
                value={revTitle}
                onChange={(e) => setRevTitle(e.target.value)}
                placeholder="Review headline"
                className="w-full px-3 py-2 text-sm border sc-border rounded-lg"
              />
              <textarea
                required
                rows={3}
                value={revComment}
                onChange={(e) => setRevComment(e.target.value)}
                placeholder="Share your experience with build quality, performance, or delivery..."
                className="w-full px-3 py-2 text-sm border sc-border rounded-lg"
              />
              <button
                type="submit"
                disabled={revSubmitting}
                className="w-full py-2 px-4 text-xs font-semibold sc-btn-primary"
              >
                {user ? (revSubmitting ? 'Publishing...' : 'Submit Review') : 'Sign In to Review'}
              </button>
            </form>
          </div>
        </section>
      )}

      {/* Related Products */}
      {related.length > 0 && (
        <section className="space-y-5 pt-4 border-t sc-border">
          <h2 className="text-xl font-display font-bold">Similar Products</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {related.map((item) => (
              <ProductCard
                key={item.id}
                product={item}
                onSelect={onSelectProduct}
                onRequireAuth={onRequireAuth}
              />
            ))}
          </div>
        </section>
      )}

      {/* Image Zoom Lightbox */}
      {zoomOpen && (
        <div
          onClick={() => setZoomOpen(false)}
          className="fixed inset-0 z-50 bg-slate-950/85 flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            className="absolute top-4 right-4 p-2 rounded-lg bg-white/10 text-white hover:bg-white/20"
            aria-label="Close zoom view"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={activeImageUrl}
            alt={product.name}
            className="max-w-full max-h-[88vh] rounded-lg object-contain bg-white"
          />
        </div>
      )}

      {/* Enquiry Modal */}
      {enquiryOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-sm font-display font-bold text-slate-900">Product Enquiry</h3>
              <button
                type="button"
                onClick={() => setEnquiryOpen(false)}
                className="p-1 text-slate-500 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {enqSent ? (
              <div className="p-6 text-center space-y-3">
                <p className="text-sm font-semibold text-emerald-700">
                  Enquiry submitted successfully!
                </p>
                <p className="text-xs text-slate-600">
                  Our {config?.branch.city} team can view and respond to your enquiry in the Shop Portal.
                </p>
                <button
                  type="button"
                  onClick={() => setEnquiryOpen(false)}
                  className="px-4 py-2 text-xs font-semibold sc-btn-primary"
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleEnquirySubmit} className="p-5 space-y-3">
                <p className="text-xs text-slate-600">Regarding: {product.name}</p>
                <input
                  type="text"
                  required
                  value={enqForm.customerName}
                  onChange={(e) => setEnqForm({ ...enqForm, customerName: e.target.value })}
                  placeholder="Your Name"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="email"
                  required
                  value={enqForm.customerEmail}
                  onChange={(e) => setEnqForm({ ...enqForm, customerEmail: e.target.value })}
                  placeholder="Email Address"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  type="tel"
                  required
                  value={enqForm.customerPhone}
                  onChange={(e) => setEnqForm({ ...enqForm, customerPhone: e.target.value })}
                  placeholder="Mobile Number"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <textarea
                  required
                  rows={3}
                  value={enqForm.message}
                  onChange={(e) => setEnqForm({ ...enqForm, message: e.target.value })}
                  placeholder="Ask about RAM upgrades, bulk GST pricing, or availability..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <button type="submit" className="w-full py-2.5 text-sm font-semibold sc-btn-primary">
                  Send Enquiry
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
