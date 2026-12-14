import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import AuthLayout from '../components/AuthLayout';
import { authApi } from '../services/api';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const CEDULA_REGEX = /^(\d{1,2}-\d{4}-\d{4}|\d{9,10}|\d{11,12}|3-\d{3}-\d{6})$/;

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [cedula, setCedula] = useState('');
  const [captcha, setCaptcha] = useState({ token: '', svg: '' });
  const [captchaAnswer, setCaptchaAnswer] = useState('');
  const [captchaLoading, setCaptchaLoading] = useState(false);

  const [sentInfo, setSentInfo] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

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

  const handleRequestReset = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanEmail = email.trim().toLowerCase();
    const cleanCedula = cedula
      .trim()
      .replace(/[‐‑‒–—−]/g, '-')
      .replace(/\s+/g, '');

    if (!CEDULA_REGEX.test(cleanCedula)) {
      setErrorMsg('Ingresa tu cédula de Costa Rica registrada (ej. 1-1425-0892 o 114250892) para confirmar tu identidad.');
      return;
    }
    if (cleanEmail && !EMAIL_REGEX.test(cleanEmail)) {
      setErrorMsg('Si ingresas un correo electrónico, verifica que tenga un formato válido.');
      return;
    }
    if (!captchaAnswer.trim()) {
      setErrorMsg('Completa la verificación de seguridad (CAPTCHA de sumas) para continuar.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        cedula: cleanCedula,
        captcha_token: captcha.token,
        captcha_answer: captchaAnswer.trim(),
      };
      if (cleanEmail) payload.email = cleanEmail;

      const res = await authApi.forgotPassword(payload);
      setSentInfo({
        message:
          res?.data?.message ||
          'Enviamos el enlace de recuperación a tu correo. Revisa tu bandeja de entrada o spam.',
        email: cleanEmail,
        devResetUrl: res?.data?.dev_reset_url || null,
      });
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo procesar tu solicitud. Verifica tus datos e intenta de nuevo.');
      loadCaptcha();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      badge="Recuperación Segura · Ley N.º 8968"
      title={sentInfo ? 'Revisa tu correo electrónico' : 'Recupera tu contraseña'}
      subtitle={
        sentInfo
          ? 'Te enviamos un enlace privado y temporal para definir una nueva contraseña.'
          : 'Confirma tu identidad con tu cédula registrada y elige a qué correo enviarte el enlace de recuperación.'
      }
      footer={
        <span>
          ¿Recordaste tu contraseña?{' '}
          <Link to="/login" style={{ color: '#0D9488', fontWeight: 600 }}>
            Volver a iniciar sesión
          </Link>
        </span>
      }
    >
      {errorMsg && (
        <div
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            gap: '0.6rem',
            padding: '0.85rem 1rem',
            borderRadius: '14px',
            backgroundColor: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            color: '#B91C1C',
            fontSize: '0.84rem',
            marginBottom: '1rem',
            lineHeight: 1.45,
          }}
        >
          <AlertCircle size={17} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {sentInfo ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div
            role="status"
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.7rem',
              padding: '1rem 1.05rem',
              borderRadius: '16px',
              backgroundColor: 'rgba(13, 148, 136, 0.09)',
              border: '1px solid rgba(13, 148, 136, 0.26)',
              color: '#0F766E',
              fontSize: '0.87rem',
              lineHeight: 1.55,
            }}
          >
            <CheckCircle2 size={20} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
            <div>
              <strong style={{ display: 'block', marginBottom: '0.25rem' }}>Solicitud verificada</strong>
              <span>{sentInfo.message}</span>
            </div>
          </div>

          {sentInfo.devResetUrl && (
            <div
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '14px',
                backgroundColor: '#F8FAFC',
                border: '1px dashed rgba(13, 148, 136, 0.4)',
                fontSize: '0.8rem',
                color: '#334155',
              }}
            >
              <strong>Enlace directo (entorno de pruebas):</strong>
              <div style={{ marginTop: '0.35rem', wordBreak: 'break-all' }}>
                <a href={sentInfo.devResetUrl} style={{ color: '#0D9488', fontWeight: 700 }}>
                  Abrir página de recuperación ahora
                </a>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setSentInfo(null);
              loadCaptcha();
            }}
            className="btn-ghost-light"
            style={{ width: '100%', justifyContent: 'center', padding: '0.75rem' }}
          >
            Enviar otro enlace
          </button>
        </div>
      ) : (
        <form onSubmit={handleRequestReset} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div>
            <label
              htmlFor="fp-cedula"
              style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}
            >
              <CreditCard size={14} color="#0D9488" /> Cédula registrada (obligatorio)
            </label>
            <input
              id="fp-cedula"
              type="text"
              placeholder="Ej. 1-1425-0892 o 114250892"
              className="higea-input"
              value={cedula}
              onChange={(e) => setCedula(e.target.value)}
            />
          </div>

          <div>
            <label
              htmlFor="fp-email"
              style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}
            >
              <Mail size={14} color="#0D9488" /> Correo donde recibir el enlace (opcional si ya tienes uno)
            </label>
            <input
              id="fp-email"
              type="email"
              autoComplete="email"
              placeholder="Cualquier correo electrónico donde quieras recibirlo"
              className="higea-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>

          {/* Mismo CAPTCHA de sumas que login y registro */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <label
              htmlFor="fp-captcha"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem', fontSize: '0.76rem', fontWeight: 700, color: '#334155' }}
            >
              <ShieldCheck size={14} color="#0D9488" /> Verificación de seguridad (anti-bots)
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              {captcha.svg ? (
                <img src={captcha.svg} alt="CAPTCHA de suma" style={{ height: '42px', borderRadius: '10px', flexShrink: 0 }} />
              ) : (
                <div style={{ width: '146px', height: '42px', borderRadius: '10px', backgroundColor: '#F0FDFA' }} />
              )}
              <button
                type="button"
                onClick={loadCaptcha}
                disabled={captchaLoading}
                aria-label="Cambiar suma de seguridad"
                style={{
                  width: '40px',
                  height: '42px',
                  borderRadius: '10px',
                  border: '1px solid rgba(13, 148, 136, 0.25)',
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
                id="fp-captcha"
                type="text"
                inputMode="numeric"
                className="higea-input"
                style={{ flex: 1, height: '42px', padding: '0 0.75rem', fontWeight: 700 }}
                placeholder="Resultado"
                value={captchaAnswer}
                onChange={(e) => setCaptchaAnswer(e.target.value)}
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="btn-primary"
            style={{ width: '100%', padding: '0.86rem 1.2rem', borderRadius: '14px', marginTop: '0.25rem' }}
          >
            {submitting ? 'Verificando y enviando enlace...' : 'Enviar enlace de recuperación'}
            {!submitting && <ArrowRight size={17} />}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
