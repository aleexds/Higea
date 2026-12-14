import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Monitor, ShieldAlert, ArrowLeft, LogOut } from 'lucide-react';
import HigeaLogo from './HigeaLogo';
import { useAuth } from '../context/AuthContext';
import { isPatientAppRuntime } from '../utils/appPlatform';

const DESKTOP_MIN_WIDTH = 1024;

function isMobileOrTabletDevice() {
  if (typeof window === 'undefined') return false;
  if (isPatientAppRuntime()) return true;
  const ua = navigator.userAgent || '';
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua);
  return mobileUa || window.innerWidth < DESKTOP_MIN_WIDTH;
}

export default function DesktopOnlyGuard({ panelName = 'Panel Clínico', children }) {
  const { isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const [blocked, setBlocked] = useState(() => isMobileOrTabletDevice());

  useEffect(() => {
    const check = () => setBlocked(isMobileOrTabletDevice());
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  if (!blocked) {
    return children;
  }

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        background:
          'radial-gradient(circle at 20% 15%, rgba(13, 148, 136, 0.14), transparent 45%), #F8FAFC',
        color: '#0F172A',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '440px',
          backgroundColor: '#FFFFFF',
          border: '1px solid rgba(15, 23, 42, 0.08)',
          borderRadius: '24px',
          padding: '2rem 1.6rem',
          boxShadow: '0 24px 60px -24px rgba(15, 23, 42, 0.2)',
          textAlign: 'center',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.2rem' }}>
          <HigeaLogo variant="positive" size="md" />
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.35rem 0.85rem',
            borderRadius: '999px',
            backgroundColor: 'rgba(239, 68, 68, 0.1)',
            color: '#B91C1C',
            fontSize: '0.76rem',
            fontWeight: 700,
            marginBottom: '0.95rem',
          }}
        >
          <ShieldAlert size={15} />
          <span>Acceso exclusivo desde computadora</span>
        </div>

        <h1
          style={{
            fontSize: '1.38rem',
            lineHeight: 1.28,
            fontWeight: 800,
            margin: '0 0 0.7rem',
            color: '#0F172A',
          }}
        >
          {panelName} bloqueado en dispositivos móviles
        </h1>

        <p
          style={{
            fontSize: '0.9rem',
            lineHeight: 1.55,
            color: '#475569',
            margin: '0 0 1.4rem',
          }}
        >
          Por seguridad clínica, visualización de expedientes, imágenes 3D y cumplimiento de la Ley N.º 8968, los
          paneles de médicos y administración únicamente están habilitados desde una computadora de escritorio o laptop.
        </p>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            padding: '0.7rem 0.9rem',
            borderRadius: '14px',
            backgroundColor: '#F1F5F9',
            color: '#334155',
            fontSize: '0.8rem',
            marginBottom: '1.3rem',
          }}
        >
          <Monitor size={16} color="#0D9488" />
          <span>Abre higea-bay.vercel.app desde tu computadora</span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {isAuthenticated && (
            <button
              type="button"
              onClick={handleLogout}
              style={{
                width: '100%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                padding: '0.82rem 1.1rem',
                borderRadius: '13px',
                border: '1px solid rgba(185, 28, 28, 0.25)',
                backgroundColor: '#FEF2F2',
                color: '#B91C1C',
                fontSize: '0.88rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <LogOut size={16} />
              <span>Cerrar sesión</span>
            </button>
          )}

          <Link
            to="/"
            style={{
              width: '100%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.45rem',
              padding: '0.82rem 1.1rem',
              borderRadius: '13px',
              background: 'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)',
              color: '#FFFFFF',
              fontSize: '0.88rem',
              fontWeight: 700,
              textDecoration: 'none',
              boxSizing: 'border-box',
            }}
          >
            <ArrowLeft size={16} />
            <span>Volver al inicio</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
