import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Coins,
  Cpu,
  Gauge,
  ShieldCheck,
  TrendingUp,
  Zap,
} from 'lucide-react';

const ROLE_NAMES = {
  doctor: 'Médicos Especialistas',
  patient: 'Portal de Pacientes (Teles / Escáner)',
  admin: 'Gerencia General',
  auditor: 'Auditoría',
};

function fmtTokens(n) {
  const num = Number(n) || 0;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}k`;
  return String(num);
}

export default function AdminAiAnalyticsSection({ analytics }) {
  const [currency, setCurrency] = useState('USD'); // 'USD' | 'CRC'
  const [monthlyBudgetUsd, setMonthlyBudgetUsd] = useState(25);

  if (!analytics || !analytics.summary) {
    return null;
  }

  const s = analytics.summary;
  const sellRate = Number(analytics.exchange_rate_sell) || 445.43;
  const byAgent = Array.isArray(analytics.by_agent) ? analytics.by_agent : [];
  const byRole = Array.isArray(analytics.by_role) ? analytics.by_role : [];
  const byModel = Array.isArray(analytics.by_model) ? analytics.by_model : [];
  const daily = Array.isArray(analytics.daily_series) ? analytics.daily_series : [];

  const fmtCost = (usd) => {
    const val = Number(usd) || 0;
    if (currency === 'CRC') {
      const crc = val * sellRate;
      return `₡${crc < 10 ? crc.toFixed(2) : Math.round(crc).toLocaleString('es-CR')}`;
    }
    return `$${val < 0.01 ? val.toFixed(4) : val.toFixed(3)}`;
  };

  const budgetUsedPct = Math.min(100, Math.round(((s.projected_monthly_cost_usd || 0) / Math.max(1, monthlyBudgetUsd)) * 100));
  const maxDayTokens = Math.max(1, ...daily.map((d) => Number(d.total_tokens) || 0));

  const kpis = [
    {
      label: 'Tokens Totales',
      value: fmtTokens(s.total_tokens),
      sub: `In ${fmtTokens(s.total_input_tokens)} · Out ${fmtTokens(s.total_output_tokens)}`,
      icon: Zap,
      color: '#0D9488',
      bg: 'rgba(13, 148, 136, 0.11)',
    },
    {
      label: `Gasto Acumulado (${currency})`,
      value: fmtCost(s.total_cost_usd),
      sub: `${fmtCost(s.avg_cost_per_run_usd)} prom. / consulta`,
      icon: Coins,
      color: '#059669',
      bg: 'rgba(5, 150, 105, 0.11)',
    },
    {
      label: 'Proyección Mensual (30d)',
      value: fmtCost(s.projected_monthly_cost_usd),
      sub: `~${fmtTokens(s.projected_monthly_tokens)} tokens / mes`,
      icon: TrendingUp,
      color: '#0284C7',
      bg: 'rgba(2, 132, 199, 0.11)',
    },
    {
      label: 'Latencia Media · P95',
      value: `${s.avg_latency_ms} ms`,
      sub: `P95: ${s.p95_latency_ms} ms · ${s.total_runs} ejecuciones`,
      icon: Gauge,
      color: '#7C3AED',
      bg: 'rgba(124, 58, 237, 0.11)',
    },
    {
      label: 'Éxito y Guardrails',
      value: `${s.success_rate_pct}%`,
      sub: `${s.guardrail_blocks} bloqueos seguros · ${s.error_count} error(es)`,
      icon: ShieldCheck,
      color: '#0F766E',
      bg: 'rgba(15, 118, 110, 0.11)',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* Cabecera de Analítica de Tokens y Presupuesto */}
      <section className="higea-card" style={{ padding: '1.2rem 1.3rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem', fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              <BarChart3 size={13} /> FinOps & Analítica Completa de IA
            </div>
            <h3 style={{ margin: '0.12rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.12rem', color: '#0F172A' }}>
              Consumo de Tokens, Costo Real y Rendimiento de Agentes
            </h3>
          </div>

          <div style={{ display: 'inline-flex', padding: '0.2rem', borderRadius: '11px', backgroundColor: '#F1F5F9' }}>
            {['USD', 'CRC'].map((cur) => (
              <button
                key={cur}
                type="button"
                onClick={() => setCurrency(cur)}
                style={{
                  border: 'none',
                  borderRadius: '9px',
                  padding: '0.32rem 0.72rem',
                  fontSize: '0.74rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  backgroundColor: currency === cur ? '#0D9488' : 'transparent',
                  color: currency === cur ? '#FFFFFF' : '#475569',
                }}
              >
                {cur === 'USD' ? '$ USD' : '₡ CRC'}
              </button>
            ))}
          </div>
        </div>

        {/* Grid de 5 KPIs IA */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '0.75rem' }}>
          {kpis.map((k) => {
            const Icon = k.icon;
            return (
              <div key={k.label} style={{ padding: '0.88rem 0.95rem', borderRadius: '15px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.06)', display: 'flex', flexDirection: 'column', gap: '0.38rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '0.67rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>{k.label}</span>
                  <div style={{ width: '28px', height: '28px', borderRadius: '9px', backgroundColor: k.bg, color: k.color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <Icon size={14} />
                  </div>
                </div>
                <div className="higea-tabular" style={{ fontFamily: 'var(--font-display)', fontSize: '1.36rem', fontWeight: 800, color: '#0F172A', lineHeight: 1.1 }}>
                  {k.value}
                </div>
                <div style={{ fontSize: '0.7rem', color: '#64748B' }}>{k.sub}</div>
              </div>
            );
          })}
        </div>

        {/* Control de Presupuesto Mensual IA */}
        <div style={{ padding: '0.85rem 1rem', borderRadius: '14px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.2)', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', fontSize: '0.78rem' }}>
            <span style={{ fontWeight: 700, color: '#0F766E' }}>
              Tope de Presupuesto Mensual IA: <strong className="higea-tabular">{fmtCost(monthlyBudgetUsd)}</strong>
            </span>
            <span className="higea-tabular" style={{ fontWeight: 800, color: budgetUsedPct >= 85 ? '#B91C1C' : '#0F766E' }}>
              {budgetUsedPct}% proyectado ({fmtCost(s.projected_monthly_cost_usd)} / mes)
            </span>
          </div>
          <div style={{ height: '8px', borderRadius: '999px', backgroundColor: 'rgba(13, 148, 136, 0.16)', overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.max(3, budgetUsedPct)}%`,
                height: '100%',
                borderRadius: '999px',
                backgroundColor: budgetUsedPct >= 85 ? '#EF4444' : budgetUsedPct >= 60 ? '#F59E0B' : '#0D9488',
                transition: 'width 0.35s ease',
              }}
            />
          </div>
          <input
            type="range"
            min={5}
            max={200}
            step={5}
            value={monthlyBudgetUsd}
            onChange={(e) => setMonthlyBudgetUsd(Number(e.target.value))}
            aria-label="Ajustar presupuesto mensual IA en USD"
            style={{ width: '100%', accentColor: '#0D9488' }}
          />
        </div>
      </section>

      {/* Gráficas: Consumo Diario + Distribución por Rol y Modelo */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        {/* Serie Diaria de Tokens */}
        <section className="higea-card" style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>Tendencia Histórica</div>
              <h4 style={{ margin: '0.1rem 0 0', fontSize: '0.96rem', color: '#0F172A' }}>Tokens Consumidos por Día</h4>
            </div>
            <Activity size={16} color="#0D9488" />
          </div>

          {daily.length === 0 ? (
            <div style={{ fontSize: '0.8rem', color: '#64748B' }}>Sin historial diario aún.</div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: '0.45rem', height: '148px', paddingTop: '0.5rem' }}>
              {daily.map((d) => {
                const hPct = Math.max(10, Math.round((d.total_tokens / maxDayTokens) * 100));
                return (
                  <div
                    key={d.date}
                    title={`${d.date}: ${d.total_tokens.toLocaleString()} tokens · ${d.runs} consultas · ${fmtCost(d.cost_usd)}`}
                    style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.3rem', height: '100%', justifyContent: 'flex-end' }}
                  >
                    <span className="higea-tabular" style={{ fontSize: '0.62rem', fontWeight: 700, color: '#0F766E' }}>
                      {fmtTokens(d.total_tokens)}
                    </span>
                    <div
                      style={{
                        width: '100%',
                        maxWidth: '34px',
                        height: `${hPct}%`,
                        borderRadius: '8px 8px 3px 3px',
                        background: 'linear-gradient(180deg, #14B8A6 0%, #0D9488 100%)',
                        transition: 'height 0.4s ease',
                      }}
                    />
                    <span className="higea-tabular" style={{ fontSize: '0.62rem', color: '#64748B' }}>
                      {d.date.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Distribución por Rol y Modelo */}
        <section className="higea-card" style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>Segmentación</div>
              <h4 style={{ margin: '0.1rem 0 0', fontSize: '0.96rem', color: '#0F172A' }}>Consumo por Rol y Modelo IA</h4>
            </div>
            <Cpu size={16} color="#0D9488" />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {byRole.map((r) => (
              <div key={r.role} style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem' }}>
                  <strong style={{ color: '#0F172A' }}>{ROLE_NAMES[r.role] || r.role}</strong>
                  <span className="higea-tabular" style={{ color: '#0F766E', fontWeight: 700 }}>
                    {fmtTokens(r.total_tokens)} ({r.share_pct}%) · {fmtCost(r.cost_usd)}
                  </span>
                </div>
                <div style={{ height: '7px', borderRadius: '999px', backgroundColor: '#F1F5F9', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.max(5, r.share_pct)}%`, height: '100%', borderRadius: '999px', backgroundColor: '#0D9488' }} />
                </div>
              </div>
            ))}
          </div>

          {byModel.length > 0 && (
            <div style={{ borderTop: '1px solid rgba(15, 23, 42, 0.07)', paddingTop: '0.65rem', display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {byModel.map((m) => (
                <span key={m.model_label} style={{ fontSize: '0.7rem', fontWeight: 600, padding: '0.22rem 0.6rem', borderRadius: '999px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)', color: '#334155' }}>
                  <strong>{m.model_label}</strong>: {m.runs}x · {fmtCost(m.cost_usd)}
                </span>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Ranking Detallado de Gasto de Tokens por Agente */}
      <section className="higea-card" style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div>
          <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>Desglose por Agente</div>
          <h4 style={{ margin: '0.1rem 0 0', fontSize: '0.98rem', color: '#0F172A' }}>
            Gasto de Tokens y Costo por Herramienta IA ({byAgent.length} agentes)
          </h4>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.77rem' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: '#64748B', borderBottom: '1px solid rgba(15, 23, 42, 0.08)' }}>
                <th style={{ padding: '0.5rem' }}>Agente IA</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Ejecuciones</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Tokens In</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Tokens Out</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Total Tokens</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Latencia</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Éxito</th>
                <th style={{ padding: '0.5rem', textAlign: 'right' }}>Costo ({currency})</th>
              </tr>
            </thead>
            <tbody>
              {byAgent.map((ag) => (
                <tr key={ag.agent_name} style={{ borderBottom: '1px solid rgba(15, 23, 42, 0.05)' }}>
                  <td style={{ padding: '0.52rem 0.5rem', fontWeight: 700, color: '#0F172A' }}>{ag.agent_name}</td>
                  <td className="higea-tabular" style={{ padding: '0.52rem 0.5rem', textAlign: 'right', color: '#334155' }}>{ag.runs}</td>
                  <td className="higea-tabular" style={{ padding: '0.52rem 0.5rem', textAlign: 'right', color: '#64748B' }}>{fmtTokens(ag.input_tokens)}</td>
                  <td className="higea-tabular" style={{ padding: '0.52rem 0.5rem', textAlign: 'right', color: '#64748B' }}>{fmtTokens(ag.output_tokens)}</td>
                  <td className="higea-tabular" style={{ padding: '0.52rem 0.5rem', textAlign: 'right', fontWeight: 700, color: '#0F766E' }}>{fmtTokens(ag.total_tokens)}</td>
                  <td className="higea-tabular" style={{ padding: '0.52rem 0.5rem', textAlign: 'right', color: '#475569' }}>{ag.avg_latency_ms} ms</td>
                  <td className="higea-tabular" style={{ padding: '0.52rem 0.5rem', textAlign: 'right', color: ag.success_rate_pct >= 90 ? '#059669' : '#D97706', fontWeight: 700 }}>{ag.success_rate_pct}%</td>
                  <td className="higea-tabular" style={{ padding: '0.52rem 0.5rem', textAlign: 'right', fontWeight: 800, color: '#0F172A' }}>{fmtCost(ag.cost_usd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
