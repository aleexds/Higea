import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import HigeaLogo from './HigeaLogo';
import { useAuth } from '../context/AuthContext';
import DownloadPatientAppButton from './DownloadPatientAppButton';

/**
 * Navbar que permanece oculto durante toda la experiencia 3D y aparece suavemente
 * cuando termina el proceso 3D y comienza el contenido de la landing.
 */
export default function Navbar({ visible = true }) {
  const { isAuthenticated, homeRoute } = useAuth();
  return (
    <header
      aria-hidden={!visible}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 50,
        padding: '0.9rem clamp(1.25rem, 4vw, 3rem)',
        backgroundColor: 'rgba(248, 250, 252, 0.86)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        borderBottom: '1px solid rgba(15, 23, 42, 0.07)',
        opacity: visible ? 1 : 0,
        transform: visible ? 'translate3d(0, 0, 0)' : 'translate3d(0, -100%, 0)',
        pointerEvents: visible ? 'auto' : 'none',
        transition:
          'opacity 520ms var(--ease-out-expo) 420ms, transform 560ms var(--ease-out-expo) 420ms',
      }}
    >
      <div
        style={{
          maxWidth: '1200px',
          marginInline: 'auto',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <Link to="/" aria-label="Higea Inicio" tabIndex={visible ? 0 : -1}>
          <HigeaLogo variant="positive" size="sm" />
        </Link>

        <nav
          aria-label="Navegación principal"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 'clamp(1rem, 2.5vw, 2rem)',
            fontSize: '0.875rem',
            fontWeight: 400,
            color: 'rgba(15, 23, 42, 0.76)',
          }}
        >
          <a href="#problema-solucion" className="nav-link-hide-mobile" tabIndex={visible ? 0 : -1}>
            Por qué Higea
          </a>
          <a href="#asistente-voz" className="nav-link-hide-mobile" tabIndex={visible ? 0 : -1}>
            Asistente de voz
          </a>
          <a href="#soluciones" className="nav-link-hide-mobile" tabIndex={visible ? 0 : -1}>
            Soluciones
          </a>
          <a href="#simulador" className="nav-link-hide-mobile" tabIndex={visible ? 0 : -1}>
            Ahorro
          </a>
          <a href="#resenas" className="nav-link-hide-mobile" tabIndex={visible ? 0 : -1}>
            Reseñas
          </a>
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
          <DownloadPatientAppButton
            label="Descargar App"
            className="btn-ghost-light nav-link-hide-mobile"
            style={{ padding: '0.52rem 0.95rem', fontSize: '0.82rem', color: '#0F766E', borderColor: 'rgba(13, 148, 136, 0.28)' }}
            tabIndex={visible ? 0 : -1}
          />
          {isAuthenticated ? (
            <Link
              to={homeRoute}
              className="btn-primary"
              style={{ padding: '0.55rem 1.15rem', fontSize: '0.84rem' }}
              tabIndex={visible ? 0 : -1}
            >
              Ir a mi panel
              <ArrowRight size={15} />
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="btn-ghost-light"
                style={{ padding: '0.55rem 1.1rem', fontSize: '0.84rem' }}
                tabIndex={visible ? 0 : -1}
              >
                Iniciar sesión
              </Link>
              <Link
                to="/register"
                className="btn-primary"
                style={{ padding: '0.55rem 1.15rem', fontSize: '0.84rem' }}
                tabIndex={visible ? 0 : -1}
              >
                Comenzar
                <ArrowRight size={15} />
              </Link>
            </>
          )}
        </div>
      </div>

      <style>{`
        @media (max-width: 760px) {
          .nav-link-hide-mobile { display: none; }
        }
      `}</style>
    </header>
  );
}
