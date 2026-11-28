import { Router } from 'express';
import { z } from 'zod';
import { productCreateSchema } from '../../../shared/schemas/index.js';
import type { ProductLifecycleStatus, StockAvailabilityStatus } from '../../../shared/types/index.js';
import { requireRole, validateBody, type AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { storeRepo } from '../repositories/store.repository.js';
import { catalogService } from '../services/catalog.service.js';
import { AppError } from '../services/errors.js';
import { generateId, slugify } from '../utils/crypto.js';

const router = Router();

// Public product listing with search, category/brand/price/stock filters, sorting & pagination
router.get('/products', async (req, res, next) => {
  try {
    const q = req.query;
    const data = await catalogService.listPublicProducts({
      search: typeof q.search === 'string' ? q.search : undefined,
      category: typeof q.category === 'string' ? q.category : undefined,
      brand: typeof q.brand === 'string' ? q.brand : undefined,
      minPricePaise: q.minPricePaise ? Number(q.minPricePaise) : undefined,
      maxPricePaise: q.maxPricePaise ? Number(q.maxPricePaise) : undefined,
      availability: q.availability === 'in_stock' ? 'in_stock' : 'all',
      featured: q.featured === 'true',
      deals: q.deals === 'true',
      sort:
        q.sort === 'price_asc' || q.sort === 'price_desc' || q.sort === 'newest'
          ? q.sort
          : 'featured',
      page: q.page ? Number(q.page) : 1,
      limit: q.limit ? Number(q.limit) : 24,
    });
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/products/:slugOrId', async (req, res, next) => {
  try {
    const data = await catalogService.getPublicProductBySlug(String(req.params.slugOrId));
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/categories', async (_req, res, next) => {
  try {
    const categories = await storeRepo.read((s) =>
      [...s.categories].sort((a, b) => a.order - b.order)
    );
    res.json({ success: true, data: { categories } });
  } catch (err) {
    next(err);
  }
});

router.get('/brands', async (_req, res, next) => {
  try {
    const brands = await storeRepo.read((s) => s.brands);
    res.json({ success: true, data: { brands } });
  } catch (err) {
    next(err);
  }
});

router.get('/form-templates', async (_req, res, next) => {
  try {
    const templates = await storeRepo.read((s) => s.formTemplates);
    res.json({ success: true, data: { templates } });
  } catch (err) {
    next(err);
  }
});

// Admin Catalogue Endpoints
router.get(
  '/admin/products',
  requireRole('super_admin', 'owner', 'admin', 'product_manager', 'inventory_manager', 'content_manager', 'staff'),
  async (req, res, next) => {
    try {
      const q = req.query;
      const items = await catalogService.listAdminProducts({
        search: typeof q.search === 'string' ? q.search : undefined,
        category: typeof q.category === 'string' ? q.category : undefined,
        brand: typeof q.brand === 'string' ? q.brand : undefined,
        status: (typeof q.status === 'string' ? q.status : 'all') as ProductLifecycleStatus | 'all',
        stockStatus: (typeof q.stockStatus === 'string' ? q.stockStatus : 'all') as
          | StockAvailabilityStatus
          | 'all',
      });
      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/admin/products',
  requireRole('super_admin', 'owner', 'admin', 'product_manager'),
  validateBody(productCreateSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const product = await catalogService.createProduct(req.body, {
        id: req.user!.sub,
        name: req.user!.name,
        role: req.user!.role,
      });
      res.status(201).json({ success: true, data: { product } });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/admin/products/:id',
  requireRole('super_admin', 'owner', 'admin', 'product_manager'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const product = await catalogService.updateProduct(String(req.params.id), req.body, {
        id: req.user!.sub,
        name: req.user!.name,
        role: req.user!.role,
      });
      res.json({ success: true, data: { product } });
    } catch (err) {
      next(err);
    }
  }
);

const statusSchema = z.object({
  status: z.enum(['draft', 'published', 'unpublished', 'archived', 'discontinued']),
});

router.patch(
  '/admin/products/:id/status',
  requireRole('super_admin', 'owner', 'admin', 'product_manager'),
  validateBody(statusSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const product = await catalogService.updateProductStatus(
        String(req.params.id),
        req.body.status,
        { id: req.user!.sub, name: req.user!.name, role: req.user!.role }
      );
      res.json({ success: true, data: { product } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/admin/products/:id/duplicate',
  requireRole('super_admin', 'owner', 'admin', 'product_manager'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const product = await catalogService.duplicateProduct(String(req.params.id), {
        id: req.user!.sub,
        name: req.user!.name,
        role: req.user!.role,
      });
      res.status(201).json({ success: true, data: { product } });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/admin/products/:id',
  requireRole('super_admin', 'owner', 'admin', 'product_manager'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const permanent = req.query.permanent === 'true';
      const result = await catalogService.deleteOrArchiveProduct(
        String(req.params.id),
        permanent,
        { id: req.user!.sub, name: req.user!.name, role: req.user!.role }
      );
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

const bulkStatusSchema = z.object({
  productIds: z.array(z.string().min(1)).min(1),
  status: z.enum(['draft', 'published', 'unpublished', 'archived', 'discontinued']),
});

router.post(
  '/admin/products/bulk-status',
  requireRole('super_admin', 'owner', 'admin', 'product_manager'),
  validateBody(bulkStatusSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const updated: string[] = [];
      for (const pid of req.body.productIds) {
        await catalogService.updateProductStatus(pid, req.body.status, {
          id: req.user!.sub,
          name: req.user!.name,
          role: req.user!.role,
        });
        updated.push(pid);
      }
      res.json({ success: true, data: { updatedCount: updated.length, status: req.body.status } });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/admin/products/export-csv',
  requireRole('super_admin', 'owner', 'admin', 'product_manager', 'inventory_manager'),
  async (_req, res, next) => {
    try {
      const csv = await catalogService.exportProductsCsv();
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="sarwadnya-products.csv"');
      res.send(csv);
    } catch (err) {
      next(err);
    }
  }
);

const importCsvSchema = z.object({
  csvText: z.string().min(10, 'CSV text is required').max(2_000_000),
});

router.post(
  '/admin/products/import-csv',
  requireRole('super_admin', 'owner', 'admin', 'product_manager'),
  validateBody(importCsvSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await catalogService.importProductsCsv(req.body.csvText, {
        id: req.user!.sub,
        name: req.user!.name,
        role: req.user!.role,
      });
      res.status(201).json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

// Category & Brand creation
router.post(
  '/admin/categories',
  requireRole('super_admin', 'owner', 'admin', 'product_manager'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const name = String(req.body?.name || '').trim();
      if (name.length < 2) throw new AppError(400, 'INVALID_NAME', 'Category name must be at least 2 characters.');
      const slug = slugify(req.body?.slug || name);
      const category = await storeRepo.mutate((state) => {
        if (state.categories.some((c) => c.slug === slug)) {
          throw new AppError(409, 'DUPLICATE_CATEGORY', `Category "${slug}" already exists.`);
        }
        const item = {
          id: generateId('cat'),
          name,
          slug,
          description: String(req.body?.description || ''),
          imageUrl: String(req.body?.imageUrl || '/src/assets/images/product_pc_components_1795331326162.jpg'),
          active: true,
          order: state.categories.length + 1,
        };
        state.categories.push(item);
        return item;
      });
      res.status(201).json({ success: true, data: { category } });
    } catch (err) {
      next(err);
    }
  }
);

// Dynamic Form Template field management
router.put(
  '/admin/form-templates/:id',
  requireRole('super_admin', 'owner', 'admin', 'product_manager'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const template = await storeRepo.mutate((state) => {
        const tpl = state.formTemplates.find((t) => t.id === String(req.params.id));
        if (!tpl) throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Form template not found.');
        if (Array.isArray(req.body?.fields)) {
          tpl.fields = req.body.fields;
          tpl.schemaVersion += 1;
          tpl.updatedAt = new Date().toISOString();
        }
        return tpl;
      });
      res.json({ success: true, data: { template } });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
