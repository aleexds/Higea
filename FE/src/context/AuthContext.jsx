import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { authApi, getStoredToken, setStoredToken, setUnauthorizedHandler } from '../services/api';

const AuthContext = createContext(null);

export function normalizeRoles(rawRoles) {
  if (!Array.isArray(rawRoles)) return [];
  return rawRoles
    .map((role) => (typeof role === 'string' ? role : role?.name))
    .filter(Boolean);
}

export function normalizeUser(rawUser) {
  if (!rawUser) return null;
  return {
    ...rawUser,
    roles: normalizeRoles(rawUser.roles),
  };
}

export function getHomeRouteForRoles(roles = []) {
  const list = normalizeRoles(roles);
  if (list.includes('admin')) return '/admin';
  if (list.includes('doctor')) return '/doctor';
  if (list.includes('auditor')) return '/auditor';
  if (list.includes('patient')) return '/patient';
  return '/';
}

export function getRoleLabel(role) {
  const labels = {
    admin: 'Administrador Clínico',
    doctor: 'Médico Especialista',
    patient: 'Paciente',
    auditor: 'Auditor de Cumplimiento',
  };
  return labels[role] || 'Usuario Higea';
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => getStoredToken());
  const [loading, setLoading] = useState(Boolean(getStoredToken()));

  const clearSession = useCallback(() => {
    setStoredToken(null);
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const activeToken = getStoredToken();
    if (!activeToken) {
      setUser(null);
      setLoading(false);
      return null;
    }

    try {
      const res = await authApi.me();
      const normalized = normalizeUser(res?.data);
      setUser(normalized);
      return normalized;
    } catch {
      clearSession();
      return null;
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    if (token) {
      refreshUser();
    } else {
      setLoading(false);
    }
  }, [token, refreshUser]);

  const login = useCallback(async ({ identifier, email, password }) => {
    const res = await authApi.login({ identifier: identifier || email, password });
    const nextToken = res?.data?.token;
    const nextUser = normalizeUser(res?.data?.user);

    if (!nextToken || !nextUser) {
      throw new Error('Respuesta inesperada al iniciar sesión.');
    }

    setStoredToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
    return nextUser;
  }, []);

  const register = useCallback(async (payload) => {
    const res = await authApi.register(payload);
    const nextToken = res?.data?.token;
    const nextUser = normalizeUser(res?.data?.user);

    if (!nextToken || !nextUser) {
      throw new Error('Respuesta inesperada al crear la cuenta.');
    }

    setStoredToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
    return nextUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await authApi.logout();
      }
    } catch {
      // Incluso si el servidor no responde, limpiamos la sesión local
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const hasRole = useCallback(
    (...allowed) => {
      if (!user?.roles?.length) return false;
      return allowed.some((r) => user.roles.includes(r));
    },
    [user]
  );

  const value = useMemo(
    () => ({
      user,
      token,
      loading,
      isAuthenticated: Boolean(user && token),
      primaryRole: user?.roles?.[0] || null,
      homeRoute: getHomeRouteForRoles(user?.roles),
      login,
      register,
      logout,
      refreshUser,
      hasRole,
    }),
    [user, token, loading, login, register, logout, refreshUser, hasRole]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider.');
  }
  return ctx;
}
