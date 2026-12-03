import { Router } from 'express';
import { requireAuth } from './auth.middleware.js';
import {
  createSwipeController,
  getEventDeckController,
  getMatchByIdController,
  listMatchesController,
  undoSwipeController,
} from './matching.controller.js';

export function createMatchingRouter({ authMiddleware = requireAuth } = {}) {
  const router = Router();

  router.get('/events/:id/deck', authMiddleware, getEventDeckController);
  router.post('/events/:id/swipes', authMiddleware, createSwipeController);
  router.post('/swipes/undo', authMiddleware, undoSwipeController);
  router.get('/matches', authMiddleware, listMatchesController);
  router.get('/matches/:id', authMiddleware, getMatchByIdController);

  return router;
}

export default createMatchingRouter;
