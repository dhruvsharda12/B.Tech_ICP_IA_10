import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../services/api.js';

export function useMyTeams() {
  return useQuery({
    queryKey: ['teams', 'my'],
    queryFn: () => api('/teams/my'),
  });
}

export function useTeam(teamId) {
  return useQuery({
    queryKey: ['team', teamId],
    queryFn: () => api(`/teams/${teamId}`),
    enabled: Boolean(teamId),
  });
}

export function useCreateTeam() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api('/teams', { method: 'POST', body }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['teams', 'my'] });
      void queryClient.invalidateQueries({ queryKey: ['events'] });
      void queryClient.invalidateQueries({ queryKey: ['event'] });
    },
  });
}

export function useMyInvites({ enabled = true } = {}) {
  return useQuery({
    queryKey: ['invites', 'mine'],
    queryFn: () => api('/invites/mine'),
    enabled,
  });
}

export function useSendInvite(teamId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body) => api(`/teams/${teamId}/invites`, { method: 'POST', body }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['team', teamId] }),
  });
}

export function useRespondInvite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ inviteId, action }) => api(`/invites/${inviteId}/respond`, { method: 'POST', body: { action } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invites', 'mine'] });
      void queryClient.invalidateQueries({ queryKey: ['teams', 'my'] });
      void queryClient.invalidateQueries({ queryKey: ['event'] });
    },
  });
}

export function useRespondJoinRequest(teamId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ requestId, action }) => api(`/requests/${requestId}/respond`, { method: 'POST', body: { action } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['team', teamId] }),
  });
}

export function useLeaveTeam(teamId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api(`/teams/${teamId}/leave`, { method: 'POST' }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['team', teamId] });
      void queryClient.invalidateQueries({ queryKey: ['teams', 'my'] });
    },
  });
}

export function useUpdateOpenRoles(teamId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (openRoles) => api(`/teams/${teamId}/open-roles`, { method: 'PATCH', body: { openRoles } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['team', teamId] }),
  });
}

export function useTransferCaptain(teamId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (newCaptainId) => api(`/teams/${teamId}/transfer-captain`, { method: 'POST', body: { newCaptainId } }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['team', teamId] }),
  });
}
