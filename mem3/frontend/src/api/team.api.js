import { apiClient } from './client.js';

export const teamApi = {
  listEvents: () => apiClient.get('/teams/events'),
  listParticipants: () => apiClient.get('/teams/participants'),
  getMyTeams: () => apiClient.get('/teams/my'),
  listTeams: (params) => apiClient.get('/teams', { params }),
  getTeamById: (teamId) => apiClient.get(`/teams/${teamId}`),
  createTeam: (payload) => apiClient.post('/teams', payload),
  updateTeam: (teamId, payload) => apiClient.patch(`/teams/${teamId}`, payload),
  transferCaptaincy: (teamId, newCaptainId) =>
    apiClient.post(`/teams/${teamId}/transfer-captain`, { newCaptainId }),
  leaveTeam: (teamId) => apiClient.post(`/teams/${teamId}/leave`),
  disbandTeam: (teamId) => apiClient.delete(`/teams/${teamId}`),
};
