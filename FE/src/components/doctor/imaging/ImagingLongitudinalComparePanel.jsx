import React, { useEffect, useMemo, useState } from 'react';
import {
  GitCompareArrows,
  Sparkles,
  Calendar,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  Activity,
  Clock,
  ShieldCheck,
  Loader2,
  HeartPulse,
  Layers,
} from 'lucide-react';
import { clinicalApi } from '../../../services/clinicalApi';
import MedicalImaging3DCanvas from './MedicalImaging3DCanvas';

function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-CR', { day: '2-digit', month: 'short', year: 'numeric' }).format(d);
}

/**
 * Infiere SIEMPRE la anatomía 3D real del estudio (jamás muestra una tibia en un TAC torácico o ultrasonido).
 */
function inferAnatomyMode(study) {
  const meta = study?.metadata || {};
  const saved = meta.anatomy_mode || meta.ai_blueprint?.anatomy_mode;
  if (saved) return saved;
  const text = `${study?.title || ''} ${meta.region || ''} ${meta.body_part || ''} ${meta.submodality || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (study?.modality === 'ct' || text.includes('tomografia') || /\btac\b/.test(text)) {
    return text.includes('torac') || text.includes('pulmon') ? 'xray_thorax' : 'ct_abdomen';
  }
  if (study?.modality === 'ultrasound' || text.includes('ultrasonido') || text.includes('ecografia')) {
    return text.includes('doppler') || text.includes('umbilical') ? 'ultrasound_doppler' : 'ultrasound_general';
  }
  if (text.includes('antebrazo') || text.includes('radio') || text.includes('cubito') || text.includes('muneca')) return 'xray_forearm';
  if (text.includes('pierna') || text.includes('tibia') || text.includes('perone')) return 'xray_leg';
  if (text.includes('columna') || text.includes('lumbar') || text.includes('cervical') || /\bl[1-5]\b/.test(text)) return 'xray_spine';
  if (text.includes('senos') || text.includes('cigomat') || text.includes('maxilar') || text.includes('waters')) return 'xray_sinus';
  if (text.includes('abdomen') || text.includes('ileo') || text.includes('pelvis')) return 'xray_abdomen';
  if (text.includes('humero') || text.includes('hombro')) return 'xray_humerus';
  if (text.includes('tobillo') || text.includes('maleolo')) return 'xray_ankle';
  if (text.includes('rodilla') || text.includes('femur')) return 'xray_limb';
  return 'xray_thorax';
}

function build3DPropsFromStudy(study) {
  const meta = study?.metadata || {};
  const mode = inferAnatomyMode(study);
  const pathology = meta.pathology || meta.ai_blueprint?.pathology || null;
  return {
    mode,
    region: meta.region || meta.body_part || meta.ai_blueprint?.general_region || 'Abdomen Completo',
    kvp: meta.kvp || 110,
    vps: meta.vps_cm_s || 52,
    vfd: meta.vfd_cm_s || 21,
    ir: meta.ir || pathology?.ir || 0.6,
    referenceImageUrl: meta.image_data_url || null,
    aiBlueprint: {
      ...(meta.ai_blueprint || {}),
      anatomy_mode: mode,
      anatomy_label: meta.ai_blueprint?.anatomy_label || study?.title || 'Estudio 3D',
      pathology,
    },
  };
}

/**
 * Construye el blueprint 3D proyectado (fase intermedia con yeso/tratamiento o 100% recuperado)
 * manteniendo exactamente la misma anatomía y lateralidad del estudio seleccionado.
 */
function buildProjected3DProps(base3D, targetStageKey, stageInfo) {
  if (!base3D) return null;
  const basePath = base3D.aiBlueprint?.pathology || null;
  const mode = base3D.mode;
  const isBoneMode = [
    'xray_leg',
    'xray_forearm',
    'xray_humerus',
    'xray_limb',
    'xray_ankle',
    'xray_thorax',
    'xray_spine',
  ].includes(mode);

  if (targetStageKey === 'acute') {
    return base3D;
  }

  if (targetStageKey === 'cast_control') {
    const midPath = isBoneMode
      ? {
          ...(basePath || {}),
          has_pathology: true,
          pathology_type: basePath?.pathology_type || 'fracture',
          healing_stage: 'cast_control',
          severity: 'moderate',
          title: stageInfo?.label || 'Control Intermedio (En Yeso / Estabilización)',
          clinical_summary:
            stageInfo?.process_detail ||
            'Reducción estable bajo inmovilización ortopédica con formación inicial de callo blando.',
        }
      : {
          ...(basePath || {}),
          has_pathology: Boolean(basePath?.has_pathology),
          healing_stage: 'cast_control',
          severity: 'moderate',
          ir: mode === 'ultrasound_doppler' ? 0.7 : basePath?.ir,
          has_aedf_redf: false,
          title: stageInfo?.label || 'Control Intermedio en Tratamiento',
          clinical_summary: stageInfo?.process_detail || 'Respuesta terapéutica favorable en evolución.',
        };

    return {
      ...base3D,
      ir: mode === 'ultrasound_doppler' ? 0.7 : base3D.ir,
      referenceImageUrl: null,
      aiBlueprint: {
        ...base3D.aiBlueprint,
        anatomy_mode: mode,
        anatomy_label: `${base3D.aiBlueprint?.anatomy_label || 'Estudio'} · ${stageInfo?.timeframe || 'Control'}`,
        pathology: midPath,
      },
    };
  }

  // Fase 'consolidated' -> MODELO 3D COMPLETAMENTE RECUPERADO
  const healedPath = isBoneMode
    ? {
        ...(basePath || {}),
        has_pathology: true,
        pathology_type: 'healed_fracture',
        healing_stage: 'consolidated',
        severity: 'normal',
        displacement_x: 0,
        displacement_z: 0,
        angulation_deg: 0,
        compression_pct: 0,
        kyphosis_deg: 0,
        title: stageInfo?.label || 'Recuperación y Consolidación Ósea Completa (100%)',
        clinical_summary:
          stageInfo?.process_detail ||
          'Consolidación cortical completa con callo óseo remodelado y eje anatómico restaurado.',
      }
    : {
        has_pathology: false,
        pathology_type: 'normal',
        healing_stage: 'consolidated',
        severity: 'normal',
        side: basePath?.side || 'midline',
        sinus_state: { right_maxillary: 'clear', left_maxillary: 'clear', right_frontal: 'clear', left_frontal: 'clear' },
        title: stageInfo?.label || 'Anatomía Completamente Recuperada (100%)',
        clinical_summary:
          stageInfo?.process_detail || 'Resolución completa del hallazgo patológico con anatomía y función normalizadas.',
      };

  return {
    ...base3D,
    vps: mode === 'ultrasound_doppler' ? 52 : base3D.vps,
    vfd: mode === 'ultrasound_doppler' ? 22 : base3D.vfd,
    ir: mode === 'ultrasound_doppler' ? 0.58 : base3D.ir,
    referenceImageUrl: null,
    aiBlueprint: {
      ...base3D.aiBlueprint,
      anatomy_mode: mode,
      anatomy_label: `${base3D.aiBlueprint?.anatomy_label || 'Estudio'} · Recuperado 3D`,
      pathology: healedPath,
    },
  };
}

export default function ImagingLongitudinalComparePanel({ patients = [], studies = [] }) {
  const [viewMode, setViewMode] = useState('ai_recovery'); // 'ai_recovery' | 'saved_pair'
  const [selectedPatientId, setSelectedPatientId] = useState(patients[0]?.id ? String(patients[0].id) : '');
  const [selectedStudyId, setSelectedStudyId] = useState('');
  const [activeStageKey, setActiveStageKey] = useState('consolidated'); // 'cast_control' | 'consolidated'

  // Modo secundario: comparar 2 estudios reales guardados
  const [baselineId, setBaselineId] = useState('');
  const [followupId, setFollowupId] = useState('');

  const [loadingAi, setLoadingAi] = useState(false);
  const [recoverySim, setRecoverySim] = useState(null);
  const [compareResult, setCompareResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!selectedPatientId && patients[0]?.id) {
      setSelectedPatientId(String(patients[0].id));
    }
  }, [patients, selectedPatientId]);

  const patientStudies = useMemo(() => {
    return studies
      .filter((s) => Number(s.patient_id) === Number(selectedPatientId))
      .slice()
      .sort((a, b) => new Date(b.performed_at || b.created_at) - new Date(a.performed_at || a.created_at));
  }, [studies, selectedPatientId]);

  // Priorizar automáticamente un estudio con fractura/patología 3D real del paciente elegido
  useEffect(() => {
    if (!patientStudies.length) {
      setSelectedStudyId('');
      setBaselineId('');
      setFollowupId('');
      setRecoverySim(null);
      setCompareResult(null);
      return;
    }
    const preferred =
      patientStudies.find(
        (s) =>
          s.metadata?.pathology?.has_pathology &&
          (s.metadata?.healing_stage || s.metadata?.pathology?.healing_stage || 'acute') === 'acute'
      ) ||
      patientStudies.find((s) => s.metadata?.has_3d_model || s.metadata?.anatomy_mode) ||
      patientStudies[0];

    setSelectedStudyId(String(preferred.id));

    // Para modo "Comparar 2 estudios guardados": si hay serie longitudinal, preseleccionar inicio y final
    const chrono = [...patientStudies].reverse();
    const longSeries = chrono.filter((s) => s.metadata?.longitudinal_group);
    if (longSeries.length >= 2) {
      setBaselineId(String(longSeries[0].id));
      setFollowupId(String(longSeries[longSeries.length - 1].id));
    } else {
      setBaselineId(String(chrono[0].id));
      setFollowupId(String(chrono[chrono.length - 1].id));
    }

    setRecoverySim(null);
    setCompareResult(null);
    setErrorMsg('');
    setActiveStageKey('consolidated');
  }, [selectedPatientId, patientStudies.length]);

  const selectedStudy = useMemo(
    () => patientStudies.find((s) => Number(s.id) === Number(selectedStudyId)) || null,
    [patientStudies, selectedStudyId]
  );
  const baselineStudy = useMemo(
    () => patientStudies.find((s) => Number(s.id) === Number(baselineId)) || null,
    [patientStudies, baselineId]
  );
  const followupStudy = useMemo(
    () => patientStudies.find((s) => Number(s.id) === Number(followupId)) || null,
    [patientStudies, followupId]
  );

  // Ejecutar simulación IA de recuperación automáticamente al pulsar el botón (o al cambiar de estudio)
  const runRecoverySimulation = async (studyObj = selectedStudy) => {
    if (!studyObj) return;
    setLoadingAi(true);
    setErrorMsg('');
    try {
      const res = await clinicalApi.runImagingRecoverySimulator({ study_id: studyObj.id });
      const envelope = res?.data || {};
      const out = envelope?.data || envelope;
      setRecoverySim({
        ...out,
        provider: out.ai_provider || envelope.provider,
        model: out.ai_model || envelope.model,
      });
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo generar la simulación de recuperación con IA.');
    } finally {
      setLoadingAi(false);
    }
  };

  const runSavedPairCompare = async () => {
    if (!baselineStudy || !followupStudy) return;
    setLoadingAi(true);
    setErrorMsg('');
    try {
      const res = await clinicalApi.runImagingLongitudinalCompare({
        baseline_study_id: baselineStudy.id,
        followup_study_id: followupStudy.id,
      });
      const envelope = res?.data || {};
      const out = envelope?.data || envelope;
      setCompareResult({
        ...out,
        provider: out.ai_provider || envelope.provider,
        model: out.ai_model || envelope.model,
      });
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo generar el análisis comparativo IA.');
    } finally {
      setLoadingAi(false);
    }
  };

  const base3D = selectedStudy ? build3DPropsFromStudy(selectedStudy) : null;
  const activeStageObj = useMemo(() => {
    const stages = recoverySim?.stages || [];
    return stages.find((s) => s.stage_key === activeStageKey) || null;
  }, [recoverySim, activeStageKey]);

  const projected3D = useMemo(
    () => buildProjected3DProps(base3D, activeStageKey, activeStageObj),
    [base3D, activeStageKey, activeStageObj]
  );

  const savedBase3D = baselineStudy ? build3DPropsFromStudy(baselineStudy) : null;
  const savedFollow3D = followupStudy ? build3DPropsFromStudy(followupStudy) : null;

  const defaultStages = [
    { stage_key: 'acute', label: 'Estado Actual (Día 0)', timeframe: 'Día 0', healing_pct: 0, process_detail: selectedStudy?.metadata?.pathology?.clinical_summary || selectedStudy?.title || 'Hallazgo inicial' },
    { stage_key: 'cast_control', label: 'Fase Intermedia (Yeso / Tratamiento)', timeframe: 'Control Intermedio', healing_pct: 55, process_detail: 'Reducción estable e inicio de recuperación tisular/ósea.' },
    { stage_key: 'consolidated', label: 'Recuperación Completa (Modelo 3D Sano)', timeframe: 'Alta Clínica', healing_pct: 100, process_detail: 'Consolidación completa y restauración anatómica 3D.' },
  ];
  const displayStages = Array.isArray(recoverySim?.stages) && recoverySim.stages.length >= 3 ? recoverySim.stages : defaultStages;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Barra superior: Selector de modo + paciente + estudio */}
      <div
        className="higea-card"
        style={{
          padding: '1.15rem 1.35rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              background: 'rgba(13, 148, 136, 0.12)',
              color: '#0D9488',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <GitCompareArrows size={20} />
          </div>
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#0D9488' }}>
              Comparador Longitudinal 3D · Simulación de Recuperación IA
            </div>
            <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#0F172A' }}>
              Selecciona cualquier fractura o estudio: la IA calcula el tiempo de recuperación y proyecta el modelo 3D recuperado
            </div>
          </div>
        </div>

        {/* Selector de modo */}
        <div style={{ display: 'inline-flex', padding: '0.25rem', borderRadius: '999px', backgroundColor: '#F1F5F9', border: '1px solid rgba(15, 23, 42, 0.08)' }}>
          {[
            { id: 'ai_recovery', label: 'Simulación IA de Recuperación' },
            { id: 'saved_pair', label: 'Comparar 2 Estudios Guardados' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setViewMode(m.id);
                setErrorMsg('');
              }}
              style={{
                border: 'none',
                borderRadius: '999px',
                padding: '0.42rem 0.85rem',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
                backgroundColor: viewMode === m.id ? '#0D9488' : 'transparent',
                color: viewMode === m.id ? '#FFFFFF' : '#475569',
              }}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Controles de paciente + estudio seleccionado */}
      <div
        className="higea-card"
        style={{
          padding: '1rem 1.35rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.85rem',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem', flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <label htmlFor="long-patient" style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B' }}>
              Paciente:
            </label>
            <select
              id="long-patient"
              value={selectedPatientId}
              onChange={(e) => setSelectedPatientId(e.target.value)}
              className="higea-input"
              style={{ width: 'auto', minWidth: '220px', padding: '0.46rem 0.8rem', fontSize: '0.83rem', fontWeight: 600 }}
            >
              {patients.map((p) => (
                <option key={p.id} value={String(p.id)}>
                  {p.user?.full_name || `Paciente #${p.id}`} ({p.medical_record_number})
                </option>
              ))}
            </select>
          </div>

          {viewMode === 'ai_recovery' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flex: 1, minWidth: '280px' }}>
              <label htmlFor="long-study" style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B', whiteSpace: 'nowrap' }}>
                Fractura / Estudio:
              </label>
              <select
                id="long-study"
                value={selectedStudyId}
                onChange={(e) => {
                  setSelectedStudyId(e.target.value);
                  setRecoverySim(null);
                  setActiveStageKey('consolidated');
                  setErrorMsg('');
                }}
                className="higea-input"
                style={{ flex: 1, padding: '0.46rem 0.8rem', fontSize: '0.83rem', fontWeight: 600 }}
              >
                {patientStudies.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {formatShortDate(s.performed_at)} · {s.title}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <button
          type="button"
          disabled={loadingAi || (viewMode === 'ai_recovery' ? !selectedStudy : !baselineStudy || !followupStudy)}
          onClick={() => (viewMode === 'ai_recovery' ? runRecoverySimulation() : runSavedPairCompare())}
          className="btn-primary"
          style={{ padding: '0.58rem 1.2rem', fontSize: '0.84rem' }}
        >
          {loadingAi ? <Loader2 size={15} className="spin" /> : <Sparkles size={15} />}
          {loadingAi
            ? 'Calculando recuperación con IA...'
            : viewMode === 'ai_recovery'
              ? 'Calcular Recuperación y Modelo 3D con IA'
              : 'Analizar Evolución con IA'}
        </button>
      </div>

      {errorMsg && (
        <div style={{ padding: '0.9rem 1.1rem', borderRadius: '14px', backgroundColor: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#B91C1C', fontSize: '0.86rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <AlertTriangle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ============================================================
          MODO 1: SIMULACIÓN IA DE RECUPERACIÓN 3D (CUALQUIER ESTUDIO)
         ============================================================ */}
      {viewMode === 'ai_recovery' && (
        <>
          {/* Línea de tiempo de recuperación de 3 fases */}
          <div className="higea-card" style={{ padding: '1.1rem 1.35rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.8rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', fontWeight: 700, color: '#0F172A' }}>
                <Clock size={15} color="#0D9488" />
                Línea de Tiempo de Recuperación Proyectada
                {recoverySim?.estimated_recovery_timeframe && (
                  <span style={{ marginLeft: '0.4rem', padding: '0.16rem 0.6rem', borderRadius: '999px', backgroundColor: 'rgba(13, 148, 136, 0.14)', color: '#0F766E', fontSize: '0.74rem' }}>
                    Tiempo estimado IA: {recoverySim.estimated_recovery_timeframe}
                  </span>
                )}
              </span>
              <span style={{ fontSize: '0.73rem', color: '#64748B' }}>
                Selecciona Control Intermedio o Recuperación Completa para actualizar el modelo 3D derecho
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.8rem' }}>
              {displayStages.map((st) => {
                const isAcute = st.stage_key === 'acute';
                const isMid = st.stage_key === 'cast_control';
                const isSelectedRight = !isAcute && activeStageKey === st.stage_key;
                const badgeBg = isAcute
                  ? 'rgba(239, 68, 68, 0.14)'
                  : isMid
                    ? 'rgba(245, 158, 11, 0.16)'
                    : 'rgba(16, 185, 129, 0.16)';
                const badgeCol = isAcute ? '#B91C1C' : isMid ? '#B45309' : '#047857';

                return (
                  <button
                    key={st.stage_key}
                    type="button"
                    onClick={() => {
                      if (!isAcute) setActiveStageKey(st.stage_key);
                    }}
                    style={{
                      textAlign: 'left',
                      padding: '0.9rem 1rem',
                      borderRadius: '14px',
                      border: isAcute
                        ? '2px solid rgba(244, 63, 94, 0.5)'
                        : isSelectedRight
                          ? '2px solid #0D9488'
                          : '1px solid rgba(15, 23, 42, 0.1)',
                      backgroundColor: isAcute
                        ? 'rgba(244, 63, 94, 0.04)'
                        : isSelectedRight
                          ? 'rgba(13, 148, 136, 0.07)'
                          : '#F8FAFC',
                      cursor: isAcute ? 'default' : 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', marginBottom: '0.35rem' }}>
                      <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.16rem 0.52rem', borderRadius: '999px', backgroundColor: badgeBg, color: badgeCol }}>
                        {st.timeframe}
                      </span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 800, color: badgeCol }}>
                        {st.healing_pct}%
                      </span>
                    </div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A' }}>{st.label}</div>
                    <p style={{ margin: '0.28rem 0 0', fontSize: '0.75rem', color: '#475569', lineHeight: 1.42 }}>
                      {st.process_detail}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Métricas proyectadas por la IA */}
          {recoverySim && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
              <div className="higea-card" style={{ padding: '1rem 1.15rem' }}>
                <div style={{ fontSize: '0.71rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Tiempo Estimado IA</div>
                <div style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0F172A', marginTop: '0.22rem' }}>
                  {recoverySim.estimated_recovery_timeframe}
                </div>
                <div style={{ fontSize: '0.72rem', color: '#0D9488', marginTop: '0.12rem' }}>
                  Ajustado al perfil del paciente
                </div>
              </div>
              <div className="higea-card" style={{ padding: '1rem 1.15rem' }}>
                <div style={{ fontSize: '0.71rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Estado Inicial (Día 0)</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#B91C1C', marginTop: '0.25rem', lineHeight: 1.3 }}>
                  {recoverySim.metrics_comparison?.initial_status || recoverySim.pathology_detected}
                </div>
              </div>
              <div className="higea-card" style={{ padding: '1rem 1.15rem' }}>
                <div style={{ fontSize: '0.71rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Proyección Recuperada</div>
                <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#047857', marginTop: '0.25rem', lineHeight: 1.3 }}>
                  {recoverySim.metrics_comparison?.recovered_status || 'Consolidación completa'}
                </div>
              </div>
              <div className="higea-card" style={{ padding: '1rem 1.15rem' }}>
                <div style={{ fontSize: '0.71rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>Recuperación Esperada</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#047857', marginTop: '0.2rem' }}>
                  {recoverySim.metrics_comparison?.expected_recovery_pct ?? 96}%
                </div>
                <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '0.1rem' }}>
                  {recoverySim.provider || 'IA'} · {recoverySim.model || 'LLM'}
                </div>
              </div>
            </div>
          )}

          {/* Visores 3D Lado a Lado: Estado Actual vs Modelo 3D Recuperado */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1.15rem' }}>
            <div className="higea-card" style={{ padding: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#E11D48' }}>
                  Estado Actual · Día 0 (Fractura / Problema)
                </span>
                <span style={{ fontSize: '0.72rem', color: '#64748B', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                  <Calendar size={12} /> {formatShortDate(selectedStudy?.performed_at)}
                </span>
              </div>
              {base3D ? (
                <MedicalImaging3DCanvas
                  key={`base-${selectedStudy?.id}-${base3D.mode}`}
                  mode={base3D.mode}
                  region={base3D.region}
                  title={`ACTUAL · ${selectedStudy?.title || 'Estudio'}`}
                  kvp={base3D.kvp}
                  vps={base3D.vps}
                  vfd={base3D.vfd}
                  ir={base3D.ir}
                  referenceImageUrl={base3D.referenceImageUrl}
                  aiBlueprint={base3D.aiBlueprint}
                  height={390}
                  compact
                />
              ) : (
                <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748B' }}>
                  Selecciona un estudio del paciente.
                </div>
              )}
            </div>

            <div className="higea-card" style={{ padding: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: activeStageKey === 'consolidated' ? '#047857' : '#B45309' }}>
                  {activeStageKey === 'consolidated'
                    ? 'Modelo 3D Completamente Recuperado'
                    : 'Proyección 3D Intermedia (Yeso / Tratamiento)'}
                </span>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0D9488' }}>
                  {activeStageObj?.timeframe || (activeStageKey === 'consolidated' ? 'Alta Clínica' : 'Control Intermedio')}
                </span>
              </div>
              {projected3D ? (
                <MedicalImaging3DCanvas
                  key={`proj-${selectedStudy?.id}-${projected3D.mode}-${activeStageKey}`}
                  mode={projected3D.mode}
                  region={projected3D.region}
                  title={
                    activeStageKey === 'consolidated'
                      ? `RECUPERADO 3D · ${activeStageObj?.timeframe || 'Consolidación Completa'}`
                      : `CONTROL 3D · ${activeStageObj?.timeframe || 'Fase Intermedia'}`
                  }
                  kvp={projected3D.kvp}
                  vps={projected3D.vps}
                  vfd={projected3D.vfd}
                  ir={projected3D.ir}
                  referenceImageUrl={null}
                  aiBlueprint={projected3D.aiBlueprint}
                  height={390}
                  compact
                />
              ) : (
                <div style={{ padding: '3rem 1rem', textAlign: 'center', color: '#64748B' }}>
                  Proyección 3D no disponible.
                </div>
              )}
            </div>
          </div>

          {/* Plan Detallado de Recuperación Generado por IA */}
          {recoverySim && (
            <div
              className="higea-card higea-card-swap"
              style={{
                padding: '1.35rem 1.5rem',
                border: '1px solid rgba(13, 148, 136, 0.28)',
                background: 'linear-gradient(180deg, #FFFFFF 0%, #F4FAF9 100%)',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                <TrendingUp size={20} color="#0D9488" />
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.1em', color: '#0D9488' }}>
                    Plan de Recuperación Calculado por IA · {recoverySim.provider} ({recoverySim.model})
                  </div>
                  <h3 style={{ margin: '0.12rem 0 0', fontSize: '1.1rem', fontWeight: 700, color: '#0F172A' }}>
                    {recoverySim.pathology_detected} · Recuperación estimada: {recoverySim.estimated_recovery_timeframe}
                  </h3>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.85rem' }}>
                <div style={{ padding: '0.9rem 1rem', borderRadius: '13px', backgroundColor: '#FFFFFF', border: '1px solid rgba(15, 23, 42, 0.08)' }}>
                  <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', marginBottom: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Layers size={13} /> Protocolo Terapéutico
                  </div>
                  <p style={{ margin: 0, fontSize: '0.83rem', color: '#334155', lineHeight: 1.5 }}>{recoverySim.treatment_protocol}</p>
                </div>

                <div style={{ padding: '0.9rem 1rem', borderRadius: '13px', backgroundColor: '#FFFFFF', border: '1px solid rgba(15, 23, 42, 0.08)' }}>
                  <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#B45309', textTransform: 'uppercase', marginBottom: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <HeartPulse size={13} /> Factores del Paciente y Pronóstico
                  </div>
                  <p style={{ margin: 0, fontSize: '0.83rem', color: '#334155', lineHeight: 1.5 }}>
                    {recoverySim.patient_risk_factors} {recoverySim.recovery_prognosis}
                  </p>
                </div>
              </div>

              {Array.isArray(recoverySim.rehabilitation_plan) && recoverySim.rehabilitation_plan.length > 0 && (
                <div style={{ padding: '0.95rem 1.05rem', borderRadius: '13px', backgroundColor: '#FFFFFF', border: '1px solid rgba(13, 148, 136, 0.2)' }}>
                  <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#0F766E', textTransform: 'uppercase', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <ShieldCheck size={14} /> Hitos de Rehabilitación y Seguimiento
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.32rem', fontSize: '0.84rem', color: '#1E293B' }}>
                    {recoverySim.rehabilitation_plan.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ============================================================
          MODO 2: COMPARAR 2 ESTUDIOS REALES GUARDADOS EN EXPEDIENTE
         ============================================================ */}
      {viewMode === 'saved_pair' && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1.15rem' }}>
            <div className="higea-card" style={{ padding: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#E11D48' }}>
                  Estudio Base (A)
                </span>
                <select
                  value={baselineId}
                  onChange={(e) => {
                    setBaselineId(e.target.value);
                    setCompareResult(null);
                  }}
                  className="higea-input"
                  style={{ flex: 1, minWidth: '200px', padding: '0.38rem 0.7rem', fontSize: '0.78rem' }}
                >
                  {patientStudies.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {formatShortDate(s.performed_at)} · {s.title}
                    </option>
                  ))}
                </select>
              </div>
              {savedBase3D && (
                <MedicalImaging3DCanvas
                  key={`saved-a-${baselineStudy?.id}-${savedBase3D.mode}`}
                  mode={savedBase3D.mode}
                  region={savedBase3D.region}
                  title={`BASE · ${formatShortDate(baselineStudy?.performed_at)}`}
                  kvp={savedBase3D.kvp}
                  vps={savedBase3D.vps}
                  vfd={savedBase3D.vfd}
                  ir={savedBase3D.ir}
                  referenceImageUrl={savedBase3D.referenceImageUrl}
                  aiBlueprint={savedBase3D.aiBlueprint}
                  height={390}
                  compact
                />
              )}
            </div>

            <div className="higea-card" style={{ padding: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#0D9488' }}>
                  Estudio Control (B)
                </span>
                <select
                  value={followupId}
                  onChange={(e) => {
                    setFollowupId(e.target.value);
                    setCompareResult(null);
                  }}
                  className="higea-input"
                  style={{ flex: 1, minWidth: '200px', padding: '0.38rem 0.7rem', fontSize: '0.78rem' }}
                >
                  {patientStudies.map((s) => (
                    <option key={s.id} value={String(s.id)}>
                      {formatShortDate(s.performed_at)} · {s.title}
                    </option>
                  ))}
                </select>
              </div>
              {savedFollow3D && (
                <MedicalImaging3DCanvas
                  key={`saved-b-${followupStudy?.id}-${savedFollow3D.mode}`}
                  mode={savedFollow3D.mode}
                  region={savedFollow3D.region}
                  title={`CONTROL · ${formatShortDate(followupStudy?.performed_at)}`}
                  kvp={savedFollow3D.kvp}
                  vps={savedFollow3D.vps}
                  vfd={savedFollow3D.vfd}
                  ir={savedFollow3D.ir}
                  referenceImageUrl={savedFollow3D.referenceImageUrl}
                  aiBlueprint={savedFollow3D.aiBlueprint}
                  height={390}
                  compact
                />
              )}
            </div>
          </div>

          {compareResult && (
            <div className="higea-card higea-card-swap" style={{ padding: '1.35rem 1.5rem', border: '1px solid rgba(13, 148, 136, 0.28)', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: '#0F172A' }}>
                  {compareResult.evolution_badge} · {compareResult.interval_label}
                </h3>
                <span style={{ fontSize: '1.05rem', fontWeight: 800, color: '#047857' }}>
                  Progreso: {compareResult.healing_progress_pct ?? 0}%
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '0.88rem', color: '#1E293B', lineHeight: 1.55 }}>{compareResult.summary}</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.8rem' }}>
                <div style={{ padding: '0.85rem', borderRadius: '12px', backgroundColor: '#F8FAFC' }}>
                  <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#0D9488', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <Activity size={13} /> Alineación
                  </div>
                  <p style={{ margin: 0, fontSize: '0.82rem', color: '#334155' }}>{compareResult.alignment_change}</p>
                </div>
                <div style={{ padding: '0.85rem', borderRadius: '12px', backgroundColor: '#F8FAFC' }}>
                  <div style={{ fontSize: '0.73rem', fontWeight: 700, color: '#047857', marginBottom: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                    <CheckCircle2 size={13} /> Consolidación
                  </div>
                  <p style={{ margin: 0, fontSize: '0.82rem', color: '#334155' }}>{compareResult.callus_and_healing}</p>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
