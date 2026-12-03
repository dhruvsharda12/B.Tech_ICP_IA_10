import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/role.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { ROLES } from '../constants/roles.js';
import {
  createTeamSchema,
  teamIdParamSchema,
  transferCaptainSchema,
  updateTeamSchema,
} from '../validators/team.validator.js';
import * as teamController from '../controllers/team.controller.js';

const router = Router();

router.use(authenticate);

router.get('/events', teamController.listEvents);
router.get('/participants', teamController.listParticipants);
router.get('/my', teamController.getMyTeams);
router.get('/', teamController.listTeams);
router.post(
  '/',
  requireRole(ROLES.PARTICIPANT, ROLES.ADMIN),
  validate(createTeamSchema),
  teamController.createTeam
);
router.get('/:teamId', validate(teamIdParamSchema), teamController.getTeamById);
router.patch('/:teamId', validate(updateTeamSchema), teamController.updateTeam);
router.post(
  '/:teamId/transfer-captain',
  validate(transferCaptainSchema),
  teamController.transferCaptaincy
);
router.post('/:teamId/leave', validate(teamIdParamSchema), teamController.leaveTeam);
router.delete('/:teamId', validate(teamIdParamSchema), teamController.disbandTeam);

export default router;
