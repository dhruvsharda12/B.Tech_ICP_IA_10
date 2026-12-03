import { useSession } from '../store/session.js';

const origin = (import.meta.env.VITE_API_ORIGIN ?? '').replace(/\/$/, '');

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
  const url = origin + '/api/v1' + path + (params.size ? '?' + params.toString() : '');
  const response = await fetch(url, {
    method, signal,
    headers: {
      Authorization: 'Bearer ' + token,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result?.success) {
    throw new RequestError(result?.error?.message ?? 'TeamUp could not complete the request',
      result?.error?.code, response.status);
  }
  return result.data;
}
