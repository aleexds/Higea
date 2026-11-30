
import { Building2, Stethoscope, HeartPulse, ShieldCheck } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';
import TiltCard3D from './TiltCard3D';

const PILLARS = [
  {
    role: 'Rol Administrador',
    title: 'Consola SaaS Multi-Tenant',
    description:
      'Alta de clínicas, rotación de API Keys cifradas con SHA-256, tipo de cambio BCCR en tiempo real y telemetría de agentes.',
    icon: Building2,
    features: ['Gestión multi-clínica aislada', 'Indicadores BCCR automatizados', 'Control de usuarios y roles'],
  },
  {
    role: 'Rol Médico y Radiólogo',
    title: 'Estación Clínica Asistida',
    description:
      'Cartera de pacientes asignados, pre-análisis IA de estudios, protocolos RAG citados y firma obligatoria de reportes.',
    icon: Stethoscope,
    features: ['Pre-análisis radiológico', 'Cruce farmacológico seguro', 'Aprobación médica formal'],
  },
  {
    role: 'Rol Paciente · Tipo EDUS',
    title: 'Portal Cercano y Comprensible',
    description:
      'Acceso exclusivo a exámenes aprobados, guía interactiva de horarios de medicamentos, citas y asistente de texto y voz.',
    icon: HeartPulse,
    features: ['Explicación sin tecnicismos', 'Horarios de toma claros', 'Asistente acotado al expediente'],
  },
  {
    role: 'Rol Auditor',
    title: 'Trazabilidad y Cumplimiento',
    description:
      'Consulta en solo lectura de bitácoras de ejecución de los 8 agentes IA, llamadas externas y solicitudes Ley N.º 8968.',
    icon: ShieldCheck,
    features: ['Bitácora inmutable de IA', 'Verificación de consentimientos', 'Auditoría de derechos ARCO'],
  },
];

export default function EcosystemShowcase() {
  return (
    <section id="ecosistema" style={{ paddingBlock: 'clamp(4rem, 8vw, 6.5rem)', backgroundColor: '#F8FAFC' }}>
      <div className="higea-container">
        <RevealOnScroll>
          <div style={{ maxWidth: '640px', marginBottom: '3rem' }}>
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
              Ecosistema B2B2C
            </span>
            <h2
              style={{
                margin: '0 0 0.85rem',
                fontFamily: 'var(--font-display)',
                fontWeight: 300,
                fontSize: 'clamp(1.85rem, 3.8vw, 2.75rem)',
                lineHeight: 1.15,
                color: '#0F172A',
                letterSpacing: '-0.02em',
              }}
            >
              Cuatro roles, un entorno clínico cohesionado.
            </h2>
            <p style={{ margin: 0, color: '#475569', fontSize: '1rem' }}>
              Cada vista está respaldada por autorización estricta en servidor y diseñada para
              reducir carga operativa sin sacrificar cercanía humana.
            </p>
          </div>
        </RevealOnScroll>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '1.35rem',
          }}
        >
          {PILLARS.map((pillar, idx) => {
            const Icon = pillar.icon;
            return (
              <RevealOnScroll key={pillar.title} delay={idx * 65}>
                <TiltCard3D
                  style={{
                    height: '100%',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '22px',
                    padding: '1.85rem',
                    border: '1px solid rgba(15, 23, 42, 0.07)',
                    boxShadow: '0 14px 34px -22px rgba(15, 23, 42, 0.14)',
                  }}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', height: '100%' }}>
                    <div
                      style={{
                        width: '46px',
                        height: '46px',
                        borderRadius: '14px',
                        backgroundColor: 'rgba(13, 148, 136, 0.09)',
                        color: '#0D9488',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size={22} strokeWidth={1.8} />
                    </div>

                    <span
                      style={{
                        fontSize: '0.73rem',
                        fontWeight: 600,
                        color: '#0D9488',
                        letterSpacing: '0.07em',
                        textTransform: 'uppercase',
                      }}
                    >
                      {pillar.role}
                    </span>

                    <h3
                      style={{
                        margin: 0,
                        fontFamily: 'var(--font-display)',
                        fontWeight: 500,
                        fontSize: '1.22rem',
                        color: '#0F172A',
                      }}
                    >
                      {pillar.title}
                    </h3>

                    <p style={{ margin: 0, color: '#475569', fontSize: '0.92rem', lineHeight: 1.62, flexGrow: 1 }}>
                      {pillar.description}
                    </p>

                    <ul
                      style={{
                        listStyle: 'none',
                        padding: '0.85rem 0 0',
                        margin: 0,
                        borderTop: '1px solid rgba(15, 23, 42, 0.06)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.4rem',
                        fontSize: '0.82rem',
                        color: '#334155',
                      }}
                    >
                      {pillar.features.map((feat) => (
                        <li key={feat} style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                          <span
                            aria-hidden="true"
                            style={{
                              width: '5px',
                              height: '5px',
                              borderRadius: '50%',
                              backgroundColor: '#14B8A6',
                              flexShrink: 0,
                            }}
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </TiltCard3D>
              </RevealOnScroll>
            );
          })}
        </div>
      </div>
    </section>
  );
}
