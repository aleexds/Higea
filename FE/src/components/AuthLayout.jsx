
import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldCheck, Stethoscope, Lock } from 'lucide-react';
import HigeaLogo from './HigeaLogo';
import OrbitalWavesCanvas from './OrbitalWavesCanvas';

const TRUST_ITEMS = [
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
    title: 'Acceso según tu rol',
    desc: 'Entorno dedicado para pacientes, médicos especialistas, administración clínica y auditoría.',
  },
];

/**
 * Contenedor dividido para las pantallas de autenticación de Higea.
 */
export default function AuthLayout({ title, subtitle, badge, children, footer }) {
  return (
    <div className="higea-auth-grid">
      {/* Panel izquierdo de identidad (escritorio) */}
      <aside
        className="higea-auth-brand-panel"
        style={{
          position: 'relative',
          overflow: 'hidden',
          background: 'linear-gradient(155deg, #0F172A 0%, #102e36 100%)',
          color: '#F8FAFC',
          padding: 'clamp(2.25rem, 4vw, 3.5rem)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          borderRight: '1px solid rgba(94, 234, 212, 0.12)',
        }}
      >
        <OrbitalWavesCanvas opacity={0.42} theme="dark" />

        <div style={{ position: 'relative', zIndex: 2, maxWidth: '430px', marginBlock: 'auto' }}>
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
              fontSize: 'clamp(1.85rem, 2.8vw, 2.5rem)',
              lineHeight: 1.15,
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

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
            {TRUST_ITEMS.map((item) => {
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
                    <div style={{ fontSize: '0.82rem', color: 'rgba(248, 250, 252, 0.65)', lineHeight: 1.5, marginTop: '0.15rem' }}>
                      {item.desc}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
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
        </div>
      </aside>

      {/* Panel derecho de formulario */}
      <main
        style={{
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          padding: 'clamp(1.5rem, 4vw, 3rem)',
          position: 'relative',
        }}
      >
        <div
          style={{
            width: '100%',
            maxWidth: '480px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '1.35rem',
          }}
        >
          <Link
            to="/"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              fontSize: '0.85rem',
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

        <section
          className="higea-card-swap"
          style={{
            width: '100%',
            maxWidth: '480px',
            backgroundColor: '#FFFFFF',
            borderRadius: '26px',
            border: '1px solid rgba(15, 23, 42, 0.08)',
            boxShadow: '0 22px 54px -26px rgba(15, 23, 42, 0.16)',
            padding: 'clamp(1.65rem, 4vw, 2.35rem)',
          }}
        >
          {badge && (
            <span
              style={{
                display: 'inline-block',
                fontSize: '0.72rem',
                fontWeight: 600,
                letterSpacing: '0.15em',
                textTransform: 'uppercase',
                color: '#0D9488',
                marginBottom: '0.5rem',
              }}
            >
              {badge}
            </span>
          )}

          <h1
            style={{
              margin: '0 0 0.45rem',
              fontFamily: 'var(--font-display)',
              fontWeight: 300,
              fontSize: 'clamp(1.6rem, 3vw, 2rem)',
              color: '#0F172A',
              letterSpacing: '-0.02em',
              lineHeight: 1.18,
            }}
          >
            {title}
          </h1>

          {subtitle && (
            <p style={{ margin: '0 0 1.65rem', fontSize: '0.92rem', color: '#475569', lineHeight: 1.55 }}>
              {subtitle}
            </p>
          )}

          {children}

          {footer && (
            <div
              style={{
                marginTop: '1.5rem',
                paddingTop: '1.25rem',
                borderTop: '1px solid rgba(15, 23, 42, 0.08)',
                textAlign: 'center',
                fontSize: '0.88rem',
                color: '#475569',
              }}
            >
              {footer}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
