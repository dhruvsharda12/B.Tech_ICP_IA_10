import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { validateBody } from '../../middleware/validate.js';
import { TEAM_ROLES } from '../../shared/constants/index.js';
import { idSchema, parse } from '../../shared/utils/validation.js';

const createTeamSchema = z.object({
  eventId: idSchema,
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(400).optional(),
  role: z.enum(TEAM_ROLES),
  maxSize: z.number().int().min(2).max(10).optional(),
  openRoles: z.array(z.enum(TEAM_ROLES)).max(8).default([]),
}).strict();

const openRolesSchema = z.object({
  openRoles: z.array(z.enum(TEAM_ROLES)).max(8),
}).strict();

const transferSchema = z.object({
  newCaptainId: idSchema,
}).strict();

export function createTeamsRoutes({ teamsService, requireAuth }) {
  const router = Router();

  router.get(
    '/teams/my',
    requireAuth,
    asyncHandler(async (req, res) => {
      const items = await teamsService.listMyTeams(req.identity.id);
      res.json({ success: true, data: { items } });
    }),
  );

  router.post(
    '/teams',
    requireAuth,
    validateBody(createTeamSchema),
    asyncHandler(async (req, res) => {
      const team = await teamsService.createTeam(req.identity.id, req.body);
      res.status(201).json({ success: true, data: { team }, message: 'Team created' });
    }),
  );

  router.get(
    '/teams/:id',
    requireAuth,
    asyncHandler(async (req, res) => {
      const team = await teamsService.getTeam(parse(idSchema, req.params.id), req.identity.id);
      res.json({ success: true, data: { team } });
    }),
  );

  router.patch(
    '/teams/:id/open-roles',
    requireAuth,
    validateBody(openRolesSchema),
    asyncHandler(async (req, res) => {
      const team = await teamsService.updateOpenRoles(
        parse(idSchema, req.params.id),
        req.identity.id,
        req.body.openRoles,
      );
      res.json({ success: true, data: { team } });
    }),
  );

  router.post(
    '/teams/:id/leave',
    requireAuth,
    asyncHandler(async (req, res) => {
      const data = await teamsService.leaveTeam(parse(idSchema, req.params.id), req.identity.id);
      res.json({ success: true, data });
    }),
  );

  router.post(
    '/teams/:id/transfer-captain',
    requireAuth,
    validateBody(transferSchema),
    asyncHandler(async (req, res) => {
      const team = await teamsService.transferCaptain(
        parse(idSchema, req.params.id),
        req.identity.id,
        req.body.newCaptainId,
      );
      res.json({ success: true, data: { team } });
    }),
  );

  return router;
}
