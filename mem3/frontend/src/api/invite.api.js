import { apiClient } from './client.js';

export const inviteApi = {
  sendInvite: (payload) => apiClient.post('/invites', payload),
  listIncoming: () => apiClient.get('/invites/incoming'),
  listForTeam: (teamId) => apiClient.get(`/invites/team/${teamId}`),
  acceptInvite: (inviteId) => apiClient.post(`/invites/${inviteId}/accept`),
  declineInvite: (inviteId) => apiClient.post(`/invites/${inviteId}/decline`),
  cancelInvite: (inviteId) => apiClient.delete(`/invites/${inviteId}`),
};
