import { z } from 'zod';
import { ApiError, errorEnvelope } from '../shared/errors/ApiError.js';
import { idSchema, parse } from '../shared/utils/validation.js';
import { matchRoom } from './rooms.js';

const matchInput = z.object({ matchId: idSchema }).strict();
const messageInput = matchInput.extend({
  text: z.string().trim().min(1).max(2000),
  clientId: z.string().regex(/^[\w-]{1,80}$/),
});
const readInput = matchInput.extend({ upToMessageId: idSchema });

export function registerChatHandlers(socket, { auth, chat, safety, publisher, emitToMatch, reportError }) {
  const identity = socket.data.identity;
  const { id } = identity;

  function handle(event, schema, action) {
    socket.on(event, async (payload, ack) => {
      if (typeof ack !== 'function') return;
      try {
        await auth.recheck(identity);
        const data = await action(parse(schema, payload));
        ack({ success: true, data });
      } catch (error) {
        if (!(error instanceof ApiError)) reportError(error);
        ack(errorEnvelope(error));
        if (error.status === 401 || error.status === 403) socket.disconnect(true);
      }
    });
  }

  handle('match:join', matchInput, async ({ matchId }) => {
    await safety.limit('join:' + id, 90, 60 * 1000);
    await chat.authorize(id, matchId);
    await socket.join(matchRoom(matchId));
    try {
      await chat.authorize(id, matchId);
    } catch (error) {
      await socket.leave(matchRoom(matchId));
      throw error;
    }
    return { matchId };
  });
  handle('match:leave', matchInput, async ({ matchId }) => {
    await socket.leave(matchRoom(matchId));
    return { matchId };
  });
  handle('chat:message', messageInput, async (input) => {
    const { message, duplicate, notification } = await chat.send(id, input);
    if (!duplicate) {
      // The durable copy remains available even if a post-commit live delivery fails.
      void Promise.all([
        emitToMatch(input.matchId, 'chat:message', message),
        publisher.dispatch(notification),
      ]).catch(reportError);
    }
    return { message, duplicate };
  });
  handle('chat:typing', matchInput, async ({ matchId }) => {
    await safety.limit('typing:' + id, 60, 60 * 1000);
    await chat.authorize(id, matchId);
    await emitToMatch(matchId, 'chat:typing', { matchId, userId: id }, id);
    return { matchId };
  });
  handle('chat:read', readInput, async (input) => {
    const result = await chat.read(id, input);
    if (result.updatedCount) {
      void emitToMatch(input.matchId, 'chat:read', { ...input, userId: id }).catch(reportError);
    }
    return result;
  });
}
