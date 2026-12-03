import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api.js';

export function useDeck(eventId, filters = {}) {
  return useQuery({
    queryKey: ['deck', eventId, filters],
    queryFn: () => api(`/events/${eventId}/deck`, { query: filters }),
    enabled: Boolean(eventId),
  });
}

export function useSwipe(eventId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api(`/events/${eventId}/swipes`, { method: 'POST', body }),
    onSuccess: (data) => {
      if (data?.matched) {
        void queryClient.invalidateQueries({ queryKey: ['matches'] });
        void queryClient.invalidateQueries({ queryKey: ['chat'] });
      }
    },
  });
}

export function useUndoSwipe(eventId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api('/swipes/undo', { method: 'POST', body: { eventId } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['deck', eventId] }),
  });
}

export function useMatches(eventId) {
  return useQuery({
    queryKey: ['matches', eventId ?? 'all'],
    queryFn: () => api('/matches', { query: eventId ? { eventId } : undefined }),
  });
}
