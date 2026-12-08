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
  Box,
  RefreshCw,
  FileText,
  Edit3,
  Stethoscope,
  Activity,
  ShieldAlert,
  ClipboardList,
} from 'lucide-react';
import { clinicalApi } from '../../services/clinicalApi';
import MedicalImaging3DCanvas from './imaging/MedicalImaging3DCanvas';

const REPORT_STATUS = {
  pending_validation: { label: 'Por validar', bg: 'rgba(245, 158, 11, 0.16)', color: '#B45309' },
  approved: { label: 'Aprobado y firmado', bg: 'rgba(13, 148, 136, 0.14)', color: '#0F766E' },
  rejected: { label: 'Rechazado', bg: 'rgba(239, 68, 68, 0.14)', color: '#B91C1C' },
  draft: { label: 'Borrador', bg: 'rgba(15, 23, 42, 0.08)', color: '#475569' },
};

const PRIORITY_META = {
  low: { label: 'Baja', bg: 'rgba(100, 116, 139, 0.12)', color: '#475569' },
  normal: { label: 'Normal', bg: 'rgba(13, 148, 136, 0.12)', color: '#0F766E' },
  high: { label: 'Alta', bg: 'rgba(245, 158, 11, 0.16)', color: '#B45309' },
  urgent: { label: 'Urgente', bg: 'rgba(239, 68, 68, 0.15)', color: '#B91C1C' },
};

const MODALITY_LABELS = {
  xray: 'Rayos X Digital',
  ultrasound: 'Ultrasonido',
  ct: 'Tomografía (TAC)',
  mri: 'Resonancia (RM)',
  lab_panel: 'Laboratorio',
};

const SECTION_HEADERS = [
  'TÉCNICA Y PROTOCOLO',
  'TÉCNICA',
  'CONTEXTO CLÍNICO',
  'HALLAZGOS SISTEMÁTICOS',
  'HALLAZGOS',
  'CLASIFICACIÓN CLÍNICA',
  'IMPRESIÓN DIAGNÓSTICA',
  'DIAGNÓSTICOS DIFERENCIALES / A DESCARTAR',
  'PLAN Y RECOMENDACIONES',
  'RECOMENDACIONES',
  'SIGNOS DE ALARMA CLÍNICA',
  'ALERTAS CRÍTICAS',
  'ALERTAS CLÍNICAS',
];

function parseStructuredSections(text = '') {
  const raw = String(text || '').trim();
  if (!raw) return [];
  const headerPattern = new RegExp(`^(${SECTION_HEADERS.map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')}):\\s*$`, 'i');
  const lines = raw.split(/\r?\n/);
  const sections = [];
  let current = { title: null, lines: [] };

  for (const line of lines) {
    const trimmed = line.trim();
    const match = trimmed.match(headerPattern);
    if (match) {
      if (current.title || current.lines.length) {
        sections.push({ title: current.title, body: current.lines.join('\n').trim() });
      }
      current = { title: match[1].toUpperCase(), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  if (current.title || current.lines.length) {
    sections.push({ title: current.title, body: current.lines.join('\n').trim() });
  }
  return sections.filter((s) => s.body);
}

function formatDateTimeCR(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-CR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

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
  const [regenerating, setRegenerating] = useState(false);
  const [show3D, setShow3D] = useState(true);
  const [viewMode, setViewMode] = useState('clinical'); // 'clinical' | 'edit'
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
  }, [selectedReport?.id, selectedReport?.findings, selectedReport?.conclusion, selectedReport?.priority]);

  const parsedFindingsSections = useMemo(() => parseStructuredSections(findings), [findings]);
  const parsedConclusionSections = useMemo(() => parseStructuredSections(conclusion), [conclusion]);

  const selectedStudyMeta = selectedReport?.study?.metadata || null;
  const saved3DMode =
    selectedStudyMeta?.anatomy_mode || selectedStudyMeta?.ai_blueprint?.anatomy_mode || null;
  const saved3DPathology =
    selectedStudyMeta?.pathology || selectedStudyMeta?.ai_blueprint?.pathology || null;
  const hasSaved3D = Boolean(saved3DMode || saved3DPathology);

  const handleRegeneratePreReport = async () => {
    if (!selectedReport?.study_id) return;
    setRegenerating(true);
    setFeedback(null);
    try {
      const res = await clinicalApi.runRadiologyPreAnalysis({
        study_id: selectedReport.study_id,
        clinical_notes: selectedStudyMeta?.clinical_indication || '',
      });
      const envelope = res?.data || {};
      const out = envelope?.data || envelope;
      if (out?.findings) setFindings(out.findings);
      if (out?.conclusion) setConclusion(out.conclusion);
      if (out?.priority) setPriority(out.priority);
      const aiProv = out?.ai_provider || envelope?.provider || '';
      const aiMod = out?.ai_model || envelope?.model || 'LLM';
      const engineTag = out?.used_fallback
        ? 'respaldo clínico local'
        : `IA ${aiProv} (${aiMod})`.trim();
      setFeedback({
        type: 'success',
        text: `Nuevo pre-informe estructurado generado con ${engineTag} según la lesión y modelo 3D del estudio.`,
      });
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo regenerar el pre-informe IA.' });
    } finally {
      setRegenerating(false);
    }
  };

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
                    {(rep.ai_generated || rep.ai_draft) && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.69rem', fontWeight: 600, color: '#0D9488' }}>
                        <Sparkles size={11} /> Borrador IA
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0F172A' }}>
                    {rep.study?.title || `Reporte #${rep.id}`}
                  </div>
                  <div style={{ fontSize: '0.77rem', color: '#64748B', marginTop: '0.2rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span>{rep.patient?.user?.full_name || 'Paciente'}</span>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '0.12rem 0.5rem',
                        borderRadius: '999px',
                        backgroundColor: (PRIORITY_META[rep.priority] || PRIORITY_META.normal).bg,
                        color: (PRIORITY_META[rep.priority] || PRIORITY_META.normal).color,
                      }}
                    >
                      {(PRIORITY_META[rep.priority] || PRIORITY_META.normal).label}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#94A3B8', marginTop: '0.22rem' }}>
                    {MODALITY_LABELS[rep.study?.modality] || 'Estudio'} · {formatDateTimeCR(rep.created_at || rep.study?.performed_at)}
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
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem', marginBottom: '0.3rem' }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.11em', textTransform: 'uppercase', color: '#0D9488' }}>
                      Informe Radiológico · #{selectedReport.id}
                    </span>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '0.16rem 0.58rem',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(15, 23, 42, 0.06)',
                        color: '#334155',
                      }}
                    >
                      {MODALITY_LABELS[selectedReport.study?.modality] || 'Imagen Médica'}
                    </span>
                    <span
                      style={{
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        padding: '0.16rem 0.58rem',
                        borderRadius: '999px',
                        backgroundColor: (PRIORITY_META[priority] || PRIORITY_META.normal).bg,
                        color: (PRIORITY_META[priority] || PRIORITY_META.normal).color,
                      }}
                    >
                      Prioridad {(PRIORITY_META[priority] || PRIORITY_META.normal).label}
                    </span>
                  </div>
                  <h3 style={{ margin: '0.15rem 0 0.3rem', fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '1.35rem', color: '#0F172A' }}>
                    {selectedReport.study?.title || 'Informe Diagnóstico'}
                  </h3>
                  <div style={{ fontSize: '0.82rem', color: '#475569', display: 'flex', flexWrap: 'wrap', gap: '0.55rem' }}>
                    <span>Paciente: <strong>{selectedReport.patient?.user?.full_name}</strong></span>
                    <span>· Céd. {selectedReport.patient?.user?.cedula || '—'}</span>
                    <span>· {formatDateTimeCR(selectedReport.created_at || selectedReport.study?.performed_at)}</span>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
                  <div
                    style={{
                      display: 'inline-flex',
                      padding: '0.2rem',
                      borderRadius: '999px',
                      backgroundColor: '#F1F5F9',
                      border: '1px solid rgba(15, 23, 42, 0.08)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setViewMode('clinical')}
                      style={{
                        border: 'none',
                        borderRadius: '999px',
                        padding: '0.32rem 0.72rem',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        backgroundColor: viewMode === 'clinical' ? '#0D9488' : 'transparent',
                        color: viewMode === 'clinical' ? '#FFFFFF' : '#475569',
                      }}
                    >
                      <FileText size={13} /> Vista Clínica
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('edit')}
                      style={{
                        border: 'none',
                        borderRadius: '999px',
                        padding: '0.32rem 0.72rem',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        backgroundColor: viewMode === 'edit' ? '#0D9488' : 'transparent',
                        color: viewMode === 'edit' ? '#FFFFFF' : '#475569',
                      }}
                    >
                      <Edit3 size={13} /> Editar
                    </button>
                  </div>
                  {hasSaved3D && (
                    <button
                      type="button"
                      onClick={() => setShow3D((v) => !v)}
                      className="btn-ghost-light"
                      style={{ padding: '0.36rem 0.72rem', fontSize: '0.76rem', borderRadius: '999px' }}
                    >
                      <Box size={14} />
                      {show3D ? 'Ocultar 3D' : 'Ver Modelo 3D'}
                    </button>
                  )}
                  {selectedReport.study_id && selectedReport.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={regenerating}
                      onClick={handleRegeneratePreReport}
                      className="btn-ghost-light"
                      style={{ padding: '0.36rem 0.72rem', fontSize: '0.76rem', borderRadius: '999px' }}
                    >
                      <RefreshCw size={13} />
                      {regenerating ? 'Generando...' : 'Regenerar Pre-informe IA'}
                    </button>
                  )}
                  {selectedReport.status === 'pending_validation' && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.35rem 0.75rem', borderRadius: '999px', backgroundColor: 'rgba(245, 158, 11, 0.15)', color: '#B45309', fontSize: '0.76rem', fontWeight: 600 }}>
                      <AlertTriangle size={14} /> Pendiente de firma médica
                    </span>
                  )}
                </div>
              </div>

              {hasSaved3D && show3D && (
                <div style={{ borderRadius: '16px', overflow: 'hidden', border: '1px solid rgba(13, 148, 136, 0.22)' }}>
                  <MedicalImaging3DCanvas
                    mode={saved3DMode || 'xray_thorax'}
                    region={selectedStudyMeta?.region || selectedStudyMeta?.body_part || 'Abdomen Completo'}
                    title={`MODELO 3D GUARDADO · ${selectedReport.study?.title || 'Estudio'}`}
                    kvp={selectedStudyMeta?.kvp || 115}
                    vps={selectedStudyMeta?.vps_cm_s || 52}
                    vfd={selectedStudyMeta?.vfd_cm_s || 21}
                    ir={selectedStudyMeta?.ir || saved3DPathology?.ir || 0.6}
                    referenceImageUrl={selectedStudyMeta?.image_data_url || null}
                    referenceLabel={selectedReport.study?.title || 'Placa / Estudio guardado'}
                    aiBlueprint={
                      selectedStudyMeta?.ai_blueprint || {
                        anatomy_mode: saved3DMode || 'xray_thorax',
                        anatomy_label: selectedReport.study?.title || 'Estudio 3D',
                        pathology: saved3DPathology,
                      }
                    }
                    height={330}
                    compact
                  />
                </div>
              )}

              {viewMode === 'clinical' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  {/* Secciones de Hallazgos */}
                  {parsedFindingsSections.map((sec, idx) => {
                    const isClassification = sec.title?.includes('CLASIFICACIÓN');
                    return (
                      <div
                        key={`f-${idx}`}
                        style={{
                          padding: '1rem 1.15rem',
                          borderRadius: '14px',
                          backgroundColor: isClassification ? 'rgba(13, 148, 136, 0.06)' : '#F8FAFC',
                          border: isClassification
                            ? '1px solid rgba(13, 148, 136, 0.25)'
                            : '1px solid rgba(15, 23, 42, 0.08)',
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            letterSpacing: '0.09em',
                            textTransform: 'uppercase',
                            color: isClassification ? '#0F766E' : '#0D9488',
                            marginBottom: '0.45rem',
                          }}
                        >
                          {isClassification ? <Activity size={13} /> : <Stethoscope size={13} />}
                          {sec.title || 'HALLAZGOS CLÍNICOS'}
                        </div>
                        <div
                          style={{
                            fontSize: '0.87rem',
                            lineHeight: 1.65,
                            color: '#1E293B',
                            whiteSpace: 'pre-line',
                          }}
                        >
                          {sec.body}
                        </div>
                      </div>
                    );
                  })}

                  {/* Secciones de Impresión, Recomendaciones y Alertas */}
                  {parsedConclusionSections.map((sec, idx) => {
                    const isAlert = sec.title?.includes('ALERTA');
                    const isRedFlag = sec.title?.includes('ALARMA');
                    const isImpression = !sec.title || sec.title.includes('IMPRESIÓN');
                    const bg = isAlert
                      ? 'rgba(239, 68, 68, 0.07)'
                      : isRedFlag
                        ? 'rgba(245, 158, 11, 0.09)'
                        : isImpression
                          ? 'rgba(15, 23, 42, 0.035)'
                          : '#F8FAFC';
                    const border = isAlert
                      ? '1px solid rgba(239, 68, 68, 0.28)'
                      : isRedFlag
                        ? '1px solid rgba(245, 158, 11, 0.32)'
                        : isImpression
                          ? '1px solid rgba(13, 148, 136, 0.28)'
                          : '1px solid rgba(15, 23, 42, 0.08)';
                    const headingColor = isAlert ? '#B91C1C' : isRedFlag ? '#B45309' : '#0F766E';
                    return (
                      <div
                        key={`c-${idx}`}
                        style={{
                          padding: '1rem 1.15rem',
                          borderRadius: '14px',
                          backgroundColor: bg,
                          border,
                        }}
                      >
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.4rem',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            letterSpacing: '0.09em',
                            textTransform: 'uppercase',
                            color: headingColor,
                            marginBottom: '0.45rem',
                          }}
                        >
                          {isAlert || isRedFlag ? <ShieldAlert size={14} /> : <ClipboardList size={13} />}
                          {sec.title || 'IMPRESIÓN DIAGNÓSTICA'}
                        </div>
                        <div
                          style={{
                            fontSize: isImpression ? '0.9rem' : '0.86rem',
                            fontWeight: isImpression ? 500 : 400,
                            lineHeight: 1.65,
                            color: isAlert ? '#7F1D1D' : '#0F172A',
                            whiteSpace: 'pre-line',
                          }}
                        >
                          {sec.body}
                        </div>
                      </div>
                    );
                  })}

                  <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={() => setViewMode('edit')}
                      className="btn-ghost-light"
                      style={{ fontSize: '0.78rem', padding: '0.38rem 0.85rem', borderRadius: '999px' }}
                    >
                      <Edit3 size={13} />
                      Editar redacción antes de firmar
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label htmlFor="val-findings" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}>
                      Hallazgos clínicos (Técnica, contexto, lectura sistemática y clasificación)
                    </label>
                    <textarea
                      id="val-findings"
                      rows={10}
                      value={findings}
                      onChange={(e) => setFindings(e.target.value)}
                      className="higea-input"
                      style={{ resize: 'vertical', lineHeight: 1.6 }}
                    />
                  </div>

                  <div>
                    <label htmlFor="val-conclusion" style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}>
                      Impresión diagnóstica, diferenciales, plan y signos de alarma
                    </label>
                    <textarea
                      id="val-conclusion"
                      rows={8}
                      value={conclusion}
                      onChange={(e) => setConclusion(e.target.value)}
                      className="higea-input"
                      style={{ resize: 'vertical', lineHeight: 1.6 }}
                    />
                  </div>
                </>
              )}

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
