import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { validateBody } from '../../middleware/validate.js';

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(160),
  password: z.string().min(6).max(128),
  role: z.enum(['BUILDER', 'ORGANISER']).default('BUILDER'),
  username: z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9_-]+$/).optional(),
}).strict();

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
}).strict();

export function createAuthRoutes({ authService, requireAuth, authLimiter }) {
  const router = Router();
  const limitMiddleware = authLimiter ? [authLimiter] : [];

  router.post(
    '/auth/register',
    ...limitMiddleware,
    validateBody(registerSchema),
    asyncHandler(async (req, res) => {
      const data = await authService.register(req.body);
      res.status(201).json({ success: true, data, message: 'Account created' });
    }),
  );

  router.post(
    '/auth/login',
    ...limitMiddleware,
    validateBody(loginSchema),
    asyncHandler(async (req, res) => {
      const data = await authService.login(req.body);
      res.json({ success: true, data });
    }),
  );

  router.post('/auth/logout', (_req, res) => {
    res.json({ success: true, data: { loggedOut: true } });
  });

  router.get(
    '/auth/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      const user = await authService.me(req.identity.id);
      res.json({ success: true, data: { user } });
    }),
  );

  return router;
}
