import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X, RefreshCw, ShieldCheck } from 'lucide-react';
import HigeaLogo from './HigeaLogo';
import { useAuth, getRoleLabel } from '../context/AuthContext';

/**
 * Shell compartido para todos los paneles autenticados de Higea (Médico, Paciente, Admin, Auditor).
 * Sidebar oscura #0F172A fija en escritorio y deslizable en móvil + barra superior limpia.
 */
export default function DashboardShell({
  role,
  navItems = [],
  activeTab,
  onSelectTab,
  title,
  subtitle,
  onRefresh,
  refreshing = false,
  headerAction = null,
  children,
}) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login', {
      replace: true,
      state: { message: 'Tu sesión se cerró de forma segura.' },
    });
  };

  const handleNavClick = (tabId) => {
    onSelectTab(tabId);
    setMobileOpen(false);
  };

  return (
    <div className="higea-dash-layout">
      {/* Backdrop móvil */}
      {mobileOpen && (
        <div
          className="higea-dash-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside className={`higea-dash-sidebar ${mobileOpen ? 'is-open' : ''}`}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1.35rem 1.25rem 1rem' }}>
          <Link to="/" aria-label="Higea Inicio" style={{ display: 'inline-flex' }}>
            <HigeaLogo variant="negative" size="sm" />
          </Link>
          <button
            type="button"
            aria-label="Cerrar menú"
            onClick={() => setMobileOpen(false)}
            className="higea-dash-mobile-only"
            style={{
              border: '1px solid rgba(248, 250, 252, 0.14)',
              backgroundColor: 'rgba(248, 250, 252, 0.06)',
              color: '#F8FAFC',
              width: '34px',
              height: '34px',
              borderRadius: '10px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={17} />
          </button>
        </div>

        {/* Rol actual */}
        <div style={{ paddingInline: '1.25rem', marginBottom: '1.25rem' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.71rem',
              fontWeight: 600,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              padding: '0.32rem 0.7rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(20, 184, 166, 0.16)',
              color: '#5EEAD4',
              border: '1px solid rgba(94, 234, 212, 0.22)',
            }}
          >
            <ShieldCheck size={13} />
            {getRoleLabel(role)}
          </span>
        </div>

        {/* Navegación */}
        <nav aria-label="Secciones del panel" style={{ flex: 1, paddingInline: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.3rem', overflowY: 'auto' }}>
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.id === activeTab;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.id)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  padding: '0.72rem 0.9rem',
                  borderRadius: '13px',
                  border: isActive ? '1px solid rgba(94, 234, 212, 0.28)' : '1px solid transparent',
                  backgroundColor: isActive ? 'rgba(20, 184, 166, 0.16)' : 'transparent',
                  color: isActive ? '#FFFFFF' : 'rgba(248, 250, 252, 0.7)',
                  fontSize: '0.88rem',
                  fontWeight: isActive ? 600 : 400,
                  textAlign: 'left',
                  transition: 'background-color 160ms ease, color 160ms ease, border-color 160ms ease',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.7rem', minWidth: 0 }}>
                  <Icon size={18} color={isActive ? '#5EEAD4' : 'rgba(248, 250, 252, 0.56)'} style={{ flexShrink: 0 }} />
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {item.label}
                  </span>
                </span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      padding: '0.14rem 0.5rem',
                      borderRadius: '999px',
                      backgroundColor: item.badgeTone === 'amber' ? '#F59E0B' : '#14B8A6',
                      color: '#0F172A',
                      flexShrink: 0,
                    }}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Perfil y salida */}
        <div
          style={{
            padding: '1rem 1rem 1.2rem',
            borderTop: '1px solid rgba(248, 250, 252, 0.08)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          <div
            style={{
              padding: '0.75rem 0.85rem',
              borderRadius: '14px',
              backgroundColor: 'rgba(248, 250, 252, 0.05)',
              border: '1px solid rgba(248, 250, 252, 0.08)',
            }}
          >
            <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#FFFFFF', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.full_name || 'Usuario Higea'}
            </div>
            <div style={{ fontSize: '0.73rem', color: 'rgba(204, 251, 241, 0.68)', marginTop: '0.15rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {user?.specialty || user?.cedula || user?.email}
            </div>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            style={{
              width: '100%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.5rem',
              padding: '0.65rem 1rem',
              borderRadius: '12px',
              border: '1px solid rgba(248, 250, 252, 0.14)',
              backgroundColor: 'transparent',
              color: 'rgba(248, 250, 252, 0.82)',
              fontSize: '0.84rem',
              fontWeight: 500,
              transition: 'background-color 160ms ease, border-color 160ms ease',
            }}
          >
            <LogOut size={15} />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Columna principal */}
      <div className="higea-dash-main">
        <header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 20,
            backgroundColor: 'rgba(248, 250, 252, 0.9)',
            backdropFilter: 'blur(14px)',
            WebkitBackdropFilter: 'blur(14px)',
            borderBottom: '1px solid rgba(15, 23, 42, 0.07)',
            padding: '0.95rem clamp(1.15rem, 3vw, 2.25rem)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', minWidth: 0 }}>
            <button
              type="button"
              aria-label="Abrir menú de navegación"
              onClick={() => setMobileOpen(true)}
              className="higea-dash-mobile-only"
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '11px',
                border: '1px solid rgba(15, 23, 42, 0.12)',
                backgroundColor: '#FFFFFF',
                color: '#0F172A',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Menu size={18} />
            </button>
            <div style={{ minWidth: 0 }}>
              <h1
                style={{
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontWeight: 400,
                  fontSize: 'clamp(1.2rem, 2.2vw, 1.5rem)',
                  color: '#0F172A',
                  letterSpacing: '-0.015em',
                }}
              >
                {title}
              </h1>
              {subtitle && (
                <p style={{ margin: '0.1rem 0 0', fontSize: '0.82rem', color: '#64748B' }}>
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                className="btn-ghost-light"
                style={{ padding: '0.52rem 0.9rem', fontSize: '0.82rem' }}
              >
                <RefreshCw
                  size={15}
                  style={{
                    transform: refreshing ? 'rotate(360deg)' : 'none',
                    transition: 'transform 600ms linear',
                  }}
                />
                Actualizar
              </button>
            )}
            {headerAction}
          </div>
        </header>

        <main style={{ flex: 1, padding: 'clamp(1.25rem, 3vw, 2.25rem)', maxWidth: '1320px', width: '100%', marginInline: 'auto' }}>
          {children}
        </main>
      </div>
    </div>
  );
}
