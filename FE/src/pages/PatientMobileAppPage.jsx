import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Home,
  Calendar,
  HeartPulse,
  FileText,
  Sparkles,
  User,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { patientApi } from '../services/patientApi';
import MobileOnlyLockScreen from '../components/patient/MobileOnlyLockScreen';
import PatientSplashIntro from '../components/patient/PatientSplashIntro';
import PatientMobileHome from '../components/patient/PatientMobileHome';
import PatientMobileAppointments from '../components/patient/PatientMobileAppointments';
import PatientMobileCarePlan from '../components/patient/PatientMobileCarePlan';
import PatientMobileRecords from '../components/patient/PatientMobileRecords';
import PatientMobileAssistant from '../components/patient/PatientMobileAssistant';
import PatientMobileProfile from '../components/patient/PatientMobileProfile';
import { isCapacitorNative, isPatientAppRuntime } from '../utils/appPlatform';
import PatientAppRedirectPage from './PatientAppRedirectPage';
import '../styles/patient-mobile.css';

const MOBILE_MAX_WIDTH = 540;

const TABS = [
  { id: 'home', label: 'Inicio', icon: Home },
  { id: 'appointments', label: 'Citas', icon: Calendar },
  { id: 'care', label: 'Mi Plan de Salud', icon: HeartPulse },
  { id: 'records', label: 'Expediente y Reportes', icon: FileText },
  { id: 'assistant', label: 'Teles', icon: Sparkles },
  { id: 'profile', label: 'Mi Perfil', icon: User },
];

export default function PatientMobileAppPage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== 'undefined' ? isCapacitorNative() || window.innerWidth <= MOBILE_MAX_WIDTH : true
  );
  const [showSplash, setShowSplash] = useState(true);
  const [activeTab, setActiveTab] = useState(() => {
    if (typeof window === 'undefined') return 'home';
    const param = new URLSearchParams(window.location.search).get('tab');
    return TABS.some((t) => t.id === param) ? param : 'home';
  });
  const [slideDir, setSlideDir] = useState('right'); // 'right' | 'left'
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  const touchStartRef = useRef({ x: 0, y: 0, ignored: false });
  const inAppRuntime = isPatientAppRuntime();

  // Vigilancia en tiempo real del tamaño de pantalla: estricto solo celular
  useEffect(() => {
    const checkViewport = () => {
      setIsMobileViewport(isCapacitorNative() || window.innerWidth <= MOBILE_MAX_WIDTH);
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
    navigate('/patient-login', { replace: true });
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

  // Bloqueo estricto en navegador web: solo accesible desde la App instalada
  if (!inAppRuntime) {
    return <PatientAppRedirectPage defaultMode="blocked" />;
  }

  // Bloqueo estricto fuera de vista celular
  if (!isMobileViewport) {
    return (
      <div key="pm-desktop-lock">
        <MobileOnlyLockScreen userName={user?.full_name} onLogout={handleLogout} />
      </div>
    );
  }

  const upcomingCount = (overview?.appointments || []).filter(
    (a) => a.status === 'scheduled' || a.status === 'confirmed'
  ).length;

  return (
    <div key="pm-mobile-shell" className="pm-app-root">
      {showSplash ? <PatientSplashIntro key="pm-splash" onFinish={() => setShowSplash(false)} /> : null}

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
          ) : activeTab === 'appointments' ? (
            <PatientMobileAppointments
              appointments={overview?.appointments || []}
              loading={loading}
              onRefresh={loadOverview}
            />
          ) : activeTab === 'care' ? (
            <PatientMobileCarePlan
              overview={overview}
              loading={loading}
              onRefresh={loadOverview}
            />
          ) : activeTab === 'records' ? (
            <PatientMobileRecords
              overview={overview}
              loading={loading}
              onRefresh={loadOverview}
            />
          ) : activeTab === 'assistant' ? (
            <PatientMobileAssistant user={user} onDataMutated={loadOverview} />
          ) : (
            <PatientMobileProfile
              user={user}
              overview={overview}
              loading={loading}
              onRefresh={loadOverview}
              onLogout={handleLogout}
            />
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
