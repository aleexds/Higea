import React, { useState } from 'react';
import { ClipboardCheck, Sparkles, Save, CheckCircle2, AlertCircle, Mic, MicOff, Trash2 } from 'lucide-react';
import { clinicalApi } from '../../../services/clinicalApi';
import { useVoiceDictation } from '../../../hooks/useVoiceDictation';

const MODALITIES_CATALOG = [
  'Terapia Manual',
  'Electroterapia TENS',
  'Ultrasonido Terapéutico',
  'Termoterapia',
  'Crioterapia',
  'Cinesiterapia Activa',
  'Reeducación de Marcha',
  'Vendaje Neuromuscular',
  'Punción Seca',
];

const FUNCTIONAL_SCALES = ['WOMAC', 'DASH', 'Oswestry ODI', 'LEFS'];

export default function PhysioSoapPanel({
  patients = [],
  selectedPatientId,
  onSelectPatient,
  physioRecord,
  onSaveRecord,
  saving = false,
}) {
  const notes = physioRecord?.soap_notes || [];
  const [subjective, setSubjective] = useState('');
  const [objective, setObjective] = useState('');
  const [assessment, setAssessment] = useState('');
  const [plan, setPlan] = useState('');
  const [modalities, setModalities] = useState(['Terapia Manual', 'Cinesiterapia Activa']);
  const [hepAdherence, setHepAdherence] = useState(85);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const voice = useVoiceDictation({ lang: 'es-CR' });

  const formatTimer = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const toggleModality = (mod) => {
    setModalities((prev) => (prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]));
  };

  const handleAiSoap = async (useVoiceDictationText = false) => {
    if (!selectedPatientId || !physioRecord) return;
    if (voice.isListening) voice.stop();
    const combinedNotes = [
      useVoiceDictationText ? voice.transcript.trim() : '',
      !useVoiceDictationText && voice.transcript.trim() ? voice.transcript.trim() : '',
      subjective.trim(),
    ]
      .filter(Boolean)
      .join(' | ');

    if (useVoiceDictationText && !voice.transcript.trim()) {
      setFeedback({ type: 'error', text: 'Primero dicta o escribe tus observaciones en el cuadro de dictado por voz.' });
      return;
    }

    setGeneratingAi(true);
    setFeedback(null);
    try {
      const latestRom = physioRecord.rom_records?.[physioRecord.rom_records.length - 1] || null;
      const res = await clinicalApi.runPhysioSoapAssistant({
        patient_id: Number(selectedPatientId),
        diagnosis: physioRecord.primary_diagnosis || '',
        eva_rest: physioRecord.eva_rest ?? 0,
        eva_load: physioRecord.eva_load ?? 0,
        latest_rom: latestRom,
        modalities,
        hep_adherence: hepAdherence,
        therapist_notes: combinedNotes,
      });
      const out = res?.data?.data || res?.data || {};
      if (out.subjective) setSubjective(out.subjective);
      if (out.objective) setObjective(out.objective);
      if (out.assessment) setAssessment(out.assessment);
      if (out.plan) setPlan(out.plan);
      setFeedback({
        type: 'success',
        text: useVoiceDictationText
          ? `Dictado estructurado en nota SOAP con IA (${out.ai_model || 'DeepSeek'}). Revísalo y haz clic en «Guardar Sesión SOAP en Expediente».`
          : `Borrador SOAP redactado con IA (${out.ai_model || 'DeepSeek'}). Revísalo antes de archivar la sesión.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo generar la nota SOAP con IA.' });
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleSaveSoap = async (e) => {
    e.preventDefault();
    if (!physioRecord || (!subjective.trim() && !objective.trim())) {
      setFeedback({ type: 'error', text: 'Completa al menos el campo Subjetivo u Objetivo antes de guardar la sesión.' });
      return;
    }
    const nextSessionNum = (Number(physioRecord.sessions_completed) || 0) + 1;
    const entry = {
      id: `soap-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      session_number: nextSessionNum,
      subjective: subjective.trim(),
      objective: objective.trim(),
      assessment: assessment.trim(),
      plan: plan.trim(),
      modalities,
      hep_adherence_pct: Number(hepAdherence),
    };
    const ok = await onSaveRecord(
      {
        ...physioRecord,
        sessions_completed: nextSessionNum,
        soap_notes: [entry, ...notes],
      },
      true
    );
    if (ok) {
      setSubjective('');
      setObjective('');
      setAssessment('');
      setPlan('');
      setFeedback({ type: 'success', text: `Sesión #${nextSessionNum} archivada en el expediente de Fisioterapia.` });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Barra superior: paciente + escala funcional regional */}
      <div className="higea-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label htmlFor="physio-soap-patient" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
            Paciente activo:
          </label>
          <select
            id="physio-soap-patient"
            value={selectedPatientId || ''}
            onChange={(e) => onSelectPatient(Number(e.target.value))}
            className="higea-input"
            style={{ width: 'auto', minWidth: '240px', padding: '0.48rem 0.85rem', fontSize: '0.84rem' }}
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.user?.full_name || `Paciente #${p.id}`}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <select
            value={physioRecord?.functional_scale_name || 'WOMAC'}
            onChange={(e) => onSaveRecord({ ...physioRecord, functional_scale_name: e.target.value }, true)}
            className="higea-input"
            style={{ width: 'auto', padding: '0.42rem 0.72rem', fontSize: '0.8rem' }}
          >
            {FUNCTIONAL_SCALES.map((sc) => <option key={sc} value={sc}>Escala {sc}</option>)}
          </select>
          <input
            type="number"
            min={0}
            max={100}
            value={physioRecord?.functional_score ?? 0}
            onChange={(e) => onSaveRecord({ ...physioRecord, functional_score: Number(e.target.value) }, true)}
            className="higea-input"
            style={{ width: '78px', padding: '0.42rem 0.65rem', fontSize: '0.8rem' }}
          />
          <span style={{ fontSize: '0.76rem', color: '#64748B', fontWeight: 600 }}>/ 100 pts</span>
        </div>
      </div>

      {feedback && (
        <div role="status" style={{ padding: '0.8rem 1rem', borderRadius: '13px', backgroundColor: feedback.type === 'error' ? 'rgba(239,68,68,0.08)' : 'rgba(13,148,136,0.1)', border: feedback.type === 'error' ? '1px solid rgba(239,68,68,0.25)' : '1px solid rgba(13,148,136,0.24)', color: feedback.type === 'error' ? '#B91C1C' : '#0F766E', fontSize: '0.83rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        {/* Formulario nueva nota SOAP */}
        <form onSubmit={handleSaveSoap} className="higea-card" style={{ padding: '1.3rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
              <ClipboardCheck size={18} color="#0D9488" />
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: 600, color: '#0F172A' }}>
                Nueva Nota Clínica SOAP · Sesión #{(physioRecord?.sessions_completed || 0) + 1}
              </h3>
            </div>
            <button type="button" disabled={generatingAi || !physioRecord} onClick={() => handleAiSoap(false)} className="btn-ghost-light" style={{ padding: '0.42rem 0.85rem', fontSize: '0.78rem' }}>
              <Sparkles size={14} />
              {generatingAi ? 'Redactando...' : 'Autocompletar con IA'}
            </button>
          </div>

          {/* Dictado por Voz en Tiempo Real (Manos Libres en Camilla) */}
          <div
            style={{
              padding: '0.9rem 1rem',
              borderRadius: '13px',
              backgroundColor: voice.isListening ? 'rgba(239, 68, 68, 0.05)' : '#F4FAF9',
              border: voice.isListening ? '1.5px solid rgba(239, 68, 68, 0.35)' : '1px solid rgba(13, 148, 136, 0.22)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.6rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <span
                  style={{
                    width: '9px',
                    height: '9px',
                    borderRadius: '999px',
                    backgroundColor: voice.isListening ? '#EF4444' : '#0D9488',
                    boxShadow: voice.isListening ? '0 0 10px #EF4444' : 'none',
                  }}
                />
                <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0F172A' }}>
                  Dictado por Voz en Tiempo Real {voice.isListening ? `· Grabando ${formatTimer(voice.elapsedSec)}` : '· Manos Libres'}
                </span>
              </div>

              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={voice.isListening ? voice.stop : voice.start}
                  className={voice.isListening ? 'btn-ghost-light' : 'btn-primary'}
                  style={{
                    padding: '0.4rem 0.82rem',
                    fontSize: '0.76rem',
                    ...(voice.isListening ? { color: '#B91C1C', borderColor: 'rgba(239,68,68,0.35)' } : {}),
                  }}
                >
                  {voice.isListening ? <MicOff size={14} /> : <Mic size={14} />}
                  {voice.isListening ? 'Detener micrófono' : 'Dictar por voz'}
                </button>
                <button
                  type="button"
                  disabled={generatingAi || !physioRecord || !voice.transcript.trim()}
                  onClick={() => handleAiSoap(true)}
                  className="btn-ghost-light"
                  style={{ padding: '0.4rem 0.82rem', fontSize: '0.76rem', color: '#0F766E', borderColor: 'rgba(13,148,136,0.32)' }}
                >
                  <Sparkles size={13} />
                  {generatingAi ? 'Estructurando...' : 'Estructurar en S-O-A-P'}
                </button>
                {voice.transcript && (
                  <button
                    type="button"
                    onClick={voice.reset}
                    className="btn-ghost-light"
                    style={{ padding: '0.4rem 0.55rem', color: '#64748B' }}
                    title="Limpiar dictado"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            </div>

            <textarea
              rows={2}
              value={voice.interimText ? `${voice.transcript}${voice.transcript ? ' ' : ''}${voice.interimText}` : voice.transcript}
              onChange={(e) => voice.setTranscript(e.target.value)}
              placeholder='Habla libremente durante la consulta (ej. "Paciente refiere menos dolor en hombro derecho, EVA bajó a 2, logramos 145 grados de flexión con terapia manual y TENS, continuar ejercicios en casa...") y luego presiona «Estructurar en S-O-A-P».'
              className="higea-input"
              style={{ padding: '0.52rem 0.78rem', fontSize: '0.8rem', backgroundColor: '#FFFFFF', resize: 'vertical', lineHeight: 1.5 }}
            />

            {voice.error && (
              <div style={{ fontSize: '0.75rem', color: '#B91C1C', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <AlertCircle size={13} /> {voice.error}
              </div>
            )}
          </div>

          {/* Modalidades aplicadas */}
          <div>
            <div style={{ fontSize: '0.76rem', fontWeight: 600, color: '#334155', marginBottom: '0.35rem' }}>
              Agentes físicos y técnicas aplicadas hoy
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              {MODALITIES_CATALOG.map((mod) => {
                const active = modalities.includes(mod);
                return (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => toggleModality(mod)}
                    style={{
                      padding: '0.28rem 0.65rem',
                      borderRadius: '999px',
                      fontSize: '0.73rem',
                      fontWeight: 600,
                      border: active ? '1px solid #0D9488' : '1px solid rgba(15,23,42,0.1)',
                      backgroundColor: active ? '#0D9488' : '#F8FAFC',
                      color: active ? '#FFFFFF' : '#475569',
                    }}
                  >
                    {mod}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>
              <span>Adherencia a ejercicios en casa (HEP)</span>
              <strong style={{ color: '#0D9488' }}>{hepAdherence}%</strong>
            </div>
            <input type="range" min={0} max={100} step={5} value={hepAdherence} onChange={(e) => setHepAdherence(Number(e.target.value))} style={{ width: '100%', accentColor: '#0D9488' }} />
          </div>

          {[
            { label: 'S — Subjetivo (síntomas referidos y evolución funcional)', val: subjective, set: setSubjective, ph: 'Ej. Paciente refiere menor rigidez matutina y buena tolerancia a la marcha...' },
            { label: 'O — Objetivo (ROM, EVA, Daniels y técnicas aplicadas)', val: objective, set: setObjective, ph: 'Ej. AROM 128°, PROM 134°, fuerza 4/5, aplicado TENS y terapia manual...' },
            { label: 'A — Análisis Clínico (razonamiento y progreso)', val: assessment, set: setAssessment, ph: 'Ej. Evolución favorable con ganancia de rango y control analgésico...' },
            { label: 'P — Plan y Progresión (próxima sesión y HEP)', val: plan, set: setPlan, ph: 'Ej. Progresar fortalecimiento excéntrico y reevaluar en sesión siguiente...' },
          ].map((f) => (
            <div key={f.label}>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.28rem' }}>
                {f.label}
              </label>
              <textarea
                rows={2}
                value={f.val}
                onChange={(e) => f.set(e.target.value)}
                placeholder={f.ph}
                className="higea-input"
                style={{ padding: '0.58rem 0.8rem', fontSize: '0.83rem', resize: 'vertical', lineHeight: 1.55 }}
              />
            </div>
          ))}

          <button type="submit" disabled={saving || !physioRecord} className="btn-primary" style={{ padding: '0.72rem 1.25rem', fontSize: '0.84rem' }}>
            <Save size={15} />
            {saving ? 'Archivando...' : 'Guardar Sesión SOAP en Expediente'}
          </button>
        </form>

        {/* Historial de sesiones SOAP */}
        <div className="higea-card" style={{ padding: '1.3rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: 600, color: '#0F172A' }}>
            Historial de Sesiones SOAP ({notes.length})
          </h3>

          {notes.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748B' }}>Aún no hay sesiones SOAP registradas.</p>
          ) : (
            notes.map((n) => (
              <article
                key={n.id}
                style={{
                  padding: '1rem 1.1rem',
                  borderRadius: '14px',
                  backgroundColor: '#F8FAFC',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#0D9488' }}>
                    Sesión #{n.session_number} · {n.date}
                  </span>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#0F766E', backgroundColor: 'rgba(13,148,136,0.1)', padding: '0.16rem 0.55rem', borderRadius: '999px' }}>
                    Adherencia HEP: {n.hep_adherence_pct ?? 80}%
                  </span>
                </div>
                {n.subjective && <div style={{ fontSize: '0.8rem', color: '#1E293B', lineHeight: 1.5 }}><strong>S:</strong> {n.subjective}</div>}
                {n.objective && <div style={{ fontSize: '0.8rem', color: '#1E293B', lineHeight: 1.5 }}><strong>O:</strong> {n.objective}</div>}
                {n.assessment && <div style={{ fontSize: '0.8rem', color: '#1E293B', lineHeight: 1.5 }}><strong>A:</strong> {n.assessment}</div>}
                {n.plan && <div style={{ fontSize: '0.8rem', color: '#1E293B', lineHeight: 1.5 }}><strong>P:</strong> {n.plan}</div>}
                {Array.isArray(n.modalities) && n.modalities.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', marginTop: '0.2rem' }}>
                    {n.modalities.map((m) => (
                      <span key={m} style={{ fontSize: '0.68rem', fontWeight: 600, padding: '0.14rem 0.48rem', borderRadius: '999px', backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', color: '#475569' }}>
                        {m}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
