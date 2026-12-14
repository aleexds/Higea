import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  Check,
  ShieldCheck,
  ChevronDown,
  UserCheck,
  Plus,
  RefreshCw,
  ScanLine,
  KeyRound,
  UserPlus,
} from 'lucide-react';
import HigeaLogo from '../components/HigeaLogo';
import HigeaAuthScene3D from '../components/HigeaAuthScene3D';
import LegalDocumentModal from '../components/LegalDocumentModal';
import { useAuth, getHomeRouteForRoles } from '../context/AuthContext';
import { authApi } from '../services/api';
import { APK_DOWNLOAD_PATH, isPatientAppRuntime } from '../utils/appPlatform';

const CEDULA_REGEX = /^(\d-\d{4}-\d{4}|\d{9}|\d{11,12}|3-\d{3}-\d{6})$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const DEMO_ACCOUNTS = [
  { label: 'Ortodoncia', name: 'Dra. Elena Ramos', identifier: 'elena.ramos@higea.cr', role: 'doctor_dental', tag: 'Escáner FDI' },
  { label: 'Imágenes Médicas', name: 'Dr. Roberto Méndez', identifier: 'roberto.mendez@higea.cr', role: 'doctor_imaging', tag: 'PACS · RX · US' },
  { label: 'Fisioterapia', name: 'Licda. Camila Vargas', identifier: 'camila.vargas@higea.cr', role: 'doctor_physio', tag: '3D Rehab' },
  { label: 'Nutrición Clínica', name: 'Lic. Andrés Alfaro', identifier: 'andres.alfaro@higea.cr', role: 'doctor_nutrition', tag: '3D Metabólico' },
  { label: 'Medicina General', name: 'Dra. Valeria Méndez', identifier: 'valeria.mendez@higea.cr', role: 'doctor_general', tag: 'Gemelo 3D · CIE-10' },
  { label: 'Paciente', name: 'Carlos Morales', identifier: 'carlos.morales@higea.cr', role: 'patient', tag: 'App Móvil' },
  { label: 'Administrador', name: 'Alex Fabián Cubero', identifier: 'admin@higea.cr', role: 'admin', tag: 'Gestión Clínica' },
  { label: 'Auditor Ley 8968', name: 'Lic. Mariana Solís', identifier: 'auditor@higea.cr', role: 'auditor', tag: 'Cumplimiento' },
];

export function evaluatePasswordRules(password) {
  return [
    { key: 'len', label: 'Mín. 8 caracteres', ok: password.length >= 8 },
    { key: 'upper', label: 'Mayúscula', ok: /[A-Z]/.test(password) },
    { key: 'lower', label: 'Minúscula', ok: /[a-z]/.test(password) },
    { key: 'num', label: 'Número', ok: /\d/.test(password) },
    { key: 'sym', label: 'Símbolo (!@#)', ok: /[^A-Za-z\d]/.test(password) },
  ];
}

function isValidCedulaInput(raw) {
  const compact = raw.trim().replace(/\s+/g, '');
  return CEDULA_REGEX.test(compact);
}

/**
 * Portal Biométrico 3D de Acceso y Registro Higea.
 * Escenario Three.js a pantalla completa (100vw × 100dvh) con núcleo cristalino orbital + doble hélice
 * reactivos en tiempo real, consola flotante de vidrio esmerilado y telemetría HUD periférica.
 * Conserva 100% de campos BD, reglas de cédula CR/DIMEX, contraseñas y consentimientos Ley N.º 8968.
 */
export default function AuthSliderPage() {
  const { isAuthenticated, homeRoute, login, completeTwoFactorLogin, register, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isRegister = location.pathname === '/register';
  const successBanner = location.state?.message || '';

  // Pulso interactivo enviado al escenario 3D
  const [pulseTrigger, setPulseTrigger] = useState(0);
  const trigger3DPulse = () => setPulseTrigger((n) => n + 1);

  // Estado de Login
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [showDemoMobile, setShowDemoMobile] = useState(false);

  // Estado de Registro
  const [regForm, setRegForm] = useState({
    full_name: '',
    cedula: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
    accept_privacy: false,
    accept_terms: false,
  });
  const [showOptionalContact, setShowOptionalContact] = useState(false);
  const [showRegPass, setShowRegPass] = useState(false);
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState('');
  const [regFieldErrors, setRegFieldErrors] = useState({});
  const [legalModalType, setLegalModalType] = useState(null);
  const [captcha, setCaptcha] = useState({ token: '', svg: '' });
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);
  const [pending2fa, setPending2fa] = useState(null);
  const [totpCode, setTotpCode] = useState('');
  const [totpLoading, setTotpLoading] = useState(false);

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    try {
      const res = await authApi.getCaptcha();
      setCaptcha({
        token: res?.data?.captcha_token || '',
        svg: res?.data?.image_svg || '',
      });
      setCaptchaAnswer('');
    } catch {
      // ignore
    } finally {
      setCaptchaLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCaptcha();
  }, [isRegister, loadCaptcha]);

  const passwordRules = useMemo(() => evaluatePasswordRules(regForm.password), [regForm.password]);
  const passedRulesCount = useMemo(() => passwordRules.filter((r) => r.ok).length, [passwordRules]);
  const isPasswordStrong = passedRulesCount === passwordRules.length;

  // Progreso vivo (0..1) que ilumina el núcleo 3D y la barra superior de escaneo
  const progressRatio = useMemo(() => {
    if (!isRegister) {
      let score = 0;
      if (loginIdentifier.trim().length >= 4) score += 0.5;
      if (loginPassword.length >= 6) score += 0.5;
      return score;
    }
    let checks = 0;
    if (regForm.full_name.trim().length >= 3) checks += 1;
    if (isValidCedulaInput(regForm.cedula)) checks += 1;
    checks += passedRulesCount / passwordRules.length;
    if (regForm.confirmPassword && regForm.confirmPassword === regForm.password) checks += 0.5;
    if (regForm.accept_privacy && regForm.accept_terms) checks += 1;
    return Math.min(1, checks / 4.5);
  }, [isRegister, loginIdentifier, loginPassword, regForm, passedRulesCount, passwordRules.length]);

  if (isAuthenticated) {
    if (!isPatientAppRuntime() && homeRoute === '/patient') {
      return <Navigate to="/open-app" replace state={{ mode: 'login' }} />;
    }
    return <Navigate to={homeRoute} replace />;
  }

  const switchMode = (targetRegister) => {
    setLoginError('');
    setRegError('');
    trigger3DPulse();
    navigate(targetRegister ? '/register' : '/login', { replace: false });
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setLoginError('');

    const trimmed = loginIdentifier.trim();
    if (!trimmed || !loginPassword) {
      setLoginError('Ingresa tu cédula o correo y tu contraseña para continuar.');
      return;
    }
    if (!captchaAnswer.trim()) {
      setLoginError('Completa el código anti-bot (CAPTCHA) para continuar.');
      return;
    }

    setLoginLoading(true);
    trigger3DPulse();
    try {
      const result = await login({
        identifier: trimmed,
        password: loginPassword,
        captcha_token: captcha.token,
        captcha_answer: captchaAnswer.trim(),
      });
      if (result?.requires_2fa && result?.pending_2fa_token) {
        setPending2fa({ token: result.pending_2fa_token, user: result.user });
        setTotpCode('');
        return;
      }
      const roles = Array.isArray(result?.roles) ? result.roles : [];
      if (!isPatientAppRuntime() && roles.includes('patient') && !roles.includes('doctor') && !roles.includes('admin')) {
        await logout();
        navigate('/open-app', {
          replace: true,
          state: { mode: 'login', fullName: result?.full_name || '' },
        });
        return;
      }
      navigate(getHomeRouteForRoles(result.roles), { replace: true });
    } catch (err) {
      setLoginError(err?.message || 'No pudimos iniciar sesión. Verifica tus datos.');
      loadCaptcha();
    } finally {
      setLoginLoading(false);
    }
  };

  const handleVerify2faSubmit = async (e) => {
    e.preventDefault();
    if (!pending2fa?.token || totpCode.trim().length < 6) {
      setLoginError('Ingresa el código de 6 dígitos de Google Authenticator.');
      return;
    }
    setLoginError('');
    setTotpLoading(true);
    try {
      const loggedUser = await completeTwoFactorLogin({
        pending_2fa_token: pending2fa.token,
        code: totpCode.trim(),
      });
      const roles = Array.isArray(loggedUser?.roles) ? loggedUser.roles : [];
      if (!isPatientAppRuntime() && roles.includes('patient') && !roles.includes('doctor') && !roles.includes('admin')) {
        await logout();
        setPending2fa(null);
        navigate('/open-app', {
          replace: true,
          state: { mode: 'login', fullName: loggedUser?.full_name || '' },
        });
        return;
      }
      navigate(getHomeRouteForRoles(loggedUser.roles), { replace: true });
    } catch (err) {
      setLoginError(err?.message || 'Código de Google Authenticator incorrecto.');
    } finally {
      setTotpLoading(false);
    }
  };

  const fillDemo = (demoIdentifier) => {
    setLoginIdentifier(demoIdentifier);
    setLoginPassword('Higea2026!');
    setLoginError('');
    trigger3DPulse();
  };

  const updateRegField = (name, value) => {
    setRegForm((prev) => ({ ...prev, [name]: value }));
    setRegFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const next = { ...prev };
      delete next[name];
      return next;
    });
    setRegError('');
  };

  const validateRegister = () => {
    const errs = {};
    if (regForm.full_name.trim().length < 3) {
      errs.full_name = 'Ingresa tu nombre completo (mínimo 3 caracteres).';
    }
    if (!regForm.cedula.trim() || !isValidCedulaInput(regForm.cedula)) {
      errs.cedula = 'Ingresa tu cédula de Costa Rica (ej. 1-1425-0892 o 114250892) o DIMEX.';
    }
    if (regForm.email.trim() && !EMAIL_REGEX.test(regForm.email.trim())) {
      errs.email = 'Si ingresas un correo, verifica que esté bien escrito.';
    }
    if (regForm.phone.trim() && regForm.phone.trim().length < 8) {
      errs.phone = 'Si ingresas teléfono, debe tener al menos 8 dígitos.';
    }
    if (!isPasswordStrong) {
      errs.password = 'La contraseña debe cumplir todos los requisitos.';
    }
    if (regForm.password !== regForm.confirmPassword) {
      errs.confirmPassword = 'Las contraseñas no coinciden.';
    }
    if (!regForm.accept_privacy || !regForm.accept_terms) {
      errs.consents = 'Debes aceptar la Política de Privacidad y los Términos (Ley N.º 8968).';
    }
    return errs;
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setRegError('');

    const errs = validateRegister();
    if (Object.keys(errs).length > 0) {
      setRegFieldErrors(errs);
      if (errs.email || errs.phone) setShowOptionalContact(true);
      setRegError('Revisa los campos marcados antes de continuar.');
      return;
    }

    setRegLoading(true);
    trigger3DPulse();
    try {
      if (!captchaAnswer.trim()) {
        setRegError('Completa la verificación anti-bot (CAPTCHA) para crear tu cuenta.');
        setRegLoading(false);
        return;
      }

      const payload = {
        full_name: regForm.full_name.trim(),
        cedula: regForm.cedula.trim(),
        password: regForm.password,
        accept_privacy: regForm.accept_privacy,
        accept_terms: regForm.accept_terms,
        captcha_token: captcha.token,
        captcha_answer: captchaAnswer.trim(),
      };
      if (regForm.email.trim()) payload.email = regForm.email.trim();
      if (regForm.phone.trim()) payload.phone = regForm.phone.trim();

      const createdUser = await register(payload);
      const createdRoles = Array.isArray(createdUser?.roles) ? createdUser.roles : [];
      const isPatientOnly =
        createdRoles.length === 0 ||
        (createdRoles.includes('patient') && !createdRoles.includes('doctor') && !createdRoles.includes('admin'));

      if (!isPatientAppRuntime() && isPatientOnly) {
        await logout();
        navigate('/open-app', {
          replace: true,
          state: {
            mode: 'registered',
            fullName: createdUser?.full_name || regForm.full_name.trim(),
          },
        });
        return;
      }
      navigate(getHomeRouteForRoles(createdUser.roles), { replace: true });
    } catch (err) {
      if (Array.isArray(err?.errors) && err.errors.length > 0) {
        const mapped = {};
        err.errors.forEach((item) => {
          if (item?.field) mapped[item.field] = item.message;
        });
        setRegFieldErrors(mapped);
        if (mapped.email || mapped.phone) setShowOptionalContact(true);
      }
      setRegError(err?.message || 'No pudimos completar el registro. Intenta de nuevo.');
      loadCaptcha();
    } finally {
      setRegLoading(false);
    }
  };

  const handleAcceptLegal = (docType) => {
    if (docType === 'privacy_policy') updateRegField('accept_privacy', true);
    if (docType === 'terms_of_service') updateRegField('accept_terms', true);
    trigger3DPulse();
  };

  const activeError = isRegister ? Boolean(regError) : Boolean(loginError);
  const activeLoading = isRegister ? regLoading : loginLoading;

  return (
    <>
      {/* Escenario 3D interactivo en tema claro con desenfoque óptico suave */}
      <HigeaAuthScene3D
        mode={isRegister ? 'register' : 'login'}
        strengthProgress={progressRatio}
        isSubmitting={activeLoading}
        hasError={activeError}
        pulseTrigger={pulseTrigger}
      />

      <div className="higea-auth-stage">
        {/* ================================================================
            BARRA SUPERIOR MINIMALISTA — Inicio + Logo Higea · Sello Legal
            ================================================================ */}
        <header className="higea-auth-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <Link
              to="/"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.42rem',
                padding: '0.46rem 0.9rem',
                borderRadius: '999px',
                background: 'rgba(255, 255, 255, 0.72)',
                backdropFilter: 'blur(16px)',
                border: '1px solid rgba(13, 148, 136, 0.2)',
                boxShadow: '0 6px 18px -12px rgba(15, 23, 42, 0.18)',
                color: '#0F766E',
                fontSize: '0.8rem',
                fontWeight: 600,
                transition: 'border-color 180ms ease, background-color 180ms ease',
              }}
            >
              <ArrowLeft size={14} />
              <span>Inicio</span>
            </Link>

            <Link to="/" aria-label="Higea" style={{ display: 'inline-flex' }}>
              <HigeaLogo variant="positive" size="sm" />
            </Link>
          </div>

          <div
            className="higea-auth-topbar-right"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}
          >
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.45rem 0.92rem',
                borderRadius: '999px',
                background: 'rgba(255, 255, 255, 0.72)',
                backdropFilter: 'blur(16px)',
                border: '1px solid rgba(13, 148, 136, 0.2)',
                boxShadow: '0 6px 18px -12px rgba(15, 23, 42, 0.16)',
                color: '#0F766E',
                fontSize: '0.75rem',
                fontWeight: 600,
              }}
            >

            </span>
          </div>
        </header>

        {/* ================================================================
            ESCENARIO CENTRAL LIMPIO: Espacio 3D Izq · Cristal Central · HUD Der
            ================================================================ */}
        <main className="higea-auth-center-grid">
          {/* CENTRO: MONOLITO FLOTANTE DE VIDRIO ESMERILADO (LOGIN O REGISTRO) */}
          <section
            className="higea-auth-monolith-wrap"
            style={{
              maxWidth: isRegister ? '540px' : '475px',
              transition: 'max-width 420ms var(--ease-out-expo)',
            }}
          >
            <div key={isRegister ? 'portal-register' : 'portal-login'} className="higea-auth-monolith higea-portal-reveal">
              {/* Barra luminosa superior reactiva al progreso */}
              <div
                aria-hidden="true"
                style={{
                  height: '4px',
                  width: '100%',
                  background: 'rgba(13, 148, 136, 0.12)',
                  position: 'relative',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${Math.max(14, Math.round(progressRatio * 100))}%`,
                    background: activeError
                      ? 'linear-gradient(90deg, #F43F5E 0%, #FB7185 100%)'
                      : 'linear-gradient(90deg, #0D9488 0%, #14B8A6 60%, #5EEAD4 100%)',
                    transition: 'width 320ms var(--ease-out-expo), background 240ms ease',
                  }}
                />
              </div>

              <div className="higea-auth-stagger" style={{ padding: isRegister ? 'clamp(1.35rem, 2.8vw, 1.9rem)' : 'clamp(1.6rem, 3.2vw, 2.2rem)' }}>
                {!isRegister ? (
                  /* ========================== MODO LOGIN ========================== */
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.45rem' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          letterSpacing: '0.14em',
                          textTransform: 'uppercase',
                          color: '#0D9488',
                        }}
                      >
                        <KeyRound size={13} />
                        Portal de Acceso Seguro
                      </span>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          padding: '0.2rem 0.58rem',
                          borderRadius: '999px',
                          backgroundColor: 'rgba(13, 148, 136, 0.1)',
                          color: '#0F766E',
                        }}
                      >
                        Cédula · Correo
                      </span>
                    </div>

                    <h1
                      style={{
                        margin: '0 0 0.35rem',
                        fontFamily: 'var(--font-display)',
                        fontWeight: 300,
                        fontSize: 'clamp(1.55rem, 2.6vw, 1.95rem)',
                        color: '#0F172A',
                        letterSpacing: '-0.025em',
                      }}
                    >
                      Bienvenido a <strong style={{ fontWeight: 600 }}>Higea</strong>
                    </h1>
                    <p style={{ margin: '0 0 1.35rem', fontSize: '0.88rem', color: '#475569', lineHeight: 1.55 }}>
                      Ingresa con tu cédula de identidad o correo electrónico para abrir tu espacio clínico.
                    </p>

                    {successBanner && (
                      <div
                        role="status"
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '0.55rem',
                          padding: '0.8rem 0.95rem',
                          borderRadius: '14px',
                          backgroundColor: 'rgba(13, 148, 136, 0.09)',
                          border: '1px solid rgba(13, 148, 136, 0.25)',
                          color: '#0F766E',
                          fontSize: '0.84rem',
                          marginBottom: '1rem',
                        }}
                      >
                        <CheckCircle2 size={16} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                        <span>{successBanner}</span>
                      </div>
                    )}

                    {loginError && (
                      <div
                        role="alert"
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '0.55rem',
                          padding: '0.8rem 0.95rem',
                          borderRadius: '14px',
                          backgroundColor: 'rgba(239, 68, 68, 0.08)',
                          border: '1px solid rgba(239, 68, 68, 0.24)',
                          color: '#B91C1C',
                          fontSize: '0.84rem',
                          marginBottom: '1rem',
                        }}
                      >
                        <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                        <span>{loginError}</span>
                      </div>
                    )}

                    {pending2fa ? (
                      <form onSubmit={handleVerify2faSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                        <div style={{ padding: '0.85rem 1rem', borderRadius: '14px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.25)', fontSize: '0.82rem', color: '#0F766E' }}>
                          <strong>Verificación en dos pasos (Google Authenticator)</strong>
                          <div style={{ marginTop: '0.2rem', color: '#334155', fontSize: '0.78rem' }}>
                            Hola {pending2fa.user?.full_name || 'usuario'}, abre Google Authenticator e ingresa el código de 6 dígitos para entrar.
                          </div>
                        </div>

                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          autoFocus
                          className="higea-input"
                          style={{ width: '100%', textAlign: 'center', fontSize: '1.35rem', fontWeight: 800, letterSpacing: '0.4em', padding: '0.78rem' }}
                          placeholder="000000"
                          value={totpCode}
                          onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        />

                        <button
                          type="submit"
                          disabled={totpLoading || totpCode.length < 6}
                          className="btn-primary"
                          style={{ width: '100%', padding: '0.84rem 1.35rem' }}
                        >
                          {totpLoading ? 'Verificando código...' : 'Verificar código y entrar'}
                          {!totpLoading && <ArrowRight size={17} />}
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setPending2fa(null);
                            setTotpCode('');
                            setLoginError('');
                            loadCaptcha();
                          }}
                          className="btn-ghost-light"
                          style={{ width: '100%', justifyContent: 'center', padding: '0.6rem', fontSize: '0.82rem' }}
                        >
                          <ArrowLeft size={15} /> Volver al inicio de sesión
                        </button>
                      </form>
                    ) : (
                      <form onSubmit={handleLoginSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem' }}>
                      <div>
                        <label
                          htmlFor="slider-login-identifier"
                          style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.38rem' }}
                        >
                          Cédula o correo electrónico
                        </label>
                        <input
                          id="slider-login-identifier"
                          type="text"
                          autoComplete="username"
                          placeholder="1-1425-0892 o correo@ejemplo.cr"
                          value={loginIdentifier}
                          onFocus={trigger3DPulse}
                          onChange={(e) => setLoginIdentifier(e.target.value)}
                          className={`higea-input ${loginError && !loginIdentifier.trim() ? 'higea-input-error' : ''}`}
                          required
                        />
                      </div>

                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.38rem' }}>
                          <label htmlFor="slider-login-pass" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0F172A' }}>
                            Contraseña
                          </label>
                          <Link to="/forgot-password" style={{ fontSize: '0.78rem', fontWeight: 600, color: '#0D9488' }}>
                            ¿Olvidaste tu contraseña?
                          </Link>
                        </div>

                        <div style={{ position: 'relative' }}>
                          <input
                            id="slider-login-pass"
                            type={showLoginPass ? 'text' : 'password'}
                            autoComplete="current-password"
                            placeholder="Ingresa tu contraseña"
                            value={loginPassword}
                            onFocus={trigger3DPulse}
                            onChange={(e) => setLoginPassword(e.target.value)}
                            className={`higea-input ${loginError && !loginPassword ? 'higea-input-error' : ''}`}
                            style={{ paddingRight: '2.75rem' }}
                            required
                          />
                          <button
                            type="button"
                            aria-label={showLoginPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                            onClick={() => setShowLoginPass((prev) => !prev)}
                            style={{
                              position: 'absolute',
                              right: '0.65rem',
                              top: '50%',
                              transform: 'translateY(-50%)',
                              border: 'none',
                              background: 'transparent',
                              color: '#64748B',
                              padding: '0.3rem',
                              display: 'flex',
                            }}
                          >
                            {showLoginPass ? <EyeOff size={17} /> : <Eye size={17} />}
                          </button>
                        </div>
                      </div>

                      {/* Verificación anti-bot CAPTCHA firmado */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        <label style={{ fontSize: '0.74rem', fontWeight: 700, color: '#334155', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                          <ShieldCheck size={13} color="#0D9488" /> Verificación de seguridad (anti-bots)
                        </label>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          {captcha.svg ? (
                            <img src={captcha.svg} alt="Verificación CAPTCHA" style={{ height: '42px', borderRadius: '10px', flexShrink: 0 }} />
                          ) : (
                            <div style={{ width: '148px', height: '42px', borderRadius: '10px', backgroundColor: '#F0FDFA' }} />
                          )}
                          <button
                            type="button"
                            onClick={loadCaptcha}
                            disabled={captchaLoading}
                            aria-label="Generar nuevo CAPTCHA"
                            style={{
                              width: '38px',
                              height: '42px',
                              borderRadius: '10px',
                              border: '1px solid rgba(13, 148, 136, 0.24)',
                              backgroundColor: '#FFFFFF',
                              color: '#0F766E',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                              cursor: 'pointer',
                            }}
                          >
                            <RefreshCw size={15} className={captchaLoading ? 'animate-spin' : ''} />
                          </button>
                          <input
                            type="text"
                            inputMode="numeric"
                            className="higea-input"
                            style={{ flex: 1, height: '42px', padding: '0 0.75rem', fontSize: '0.88rem', fontWeight: 700 }}
                            placeholder="Resultado"
                            value={captchaAnswer}
                            onChange={(e) => setCaptchaAnswer(e.target.value)}
                          />
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={loginLoading}
                        className="btn-primary"
                        style={{ width: '100%', padding: '0.84rem 1.35rem', marginTop: '0.25rem', opacity: loginLoading ? 0.72 : 1 }}
                      >
                        {loginLoading ? 'Verificando acceso...' : 'Entrar a Higea'}
                        {!loginLoading && <ArrowRight size={17} />}
                      </button>
                    </form>
                    )}

                    {/* Accesos de demostración en móvil/tablet (en escritorio flotan en el HUD derecho) */}
                    <div className="higea-auth-demo-mobile" style={{ marginTop: '1.15rem' }}>
                      <button
                        type="button"
                        onClick={() => setShowDemoMobile((prev) => !prev)}
                        style={{
                          width: '100%',
                          padding: '0.58rem 0.85rem',
                          borderRadius: '12px',
                          border: '1px dashed rgba(13, 148, 136, 0.34)',
                          backgroundColor: 'rgba(13, 148, 136, 0.05)',
                          color: '#0D9488',
                          fontSize: '0.8rem',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                          <UserCheck size={15} />
                          Accesos rápidos de demostración
                        </span>
                        <ChevronDown
                          size={15}
                          style={{
                            transform: showDemoMobile ? 'rotate(180deg)' : 'rotate(0deg)',
                            transition: 'transform 200ms ease',
                          }}
                        />
                      </button>

                      {showDemoMobile && (
                        <div
                          className="higea-card-swap"
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                            gap: '0.48rem',
                            marginTop: '0.6rem',
                          }}
                        >
                          {DEMO_ACCOUNTS.map((acc) => (
                            <button
                              key={acc.identifier}
                              type="button"
                              onClick={() => fillDemo(acc.identifier)}
                              style={{
                                textAlign: 'left',
                                padding: '0.56rem 0.72rem',
                                borderRadius: '11px',
                                border:
                                  loginIdentifier === acc.identifier
                                    ? '1px solid #0D9488'
                                    : '1px solid rgba(15, 23, 42, 0.09)',
                                backgroundColor:
                                  loginIdentifier === acc.identifier ? 'rgba(13, 148, 136, 0.1)' : '#F8FAFC',
                              }}
                            >
                              <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#0F172A' }}>{acc.label}</div>
                              <div style={{ fontSize: '0.69rem', color: '#64748B', marginTop: '0.08rem' }}>{acc.name}</div>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div
                      style={{
                        marginTop: '1.25rem',
                        paddingTop: '1rem',
                        borderTop: '1px solid rgba(15, 23, 42, 0.08)',
                        textAlign: 'center',
                        fontSize: '0.86rem',
                        color: '#475569',
                      }}
                    >
                      ¿Aún no tienes cuenta?{' '}
                      <button
                        type="button"
                        onClick={() => switchMode(true)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          color: '#0D9488',
                          fontWeight: 700,
                          fontSize: '0.86rem',
                        }}
                      >
                        Crear cuenta ahora
                      </button>
                    </div>
                  </>
                ) : (
                  /* ========================== MODO REGISTRO ========================== */
                  <>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          letterSpacing: '0.14em',
                          textTransform: 'uppercase',
                          color: '#0D9488',
                        }}
                      >
                        <UserPlus size={13} />
                        Registro Sencillo · Costa Rica
                      </span>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          padding: '0.2rem 0.58rem',
                          borderRadius: '999px',
                          backgroundColor: 'rgba(16, 185, 129, 0.12)',
                          color: '#047857',
                        }}
                      >
                        {Math.round(progressRatio * 100)}% completado
                      </span>
                    </div>

                    <h1
                      style={{
                        margin: '0 0 0.28rem',
                        fontFamily: 'var(--font-display)',
                        fontWeight: 300,
                        fontSize: 'clamp(1.45rem, 2.4vw, 1.82rem)',
                        color: '#0F172A',
                        letterSpacing: '-0.025em',
                      }}
                    >
                      Crea tu expediente en <strong style={{ fontWeight: 600 }}>Higea</strong>
                    </h1>
                    <p style={{ margin: '0 0 1.05rem', fontSize: '0.84rem', color: '#475569', lineHeight: 1.5 }}>
                      Solo necesitas nombre, cédula y contraseña. Correo y teléfono son opcionales.
                    </p>

                    {regError && (
                      <div
                        role="alert"
                        style={{
                          display: 'flex',
                          alignItems: 'flex-start',
                          gap: '0.52rem',
                          padding: '0.72rem 0.88rem',
                          borderRadius: '13px',
                          backgroundColor: 'rgba(239, 68, 68, 0.08)',
                          border: '1px solid rgba(239, 68, 68, 0.24)',
                          color: '#B91C1C',
                          fontSize: '0.81rem',
                          marginBottom: '0.9rem',
                        }}
                      >
                        <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                        <span>{regError}</span>
                      </div>
                    )}

                    <form onSubmit={handleRegisterSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '0.78rem' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(205px, 1fr))', gap: '0.68rem' }}>
                        <div>
                          <label htmlFor="slider-reg-name" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                            Nombre completo *
                          </label>
                          <input
                            id="slider-reg-name"
                            type="text"
                            autoComplete="name"
                            placeholder="Ej. María Fernanda Solano"
                            value={regForm.full_name}
                            onFocus={trigger3DPulse}
                            onChange={(e) => updateRegField('full_name', e.target.value)}
                            className={`higea-input ${regFieldErrors.full_name ? 'higea-input-error' : ''}`}
                            style={{ padding: '0.68rem 0.86rem', fontSize: '0.89rem' }}
                            required
                          />
                          {regFieldErrors.full_name && (
                            <span style={{ display: 'block', fontSize: '0.72rem', color: '#DC2626', marginTop: '0.24rem' }}>
                              {regFieldErrors.full_name}
                            </span>
                          )}
                        </div>

                        <div>
                          <label htmlFor="slider-reg-cedula" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                            Cédula o DIMEX *
                          </label>
                          <input
                            id="slider-reg-cedula"
                            type="text"
                            inputMode="text"
                            placeholder="1-1425-0892 o 114250892"
                            value={regForm.cedula}
                            onFocus={trigger3DPulse}
                            onChange={(e) => updateRegField('cedula', e.target.value)}
                            className={`higea-input ${regFieldErrors.cedula ? 'higea-input-error' : ''}`}
                            style={{ padding: '0.68rem 0.86rem', fontSize: '0.89rem' }}
                            required
                          />
                          {regFieldErrors.cedula && (
                            <span style={{ display: 'block', fontSize: '0.72rem', color: '#DC2626', marginTop: '0.24rem' }}>
                              {regFieldErrors.cedula}
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.68rem' }}>
                        <div>
                          <label htmlFor="slider-reg-pass" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                            Contraseña *
                          </label>
                          <div style={{ position: 'relative' }}>
                            <input
                              id="slider-reg-pass"
                              type={showRegPass ? 'text' : 'password'}
                              autoComplete="new-password"
                              placeholder="Mín. 8 caracteres"
                              value={regForm.password}
                              onFocus={trigger3DPulse}
                              onChange={(e) => updateRegField('password', e.target.value)}
                              className={`higea-input ${regFieldErrors.password ? 'higea-input-error' : ''}`}
                              style={{ padding: '0.68rem 2.3rem 0.68rem 0.86rem', fontSize: '0.89rem' }}
                              required
                            />
                            <button
                              type="button"
                              aria-label={showRegPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                              onClick={() => setShowRegPass((prev) => !prev)}
                              style={{
                                position: 'absolute',
                                right: '0.52rem',
                                top: '50%',
                                transform: 'translateY(-50%)',
                                border: 'none',
                                background: 'transparent',
                                color: '#64748B',
                                padding: '0.25rem',
                                display: 'flex',
                              }}
                            >
                              {showRegPass ? <EyeOff size={15} /> : <Eye size={15} />}
                            </button>
                          </div>
                        </div>

                        <div>
                          <label htmlFor="slider-reg-confirm" style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                            Confirmar *
                          </label>
                          <input
                            id="slider-reg-confirm"
                            type={showRegPass ? 'text' : 'password'}
                            autoComplete="new-password"
                            placeholder="Repite contraseña"
                            value={regForm.confirmPassword}
                            onChange={(e) => updateRegField('confirmPassword', e.target.value)}
                            className={`higea-input ${regFieldErrors.confirmPassword ? 'higea-input-error' : ''}`}
                            style={{ padding: '0.68rem 0.86rem', fontSize: '0.89rem' }}
                            required
                          />
                        </div>
                      </div>

                      {/* Medidor visual de fortaleza + chips */}
                      <div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '0.28rem', marginBottom: '0.45rem' }}>
                          {passwordRules.map((rule, idx) => (
                            <div
                              key={rule.key}
                              style={{
                                height: '4px',
                                borderRadius: '999px',
                                backgroundColor: idx < passedRulesCount
                                  ? isPasswordStrong
                                    ? '#0D9488'
                                    : '#14B8A6'
                                  : '#E2E8F0',
                                transition: 'background-color 220ms ease',
                              }}
                            />
                          ))}
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.28rem' }}>
                          {passwordRules.map((rule) => (
                            <span
                              key={rule.key}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.2rem',
                                fontSize: '0.68rem',
                                fontWeight: 600,
                                padding: '0.16rem 0.46rem',
                                borderRadius: '999px',
                                backgroundColor: rule.ok ? 'rgba(13, 148, 136, 0.13)' : '#F1F5F9',
                                color: rule.ok ? '#0F766E' : '#64748B',
                                transition: 'background-color 180ms ease, color 180ms ease',
                              }}
                            >
                              <Check size={10} strokeWidth={2.7} style={{ opacity: rule.ok ? 1 : 0.35 }} />
                              {rule.label}
                            </span>
                          ))}
                        </div>
                        {regFieldErrors.confirmPassword && (
                          <span style={{ display: 'block', fontSize: '0.72rem', color: '#DC2626', marginTop: '0.28rem' }}>
                            {regFieldErrors.confirmPassword}
                          </span>
                        )}
                      </div>

                      {/* Contacto opcional */}
                      <div>
                        <button
                          type="button"
                          onClick={() => setShowOptionalContact((prev) => !prev)}
                          style={{
                            width: '100%',
                            padding: '0.5rem 0.8rem',
                            borderRadius: '11px',
                            border: '1px dashed rgba(15, 23, 42, 0.16)',
                            backgroundColor: '#F8FAFC',
                            color: '#475569',
                            fontSize: '0.78rem',
                            fontWeight: 500,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                          }}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.38rem' }}>
                            <Plus
                              size={14}
                              style={{
                                transform: showOptionalContact ? 'rotate(45deg)' : 'rotate(0deg)',
                                transition: 'transform 200ms ease',
                                color: '#0D9488',
                              }}
                            />
                            Agregar correo o teléfono (opcional)
                          </span>
                          <span style={{ fontSize: '0.69rem', color: '#94A3B8' }}>Opcional</span>
                        </button>

                        {showOptionalContact && (
                          <div
                            className="higea-card-swap"
                            style={{
                              display: 'grid',
                              gridTemplateColumns: '1fr 1fr',
                              gap: '0.65rem',
                              marginTop: '0.55rem',
                            }}
                          >
                            <div>
                              <label htmlFor="slider-reg-email" style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#334155', marginBottom: '0.24rem' }}>
                                Correo electrónico
                              </label>
                              <input
                                id="slider-reg-email"
                                type="email"
                                autoComplete="email"
                                placeholder="correo@ejemplo.cr"
                                value={regForm.email}
                                onChange={(e) => updateRegField('email', e.target.value)}
                                className={`higea-input ${regFieldErrors.email ? 'higea-input-error' : ''}`}
                                style={{ padding: '0.6rem 0.78rem', fontSize: '0.85rem' }}
                              />
                              {regFieldErrors.email && (
                                <span style={{ display: 'block', fontSize: '0.7rem', color: '#DC2626', marginTop: '0.2rem' }}>
                                  {regFieldErrors.email}
                                </span>
                              )}
                            </div>

                            <div>
                              <label htmlFor="slider-reg-phone" style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#334155', marginBottom: '0.24rem' }}>
                                Teléfono
                              </label>
                              <input
                                id="slider-reg-phone"
                                type="tel"
                                autoComplete="tel"
                                placeholder="+506 8888-0000"
                                value={regForm.phone}
                                onChange={(e) => updateRegField('phone', e.target.value)}
                                className={`higea-input ${regFieldErrors.phone ? 'higea-input-error' : ''}`}
                                style={{ padding: '0.6rem 0.78rem', fontSize: '0.85rem' }}
                              />
                              {regFieldErrors.phone && (
                                <span style={{ display: 'block', fontSize: '0.7rem', color: '#DC2626', marginTop: '0.2rem' }}>
                                  {regFieldErrors.phone}
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Consentimiento explícito Ley N.º 8968 */}
                      <div
                        style={{
                          padding: '0.72rem 0.88rem',
                          borderRadius: '13px',
                          backgroundColor: '#F8FAFC',
                          border: regFieldErrors.consents
                            ? '1px solid rgba(239, 68, 68, 0.45)'
                            : '1px solid rgba(13, 148, 136, 0.2)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.45rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.71rem', fontWeight: 700, color: '#0D9488' }}>
                          <ShieldCheck size={14} />
                          <span>Consentimiento Informado · Ley N.º 8968</span>
                        </div>

                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.78rem', color: '#334155', cursor: 'pointer', lineHeight: 1.38 }}>
                          <input
                            type="checkbox"
                            checked={regForm.accept_privacy}
                            onChange={(e) => {
                              updateRegField('accept_privacy', e.target.checked);
                              trigger3DPulse();
                            }}
                            style={{ marginTop: '0.12rem', accentColor: '#0D9488', width: '15px', height: '15px', flexShrink: 0 }}
                          />
                          <span>
                            Acepto la{' '}
                            <button
                              type="button"
                              onClick={() => setLegalModalType('privacy_policy')}
                              style={{ border: 'none', background: 'transparent', padding: 0, color: '#0D9488', fontWeight: 600, textDecoration: 'underline' }}
                            >
                              Política de Privacidad (Ley N.º 8968)
                            </button>
                            .
                          </span>
                        </label>

                        <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.78rem', color: '#334155', cursor: 'pointer', lineHeight: 1.38 }}>
                          <input
                            type="checkbox"
                            checked={regForm.accept_terms}
                            onChange={(e) => {
                              updateRegField('accept_terms', e.target.checked);
                              trigger3DPulse();
                            }}
                            style={{ marginTop: '0.12rem', accentColor: '#0D9488', width: '15px', height: '15px', flexShrink: 0 }}
                          />
                          <span>
                            Acepto los{' '}
                            <button
                              type="button"
                              onClick={() => setLegalModalType('terms_of_service')}
                              style={{ border: 'none', background: 'transparent', padding: 0, color: '#0D9488', fontWeight: 600, textDecoration: 'underline' }}
                            >
                              Términos y Condiciones de Uso
                            </button>
                            .
                          </span>
                        </label>

                        {regFieldErrors.consents && (
                          <span style={{ fontSize: '0.72rem', color: '#DC2626' }}>{regFieldErrors.consents}</span>
                        )}
                      </div>

                      {/* Verificación anti-bot CAPTCHA firmado */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        {captcha.svg ? (
                          <img src={captcha.svg} alt="Verificación CAPTCHA" style={{ height: '40px', borderRadius: '10px', flexShrink: 0 }} />
                        ) : (
                          <div style={{ width: '140px', height: '40px', borderRadius: '10px', backgroundColor: '#F0FDFA' }} />
                        )}
                        <button
                          type="button"
                          onClick={loadCaptcha}
                          disabled={captchaLoading}
                          aria-label="Generar nuevo CAPTCHA"
                          style={{
                            width: '36px',
                            height: '40px',
                            borderRadius: '10px',
                            border: '1px solid rgba(13, 148, 136, 0.24)',
                            backgroundColor: '#FFFFFF',
                            color: '#0F766E',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                            cursor: 'pointer',
                          }}
                        >
                          <RefreshCw size={14} className={captchaLoading ? 'animate-spin' : ''} />
                        </button>
                        <input
                          type="text"
                          inputMode="numeric"
                          className="higea-input"
                          style={{ flex: 1, height: '40px', padding: '0 0.7rem', fontSize: '0.84rem', fontWeight: 700 }}
                          placeholder="Resultado anti-bot"
                          value={captchaAnswer}
                          onChange={(e) => setCaptchaAnswer(e.target.value)}
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={regLoading}
                        className="btn-primary"
                        style={{ width: '100%', padding: '0.78rem 1.25rem', opacity: regLoading ? 0.72 : 1 }}
                      >
                        {regLoading ? 'Creando tu cuenta...' : 'Crear cuenta y entrar'}
                        {!regLoading && <ArrowRight size={17} />}
                      </button>
                    </form>

                    <div
                      style={{
                        marginTop: '0.95rem',
                        paddingTop: '0.85rem',
                        borderTop: '1px solid rgba(15, 23, 42, 0.08)',
                        textAlign: 'center',
                        fontSize: '0.84rem',
                        color: '#475569',
                      }}
                    >
                      ¿Ya tienes una cuenta?{' '}
                      <button
                        type="button"
                        onClick={() => switchMode(false)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          padding: 0,
                          color: '#0D9488',
                          fontWeight: 700,
                          fontSize: '0.84rem',
                        }}
                      >
                        Iniciar sesión
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* ALA DERECHA FLOTANTE (CRISTAL CLARO): Accesos Demo (Login) o Checklist en Vivo (Registro) */}
          <aside className="higea-auth-hud-right">
            {!isRegister ? (
              <div className="higea-auth-hud-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.55rem' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      fontSize: '0.68rem',
                      fontWeight: 700,
                      letterSpacing: '0.12em',
                      textTransform: 'uppercase',
                      color: '#0D9488',
                    }}
                  >
                    <UserCheck size={13} />
                    Accesos Demo · 6 Perfiles
                  </span>
                </div>
                <p style={{ margin: '0 0 0.72rem', fontSize: '0.73rem', color: '#475569', lineHeight: 1.45 }}>
                  Selecciona un rol para precargar credenciales al instante:
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.44rem' }}>
                  {DEMO_ACCOUNTS.map((acc) => {
                    const active = loginIdentifier === acc.identifier;
                    return (
                      <button
                        key={acc.identifier}
                        type="button"
                        onClick={() => fillDemo(acc.identifier)}
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          padding: '0.58rem 0.74rem',
                          borderRadius: '13px',
                          border: active
                            ? '1px solid #0D9488'
                            : '1px solid rgba(15, 23, 42, 0.08)',
                          background: active
                            ? 'linear-gradient(135deg, rgba(13, 148, 136, 0.14) 0%, rgba(20, 184, 166, 0.08) 100%)'
                            : 'rgba(255, 255, 255, 0.65)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.5rem',
                          transition: 'border-color 180ms ease, background 180ms ease, transform 180ms ease',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '0.77rem', fontWeight: 600, color: '#0F172A' }}>{acc.label}</div>
                          <div style={{ fontSize: '0.69rem', color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {acc.name}
                          </div>
                        </div>
                        <span
                          style={{
                            fontSize: '0.64rem',
                            fontWeight: 700,
                            padding: '0.18rem 0.48rem',
                            borderRadius: '999px',
                            background: active ? '#0D9488' : 'rgba(13, 148, 136, 0.1)',
                            color: active ? '#FFFFFF' : '#0F766E',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {acc.tag}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="higea-auth-hud-card">
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#0D9488', marginBottom: '0.55rem' }}>
                  <ScanLine size={14} />
                  Verificación en Tiempo Real
                </div>
                <p style={{ margin: '0 0 0.78rem', fontSize: '0.74rem', color: '#475569', lineHeight: 1.48 }}>
                  Validación instantánea de tu expediente conforme completas el registro:
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.48rem' }}>
                  {[
                    { label: 'Nombre completo (mín. 3 letras)', ok: regForm.full_name.trim().length >= 3 },
                    { label: 'Cédula CR o DIMEX válida', ok: isValidCedulaInput(regForm.cedula) },
                    { label: `Contraseña segura (${passedRulesCount}/5 reglas)`, ok: isPasswordStrong },
                    { label: 'Confirmación coincidente', ok: Boolean(regForm.confirmPassword && regForm.confirmPassword === regForm.password) },
                    { label: 'Consentimiento Ley N.º 8968', ok: regForm.accept_privacy && regForm.accept_terms },
                  ].map((item) => (
                    <div
                      key={item.label}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.52rem',
                        padding: '0.5rem 0.65rem',
                        borderRadius: '11px',
                        background: item.ok ? 'rgba(13, 148, 136, 0.11)' : 'rgba(255, 255, 255, 0.6)',
                        border: item.ok ? '1px solid rgba(13, 148, 136, 0.34)' : '1px solid rgba(15, 23, 42, 0.08)',
                        fontSize: '0.74rem',
                        fontWeight: item.ok ? 600 : 500,
                        color: item.ok ? '#0F766E' : '#475569',
                        transition: 'background 220ms ease, border-color 220ms ease',
                      }}
                    >
                      <span
                        style={{
                          width: '18px',
                          height: '18px',
                          borderRadius: '999px',
                          background: item.ok ? '#0D9488' : 'rgba(15, 23, 42, 0.08)',
                          color: item.ok ? '#FFFFFF' : '#94A3B8',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <Check size={11} strokeWidth={3} />
                      </span>
                      <span>{item.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        </main>

        {/* ================================================================
            PIE MINIMALISTA FLOTANTE (TEMA CLARO)
            ================================================================ */}
        <footer
          className="higea-auth-footer"
          style={{
            position: 'relative',
            zIndex: 10,
            width: '100%',
            padding: '0.75rem clamp(1rem, 2.8vw, 2.5rem) 1.05rem',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.5rem',
            fontSize: '0.74rem',
            color: '#64748B',
          }}
        >

        </footer>
      </div>

      <LegalDocumentModal
        docType={legalModalType}
        onClose={() => setLegalModalType(null)}
        onAccept={handleAcceptLegal}
      />
    </>
  );
}
