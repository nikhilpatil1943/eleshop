import { Router } from 'express';
import { mediaUploadSchema } from '../../../shared/schemas/index.js';
import { requireRole, validateBody, type AuthenticatedRequest } from '../middleware/auth.middleware.js';
import { mediaService } from '../services/media.service.js';

const router = Router();

router.get(
  '/',
  requireRole('super_admin', 'owner', 'admin', 'product_manager', 'content_manager', 'staff'),
  async (_req, res, next) => {
    try {
      const assets = await mediaService.listAssets();
      res.json({ success: true, data: { assets } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/upload',
  requireRole('super_admin', 'owner', 'admin', 'product_manager', 'content_manager'),
  validateBody(mediaUploadSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const asset = await mediaService.uploadImage(req.body, {
        id: req.user!.sub,
        name: req.user!.name,
        role: req.user!.role,
      });
      res.status(201).json({ success: true, data: { asset } });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  '/:id',
  requireRole('super_admin', 'owner', 'admin', 'product_manager', 'content_manager'),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const result = await mediaService.deleteAsset(String(req.params.id), {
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

/**
 * Public safe file serving for local uploaded images (JPG, PNG, WebP, safe SVG).
 */
router.get('/file/:filename', (req, res, next) => {
  try {
    const { filePath, mimeType } = mediaService.resolveLocalFileForServing(
      String(req.params.filename)
    );
    res.setHeader('Content-Type', mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(filePath);
  } catch (err) {
    next(err);
  }
});

export default router;
