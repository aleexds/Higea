import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth, getHomeRouteForRoles } from '../context/AuthContext';
import HigeaLogo from './HigeaLogo';

/**
 * Protege rutas autenticadas y valida permisos por rol.
 * Si el usuario tiene sesión pero otro rol, lo redirige a su propio panel.
 */
export default function ProtectedRoute({ allowedRoles, children }) {
  const { isAuthenticated, loading, user } = useAuth();
  const location = useLocation();

  if (loading) {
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
        <span style={{ fontSize: '0.84rem', color: '#64748B' }}>Verificando sesión segura...</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    const userRoles = user?.roles || [];
    const authorized = allowedRoles.some((role) => userRoles.includes(role));
    if (!authorized) {
      return <Navigate to={getHomeRouteForRoles(userRoles)} replace />;
    }
  }

  return children;
}
