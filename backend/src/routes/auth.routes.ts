import { Router, type Response } from 'express';
import { z } from 'zod';
import {
  addressSchema,
  changePasswordSchema,
  createStaffSchema,
  loginSchema,
  registerSchema,
  resetTempPasswordSchema,
  updateStaffSchema,
} from '../../../shared/schemas/index.js';
import type { UserRole } from '../../../shared/types/index.js';
import {
  authRateLimiter,
  requireAuth,
  requireRole,
  validateBody,
  type AuthenticatedRequest,
} from '../middleware/auth.middleware.js';
import { authService } from '../services/auth.service.js';

const router = Router();

function setSessionCookie(res: Response, token: string) {
  res.cookie('sc_session', token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 12 * 60 * 60 * 1000,
  });
}

router.get('/status', async (_req, res, next) => {
  try {
    const status = await authService.getBootstrapStatus();
    res.json({ success: true, data: status });
  } catch (err) {
    next(err);
  }
});

router.post('/bootstrap-owner', authRateLimiter(10, 60_000), validateBody(registerSchema), async (req, res, next) => {
  try {
    const result = await authService.bootstrapOwner(req.body);
    setSessionCookie(res, result.token);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post('/register', authRateLimiter(20, 60_000), validateBody(registerSchema), async (req, res, next) => {
  try {
    const result = await authService.registerCustomer(req.body);
    setSessionCookie(res, result.token);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authRateLimiter(30, 60_000), validateBody(loginSchema), async (req, res, next) => {
  try {
    const result = await authService.login(req.body);
    setSessionCookie(res, result.token);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

const googleLoginSchema = z.object({
  idToken: z.string().min(20),
});

router.post('/google', authRateLimiter(20, 60_000), validateBody(googleLoginSchema), async (req, res, next) => {
  try {
    const result = await authService.loginWithGoogleIdToken(req.body.idToken);
    setSessionCookie(res, result.token);
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', (_req, res) => {
  res.clearCookie('sc_session', {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
  });
  res.json({ success: true, data: { loggedOut: true } });
});

router.get('/me', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await authService.getUserById(req.user!.sub);
    if (!user) {
      res.status(401).json({
        success: false,
        error: { code: 'SESSION_INVALID', message: 'Session is invalid or account is deactivated.' },
      });
      return;
    }
    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/change-password',
  requireAuth,
  validateBody(changePasswordSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = await authService.changePassword(req.user!.sub, req.body);
      res.json({ success: true, data: { user } });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/addresses', requireAuth, validateBody(addressSchema), async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await authService.addAddress(req.user!.sub, req.body);
    res.status(201).json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});

router.post('/wishlist/:productId', requireAuth, async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await authService.toggleWishlist(req.user!.sub, String(req.params.productId));
    res.json({ success: true, data: { user } });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/staff',
  requireRole('super_admin', 'owner', 'admin'),
  validateBody(createStaffSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = await authService.createStaffAccount(
        req.body as {
          name: string;
          username?: string;
          email: string;
          password: string;
          role: UserRole;
          phone?: string;
          mustChangePassword?: boolean;
        },
        { id: req.user!.sub, name: req.user!.name, role: req.user!.role }
      );
      res.status(201).json({ success: true, data: { user } });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/staff/:id',
  requireRole('super_admin', 'owner', 'admin'),
  validateBody(updateStaffSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = await authService.updateStaffAccount(
        String(req.params.id),
        req.body as { name?: string; role?: UserRole; isActive?: boolean; phone?: string },
        { id: req.user!.sub, name: req.user!.name, role: req.user!.role }
      );
      res.json({ success: true, data: { user } });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/staff/:id/reset-password',
  requireRole('super_admin', 'owner', 'admin'),
  validateBody(resetTempPasswordSchema),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const user = await authService.issueTemporaryPassword(
        String(req.params.id),
        req.body.temporaryPassword,
        { id: req.user!.sub, name: req.user!.name, role: req.user!.role }
      );
      res.json({ success: true, data: { user } });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
