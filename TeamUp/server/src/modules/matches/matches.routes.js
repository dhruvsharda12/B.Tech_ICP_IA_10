import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { validateQuery } from '../../middleware/validate.js';
import { idSchema } from '../../shared/utils/validation.js';

const querySchema = z.object({
  eventId: idSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
}).strict();

export function createMatchesRoutes({ matchesService, requireAuth }) {
  const router = Router();

  router.get(
    '/matches',
    requireAuth,
    validateQuery(querySchema),
    asyncHandler(async (req, res) => {
      const data = await matchesService.listMatches(req.identity.id, req.validatedQuery);
      res.json({ success: true, data });
    }),
  );

  return router;
}
