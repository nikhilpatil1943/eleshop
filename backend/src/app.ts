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

export const API_CATALOG_SUMMARY = {
  service: 'Sarwadnya Commerce Platform REST API',
  version: 'v1',
  basePath: '/api/v1',
  authentication: 'Bearer JWT (Authorization: Bearer <token>) or HttpOnly session cookie',
  endpoints: [
    { group: 'Auth', method: 'GET', path: '/api/v1/auth/status', auth: 'Public', summary: 'Check first-run owner claim status and login methods' },
    { group: 'Auth', method: 'POST', path: '/api/v1/auth/bootstrap-owner', auth: 'One-Time Public', summary: 'Claim initial super_admin/owner account when none exists' },
    { group: 'Auth', method: 'POST', path: '/api/v1/auth/register', auth: 'Public', summary: 'Register a customer account with email & password' },
    { group: 'Auth', method: 'POST', path: '/api/v1/auth/login', auth: 'Public', summary: 'Sign in with email & password and issue JWT session' },
    { group: 'Auth', method: 'GET', path: '/api/v1/auth/me', auth: 'Authenticated', summary: 'Return authenticated user profile, addresses, and wishlist' },
    { group: 'Auth', method: 'POST', path: '/api/v1/auth/staff', auth: 'Owner / Super-Admin', summary: 'Create role-scoped shop staff account' },
    { group: 'Config & Theme', method: 'GET', path: '/api/v1/config/public', auth: 'Public', summary: 'Load active business config, theme tokens, sections, feature flags' },
    { group: 'Config & Theme', method: 'PUT', path: '/api/v1/config/theme', auth: 'Owner / Admin', summary: 'Save draft or publish storefront theme tokens with WCAG checks' },
    { group: 'Config & Theme', method: 'POST', path: '/api/v1/config/theme/reset', auth: 'Owner / Admin', summary: 'Reset storefront theme to selected or default preset' },
    { group: 'Config & Theme', method: 'PUT', path: '/api/v1/config/features/shop', auth: 'Owner / Admin', summary: 'Enable/disable shop-level optional modules (enforces platform gate)' },
    { group: 'Config & Theme', method: 'PUT', path: '/api/v1/config/features/platform', auth: 'Super-Admin', summary: 'Control platform-level module availability' },
    { group: 'Catalogue', method: 'GET', path: '/api/v1/catalog/products', auth: 'Public', summary: 'Search, filter, sort, and paginate published products' },
    { group: 'Catalogue', method: 'GET', path: '/api/v1/catalog/products/:slug', auth: 'Public', summary: 'Fetch product detail, variants, stock status, specs, and reviews' },
    { group: 'Catalogue', method: 'GET', path: '/api/v1/catalog/admin/products', auth: 'Shop Staff', summary: 'List all products across lifecycle states (Draft/Published/Archived)' },
    { group: 'Catalogue', method: 'POST', path: '/api/v1/catalog/admin/products', auth: 'Product Manager+', summary: 'Create product with variants, unique SKUs, initial stock & validated specs' },
    { group: 'Catalogue', method: 'PATCH', path: '/api/v1/catalog/admin/products/:id/status', auth: 'Product Manager+', summary: 'Transition product lifecycle (publish, unpublish, archive, restore)' },
    { group: 'Catalogue', method: 'DELETE', path: '/api/v1/catalog/admin/products/:id', auth: 'Product Manager+', summary: 'Soft-archive or safely delete unreferenced product' },
    { group: 'Inventory', method: 'GET', path: '/api/v1/inventory/balances', auth: 'Shop Staff', summary: 'List SKU-level on-hand, reserved, available, and derived stock status' },
    { group: 'Inventory', method: 'POST', path: '/api/v1/inventory/adjust', auth: 'Staff+', summary: 'Receive stock or adjust quantity with mandatory reason & audit ledger entry' },
    { group: 'Inventory', method: 'GET', path: '/api/v1/inventory/transactions', auth: 'Shop Staff', summary: 'Immutable chronological stock movement ledger' },
    { group: 'Pricing & Orders', method: 'POST', path: '/api/v1/pricing/cart-preview', auth: 'Optional', summary: 'Server-side cart pricing, active campaigns, coupon validation, and GST' },
    { group: 'Pricing & Orders', method: 'POST', path: '/api/v1/orders', auth: 'Authenticated', summary: 'Atomically reserve inventory and create Razorpay Test or COD order' },
    { group: 'Payments', method: 'POST', path: '/api/v1/payments/razorpay/test-authorize', auth: 'Authenticated', summary: 'Simulate Razorpay Test Mode UPI/Card/Netbanking approval or failure' },
    { group: 'Payments', method: 'POST', path: '/api/v1/payments/razorpay/verify', auth: 'Authenticated', summary: 'Verify Razorpay HMAC-SHA256 payment signature before marking order paid' },
    { group: 'Shipping', method: 'GET', path: '/api/v1/shipping/serviceability/:pincode', auth: 'Public', summary: 'Check Indian PIN code delivery serviceability and shipping estimate' },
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

  // Strict origin-checked CORS for separate frontend/backend local development
  const allowedOrigins = new Set([
    env.frontendUrl,
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
  ]);
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowedOrigins.has(origin)) {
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

  app.use(express.json({ limit: '2mb' }));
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
