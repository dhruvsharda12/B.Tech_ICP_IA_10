import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { createMember3Router } from './routes/index.js';
import { setAuthMiddleware } from './middleware/auth.middleware.js';
import { attachSocketServer } from './socket/socketManager.js';
import { errorHandler, notFoundHandler } from './middleware/error.middleware.js';

/**
 * Creates the Express application for standalone Member 3 execution
 * or programmatic testing.
 */
export function createApp({ authMiddleware, socketIo } = {}) {
  const app = express();

  if (authMiddleware) {
    setAuthMiddleware(authMiddleware);
  }
  if (socketIo) {
    attachSocketServer(socketIo);
  }

  app.use(helmet());
  app.use(
    cors({
      origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/v1', createMember3Router());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
