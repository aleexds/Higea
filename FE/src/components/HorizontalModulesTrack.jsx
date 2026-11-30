import { useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ScanSearch,
  Pill,
  HeartPulse,
  Mic,
  BookOpenCheck,
  Building2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';
import TiltCard3D from './TiltCard3D';

const MODULES = [
  {
    code: 'DIAGNÓSTICO ÁGIL',
    title: 'Lectura Asistida de Imágenes',
    tag: 'Radiología & Laboratorio',
    icon: ScanSearch,
    description:
      'Reduce drásticamente el tiempo de redacción entregando a tus especialistas un pre-informe claro y priorizado listo para su revisión y firma.',
    widget: {
      label: 'TAC Torácico con Contraste',
      status: 'En espera de firma médica',
      tone: 'amber',
      detail: 'Hallazgos ordenados por prioridad · Solo se libera al paciente cuando el médico aprueba.',
    },
  },
  {
    code: 'SEGURIDAD CLÍNICA',
    title: 'Alertas Inteligentes de Recetas',
    tag: 'Prevención de Riesgos',
    icon: Pill,
    description:
      'Protege a tus pacientes detectando posibles interacciones entre medicamentos activos, alergias o estudios con contraste antes de la atención.',
    widget: {
      label: 'Metformina 850 mg + Contraste',
      status: 'Alerta preventiva',
      tone: 'amber',
      detail: 'Sugerencia inmediata al médico especialista para evaluar protocolo renal.',
    },
  },
  {
    code: 'EXPERIENCIA PACIENTE',
    title: 'Portal Móvil',
    tag: 'Fidelización y Cercanía',
    icon: HeartPulse,
    description:
      'Ofrece a tus pacientes un espacio limpio en su teléfono para ver exámenes aprobados en lenguaje claro, horarios de toma y citas.',
    widget: {
      label: 'Resultado Validado · Dra. E. Ramos',
      status: 'Listo para el paciente',
      tone: 'teal',
      detail: 'Recordatorio activo: Metformina 850 mg · 1:00 p. m. con el almuerzo.',
    },
  },
  {
    code: 'VOZ EN TIEMPO REAL',
    title: 'Asistente de Voz IA',
    tag: 'Atención 24/7 sin Esperas',
    icon: Mic,
    description:
      'Tus pacientes pueden hablar naturalmente con el asistente de voz de Higea para consultar horarios de recetas, citas o explicaciones claras sin saturar tu recepción.',
    widget: {
      label: 'Consulta por voz · Español natural',
      status: 'Respuesta al instante',
      tone: 'teal',
      detail: 'Accesible para adultos mayores y pacientes en recuperación en casa.',
    },
  },
  {
    code: 'RESPALDO MÉDICO',
    title: 'Consulta de Protocolos al Instante',
    tag: 'Evidencia Clínica Citada',
    icon: BookOpenCheck,
    description:
      'Tus médicos consultan guías internacionales y protocolos propios de la clínica en segundos, siempre citando el documento de respaldo.',
    widget: {
      label: 'Guías Médicas y Protocolos',
      status: 'Fuentes verificadas',
      tone: 'teal',
      detail: 'Respuestas directas con cita exacta para agilizar decisiones en consulta.',
    },
  },
  {
    code: 'DIRECCIÓN EJECUTIVA',
    title: 'Control de Sedes y Tipo de Cambio',
    tag: 'Gerencia y Cumplimiento',
    icon: Building2,
    description:
      'Supervisa el rendimiento de tus sedes, tiempos de entrega, consentimientos Ley N.º 8968 y tipo de cambio oficial desde un solo panel.',
    widget: {
      label: 'Panel Directivo · Tipo de Cambio',
      status: 'Actualizado hoy',
      tone: 'teal',
      detail: 'Compra ₡508,52 · Venta ₡512,45 · Indicadores de satisfacción en vivo.',
    },
  },
];

/**
 * Recorrido HORIZONTAL interactivo con enfoque 100% de negocio para dueños de clínicas.
 */
export default function HorizontalModulesTrack() {
  const scrollerRef = useRef(null);
  const dragState = useRef({ active: false, startX: 0, scrollLeft: 0 });
  const [scrollRatio, setScrollRatio] = useState(0);

  const handleScroll = () => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = Math.max(el.scrollWidth - el.clientWidth, 1);
    setScrollRatio(Math.min(1, Math.max(0, el.scrollLeft / maxScroll)));
  };

  const scrollByCards = (direction) => {
    const el = scrollerRef.current;
    if (!el) return;
    const step = Math.min(el.clientWidth * 0.78, 420);
    el.scrollBy({ left: direction * step, behavior: 'smooth' });
  };

  const onPointerDown = (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = scrollerRef.current;
    if (!el) return;
    dragState.current = { active: true, startX: e.clientX, scrollLeft: el.scrollLeft };
  };

  const onPointerMove = (e) => {
    if (!dragState.current.active) return;
    const el = scrollerRef.current;
    if (!el) return;
    const dx = e.clientX - dragState.current.startX;
    el.scrollLeft = dragState.current.scrollLeft - dx;
  };

  const onPointerUp = () => {
    dragState.current.active = false;
  };

  return (
    <section
      id="soluciones"
      style={{
        paddingBlock: 'clamp(4.5rem, 9vw, 7rem)',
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
            marginBottom: '2.5rem',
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
              Lo que Obtiene tu Clínica
            </span>
            <h2
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontWeight: 300,
                fontSize: 'clamp(1.85rem, 3.8vw, 2.75rem)',
                lineHeight: 1.15,
                color: '#0F172A',
                letterSpacing: '-0.02em',
                maxWidth: '600px',
              }}
            >
              Todo el recorrido del paciente elevado a un nuevo estándar.
            </h2>
          </RevealOnScroll>

          <RevealOnScroll direction="right">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <button
                type="button"
                aria-label="Desplazar soluciones a la izquierda"
                onClick={() => scrollByCards(-1)}
                className="btn-ghost-light"
                style={{ width: '44px', height: '44px', padding: 0, borderRadius: '50%' }}
              >
                <ChevronLeft size={19} />
              </button>
              <button
                type="button"
                aria-label="Desplazar soluciones a la derecha"
                onClick={() => scrollByCards(1)}
                className="btn-primary"
                style={{ width: '44px', height: '44px', padding: 0, borderRadius: '50%' }}
              >
                <ChevronRight size={19} />
              </button>
            </div>
          </RevealOnScroll>
        </div>
      </div>

      <div
        ref={scrollerRef}
        onScroll={handleScroll}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
        className="higea-horizontal-track"
        style={{
          display: 'flex',
          gap: '1.35rem',
          overflowX: 'auto',
          scrollSnapType: 'x proximity',
          paddingInline: 'max(1.25rem, calc((100vw - 1200px) / 2 + 1.25rem))',
          paddingBottom: '1.25rem',
          paddingTop: '0.35rem',
          cursor: 'grab',
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
        }}
      >
        {MODULES.map((mod) => {
          const Icon = mod.icon;
          const isAmber = mod.widget.tone === 'amber';
          return (
            <div
              key={mod.code}
              style={{
                flex: '0 0 clamp(300px, 34vw, 390px)',
                scrollSnapAlign: 'start',
                userSelect: 'none',
              }}
            >
              <TiltCard3D
                style={{
                  height: '100%',
                  borderRadius: '24px',
                  backgroundColor: '#F8FAFC',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  padding: '1.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', height: '100%' }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                    <div
                      style={{
                        width: '44px',
                        height: '44px',
                        borderRadius: '13px',
                        backgroundColor: '#FFFFFF',
                        border: '1px solid rgba(13, 148, 136, 0.16)',
                        color: '#0D9488',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size={21} strokeWidth={1.8} />
                    </div>
                    <span style={{ fontSize: '0.7rem', fontWeight: 600, letterSpacing: '0.12em', color: '#64748B' }}>
                      {mod.code}
                    </span>
                  </div>

                  <div>
                    <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#0D9488' }}>
                      {mod.tag}
                    </span>
                    <h3
                      style={{
                        margin: '0.25rem 0 0.5rem',
                        fontFamily: 'var(--font-display)',
                        fontWeight: 500,
                        fontSize: '1.22rem',
                        color: '#0F172A',
                        lineHeight: 1.25,
                      }}
                    >
                      {mod.title}
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.9rem', color: '#475569', lineHeight: 1.6 }}>
                      {mod.description}
                    </p>
                  </div>

                  <div
                    style={{
                      marginTop: 'auto',
                      padding: '1rem',
                      borderRadius: '16px',
                      backgroundColor: '#0F172A',
                      color: '#F8FAFC',
                      border: '1px solid rgba(94, 234, 212, 0.14)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                        marginBottom: '0.5rem',
                      }}
                    >
                      <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#FFFFFF' }}>
                        {mod.widget.label}
                      </span>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.3rem',
                          fontSize: '0.68rem',
                          fontWeight: 600,
                          padding: '0.22rem 0.55rem',
                          borderRadius: '999px',
                          backgroundColor: isAmber
                            ? 'rgba(245, 158, 11, 0.16)'
                            : 'rgba(20, 184, 166, 0.18)',
                          color: isAmber ? '#FBBF24' : '#5EEAD4',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {isAmber ? <AlertTriangle size={11} /> : <CheckCircle2 size={11} />}
                        {mod.widget.status}
                      </span>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.78rem', color: 'rgba(248, 250, 252, 0.72)', lineHeight: 1.45 }}>
                      {mod.widget.detail}
                    </p>
                  </div>
                </div>
              </TiltCard3D>
            </div>
          );
        })}
      </div>

      <div className="higea-container" style={{ marginTop: '1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <div style={{ flex: 1, height: '3px', borderRadius: '999px', backgroundColor: 'rgba(15, 23, 42, 0.08)', overflow: 'hidden' }}>
            <div
              style={{
                width: '100%',
                height: '100%',
                background: 'linear-gradient(90deg, #0D9488, #14B8A6)',
                transformOrigin: 'left center',
                transform: `scaleX(${Math.max(0.16, scrollRatio)})`,
                transition: 'transform 160ms ease-out',
              }}
            />
          </div>
          <span style={{ fontSize: '0.74rem', color: '#64748B', fontWeight: 500, whiteSpace: 'nowrap' }}>
            Desliza horizontalmente o usa las flechas →
          </span>
        </div>
      </div>

      <style>{`
        .higea-horizontal-track::-webkit-scrollbar { display: none; }
      `}</style>
    </section>
  );
}
