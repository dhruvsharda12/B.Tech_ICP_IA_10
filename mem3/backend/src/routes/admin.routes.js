import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { ROLES } from '../constants/roles.js';
import {
  adminLockTeamSchema,
  adminModerateTeamSchema,
  adminRemoveMemberSchema,
} from '../validators/moderation.validator.js';
import * as adminController from '../controllers/admin.controller.js';

const router = Router();

router.use(authenticate, requireRole(ROLES.ADMIN));

router.get('/analytics', adminController.getPlatformAnalytics);
router.get('/teams', adminController.listAllTeams);
router.patch('/teams/:teamId/lock', validate(adminLockTeamSchema), adminController.forceLockTeam);
router.patch(
  '/teams/:teamId/moderate',
  validate(adminModerateTeamSchema),
  adminController.moderateTeam
);
router.delete(
  '/teams/:teamId/members/:userId',
  validate(adminRemoveMemberSchema),
  adminController.removeMemberFromTeam
);

export default router;
