import { Router } from 'express';
import { z } from 'zod';
import {
  campaignInputSchema,
  checkoutCreateOrderSchema,
  couponInputSchema,
  enquiryInputSchema,
  razorpayVerifySchema,
  reviewInputSchema,
} from '../../../shared/schemas/index.js';
import type { OrderStatus } from '../../../shared/types/index.js';
import {
  requireAuth,
  requireFeatureEnabled,
  requireRole,
  validateBody,
  type AuthenticatedRequest,
} from '../middleware/auth.middleware.js';
import { storeRepo } from '../repositories/store.repository.js';
import { toPublicUser } from '../services/auth.service.js';
import { configService } from '../services/config.service.js';
import { AppError } from '../services/errors.js';
import { orderService, shippingAdapter } from '../services/order.service.js';
import { generateId } from '../utils/crypto.js';

const router = Router();

// ==================== PRICING, CAMPAIGNS & COUPONS ====================

router.get('/pricing/campaigns', async (_req, res, next) => {
  try {
    const campaigns = await storeRepo.read((s) => s.campaigns);
    res.json({ success: true, data: { campaigns } });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/pricing/campaigns',
  requireRole('super_admin', 'owner', 'admin'),
  validateBody(campaignInputSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const campaign = await storeRepo.mutate((state) => {
        const now = new Date().toISOString();
        const item = {
          id: generateId('cmp'),
          ...req.body,
          redemptionCount: 0,
          createdAt: now,
        };
        state.campaigns.unshift(item);
        return item;
      });
      res.status(201).json({ success: true, data: { campaign } });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/pricing/campaigns/:id/toggle',
  requireRole('super_admin', 'owner', 'admin'),
  async (req, res, next) => {
    try {
      const campaign = await storeRepo.mutate((state) => {
        const item = state.campaigns.find((c) => c.id === String(req.params.id));
        if (!item) throw new AppError(404, 'CAMPAIGN_NOT_FOUND', 'Campaign not found.');
        item.active = !item.active;
        return item;
      });
      res.json({ success: true, data: { campaign } });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/pricing/coupons',
  requireRole('super_admin', 'owner', 'admin', 'order_manager', 'staff'),
  async (_req, res, next) => {
    try {
      const coupons = await storeRepo.read((s) => s.coupons);
      res.json({ success: true, data: { coupons } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/pricing/coupons',
  requireRole('super_admin', 'owner', 'admin'),
  validateBody(couponInputSchema),
  async (req, res, next) => {
    try {
      const coupon = await storeRepo.mutate((state) => {
        if (state.coupons.some((c) => c.code === req.body.code)) {
          throw new AppError(409, 'DUPLICATE_COUPON', `Coupon code "${req.body.code}" already exists.`);
        }
        const item = {
          id: generateId('cpn'),
          ...req.body,
          redemptionCount: 0,
          createdAt: new Date().toISOString(),
        };
        state.coupons.unshift(item);
        return item;
      });
      res.status(201).json({ success: true, data: { coupon } });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/pricing/coupons/:id/toggle',
  requireRole('super_admin', 'owner', 'admin'),
  async (req, res, next) => {
    try {
      const coupon = await storeRepo.mutate((state) => {
        const item = state.coupons.find((c) => c.id === String(req.params.id));
        if (!item) throw new AppError(404, 'COUPON_NOT_FOUND', 'Coupon not found.');
        item.active = !item.active;
        return item;
      });
      res.json({ success: true, data: { coupon } });
    } catch (err) {
      next(err);
    }
  }
);

const cartPreviewSchema = z.object({
  items: z.array(
    z.object({
      productId: z.string().min(1),
      variantId: z.string().min(1),
      quantity: z.number().int().positive().max(20),
    })
  ),
  couponCode: z.string().trim().max(32).optional().nullable(),
});

router.post('/pricing/cart-preview', validateBody(cartPreviewSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const result = await orderService.previewCartPricing({
      items: req.body.items,
      couponCode: req.body.couponCode,
      customerId: req.user?.sub || null,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// ==================== SHIPPING ====================

router.get('/shipping/serviceability/:pincode', (req, res, next) => {
  try {
    const result = shippingAdapter.checkPincodeServiceability(String(req.params.pincode));
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// ==================== ORDERS & RAZORPAY TEST PAYMENTS ====================

router.post(
  '/orders',
  requireAuth,
  validateBody(checkoutCreateOrderSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await orderService.createCheckoutOrder(req.body, {
        id: req.user!.sub,
        name: req.user!.name,
        email: req.user!.email,
      });
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/orders/my', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const orders = await storeRepo.read((s) =>
      s.orders.filter((o) => o.customerId === req.user!.sub)
    );
    res.json({ success: true, data: { orders } });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/orders/:id/cancel',
  requireAuth,
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const orderId = String(req.params.id);
      const existing = await storeRepo.read((s) => s.orders.find((o) => o.id === orderId));
      if (!existing) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      const isStaff = req.user!.role !== 'customer';
      if (!isStaff && existing.customerId !== req.user!.sub) {
        throw new AppError(403, 'FORBIDDEN', 'You can only cancel your own orders.');
      }
      const order = await orderService.updateOrderStatus(
        orderId,
        { status: 'cancelled', note: String(req.body?.reason || 'Cancelled by customer') },
        { id: req.user!.sub, name: req.user!.name, role: req.user!.role }
      );
      res.json({ success: true, data: { order } });
    } catch (err) {
      next(err);
    }
  }
);

const simulatePaySchema = z.object({
  orderId: z.string().min(1),
  razorpayOrderId: z.string().min(1),
  outcome: z.enum(['success', 'failure']),
  paymentSubMethod: z.enum(['upi', 'card', 'netbanking']).default('upi'),
});

router.post(
  '/payments/razorpay/test-authorize',
  requireAuth,
  validateBody(simulatePaySchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await orderService.simulateRazorpayTestAuthorization(req.body, {
        id: req.user!.sub,
        name: req.user!.name,
      });
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/payments/razorpay/verify',
  requireAuth,
  validateBody(razorpayVerifySchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await orderService.verifyRazorpayPayment(req.body, {
        id: req.user!.sub,
        name: req.user!.name,
      });
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/webhooks/razorpay', async (req, res, next) => {
  try {
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
    const signature = req.headers['x-razorpay-signature'] as string | undefined;
    const result = await orderService.handleRazorpayWebhook(rawBody, signature);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// Admin Orders
router.get(
  '/admin/orders',
  requireRole('super_admin', 'owner', 'admin', 'order_manager', 'staff'),
  async (req, res, next) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : 'all';
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const orders = await storeRepo.read((s) =>
        s.orders
          .filter((o) => (status === 'all' ? true : o.status === status))
          .filter((o) =>
            !search
              ? true
              : o.orderNumber.toLowerCase().includes(search) ||
                o.customerName.toLowerCase().includes(search) ||
                o.customerEmail.toLowerCase().includes(search)
          )
      );
      res.json({ success: true, data: { orders } });
    } catch (err) {
      next(err);
    }
  }
);

const orderStatusUpdateSchema = z.object({
  status: z.enum([
    'pending_payment',
    'placed',
    'confirmed',
    'packed',
    'dispatched',
    'delivered',
    'cancelled',
    'return_requested',
    'returned_inspected',
    'refunded',
  ]),
  note: z.string().trim().max(400).optional(),
  restockCondition: z.enum(['sellable', 'damaged']).optional(),
  createShipment: z.boolean().optional(),
});

router.patch(
  '/admin/orders/:id/status',
  requireRole('super_admin', 'owner', 'admin', 'order_manager'),
  validateBody(orderStatusUpdateSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const order = await orderService.updateOrderStatus(
        String(req.params.id),
        req.body as { status: OrderStatus; note?: string; restockCondition?: 'sellable' | 'damaged'; createShipment?: boolean },
        { id: req.user!.sub, name: req.user!.name, role: req.user!.role }
      );
      res.json({ success: true, data: { order } });
    } catch (err) {
      next(err);
    }
  }
);

// ==================== REVIEWS & ENQUIRIES ====================

router.get('/reviews', async (req, res, next) => {
  try {
    const productId = typeof req.query.productId === 'string' ? req.query.productId : undefined;
    const includePending = req.query.includePending === 'true';
    const reviews = await storeRepo.read((s) =>
      s.reviews
        .filter((r) => (productId ? r.productId === productId : true))
        .filter((r) => (includePending ? true : r.approved))
    );
    res.json({ success: true, data: { reviews } });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/reviews',
  requireAuth,
  requireFeatureEnabled('customerReviews'),
  validateBody(reviewInputSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const review = await storeRepo.mutate((state) => {
        const verifiedPurchase = state.orders.some(
          (o) =>
            o.customerId === req.user!.sub &&
            o.status !== 'cancelled' &&
            o.items.some((i) => i.productId === req.body.productId)
        );
        const item = {
          id: generateId('rev'),
          productId: req.body.productId,
          customerId: req.user!.sub,
          customerName: req.user!.name,
          rating: req.body.rating,
          title: req.body.title,
          comment: req.body.comment,
          verifiedPurchase,
          approved: true,
          createdAt: new Date().toISOString(),
        };
        state.reviews.unshift(item);
        return item;
      });
      res.status(201).json({ success: true, data: { review } });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/admin/reviews/:id/toggle',
  requireRole('super_admin', 'owner', 'admin'),
  async (req, res, next) => {
    try {
      const review = await storeRepo.mutate((state) => {
        const r = state.reviews.find((x) => x.id === String(req.params.id));
        if (!r) throw new AppError(404, 'REVIEW_NOT_FOUND', 'Review not found.');
        r.approved = !r.approved;
        return r;
      });
      res.json({ success: true, data: { review } });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/enquiries', validateBody(enquiryInputSchema), async (req, res, next) => {
  try {
    // Enforce feature flags for optional enquiry workflows
    const state = storeRepo.getState();
    const features = state.businessConfig.features;
    if (req.body.type === 'repair_booking') {
      if (!features.platformAllowed.repairBooking || !features.shopEnabled.repairBooking) {
        throw new AppError(403, 'FEATURE_DISABLED', 'Repair Booking module is currently disabled.');
      }
    }
    if (req.body.type === 'bulk_quotation') {
      if (!features.platformAllowed.quotationSystem || !features.shopEnabled.quotationSystem) {
        throw new AppError(403, 'FEATURE_DISABLED', 'Quotation System module is currently disabled.');
      }
    }

    const enquiry = await storeRepo.mutate((s) => {
      const item = {
        id: generateId('enq'),
        ...req.body,
        status: 'new' as const,
        createdAt: new Date().toISOString(),
      };
      s.enquiries.unshift(item);
      return item;
    });
    res.status(201).json({ success: true, data: { enquiry } });
  } catch (err) {
    next(err);
  }
});

router.get(
  '/admin/enquiries',
  requireRole('super_admin', 'owner', 'admin', 'order_manager', 'staff'),
  async (_req, res, next) => {
    try {
      const enquiries = await storeRepo.read((s) => s.enquiries);
      res.json({ success: true, data: { enquiries } });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/admin/enquiries/:id/status',
  requireRole('super_admin', 'owner', 'admin', 'order_manager', 'staff'),
  async (req, res, next) => {
    try {
      const status = String(req.body?.status || 'in_progress') as 'new' | 'in_progress' | 'quoted' | 'resolved';
      const enquiry = await storeRepo.mutate((s) => {
        const item = s.enquiries.find((e) => e.id === String(req.params.id));
        if (!item) throw new AppError(404, 'ENQUIRY_NOT_FOUND', 'Enquiry not found.');
        item.status = status;
        return item;
      });
      res.json({ success: true, data: { enquiry } });
    } catch (err) {
      next(err);
    }
  }
);

// ==================== OPTIONAL FEATURE-FLAGGED MODULE ENDPOINTS ====================

router.get('/modules/pc-builder/components', requireFeatureEnabled('pcBuilder'), async (_req, res, next) => {
  try {
    const components = await storeRepo.read((s) =>
      s.products.filter(
        (p) => p.status === 'published' && (p.categorySlug === 'components' || p.categorySlug === 'monitors')
      )
    );
    res.json({ success: true, data: { components } });
  } catch (err) {
    next(err);
  }
});

// ==================== ADMIN ANALYTICS, CUSTOMERS & AUDIT LOGS ====================

router.get(
  '/admin/dashboard',
  requireRole('super_admin', 'owner', 'admin', 'product_manager', 'inventory_manager', 'order_manager', 'content_manager', 'staff'),
  async (_req, res, next) => {
    try {
      const data = await configService.getDashboardAnalytics();
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/admin/users',
  requireRole('super_admin', 'owner', 'admin'),
  async (_req, res, next) => {
    try {
      const users = await storeRepo.read((s) => s.users.map(toPublicUser));
      res.json({ success: true, data: { users } });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/admin/audit-logs',
  requireRole('super_admin', 'owner', 'admin'),
  async (_req, res, next) => {
    try {
      const logs = await storeRepo.read((s) => s.auditLogs.slice(0, 120));
      res.json({ success: true, data: { logs } });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
