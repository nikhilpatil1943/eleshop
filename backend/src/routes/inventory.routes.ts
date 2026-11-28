import { Router } from 'express';
import { z } from 'zod';
import { stockAdjustSchema } from '../../../shared/schemas/index.js';
import { requireRole, validateBody, type AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { storeRepo } from '../repositories/store.repository.js';
import {
  adjustStockInState,
  deriveAvailableQuantity,
  deriveStockStatus,
  expireStaleReservationsInState,
} from '../services/inventory.service.js';
import { AppError } from '../services/errors.js';

const router = Router();

router.get(
  '/balances',
  requireRole('super_admin', 'owner', 'admin', 'product_manager', 'inventory_manager', 'order_manager', 'staff'),
  async (req, res, next) => {
    try {
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const filterStatus = typeof req.query.status === 'string' ? req.query.status : 'all';

      const items = await storeRepo.mutate((state) => {
        expireStaleReservationsInState(state);
        return state.inventoryBalances
          .map((bal) => {
            const product = state.products.find((p) => p.id === bal.productId);
            const variant = product?.variants.find((v) => v.id === bal.variantId);
            const available = deriveAvailableQuantity(bal);
            const stockStatus = deriveStockStatus(bal);
            return {
              ...bal,
              available,
              stockStatus,
              productName: product?.name || bal.sku,
              productStatus: product?.status || 'draft',
              variantLabel: variant?.label || '',
              categorySlug: product?.categorySlug || '',
            };
          })
          .filter((row) => (filterStatus === 'all' ? true : row.stockStatus === filterStatus))
          .filter((row) =>
            !search
              ? true
              : row.sku.toLowerCase().includes(search) ||
                row.productName.toLowerCase().includes(search) ||
                row.variantLabel.toLowerCase().includes(search)
          );
      });

      res.json({ success: true, data: { items } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/adjust',
  requireRole('super_admin', 'owner', 'admin', 'product_manager', 'inventory_manager', 'staff'),
  validateBody(stockAdjustSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await storeRepo.mutate((state) =>
        adjustStockInState(state, req.body, { id: req.user!.sub, name: req.user!.name })
      );
      res.json({
        success: true,
        data: {
          ...result,
          available: deriveAvailableQuantity(result.balance),
          stockStatus: deriveStockStatus(result.balance),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

const thresholdSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().min(1),
  lowStockThreshold: z.number().int().min(0).max(500),
});

router.patch(
  '/threshold',
  requireRole('super_admin', 'owner', 'admin', 'product_manager', 'inventory_manager'),
  validateBody(thresholdSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const balance = await storeRepo.mutate((state) => {
        const bal = state.inventoryBalances.find(
          (b) => b.productId === req.body.productId && b.variantId === req.body.variantId
        );
        if (!bal) throw new AppError(404, 'INVENTORY_NOT_FOUND', 'Inventory balance not found.');
        bal.lowStockThreshold = req.body.lowStockThreshold;
        bal.updatedAt = new Date().toISOString();
        return bal;
      });
      res.json({
        success: true,
        data: {
          balance,
          available: deriveAvailableQuantity(balance),
          stockStatus: deriveStockStatus(balance),
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/transactions',
  requireRole('super_admin', 'owner', 'admin', 'product_manager', 'inventory_manager', 'order_manager', 'staff'),
  async (req, res, next) => {
    try {
      const sku = typeof req.query.sku === 'string' ? req.query.sku.trim().toLowerCase() : '';
      const limit = Math.min(200, Math.max(1, Number(req.query.limit || 80)));

      const transactions = await storeRepo.read((state) =>
        state.inventoryTransactions
          .filter((t) => (!sku ? true : t.sku.toLowerCase().includes(sku)))
          .slice(0, limit)
      );
      res.json({ success: true, data: { transactions } });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/reservations',
  requireRole('super_admin', 'owner', 'admin', 'inventory_manager', 'order_manager', 'staff'),
  async (_req, res, next) => {
    try {
      const reservations = await storeRepo.mutate((state) => {
        expireStaleReservationsInState(state);
        return state.inventoryReservations.slice(0, 100);
      });
      res.json({ success: true, data: { reservations } });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
