import  { useState } from 'react';
import {
  ShieldCheck,
  ScanSearch,
  Pill,
  FileText,
  Mic,
  BookOpenCheck,
  ListChecks,
  BarChart3,
  Scale,
} from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';
import TiltCard3D from './TiltCard3D';

const AGENTS = [
  {
    id: 'radiology',
    name: 'Pre-Análisis Radiológico',
    role: 'Médico',
    icon: ScanSearch,
    summary: 'Estructura hallazgos y prioridad a partir de estudios médicos. Nunca publica directo al paciente.',
    guardrail: 'Borrador siempre en pending_validation hasta firma médica.',
  },
  {
    id: 'meds',
    name: 'Guía e Interacción Farmacológica',
    role: 'Médico / Paciente',
    icon: Pill,
    summary: 'Evalúa recetas activas, alertas fármaco-fármaco y horarios de toma con advertencias de alimentación.',
    guardrail: 'Nunca modifica dosis ni sustituye prescripción médica.',
  },
  {
    id: 'explainer',
    name: 'Explicador de Exámenes',
    role: 'Paciente / Médico',
    icon: FileText,
    summary: 'Traduce reportes aprobados y paneles de laboratorio a un lenguaje empático libre de tecnicismos.',
    guardrail: 'Bloqueo automático ante reportes sin validación médica.',
  },
  {
    id: 'voice',
    name: 'Asistente Conversacional y Voz',
    role: 'Paciente',
    icon: Mic,
    summary: 'Responde consultas sobre citas, recetas activas y resultados validados acotado al expediente propio.',
    guardrail: 'Rechaza especular sobre estudios aún en revisión.',
  },
  {
    id: 'rag',
    name: 'Consulta Documental RAG',
    role: 'Médico',
    icon: BookOpenCheck,
    summary: 'Recupera fragmentos de guías clínicas y protocolos institucionales citando siempre cada fuente.',
    guardrail: 'Respuestas estrictamente ancladas a documentos cargados.',
  },
  {
    id: 'triage',
    name: 'Triaje y Automatización',
    role: 'Médico',
    icon: ListChecks,
    summary: 'Prioriza órdenes pendientes por urgencia y redacta borradores de seguimiento asistencial.',
    guardrail: 'Borradores sujetos a aprobación antes de notificación.',
  },
  {
    id: 'metrics',
    name: 'Analista de Métricas',
    role: 'Admin / Médico',
    icon: BarChart3,
    summary: 'Sintetiza volúmenes de estudios, colas de validación, latencia IA y recetas activas.',
    guardrail: 'Datos agregados sin exposición innecesaria de PII.',
  },
  {
    id: 'compliance',
    name: 'Cumplimiento Ley N.º 8968',
    role: 'Admin / Auditor',
    icon: Scale,
    summary: 'Audita consentimientos informados, documentos legales activos y solicitudes de anonimización.',
    guardrail: 'Acceso de solo lectura trazable en bitácora.',
  },
];

export default function AgentsShowcase() {
  const [activeAgent, setActiveAgent] = useState(AGENTS[0]);
  const ActiveIcon = activeAgent.icon;

  return (
    <section id="agentes" style={{ paddingBlock: 'clamp(4.5rem, 9vw, 7rem)', backgroundColor: '#F8FAFC' }}>
      <div className="higea-container">
        <RevealOnScroll>
          <div style={{ maxWidth: '640px', marginBottom: '2.75rem' }}>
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
              Núcleo Cognitivo Auditado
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
              8 agentes especializados con supervisión médica.
            </h2>
            <p style={{ margin: 0, color: '#475569', fontSize: '0.98rem' }}>
              Cada ejecución queda auditada en base de datos con latencia, rol autorizado y control
              estricto de privacidad clínica.
            </p>
          </div>
        </RevealOnScroll>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: '2rem',
            alignItems: 'start',
          }}
        >
          <RevealOnScroll>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(185px, 1fr))', gap: '0.65rem' }}>
              {AGENTS.map((agent) => {
                const Icon = agent.icon;
                const isSelected = agent.id === activeAgent.id;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => setActiveAgent(agent)}
                    style={{
                      textAlign: 'left',
                      padding: '0.95rem 1.05rem',
                      borderRadius: '15px',
                      border: isSelected ? '1px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.08)',
                      backgroundColor: isSelected ? '#FFFFFF' : 'rgba(255, 255, 255, 0.55)',
                      boxShadow: isSelected ? '0 10px 26px -14px rgba(13, 148, 136, 0.32)' : 'none',
                      color: '#0F172A',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.65rem',
                      transition:
                        'border-color 180ms var(--ease-snappy), background-color 180ms var(--ease-snappy), transform 180ms var(--ease-snappy), box-shadow 180ms var(--ease-snappy)',
                      transform: isSelected ? 'translate3d(0, -1px, 0)' : 'translate3d(0, 0, 0)',
                    }}
                  >
                    <Icon size={18} color={isSelected ? '#0D9488' : '#64748B'} style={{ flexShrink: 0 }} />
                    <span style={{ fontSize: '0.84rem', fontWeight: isSelected ? 600 : 500, lineHeight: 1.3 }}>
                      {agent.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </RevealOnScroll>

          <RevealOnScroll delay={90}>
            <TiltCard3D
              dark
              style={{
                backgroundColor: '#0F172A',
                color: '#F8FAFC',
                borderRadius: '24px',
                padding: 'clamp(1.75rem, 4vw, 2.5rem)',
                border: '1px solid rgba(94, 234, 212, 0.14)',
                boxShadow: '0 24px 56px -26px rgba(15, 23, 42, 0.45)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '1rem',
                  marginBottom: '1.25rem',
                }}
              >
                <div
                  style={{
                    width: '48px',
                    height: '48px',
                    borderRadius: '14px',
                    backgroundColor: 'rgba(20, 184, 166, 0.16)',
                    color: '#5EEAD4',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <ActiveIcon size={24} />
                </div>
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    padding: '0.35rem 0.8rem',
                    borderRadius: '999px',
                    backgroundColor: 'rgba(20, 184, 166, 0.16)',
                    color: '#99F6E4',
                  }}
                >
                  Rol autorizado: {activeAgent.role}
                </span>
              </div>

              <h3
                style={{
                  margin: '0 0 0.75rem',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 400,
                  fontSize: '1.5rem',
                  color: '#FFFFFF',
                }}
              >
                {activeAgent.name}
              </h3>

              <p
                style={{
                  margin: '0 0 1.5rem',
                  color: 'rgba(248, 250, 252, 0.78)',
                  fontSize: '0.96rem',
                  lineHeight: 1.65,
                }}
              >
                {activeAgent.summary}
              </p>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.65rem',
                  padding: '0.95rem 1.1rem',
                  borderRadius: '14px',
                  backgroundColor: 'rgba(248, 250, 252, 0.06)',
                  border: '1px solid rgba(94, 234, 212, 0.2)',
                }}
              >
                <ShieldCheck size={18} color="#5EEAD4" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span style={{ fontSize: '0.84rem', color: '#CCFBF1', lineHeight: 1.5 }}>
                  <strong>Guardrail activo:</strong> {activeAgent.guardrail}
                </span>
              </div>
            </TiltCard3D>
          </RevealOnScroll>
        </div>
      </div>
    </section>
  );
}
