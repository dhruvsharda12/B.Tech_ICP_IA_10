import { createServer } from 'node:http';
import express from 'express';
import { installDemo } from './demo.js';
import { createApp, installErrorHandlers } from './app.js';
import { readEnv } from './config/env.js';
import { connectMongo } from './config/mongodb.js';
import { installRealtime } from './realtime/runtime.js';
import { installDomainModules } from './routes/api.routes.js';

const reportError = (error) => console.error('TeamUp server error', error?.name ?? 'Error');

async function main() {
  const env = readEnv();
  const { connection, models } = await connectMongo(env.MONGODB_URI);
  const app = createApp({ origins: env.CLIENT_ORIGINS, ready: () => connection.readyState === 1, reportError });
  const root = express();
  const server = createServer(root);
  const realtime = installRealtime({ app, httpServer: server, connection, models, env, reportError });
  let demoEvent = null;
  let demoPublisher = null;
  let production;
  try {
    production = await installDomainModules({ app, connection, realtimeModels: models, realtime, env, getDemoEvent: () => demoEvent, getDemoPublisher: () => demoPublisher });
  } catch (error) {
    await realtime.io.close();
    await connection.close();
    throw error;
  }
  const { io } = realtime;
  installErrorHandlers(app, reportError);
  if (process.env.ENABLE_PUBLIC_DEMO === 'true') {
    try {
      const demo = await installDemo({ connection, server, env, reportError, productionEventsService: production.services.eventsService });
      demoEvent = demo.Event;
      demoPublisher = demo.publisher;
      root.use('/demo', demo.app);
      console.log('Isolated TeamUp demo ready');
    } catch (error) {
      reportError(error);
      root.use('/demo', (_req, res) => res.status(503).json({ success: false, error: { code: 'DEMO_UNAVAILABLE', message: 'Demo workspace is unavailable' } }));
    }
  }
  root.use(app);
  server.listen(env.PORT, '0.0.0.0', () => console.log('TeamUp listening on port ' + env.PORT));
  server.on('error', (error) => {
    reportError(error);
    process.exitCode = 1;
    void connection.close();
  });
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      io.close(() => void connection.close().catch(reportError));
    });
  }
}

main().catch((error) => {
  if (error.message.startsWith('Invalid configuration: ')) console.error(error.message);
  else reportError(error);
  process.exitCode = 1;
});
