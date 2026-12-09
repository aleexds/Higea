import React, { useMemo, useState } from 'react';
import { HeartPulse, Save, CheckCircle2, AlertCircle, Trash2, ShieldAlert, Sparkles, Mic, MicOff } from 'lucide-react';
import PhysioAnatomy3DCanvas, { BODY_MAP_ZONES } from './PhysioAnatomy3DCanvas';
import { clinicalApi } from '../../../services/clinicalApi';
import { useVoiceDictation } from '../../../hooks/useVoiceDictation';

const PAIN_QUALITIES = ['Sordo', 'Punzante', 'Rigidez / Tirantez', 'Irradiado', 'Ardor / Neuropático', 'Tensión muscular'];
const PAIN_CONTEXTS = ['En reposo', 'Con movimiento', 'Bajo carga', 'Nocturno'];

export default function PhysioBodyMap3DPanel({
  patients = [],
  selectedPatientId,
  onSelectPatient,
  physioRecord,
  onSaveRecord,
  saving = false,
}) {
  const [selectedZoneId, setSelectedZoneId] = useState('right_knee');
  const [feedback, setFeedback] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [voiceParsingBusy, setVoiceParsingBusy] = useState(false);
  const [aiValidationError, setAiValidationError] = useState(null);
  const [aiDraftPendingSave, setAiDraftPendingSave] = useState(false);

  const voice = useVoiceDictation({ lang: 'es-CR' });

  const formatTimer = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleApplyVoiceEvaToMap = async () => {
    if (!physioRecord || !selectedPatientId) return;
    if (voice.isListening) voice.stop();
    const text = voice.transcript.trim();
    if (text.length < 6) {
      setFeedback({ type: 'error', text: 'Dicta o escribe al menos una zona corporal y su nivel de dolor EVA antes de aplicar.' });
      return;
    }

    setVoiceParsingBusy(true);
    setFeedback(null);
    setAiValidationError(null);
    try {
      const res = await clinicalApi.runPhysioVoiceEva({
        patient_id: selectedPatientId,
        dictation_text: text,
        existing_pain_zones: painZones,
      });
      const data = res?.data || res || {};
      const parsedZones = Array.isArray(data.pain_zones) ? data.pain_zones : [];

      // Combinar zonas dictadas con las existentes (actualizando si ya existía la misma zona)
      const mergedMap = new Map(painZones.map((z) => [z.zone_id, z]));
      parsedZones.forEach((z) => mergedMap.set(z.zone_id, z));
      const nextZones = Array.from(mergedMap.values());

      // Solo actualiza estado local (NO guarda en MySQL hasta que el fisioterapeuta confirme)
      await onSaveRecord(
        {
          ...physioRecord,
          pain_zones: nextZones,
          eva_rest: data.eva_rest ?? physioRecord.eva_rest ?? 0,
          eva_load: data.eva_load ?? physioRecord.eva_load ?? 0,
          primary_diagnosis: data.primary_diagnosis || physioRecord.primary_diagnosis || '',
          precautions: data.precautions || physioRecord.precautions || '',
        },
        false
      );

      if (parsedZones.length > 0) {
        setSelectedZoneId(parsedZones[0].zone_id);
      }
      setAiDraftPendingSave(true);
      setFeedback({
        type: 'success',
        text: `Dictado aplicado al Mapa 3D (${parsedZones.length} zona(s) detectada(s), EVA y diagnóstico). Revisa los campos y presiona «Guardar Mapa 3D y EVA» para confirmar.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo interpretar el dictado EVA con IA.' });
    } finally {
      setVoiceParsingBusy(false);
    }
  };

  const painZones = physioRecord?.pain_zones || [];
  const activeZoneDef = useMemo(
    () => BODY_MAP_ZONES.find((z) => z.id === selectedZoneId) || BODY_MAP_ZONES[0],
    [selectedZoneId]
  );
  const activeZoneData = useMemo(
    () =>
      painZones.find((z) => z.zone_id === selectedZoneId) || {
        zone_id: activeZoneDef.id,
        label: activeZoneDef.label,
        eva: 0,
        quality: '',
        context: '',
        notes: '',
      },
    [painZones, selectedZoneId, activeZoneDef]
  );

  const completeZones = useMemo(
    () =>
      painZones.filter(
        (z) =>
          Number(z.eva) > 0 &&
          String(z.quality || '').trim().length > 0 &&
          String(z.context || '').trim().length > 0
      ),
    [painZones]
  );

  const updateZoneField = async (patch) => {
    if (!physioRecord) return;
    setAiValidationError(null);
    const nextZone = { ...activeZoneData, ...patch };
    const others = painZones.filter((z) => z.zone_id !== selectedZoneId);
    const hasContent =
      Number(nextZone.eva) > 0 ||
      String(nextZone.quality || '').trim().length > 0 ||
      String(nextZone.context || '').trim().length > 0 ||
      String(nextZone.notes || '').trim().length > 0;
    const nextList = hasContent ? [...others, nextZone] : others;
    await onSaveRecord({ ...physioRecord, pain_zones: nextList }, false);
  };

  const handleAutoFillDiagnosisWithAI = async () => {
    if (!physioRecord || !selectedPatientId) return;
    setAiValidationError(null);
    setFeedback(null);

    // Verificar campos obligatorios en la zona activa (si está parcialmente editada) o en las zonas mapeadas
    const activeStarted =
      Number(activeZoneData.eva) > 0 ||
      Boolean(String(activeZoneData.quality || '').trim()) ||
      Boolean(String(activeZoneData.context || '').trim());

    if (activeStarted) {
      const missing = [];
      if (!(Number(activeZoneData.eva) > 0)) missing.push('Intensidad de dolor en esta zona (EVA 0–10)');
      if (!String(activeZoneData.quality || '').trim()) missing.push('Cualidad del dolor');
      if (!String(activeZoneData.context || '').trim()) missing.push('Contexto de aparición');
      if (missing.length > 0) {
        setAiValidationError(
          `Completa los campos obligatorios en ${activeZoneDef.label} antes de autocompletar con IA: ${missing.join(', ')}.`
        );
        return;
      }
    }

    if (completeZones.length === 0) {
      setAiValidationError(
        'Para autocompletar con IA debes llenar obligatoriamente: Intensidad de dolor (EVA mayor a 0), Cualidad del dolor y Contexto de aparición en al menos una zona corporal.'
      );
      return;
    }

    setAiBusy(true);
    try {
      const res = await clinicalApi.runPhysioEvaDiagnosis({
        patient_id: selectedPatientId,
        pain_zones: completeZones,
        eva_rest: physioRecord?.eva_rest ?? 0,
        eva_load: physioRecord?.eva_load ?? 0,
      });
      const data = res?.data || res || {};
      // Solo rellena los campos locales; NO guarda en MySQL hasta que el fisioterapeuta confirme
      await onSaveRecord(
        {
          ...physioRecord,
          primary_diagnosis: data.primary_diagnosis || physioRecord.primary_diagnosis || '',
          precautions: data.precautions || physioRecord.precautions || '',
        },
        false
      );
      setAiDraftPendingSave(true);
      setFeedback({
        type: 'success',
        text: 'Diagnóstico y precauciones autocompletados por IA. Revísalos y haz clic en «Guardar Mapa 3D y EVA» para confirmar y guardar.',
      });
    } catch (err) {
      setAiValidationError(err?.message || 'No se pudo generar el diagnóstico y las precauciones con IA.');
    } finally {
      setAiBusy(false);
    }
  };

  const handleSaveAll = async () => {
    if (!physioRecord) return;
    setFeedback(null);
    setAiValidationError(null);
    const ok = await onSaveRecord(physioRecord, true);
    if (ok) setAiDraftPendingSave(false);
    setFeedback(
      ok
        ? { type: 'success', text: 'Mapa corporal 3D, escala EVA y diagnóstico guardados en MySQL.' }
        : { type: 'error', text: 'No se pudo guardar el mapa corporal.' }
    );
  };

  const removeZone = async (zid) => {
    if (!physioRecord) return;
    const nextList = painZones.filter((z) => z.zone_id !== zid);
    await onSaveRecord({ ...physioRecord, pain_zones: nextList }, true);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Selector de paciente + Diagnóstico principal */}
      <div className="higea-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label htmlFor="physio-bm-patient" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
            Paciente activo:
          </label>
          <select
            id="physio-bm-patient"
            value={selectedPatientId || ''}
            onChange={(e) => onSelectPatient(Number(e.target.value))}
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

        <button type="button" disabled={saving || !physioRecord} onClick={handleSaveAll} className="btn-primary" style={{ padding: '0.58rem 1.15rem', fontSize: '0.82rem' }}>
          <Save size={15} />
          {saving ? 'Guardando...' : 'Guardar Mapa 3D y EVA'}
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          style={{
            padding: '0.8rem 1rem',
            borderRadius: '13px',
            backgroundColor: feedback.type === 'error' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(13, 148, 136, 0.1)',
            border: feedback.type === 'error' ? '1px solid rgba(239, 68, 68, 0.25)' : '1px solid rgba(13, 148, 136, 0.24)',
            color: feedback.type === 'error' ? '#B91C1C' : '#0F766E',
            fontSize: '0.83rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Barra de Dictado por Voz en Tiempo Real para Evaluación EVA y Mapa 3D */}
      <div
        className="higea-card"
        style={{
          padding: '0.95rem 1.15rem',
          backgroundColor: voice.isListening ? 'rgba(239, 68, 68, 0.04)' : '#FFFFFF',
          borderColor: voice.isListening ? 'rgba(239, 68, 68, 0.35)' : 'rgba(13, 148, 136, 0.22)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.6rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.55rem' }}>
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
            <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
              Dictado por Voz para Evaluación EVA y Mapa Corporal 3D {voice.isListening ? `· Grabando ${formatTimer(voice.elapsedSec)}` : ''}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={voice.isListening ? voice.stop : voice.start}
              className={voice.isListening ? 'btn-ghost-light' : 'btn-primary'}
              style={{
                padding: '0.42rem 0.88rem',
                fontSize: '0.77rem',
                ...(voice.isListening ? { color: '#B91C1C', borderColor: 'rgba(239,68,68,0.35)' } : {}),
              }}
            >
              {voice.isListening ? <MicOff size={14} /> : <Mic size={14} />}
              {voice.isListening ? 'Detener micrófono' : 'Dictar evaluación EVA'}
            </button>
            <button
              type="button"
              disabled={voiceParsingBusy || !physioRecord || !voice.transcript.trim()}
              onClick={handleApplyVoiceEvaToMap}
              className="btn-ghost-light"
              style={{ padding: '0.42rem 0.88rem', fontSize: '0.77rem', color: '#0F766E', borderColor: 'rgba(13,148,136,0.34)' }}
            >
              <Sparkles size={14} />
              {voiceParsingBusy ? 'Mapeando en 3D...' : 'Aplicar dictado al Mapa 3D'}
            </button>
            {voice.transcript && (
              <button
                type="button"
                onClick={voice.reset}
                className="btn-ghost-light"
                style={{ padding: '0.42rem 0.58rem', color: '#64748B' }}
                title="Limpiar dictado"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>

        <input
          type="text"
          value={voice.interimText ? `${voice.transcript}${voice.transcript ? ' ' : ''}${voice.interimText}` : voice.transcript}
          onChange={(e) => voice.setTranscript(e.target.value)}
          placeholder='Dicta o escribe hallazgos (ej. "Dolor punzante en hombro derecho EVA 5 con movimiento y tensión muscular en columna lumbar EVA 3 bajo carga, EVA en reposo 1") y presiona «Aplicar dictado al Mapa 3D».'
          className="higea-input"
          style={{ padding: '0.54rem 0.82rem', fontSize: '0.81rem' }}
        />

        {voice.error && (
          <div style={{ fontSize: '0.75rem', color: '#B91C1C', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <AlertCircle size={13} /> {voice.error}
          </div>
        )}
      </div>

      {/* Grid principal: Modelo 3D interactivo + Panel de evaluación EVA */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        <PhysioAnatomy3DCanvas
          mode="bodymap"
          painZones={painZones}
          selectedZoneId={selectedZoneId}
          onSelectZone={setSelectedZoneId}
          height={490}
          title="MAPA CORPORAL 3D INTERACTIVO · DOLOR EVA"
        />

        <div className="higea-card" style={{ padding: '1.3rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
            <div>
              <span style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#0D9488' }}>
                Zona Anatómica Seleccionada
              </span>
              <h3 style={{ margin: '0.15rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.15rem', fontWeight: 600, color: '#0F172A' }}>
                {activeZoneDef.label}
              </h3>
            </div>
            <span
              style={{
                padding: '0.32rem 0.72rem',
                borderRadius: '999px',
                fontSize: '0.82rem',
                fontWeight: 700,
                backgroundColor: activeZoneData.eva >= 7 ? 'rgba(239,68,68,0.14)' : activeZoneData.eva >= 4 ? 'rgba(245,158,11,0.16)' : 'rgba(13,148,136,0.12)',
                color: activeZoneData.eva >= 7 ? '#B91C1C' : activeZoneData.eva >= 4 ? '#B45309' : '#0F766E',
              }}
            >
              EVA {activeZoneData.eva} / 10
            </span>
          </div>

          {/* Selector rápido de zona */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
            {BODY_MAP_ZONES.map((z) => {
              const zd = painZones.find((p) => p.zone_id === z.id);
              const isSel = z.id === selectedZoneId;
              return (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => setSelectedZoneId(z.id)}
                  style={{
                    padding: '0.28rem 0.62rem',
                    borderRadius: '999px',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    border: isSel ? '1.5px solid #0D9488' : '1px solid rgba(15,23,42,0.1)',
                    backgroundColor: isSel ? '#0D9488' : zd?.eva > 0 ? 'rgba(245, 158, 11, 0.14)' : '#F8FAFC',
                    color: isSel ? '#FFFFFF' : zd?.eva > 0 ? '#92400E' : '#475569',
                  }}
                >
                  {z.label}{zd?.eva > 0 ? ` (${zd.eva})` : ''}
                </button>
              );
            })}
          </div>

          {/* Slider EVA de la zona */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.35rem' }}>
              <span>
                Intensidad de dolor en esta zona (EVA 0–10) <span style={{ color: '#DC2626' }}>*</span>
              </span>
              <span style={{ color: '#0D9488' }}>{activeZoneData.eva} / 10</span>
            </div>
            <input
              type="range"
              min={0}
              max={10}
              value={activeZoneData.eva}
              onChange={(e) => updateZoneField({ eva: Number(e.target.value) })}
              style={{ width: '100%', accentColor: '#0D9488' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                Cualidad del dolor <span style={{ color: '#DC2626' }}>*</span>
              </label>
              <select
                value={activeZoneData.quality || ''}
                onChange={(e) => updateZoneField({ quality: e.target.value })}
                className="higea-input"
                style={{ padding: '0.52rem 0.75rem', fontSize: '0.82rem' }}
              >
                <option value="">Seleccionar cualidad...</option>
                {PAIN_QUALITIES.map((q) => <option key={q} value={q}>{q}</option>)}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
                Contexto de aparición <span style={{ color: '#DC2626' }}>*</span>
              </label>
              <select
                value={activeZoneData.context || ''}
                onChange={(e) => updateZoneField({ context: e.target.value })}
                className="higea-input"
                style={{ padding: '0.52rem 0.75rem', fontSize: '0.82rem' }}
              >
                <option value="">Seleccionar contexto...</option>
                {PAIN_CONTEXTS.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.3rem' }}>
              Observaciones palpatorias / irradiación
            </label>
            <input
              type="text"
              value={activeZoneData.notes || ''}
              onChange={(e) => updateZoneField({ notes: e.target.value })}
              placeholder="Ej. Punto gatillo en banda tensa, dolor al final de la flexión..."
              className="higea-input"
              style={{ padding: '0.58rem 0.8rem', fontSize: '0.83rem' }}
            />
          </div>

          {/* EVA Global (Reposo vs Bajo Carga) + Diagnóstico + Precauciones */}
          <div style={{ borderTop: '1px solid rgba(15, 23, 42, 0.08)', paddingTop: '0.95rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>
                  <span>EVA Global en Reposo</span>
                  <strong>{physioRecord?.eva_rest ?? 0}/10</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={physioRecord?.eva_rest ?? 0}
                  onChange={(e) => onSaveRecord({ ...physioRecord, eva_rest: Number(e.target.value) }, false)}
                  style={{ width: '100%', accentColor: '#0D9488' }}
                />
              </div>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', fontWeight: 600, color: '#334155' }}>
                  <span>EVA Global Bajo Carga</span>
                  <strong>{physioRecord?.eva_load ?? 0}/10</strong>
                </div>
                <input
                  type="range"
                  min={0}
                  max={10}
                  value={physioRecord?.eva_load ?? 0}
                  onChange={(e) => onSaveRecord({ ...physioRecord, eva_load: Number(e.target.value) }, false)}
                  style={{ width: '100%', accentColor: '#F59E0B' }}
                />
              </div>
            </div>

            {/* Botón IA para autocompletar Diagnóstico y Precauciones sin guardar */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.6rem',
                padding: '0.72rem 0.88rem',
                borderRadius: '12px',
                backgroundColor: '#F4FAF9',
                border: '1px solid rgba(13, 148, 136, 0.22)',
              }}
            >
              <div style={{ fontSize: '0.74rem', color: '#334155', lineHeight: 1.4, flex: '1 1 200px' }}>
                <strong style={{ color: '#0F766E', display: 'block' }}>Asistente IA de Diagnóstico y Precauciones</strong>
                Requiere los 3 campos marcados con <span style={{ color: '#DC2626', fontWeight: 700 }}>*</span>. Completa el borrador sin guardar automáticamente.
              </div>
              <button
                type="button"
                disabled={aiBusy || !physioRecord}
                onClick={handleAutoFillDiagnosisWithAI}
                className="btn-primary"
                style={{ padding: '0.48rem 0.92rem', fontSize: '0.77rem', whiteSpace: 'nowrap' }}
              >
                <Sparkles size={14} />
                {aiBusy ? 'Generando con IA...' : 'Autocompletar con IA'}
              </button>
            </div>

            {aiValidationError && (
              <div
                role="alert"
                style={{
                  padding: '0.65rem 0.85rem',
                  borderRadius: '11px',
                  backgroundColor: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.28)',
                  color: '#B91C1C',
                  fontSize: '0.77rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                }}
              >
                <AlertCircle size={15} style={{ flexShrink: 0 }} />
                <span>{aiValidationError}</span>
              </div>
            )}

            {aiDraftPendingSave && (
              <div
                style={{
                  padding: '0.55rem 0.8rem',
                  borderRadius: '10px',
                  backgroundColor: 'rgba(245, 158, 11, 0.12)',
                  border: '1px solid rgba(245, 158, 11, 0.3)',
                  color: '#92400E',
                  fontSize: '0.75rem',
                  fontWeight: 600,
                }}
              >
                Borrador generado por IA pendiente de confirmación: revisa ambos campos y presiona «Guardar Mapa 3D y EVA».
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.28rem' }}>
                Diagnóstico fisioterapéutico principal
              </label>
              <input
                type="text"
                value={physioRecord?.primary_diagnosis || ''}
                onChange={(e) => onSaveRecord({ ...physioRecord, primary_diagnosis: e.target.value }, false)}
                placeholder="Completa manualmente o usa «Autocompletar con IA»..."
                className="higea-input"
                style={{ padding: '0.56rem 0.8rem', fontSize: '0.83rem' }}
              />
            </div>

            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.78rem', fontWeight: 600, color: '#B45309', marginBottom: '0.28rem' }}>
                <ShieldAlert size={14} /> Precauciones y banderas rojas
              </label>
              <textarea
                rows={2}
                value={physioRecord?.precautions || ''}
                onChange={(e) => onSaveRecord({ ...physioRecord, precautions: e.target.value }, false)}
                placeholder="Banderas rojas, límites de carga o precauciones cardiopulmonares..."
                className="higea-input"
                style={{ padding: '0.56rem 0.8rem', fontSize: '0.82rem', resize: 'vertical' }}
              />
            </div>
          </div>

          {/* Lista de zonas activas registradas */}
          {painZones.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <HeartPulse size={14} color="#0D9488" /> Zonas activas mapeadas ({painZones.length})
              </div>
              {painZones.map((z) => (
                <div
                  key={z.zone_id}
                  style={{
                    padding: '0.58rem 0.78rem',
                    borderRadius: '11px',
                    backgroundColor: '#F8FAFC',
                    border: '1px solid rgba(15, 23, 42, 0.08)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.5rem',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedZoneId(z.zone_id)}
                    style={{ border: 'none', background: 'transparent', textAlign: 'left', padding: 0, flex: 1 }}
                  >
                    <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#0F172A' }}>
                      {z.label} · EVA {z.eva}/10
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
                      {z.quality} · {z.context}{z.notes ? ` — ${z.notes}` : ''}
                    </div>
                  </button>
                  <button
                    type="button"
                    aria-label={`Quitar ${z.label}`}
                    onClick={() => removeZone(z.zone_id)}
                    style={{ border: 'none', background: 'transparent', color: '#94A3B8', padding: '0.25rem' }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
