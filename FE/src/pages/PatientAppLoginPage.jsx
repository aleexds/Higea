import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import HigeaLogo from '../components/HigeaLogo';
import { useAuth, getHomeRouteForRoles } from '../context/AuthContext';
import { authApi } from '../services/api';
import { WEB_REGISTER_URL, isCapacitorNative } from '../utils/appPlatform';

export default function PatientAppLoginPage() {
  const { isAuthenticated, user, login, completeTwoFactorLogin, logout } = useAuth();
  const navigate = useNavigate();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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
  }, [loadCaptcha]);

  if (isAuthenticated && user) {
    return <Navigate to={getHomeRouteForRoles(user.roles || [])} replace />;
  }

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const trimmed = identifier.trim();
    if (!trimmed || !password) {
      setError('Ingresa tu cédula o correo electrónico y tu contraseña.');
      return;
    }
    if (!captchaAnswer.trim()) {
      setError('Completa la verificación de seguridad (CAPTCHA).');
      return;
    }

    setLoading(true);
    try {
      const result = await login({
        identifier: trimmed,
        password,
        captcha_token: captcha.token,
        captcha_answer: captchaAnswer.trim(),
      });

      if (result?.requires_2fa && result?.pending_2fa_token) {
        setPending2fa({ token: result.pending_2fa_token, user: result.user });
        setTotpCode('');
        return;
      }

      const roles = Array.isArray(result?.roles) ? result.roles : [];
      if (!roles.includes('patient')) {
        await logout();
        setError('Esta aplicación es exclusiva para pacientes. Doctores y gerencia deben ingresar desde el portal web.');
        loadCaptcha();
        return;
      }

      navigate('/patient', { replace: true });
    } catch (err) {
      setError(err?.message || 'No se pudo iniciar sesión. Verifica tus credenciales.');
      loadCaptcha();
    } finally {
      setLoading(false);
    }
  };

  const handleVerify2fa = async (e) => {
    e.preventDefault();
    if (!pending2fa?.token || totpCode.trim().length < 6) {
      setError('Ingresa el código de 6 dígitos de Google Authenticator.');
      return;
    }
    setError('');
    setTotpLoading(true);
    try {
      const loggedUser = await completeTwoFactorLogin({
        pending_2fa_token: pending2fa.token,
        code: totpCode.trim(),
      });
      const roles = Array.isArray(loggedUser?.roles) ? loggedUser.roles : [];
      if (!roles.includes('patient')) {
        await logout();
        setPending2fa(null);
        setError('Esta aplicación es exclusiva para pacientes.');
        loadCaptcha();
        return;
      }
      navigate('/patient', { replace: true });
    } catch (err) {
      setError(err?.message || 'Código de Google Authenticator incorrecto.');
    } finally {
      setTotpLoading(false);
    }
  };

  const registerHref =
    !isCapacitorNative() &&
    typeof window !== 'undefined' &&
    window.location.protocol.startsWith('http')
      ? `${window.location.origin}/register`
      : WEB_REGISTER_URL;

  return (
    <main
      style={{
        minHeight: '100dvh',
        background: 'radial-gradient(circle at 20% 10%, rgba(20, 184, 166, 0.14) 0%, transparent 45%), linear-gradient(180deg, #EFFAF8 0%, #F8FAFC 50%, #F1F5F9 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
      }}
    >
      <section
        className="higea-card"
        style={{
          width: '100%',
          maxWidth: '420px',
          borderRadius: '26px',
          overflow: 'hidden',
          border: '1px solid rgba(13, 148, 136, 0.2)',
          boxShadow: '0 24px 56px -22px rgba(15, 23, 42, 0.22)',
          backgroundColor: '#FFFFFF',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            height: '4px',
            width: '100%',
            background: 'linear-gradient(90deg, #0D9488 0%, #14B8A6 65%, #5EEAD4 100%)',
          }}
        />

        <div style={{ padding: '1.55rem 1.35rem 1.65rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
            <HigeaLogo variant="positive" size="sm" />
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.28rem',
                fontSize: '0.67rem',
                fontWeight: 700,
                padding: '0.22rem 0.6rem',
                borderRadius: '999px',
                backgroundColor: 'rgba(13, 148, 136, 0.1)',
                color: '#0F766E',
              }}
            >
              <KeyRound size={11} /> App Pacientes
            </span>
          </div>

          <div>
            <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: '1.52rem', color: '#0F172A' }}>
              Bienvenido a <strong style={{ fontWeight: 700 }}>Higea</strong>
            </h1>
            <p style={{ margin: '0.28rem 0 0', fontSize: '0.83rem', color: '#475569', lineHeight: 1.5 }}>
              Inicia sesión con tu cédula o correo para acceder a tu expediente móvil y hablar con Teles.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '0.5rem',
                padding: '0.72rem 0.88rem',
                borderRadius: '13px',
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.24)',
                color: '#B91C1C',
                fontSize: '0.8rem',
                lineHeight: 1.45,
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{error}</span>
            </div>
          )}

          {pending2fa ? (
            <form onSubmit={handleVerify2fa} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
              <div style={{ padding: '0.8rem 0.95rem', borderRadius: '14px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.24)', fontSize: '0.8rem', color: '#0F766E' }}>
                <strong>Verificación en dos pasos (Google Authenticator)</strong>
                <div style={{ marginTop: '0.2rem', color: '#334155', fontSize: '0.76rem' }}>
                  Hola {pending2fa.user?.full_name || 'paciente'}, ingresa el código de 6 dígitos de tu app.
                </div>
              </div>

              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                className="higea-input"
                style={{ width: '100%', textAlign: 'center', fontSize: '1.3rem', fontWeight: 800, letterSpacing: '0.38em', padding: '0.75rem' }}
                placeholder="000000"
                value={totpCode}
                onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />

              <button
                type="submit"
                disabled={totpLoading || totpCode.length < 6}
                className="btn-primary"
                style={{ width: '100%', padding: '0.82rem', borderRadius: '14px' }}
              >
                {totpLoading ? 'Verificando código...' : 'Verificar y entrar'}
                {!totpLoading && <ArrowRight size={16} />}
              </button>

              <button
                type="button"
                onClick={() => {
                  setPending2fa(null);
                  setTotpCode('');
                  setError('');
                  loadCaptcha();
                }}
                className="btn-ghost-light"
                style={{ width: '100%', justifyContent: 'center', padding: '0.58rem', fontSize: '0.8rem' }}
              >
                <ArrowLeft size={14} /> Volver
              </button>
            </form>
          ) : (
            <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '0.88rem' }}>
              <div>
                <label htmlFor="patient-app-id" style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.32rem' }}>
                  Cédula o correo electrónico
                </label>
                <input
                  id="patient-app-id"
                  type="text"
                  autoComplete="username"
                  placeholder="1-1425-0892 o correo@ejemplo.cr"
                  className="higea-input"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                />
              </div>

              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.32rem' }}>
                  <label htmlFor="patient-app-pass" style={{ fontSize: '0.78rem', fontWeight: 600, color: '#0F172A' }}>
                    Contraseña
                  </label>
                  <Link
                    to="/forgot-password"
                    style={{
                      fontSize: '0.74rem',
                      fontWeight: 600,
                      color: '#0D9488',
                      textDecoration: 'none',
                    }}
                  >
                    ¿Olvidaste tu contraseña?
                  </Link>
                </div>
                <div style={{ position: 'relative' }}>
                  <input
                    id="patient-app-pass"
                    type={showPass ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Ingresa tu contraseña"
                    className="higea-input"
                    style={{ paddingRight: '2.7rem' }}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Ocultar contraseña' : 'Ver contraseña'}
                    style={{
                      position: 'absolute',
                      right: '0.65rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      border: 'none',
                      background: 'transparent',
                      color: '#64748B',
                      display: 'flex',
                    }}
                  >
                    {showPass ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              {/* CAPTCHA anti-bots */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.32rem' }}>
                <label style={{ fontSize: '0.73rem', fontWeight: 700, color: '#334155', display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
                  <ShieldCheck size={13} color="#0D9488" /> Verificación de seguridad
                </label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  {captcha.svg ? (
                    <img src={captcha.svg} alt="CAPTCHA" style={{ height: '40px', borderRadius: '10px', flexShrink: 0 }} />
                  ) : (
                    <div style={{ width: '142px', height: '40px', borderRadius: '10px', backgroundColor: '#F0FDFA' }} />
                  )}
                  <button
                    type="button"
                    onClick={loadCaptcha}
                    disabled={captchaLoading}
                    aria-label="Nuevo CAPTCHA"
                    style={{
                      width: '38px',
                      height: '40px',
                      borderRadius: '10px',
                      border: '1px solid rgba(13, 148, 136, 0.24)',
                      backgroundColor: '#FFFFFF',
                      color: '#0F766E',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <RefreshCw size={15} className={captchaLoading ? 'animate-spin' : ''} />
                  </button>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="higea-input"
                    style={{ flex: 1, height: '40px', padding: '0 0.7rem', fontSize: '0.86rem', fontWeight: 700 }}
                    placeholder="Resultado"
                    value={captchaAnswer}
                    onChange={(e) => setCaptchaAnswer(e.target.value)}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-primary"
                style={{ width: '100%', padding: '0.82rem', borderRadius: '14px', marginTop: '0.2rem' }}
              >
                {loading ? 'Verificando acceso...' : 'Entrar a mi App Higea'}
                {!loading && <ArrowRight size={17} />}
              </button>
            </form>
          )}

          {/* Redirección obligatoria a la página web para crear cuenta nueva */}
          <div
            style={{
              marginTop: '0.25rem',
              paddingTop: '0.85rem',
              borderTop: '1px solid rgba(15, 23, 42, 0.08)',
              textAlign: 'center',
              fontSize: '0.78rem',
              color: '#475569',
              lineHeight: 1.5,
            }}
          >
            ¿Aún no tienes cuenta?{' '}
            <a
              href={registerHref}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: '#0D9488',
                fontWeight: 700,
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.25rem',
              }}
            >
              Crear cuenta en la web de Higea <ExternalLink size={12} />
            </a>
          </div>
        </div>
      </section>
    </main>
  );
}
