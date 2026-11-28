import cookieParser from 'cookie-parser';
import express, { type Express } from 'express';
import path from 'path';
import { env } from './config/env.js';
import { errorHandler, extractAuthOptional } from './middleware/auth.middleware.js';
import { storeRepo } from './repositories/store.repository.js';
import authRoutes from './routes/auth.routes.js';
import catalogRoutes from './routes/catalog.routes.js';
import commerceRoutes from './routes/commerce.routes.js';
import configRoutes from './routes/config.routes.js';
import inventoryRoutes from './routes/inventory.routes.js';
import mediaRoutes from './routes/media.routes.js';

export const API_CATALOG_SUMMARY = {
  service: 'Sarwadnya Commerce Platform REST API',
  version: 'v1',
  basePath: '/api/v1',
  authentication: 'Bearer JWT (Authorization: Bearer <token>) or HttpOnly session cookie',
  endpoints: [
    { group: 'Auth', method: 'GET', path: '/api/v1/auth/status', auth: 'Public', summary: 'Check first-run owner claim status and login methods' },
    { group: 'Auth', method: 'POST', path: '/api/v1/auth/bootstrap-owner', auth: 'One-Time Public', summary: 'Claim initial super_admin account when none exists' },
    { group: 'Auth', method: 'POST', path: '/api/v1/auth/register', auth: 'Public', summary: 'Register a customer account with email & password' },
    { group: 'Auth', method: 'POST', path: '/api/v1/auth/login', auth: 'Public', summary: 'Sign in with email or username & password' },
    { group: 'Auth', method: 'POST', path: '/api/v1/auth/change-password', auth: 'Authenticated', summary: 'Update own password and clear forced-change flag' },
    { group: 'Auth', method: 'GET', path: '/api/v1/auth/me', auth: 'Authenticated', summary: 'Return authenticated user profile, addresses, and wishlist' },
    { group: 'Auth', method: 'POST', path: '/api/v1/auth/staff', auth: 'Owner / Super-Admin', summary: 'Create role-scoped shop staff account' },
    { group: 'Auth', method: 'PATCH', path: '/api/v1/auth/staff/:id', auth: 'Owner / Super-Admin', summary: 'Update staff role or deactivate/reactivate account' },
    { group: 'Auth', method: 'POST', path: '/api/v1/auth/staff/:id/reset-password', auth: 'Owner / Super-Admin', summary: 'Issue temporary password forcing change on next login' },
    { group: 'Config & Theme', method: 'GET', path: '/api/v1/config/public', auth: 'Public', summary: 'Load active business config, theme tokens, sections, capabilities' },
    { group: 'Config & Theme', method: 'GET', path: '/api/v1/config/integrations', auth: 'Admin+', summary: 'Inspect independent integration status and missing env vars' },
    { group: 'Config & Theme', method: 'GET', path: '/api/v1/config/export', auth: 'Super-Admin', summary: 'Export sanitized Business JSON config (zero secrets)' },
    { group: 'Config & Theme', method: 'POST', path: '/api/v1/config/import', auth: 'Super-Admin', summary: 'Validate, diff preview, and apply merge/replace Business JSON' },
    { group: 'Config & Theme', method: 'POST', path: '/api/v1/config/reload-json', auth: 'Super-Admin', summary: 'Safely preview and reload baseline JSON from disk with backup' },
    { group: 'Config & Theme', method: 'GET', path: '/api/v1/config/backups', auth: 'Super-Admin', summary: 'List automatic configuration backup snapshots' },
    { group: 'Config & Theme', method: 'POST', path: '/api/v1/config/backups/:id/restore', auth: 'Super-Admin', summary: 'Restore a prior BusinessConfig backup snapshot' },
    { group: 'Config & Theme', method: 'PUT', path: '/api/v1/config/theme', auth: 'Owner / Admin', summary: 'Save draft or publish storefront theme tokens with WCAG checks' },
    { group: 'Config & Theme', method: 'POST', path: '/api/v1/config/theme/reset', auth: 'Owner / Admin', summary: 'Reset storefront theme to selected or default preset' },
    { group: 'Config & Theme', method: 'PUT', path: '/api/v1/config/features/shop', auth: 'Owner / Admin', summary: 'Enable/disable shop-level optional modules (enforces platform gate)' },
    { group: 'Config & Theme', method: 'PUT', path: '/api/v1/config/features/platform', auth: 'Super-Admin', summary: 'Control platform-level module availability' },
    { group: 'Media', method: 'POST', path: '/api/v1/media/upload', auth: 'Staff+', summary: 'Upload validated JPG/PNG/WebP/SVG image to local storage or Cloudinary' },
    { group: 'Media', method: 'GET', path: '/api/v1/media/file/:filename', auth: 'Public', summary: 'Stream uploaded local media asset safely' },
    { group: 'Media', method: 'DELETE', path: '/api/v1/media/:id', auth: 'Product/Content Mgr+', summary: 'Delete media asset metadata and local file' },
    { group: 'Catalogue', method: 'GET', path: '/api/v1/catalog/products', auth: 'Public', summary: 'Search, filter, sort, and paginate published products' },
    { group: 'Catalogue', method: 'GET', path: '/api/v1/catalog/products/:slug', auth: 'Public', summary: 'Fetch product detail, variants, stock status, specs, and reviews' },
    { group: 'Catalogue', method: 'GET', path: '/api/v1/catalog/admin/products', auth: 'Shop Staff', summary: 'List all products across lifecycle states' },
    { group: 'Catalogue', method: 'POST', path: '/api/v1/catalog/admin/products', auth: 'Product Manager+', summary: 'Create product with variants, unique SKUs, initial stock & validated specs' },
    { group: 'Catalogue', method: 'PUT', path: '/api/v1/catalog/admin/products/:id', auth: 'Product Manager+', summary: 'Update existing product details, images, specs, and variants' },
    { group: 'Catalogue', method: 'GET', path: '/api/v1/catalog/admin/products/export-csv', auth: 'Product/Inv Mgr+', summary: 'Export product catalogue to CSV' },
    { group: 'Catalogue', method: 'POST', path: '/api/v1/catalog/admin/products/import-csv', auth: 'Product Manager+', summary: 'Bulk import products from CSV with duplicate SKU and row-error reporting' },
    { group: 'Catalogue', method: 'PATCH', path: '/api/v1/catalog/admin/products/:id/status', auth: 'Product Manager+', summary: 'Transition product lifecycle (publish, unpublish, archive, restore)' },
    { group: 'Catalogue', method: 'DELETE', path: '/api/v1/catalog/admin/products/:id', auth: 'Product Manager+', summary: 'Soft-archive or safely delete unreferenced product' },
    { group: 'Inventory', method: 'GET', path: '/api/v1/inventory/balances', auth: 'Shop Staff', summary: 'List SKU-level on-hand, reserved, available, and derived stock status' },
    { group: 'Inventory', method: 'POST', path: '/api/v1/inventory/adjust', auth: 'Inventory/Staff+', summary: 'Receive stock or adjust quantity with mandatory reason & audit ledger entry' },
    { group: 'Inventory', method: 'GET', path: '/api/v1/inventory/transactions', auth: 'Shop Staff', summary: 'Immutable chronological stock movement ledger' },
    { group: 'Pricing & Orders', method: 'POST', path: '/api/v1/pricing/cart-preview', auth: 'Optional', summary: 'Server-side cart pricing, active campaigns, coupon validation, and GST' },
    { group: 'Pricing & Orders', method: 'POST', path: '/api/v1/orders', auth: 'Authenticated', summary: 'Atomically reserve inventory and create Razorpay or COD order' },
    { group: 'Payments', method: 'POST', path: '/api/v1/payments/razorpay/test-authorize', auth: 'Authenticated', summary: 'Dev mock simulator (only when MOCK_INTEGRATIONS_ENABLED=true)' },
    { group: 'Payments', method: 'POST', path: '/api/v1/payments/razorpay/verify', auth: 'Authenticated', summary: 'Verify Razorpay HMAC-SHA256 payment signature before marking order paid' },
    { group: 'Payments', method: 'POST', path: '/api/v1/webhooks/razorpay', auth: 'Signed Webhook', summary: 'Verify X-Razorpay-Signature webhook and idempotently reconcile payment' },
    { group: 'Shipping', method: 'GET', path: '/api/v1/shipping/serviceability/:pincode', auth: 'Public', summary: 'Check Indian PIN code delivery serviceability and shipping mode' },
    { group: 'Admin Orders', method: 'PATCH', path: '/api/v1/admin/orders/:id/status', auth: 'Order Manager+', summary: 'Advance order lifecycle (dispatch deducts stock; cancel releases reservation; inspected return)' },
  ],
};

export async function createBackendApp(): Promise<Express> {
  await storeRepo.init();

  const app = express();
  app.set('trust proxy', 1);

  // Secure headers (without X-Frame-Options so AI Studio preview iframe works seamlessly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Strict origin-checked CORS for local dev and Vercel preview/production origins
  const allowedOrigins = new Set([
    env.frontendUrl,
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
  ]);
  if (process.env.VERCEL_URL) {
    allowedOrigins.add(`https://${process.env.VERCEL_URL}`);
  }
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && (allowedOrigins.has(origin) || origin.endsWith('.vercel.app'))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  // Raised to 10mb to safely accommodate base64-encoded 5MB image uploads
  app.use(express.json({ limit: '10mb' }));
  app.use(cookieParser());
  app.use(extractAuthOptional);

  // Serve business configuration SVG brand assets cleanly
  app.use(
    `/brand/${env.businessConfigId}`,
    express.static(path.resolve(process.cwd(), 'business-configs', env.businessConfigId, 'brand'))
  );

  // Health check & machine-readable API reference
  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      data: {
        status: 'ok',
        businessConfigId: env.businessConfigId,
        storageMode: storeRepo.getStorageMode(),
        isVercel: env.isVercel,
        timestamp: new Date().toISOString(),
      },
    });
  });

  app.get('/api/v1/docs', (_req, res) => {
    res.json({ success: true, data: API_CATALOG_SUMMARY });
  });

  // Mount versioned API v1 routers
  app.use('/api/v1/auth', authRoutes);
  app.use('/api/v1/config', configRoutes);
  app.use('/api/v1/catalog', catalogRoutes);
  app.use('/api/v1/inventory', inventoryRoutes);
  app.use('/api/v1/media', mediaRoutes);
  app.use('/api/v1', commerceRoutes);

  // 404 for unknown /api routes
  app.use('/api', (_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'ENDPOINT_NOT_FOUND', message: 'API route not found.' },
    });
  });

  app.use(errorHandler);
  return app;
}
