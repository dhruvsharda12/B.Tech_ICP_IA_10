import { Router } from 'express';
import { env } from '../config/env.js';
import healthRoutes from './health.routes.js';
import devAuthRoutes from './devAuth.routes.js';
import teamRoutes from './team.routes.js';
import inviteRoutes from './invite.routes.js';
import joinRequestRoutes from './joinRequest.routes.js';
import organiserRoutes from './organiser.routes.js';
import adminRoutes from './admin.routes.js';

/**
 * Creates the Member 3 API router.
 * Can be mounted directly into the main TeamUp Express app (e.g., app.use('/api/v1', createMember3Router())).
 */
export function createMember3Router() {
  const router = Router();

  router.use('/health', healthRoutes);
  router.use('/teams', teamRoutes);
  router.use('/invites', inviteRoutes);
  router.use('/join-requests', joinRequestRoutes);
  router.use('/organiser', organiserRoutes);
  router.use('/admin', adminRoutes);

  // Strictly isolated: never mounted in production
  if (env.NODE_ENV !== 'production' && env.ENABLE_DEV_AUTH) {
    router.use('/dev-auth', devAuthRoutes);
  }

  return router;
}
