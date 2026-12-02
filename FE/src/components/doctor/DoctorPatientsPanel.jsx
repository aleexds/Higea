import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  AlertTriangle,
  Pill,
  FileText,
  ScanSearch,
  Sparkles,
  Plus,
  CheckCircle2,
  ClipboardList,
  Phone,
  ShieldAlert,
} from 'lucide-react';
import { clinicalApi } from '../../services/clinicalApi';

const STATUS_BADGE = {
  stable: { label: 'Estable', bg: 'rgba(13, 148, 136, 0.12)', color: '#0F766E' },
  observation: { label: 'En observación', bg: 'rgba(245, 158, 11, 0.16)', color: '#B45309' },
  critical: { label: 'Prioritario', bg: 'rgba(239, 68, 68, 0.14)', color: '#B91C1C' },
};

const MODALITY_LABELS = {
  xray: 'Rayos X',
  ct: 'TAC',
  mri: 'Resonancia (RM)',
  ultrasound: 'Ultrasonido',
  lab_panel: 'Laboratorio',
  other: 'Otro',
};

const ORDER_TYPES = {
  radiology: 'Radiología',
  laboratory: 'Laboratorio',
  pharmacy: 'Farmacia',
  consultation: 'Interconsulta',
};

const TIME_SLOTS = [
  { value: 'morning', label: 'Mañana' },
  { value: 'noon', label: 'Mediodía' },
  { value: 'afternoon', label: 'Tarde' },
  { value: 'night', label: 'Noche' },
];

export default function DoctorPatientsPanel({ patients = [], onDataChanged, onJumpToValidation }) {
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(patients[0]?.id || null);
  const [detail, setDetail] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [activeAction, setActiveAction] = useState(null); // 'order' | 'study' | 'medication' | null
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [aiResult, setAiResult] = useState(null);
  const [aiBusyId, setAiBusyId] = useState(null);

  // Formularios inline
  const [orderForm, setOrderForm] = useState({ order_type: 'radiology', title: '', priority: 'normal', description: '' });
  const [studyForm, setStudyForm] = useState({ modality: 'ct', title: '' });
  const [medForm, setMedForm] = useState({
    name: '',
    dosage: '',
    instructions: '',
    food_warnings: '',
    start_date: new Date().toISOString().slice(0, 10),
    time_of_day: 'morning',
    scheduled_time: '08:00',
    dose_amount: '1 tableta',
  });

  useEffect(() => {
    if (!selectedId && patients.length > 0) {
      setSelectedId(patients[0].id);
    }
  }, [patients, selectedId]);

  const loadDetail = async (id) => {
    if (!id) return;
    setLoadingDetail(true);
    setAiResult(null);
    try {
      const res = await clinicalApi.getPatientDetail(id);
      setDetail(res?.data || null);
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo cargar el expediente.' });
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId]);

  const filteredPatients = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return patients;
    return patients.filter((p) => {
      const name = (p.user?.full_name || '').toLowerCase();
      const cedula = (p.user?.cedula || '').toLowerCase();
      const mrn = (p.medical_record_number || '').toLowerCase();
      return name.includes(q) || cedula.includes(q) || mrn.includes(q);
    });
  }, [patients, search]);

  const handleCreateOrder = async (e) => {
    e.preventDefault();
    if (!detail || !orderForm.title.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await clinicalApi.createOrder({
        patient_id: detail.id,
        order_type: orderForm.order_type,
        title: orderForm.title.trim(),
        priority: orderForm.priority,
        description: orderForm.description.trim() || undefined,
      });
      setOrderForm({ order_type: 'radiology', title: '', priority: 'normal', description: '' });
      setActiveAction(null);
      setFeedback({ type: 'success', text: 'Orden clínica creada correctamente.' });
      await loadDetail(detail.id);
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo crear la orden.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateStudy = async (e) => {
    e.preventDefault();
    if (!detail || !studyForm.title.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await clinicalApi.createStudy({
        patient_id: detail.id,
        modality: studyForm.modality,
        title: studyForm.title.trim(),
      });
      setStudyForm({ modality: 'ct', title: '' });
      setActiveAction(null);
      setFeedback({ type: 'success', text: 'Estudio diagnóstico registrado. Ya puedes generar un pre-informe con IA.' });
      await loadDetail(detail.id);
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo registrar el estudio.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateMedication = async (e) => {
    e.preventDefault();
    if (!detail || !medForm.name.trim() || !medForm.dosage.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await clinicalApi.prescribeMedication({
        patient_id: detail.id,
        name: medForm.name.trim(),
        dosage: medForm.dosage.trim(),
        instructions: medForm.instructions.trim() || undefined,
        food_warnings: medForm.food_warnings.trim() || undefined,
        start_date: medForm.start_date,
        schedules: [
          {
            time_of_day: medForm.time_of_day,
            scheduled_time: `${medForm.scheduled_time}:00`,
            dose_amount: medForm.dose_amount || '1 tableta',
          },
        ],
      });
      setMedForm({
        name: '',
        dosage: '',
        instructions: '',
        food_warnings: '',
        start_date: new Date().toISOString().slice(0, 10),
        time_of_day: 'morning',
        scheduled_time: '08:00',
        dose_amount: '1 tableta',
      });
      setActiveAction(null);
      setFeedback({ type: 'success', text: 'Receta registrada y sincronizada con el horario del paciente.' });
      await loadDetail(detail.id);
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo guardar la receta.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleRunRadiologyAi = async (study) => {
    setAiBusyId(`study-${study.id}`);
    setFeedback(null);
    try {
      const res = await clinicalApi.runRadiologyPreAnalysis({
        study_id: study.id,
        clinical_notes: `Revisión solicitada para ${detail?.user?.full_name || 'paciente'} (${study.title}).`,
      });
      setFeedback({
        type: 'success',
        text: 'Pre-informe IA generado en estado «Por validar». Revísalo y fírmalo en la bandeja de Validación Médica.',
        jumpToValidation: true,
      });
      setAiResult({
        title: `Pre-informe IA · ${study.title}`,
        body: res?.data?.report?.findings || res?.data?.summary || 'Borrador diagnóstico listo para firma médica.',
      });
      await loadDetail(detail.id);
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo ejecutar el asistente de imágenes.' });
    } finally {
      setAiBusyId(null);
    }
  };

  const handleCheckInteractions = async () => {
    if (!detail) return;
    setAiBusyId('interactions');
    setFeedback(null);
    try {
      const res = await clinicalApi.runMedicationInteraction({
        patient_id: detail.id,
        additional_substances: ['Contraste yodado'],
      });
      const data = res?.data || {};
      setAiResult({
        title: 'Verificación de Medicamentos y Contraste (Asistente IA)',
        body: data.summary || data.recommendation || 'Análisis completado.',
        alerts: Array.isArray(data.alerts) ? data.alerts : [],
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo verificar interacciones.' });
    } finally {
      setAiBusyId(null);
    }
  };

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '1.35rem', alignItems: 'start' }}>
      {/* Columna izquierda: cartera de pacientes */}
      <div className="higea-card" style={{ padding: '1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.9rem' }}>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '1.05rem', color: '#0F172A' }}>
            Cartera de Pacientes ({patients.length})
          </h2>
        </div>

        <div style={{ position: 'relative', marginBottom: '0.95rem' }}>
          <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, cédula o expediente..."
            className="higea-input"
            style={{ paddingLeft: '2.4rem', fontSize: '0.86rem' }}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {filteredPatients.length === 0 ? (
            <p style={{ margin: '1rem 0', fontSize: '0.86rem', color: '#64748B', textAlign: 'center' }}>
              No se encontraron pacientes con ese criterio.
            </p>
          ) : (
            filteredPatients.map((p) => {
              const selected = p.id === selectedId;
              const badge = STATUS_BADGE[p.clinical_status] || STATUS_BADGE.stable;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '0.95rem 1rem',
                    borderRadius: '15px',
                    border: selected ? '1px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.08)',
                    backgroundColor: selected ? 'rgba(13, 148, 136, 0.06)' : '#F8FAFC',
                    transition: 'border-color 160ms ease, background-color 160ms ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <strong style={{ fontSize: '0.92rem', color: '#0F172A', fontWeight: 600 }}>
                      {p.user?.full_name || 'Paciente'}
                    </strong>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 600,
                        padding: '0.18rem 0.55rem',
                        borderRadius: '999px',
                        backgroundColor: badge.bg,
                        color: badge.color,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {badge.label}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.77rem', color: '#64748B', marginTop: '0.28rem' }}>
                    {p.medical_record_number} · Céd. {p.user?.cedula || '—'}
                  </div>
                  {p.allergies && (
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.73rem', color: '#DC2626', marginTop: '0.35rem', fontWeight: 500 }}>
                      <AlertTriangle size={12} />
                      Alergia: {p.allergies}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Columna derecha: expediente completo y acciones */}
      <div style={{ gridColumn: 'span 2', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
        {feedback && (
          <div
            role="status"
            className="higea-card-swap"
            style={{
              padding: '0.9rem 1.1rem',
              borderRadius: '15px',
              backgroundColor: feedback.type === 'error' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(13, 148, 136, 0.09)',
              border: feedback.type === 'error' ? '1px solid rgba(239, 68, 68, 0.28)' : '1px solid rgba(13, 148, 136, 0.25)',
              color: feedback.type === 'error' ? '#B91C1C' : '#0F766E',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              flexWrap: 'wrap',
              fontSize: '0.86rem',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}>
              <CheckCircle2 size={17} />
              {feedback.text}
            </span>
            {feedback.jumpToValidation && (
              <button
                type="button"
                onClick={onJumpToValidation}
                className="btn-primary"
                style={{ padding: '0.45rem 0.9rem', fontSize: '0.78rem' }}
              >
                Ir a firmar reporte
              </button>
            )}
          </div>
        )}

        {loadingDetail ? (
          <div className="higea-card" style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>
            Cargando expediente clínico...
          </div>
        ) : !detail ? (
          <div className="higea-card" style={{ padding: '2.5rem', textAlign: 'center', color: '#64748B' }}>
            Selecciona un paciente de tu cartera para ver su expediente.
          </div>
        ) : (
          <>
            {/* Encabezado clínico del paciente */}
            <div className="higea-card higea-card-swap" style={{ padding: '1.5rem' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '1rem', alignItems: 'flex-start' }}>
                <div>
                  <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#0D9488', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
                    {detail.medical_record_number} · Tipo de sangre {detail.blood_type || 'N/D'}
                  </span>
                  <h2 style={{ margin: '0.2rem 0 0.35rem', fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: '1.5rem', color: '#0F172A' }}>
                    {detail.user?.full_name}
                  </h2>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.9rem', fontSize: '0.82rem', color: '#475569' }}>
                    <span>Cédula: <strong>{detail.user?.cedula || '—'}</strong></span>
                    {detail.user?.phone && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                        <Phone size={13} color="#0D9488" />
                        {detail.user.phone}
                      </span>
                    )}
                    {detail.emergency_contact && <span>Emergencia: {detail.emergency_contact}</span>}
                  </div>
                </div>

                {/* Botones de acciones clínicas */}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => setActiveAction(activeAction === 'order' ? null : 'order')}
                    className="btn-ghost-light"
                    style={{ padding: '0.52rem 0.88rem', fontSize: '0.8rem' }}
                  >
                    <Plus size={14} /> Nueva orden
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAction(activeAction === 'study' ? null : 'study')}
                    className="btn-ghost-light"
                    style={{ padding: '0.52rem 0.88rem', fontSize: '0.8rem' }}
                  >
                    <ScanSearch size={14} /> Nuevo estudio
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAction(activeAction === 'medication' ? null : 'medication')}
                    className="btn-primary"
                    style={{ padding: '0.52rem 0.92rem', fontSize: '0.8rem' }}
                  >
                    <Pill size={14} /> Recetar
                  </button>
                </div>
              </div>

              {/* Alertas clínicas destacadas */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem', marginTop: '1.15rem' }}>
                <div style={{ padding: '0.75rem 0.95rem', borderRadius: '13px', backgroundColor: 'rgba(239, 68, 68, 0.06)', border: '1px solid rgba(239, 68, 68, 0.2)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.73rem', fontWeight: 600, color: '#B91C1C', marginBottom: '0.2rem' }}>
                    <ShieldAlert size={14} /> Alergias registradas
                  </div>
                  <div style={{ fontSize: '0.84rem', color: '#0F172A' }}>{detail.allergies || 'Sin alergias conocidas'}</div>
                </div>

                <div style={{ padding: '0.75rem 0.95rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)' }}>
                  <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#0D9488', marginBottom: '0.2rem' }}>
                    Antecedentes crónicos
                  </div>
                  <div style={{ fontSize: '0.84rem', color: '#0F172A' }}>{detail.chronic_conditions || 'Ninguno registrado'}</div>
                </div>
              </div>

              {/* Formularios inline según acción seleccionada */}
              {activeAction === 'order' && (
                <form onSubmit={handleCreateOrder} className="higea-card-swap" style={{ marginTop: '1.15rem', padding: '1rem', borderRadius: '15px', backgroundColor: '#F8FAFC', border: '1px solid rgba(13, 148, 136, 0.22)', display: 'grid', gap: '0.75rem' }}>
                  <strong style={{ fontSize: '0.88rem', color: '#0F172A' }}>Crear nueva orden clínica</strong>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.65rem' }}>
                    <select className="higea-input" value={orderForm.order_type} onChange={(e) => setOrderForm({ ...orderForm, order_type: e.target.value })}>
                      {Object.entries(ORDER_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <select className="higea-input" value={orderForm.priority} onChange={(e) => setOrderForm({ ...orderForm, priority: e.target.value })}>
                      <option value="low">Prioridad baja</option>
                      <option value="normal">Prioridad normal</option>
                      <option value="high">Prioridad alta</option>
                      <option value="urgent">Urgente</option>
                    </select>
                  </div>
                  <input className="higea-input" placeholder="Título de la orden (ej. Hemograma completo y perfil renal)" value={orderForm.title} onChange={(e) => setOrderForm({ ...orderForm, title: e.target.value })} required />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button type="button" className="btn-ghost-light" onClick={() => setActiveAction(null)} style={{ padding: '0.5rem 0.9rem', fontSize: '0.8rem' }}>Cancelar</button>
                    <button type="submit" disabled={submitting} className="btn-primary" style={{ padding: '0.5rem 1rem', fontSize: '0.8rem' }}>
                      {submitting ? 'Guardando...' : 'Guardar orden'}
                    </button>
                  </div>
                </form>
              )}

              {activeAction === 'study' && (
                <form onSubmit={handleCreateStudy} className="higea-card-swap" style={{ marginTop: '1.15rem', padding: '1rem', borderRadius: '15px', backgroundColor: '#F8FAFC', border: '1px solid rgba(13, 148, 136, 0.22)', display: 'grid', gap: '0.75rem' }}>
                  <strong style={{ fontSize: '0.88rem', color: '#0F172A' }}>Registrar estudio diagnóstico</strong>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
                    <select className="higea-input" value={studyForm.modality} onChange={(e) => setStudyForm({ ...studyForm, modality: e.target.value })}>
                      {Object.entries(MODALITY_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <input className="higea-input" placeholder="Nombre del estudio (ej. Radiografía de tórax PA)" value={studyForm.title} onChange={(e) => setStudyForm({ ...studyForm, title: e.target.value })} required />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button type="button" className="btn-ghost-light" onClick={() => setActiveAction(null)} style={{ padding: '0.5rem 0.9rem', fontSize: '0.8rem' }}>Cancelar</button>
                    <button type="submit" disabled={submitting} className="btn-primary" style={{ padding: '0.5rem 1rem', fontSize: '0.8rem' }}>
                      {submitting ? 'Registrando...' : 'Registrar estudio'}
                    </button>
                  </div>
                </form>
              )}

              {activeAction === 'medication' && (
                <form onSubmit={handleCreateMedication} className="higea-card-swap" style={{ marginTop: '1.15rem', padding: '1rem', borderRadius: '15px', backgroundColor: '#F8FAFC', border: '1px solid rgba(13, 148, 136, 0.22)', display: 'grid', gap: '0.75rem' }}>
                  <strong style={{ fontSize: '0.88rem', color: '#0F172A' }}>Prescribir medicamento y horario</strong>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.65rem' }}>
                    <input className="higea-input" placeholder="Medicamento (ej. Losartán)" value={medForm.name} onChange={(e) => setMedForm({ ...medForm, name: e.target.value })} required />
                    <input className="higea-input" placeholder="Dosis (ej. 50 mg)" value={medForm.dosage} onChange={(e) => setMedForm({ ...medForm, dosage: e.target.value })} required />
                    <select className="higea-input" value={medForm.time_of_day} onChange={(e) => setMedForm({ ...medForm, time_of_day: e.target.value })}>
                      {TIME_SLOTS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                    </select>
                    <input type="time" className="higea-input" value={medForm.scheduled_time} onChange={(e) => setMedForm({ ...medForm, scheduled_time: e.target.value })} />
                  </div>
                  <input className="higea-input" placeholder="Indicaciones para el paciente (ej. Tomar con un vaso de agua después del desayuno)" value={medForm.instructions} onChange={(e) => setMedForm({ ...medForm, instructions: e.target.value })} />
                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                    <button type="button" className="btn-ghost-light" onClick={() => setActiveAction(null)} style={{ padding: '0.5rem 0.9rem', fontSize: '0.8rem' }}>Cancelar</button>
                    <button type="submit" disabled={submitting} className="btn-primary" style={{ padding: '0.5rem 1rem', fontSize: '0.8rem' }}>
                      {submitting ? 'Guardando...' : 'Prescribir receta'}
                    </button>
                  </div>
                </form>
              )}
            </div>

            {/* Resultado del asistente IA en vivo si se ejecutó */}
            {aiResult && (
              <div
                className="higea-card-swap"
                style={{
                  padding: '1.25rem',
                  borderRadius: '20px',
                  background: 'linear-gradient(145deg, #0F172A 0%, #10323a 100%)',
                  color: '#F8FAFC',
                  border: '1px solid rgba(94, 234, 212, 0.25)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#5EEAD4', fontSize: '0.78rem', fontWeight: 600, marginBottom: '0.55rem' }}>
                  <Sparkles size={15} />
                  <span>{aiResult.title}</span>
                </div>
                <p style={{ margin: 0, fontSize: '0.88rem', color: 'rgba(248, 250, 252, 0.88)', lineHeight: 1.6, whiteSpace: 'pre-line' }}>
                  {aiResult.body}
                </p>
                {Array.isArray(aiResult.alerts) && aiResult.alerts.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '0.85rem' }}>
                    {aiResult.alerts.map((al, i) => (
                      <div key={i} style={{ padding: '0.65rem 0.85rem', borderRadius: '12px', backgroundColor: 'rgba(245, 158, 11, 0.14)', border: '1px solid rgba(245, 158, 11, 0.35)', fontSize: '0.82rem', color: '#FDE68A' }}>
                        <strong>{al.pair || al.severity || 'Alerta preventiva'}:</strong> {al.message || al.detail || JSON.stringify(al)}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Estudios y Medicamentos en dos columnas */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.15rem' }}>
              {/* Estudios diagnósticos */}
              <div className="higea-card" style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.9rem' }}>
                  <FileText size={17} color="#0D9488" />
                  <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 600, color: '#0F172A' }}>
                    Estudios Diagnósticos ({detail.diagnosticStudies?.length || 0})
                  </h3>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {(detail.diagnosticStudies || []).length === 0 ? (
                    <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748B' }}>Sin estudios registrados.</p>
                  ) : (
                    detail.diagnosticStudies.map((st) => (
                      <div key={st.id} style={{ padding: '0.85rem', borderRadius: '14px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.07)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', alignItems: 'center' }}>
                          <strong style={{ fontSize: '0.86rem', color: '#0F172A' }}>{st.title}</strong>
                          <span style={{ fontSize: '0.7rem', fontWeight: 600, color: '#0D9488', backgroundColor: 'rgba(13,148,136,0.1)', padding: '0.16rem 0.5rem', borderRadius: '999px' }}>
                            {MODALITY_LABELS[st.modality] || st.modality}
                          </span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.55rem', gap: '0.5rem' }}>
                          <span style={{ fontSize: '0.74rem', color: '#64748B' }}>
                            Reportes: {st.reports?.length || 0}
                          </span>
                          <button
                            type="button"
                            disabled={aiBusyId === `study-${st.id}`}
                            onClick={() => handleRunRadiologyAi(st)}
                            style={{
                              border: '1px solid rgba(13, 148, 136, 0.28)',
                              backgroundColor: '#FFFFFF',
                              color: '#0D9488',
                              borderRadius: '999px',
                              padding: '0.32rem 0.7rem',
                              fontSize: '0.74rem',
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.35rem',
                            }}
                          >
                            <Sparkles size={12} />
                            {aiBusyId === `study-${st.id}` ? 'Analizando...' : 'Pre-informe IA'}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Medicamentos activos */}
              <div className="higea-card" style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.9rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Pill size={17} color="#0D9488" />
                    <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 600, color: '#0F172A' }}>
                      Medicamentos ({detail.medications?.length || 0})
                    </h3>
                  </div>
                  <button
                    type="button"
                    disabled={aiBusyId === 'interactions'}
                    onClick={handleCheckInteractions}
                    style={{
                      border: '1px solid rgba(245, 158, 11, 0.4)',
                      backgroundColor: 'rgba(245, 158, 11, 0.1)',
                      color: '#B45309',
                      borderRadius: '999px',
                      padding: '0.28rem 0.68rem',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                    }}
                  >
                    <AlertTriangle size={12} />
                    {aiBusyId === 'interactions' ? 'Verificando...' : 'Alertas IA'}
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {(detail.medications || []).length === 0 ? (
                    <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748B' }}>Sin recetas activas.</p>
                  ) : (
                    detail.medications.map((m) => (
                      <div key={m.id} style={{ padding: '0.85rem', borderRadius: '14px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.07)' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                          <strong style={{ fontSize: '0.86rem', color: '#0F172A' }}>{m.name}</strong>
                          <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#0D9488' }}>{m.dosage}</span>
                        </div>
                        {m.instructions && (
                          <p style={{ margin: '0.3rem 0 0', fontSize: '0.77rem', color: '#475569', lineHeight: 1.45 }}>
                            {m.instructions}
                          </p>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>

            {/* Órdenes clínicas recientes */}
            {(detail.clinicalOrders || []).length > 0 && (
              <div className="higea-card" style={{ padding: '1.25rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.8rem' }}>
                  <ClipboardList size={17} color="#0D9488" />
                  <h3 style={{ margin: 0, fontSize: '0.96rem', fontWeight: 600, color: '#0F172A' }}>
                    Órdenes Clínicas ({detail.clinicalOrders.length})
                  </h3>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
                  {detail.clinicalOrders.map((ord) => (
                    <div key={ord.id} style={{ padding: '0.75rem 0.9rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.07)' }}>
                      <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#0F172A' }}>{ord.title}</div>
                      <div style={{ fontSize: '0.74rem', color: '#64748B', marginTop: '0.2rem' }}>
                        {ORDER_TYPES[ord.order_type] || ord.order_type} · Prioridad: {ord.priority}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
