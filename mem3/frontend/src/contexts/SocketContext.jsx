import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { frontendEnv } from '../config/env.js';
import { useAuth } from './AuthContext.jsx';

const SocketContext = createContext(null);

/**
 * Provides Socket.io connectivity for Member 3 pages.
 * - During main TeamUp integration: pass `externalSocket` to reuse the host app's connection.
 * - During standalone development: set VITE_ENABLE_SOCKET=true to connect to VITE_SOCKET_URL.
 */
export function SocketProvider({ children, externalSocket = null }) {
  const { user } = useAuth();
  const [socket, setSocket] = useState(externalSocket);
  const [connected, setConnected] = useState(Boolean(externalSocket?.connected));

  useEffect(() => {
    if (externalSocket) {
      setSocket(externalSocket);
      setConnected(Boolean(externalSocket.connected));
      return undefined;
    }

    if (!frontendEnv.enableSocket) {
      setSocket(null);
      setConnected(false);
      return undefined;
    }

    const token = localStorage.getItem('teamup_token');
    const client = io(frontendEnv.socketUrl, {
      auth: { token, userId: user?.id },
      autoConnect: true,
    });

    client.on('connect', () => setConnected(true));
    client.on('disconnect', () => setConnected(false));
    setSocket(client);

    return () => {
      client.disconnect();
    };
  }, [externalSocket, user?.id]);

  return (
    <SocketContext.Provider value={{ socket, connected }}>
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  const ctx = useContext(SocketContext);
  if (!ctx) {
    throw new Error('useSocket must be used within a SocketProvider.');
  }
  return ctx;
}
