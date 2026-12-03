import cors from 'cors';
import express from 'express';
import { createMatchingRouter } from './modules/matching/matching.routes.js';

export function createApp({ authMiddleware } = {}) {
  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/api/v1/health', (_req, res) => {
    res.status(200).json({ success: true, service: 'teamup-matching', status: 'ok' });
  });

  app.use('/api/v1', createMatchingRouter({ authMiddleware }));

  // Central error handler preserving structured MatchingError codes
  app.use((err, _req, res, _next) => {
    const statusCode = err?.statusCode || 500;
    const code = err?.code || 'INTERNAL_SERVER_ERROR';
    res.status(statusCode).json({
      success: false,
      error: {
        code,
        message: err?.message || 'Unexpected server error',
        details: err?.details || null,
      },
    });
  });

  return app;
}

export default createApp;
