import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '../../services/api.js';
import { conversationKey, conversationsKey, messagesKey, notificationsKey } from '../../hooks/useRealtime.js';

function usePages(queryKey, path, { enabled = true } = {}) {
  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => api(path, { query: { before: pageParam }, signal }),
    initialPageParam: undefined,
    getNextPageParam: (page) => page.nextCursor ?? undefined,
    enabled,
  });
}

export const useConversations = () => usePages(conversationsKey, '/chat/conversations');
export function useConversation(matchId) {
  return useQuery({
    queryKey: conversationKey(matchId),
    queryFn: ({ signal }) => api('/chat/conversations/' + matchId, { signal }),
    enabled: Boolean(matchId),
    refetchInterval: 20_000,
  });
}
export const useMessages = (matchId) => usePages(messagesKey(matchId), '/matches/' + matchId + '/messages');
export const useNotifications = (options) => usePages(notificationsKey, '/notifications', options);
