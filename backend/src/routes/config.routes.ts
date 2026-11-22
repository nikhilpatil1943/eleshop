import { Router } from 'express';
import { z } from 'zod';
import { themeTokensSchema } from '../../../shared/schemas/index.js';
import { requireRole, validateBody, type AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { storeRepo } from '../repositories/store.repository.js';
import { configService } from '../services/config.service.js';

const router = Router();

router.get('/public', async (_req, res, next) => {
  try {
    const data = await configService.getPublicConfig();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

const themeUpdateSchema = z.object({
  tokens: themeTokensSchema,
  activePresetId: z.string().optional(),
  mode: z.enum(['draft', 'publish']),
});

router.put(
  '/theme',
  requireRole('super_admin', 'owner', 'admin'),
  validateBody(themeUpdateSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await configService.updateThemeDraftOrPublish(req.body, {
        id: req.user!.sub,
        name: req.user!.name,
        role: req.user!.role,
      });
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/theme/reset',
  requireRole('super_admin', 'owner', 'admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const presetId = typeof req.body?.presetId === 'string' ? req.body.presetId : undefined;
      const result = await configService.resetThemeToPreset(presetId, {
        id: req.user!.sub,
        name: req.user!.name,
        role: req.user!.role,
      });
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/shop',
  requireRole('super_admin', 'owner', 'admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const cfg = await configService.updateShopSettings(req.body, {
        id: req.user!.sub,
        name: req.user!.name,
        role: req.user!.role,
      });
      res.json({ success: true, data: { config: cfg } });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/features/shop',
  requireRole('super_admin', 'owner', 'admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const features = await configService.updateShopFeatureFlags(req.body?.shopEnabled || {}, {
        id: req.user!.sub,
        name: req.user!.name,
        role: req.user!.role,
      });
      res.json({ success: true, data: { features } });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  '/features/platform',
  requireRole('super_admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const features = await configService.updatePlatformFeatureAvailability(
        req.body?.platformAllowed || {},
        {
          id: req.user!.sub,
          name: req.user!.name,
          role: req.user!.role,
        }
      );
      res.json({ success: true, data: { features } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/platform/reset-seed',
  requireRole('super_admin'),
  async (_req: AuthenticatedRequest, res, next) => {
    try {
      const fresh = await storeRepo.resetToBusinessConfig();
      res.json({
        success: true,
        data: {
          message: `Reloaded clean business configuration for ${fresh.businessConfig.businessName}.`,
          config: fresh.businessConfig,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
