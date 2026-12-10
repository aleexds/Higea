import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Home,
  Calendar,
  HeartPulse,
  FileText,
  User,
  Sparkles,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { patientApi } from '../services/patientApi';
import MobileOnlyLockScreen from '../components/patient/MobileOnlyLockScreen';
import PatientSplashIntro from '../components/patient/PatientSplashIntro';
import PatientMobileHome from '../components/patient/PatientMobileHome';
import '../styles/patient-mobile.css';

const MOBILE_MAX_WIDTH = 540;

const TABS = [
  { id: 'home', label: 'Inicio', icon: Home },
  { id: 'appointments', label: 'Citas', icon: Calendar },
  { id: 'care', label: 'Mi Plan de Salud', icon: HeartPulse },
  { id: 'records', label: 'Expediente y Reportes', icon: FileText },
  { id: 'profile', label: 'Mi Perfil', icon: User },
];

export default function PatientMobileAppPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth <= MOBILE_MAX_WIDTH : true
  );
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState('home');
  const [slideDir, setSlideDir] = useState('right'); // 'right' | 'left'
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  const touchStartRef = useRef({ x: 0, y: 0, ignored: false });

  // Vigilancia en tiempo real del tamaño de pantalla: estricto solo celular
  useEffect(() => {
    const checkViewport = () => {
      setIsMobileViewport(window.innerWidth <= MOBILE_MAX_WIDTH);
    };
    checkViewport();
    window.addEventListener('resize', checkViewport);
    window.addEventListener('orientationchange', checkViewport);
    return () => {
      window.removeEventListener('resize', checkViewport);
      window.removeEventListener('orientationchange', checkViewport);
    };
  }, []);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await patientApi.getOverview();
      setOverview(res?.data || null);
    } catch {
      // Silencioso en UI móvil; mantiene datos previos si falla red
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isMobileViewport) return undefined;
    loadOverview();

    // Sincronización automática en vivo al regresar a la app o cada 30s para reflejar cambios de los doctores
    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        loadOverview();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    const intervalId = setInterval(loadOverview, 30000);

    return () => {
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
      clearInterval(intervalId);
    };
  }, [isMobileViewport, loadOverview]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const switchTab = useCallback((nextTabId) => {
    setActiveTab((prev) => {
      if (prev === nextTabId) return prev;
      const prevIdx = TABS.findIndex((t) => t.id === prev);
      const nextIdx = TABS.findIndex((t) => t.id === nextTabId);
      setSlideDir(nextIdx >= prevIdx ? 'right' : 'left');
      return nextTabId;
    });
  }, []);

  // Gestos táctiles de deslizamiento horizontal entre secciones
  const handleTouchStart = (e) => {
    if (!e.touches || e.touches.length !== 1) return;
    const ignored = Boolean(e.target?.closest?.('[data-no-tab-swipe="true"]'));
    touchStartRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      ignored,
    };
  };

  const handleTouchEnd = (e) => {
    if (touchStartRef.current.ignored || !e.changedTouches || e.changedTouches.length !== 1) return;
    const dx = e.changedTouches[0].clientX - touchStartRef.current.x;
    const dy = e.changedTouches[0].clientY - touchStartRef.current.y;
    // Solo dispara cambio de pestaña si el gesto es claramente horizontal (> 58px y predominante sobre vertical)
    if (Math.abs(dx) < 58 || Math.abs(dx) < Math.abs(dy) * 1.35) return;

    const curIdx = TABS.findIndex((t) => t.id === activeTab);
    if (dx < 0 && curIdx < TABS.length - 1) {
      switchTab(TABS[curIdx + 1].id);
    } else if (dx > 0 && curIdx > 0) {
      switchTab(TABS[curIdx - 1].id);
    }
  };

  // Bloqueo estricto fuera de vista celular
  if (!isMobileViewport) {
    return <MobileOnlyLockScreen userName={user?.full_name} onLogout={handleLogout} />;
  }

  const upcomingCount = (overview?.appointments || []).filter(
    (a) => a.status === 'scheduled' || a.status === 'confirmed'
  ).length;
  const activeTabMeta = TABS.find((t) => t.id === activeTab) || TABS[0];

  return (
    <div className="pm-app-root">
      {showSplash && <PatientSplashIntro onFinish={() => setShowSplash(false)} />}

      <main
        className="pm-tab-stage"
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          key={activeTab}
          className={slideDir === 'right' ? 'pm-slide-from-right' : 'pm-slide-from-left'}
        >
          {activeTab === 'home' ? (
            <PatientMobileHome
              user={user}
              overview={overview}
              loading={loading}
              onRefresh={loadOverview}
              onNavigateTab={switchTab}
              onLogout={handleLogout}
            />
          ) : (
            <div style={{ padding: '2rem 1.25rem', display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center', gap: '1rem', marginTop: '2.5rem' }}>
              <div
                style={{
                  width: '66px',
                  height: '66px',
                  borderRadius: '22px',
                  background: 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: '0 16px 34px -12px rgba(13, 148, 136, 0.55)',
                }}
              >
                <activeTabMeta.icon size={30} />
              </div>
              <div>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.08em',
                    color: '#0F766E',
                    backgroundColor: 'rgba(13, 148, 136, 0.1)',
                    padding: '0.2rem 0.62rem',
                    borderRadius: '999px',
                  }}
                >
                  <Sparkles size={11} /> Siguiente fase
                </span>
                <h2 style={{ margin: '0.55rem 0 0.25rem', fontFamily: 'var(--font-display)', fontSize: '1.25rem', color: '#0F172A' }}>
                  {activeTabMeta.label}
                </h2>
                <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748B', maxWidth: '280px', lineHeight: 1.5 }}>
                  Esta sección móvil está lista para desarrollarse a continuación. Desliza hacia la derecha o toca el ícono de inicio para volver.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.6rem', marginTop: '0.35rem' }}>
                <button
                  type="button"
                  onClick={() => switchTab('home')}
                  className="btn-primary"
                  style={{ padding: '0.54rem 1.05rem', fontSize: '0.8rem', borderRadius: '13px' }}
                >
                  Volver al inicio
                </button>
                {activeTab === 'profile' && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="btn-ghost-light"
                    style={{ padding: '0.54rem 0.95rem', fontSize: '0.8rem', borderRadius: '13px' }}
                  >
                    <LogOut size={14} /> Salir
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Barra de navegación inferior: SOLO ICONOS visibles */}
      <nav className="pm-bottom-nav-wrap" aria-label="Navegación del portal de paciente">
        <div className="pm-bottom-nav">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            const showDot = tab.id === 'appointments' && upcomingCount > 0 && !active;
            return (
              <button
                key={tab.id}
                type="button"
                aria-label={tab.label}
                title={tab.label}
                onClick={() => switchTab(tab.id)}
                className={`pm-nav-btn ${active ? 'is-active' : ''}`}
              >
                <Icon size={22} strokeWidth={active ? 2.3 : 1.9} />
                {showDot && <span className="pm-nav-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
