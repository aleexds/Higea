import  { useState } from 'react';
import { ScanSearch, FileCheck2, HeartHandshake, Lock, CheckCircle2, Clock3 } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';
import TiltCard3D from './TiltCard3D';

const STEPS = [
  {
    id: 0,
    step: '01',
    title: 'Carga y Pre-Análisis IA',
    short: 'Borrador técnico protegido',
    icon: ScanSearch,
    statusLabel: 'Pendiente de validación médica',
    statusTone: 'amber',
    patientVisible: false,
    description:
      'Al ingresar un estudio radiológico o panel de laboratorio, el agente estructura hallazgos y prioridad automáticamente como borrador técnico. El paciente aún no puede verlo.',
    previewTitle: 'TAC Torácico con Contraste',
    previewBody:
      'Pre-informe estructurado en segundos: nódulo pulmonar basal derecho de 6 mm sin signos agudos, con alerta preventiva sobre medicación activa.',
    guardrailNote: 'Respaldo clínico: el paciente nunca ve borradores preliminares antes de la revisión del especialista.',
  },
  {
    id: 1,
    step: '02',
    title: 'Validación y Firma Médica',
    short: 'Criterio profesional al mando',
    icon: FileCheck2,
    statusLabel: 'En revisión por especialista',
    statusTone: 'teal',
    patientVisible: false,
    description:
      'El médico contrasta el borrador con guías clínicas citadas, verifica interacciones farmacológicas del paciente y aprueba formalmente el informe.',
    previewTitle: 'Firma Clínica Verificada',
    previewBody:
      'Conclusión validada por especialista: estudio sin complicación aguda, seguimiento semestral recomendado e indicaciones claras de medicación.',
    guardrailNote: 'Cada informe aprobado conserva el registro oficial del médico responsable y fecha de firma.',
  },
  {
    id: 2,
    step: '03',
    title: 'Entrega Serena al Paciente',
    short: 'Claridad sin tecnicismos',
    icon: HeartHandshake,
    statusLabel: 'Aprobado y disponible en su celular',
    statusTone: 'approved',
    patientVisible: true,
    description:
      'Al aprobarse, el informe aparece en el portal móvil del paciente con explicación en palabras sencillas, horarios de medicamentos y soporte por voz.',
    previewTitle: 'Resumen Claro para el Paciente',
    previewBody:
      '«Tu estudio fue revisado por tu médico y no presenta señales de urgencia. Continúa con tus horarios de medicación y nos vemos en tu próxima teleconsulta.»',
    guardrailNote: 'El asistente de voz aclara dudas únicamente sobre informes ya aprobados, brindando calma real.',
  },
];

export default function ClinicalFlowSection() {
  const [activeIndex, setActiveIndex] = useState(0);
  const current = STEPS[activeIndex];

  const badgeColors = {
    amber: { bg: 'rgba(245, 158, 11, 0.14)', text: '#FBBF24', border: 'rgba(245, 158, 11, 0.35)', Icon: Clock3 },
    teal: { bg: 'rgba(20, 184, 166, 0.16)', text: '#5EEAD4', border: 'rgba(20, 184, 166, 0.35)', Icon: FileCheck2 },
    approved: { bg: 'rgba(20, 184, 166, 0.2)', text: '#99F6E4', border: 'rgba(94, 234, 212, 0.45)', Icon: CheckCircle2 },
  };
  const badge = badgeColors[current.statusTone];
  const BadgeIcon = badge.Icon;

  return (
    <section
      id="flujo-clinico"
      style={{
        paddingBlock: 'clamp(4.5rem, 9vw, 7rem)',
        backgroundColor: '#FFFFFF',
        borderTop: '1px solid rgba(15, 23, 42, 0.06)',
        borderBottom: '1px solid rgba(15, 23, 42, 0.06)',
      }}
    >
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
              Supervisión Médica Obligatoria
            </span>
            <h2
              style={{
                margin: '0 0 0.85rem',
                fontFamily: 'var(--font-display)',
                fontWeight: 300,
                fontSize: 'clamp(1.85rem, 3.8vw, 2.7rem)',
                lineHeight: 1.15,
                color: '#0F172A',
                letterSpacing: '-0.02em',
              }}
            >
              Del estudio clínico a la tranquilidad del paciente.
            </h2>
            <p style={{ margin: 0, color: '#475569', fontSize: '0.98rem' }}>
              Explora cómo Higea garantiza rigor médico en cada etapa antes de liberar un resultado.
            </p>
          </div>
        </RevealOnScroll>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '2rem',
            alignItems: 'center',
          }}
        >
          {/* Lista de pasos interactivos */}
          <RevealOnScroll>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {STEPS.map((item, idx) => {
                const Icon = item.icon;
                const isSelected = idx === activeIndex;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    style={{
                      textAlign: 'left',
                      padding: '1.25rem 1.35rem',
                      borderRadius: '18px',
                      border: isSelected
                        ? '1px solid #0D9488'
                        : '1px solid rgba(15, 23, 42, 0.08)',
                      backgroundColor: isSelected ? 'rgba(13, 148, 136, 0.06)' : '#F8FAFC',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '1rem',
                      transition:
                        'border-color 200ms var(--ease-snappy), background-color 200ms var(--ease-snappy), transform 200ms var(--ease-snappy)',
                      transform: isSelected ? 'translate3d(4px, 0, 0)' : 'translate3d(0, 0, 0)',
                    }}
                  >
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '12px',
                        backgroundColor: isSelected ? '#0D9488' : '#FFFFFF',
                        color: isSelected ? '#FFFFFF' : '#64748B',
                        border: isSelected ? 'none' : '1px solid rgba(15, 23, 42, 0.08)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        transition: 'background-color 200ms var(--ease-snappy), color 200ms var(--ease-snappy)',
                      }}
                    >
                      <Icon size={19} />
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.2rem' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#0D9488' }}>
                          PASO {item.step}
                        </span>
                        <span style={{ fontSize: '0.75rem', color: '#64748B' }}>· {item.short}</span>
                      </div>
                      <div
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontWeight: 500,
                          fontSize: '1.05rem',
                          color: '#0F172A',
                          marginBottom: '0.3rem',
                        }}
                      >
                        {item.title}
                      </div>
                      <p style={{ margin: 0, fontSize: '0.86rem', color: '#475569', lineHeight: 1.55 }}>
                        {item.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </RevealOnScroll>

          {/* Tarjeta 3D de vista previa del estado del reporte con animación al cambiar paso */}
          <RevealOnScroll delay={100}>
            <TiltCard3D
              dark
              style={{
                borderRadius: '26px',
                background: 'linear-gradient(145deg, #0f172a 0%, #102a31 100%)',
                border: '1px solid rgba(94, 234, 212, 0.18)',
                padding: 'clamp(1.75rem, 4vw, 2.5rem)',
                color: '#F8FAFC',
                boxShadow: '0 24px 60px -24px rgba(15, 23, 42, 0.45)',
              }}
            >
              <div key={current.id} className="higea-card-swap">
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', marginBottom: '1.5rem' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    padding: '0.4rem 0.85rem',
                    borderRadius: '999px',
                    backgroundColor: badge.bg,
                    border: `1px solid ${badge.border}`,
                    color: badge.text,
                    fontSize: '0.76rem',
                    fontWeight: 600,
                  }}
                >
                  <BadgeIcon size={14} />
                  <span>{current.statusLabel}</span>
                </span>

                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    fontSize: '0.75rem',
                    color: current.patientVisible ? '#99F6E4' : 'rgba(248, 250, 252, 0.6)',
                  }}
                >
                  <Lock size={13} />
                  <span>{current.patientVisible ? 'Visible para paciente' : 'Oculto al paciente'}</span>
                </span>
              </div>

              <h3
                style={{
                  margin: '0 0 0.85rem',
                  fontFamily: 'var(--font-display)',
                  fontWeight: 400,
                  fontSize: '1.4rem',
                  color: '#FFFFFF',
                }}
              >
                {current.previewTitle}
              </h3>

              <p
                style={{
                  margin: '0 0 1.6rem',
                  fontSize: '0.96rem',
                  lineHeight: 1.7,
                  color: 'rgba(248, 250, 252, 0.82)',
                }}
              >
                {current.previewBody}
              </p>

              {/* Barra de progreso del flujo de validación */}
              <div style={{ marginBottom: '1.4rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'rgba(248,250,252,0.58)', marginBottom: '0.45rem' }}>
                  <span>Progreso de validación clínica</span>
                  <span>{Math.round(((activeIndex + 1) / STEPS.length) * 100)}%</span>
                </div>
                <div style={{ height: '5px', borderRadius: '999px', backgroundColor: 'rgba(248,250,252,0.1)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      background: 'linear-gradient(90deg, #0D9488, #5EEAD4)',
                      transformOrigin: 'left center',
                      transform: `scaleX(${(activeIndex + 1) / STEPS.length})`,
                      transition: 'transform 340ms var(--ease-out-expo)',
                    }}
                  />
                </div>
              </div>

              <div
                style={{
                  padding: '0.9rem 1rem',
                  borderRadius: '14px',
                  backgroundColor: 'rgba(248, 250, 252, 0.05)',
                  border: '1px solid rgba(248, 250, 252, 0.09)',
                  fontSize: '0.82rem',
                  color: '#CCFBF1',
                  lineHeight: 1.5,
                }}
              >
                {current.guardrailNote}
              </div>
              </div>
            </TiltCard3D>
          </RevealOnScroll>
        </div>
      </div>
    </section>
  );
}
