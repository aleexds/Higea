import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth, getHomeRouteForRoles } from '../context/AuthContext';
import HigeaLogo from '../components/HigeaLogo';

export default function AccessDeniedPage({
  reason = 'Tu rol actual no tiene permisos para acceder a esta sección privada de Higea.',
}) {
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();

  const homePath = isAuthenticated ? getHomeRouteForRoles(user?.roles || []) : '/login';

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <main
      style={{
        minHeight: '100dvh',
        backgroundColor: '#F8FAFC',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
      }}
    >
      <section
        className="higea-card"
        style={{
          maxWidth: '440px',
          width: '100%',
          padding: '2rem 1.75rem',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '0.95rem',
        }}
      >
        <HigeaLogo variant="positive" size="sm" />

        <div
          style={{
            width: '58px',
            height: '58px',
            borderRadius: '18px',
            backgroundColor: '#FEF2F2',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            color: '#DC2626',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <ShieldAlert size={28} />
        </div>

        <div>
          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: '#DC2626', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            Error 403 · Acceso Bloqueado
          </span>
          <h1 style={{ margin: '0.2rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.35rem', color: '#0F172A' }}>
            Sección Privada Restringida
          </h1>
        </div>

        <p style={{ margin: 0, fontSize: '0.86rem', color: '#475569', lineHeight: 1.55 }}>
          {reason}
        </p>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', width: '100%', marginTop: '0.35rem' }}>
          <button
            type="button"
            onClick={() => navigate(homePath, { replace: true })}
            className="btn-primary"
            style={{ flex: 1, justifyContent: 'center', padding: '0.64rem 1rem', fontSize: '0.82rem' }}
          >
            <ArrowLeft size={15} /> {isAuthenticated ? 'Ir a mi panel' : 'Iniciar sesión'}
          </button>
          {isAuthenticated && (
            <button
              type="button"
              onClick={handleLogout}
              className="btn-ghost-light"
              style={{ padding: '0.64rem 0.9rem', fontSize: '0.82rem', color: '#B91C1C' }}
            >
              <LogOut size={15} /> Salir
            </button>
          )}
        </div>
      </section>
    </main>
  );
}
