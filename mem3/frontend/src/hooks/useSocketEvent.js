import { useEffect } from 'react';
import { useSocket } from '../contexts/SocketContext.jsx';

/**
 * Subscribes to a centralized Socket.io event and cleans up automatically.
 */
export function useSocketEvent(eventName, handler) {
  const { socket } = useSocket();

  useEffect(() => {
    if (!socket || !eventName || typeof handler !== 'function') {
      return undefined;
    }

    socket.on(eventName, handler);
    return () => {
      socket.off(eventName, handler);
    };
  }, [socket, eventName, handler]);
}
