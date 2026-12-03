import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { apiClient } from '../api/client.js';
import { frontendEnv } from '../config/env.js';

const AuthContext = createContext(null);

export function AuthProvider({ children, externalUser = null }) {
  const [user, setUser] = useState(externalUser);
  const [devUsers, setDevUsers] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (externalUser) {
      setUser(externalUser);
    }
  }, [externalUser]);

  const fetchDevUsers = useCallback(async () => {
    if (!frontendEnv.enableDevAuth) return;
    try {
      const res = await apiClient.get('/dev-auth/users');
      setDevUsers(res.data || []);
    } catch {
      setDevUsers([]);
    }
  }, []);

  const loginAsDevUser = useCallback(async (userId) => {
    if (!frontendEnv.enableDevAuth) {
      throw new Error('Dev authentication is disabled.');
    }
    setLoading(true);
    try {
      const res = await apiClient.post('/dev-auth/login', { userId });
      localStorage.setItem('teamup_token', res.data.token);
      setUser(res.data.user);
      return res.data.user;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('teamup_token');
    setUser(null);
  }, []);

  useEffect(() => {
    fetchDevUsers();
  }, [fetchDevUsers]);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        devUsers,
        loading,
        isDevAuthEnabled: frontendEnv.enableDevAuth,
        loginAsDevUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider.');
  }
  return ctx;
}
