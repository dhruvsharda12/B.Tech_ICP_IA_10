import { userRoom } from './rooms.js';

export function isUserOnline(io, userId) {
  return Boolean(io.sockets.adapter.rooms.get(userRoom(userId))?.size);
}
