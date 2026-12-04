import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiOrigin, RequestError } from '../../services/api.js';
import { setTeamUpSession, useSession } from '../../store/session.js';

const STORAGE_KEY = 'teamup_session_v1';

export async function publicFetch(path, { method = 'GET', body, query, signal, demo } = {}) {
  const token = useSession.getState().accessToken;
  const params = new URLSearchParams(Object.entries(query ?? {}).filter(([, v]) => v != null && v !== ''));
  const url = `${apiOrigin(demo)}/api/v1${path}${params.size ? '?' + params.toString() : ''}`;
  const headers = {};
  if (token && !path.startsWith('/auth/login') && !path.startsWith('/auth/register')) headers.Authorization = 'Bearer ' + token;
  if (body) headers['Content-Type'] = 'application/json';
  const response = await fetch(url, {
    method,
    signal,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  }).catch((error) => { if (error.name === 'AbortError') throw error; throw new RequestError('Cannot reach TeamUp backend. Check its URL and service status.', 'BACKEND_UNREACHABLE', 503); });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new RequestError(
      result?.error?.message ?? 'TeamUp could not complete the request',
      result?.error?.code,
      response.status,
    );
  }
  return result.data;
}

export function saveSession(session) {
  setTeamUpSession(session);
  try {
    if (session) localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage quota errors
  }
}

export function hydrateStoredSession() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (parsed?.user?.id && parsed?.accessToken) {
      setTeamUpSession(parsed);
    }
  } catch {
    // Ignore corrupt localStorage
  }
}

export function useMe() {
  const token = useSession((s) => s.accessToken);
  return useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => api('/auth/me'),
    enabled: Boolean(token),
  });
}

export function useLogin() {
  return useMutation({
    mutationFn: async (body) => {
      const demo = import.meta.env.PROD && import.meta.env.VITE_ENABLE_DEMO === 'true'
        && ['aman@demo.com', 'sara@demo.com', 'organiser@demo.com', 'admin@demo.com'].includes(body.email.trim().toLowerCase());
      const data = await publicFetch('/auth/login', { method: 'POST', body, demo });
      return { ...data, demo };
    },
    onSuccess: (data) => saveSession({ user: data.user, accessToken: data.accessToken, demo: data.demo }),
  });
}

export function useRegister() {
  return useMutation({
    mutationFn: (body) => publicFetch('/auth/register', { method: 'POST', body, demo: false }),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => publicFetch('/auth/logout', { method: 'POST' }),
    onSettled: () => {
      saveSession(null);
      queryClient.clear();
    },
  });
}
