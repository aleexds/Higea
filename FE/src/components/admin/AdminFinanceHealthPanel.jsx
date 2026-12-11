import React, { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  DollarSign,
  Download,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  Server,
  ShieldCheck,
  Sliders,
  TrendingUp,
} from 'lucide-react';
import {
  exportAiRunsCsv,
  exportAppointmentsCsv,
  exportPatientsCsv,
  openExecutivePdfReport,
} from '../../utils/adminExport';

const SPECIALTY_TARIFFS_USD = [
  { id: 'general', name: 'Medicina General', regex: /medicina\s+general|atenci[oó]n\s+primaria/i, avgUsd: 65, color: '#0D9488' },
  { id: 'dental', name: 'Odontología 3D', regex: /odontolog|ortodon|dent/i, avgUsd: 115, color: '#0891B2' },
  { id: 'imaging', name: 'Imágenes Médicas', regex: /im[aá]genes|radiolog|ultrasonid|rayos/i, avgUsd: 140, color: '#2563EB' },
  { id: 'physio', name: 'Fisioterapia 3D', regex: /fisioterap|rehabilitaci[oó]n|kinesiol/i, avgUsd: 75, color: '#7C3AED' },
  { id: 'nutrition', name: 'Nutrición Clínica', regex: /nutrici[oó]n|diet[eé]t|metabolis/i, avgUsd: 70, color: '#059669' },
];

export default function AdminFinanceHealthPanel({
  user,
  dashboard,
  patients = [],
  appointments = [],
  aiRuns = [],
  systemHealth = null,
  onRefreshHealth,
  refreshingHealth = false,
}) {
  const [currency, setCurrency] = useState('CRC'); // 'CRC' | 'USD'
  const [occupancyBoostPct, setOccupancyBoostPct] = useState(20);
  const [extraTelehealthPerMonth, setExtraTelehealthPerMonth] = useState(25);
  const [extraSpecialists, setExtraSpecialists] = useState(1);

  const sellRate = Number(dashboard?.exchange_rate?.sell_rate) || 445.43;
  const buyRate = Number(dashboard?.exchange_rate?.buy_rate) || 440.29;
  const rateSource = dashboard?.exchange_rate?.source || 'Hacienda CR';

  const formatMoney = (usdAmount) => {
    if (currency === 'USD') {
      return `$${Math.round(usdAmount).toLocaleString('en-US')}`;
    }
    return `₡${Math.round(usdAmount * sellRate).toLocaleString('es-CR')}`;
  };

  // Cálculo financiero en vivo basado en citas y pacientes reales por especialidad
  const financialBreakdown = useMemo(() => {
    const validAppts = appointments.filter((a) => a.status !== 'cancelled');
    return SPECIALTY_TARIFFS_USD.map((spec) => {
      const specAppts = validAppts.filter((a) =>
        spec.regex.test(a.medical_area || a.doctor?.specialty || '')
      ).length;
      const specPatients = patients.filter((p) =>
        (Array.isArray(p.assigned_areas) ? p.assigned_areas : []).some((a) => spec.regex.test(a))
      ).length;

      // Base mensual estimada: citas activas * 4 semanas + seguimiento base de pacientes
      const monthlyVisits = Math.max(specAppts * 3, specPatients * 2);
      const monthlyUsd = monthlyVisits * spec.avgUsd;
      return {
        ...spec,
        visits: monthlyVisits,
        monthlyUsd,
      };
    });
  }, [appointments, patients]);

  const currentMonthlyUsd = useMemo(
    () => financialBreakdown.reduce((acc, item) => acc + item.monthlyUsd, 0),
    [financialBreakdown]
  );

  const projectedMonthlyUsd = useMemo(() => {
    const withOccupancy = currentMonthlyUsd * (1 + occupancyBoostPct / 100);
    const telehealthAdded = extraTelehealthPerMonth * 55;
    const specialistsAdded = extraSpecialists * 3800;
    return withOccupancy + telehealthAdded + specialistsAdded;
  }, [currentMonthlyUsd, occupancyBoostPct, extraTelehealthPerMonth, extraSpecialists]);

  const deltaMonthlyUsd = Math.max(0, projectedMonthlyUsd - currentMonthlyUsd);
  const maxBarUsd = Math.max(1, ...financialBreakdown.map((f) => f.monthlyUsd));

  const services = Array.isArray(systemHealth?.services) ? systemHealth.services : [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      {/* 1. CENTRO DE EXPORTACIÓN EJECUTIVA (PDF + CSV) */}
      <section className="higea-card" style={{ padding: '1.25rem 1.35rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem', fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
            <Download size={13} /> Reportería Corporativa
          </div>
          <h3 style={{ margin: '0.15rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.08rem', color: '#0F172A' }}>
            Informes de Junta Directiva y Exportación de Datos
          </h3>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: '#64748B' }}>
            Descarga reportes ejecutivos listos para imprimir en PDF o tablas CSV compatibles con Excel.
          </p>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
          <button
            type="button"
            onClick={() => openExecutivePdfReport({ user, dashboard, patients, appointments, systemHealth })}
            className="btn-primary"
            style={{ padding: '0.58rem 0.98rem', fontSize: '0.8rem' }}
          >
            <FileText size={15} /> Informe Ejecutivo PDF
          </button>
          <button
            type="button"
            onClick={() => exportPatientsCsv(patients)}
            className="btn-ghost-light"
            style={{ padding: '0.58rem 0.86rem', fontSize: '0.78rem' }}
          >
            <FileSpreadsheet size={14} /> Pacientes CSV
          </button>
          <button
            type="button"
            onClick={() => exportAppointmentsCsv(appointments)}
            className="btn-ghost-light"
            style={{ padding: '0.58rem 0.86rem', fontSize: '0.78rem' }}
          >
            <FileSpreadsheet size={14} /> Citas CSV
          </button>
          <button
            type="button"
            onClick={() => exportAiRunsCsv(aiRuns)}
            className="btn-ghost-light"
            style={{ padding: '0.58rem 0.86rem', fontSize: '0.78rem' }}
          >
            <FileSpreadsheet size={14} /> Auditoría IA CSV
          </button>
        </div>
      </section>

      {/* 2. SIMULADOR FINANCIERO USD <-> CRC CON HACIENDA CR */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.1rem' }}>
        <section className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.6rem', flexWrap: 'wrap' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>
                <DollarSign size={13} /> Finanzas en Vivo · {rateSource}
              </div>
              <h3 style={{ margin: '0.12rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.06rem', color: '#0F172A' }}>
                Ingresos Estimados por Especialidad
              </h3>
              <div style={{ fontSize: '0.73rem', color: '#64748B', marginTop: '0.14rem' }}>
                Venta: <strong>₡{sellRate.toFixed(2)}</strong> · Compra: <strong>₡{buyRate.toFixed(2)}</strong>
              </div>
            </div>

            <div style={{ display: 'inline-flex', padding: '0.2rem', borderRadius: '11px', backgroundColor: '#F1F5F9' }}>
              {['CRC', 'USD'].map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setCurrency(cur)}
                  style={{
                    border: 'none',
                    borderRadius: '9px',
                    padding: '0.3rem 0.68rem',
                    fontSize: '0.74rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    backgroundColor: currency === cur ? '#0D9488' : 'transparent',
                    color: currency === cur ? '#FFFFFF' : '#475569',
                  }}
                >
                  {cur === 'CRC' ? '₡ CRC' : '$ USD'}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            {financialBreakdown.map((item) => {
              const pct = Math.max(8, Math.round((item.monthlyUsd / maxBarUsd) * 100));
              return (
                <div key={item.id} style={{ display: 'flex', flexDirection: 'column', gap: '0.24rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                    <span style={{ fontWeight: 600, color: '#0F172A' }}>
                      {item.name} <span style={{ color: '#64748B', fontWeight: 500 }}>({item.visits} cons/mes)</span>
                    </span>
                    <strong className="higea-tabular" style={{ color: '#0F766E' }}>{formatMoney(item.monthlyUsd)}</strong>
                  </div>
                  <div style={{ height: '8px', borderRadius: '999px', backgroundColor: '#F1F5F9', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', borderRadius: '999px', backgroundColor: item.color, transition: 'width 0.35s ease' }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem', paddingTop: '0.4rem', borderTop: '1px solid rgba(15, 23, 42, 0.07)' }}>
            <div style={{ padding: '0.75rem', borderRadius: '13px', backgroundColor: '#F8FAFC' }}>
              <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Base Mensual Actual</div>
              <div className="higea-tabular" style={{ fontSize: '1.22rem', fontWeight: 800, color: '#0F172A', marginTop: '0.12rem' }}>
                {formatMoney(currentMonthlyUsd)}
              </div>
              <div style={{ fontSize: '0.69rem', color: '#64748B' }}>
                {currency === 'CRC' ? `≈ $${Math.round(currentMonthlyUsd).toLocaleString('en-US')} USD` : `≈ ₡${Math.round(currentMonthlyUsd * sellRate).toLocaleString('es-CR')} CRC`}
              </div>
            </div>
            <div style={{ padding: '0.75rem', borderRadius: '13px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.2)' }}>
              <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#0F766E', textTransform: 'uppercase' }}>Proyección Anual Actual</div>
              <div className="higea-tabular" style={{ fontSize: '1.22rem', fontWeight: 800, color: '#0F766E', marginTop: '0.12rem' }}>
                {formatMoney(currentMonthlyUsd * 12)}
              </div>
              <div style={{ fontSize: '0.69rem', color: '#0D9488' }}>12 meses operativos</div>
            </div>
          </div>
        </section>

        {/* Simulador Interactivo "¿Qué pasa si...?" */}
        <section className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', fontWeight: 700, color: '#7C3AED', textTransform: 'uppercase' }}>
                <Sliders size={13} /> Simulador de Rentabilidad
              </div>
              <h3 style={{ margin: '0.12rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.06rem', color: '#0F172A' }}>
                Escenario Gerencial Proyectado
              </h3>
            </div>
            <TrendingUp size={20} color="#0D9488" />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600 }}>
                <span>Incremento de ocupación clínica</span>
                <strong className="higea-tabular" style={{ color: '#0D9488' }}>+{occupancyBoostPct}%</strong>
              </div>
              <input type="range" min={0} max={80} step={5} value={occupancyBoostPct} onChange={(e) => setOccupancyBoostPct(Number(e.target.value))} style={{ width: '100%', accentColor: '#0D9488' }} />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600 }}>
                <span>Teleconsultas adicionales / mes</span>
                <strong className="higea-tabular" style={{ color: '#0D9488' }}>+{extraTelehealthPerMonth}</strong>
              </div>
              <input type="range" min={0} max={120} step={5} value={extraTelehealthPerMonth} onChange={(e) => setExtraTelehealthPerMonth(Number(e.target.value))} style={{ width: '100%', accentColor: '#0D9488' }} />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600 }}>
                <span>Nuevos especialistas incorporados</span>
                <strong className="higea-tabular" style={{ color: '#0D9488' }}>+{extraSpecialists}</strong>
              </div>
              <input type="range" min={0} max={6} step={1} value={extraSpecialists} onChange={(e) => setExtraSpecialists(Number(e.target.value))} style={{ width: '100%', accentColor: '#0D9488' }} />
            </div>
          </div>

          <div style={{ padding: '0.95rem 1.05rem', borderRadius: '16px', background: 'linear-gradient(135deg, #F0FDFA 0%, #EFF6FF 100%)', border: '1px solid rgba(13, 148, 136, 0.24)', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#0F766E', textTransform: 'uppercase' }}>
              Ingreso Mensual Simulado
            </div>
            <div className="higea-tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.65rem', fontWeight: 800, color: '#0F172A' }}>
              {formatMoney(projectedMonthlyUsd)}
            </div>
            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#059669' }}>
              +{formatMoney(deltaMonthlyUsd)} / mes adicional (+{formatMoney(deltaMonthlyUsd * 12)} / año)
            </div>
          </div>
        </section>
      </div>

      {/* 3. MONITOR DE SALUD DEL SISTEMA EN TIEMPO REAL (SYSTEM HEALTH & SLA) */}
      <section className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.65rem' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>
              <Server size={13} /> Infraestructura y Disponibilidad
            </div>
            <h3 style={{ margin: '0.12rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.06rem', color: '#0F172A' }}>
              Monitor de Salud del Sistema (System Health & SLA)
            </h3>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span
              className="higea-tabular"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.32rem 0.75rem',
                borderRadius: '999px',
                backgroundColor: systemHealth?.overall_status === 'degraded' ? '#FEF2F2' : '#F0FDFA',
                border: systemHealth?.overall_status === 'degraded' ? '1px solid rgba(239, 68, 68, 0.25)' : '1px solid rgba(13, 148, 136, 0.25)',
                color: systemHealth?.overall_status === 'degraded' ? '#B91C1C' : '#0F766E',
                fontSize: '0.76rem',
                fontWeight: 800,
              }}
            >
              <ShieldCheck size={14} /> SLA {systemHealth?.sla_pct ?? 100}%
            </span>
            <button
              type="button"
              disabled={refreshingHealth}
              onClick={onRefreshHealth}
              className="btn-ghost-light"
              style={{ padding: '0.42rem 0.8rem', fontSize: '0.76rem' }}
            >
              <RefreshCw size={14} className={refreshingHealth ? 'animate-spin' : ''} />
              Verificar ahora
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
          {services.map((svc) => {
            const ok = svc.status === 'operational';
            return (
              <div
                key={svc.id}
                style={{
                  padding: '0.9rem 1rem',
                  borderRadius: '15px',
                  backgroundColor: ok ? '#F8FAFC' : '#FEF2F2',
                  border: ok ? '1px solid rgba(15, 23, 42, 0.08)' : '1px solid rgba(239, 68, 68, 0.25)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.35rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.68rem', fontWeight: 800, color: ok ? '#059669' : '#B91C1C', textTransform: 'uppercase' }}>
                    {ok ? <CheckCircle2 size={13} /> : <Activity size={13} />}
                    {ok ? 'Operativo' : 'Degradado'}
                  </span>
                  <span className="higea-tabular" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569' }}>
                    {svc.latency_ms} ms
                  </span>
                </div>
                <strong style={{ fontSize: '0.86rem', color: '#0F172A' }}>{svc.name}</strong>
                <div style={{ fontSize: '0.73rem', color: '#64748B', lineHeight: 1.4 }}>{svc.detail}</div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
