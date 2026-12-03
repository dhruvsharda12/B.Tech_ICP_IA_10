import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../../middleware/errorHandler.js';
import { validateBody } from '../../middleware/validate.js';
import { SWIPE_ACTIONS, SWIPE_TARGET_TYPES } from '../../shared/constants/index.js';
import { idSchema, parse } from '../../shared/utils/validation.js';

const swipeBodySchema = z.object({
  targetType: z.enum(SWIPE_TARGET_TYPES).default('USER'),
  targetId: idSchema,
  action: z.enum(SWIPE_ACTIONS),
}).strict();

const undoBodySchema = z.object({
  eventId: idSchema.optional(),
}).strict();

export function createSwipesRoutes({ swipesService, requireAuth }) {
  const router = Router();

  router.post(
    '/events/:id/swipes',
    requireAuth,
    validateBody(swipeBodySchema),
    asyncHandler(async (req, res) => {
      const eventId = parse(idSchema, req.params.id);
      const data = await swipesService.swipe(req.identity.id, eventId, req.body);
      res.status(data.matched ? 201 : 200).json({ success: true, data });
    }),
  );

  router.post(
    '/swipes/undo',
    requireAuth,
    validateBody(undoBodySchema),
    asyncHandler(async (req, res) => {
      const data = await swipesService.undoLastPass(req.identity.id, req.body.eventId);
      res.json({ success: true, data });
    }),
  );

  return router;
}
