import type {
  BusinessConfig,
  Campaign,
  Coupon,
  Order,
  PriceCalculationResult,
  Product,
  ProductVariant,
} from '../../../shared/types/index.js';
import { calcDiscountPercent, calcTaxComponentInclusive } from '../../../shared/utils/money.js';
import { AppError } from './errors.js';

export function isCampaignActiveNow(campaign: Campaign, now = new Date()): boolean {
  if (!campaign.active) return false;
  const start = new Date(campaign.startsAt);
  const end = new Date(campaign.endsAt);
  if (now < start || now > end) return false;
  if (campaign.redemptionLimit != null && campaign.redemptionCount >= campaign.redemptionLimit) {
    return false;
  }
  return true;
}

function campaignAppliesToProduct(campaign: Campaign, product: Product): boolean {
  if (campaign.scope === 'all') return true;
  if (campaign.scope === 'category') return campaign.targetSlugs.includes(product.categorySlug);
  if (campaign.scope === 'brand') return campaign.targetSlugs.includes(product.brandSlug);
  if (campaign.scope === 'product') {
    return campaign.targetSlugs.includes(product.slug) || campaign.targetSlugs.includes(product.id);
  }
  return false;
}

function calculateSingleCampaignDiscount(campaign: Campaign, basePricePaise: number): number {
  let discount = 0;
  if (campaign.discountType === 'percentage') {
    discount = Math.round((basePricePaise * campaign.discountValue) / 100);
  } else {
    discount = campaign.discountValue;
  }
  if (campaign.maxDiscountPaise != null && discount > campaign.maxDiscountPaise) {
    discount = campaign.maxDiscountPaise;
  }
  return Math.max(0, Math.min(discount, basePricePaise - 100)); // never discount below ₹1
}

export function calculateVariantPrice(
  product: Product,
  variant: ProductVariant,
  campaigns: Campaign[],
  config: BusinessConfig,
  now = new Date()
): PriceCalculationResult {
  const mrpPaise = variant.mrpPaise;
  const baseSellingPricePaise =
    variant.promoPricePaise && variant.promoPricePaise < variant.sellingPricePaise
      ? variant.promoPricePaise
      : variant.sellingPricePaise;

  const eligible = campaigns
    .filter((c) => isCampaignActiveNow(c, now) && campaignAppliesToProduct(c, product))
    .map((c) => ({
      campaign: c,
      discountPaise: calculateSingleCampaignDiscount(c, baseSellingPricePaise),
    }))
    .filter((x) => x.discountPaise > 0);

  let campaignDiscountPaise = 0;
  let appliedCampaignId: string | null = null;
  let appliedCampaignName: string | null = null;

  if (eligible.length > 0) {
    const mode = config.pricingSettings.promotionRuleMode;
    if (mode === 'highest_priority') {
      eligible.sort((a, b) => b.campaign.priority - a.campaign.priority || b.discountPaise - a.discountPaise);
      campaignDiscountPaise = eligible[0].discountPaise;
      appliedCampaignId = eligible[0].campaign.id;
      appliedCampaignName = eligible[0].campaign.name;
    } else if (mode === 'stackable') {
      const stackableItems = eligible.filter((x) => x.campaign.stackable);
      if (stackableItems.length > 0) {
        campaignDiscountPaise = Math.min(
          stackableItems.reduce((sum, x) => sum + x.discountPaise, 0),
          baseSellingPricePaise - 100
        );
        appliedCampaignId = stackableItems[0].campaign.id;
        appliedCampaignName = stackableItems.map((x) => x.campaign.name).join(' + ');
      } else {
        eligible.sort((a, b) => b.discountPaise - a.discountPaise);
        campaignDiscountPaise = eligible[0].discountPaise;
        appliedCampaignId = eligible[0].campaign.id;
        appliedCampaignName = eligible[0].campaign.name;
      }
    } else {
      // highest_discount default
      eligible.sort((a, b) => b.discountPaise - a.discountPaise || b.campaign.priority - a.campaign.priority);
      campaignDiscountPaise = eligible[0].discountPaise;
      appliedCampaignId = eligible[0].campaign.id;
      appliedCampaignName = eligible[0].campaign.name;
    }
  }

  const finalUnitPricePaise = Math.max(100, baseSellingPricePaise - campaignDiscountPaise);
  const totalSavingsPaise = Math.max(0, mrpPaise - finalUnitPricePaise);
  const discountPercentFromMrp = calcDiscountPercent(mrpPaise, finalUnitPricePaise);

  return {
    mrpPaise,
    baseSellingPricePaise,
    campaignDiscountPaise,
    appliedCampaignId,
    appliedCampaignName,
    finalUnitPricePaise,
    totalSavingsPaise,
    discountPercentFromMrp,
  };
}

export interface CartPricingSummary {
  subtotalPaise: number;
  campaignSavingsPaise: number;
  couponCode: string | null;
  couponDiscountPaise: number;
  shippingFeePaise: number;
  taxPaise: number;
  grandTotalPaise: number;
  appliedCouponDescription?: string;
}

export function validateAndApplyCoupon(
  couponCode: string,
  coupons: Coupon[],
  subtotalPaise: number,
  categorySlugsInCart: string[],
  customerId: string | null,
  existingOrders: Order[],
  now = new Date()
): { coupon: Coupon; discountPaise: number } {
  const normalized = couponCode.trim().toUpperCase();
  const coupon = coupons.find((c) => c.code.toUpperCase() === normalized);
  if (!coupon || !coupon.active) {
    throw new AppError(400, 'INVALID_COUPON', `Coupon "${normalized}" is invalid or inactive.`);
  }
  if (now > new Date(coupon.expiresAt)) {
    throw new AppError(400, 'COUPON_EXPIRED', `Coupon "${normalized}" has expired.`);
  }
  if (coupon.totalRedemptionLimit != null && coupon.redemptionCount >= coupon.totalRedemptionLimit) {
    throw new AppError(400, 'COUPON_LIMIT_REACHED', `Coupon "${normalized}" has reached its redemption limit.`);
  }
  if (subtotalPaise < coupon.minOrderPaise) {
    throw new AppError(
      400,
      'COUPON_MIN_ORDER',
      `Minimum order of ₹${(coupon.minOrderPaise / 100).toLocaleString('en-IN')} is required for ${normalized}.`
    );
  }
  if (coupon.categorySlugs.length > 0) {
    const hasMatch = categorySlugsInCart.some((slug) => coupon.categorySlugs.includes(slug));
    if (!hasMatch) {
      throw new AppError(400, 'COUPON_CATEGORY_MISMATCH', `Coupon "${normalized}" is not applicable to items in your cart.`);
    }
  }
  if (customerId) {
    const customerOrders = existingOrders.filter(
      (o) => o.customerId === customerId && o.status !== 'cancelled'
    );
    if (coupon.newCustomerOnly && customerOrders.length > 0) {
      throw new AppError(400, 'COUPON_NEW_CUSTOMER_ONLY', `Coupon "${normalized}" is valid for first-time customers only.`);
    }
    const usedByCustomer = customerOrders.filter(
      (o) => o.couponCode?.toUpperCase() === normalized
    ).length;
    if (usedByCustomer >= coupon.perCustomerLimit) {
      throw new AppError(400, 'COUPON_CUSTOMER_LIMIT', `You have already used coupon "${normalized}" the maximum allowed times.`);
    }
  }

  let discountPaise =
    coupon.discountType === 'percentage'
      ? Math.round((subtotalPaise * coupon.discountValue) / 100)
      : coupon.discountValue;

  if (coupon.maxDiscountPaise != null && discountPaise > coupon.maxDiscountPaise) {
    discountPaise = coupon.maxDiscountPaise;
  }
  discountPaise = Math.max(0, Math.min(discountPaise, subtotalPaise - 100));

  return { coupon, discountPaise };
}

export function calculateCartTotals(
  lineItems: Array<{ lineTotalPaise: number; campaignDiscountPaise: number; gstRatePercent: number; categorySlug: string }>,
  config: BusinessConfig,
  couponCode: string | null | undefined,
  coupons: Coupon[],
  customerId: string | null,
  existingOrders: Order[]
): CartPricingSummary {
  const subtotalPaise = lineItems.reduce((sum, i) => sum + i.lineTotalPaise, 0);
  const campaignSavingsPaise = lineItems.reduce((sum, i) => sum + i.campaignDiscountPaise, 0);

  let appliedCode: string | null = null;
  let couponDiscountPaise = 0;
  let appliedCouponDescription: string | undefined;

  if (couponCode && couponCode.trim()) {
    const res = validateAndApplyCoupon(
      couponCode,
      coupons,
      subtotalPaise,
      lineItems.map((l) => l.categorySlug),
      customerId,
      existingOrders
    );
    appliedCode = res.coupon.code;
    couponDiscountPaise = res.discountPaise;
    appliedCouponDescription = res.coupon.description;
  }

  const netMerchandisePaise = Math.max(0, subtotalPaise - couponDiscountPaise);
  const shippingFeePaise =
    netMerchandisePaise === 0 || netMerchandisePaise >= config.pricingSettings.freeShippingThresholdPaise
      ? 0
      : config.pricingSettings.flatShippingFeePaise;

  // Tax inclusive breakdown using weighted GST rate
  const avgGst =
    lineItems.length > 0
      ? lineItems[0].gstRatePercent
      : config.pricingSettings.defaultGstRatePercent;
  const taxPaise = calcTaxComponentInclusive(netMerchandisePaise, avgGst);
  const grandTotalPaise = netMerchandisePaise + shippingFeePaise;

  return {
    subtotalPaise,
    campaignSavingsPaise,
    couponCode: appliedCode,
    couponDiscountPaise,
    shippingFeePaise,
    taxPaise,
    grandTotalPaise,
    appliedCouponDescription,
  };
}
