import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, PhoneCall, Smile, ArrowRight, Sliders } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';
import TiltCard3D from './TiltCard3D';

/**
 * Calculadora interactiva para dueños de clínicas:
 * Permite ajustar el tamaño de su clínica y ver en vivo cuántas horas médicas y llamadas
 * repetitivas ahorra mensualmente con Higea.
 */
export default function ClinicImpactSimulator() {
  const [doctors, setDoctors] = useState(6);
  const [studiesPerDay, setStudiesPerDay] = useState(35);

  // Estimaciones realistas de operación mensual (22 días laborales)
  const monthlyStudies = studiesPerDay * 22;
  const hoursSavedMonth = Math.round((monthlyStudies * 7) / 60); // ~7 min ahorrados por reporte asistido
  const callsReducedMonth = Math.round(monthlyStudies * 0.52);   // ~52% menos llamadas repetitivas
  const extraPatientsMonth = Math.round(doctors * 14);

  return (
    <section
      id="simulador"
      style={{
        paddingBlock: 'clamp(4.5rem, 9vw, 7rem)',
        backgroundColor: '#F8FAFC',
        borderTop: '1px solid rgba(15, 23, 42, 0.06)',
        overflow: 'hidden',
      }}
    >
      <div className="higea-container">
        <RevealOnScroll>
          <div style={{ textAlign: 'center', maxWidth: '650px', margin: '0 auto 3rem' }}>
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
                marginBottom: '0.7rem',
              }}
            >
              <Sliders size={14} />
              <span>Calcula el Impacto en tu Clínica</span>
            </span>
            <h2
              style={{
                margin: '0 0 0.85rem',
                fontFamily: 'var(--font-display)',
                fontWeight: 300,
                fontSize: 'clamp(1.85rem, 3.8vw, 2.7rem)',
                color: '#0F172A',
                letterSpacing: '-0.02em',
              }}
            >
              ¿Cuánto tiempo puede recuperar tu equipo cada mes?
            </h2>
            <p style={{ margin: 0, color: '#475569', fontSize: '0.96rem' }}>
              Ajusta los controles según el movimiento diario de tu clínica y mira el ahorro estimado al instante.
            </p>
          </div>
        </RevealOnScroll>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '1.75rem',
            alignItems: 'stretch',
          }}
        >
          {/* Controles deslizantes interactivos */}
          <RevealOnScroll direction="left">
            <div
              style={{
                height: '100%',
                borderRadius: '26px',
                backgroundColor: '#FFFFFF',
                border: '1px solid rgba(15, 23, 42, 0.08)',
                padding: 'clamp(1.75rem, 4vw, 2.5rem)',
                boxShadow: '0 16px 40px -24px rgba(15, 23, 42, 0.14)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '2rem',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.85rem' }}>
                {/* Slider 1 */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.65rem' }}>
                    <label htmlFor="sim-doctors" style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '0.98rem', color: '#0F172A' }}>
                      Médicos y especialistas en tu clínica
                    </label>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '1.35rem', color: '#0D9488' }}>
                      {doctors}
                    </span>
                  </div>
                  <input
                    id="sim-doctors"
                    type="range"
                    min="1"
                    max="40"
                    value={doctors}
                    onChange={(e) => setDoctors(Number(e.target.value))}
                    style={{ width: '100%', accentColor: '#0D9488', cursor: 'pointer' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#94A3B8', marginTop: '0.25rem' }}>
                    <span>1 especialista</span>
                    <span>40 especialistas</span>
                  </div>
                </div>

                {/* Slider 2 */}
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '0.65rem' }}>
                    <label htmlFor="sim-studies" style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '0.98rem', color: '#0F172A' }}>
                      Exámenes y estudios diarios
                    </label>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '1.35rem', color: '#0D9488' }}>
                      {studiesPerDay} / día
                    </span>
                  </div>
                  <input
                    id="sim-studies"
                    type="range"
                    min="5"
                    max="150"
                    step="5"
                    value={studiesPerDay}
                    onChange={(e) => setStudiesPerDay(Number(e.target.value))}
                    style={{ width: '100%', accentColor: '#0D9488', cursor: 'pointer' }}
                  />
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.74rem', color: '#94A3B8', marginTop: '0.25rem' }}>
                    <span>5 diarios</span>
                    <span>150 diarios</span>
                  </div>
                </div>
              </div>

              <div
                style={{
                  padding: '1rem 1.15rem',
                  borderRadius: '14px',
                  backgroundColor: 'rgba(13, 148, 136, 0.06)',
                  border: '1px solid rgba(13, 148, 136, 0.16)',
                  fontSize: '0.84rem',
                  color: '#334155',
                  lineHeight: 1.55,
                }}
              >
                Con <strong>{monthlyStudies.toLocaleString('es-CR')} estudios al mes</strong>, tu equipo puede
                dedicar mucho más tiempo a la consulta humana y menos a tareas repetitivas.
              </div>
            </div>
          </RevealOnScroll>

          {/* Resultados animados en tiempo real */}
          <RevealOnScroll direction="right" delay={80}>
            <TiltCard3D
              dark
              style={{
                height: '100%',
                borderRadius: '26px',
                background: 'linear-gradient(145deg, #0F172A 0%, #10323a 100%)',
                border: '1px solid rgba(94, 234, 212, 0.22)',
                padding: 'clamp(1.75rem, 4vw, 2.5rem)',
                color: '#F8FAFC',
                boxShadow: '0 26px 60px -26px rgba(15, 23, 42, 0.45)',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between', gap: '1.5rem' }}>
                <div>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#5EEAD4' }}>
                    Ahorro Estimado Mensual
                  </span>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: '1rem', marginTop: '1.25rem' }}>
                    <div style={{ padding: '1.1rem', borderRadius: '16px', backgroundColor: 'rgba(248, 250, 252, 0.06)', border: '1px solid rgba(248, 250, 252, 0.08)' }}>
                      <Clock size={18} color="#5EEAD4" style={{ marginBottom: '0.5rem' }} />
                      <div style={{ fontFamily: 'var(--font-display)', fontWeight: 300, fontSize: '2.1rem', lineHeight: 1.05, color: '#FFFFFF' }}>
                        +{hoursSavedMonth} h
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'rgba(248, 250, 252, 0.72)', marginTop: '0.35rem' }}>
                        Horas médicas recuperadas al mes
                      </div>
                    </div>

                    <div style={{ padding: '1.1rem', borderRadius: '16px', backgroundColor: 'rgba(248, 250, 252, 0.06)', border: '1px solid rgba(248, 250, 252, 0.08)' }}>
                      <PhoneCall size={18} color="#5EEAD4" style={{ marginBottom: '0.5rem' }} />
                      <div style={{ fontFamily: 'var(--font-display)', fontWeight: 300, fontSize: '2.1rem', lineHeight: 1.05, color: '#FFFFFF' }}>
                        -{callsReducedMonth}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'rgba(248, 250, 252, 0.72)', marginTop: '0.35rem' }}>
                        Llamadas repetitivas menos en recepción
                      </div>
                    </div>

                    <div style={{ padding: '1.1rem', borderRadius: '16px', backgroundColor: 'rgba(248, 250, 252, 0.06)', border: '1px solid rgba(248, 250, 252, 0.08)' }}>
                      <Smile size={18} color="#5EEAD4" style={{ marginBottom: '0.5rem' }} />
                      <div style={{ fontFamily: 'var(--font-display)', fontWeight: 300, fontSize: '2.1rem', lineHeight: 1.05, color: '#FFFFFF' }}>
                        +{extraPatientsMonth}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'rgba(248, 250, 252, 0.72)', marginTop: '0.35rem' }}>
                        Capacidad adicional de consultas
                      </div>
                    </div>
                  </div>
                </div>

                <Link to="/register" className="btn-primary" style={{ width: '100%' }}>
                  Probar Higea en mi clínica
                  <ArrowRight size={17} />
                </Link>
              </div>
            </TiltCard3D>
          </RevealOnScroll>
        </div>
      </div>
    </section>
  );
}
