import React, { useState } from 'react';
import { AlertCircle, CheckCircle2, Clock, FileCheck2, PhoneOff, Sparkles } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';
import TiltCard3D from './TiltCard3D';

const PROBLEMS = [
  {
    icon: Clock,
    title: 'Exámenes acumulados y entregas lentas',
    text: 'Los médicos pierden horas escribiendo reportes desde cero en lugar de dedicar ese tiempo a atender más pacientes.',
  },
  {
    icon: PhoneOff,
    title: 'Recepción saturada de llamadas repetitivas',
    text: 'Muchos pacientes llaman varias veces porque no entienden los términos difíciles de sus exámenes ni cómo tomar sus medicinas.',
  },
  {
    icon: AlertCircle,
    title: 'Dudas sin responder después de la consulta',
    text: 'Citas olvidadas, confusiones con recetas y resultados que tardan demasiado generan angustia y afectan la imagen de tu clínica.',
  },
];

const SOLUTIONS = [
  {
    icon: Sparkles,
    title: 'Borrador inteligente listo en segundos',
    text: 'Nuestro asistente IA ordena los hallazgos clave al instante; tu médico solo revisa, ajusta lo necesario y firma con total control.',
  },
  {
    icon: FileCheck2,
    title: 'Resultados claros directo al celular',
    text: 'En cuanto el médico aprueba el informe, el paciente lo recibe explicado en palabras sencillas junto a sus horarios de medicación.',
  },
  {
    icon: CheckCircle2,
    title: 'Asistente de voz 24/7 para tus pacientes',
    text: 'Responde dudas frecuentes sobre citas, preparación y recetas a cualquier hora sin recargar el teléfono de tu recepción.',
  },
];

export default function ProblemSolutionSection() {
  const [mode, setMode] = useState('solution');
  const isSol = mode === 'solution';
  const items = isSol ? SOLUTIONS : PROBLEMS;

  return (
    <section
      id="problema-solucion"
      style={{
        paddingBlock: 'clamp(4.5rem, 9vw, 7.25rem)',
        backgroundColor: '#FFFFFF',
        borderTop: '1px solid rgba(15, 23, 42, 0.06)',
        borderBottom: '1px solid rgba(15, 23, 42, 0.06)',
        overflow: 'hidden',
      }}
    >
      <div className="higea-container">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            gap: '1.5rem',
            marginBottom: '3rem',
          }}
        >
          <RevealOnScroll direction="left">
            <span
              style={{
                display: 'inline-block',
                fontSize: '0.74rem',
                fontWeight: 600,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: '#0D9488',
                marginBottom: '0.7rem',
              }}
            >
              El Reto de las Clínicas Hoy
            </span>
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 300,
                fontSize: 'clamp(1.9rem, 4vw, 2.85rem)',
                lineHeight: 1.14,
                color: '#0F172A',
                letterSpacing: '-0.02em',
                maxWidth: '610px',
              }}
            >
              Menos desgaste diario. Más calidad humana en cada consulta.
            </h2>
          </RevealOnScroll>

          {/* Interruptor con píldora deslizante animada */}
          <RevealOnScroll direction="right">
            <div
              role="tablist"
              aria-label="Comparativa entre el problema actual y la solución de Higea"
              style={{
                position: 'relative',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                padding: '0.32rem',
                borderRadius: '999px',
                backgroundColor: '#F1F5F9',
                border: '1px solid rgba(15, 23, 42, 0.08)',
                minWidth: '310px',
              }}
            >
              {/* Fondo deslizante animado */}
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: '0.32rem',
                  bottom: '0.32rem',
                  left: '0.32rem',
                  width: 'calc(50% - 0.32rem)',
                  borderRadius: '999px',
                  backgroundColor: isSol ? '#0D9488' : '#0F172A',
                  transform: isSol ? 'translate3d(100%, 0, 0)' : 'translate3d(0, 0, 0)',
                  transition:
                    'transform 340ms cubic-bezier(0.22, 1, 0.36, 1), background-color 300ms ease',
                  boxShadow: '0 6px 18px -6px rgba(15, 23, 42, 0.35)',
                }}
              />
              <button
                type="button"
                role="tab"
                aria-selected={!isSol}
                onClick={() => setMode('problem')}
                style={{
                  position: 'relative',
                  zIndex: 1,
                  padding: '0.6rem 1.05rem',
                  borderRadius: '999px',
                  border: 'none',
                  background: 'transparent',
                  color: !isSol ? '#FFFFFF' : '#475569',
                  fontSize: '0.84rem',
                  fontWeight: 500,
                  transition: 'color 240ms ease',
                }}
              >
                El problema hoy
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isSol}
                onClick={() => setMode('solution')}
                style={{
                  position: 'relative',
                  zIndex: 1,
                  padding: '0.6rem 1.05rem',
                  borderRadius: '999px',
                  border: 'none',
                  background: 'transparent',
                  color: isSol ? '#FFFFFF' : '#475569',
                  fontSize: '0.84rem',
                  fontWeight: 500,
                  transition: 'color 240ms ease',
                }}
              >
                Cómo lo resuelve Higea
              </button>
            </div>
          </RevealOnScroll>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: 'clamp(1.75rem, 4vw, 3rem)',
            alignItems: 'center',
          }}
        >
          {/* Fotografía con transición cinematográfica crossfade + zoom suave */}
          <RevealOnScroll direction="left">
            <TiltCard3D
              style={{
                borderRadius: '26px',
                border: isSol
                  ? '1px solid rgba(13, 148, 136, 0.25)'
                  : '1px solid rgba(245, 158, 11, 0.3)',
                backgroundColor: '#0F172A',
                boxShadow: '0 24px 60px -28px rgba(15, 23, 42, 0.28)',
                aspectRatio: '16 / 11',
                position: 'relative',
                transition: 'border-color 420ms ease',
              }}
            >
              {/* Imagen Solución */}
              <img
                src="/images/clinic-radiology.jpg"
                alt="Especialista clínica revisando resultados asistidos por Higea"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  opacity: isSol ? 1 : 0,
                  transform: isSol ? 'scale(1)' : 'scale(1.06)',
                  transition:
                    'opacity 560ms var(--ease-out-expo), transform 680ms var(--ease-out-expo)',
                }}
              />
              {/* Imagen Problema */}
              <img
                src="/images/patient-care.jpg"
                alt="Consulta médica tradicional explicando resultados al paciente"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  filter: isSol ? 'none' : 'saturate(0.68) contrast(1.04)',
                  opacity: isSol ? 0 : 1,
                  transform: isSol ? 'scale(1.06)' : 'scale(1)',
                  transition:
                    'opacity 560ms var(--ease-out-expo), transform 680ms var(--ease-out-expo)',
                }}
              />

              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: isSol
                    ? 'linear-gradient(180deg, rgba(13, 148, 136, 0.05) 35%, rgba(15, 23, 42, 0.84) 100%)'
                    : 'linear-gradient(180deg, rgba(15, 23, 42, 0.14) 30%, rgba(15, 23, 42, 0.88) 100%)',
                  transition: 'background 460ms ease',
                }}
              />

              {/* Texto y barra comparativa animada sobre la foto */}
              <div
                key={mode}
                className="higea-card-swap"
                style={{
                  position: 'absolute',
                  bottom: '1.35rem',
                  left: '1.35rem',
                  right: '1.35rem',
                  color: '#FFFFFF',
                }}
              >
                <span
                  style={{
                    display: 'inline-block',
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: isSol ? '#5EEAD4' : '#FBBF24',
                    marginBottom: '0.35rem',
                  }}
                >
                  {isSol ? 'Con Higea en tu clínica' : 'Sin apoyo inteligente'}
                </span>
                <p
                  style={{
                    margin: '0 0 0.85rem',
                    fontFamily: 'var(--font-display)',
                    fontWeight: 400,
                    fontSize: '1.08rem',
                    lineHeight: 1.35,
                  }}
                >
                  {isSol
                    ? 'Tus médicos deciden más rápido y tus pacientes reciben calma inmediata.'
                    : 'Horas perdidas redactando a mano y pacientes esperando respuestas claras.'}
                </p>

                {/* Barra de agilidad animada */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.74rem' }}>
                  <span style={{ color: 'rgba(248,250,252,0.75)', whiteSpace: 'nowrap' }}>
                    {isSol ? 'Entrega promedio: ~15 min' : 'Entrega tradicional: 18–24 h'}
                  </span>
                  <div style={{ flex: 1, height: '4px', borderRadius: '999px', backgroundColor: 'rgba(255,255,255,0.16)', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: '100%',
                        height: '100%',
                        backgroundColor: isSol ? '#5EEAD4' : '#F59E0B',
                        transformOrigin: 'left center',
                        transform: isSol ? 'scaleX(0.92)' : 'scaleX(0.28)',
                        transition: 'transform 620ms var(--ease-out-expo), background-color 320ms ease',
                      }}
                    />
                  </div>
                </div>
              </div>
            </TiltCard3D>
          </RevealOnScroll>

          {/* Tarjetas con entrada escalonada animada al cambiar entre Problema y Solución */}
          <div key={mode} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {items.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div
                  key={`${mode}-${item.title}`}
                  className="higea-stagger-enter"
                  style={{
                    animationDelay: `${idx * 85}ms`,
                    padding: '1.35rem 1.45rem',
                    borderRadius: '18px',
                    backgroundColor: isSol ? 'rgba(13, 148, 136, 0.055)' : '#F8FAFC',
                    border: isSol
                      ? '1px solid rgba(13, 148, 136, 0.24)'
                      : '1px solid rgba(245, 158, 11, 0.32)',
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '1rem',
                  }}
                >
                  <div
                    style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '12px',
                      backgroundColor: isSol ? '#0D9488' : 'rgba(245, 158, 11, 0.14)',
                      color: isSol ? '#FFFFFF' : '#D97706',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={20} />
                  </div>
                  <div>
                    <h3
                      style={{
                        margin: '0 0 0.35rem',
                        fontFamily: 'var(--font-display)',
                        fontWeight: 500,
                        fontSize: '1.05rem',
                        color: '#0F172A',
                      }}
                    >
                      {item.title}
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.9rem', color: '#475569', lineHeight: 1.6 }}>
                      {item.text}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
