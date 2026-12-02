import React, { useState } from 'react';
import { Sparkles, BookOpenCheck, Pill, Activity, Send, Plus, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { clinicalApi } from '../../services/clinicalApi';

const QUICK_PROMPTS = [
  'Protocolo de contraste yodado en pacientes que toman Metformina',
  'Criterios de priorización en reportes de TAC torácico',
  'Lineamientos de consentimiento informado Ley N.º 8968',
];

export default function DoctorAiConsolePanel({ patients = [], documents = [], onDataChanged }) {
  const [tool, setTool] = useState('rag'); // 'rag' | 'interactions' | 'triage'
  const [query, setQuery] = useState('');
  const [selectedPatientId, setSelectedPatientId] = useState(patients[0]?.id || '');
  const [substance, setSubstance] = useState('Contraste yodado');
  const [loading, setLoading] = useState(false);
  const [output, setOutput] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  // Nuevo protocolo institucional
  const [showNewDoc, setShowNewDoc] = useState(false);
  const [docForm, setDocForm] = useState({ title: '', category: 'radiology', source: '', content: '' });
  const [savingDoc, setSavingDoc] = useState(false);

  const runRag = async (customQuery) => {
    const q = (customQuery ?? query).trim();
    if (q.length < 3) return;
    setLoading(true);
    setErrorMsg('');
    setOutput(null);
    try {
      const res = await clinicalApi.runClinicalRag({
        query: q,
        patient_id: selectedPatientId ? Number(selectedPatientId) : undefined,
      });
      setOutput({ kind: 'rag', data: res?.data || {} });
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo consultar el asistente de protocolos.');
    } finally {
      setLoading(false);
    }
  };

  const runInteractions = async (e) => {
    e.preventDefault();
    if (!selectedPatientId) {
      setErrorMsg('Selecciona un paciente para analizar sus recetas.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    setOutput(null);
    try {
      const substances = substance
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await clinicalApi.runMedicationInteraction({
        patient_id: Number(selectedPatientId),
        additional_substances: substances,
      });
      setOutput({ kind: 'interactions', data: res?.data || {} });
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo ejecutar el verificador de medicamentos.');
    } finally {
      setLoading(false);
    }
  };

  const runTriage = async () => {
    setLoading(true);
    setErrorMsg('');
    setOutput(null);
    try {
      const res = await clinicalApi.runTriageAutomation({
        patient_id: selectedPatientId ? Number(selectedPatientId) : undefined,
      });
      setOutput({ kind: 'triage', data: res?.data || {} });
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo ejecutar el asistente de triaje.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveDoc = async (e) => {
    e.preventDefault();
    if (!docForm.title.trim() || docForm.content.trim().length < 20) return;
    setSavingDoc(true);
    try {
      await clinicalApi.createDocument(docForm);
      setDocForm({ title: '', category: 'radiology', source: '', content: '' });
      setShowNewDoc(false);
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo guardar el protocolo.');
    } finally {
      setSavingDoc(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.35rem' }}>
      {/* Selector de herramienta IA */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
        {[
          {
            id: 'rag',
            icon: BookOpenCheck,
            title: 'Consulta de Protocolos',
            desc: 'Respuestas clínicas citando guías oficiales de la clínica.',
          },
          {
            id: 'interactions',
            icon: Pill,
            title: 'Alertas de Medicamentos',
            desc: 'Detecta cruces entre recetas activas, alimentos y contraste.',
          },
          {
            id: 'triage',
            icon: Activity,
            title: 'Triaje y Priorización',
            desc: 'Ordena automáticamente estudios y órdenes según urgencia.',
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = tool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTool(item.id);
                setOutput(null);
                setErrorMsg('');
              }}
              className="higea-card"
              style={{
                textAlign: 'left',
                padding: '1.15rem',
                borderColor: active ? '#0D9488' : 'rgba(15, 23, 42, 0.08)',
                backgroundColor: active ? 'rgba(13, 148, 136, 0.06)' : '#FFFFFF',
                transition: 'border-color 180ms ease, background-color 180ms ease',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem', color: '#0D9488', marginBottom: '0.35rem' }}>
                <Icon size={18} />
                <strong style={{ fontSize: '0.94rem', color: '#0F172A' }}>{item.title}</strong>
              </div>
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748B', lineHeight: 1.45 }}>{item.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Consola activa */}
      <div className="higea-card" style={{ padding: '1.5rem' }}>
        {errorMsg && (
          <div style={{ padding: '0.8rem 1rem', borderRadius: '12px', backgroundColor: 'rgba(239, 68, 68, 0.08)', color: '#B91C1C', fontSize: '0.84rem', marginBottom: '1rem' }}>
            {errorMsg}
          </div>
        )}

        {tool === 'rag' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              {QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => {
                    setQuery(qp);
                    runRag(qp);
                  }}
                  style={{
                    border: '1px solid rgba(13, 148, 136, 0.25)',
                    backgroundColor: 'rgba(13, 148, 136, 0.06)',
                    color: '#0F766E',
                    borderRadius: '999px',
                    padding: '0.35rem 0.78rem',
                    fontSize: '0.76rem',
                    fontWeight: 500,
                  }}
                >
                  {qp}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runRag();
              }}
              style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}
            >
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Escribe tu consulta clínica sobre protocolos, dosis o lineamientos..."
                className="higea-input"
                style={{ flex: '1 1 260px' }}
              />
              <button type="submit" disabled={loading} className="btn-primary" style={{ padding: '0.7rem 1.25rem' }}>
                <Send size={15} />
                {loading ? 'Consultando...' : 'Consultar IA'}
              </button>
            </form>
          </div>
        )}

        {tool === 'interactions' && (
          <form onSubmit={runInteractions} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem', alignItems: 'end' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                Paciente a evaluar
              </label>
              <select className="higea-input" value={selectedPatientId} onChange={(e) => setSelectedPatientId(e.target.value)}>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.user?.full_name} ({p.medical_record_number})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                Sustancia o estudio a cruzar (separado por coma)
              </label>
              <input className="higea-input" value={substance} onChange={(e) => setSubstance(e.target.value)} placeholder="Ej. Contraste yodado, Ibuprofeno" />
            </div>
            <button type="submit" disabled={loading} className="btn-primary" style={{ padding: '0.78rem 1.2rem' }}>
              <Sparkles size={15} />
              {loading ? 'Analizando...' : 'Analizar interacciones'}
            </button>
          </form>
        )}

        {tool === 'triage' && (
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
            <div style={{ maxWidth: '560px' }}>
              <strong style={{ fontSize: '0.96rem', color: '#0F172A' }}>Priorización inteligente de tu cola clínica</strong>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: '#64748B' }}>
                El asistente IA revisa órdenes pendientes, alertas y tiempos de espera para sugerir qué casos atender primero.
              </p>
            </div>
            <button type="button" disabled={loading} onClick={runTriage} className="btn-primary" style={{ padding: '0.75rem 1.3rem' }}>
              <Activity size={16} />
              {loading ? 'Evaluando cola...' : 'Ejecutar triaje IA'}
            </button>
          </div>
        )}

        {/* Respuesta estructurada de la IA */}
        {output && (
          <div
            className="higea-card-swap"
            style={{
              marginTop: '1.35rem',
              padding: '1.35rem',
              borderRadius: '18px',
              background: 'linear-gradient(145deg, #0F172A 0%, #10323a 100%)',
              color: '#F8FAFC',
              border: '1px solid rgba(94, 234, 212, 0.22)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.76rem', fontWeight: 600, color: '#5EEAD4', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                <Sparkles size={14} />
                Respuesta del Asistente IA (auditada)
              </span>
              {output.data.provider && (
                <span style={{ fontSize: '0.72rem', color: 'rgba(204, 251, 241, 0.65)' }}>
                  Motor: {output.data.provider}
                </span>
              )}
            </div>

            <p style={{ margin: 0, fontSize: '0.9rem', color: 'rgba(248, 250, 252, 0.9)', lineHeight: 1.65, whiteSpace: 'pre-line' }}>
              {output.data.answer || output.data.summary || output.data.recommendation || 'Análisis completado.'}
            </p>

            {/* Fuentes citadas (RAG) */}
            {Array.isArray(output.data.sources) && output.data.sources.length > 0 && (
              <div style={{ marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px solid rgba(248, 250, 252, 0.1)' }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#5EEAD4', marginBottom: '0.45rem' }}>
                  Documentos clínicos citados:
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                  {output.data.sources.map((src, i) => (
                    <span key={i} style={{ fontSize: '0.76rem', padding: '0.28rem 0.68rem', borderRadius: '999px', backgroundColor: 'rgba(20, 184, 166, 0.16)', color: '#CCFBF1' }}>
                      {src.title || src.source || `Documento #${i + 1}`}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Alertas (Interacciones / Triaje) */}
            {Array.isArray(output.data.alerts) && output.data.alerts.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginTop: '1rem' }}>
                {output.data.alerts.map((al, i) => (
                  <div key={i} style={{ padding: '0.7rem 0.9rem', borderRadius: '12px', backgroundColor: 'rgba(245, 158, 11, 0.14)', border: '1px solid rgba(245, 158, 11, 0.35)', fontSize: '0.83rem', color: '#FDE68A', display: 'flex', gap: '0.5rem' }}>
                    <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                    <span>
                      <strong>{al.pair || al.title || al.severity || 'Alerta'}:</strong> {al.message || al.detail || al.action}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {Array.isArray(output.data.prioritized_items) && output.data.prioritized_items.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginTop: '1rem' }}>
                {output.data.prioritized_items.map((item, i) => (
                  <div key={i} style={{ padding: '0.65rem 0.85rem', borderRadius: '12px', backgroundColor: 'rgba(248, 250, 252, 0.06)', fontSize: '0.83rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <CheckCircle2 size={15} color="#5EEAD4" />
                    <span>
                      <strong>{item.title || item.order || `Caso ${i + 1}`}</strong> — {item.recommended_action || item.priority || item.reason}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Biblioteca de protocolos clínicos */}
      <div className="higea-card" style={{ padding: '1.35rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 600, color: '#0F172A' }}>
              Biblioteca de Guías y Protocolos ({documents.length})
            </h3>
            <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: '#64748B' }}>
              Documentos de referencia utilizados por el asistente IA en tus consultas.
            </p>
          </div>
          <button type="button" onClick={() => setShowNewDoc((p) => !p)} className="btn-ghost-light" style={{ padding: '0.5rem 0.9rem', fontSize: '0.8rem' }}>
            <Plus size={15} /> Agregar protocolo
          </button>
        </div>

        {showNewDoc && (
          <form onSubmit={handleSaveDoc} className="higea-card-swap" style={{ padding: '1rem', borderRadius: '14px', backgroundColor: '#F8FAFC', border: '1px solid rgba(13, 148, 136, 0.2)', display: 'grid', gap: '0.7rem', marginBottom: '1rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.65rem' }}>
              <input className="higea-input" placeholder="Título del protocolo" value={docForm.title} onChange={(e) => setDocForm({ ...docForm, title: e.target.value })} required />
              <select className="higea-input" value={docForm.category} onChange={(e) => setDocForm({ ...docForm, category: e.target.value })}>
                <option value="radiology">Radiología</option>
                <option value="pharmacology">Farmacología</option>
                <option value="laboratory">Laboratorio</option>
                <option value="triage">Triaje</option>
                <option value="governance">Gobernanza / Ley 8968</option>
                <option value="general">General</option>
              </select>
              <input className="higea-input" placeholder="Fuente (ej. Guía institucional CR)" value={docForm.source} onChange={(e) => setDocForm({ ...docForm, source: e.target.value })} />
            </div>
            <textarea rows={3} className="higea-input" placeholder="Contenido del protocolo clínico (mínimo 20 caracteres)..." value={docForm.content} onChange={(e) => setDocForm({ ...docForm, content: e.target.value })} required />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
              <button type="button" className="btn-ghost-light" onClick={() => setShowNewDoc(false)} style={{ padding: '0.48rem 0.9rem', fontSize: '0.8rem' }}>Cancelar</button>
              <button type="submit" disabled={savingDoc} className="btn-primary" style={{ padding: '0.48rem 1rem', fontSize: '0.8rem' }}>
                {savingDoc ? 'Guardando...' : 'Guardar protocolo'}
              </button>
            </div>
          </form>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.8rem' }}>
          {documents.map((doc) => (
            <div key={doc.id} style={{ padding: '0.95rem', borderRadius: '14px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.07)' }}>
              <span style={{ fontSize: '0.68rem', fontWeight: 600, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                {doc.category} {doc.source ? `· ${doc.source}` : ''}
              </span>
              <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0F172A', marginTop: '0.2rem' }}>{doc.title}</div>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.79rem', color: '#475569', lineHeight: 1.5, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                {doc.content}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
