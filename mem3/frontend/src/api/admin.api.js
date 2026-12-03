import { apiClient } from './client.js';

export const adminApi = {
  getAnalytics: () => apiClient.get('/admin/analytics'),
  listTeams: (params) => apiClient.get('/admin/teams', { params }),
  forceLockTeam: (teamId, payload) => apiClient.patch(`/admin/teams/${teamId}/lock`, payload),
  moderateTeam: (teamId, payload) => apiClient.patch(`/admin/teams/${teamId}/moderate`, payload),
  removeMember: (teamId, userId) =>
    apiClient.delete(`/admin/teams/${teamId}/members/${userId}`),
};
