import { useMemo, useState } from 'react';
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
  Stethoscope,
  Lock,
  Mic,
  HeartPulse,
  ChevronDown,
  UserCheck,
  CalendarCheck2,
  Plus,
} from 'lucide-react';
import HigeaLogo from '../components/HigeaLogo';
import OrbitalWavesCanvas from '../components/OrbitalWavesCanvas';
import LegalDocumentModal from '../components/LegalDocumentModal';
import { useAuth, getHomeRouteForRoles } from '../context/AuthContext';

const CEDULA_REGEX = /^(\d-\d{4}-\d{4}|\d{9}|\d{11,12}|3-\d{3}-\d{6})$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const DEMO_ACCOUNTS = [
  { label: 'Paciente (Cédula)', name: 'Carlos Morales', identifier: '1-1425-0892', role: 'patient' },
  { label: 'Ortodoncia', name: 'Dra. Elena Ramos', identifier: 'elena.ramos@higea.cr', role: 'doctor' },
  { label: 'Imágenes Médicas', name: 'Dr. Roberto Méndez', identifier: 'roberto.mendez@higea.cr', role: 'doctor' },
  { label: 'Administrador', name: 'Alex Fabián Cubero', identifier: 'admin@higea.cr', role: 'admin' },
  { label: 'Auditor Ley 8968', name: 'Lic. Mariana Solís', identifier: 'auditor@higea.cr', role: 'auditor' },
];

const LOGIN_PILLARS = [
  {
    icon: Stethoscope,
    title: 'Supervisión médica obligatoria',
    desc: 'Ningún resultado clínico se libera al paciente sin la revisión y firma formal de un profesional.',
  },
  {
    icon: ShieldCheck,
    title: 'Protección Ley N.º 8968',
    desc: 'Consentimiento informado verificable y resguardo estricto de datos de salud en Costa Rica.',
  },
  {
    icon: Lock,
    title: 'Acceso sencillo con cédula o correo',
    desc: 'Pensado para que pacientes mayores, familiares y especialistas ingresen sin complicaciones.',
  },
];

const REGISTER_PILLARS = [
  {
    icon: HeartPulse,
    title: 'Solo necesitas tu nombre y cédula',
    desc: 'Sin requisitos innecesarios: el correo y el teléfono son completamente opcionales.',
  },
  {
    icon: CalendarCheck2,
    title: 'Alertas en la app y tu calendario',
    desc: 'Recibe recordatorios de medicamentos y citas directo en Higea, con opción de vincular tu calendario.',
  },
  {
    icon: Mic,
    title: 'Asistente de voz disponible 24/7',
    desc: 'Pregunta con tu voz por tus recetas, preparaciones de estudios o indicaciones médicas sin esperar.',
  },
];

export function evaluatePasswordRules(password) {
  return [
    { key: 'len', label: 'Mínimo 8 caracteres', ok: password.length >= 8 },
    { key: 'upper', label: 'Una mayúscula', ok: /[A-Z]/.test(password) },
    { key: 'lower', label: 'Una minúscula', ok: /[a-z]/.test(password) },
    { key: 'num', label: 'Un número', ok: /\d/.test(password) },
    { key: 'sym', label: 'Un símbolo (!@#...)', ok: /[^A-Za-z\d]/.test(password) },
  ];
}

function isValidCedulaInput(raw) {
  const compact = raw.trim().replace(/\s+/g, '');
  return CEDULA_REGEX.test(compact);
}

function PaneTopBar() {
  return (
    <div
      style={{
        width: '100%',
        maxWidth: '470px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '1.15rem',
      }}
    >
      <Link
        to="/"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.45rem',
          fontSize: '0.84rem',
          fontWeight: 500,
          color: '#475569',
        }}
      >
        <ArrowLeft size={16} />
        <span>Volver al inicio</span>
      </Link>

      <Link to="/" aria-label="Higea" style={{ display: 'inline-flex' }}>
        <HigeaLogo variant="positive" size="sm" />
      </Link>
    </div>
  );
}

/**
 * Pantalla unificada de Login y Registro con transición Double Slider.
 * Pensada para Costa Rica y adultos mayores: registro solo con nombre + cédula + contraseña;
 * correo y teléfono opcionales; acceso con cédula o correo.
 */
export default function AuthSliderPage() {
  const { isAuthenticated, homeRoute, login, register } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const isRegister = location.pathname === '/register';
  const successBanner = location.state?.message || '';

  // Estado de Login
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPass, setShowLoginPass] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [showDemo, setShowDemo] = useState(false);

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

  const passwordRules = useMemo(() => evaluatePasswordRules(regForm.password), [regForm.password]);
  const isPasswordStrong = passwordRules.every((r) => r.ok);

  if (isAuthenticated) {
    return <Navigate to={homeRoute} replace />;
  }

  const switchMode = (targetRegister) => {
    setLoginError('');
    setRegError('');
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

    setLoginLoading(true);
    try {
      const loggedUser = await login({ identifier: trimmed, password: loginPassword });
      navigate(getHomeRouteForRoles(loggedUser.roles), { replace: true });
    } catch (err) {
      setLoginError(err?.message || 'No pudimos iniciar sesión. Verifica tus datos.');
    } finally {
      setLoginLoading(false);
    }
  };

  const fillDemo = (demoIdentifier) => {
    setLoginIdentifier(demoIdentifier);
    setLoginPassword('Higea2026!');
    setLoginError('');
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
    try {
      const payload = {
        full_name: regForm.full_name.trim(),
        cedula: regForm.cedula.trim(),
        password: regForm.password,
        accept_privacy: regForm.accept_privacy,
        accept_terms: regForm.accept_terms,
      };
      if (regForm.email.trim()) payload.email = regForm.email.trim();
      if (regForm.phone.trim()) payload.phone = regForm.phone.trim();

      const createdUser = await register(payload);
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
    } finally {
      setRegLoading(false);
    }
  };

  const handleAcceptLegal = (docType) => {
    if (docType === 'privacy_policy') updateRegField('accept_privacy', true);
    if (docType === 'terms_of_service') updateRegField('accept_terms', true);
  };

  return (
    <>
      <div className={`higea-slider-shell ${isRegister ? 'is-register' : ''}`}>
        {/* ============================================================
            PANEL IZQUIERDO (REGISTRO) — visible cuando isRegister = true
            ============================================================ */}
        <section
          aria-hidden={!isRegister}
          className="higea-slider-pane higea-slider-pane-register"
        >
          <div className="higea-slider-pane-inner">
            <PaneTopBar />

            <div
              style={{
                width: '100%',
                maxWidth: '470px',
                backgroundColor: '#FFFFFF',
                borderRadius: '26px',
                border: '1px solid rgba(15, 23, 42, 0.08)',
                boxShadow: '0 22px 54px -26px rgba(15, 23, 42, 0.16)',
                padding: 'clamp(1.5rem, 3.4vw, 2.15rem)',
              }}
            >
              <span
                style={{
                  display: 'inline-block',
                  fontSize: '0.7rem',
                  fontWeight: 600,
                  letterSpacing: '0.15em',
                  textTransform: 'uppercase',
                  color: '#0D9488',
                  marginBottom: '0.35rem',
                }}
              >
                Registro Sencillo
              </span>
              <h1
                style={{
                  margin: '0 0 0.35rem',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 300,
                  fontSize: 'clamp(1.55rem, 2.6vw, 1.9rem)',
                  color: '#0F172A',
                  letterSpacing: '-0.02em',
                }}
              >
                Crea tu cuenta en Higea
              </h1>
              <p style={{ margin: '0 0 1.25rem', fontSize: '0.88rem', color: '#475569', lineHeight: 1.55 }}>
                Solo necesitas tu nombre, cédula y contraseña. Tus recordatorios llegarán directo en la aplicación.
              </p>

              {regError && (
                <div
                  role="alert"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.55rem',
                    padding: '0.78rem 0.92rem',
                    borderRadius: '13px',
                    backgroundColor: 'rgba(239, 68, 68, 0.08)',
                    border: '1px solid rgba(239, 68, 68, 0.24)',
                    color: '#B91C1C',
                    fontSize: '0.83rem',
                    marginBottom: '1rem',
                  }}
                >
                  <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                  <span>{regError}</span>
                </div>
              )}

              <form onSubmit={handleRegisterSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                <div>
                  <label htmlFor="slider-reg-name" style={{ display: 'block', fontSize: '0.83rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}>
                    Nombre completo *
                  </label>
                  <input
                    id="slider-reg-name"
                    type="text"
                    autoComplete="name"
                    placeholder="Ej. María Fernanda Solano"
                    value={regForm.full_name}
                    onChange={(e) => updateRegField('full_name', e.target.value)}
                    className={`higea-input ${regFieldErrors.full_name ? 'higea-input-error' : ''}`}
                    required
                  />
                  {regFieldErrors.full_name && (
                    <span style={{ display: 'block', fontSize: '0.74rem', color: '#DC2626', marginTop: '0.28rem' }}>
                      {regFieldErrors.full_name}
                    </span>
                  )}
                </div>

                <div>
                  <label htmlFor="slider-reg-cedula" style={{ display: 'block', fontSize: '0.83rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}>
                    Cédula de identidad o DIMEX *
                  </label>
                  <input
                    id="slider-reg-cedula"
                    type="text"
                    inputMode="text"
                    placeholder="Ej. 1-1425-0892 o 114250892"
                    value={regForm.cedula}
                    onChange={(e) => updateRegField('cedula', e.target.value)}
                    className={`higea-input ${regFieldErrors.cedula ? 'higea-input-error' : ''}`}
                    required
                  />
                  <span style={{ display: 'block', fontSize: '0.73rem', color: '#64748B', marginTop: '0.28rem' }}>
                    Con este número podrás iniciar sesión fácilmente sin recordar un correo.
                  </span>
                  {regFieldErrors.cedula && (
                    <span style={{ display: 'block', fontSize: '0.74rem', color: '#DC2626', marginTop: '0.22rem' }}>
                      {regFieldErrors.cedula}
                    </span>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                  <div>
                    <label htmlFor="slider-reg-pass" style={{ display: 'block', fontSize: '0.83rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}>
                      Contraseña *
                    </label>
                    <div style={{ position: 'relative' }}>
                      <input
                        id="slider-reg-pass"
                        type={showRegPass ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Mín. 8 caracteres"
                        value={regForm.password}
                        onChange={(e) => updateRegField('password', e.target.value)}
                        className={`higea-input ${regFieldErrors.password ? 'higea-input-error' : ''}`}
                        style={{ paddingRight: '2.35rem' }}
                        required
                      />
                      <button
                        type="button"
                        aria-label={showRegPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        onClick={() => setShowRegPass((prev) => !prev)}
                        style={{
                          position: 'absolute',
                          right: '0.55rem',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          border: 'none',
                          background: 'transparent',
                          color: '#64748B',
                          padding: '0.25rem',
                          display: 'flex',
                        }}
                      >
                        {showRegPass ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="slider-reg-confirm" style={{ display: 'block', fontSize: '0.83rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}>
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
                      required
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
                  {passwordRules.map((rule) => (
                    <span
                      key={rule.key}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.22rem',
                        fontSize: '0.7rem',
                        fontWeight: 500,
                        padding: '0.19rem 0.48rem',
                        borderRadius: '999px',
                        backgroundColor: rule.ok ? 'rgba(13, 148, 136, 0.12)' : '#F1F5F9',
                        color: rule.ok ? '#0F766E' : '#64748B',
                        transition: 'background-color 180ms ease, color 180ms ease',
                      }}
                    >
                      <Check size={10} strokeWidth={2.6} style={{ opacity: rule.ok ? 1 : 0.35 }} />
                      {rule.label}
                    </span>
                  ))}
                </div>
                {regFieldErrors.confirmPassword && (
                  <span style={{ fontSize: '0.74rem', color: '#DC2626' }}>{regFieldErrors.confirmPassword}</span>
                )}

                {/* Datos de contacto opcionales (desplegable limpio para no recargar el formulario) */}
                <div>
                  <button
                    type="button"
                    onClick={() => setShowOptionalContact((prev) => !prev)}
                    style={{
                      width: '100%',
                      padding: '0.58rem 0.85rem',
                      borderRadius: '12px',
                      border: '1px dashed rgba(15, 23, 42, 0.16)',
                      backgroundColor: '#F8FAFC',
                      color: '#475569',
                      fontSize: '0.8rem',
                      fontWeight: 500,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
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
                    <span style={{ fontSize: '0.71rem', color: '#94A3B8' }}>Opcional</span>
                  </button>

                  {showOptionalContact && (
                    <div
                      className="higea-card-swap"
                      style={{
                        display: 'grid',
                        gridTemplateColumns: '1fr 1fr',
                        gap: '0.65rem',
                        marginTop: '0.65rem',
                      }}
                    >
                      <div>
                        <label htmlFor="slider-reg-email" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.28rem' }}>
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
                          style={{ padding: '0.66rem 0.82rem', fontSize: '0.88rem' }}
                        />
                        {regFieldErrors.email && (
                          <span style={{ display: 'block', fontSize: '0.71rem', color: '#DC2626', marginTop: '0.22rem' }}>
                            {regFieldErrors.email}
                          </span>
                        )}
                      </div>

                      <div>
                        <label htmlFor="slider-reg-phone" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.28rem' }}>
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
                          style={{ padding: '0.66rem 0.82rem', fontSize: '0.88rem' }}
                        />
                        {regFieldErrors.phone && (
                          <span style={{ display: 'block', fontSize: '0.71rem', color: '#DC2626', marginTop: '0.22rem' }}>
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
                    padding: '0.8rem 0.92rem',
                    borderRadius: '13px',
                    backgroundColor: '#F8FAFC',
                    border: regFieldErrors.consents
                      ? '1px solid rgba(239, 68, 68, 0.45)'
                      : '1px solid rgba(13, 148, 136, 0.18)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.52rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.38rem', fontSize: '0.72rem', fontWeight: 600, color: '#0D9488' }}>
                    <ShieldCheck size={14} />
                    <span>Consentimiento Informado · Ley N.º 8968</span>
                  </div>

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem', fontSize: '0.8rem', color: '#334155', cursor: 'pointer', lineHeight: 1.4 }}>
                    <input
                      type="checkbox"
                      checked={regForm.accept_privacy}
                      onChange={(e) => updateRegField('accept_privacy', e.target.checked)}
                      style={{ marginTop: '0.15rem', accentColor: '#0D9488', width: '16px', height: '16px', flexShrink: 0 }}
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

                  <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem', fontSize: '0.8rem', color: '#334155', cursor: 'pointer', lineHeight: 1.4 }}>
                    <input
                      type="checkbox"
                      checked={regForm.accept_terms}
                      onChange={(e) => updateRegField('accept_terms', e.target.checked)}
                      style={{ marginTop: '0.15rem', accentColor: '#0D9488', width: '16px', height: '16px', flexShrink: 0 }}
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
                    <span style={{ fontSize: '0.73rem', color: '#DC2626' }}>{regFieldErrors.consents}</span>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={regLoading}
                  className="btn-primary"
                  style={{ width: '100%', padding: '0.8rem 1.25rem', opacity: regLoading ? 0.72 : 1 }}
                >
                  {regLoading ? 'Creando tu cuenta...' : 'Crear cuenta y entrar'}
                  {!regLoading && <ArrowRight size={17} />}
                </button>
              </form>

              <div
                style={{
                  marginTop: '1.15rem',
                  paddingTop: '1rem',
                  borderTop: '1px solid rgba(15, 23, 42, 0.08)',
                  textAlign: 'center',
                  fontSize: '0.87rem',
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
                    fontWeight: 600,
                    fontSize: '0.87rem',
                  }}
                >
                  Iniciar sesión
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            PANEL DERECHO (LOGIN) — visible cuando isRegister = false
            ============================================================ */}
        <section
          aria-hidden={isRegister}
          className="higea-slider-pane higea-slider-pane-login"
        >
          <div className="higea-slider-pane-inner">
            <PaneTopBar />

            <div
              style={{
                width: '100%',
                maxWidth: '470px',
                backgroundColor: '#FFFFFF',
                borderRadius: '26px',
                border: '1px solid rgba(15, 23, 42, 0.08)',
                boxShadow: '0 22px 54px -26px rgba(15, 23, 42, 0.16)',
                padding: 'clamp(1.65rem, 4vw, 2.35rem)',
              }}
            >
              <span
                style={{
                  display: 'inline-block',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  letterSpacing: '0.15em',
                  textTransform: 'uppercase',
                  color: '#0D9488',
                  marginBottom: '0.45rem',
                }}
              >
                Acceso Seguro
              </span>
              <h1
                style={{
                  margin: '0 0 0.45rem',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 300,
                  fontSize: 'clamp(1.6rem, 3vw, 2rem)',
                  color: '#0F172A',
                  letterSpacing: '-0.02em',
                }}
              >
                Inicia sesión en Higea
              </h1>
              <p style={{ margin: '0 0 1.55rem', fontSize: '0.92rem', color: '#475569', lineHeight: 1.55 }}>
                Ingresa con tu número de cédula o tu correo electrónico.
              </p>

              {successBanner && (
                <div
                  role="status"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.6rem',
                    padding: '0.85rem 1rem',
                    borderRadius: '14px',
                    backgroundColor: 'rgba(13, 148, 136, 0.08)',
                    border: '1px solid rgba(13, 148, 136, 0.24)',
                    color: '#0F766E',
                    fontSize: '0.85rem',
                    marginBottom: '1.1rem',
                  }}
                >
                  <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                  <span>{successBanner}</span>
                </div>
              )}

              {loginError && (
                <div
                  role="alert"
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.6rem',
                    padding: '0.85rem 1rem',
                    borderRadius: '14px',
                    backgroundColor: 'rgba(239, 68, 68, 0.08)',
                    border: '1px solid rgba(239, 68, 68, 0.24)',
                    color: '#B91C1C',
                    fontSize: '0.85rem',
                    marginBottom: '1.1rem',
                  }}
                >
                  <AlertCircle size={17} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                  <span>{loginError}</span>
                </div>
              )}

              <form onSubmit={handleLoginSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
                <div>
                  <label htmlFor="slider-login-identifier" style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.4rem' }}>
                    Cédula o correo electrónico
                  </label>
                  <input
                    id="slider-login-identifier"
                    type="text"
                    autoComplete="username"
                    placeholder="1-1425-0892 o correo@ejemplo.cr"
                    value={loginIdentifier}
                    onChange={(e) => setLoginIdentifier(e.target.value)}
                    className={`higea-input ${loginError && !loginIdentifier.trim() ? 'higea-input-error' : ''}`}
                    required
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.4rem' }}>
                    <label htmlFor="slider-login-pass" style={{ fontSize: '0.84rem', fontWeight: 600, color: '#0F172A' }}>
                      Contraseña
                    </label>
                    <Link to="/forgot-password" style={{ fontSize: '0.8rem', fontWeight: 500, color: '#0D9488' }}>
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

                <button
                  type="submit"
                  disabled={loginLoading}
                  className="btn-primary"
                  style={{ width: '100%', marginTop: '0.3rem', opacity: loginLoading ? 0.72 : 1 }}
                >
                  {loginLoading ? 'Ingresando...' : 'Iniciar sesión'}
                  {!loginLoading && <ArrowRight size={17} />}
                </button>
              </form>

              {/* Accesos de demostración (4 roles) */}
              <div style={{ marginTop: '1.3rem' }}>
                <button
                  type="button"
                  onClick={() => setShowDemo((prev) => !prev)}
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.85rem',
                    borderRadius: '12px',
                    border: '1px dashed rgba(13, 148, 136, 0.32)',
                    backgroundColor: 'rgba(13, 148, 136, 0.04)',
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
                    Accesos de demostración (4 roles)
                  </span>
                  <ChevronDown
                    size={15}
                    style={{
                      transform: showDemo ? 'rotate(180deg)' : 'rotate(0deg)',
                      transition: 'transform 200ms ease',
                    }}
                  />
                </button>

                {showDemo && (
                  <div
                    className="higea-card-swap"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                      gap: '0.5rem',
                      marginTop: '0.65rem',
                    }}
                  >
                    {DEMO_ACCOUNTS.map((acc) => (
                      <button
                        key={acc.role}
                        type="button"
                        onClick={() => fillDemo(acc.identifier)}
                        style={{
                          textAlign: 'left',
                          padding: '0.6rem 0.75rem',
                          borderRadius: '12px',
                          border:
                            loginIdentifier === acc.identifier
                              ? '1px solid #0D9488'
                              : '1px solid rgba(15, 23, 42, 0.09)',
                          backgroundColor:
                            loginIdentifier === acc.identifier ? 'rgba(13, 148, 136, 0.08)' : '#F8FAFC',
                          transition: 'border-color 160ms ease, background-color 160ms ease',
                        }}
                      >
                        <div style={{ fontSize: '0.76rem', fontWeight: 600, color: '#0F172A' }}>{acc.label}</div>
                        <div style={{ fontSize: '0.7rem', color: '#64748B', marginTop: '0.1rem' }}>{acc.name}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div
                style={{
                  marginTop: '1.35rem',
                  paddingTop: '1.15rem',
                  borderTop: '1px solid rgba(15, 23, 42, 0.08)',
                  textAlign: 'center',
                  fontSize: '0.88rem',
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
                    fontWeight: 600,
                    fontSize: '0.88rem',
                  }}
                >
                  Crear cuenta ahora
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* ============================================================
            PANEL OSCURO DESLIZANTE (DOUBLE SLIDER OVERLAY — sin logo)
            ============================================================ */}
        <aside className="higea-slider-overlay" aria-live="polite">
          <OrbitalWavesCanvas opacity={0.44} theme="dark" />

          {/* Contenido del overlay en modo LOGIN */}
          <div className="higea-overlay-panel higea-overlay-for-login">
            <div style={{ position: 'relative', zIndex: 2, maxWidth: '435px', marginBlock: 'auto' }}>
              <span
                style={{
                  display: 'inline-block',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  letterSpacing: '0.18em',
                  textTransform: 'uppercase',
                  color: '#5EEAD4',
                  marginBottom: '0.9rem',
                }}
              >
                Plataforma Clínica Inteligente
              </span>
              <h2
                style={{
                  margin: '0 0 1rem',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 300,
                  fontSize: 'clamp(1.9rem, 2.9vw, 2.6rem)',
                  lineHeight: 1.14,
                  color: '#FFFFFF',
                  letterSpacing: '-0.02em',
                }}
              >
                Inteligencia clínica, cercanía humana.
              </h2>
              <p
                style={{
                  margin: '0 0 2rem',
                  fontSize: '0.95rem',
                  color: 'rgba(248, 250, 252, 0.72)',
                  lineHeight: 1.65,
                }}
              >
                Un espacio digital sereno y seguro para clínicas, especialistas y pacientes en Costa Rica.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem', marginBottom: '2.25rem' }}>
                {LOGIN_PILLARS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem' }}>
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '11px',
                          backgroundColor: 'rgba(20, 184, 166, 0.16)',
                          border: '1px solid rgba(94, 234, 212, 0.22)',
                          color: '#5EEAD4',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          marginTop: '0.1rem',
                        }}
                      >
                        <Icon size={17} />
                      </div>
                      <div>
                        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '0.92rem', color: '#FFFFFF' }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'rgba(248, 250, 252, 0.66)', lineHeight: 1.5, marginTop: '0.15rem' }}>
                          {item.desc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => switchMode(true)}
                className="btn-ghost-dark"
                style={{ padding: '0.78rem 1.45rem', fontSize: '0.88rem' }}
              >
                ¿Nuevo en Higea? Crear cuenta ahora
                <ArrowRight size={16} />
              </button>
            </div>

            <div
              style={{
                position: 'relative',
                zIndex: 2,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.76rem',
                color: 'rgba(204, 251, 241, 0.6)',
              }}
            >
              <span>© 2026 Higea</span>
              <span>San José, Costa Rica</span>
            </div>
          </div>

          {/* Contenido del overlay en modo REGISTRO */}
          <div className="higea-overlay-panel higea-overlay-for-register">
            <div style={{ position: 'relative', zIndex: 2, maxWidth: '435px', marginBlock: 'auto' }}>
              <span
                style={{
                  display: 'inline-block',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  letterSpacing: '0.18em',
                  textTransform: 'uppercase',
                  color: '#5EEAD4',
                  marginBottom: '0.9rem',
                }}
              >
                Bienvenido a Higea
              </span>
              <h2
                style={{
                  margin: '0 0 1rem',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 300,
                  fontSize: 'clamp(1.9rem, 2.9vw, 2.6rem)',
                  lineHeight: 1.14,
                  color: '#FFFFFF',
                  letterSpacing: '-0.02em',
                }}
              >
                Tu salud clara, siempre bajo tu control.
              </h2>
              <p
                style={{
                  margin: '0 0 2rem',
                  fontSize: '0.95rem',
                  color: 'rgba(248, 250, 252, 0.72)',
                  lineHeight: 1.65,
                }}
              >
                Diseñado para que cualquier persona —incluidos adultos mayores— acceda fácil con su cédula y reciba sus recordatorios en la app.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem', marginBottom: '2.25rem' }}>
                {REGISTER_PILLARS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div key={item.title} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem' }}>
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '11px',
                          backgroundColor: 'rgba(20, 184, 166, 0.16)',
                          border: '1px solid rgba(94, 234, 212, 0.22)',
                          color: '#5EEAD4',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          marginTop: '0.1rem',
                        }}
                      >
                        <Icon size={17} />
                      </div>
                      <div>
                        <div style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '0.92rem', color: '#FFFFFF' }}>
                          {item.title}
                        </div>
                        <div style={{ fontSize: '0.82rem', color: 'rgba(248, 250, 252, 0.66)', lineHeight: 1.5, marginTop: '0.15rem' }}>
                          {item.desc}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => switchMode(false)}
                className="btn-ghost-dark"
                style={{ padding: '0.78rem 1.45rem', fontSize: '0.88rem' }}
              >
                <ArrowLeft size={16} />
                ¿Ya tienes cuenta? Iniciar sesión
              </button>
            </div>

            <div
              style={{
                position: 'relative',
                zIndex: 2,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.76rem',
                color: 'rgba(204, 251, 241, 0.6)',
              }}
            >
              <span>© 2026 Higea</span>
              <span>Ley N.º 8968 · Costa Rica</span>
            </div>
          </div>
        </aside>
      </div>

      <LegalDocumentModal
        openType={legalModalType}
        onClose={() => setLegalModalType(null)}
        onAccept={handleAcceptLegal}
      />
    </>
  );
}
