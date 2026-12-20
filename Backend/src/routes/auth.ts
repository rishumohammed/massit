import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { validateBody } from '../middleware/validate.js';
import { createAuthRateLimiter } from '../middleware/rateLimit.js';
import type { AuthService } from '../services/authService.js';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

const logoutSchema = z.object({
  refreshToken: z.string().min(1).optional(),
});

export function createAuthRouter(
  authService: AuthService,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  const authLimiter = createAuthRateLimiter();

  router.post(
    '/login',
    authLimiter,
    validateBody(loginSchema),
    async (req, res, next) => {
      try {
        const result = await authService.login(req.body.email, req.body.password, {
          ipAddress: req.ip ?? null,
          userAgent: req.get('user-agent') ?? null,
        });
        res.json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/refresh',
    authLimiter,
    validateBody(refreshSchema),
    async (req, res, next) => {
      try {
        const result = await authService.refresh(req.body.refreshToken, {
          ipAddress: req.ip ?? null,
          userAgent: req.get('user-agent') ?? null,
        });
        res.json(result);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/logout',
    validateBody(logoutSchema),
    async (req, res, next) => {
      try {
        await authService.logout(req.body.refreshToken, req.user?.id, {
          ipAddress: req.ip ?? null,
          userAgent: req.get('user-agent') ?? null,
        });
        res.status(204).send();
      } catch (err) {
        next(err);
      }
    },
  );

  router.get('/me', authenticate, (req, res) => {
    res.json({ user: req.user });
  });

  return router;
}
