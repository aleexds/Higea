import React, { useEffect, useState } from 'react';
import {
  Dumbbell,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Play,
  Square,
  ChevronLeft,
  ChevronRight,
  HeartPulse,
  Compass,
  Activity,
} from 'lucide-react';
import PhysioAnatomy3DCanvas from './PhysioAnatomy3DCanvas';
import { clinicalApi } from '../../../services/clinicalApi';

const SIDE_LABELS = {
  right: 'Lado Derecho',
  left: 'Lado Izquierdo',
  bilateral: 'Bilateral',
};

export default function PhysioExercises3DPanel({
  patients = [],
  selectedPatientId,
  onSelectPatient,
  physioRecord,
  onSaveRecord,
}) {
  const exercises = physioRecord?.exercise_plan || [];
  const painZones = physioRecord?.pain_zones || [];
  const latestRom = physioRecord?.rom_records?.[physioRecord.rom_records.length - 1] || null;

  const [activeIndex, setActiveIndex] = useState(0);
  const [autoCycle, setAutoCycle] = useState(false);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Al cambiar de paciente o recargar su plan guardado, activar automáticamente el primer ejercicio de ese paciente
  useEffect(() => {
    setActiveIndex(0);
    setAutoCycle(false);
  }, [selectedPatientId, exercises.length]);

  // Modo demostración secuencial: recorre automáticamente cada ejercicio del plan del paciente en el modelo 3D
  useEffect(() => {
    if (!autoCycle || exercises.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % exercises.length);
    }, 7000);
    return () => clearInterval(timer);
  }, [autoCycle, exercises.length]);

  const activeExercise = exercises[activeIndex] || exercises[0] || null;

  const handleGenerateAiPlan = async () => {
    if (!selectedPatientId || !physioRecord) return;
    setGeneratingAi(true);
    setAutoCycle(false);
    setFeedback(null);
    try {
      const res = await clinicalApi.runPhysioRehabPlanner({
        patient_id: Number(selectedPatientId),
        diagnosis: physioRecord.primary_diagnosis || '',
        affected_side: physioRecord.affected_side || 'Derecho',
        eva_rest: physioRecord.eva_rest ?? 0,
        eva_load: physioRecord.eva_load ?? 0,
        rom_records: physioRecord.rom_records || [],
        pain_zones: physioRecord.pain_zones || [],
      });
      const out = res?.data?.data || res?.data || {};
      const nextExercises = Array.isArray(out.exercises) && out.exercises.length ? out.exercises : exercises;

      // Sincronizar estado local (el backend ya lo persistió en physio_records para este paciente)
      await onSaveRecord(
        {
          ...physioRecord,
          ai_rehab_summary: out.clinical_summary || physioRecord.ai_rehab_summary,
          precautions: out.precautions || physioRecord.precautions,
          exercise_plan: nextExercises,
        },
        false
      );
      setActiveIndex(0);
      setFeedback({
        type: 'success',
        text: `Plan personalizado de ${nextExercises.length} ejercicios generado con IA (${out.ai_model || 'DeepSeek'}), guardado en el expediente del paciente y sincronizado con el modelo 3D.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo generar el plan de rehabilitación IA.' });
    } finally {
      setGeneratingAi(false);
    }
  };

  const removeExercise = async (id) => {
    if (!physioRecord) return;
    const next = exercises.filter((x) => x.id !== id);
    await onSaveRecord({ ...physioRecord, exercise_plan: next }, true);
    setActiveIndex(0);
  };

  const activePosture = activeExercise?.motion_spec?.posture || (
    ['lumbar_bridge', 'knee_flexion', 'ankle_dorsiflexion', 'straight_leg_raise', 'knee_to_chest'].includes(activeExercise?.exercise_key)
      ? 'supine'
      : 'standing'
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Barra superior: Selector de paciente + Botón Generar Plan IA */}
      <div className="higea-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label htmlFor="physio-ex-patient" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
            Paciente activo:
          </label>
          <select
            id="physio-ex-patient"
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
          {exercises.length > 1 && (
            <button
              type="button"
              onClick={() => setAutoCycle((v) => !v)}
              className="btn-ghost-light"
              style={{ padding: '0.56rem 1rem', fontSize: '0.81rem' }}
            >
              {autoCycle ? <Square size={14} /> : <Play size={14} />}
              {autoCycle ? 'Detener Rutina' : 'Reproducir Rutina Completa'}
            </button>
          )}
          <button
            type="button"
            disabled={generatingAi || !physioRecord}
            onClick={handleGenerateAiPlan}
            className="btn-primary"
            style={{ padding: '0.6rem 1.2rem', fontSize: '0.83rem' }}
          >
            <Sparkles size={15} />
            {generatingAi ? 'Analizando dolores y creando plan IA...' : 'Generar Plan de Ejercicios con IA'}
          </button>
        </div>
      </div>

      {/* Franja de contexto clínico del paciente (qué problemas y dolores lee la IA) */}
      {physioRecord && (
        <div
          className="higea-card"
          style={{
            padding: '0.85rem 1.15rem',
            backgroundColor: '#F8FCFB',
            border: '1px solid rgba(13, 148, 136, 0.2)',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            fontSize: '0.78rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#0F172A', fontWeight: 600 }}>
            <Activity size={15} color="#0D9488" />
            <span>{physioRecord.primary_diagnosis || 'Evaluación fisioterapéutica general'}</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.2rem 0.6rem', borderRadius: '999px', backgroundColor: 'rgba(245, 158, 11, 0.14)', color: '#B45309', fontWeight: 600 }}>
              <HeartPulse size={12} />
              EVA Reposo {physioRecord.eva_rest}/10 · Carga {physioRecord.eva_load}/10
            </span>
            {painZones.slice(0, 3).map((z) => (
              <span key={z.zone_id} style={{ padding: '0.2rem 0.58rem', borderRadius: '999px', backgroundColor: '#FFFFFF', border: '1px solid rgba(13,148,136,0.22)', color: '#0F766E', fontWeight: 600 }}>
                {z.label} (EVA {z.eva})
              </span>
            ))}
            {latestRom && (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', padding: '0.2rem 0.6rem', borderRadius: '999px', backgroundColor: 'rgba(13,148,136,0.1)', color: '#0F766E', fontWeight: 600 }}>
                <Compass size={12} />
                ROM {latestRom.arom_deg}° / {latestRom.target_deg}°
              </span>
            )}
          </div>
        </div>
      )}

      {feedback && (
        <div role="status" style={{ padding: '0.8rem 1rem', borderRadius: '13px', backgroundColor: feedback.type === 'error' ? 'rgba(239,68,68,0.08)' : 'rgba(13,148,136,0.1)', border: feedback.type === 'error' ? '1px solid rgba(239,68,68,0.25)' : '1px solid rgba(13,148,136,0.24)', color: feedback.type === 'error' ? '#B91C1C' : '#0F766E', fontSize: '0.83rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Grid principal: Holograma 3D conducido por el plan del paciente + Lista de ejercicios guardados */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <PhysioAnatomy3DCanvas
            mode="exercise"
            exerciseKey={activeExercise?.exercise_key || 'lumbar_bridge'}
            exerciseSide={activeExercise?.side || activeExercise?.motion_spec?.side || 'right'}
            exerciseMotionSpec={activeExercise?.motion_spec || null}
            height={500}
            title={
              activeExercise
                ? `EJERCICIO ${activeIndex + 1}/${exercises.length} · ${activeExercise.name.toUpperCase()}`
                : 'SIN PLAN GENERADO · GENERA EL PLAN IA PARA ANIMAR'
            }
          />

          {/* Barra de control del ejercicio activo del paciente */}
          {activeExercise && (
            <div
              className="higea-card"
              style={{
                padding: '0.95rem 1.1rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.75rem',
              }}
            >
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.16rem 0.55rem', borderRadius: '999px', backgroundColor: activePosture === 'supine' ? 'rgba(13,148,136,0.14)' : 'rgba(15,23,42,0.08)', color: activePosture === 'supine' ? '#0F766E' : '#334155' }}>
                    {activePosture === 'supine' ? 'En colchoneta (Piso)' : 'De pie'}
                  </span>
                  <span style={{ fontSize: '0.7rem', fontWeight: 700, padding: '0.16rem 0.55rem', borderRadius: '999px', backgroundColor: 'rgba(20,184,166,0.12)', color: '#0D9488' }}>
                    {SIDE_LABELS[activeExercise.side || activeExercise.motion_spec?.side] || 'Lado Derecho'}
                  </span>
                  <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748B' }}>
                    {activeExercise.sets} series × {activeExercise.reps} reps · sostener {activeExercise.hold_sec}s
                  </span>
                </div>
                <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0F172A', marginTop: '0.28rem' }}>
                  {activeExercise.name}
                </div>
                {activeExercise.clinical_rationale && (
                  <div style={{ fontSize: '0.76rem', color: '#475569', marginTop: '0.15rem' }}>
                    {activeExercise.clinical_rationale}
                  </div>
                )}
              </div>

              {exercises.length > 1 && (
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                  <button
                    type="button"
                    aria-label="Ejercicio anterior"
                    onClick={() => {
                      setAutoCycle(false);
                      setActiveIndex((prev) => (prev - 1 + exercises.length) % exercises.length);
                    }}
                    className="btn-ghost-light"
                    style={{ padding: '0.42rem 0.65rem', borderRadius: '10px' }}
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#0F172A', minWidth: '38px', textAlign: 'center' }}>
                    {activeIndex + 1} / {exercises.length}
                  </span>
                  <button
                    type="button"
                    aria-label="Ejercicio siguiente"
                    onClick={() => {
                      setAutoCycle(false);
                      setActiveIndex((prev) => (prev + 1) % exercises.length);
                    }}
                    className="btn-ghost-light"
                    style={{ padding: '0.42rem 0.65rem', borderRadius: '10px' }}
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Plan prescrito y guardado en MySQL para este paciente */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {physioRecord?.ai_rehab_summary && (
            <div className="higea-card" style={{ padding: '1.1rem 1.25rem', borderLeft: '4px solid #0D9488' }}>
              <div style={{ fontSize: '0.71rem', fontWeight: 700, letterSpacing: '0.09em', textTransform: 'uppercase', color: '#0D9488', marginBottom: '0.35rem' }}>
                Plan Personalizado IA (Guardado en Expediente)
              </div>
              <p style={{ margin: 0, fontSize: '0.83rem', color: '#1E293B', lineHeight: 1.62, whiteSpace: 'pre-line' }}>
                {physioRecord.ai_rehab_summary}
              </p>
            </div>
          )}

          <div className="higea-card" style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.72rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Dumbbell size={18} color="#0D9488" />
                <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1rem', fontWeight: 600, color: '#0F172A' }}>
                  Rutina Asignada al Paciente ({exercises.length})
                </h3>
              </div>
              <span style={{ fontSize: '0.71rem', color: '#64748B', fontWeight: 500 }}>
                Haz clic en cualquier ejercicio para animarlo en 3D
              </span>
            </div>

            {exercises.length === 0 ? (
              <div style={{ padding: '1.5rem 1rem', textAlign: 'center', color: '#64748B', fontSize: '0.84rem' }}>
                Este paciente aún no tiene una rutina generada. Pulsa <strong>«Generar Plan de Ejercicios con IA»</strong> para crear y guardar su plan personalizado.
              </div>
            ) : (
              exercises.map((ex, idx) => {
                const isSelected = idx === activeIndex;
                const exPosture = ex.motion_spec?.posture || (
                  ['lumbar_bridge', 'knee_flexion', 'ankle_dorsiflexion', 'straight_leg_raise', 'knee_to_chest'].includes(ex.exercise_key)
                    ? 'supine'
                    : 'standing'
                );
                return (
                  <div
                    key={ex.id || idx}
                    style={{
                      padding: '0.92rem 1rem',
                      borderRadius: '14px',
                      backgroundColor: isSelected ? 'rgba(13, 148, 136, 0.08)' : '#F8FAFC',
                      border: isSelected ? '1.5px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.08)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.35rem',
                      transition: 'border-color 160ms ease, background-color 160ms ease',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setAutoCycle(false);
                          setActiveIndex(idx);
                        }}
                        style={{ border: 'none', background: 'transparent', padding: 0, textAlign: 'left', flex: 1 }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.12rem 0.45rem', borderRadius: '6px', backgroundColor: isSelected ? '#0D9488' : '#E2E8F0', color: isSelected ? '#FFFFFF' : '#334155' }}>
                            #{idx + 1}
                          </span>
                          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0F172A' }}>{ex.name}</span>
                        </div>
                        <div style={{ fontSize: '0.73rem', color: '#0D9488', fontWeight: 600, marginTop: '0.18rem' }}>
                          {ex.phase} · {ex.target_joint} · {exPosture === 'supine' ? 'Colchoneta' : 'De pie'}
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeExercise(ex.id)}
                        aria-label="Eliminar ejercicio"
                        style={{ border: 'none', background: 'transparent', color: '#94A3B8', padding: '0.2rem' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', fontSize: '0.73rem', color: '#334155', marginTop: '0.12rem' }}>
                      <span style={{ padding: '0.16rem 0.48rem', borderRadius: '8px', backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0' }}>
                        <strong>{ex.sets}</strong> × <strong>{ex.reps}</strong> reps
                      </span>
                      <span style={{ padding: '0.16rem 0.48rem', borderRadius: '8px', backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0' }}>
                        Sostener {ex.hold_sec}s
                      </span>
                      <span style={{ padding: '0.16rem 0.48rem', borderRadius: '8px', backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0' }}>
                        {ex.frequency}
                      </span>
                      <span style={{ padding: '0.16rem 0.48rem', borderRadius: '8px', backgroundColor: '#FFFFFF', border: '1px solid #E2E8F0' }}>
                        {ex.load}
                      </span>
                    </div>

                    {ex.clinical_rationale && (
                      <div style={{ fontSize: '0.75rem', color: '#0F766E', marginTop: '0.12rem', fontWeight: 500 }}>
                        Objetivo: {ex.clinical_rationale}
                      </div>
                    )}
                    {ex.notes && <div style={{ fontSize: '0.75rem', color: '#475569' }}>{ex.notes}</div>}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
