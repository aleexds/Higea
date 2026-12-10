import React from 'react';
import { Smartphone, LogOut, ShieldCheck } from 'lucide-react';

export default function MobileOnlyLockScreen({ userName, onLogout }) {
  return (
    <div className="pm-lock-screen">
      <div
        className="higea-card"
        style={{
          maxWidth: '460px',
          width: '100%',
          padding: '2.4rem 2rem',
          textAlign: 'center',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '1.15rem',
          borderColor: 'rgba(13, 148, 136, 0.24)',
          boxShadow: '0 28px 65px -24px rgba(15, 23, 42, 0.18)',
        }}
      >
        <div
          className="pm-phone-float"
          style={{
            width: '76px',
            height: '76px',
            borderRadius: '24px',
            background: 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 18px 36px -12px rgba(13, 148, 136, 0.55)',
          }}
        >
          <Smartphone size={36} strokeWidth={1.8} />
        </div>

        <div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.7rem',
              fontWeight: 700,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: '#0F766E',
              backgroundColor: 'rgba(13, 148, 136, 0.1)',
              padding: '0.26rem 0.72rem',
              borderRadius: '999px',
              marginBottom: '0.6rem',
            }}
          >
            <ShieldCheck size={13} /> Acceso Exclusivo Móvil
          </span>

          <h1
            style={{
              margin: 0,
              fontFamily: 'var(--font-display)',
              fontSize: '1.48rem',
              fontWeight: 700,
              color: '#0F172A',
              letterSpacing: '-0.02em',
            }}
          >
            Portal de Paciente solo disponible en celular
          </h1>
          <p
            style={{
              margin: '0.6rem 0 0',
              fontSize: '0.88rem',
              color: '#475569',
              lineHeight: 1.6,
            }}
          >
            {userName ? `Hola ${userName.split(' ')[0]}, la ` : 'La '}
            experiencia del paciente de <strong>Higea</strong> está diseñada exclusivamente para dispositivos móviles y no es accesible desde computadora ni tablet.
          </p>
        </div>

        <div
          style={{
            width: '100%',
            padding: '0.9rem 1rem',
            borderRadius: '14px',
            backgroundColor: '#F0FDFA',
            border: '1px solid rgba(13, 148, 136, 0.2)',
            fontSize: '0.8rem',
            color: '#115E59',
            lineHeight: 1.5,
          }}
        >
          Ingresa desde tu teléfono celular para consultar tus citas, signos vitales, medicamentos y planes 3D con navegación táctil.
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="btn-ghost-light"
          style={{
            marginTop: '0.25rem',
            padding: '0.58rem 1.25rem',
            fontSize: '0.82rem',
            borderRadius: '12px',
          }}
        >
          <LogOut size={15} />
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}
