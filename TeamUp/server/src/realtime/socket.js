import { Server } from 'socket.io';
import { ApiError, errorEnvelope } from '../shared/errors/ApiError.js';
import { registerChatHandlers } from './chat.handlers.js';
import { matchRoom, userRoom } from './rooms.js';
import { isUserOnline } from './presence.js';

export function attachRealtime(httpServer, { origins, auth, chat, safety, publisher, directory, reportError, path = '/socket.io' }) {
  const originAllowed = (origin) => !origin || origins.includes(origin);
  const io = new Server(httpServer, {
    path,
    cors: { origin: (origin, done) => done(null, originAllowed(origin)) },
    allowRequest: (request, done) => done(null, originAllowed(request.headers.origin)),
    maxHttpBufferSize: 16 * 1024,
  });

  async function authorized(socket, matchId) {
    try {
      await auth.recheck(socket.data.identity);
      if (matchId) await chat.authorize(socket.data.identity.id, matchId);
      return true;
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      if (error.status === 401 || error.status === 403) socket.disconnect(true);
      return false;
    }
  }

  async function emitToMatch(matchId, event, data, exceptUserId) {
    const sockets = await io.in(matchRoom(matchId)).fetchSockets();
    await Promise.all(sockets.map(async (socket) => {
      if (socket.data.identity.id !== exceptUserId && await authorized(socket, matchId)) socket.emit(event, data);
    }));
  }

  async function deliver(userId, event, data) {
    const matchId = event === 'match:new' ? data.matchId : data.payload?.matchId;
    const peerId = event === 'match:new' ? data.user?.id : data.payload?.peerId;
    if (peerId && await safety.isBlocked(userId, peerId)) return;
    const sockets = await io.in(userRoom(userId)).fetchSockets();
    await Promise.all(sockets.map(async (socket) => {
      if (await authorized(socket, matchId)) socket.emit(event, data);
    }));
  }

  async function revokePair(a, b) {
    const ids = await directory.findPairMatches(a, b);
    for (const matchId of ids) {
      for (const userId of [a, b]) {
        const room = io.in(userRoom(userId));
        const joined = await room.fetchSockets();
        await Promise.all(joined.map(async (socket) => {
          if (socket.rooms.has(matchRoom(matchId))) await socket.leave(matchRoom(matchId));
        }));
        room.emit('match:unavailable', { matchId });
      }
    }
  }

  io.use(async (socket, next) => {
    try {
      socket.data.identity = await auth.authenticate(socket.handshake.auth?.token);
      next();
    } catch (error) {
      if (!(error instanceof ApiError)) reportError(error);
      const failure = errorEnvelope(error).error;
      next(Object.assign(new Error(failure.message), { data: { code: failure.code } }));
    }
  });

  io.on('connection', (socket) => {
    const { id, expiresAt } = socket.data.identity;
    socket.join(userRoom(id));
    const expiry = setTimeout(() => {
      socket.emit('auth:expired');
      socket.disconnect(true);
    }, Math.min(Math.max(expiresAt - Date.now(), 0), 2_147_483_647));
    expiry.unref();
    socket.once('disconnect', () => clearTimeout(expiry));
    socket.on('error', reportError);
    registerChatHandlers(socket, { auth, chat, safety, publisher, emitToMatch, reportError });
  });

  const isOnline = (id) => isUserOnline(io, id);
  return { io, deliver, revokePair, isOnline };
}
