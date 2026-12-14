import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, getHomeRouteForRoles } from '../context/AuthContext';
import HigeaLogo from './HigeaLogo';
import AccessDeniedPage from '../pages/AccessDeniedPage';
import { isPatientAppRuntime } from '../utils/appPlatform';

function AuthLoadingScreen() {
  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '1rem',
        backgroundColor: '#F8FAFC',
        color: '#0F172A',
      }}
    >
      <HigeaLogo variant="positive" size="md" />
      <div
        style={{
          width: '140px',
          height: '3px',
          borderRadius: '999px',
          backgroundColor: 'rgba(13, 148, 136, 0.16)',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            width: '48%',
            height: '100%',
            background: 'linear-gradient(90deg, #0D9488, #14B8A6)',
            borderRadius: '999px',
            animation: 'higea-card-swap 900ms ease-in-out infinite alternate',
          }}
        />
      </div>
      <span style={{ fontSize: '0.84rem', color: '#64748B' }}>Verificando credenciales y permisos...</span>
    </div>
  );
}

/**
 * Protege rutas privadas autenticadas y bloquea accesos cruzados entre roles.
 */
export default function ProtectedRoute({ allowedRoles, redirectTo = '/login', children }) {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();

  if (loading) {
    return <AuthLoadingScreen />;
  }

  if (!isAuthenticated || !user) {
    return <Navigate to={redirectTo} replace state={{ from: location.pathname }} />;
  }

  if (user.status && user.status !== 'active') {
    return (
      <AccessDeniedPage reason="Tu cuenta se encuentra desactivada o suspendida. Comunícate con la Gerencia de Clínica Higea." />
    );
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    const userRoles = Array.isArray(user.roles) ? user.roles : [];
    const authorized = allowedRoles.some((role) => userRoles.includes(role));
    if (!authorized) {
      return (
        <AccessDeniedPage
          reason={`El acceso a "${location.pathname}" está bloqueado para tu perfil. Utiliza únicamente tu panel autorizado.`}
        />
      );
    }
  }

  return children;
}

/**
 * Evita que usuarios ya autenticados permanezcan en pantallas públicas de login/registro.
 */
export function PublicOnlyRoute({ children }) {
  const { isAuthenticated, loading, user } = useAuth();

  if (loading) {
    return <AuthLoadingScreen />;
  }

  if (isAuthenticated && user) {
    const target = getHomeRouteForRoles(user.roles || []);
    if (!isPatientAppRuntime() && target === '/patient') {
      return <Navigate to="/open-app" replace state={{ mode: 'login', fullName: user.full_name || '' }} />;
    }
    return <Navigate to={target} replace />;
  }

  return children;
}
