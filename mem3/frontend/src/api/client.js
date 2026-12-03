import axios from 'axios';
import { frontendEnv } from '../config/env.js';

let tokenProvider = () => localStorage.getItem('teamup_token');

export function setAuthTokenProvider(providerFn) {
  tokenProvider = providerFn;
}

export const apiClient = axios.create({
  baseURL: frontendEnv.apiBaseUrl,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

apiClient.interceptors.request.use((config) => {
  const token = tokenProvider();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message =
      error.response?.data?.message || error.message || 'An unexpected error occurred.';
    const normalized = new Error(message);
    normalized.status = error.response?.status || 500;
    normalized.details = error.response?.data?.details || null;
    return Promise.reject(normalized);
  }
);
