import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Box,
  Building2,
  Calendar,
  Cpu,
  DollarSign,
  FileCheck2,
  FileText,
  HeartPulse,
  KeyRound,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  UserPlus,
  Users,
} from 'lucide-react';
import { openExecutivePdfReport } from '../../utils/adminExport';

export default function AdminCommandCenter({
  user,
  dashboard,
  patients = [],
  users = [],
  appointments = [],
  patientAlerts = [],
  systemHealth = null,
  onSelectTab,
  onOpenAdmitPatient,
}) {
  const firstName = String(user?.full_name || 'Dirección General').trim().split(/\s+/)[0];
  const breakdown = Array.isArray(dashboard?.specialty_breakdown) ? dashboard.specialty_breakdown : [];
  const maxAreaCount = Math.max(1, ...breakdown.map((b) => Number(b.patients) || 0));
  const telemetry = Array.isArray(dashboard?.recent_telemetry) ? dashboard.recent_telemetry : [];
  const activeAlerts = patientAlerts.filter((a) => a.alert_level && a.alert_level !== 'none');

  const kpis = [
    {
      label: 'Pacientes Totales',
      value: dashboard?.total_patients ?? patients.length,
      sub: `${dashboard?.critical_patients ?? 0} en seguimiento prioritario`,
      icon: Users,
      accent: '#0D9488',
      bg: 'rgba(13, 148, 136, 0.11)',
      tab: 'patients',
    },
    {
      label: 'Especialistas Activos',
      value: dashboard?.total_doctors ?? 0,
      sub: `${dashboard?.active_users ?? users.length} cuentas activas totales`,
      icon: Stethoscope,
      accent: '#0284C7',
      bg: 'rgba(2, 132, 199, 0.11)',
      tab: 'users',
    },
    {
      label: 'Agenda Global',
      value: dashboard?.upcoming_appointments ?? 0,
      sub: `${dashboard?.completed_appointments ?? 0} completadas · ${dashboard?.total_appointments ?? appointments.length} totales`,
      icon: Calendar,
      accent: '#7C3AED',
      bg: 'rgba(124, 58, 237, 0.11)',
      tab: 'appointments',
    },
    {
      label: 'Reportes y Estudios',
      value: dashboard?.approved_reports ?? 0,
      sub: `${dashboard?.pending_reports ?? 0} pendientes · ${dashboard?.studies_processed ?? 0} estudios`,
      icon: FileCheck2,
      accent: '#059669',
      bg: 'rgba(5, 150, 105, 0.11)',
      tab: 'patients',
    },
    {
      label: 'Ejecuciones IA',
      value: dashboard?.ai_agent_runs ?? 0,
      sub: `${dashboard?.active_api_keys ?? 0} API keys activas · ${dashboard?.active_tenants ?? 1} sede(s)`,
      icon: Cpu,
      accent: '#D97706',
      bg: 'rgba(217, 119, 6, 0.12)',
      tab: 'ai_governance',
    },
    {
      label: `Tipo de Cambio · ${dashboard?.exchange_rate?.source || 'Hacienda CR'}`,
      value: dashboard?.exchange_rate?.sell_rate
        ? `₡${Number(dashboard.exchange_rate.sell_rate).toFixed(2)}`
        : '—',
      sub: dashboard?.exchange_rate?.buy_rate
        ? `Compra ₡${Number(dashboard.exchange_rate.buy_rate).toFixed(2)} · Venta USD/CRC${dashboard?.exchange_rate?.live ? ' · En vivo' : ''}`
        : 'Indicador oficial Hacienda CR',
      icon: DollarSign,
      accent: '#0F766E',
      bg: 'rgba(15, 118, 110, 0.11)',
      tab: 'ai_governance',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      {/* Banner Ejecutivo Higea */}
      <section
        className="higea-card"
        style={{
          padding: '1.35rem 1.5rem',
          position: 'relative',
          overflow: 'hidden',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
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
            background: 'linear-gradient(90deg, #0D9488 0%, #14B8A6 55%, #0284C7 100%)',
          }}
        />
        <div style={{ maxWidth: '640px' }}>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            <ShieldCheck size={14} /> Gerencia General · Administración Total
          </div>
          <h2 style={{ margin: '0.25rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.42rem', fontWeight: 700, color: '#0F172A' }}>
            Bienvenido, {firstName}. Control integral de Clínica Higea.
          </h2>
          <p style={{ margin: '0.35rem 0 0', fontSize: '0.86rem', color: '#475569', lineHeight: 1.5 }}>
            Supervisa todos los expedientes de pacientes, administra médicos, roles y permisos, monitorea citas en todas las especialidades y audita los agentes de IA en tiempo real.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
          <button
            type="button"
            onClick={onOpenAdmitPatient}
            className="btn-primary"
            style={{ padding: '0.62rem 1rem', fontSize: '0.82rem' }}
          >
            <UserPlus size={15} /> Admitir Paciente
          </button>
          <button
            type="button"
            onClick={() => onSelectTab?.('users')}
            className="btn-ghost-light"
            style={{ padding: '0.62rem 1rem', fontSize: '0.82rem' }}
          >
            <Stethoscope size={15} /> Gestionar Personal
          </button>
          <button
            type="button"
            onClick={() => onSelectTab?.('digital_twin')}
            className="btn-ghost-light"
            style={{ padding: '0.62rem 1rem', fontSize: '0.82rem', color: '#0F766E', borderColor: 'rgba(13, 148, 136, 0.28)' }}
          >
            <Box size={15} /> Gemelo Digital 3D
          </button>
          <button
            type="button"
            onClick={() => openExecutivePdfReport({ user, dashboard, patients, appointments, systemHealth })}
            className="btn-ghost-light"
            style={{ padding: '0.62rem 1rem', fontSize: '0.82rem' }}
          >
            <FileText size={15} /> Informe PDF
          </button>
          <button
            type="button"
            onClick={() => onSelectTab?.('ai_governance')}
            className="btn-ghost-light"
            style={{ padding: '0.62rem 1rem', fontSize: '0.82rem', color: '#0F766E' }}
          >
            <Sparkles size={15} /> Analista IA
          </button>
        </div>
      </section>

      {/* Grid de 6 KPIs Ejecutivos */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.95rem' }}>
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onSelectTab?.(kpi.tab)}
              className="higea-card"
              style={{
                padding: '1.15rem 1.2rem',
                textAlign: 'left',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.55rem',
                transition: 'transform 0.18s ease, box-shadow 0.2s ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '12px',
                    backgroundColor: kpi.bg,
                    color: kpi.accent,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <Icon size={18} />
                </div>
                <ArrowUpRight size={15} color="#94A3B8" />
              </div>
              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {kpi.label}
                </div>
                <div className="higea-tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.72rem', fontWeight: 700, color: '#0F172A', lineHeight: 1.15, marginTop: '0.12rem' }}>
                  {kpi.value}
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748B', marginTop: '0.2rem' }}>
                  {kpi.sub}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Panel inferior de 2 columnas: Distribución por Especialidad + Alertas y Telemetría IA */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.1rem' }}>
        {/* 1. Carga Clínica por Especialidad */}
        <section className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>
                Capacidad Clínica
              </div>
              <h3 style={{ margin: '0.12rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.02rem', color: '#0F172A' }}>
                Pacientes por Área Médica
              </h3>
            </div>
            <Building2 size={18} color="#0D9488" />
          </div>

          {breakdown.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.83rem', color: '#64748B' }}>
              Aún no hay pacientes asignados por especialidad.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.68rem' }}>
              {breakdown.map((item) => {
                const pct = Math.max(8, Math.round((item.patients / maxAreaCount) * 100));
                return (
                  <div key={item.area} style={{ display: 'flex', flexDirection: 'column', gap: '0.26rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                      <strong style={{ color: '#0F172A' }}>{item.area}</strong>
                      <span className="higea-tabular" style={{ color: '#0F766E', fontWeight: 700 }}>
                        {item.patients} paciente(s)
                      </span>
                    </div>
                    <div style={{ height: '8px', borderRadius: '999px', backgroundColor: '#F1F5F9', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${pct}%`,
                          height: '100%',
                          borderRadius: '999px',
                          background: 'linear-gradient(90deg, #0D9488 0%, #14B8A6 100%)',
                          transition: 'width 0.5s ease',
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Alertas en vivo del Portal de Paciente */}
          <div style={{ borderTop: '1px solid rgba(15, 23, 42, 0.07)', paddingTop: '0.85rem', marginTop: '0.2rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.55rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', fontWeight: 700, color: activeAlerts.length > 0 ? '#B91C1C' : '#0F766E' }}>
                {activeAlerts.length > 0 ? <AlertTriangle size={14} /> : <HeartPulse size={14} />}
                Alertas del Portal Paciente ({activeAlerts.length})
              </span>
              <button
                type="button"
                onClick={() => onSelectTab?.('patients')}
                style={{ border: 'none', background: 'none', color: '#0D9488', fontSize: '0.74rem', fontWeight: 700, cursor: 'pointer' }}
              >
                Ver expedientes →
              </button>
            </div>
            {activeAlerts.length === 0 ? (
              <div style={{ fontSize: '0.78rem', color: '#64748B', backgroundColor: '#F8FAFC', padding: '0.65rem 0.8rem', borderRadius: '12px' }}>
                Sin alertas urgentes reportadas hoy desde el portal móvil de pacientes.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {activeAlerts.slice(0, 3).map((al) => (
                  <div
                    key={al.id}
                    style={{
                      padding: '0.58rem 0.75rem',
                      borderRadius: '12px',
                      backgroundColor: al.alert_level === 'urgent' ? '#FEF2F2' : '#FFFBEB',
                      border: al.alert_level === 'urgent' ? '1px solid rgba(239, 68, 68, 0.24)' : '1px solid rgba(245, 158, 11, 0.25)',
                      fontSize: '0.76rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: '#0F172A' }}>{al.patient?.user?.full_name || 'Paciente'}</strong>
                      <span style={{ fontSize: '0.66rem', fontWeight: 800, color: al.alert_level === 'urgent' ? '#B91C1C' : '#B45309' }}>
                        {al.alert_level === 'urgent' ? 'URGENTE' : 'SEGUIMIENTO'}
                      </span>
                    </div>
                    <div style={{ color: '#475569', marginTop: '0.15rem' }}>{al.alert_summary}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 2. Telemetría en Vivo de Agentes IA */}
        <section className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>
                Observabilidad Clínica IA
              </div>
              <h3 style={{ margin: '0.12rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.02rem', color: '#0F172A' }}>
                Actividad Reciente de Agentes
              </h3>
            </div>
            <Activity size={18} color="#0D9488" />
          </div>

          {telemetry.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.83rem', color: '#64748B' }}>
              Sin ejecuciones de IA registradas aún.
            </p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '340px', overflowY: 'auto', paddingRight: '0.2rem' }}>
              {telemetry.slice(0, 10).map((run) => {
                const ok = run.status === 'success';
                return (
                  <div
                    key={run.id}
                    style={{
                      padding: '0.6rem 0.78rem',
                      borderRadius: '12px',
                      backgroundColor: '#F8FAFC',
                      border: '1px solid rgba(15, 23, 42, 0.06)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: '0.79rem', fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {run.agent_name}
                      </div>
                      <div style={{ fontSize: '0.69rem', color: '#64748B' }}>
                        Rol: <strong>{run.role_used}</strong> · {run.model_provider || 'IA'}
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <span
                        style={{
                          fontSize: '0.65rem',
                          fontWeight: 700,
                          padding: '0.14rem 0.48rem',
                          borderRadius: '999px',
                          backgroundColor: ok ? 'rgba(13, 148, 136, 0.12)' : 'rgba(239, 68, 68, 0.12)',
                          color: ok ? '#0F766E' : '#B91C1C',
                        }}
                      >
                        {ok ? 'OK' : run.status}
                      </span>
                      <div className="higea-tabular" style={{ fontSize: '0.68rem', color: '#64748B', marginTop: '0.15rem' }}>
                        {run.latency_ms} ms
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => onSelectTab?.('digital_twin')}
            className="btn-ghost-light"
            style={{ padding: '0.62rem 1rem', fontSize: '0.82rem', color: '#0F766E', borderColor: 'rgba(13, 148, 136, 0.28)' }}
          >
            <Box size={15} /> Gemelo Digital 3D
          </button>
          <button
            type="button"
            onClick={() => openExecutivePdfReport({ user, dashboard, patients, appointments, systemHealth })}
            className="btn-ghost-light"
            style={{ padding: '0.62rem 1rem', fontSize: '0.82rem' }}
          >
            <FileText size={15} /> Informe PDF
          </button>
          <button
            type="button"
            onClick={() => onSelectTab?.('ai_governance')}
            className="btn-ghost-light"
            style={{ width: '100%', justifyContent: 'center', padding: '0.58rem', fontSize: '0.8rem' }}
          >
            <KeyRound size={14} /> Abrir Auditoría IA, Sedes y API Keys
          </button>
        </section>
      </div>
    </div>
  );
}
