import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setCsrf } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [csrf, setLocalCsrf] = useState(null);

  const refresh = useCallback(async () => {
    try {
      const data = await api('/api/auth/session');
      setCsrf(data.csrf);
      setLocalCsrf(data.csrf);
      setUser(data.user);
      return data.user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    refresh();
    const onExpire = () => setUser(null);
    window.addEventListener('relay:session-expired', onExpire);
    return () => window.removeEventListener('relay:session-expired', onExpire);
  }, [refresh]);

  const login = useCallback(async (email, password) => {
    const data = await api('/api/auth/login', { method: 'POST', body: { email, password } });
    setUser(data.user);
    const session = await api('/api/auth/session');
    setCsrf(session.csrf);
    setLocalCsrf(session.csrf);
    return data.user;
  }, []);

  const signup = useCallback(async (payload) => {
    const data = await api('/api/auth/signup', { method: 'POST', body: payload });
    setUser(data.user);
    const session = await api('/api/auth/session');
    setCsrf(session.csrf);
    setLocalCsrf(session.csrf);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } finally {
      setUser(null);
      setCsrf(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, setUser, ready, csrf, login, signup, logout, refresh }),
    [user, ready, csrf, login, signup, logout, refresh],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
