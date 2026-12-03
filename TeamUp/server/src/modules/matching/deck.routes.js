import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { validateQuery } from '../../middleware/validate.js';
import { AVAILABILITY_SLOTS, TEAM_ROLES } from '../../shared/constants/index.js';
import { idSchema, parse } from '../../shared/utils/validation.js';

const deckQuerySchema = z.object({
  cursor: z.string().max(120).optional(),
  role: z.enum(TEAM_ROLES).optional(),
  minSkill: z.coerce.number().int().min(1).max(5).optional(),
  availability: z.enum(AVAILABILITY_SLOTS).optional(),
  mode: z.enum(['IN_PERSON', 'REMOTE', 'HYBRID']).optional(),
  includeCooldown: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
}).strict();

export function createDeckRoutes({ deckService, requireAuth }) {
  const router = Router();

  router.get(
    '/events/:id/deck',
    requireAuth,
    validateQuery(deckQuerySchema),
    asyncHandler(async (req, res) => {
      const eventId = parse(idSchema, req.params.id);
      const data = await deckService.getDeck(req.identity.id, eventId, req.validatedQuery);
      res.json({ success: true, data });
    }),
  );

  return router;
}
