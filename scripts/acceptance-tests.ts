import assert from 'assert';
import http from 'http';
import { createBackendApp } from '../backend/src/app.js';
import { storeRepo } from '../backend/src/repositories/store.repository.js';

async function apiFetch<T>(
  baseUrl: string,
  path: string,
  opts: { method?: string; token?: string; body?: unknown } = {}
): Promise<{ status: number; json: { success: boolean; data?: T; error?: { code: string; message: string } } }> {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token) headers['Authorization'] = `Bearer ${opts.token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, json };
}

async function runAcceptanceSuite() {
  // Start from clean Sarwadnya Computer business configuration
  await storeRepo.init(true);
  const app = await createBackendApp();

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Failed to bind test server');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const results: Array<{ step: number; name: string; status: 'PASS' }> = [];

  try {
    // 12. Verify clean Sarwadnya business configuration & disabled optional modules
    const cfgRes = await apiFetch<{
      config: { businessName: string; logoUrl: string; homepageSections: unknown[]; theme: { published: { primary: string } } };
      categories: unknown[];
    }>(baseUrl, '/api/v1/config/public');
    assert.strictEqual(cfgRes.status, 200);
    assert.strictEqual(cfgRes.json.data!.config.businessName, 'Sarwadnya Computer');
    assert.strictEqual(cfgRes.json.data!.config.logoUrl, '/brand/sarwadnya-computer/logo.svg');
    assert.ok(cfgRes.json.data!.categories.length >= 5);
    assert.strictEqual(cfgRes.json.data!.config.theme.published.primary, '#1E3A8A');

    // Verify optional PC Builder is blocked by default at API layer
    const pcBuilderBlocked = await apiFetch(baseUrl, '/api/v1/modules/pc-builder/components');
    assert.strictEqual(pcBuilderBlocked.status, 403);
    assert.strictEqual(pcBuilderBlocked.json.error?.code, 'FEATURE_DISABLED');
    results.push({ step: 12, name: 'Clean Sarwadnya config, branding, theme & feature flag gating', status: 'PASS' });

    // Bootstrap owner & register customer via email/password
    const ownerRes = await apiFetch<{ token: string }>(baseUrl, '/api/v1/auth/bootstrap-owner', {
      method: 'POST',
      body: { name: 'Test Owner', email: 'owner@sarwadnya-test.local', password: 'StrongPassword123!' },
    });
    assert.strictEqual(ownerRes.status, 201);
    const ownerToken = ownerRes.json.data!.token;

    const custRes = await apiFetch<{ token: string }>(baseUrl, '/api/v1/auth/register', {
      method: 'POST',
      body: { name: 'Test Buyer', email: 'buyer@sarwadnya-test.local', password: 'BuyerPassword123!' },
    });
    assert.strictEqual(custRes.status, 201);
    const custToken = custRes.json.data!.token;

    // 1. Create product with variants, unique SKUs and initial stock
    const createdProdRes = await apiFetch<{
      product: { id: string; slug: string; variants: Array<{ id: string; sku: string }> };
    }>(baseUrl, '/api/v1/catalog/admin/products', {
      method: 'POST',
      token: ownerToken,
      body: {
        sku: 'SC-TEST-LAP-01',
        name: 'Acceptance Test Ultrabook 14',
        shortDescription: 'Precision test laptop for automated verification',
        fullDescription: 'Full acceptance test hardware product with dual RAM/SSD variants.',
        categorySlug: 'laptops',
        brandSlug: 'dell',
        status: 'draft',
        featured: true,
        isDeal: false,
        isBestSeller: false,
        warrantySummary: '1 Year Warranty',
        gstRatePercent: 18,
        specifications: {
          processor: 'Intel Core i5-1340P',
          ram: '16GB LPDDR5',
          storage: '512GB NVMe SSD',
          graphics: 'Intel Iris Xe',
          displaySize: '14-inch FHD',
          operatingSystem: 'Windows 11 Home',
        },
        images: [{ url: '/src/assets/images/product_ultrabook_silver_1795331319374.jpg', alt: 'Test laptop', isPrimary: true, order: 1 }],
        variants: [
          {
            sku: 'SC-TEST-LAP-01-V1',
            label: '16GB · 512GB',
            attributes: { RAM: '16GB' },
            mrpPaise: 7000000,
            sellingPricePaise: 6000000,
            initialStock: 5,
            lowStockThreshold: 2,
          },
          {
            sku: 'SC-TEST-LAP-01-V2',
            label: '32GB · 1TB',
            attributes: { RAM: '32GB' },
            mrpPaise: 8500000,
            sellingPricePaise: 7400000,
            initialStock: 1,
            lowStockThreshold: 2,
          },
        ],
      },
    });
    assert.strictEqual(createdProdRes.status, 201);
    const prod = createdProdRes.json.data!.product;
    const var1 = prod.variants[0];
    const var2 = prod.variants[1];
    results.push({ step: 1, name: 'Create multi-variant product with unique SKUs & opening stock', status: 'PASS' });

    // 2. Publish product and confirm appearance in customer laptops category
    const pubRes = await apiFetch(baseUrl, `/api/v1/catalog/admin/products/${prod.id}/status`, {
      method: 'PATCH',
      token: ownerToken,
      body: { status: 'published' },
    });
    assert.strictEqual(pubRes.status, 200);
    const listRes = await apiFetch<{ items: Array<{ id: string }> }>(
      baseUrl,
      '/api/v1/catalog/products?category=laptops'
    );
    assert.ok(listRes.json.data!.items.some((p) => p.id === prod.id));
    results.push({ step: 2, name: 'Publish product & verify customer category visibility', status: 'PASS' });

    // 3. Reduce stock below threshold and confirm low-stock state & admin alert
    const lowAdj = await apiFetch<{ stockStatus: string; available: number }>(baseUrl, '/api/v1/inventory/adjust', {
      method: 'POST',
      token: ownerToken,
      body: {
        productId: prod.id,
        variantId: var1.id,
        delta: -3,
        reason: 'manual_stock_count',
        note: 'Cycle count verified 2 units on shelf',
      },
    });
    assert.strictEqual(lowAdj.status, 200);
    assert.strictEqual(lowAdj.json.data!.available, 2);
    assert.strictEqual(lowAdj.json.data!.stockStatus, 'low_stock');
    const dashRes = await apiFetch<{ lowStockAlerts: Array<{ sku: string }> }>(baseUrl, '/api/v1/admin/dashboard', {
      token: ownerToken,
    });
    assert.ok(dashRes.json.data!.lowStockAlerts.some((a) => a.sku === var1.sku));
    results.push({ step: 3, name: 'Low-stock derivation & admin dashboard alert', status: 'PASS' });

    // 4. Set stock to zero & verify customer order is blocked
    const zeroAdj = await apiFetch<{ stockStatus: string; available: number }>(baseUrl, '/api/v1/inventory/adjust', {
      method: 'POST',
      token: ownerToken,
      body: { productId: prod.id, variantId: var1.id, delta: -2, reason: 'damaged_goods', note: 'Set to zero test' },
    });
    assert.strictEqual(zeroAdj.json.data!.stockStatus, 'out_of_stock');

    const blockedOrder = await apiFetch(baseUrl, '/api/v1/orders', {
      method: 'POST',
      token: custToken,
      body: {
        items: [{ productId: prod.id, variantId: var1.id, quantity: 1 }],
        shippingAddress: { fullName: 'Test Buyer', phone: '9876543210', line1: 'Main Road', city: 'Chalisgaon', state: 'Maharashtra', pincode: '424101' },
        paymentMethod: 'cod',
      },
    });
    assert.strictEqual(blockedOrder.status, 409);
    assert.strictEqual(blockedOrder.json.error?.code, 'INSUFFICIENT_STOCK');
    results.push({ step: 4, name: 'Out-of-stock state blocks ordinary customer orders', status: 'PASS' });

    // 5. Receive additional stock & confirm availability updates
    const restock = await apiFetch<{ stockStatus: string; available: number }>(baseUrl, '/api/v1/inventory/adjust', {
      method: 'POST',
      token: ownerToken,
      body: { productId: prod.id, variantId: var1.id, delta: 4, reason: 'purchase_receipt', note: 'PO #101 received' },
    });
    assert.strictEqual(restock.json.data!.available, 4);
    assert.strictEqual(restock.json.data!.stockStatus, 'in_stock');
    results.push({ step: 5, name: 'Receive additional stock & update availability', status: 'PASS' });

    // 6. Place Razorpay Test Mode order -> verify HMAC signature -> dispatch deducts physical stock
    const ordCreate = await apiFetch<{
      order: { id: string };
      razorpaySession: { razorpayOrderId: string };
    }>(baseUrl, '/api/v1/orders', {
      method: 'POST',
      token: custToken,
      body: {
        items: [{ productId: prod.id, variantId: var1.id, quantity: 1 }],
        shippingAddress: { fullName: 'Test Buyer', phone: '9876543210', line1: 'Main Road', city: 'Chalisgaon', state: 'Maharashtra', pincode: '424101' },
        couponCode: 'WELCOME500',
        paymentMethod: 'razorpay_test',
      },
    });
    assert.strictEqual(ordCreate.status, 201);
    const createdOrderId = ordCreate.json.data!.order.id;
    const rzpOrderId = ordCreate.json.data!.razorpaySession.razorpayOrderId;

    const rzpAuth = await apiFetch<{ razorpayPaymentId: string; razorpaySignature: string }>(
      baseUrl,
      '/api/v1/payments/razorpay/test-authorize',
      {
        method: 'POST',
        token: custToken,
        body: { orderId: createdOrderId, razorpayOrderId: rzpOrderId, outcome: 'success', paymentSubMethod: 'upi' },
      }
    );
    assert.strictEqual(rzpAuth.status, 200);

    const rzpVerify = await apiFetch<{ verified: boolean }>(baseUrl, '/api/v1/payments/razorpay/verify', {
      method: 'POST',
      token: custToken,
      body: {
        orderId: createdOrderId,
        razorpayOrderId: rzpOrderId,
        razorpayPaymentId: rzpAuth.json.data!.razorpayPaymentId,
        razorpaySignature: rzpAuth.json.data!.razorpaySignature,
        paymentSubMethod: 'upi',
      },
    });
    assert.strictEqual(rzpVerify.status, 200);
    assert.strictEqual(rzpVerify.json.data!.verified, true);

    // Dispatch order -> converts reservation into physical onHand deduction (4 -> 3)
    const dispatchRes = await apiFetch<{ order: { stockDeducted: boolean } }>(
      baseUrl,
      `/api/v1/admin/orders/${createdOrderId}/status`,
      { method: 'PATCH', token: ownerToken, body: { status: 'dispatched', createShipment: true } }
    );
    assert.strictEqual(dispatchRes.status, 200);
    assert.strictEqual(dispatchRes.json.data!.order.stockDeducted, true);
    results.push({ step: 6, name: 'Razorpay Test HMAC verification, reservation & dispatch deduction', status: 'PASS' });

    // 7. Payment failure / cancel releases reservation cleanly without corrupting on-hand stock
    const failOrder = await apiFetch<{ order: { id: string }; razorpaySession: { razorpayOrderId: string } }>(
      baseUrl,
      '/api/v1/orders',
      {
        method: 'POST',
        token: custToken,
        body: {
          items: [{ productId: prod.id, variantId: var1.id, quantity: 1 }],
          shippingAddress: { fullName: 'Test Buyer', phone: '9876543210', line1: 'Main Road', city: 'Chalisgaon', state: 'Maharashtra', pincode: '424101' },
          paymentMethod: 'razorpay_test',
        },
      }
    );
    assert.strictEqual(failOrder.status, 201);
    const failSim = await apiFetch(baseUrl, '/api/v1/payments/razorpay/test-authorize', {
      method: 'POST',
      token: custToken,
      body: {
        orderId: failOrder.json.data!.order.id,
        razorpayOrderId: failOrder.json.data!.razorpaySession.razorpayOrderId,
        outcome: 'failure',
      },
    });
    assert.strictEqual(failSim.status, 200);
    const balAfterFail = await apiFetch<{ items: Array<{ sku: string; onHand: number; reserved: number; available: number }> }>(
      baseUrl,
      '/api/v1/inventory/balances',
      { token: ownerToken }
    );
    const v1Bal = balAfterFail.json.data!.items.find((b) => b.sku === var1.sku)!;
    assert.strictEqual(v1Bal.onHand, 3);
    assert.strictEqual(v1Bal.reserved, 0);
    assert.strictEqual(v1Bal.available, 3);
    results.push({ step: 7, name: 'Failed/cancelled order releases reservation without corrupting stock', status: 'PASS' });

    // 8. Concurrent purchase of final unit (var2 has onHand = 1) -> prevents overselling!
    const concurrentPayload = {
      items: [{ productId: prod.id, variantId: var2.id, quantity: 1 }],
      shippingAddress: { fullName: 'Test Buyer', phone: '9876543210', line1: 'Main Road', city: 'Chalisgaon', state: 'Maharashtra', pincode: '424101' },
      paymentMethod: 'cod',
    };
    const [raceA, raceB] = await Promise.all([
      apiFetch(baseUrl, '/api/v1/orders', { method: 'POST', token: custToken, body: concurrentPayload }),
      apiFetch(baseUrl, '/api/v1/orders', { method: 'POST', token: custToken, body: concurrentPayload }),
    ]);
    const statuses = [raceA.status, raceB.status].sort();
    assert.deepStrictEqual(statuses, [201, 409]);
    results.push({ step: 8, name: 'Concurrent last-unit checkout protection prevents overselling', status: 'PASS' });

    // 9. Archive & restore product; permanent delete blocked when referenced by order
    const permDel = await apiFetch(baseUrl, `/api/v1/catalog/admin/products/${prod.id}?permanent=true`, {
      method: 'DELETE',
      token: ownerToken,
    });
    assert.strictEqual(permDel.status, 409);
    const archRes = await apiFetch(baseUrl, `/api/v1/catalog/admin/products/${prod.id}`, {
      method: 'DELETE',
      token: ownerToken,
    });
    assert.strictEqual(archRes.status, 200);
    const restoreRes = await apiFetch(baseUrl, `/api/v1/catalog/admin/products/${prod.id}/status`, {
      method: 'PATCH',
      token: ownerToken,
      body: { status: 'published' },
    });
    assert.strictEqual(restoreRes.status, 200);
    results.push({ step: 9, name: 'Archive/restore & permanent-delete protection preserves order history', status: 'PASS' });

    // 10. Stock adjustment appears in immutable movement ledger
    const ledgerRes = await apiFetch<{ transactions: Array<{ sku: string; reason: string }> }>(
      baseUrl,
      `/api/v1/inventory/transactions?sku=${var1.sku}`,
      { token: ownerToken }
    );
    assert.ok(ledgerRes.json.data!.transactions.some((t) => t.reason === 'purchase_receipt'));
    assert.ok(ledgerRes.json.data!.transactions.some((t) => t.reason === 'order_dispatched'));
    results.push({ step: 10, name: 'Immutable stock movement ledger records every adjustment & order event', status: 'PASS' });

    // 11. Theme Editor update -> publish -> persists across reload
    const themeRes = await apiFetch(baseUrl, '/api/v1/config/theme', {
      method: 'PUT',
      token: ownerToken,
      body: {
        mode: 'publish',
        activePresetId: 'teal-circuit',
        tokens: {
          primary: '#0F766E',
          secondary: '#134E4A',
          accent: '#0284C7',
          background: '#F8FAFC',
          surface: '#FFFFFF',
          text: '#0F172A',
          textMuted: '#475569',
          buttonBg: '#0F766E',
          buttonText: '#FFFFFF',
          border: '#E2E8F0',
          borderRadius: 'balanced',
        },
      },
    });
    assert.strictEqual(themeRes.status, 200);
    const reloadCfg = await apiFetch<{ config: { theme: { published: { primary: string } } } }>(
      baseUrl,
      '/api/v1/config/public'
    );
    assert.strictEqual(reloadCfg.json.data!.config.theme.published.primary, '#0F766E');
    results.push({ step: 11, name: 'Appearance & Theme publish persists across storefront reloads', status: 'PASS' });

    // Restore clean Sarwadnya default seed so the live preview opens in pristine state
    await storeRepo.init(true);

    console.log('\n=== SARWADNYA COMMERCE ACCEPTANCE CHECKLIST (12/12 PASSED) ===');
    results
      .sort((a, b) => a.step - b.step)
      .forEach((r) => console.log(`[PASS] #${String(r.step).padStart(2, '0')} — ${r.name}`));
  } finally {
    server.close();
  }
}

runAcceptanceSuite().catch((err) => {
  console.error('\n[ACCEPTANCE TEST FAILED]', err);
  process.exit(1);
});
