import { Router } from 'express';
import { requireAuth } from './auth.middleware.js';
import {
  createSwipeController,
  getEventDeckController,
  getMatchByIdController,
  getMatchingStatsController,
  listMatchesController,
  undoSwipeController,
} from './matching.controller.js';
import {
  validateDeckQuery,
  validateEventIdParam,
  validateMatchIdParam,
  validateSwipeBody,
  validateUndoBody,
} from './validation.js';

export function createMatchingRouter({ authMiddleware = requireAuth } = {}) {
  const router = Router();

  router.get('/events/:id/deck', authMiddleware, validateEventIdParam, validateDeckQuery, getEventDeckController);
  router.get('/events/:id/matching/stats', authMiddleware, validateEventIdParam, getMatchingStatsController);
  router.post('/events/:id/swipes', authMiddleware, validateEventIdParam, validateSwipeBody, createSwipeController);
  router.post('/swipes/undo', authMiddleware, validateUndoBody, undoSwipeController);
  router.get('/matches', authMiddleware, listMatchesController);
  router.get('/matches/:id', authMiddleware, validateMatchIdParam, getMatchByIdController);

  return router;
}

export default createMatchingRouter;
