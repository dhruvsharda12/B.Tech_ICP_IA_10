import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { requireRole } from '../../middleware/role.js';
import { validateBody, validateQuery } from '../../middleware/validate.js';
import { TEAM_ROLES } from '../../shared/constants/index.js';
import { idSchema, parse } from '../../shared/utils/validation.js';

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().trim().max(80).optional(),
}).strict();

const createEventSchema = z.object({
  name: z.string().trim().min(3).max(140),
  description: z.string().trim().max(1000).optional(),
  startAt: z.coerce.date(),
  endAt: z.coerce.date(),
  teamDeadline: z.coerce.date(),
  teamMin: z.number().int().min(1).max(10).default(2),
  teamMax: z.number().int().min(2).max(10).default(4),
  themes: z.array(z.string().trim().min(1).max(40)).max(10).default([]),
  location: z.string().trim().max(120).optional(),
}).strict();

const joinEventSchema = z.object({
  needs: z.array(z.enum(TEAM_ROLES)).max(8).default([]),
  mode: z.enum(['IN_PERSON', 'REMOTE', 'HYBRID']).default('HYBRID'),
  demoReviewAllowed: z.boolean().optional(),
}).strict();

export function createEventsRoutes({ eventsService, requireAuth, optionalAuth }) {
  const router = Router();

  router.get(
    '/events',
    optionalAuth,
    validateQuery(listQuerySchema),
    asyncHandler(async (req, res) => {
      const data = await eventsService.listEvents(req.identity?.id, req.validatedQuery);
      res.json({ success: true, data });
    }),
  );

  router.get(
    '/events/:id',
    optionalAuth,
    asyncHandler(async (req, res) => {
      const event = await eventsService.getEvent(parse(idSchema, req.params.id), req.identity?.id);
      res.json({ success: true, data: { event } });
    }),
  );

  router.post(
    '/events',
    requireAuth,
    requireRole('ORGANISER', 'ADMIN'),
    validateBody(createEventSchema),
    asyncHandler(async (req, res) => {
      const event = await eventsService.createEvent(req.identity.id, req.body);
      res.status(201).json({ success: true, data: { event }, message: 'Hackathon created' });
    }),
  );

  router.post(
    '/events/:id/join',
    requireAuth,
    requireRole('BUILDER'),
    validateBody(joinEventSchema),
    asyncHandler(async (req, res) => {
      const event = await eventsService.joinEvent(parse(idSchema, req.params.id), req.identity.id, req.body);
      res.json({ success: true, data: { event }, message: event.joined ? 'Preferences updated' : 'Join request submitted' });
    }),
  );

  router.post(
    '/events/:id/leave',
    requireAuth,
    asyncHandler(async (req, res) => {
      const event = await eventsService.leaveEvent(parse(idSchema, req.params.id), req.identity.id);
      res.json({ success: true, data: { event }, message: 'Left hackathon' });
    }),
  );

  router.get('/org/events/:id/join-requests', requireAuth, requireRole('ORGANISER', 'ADMIN'),
    asyncHandler(async (req, res) => {
      const items = await eventsService.listJoinRequests(parse(idSchema, req.params.id), req.identity);
      res.json({ success: true, data: { items } });
    }),
  );

  router.patch('/org/events/:id/join-requests/:requestId', requireAuth, requireRole('ORGANISER', 'ADMIN'),
    validateBody(z.object({ status: z.enum(['APPROVED', 'REJECTED']), workspace: z.enum(['PRACTICE']).optional() }).strict()),
    asyncHandler(async (req, res) => {
      const data = await eventsService.reviewJoinRequest(parse(idSchema, req.params.id),
        parse(idSchema, req.params.requestId), req.identity, req.body.status, req.body.workspace);
      res.json({ success: true, data });
    }),
  );

  return router;
}
