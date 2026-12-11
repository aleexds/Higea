import React, { useState } from 'react';
import {
  Activity,
  Building2,
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { adminApi } from '../../services/adminApi';
import AdminAiAnalyticsSection from './AdminAiAnalyticsSection';

function toCleanPlainText(raw = '') {
  return String(raw || '')
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\s*[-*_]{3,}\s*$/gm, '')
    .replace(/^\s*\|?[\s:-]+\|[\s|:-]*$/gm, '')
    .replace(/\|/g, ' · ')
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-•*]\s+/gm, '- ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export default function AdminGovernanceAiPanel({
  tenants = [],
  apiKeys = [],
  aiRuns = [],
  aiAnalytics = null,
  onDataChanged,
  onFeedback,
}) {
  const [metricsResult, setMetricsResult] = useState(null);
  const [complianceResult, setComplianceResult] = useState(null);
  const [busyMetrics, setBusyMetrics] = useState(false);
  const [busyCompliance, setBusyCompliance] = useState(false);
  const [newKeyName, setNewKeyName] = useState('');
  const [newKeyTenant, setNewKeyTenant] = useState(tenants[0]?.id || 1);
  const [createdRawKey, setCreatedRawKey] = useState(null);
  const [busyKey, setBusyKey] = useState(false);

  const handleRunMetricsAi = async () => {
    setBusyMetrics(true);
    try {
      const res = await adminApi.runMetricsAnalyst('executive_summary');
      const env = res?.data || {};
      setMetricsResult(env?.data || env);
    } catch {
      // ignore
    } finally {
      setBusyMetrics(false);
    }
  };

  const handleRunComplianceAi = async () => {
    setBusyCompliance(true);
    try {
      const res = await adminApi.runComplianceGovernance('full_audit');
      const env = res?.data || {};
      setComplianceResult(env?.data || env);
    } catch {
      // ignore
    } finally {
      setBusyCompliance(false);
    }
  };

  const handleCreateApiKey = async (e) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setBusyKey(true);
    try {
      const res = await adminApi.createApiKey({
        tenant_id: Number(newKeyTenant) || tenants[0]?.id || 1,
        name: newKeyName.trim(),
      });
      setCreatedRawKey(res?.data?.api_key || null);
      setNewKeyName('');
      onFeedback?.('API Key creada correctamente.');
      await onDataChanged?.();
    } catch {
      // ignore
    } finally {
      setBusyKey(false);
    }
  };

  const handleRevokeKey = async (id) => {
    try {
      await adminApi.revokeApiKey(id);
      onFeedback?.('API Key revocada.');
      await onDataChanged?.();
    } catch {
      // ignore
    }
  };

  const handleToggleTenant = async (t) => {
    const nextStatus = t.status === 'active' ? 'suspended' : 'active';
    try {
      await adminApi.updateTenantStatus(t.id, nextStatus);
      onFeedback?.(`Sede "${t.name}" actualizada a ${nextStatus}.`);
      await onDataChanged?.();
    } catch {
      // ignore
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Analítica Completa de IA y Cálculo de Gasto de Tokens */}
      <AdminAiAnalyticsSection analytics={aiAnalytics} />

      {/* Copilotos Ejecutivos IA */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: '1rem' }}>
        {/* Analista de Métricas IA */}
        <section className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>Agente Ejecutivo IA</div>
              <h3 style={{ margin: '0.12rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.02rem', color: '#0F172A' }}>
                Analista de Métricas y Operación
              </h3>
            </div>
            <button type="button" disabled={busyMetrics} onClick={handleRunMetricsAi} className="btn-primary" style={{ padding: '0.48rem 0.88rem', fontSize: '0.78rem' }}>
              {busyMetrics ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
              {busyMetrics ? 'Analizando...' : 'Generar Análisis'}
            </button>
          </div>

          {metricsResult ? (
            <div style={{ backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.22)', borderRadius: '14px', padding: '0.9rem', fontSize: '0.81rem', color: '#1E293B', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              <strong style={{ color: '#0F766E' }}>{toCleanPlainText(metricsResult.headline || metricsResult.summary || 'Resumen ejecutivo generado')}</strong>
              {(metricsResult.executive_summary || metricsResult.text) && (
                <p style={{ margin: 0, lineHeight: 1.55, whiteSpace: 'pre-line' }}>
                  {toCleanPlainText(metricsResult.executive_summary || metricsResult.text)}
                </p>
              )}
              {metricsResult.kpis && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.16rem 0.52rem', borderRadius: '999px', backgroundColor: '#FFFFFF', color: '#0F766E', border: '1px solid rgba(13, 148, 136, 0.2)' }}>
                    Estudios: {metricsResult.kpis.total_studies ?? 0}
                  </span>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.16rem 0.52rem', borderRadius: '999px', backgroundColor: '#FFFFFF', color: '#0F766E', border: '1px solid rgba(13, 148, 136, 0.2)' }}>
                    Aprobados: {metricsResult.kpis.approved_reports ?? 0}
                  </span>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.16rem 0.52rem', borderRadius: '999px', backgroundColor: '#FFFFFF', color: '#0F766E', border: '1px solid rgba(13, 148, 136, 0.2)' }}>
                    Latencia IA: {metricsResult.kpis.avg_ai_latency_ms ?? 0} ms
                  </span>
                </div>
              )}
              {Array.isArray(metricsResult.recommendations) && metricsResult.recommendations.length > 0 && (
                <ul style={{ margin: '0.15rem 0 0', paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  {metricsResult.recommendations.slice(0, 5).map((rec, i) => (
                    <li key={i}>{toCleanPlainText(typeof rec === 'string' ? rec : rec.action || rec.title || JSON.stringify(rec))}</li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748B', lineHeight: 1.5 }}>
              Evalúa ocupación clínica, tiempos de respuesta IA, demanda por especialidad y recomendaciones gerenciales con un clic.
            </p>
          )}
        </section>

        {/* Auditor de Cumplimiento y Gobernanza IA */}
        <section className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <div>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0284C7', textTransform: 'uppercase' }}>Gobernanza y Privacidad</div>
              <h3 style={{ margin: '0.12rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.02rem', color: '#0F172A' }}>
                Auditor de Cumplimiento IA
              </h3>
            </div>
            <button type="button" disabled={busyCompliance} onClick={handleRunComplianceAi} className="btn-ghost-light" style={{ padding: '0.48rem 0.88rem', fontSize: '0.78rem', color: '#0369A1', borderColor: 'rgba(2, 132, 199, 0.28)' }}>
              {busyCompliance ? <Loader2 size={14} className="animate-spin" /> : <ShieldCheck size={14} />}
              {busyCompliance ? 'Auditando...' : 'Auditar Cumplimiento'}
            </button>
          </div>

          {complianceResult ? (
            <div style={{ backgroundColor: '#F8FAFC', border: '1px solid rgba(2, 132, 199, 0.22)', borderRadius: '14px', padding: '0.9rem', fontSize: '0.81rem', color: '#1E293B', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                <strong style={{ color: '#0369A1' }}>{toCleanPlainText(complianceResult.compliance_status || complianceResult.summary || 'Auditoría completada')}</strong>
                {complianceResult.ley_8968_compliance_score != null && (
                  <span className="higea-tabular" style={{ fontSize: '0.72rem', fontWeight: 800, padding: '0.18rem 0.58rem', borderRadius: '999px', backgroundColor: '#E0F2FE', color: '#0369A1' }}>
                    Ley 8968: {complianceResult.ley_8968_compliance_score}/100
                  </span>
                )}
              </div>
              {(complianceResult.executive_summary || complianceResult.text) && (
                <p style={{ margin: 0, lineHeight: 1.55, whiteSpace: 'pre-line' }}>
                  {toCleanPlainText(complianceResult.executive_summary || complianceResult.text)}
                </p>
              )}
              {Array.isArray(complianceResult.findings) && complianceResult.findings.length > 0 && (
                <ul style={{ margin: '0.15rem 0 0', paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                  {complianceResult.findings.slice(0, 5).map((f, i) => (
                    <li key={i}>{toCleanPlainText(typeof f === 'string' ? f : f.detail || f.title || JSON.stringify(f))}</li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748B', lineHeight: 1.5 }}>
              Verifica consentimientos informados, protección de datos clínicos (Ley 8968), trazabilidad de agentes IA y control de accesos.
            </p>
          )}
        </section>
      </div>

      {/* Sedes (Tenants) y API Keys */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: '1rem' }}>
        <section className="higea-card" style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Building2 size={17} color="#0D9488" />
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.98rem', color: '#0F172A' }}>
              Sedes de la Clínica ({tenants.length})
            </h3>
          </div>
          {tenants.map((t) => (
            <div key={t.id} style={{ padding: '0.75rem 0.9rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.07)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
              <div>
                <strong style={{ fontSize: '0.86rem', color: '#0F172A' }}>{t.name}</strong>
                <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Plan: {t.plan || 'clinical'} · {t.slug}</div>
              </div>
              <button
                type="button"
                onClick={() => handleToggleTenant(t)}
                className="btn-ghost-light"
                style={{ padding: '0.35rem 0.68rem', fontSize: '0.72rem', color: t.status === 'active' ? '#0F766E' : '#B91C1C' }}
              >
                {t.status === 'active' ? 'Activa' : t.status}
              </button>
            </div>
          ))}
        </section>

        <section className="higea-card" style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <KeyRound size={17} color="#0D9488" />
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.98rem', color: '#0F172A' }}>
              Integraciones y API Keys ({apiKeys.length})
            </h3>
          </div>

          <form onSubmit={handleCreateApiKey} style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <input
              className="higea-input"
              style={{ flex: '1 1 180px', padding: '0.48rem 0.72rem', fontSize: '0.8rem' }}
              placeholder="Nombre de integración (ej: Laboratorio externo)"
              value={newKeyName}
              onChange={(e) => setNewKeyName(e.target.value)}
            />
            {tenants.length > 1 && (
              <select className="higea-input" style={{ width: 'auto', fontSize: '0.78rem' }} value={newKeyTenant} onChange={(e) => setNewKeyTenant(e.target.value)}>
                {tenants.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            )}
            <button type="submit" disabled={busyKey} className="btn-primary" style={{ padding: '0.48rem 0.85rem', fontSize: '0.78rem' }}>
              <Plus size={14} /> Crear Key
            </button>
          </form>

          {createdRawKey && (
            <div style={{ padding: '0.65rem 0.8rem', borderRadius: '12px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.3)', fontSize: '0.74rem', color: '#0F766E', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
              <span style={{ wordBreak: 'break-all', fontFamily: 'monospace' }}>{createdRawKey}</span>
              <button
                type="button"
                onClick={() => navigator.clipboard?.writeText(createdRawKey)}
                style={{ border: 'none', background: 'none', color: '#0F766E', cursor: 'pointer', flexShrink: 0 }}
                aria-label="Copiar API Key"
              >
                <Copy size={14} />
              </button>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '210px', overflowY: 'auto' }}>
            {apiKeys.map((k) => (
              <div key={k.id} style={{ padding: '0.6rem 0.78rem', borderRadius: '12px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.06)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <div>
                  <strong style={{ fontSize: '0.8rem', color: '#0F172A' }}>{k.name}</strong>
                  <div style={{ fontSize: '0.7rem', color: '#64748B', fontFamily: 'monospace' }}>{k.key_prefix}… · {k.status}</div>
                </div>
                {k.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => handleRevokeKey(k.id)}
                    style={{ border: 'none', background: 'none', color: '#B91C1C', cursor: 'pointer', fontSize: '0.74rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                  >
                    <Trash2 size={13} /> Revocar
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Auditoría de Ejecuciones IA */}
      <section className="higea-card" style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Activity size={17} color="#0D9488" />
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.98rem', color: '#0F172A' }}>
              Bitácora de Auditoría de Agentes IA ({aiRuns.length})
            </h3>
          </div>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
            <thead>
              <tr style={{ textAlign: 'left', color: '#64748B', borderBottom: '1px solid rgba(15, 23, 42, 0.08)' }}>
                <th style={{ padding: '0.5rem' }}>Agente</th>
                <th style={{ padding: '0.5rem' }}>Rol</th>
                <th style={{ padding: '0.5rem' }}>Proveedor / Modelo</th>
                <th style={{ padding: '0.5rem' }}>Latencia</th>
                <th style={{ padding: '0.5rem' }}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {aiRuns.slice(0, 20).map((run) => (
                <tr key={run.id} style={{ borderBottom: '1px solid rgba(15, 23, 42, 0.05)' }}>
                  <td style={{ padding: '0.55rem 0.5rem', fontWeight: 700, color: '#0F172A' }}>{run.agent_name}</td>
                  <td style={{ padding: '0.55rem 0.5rem', color: '#475569' }}>{run.role_used}</td>
                  <td style={{ padding: '0.55rem 0.5rem', color: '#64748B' }}>{run.model_provider} · {run.model_name}</td>
                  <td className="higea-tabular" style={{ padding: '0.55rem 0.5rem', color: '#334155' }}>{run.latency_ms} ms</td>
                  <td style={{ padding: '0.55rem 0.5rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.24rem', fontSize: '0.68rem', fontWeight: 700, padding: '0.12rem 0.5rem', borderRadius: '999px', backgroundColor: run.status === 'success' ? 'rgba(13, 148, 136, 0.12)' : 'rgba(239, 68, 68, 0.12)', color: run.status === 'success' ? '#0F766E' : '#B91C1C' }}>
                      {run.status === 'success' && <CheckCircle2 size={11} />}
                      {run.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
