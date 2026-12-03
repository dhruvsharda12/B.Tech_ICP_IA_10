import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { requireRole } from '../../middleware/role.js';
import { validateBody } from '../../middleware/validate.js';
import { idSchema, parse } from '../../shared/utils/validation.js';

const announcementSchema = z.object({
  target: z.enum(['ALL', 'SOLO']).default('ALL'),
  message: z.string().trim().min(3).max(500),
}).strict();

export function createOrganiserRoutes({ organiserService, requireAuth }) {
  const router = Router();
  const guard = [requireAuth, requireRole('ORGANISER', 'ADMIN')];

  router.get(
    '/org/events/:id/stats',
    ...guard,
    asyncHandler(async (req, res) => {
      const data = await organiserService.getEventStats(parse(idSchema, req.params.id), req.identity);
      res.json({ success: true, data });
    }),
  );

  router.get(
    '/org/events/:id/export.csv',
    ...guard,
    asyncHandler(async (req, res) => {
      const { filename, csv } = await organiserService.exportTeamsCsv(
        parse(idSchema, req.params.id),
        req.identity,
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csv);
    }),
  );

  router.post(
    '/org/events/:id/announcements',
    ...guard,
    validateBody(announcementSchema),
    asyncHandler(async (req, res) => {
      const data = await organiserService.broadcastAnnouncement(
        parse(idSchema, req.params.id),
        req.identity,
        req.body,
      );
      res.json({ success: true, data, message: 'Announcement sent' });
    }),
  );

  return router;
}
