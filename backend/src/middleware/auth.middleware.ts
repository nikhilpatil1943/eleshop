import type { NextFunction, Request, Response } from 'express';
import type { ZodSchema } from 'zod';
import type { FeatureKey, UserRole } from '../../../shared/types/index.js';
import { env } from '../config/env.js';
import { storeRepo } from '../repositories/store.repository.js';
import { AppError } from '../services/errors.js';
import { sanitizeInput, verifyJwt, type JwtPayload } from '../utils/crypto.js';

export interface AuthenticatedRequest extends Request {
  user?: JwtPayload;
}

export function extractAuthOptional(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  let token: string | null = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (req.cookies?.sc_session) {
    token = String(req.cookies.sc_session);
  }

  if (token) {
    const verified = verifyJwt(token, env.jwtSecret);
    if (verified) {
      req.user = verified;
    }
  }
  next();
}

export function requireAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required. Please sign in.'));
    return;
  }
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(
        new AppError(
          403,
          'INSUFFICIENT_ROLE',
          `Access denied. Required role: ${roles.join(' or ')}.`
        )
      );
      return;
    }
    next();
  };
}

export function requireFeatureEnabled(featureKey: FeatureKey) {
  return (_req: Request, _res: Response, next: NextFunction): void => {
    try {
      const features = storeRepo.getState().businessConfig.features;
      if (!features.platformAllowed[featureKey] || !features.shopEnabled[featureKey]) {
        next(
          new AppError(
            403,
            'FEATURE_DISABLED',
            `The "${featureKey}" module is currently disabled for this storefront.`
          )
        );
        return;
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export function validateBody<T>(schema: ZodSchema<T>) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const cleaned = sanitizeInput(req.body);
    const parsed = schema.safeParse(cleaned);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      next(
        new AppError(
          400,
          'VALIDATION_ERROR',
          firstIssue ? `${firstIssue.path.join('.') || 'Input'}: ${firstIssue.message}` : 'Invalid request payload.',
          parsed.error.issues
        )
      );
      return;
    }
    req.body = parsed.data;
    next();
  };
}

/**
 * Simple sliding-window in-memory rate limiter for auth endpoints.
 */
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export function authRateLimiter(maxRequests = 40, windowMs = 60_000) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const ip = req.ip || req.socket.remoteAddress || 'local';
    const key = `${ip}:${req.path}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);

    if (!bucket || now > bucket.resetAt) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }

    if (bucket.count >= maxRequests) {
      next(new AppError(429, 'RATE_LIMITED', 'Too many authentication attempts. Please wait a minute and try again.'));
      return;
    }

    bucket.count += 1;
    next();
  };
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }

  console.error('[API Error]', err);
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected server error occurred.',
    },
  });
}
