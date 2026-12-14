import React, { useEffect, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  Smartphone,
  Download,
  ExternalLink,
  CheckCircle2,
  ShieldCheck,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import HigeaLogo from '../components/HigeaLogo';
import { useAuth } from '../context/AuthContext';
import {
  APK_DOWNLOAD_PATH,
  isPatientAppRuntime,
  triggerOpenHigeaApp,
} from '../utils/appPlatform';

export default function PatientAppRedirectPage({ defaultMode = 'blocked' }) {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const { isAuthenticated, user, logout } = useAuth();

  const mode = location.state?.mode || searchParams.get('mode') || defaultMode;
  const fullName = location.state?.fullName || '';
  const isFallback = searchParams.get('fallback') === '1';

  const [attemptCount, setAttemptCount] = useState(0);
  const [redirectNotice, setRedirectNotice] = useState(
    isFallback
      ? 'No detectamos la app instalada en este dispositivo. Puedes descargarla aquí abajo o volver a intentar abrirla.'
      : 'Intentando abrir la aplicación oficial de Higea...'
  );

  // Cerrar cualquier sesión web residual de paciente para mantener bloqueo estricto en navegador
  useEffect(() => {
    if (isPatientAppRuntime()) return;
    if (!isAuthenticated || !user) return;
    const roles = Array.isArray(user.roles) ? user.roles : [];
    const isPatientOnly =
      roles.length === 0 ||
      (roles.includes('patient') && !roles.includes('doctor') && !roles.includes('admin'));
    if (isPatientOnly) {
      logout().catch(() => {});
    }
  }, [isAuthenticated, user, logout]);

  // Intento automático de apertura de la App al entrar desde registro o login
  useEffect(() => {
    if (isFallback || isPatientAppRuntime()) return undefined;
    const timer = window.setTimeout(() => {
      setAttemptCount((n) => n + 1);
      triggerOpenHigeaApp();
    }, 650);
    return () => window.clearTimeout(timer);
  }, [isFallback]);

  const handleManualRedirect = () => {
    setAttemptCount((n) => n + 1);
    setRedirectNotice(
      'Reintentando abrir la App de Higea... Si aún no la tienes instalada, descárgala con el botón de abajo.'
    );
    triggerOpenHigeaApp();
  };

  const isRegistered = mode === 'registered';
  const isLogin = mode === 'login';

  const badgeText = isRegistered
    ? 'Cuenta creada con éxito'
    : isLogin
    ? 'Acceso exclusivo en la App'
    : 'Solo disponible en la App Móvil';

  const title = isRegistered
    ? fullName
      ? `¡Cuenta lista, ${fullName.split(' ')[0]}!`
      : '¡Tu cuenta de paciente está lista!'
    : isLogin
    ? 'Continúa en la App de Higea'
    : 'El Portal de Pacientes solo funciona en la App';

  const description = isRegistered
    ? 'Tu registro se completó correctamente. Por seguridad clínica, el portal de pacientes únicamente se abre desde la aplicación móvil de Higea.'
    : isLogin
    ? 'El inicio de sesión para pacientes está restringido al navegador web. Te estamos redirigiendo a la aplicación oficial de Higea.'
    : 'Por seguridad de tu expediente y para usar Teles por voz, escáner nutricional y ejercicios 3D, el portal de pacientes solo está disponible en la aplicación móvil.';

  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        background:
          'radial-gradient(circle at 18% 12%, rgba(13, 148, 136, 0.14), transparent 46%), radial-gradient(circle at 86% 88%, rgba(14, 165, 233, 0.12), transparent 46%), #F8FAFC',
        color: '#0F172A',
        fontFamily: 'Inter, system-ui, -apple-system, sans-serif',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '480px',
          backgroundColor: 'rgba(255, 255, 255, 0.94)',
          backdropFilter: 'blur(16px)',
          border: '1px solid rgba(15, 23, 42, 0.08)',
          borderRadius: '26px',
          padding: '2rem 1.75rem',
          boxShadow: '0 24px 60px -24px rgba(15, 23, 42, 0.22)',
          textAlign: 'center',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '1.25rem' }}>
          <HigeaLogo variant="positive" size="md" />
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.35rem 0.85rem',
            borderRadius: '999px',
            backgroundColor: isRegistered ? 'rgba(16, 185, 129, 0.12)' : 'rgba(13, 148, 136, 0.1)',
            color: isRegistered ? '#047857' : '#0F766E',
            fontSize: '0.78rem',
            fontWeight: 700,
            marginBottom: '1rem',
          }}
        >
          {isRegistered ? <CheckCircle2 size={15} /> : <Smartphone size={15} />}
          <span>{badgeText}</span>
        </div>

        <h1
          style={{
            fontSize: '1.5rem',
            lineHeight: 1.25,
            fontWeight: 800,
            letterSpacing: '-0.02em',
            color: '#0F172A',
            margin: '0 0 0.75rem',
          }}
        >
          {title}
        </h1>

        <p
          style={{
            fontSize: '0.94rem',
            lineHeight: 1.55,
            color: '#475569',
            margin: '0 0 1.25rem',
          }}
        >
          {description}
        </p>

        {/* Estado del intento de redirección */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            padding: '0.7rem 0.9rem',
            borderRadius: '14px',
            backgroundColor: '#F1F5F9',
            border: '1px solid #E2E8F0',
            fontSize: '0.82rem',
            color: '#334155',
            marginBottom: '1.25rem',
          }}
        >
          <RefreshCw
            size={14}
            style={{
              flexShrink: 0,
              color: '#0D9488',
            }}
          />
          <span>{redirectNotice}</span>
        </div>

        {/* Botón principal: ¿No fuiste redirigido? Haz clic aquí */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <button
            type="button"
            onClick={handleManualRedirect}
            style={{
              width: '100%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.55rem',
              padding: '0.9rem 1.2rem',
              borderRadius: '14px',
              border: 'none',
              background: 'linear-gradient(135deg, #0D9488 0%, #0F766E 100%)',
              color: '#FFFFFF',
              fontSize: '0.95rem',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 10px 24px -8px rgba(13, 148, 136, 0.55)',
            }}
          >
            <ExternalLink size={17} />
            <span>¿No fuiste redirigido? Haz clic aquí</span>
          </button>

          {/* Botón de descarga de la App */}
          <a
            href={APK_DOWNLOAD_PATH}
            download="Higea-Paciente.apk"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              width: '100%',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.55rem',
              padding: '0.88rem 1.2rem',
              borderRadius: '14px',
              border: '1.5px solid #0D9488',
              backgroundColor: '#F0FDFA',
              color: '#0F766E',
              fontSize: '0.93rem',
              fontWeight: 700,
              textDecoration: 'none',
              boxSizing: 'border-box',
            }}
          >
            <Download size={17} />
            <span>Descargar App Higea (Android)</span>
          </a>
        </div>

        {attemptCount > 0 && (
          <p
            style={{
              fontSize: '0.76rem',
              color: '#64748B',
              margin: '0.85rem 0 0',
              lineHeight: 1.45,
            }}
          >
            ¿Estás desde una computadora? Descarga el archivo APK o abre{' '}
            <strong>higea-bay.vercel.app</strong> desde tu celular Android para instalar la app.
          </p>
        )}

        <div
          style={{
            marginTop: '1.45rem',
            paddingTop: '1.15rem',
            borderTop: '1px solid #E2E8F0',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.6rem',
            alignItems: 'center',
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.75rem',
              color: '#64748B',
            }}
          >
            <ShieldCheck size={14} color="#0D9488" />
            <span>Protegido bajo Ley N.º 8968 · Expediente Clínico Higea</span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '1rem',
              flexWrap: 'wrap',
              marginTop: '0.2rem',
            }}
          >
            <Link
              to="/"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontSize: '0.84rem',
                fontWeight: 600,
                color: '#0F766E',
                textDecoration: 'none',
              }}
            >
              <ArrowLeft size={14} />
              <span>Volver al inicio</span>
            </Link>
            <span style={{ color: '#CBD5E1' }}>•</span>
            <Link
              to="/login"
              style={{
                fontSize: '0.84rem',
                fontWeight: 600,
                color: '#475569',
                textDecoration: 'none',
              }}
            >
              Acceso Médicos / Admin
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
