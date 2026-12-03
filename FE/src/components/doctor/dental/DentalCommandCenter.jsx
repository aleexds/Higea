import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  ScanSearch,
  Smile,
  ClipboardList,
  Calculator,
  FileCheck2,
  Stethoscope,
  Calendar,
  FlaskConical,
  ChevronRight,
  Users,
  Activity,
} from 'lucide-react';
import HigeaBrandEmblem3D from './HigeaBrandEmblem3D';
import { useAuth } from '../../../context/AuthContext';

const CHAIR_STATES = ['Espera', 'En sillón', 'Escaneo 3D', 'Finalizado'];

const INITIAL_LAB_CASES = [
  { id: 'LAB-204', patient: 'Jorge Luis Rojas Mena', work: 'Corona Zirconio Pieza #21', lab: 'Lab Dental Escazú CAD-CAM', status: 'Listo para cementar', ready: true },
  { id: 'LAB-209', patient: 'Sofía Vargas Brenes', work: 'Férula oclusal de descarga', lab: 'Lab Dental Escazú CAD-CAM', status: 'En fresado · Entrega mañana', ready: false },
  { id: 'LAB-212', patient: 'Carlos Morales Vega', work: 'Incrustación cerámica Onlay #16', lab: 'ProDental San José', status: 'Impresión digital enviada', ready: false },
];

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

export default function DentalCommandCenter({
  patients = [],
  reports = [],
  appointments = [],
  oralScore = 100,
  onNavigate,
}) {
  const { user } = useAuth();
  const [ringAnimated, setRingAnimated] = useState(false);

  const [chairs, setChairs] = useState(() => [
    { id: 1, unit: 'Unidad 01 · Operatoria', patient: patients[0]?.user?.full_name || 'Carlos Morales Vega', proc: 'Escaneo intraoral 3D + valoración oclusal', stateIdx: 1 },
    { id: 2, unit: 'Unidad 02 · Rehabilitación', patient: patients[2]?.user?.full_name || 'Jorge Luis Rojas Mena', proc: 'Prueba y cementación corona zirconio #21', stateIdx: 0 },
    { id: 3, unit: 'Unidad 03 · Higiene', patient: patients[1]?.user?.full_name || 'Sofía Vargas Brenes', proc: 'Profilaxis ultrasónica + control periodontal', stateIdx: 0 },
  ]);

  useEffect(() => {
    const id = requestAnimationFrame(() => setRingAnimated(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const pendingReports = reports.filter((r) => r.status === 'pending_validation').length;
  const activeAppointmentsList = appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed');
  const activeAppointments = activeAppointmentsList.length;
  const readyLabCount = INITIAL_LAB_CASES.filter((c) => c.ready).length;

  const animPatients = useAnimatedNumber(patients.length);
  const animAppts = useAnimatedNumber(activeAppointments);
  const animPending = useAnimatedNumber(pendingReports);
  const animScore = useAnimatedNumber(oralScore);

  const ringRadius = 36;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringAnimated
    ? ringCircumference * (1 - Math.max(0, Math.min(100, oralScore)) / 100)
    : ringCircumference;

  const advanceChair = (chairId) => {
    setChairs((prev) =>
      prev.map((c) => (c.id === chairId ? { ...c, stateIdx: (c.stateIdx + 1) % CHAIR_STATES.length } : c))
    );
  };

  const firstName = (user?.full_name || 'Especialista').trim();

  return (
    <div className="higea-stagger" style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Hero Institucional Blanco Limpio con Emblema 3D Interactivo + Acentos Teal Higea */}
      <section
        className="higea-card"
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '22px',
          padding: 'clamp(1.5rem, 3vw, 2.2rem)',
          backgroundColor: 'rgba(255, 255, 255, 0.92)',
          border: '1px solid rgba(13, 148, 136, 0.18)',
          boxShadow: '0 20px 44px -26px rgba(13, 148, 136, 0.28), 0 4px 12px -4px rgba(15, 23, 42, 0.05)',
          color: '#0F172A',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1.5rem',
        }}
      >
        {/* Franja superior de color de marca Higea */}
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
        {/* Halo menta ultra-limpio detrás del Emblema 3D */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: '-80px',
            right: '-40px',
            width: '360px',
            height: '360px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(20, 184, 166, 0.14) 0%, rgba(255, 255, 255, 0) 68%)',
            pointerEvents: 'none',
          }}
        />

        {/* Contenido editorial izquierdo */}
        <div style={{ maxWidth: '610px', position: 'relative', zIndex: 1 }}>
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
            <span>HIGEA · {user?.specialty || 'Odontología y Ortodoncia'}</span>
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
            Buen día, <strong style={{ fontWeight: 600, color: '#0F172A' }}>{firstName}</strong>
          </h2>

          <p style={{ margin: '0 0 1.35rem', fontSize: '0.9rem', color: '#475569', lineHeight: 1.62 }}>
            Tienes <strong style={{ color: '#0D9488' }}>{activeAppointments} cita(s)</strong> en agenda,{' '}
            <strong style={{ color: pendingReports > 0 ? '#D97706' : '#0D9488' }}>
              {pendingReports} reporte(s) por firmar
            </strong>{' '}
            y <strong style={{ color: '#0F172A' }}>{readyLabCount} trabajo(s)</strong> CAD-CAM listos para entrega hoy.
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.7rem' }}>
            <button
              type="button"
              onClick={() => onNavigate('scanner3d')}
              className="btn-primary"
              style={{ padding: '0.74rem 1.35rem', fontSize: '0.86rem' }}
            >
              <ScanSearch size={17} />
              Abrir Escáner Dental 3D
              <ArrowRight size={15} />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('smile_sim')}
              className="btn-ghost-light"
              style={{ padding: '0.72rem 1.25rem', fontSize: '0.86rem' }}
            >
              <Smile size={16} />
              Simular Sonrisa Final
            </button>
          </div>
        </div>

        {/* Derecha: Emblema 3D interactivo de Higea sobre blanco + Anillo Salud Bucal */}
        <div
          style={{
            position: 'relative',
            zIndex: 1,
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <HigeaBrandEmblem3D size={168} theme="light" />

          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              padding: '0.95rem 1.15rem',
              borderRadius: '16px',
              backgroundColor: '#F5FBFA',
              border: '1px solid rgba(13, 148, 136, 0.18)',
              minWidth: '132px',
            }}
          >
            <div style={{ position: 'relative', width: '82px', height: '82px' }}>
              <svg width="82" height="82" viewBox="0 0 88 88" style={{ transform: 'rotate(-90deg)' }}>
                <circle
                  cx="44"
                  cy="44"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(13, 148, 136, 0.14)"
                  strokeWidth="5.5"
                />
                <circle
                  cx="44"
                  cy="44"
                  r={ringRadius}
                  fill="none"
                  stroke="#0D9488"
                  strokeWidth="5.5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  style={{ transition: 'stroke-dashoffset 950ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
              </svg>
              <div
                className="higea-tabular"
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '1.28rem', color: '#0F172A', lineHeight: 1 }}>
                  {animScore}
                </span>
                <span style={{ fontSize: '0.62rem', color: '#0D9488', marginTop: '0.08rem' }}>/ 100</span>
              </div>
            </div>
            <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#0F766E', marginTop: '0.45rem', letterSpacing: '0.03em' }}>
              Salud Bucal 3D
            </div>
          </div>
        </div>
      </section>

      {/* Franja KPI con Acentos de Color de Marca Higea */}
      <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(215px, 1fr))', gap: '0.95rem' }} aria-label="Indicadores del consultorio">
        {[
          {
            label: 'Pacientes activos',
            value: animPatients,
            sub: 'Expedientes en MySQL',
            icon: Users,
            accent: '#0D9488',
            iconBg: 'linear-gradient(135deg, rgba(13, 148, 136, 0.16) 0%, rgba(20, 184, 166, 0.08) 100%)',
            tab: 'patients',
          },
          {
            label: 'Citas en agenda',
            value: animAppts,
            sub: 'Sillón y teleconsulta',
            icon: Calendar,
            accent: '#14B8A6',
            iconBg: 'linear-gradient(135deg, rgba(20, 184, 166, 0.18) 0%, rgba(94, 234, 212, 0.12) 100%)',
            tab: 'appointments',
          },
          {
            label: 'Reportes por firmar',
            value: animPending,
            sub: pendingReports > 0 ? 'Esperando validación médica' : 'Bandeja al día',
            icon: FileCheck2,
            accent: pendingReports > 0 ? '#D97706' : '#0D9488',
            iconBg: pendingReports > 0
              ? 'linear-gradient(135deg, rgba(245, 158, 11, 0.2) 0%, rgba(217, 119, 6, 0.08) 100%)'
              : 'linear-gradient(135deg, rgba(13, 148, 136, 0.16) 0%, rgba(20, 184, 166, 0.08) 100%)',
            tab: 'validation',
          },
          {
            label: 'Laboratorio CAD-CAM',
            value: INITIAL_LAB_CASES.length,
            sub: `${readyLabCount} listo(s) para cementar`,
            icon: FlaskConical,
            accent: '#0F172A',
            iconBg: 'linear-gradient(135deg, rgba(15, 23, 42, 0.12) 0%, rgba(13, 148, 136, 0.08) 100%)',
            tab: 'odontogram',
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
              <div
                aria-hidden="true"
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  height: '3px',
                  backgroundColor: kpi.accent,
                }}
              />
              <div>
                <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#64748B', letterSpacing: '0.015em' }}>
                  {kpi.label}
                </div>
                <div
                  className="higea-tabular"
                  style={{
                    fontFamily: 'var(--font-display)',
                    fontWeight: 600,
                    fontSize: '1.8rem',
                    color: '#0F172A',
                    letterSpacing: '-0.03em',
                    marginTop: '0.18rem',
                    lineHeight: 1.08,
                  }}
                >
                  {kpi.value}
                </div>
                <div style={{ fontSize: '0.73rem', color: kpi.accent, fontWeight: 500, marginTop: '0.26rem' }}>
                  {kpi.sub}
                </div>
              </div>
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '13px',
                  background: kpi.iconBg,
                  color: kpi.accent,
                  border: '1px solid rgba(13, 148, 136, 0.14)',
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

      {/* Bento Operativo Asimétrico: Sillones en vivo + Citas y Laboratorio */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        {/* Columna izquierda: Flujo de sillones */}
        <section className="higea-card" style={{ padding: '1.35rem 1.45rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <div style={{ width: '32px', height: '32px', borderRadius: '9px', backgroundColor: 'rgba(13, 148, 136, 0.12)', color: '#0D9488', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                <Activity size={17} />
              </div>
              <div>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.98rem', fontWeight: 600, color: '#0F172A' }}>
                  Flujo de Unidades en Consulta
                </h3>
                <p style={{ margin: '0.08rem 0 0', fontSize: '0.75rem', color: '#64748B' }}>
                  Clic en una unidad para avanzar etapa clínica
                </p>
              </div>
            </div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.71rem', fontWeight: 600, color: '#0F766E', backgroundColor: 'rgba(13, 148, 136, 0.1)', padding: '0.24rem 0.65rem', borderRadius: '999px' }}>
              <span className="higea-live-dot" /> En vivo
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.72rem' }}>
            {chairs.map((chair) => {
              const stageLabel = CHAIR_STATES[chair.stateIdx];
              const isDone = chair.stateIdx === CHAIR_STATES.length - 1;
              return (
                <button
                  key={chair.id}
                  type="button"
                  onClick={() => advanceChair(chair.id)}
                  className="higea-row-hover"
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '0.95rem 1.05rem',
                    borderRadius: '13px',
                    backgroundColor: 'rgba(248, 250, 252, 0.85)',
                    border: '1px solid rgba(13, 148, 136, 0.12)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.62rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.69rem', fontWeight: 700, color: '#0D9488', letterSpacing: '0.05em', textTransform: 'uppercase' }}>
                        {chair.unit}
                      </div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0F172A', marginTop: '0.12rem' }}>
                        {chair.patient}
                      </div>
                      <div style={{ fontSize: '0.77rem', color: '#64748B', marginTop: '0.08rem' }}>
                        {chair.proc}
                      </div>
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

                  {/* Barra de 4 etapas en colores Higea */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.35rem' }}>
                    {CHAIR_STATES.map((st, idx) => {
                      const active = idx <= chair.stateIdx;
                      return (
                        <div key={st} style={{ display: 'flex', flexDirection: 'column', gap: '0.22rem' }}>
                          <div
                            style={{
                              height: '4.5px',
                              borderRadius: '999px',
                              background: active
                                ? 'linear-gradient(90deg, #0D9488 0%, #14B8A6 100%)'
                                : 'rgba(15, 23, 42, 0.09)',
                              transition: 'background 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                            }}
                          />
                          <span
                            style={{
                              fontSize: '0.64rem',
                              fontWeight: idx === chair.stateIdx ? 600 : 400,
                              color: idx === chair.stateIdx ? '#0F766E' : '#94A3B8',
                            }}
                          >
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

        {/* Columna derecha: Próximas citas + Laboratorio */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <section className="higea-card" style={{ padding: '1.3rem 1.4rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.8rem' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: 'rgba(13, 148, 136, 0.12)', color: '#0D9488', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Calendar size={15} />
                </div>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.96rem', fontWeight: 600, color: '#0F172A' }}>
                  Próximas Citas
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
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: '#64748B' }}>
                No hay citas pendientes registradas en este momento.
              </p>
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
                      <div style={{ fontSize: '0.85rem', fontWeight: 600, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {appt.patient?.user?.full_name || 'Paciente'}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {appt.reason}
                      </div>
                    </div>
                    <span className="higea-tabular" style={{ fontSize: '0.73rem', fontWeight: 600, color: '#0F766E', backgroundColor: 'rgba(13, 148, 136, 0.09)', padding: '0.2rem 0.55rem', borderRadius: '7px', whiteSpace: 'nowrap' }}>
                      {formatApptTime(appt.scheduled_at)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="higea-card" style={{ padding: '1.3rem 1.4rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: 'rgba(15, 23, 42, 0.08)', color: '#0F172A', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                  <FlaskConical size={15} />
                </div>
                <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.96rem', fontWeight: 600, color: '#0F172A' }}>
                  Laboratorio Protésico CAD-CAM
                </h3>
              </div>
              <span className="higea-tabular" style={{ fontSize: '0.72rem', color: '#0D9488', fontWeight: 600 }}>
                {INITIAL_LAB_CASES.length} activos
              </span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {INITIAL_LAB_CASES.map((item, idx) => (
                <div
                  key={item.id}
                  style={{
                    padding: '0.72rem 0',
                    borderTop: idx === 0 ? 'none' : '1px solid rgba(15, 23, 42, 0.07)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#0F172A' }}>{item.work}</div>
                    <div style={{ fontSize: '0.74rem', color: '#64748B', marginTop: '0.08rem' }}>
                      <span className="higea-tabular" style={{ fontWeight: 600, color: '#0D9488' }}>{item.id}</span> · {item.patient}
                    </div>
                  </div>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.38rem',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      padding: '0.22rem 0.6rem',
                      borderRadius: '999px',
                      backgroundColor: item.ready ? 'rgba(13, 148, 136, 0.12)' : 'rgba(245, 158, 11, 0.14)',
                      color: item.ready ? '#0F766E' : '#B45309',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span
                      style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '999px',
                        backgroundColor: item.ready ? '#0D9488' : '#D97706',
                      }}
                    />
                    {item.status}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

      {/* Accesos Rápidos con Acento de Identidad Higea */}
      <section aria-label="Módulos clínicos rápidos">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(225px, 1fr))', gap: '0.95rem' }}>
          {[
            { tab: 'odontogram', icon: ClipboardList, title: 'Odontograma FDI', desc: 'Edición directa de 32 piezas, sondaje en mm y sangrado.', accent: '#0D9488' },
            { tab: 'treatment', icon: Calculator, title: 'Planes y Costos', desc: 'Presupuesto en colones (₡) y criterios clínicos personalizados.', accent: '#14B8A6' },
            { tab: 'patients', icon: Stethoscope, title: 'Expedientes Clínicos', desc: 'Ficha odontológica, alergias, medicamentos y resumen IA.', accent: '#0F766E' },
            { tab: 'validation', icon: FileCheck2, title: 'Firma Médica', desc: `${pendingReports} reporte(s) esperando autorización profesional.`, accent: '#0F172A' },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.tab}
                type="button"
                onClick={() => onNavigate(card.tab)}
                className="higea-interactive-card"
                style={{
                  textAlign: 'left',
                  padding: '1.15rem 1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.6rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
                      borderRadius: '11px',
                      background: `linear-gradient(135deg, ${card.accent} 0%, #14B8A6 100%)`,
                      color: '#FFFFFF',
                      boxShadow: '0 6px 14px -6px rgba(13, 148, 136, 0.5)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={18} strokeWidth={1.9} />
                  </div>
                  <ArrowRight size={16} color="#0D9488" className="higea-arrow-shift" />
                </div>
                <div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0F172A' }}>{card.title}</div>
                  <div style={{ fontSize: '0.76rem', color: '#64748B', lineHeight: 1.48, marginTop: '0.18rem' }}>
                    {card.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
