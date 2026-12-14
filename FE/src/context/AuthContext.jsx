import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { authApi, getStoredToken, setStoredToken, setUnauthorizedHandler } from '../services/api';
import { isPatientAppRuntime } from '../utils/appPlatform';

const AuthContext = createContext(null);
const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutos de inactividad máxima
const IDLE_WARNING_MS = 2 * 60 * 1000; // Aviso 2 minutos antes de cerrar sesión
const LAST_ACTIVITY_KEY = 'higea_last_activity_ts';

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
  const inAppRuntime = isPatientAppRuntime();
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(() => (inAppRuntime ? getStoredToken() : null));
  const [loading, setLoading] = useState(Boolean(inAppRuntime && getStoredToken()));
  const [idleWarningSec, setIdleWarningSec] = useState(null);
  const lastActivityRef = useRef(Date.now());

  const clearSession = useCallback(() => {
    setStoredToken(null);
    try {
      window.localStorage.removeItem(LAST_ACTIVITY_KEY);
    } catch {
      // ignore
    }
    setIdleWarningSec(null);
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

  // En navegador web, no recordar sesión entre recargas/ingresos: limpiar cookie y storage al cargar
  useEffect(() => {
    if (inAppRuntime) return;
    setStoredToken(null);
    try {
      window.localStorage.removeItem('higea_auth_token');
      window.localStorage.removeItem(LAST_ACTIVITY_KEY);
    } catch {
      // ignore
    }
    authApi.logout().catch(() => {});
  }, [inAppRuntime]);

  useEffect(() => {
    if (token) {
      refreshUser();
    } else {
      setLoading(false);
    }
  }, [token, refreshUser]);

  const login = useCallback(async ({ identifier, email, password, captcha_token, captcha_answer }) => {
    const res = await authApi.login({
      identifier: identifier || email,
      password,
      captcha_token,
      captcha_answer,
    });

    if (res?.data?.requires_2fa && res?.data?.pending_2fa_token) {
      return {
        requires_2fa: true,
        pending_2fa_token: res.data.pending_2fa_token,
        user: res.data.user || null,
      };
    }

    const nextToken = res?.data?.token;
    const nextUser = normalizeUser(res?.data?.user);

    if (!nextToken || !nextUser) {
      throw new Error('Respuesta inesperada al iniciar sesión.');
    }

    const now = Date.now();
    lastActivityRef.current = now;
    try {
      window.localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    } catch {
      // ignore
    }
    setStoredToken(nextToken);
    setToken(nextToken);
    setUser(nextUser);
    return nextUser;
  }, []);

  const completeTwoFactorLogin = useCallback(async ({ pending_2fa_token, code }) => {
    const res = await authApi.verifyTwoFactorLogin({ pending_2fa_token, code });
    const nextToken = res?.data?.token;
    const nextUser = normalizeUser(res?.data?.user);
    if (!nextToken || !nextUser) {
      throw new Error('Respuesta inesperada al verificar 2FA.');
    }
    const now = Date.now();
    lastActivityRef.current = now;
    try {
      window.localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    } catch {
      // ignore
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

    const now = Date.now();
    lastActivityRef.current = now;
    try {
      window.localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    } catch {
      // ignore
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
      completeTwoFactorLogin,
      register,
      logout,
      refreshUser,
      hasRole,
    }),
    [user, token, loading, login, completeTwoFactorLogin, register, logout, refreshUser, hasRole]
  );

  const extendSessionActivity = useCallback(() => {
    const now = Date.now();
    lastActivityRef.current = now;
    setIdleWarningSec(null);
    try {
      window.localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
    } catch {
      // ignore
    }
  }, []);

  // Cierre automático de sesión tras 15 minutos de inactividad (con aviso a los 13 min)
  useEffect(() => {
    if (!user || !token) {
      setIdleWarningSec(null);
      return undefined;
    }

    try {
      const savedTs = Number(window.localStorage.getItem(LAST_ACTIVITY_KEY) || 0);
      if (savedTs && Date.now() - savedTs >= IDLE_TIMEOUT_MS) {
        logout();
        return undefined;
      }
      if (savedTs) lastActivityRef.current = savedTs;
      else window.localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
    } catch {
      // ignore
    }

    let lastWrite = 0;
    const onUserActivity = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      setIdleWarningSec(null);
      if (now - lastWrite > 10000) {
        lastWrite = now;
        try {
          window.localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
        } catch {
          // ignore
        }
      }
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, onUserActivity, { passive: true }));

    const checker = setInterval(() => {
      const elapsed = Date.now() - lastActivityRef.current;
      const remaining = IDLE_TIMEOUT_MS - elapsed;
      if (remaining <= 0) {
        clearInterval(checker);
        logout();
      } else if (remaining <= IDLE_WARNING_MS) {
        setIdleWarningSec(Math.ceil(remaining / 1000));
      } else {
        setIdleWarningSec(null);
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, onUserActivity));
      clearInterval(checker);
    };
  }, [user, token, logout]);

  return (
    <AuthContext.Provider value={value}>
      {children}
      {idleWarningSec != null && user && (
        <div
          role="alertdialog"
          aria-live="assertive"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            backgroundColor: 'rgba(15, 23, 42, 0.58)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            className="higea-card"
            style={{
              maxWidth: '390px',
              width: '100%',
              padding: '1.35rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.75rem',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#D97706', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              Protección por Inactividad · Higea
            </div>
            <strong style={{ fontSize: '1.05rem', color: '#0F172A' }}>
              Tu sesión se cerrará en {idleWarningSec}s
            </strong>
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#475569', lineHeight: 1.5 }}>
              Por seguridad clínica y cumplimiento de la Ley N.º 8968, cerramos automáticamente sesiones inactivas tras 15 minutos.
            </p>
            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.2rem' }}>
              <button
                type="button"
                onClick={extendSessionActivity}
                className="btn-primary"
                style={{ flex: 1, justifyContent: 'center', padding: '0.6rem', fontSize: '0.8rem' }}
              >
                Continuar sesión
              </button>
              <button
                type="button"
                onClick={logout}
                className="btn-ghost-light"
                style={{ padding: '0.6rem 0.85rem', fontSize: '0.8rem', color: '#B91C1C' }}
              >
                Cerrar ahora
              </button>
            </div>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de AuthProvider.');
  }
  return ctx;
}
