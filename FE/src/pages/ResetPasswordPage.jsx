import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
} from 'lucide-react';
import AuthLayout from '../components/AuthLayout';
import { authApi } from '../services/api';
import { evaluatePasswordRules } from './AuthSliderPage';

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const token = (searchParams.get('token') || '').trim();
  const email = (searchParams.get('email') || '').trim();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [done, setDone] = useState(false);

  const passwordRules = useMemo(() => evaluatePasswordRules(newPassword), [newPassword]);
  const isStrong = passwordRules.every((r) => r.ok);
  const matches = Boolean(confirmPassword) && confirmPassword === newPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!token || token.length < 16) {
      setErrorMsg('El enlace de recuperación está incompleto o es inválido. Solicita uno nuevo.');
      return;
    }
    if (!isStrong) {
      setErrorMsg('Tu nueva contraseña debe cumplir todos los requisitos de seguridad.');
      return;
    }
    if (!matches) {
      setErrorMsg('Las contraseñas no coinciden.');
      return;
    }

    setSubmitting(true);
    try {
      await authApi.resetPassword({
        token,
        email: email || undefined,
        new_password: newPassword,
      });
      setDone(true);
      setTimeout(() => {
        navigate('/login', {
          replace: true,
          state: { message: 'Tu contraseña se actualizó con éxito. Ya puedes iniciar sesión.' },
        });
      }, 2200);
    } catch (err) {
      setErrorMsg(err?.message || 'El enlace expiró o ya fue utilizado. Solicita una nueva recuperación.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      badge="Restablecimiento de Contraseña"
      title={done ? '¡Contraseña actualizada!' : 'Crea tu nueva contraseña'}
      subtitle={
        done
          ? 'Tu acceso fue protegido correctamente. Te redirigiremos al inicio de sesión en unos segundos.'
          : email
          ? `Define una nueva contraseña segura para la cuenta ${email}.`
          : 'Define una nueva contraseña segura para recuperar el acceso a tu cuenta de Higea.'
      }
      footer={
        <span>
          ¿Necesitas un enlace nuevo?{' '}
          <Link to="/forgot-password" style={{ color: '#0D9488', fontWeight: 600 }}>
            Solicitar recuperación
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
          }}
        >
          <AlertCircle size={17} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
          <span>{errorMsg}</span>
        </div>
      )}

      {!token ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', textAlign: 'center' }}>
          <p style={{ margin: 0, fontSize: '0.88rem', color: '#475569', lineHeight: 1.55 }}>
            No detectamos un token de recuperación válido en la URL. Abre directamente el enlace que recibiste en tu
            correo electrónico o solicita uno nuevo.
          </p>
          <Link
            to="/forgot-password"
            className="btn-primary"
            style={{ width: '100%', justifyContent: 'center', padding: '0.84rem', borderRadius: '14px', textDecoration: 'none' }}
          >
            Solicitar nuevo enlace
          </Link>
        </div>
      ) : done ? (
        <div
          role="status"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.8rem',
            padding: '1.2rem',
            borderRadius: '16px',
            backgroundColor: 'rgba(16, 185, 129, 0.1)',
            border: '1px solid rgba(16, 185, 129, 0.28)',
            color: '#047857',
            textAlign: 'center',
          }}
        >
          <CheckCircle2 size={32} />
          <strong style={{ fontSize: '1rem' }}>Contraseña guardada con éxito</strong>
          <Link to="/login" style={{ color: '#0D9488', fontWeight: 700, fontSize: '0.88rem' }}>
            Ir a iniciar sesión ahora
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div>
            <label
              htmlFor="rp-pass"
              style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}
            >
              <KeyRound size={14} color="#0D9488" /> Nueva contraseña
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="rp-pass"
                type={showPass ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Mínimo 8 caracteres seguros"
                className="higea-input"
                style={{ paddingRight: '2.75rem' }}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'Ocultar contraseña' : 'Ver contraseña'}
                style={{
                  position: 'absolute',
                  right: '0.7rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  border: 'none',
                  background: 'transparent',
                  color: '#64748B',
                  display: 'flex',
                  cursor: 'pointer',
                }}
              >
                {showPass ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.38rem' }}>
            {passwordRules.map((rule) => (
              <span
                key={rule.key}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.28rem',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  padding: '0.22rem 0.56rem',
                  borderRadius: '999px',
                  backgroundColor: rule.ok ? 'rgba(16, 185, 129, 0.14)' : 'rgba(15, 23, 42, 0.06)',
                  color: rule.ok ? '#047857' : '#64748B',
                }}
              >
                <Check size={11} strokeWidth={3} />
                {rule.label}
              </span>
            ))}
          </div>

          <div>
            <label
              htmlFor="rp-confirm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}
            >
              <ShieldCheck size={14} color="#0D9488" /> Confirmar nueva contraseña
            </label>
            <div style={{ position: 'relative' }}>
              <input
                id="rp-confirm"
                type={showConfirm ? 'text' : 'password'}
                autoComplete="new-password"
                placeholder="Repite tu nueva contraseña"
                className="higea-input"
                style={{ paddingRight: '2.75rem' }}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
              <button
                type="button"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? 'Ocultar confirmación' : 'Ver confirmación'}
                style={{
                  position: 'absolute',
                  right: '0.7rem',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  border: 'none',
                  background: 'transparent',
                  color: '#64748B',
                  display: 'flex',
                  cursor: 'pointer',
                }}
              >
                {showConfirm ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting || !isStrong || !matches}
            className="btn-primary"
            style={{
              width: '100%',
              padding: '0.86rem 1.2rem',
              borderRadius: '14px',
              marginTop: '0.2rem',
              opacity: submitting || !isStrong || !matches ? 0.65 : 1,
            }}
          >
            {submitting ? 'Guardando contraseña...' : 'Guardar nueva contraseña'}
            {!submitting && <ArrowRight size={17} />}
          </button>
        </form>
      )}
    </AuthLayout>
  );
}
