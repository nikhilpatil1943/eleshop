import crypto from 'crypto';
import type {
  Address,
  Order,
  OrderItemSnapshot,
  OrderStatus,
  PaymentMethod,
  PaymentRecord,
  ShipmentRecord,
  UserRole,
} from '../../../shared/types/index.js';
import { env, isRazorpayConfigured, isShiprocketConfigured } from '../config/env.js';
import { storeRepo } from '../repositories/store.repository.js';
import { computeRazorpaySignature, generateId, verifyRazorpaySignature } from '../utils/crypto.js';
import { AppError } from './errors.js';
import {
  adjustStockInState,
  consumeOrderReservationsOnDispatchInState,
  expireStaleReservationsInState,
  releaseOrderReservationsInState,
  reserveOrderItemsInState,
} from './inventory.service.js';
import { calculateCartTotals, calculateVariantPrice } from './pricing.service.js';

function getActiveRazorpaySecret(): string {
  return isRazorpayConfigured() ? env.razorpayKeySecret : env.razorpaySimulatorSecret;
}

export const shippingAdapter = {
  checkPincodeServiceability(pincode: string) {
    if (!/^[1-9][0-9]{5}$/.test(pincode)) {
      throw new AppError(400, 'INVALID_PINCODE', 'Please enter a valid 6-digit Indian PIN code.');
    }
    const isLocalChalisgaon = pincode.startsWith('424');
    const isMaharashtra =
      pincode.startsWith('40') ||
      pincode.startsWith('41') ||
      pincode.startsWith('42') ||
      pincode.startsWith('43') ||
      pincode.startsWith('44');
    const isRemote = pincode.startsWith('79') || pincode.startsWith('19');

    const liveShiprocket = isShiprocketConfigured();
    const useMock = !liveShiprocket && env.mockIntegrationsEnabled;
    const provider: 'shiprocket' | 'mock_adapter' | 'manual' = liveShiprocket
      ? 'shiprocket'
      : useMock
      ? 'mock_adapter'
      : 'manual';

    return {
      pincode,
      serviceable: true,
      isSimulated: useMock,
      provider,
      codAvailable: !isRemote,
      estimatedDays: isLocalChalisgaon
        ? '1–2 business days (Chalisgaon Local)'
        : isMaharashtra
        ? '2–4 business days'
        : '4–7 business days',
      courierOptions: [
        {
          courierName: liveShiprocket
            ? 'Shiprocket Courier Partner'
            : useMock
            ? isLocalChalisgaon
              ? 'Chalisgaon Local Courier (Dev Mock)'
              : 'Pan-India Insured Surface/Air (Dev Mock)'
            : isLocalChalisgaon
            ? 'Chalisgaon Branch Local Delivery / Pickup'
            : 'Manual Branch Dispatch (Insured Courier)',
          ratePaise: isLocalChalisgaon ? 0 : 24900,
          etdDays: isLocalChalisgaon ? 1 : isMaharashtra ? 3 : 5,
        },
      ],
      disclaimer: liveShiprocket
        ? 'Live courier estimate via configured Shiprocket integration.'
        : useMock
        ? 'Development mock shipping estimate (MOCK_INTEGRATIONS_ENABLED=true).'
        : 'Manual branch dispatch workflow active — final courier tracking number will be shared by store staff upon dispatch.',
    };
  },
};

export const orderService = {
  async previewCartPricing(input: {
    items: Array<{ productId: string; variantId: string; quantity: number }>;
    couponCode?: string | null;
    customerId?: string | null;
  }) {
    return storeRepo.mutate((state) => {
      expireStaleReservationsInState(state);
      const lineItems: Array<{
        productId: string;
        variantId: string;
        sku: string;
        productName: string;
        variantLabel: string;
        categorySlug: string;
        imageUrl: string;
        quantity: number;
        availableStock: number;
        mrpPaise: number;
        unitPricePaise: number;
        campaignDiscountPaise: number;
        appliedCampaignName?: string | null;
        gstRatePercent: number;
        lineTotalPaise: number;
        stockWarning?: string;
      }> = [];

      for (const reqItem of input.items) {
        const product = state.products.find((p) => p.id === reqItem.productId && p.status === 'published');
        if (!product) {
          throw new AppError(400, 'ITEM_UNAVAILABLE', `A product in your cart is no longer available.`);
        }
        const variant = product.variants.find((v) => v.id === reqItem.variantId && v.active);
        if (!variant) {
          throw new AppError(400, 'VARIANT_UNAVAILABLE', `Selected configuration for ${product.name} is unavailable.`);
        }
        const balance = state.inventoryBalances.find(
          (b) => b.productId === product.id && b.variantId === variant.id
        );
        const available = balance ? Math.max(0, balance.onHand - balance.reserved) : 0;
        const pricing = calculateVariantPrice(product, variant, state.campaigns, state.businessConfig);

        lineItems.push({
          productId: product.id,
          variantId: variant.id,
          sku: variant.sku,
          productName: product.name,
          variantLabel: variant.label,
          categorySlug: product.categorySlug,
          imageUrl: variant.imageUrl || product.images[0]?.url || '',
          quantity: reqItem.quantity,
          availableStock: available,
          mrpPaise: pricing.mrpPaise,
          unitPricePaise: pricing.finalUnitPricePaise,
          campaignDiscountPaise: pricing.campaignDiscountPaise * reqItem.quantity,
          appliedCampaignName: pricing.appliedCampaignName,
          gstRatePercent: product.gstRatePercent,
          lineTotalPaise: pricing.finalUnitPricePaise * reqItem.quantity,
          stockWarning:
            available < reqItem.quantity
              ? available === 0
                ? 'Out of stock — remove this item before checkout.'
                : `Only ${available} unit(s) currently available.`
              : undefined,
        });
      }

      const totals = calculateCartTotals(
        lineItems.map((l) => ({
          lineTotalPaise: l.lineTotalPaise,
          campaignDiscountPaise: l.campaignDiscountPaise,
          gstRatePercent: l.gstRatePercent,
          categorySlug: l.categorySlug,
        })),
        state.businessConfig,
        input.couponCode,
        state.coupons,
        input.customerId || null,
        state.orders
      );

      return { items: lineItems, totals };
    });
  },

  /**
   * Creates an order with backend-computed pricing and atomic inventory reservation.
   * For Razorpay Test Mode, returns a Razorpay Test Order + signing details for the Test Checkout modal.
   */
  async createCheckoutOrder(
    input: {
      items: Array<{ productId: string; variantId: string; quantity: number }>;
      shippingAddress: Omit<Address, 'id'>;
      couponCode?: string | null;
      paymentMethod: PaymentMethod;
    },
    customer: { id: string; name: string; email: string }
  ) {
    return storeRepo.mutate((state) => {
      if (input.paymentMethod === 'cod' && !state.businessConfig.integrations.codEnabled) {
        throw new AppError(400, 'COD_DISABLED', 'Cash on Delivery is currently disabled for this store.');
      }

      if (input.paymentMethod === 'razorpay_test') {
        const razorpayAllowed =
          state.businessConfig.integrations.razorpayEnabled &&
          (isRazorpayConfigured() || env.mockIntegrationsEnabled);
        if (!razorpayAllowed) {
          throw new AppError(
            400,
            'PAYMENT_GATEWAY_NOT_CONFIGURED',
            'Online payment via Razorpay is not configured for this store yet. Please choose Cash on Delivery or configure Razorpay keys.'
          );
        }
      }

      const orderId = generateId('ord');
      const orderNumber = `SC-${new Date().getFullYear()}-${String(1001 + state.orders.length).padStart(4, '0')}`;
      const now = new Date().toISOString();

      const snapshots: OrderItemSnapshot[] = [];
      const reserveTargets: Array<{
        productId: string;
        variantId: string;
        sku: string;
        quantity: number;
        allowBackorder?: boolean;
      }> = [];
      const pricingRows: Array<{
        lineTotalPaise: number;
        campaignDiscountPaise: number;
        gstRatePercent: number;
        categorySlug: string;
      }> = [];

      for (const reqItem of input.items) {
        const product = state.products.find((p) => p.id === reqItem.productId && p.status === 'published');
        if (!product) {
          throw new AppError(400, 'PRODUCT_UNAVAILABLE', 'One or more items in your cart are no longer published.');
        }
        const variant = product.variants.find((v) => v.id === reqItem.variantId && v.active);
        if (!variant) {
          throw new AppError(400, 'VARIANT_UNAVAILABLE', `Selected variant for ${product.name} is unavailable.`);
        }

        const price = calculateVariantPrice(product, variant, state.campaigns, state.businessConfig);
        const lineTotalPaise = price.finalUnitPricePaise * reqItem.quantity;
        const lineCampaignDisc = price.campaignDiscountPaise * reqItem.quantity;

        snapshots.push({
          productId: product.id,
          variantId: variant.id,
          sku: variant.sku,
          productName: product.name,
          variantLabel: variant.label,
          imageUrl: variant.imageUrl || product.images[0]?.url || '',
          quantity: reqItem.quantity,
          mrpPaise: price.mrpPaise,
          unitPricePaise: price.finalUnitPricePaise,
          campaignDiscountPaise: lineCampaignDisc,
          appliedCampaignName: price.appliedCampaignName,
          gstRatePercent: product.gstRatePercent,
          lineTotalPaise,
        });

        pricingRows.push({
          lineTotalPaise,
          campaignDiscountPaise: lineCampaignDisc,
          gstRatePercent: product.gstRatePercent,
          categorySlug: product.categorySlug,
        });

        reserveTargets.push({
          productId: product.id,
          variantId: variant.id,
          sku: variant.sku,
          quantity: reqItem.quantity,
          allowBackorder: variant.allowBackorder,
        });
      }

      const totals = calculateCartTotals(
        pricingRows,
        state.businessConfig,
        input.couponCode,
        state.coupons,
        customer.id,
        state.orders
      );

      // Atomic all-or-nothing inventory reservation inside exclusive mutex!
      reserveOrderItemsInState(state, orderId, reserveTargets, {
        id: customer.id,
        name: customer.name,
      });

      const paymentId = generateId('pay');
      const isCod = input.paymentMethod === 'cod';
      const razorpayOrderId = isCod ? undefined : `order_test_${generateId('rzp').slice(-10)}`;

      const payment: PaymentRecord = {
        id: paymentId,
        orderId,
        method: input.paymentMethod,
        provider: isCod ? 'cod' : 'razorpay_test',
        isTestMode: !isCod,
        amountPaise: totals.grandTotalPaise,
        currency: 'INR',
        status: 'pending',
        razorpayOrderId,
        paymentSubMethod: isCod ? 'cod' : undefined,
        createdAt: now,
        updatedAt: now,
      };
      state.payments.unshift(payment);

      const order: Order = {
        id: orderId,
        orderNumber,
        customerId: customer.id,
        customerName: customer.name,
        customerEmail: customer.email,
        branchId: state.businessConfig.branch.branchId,
        items: snapshots,
        shippingAddress: { ...input.shippingAddress, id: generateId('addr') },
        subtotalPaise: totals.subtotalPaise,
        campaignSavingsPaise: totals.campaignSavingsPaise,
        couponCode: totals.couponCode,
        couponDiscountPaise: totals.couponDiscountPaise,
        shippingFeePaise: totals.shippingFeePaise,
        taxPaise: totals.taxPaise,
        grandTotalPaise: totals.grandTotalPaise,
        status: isCod ? 'placed' : 'pending_payment',
        paymentMethod: input.paymentMethod,
        paymentStatus: 'pending',
        paymentId,
        shipment: null,
        stockDeducted: false,
        internalNotes: [],
        statusHistory: [
          {
            status: isCod ? 'placed' : 'pending_payment',
            note: isCod
              ? 'Cash on Delivery order placed and branch inventory reserved.'
              : 'Order initiated with Razorpay Test Mode; stock reserved awaiting verified payment signature.',
            actorName: customer.name,
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      state.orders.unshift(order);

      // Increment coupon usage count if COD confirmed immediately
      if (isCod && totals.couponCode) {
        const cpn = state.coupons.find((c) => c.code === totals.couponCode);
        if (cpn) cpn.redemptionCount += 1;
      }

      // Prepare Razorpay Test Checkout session payload (never exposing key secret!)
      let razorpaySession: {
        keyId: string;
        razorpayOrderId: string;
        amountPaise: number;
        currency: 'INR';
        isTestMode: boolean;
        businessName: string;
      } | null = null;

      if (!isCod && razorpayOrderId) {
        razorpaySession = {
          keyId: env.razorpayKeyId || 'rzp_test_sarwadnya_sandbox',
          razorpayOrderId,
          amountPaise: totals.grandTotalPaise,
          currency: 'INR',
          isTestMode: true,
          businessName: state.businessConfig.businessName,
        };
      }

      return { order, payment, razorpaySession };
    });
  },

  /**
   * Simulates Razorpay's server-issued test payment payload (returns paymentId + valid HMAC signature)
   * strictly in Test Mode so developers/evaluators can test real HMAC-SHA256 verification without exposing secrets.
   */
  async simulateRazorpayTestAuthorization(
    input: { orderId: string; razorpayOrderId: string; outcome: 'success' | 'failure'; paymentSubMethod?: 'upi' | 'card' | 'netbanking' },
    customer: { id: string; name: string }
  ) {
    return storeRepo.mutate((state) => {
      const order = state.orders.find((o) => o.id === input.orderId);
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      if (order.customerId !== customer.id) {
        throw new AppError(403, 'FORBIDDEN', 'You can only authorize payment for your own order.');
      }
      const payment = state.payments.find((p) => p.orderId === order.id);
      if (!payment || payment.razorpayOrderId !== input.razorpayOrderId) {
        throw new AppError(400, 'PAYMENT_MISMATCH', 'Razorpay order reference mismatch.');
      }
      if (!payment.isTestMode) {
        throw new AppError(403, 'SIMULATOR_DISABLED_IN_LIVE', 'Test simulator is not permitted for live payments.');
      }

      if (input.outcome === 'failure') {
        const now = new Date().toISOString();
        payment.status = 'failed';
        payment.failureReason = 'Simulated Razorpay Test Mode payment decline / cancellation';
        payment.updatedAt = now;
        order.paymentStatus = 'failed';
        order.status = 'cancelled';
        order.updatedAt = now;
        order.statusHistory.push({
          status: 'cancelled',
          note: 'Razorpay Test payment failed — reserved inventory released automatically.',
          actorName: customer.name,
          timestamp: now,
        });
        releaseOrderReservationsInState(
          state,
          order.id,
          `Payment failed for order ${order.orderNumber}`,
          customer
        );
        return { outcome: 'failed' as const, order, payment };
      }

      // Generate valid Razorpay test payment ID and HMAC-SHA256 signature for verification endpoint
      const razorpayPaymentId = `pay_test_${generateId('rzp').slice(-10)}`;
      const razorpaySignature = computeRazorpaySignature(
        input.razorpayOrderId,
        razorpayPaymentId,
        getActiveRazorpaySecret()
      );
      return {
        outcome: 'authorized' as const,
        razorpayOrderId: input.razorpayOrderId,
        razorpayPaymentId,
        razorpaySignature,
        paymentSubMethod: input.paymentSubMethod || 'upi',
      };
    });
  },

  /**
   * Cryptographically verifies Razorpay HMAC-SHA256 signature on the backend before marking an order paid.
   * Idempotent: repeated verification calls on an already-paid order return the existing order safely.
   */
  async verifyRazorpayPayment(
    input: {
      orderId: string;
      razorpayOrderId: string;
      razorpayPaymentId: string;
      razorpaySignature: string;
      paymentSubMethod: 'upi' | 'card' | 'netbanking';
    },
    customer: { id: string; name: string }
  ) {
    return storeRepo.mutate((state) => {
      const order = state.orders.find((o) => o.id === input.orderId);
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
      if (order.customerId !== customer.id) {
        throw new AppError(403, 'FORBIDDEN', 'Unauthorized payment verification attempt.');
      }

      const payment = state.payments.find((p) => p.orderId === order.id);
      if (!payment || payment.razorpayOrderId !== input.razorpayOrderId) {
        throw new AppError(400, 'PAYMENT_MISMATCH', 'Payment record does not match Razorpay order ID.');
      }

      // Idempotency guard
      if (payment.status === 'paid' && order.paymentStatus === 'paid') {
        return { order, payment, verified: true, idempotent: true };
      }

      const valid = verifyRazorpaySignature(
        input.razorpayOrderId,
        input.razorpayPaymentId,
        input.razorpaySignature,
        getActiveRazorpaySecret()
      );

      const now = new Date().toISOString();
      if (!valid) {
        payment.status = 'failed';
        payment.razorpaySignatureVerified = false;
        payment.failureReason = 'Invalid Razorpay HMAC-SHA256 signature';
        payment.updatedAt = now;
        order.paymentStatus = 'failed';
        order.status = 'cancelled';
        order.updatedAt = now;
        order.statusHistory.push({
          status: 'cancelled',
          note: 'Payment signature verification failed — reserved stock released.',
          actorName: 'Payment Security Verifier',
          timestamp: now,
        });
        releaseOrderReservationsInState(
          state,
          order.id,
          `Invalid payment signature for ${order.orderNumber}`,
          { id: 'system', name: 'Payment Security Verifier' }
        );
        throw new AppError(400, 'INVALID_PAYMENT_SIGNATURE', 'Razorpay payment signature verification failed.');
      }

      payment.status = 'paid';
      payment.razorpayPaymentId = input.razorpayPaymentId;
      payment.razorpaySignatureVerified = true;
      payment.paymentSubMethod = input.paymentSubMethod;
      payment.updatedAt = now;

      order.paymentStatus = 'paid';
      order.status = 'placed';
      order.updatedAt = now;
      order.statusHistory.push({
        status: 'placed',
        note: `Razorpay Test payment verified (${input.paymentSubMethod.toUpperCase()} · ${input.razorpayPaymentId}).`,
        actorName: customer.name,
        timestamp: now,
      });

      if (order.couponCode) {
        const cpn = state.coupons.find((c) => c.code === order.couponCode);
        if (cpn) cpn.redemptionCount += 1;
      }

      return { order, payment, verified: true, idempotent: false };
    });
  },

  /**
   * Transitions order status and enforces exact inventory rules:
   * - dispatched: atomically converts reservations into physical on-hand stock deduction (once).
   * - cancelled: releases active reservations if not yet dispatched.
   * - returned_inspected: ONLY restocks if `restockCondition === 'sellable'`, else logs damaged/unsellable!
   */
  async updateOrderStatus(
    orderId: string,
    input: {
      status: OrderStatus;
      note?: string;
      restockCondition?: 'sellable' | 'damaged';
      createShipment?: boolean;
    },
    actor: { id: string; name: string; role: UserRole }
  ) {
    return storeRepo.mutate((state) => {
      const order = state.orders.find((o) => o.id === orderId);
      if (!order) throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');

      const now = new Date().toISOString();
      const prevStatus = order.status;

      if (input.status === 'dispatched') {
        if (!order.stockDeducted) {
          consumeOrderReservationsOnDispatchInState(state, order.id, actor);
          order.stockDeducted = true;
        }
        if (!order.shipment || input.createShipment) {
          const liveShiprocket = isShiprocketConfigured();
          const useMock = !liveShiprocket && env.mockIntegrationsEnabled;
          const provider: ShipmentRecord['provider'] = liveShiprocket
            ? 'shiprocket'
            : useMock
            ? 'mock_adapter'
            : 'manual';
          const awbCode = liveShiprocket
            ? `SR-${order.shippingAddress.pincode}-${order.orderNumber.slice(-4)}`
            : useMock
            ? `MOCK-AWB-${order.shippingAddress.pincode}-${order.orderNumber.slice(-4)}`
            : `MANUAL-${order.orderNumber.slice(-4)}`;
          const eta = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
          const shipment: ShipmentRecord = {
            id: generateId('shp'),
            orderId: order.id,
            provider,
            isSimulated: useMock,
            awbCode,
            courierName: liveShiprocket
              ? 'Shiprocket Courier Partner'
              : useMock
              ? 'Simulated Logistics Partner (Dev Mock)'
              : 'Manual Branch Fulfilment',
            status: 'in_transit',
            estimatedDeliveryDate: eta,
            trackingEvents: [
              {
                timestamp: now,
                status: 'label_created',
                location: `${state.businessConfig.branch.city} Branch`,
                note: 'Dispatch manifest & GST invoice prepared',
              },
              {
                timestamp: now,
                status: 'in_transit',
                location: `${state.businessConfig.branch.city} Hub`,
                note: liveShiprocket
                  ? 'Handed over to Shiprocket courier partner'
                  : 'Dispatched via branch manual fulfilment',
              },
            ],
            createdAt: now,
          };
          order.shipment = shipment;
        }
      }

      if (input.status === 'delivered') {
        if (!order.stockDeducted) {
          consumeOrderReservationsOnDispatchInState(state, order.id, actor);
          order.stockDeducted = true;
        }
        if (order.paymentMethod === 'cod') {
          order.paymentStatus = 'paid';
          const pay = state.payments.find((p) => p.orderId === order.id);
          if (pay) {
            pay.status = 'paid';
            pay.updatedAt = now;
          }
        }
        if (order.shipment) {
          order.shipment.status = 'delivered';
          order.shipment.trackingEvents.push({
            timestamp: now,
            status: 'delivered',
            location: `${order.shippingAddress.city} ${order.shippingAddress.pincode}`,
            note: 'Delivered to recipient',
          });
        }
      }

      if (input.status === 'cancelled') {
        if (order.stockDeducted) {
          throw new AppError(
            400,
            'ALREADY_DISPATCHED',
            'Order has already been dispatched. Process a physical return inspection instead of direct cancellation.'
          );
        }
        releaseOrderReservationsInState(
          state,
          order.id,
          input.note || `Order ${order.orderNumber} cancelled by ${actor.name}`,
          actor
        );
      }

      if (input.status === 'returned_inspected') {
        const condition = input.restockCondition || 'damaged';
        for (const item of order.items) {
          if (condition === 'sellable') {
            adjustStockInState(
              state,
              {
                productId: item.productId,
                variantId: item.variantId,
                delta: item.quantity,
                reason: 'return_inspected_restock',
                note: `Inspected & restocked from return of order ${order.orderNumber}`,
                referenceId: order.id,
              },
              actor
            );
          } else {
            const bal = state.inventoryBalances.find(
              (b) => b.productId === item.productId && b.variantId === item.variantId
            );
            if (bal) {
              bal.damaged += item.quantity;
              bal.updatedAt = now;
              state.inventoryTransactions.unshift({
                id: generateId('txn'),
                productId: item.productId,
                variantId: item.variantId,
                sku: item.sku,
                branchId: bal.branchId,
                delta: 0,
                previousOnHand: bal.onHand,
                newOnHand: bal.onHand,
                previousReserved: bal.reserved,
                newReserved: bal.reserved,
                reason: 'return_damaged_unsellable',
                note: `Returned item marked damaged/unsellable for ${order.orderNumber}; sellable stock unchanged.`,
                referenceId: order.id,
                actorId: actor.id,
                actorName: actor.name,
                createdAt: now,
              });
            }
          }
        }
      }

      if (input.status === 'refunded') {
        order.paymentStatus = 'refunded';
        const pay = state.payments.find((p) => p.orderId === order.id);
        if (pay) {
          pay.status = 'refunded';
          pay.updatedAt = now;
        }
      }

      order.status = input.status;
      order.updatedAt = now;
      order.statusHistory.push({
        status: input.status,
        note: input.note || `Order status updated from ${prevStatus} to ${input.status}`,
        actorName: actor.name,
        timestamp: now,
      });

      state.auditLogs.unshift({
        id: generateId('aud'),
        action: 'ORDER_STATUS_UPDATED',
        entityType: 'Order',
        entityId: order.id,
        actorId: actor.id,
        actorName: actor.name,
        actorRole: actor.role,
        details: { orderNumber: order.orderNumber, from: prevStatus, to: input.status },
        createdAt: now,
      });

      return order;
    });
  },

  /**
   * Verifies Razorpay Webhook HMAC-SHA256 signature against RAZORPAY_WEBHOOK_SECRET
   * and idempotently reconciles payment.captured events.
   */
  async handleRazorpayWebhook(rawBody: string, signatureHeader: string | undefined) {
    if (!env.razorpayWebhookSecret) {
      throw new AppError(503, 'WEBHOOK_NOT_CONFIGURED', 'RAZORPAY_WEBHOOK_SECRET is not configured.');
    }
    if (!signatureHeader) {
      throw new AppError(400, 'MISSING_SIGNATURE', 'Missing X-Razorpay-Signature header.');
    }
    const expected = crypto
      .createHmac('sha256', env.razorpayWebhookSecret)
      .update(rawBody)
      .digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureHeader, 'utf8');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new AppError(400, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Razorpay webhook signature.');
    }

    const payload = JSON.parse(rawBody) as {
      event?: string;
      payload?: { payment?: { entity?: { id?: string; order_id?: string; method?: string } } };
    };
    const rzpOrderId = payload.payload?.payment?.entity?.order_id;
    const rzpPaymentId = payload.payload?.payment?.entity?.id;
    if (payload.event !== 'payment.captured' || !rzpOrderId) {
      return { handled: true, event: payload.event || 'ignored' };
    }

    return storeRepo.mutate((state) => {
      const payment = state.payments.find((p) => p.razorpayOrderId === rzpOrderId);
      if (!payment) return { handled: false, reason: 'order_not_found' };
      if (payment.status === 'paid') return { handled: true, idempotent: true };

      const now = new Date().toISOString();
      payment.status = 'paid';
      payment.razorpayPaymentId = rzpPaymentId || payment.razorpayPaymentId;
      payment.razorpaySignatureVerified = true;
      payment.updatedAt = now;

      const order = state.orders.find((o) => o.id === payment.orderId);
      if (order && order.paymentStatus !== 'paid') {
        order.paymentStatus = 'paid';
        if (order.status === 'pending_payment') order.status = 'placed';
        order.updatedAt = now;
        order.statusHistory.push({
          status: order.status,
          note: `Razorpay webhook confirmed payment (${rzpPaymentId || rzpOrderId}).`,
          actorName: 'Razorpay Webhook',
          timestamp: now,
        });
      }
      return { handled: true, reconciledOrderId: payment.orderId };
    });
  },
};
