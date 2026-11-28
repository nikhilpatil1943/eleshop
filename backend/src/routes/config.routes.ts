import { Router } from 'express';
import { z } from 'zod';
import { configImportSchema, themeTokensSchema } from '../../../shared/schemas/index.js';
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

router.get(
  '/integrations',
  requireRole('super_admin', 'owner', 'admin'),
  async (_req, res, next) => {
    try {
      const data = await configService.getIntegrationStatus();
      res.json({ success: true, data });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/export',
  requireRole('super_admin'),
  async (_req, res, next) => {
    try {
      const config = await configService.exportSanitizedConfig();
      res.json({ success: true, data: { config } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/import',
  requireRole('super_admin'),
  validateBody(configImportSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await configService.importConfigJson(req.body, {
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
  '/reload-json',
  requireRole('super_admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const confirm = Boolean(req.body?.confirm);
      const result = await configService.reloadBaselineJson(
        { confirm },
        {
          id: req.user!.sub,
          name: req.user!.name,
          role: req.user!.role,
        }
      );
      res.json({ success: true, data: result });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/backups',
  requireRole('super_admin'),
  async (_req, res, next) => {
    try {
      const backups = await configService.listBackups();
      res.json({ success: true, data: { backups } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/backups/:id/restore',
  requireRole('super_admin'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await configService.restoreBackup(String(req.params.id), {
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

const themeUpdateSchema = z.object({
  tokens: themeTokensSchema,
  activePresetId: z.string().optional(),
  mode: z.enum(['draft', 'publish']),
});

router.put(
  '/theme',
  requireRole('super_admin', 'owner', 'admin', 'content_manager'),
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
  requireRole('super_admin', 'owner', 'admin', 'content_manager'),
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
  requireRole('super_admin', 'owner', 'admin', 'content_manager'),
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
