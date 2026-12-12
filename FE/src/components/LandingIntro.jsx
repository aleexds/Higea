import { Link } from 'react-router-dom';
import { ArrowRight, ShieldCheck, Clock, HeartHandshake } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';
import ClinicalOrb3D from './ClinicalOrb3D';
import DownloadPatientAppButton from './DownloadPatientAppButton';

const HIGHLIGHTS = [
  { icon: Clock, value: '3× Más Ágil', label: 'Entrega de informes radiológicos y de laboratorio' },
  { icon: HeartHandshake, value: 'Atención 24/7', label: 'Asistente de voz para tus pacientes' },
  { icon: ShieldCheck, value: 'Ley N.º 8968', label: 'Privacidad y firma médica garantizadas en CR' },
];

export default function LandingIntro() {
  return (
    <section
      style={{
        paddingTop: 'clamp(6rem, 11vw, 8.25rem)',
        paddingBottom: 'clamp(4rem, 8vw, 6rem)',
        background: 'radial-gradient(ellipse 80% 50% at 50% 0%, rgba(20, 184, 166, 0.08) 0%, #f8fafc 60%)',
        position: 'relative',
      }}
    >
      <div className="higea-container">
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '28px',
            padding: 'clamp(2rem, 5vw, 4rem)',
            border: '1px solid rgba(15, 23, 42, 0.07)',
            boxShadow: '0 24px 60px -28px rgba(15, 23, 42, 0.14)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: 'clamp(2rem, 4vw, 3.5rem)',
            alignItems: 'center',
          }}
        >
          {/* Columna izquierda: propuesta de valor comercial para dueños de clínicas */}
          <RevealOnScroll direction="left">
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                fontSize: '0.74rem',
                fontWeight: 600,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: '#0D9488',
                marginBottom: '1rem',
              }}
            >
              Para Clínicas, Hospitales y Centros de Diagnóstico
            </span>

            <h2
              style={{
                margin: '0 0 1.15rem',
                fontFamily: 'var(--font-display)',
                fontWeight: 300,
                fontSize: 'clamp(2rem, 4.2vw, 3.1rem)',
                lineHeight: 1.12,
                letterSpacing: '-0.025em',
                color: '#0F172A',
              }}
            >
              Acelera cada diagnóstico. Eleva la experiencia de cada paciente.
            </h2>

            <p
              style={{
                margin: '0 0 2rem',
                color: '#475569',
                fontSize: '1.02rem',
                lineHeight: 1.7,
                maxWidth: '530px',
              }}
            >
              Moderniza tu clínica con lectura asistida de imágenes, alertas de medicamentos,
              automatizaciones diarias y un portal móvil con asistente de voz en tiempo real —
              siempre bajo el control y firma de tus especialistas.
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem', marginBottom: '2.25rem' }}>
              <Link to="/register" className="btn-primary">
                Solicitar demostración
                <ArrowRight size={17} />
              </Link>
              <DownloadPatientAppButton
                label="Descargar App Pacientes"
                className="btn-ghost-light"
                style={{ color: '#0F766E', borderColor: 'rgba(13, 148, 136, 0.34)', backgroundColor: '#F0FDFA' }}
              />
              <a href="#problema-solucion" className="btn-ghost-light">
                Cómo ayuda a tu clínica
              </a>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                gap: '1rem',
                paddingTop: '1.5rem',
                borderTop: '1px solid rgba(15, 23, 42, 0.07)',
              }}
            >
              {HIGHLIGHTS.map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.value} style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: '#0D9488' }}>
                      <Icon size={15} />
                      <strong style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '0.98rem', color: '#0F172A' }}>
                        {item.value}
                      </strong>
                    </div>
                    <span style={{ fontSize: '0.8rem', color: '#64748B', lineHeight: 1.4 }}>{item.label}</span>
                  </div>
                );
              })}
            </div>
          </RevealOnScroll>

          {/* Columna derecha: escultura 3D orbital minimalista interactiva */}
          <RevealOnScroll direction="right" delay={110}>
            <div
              style={{
                position: 'relative',
                borderRadius: '22px',
                background: 'radial-gradient(circle at 50% 45%, #12333b 0%, #0f172a 75%)',
                border: '1px solid rgba(20, 184, 166, 0.2)',
                overflow: 'hidden',
                padding: '1rem',
              }}
            >
              <ClinicalOrb3D accentColor="#14b8a6" height={340} />
              <div
                style={{
                  position: 'absolute',
                  bottom: '1rem',
                  left: '1.25rem',
                  right: '1.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '0.74rem',
                  color: 'rgba(204, 251, 241, 0.78)',
                  letterSpacing: '0.06em',
                  textTransform: 'uppercase',
                  pointerEvents: 'none',
                }}
              >
                <span>Inteligencia Clínica Higea</span>
                <span>100% Supervisión Médica</span>
              </div>
            </div>
          </RevealOnScroll>
        </div>
      </div>
    </section>
  );
}
