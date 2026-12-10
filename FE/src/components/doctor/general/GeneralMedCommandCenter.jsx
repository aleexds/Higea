import React, { useState } from 'react';
import {
  ArrowRight,
  HeartPulse,
  Stethoscope,
  Pill,
  FileText,
  Users,
  Calendar,
  ChevronRight,
} from 'lucide-react';
import HigeaBrandEmblem3D from '../dental/HigeaBrandEmblem3D';
import { useAuth } from '../../../context/AuthContext';

const CONSULT_STAGES = ['En espera', 'Signos Vitales 3D', 'Exploración SOAP', 'Receta / Labs', 'Finalizada'];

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

export default function GeneralMedCommandCenter({
  patients = [],
  appointments = [],
  generalRecord = null,
  selectedPatient = null,
  onNavigate,
}) {
  const { user } = useAuth();
  const [roomStages, setRoomStages] = useState({ 1: 1, 2: 2, 3: 0 });

  const consultRooms = [
    {
      id: 1,
      unit: 'Consultorio 01 · Triaje y Gemelo Anatómico 3D',
      patient: patients[0]?.user?.full_name || 'Disponible',
      proc: 'Control cardiometabólico, signos vitales en vivo y valoración CIE-10',
      stageIdx: roomStages[1] ?? 1,
    },
    {
      id: 2,
      unit: 'Consultorio 02 · Atención Primaria y Receta IA',
      patient: patients[1]?.user?.full_name || 'Disponible',
      proc: 'Seguimiento ambulatorio, validación farmacológica y órdenes de laboratorio',
      stageIdx: roomStages[2] ?? 2,
    },
    {
      id: 3,
      unit: 'Teleconsulta · Seguimiento Clínico y SOAP Voz',
      patient: selectedPatient?.user?.full_name || patients[0]?.user?.full_name || 'Disponible',
      proc: 'Revisión de laboratorios, renovación de recetas y dictado clínico por voz',
      stageIdx: roomStages[3] ?? 0,
    },
  ];

  const advanceRoom = (id) => {
    setRoomStages((prev) => ({
      ...prev,
      [id]: ((prev[id] ?? 0) + 1) % CONSULT_STAGES.length,
    }));
  };

  const activeAppts = appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed');
  const rxCount = (generalRecord?.prescriptions || []).length;
  const pendingLabs = (generalRecord?.lab_orders || []).filter((l) => l.status !== 'completado').length;
  const soapCount = (generalRecord?.soap_consultations || []).length;
  const firstName = (user?.full_name || 'Médico General').trim();

  return (
    <div className="higea-stagger" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Hero Institucional Higea Medicina General (idéntico a los demás dashboards) */}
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
            <span>HIGEA · Medicina General y Atención Primaria 3D</span>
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
            Estación clínica integral con <strong style={{ color: '#0D9488' }}>Gemelo Anatómico 3D y Signos Vitales</strong>,{' '}
            <strong style={{ color: '#0F766E' }}>Copiloto Diagnóstico CIE-10</strong>,{' '}
            <strong style={{ color: '#0D9488' }}>Consulta SOAP por Voz</strong> y{' '}
            <strong style={{ color: '#0F766E' }}>Receta Electrónica IA</strong>. Tienes{' '}
            <strong style={{ color: '#0F172A' }}>{patients.length} paciente(s)</strong> en seguimiento y{' '}
            <strong style={{ color: '#0D9488' }}>{activeAppts.length} consulta(s)</strong> programadas.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.68rem' }}>
            <button type="button" onClick={() => onNavigate('vitals3d')} className="btn-primary" style={{ padding: '0.72rem 1.3rem', fontSize: '0.85rem' }}>
              <HeartPulse size={16} />
              Gemelo 3D y Vitales
              <ArrowRight size={15} />
            </button>
            <button type="button" onClick={() => onNavigate('soap')} className="btn-ghost-light" style={{ padding: '0.7rem 1.2rem', fontSize: '0.85rem' }}>
              <Stethoscope size={16} />
              Consulta SOAP Voz
            </button>
            <button type="button" onClick={() => onNavigate('rx')} className="btn-ghost-light" style={{ padding: '0.7rem 1.2rem', fontSize: '0.85rem' }}>
              <Pill size={16} />
              Receta y Labs IA
            </button>
            <button type="button" onClick={() => onNavigate('patients')} className="btn-ghost-light" style={{ padding: '0.7rem 1.2rem', fontSize: '0.85rem' }}>
              <Users size={16} />
              Mis Pacientes
            </button>
          </div>
        </div>

        <div style={{ position: 'relative', zIndex: 1 }}>
          <HigeaBrandEmblem3D size={164} theme="light" />
        </div>
      </section>

      {/* Franja KPI interactiva con barra de acento superior */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))', gap: '0.95rem' }}>
        {[
          {
            label: 'Signos vitales del caso activo',
            value: generalRecord ? `${generalRecord.systolic_bp}/${generalRecord.diastolic_bp}` : '—',
            sub: generalRecord ? `FC ${generalRecord.heart_rate_bpm} lpm · SpO2 ${generalRecord.spo2_pct}% · ${generalRecord.temperature_c}°C` : 'Selecciona paciente',
            icon: HeartPulse,
            accent: (generalRecord?.systolic_bp || 120) >= 135 ? '#D97706' : '#0D9488',
            tab: 'vitals3d',
          },
          {
            label: 'Diagnóstico activo (CIE-10)',
            value: generalRecord?.cie10_code || 'Pendiente',
            sub: selectedPatient?.user?.full_name || 'Sin paciente seleccionado',
            icon: Stethoscope,
            accent: '#0D9488',
            tab: 'vitals3d',
          },
          {
            label: 'Recetas y Labs activos',
            value: `${rxCount} · ${pendingLabs}`,
            sub: 'Recetas vigentes · Labs pendientes',
            icon: Pill,
            accent: '#14B8A6',
            tab: 'rx',
          },
          {
            label: 'Consultas SOAP archivadas',
            value: soapCount,
            sub: `${patients.length} paciente(s) · ${activeAppts.length} cita(s)`,
            icon: FileText,
            accent: '#0F766E',
            tab: 'soap',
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

      {/* Bento Operativo: Flujo de Consultorios en Vivo + Próximas Consultas */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        <section className="higea-card" style={{ padding: '1.35rem 1.45rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.98rem', fontWeight: 600, color: '#0F172A' }}>
                Flujo de Consultorios de Medicina General
              </h3>
              <p style={{ margin: '0.1rem 0 0', fontSize: '0.75rem', color: '#64748B' }}>
                Haz clic en un consultorio para avanzar etapa de la consulta
              </p>
            </div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.71rem', fontWeight: 600, color: '#0F766E', backgroundColor: 'rgba(13, 148, 136, 0.1)', padding: '0.24rem 0.65rem', borderRadius: '999px' }}>
              <span className="higea-live-dot" /> En vivo
            </span>
          </div>

          {consultRooms.map((room) => {
            const label = CONSULT_STAGES[room.stageIdx];
            const isDone = room.stageIdx === CONSULT_STAGES.length - 1;
            return (
              <button
                key={room.id}
                type="button"
                onClick={() => advanceRoom(room.id)}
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
                    {room.unit}
                  </div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0F172A', marginTop: '0.12rem' }}>{room.patient}</div>
                  <div style={{ fontSize: '0.76rem', color: '#64748B', marginTop: '0.08rem' }}>{room.proc}</div>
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
                Próximas Consultas de Medicina General
              </h3>
            </div>
            <button type="button" onClick={() => onNavigate('appointments')} className="btn-ghost-light" style={{ padding: '0.32rem 0.7rem', fontSize: '0.75rem' }}>
              Ver agenda <ChevronRight size={14} />
            </button>
          </div>

          {activeAppts.length === 0 ? (
            <p style={{ margin: '1rem 0', fontSize: '0.84rem', color: '#64748B' }}>No tienes consultas próximas agendadas.</p>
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
                    {appt.modality === 'telehealth' ? 'Teleconsulta · Medicina General' : appt.location_or_link || 'Consultorio · Medicina General'}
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
