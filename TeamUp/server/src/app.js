import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { ApiError, errorEnvelope } from './shared/errors/ApiError.js';

export function createApp({ origins, ready }) {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(cors({
    origin(origin, done) {
      if (!origin || origins.includes(origin)) return done(null, true);
      return done(new ApiError(403, 'ORIGIN_DENIED', 'Origin is not allowed'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
  }));
  app.use('/api/v1/profile/me/photo', express.json({ limit: '4mb' }));
  app.use(express.json({ limit: '16kb' }));
  app.get('/health', (_req, res) => {
    if (!ready()) return res.status(503).json({ status: 'unavailable' });
    return res.json({ status: 'ok' });
  });
  return app;
}

export function installErrorHandlers(app, reportError) {
  app.use((_req, _res, next) => next(new ApiError(404, 'NOT_FOUND', 'Endpoint unavailable')));
  // Express identifies error handlers by their four-argument signature.
  // eslint-disable-next-line no-unused-vars
  app.use((error, _req, res, _next) => {
    let failure = error;
    if (error.type === 'entity.parse.failed') failure = new ApiError(400, 'INVALID_JSON', 'Malformed JSON');
    if (error.type === 'entity.too.large') failure = new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Payload is too large');
    if (!(failure instanceof ApiError)) reportError(error);
    res.status(failure instanceof ApiError ? failure.status : 500).json(errorEnvelope(failure));
  });
}
