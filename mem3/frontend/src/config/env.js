export const frontendEnv = Object.freeze({
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001/api/v1',
  socketUrl: import.meta.env.VITE_SOCKET_URL || 'http://localhost:5001',
  enableSocket: import.meta.env.VITE_ENABLE_SOCKET === 'true',
  // Dev auth is strictly disabled in production builds
  enableDevAuth: import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEV_AUTH === 'true',
});
