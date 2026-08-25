import React, { createContext, useContext, useState, useEffect } from 'react';
import {
  getCurrentUserAPI,
  loginUserAPI,
  registerUserAPI,
  logoutUserAPI,
  refreshAuthTokenAPI,
  getSessionToken,
  clearSessionToken,
} from '../services/accountService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(getSessionToken());
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState(null);

  const refreshUser = async () => {
    const existingToken = getSessionToken();
    if (!existingToken) {
      setUser(null);
      setToken(null);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const res = await getCurrentUserAPI();
      if (res.success && res.user) {
        setUser(res.user);
        setToken(getSessionToken());
        setAuthError(null);
      } else {
        clearSessionToken();
        setUser(null);
        setToken(null);
      }
    } catch (err) {
      console.warn('Auth refresh error:', err);
      clearSessionToken();
      setUser(null);
      setToken(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  // Proactive Background Access Token Refresh (every 45 mins before 1-hr TTL)
  useEffect(() => {
    if (!token) return;
    const interval = setInterval(async () => {
      try {
        const res = await refreshAuthTokenAPI();
        if (res.success && res.token) {
          setToken(res.token);
        }
      } catch (e) {}
    }, 45 * 60 * 1000);

    return () => clearInterval(interval);
  }, [token]);

  const login = async (email, password) => {
    setAuthError(null);
    const res = await loginUserAPI(email, password);
    if (res.success) {
      setUser(res.user);
      setToken(res.token);
      return { success: true };
    } else {
      setAuthError(res.error);
      return { success: false, error: res.error };
    }
  };

  const register = async (name, email, password) => {
    setAuthError(null);
    const res = await registerUserAPI(name, email, password);
    if (res.success) {
      setUser(res.user);
      setToken(res.token);
      return { success: true };
    } else {
      setAuthError(res.error);
      return { success: false, error: res.error };
    }
  };

  const logout = async () => {
    await logoutUserAPI();
    clearSessionToken();
    setUser(null);
    setToken(null);
  };

  const value = {
    user,
    token,
    isAuthenticated: Boolean(user && user.accountId && token),
    isLoading,
    authError,
    setAuthError,
    login,
    register,
    logout,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
