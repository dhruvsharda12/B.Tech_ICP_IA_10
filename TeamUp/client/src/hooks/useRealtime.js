import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { connectSocket, socket } from '../services/socket.js';

export const conversationsKey = ['conversations'];
export const conversationKey = (matchId) => ['conversation', matchId];
export const notificationsKey = ['notifications'];
const invitationsKey = ['invites', 'mine'];
export const messagesKey = (matchId) => ['messages', matchId];

export function useRealtime(token) {
  const cache = useQueryClient();
  const [status, setStatus] = useState('connecting');

  useEffect(() => {
    if (!token) return undefined;
    const refresh = () => {
      for (const queryKey of [conversationsKey, ['conversation'], notificationsKey, invitationsKey, ['messages'], ['events'], ['event'], ['org'], ['deck']]) {
        void cache.invalidateQueries({ queryKey });
      }
    };
    const connected = () => {
      setStatus('online');
      refresh();
    };
    const disconnected = (reason) => setStatus(reason === 'io server disconnect' ? 'sign-in-required' : 'offline');
    const error = (failure) => {
      const code = failure?.data?.code;
      if (code === 'ORGANISER_PENDING') {
        setStatus('pending-approval');
        return;
      }
      setStatus(
        ['TOKEN_EXPIRED', 'INVALID_TOKEN', 'ACCOUNT_BANNED', 'INVALID_ACCOUNT', 'SESSION_REVOKED'].includes(code)
          ? 'sign-in-required' : 'offline',
      );
    };
    const expired = () => setStatus('sign-in-required');
    const message = ({ matchId }) => {
      void cache.invalidateQueries({ queryKey: messagesKey(matchId) });
      void cache.invalidateQueries({ queryKey: conversationKey(matchId) });
      void cache.invalidateQueries({ queryKey: conversationsKey });
    };
    const notification = ({ type } = {}) => {
      void cache.invalidateQueries({ queryKey: notificationsKey });
      void cache.invalidateQueries({ queryKey: conversationsKey });
      void cache.invalidateQueries({ queryKey: ['matches'] });
      if (type?.startsWith('EVENT_JOIN_')) {
        for (const queryKey of [['events'], ['event'], ['org'], ['deck']]) void cache.invalidateQueries({ queryKey });
      }
      if (type === 'TEAM_INVITE' || type === 'TEAM_UPDATED') {
        void cache.invalidateQueries({ queryKey: invitationsKey });
        void cache.invalidateQueries({ queryKey: ['teams'] });
        void cache.invalidateQueries({ queryKey: ['team'] });
        void cache.invalidateQueries({ queryKey: ['event'] });
      }
    };
    const unavailable = ({ matchId }) => {
      void cache.resetQueries({ queryKey: messagesKey(matchId), exact: true });
      void cache.resetQueries({ queryKey: conversationKey(matchId), exact: true });
      notification();
    };
    const listeners = {
      connect: connected, disconnect: disconnected, connect_error: error, 'auth:expired': expired,
      'match:new': notification, 'team:invite': notification, 'team:updated': notification,
      'chat:message': message, 'chat:read': message, notify: notification, 'match:unavailable': unavailable,
    };
    for (const [event, callback] of Object.entries(listeners)) socket.on(event, callback);
    const disconnect = connectSocket(token);
    return () => {
      for (const [event, callback] of Object.entries(listeners)) socket.off(event, callback);
      disconnect();
    };
  }, [token, cache]);

  return status;
}
