import React, { useState } from 'react';
import { Star, ChevronLeft, ChevronRight } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';
import TiltCard3D from './TiltCard3D';

const REVIEWS = [
  {
    quote:
      'Antes tardábamos hasta 24 horas en entregar informes de TAC. Con Higea nuestros médicos revisan el borrador del asistente IA, confirman su criterio y firman en minutos. Los pacientes notaron la mejora desde la primera semana.',
    author: 'Dra. Elena Ramos Morales',
    role: 'Directora de Radiología · Hospital Clínica Bíblica',
    metric: '-65% tiempo de entrega',
    direction: 'left',
  },
  {
    quote:
      'Las llamadas a recepción preguntando cómo tomar las recetas o si ya estaban listos los exámenes bajaron a la mitad. El asistente de voz ha sido un éxito total con nuestros pacientes mayores.',
    author: 'Dr. Roberto Rojas Castillo',
    role: 'Gerente Médico · Hospital Metropolitano',
    metric: '-52% llamadas repetitivas',
    direction: 'up',
  },
  {
    quote:
      'Como dirección clínica nos dio total tranquilidad saber que ningún examen llega al paciente sin la firma del médico y que cumplimos con la Ley N.º 8968 de Costa Rica sin papeleo adicional.',
    author: 'Lic. Mariana Solís',
    role: 'Directora de Calidad · Hospital San Rafael Arcángel',
    metric: '100% respaldo médico y legal',
    direction: 'right',
  },
];

/**
 * Reseñas de clínicas y directores médicos con selección interactiva y animaciones suaves.
 * (Sin sección de pagos/precios).
 */
export default function TestimonialsAndPlans() {
  const [featured, setFeatured] = useState(0);

  const cycle = (dir) => {
    setFeatured((prev) => (prev + dir + REVIEWS.length) % REVIEWS.length);
  };

  return (
    <section
      id="resenas"
      style={{
        paddingBlock: 'clamp(4.5rem, 9vw, 6.75rem)',
        backgroundColor: '#FFFFFF',
        borderTop: '1px solid rgba(15, 23, 42, 0.06)',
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
              Reseñas de Clínicas y Directores Médicos
            </span>
            <h2
              style={{
                margin: '0 0 0.55rem',
                fontFamily: 'var(--font-display)',
                fontWeight: 300,
                fontSize: 'clamp(1.85rem, 3.8vw, 2.65rem)',
                color: '#0F172A',
                letterSpacing: '-0.02em',
                maxWidth: '600px',
              }}
            >
              Quienes ya atienden con Higea no vuelven al proceso manual.
            </h2>
            <p style={{ margin: 0, color: '#64748B', fontSize: '0.96rem' }}>
              Calificación promedio 4.9 / 5 en clínicas privadas y centros de diagnóstico en Costa Rica.
            </p>
          </RevealOnScroll>

          <RevealOnScroll direction="right">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <button
                type="button"
                aria-label="Reseña anterior"
                onClick={() => cycle(-1)}
                className="btn-ghost-light"
                style={{ width: '42px', height: '42px', padding: 0, borderRadius: '50%' }}
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                aria-label="Siguiente reseña"
                onClick={() => cycle(1)}
                className="btn-primary"
                style={{ width: '42px', height: '42px', padding: 0, borderRadius: '50%' }}
              >
                <ChevronRight size={18} />
              </button>
            </div>
          </RevealOnScroll>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '1.35rem',
          }}
        >
          {REVIEWS.map((item, idx) => {
            const isHighlighted = idx === featured;
            return (
              <RevealOnScroll key={item.author} direction={item.direction} delay={idx * 70}>
                <div
                  onClick={() => setFeatured(idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setFeatured(idx);
                  }}
                  style={{ height: '100%', cursor: 'pointer' }}
                >
                  <TiltCard3D
                    dark={isHighlighted}
                    style={{
                      height: '100%',
                      borderRadius: '22px',
                      backgroundColor: isHighlighted ? '#0F172A' : '#F8FAFC',
                      color: isHighlighted ? '#F8FAFC' : '#0F172A',
                      border: isHighlighted
                        ? '1px solid rgba(94, 234, 212, 0.35)'
                        : '1px solid rgba(15, 23, 42, 0.07)',
                      padding: '1.85rem',
                      boxShadow: isHighlighted
                        ? '0 22px 50px -24px rgba(15, 23, 42, 0.42)'
                        : 'none',
                      transition:
                        'background-color 320ms var(--ease-out-expo), border-color 320ms var(--ease-out-expo), color 320ms ease',
                    }}
                  >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem', height: '100%' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                        <div style={{ display: 'inline-flex', gap: '3px', color: '#F59E0B' }} aria-label="5 de 5 estrellas">
                          {Array.from({ length: 5 }).map((_, sIdx) => (
                            <Star key={sIdx} size={15} fill="#F59E0B" strokeWidth={0} />
                          ))}
                        </div>
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            color: isHighlighted ? '#5EEAD4' : '#0D9488',
                            backgroundColor: isHighlighted
                              ? 'rgba(20, 184, 166, 0.2)'
                              : 'rgba(13, 148, 136, 0.1)',
                            padding: '0.25rem 0.65rem',
                            borderRadius: '999px',
                          }}
                        >
                          {item.metric}
                        </span>
                      </div>

                      <p
                        style={{
                          margin: 0,
                          fontSize: '0.94rem',
                          color: isHighlighted ? 'rgba(248, 250, 252, 0.86)' : '#334155',
                          lineHeight: 1.7,
                          flexGrow: 1,
                        }}
                      >
                        «{item.quote}»
                      </p>

                      <div
                        style={{
                          paddingTop: '0.9rem',
                          borderTop: isHighlighted
                            ? '1px solid rgba(248, 250, 252, 0.1)'
                            : '1px solid rgba(15, 23, 42, 0.07)',
                        }}
                      >
                        <div
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontWeight: 600,
                            fontSize: '0.92rem',
                            color: isHighlighted ? '#FFFFFF' : '#0F172A',
                          }}
                        >
                          {item.author}
                        </div>
                        <div
                          style={{
                            fontSize: '0.78rem',
                            color: isHighlighted ? '#99F6E4' : '#64748B',
                            marginTop: '0.15rem',
                          }}
                        >
                          {item.role}
                        </div>
                      </div>
                    </div>
                  </TiltCard3D>
                </div>
              </RevealOnScroll>
            );
          })}
        </div>
      </div>
    </section>
  );
}
