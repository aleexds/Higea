import React, { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, AlertCircle, CheckCircle2, Check, KeyRound } from 'lucide-react';
import AuthLayout from '../components/AuthLayout';
import { authApi } from '../services/api';
import { evaluatePasswordRules } from './AuthSliderPage';

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState(1); // 1: pedir código, 2: restablecer contraseña
  const [identifier, setIdentifier] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [devTokenHint, setDevTokenHint] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const passwordRules = useMemo(() => evaluatePasswordRules(newPassword), [newPassword]);
  const isStrong = passwordRules.every((r) => r.ok);

  const handleRequestCode = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    if (!identifier.trim()) {
      setErrorMsg('Ingresa tu cédula o correo electrónico registrado.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await authApi.forgotPassword(identifier.trim());
      setInfoMsg(res?.data?.message || 'Si la cuenta existe, generamos un código de recuperación.');
      if (res?.data?.dev_reset_token) {
        setDevTokenHint(res.data.dev_reset_token);
      }
      setStep(2);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo procesar la solicitud. Intenta nuevamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!token.trim() || token.trim().length < 10) {
      setErrorMsg('Ingresa el código de recuperación recibido.');
      return;
    }
    if (!isStrong) {
      setErrorMsg('La nueva contraseña debe cumplir todos los requisitos de seguridad.');
      return;
    }

    setSubmitting(true);
    try {
      await authApi.resetPassword({
        identifier: identifier.trim(),
        token: token.trim(),
        new_password: newPassword,
      });
      navigate('/login', {
        replace: true,
        state: { message: 'Contraseña actualizada correctamente. Ya puedes iniciar sesión.' },
      });
    } catch (err) {
      setErrorMsg(err?.message || 'El código es inválido o expiró. Solicita uno nuevo.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      badge="Recuperación de Acceso"
      title={step === 1 ? 'Recupera tu contraseña' : 'Define tu nueva contraseña'}
      subtitle={
        step === 1
          ? 'Ingresa tu cédula o correo electrónico y generaremos un código seguro para restablecer tu acceso.'
          : 'Ingresa el código de recuperación y elige una contraseña nueva.'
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
      {infoMsg && (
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
            marginBottom: '1rem',
          }}
        >
          <CheckCircle2 size={17} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <span>{infoMsg}</span>
        </div>
      )}

      {devTokenHint && step === 2 && (
        <div
          style={{
            padding: '0.75rem 0.9rem',
            borderRadius: '12px',
            backgroundColor: '#F8FAFC',
            border: '1px dashed rgba(13, 148, 136, 0.38)',
            marginBottom: '1rem',
            fontSize: '0.78rem',
            color: '#334155',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            Código de prueba: <strong>{devTokenHint}</strong>
          </span>
          <button
            type="button"
            onClick={() => setToken(devTokenHint)}
            style={{
              border: 'none',
              backgroundColor: 'rgba(13, 148, 136, 0.14)',
              color: '#0F766E',
              borderRadius: '8px',
              padding: '0.32rem 0.65rem',
              fontSize: '0.74rem',
              fontWeight: 600,
              flexShrink: 0,
            }}
          >
            Usar código
          </button>
        </div>
      )}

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
            border: '1px solid rgba(239, 68, 68, 0.24)',
            color: '#B91C1C',
            fontSize: '0.85rem',
            marginBottom: '1rem',
          }}
        >
          <AlertCircle size={17} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {step === 1 ? (
        <form onSubmit={handleRequestCode} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
          <div>
            <label htmlFor="fp-identifier" style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.4rem' }}>
              Cédula o correo electrónico
            </label>
            <input
              id="fp-identifier"
              type="text"
              autoComplete="username"
              placeholder="1-1425-0892 o nombre@ejemplo.cr"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              className="higea-input"
              required
            />
          </div>

          <button type="submit" disabled={submitting} className="btn-primary" style={{ width: '100%' }}>
            {submitting ? 'Generando código...' : 'Solicitar código de recuperación'}
            {!submitting && <ArrowRight size={17} />}
          </button>
        </form>
      ) : (
        <form onSubmit={handleReset} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label htmlFor="fp-token" style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.4rem' }}>
              Código de recuperación
            </label>
            <input
              id="fp-token"
              type="text"
              placeholder="Pega el código recibido"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="higea-input"
              required
            />
          </div>

          <div>
            <label htmlFor="fp-pass" style={{ display: 'block', fontSize: '0.84rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.4rem' }}>
              Nueva contraseña
            </label>
            <input
              id="fp-pass"
              type="password"
              autoComplete="new-password"
              placeholder="Crea una nueva contraseña segura"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="higea-input"
              required
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.5rem' }}>
              {passwordRules.map((rule) => (
                <span
                  key={rule.key}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.25rem',
                    fontSize: '0.71rem',
                    fontWeight: 500,
                    padding: '0.2rem 0.5rem',
                    borderRadius: '999px',
                    backgroundColor: rule.ok ? 'rgba(13, 148, 136, 0.12)' : '#F1F5F9',
                    color: rule.ok ? '#0F766E' : '#64748B',
                  }}
                >
                  <Check size={11} strokeWidth={2.6} style={{ opacity: rule.ok ? 1 : 0.35 }} />
                  {rule.label}
                </span>
              ))}
            </div>
          </div>

          <button type="submit" disabled={submitting} className="btn-primary" style={{ width: '100%' }}>
            <KeyRound size={16} />
            {submitting ? 'Actualizando...' : 'Guardar nueva contraseña'}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
