import { apiClient } from './client.js';
import { frontendEnv } from '../config/env.js';

export const organiserApi = {
  getEventStats: (eventId) => apiClient.get(`/organiser/events/${eventId}/stats`),
  getEventTeams: (eventId, params) =>
    apiClient.get(`/organiser/events/${eventId}/teams`, { params }),
  reviewTeamApproval: (teamId, payload) =>
    apiClient.patch(`/organiser/teams/${teamId}/approval`, payload),
  setEventLock: (eventId, payload) =>
    apiClient.patch(`/organiser/events/${eventId}/lock`, payload),
  downloadCsv: async (eventId) => {
    const token = localStorage.getItem('teamup_token');
    const res = await fetch(`${frontendEnv.apiBaseUrl}/organiser/events/${eventId}/export-csv`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || 'CSV export failed.');
    }
    const blob = await res.blob();
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `event-${eventId}-teams.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  },
};
