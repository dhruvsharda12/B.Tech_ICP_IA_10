import { useSession } from '../store/session.js';

export const API_ORIGIN = (import.meta.env.VITE_API_ORIGIN ?? '').trim().replace(/\/+$/, '');
export function apiOrigin(demo = useSession.getState().demo) {
  if (import.meta.env.PROD && !API_ORIGIN) throw new RequestError('Backend URL is not configured. Set VITE_API_ORIGIN and rebuild.', 'BACKEND_NOT_CONFIGURED', 503);
  return API_ORIGIN + (demo ? '/demo' : '');
}

export class RequestError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body, query, signal } = {}) {
  const token = useSession.getState().accessToken;
  if (!token) throw new RequestError('Sign in to continue', 'SIGN_IN_REQUIRED', 401);
  const params = new URLSearchParams(Object.entries(query ?? {}).filter(([, value]) => value != null));
  const url = apiOrigin() + '/api/v1' + path + (params.size ? '?' + params.toString() : '');
  const response = await fetch(url, {
    method, signal,
    headers: {
      Authorization: 'Bearer ' + token,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  }).catch((error) => { if (error.name === 'AbortError') throw error; throw new RequestError('Cannot reach TeamUp backend. Check its URL and service status.', 'BACKEND_UNREACHABLE', 503); });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new RequestError(result?.error?.message ?? 'TeamUp could not complete the request',
      result?.error?.code, response.status);
  }
  return result.data;
}
