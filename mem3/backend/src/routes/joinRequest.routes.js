import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware.js';
import { validate } from '../middleware/validate.middleware.js';
import {
  createJoinRequestSchema,
  requestIdParamSchema,
} from '../validators/joinRequest.validator.js';
import { teamIdParamSchema } from '../validators/team.validator.js';
import * as joinRequestController from '../controllers/joinRequest.controller.js';

const router = Router();

router.use(authenticate);

router.post('/', validate(createJoinRequestSchema), joinRequestController.createJoinRequest);
router.get('/my', joinRequestController.listMyJoinRequests);
router.get('/team/:teamId', validate(teamIdParamSchema), joinRequestController.listTeamJoinRequests);
router.post(
  '/:requestId/approve',
  validate(requestIdParamSchema),
  joinRequestController.approveJoinRequest
);
router.post(
  '/:requestId/reject',
  validate(requestIdParamSchema),
  joinRequestController.rejectJoinRequest
);
router.delete(
  '/:requestId',
  validate(requestIdParamSchema),
  joinRequestController.withdrawJoinRequest
);

export default router;
