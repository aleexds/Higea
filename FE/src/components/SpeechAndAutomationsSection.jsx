import React, { useEffect, useState } from 'react';
import { Mic, Volume2, Square, BellRing, ShieldAlert, CalendarCheck, RefreshCcw, Sparkles } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';
import TiltCard3D from './TiltCard3D';

const VOICE_PROMPTS = [
  {
    id: 'meds',
    patientSays: '«¿A qué hora me toca tomar la Metformina hoy y puedo tomarla en ayunas?»',
    higeaReplies:
      'Tu próxima dosis de Metformina de 850 miligramos es hoy a la una de la tarde. Te recomendamos tomarla junto con el almuerzo para proteger tu estómago. Tu Atorvastatina queda para las nueve de la noche antes de dormir.',
    badge: 'Horarios de medicamentos',
  },
  {
    id: 'exam',
    patientSays: '«¿Ya está listo el resultado de los exámenes que me hice ayer?»',
    higeaReplies:
      'Tu examen todavía está siendo revisado por la doctora Elena Ramos. Por tu seguridad no adelantamos resultados sin la firma de tu médico; te avisaremos en cuanto esté listo en tu celular.',
    badge: 'Estado de exámenes',
  },
  {
    id: 'appt',
    patientSays: '«¿Cuándo es mi próxima cita y cómo debo prepararme?»',
    higeaReplies:
      'Tu cita presencial en la Clínica San Juan es el próximo jueves a las nueve y treinta de la mañana. Recuerda mantener ocho horas de ayuno previo para tu control de laboratorio.',
    badge: 'Próximas citas',
  },
];

const AUTOMATIONS = [
  {
    icon: BellRing,
    title: 'Recordatorios automáticos de citas',
    desc: 'Reduce las ausencias enviando avisos oportunos con la preparación exacta que necesita cada paciente antes de llegar.',
  },
  {
    icon: ShieldAlert,
    title: 'Alertas preventivas de medicinas',
    desc: 'Avisa de inmediato al médico si un paciente toma medicamentos que pueden chocar entre sí o con un examen programado.',
  },
  {
    icon: CalendarCheck,
    title: 'Bienvenida y permisos sin papel',
    desc: 'Cada nuevo paciente firma su permiso de privacidad en segundos desde su celular y queda listo para recibir sus informes.',
  },
  {
    icon: RefreshCcw,
    title: 'Tipo de cambio oficial siempre al día',
    desc: 'Actualización diaria automática del valor del dólar del Banco Central para presupuestos y gestiones de tu clínica.',
  },
];

/**
 * Demostración interactiva del Asistente de Voz (con audio real opcional en español)
 * y automatizaciones diarias explicadas en lenguaje claro y cotidiano.
 */
export default function SpeechAndAutomationsSection() {
  const [selected, setSelected] = useState(VOICE_PROMPTS[0]);
  const [speaking, setSpeaking] = useState(true);
  const [audioPlaying, setAudioPlaying] = useState(false);

  useEffect(() => {
    setSpeaking(true);
    setAudioPlaying(false);
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    const timer = window.setTimeout(() => setSpeaking(false), 3000);
    return () => {
      window.clearTimeout(timer);
      if (typeof window !== 'undefined' && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, [selected]);

  const toggleVoiceSample = () => {
    if (typeof window === 'undefined' || !window.speechSynthesis) {
      setSpeaking((prev) => !prev);
      return;
    }

    if (audioPlaying) {
      window.speechSynthesis.cancel();
      setAudioPlaying(false);
      setSpeaking(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(selected.higeaReplies);
    utterance.lang = 'es-CR';
    utterance.rate = 0.98;
    utterance.onstart = () => {
      setAudioPlaying(true);
      setSpeaking(true);
    };
    utterance.onend = () => {
      setAudioPlaying(false);
      setSpeaking(false);
    };
    utterance.onerror = () => {
      setAudioPlaying(false);
      setSpeaking(false);
    };
    window.speechSynthesis.speak(utterance);
  };

  return (
    <section
      id="asistente-voz"
      style={{
        paddingBlock: 'clamp(4.5rem, 9vw, 7.25rem)',
        backgroundColor: '#F8FAFC',
        overflow: 'hidden',
      }}
    >
      <div className="higea-container">
        <RevealOnScroll>
          <div style={{ maxWidth: '680px', marginBottom: '3rem' }}>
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
              <Sparkles size={14} />
              <span>Asistente de Voz &amp; Automatizaciones</span>
            </span>
            <h2
              style={{
                margin: '0 0 0.85rem',
                fontFamily: 'var(--font-display)',
                fontWeight: 300,
                fontSize: 'clamp(1.9rem, 4vw, 2.85rem)',
                lineHeight: 1.14,
                color: '#0F172A',
                letterSpacing: '-0.02em',
              }}
            >
              Un asistente de voz cercano que responde por tu clínica día y noche.
            </h2>
            <p style={{ margin: 0, color: '#475569', fontSize: '1rem', lineHeight: 1.65 }}>
              Diferencia tu clínica permitiendo que cualquier paciente pregunte hablando desde su
              teléfono sobre citas, recetas o resultados aprobados, mientras las tareas repetitivas
              se resuelven solas.
            </p>
          </div>
        </RevealOnScroll>

        {/* Bloque interactivo del Asistente de Voz */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '1.75rem',
            marginBottom: '3rem',
            alignItems: 'stretch',
          }}
        >
          <RevealOnScroll direction="left">
            <TiltCard3D
              dark
              style={{
                height: '100%',
                borderRadius: '26px',
                background: 'linear-gradient(145deg, #0f172a 0%, #102e36 100%)',
                border: '1px solid rgba(94, 234, 212, 0.22)',
                padding: 'clamp(1.75rem, 4vw, 2.4rem)',
                color: '#F8FAFC',
                boxShadow: '0 26px 60px -26px rgba(15, 23, 42, 0.45)',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', height: '100%', gap: '1.2rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
                    <div
                      style={{
                        width: '40px',
                        height: '40px',
                        borderRadius: '50%',
                        backgroundColor: 'rgba(20, 184, 166, 0.2)',
                        color: '#5EEAD4',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Mic size={19} />
                    </div>
                    <div>
                      <div style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '1.05rem', color: '#FFFFFF' }}>
                        Asistente de Voz Higea
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#99F6E4' }}>
                        Conversación hablada natural en español · 24/7
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={toggleVoiceSample}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      padding: '0.42rem 0.85rem',
                      borderRadius: '999px',
                      border: '1px solid rgba(94, 234, 212, 0.4)',
                      backgroundColor: audioPlaying ? '#0D9488' : 'rgba(20, 184, 166, 0.16)',
                      color: '#FFFFFF',
                      transition: 'background-color 180ms ease',
                    }}
                  >
                    {audioPlaying ? <Square size={12} /> : <Volume2 size={14} />}
                    <span>{audioPlaying ? 'Detener voz' : 'Escuchar ejemplo'}</span>
                  </button>
                </div>

                {/* Ondas de audio animadas */}
                <div
                  aria-hidden="true"
                  style={{
                    height: '62px',
                    borderRadius: '16px',
                    backgroundColor: 'rgba(248, 250, 252, 0.04)',
                    border: '1px solid rgba(94, 234, 212, 0.14)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    paddingInline: '1rem',
                  }}
                >
                  {Array.from({ length: 24 }).map((_, i) => (
                    <span
                      key={i}
                      className={speaking ? 'higea-voice-bar speaking' : 'higea-voice-bar'}
                      style={{
                        width: '3.5px',
                        borderRadius: '999px',
                        backgroundColor: i % 3 === 0 ? '#5EEAD4' : '#14B8A6',
                        height: speaking ? undefined : `${12 + (i % 5) * 4}px`,
                        animationDelay: `${(i % 8) * 90}ms`,
                      }}
                    />
                  ))}
                </div>

                {/* Diálogo con transición suave */}
                <div key={selected.id} className="higea-card-swap" style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', flexGrow: 1 }}>
                  <div
                    style={{
                      padding: '0.85rem 1rem',
                      borderRadius: '14px',
                      backgroundColor: 'rgba(255, 255, 255, 0.07)',
                      fontSize: '0.88rem',
                      color: 'rgba(248, 250, 252, 0.92)',
                      lineHeight: 1.55,
                    }}
                  >
                    <span style={{ display: 'block', fontSize: '0.7rem', color: '#94A3B8', marginBottom: '0.2rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                      Paciente pregunta hablando
                    </span>
                    {selected.patientSays}
                  </div>

                  <div
                    style={{
                      padding: '0.95rem 1.05rem',
                      borderRadius: '14px',
                      backgroundColor: 'rgba(13, 148, 136, 0.18)',
                      border: '1px solid rgba(94, 234, 212, 0.24)',
                      fontSize: '0.9rem',
                      color: '#ECFEFF',
                      lineHeight: 1.6,
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.7rem', color: '#5EEAD4', marginBottom: '0.25rem', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                      <Volume2 size={12} /> Asistente IA responde al instante
                    </span>
                    <div>«{selected.higeaReplies}»</div>
                  </div>
                </div>

                {/* Selector de consultas de ejemplo */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  {VOICE_PROMPTS.map((item) => {
                    const active = item.id === selected.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setSelected(item)}
                        style={{
                          padding: '0.45rem 0.85rem',
                          borderRadius: '999px',
                          border: active
                            ? '1px solid #5EEAD4'
                            : '1px solid rgba(248, 250, 252, 0.16)',
                          backgroundColor: active ? 'rgba(20, 184, 166, 0.22)' : 'transparent',
                          color: active ? '#FFFFFF' : 'rgba(248, 250, 252, 0.72)',
                          fontSize: '0.76rem',
                          fontWeight: 500,
                          transition: 'all 180ms var(--ease-snappy)',
                        }}
                      >
                        {item.badge}
                      </button>
                    );
                  })}
                </div>
              </div>
            </TiltCard3D>
          </RevealOnScroll>

          {/* Fotografía editorial del paciente usando voz en su celular */}
          <RevealOnScroll direction="right" delay={80}>
            <TiltCard3D
              style={{
                height: '100%',
                minHeight: '360px',
                borderRadius: '26px',
                border: '1px solid rgba(15, 23, 42, 0.08)',
                backgroundColor: '#0F172A',
                position: 'relative',
                boxShadow: '0 22px 54px -26px rgba(15, 23, 42, 0.22)',
              }}
            >
              <img
                src="/images/voice-assistant.jpg"
                alt="Paciente consultando el asistente de voz de Higea desde su teléfono"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  display: 'block',
                }}
              />
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  inset: 0,
                  background:
                    'linear-gradient(180deg, rgba(15,23,42,0.02) 45%, rgba(15,23,42,0.82) 100%)',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  bottom: '1.5rem',
                  left: '1.5rem',
                  right: '1.5rem',
                  color: '#FFFFFF',
                }}
              >
                <span style={{ fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#5EEAD4' }}>
                  Fácil para Cualquier Persona
                </span>
                <h3 style={{ margin: '0.35rem 0 0.4rem', fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: '1.3rem', color: '#FFFFFF' }}>
                  Hablar con su clínica nunca fue tan sencillo.
                </h3>
                <p style={{ margin: 0, fontSize: '0.86rem', color: 'rgba(248, 250, 252, 0.78)', lineHeight: 1.55 }}>
                  Ideal para personas mayores o en recuperación: basta hacer una pregunta hablando
                  para confirmar horarios de medicinas, citas y resultados ya aprobados.
                </p>
              </div>
            </TiltCard3D>
          </RevealOnScroll>
        </div>

        {/* 4 Automatizaciones diarias */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '1.2rem',
          }}
        >
          {AUTOMATIONS.map((auto, idx) => {
            const Icon = auto.icon;
            return (
              <RevealOnScroll key={auto.title} delay={idx * 60} direction="up">
                <TiltCard3D
                  style={{
                    height: '100%',
                    borderRadius: '20px',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid rgba(15, 23, 42, 0.07)',
                    padding: '1.55rem',
                    boxShadow: '0 12px 28px -20px rgba(15, 23, 42, 0.12)',
                  }}
                >
                  <div
                    style={{
                      width: '40px',
                      height: '40px',
                      borderRadius: '12px',
                      backgroundColor: 'rgba(13, 148, 136, 0.09)',
                      color: '#0D9488',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: '0.9rem',
                    }}
                  >
                    <Icon size={19} />
                  </div>
                  <h3 style={{ margin: '0 0 0.45rem', fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '1.02rem', color: '#0F172A' }}>
                    {auto.title}
                  </h3>
                  <p style={{ margin: 0, fontSize: '0.86rem', color: '#475569', lineHeight: 1.58 }}>
                    {auto.desc}
                  </p>
                </TiltCard3D>
              </RevealOnScroll>
            );
          })}
        </div>
      </div>

      <style>{`
        @keyframes higea-voice-wave {
          0%, 100% { height: 10px; opacity: 0.55; }
          50% { height: 42px; opacity: 1; }
        }
        .higea-voice-bar {
          transition: height 280ms ease;
        }
        .higea-voice-bar.speaking {
          animation: higea-voice-wave 900ms ease-in-out infinite;
        }
      `}</style>
    </section>
  );
}
