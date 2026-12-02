import React, { useEffect, useMemo, useState } from 'react';
import {
  FileCheck2,
  Clock,
  Users,
  Calendar,
  Sparkles,
  CheckCircle2,
  XCircle,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { clinicalApi } from '../../services/clinicalApi';

const REPORT_STATUS = {
  pending_validation: { label: 'Por validar', bg: 'rgba(245, 158, 11, 0.16)', color: '#B45309' },
  approved: { label: 'Aprobado y firmado', bg: 'rgba(13, 148, 136, 0.14)', color: '#0F766E' },
  rejected: { label: 'Rechazado', bg: 'rgba(239, 68, 68, 0.14)', color: '#B91C1C' },
  draft: { label: 'Borrador', bg: 'rgba(15, 23, 42, 0.08)', color: '#475569' },
};

const PRIORITY_LABELS = {
  low: 'Baja',
  normal: 'Normal',
  high: 'Alta',
  urgent: 'Urgente',
};

export default function DoctorValidationPanel({
  reports = [],
  patientsCount = 0,
  appointmentsCount = 0,
  onDataChanged,
}) {
  const [filter, setFilter] = useState('pending_validation');
  const [selectedId, setSelectedId] = useState(null);
  const [findings, setFindings] = useState('');
  const [conclusion, setConclusion] = useState('');
  const [priority, setPriority] = useState('normal');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const pendingCount = useMemo(
    () => reports.filter((r) => r.status === 'pending_validation').length,
    [reports]
  );
  const approvedCount = useMemo(
    () => reports.filter((r) => r.status === 'approved').length,
    [reports]
  );

  const visibleReports = useMemo(() => {
    if (filter === 'all') return reports;
    return reports.filter((r) => r.status === filter);
  }, [reports, filter]);

  const selectedReport = useMemo(
    () => visibleReports.find((r) => r.id === selectedId) || visibleReports[0] || null,
    [visibleReports, selectedId]
  );

  useEffect(() => {
    if (selectedReport) {
      setSelectedId(selectedReport.id);
      setFindings(selectedReport.findings || '');
      setConclusion(selectedReport.conclusion || '');
      setPriority(selectedReport.priority || 'normal');
    } else {
      setSelectedId(null);
      setFindings('');
      setConclusion('');
    }
  }, [selectedReport?.id]);

  const handleValidate = async (nextStatus) => {
    if (!selectedReport) return;
    setSaving(true);
    setFeedback(null);
    try {
      const res = await clinicalApi.validateReport(selectedReport.id, {
        status: nextStatus,
        findings,
        conclusion,
        priority,
      });
      setFeedback({
        type: 'success',
        text:
          res?.message ||
          (nextStatus === 'approved'
            ? 'Reporte firmado y liberado al Portal del Paciente.'
            : 'Reporte marcado como rechazado.'),
      });
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo actualizar el reporte.' });
    } finally {
      setSaving(false);
    }
  };

  const KPIS = [
    {
      label: 'Reportes por validar',
      value: pendingCount,
      icon: Clock,
      accent: pendingCount > 0 ? '#D97706' : '#0D9488',
      bg: pendingCount > 0 ? 'rgba(245, 158, 11, 0.14)' : 'rgba(13, 148, 136, 0.1)',
    },
    {
      label: 'Reportes firmados',
      value: approvedCount,
      icon: FileCheck2,
      accent: '#0D9488',
      bg: 'rgba(13, 148, 136, 0.1)',
    },
    {
      label: 'Pacientes en cartera',
      value: patientsCount,
      icon: Users,
      accent: '#0F172A',
      bg: 'rgba(15, 23, 42, 0.07)',
    },
    {
      label: 'Citas en agenda',
      value: appointmentsCount,
      icon: Calendar,
      accent: '#0D9488',
      bg: 'rgba(13, 148, 136, 0.1)',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Franja KPI */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: '0.95rem' }}>
        {KPIS.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div key={kpi.label} className="higea-card" style={{ padding: '1.15rem 1.25rem', display: 'flex', alignItems: 'center', gap: '0.9rem' }}>
              <div
                style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '13px',
                  backgroundColor: kpi.bg,
                  color: kpi.accent,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Icon size={20} />
              </div>
              <div>
                <div style={{ fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '1.55rem', lineHeight: 1.05, color: '#0F172A' }}>
                  {kpi.value}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '0.18rem' }}>{kpi.label}</div>
              </div>
            </div>
          );
        })}
      </div>

      {feedback && (
        <div
          role="status"
          className="higea-card-swap"
          style={{
            padding: '0.9rem 1.1rem',
            borderRadius: '15px',
            backgroundColor: feedback.type === 'error' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(13, 148, 136, 0.09)',
            border: feedback.type === 'error' ? '1px solid rgba(239, 68, 68, 0.25)' : '1px solid rgba(13, 148, 136, 0.24)',
            color: feedback.type === 'error' ? '#B91C1C' : '#0F766E',
            fontSize: '0.86rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <CheckCircle2 size={17} />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Filtros de bandeja */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'inline-flex', gap: '0.4rem', padding: '0.28rem', borderRadius: '999px', backgroundColor: '#FFFFFF', border: '1px solid rgba(15, 23, 42, 0.08)' }}>
          {[
            { id: 'pending_validation', label: `Por validar (${pendingCount})` },
            { id: 'approved', label: `Aprobados (${approvedCount})` },
            { id: 'all', label: `Todos (${reports.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              style={{
                border: 'none',
                borderRadius: '999px',
                padding: '0.45rem 0.95rem',
                fontSize: '0.8rem',
                fontWeight: 600,
                backgroundColor: filter === tab.id ? '#0D9488' : 'transparent',
                color: filter === tab.id ? '#FFFFFF' : '#475569',
                transition: 'background-color 180ms ease, color 180ms ease',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', color: '#0F766E', fontWeight: 500 }}>
          <ShieldCheck size={15} />
          Ningún reporte llega al paciente sin tu firma médica
        </span>
      </div>

      {/* Bandeja maestro-detalle */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        {/* Lista de reportes */}
        <div className="higea-card" style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {visibleReports.length === 0 ? (
            <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#64748B', fontSize: '0.88rem' }}>
              {filter === 'pending_validation'
                ? '¡Al día! No tienes reportes pendientes de firma médica.'
                : 'No hay reportes en esta vista.'}
            </div>
          ) : (
            visibleReports.map((rep) => {
              const st = REPORT_STATUS[rep.status] || REPORT_STATUS.draft;
              const isSelected = selectedReport?.id === rep.id;
              return (
                <button
                  key={rep.id}
                  type="button"
                  onClick={() => setSelectedId(rep.id)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '0.95rem 1rem',
                    borderRadius: '15px',
                    border: isSelected ? '1px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.08)',
                    backgroundColor: isSelected ? 'rgba(13, 148, 136, 0.06)' : '#F8FAFC',
                    transition: 'border-color 160ms ease, background-color 160ms ease',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.35rem' }}>
                    <span style={{ fontSize: '0.69rem', fontWeight: 600, padding: '0.18rem 0.55rem', borderRadius: '999px', backgroundColor: st.bg, color: st.color }}>
                      {st.label}
                    </span>
                    {rep.ai_generated && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.69rem', fontWeight: 600, color: '#0D9488' }}>
                        <Sparkles size={11} /> Borrador IA
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0F172A' }}>
                    {rep.study?.title || `Reporte #${rep.id}`}
                  </div>
                  <div style={{ fontSize: '0.77rem', color: '#64748B', marginTop: '0.2rem' }}>
                    {rep.patient?.user?.full_name || 'Paciente'} · Prioridad: {PRIORITY_LABELS[rep.priority] || rep.priority}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Editor y firma médica */}
        <div className="higea-card" style={{ gridColumn: 'span 2', padding: '1.5rem' }}>
          {!selectedReport ? (
            <div style={{ padding: '2.5rem 1rem', textAlign: 'center', color: '#64748B', fontSize: '0.9rem' }}>
              Selecciona un reporte de la lista para revisar hallazgos y emitir tu firma médica.
            </div>
          ) : (
            <div key={selectedReport.id} className="higea-card-swap" style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.75rem', paddingBottom: '0.9rem', borderBottom: '1px solid rgba(15, 23, 42, 0.08)' }}>
                <div>
                  <span style={{ fontSize: '0.73rem', fontWeight: 600, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#0D9488' }}>
                    Validación Médica Formal · Reporte #{selectedReport.id}
                  </span>
                  <h3 style={{ margin: '0.2rem 0 0.25rem', fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: '1.35rem', color: '#0F172A' }}>
                    {selectedReport.study?.title || 'Informe Diagnóstico'}
                  </h3>
                  <div style={{ fontSize: '0.82rem', color: '#475569' }}>
                    Paciente: <strong>{selectedReport.patient?.user?.full_name}</strong> · Céd. {selectedReport.patient?.user?.cedula || '—'}
                  </div>
                </div>

                {selectedReport.status === 'pending_validation' && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.35rem 0.75rem', borderRadius: '999px', backgroundColor: 'rgba(245, 158, 11, 0.15)', color: '#B45309', fontSize: '0.76rem', fontWeight: 600 }}>
                    <AlertTriangle size={14} /> Pendiente de firma médica
                  </span>
                )}
              </div>

              <div>
                <label htmlFor="val-findings" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}>
                  Hallazgos clínicos
                </label>
                <textarea
                  id="val-findings"
                  rows={5}
                  value={findings}
                  onChange={(e) => setFindings(e.target.value)}
                  className="higea-input"
                  style={{ resize: 'vertical', lineHeight: 1.6 }}
                />
              </div>

              <div>
                <label htmlFor="val-conclusion" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}>
                  Conclusión y recomendación médica
                </label>
                <textarea
                  id="val-conclusion"
                  rows={3}
                  value={conclusion}
                  onChange={(e) => setConclusion(e.target.value)}
                  className="higea-input"
                  style={{ resize: 'vertical', lineHeight: 1.6 }}
                />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem', paddingTop: '0.5rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  <label htmlFor="val-priority" style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0F172A' }}>
                    Prioridad:
                  </label>
                  <select
                    id="val-priority"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="higea-input"
                    style={{ width: 'auto', padding: '0.48rem 0.85rem', fontSize: '0.84rem' }}
                  >
                    <option value="low">Baja</option>
                    <option value="normal">Normal</option>
                    <option value="high">Alta</option>
                    <option value="urgent">Urgente</option>
                  </select>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem' }}>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleValidate('rejected')}
                    style={{
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      backgroundColor: 'rgba(239, 68, 68, 0.06)',
                      color: '#B91C1C',
                      borderRadius: '999px',
                      padding: '0.68rem 1.15rem',
                      fontSize: '0.84rem',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                    }}
                  >
                    <XCircle size={16} />
                    Rechazar borrador
                  </button>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleValidate('approved')}
                    className="btn-primary"
                    style={{ padding: '0.68rem 1.35rem', fontSize: '0.86rem' }}
                  >
                    <CheckCircle2 size={16} />
                    {saving ? 'Firmando...' : 'Aprobar y firmar para el paciente'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
