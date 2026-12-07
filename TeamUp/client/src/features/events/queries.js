import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api.js';
import { publicFetch } from '../auth/queries.js';

export function useEvents(search = '') {
  return useQuery({
    queryKey: ['events', search],
    queryFn: async ({ signal }) => {
      const first = await publicFetch('/events', { query: { search, page: 1, limit: 50 }, signal });
      const items = [...first.items];
      for (let page = 2; page <= first.totalPages; page++) {
        const next = await publicFetch('/events', { query: { search, page, limit: 50 }, signal });
        items.push(...next.items);
      }
      return { ...first, items: [...new Map(items.map(item => [item.id, item])).values()] };
    },
    refetchInterval: 15000,
  });
}

export function useEvent(eventId) {
  return useQuery({
    queryKey: ['event', eventId],
    queryFn: () => publicFetch(`/events/${eventId}`),
    refetchInterval: 15000,
    enabled: Boolean(eventId),
  });
}

export function useCreateEvent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api('/events', { method: 'POST', body }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['events'] }),
  });
}

export function useJoinEvent(eventId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api(`/events/${eventId}/join`, { method: 'POST', body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['event', eventId] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['deck', eventId] });
    },
  });
}

export function useLeaveEvent(eventId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api(`/events/${eventId}/leave`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['event', eventId] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
    },
  });
}

export function useOrganiserStats(eventId) {
  return useQuery({
    queryKey: ['org', 'stats', eventId],
    queryFn: () => api(`/org/events/${eventId}/stats`),
    enabled: Boolean(eventId),
  });
}

export function useBroadcastAnnouncement(eventId) {
  return useMutation({
    mutationFn: (body) => api(`/org/events/${eventId}/announcements`, { method: 'POST', body }),
  });
}

export function useEventJoinRequests(eventId) {
  return useQuery({
    queryKey: ['org', 'join-requests', eventId],
    queryFn: () => api(`/org/events/${eventId}/join-requests`),
    refetchInterval: 10000,
    enabled: Boolean(eventId),
  });
}

export function useReviewEventJoinRequest(eventId) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, status, workspace }) => api(`/org/events/${eventId}/join-requests/${requestId}`, { method: 'PATCH', body: { status, workspace } }),
    onSuccess: () => {
      for (const queryKey of [['org'], ['events'], ['event', eventId]]) void cache.invalidateQueries({ queryKey });
    },
  });
}
