import { SOCKET_ROOMS } from '../constants/socketEvents.js';

let ioInstance = null;

/**
 * Attach an existing Socket.io Server instance from the main TeamUp app
 * (or an optional standalone Socket.io server in dev).
 * Never creates a duplicate Socket.io server.
 *
 * @param {import('socket.io').Server} io
 */
export function attachSocketServer(io) {
  if (!io) {
    throw new Error('attachSocketServer requires a valid Socket.io Server instance.');
  }
  ioInstance = io;
  return ioInstance;
}

/**
 * Register room-joining handlers on an existing Socket.io instance
 * so authenticated sockets join user, team, and event rooms.
 *
 * @param {import('socket.io').Server} io
 */
export function registerMember3SocketHandlers(io) {
  attachSocketServer(io);

  io.on('connection', (socket) => {
    const userId = socket.user?.id || socket.user?._id || socket.handshake?.auth?.userId;
    if (userId) {
      socket.join(SOCKET_ROOMS.user(String(userId)));
    }

    socket.on('team:join_room', (teamId) => {
      if (teamId) {
        socket.join(SOCKET_ROOMS.team(String(teamId)));
      }
    });

    socket.on('team:leave_room', (teamId) => {
      if (teamId) {
        socket.leave(SOCKET_ROOMS.team(String(teamId)));
      }
    });

    socket.on('event:join_room', (eventId) => {
      if (eventId) {
        socket.join(SOCKET_ROOMS.event(String(eventId)));
      }
    });

    socket.on('event:leave_room', (eventId) => {
      if (eventId) {
        socket.leave(SOCKET_ROOMS.event(String(eventId)));
      }
    });
  });
}

export function getSocketServer() {
  return ioInstance;
}

export function resetSocketServer() {
  ioInstance = null;
}

/**
 * Emit a socket event to one or more rooms.
 * Safely no-ops when running standalone without Socket.io attached.
 * Must only be called AFTER a successful database transaction.
 */
export function emitSocketEvent(eventName, payload, rooms = []) {
  if (!ioInstance) {
    return false;
  }

  const targetRooms = Array.isArray(rooms) ? rooms.filter(Boolean) : [rooms].filter(Boolean);
  if (targetRooms.length === 0) {
    ioInstance.emit(eventName, payload);
    return true;
  }

  let emitter = ioInstance;
  for (const room of targetRooms) {
    emitter = emitter.to(room);
  }
  emitter.emit(eventName, payload);
  return true;
}
