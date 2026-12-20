import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { api } from '../api/client';

const AuthContext = createContext(null);

function readStored(key) {
  try {
    return JSON.parse(localStorage.getItem(key) || 'null');
  } catch {
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => readStored('seatsync.user'));
  const [token, setToken] = useState(() => localStorage.getItem('seatsync.token'));
  const [busy, setBusy] = useState(false);

  const persist = useCallback((payload) => {
    if (payload?.token) {
      localStorage.setItem('seatsync.token', payload.token);
      setToken(payload.token);
    }
    if (payload?.user) {
      localStorage.setItem('seatsync.user', JSON.stringify(payload.user));
      setUser(payload.user);
    }
  }, []);

  const login = useCallback(
    async (credentials) => {
      setBusy(true);
      try {
        const result = await api.auth.login(credentials);
        persist(result);
        return result.user;
      } finally {
        setBusy(false);
      }
    },
    [persist]
  );

  const register = useCallback(
    async (payload) => {
      setBusy(true);
      try {
        const result = await api.auth.register(payload);
        persist(result);
        // Return the whole result so callers can show the issued PIN.
        return result;
      } finally {
        setBusy(false);
      }
    },
    [persist]
  );

  const refresh = useCallback(async () => {
    if (!localStorage.getItem('seatsync.token')) return null;
    try {
      const result = await api.auth.me();
      localStorage.setItem('seatsync.user', JSON.stringify(result.user));
      setUser(result.user);
      return result.user;
    } catch {
      return null;
    }
  }, []);

  const logout = useCallback(() => {
    localStorage.removeItem('seatsync.token');
    localStorage.removeItem('seatsync.user');
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      busy,
      isAuthenticated: Boolean(token && user),
      isStaff: ['librarian', 'admin'].includes(user?.role),
      login,
      register,
      refresh,
      logout,
    }),
    [user, token, busy, login, register, refresh, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
