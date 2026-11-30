import React from 'react';
import { Building2, Activity, Microscope, ShieldCheck, HeartPulse, Radio } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';

const ROW_ONE = [
  { name: 'Hospital Clínica Bíblica', area: 'Hospital Privado & Radiología', city: 'San José', icon: Building2 },
  { name: 'Hospital CIMA San José', area: 'Resonancia, TAC & Especialidades', city: 'Escazú', icon: Radio },
  { name: 'Hospital San Rafael Arcángel', area: 'Urgencias 24/7 & Imágenes', city: 'Liberia', icon: HeartPulse },
  { name: 'Hospital Clínica Los Ángeles', area: 'Cirugía, Laboratorio & TAC', city: 'Cartago', icon: Activity },
  { name: 'Blue Medical Cariari', area: 'Especialidades & Laboratorio', city: 'Heredia', icon: Microscope },
];

const ROW_TWO = [
  { name: 'Hospital Metropolitano', area: 'Urgencias & Teleconsulta', city: 'Quepos', icon: Building2 },
  { name: 'Hospital Las Américas', area: 'Resonancia & 30+ Especialidades', city: 'Pérez Zeledón', icon: Radio },
  { name: 'Hospital La Católica', area: 'Diagnóstico & Cardiología', city: 'Guadalupe', icon: HeartPulse },
  { name: 'Blue Medical Alajuela', area: 'Atención Ambulatoria & Exámenes', city: 'Alajuela', icon: ShieldCheck },
  { name: 'Laboratorios San José', area: 'Análisis Clínicos & Resultados', city: 'Limón', icon: Microscope },
];

function PartnerPill({ item }) {
  const Icon = item.icon;
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.9rem',
        padding: '0.95rem 1.35rem',
        borderRadius: '18px',
        backgroundColor: '#FFFFFF',
        border: '1px solid rgba(15, 23, 42, 0.07)',
        boxShadow: '0 8px 24px -16px rgba(15, 23, 42, 0.14)',
        minWidth: '285px',
        flexShrink: 0,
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
          flexShrink: 0,
        }}
      >
        <Icon size={19} strokeWidth={1.8} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 500,
            fontSize: '0.92rem',
            color: '#0F172A',
            whiteSpace: 'nowrap',
          }}
        >
          {item.name}
        </div>
        <div
          style={{
            fontSize: '0.76rem',
            color: '#64748B',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            whiteSpace: 'nowrap',
          }}
        >
          <span style={{ color: '#0D9488', fontWeight: 500 }}>{item.area}</span>
          <span>·</span>
          <span>{item.city}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * Red de clínicas, hospitales y laboratorios asociados en dos carriles horizontales
 * con movimiento continuo en direcciones opuestas (pausa al pasar el cursor).
 */
export default function ClinicPartnersMarquee() {
  return (
    <section
      aria-label="Clínicas y hospitales asociados"
      style={{
        paddingBlock: 'clamp(3rem, 6vw, 4.75rem)',
        backgroundColor: '#F8FAFC',
        overflow: 'hidden',
      }}
    >
      <div className="higea-container" style={{ marginBottom: '2rem', textAlign: 'center' }}>
        <RevealOnScroll>
          <span
            style={{
              display: 'inline-block',
              fontSize: '0.73rem',
              fontWeight: 600,
              letterSpacing: '0.18em',
              textTransform: 'uppercase',
              color: '#0D9488',
              marginBottom: '0.55rem',
            }}
          >
            Red Clínica &amp; Hospitalaria Asociada
          </span>
          <p
            style={{
              margin: '0 auto',
              maxWidth: '580px',
              fontFamily: 'var(--font-display)',
              fontWeight: 300,
              fontSize: 'clamp(1.2rem, 2.4vw, 1.55rem)',
              color: '#0F172A',
            }}
          >
            Diseñado para clínicas privadas, centros de diagnóstico por imágenes y laboratorios en Costa Rica.
          </p>
        </RevealOnScroll>
      </div>

      {/* Contenedor con desvanecido suave en bordes izquierdo y derecho */}
      <div
        className="higea-marquee-wrapper"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '1rem',
          maskImage: 'linear-gradient(90deg, transparent 0%, black 10%, black 90%, transparent 100%)',
          WebkitMaskImage: 'linear-gradient(90deg, transparent 0%, black 10%, black 90%, transparent 100%)',
        }}
      >
        {/* Carril 1: movimiento hacia la izquierda */}
        <div className="higea-marquee-track higea-marquee-left">
          {[...ROW_ONE, ...ROW_ONE].map((item, idx) => (
            <PartnerPill key={`r1-${idx}`} item={item} />
          ))}
        </div>

        {/* Carril 2: movimiento hacia la derecha */}
        <div className="higea-marquee-track higea-marquee-right">
          {[...ROW_TWO, ...ROW_TWO].map((item, idx) => (
            <PartnerPill key={`r2-${idx}`} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
}
