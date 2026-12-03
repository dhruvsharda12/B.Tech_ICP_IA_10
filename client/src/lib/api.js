import axios from "axios";

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1",
  headers: { "Content-Type": "application/json" },
  timeout: 15000
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("teamup_access_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const payload = error.response?.data;
    return Promise.reject({
      status: error.response?.status,
      code: payload?.error?.code || "NETWORK_ERROR",
      message: payload?.error?.message || error.message || "Request failed",
      details: payload?.error?.details
    });
  }
);
