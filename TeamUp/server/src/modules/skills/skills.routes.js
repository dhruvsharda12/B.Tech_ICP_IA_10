import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { validateQuery } from '../../middleware/validate.js';

const querySchema = z.object({
  search: z.string().trim().max(60).optional(),
  category: z.string().trim().max(40).optional(),
}).strict();

export function createSkillsRoutes({ skillsService }) {
  const router = Router();
  router.get(
    '/skills',
    validateQuery(querySchema),
    asyncHandler(async (req, res) => {
      const items = await skillsService.list(req.validatedQuery);
      res.json({ success: true, data: { items } });
    }),
  );
  return router;
}
