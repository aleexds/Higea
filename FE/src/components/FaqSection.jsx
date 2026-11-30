import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';

const FAQS = [
  {
    q: '¿El asistente IA reemplaza el criterio de nuestros médicos?',
    a: 'Nunca. El asistente IA funciona como un aliado silencioso que organiza información y prepara borradores en segundos, pero ningún reporte llega al paciente hasta que tu médico lo revisa, ajusta y firma formalmente.',
  },
  {
    q: '¿Cómo protege Higea a nuestra clínica frente a la Ley N.º 8968 de Costa Rica?',
    a: 'Cada paciente acepta de forma clara la Política de Privacidad y Términos desde el primer ingreso, cada persona del equipo solo ve la información que le corresponde y tus pacientes pueden gestionar o dar de baja sus datos con total respaldo legal.',
  },
  {
    q: '¿Cuánto tiempo toma implementar Higea en una clínica o centro de imágenes?',
    a: 'Como funciona directo desde internet sin instalar equipos costosos en tu clínica, puedes activar tu cuenta, incorporar a tu equipo médico y ofrecer el portal móvil a tus pacientes en cuestión de días con acompañamiento guiado.',
  },
  {
    q: '¿Qué beneficios ofrece el asistente de voz a nuestros pacientes?',
    a: 'Permite que cualquier persona —especialmente adultos mayores— consulte con su propia voz a qué hora tomar sus medicamentos, cómo prepararse para un examen o qué dicen sus resultados ya aprobados, reduciendo llamadas repetitivas a recepción.',
  },
];

export default function FaqSection() {
  const [openIdx, setOpenIdx] = useState(0);

  return (
    <section
      style={{
        paddingBlock: 'clamp(4rem, 8vw, 6.25rem)',
        backgroundColor: '#FFFFFF',
        borderTop: '1px solid rgba(15, 23, 42, 0.06)',
      }}
    >
      <div className="higea-container" style={{ maxWidth: '860px' }}>
        <RevealOnScroll>
          <div style={{ textAlign: 'center', marginBottom: '2.75rem' }}>
            <span
              style={{
                display: 'inline-block',
                fontSize: '0.74rem',
                fontWeight: 600,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: '#0D9488',
                marginBottom: '0.65rem',
              }}
            >
              Preguntas Frecuentes
            </span>
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 300,
                fontSize: 'clamp(1.75rem, 3.6vw, 2.45rem)',
                color: '#0F172A',
              }}
            >
              Resolvemos las dudas clave antes de dar el paso.
            </h2>
          </div>
        </RevealOnScroll>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          {FAQS.map((item, idx) => {
            const isOpen = idx === openIdx;
            return (
              <RevealOnScroll key={item.q} delay={idx * 45}>
                <div
                  style={{
                    borderRadius: '18px',
                    border: isOpen
                      ? '1px solid rgba(13, 148, 136, 0.35)'
                      : '1px solid rgba(15, 23, 42, 0.08)',
                    backgroundColor: isOpen ? 'rgba(13, 148, 136, 0.035)' : '#F8FAFC',
                    overflow: 'hidden',
                    transition: 'border-color 200ms var(--ease-snappy), background-color 200ms var(--ease-snappy)',
                  }}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIdx(isOpen ? -1 : idx)}
                    style={{
                      width: '100%',
                      padding: '1.2rem 1.4rem',
                      border: 'none',
                      background: 'transparent',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '1rem',
                      textAlign: 'left',
                      color: '#0F172A',
                      fontFamily: 'var(--font-display)',
                      fontWeight: 500,
                      fontSize: '0.98rem',
                    }}
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      size={18}
                      color="#0D9488"
                      style={{
                        flexShrink: 0,
                        transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 240ms var(--ease-out-expo)',
                      }}
                    />
                  </button>

                  <div
                    style={{
                      display: 'grid',
                      gridTemplateRows: isOpen ? '1fr' : '0fr',
                      transition: 'grid-template-rows 280ms var(--ease-out-expo)',
                    }}
                  >
                    <div style={{ overflow: 'hidden' }}>
                      <p
                        style={{
                          margin: 0,
                          padding: '0 1.4rem 1.25rem',
                          fontSize: '0.92rem',
                          color: '#475569',
                          lineHeight: 1.65,
                        }}
                      >
                        {item.a}
                      </p>
                    </div>
                  </div>
                </div>
              </RevealOnScroll>
            );
          })}
        </div>
      </div>
    </section>
  );
}
