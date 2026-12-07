import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api.js';
import { publicFetch } from '../auth/queries.js';

export function useEvents(search = '') {
  return useQuery({
    queryKey: ['events', search],
    queryFn: () => publicFetch('/events', { query: { search } }),
  });
}

export function useEvent(eventId) {
  return useQuery({
    queryKey: ['event', eventId],
    queryFn: () => publicFetch(`/events/${eventId}`),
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
    enabled: Boolean(eventId),
  });
}

export function useReviewEventJoinRequest(eventId) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, status }) => api(`/org/events/${eventId}/join-requests/${requestId}`, { method: 'PATCH', body: { status } }),
    onSuccess: () => {
      for (const queryKey of [['org'], ['events'], ['event', eventId]]) void cache.invalidateQueries({ queryKey });
    },
  });
}
