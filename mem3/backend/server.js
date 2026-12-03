import http from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from './src/config/env.js';
import { connectDB } from './src/config/db.js';
import { createApp } from './src/app.js';
import { registerMember3SocketHandlers } from './src/socket/socketManager.js';

async function startServer() {
  try {
    const readiness = await connectDB();
    console.log(
      `[TeamUp Member 3] MongoDB connected (${readiness.topology}${
        readiness.replicaSetName ? `: ${readiness.replicaSetName}` : ''
      }) | Transactions ready: ${readiness.ready}`
    );

    const app = createApp();
    const httpServer = http.createServer(app);

    // Optional standalone Socket.io server for local testing only.
    // During main TeamUp integration, pass the host Socket.io instance via attachSocketServer(io).
    if (env.NODE_ENV !== 'production' && env.ENABLE_STANDALONE_SOCKET) {
      const io = new SocketIOServer(httpServer, {
        cors: {
          origin: env.CORS_ORIGIN.split(',').map((s) => s.trim()),
          credentials: true,
        },
      });
      registerMember3SocketHandlers(io);
      console.log('[TeamUp Member 3] Standalone Socket.io server attached (dev mode).');
    }

    httpServer.listen(env.PORT, () => {
      console.log(`[TeamUp Member 3] Backend listening on http://localhost:${env.PORT}`);
    });
  } catch (err) {
    console.error('[TeamUp Member 3] Startup failed:', err.message);
    process.exit(1);
  }
}

startServer();
