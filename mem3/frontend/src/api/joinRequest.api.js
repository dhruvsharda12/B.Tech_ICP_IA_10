import { apiClient } from './client.js';

export const joinRequestApi = {
  createRequest: (payload) => apiClient.post('/join-requests', payload),
  listMyRequests: () => apiClient.get('/join-requests/my'),
  listForTeam: (teamId) => apiClient.get(`/join-requests/team/${teamId}`),
  approveRequest: (requestId) => apiClient.post(`/join-requests/${requestId}/approve`),
  rejectRequest: (requestId) => apiClient.post(`/join-requests/${requestId}/reject`),
  withdrawRequest: (requestId) => apiClient.delete(`/join-requests/${requestId}`),
};
