import { z } from 'zod';

const hexColorRegex = /^#([0-9A-Fa-f]{6})$/;

export const themeTokensSchema = z.object({
  primary: z.string().regex(hexColorRegex, 'Must be a valid 6-digit HEX color'),
  secondary: z.string().regex(hexColorRegex, 'Must be a valid 6-digit HEX color'),
  accent: z.string().regex(hexColorRegex, 'Must be a valid 6-digit HEX color'),
  background: z.string().regex(hexColorRegex, 'Must be a valid 6-digit HEX color'),
  surface: z.string().regex(hexColorRegex, 'Must be a valid 6-digit HEX color'),
  text: z.string().regex(hexColorRegex, 'Must be a valid 6-digit HEX color'),
  textMuted: z.string().regex(hexColorRegex, 'Must be a valid 6-digit HEX color'),
  buttonBg: z.string().regex(hexColorRegex, 'Must be a valid 6-digit HEX color'),
  buttonText: z.string().regex(hexColorRegex, 'Must be a valid 6-digit HEX color'),
  border: z.string().regex(hexColorRegex, 'Must be a valid 6-digit HEX color'),
  borderRadius: z.enum(['sharp', 'balanced', 'rounded']),
  fontDisplay: z.string().trim().max(60).optional(),
  fontBody: z.string().trim().max(60).optional(),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/).optional(),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
  phone: z.string().trim().max(20).optional(),
});

export const loginSchema = z
  .object({
    email: z.string().trim().min(2).max(120).optional(),
    identifier: z.string().trim().min(2).max(120).optional(),
    password: z.string().min(1, 'Password is required').max(100),
  })
  .refine((v) => Boolean(v.email || v.identifier), {
    message: 'Email or username is required',
    path: ['email'],
  });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required').max(100),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(100),
});

export const staffRoleEnum = z.enum([
  'super_admin',
  'owner',
  'admin',
  'product_manager',
  'inventory_manager',
  'order_manager',
  'content_manager',
  'staff',
]);

export const createStaffSchema = registerSchema.extend({
  role: staffRoleEnum,
  mustChangePassword: z.boolean().optional().default(true),
});

export const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  role: staffRoleEnum.optional(),
  isActive: z.boolean().optional(),
  phone: z.string().trim().max(20).optional(),
});

export const resetTempPasswordSchema = z.object({
  temporaryPassword: z.string().min(8, 'Temporary password must be at least 8 characters').max(100),
});

export const addressSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().regex(/^[0-9+\-\s]{10,15}$/, 'Enter a valid 10-digit Indian mobile number'),
  line1: z.string().trim().min(4).max(200),
  line2: z.string().trim().max(200).optional(),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^[1-9][0-9]{5}$/, 'Enter a valid 6-digit Indian PIN code'),
  isDefault: z.boolean().optional(),
});

export const productVariantInputSchema = z
  .object({
    id: z.string().optional(),
    sku: z.string().trim().min(3, 'SKU must be at least 3 characters').max(64),
    label: z.string().trim().min(1, 'Variant label is required').max(120),
    attributes: z.record(z.string(), z.string()).default({}),
    mrpPaise: z.number().int().positive('MRP must be greater than zero'),
    sellingPricePaise: z.number().int().positive('Selling price must be greater than zero'),
    promoPricePaise: z.number().int().positive().nullable().optional(),
    barcode: z.string().trim().max(64).optional(),
    imageUrl: z.string().trim().optional(),
    allowBackorder: z.boolean().optional().default(false),
    active: z.boolean().optional().default(true),
    initialStock: z.number().int().min(0).optional(),
    lowStockThreshold: z.number().int().min(0).optional(),
  })
  .refine((v) => v.sellingPricePaise <= v.mrpPaise, {
    message: 'Selling price cannot exceed MRP',
    path: ['sellingPricePaise'],
  });

export const productCreateSchema = z.object({
  sku: z.string().trim().min(3).max(64),
  slug: z.string().trim().min(3).max(120).optional(),
  name: z.string().trim().min(3).max(160),
  shortDescription: z.string().trim().min(5).max(320),
  fullDescription: z.string().trim().min(10).max(4000),
  categorySlug: z.string().trim().min(2),
  brandSlug: z.string().trim().min(2),
  modelNumber: z.string().trim().max(80).optional(),
  tags: z.array(z.string().trim().max(40)).default([]),
  status: z.enum(['draft', 'published', 'unpublished', 'archived', 'discontinued']).default('draft'),
  featured: z.boolean().default(false),
  isDeal: z.boolean().default(false),
  isBestSeller: z.boolean().default(false),
  isRefurbished: z.boolean().default(false),
  refurbishedGrade: z.enum(['A+', 'A', 'B']).optional(),
  warrantySummary: z.string().trim().min(3).max(160),
  gstRatePercent: z.number().min(0).max(28).default(18),
  weightGrams: z.number().int().positive().optional(),
  specifications: z
    .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]))
    .default({}),
  images: z
    .array(
      z.object({
        id: z.string().optional(),
        url: z.string().trim().min(1),
        alt: z.string().trim().min(1),
        caption: z.string().trim().optional(),
        isPrimary: z.boolean().default(false),
        order: z.number().int().min(0).default(0),
      })
    )
    .min(1, 'At least one product image is required'),
  variants: z.array(productVariantInputSchema).min(1, 'At least one variant/SKU is required'),
});

export const stockAdjustSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1),
  delta: z.number().int().refine((n) => n !== 0, 'Adjustment delta cannot be zero'),
  reason: z.enum([
    'opening_stock',
    'purchase_receipt',
    'return_inspected_restock',
    'return_damaged_unsellable',
    'damaged_goods',
    'loss_shrinkage',
    'manual_stock_count',
    'correction',
  ]),
  note: z.string().trim().max(300).optional(),
  lowStockThreshold: z.number().int().min(0).optional(),
});

export const campaignInputSchema = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(400).default(''),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.number().int().positive(),
  maxDiscountPaise: z.number().int().positive().nullable().optional(),
  scope: z.enum(['all', 'category', 'brand', 'product']),
  targetSlugs: z.array(z.string()).default([]),
  priority: z.number().int().min(1).max(100).default(10),
  stackable: z.boolean().default(false),
  active: z.boolean().default(true),
  startsAt: z.string(),
  endsAt: z.string(),
  redemptionLimit: z.number().int().positive().nullable().optional(),
});

export const couponInputSchema = z.object({
  code: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .transform((s) => s.toUpperCase()),
  description: z.string().trim().max(300).default(''),
  discountType: z.enum(['percentage', 'fixed']),
  discountValue: z.number().int().positive(),
  minOrderPaise: z.number().int().min(0).default(0),
  maxDiscountPaise: z.number().int().positive().nullable().optional(),
  categorySlugs: z.array(z.string()).default([]),
  newCustomerOnly: z.boolean().default(false),
  totalRedemptionLimit: z.number().int().positive().nullable().optional(),
  perCustomerLimit: z.number().int().positive().default(1),
  active: z.boolean().default(true),
  expiresAt: z.string(),
});

export const checkoutCreateOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().min(1),
        variantId: z.string().min(1),
        quantity: z.number().int().positive().max(20),
      })
    )
    .min(1, 'Cart cannot be empty'),
  shippingAddress: addressSchema,
  couponCode: z.string().trim().max(32).optional().nullable(),
  paymentMethod: z.enum(['razorpay_test', 'cod']),
});

export const razorpayVerifySchema = z.object({
  orderId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  razorpayPaymentId: z.string().min(1),
  razorpaySignature: z.string().min(1),
  paymentSubMethod: z.enum(['upi', 'card', 'netbanking']).default('upi'),
});

export const reviewInputSchema = z.object({
  productId: z.string().min(1),
  rating: z.number().int().min(1).max(5),
  title: z.string().trim().min(3).max(120),
  comment: z.string().trim().min(10).max(1000),
});

export const enquiryInputSchema = z.object({
  type: z.enum(['product_enquiry', 'bulk_quotation', 'repair_booking', 'general']),
  customerName: z.string().trim().min(2).max(100),
  customerEmail: z.string().trim().email(),
  customerPhone: z.string().trim().min(10).max(20),
  productId: z.string().optional(),
  productName: z.string().optional(),
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(2000),
  preferredDate: z.string().optional(),
});

export const mediaUploadSchema = z.object({
  filename: z.string().trim().min(1).max(180),
  mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml']),
  dataBase64: z.string().min(16).max(8_000_000), // Up to ~5.5MB raw binary
  alt: z.string().trim().max(200).optional(),
  caption: z.string().trim().max(300).optional(),
});

export const configImportSchema = z.object({
  mode: z.enum(['preview', 'merge', 'replace']),
  confirm: z.boolean().optional().default(false),
  config: z.record(z.string(), z.unknown()),
});
