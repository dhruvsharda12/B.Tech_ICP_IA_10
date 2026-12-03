import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { validateBody } from '../../middleware/validate.js';
import { TEAM_ROLES } from '../../shared/constants/index.js';
import { idSchema, parse } from '../../shared/utils/validation.js';

const sendInviteSchema = z.object({
  userId: idSchema,
  role: z.enum(TEAM_ROLES).optional(),
}).strict();

const respondSchema = z.object({
  action: z.enum(['ACCEPT', 'DECLINE']),
}).strict();

const requestJoinSchema = z.object({
  role: z.enum(TEAM_ROLES).optional(),
}).strict();

export function createInvitesRoutes({ invitesService, requireAuth }) {
  const router = Router();

  router.get(
    '/invites/mine',
    requireAuth,
    asyncHandler(async (req, res) => {
      const items = await invitesService.listMyInvites(req.identity.id);
      res.json({ success: true, data: { items } });
    }),
  );

  router.post(
    '/teams/:id/invites',
    requireAuth,
    validateBody(sendInviteSchema),
    asyncHandler(async (req, res) => {
      const invite = await invitesService.sendInvite(
        req.identity.id,
        parse(idSchema, req.params.id),
        req.body,
      );
      res.status(201).json({ success: true, data: { invite }, message: 'Invitation sent' });
    }),
  );

  router.post(
    '/invites/:id/respond',
    requireAuth,
    validateBody(respondSchema),
    asyncHandler(async (req, res) => {
      const data = await invitesService.respondInvite(
        parse(idSchema, req.params.id),
        req.identity.id,
        req.body.action,
      );
      res.json({ success: true, data });
    }),
  );

  router.post(
    '/teams/:id/requests',
    requireAuth,
    validateBody(requestJoinSchema),
    asyncHandler(async (req, res) => {
      const request = await invitesService.requestToJoin(
        req.identity.id,
        parse(idSchema, req.params.id),
        req.body,
      );
      res.status(201).json({ success: true, data: { request }, message: 'Join request sent' });
    }),
  );

  router.post(
    '/requests/:id/respond',
    requireAuth,
    validateBody(respondSchema),
    asyncHandler(async (req, res) => {
      const data = await invitesService.respondJoinRequest(
        parse(idSchema, req.params.id),
        req.identity.id,
        req.body.action,
      );
      res.json({ success: true, data });
    }),
  );

  return router;
}
