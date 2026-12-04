import { createChatRepository } from '../modules/chat/chat.repository.js';
import { createChatService } from '../modules/chat/chat.service.js';
import { createTeamupDirectory } from '../modules/chat/teamupDirectory.js';
import { createNotificationRepository } from '../modules/notifications/notification.repository.js';
import { createSafetyRepository } from '../modules/safety/safety.repository.js';
import { createSafetyService } from '../modules/safety/safety.service.js';
import { createRealtimeRoutes } from '../routes/realtime.routes.js';
import { createEventPublisher } from './eventPublisher.js';
import { attachRealtime } from './socket.js';
import { createAccessAuth } from './socketAuth.js';

export function installRealtime({ app, httpServer, connection, models, env, reportError, directory,
  accessAuth, invalidateDecks, socketPath }) {
  const memberDirectory = directory ?? createTeamupDirectory(connection);
  const auth = accessAuth ?? createAccessAuth({
    secret: env.JWT_ACCESS_SECRET, issuer: env.JWT_ISSUER, audience: env.JWT_AUDIENCE,
    findAccount: memberDirectory.findAccount,
  });
  const safety = createSafetyRepository(connection, models);
  const notifications = createNotificationRepository(models.Notification, safety.excludedIds);
  const publisher = createEventPublisher(notifications, (...args) => gateway.deliver(...args));
  const chat = createChatService({
    directory: memberDirectory, safety, repository: createChatRepository(models.Message),
    publisher, isOnline: (id) => gateway.isOnline(id),
  });
  const gateway = attachRealtime(httpServer, {
    origins: env.CLIENT_ORIGINS, auth, chat, safety, publisher, directory: memberDirectory, reportError, path: socketPath,
  });
  app.use('/api/v1', createRealtimeRoutes({
    auth, chat, notifications, reportError,
    safety: createSafetyService({
      directory: memberDirectory, repository: safety, revokePair: gateway.revokePair, invalidateDecks, reportError,
    }),
  }));
  return {
    io: gateway.io,
    publisher,
    chat,
    safety: {
      isBlocked: safety.isBlocked, excludedIds: safety.excludedIds, deckRevision: safety.deckRevision, limit: safety.limit,
    },
  };
}
