import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Scan,
  Waves,
  Radio,
  FileCheck2,
  Users,
  Calendar,
  Activity,
  ChevronRight,
  GitCompareArrows,
} from 'lucide-react';
import HigeaBrandEmblem3D from '../dental/HigeaBrandEmblem3D';
import { useAuth } from '../../../context/AuthContext';

const ROOM_STATES = ['En espera', 'En sala', 'Adquisición', 'Informado'];

function useAnimatedNumber(target, duration = 680) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    const end = Number(target) || 0;
    let rafId = null;
    let start = null;
    const step = (ts) => {
      if (start === null) start = ts;
      const p = Math.min(1, (ts - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setVal(Math.round(end * eased));
      if (p < 1) rafId = requestAnimationFrame(step);
    };
    rafId = requestAnimationFrame(step);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [target, duration]);
  return val;
}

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

export default function ImagingCommandCenter({
  patients = [],
  studies = [],
  reports = [],
  appointments = [],
  onNavigate,
  onSelectStudy,
}) {
  const { user } = useAuth();
  const [roomStageById, setRoomStageById] = useState({ 1: 2, 2: 1, 3: 0 });

  const latestUsGeneral = studies.find((s) => s.modality === 'ultrasound' && !/doppler/i.test(`${s.title} ${s.metadata?.submodality || ''}`));
  const latestDoppler = studies.find((s) => s.modality === 'ultrasound' && /doppler/i.test(`${s.title} ${s.metadata?.submodality || ''}`));
  const latestXray = studies.find((s) => s.modality === 'xray');

  const rooms = [
    {
      id: 1,
      unit: 'Sala 01 · Ultrasonido General',
      patient: latestUsGeneral?.patient?.user?.full_name || patients[1]?.user?.full_name || patients[0]?.user?.full_name || 'Sala disponible',
      proc: latestUsGeneral?.title || 'Ultrasonido abdominal superior (hígado y vesícula)',
      stateIdx: roomStageById[1] ?? 2,
    },
    {
      id: 2,
      unit: 'Sala 02 · Doppler Vascular',
      patient: latestDoppler?.patient?.user?.full_name || patients[0]?.user?.full_name || 'Sala disponible',
      proc: latestDoppler?.title || 'Estudio Doppler vascular espectral y color',
      stateIdx: roomStageById[2] ?? 1,
    },
    {
      id: 3,
      unit: 'Sala 03 · Rayos X Digital',
      patient: latestXray?.patient?.user?.full_name || patients[1]?.user?.full_name || patients[0]?.user?.full_name || 'Sala disponible',
      proc: latestXray?.title || 'Radiografía digital en espera de adquisición',
      stateIdx: roomStageById[3] ?? 0,
    },
  ];

  const ultrasoundCount = studies.filter((s) => s.modality === 'ultrasound').length;
  const xrayCount = studies.filter((s) => s.modality === 'xray').length;
  const pendingReports = reports.filter((r) => r.status === 'pending_validation').length;
  const activeAppointmentsList = appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed');

  const animUltrasound = useAnimatedNumber(ultrasoundCount);
  const animXray = useAnimatedNumber(xrayCount);
  const animPending = useAnimatedNumber(pendingReports);
  const animPatients = useAnimatedNumber(patients.length);

  const advanceRoom = (roomId) => {
    setRoomStageById((prev) => ({
      ...prev,
      [roomId]: ((prev[roomId] ?? 0) + 1) % ROOM_STATES.length,
    }));
  };

  const firstName = (user?.full_name || 'Especialista').trim();

  return (
    <div className="higea-stagger" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Hero Institucional Blanco Limpio con Emblema 3D Higea */}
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

        <div style={{ maxWidth: '620px', position: 'relative', zIndex: 1 }}>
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
            <span>HIGEA · Imágenes Médicas Básicas</span>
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
            Estación de diagnóstico por <strong style={{ color: '#0D9488' }}>Ultrasonido (General y Doppler Vascular)</strong> y{' '}
            <strong style={{ color: '#0F766E' }}>Rayos X Digitales</strong>. Tienes{' '}
            <strong style={{ color: '#0F172A' }}>{studies.length} estudio(s)</strong> registrados y{' '}
            <strong style={{ color: pendingReports > 0 ? '#D97706' : '#0D9488' }}>{pendingReports} informe(s) por firmar</strong>.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.7rem' }}>
            <button
              type="button"
              onClick={() => onNavigate('pacs')}
              className="btn-primary"
              style={{ padding: '0.74rem 1.35rem', fontSize: '0.86rem' }}
            >
              <Scan size={17} />
              Abrir Visor PACS
              <ArrowRight size={15} />
            </button>
            <button
              type="button"
              onClick={() => onNavigate('ultrasound')}
              className="btn-ghost-light"
              style={{ padding: '0.72rem 1.25rem', fontSize: '0.86rem' }}
            >
              <Waves size={16} />
              Nuevo Ultrasonido
            </button>
            <button
              type="button"
              onClick={() => onNavigate('xray')}
              className="btn-ghost-light"
              style={{ padding: '0.72rem 1.25rem', fontSize: '0.86rem' }}
            >
              <Radio size={16} />
              Rayos X Digitales
            </button>
            <button
              type="button"
              onClick={() => onNavigate('longitudinal')}
              className="btn-ghost-light"
              style={{ padding: '0.72rem 1.25rem', fontSize: '0.86rem' }}
            >
              <GitCompareArrows size={16} />
              Comparador Longitudinal 3D
            </button>
          </div>
        </div>

        <div style={{ position: 'relative', zIndex: 1 }}>
          <HigeaBrandEmblem3D size={168} theme="light" />
        </div>
      </section>

      {/* Franja KPI de Imágenes Médicas */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))', gap: '0.95rem' }}>
        {[
          {
            label: 'Ultrasonidos',
            value: animUltrasound,
            sub: 'General y Doppler Vascular',
            icon: Waves,
            accent: '#0D9488',
            tab: 'ultrasound',
          },
          {
            label: 'Rayos X Digitales',
            value: animXray,
            sub: 'Placas digitales en PACS',
            icon: Radio,
            accent: '#14B8A6',
            tab: 'xray',
          },
          {
            label: 'Informes por firmar',
            value: animPending,
            sub: pendingReports > 0 ? 'Esperando validación médica' : 'Bandeja al día',
            icon: FileCheck2,
            accent: pendingReports > 0 ? '#D97706' : '#0D9488',
            tab: 'validation',
          },
          {
            label: 'Pacientes asignados',
            value: animPatients,
            sub: 'Área de Imágenes Médicas',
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
                <div className="higea-tabular" style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '1.8rem', color: '#0F172A', marginTop: '0.18rem', lineHeight: 1.08 }}>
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

      {/* Bento Operativo: Salas en Vivo + Estudios Recientes y Citas */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        {/* Flujo de Salas de Imagenología */}
        <section className="higea-card" style={{ padding: '1.35rem 1.45rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <div style={{ width: '32px', height: '32px', borderRadius: '9px', backgroundColor: 'rgba(13, 148, 136, 0.12)', color: '#0D9488', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <Activity size={17} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.98rem', fontWeight: 600, color: '#0F172A' }}>
                  Flujo de Salas de Imagenología
                </h3>
                <p style={{ margin: '0.08rem 0 0', fontSize: '0.75rem', color: '#64748B' }}>
                  Clic en una sala para avanzar etapa del estudio
                </p>
              </div>
            </div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.71rem', fontWeight: 600, color: '#0F766E', backgroundColor: 'rgba(13, 148, 136, 0.1)', padding: '0.24rem 0.65rem', borderRadius: '999px' }}>
              <span className="higea-live-dot" /> En vivo
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.72rem' }}>
            {rooms.map((room) => {
              const stageLabel = ROOM_STATES[room.stateIdx];
              const isDone = room.stateIdx === ROOM_STATES.length - 1;
              return (
                <button
                  key={room.id}
                  type="button"
                  onClick={() => advanceRoom(room.id)}
                  className="higea-row-hover"
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '0.95rem 1.05rem',
                    borderRadius: '13px',
                    backgroundColor: '#FAFDFD',
                    border: '1px solid rgba(13, 148, 136, 0.14)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.62rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.69rem', fontWeight: 700, color: '#0D9488', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                        {room.unit}
                      </div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0F172A', marginTop: '0.12rem' }}>{room.patient}</div>
                      <div style={{ fontSize: '0.77rem', color: '#64748B', marginTop: '0.08rem' }}>{room.proc}</div>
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
                      {stageLabel}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.35rem' }}>
                    {ROOM_STATES.map((st, idx) => {
                      const active = idx <= room.stateIdx;
                      return (
                        <div key={st} style={{ display: 'flex', flexDirection: 'column', gap: '0.22rem' }}>
                          <div
                            style={{
                              height: '4.5px',
                              borderRadius: '999px',
                              background: active ? 'linear-gradient(90deg, #0D9488 0%, #14B8A6 100%)' : 'rgba(15, 23, 42, 0.09)',
                            }}
                          />
                          <span style={{ fontSize: '0.64rem', fontWeight: idx === room.stateIdx ? 600 : 400, color: idx === room.stateIdx ? '#0F766E' : '#94A3B8' }}>
                            {st}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Derecha: Estudios recientes + Próximas citas */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section className="higea-card" style={{ padding: '1.3rem 1.4rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: 'rgba(13, 148, 136, 0.12)', color: '#0D9488', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Scan size={15} />
                </div>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.96rem', fontWeight: 600, color: '#0F172A' }}>
                  Estudios Recientes en PACS
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('pacs')}
                className="btn-ghost-light"
                style={{ padding: '0.32rem 0.72rem', fontSize: '0.74rem', borderRadius: '9px' }}
              >
                Abrir PACS <ChevronRight size={14} />
              </button>
            </div>

            {studies.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748B' }}>Aún no hay estudios registrados.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {studies.slice(0, 4).map((st, idx) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      onSelectStudy?.(st);
                      onNavigate('pacs');
                    }}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      background: 'transparent',
                      border: 'none',
                      borderTop: idx === 0 ? 'none' : '1px solid rgba(15, 23, 42, 0.07)',
                      padding: '0.68rem 0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {st.title}
                      </div>
                      <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                        {st.patient?.user?.full_name || `Paciente #${st.patient_id}`}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '0.2rem 0.56rem',
                        borderRadius: '999px',
                        backgroundColor: st.modality === 'ultrasound' ? 'rgba(13, 148, 136, 0.12)' : 'rgba(20, 184, 166, 0.15)',
                        color: '#0F766E',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {st.modality === 'ultrasound' ? 'Ultrasonido' : 'Rayos X'}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="higea-card" style={{ padding: '1.3rem 1.4rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: 'rgba(13, 148, 136, 0.12)', color: '#0D9488', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Calendar size={15} />
                </div>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.96rem', fontWeight: 600, color: '#0F172A' }}>
                  Próximas Citas de Sala
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('appointments')}
                className="btn-ghost-light"
                style={{ padding: '0.32rem 0.72rem', fontSize: '0.74rem', borderRadius: '9px' }}
              >
                Ver agenda <ChevronRight size={14} />
              </button>
            </div>

            {activeAppointmentsList.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748B' }}>Sin citas activas programadas.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                {activeAppointmentsList.slice(0, 3).map((appt, idx) => (
                  <div
                    key={appt.id}
                    style={{
                      padding: '0.68rem 0',
                      borderTop: idx === 0 ? 'none' : '1px solid rgba(15, 23, 42, 0.07)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0F172A' }}>
                        {appt.patient?.user?.full_name || 'Paciente'}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{appt.reason}</div>
                    </div>
                    <span className="higea-tabular" style={{ fontSize: '0.73rem', fontWeight: 600, color: '#0F766E', backgroundColor: 'rgba(13, 148, 136, 0.09)', padding: '0.2rem 0.55rem', borderRadius: '7px', whiteSpace: 'nowrap' }}>
                      {formatApptTime(appt.scheduled_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
