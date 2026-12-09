import React, { useState } from 'react';
import {
  ArrowRight,
  Activity,
  Compass,
  Dumbbell,
  ClipboardCheck,
  Users,
  Calendar,
  HeartPulse,
  ChevronRight,
} from 'lucide-react';
import HigeaBrandEmblem3D from '../dental/HigeaBrandEmblem3D';
import { useAuth } from '../../../context/AuthContext';

const CABIN_STAGES = ['En espera', 'Evaluación', 'Terapia Manual', 'Ejercicio 3D', 'Finalizada'];

function formatApptTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-CR', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export default function PhysioCommandCenter({
  patients = [],
  appointments = [],
  physioRecord = null,
  selectedPatient = null,
  onNavigate,
}) {
  const { user } = useAuth();
  const [cabinStages, setCabinStages] = useState({ 1: 2, 2: 1, 3: 0 });

  const cabins = [
    {
      id: 1,
      unit: 'Cabina 01 · Terapia Manual y Agentes',
      patient: patients[0]?.user?.full_name || 'Disponible',
      proc: 'Movilización articular de antebrazo/codo y control de rigidez',
      stageIdx: cabinStages[1] ?? 2,
    },
    {
      id: 2,
      unit: 'Cabina 02 · Gimnasio y Reeducación de Marcha',
      patient: patients[1]?.user?.full_name || 'Disponible',
      proc: 'Fortalecimiento excéntrico de rodilla y propiocepción tibial',
      stageIdx: cabinStages[2] ?? 1,
    },
    {
      id: 3,
      unit: 'Cabina 03 · Goniometría 3D y Evaluación',
      patient: selectedPatient?.user?.full_name || patients[0]?.user?.full_name || 'Disponible',
      proc: 'Control longitudinal de rango articular (AROM / PROM) y EVA',
      stageIdx: cabinStages[3] ?? 0,
    },
  ];

  const advanceCabin = (id) => {
    setCabinStages((prev) => ({
      ...prev,
      [id]: ((prev[id] ?? 0) + 1) % CABIN_STAGES.length,
    }));
  };

  const activeAppts = appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed');
  const latestRom = physioRecord?.rom_records?.[physioRecord.rom_records.length - 1];
  const firstName = (user?.full_name || 'Fisioterapeuta').trim();

  return (
    <div className="higea-stagger" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Hero Institucional Higea Fisioterapia */}
      <section
        className="higea-card"
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '22px',
          padding: 'clamp(1.5rem, 3vw, 2.2rem)',
          backgroundColor: '#FFFFFF',
          border: '1px solid rgba(13, 148, 136, 0.18)',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1.5rem',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: '4px',
            background: 'linear-gradient(90deg, #0D9488 0%, #14B8A6 55%, #5EEAD4 100%)',
          }}
        />

        <div style={{ maxWidth: '660px', position: 'relative', zIndex: 1 }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.55rem',
              padding: '0.3rem 0.78rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(13, 148, 136, 0.09)',
              border: '1px solid rgba(13, 148, 136, 0.22)',
              fontSize: '0.7rem',
              fontWeight: 700,
              letterSpacing: '0.11em',
              textTransform: 'uppercase',
              color: '#0F766E',
            }}
          >
            <span className="higea-live-dot" />
            <span>HIGEA · Fisioterapia y Rehabilitación 3D</span>
          </div>

          <h2
            style={{
              margin: '0.7rem 0 0.45rem',
              fontFamily: 'var(--font-display)',
              fontWeight: 300,
              fontSize: 'clamp(1.55rem, 2.7vw, 2.15rem)',
              color: '#0F172A',
              letterSpacing: '-0.025em',
              lineHeight: 1.15,
            }}
          >
            Buen día, <strong style={{ fontWeight: 600 }}>{firstName}</strong>
          </h2>

          <p style={{ margin: '0 0 1.35rem', fontSize: '0.9rem', color: '#475569', lineHeight: 1.62 }}>
            Estación clínica con <strong style={{ color: '#0D9488' }}>Mapa Corporal 3D de Dolor EVA</strong>,{' '}
            <strong style={{ color: '#0F766E' }}>Goniómetro Biomecánico 3D en Vivo</strong> y{' '}
            <strong style={{ color: '#0D9488' }}>Guía 3D de Ejercicios Terapéuticos</strong> con IA. Tienes{' '}
            <strong style={{ color: '#0F172A' }}>{patients.length} paciente(s)</strong> en rehabilitación y{' '}
            <strong style={{ color: '#0D9488' }}>{activeAppts.length} sesión(es)</strong> agendadas.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.68rem' }}>
            <button type="button" onClick={() => onNavigate('bodymap')} className="btn-primary" style={{ padding: '0.72rem 1.3rem', fontSize: '0.85rem' }}>
              <HeartPulse size={16} />
              Mapa Corporal 3D
              <ArrowRight size={15} />
            </button>
            <button type="button" onClick={() => onNavigate('goniometry')} className="btn-ghost-light" style={{ padding: '0.7rem 1.2rem', fontSize: '0.85rem' }}>
              <Compass size={16} />
              Goniómetro 3D
            </button>
            <button type="button" onClick={() => onNavigate('exercises')} className="btn-ghost-light" style={{ padding: '0.7rem 1.2rem', fontSize: '0.85rem' }}>
              <Dumbbell size={16} />
              Ejercicios 3D + Plan IA
            </button>
            <button type="button" onClick={() => onNavigate('soap')} className="btn-ghost-light" style={{ padding: '0.7rem 1.2rem', fontSize: '0.85rem' }}>
              <ClipboardCheck size={16} />
              Notas SOAP
            </button>
          </div>
        </div>

        <div style={{ position: 'relative', zIndex: 1 }}>
          <HigeaBrandEmblem3D size={164} theme="light" />
        </div>
      </section>

      {/* Franja KPI */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))', gap: '0.95rem' }}>
        {[
          {
            label: 'Sesiones del caso activo',
            value: physioRecord ? `${physioRecord.sessions_completed}/${physioRecord.sessions_planned}` : '0/12',
            sub: selectedPatient?.user?.full_name || 'Selecciona paciente',
            icon: Activity,
            accent: '#0D9488',
            tab: 'soap',
          },
          {
            label: 'Dolor EVA (Reposo / Carga)',
            value: physioRecord ? `${physioRecord.eva_rest} / ${physioRecord.eva_load}` : '—',
            sub: 'Escala Visual Analógica (0–10)',
            icon: HeartPulse,
            accent: (physioRecord?.eva_load || 0) >= 6 ? '#D97706' : '#0D9488',
            tab: 'bodymap',
          },
          {
            label: 'Último ROM Activo (AROM)',
            value: latestRom ? `${latestRom.arom_deg}°` : '—',
            sub: latestRom ? `Objetivo: ${latestRom.target_deg}° · Daniels ${latestRom.mmt_grade}/5` : 'Sin medición',
            icon: Compass,
            accent: '#14B8A6',
            tab: 'goniometry',
          },
          {
            label: 'Pacientes en rehabilitación',
            value: patients.length,
            sub: `${activeAppts.length} cita(s) próximas`,
            icon: Users,
            accent: '#0F766E',
            tab: 'patients',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigate(kpi.tab)}
              className="higea-interactive-card"
              style={{
                position: 'relative',
                overflow: 'hidden',
                padding: '1.15rem 1.25rem',
                textAlign: 'left',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.85rem',
              }}
            >
              <div aria-hidden="true" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '3px', backgroundColor: kpi.accent }} />
              <div>
                <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#64748B' }}>{kpi.label}</div>
                <div className="higea-tabular" style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '1.72rem', color: '#0F172A', marginTop: '0.18rem', lineHeight: 1.08 }}>
                  {kpi.value}
                </div>
                <div style={{ fontSize: '0.73rem', color: kpi.accent, fontWeight: 500, marginTop: '0.26rem' }}>{kpi.sub}</div>
              </div>
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '13px',
                  backgroundColor: 'rgba(13, 148, 136, 0.1)',
                  color: kpi.accent,
                  border: '1px solid rgba(13, 148, 136, 0.15)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Icon size={20} strokeWidth={1.9} />
              </div>
            </button>
          );
        })}
      </section>

      {/* Bento Operativo: Cabinas en Vivo + Agenda Próxima */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        <section className="higea-card" style={{ padding: '1.35rem 1.45rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.98rem', fontWeight: 600, color: '#0F172A' }}>
                Flujo de Cabinas de Fisioterapia
              </h3>
              <p style={{ margin: '0.1rem 0 0', fontSize: '0.75rem', color: '#64748B' }}>
                Haz clic en una cabina para avanzar etapa de la sesión
              </p>
            </div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.71rem', fontWeight: 600, color: '#0F766E', backgroundColor: 'rgba(13, 148, 136, 0.1)', padding: '0.24rem 0.65rem', borderRadius: '999px' }}>
              <span className="higea-live-dot" /> En vivo
            </span>
          </div>

          {cabins.map((cabin) => {
            const label = CABIN_STAGES[cabin.stageIdx];
            const isDone = cabin.stageIdx === CABIN_STAGES.length - 1;
            return (
              <button
                key={cabin.id}
                type="button"
                onClick={() => advanceCabin(cabin.id)}
                className="higea-row-hover"
                style={{
                  width: '100%',
                  textAlign: 'left',
                  padding: '0.92rem 1.05rem',
                  borderRadius: '13px',
                  backgroundColor: '#FAFDFD',
                  border: '1px solid rgba(13, 148, 136, 0.14)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.69rem', fontWeight: 700, color: '#0D9488', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                    {cabin.unit}
                  </div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0F172A', marginTop: '0.12rem' }}>{cabin.patient}</div>
                  <div style={{ fontSize: '0.76rem', color: '#64748B', marginTop: '0.08rem' }}>{cabin.proc}</div>
                </div>
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    color: isDone ? '#FFFFFF' : '#0F766E',
                    backgroundColor: isDone ? '#0D9488' : 'rgba(13, 148, 136, 0.12)',
                    padding: '0.26rem 0.68rem',
                    borderRadius: '8px',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </section>

        <section className="higea-card" style={{ padding: '1.35rem 1.45rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
              <Calendar size={18} color="#0D9488" />
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.98rem', fontWeight: 600, color: '#0F172A' }}>
                Próximas Sesiones de Fisioterapia
              </h3>
            </div>
            <button type="button" onClick={() => onNavigate('appointments')} className="btn-ghost-light" style={{ padding: '0.32rem 0.7rem', fontSize: '0.75rem' }}>
              Ver agenda <ChevronRight size={14} />
            </button>
          </div>

          {activeAppts.length === 0 ? (
            <p style={{ margin: '1rem 0', fontSize: '0.84rem', color: '#64748B' }}>No tienes sesiones próximas agendadas.</p>
          ) : (
            activeAppts.slice(0, 4).map((appt) => (
              <div
                key={appt.id}
                style={{
                  padding: '0.88rem 1rem',
                  borderRadius: '13px',
                  backgroundColor: '#F8FAFC',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0F172A' }}>
                    {appt.patient?.user?.full_name || 'Paciente'}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#475569', marginTop: '0.12rem' }}>{appt.reason}</div>
                  <div style={{ fontSize: '0.71rem', color: '#0D9488', marginTop: '0.15rem', fontWeight: 600 }}>
                    {appt.location_or_link || 'Cabina de Fisioterapia'}
                  </div>
                </div>
                <span style={{ fontSize: '0.73rem', fontWeight: 600, color: '#0F766E', whiteSpace: 'nowrap' }}>
                  {formatApptTime(appt.scheduled_at)}
                </span>
              </div>
            ))
          )}
        </section>
      </div>
    </div>
  );
}
