import { io } from 'socket.io-client';
import { API_ORIGIN, RequestError } from './api.js';
import { useSession } from '../store/session.js';

const origin = (import.meta.env.VITE_SOCKET_ORIGIN || API_ORIGIN || '').trim().replace(/\/+$/, '') || undefined;
export const socket = io(origin, { autoConnect: false, reconnection: true });

export function connectSocket(accessToken) {
  if (import.meta.env.PROD && !origin) return () => {};
  socket.io.opts.path = useSession.getState().demo ? '/demo/socket.io' : '/socket.io';
  socket.auth = { token: accessToken };
  socket.connect();
  return () => {
    socket.disconnect();
    socket.auth = {};
  };
}

export async function emitRealtime(event, payload) {
  if (!socket.connected) throw new RequestError('Connection lost. Try again when online.', 'OFFLINE');
  let response;
  try {
    response = await socket.timeout(7000).emitWithAck(event, payload);
  } catch {
    throw new RequestError('No confirmation received. Retry using the same message.', 'ACK_TIMEOUT');
  }
  if (!response?.success) {
    throw new RequestError(response?.error?.message ?? 'Realtime request failed', response?.error?.code);
  }
  return response.data;
}
