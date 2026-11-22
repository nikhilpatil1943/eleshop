import React from 'react';
import { Heart, ShoppingCart, Star } from 'lucide-react';
import type { ProductWithDetails } from '../../../../shared/types/index.js';
import { useAuth, useCart, useConfig } from '../../contexts/AppContexts';
import { apiRequest } from '../../services/api';
import { PriceBlock, SafeProductImage, StockStatusLabel } from '../../components/common/CommonUI';

interface ProductCardProps {
  product: ProductWithDetails;
  onSelect: (slug: string) => void;
  onRequireAuth?: () => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onSelect, onRequireAuth }) => {
  const { config, isFeatureActive } = useConfig();
  const { user, setUserDirect } = useAuth();
  const { addItem, showToast } = useCart();

  const defaultVariant =
    product.variants.find((v) => v.available > 0 && v.active) || product.variants[0];
  const pricing = defaultVariant?.effectivePrice;
  const isOut = product.overallStockStatus === 'out_of_stock';
  const wishlisted = Boolean(user?.wishlistProductIds.includes(product.id));
  const wishlistEnabled = isFeatureActive('wishlist');

  const handleWishlist = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!user) {
      onRequireAuth?.();
      return;
    }
    try {
      const res = await apiRequest<{ user: typeof user }>(`/api/v1/auth/wishlist/${product.id}`, {
        method: 'POST',
      });
      if (res.user) {
        setUserDirect(res.user);
        showToast(wishlisted ? 'Removed from wishlist' : 'Saved to wishlist');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to update wishlist');
    }
  };

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!defaultVariant || defaultVariant.available <= 0) return;
    addItem({
      productId: product.id,
      variantId: defaultVariant.id,
      sku: defaultVariant.sku,
      productName: product.name,
      variantLabel: defaultVariant.label,
      imageUrl: defaultVariant.imageUrl || product.images[0]?.url || '',
      unitPricePaise: defaultVariant.effectivePrice.finalUnitPricePaise,
      mrpPaise: defaultVariant.effectivePrice.mrpPaise,
      maxAvailable: defaultVariant.available,
    });
  };

  const pSettings = config?.pricingSettings;
  const invSettings = config?.inventorySettings;

  return (
    <article
      onClick={() => onSelect(product.slug)}
      className="group sc-surface border flex flex-col overflow-hidden cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative aspect-[4/3] bg-slate-100/80 overflow-hidden">
        <SafeProductImage
          src={product.images[0]?.url}
          alt={product.images[0]?.alt || product.name}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {wishlistEnabled && (
          <button
            type="button"
            onClick={handleWishlist}
            aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            className="absolute top-3 right-3 p-2 rounded-lg bg-white/90 text-slate-700 hover:text-red-600 border border-slate-200/80 transition-colors"
          >
            <Heart className={`w-4 h-4 ${wishlisted ? 'fill-red-600 text-red-600' : ''}`} />
          </button>
        )}
      </div>

      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
        <div className="space-y-1.5">
          {/* Clean unboxed metadata per zero-pill discipline */}
          <div className="flex items-center justify-between gap-2 text-xs sc-text-muted">
            <span className="truncate">
              {product.brandName} · {product.categoryName}
            </span>
            {product.reviewCount > 0 && (
              <span className="inline-flex items-center gap-1 tabular-nums shrink-0 font-medium text-slate-700">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                {product.averageRating}
              </span>
            )}
          </div>

          <h3
            className="text-base font-display font-semibold leading-snug line-clamp-2 group-hover:underline"
            style={{ color: 'var(--sc-text)' }}
          >
            {product.name}
          </h3>

          <p className="text-xs sc-text-muted line-clamp-2 leading-relaxed">
            {product.shortDescription}
          </p>

          {pricing?.appliedCampaignName && (
            <p className="text-xs font-medium sc-text-primary truncate">
              Offer: {pricing.appliedCampaignName}
            </p>
          )}
        </div>

        <div className="pt-3 border-t sc-border space-y-2.5">
          {pricing && (
            <PriceBlock
              mrpPaise={pricing.mrpPaise}
              finalPricePaise={pricing.finalUnitPricePaise}
              discountPercent={pricing.discountPercentFromMrp}
              savingsPaise={pricing.totalSavingsPaise}
              showMrp={pSettings?.showMrp ?? true}
              showStrikethrough={pSettings?.showStrikethrough ?? true}
              showDiscountPercent={pSettings?.showDiscountPercent ?? true}
              showSavingsAmount={false}
            />
          )}

          <div className="flex items-center justify-between gap-2">
            <StockStatusLabel
              status={product.overallStockStatus}
              available={product.totalAvailable}
              showExactCount={invSettings?.showExactStockToCustomer ?? false}
              labels={{
                inStock: invSettings?.inStockLabel || 'In Stock',
                lowStock: invSettings?.lowStockLabel || 'Limited Stock',
                outOfStock: invSettings?.outOfStockLabel || 'Out of Stock',
              }}
            />

            <button
              type="button"
              disabled={isOut}
              onClick={handleQuickAdd}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold sc-btn-primary disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              {isOut ? 'Unavailable' : 'Add'}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
};
