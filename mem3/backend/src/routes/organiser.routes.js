import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { ROLES } from '../constants/roles.js';
import {
  approvalSchema,
  eventIdParamSchema,
  lockEventTeamsSchema,
} from '../validators/moderation.validator.js';
import * as organiserController from '../controllers/organiser.controller.js';

const router = Router();

router.use(authenticate, requireRole(ROLES.ORGANISER, ROLES.ADMIN));

router.get(
  '/events/:eventId/stats',
  validate(eventIdParamSchema),
  organiserController.getEventStats
);
router.get(
  '/events/:eventId/teams',
  validate(eventIdParamSchema),
  organiserController.getEventTeams
);
router.patch(
  '/teams/:teamId/approval',
  validate(approvalSchema),
  organiserController.reviewTeamApproval
);
router.patch(
  '/events/:eventId/lock',
  validate(lockEventTeamsSchema),
  organiserController.setEventTeamsLock
);
router.get(
  '/events/:eventId/export-csv',
  validate(eventIdParamSchema),
  organiserController.exportEventTeamsCsv
);

export default router;
