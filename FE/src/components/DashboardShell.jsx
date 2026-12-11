import React, { useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { LogOut, Menu, X, RefreshCw, ShieldCheck } from 'lucide-react';
import HigeaLogo from './HigeaLogo';
import TwoFactorSettingsModal from './TwoFactorSettingsModal';
import { useAuth, getRoleLabel } from '../context/AuthContext';

function getInitials(name = '') {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter((p) => p && !/^(dr\.?|dra\.?|lic\.?)$/i.test(p));
  if (parts.length === 0) return 'HG';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatTodayCR() {
  try {
    const raw = new Intl.DateTimeFormat('es-CR', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    }).format(new Date());
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  } catch {
    return '';
  }
}

/**
 * Shell oficial de Higea — Fondo blanco liso + Navegación superior comprimida a íconos
 * que expanden suavemente su nombre al pasar el cursor, con paleta de marca en todos los botones.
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
  const [show2faModal, setShow2faModal] = useState(false);
  const prevTabRef = useRef(activeTab);
  const directionRef = useRef('forward');

  // Detectar dirección de navegación (izquierda/derecha en el dock) sin re-renders extra
  if (prevTabRef.current !== activeTab) {
    const prevIdx = navItems.findIndex((i) => i.id === prevTabRef.current);
    const nextIdx = navItems.findIndex((i) => i.id === activeTab);
    directionRef.current = prevIdx !== -1 && nextIdx !== -1 && nextIdx < prevIdx ? 'backward' : 'forward';
    prevTabRef.current = activeTab;
  }
  const navDirection = directionRef.current;

  const initials = useMemo(() => getInitials(user?.full_name), [user?.full_name]);
  const todayLabel = useMemo(() => formatTodayCR(), []);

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
      {/* Barra superior fija con Logo Higea + Dock de íconos animados + Perfil */}
      <header className="higea-topbar-shell">
        <div
          style={{
            width: '100%',
            padding: '0.72rem clamp(1rem, 2vw, 2rem)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          {/* Marca Higea izquierda */}
          <Link to="/" aria-label="Higea Inicio" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.65rem', flexShrink: 0 }}>
            <HigeaLogo variant="positive" size="sm" />
          </Link>

          {/* Dock central comprimido a solo íconos -> al pasar el cursor despliega el nombre animado */}
          <nav aria-label="Navegación principal" className="higea-top-dock higea-dash-desktop-dock">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  className={`higea-top-nav-btn ${isActive ? 'is-active' : ''}`}
                >
                  <span className="higea-top-nav-icon">
                    <Icon
                      size={18}
                      strokeWidth={isActive ? 2.2 : 1.9}
                    />
                  </span>
                  <span className="higea-top-nav-label-wrap">
                    <span className="higea-top-nav-label">{item.label}</span>
                  </span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span
                      className={`higea-top-nav-badge higea-tabular ${item.badgeTone === 'amber' ? 'is-amber' : ''}`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Derecha: Perfil compacto + Botón de salida con colores de marca + Menú móvil */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexShrink: 0 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.55rem',
                padding: '0.26rem 0.7rem 0.26rem 0.3rem',
                borderRadius: '12px',
                backgroundColor: '#F4FAF9',
                border: '1px solid rgba(13, 148, 136, 0.16)',
              }}
            >
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '9px',
                  background: 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)',
                  color: '#FFFFFF',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 600,
                  fontSize: '0.74rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {initials}
              </div>
              <div style={{ lineHeight: 1.2, maxWidth: '150px' }}>
                <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user?.full_name || 'Usuario Higea'}
                </div>
                <div style={{ fontSize: '0.67rem', color: '#0F766E', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {user?.specialty || getRoleLabel(role)}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShow2faModal(true)}
              title="Autenticación en dos pasos (Google Authenticator)"
              aria-label="Configurar 2FA"
              className="btn-ghost-light"
              style={{ padding: '0.48rem 0.68rem', borderRadius: '11px', fontSize: '0.74rem', fontWeight: 700, color: '#0F766E' }}
            >
              <ShieldCheck size={15} /> 2FA
            </button>

            <button
              type="button"
              onClick={handleLogout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="btn-ghost-light"
              style={{ padding: '0.52rem', borderRadius: '11px' }}
            >
              <LogOut size={16} />
            </button>

            <button
              type="button"
              aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
              onClick={() => setMobileOpen((prev) => !prev)}
              className="btn-ghost-light higea-dash-mobile-only"
              style={{ padding: '0.52rem', borderRadius: '11px' }}
            >
              {mobileOpen ? <X size={17} /> : <Menu size={17} />}
            </button>
          </div>
        </div>

        {/* Menú desplegable móvil */}
        {mobileOpen && (
          <div
            className="higea-view-enter"
            style={{
              padding: '0.75rem 1rem 1rem',
              borderTop: '1px solid rgba(13, 148, 136, 0.14)',
              backgroundColor: '#FFFFFF',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: '0.5rem',
            }}
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeTab;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={isActive ? 'btn-primary' : 'btn-ghost-light'}
                  style={{ justifyContent: 'flex-start', padding: '0.6rem 0.85rem', fontSize: '0.82rem' }}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                  {typeof item.badge === 'number' && item.badge > 0 && (
                    <span className="higea-tabular" style={{ marginLeft: 'auto', fontSize: '0.72rem', opacity: 0.9 }}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
        {/* Línea de destello de transición en cambio de sección */}
        <div key={`sweep-${activeTab}`} className="higea-topbar-sweep" aria-hidden="true" />
      </header>

      {/* Cabecera de sección + contenido sobre fondo blanco liso */}
      <div className="higea-dash-main">
        <div
          style={{
            width: '100%',
            padding: '1.25rem clamp(1rem, 2vw, 2rem) 0.45rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div key={`head-${activeTab}`} className="higea-header-enter" style={{ minWidth: 0 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                fontSize: '0.69rem',
                fontWeight: 700,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: '#0D9488',
                marginBottom: '0.15rem',
              }}
            >
              <span>HIGEA</span>
              <span style={{ opacity: 0.4 }}>/</span>
              <span style={{ color: '#64748B' }}>{getRoleLabel(role)}</span>
            </div>
            <h1
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 600,
                fontSize: 'clamp(1.2rem, 2.2vw, 1.48rem)',
                color: '#0F172A',
                letterSpacing: '-0.02em',
                lineHeight: 1.2,
              }}
            >
              {title}
            </h1>
            {subtitle && (
              <p style={{ margin: '0.16rem 0 0', fontSize: '0.82rem', color: '#64748B' }}>
                {subtitle}
              </p>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            {todayLabel && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.48rem',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  color: '#0F766E',
                  padding: '0.46rem 0.85rem',
                  borderRadius: '11px',
                  backgroundColor: '#F4FAF9',
                  border: '1px solid rgba(13, 148, 136, 0.18)',
                }}
              >
                <span className="higea-live-dot" aria-hidden="true" />
                <span>{todayLabel}</span>
              </div>
            )}

            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={refreshing}
                className="btn-primary"
                style={{ padding: '0.5rem 0.95rem', fontSize: '0.8rem' }}
              >
                <RefreshCw
                  size={14}
                  style={{
                    transform: refreshing ? 'rotate(360deg)' : 'none',
                    transition: 'transform 600ms linear',
                  }}
                />
                Sincronizar
              </button>
            )}
            {headerAction}
          </div>
        </div>

        <main
          style={{
            flex: 1,
            padding: '1rem clamp(1rem, 2vw, 2rem) 2.2rem',
            width: '100%',
            overflowX: 'clip',
          }}
        >
          <div
            key={activeTab}
            className={navDirection === 'backward' ? 'higea-section-backward' : 'higea-section-forward'}
          >
            {children}
          </div>
        </main>
      </div>

      {show2faModal && <TwoFactorSettingsModal onClose={() => setShow2faModal(false)} />}
    </div>
  );
}
