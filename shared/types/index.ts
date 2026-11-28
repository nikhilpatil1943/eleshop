export type UserRole =
  | 'super_admin'
  | 'owner'
  | 'admin'
  | 'product_manager'
  | 'inventory_manager'
  | 'order_manager'
  | 'content_manager'
  | 'staff'
  | 'customer';

export type ProductLifecycleStatus =
  | 'draft'
  | 'published'
  | 'unpublished'
  | 'archived'
  | 'discontinued';

export type StockAvailabilityStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export type StockAdjustmentReason =
  | 'opening_stock'
  | 'purchase_receipt'
  | 'order_reserved'
  | 'order_reservation_released'
  | 'order_dispatched'
  | 'return_inspected_restock'
  | 'return_damaged_unsellable'
  | 'damaged_goods'
  | 'loss_shrinkage'
  | 'manual_stock_count'
  | 'correction';

export type OrderStatus =
  | 'pending_payment'
  | 'placed'
  | 'confirmed'
  | 'packed'
  | 'dispatched'
  | 'delivered'
  | 'cancelled'
  | 'return_requested'
  | 'returned_inspected'
  | 'refunded';

export type PaymentMethod = 'razorpay_test' | 'cod';
export type PaymentStatus = 'pending' | 'authorized' | 'paid' | 'failed' | 'refunded';

export type FeatureKey =
  | 'wishlist'
  | 'customerReviews'
  | 'productComparison'
  | 'pcBuilder'
  | 'repairBooking'
  | 'refurbishedProducts'
  | 'quotationSystem'
  | 'warrantyManagement'
  | 'loyaltyProgram'
  | 'notifyMeWhenAvailable'
  | 'bulkEnquiries'
  | 'advancedAnalytics';

export interface ThemeTokens {
  primary: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  text: string;
  textMuted: string;
  buttonBg: string;
  buttonText: string;
  border: string;
  borderRadius: 'sharp' | 'balanced' | 'rounded';
  fontDisplay?: string;
  fontBody?: string;
}

export interface ThemePreset {
  id: string;
  name: string;
  description: string;
  recommended?: boolean;
  tokens: ThemeTokens;
}

export interface HomepageSectionConfig {
  id: string;
  type:
    | 'announcement'
    | 'hero'
    | 'categories'
    | 'featured_products'
    | 'todays_deals'
    | 'laptops_showcase'
    | 'desktops_showcase'
    | 'components_accessories'
    | 'why_shop_with_us'
    | 'reviews'
    | 'branch_contact';
  label: string;
  title: string;
  subtitle?: string;
  visible: boolean;
  order: number;
}

export interface NavigationItemConfig {
  id: string;
  label: string;
  categorySlug: string;
  visible: boolean;
  order: number;
}
export type NavigationItem = NavigationItemConfig;

export interface HeroSlide {
  id: string;
  kicker: string;
  headline: string;
  description: string;
  ctaLabel: string;
  ctaCategory?: string;
  imageUrl: string;
}

export interface StoreBranchInfo {
  branchId: string;
  branchName: string;
  city: string;
  state: string;
  pincode?: string;
  country: string;
  addressPlaceholder: string;
  phonePlaceholder: string;
  emailPlaceholder: string;
  hoursPlaceholder: string;
  gstPlaceholder: string;
  mapUrl?: string;
  verified: boolean;
}

export interface PricingDisplaySettings {
  showMrp: boolean;
  showStrikethrough: boolean;
  showDiscountPercent: boolean;
  showSavingsAmount: boolean;
  taxInclusiveLabel: string;
  promotionRuleMode: 'highest_discount' | 'highest_priority' | 'stackable';
  defaultGstRatePercent: number;
  freeShippingThresholdPaise: number;
  flatShippingFeePaise: number;
}

export interface InventorySettings {
  branchId: string;
  showExactStockToCustomer: boolean;
  hideOutOfStock?: boolean;
  reservationTtlMinutes: number;
  lowStockLabel: string;
  inStockLabel: string;
  outOfStockLabel: string;
  codReserveOnPlacement: boolean;
}

export interface BusinessConfig {
  configId: string;
  configVersion?: number;
  businessName: string;
  legalName?: string;
  tagline: string;
  description?: string;
  currency: 'INR';
  currencySymbol: '₹';
  locale: 'en-IN';
  logoUrl: string;
  logoDarkUrl: string;
  logoMarkUrl: string;
  faviconUrl: string;
  announcementText: string;
  announcementEnabled: boolean;
  seo?: {
    title?: string;
    description?: string;
    keywords?: string[];
    metaTitle?: string;
    metaDescription?: string;
    ogImageUrl?: string;
  };
  branch: StoreBranchInfo;
  socialLinks: {
    instagram: string;
    facebook: string;
    youtube: string;
    whatsapp: string;
    website?: string;
  };
  navigation?: NavigationItemConfig[];
  theme: {
    activePresetId: string;
    published: ThemeTokens;
    draft: ThemeTokens | null;
    presets: ThemePreset[];
    updatedAt: string;
    updatedBy?: string;
  };
  homepageSections: HomepageSectionConfig[];
  heroSlides: HeroSlide[];
  pricingSettings: PricingDisplaySettings;
  inventorySettings: InventorySettings;
  features: {
    platformAllowed: Record<FeatureKey, boolean>;
    shopEnabled: Record<FeatureKey, boolean>;
  };
  integrations: {
    paymentMode: 'razorpay_test_simulator' | 'razorpay_live';
    razorpayEnabled?: boolean;
    codEnabled: boolean;
    shippingMode: 'manual_fulfilment' | 'mock_adapter' | 'shiprocket_live';
    shiprocketEnabled?: boolean;
    mediaMode: 'local_assets' | 'cloudinary';
    googleSignInEnabled: boolean;
  };
  policies: {
    returnPolicy: string;
    warrantyPolicy: string;
    shippingPolicy: string;
  };
  updatedAt: string;
  updatedBy?: string;
}

export interface ConfigBackupRecord {
  id: string;
  configVersion: number;
  version?: number;
  reason: string;
  createdAt: string;
  createdBy: string;
  snapshot: BusinessConfig;
}

export interface IntegrationStatusItem {
  key: 'mongodb' | 'razorpay' | 'shiprocket' | 'cloudinary' | 'google_auth';
  name: string;
  required: boolean;
  enabledInConfig: boolean;
  credentialsConfigured: boolean;
  mockActive: boolean;
  status: 'connected' | 'mock_mode' | 'not_configured' | 'disabled';
  missingEnvVars: string[];
  guidance: string;
}

export interface MediaAssetRecord {
  id: string;
  provider: 'local' | 'cloudinary';
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  url: string;
  alt: string;
  caption?: string;
  uploadedBy: string;
  createdAt: string;
}

export interface FormFieldDefinition {
  key: string;
  label: string;
  section: string;
  type: 'text' | 'number' | 'select' | 'multiselect' | 'boolean' | 'date';
  required: boolean;
  placeholder?: string;
  description?: string;
  unit?: string;
  options?: string[];
  order: number;
}

export interface FormTemplate {
  id: string;
  categorySlug: string;
  name: string;
  schemaVersion: number;
  isDefault: boolean;
  fields: FormFieldDefinition[];
  updatedAt: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  imageUrl: string;
  parentSlug?: string;
  active: boolean;
  order: number;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  description?: string;
  active: boolean;
}

export interface ProductImage {
  id: string;
  url: string;
  alt: string;
  caption?: string;
  isPrimary: boolean;
  order: number;
}

export interface ProductVariant {
  id: string;
  sku: string;
  label: string;
  attributes: Record<string, string>;
  mrpPaise: number;
  sellingPricePaise: number;
  promoPricePaise?: number | null;
  barcode?: string;
  imageUrl?: string;
  allowBackorder?: boolean;
  active: boolean;
}

export interface Product {
  id: string;
  sku: string;
  slug: string;
  name: string;
  shortDescription: string;
  fullDescription: string;
  categorySlug: string;
  brandSlug: string;
  modelNumber?: string;
  tags: string[];
  status: ProductLifecycleStatus;
  featured: boolean;
  isDeal: boolean;
  isBestSeller: boolean;
  isRefurbished?: boolean;
  refurbishedGrade?: 'A+' | 'A' | 'B';
  warrantySummary: string;
  gstRatePercent: number;
  weightGrams?: number;
  specTemplateVersion: number;
  specifications: Record<string, string | number | boolean | string[]>;
  images: ProductImage[];
  variants: ProductVariant[];
  createdAt: string;
  updatedAt: string;
  archivedAt?: string | null;
}

export interface InventoryBalance {
  id: string;
  productId: string;
  variantId: string;
  sku: string;
  branchId: string;
  onHand: number;
  reserved: number;
  damaged: number;
  lowStockThreshold: number;
  updatedAt: string;
}

export interface InventoryReservation {
  id: string;
  orderId: string;
  productId: string;
  variantId: string;
  sku: string;
  branchId: string;
  quantity: number;
  status: 'active' | 'consumed' | 'released' | 'expired';
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryTransaction {
  id: string;
  productId: string;
  variantId: string;
  sku: string;
  branchId: string;
  delta: number;
  previousOnHand: number;
  newOnHand: number;
  previousReserved: number;
  newReserved: number;
  reason: StockAdjustmentReason;
  note?: string;
  referenceId?: string;
  actorId: string;
  actorName: string;
  createdAt: string;
}

export interface VariantWithStock extends ProductVariant {
  onHand: number;
  reserved: number;
  available: number;
  lowStockThreshold: number;
  stockStatus: StockAvailabilityStatus;
  effectivePrice: PriceCalculationResult;
}

export interface ProductWithDetails extends Omit<Product, 'variants'> {
  categoryName?: string;
  brandName?: string;
  variants: VariantWithStock[];
  lowestEffectivePricePaise: number;
  highestMrpPaise: number;
  overallStockStatus: StockAvailabilityStatus;
  totalAvailable: number;
  averageRating: number;
  reviewCount: number;
}

export interface Campaign {
  id: string;
  name: string;
  description: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  maxDiscountPaise?: number | null;
  scope: 'all' | 'category' | 'brand' | 'product';
  targetSlugs: string[];
  priority: number;
  stackable: boolean;
  active: boolean;
  startsAt: string;
  endsAt: string;
  redemptionCount: number;
  redemptionLimit?: number | null;
  createdAt: string;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  minOrderPaise: number;
  maxDiscountPaise?: number | null;
  categorySlugs: string[];
  newCustomerOnly: boolean;
  totalRedemptionLimit?: number | null;
  perCustomerLimit: number;
  redemptionCount: number;
  active: boolean;
  expiresAt: string;
  createdAt: string;
}

export interface PriceCalculationResult {
  mrpPaise: number;
  baseSellingPricePaise: number;
  campaignDiscountPaise: number;
  appliedCampaignId?: string | null;
  appliedCampaignName?: string | null;
  finalUnitPricePaise: number;
  totalSavingsPaise: number;
  discountPercentFromMrp: number;
}

export interface Address {
  id: string;
  fullName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault?: boolean;
}

export interface UserPublic {
  id: string;
  username?: string;
  email: string;
  name: string;
  phone?: string;
  role: UserRole;
  isActive?: boolean;
  mustChangePassword?: boolean;
  addresses: Address[];
  wishlistProductIds: string[];
  createdAt: string;
  updatedAt?: string;
}

export interface OrderItemSnapshot {
  productId: string;
  variantId: string;
  sku: string;
  productName: string;
  variantLabel: string;
  imageUrl: string;
  quantity: number;
  mrpPaise: number;
  unitPricePaise: number;
  campaignDiscountPaise: number;
  appliedCampaignName?: string | null;
  gstRatePercent: number;
  lineTotalPaise: number;
}

export interface ShipmentRecord {
  id: string;
  orderId: string;
  provider: 'manual' | 'mock_adapter' | 'shiprocket';
  isSimulated: boolean;
  awbCode: string;
  courierName: string;
  status: 'label_created' | 'pickup_scheduled' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'cancelled';
  estimatedDeliveryDate: string;
  trackingEvents: Array<{
    timestamp: string;
    status: string;
    location: string;
    note: string;
  }>;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  method: PaymentMethod;
  provider: 'razorpay_test' | 'razorpay_live' | 'cod';
  isTestMode: boolean;
  amountPaise: number;
  currency: 'INR';
  status: PaymentStatus;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignatureVerified?: boolean;
  paymentSubMethod?: string;
  failureReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  branchId: string;
  items: OrderItemSnapshot[];
  shippingAddress: Address;
  subtotalPaise: number;
  campaignSavingsPaise: number;
  couponCode?: string | null;
  couponDiscountPaise: number;
  shippingFeePaise: number;
  taxPaise: number;
  grandTotalPaise: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentId?: string;
  shipment?: ShipmentRecord | null;
  stockDeducted: boolean;
  internalNotes: Array<{
    id: string;
    note: string;
    authorName: string;
    createdAt: string;
  }>;
  statusHistory: Array<{
    status: OrderStatus;
    note: string;
    actorName: string;
    timestamp: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface Review {
  id: string;
  productId: string;
  customerId: string;
  customerName: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
  approved: boolean;
  createdAt: string;
}

export interface Enquiry {
  id: string;
  type: 'product_enquiry' | 'bulk_quotation' | 'repair_booking' | 'general';
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  productId?: string;
  productName?: string;
  subject: string;
  message: string;
  status: 'new' | 'in_progress' | 'quoted' | 'resolved';
  preferredDate?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  details: Record<string, unknown>;
  createdAt: string;
}
