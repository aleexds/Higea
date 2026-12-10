import React, { useState } from 'react';
import {
  Mic,
  MicOff,
  Sparkles,
  Save,
  Trash2,
  CheckCircle2,
  AlertCircle,
  FileText,
  ClipboardCheck,
  Radio,
  Pill,
  FlaskConical,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import { useVoiceDictation } from '../../../hooks/useVoiceDictation';
import { clinicalApi } from '../../../services/clinicalApi';

export default function GeneralMedSoapPanel({
  patients = [],
  selectedPatientId,
  onSelectPatient,
  generalRecord,
  onSaveRecord,
  saving = false,
}) {
  const consultations = generalRecord?.soap_consultations || [];
  const [subjective, setSubjective] = useState('');
  const [objective, setObjective] = useState('');
  const [assessment, setAssessment] = useState('');
  const [cie10Code, setCie10Code] = useState('');
  const [plan, setPlan] = useState('');
  const [structuring, setStructuring] = useState(false);
  const [ambientBusy, setAmbientBusy] = useState(false);
  const [ambientDraft, setAmbientDraft] = useState(null);
  const [selectedRxIdx, setSelectedRxIdx] = useState({});
  const [selectedLabIdx, setSelectedLabIdx] = useState({});
  const [approvingAll, setApprovingAll] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const voice = useVoiceDictation({ lang: 'es-CR' });

  const handleAiStructureSoap = async () => {
    if (!selectedPatientId) return;
    if (voice.isListening) voice.stop();
    const raw = voice.transcript.trim();
    if (raw.length < 6) {
      setFeedback({ type: 'error', text: 'Dicta o escribe los hallazgos de la consulta antes de estructurar con IA.' });
      return;
    }
    setStructuring(true);
    setFeedback(null);
    try {
      const res = await clinicalApi.runGeneralMedVoiceSoap({
        patient_id: selectedPatientId,
        dictation_text: raw,
        vitals: {
          systolic_bp: generalRecord?.systolic_bp,
          diastolic_bp: generalRecord?.diastolic_bp,
          heart_rate_bpm: generalRecord?.heart_rate_bpm,
          temperature_c: generalRecord?.temperature_c,
          spo2_pct: generalRecord?.spo2_pct,
        },
      });
      const out = res?.data || res || {};
      setSubjective(out.subjective || raw);
      setObjective(out.objective || '');
      setAssessment(out.assessment || '');
      setCie10Code(out.cie10_code || '');
      setPlan(out.plan || '');
      setFeedback({
        type: 'success',
        text: `Nota SOAP estructurada por Escriba IA (${out.ai_model || 'DeepSeek'}). Revisa los campos y presiona Guardar Consulta.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo estructurar la nota SOAP con IA.' });
    } finally {
      setStructuring(false);
    }
  };

  // Modo "Consulta Inteligente en Vivo": 1 dictado -> SOAP + CIE-10 + Receta validada + Órdenes de Laboratorio
  const handleRunAmbientConsult = async () => {
    if (!selectedPatientId) return;
    if (voice.isListening) voice.stop();
    const raw = voice.transcript.trim();
    if (raw.length < 6) {
      setFeedback({ type: 'error', text: 'Dicta o escribe el resumen de la consulta antes de activar la Consulta Inteligente en Vivo.' });
      return;
    }
    setAmbientBusy(true);
    setFeedback(null);
    try {
      const res = await clinicalApi.runGeneralMedAmbientConsult({
        patient_id: selectedPatientId,
        dictation_text: raw,
        vitals: {
          systolic_bp: generalRecord?.systolic_bp,
          diastolic_bp: generalRecord?.diastolic_bp,
          heart_rate_bpm: generalRecord?.heart_rate_bpm,
          temperature_c: generalRecord?.temperature_c,
          spo2_pct: generalRecord?.spo2_pct,
          blood_glucose_mg_dl: generalRecord?.blood_glucose_mg_dl,
        },
      });
      const out = res?.data || res || {};
      const soap = out.soap || {};
      setSubjective(soap.subjective || raw);
      setObjective(soap.objective || '');
      setAssessment(soap.assessment || '');
      setCie10Code(soap.cie10_code || '');
      setPlan(soap.plan || '');
      setAmbientDraft(out);

      const rxMap = {};
      (out.suggested_prescriptions || []).forEach((rx, i) => {
        rxMap[i] = rx.allergy_safe !== false;
      });
      const labMap = {};
      (out.suggested_labs || []).forEach((_, i) => {
        labMap[i] = true;
      });
      setSelectedRxIdx(rxMap);
      setSelectedLabIdx(labMap);

      setFeedback({
        type: 'success',
        text: `Consulta Inteligente en Vivo completada (${out.ai_model || 'DeepSeek'}): se generó SOAP + CIE-10 + ${(out.suggested_prescriptions || []).length} fármaco(s) validado(s) y ${(out.suggested_labs || []).length} examen(es) de laboratorio.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo procesar la Consulta Inteligente en Vivo.' });
    } finally {
      setAmbientBusy(false);
    }
  };

  // Aprobar y guardar TODO en un clic: Nota SOAP + Receta aprobada + Órdenes de Laboratorio aprobadas
  const handleApproveAllAmbient = async () => {
    if (!generalRecord || !ambientDraft) return;
    setApprovingAll(true);
    setFeedback(null);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const soapEntry = {
        id: `soap-gm-${Date.now()}`,
        date: today,
        cie10_code: cie10Code.trim() || generalRecord.cie10_code || 'Z00.0',
        subjective: subjective.trim() || ambientDraft.soap?.subjective || '',
        objective: objective.trim() || ambientDraft.soap?.objective || '',
        assessment: assessment.trim() || ambientDraft.soap?.assessment || 'Consulta de medicina general',
        plan: plan.trim() || ambientDraft.soap?.plan || '',
      };

      const approvedRx = (ambientDraft.suggested_prescriptions || [])
        .filter((_, idx) => selectedRxIdx[idx])
        .map((rx, idx) => ({
          id: `rx-amb-${Date.now()}-${idx}`,
          date: today,
          medication_name: rx.medication_name,
          dosage: rx.dosage || '',
          frequency: rx.frequency || '',
          duration: rx.duration || '',
          indication: rx.indication || '',
          safety_status: rx.allergy_safe !== false ? 'safe' : 'caution',
          safety_summary: rx.safety_note || 'Validado en Consulta Inteligente en Vivo.',
        }));

      const approvedLabs = (ambientDraft.suggested_labs || [])
        .filter((_, idx) => selectedLabIdx[idx])
        .map((lb, idx) => ({
          id: `lab-amb-${Date.now()}-${idx}`,
          date: today,
          exam_name: lb.exam_name,
          category: lb.category || 'Laboratorio',
          priority: lb.priority || 'normal',
          status: 'ordered',
          clinical_reason: lb.clinical_reason || '',
        }));

      const ok = await onSaveRecord(
        {
          ...generalRecord,
          primary_diagnosis: soapEntry.assessment || generalRecord.primary_diagnosis,
          cie10_code: soapEntry.cie10_code,
          soap_consultations: [soapEntry, ...consultations],
          prescriptions: [...approvedRx, ...(generalRecord.prescriptions || [])],
          lab_orders: [...approvedLabs, ...(generalRecord.lab_orders || [])],
        },
        true
      );

      if (ok) {
        setSubjective('');
        setObjective('');
        setAssessment('');
        setCie10Code('');
        setPlan('');
        setAmbientDraft(null);
        voice.reset();
        setFeedback({
          type: 'success',
          text: `Consulta completa archivada en MySQL: 1 nota SOAP (CIE-10 ${soapEntry.cie10_code}), ${approvedRx.length} medicamento(s) en Recetario y ${approvedLabs.length} orden(es) de laboratorio.`,
        });
      } else {
        setFeedback({ type: 'error', text: 'No se pudo guardar el paquete completo de la consulta.' });
      }
    } finally {
      setApprovingAll(false);
    }
  };

  const handleSaveSoap = async (e) => {
    e.preventDefault();
    if (!generalRecord || !subjective.trim() || !assessment.trim()) {
      setFeedback({ type: 'error', text: 'Completa al menos los campos Subjetivo (S) y Análisis/Diagnóstico (A).' });
      return;
    }
    const entry = {
      id: `soap-gm-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      cie10_code: cie10Code.trim() || generalRecord.cie10_code || 'Z00.0',
      subjective: subjective.trim(),
      objective: objective.trim(),
      assessment: assessment.trim(),
      plan: plan.trim(),
    };
    const ok = await onSaveRecord(
      {
        ...generalRecord,
        primary_diagnosis: assessment.trim() || generalRecord.primary_diagnosis,
        cie10_code: entry.cie10_code,
        soap_consultations: [entry, ...consultations],
      },
      true
    );
    if (ok) {
      setSubjective('');
      setObjective('');
      setAssessment('');
      setCie10Code('');
      setPlan('');
      setAmbientDraft(null);
      voice.reset();
      setFeedback({ type: 'success', text: 'Nota de consulta SOAP archivada correctamente en MySQL.' });
    } else {
      setFeedback({ type: 'error', text: 'No se pudo guardar la consulta SOAP.' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Selector de paciente */}
      <div className="higea-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label htmlFor="gm-soap-patient" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
            Paciente activo:
          </label>
          <select
            id="gm-soap-patient"
            value={selectedPatientId || ''}
            onChange={(e) => {
              setAmbientDraft(null);
              setFeedback(null);
              onSelectPatient(Number(e.target.value));
            }}
            className="higea-input"
            style={{ width: 'auto', minWidth: '240px', padding: '0.48rem 0.85rem', fontSize: '0.84rem' }}
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.user?.full_name || `Paciente #${p.id}`} · {p.medical_record_number || ''}
              </option>
            ))}
          </select>
        </div>
        <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#0F766E' }}>
          {consultations.length} consulta(s) SOAP registradas en expediente
        </span>
      </div>

      {/* Escriba Clínico por Voz + Modo Consulta Inteligente en Vivo */}
      <div
        className="higea-card"
        style={{
          padding: '1.15rem 1.25rem',
          borderColor: voice.isListening ? 'rgba(239,68,68,0.45)' : 'rgba(13,148,136,0.28)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
          background: voice.isListening
            ? 'linear-gradient(180deg, rgba(254,242,242,0.7) 0%, #FFFFFF 42%)'
            : 'linear-gradient(180deg, rgba(240,253,250,0.5) 0%, #FFFFFF 40%)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.55rem' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.42rem', fontSize: '0.86rem', fontWeight: 700, color: '#0F172A' }}>
              <Radio size={15} color={voice.isListening ? '#DC2626' : '#0D9488'} />
              Modo Consulta Inteligente en Vivo (1 dictado → SOAP + CIE-10 + Receta + Labs)
            </div>
            <p style={{ margin: '0.18rem 0 0', fontSize: '0.76rem', color: '#64748B' }}>
              Dicta libremente toda la consulta; la IA genera la nota SOAP, valida fármacos contra alergias del paciente y prepara órdenes de laboratorio en un clic.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={voice.isListening ? voice.stop : voice.start}
              className={voice.isListening ? 'btn-ghost-light' : 'btn-ghost-light'}
              style={{
                padding: '0.46rem 0.9rem',
                fontSize: '0.78rem',
                borderColor: voice.isListening ? 'rgba(239,68,68,0.45)' : 'rgba(13,148,136,0.35)',
                color: voice.isListening ? '#B91C1C' : '#0F766E',
                backgroundColor: voice.isListening ? '#FEF2F2' : '#FFFFFF',
              }}
            >
              {voice.isListening ? <MicOff size={14} /> : <Mic size={14} />}
              {voice.isListening ? 'Detener micrófono' : 'Dictar por voz'}
            </button>
            <button
              type="button"
              disabled={ambientBusy || structuring || !voice.transcript.trim()}
              onClick={handleRunAmbientConsult}
              className="btn-primary"
              style={{ padding: '0.46rem 1rem', fontSize: '0.79rem' }}
            >
              <Zap size={14} /> {ambientBusy ? 'Generando consulta integral...' : 'Consulta en Vivo IA (Todo en 1 clic)'}
            </button>
            <button
              type="button"
              disabled={structuring || ambientBusy || !voice.transcript.trim()}
              onClick={handleAiStructureSoap}
              className="btn-ghost-light"
              style={{ padding: '0.46rem 0.85rem', fontSize: '0.77rem' }}
            >
              <Sparkles size={13} /> {structuring ? 'Estructurando...' : 'Solo SOAP'}
            </button>
            {voice.transcript && (
              <button type="button" onClick={voice.reset} className="btn-ghost-light" style={{ padding: '0.46rem 0.56rem', color: '#64748B' }}>
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>
        <textarea
          rows={3}
          value={voice.interimText ? `${voice.transcript}${voice.transcript ? ' ' : ''}${voice.interimText}` : voice.transcript}
          onChange={(e) => voice.setTranscript(e.target.value)}
          placeholder='Dicta o escribe libremente (ej. "Paciente refiere fiebre de 38.4 y dolor de garganta de 3 días con exudado amigdalino, requiere antibiótico evitando penicilinas, acetaminofén para fiebre y solicitar hemograma completo más proteína C reactiva")...'
          className="higea-input"
          style={{ padding: '0.6rem 0.85rem', fontSize: '0.82rem', resize: 'vertical' }}
        />
      </div>

      {feedback && (
        <div
          role="status"
          style={{
            padding: '0.8rem 1rem',
            borderRadius: '13px',
            backgroundColor: feedback.type === 'error' ? 'rgba(239,68,68,0.08)' : 'rgba(13,148,136,0.1)',
            border: feedback.type === 'error' ? '1px solid rgba(239,68,68,0.25)' : '1px solid rgba(13,148,136,0.24)',
            color: feedback.type === 'error' ? '#B91C1C' : '#0F766E',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
          }}
        >
          {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Paquete Integral de Consulta Inteligente en Vivo (Receta validada + Órdenes de Laboratorio + Aprobar Todo en 1 Clic) */}
      {ambientDraft && (
        <section
          className="higea-card higea-card-swap"
          style={{
            padding: '1.2rem',
            borderColor: 'rgba(13, 148, 136, 0.35)',
            backgroundColor: '#F8FFFE',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.9rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
            <div>
              <span style={{ fontSize: '0.73rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#0D9488', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <Zap size={13} /> Paquete Generado por Consulta Inteligente en Vivo
              </span>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#1E293B' }}>
                {ambientDraft.consult_summary}
              </p>
            </div>
            <button
              type="button"
              disabled={approvingAll || saving}
              onClick={handleApproveAllAmbient}
              className="btn-primary"
              style={{ padding: '0.56rem 1.1rem', fontSize: '0.81rem', borderRadius: '11px' }}
            >
              <CheckCircle2 size={15} />
              {approvingAll ? 'Archivando todo...' : 'Aprobar y Guardar Todo (SOAP + Receta + Labs)'}
            </button>
          </div>

          {Array.isArray(ambientDraft.red_flags) && ambientDraft.red_flags.length > 0 && (
            <div style={{ padding: '0.65rem 0.85rem', borderRadius: '11px', backgroundColor: '#FEF2F2', border: '1px solid rgba(239,68,68,0.28)', color: '#991B1B', fontSize: '0.79rem', display: 'flex', gap: '0.45rem', alignItems: 'flex-start' }}>
              <ShieldAlert size={15} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
              <span><strong>Banderas rojas detectadas:</strong> {ambientDraft.red_flags.join(' · ')}</span>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '0.9rem' }}>
            {/* Borrador de Receta */}
            <div style={{ padding: '0.9rem', borderRadius: '13px', backgroundColor: '#FFFFFF', border: '1px solid rgba(15, 23, 42, 0.08)', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              <strong style={{ fontSize: '0.83rem', color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.38rem' }}>
                <Pill size={15} color="#0D9488" /> Borrador de Receta Validada ({(ambientDraft.suggested_prescriptions || []).length})
              </strong>
              {(ambientDraft.suggested_prescriptions || []).length === 0 ? (
                <span style={{ fontSize: '0.78rem', color: '#64748B' }}>Sin medicamentos sugeridos en este dictado.</span>
              ) : (
                ambientDraft.suggested_prescriptions.map((rx, idx) => (
                  <label
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.5rem',
                      padding: '0.6rem 0.7rem',
                      borderRadius: '10px',
                      backgroundColor: rx.allergy_safe === false ? '#FEF2F2' : '#F8FAFC',
                      border: rx.allergy_safe === false ? '1px solid rgba(239,68,68,0.28)' : '1px solid rgba(13,148,136,0.16)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(selectedRxIdx[idx])}
                      onChange={(e) => setSelectedRxIdx((prev) => ({ ...prev, [idx]: e.target.checked }))}
                      style={{ marginTop: '0.2rem', accentColor: '#0D9488' }}
                    />
                    <div style={{ flex: 1, fontSize: '0.78rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <strong style={{ color: '#0F172A' }}>{rx.medication_name} {rx.dosage}</strong>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            fontSize: '0.67rem',
                            fontWeight: 700,
                            padding: '0.12rem 0.48rem',
                            borderRadius: '999px',
                            backgroundColor: rx.allergy_safe === false ? '#DC2626' : 'rgba(13,148,136,0.14)',
                            color: rx.allergy_safe === false ? '#FFFFFF' : '#0F766E',
                          }}
                        >
                          {rx.allergy_safe === false ? <ShieldAlert size={11} /> : <ShieldCheck size={11} />}
                          {rx.allergy_safe === false ? 'Alerta Alergia' : 'Seguro vs. Alergias'}
                        </span>
                      </div>
                      <div style={{ color: '#475569', marginTop: '0.14rem' }}>
                        {rx.frequency} · {rx.duration} {rx.indication ? `— ${rx.indication}` : ''}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: rx.allergy_safe === false ? '#B91C1C' : '#0F766E', marginTop: '0.16rem' }}>
                        {rx.safety_note}
                      </div>
                    </div>
                  </label>
                ))
              )}
            </div>

            {/* Borrador de Órdenes de Laboratorio */}
            <div style={{ padding: '0.9rem', borderRadius: '13px', backgroundColor: '#FFFFFF', border: '1px solid rgba(15, 23, 42, 0.08)', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              <strong style={{ fontSize: '0.83rem', color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.38rem' }}>
                <FlaskConical size={15} color="#0D9488" /> Órdenes de Laboratorio Sugeridas ({(ambientDraft.suggested_labs || []).length})
              </strong>
              {(ambientDraft.suggested_labs || []).length === 0 ? (
                <span style={{ fontSize: '0.78rem', color: '#64748B' }}>Sin exámenes de laboratorio sugeridos en este dictado.</span>
              ) : (
                ambientDraft.suggested_labs.map((lb, idx) => (
                  <label
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.5rem',
                      padding: '0.6rem 0.7rem',
                      borderRadius: '10px',
                      backgroundColor: '#F8FAFC',
                      border: '1px solid rgba(13,148,136,0.16)',
                      cursor: 'pointer',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(selectedLabIdx[idx])}
                      onChange={(e) => setSelectedLabIdx((prev) => ({ ...prev, [idx]: e.target.checked }))}
                      style={{ marginTop: '0.2rem', accentColor: '#0D9488' }}
                    />
                    <div style={{ flex: 1, fontSize: '0.78rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <strong style={{ color: '#0F172A' }}>{lb.exam_name}</strong>
                        <span style={{ fontSize: '0.67rem', fontWeight: 700, padding: '0.12rem 0.48rem', borderRadius: '999px', backgroundColor: 'rgba(13,148,136,0.12)', color: '#0F766E' }}>
                          {lb.category}
                        </span>
                      </div>
                      {lb.clinical_reason && (
                        <div style={{ color: '#475569', marginTop: '0.14rem', fontSize: '0.74rem' }}>{lb.clinical_reason}</div>
                      )}
                    </div>
                  </label>
                ))
              )}
            </div>
          </div>
        </section>
      )}

      {/* Formulario SOAP + Historial */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.2rem', alignItems: 'start' }}>
        <form onSubmit={handleSaveSoap} className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.78rem' }}>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.02rem', fontWeight: 600, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <ClipboardCheck size={17} color="#0D9488" /> Nota Clínica SOAP (Medicina General)
          </h3>

          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#334155', marginBottom: '0.2rem' }}>S · Subjetivo (Síntomas y evolución)</label>
            <textarea rows={2} value={subjective} onChange={(e) => setSubjective(e.target.value)} className="higea-input" style={{ padding: '0.52rem 0.75rem', fontSize: '0.81rem' }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#334155', marginBottom: '0.2rem' }}>O · Objetivo (Signos vitales y examen físico)</label>
            <textarea rows={2} value={objective} onChange={(e) => setObjective(e.target.value)} className="higea-input" style={{ padding: '0.52rem 0.75rem', fontSize: '0.81rem' }} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.6rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#334155', marginBottom: '0.2rem' }}>A · Análisis / Impresión Diagnóstica</label>
              <input type="text" value={assessment} onChange={(e) => setAssessment(e.target.value)} className="higea-input" style={{ padding: '0.48rem 0.72rem', fontSize: '0.81rem' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#334155', marginBottom: '0.2rem' }}>CIE-10</label>
              <input type="text" value={cie10Code} onChange={(e) => setCie10Code(e.target.value)} placeholder="Ej. J06.9" className="higea-input" style={{ padding: '0.48rem 0.72rem', fontSize: '0.81rem', fontWeight: 700 }} />
            </div>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 700, color: '#334155', marginBottom: '0.2rem' }}>P · Plan Terapéutico y Seguimiento</label>
            <textarea rows={3} value={plan} onChange={(e) => setPlan(e.target.value)} className="higea-input" style={{ padding: '0.52rem 0.75rem', fontSize: '0.81rem' }} />
          </div>

          <button type="submit" disabled={saving || !generalRecord} className="btn-primary" style={{ padding: '0.66rem 1.2rem', fontSize: '0.83rem' }}>
            <Save size={15} /> {saving ? 'Guardando...' : 'Guardar Consulta SOAP en MySQL'}
          </button>
        </form>

        <div className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.02rem', fontWeight: 600, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <FileText size={17} color="#0D9488" /> Historial de Consultas ({consultations.length})
          </h3>
          {consultations.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748B' }}>Sin notas SOAP archivadas para este paciente.</p>
          ) : (
            consultations.map((c) => (
              <article key={c.id} style={{ padding: '0.9rem 1rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.08)', display: 'flex', flexDirection: 'column', gap: '0.36rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0D9488' }}>Consulta · {c.date}</span>
                  <span style={{ fontSize: '0.71rem', fontWeight: 700, color: '#0F766E', backgroundColor: 'rgba(13,148,136,0.12)', padding: '0.14rem 0.52rem', borderRadius: '999px' }}>
                    CIE-10: {c.cie10_code || 'N/D'}
                  </span>
                </div>
                <div style={{ fontSize: '0.8rem', color: '#1E293B' }}><strong>S:</strong> {c.subjective}</div>
                {c.objective && <div style={{ fontSize: '0.79rem', color: '#334155' }}><strong>O:</strong> {c.objective}</div>}
                <div style={{ fontSize: '0.8rem', color: '#0F172A' }}><strong>A:</strong> {c.assessment}</div>
                {c.plan && <div style={{ fontSize: '0.79rem', color: '#0F766E' }}><strong>P:</strong> {c.plan}</div>}
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
