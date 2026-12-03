import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import { inviteIdParamSchema, sendInviteSchema } from '../validators/invite.validator.js';
import { teamIdParamSchema } from '../validators/team.validator.js';
import * as inviteController from '../controllers/invite.controller.js';

const router = Router();

router.use(authenticate);

router.post('/', validate(sendInviteSchema), inviteController.sendInvite);
router.get('/incoming', inviteController.listIncomingInvites);
router.get('/team/:teamId', validate(teamIdParamSchema), inviteController.listTeamInvites);
router.post('/:inviteId/accept', validate(inviteIdParamSchema), inviteController.acceptInvite);
router.post('/:inviteId/decline', validate(inviteIdParamSchema), inviteController.declineInvite);
router.delete('/:inviteId', validate(inviteIdParamSchema), inviteController.cancelInvite);

export default router;
