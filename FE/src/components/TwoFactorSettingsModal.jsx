import React, { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  ShieldCheck,
  ShieldOff,
  Smartphone,
  X,
} from 'lucide-react';
import { authApi } from '../services/api';

export default function TwoFactorSettingsModal({ onClose }) {
  const [loading, setLoading] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [verifiedAt, setVerifiedAt] = useState(null);
  const [setupData, setSetupData] = useState(null);
  const [qrPng, setQrPng] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authApi.getTwoFactorStatus();
      setEnabled(Boolean(res?.data?.enabled));
      setVerifiedAt(res?.data?.verified_at || null);
    } catch (err) {
      setError(err?.message || 'No se pudo consultar el estado de 2FA.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleStartSetup = async () => {
    setBusy(true);
    setError('');
    setFeedback('');
    try {
      const res = await authApi.setupTwoFactor();
      const payload = res?.data || null;
      setSetupData(payload);
      if (payload?.otpauth_url) {
        const png = await QRCode.toDataURL(payload.otpauth_url, {
          width: 220,
          margin: 1,
          errorCorrectionLevel: 'M',
          color: { dark: '#0F172A', light: '#FFFFFF' },
        });
        setQrPng(png);
      }
      setCode('');
    } catch (err) {
      setError(err?.message || 'No se pudo generar el código QR de Google Authenticator.');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifySetup = async (e) => {
    e.preventDefault();
    if (code.trim().length < 6) {
      setError('Ingresa el código de 6 dígitos que muestra Google Authenticator.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await authApi.verifyTwoFactorSetup(code.trim());
      setEnabled(true);
      setVerifiedAt(res?.data?.verified_at || new Date().toISOString());
      setSetupData(null);
      setQrPng('');
      setCode('');
      setFeedback('Autenticación en dos pasos activada con Google Authenticator.');
    } catch (err) {
      setError(err?.message || 'Código incorrecto.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async (e) => {
    e.preventDefault();
    if (code.trim().length < 6) {
      setError('Ingresa el código actual de 6 dígitos de Google Authenticator para desactivar 2FA.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await authApi.disableTwoFactor(code.trim());
      setEnabled(false);
      setVerifiedAt(null);
      setCode('');
      setFeedback('Autenticación en dos pasos desactivada.');
    } catch (err) {
      setError(err?.message || 'Código incorrecto.');
    } finally {
      setBusy(false);
    }
  };

  const copyManualKey = async () => {
    if (!setupData?.manual_secret) return;
    try {
      await navigator.clipboard.writeText(setupData.manual_secret);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const content = (
    <div
      className="pm-modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(15, 23, 42, 0.62)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '14px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className="pm-modal-sheet"
        style={{
          width: '100%',
          maxWidth: '435px',
          maxHeight: 'calc(100dvh - 28px)',
          overflowY: 'auto',
          backgroundColor: '#FFFFFF',
          borderRadius: '24px',
          padding: '1.15rem 1.15rem 1.35rem',
          boxShadow: '0 22px 54px -14px rgba(15, 23, 42, 0.42)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.9rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
          <div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontSize: '0.67rem', fontWeight: 800, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              <Smartphone size={12} /> Seguridad de Cuenta · TOTP
            </span>
            <h2 style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.12rem', fontWeight: 700, color: '#0F172A' }}>
              Google Authenticator (2FA)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar configuración 2FA"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '11px',
              border: '1px solid rgba(15, 23, 42, 0.08)',
              backgroundColor: '#F8FAFC',
              color: '#475569',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {error && (
          <div style={{ padding: '0.6rem 0.78rem', borderRadius: '11px', backgroundColor: '#FEF2F2', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#B91C1C', fontSize: '0.76rem' }}>
            {error}
          </div>
        )}

        {feedback && (
          <div style={{ padding: '0.6rem 0.78rem', borderRadius: '11px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.26)', color: '#0F766E', fontSize: '0.76rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <CheckCircle2 size={15} /> {feedback}
          </div>
        )}

        {loading ? (
          <div style={{ padding: '2rem 0', textAlign: 'center', color: '#64748B', fontSize: '0.82rem' }}>
            <Loader2 size={22} className="animate-spin" color="#0D9488" style={{ margin: '0 auto 0.45rem' }} />
            Consultando estado 2FA...
          </div>
        ) : enabled ? (
          <form onSubmit={handleDisable} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div style={{ padding: '0.9rem', borderRadius: '16px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.28)', display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <ShieldCheck size={24} color="#0D9488" />
              <div>
                <strong style={{ fontSize: '0.88rem', color: '#0F766E' }}>Protección 2FA Activada</strong>
                <div style={{ fontSize: '0.72rem', color: '#475569' }}>
                  Google Authenticator verificará cada inicio de sesión{verifiedAt ? ` (activo desde ${new Date(verifiedAt).toLocaleDateString('es-CR')})` : ''}.
                </div>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#475569', marginBottom: '0.3rem' }}>
                Para desactivar 2FA, confirma con tu código actual de 6 dígitos:
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                className="higea-input"
                style={{ width: '100%', textAlign: 'center', fontSize: '1.1rem', fontWeight: 800, letterSpacing: '0.32em' }}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </div>

            <button
              type="submit"
              disabled={busy || code.length < 6}
              style={{
                width: '100%',
                padding: '0.65rem',
                borderRadius: '13px',
                border: '1px solid rgba(239, 68, 68, 0.28)',
                backgroundColor: '#FEF2F2',
                color: '#B91C1C',
                fontSize: '0.8rem',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem',
                cursor: 'pointer',
                opacity: code.length < 6 ? 0.55 : 1,
              }}
            >
              <ShieldOff size={15} /> {busy ? 'Desactivando...' : 'Desactivar Google Authenticator'}
            </button>
          </form>
        ) : setupData ? (
          <form onSubmit={handleVerifySetup} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <div style={{ fontSize: '0.76rem', color: '#334155', lineHeight: 1.5 }}>
              <strong>Paso 1:</strong> Abre <strong>Google Authenticator</strong> en tu celular, toca <strong>+</strong> → <em>Escanear código QR</em> y apunta a este código:
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.55rem', padding: '0.9rem', borderRadius: '16px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)' }}>
              {qrPng && <img src={qrPng} alt="QR Google Authenticator" style={{ width: '185px', height: '185px', borderRadius: '12px' }} />}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.72rem', color: '#475569' }}>
                <span>Clave manual:</span>
                <code style={{ fontWeight: 700, color: '#0F172A', backgroundColor: '#FFFFFF', padding: '0.18rem 0.45rem', borderRadius: '6px', border: '1px solid rgba(15,23,42,0.08)' }}>
                  {setupData.manual_secret}
                </code>
                <button type="button" onClick={copyManualKey} style={{ border: 'none', background: 'none', color: '#0D9488', cursor: 'pointer' }} aria-label="Copiar clave manual">
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, color: '#0F172A', marginBottom: '0.32rem' }}>
                Paso 2: Ingresa el código de 6 dígitos que muestra la app
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoFocus
                className="higea-input"
                style={{ width: '100%', textAlign: 'center', fontSize: '1.25rem', fontWeight: 800, letterSpacing: '0.38em' }}
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
            </div>

            <button
              type="submit"
              disabled={busy || code.length < 6}
              className="btn-primary"
              style={{ width: '100%', padding: '0.68rem', borderRadius: '14px', fontSize: '0.82rem' }}
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <ShieldCheck size={15} />}
              {busy ? 'Verificando código...' : 'Confirmar y Activar 2FA'}
            </button>
          </form>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#475569', lineHeight: 1.55 }}>
              Agrega una capa adicional de seguridad a tu cuenta Higea vinculando <strong>Google Authenticator</strong> (estándar TOTP RFC 6238, sin APIs externas). Cada inicio de sesión pedirá un código temporal de 6 dígitos.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={handleStartSetup}
              className="btn-primary"
              style={{ width: '100%', padding: '0.7rem', borderRadius: '14px', fontSize: '0.84rem' }}
            >
              {busy ? <Loader2 size={15} className="animate-spin" /> : <KeyRound size={15} />}
              {busy ? 'Generando QR seguro...' : 'Configurar Google Authenticator'}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(content, document.body) : content;
}
