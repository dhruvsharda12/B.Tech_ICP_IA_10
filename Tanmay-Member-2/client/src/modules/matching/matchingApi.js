const API_BASE = import.meta.env?.VITE_API_BASE_URL || '/api/v1';

async function apiRequest(path, { method = 'GET', body = null, token = null, userId = null } = {}) {
  const headers = {
    'Content-Type': 'application/json',
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (userId) headers['x-user-id'] = userId;

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.success === false) {
    const err = new Error(payload?.error?.message || `Request failed (${response.status})`);
    err.statusCode = response.status;
    err.code = payload?.error?.code || 'REQUEST_FAILED';
    err.details = payload?.error?.details || null;
    throw err;
  }

  return payload.data;
}

export function fetchEventDeck(eventId, params = {}, auth = {}) {
  const search = new URLSearchParams();
  if (params.cursor) search.set('cursor', params.cursor);
  if (params.limit) search.set('limit', String(params.limit));
  if (params.targetType && params.targetType !== 'ALL') search.set('targetType', params.targetType);
  if (params.roles?.length) search.set('roles', params.roles.join(','));
  if (params.availability?.length) search.set('availability', params.availability.join(','));
  if (params.skills?.length) search.set('skills', params.skills.join(','));

  const qs = search.toString();
  return apiRequest(`/events/${eventId}/deck${qs ? `?${qs}` : ''}`, { auth, ...auth });
}

export function submitSwipe(eventId, { targetType = 'USER', targetId, action, compatibilityScore }, auth = {}) {
  return apiRequest(`/events/${eventId}/swipes`, {
    method: 'POST',
    body: { targetType, targetId, action, compatibilityScore },
    ...auth,
  });
}

export function undoLastPass(eventId, auth = {}) {
  return apiRequest('/swipes/undo', {
    method: 'POST',
    body: eventId ? { eventId } : {},
    ...auth,
  });
}

export function fetchMatches(params = {}, auth = {}) {
  const search = new URLSearchParams();
  if (params.eventId) search.set('eventId', params.eventId);
  if (params.status) search.set('status', params.status);
  const qs = search.toString();
  return apiRequest(`/matches${qs ? `?${qs}` : ''}`, { ...auth });
}

export function fetchMatchById(matchId, auth = {}) {
  return apiRequest(`/matches/${matchId}`, { ...auth });
}

export function fetchMatchingStats(eventId, auth = {}) {
  return apiRequest(`/events/${eventId}/matching/stats`, { ...auth });
}
