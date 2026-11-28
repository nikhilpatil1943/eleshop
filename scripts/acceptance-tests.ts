import assert from 'assert';
import http from 'http';
import { createBackendApp } from '../backend/src/app.js';
import { env } from '../backend/src/config/env.js';
import { storeRepo } from '../backend/src/repositories/store.repository.js';

async function apiFetch<T>(
  baseUrl: string,
  path: string,
  opts: { method?: string; token?: string; body?: unknown } = {}
): Promise<{
  status: number;
  text?: string;
  contentType?: string;
  json: { success: boolean; data?: T; error?: { code: string; message: string } };
}> {
  const headers: Record<string, string> = { 'X-Requested-With': 'XMLHttpRequest' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.token) headers['Authorization'] = `Bearer ${opts.token}`;

  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method || 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = await res.json();
    return { status: res.status, contentType, json };
  }
  const text = await res.text();
  return { status: res.status, contentType, text, json: { success: res.ok } };
}

// Valid 1x1 transparent PNG binary in base64 for media upload test
const TINY_PNG_DATA_URI =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

async function runAcceptanceSuite() {
  // Ensure clean default state and honest non-mock default
  env.mockIntegrationsEnabled = false;
  await storeRepo.init(true);
  const app = await createBackendApp();

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Failed to bind test server');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const results: Array<{ step: number; name: string; status: 'PASS' }> = [];

  try {
    // 1. Verify clean Sarwadnya config, Midnight Sapphire theme, honest capabilities & feature flag gating
    const cfgRes = await apiFetch<{
      config: {
        businessName: string;
        logoUrl: string;
        theme: { published: { primary: string } };
      };
      capabilities: {
        onlinePaymentAvailable: boolean;
        codEnabled: boolean;
        googleSignInAvailable: boolean;
      };
      categories: unknown[];
    }>(baseUrl, '/api/v1/config/public');
    assert.strictEqual(cfgRes.status, 200);
    assert.strictEqual(cfgRes.json.data!.config.businessName, 'Sarwadnya Computer');
    assert.strictEqual(cfgRes.json.data!.config.logoUrl, '/brand/sarwadnya-computer/logo.svg');
    assert.strictEqual(cfgRes.json.data!.config.theme.published.primary, '#102A43');
    assert.strictEqual(cfgRes.json.data!.capabilities.onlinePaymentAvailable, false);
    assert.strictEqual(cfgRes.json.data!.capabilities.codEnabled, true);
    assert.strictEqual(cfgRes.json.data!.capabilities.googleSignInAvailable, false);
    assert.ok(cfgRes.json.data!.categories.length >= 5);

    const pcBuilderBlocked = await apiFetch(baseUrl, '/api/v1/modules/pc-builder/components');
    assert.strictEqual(pcBuilderBlocked.status, 403);
    assert.strictEqual(pcBuilderBlocked.json.error?.code, 'FEATURE_DISABLED');
    results.push({
      step: 1,
      name: 'Clean Sarwadnya config, Midnight Sapphire palette, honest capabilities & feature gating',
      status: 'PASS',
    });

    // 2. Owner bootstrap, username/email login, staff RBAC CRUD, deactivation & mandatory temp password change
    const ownerRes = await apiFetch<{ token: string; user: { id: string } }>(
      baseUrl,
      '/api/v1/auth/bootstrap-owner',
      {
        method: 'POST',
        body: {
          name: 'Test Super Admin',
          username: 'sarwadnya_root',
          email: 'owner@sarwadnya-test.local',
          password: 'StrongPassword123!',
        },
      }
    );
    assert.strictEqual(ownerRes.status, 201);
    const ownerToken = ownerRes.json.data!.token;

    // Second claim attempt must fail
    const secondClaim = await apiFetch(baseUrl, '/api/v1/auth/bootstrap-owner', {
      method: 'POST',
      body: { name: 'Intruder', email: 'intruder@test.local', password: 'Password123!' },
    });
    assert.strictEqual(secondClaim.status, 403);

    // Login using username identifier
    const usernameLogin = await apiFetch<{ token: string }>(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: 'sarwadnya_root', password: 'StrongPassword123!' },
    });
    assert.strictEqual(usernameLogin.status, 200);

    // Create staff account with temporary password flag
    const staffCreate = await apiFetch<{ user: { id: string; role: string; mustChangePassword?: boolean } }>(
      baseUrl,
      '/api/v1/auth/staff',
      {
        method: 'POST',
        token: ownerToken,
        body: {
          name: 'Inventory Lead',
          username: 'inv_lead',
          email: 'inv@sarwadnya-test.local',
          password: 'TempPassword123!',
          role: 'inventory_manager',
          mustChangePassword: true,
        },
      }
    );
    assert.strictEqual(staffCreate.status, 201);
    const staffId = staffCreate.json.data!.user.id;
    assert.strictEqual(staffCreate.json.data!.user.role, 'inventory_manager');

    // Update role & deactivate staff -> login must be blocked
    const staffDeactivate = await apiFetch<{ user: { isActive: boolean; role: string } }>(
      baseUrl,
      `/api/v1/auth/staff/${staffId}`,
      {
        method: 'PATCH',
        token: ownerToken,
        body: { role: 'product_manager', isActive: false },
      }
    );
    assert.strictEqual(staffDeactivate.status, 200);
    assert.strictEqual(staffDeactivate.json.data!.user.isActive, false);

    const blockedStaffLogin = await apiFetch(baseUrl, '/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: 'inv_lead', password: 'TempPassword123!' },
    });
    assert.strictEqual(blockedStaffLogin.status, 403);

    // Reactivate, reset temporary password, login & complete mandatory password change
    await apiFetch(baseUrl, `/api/v1/auth/staff/${staffId}`, {
      method: 'PATCH',
      token: ownerToken,
      body: { isActive: true },
    });
    const tempReset = await apiFetch<{ user: { mustChangePassword?: boolean } }>(
      baseUrl,
      `/api/v1/auth/staff/${staffId}/reset-password`,
      {
        method: 'POST',
        token: ownerToken,
        body: { temporaryPassword: 'ResetTempPassword456!' },
      }
    );
    assert.strictEqual(tempReset.status, 200);
    assert.strictEqual(tempReset.json.data!.user.mustChangePassword, true);

    const staffLogin = await apiFetch<{ token: string; user: { mustChangePassword?: boolean } }>(
      baseUrl,
      '/api/v1/auth/login',
      {
        method: 'POST',
        body: { identifier: 'inv_lead', password: 'ResetTempPassword456!' },
      }
    );
    assert.strictEqual(staffLogin.status, 200);
    assert.strictEqual(staffLogin.json.data!.user.mustChangePassword, true);

    const changePw = await apiFetch<{ user: { mustChangePassword?: boolean } }>(
      baseUrl,
      '/api/v1/auth/change-password',
      {
        method: 'POST',
        token: staffLogin.json.data!.token,
        body: { currentPassword: 'ResetTempPassword456!', newPassword: 'FinalPermanentPassword789!' },
      }
    );
    assert.strictEqual(changePw.status, 200);
    assert.strictEqual(changePw.json.data!.user.mustChangePassword, false);

    const custRes = await apiFetch<{ token: string }>(baseUrl, '/api/v1/auth/register', {
      method: 'POST',
      body: { name: 'Test Buyer', email: 'buyer@sarwadnya-test.local', password: 'BuyerPassword123!' },
    });
    assert.strictEqual(custRes.status, 201);
    const custToken = custRes.json.data!.token;

    results.push({
      step: 2,
      name: 'Owner claim lock, username/email login, staff RBAC CRUD, deactivation & temp password change',
      status: 'PASS',
    });

    // 3. Dual-Mode Business Config: Export (no secrets), Secret Guard, Diff Preview, Merge Import, Safe Reload & Backup Restore
    const exportRes = await apiFetch<{ config: Record<string, unknown> }>(
      baseUrl,
      '/api/v1/config/export',
      { token: ownerToken }
    );
    assert.strictEqual(exportRes.status, 200);
    assert.strictEqual(exportRes.json.data!.config.businessName, 'Sarwadnya Computer');

    // Secret-like keys must be rejected
    const secretImport = await apiFetch(baseUrl, '/api/v1/config/import', {
      method: 'POST',
      token: ownerToken,
      body: {
        mode: 'preview',
        confirm: false,
        config: { businessName: 'Bad Import', jwtSecret: 'should-fail' },
      },
    });
    assert.strictEqual(secretImport.status, 400);

    // Dry-run diff preview
    const previewRes = await apiFetch<{
      applied: boolean;
      diff: Array<{ path: string }>;
    }>(baseUrl, '/api/v1/config/import', {
      method: 'POST',
      token: ownerToken,
      body: {
        mode: 'merge',
        confirm: false,
        config: { tagline: 'Precision Business Systems & Support' },
      },
    });
    assert.strictEqual(previewRes.status, 200);
    assert.strictEqual(previewRes.json.data!.applied, false);
    assert.ok(previewRes.json.data!.diff.some((d) => d.path === 'tagline'));

    // Apply merge import (creates automatic backup)
    const applyRes = await apiFetch<{ applied: boolean; backupId?: string; config: { tagline: string } }>(
      baseUrl,
      '/api/v1/config/import',
      {
        method: 'POST',
        token: ownerToken,
        body: {
          mode: 'merge',
          confirm: true,
          config: { tagline: 'Precision Business Systems & Support' },
        },
      }
    );
    assert.strictEqual(applyRes.status, 200);
    assert.strictEqual(applyRes.json.data!.applied, true);
    assert.ok(applyRes.json.data!.backupId);

    // Safe reload preview (must not overwrite when confirm is false)
    const safeReloadPreview = await apiFetch<{ applied: boolean; diff: Array<{ path: string }> }>(
      baseUrl,
      '/api/v1/config/reload-json',
      {
        method: 'POST',
        token: ownerToken,
        body: { confirm: false },
      }
    );
    assert.strictEqual(safeReloadPreview.status, 200);
    assert.strictEqual(safeReloadPreview.json.data!.applied, false);

    // Restore backup snapshot
    const restoreBackup = await apiFetch<{ config: { tagline: string } }>(
      baseUrl,
      `/api/v1/config/backups/${applyRes.json.data!.backupId}/restore`,
      { method: 'POST', token: ownerToken }
    );
    assert.strictEqual(restoreBackup.status, 200);
    assert.strictEqual(
      restoreBackup.json.data!.config.tagline,
      'Genuine Laptops, Custom Desktops & Precision Hardware'
    );

    results.push({
      step: 3,
      name: 'Dual-Mode Config JSON export, secret guard, diff preview, merge import, safe reload & backup restore',
      status: 'PASS',
    });

    // 4. Local Media Upload Adapter: valid PNG upload & serving, malicious SVG rejection, asset deletion
    const uploadRes = await apiFetch<{ asset: { id: string; url: string; mimeType: string } }>(
      baseUrl,
      '/api/v1/media/upload',
      {
        method: 'POST',
        token: ownerToken,
        body: {
          filename: 'sample-laptop.png',
          mimeType: 'image/png',
          dataBase64: TINY_PNG_DATA_URI,
          alt: 'Sample Laptop Photo',
        },
      }
    );
    assert.strictEqual(uploadRes.status, 201);
    const uploadedAsset = uploadRes.json.data!.asset;
    assert.ok(uploadedAsset.url.startsWith('/api/v1/media/file/'));

    const serveRes = await fetch(`${baseUrl}${uploadedAsset.url}`);
    assert.strictEqual(serveRes.status, 200);
    assert.strictEqual(serveRes.headers.get('content-type'), 'image/png');

    // Malicious SVG with <script> must be rejected
    const badSvgDataUri = `data:image/svg+xml;base64,${Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    ).toString('base64')}`;
    const badSvgRes = await apiFetch(baseUrl, '/api/v1/media/upload', {
      method: 'POST',
      token: ownerToken,
      body: { filename: 'xss.svg', mimeType: 'image/svg+xml', dataBase64: badSvgDataUri },
    });
    assert.strictEqual(badSvgRes.status, 400);

    const delAssetRes = await apiFetch(baseUrl, `/api/v1/media/${uploadedAsset.id}`, {
      method: 'DELETE',
      token: ownerToken,
    });
    assert.strictEqual(delAssetRes.status, 200);
    results.push({
      step: 4,
      name: 'Local Media Upload adapter (PNG upload/serving, malicious SVG XSS block & deletion)',
      status: 'PASS',
    });

    // 5. Create multi-variant product, edit it, publish & verify storefront visibility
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
        images: [
          {
            url: '/src/assets/images/product_ultrabook_silver_1795331319374.jpg',
            alt: 'Test laptop',
            isPrimary: true,
            order: 1,
          },
        ],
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

    // Edit product title & publish
    const editRes = await apiFetch<{ product: { name: string } }>(
      baseUrl,
      `/api/v1/catalog/admin/products/${prod.id}`,
      {
        method: 'PUT',
        token: ownerToken,
        body: { name: 'Acceptance Test Ultrabook 14 Pro', status: 'published' },
      }
    );
    assert.strictEqual(editRes.status, 200);
    assert.strictEqual(editRes.json.data!.product.name, 'Acceptance Test Ultrabook 14 Pro');

    const listRes = await apiFetch<{ items: Array<{ id: string }> }>(
      baseUrl,
      '/api/v1/catalog/products?category=laptops'
    );
    assert.ok(listRes.json.data!.items.some((p) => p.id === prod.id));
    results.push({
      step: 5,
      name: 'Create, edit & publish multi-variant product with storefront category visibility',
      status: 'PASS',
    });

    // 6. Bulk CSV Export & Import with duplicate SKU row-level error reporting
    const csvExport = await apiFetch(baseUrl, '/api/v1/catalog/admin/products/export-csv', {
      token: ownerToken,
    });
    assert.strictEqual(csvExport.status, 200);
    assert.ok((csvExport.text || '').includes('SC-TEST-LAP-01-V1'));

    const csvPayload = [
      'sku,name,categorySlug,brandSlug,status,variantSku,variantLabel,mrpInr,sellingPriceInr,initialStock,lowStockThreshold,shortDescription,warrantySummary,gstRatePercent,imageUrl',
      'SC-CSV-NEW-01,CSV Imported Mechanical Keyboard,accessories,logitech,draft,SC-CSV-NEW-01-STD,Tactile Switch,5999,4999,8,2,Wireless mechanical keyboard for office use,1 Year Warranty,18,/src/assets/images/product_accessories_combo_1795331317411.jpg',
      'SC-TEST-LAP-01,Duplicate SKU Should Report Error,laptops,dell,draft,SC-TEST-LAP-01-V1,16GB,70000,60000,3,1,Duplicate SKU row,1 Year Warranty,18,/src/assets/images/product_ultrabook_silver_1795331319374.jpg',
    ].join('\n');

    const csvImport = await apiFetch<{
      importedCount: number;
      errorCount: number;
      errors: Array<{ row: number; sku?: string; message: string }>;
    }>(baseUrl, '/api/v1/catalog/admin/products/import-csv', {
      method: 'POST',
      token: ownerToken,
      body: { csvText: csvPayload },
    });
    assert.strictEqual(csvImport.status, 201);
    assert.strictEqual(csvImport.json.data!.importedCount, 1);
    assert.strictEqual(csvImport.json.data!.errorCount, 1);
    assert.strictEqual(csvImport.json.data!.errors[0].sku, 'SC-TEST-LAP-01');
    results.push({
      step: 6,
      name: 'Bulk CSV export & import with duplicate SKU row-level error reporting',
      status: 'PASS',
    });

    // 7. Low-stock alert, zero-stock order block & stock receipt restock
    const lowAdj = await apiFetch<{ stockStatus: string; available: number }>(
      baseUrl,
      '/api/v1/inventory/adjust',
      {
        method: 'POST',
        token: ownerToken,
        body: {
          productId: prod.id,
          variantId: var1.id,
          delta: -3,
          reason: 'manual_stock_count',
          note: 'Cycle count verified 2 units on shelf',
        },
      }
    );
    assert.strictEqual(lowAdj.status, 200);
    assert.strictEqual(lowAdj.json.data!.stockStatus, 'low_stock');
    const dashRes = await apiFetch<{ lowStockAlerts: Array<{ sku: string }> }>(
      baseUrl,
      '/api/v1/admin/dashboard',
      { token: ownerToken }
    );
    assert.ok(dashRes.json.data!.lowStockAlerts.some((a) => a.sku === var1.sku));

    await apiFetch(baseUrl, '/api/v1/inventory/adjust', {
      method: 'POST',
      token: ownerToken,
      body: { productId: prod.id, variantId: var1.id, delta: -2, reason: 'damaged_goods', note: 'Zero stock test' },
    });
    const blockedOrder = await apiFetch(baseUrl, '/api/v1/orders', {
      method: 'POST',
      token: custToken,
      body: {
        items: [{ productId: prod.id, variantId: var1.id, quantity: 1 }],
        shippingAddress: {
          fullName: 'Test Buyer',
          phone: '9876543210',
          line1: 'Main Road',
          city: 'Chalisgaon',
          state: 'Maharashtra',
          pincode: '424101',
        },
        paymentMethod: 'cod',
      },
    });
    assert.strictEqual(blockedOrder.status, 409);
    assert.strictEqual(blockedOrder.json.error?.code, 'INSUFFICIENT_STOCK');

    const restock = await apiFetch<{ stockStatus: string; available: number }>(
      baseUrl,
      '/api/v1/inventory/adjust',
      {
        method: 'POST',
        token: ownerToken,
        body: { productId: prod.id, variantId: var1.id, delta: 4, reason: 'purchase_receipt', note: 'PO #101 received' },
      }
    );
    assert.strictEqual(restock.json.data!.available, 4);
    assert.strictEqual(restock.json.data!.stockStatus, 'in_stock');
    results.push({
      step: 7,
      name: 'Low-stock alerts, zero-stock order block & stock receipt restock',
      status: 'PASS',
    });

    // 8. Honest Payment Gate (unconfigured Razorpay blocked when mocks OFF) + COD checkout & manual dispatch
    const unconfiguredRzp = await apiFetch(baseUrl, '/api/v1/orders', {
      method: 'POST',
      token: custToken,
      body: {
        items: [{ productId: prod.id, variantId: var1.id, quantity: 1 }],
        shippingAddress: {
          fullName: 'Test Buyer',
          phone: '9876543210',
          line1: 'Main Road',
          city: 'Chalisgaon',
          state: 'Maharashtra',
          pincode: '424101',
        },
        paymentMethod: 'razorpay_test',
      },
    });
    assert.strictEqual(unconfiguredRzp.status, 400);
    assert.strictEqual(unconfiguredRzp.json.error?.code, 'PAYMENT_GATEWAY_NOT_CONFIGURED');

    const codOrder = await apiFetch<{ order: { id: string } }>(baseUrl, '/api/v1/orders', {
      method: 'POST',
      token: custToken,
      body: {
        items: [{ productId: prod.id, variantId: var1.id, quantity: 1 }],
        shippingAddress: {
          fullName: 'Test Buyer',
          phone: '9876543210',
          line1: 'Main Road',
          city: 'Chalisgaon',
          state: 'Maharashtra',
          pincode: '424101',
        },
        couponCode: 'WELCOME500',
        paymentMethod: 'cod',
      },
    });
    assert.strictEqual(codOrder.status, 201);
    const codOrderId = codOrder.json.data!.order.id;

    const dispatchRes = await apiFetch<{ order: { stockDeducted: boolean; shipment?: { provider: string } } }>(
      baseUrl,
      `/api/v1/admin/orders/${codOrderId}/status`,
      { method: 'PATCH', token: ownerToken, body: { status: 'dispatched', createShipment: true } }
    );
    assert.strictEqual(dispatchRes.status, 200);
    assert.strictEqual(dispatchRes.json.data!.order.stockDeducted, true);
    assert.strictEqual(dispatchRes.json.data!.order.shipment?.provider, 'manual');
    results.push({
      step: 8,
      name: 'Honest Razorpay gate when unconfigured + COD checkout & manual fulfilment dispatch',
      status: 'PASS',
    });

    // 9. Isolated Razorpay HMAC-SHA256 verification & failure reservation release (explicit mock opt-in)
    env.mockIntegrationsEnabled = true;
    try {
      const rzpOrder = await apiFetch<{
        order: { id: string };
        razorpaySession: { razorpayOrderId: string };
      }>(baseUrl, '/api/v1/orders', {
        method: 'POST',
        token: custToken,
        body: {
          items: [{ productId: prod.id, variantId: var1.id, quantity: 1 }],
          shippingAddress: {
            fullName: 'Test Buyer',
            phone: '9876543210',
            line1: 'Main Road',
            city: 'Chalisgaon',
            state: 'Maharashtra',
            pincode: '424101',
          },
          paymentMethod: 'razorpay_test',
        },
      });
      assert.strictEqual(rzpOrder.status, 201);
      const rzpAuth = await apiFetch<{ razorpayPaymentId: string; razorpaySignature: string }>(
        baseUrl,
        '/api/v1/payments/razorpay/test-authorize',
        {
          method: 'POST',
          token: custToken,
          body: {
            orderId: rzpOrder.json.data!.order.id,
            razorpayOrderId: rzpOrder.json.data!.razorpaySession.razorpayOrderId,
            outcome: 'success',
            paymentSubMethod: 'upi',
          },
        }
      );
      assert.strictEqual(rzpAuth.status, 200);

      const rzpVerify = await apiFetch<{ verified: boolean }>(baseUrl, '/api/v1/payments/razorpay/verify', {
        method: 'POST',
        token: custToken,
        body: {
          orderId: rzpOrder.json.data!.order.id,
          razorpayOrderId: rzpOrder.json.data!.razorpaySession.razorpayOrderId,
          razorpayPaymentId: rzpAuth.json.data!.razorpayPaymentId,
          razorpaySignature: rzpAuth.json.data!.razorpaySignature,
          paymentSubMethod: 'upi',
        },
      });
      assert.strictEqual(rzpVerify.status, 200);
      assert.strictEqual(rzpVerify.json.data!.verified, true);

      // Failure flow releases reservation cleanly
      const failOrder = await apiFetch<{
        order: { id: string };
        razorpaySession: { razorpayOrderId: string };
      }>(baseUrl, '/api/v1/orders', {
        method: 'POST',
        token: custToken,
        body: {
          items: [{ productId: prod.id, variantId: var1.id, quantity: 1 }],
          shippingAddress: {
            fullName: 'Test Buyer',
            phone: '9876543210',
            line1: 'Main Road',
            city: 'Chalisgaon',
            state: 'Maharashtra',
            pincode: '424101',
          },
          paymentMethod: 'razorpay_test',
        },
      });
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
    } finally {
      env.mockIntegrationsEnabled = false;
    }

    const balAfterFail = await apiFetch<{
      items: Array<{ sku: string; onHand: number; reserved: number; available: number }>;
    }>(baseUrl, '/api/v1/inventory/balances', { token: ownerToken });
    const v1Bal = balAfterFail.json.data!.items.find((b) => b.sku === var1.sku)!;
    assert.strictEqual(v1Bal.onHand, 3);
    assert.strictEqual(v1Bal.reserved, 1); // 1 from verified rzpOrder not yet dispatched; failed order released
    assert.strictEqual(v1Bal.available, 2);
    results.push({
      step: 9,
      name: 'Razorpay HMAC-SHA256 verification & failed-payment reservation release',
      status: 'PASS',
    });

    // 10. Concurrent purchase of final unit (var2 has onHand = 1) -> prevents overselling
    const concurrentPayload = {
      items: [{ productId: prod.id, variantId: var2.id, quantity: 1 }],
      shippingAddress: {
        fullName: 'Test Buyer',
        phone: '9876543210',
        line1: 'Main Road',
        city: 'Chalisgaon',
        state: 'Maharashtra',
        pincode: '424101',
      },
      paymentMethod: 'cod',
    };
    const [raceA, raceB] = await Promise.all([
      apiFetch(baseUrl, '/api/v1/orders', { method: 'POST', token: custToken, body: concurrentPayload }),
      apiFetch(baseUrl, '/api/v1/orders', { method: 'POST', token: custToken, body: concurrentPayload }),
    ]);
    assert.deepStrictEqual([raceA.status, raceB.status].sort(), [201, 409]);
    results.push({
      step: 10,
      name: 'Concurrent last-unit checkout lock prevents overselling',
      status: 'PASS',
    });

    // 11. Archive/restore, permanent-delete protection & immutable stock movement ledger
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

    const ledgerRes = await apiFetch<{ transactions: Array<{ sku: string; reason: string }> }>(
      baseUrl,
      `/api/v1/inventory/transactions?sku=${var1.sku}`,
      { token: ownerToken }
    );
    assert.ok(ledgerRes.json.data!.transactions.some((t) => t.reason === 'purchase_receipt'));
    assert.ok(ledgerRes.json.data!.transactions.some((t) => t.reason === 'order_dispatched'));
    results.push({
      step: 11,
      name: 'Archive/restore, permanent-delete safety & immutable stock movement ledger',
      status: 'PASS',
    });

    // 12. Theme Editor publish persistence across reload
    const themeRes = await apiFetch(baseUrl, '/api/v1/config/theme', {
      method: 'PUT',
      token: ownerToken,
      body: {
        mode: 'publish',
        activePresetId: 'oxford-teal',
        tokens: {
          primary: '#134E4A',
          secondary: '#0F2F2E',
          accent: '#0D9488',
          background: '#F5F8F8',
          surface: '#FFFFFF',
          text: '#112A2A',
          textMuted: '#526666',
          buttonBg: '#115E59',
          buttonText: '#FFFFFF',
          border: '#D9E5E4',
          borderRadius: 'balanced',
          fontDisplay: 'Plus Jakarta Sans',
          fontBody: 'DM Sans',
        },
      },
    });
    assert.strictEqual(themeRes.status, 200);
    const reloadCfg = await apiFetch<{ config: { theme: { published: { primary: string } } } }>(
      baseUrl,
      '/api/v1/config/public'
    );
    assert.strictEqual(reloadCfg.json.data!.config.theme.published.primary, '#134E4A');
    results.push({
      step: 12,
      name: 'Appearance & Theme publish persists cleanly across storefront reloads',
      status: 'PASS',
    });

    // Restore clean Sarwadnya baseline seed so live preview starts pristine
    await storeRepo.init(true);

    console.log('\n=== SARWADNYA COMMERCE ACCEPTANCE SUITE (12/12 PASSED) ===');
    results
      .sort((a, b) => a.step - b.step)
      .forEach((r) => console.log(`[PASS] #${String(r.step).padStart(2, '0')} — ${r.name}`));
  } finally {
    env.mockIntegrationsEnabled = false;
    server.close();
  }
}

runAcceptanceSuite().catch((err) => {
  console.error('\n[ACCEPTANCE TEST FAILED]', err);
  process.exit(1);
});
