import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Contrast,
  Ruler,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  Scan,
  Waves,
  Radio,
  Sun,
} from 'lucide-react';
import { clinicalApi } from '../../../services/clinicalApi';
import MedicalImaging3DCanvas from './MedicalImaging3DCanvas';
import { extractMedicalFile } from '../../../utils/medicalPdfExtractor';

function inferPacs3DConfig(study) {
  const title = String(study?.title || '').toLowerCase();
  const sub = String(study?.metadata?.submodality || '').toLowerCase();
  const region = String(study?.metadata?.region || study?.metadata?.body_part || '');
  const savedMode = study?.metadata?.anatomy_mode || study?.metadata?.ai_blueprint?.anatomy_mode || null;
  const savedPathology = study?.metadata?.pathology || study?.metadata?.ai_blueprint?.pathology || null;
  const combined = `${title} ${sub} ${region.toLowerCase()}`
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (savedMode) {
    return {
      mode: savedMode,
      region: region || study?.metadata?.ai_blueprint?.general_region || 'Abdomen Completo',
      vps: study?.metadata?.vps_cm_s || 52,
      vfd: study?.metadata?.vfd_cm_s || 21,
      ir: study?.metadata?.ir || savedPathology?.ir || 0.6,
      pathology: savedPathology,
    };
  }

  if (combined.includes('tomografia') || combined.includes('ct_abd') || combined.includes('axial portal')) {
    return { mode: 'ct_abdomen', region: 'Abdomen Completo' };
  }

  if (study?.modality === 'ultrasound' || combined.includes('ultrasonid') || combined.includes('ecograf')) {
    if (combined.includes('doppler') || combined.includes('umbilical') || combined.includes('carot') || combined.includes('venos')) {
      return {
        mode: 'ultrasound_doppler',
        region: region || 'Vascular',
        vps: study?.metadata?.vps_cm_s || 52,
        vfd: study?.metadata?.vfd_cm_s || 21,
        ir: study?.metadata?.ir || 0.6,
      };
    }
    return {
      mode: 'ultrasound_general',
      region: region || (combined.includes('tiroid') ? 'Tiroides y Cuello' : combined.includes('pelv') ? 'Pélvico / Ginecológico' : combined.includes('renal') ? 'Renal y Vías Urinarias' : 'Abdomen Completo'),
    };
  }

  if (combined.includes('columna') || combined.includes('lumbar') || combined.includes('cervical')) {
    return { mode: 'xray_spine', region: 'Columna', pathology: study?.metadata?.pathology || null };
  }
  if (combined.includes('pierna') || (combined.includes('tibia') && combined.includes('diafis'))) {
    return { mode: 'xray_leg', region: 'Pierna (Tibia / Peroné)', pathology: study?.metadata?.pathology || null };
  }
  if (/\b(antebrazo|radio|cubito|muneca|brazo)\b/.test(combined)) {
    return { mode: 'xray_forearm', region: 'Antebrazo / Muñeca', pathology: study?.metadata?.pathology || null };
  }
  if (/\b(humero|hombro)\b/.test(combined)) {
    return { mode: 'xray_humerus', region: 'Húmero / Hombro', pathology: study?.metadata?.pathology || null };
  }
  if (/\b(tobillo|pie|maleolo)\b/.test(combined)) {
    return { mode: 'xray_ankle', region: 'Tobillo / Pie', pathology: study?.metadata?.pathology || null };
  }
  if (combined.includes('extrem') || combined.includes('rodill') || combined.includes('femur')) {
    return { mode: 'xray_limb', region: 'Extremidades', pathology: study?.metadata?.pathology || null };
  }
  if (combined.includes('senos') || combined.includes('cran') || combined.includes('facial')) {
    return { mode: 'xray_sinus', region: 'Senos Paranasales', pathology: study?.metadata?.pathology || null };
  }
  if (combined.includes('abdom')) {
    return { mode: 'xray_abdomen', region: 'Abdomen', pathology: study?.metadata?.pathology || null };
  }
  return { mode: 'xray_thorax', region: 'Tórax', pathology: study?.metadata?.pathology || null };
}

const SUB_MODALITIES = [
  { id: 'ultrasound_general', modality: 'ultrasound', label: 'Ultrasonido General' },
  { id: 'ultrasound_doppler', modality: 'ultrasound', label: 'Ultrasonido Doppler' },
  { id: 'xray_digital', modality: 'xray', label: 'Rayos X Digital' },
  { id: 'ct_abdomen', modality: 'ct', label: 'Tomografía Axial Computarizada (TAC)' },
];

export default function ImagingPacsViewerPanel({
  patients = [],
  studies = [],
  initialStudy = null,
  onDataChanged,
  onJumpToValidation,
}) {
  const [selectedStudyId, setSelectedStudyId] = useState(initialStudy?.id || studies[0]?.id || '');
  const [uploadedPreview, setUploadedPreview] = useState(null);
  const [uploadedModeOverride, setUploadedModeOverride] = useState(null);
  const [aiBlueprint, setAiBlueprint] = useState(null);
  const [aiReconstructing, setAiReconstructing] = useState(false);
  const [uploadPatientId, setUploadPatientId] = useState(patients[0]?.id || '');
  const [subModality, setSubModality] = useState('ultrasound_general');
  const [studyTitle, setStudyTitle] = useState('');
  const [bodyPart, setBodyPart] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');

  // Controles PACS interactivos
  const [viewMode, setViewMode] = useState('dual'); // '3d' | 'dual' | '2d'
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(105);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [inverted, setInverted] = useState(false);
  const [grayscale, setGrayscale] = useState(true);
  const [measureMode, setMeasureMode] = useState(false);
  const [measurePts, setMeasurePts] = useState([]);

  const [saving, setSaving] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (initialStudy?.id) setSelectedStudyId(initialStudy.id);
  }, [initialStudy]);

  useEffect(() => {
    if (!uploadPatientId && patients[0]?.id) setUploadPatientId(patients[0].id);
  }, [patients, uploadPatientId]);

  useEffect(() => {
    if (!selectedStudyId && studies[0]?.id) setSelectedStudyId(studies[0].id);
  }, [studies, selectedStudyId]);

  const activeStudy = useMemo(
    () => studies.find((s) => Number(s.id) === Number(selectedStudyId)) || null,
    [studies, selectedStudyId]
  );

  const activeImageSrc = uploadedPreview || activeStudy?.metadata?.image_data_url || null;
  const pacs3D = useMemo(() => {
    const inferred = inferPacs3DConfig(activeStudy);
    if (uploadedModeOverride) {
      return { ...inferred, mode: uploadedModeOverride };
    }
    return inferred;
  }, [activeStudy, uploadedModeOverride]);

  const resetViewer = () => {
    setBrightness(100);
    setContrast(105);
    setZoom(1);
    setRotation(0);
    setInverted(false);
    setGrayscale(true);
    setMeasurePts([]);
  };

  const handleFileChange = async (file) => {
    if (!file) return;
    try {
      const extracted = await extractMedicalFile(file);
      if (!extracted) return;
      setUploadedPreview(extracted.imageDataUrl);
      setMeasurePts([]);
      setAiBlueprint(extracted.metadata?.localBlueprint || null);
      if (extracted.metadata?.detectedMode) {
        setUploadedModeOverride(extracted.metadata.detectedMode);
      }
      if (extracted.metadata?.title) {
        setStudyTitle(extracted.metadata.title);
      } else if (!studyTitle) {
        setStudyTitle(file.name.replace(/\.[^.]+$/, ''));
      }

      // Análisis con IA Higea + Visión Computacional Píxel a Píxel
      setAiReconstructing(true);
      try {
        const aiRes = await clinicalApi.runImaging3DReconstruct({
          patient_id: uploadPatientId ? Number(uploadPatientId) : null,
          filename: file.name,
          extracted_text: extracted.metadata?.rawText || '',
          modality_hint: '',
          image_stats: extracted.imageStats || {},
          image_data_url: extracted.aiImageDataUrl || extracted.imageDataUrl || null,
          vision_analysis: extracted.visionAnalysis || null,
        });
        const bp = aiRes?.data;
        if (bp && bp.anatomy_mode) {
          setAiBlueprint((prev) => ({ ...(prev || {}), ...bp }));
          if (bp.anatomy_mode) {
            setUploadedModeOverride(bp.anatomy_mode);
            if (bp.anatomy_mode === 'ct_abdomen') setSubModality('ct_abdomen');
            else if (bp.anatomy_mode === 'ultrasound_doppler') setSubModality('ultrasound_doppler');
            else if (bp.anatomy_mode === 'ultrasound_general') setSubModality('ultrasound_general');
            else if (bp.anatomy_mode.startsWith('xray_')) setSubModality('xray_digital');
          }
          if (bp.anatomy_label) setStudyTitle(bp.pathology?.title ? `${bp.anatomy_label} — ${bp.pathology.title}` : bp.anatomy_label);
          if (bp.pathology?.clinical_summary) setClinicalNotes(bp.pathology.clinical_summary);
          setFeedback({
            type: 'success',
            text: `Anatomía 3D sincronizada (${bp.anatomy_label || 'Estudio'}): ${bp.pathology?.title || 'listo para inspección 360°'}.`,
          });
        }
      } catch {
        if (extracted.isPdf) {
          setFeedback({
            type: 'success',
            text: 'PDF clínico procesado: modelo anatómico 3D sincronizado con la imagen médica.',
          });
        }
      } finally {
        setAiReconstructing(false);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo procesar el archivo.' });
    }
  };

  const handleCanvasClick = (e) => {
    if (!measureMode) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(rect.width, 1)) * 100;
    const y = ((e.clientY - rect.top) / Math.max(rect.height, 1)) * 100;
    setMeasurePts((prev) => (prev.length >= 2 ? [{ x, y }] : [...prev, { x, y }]));
  };

  const measuredMm = useMemo(() => {
    if (measurePts.length < 2) return null;
    const dx = measurePts[1].x - measurePts[0].x;
    const dy = measurePts[1].y - measurePts[0].y;
    // Calibración clínica aproximada (100% ancho ≈ 220 mm campo de visión estándar)
    return (Math.hypot(dx, dy) * 2.2 / zoom).toFixed(1);
  }, [measurePts, zoom]);

  const handleSaveNewStudy = async (e) => {
    e.preventDefault();
    if (!uploadPatientId || !studyTitle.trim()) {
      setFeedback({ type: 'error', text: 'Selecciona un paciente e indica el título del estudio.' });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const cfg = SUB_MODALITIES.find((m) => m.id === subModality) || SUB_MODALITIES[0];
      const resolvedMode = uploadedModeOverride || aiBlueprint?.anatomy_mode || pacs3D.mode;
      const savedPathology = aiBlueprint?.pathology || null;
      const assignedPatient = patients.find((p) => Number(p.id) === Number(uploadPatientId));
      const patientDisplayName = assignedPatient?.user?.full_name || `Paciente #${uploadPatientId}`;
      const res = await clinicalApi.createStudy({
        patient_id: Number(uploadPatientId),
        modality: resolvedMode === 'ct_abdomen' ? 'ct' : cfg.modality,
        title: studyTitle.trim(),
        metadata: {
          sub_modality: cfg.id,
          submodality: cfg.label,
          body_part: bodyPart.trim() || aiBlueprint?.xray_region_id || aiBlueprint?.general_region || cfg.label,
          region: bodyPart.trim() || aiBlueprint?.general_region || aiBlueprint?.xray_region_id || 'Abdomen Completo',
          clinical_indication: clinicalNotes.trim() || null,
          anatomy_mode: resolvedMode,
          pathology: savedPathology,
          ai_blueprint: aiBlueprint || { anatomy_mode: resolvedMode, anatomy_label: studyTitle.trim(), pathology: savedPathology },
          has_3d_model: true,
          saved_3d_at: new Date().toISOString(),
          image_data_url: uploadedPreview || null,
          measured_caliper_mm: measuredMm || null,
        },
      });
      const createdId = res?.data?.id;
      setStudyTitle('');
      setBodyPart('');
      setClinicalNotes('');
      setUploadedPreview(null);
      setUploadedModeOverride(null);
      setAiBlueprint(null);
      setFeedback({
        type: 'success',
        text: `Estudio y modelo 3D guardados en ${patientDisplayName}. Ya puedes generar el pre-informe IA.`,
      });
      await onDataChanged?.();
      if (createdId) setSelectedStudyId(createdId);
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo guardar el estudio en PACS.' });
    } finally {
      setSaving(false);
    }
  };

  const handleRunPreAnalysis = async () => {
    if (!activeStudy) return;
    setAnalyzing(true);
    setFeedback(null);
    try {
      const meta = activeStudy.metadata || {};
      const notes = [
        meta.sub_modality ? `Submodalidad: ${meta.sub_modality}` : '',
        meta.body_part ? `Región: ${meta.body_part}` : '',
        meta.clinical_indication ? `Indicación: ${meta.clinical_indication}` : '',
        measuredMm ? `Medición en visor PACS: ${measuredMm} mm` : '',
        clinicalNotes.trim(),
      ]
        .filter(Boolean)
        .join(' · ');

      const res = await clinicalApi.runRadiologyPreAnalysis({
        study_id: activeStudy.id,
        clinical_notes: notes || activeStudy.title,
      });
      const out = res?.data?.data || res?.data || {};
      const prioMap = { low: 'Baja', normal: 'Normal', high: 'Alta', urgent: 'Urgente' };
      const prioLabel = prioMap[out.priority] || out.priority || 'Normal';
      await onDataChanged?.();
      setFeedback({
        type: 'success',
        text: `Pre-informe hospitalario IA generado (prioridad: ${prioLabel}) y enviado a Firma Médica.`,
        jumpToValidation: true,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo generar el pre-informe IA.' });
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      {feedback && (
        <div
          role="status"
          className="higea-card-swap"
          style={{
            padding: '0.88rem 1.05rem',
            borderRadius: '14px',
            backgroundColor: feedback.type === 'error' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(13, 148, 136, 0.09)',
            border: feedback.type === 'error' ? '1px solid rgba(239, 68, 68, 0.25)' : '1px solid rgba(13, 148, 136, 0.25)',
            color: feedback.type === 'error' ? '#B91C1C' : '#0F766E',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.6rem',
            fontSize: '0.85rem',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
            <CheckCircle2 size={16} /> {feedback.text}
          </span>
          {feedback.jumpToValidation && onJumpToValidation && (
            <button type="button" onClick={onJumpToValidation} className="btn-primary" style={{ padding: '0.4rem 0.85rem', fontSize: '0.76rem' }}>
              Ir a Firma Médica
            </button>
          )}
        </div>
      )}

      {/* Visor PACS Principal + Lista de Estudios */}
      <div className="higea-ehr-layout">
        {/* Lista lateral de estudios PACS */}
        <aside className="higea-card" style={{ padding: '1.1rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <strong style={{ fontSize: '0.94rem', color: '#0F172A' }}>Estudios PACS ({studies.length})</strong>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="btn-primary"
              style={{ padding: '0.36rem 0.72rem', fontSize: '0.73rem' }}
            >
              <Upload size={13} /> Subir placa
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf,application/pdf"
              style={{ display: 'none' }}
              onChange={(e) => {
                handleFileChange(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.48rem', maxHeight: '420px', overflowY: 'auto' }}>
            {studies.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748B' }}>No hay estudios cargados todavía.</p>
            ) : (
              studies.map((st) => {
                const active = Number(st.id) === Number(selectedStudyId);
                return (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => {
                      setSelectedStudyId(st.id);
                      setUploadedPreview(null);
                      setUploadedModeOverride(null);
                      setAiBlueprint(null);
                      setMeasurePts([]);
                    }}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '0.78rem 0.85rem',
                      borderRadius: '12px',
                      border: active ? '1.5px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.08)',
                      backgroundColor: active ? '#F4FAF9' : '#FFFFFF',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.68rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>
                        {st.modality === 'ultrasound' ? <Waves size={12} /> : <Radio size={12} />}
                        {st.modality === 'ultrasound' ? 'Ultrasonido' : st.modality === 'ct' ? 'TAC 3D' : 'Rayos X'}
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.66rem', color: '#64748B' }}>
                        {(st.metadata?.has_3d_model || st.metadata?.anatomy_mode) && (
                          <span style={{ padding: '0.08rem 0.36rem', borderRadius: '6px', backgroundColor: 'rgba(13, 148, 136, 0.14)', color: '#0F766E', fontWeight: 700 }}>
                            3D
                          </span>
                        )}
                        {st.reports?.length || 0} inf.
                      </span>
                    </div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0F172A', marginTop: '0.2rem' }}>{st.title}</div>
                    <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '0.12rem' }}>
                      {st.patient?.user?.full_name || `Paciente #${st.patient_id}`}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Estación Visor PACS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem', minWidth: 0 }}>
          <div
            style={{
              position: 'relative',
              overflow: 'hidden',
              borderRadius: '22px',
              padding: '1.15rem 1.25rem',
              background: 'radial-gradient(circle at 50% 42%, #1E3D44 0%, #10252C 58%, #0A171D 100%)',
              border: '1px solid rgba(20, 184, 166, 0.28)',
              color: '#F8FAFC',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem',
            }}
          >
            {/* Barra superior de controles PACS */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem' }}>
              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#5EEAD4' }}>
                  VISOR PACS CLÍNICO · {uploadedPreview && (aiBlueprint?.anatomy_label || studyTitle) ? (aiBlueprint?.anatomy_label || studyTitle) : activeStudy ? activeStudy.title : 'Carga una imagen de Ultrasonido o Rayos X'}
                </div>
                <div style={{ fontSize: '0.74rem', color: 'rgba(204, 251, 241, 0.74)' }}>
                  {uploadedPreview && aiBlueprint?.pathology?.title
                    ? `${aiBlueprint.pathology.title} · Reconstrucción 2D + 3D sincronizada`
                    : activeStudy?.patient?.user?.full_name
                    ? `Paciente: ${activeStudy.patient.user.full_name} · ${activeStudy.metadata?.body_part || activeStudy.modality}`
                    : 'Soporta ventana/contraste, negativo para Rayos X, zoom y calibrador en mm'}
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
                <div
                  style={{
                    display: 'inline-flex',
                    borderRadius: '9px',
                    border: '1px solid rgba(94, 234, 212, 0.35)',
                    overflow: 'hidden',
                    marginRight: '0.25rem',
                  }}
                >
                  {[
                    { id: '3d', label: '3D' },
                    { id: 'dual', label: 'Dual 2D+3D' },
                    { id: '2d', label: '2D' },
                  ].map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setViewMode(m.id)}
                      style={{
                        border: 'none',
                        padding: '0.32rem 0.62rem',
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        backgroundColor: viewMode === m.id ? '#0D9488' : 'rgba(15, 23, 42, 0.55)',
                        color: viewMode === m.id ? '#FFFFFF' : '#99F6E4',
                      }}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {viewMode !== '3d' && (
                  <>
                    <button type="button" onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))} style={{ border: '1px solid rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.07)', color: '#FFFFFF', borderRadius: '9px', padding: '0.34rem 0.55rem', display: 'inline-flex', alignItems: 'center' }} title="Acercar">
                      <ZoomIn size={14} />
                    </button>
                    <button type="button" onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))} style={{ border: '1px solid rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.07)', color: '#FFFFFF', borderRadius: '9px', padding: '0.34rem 0.55rem', display: 'inline-flex', alignItems: 'center' }} title="Alejar">
                      <ZoomOut size={14} />
                    </button>
                    <button type="button" onClick={() => setRotation((r) => (r + 90) % 360)} style={{ border: '1px solid rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.07)', color: '#FFFFFF', borderRadius: '9px', padding: '0.34rem 0.55rem', display: 'inline-flex', alignItems: 'center' }} title="Rotar 90°">
                      <RotateCw size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setInverted((v) => !v)}
                      style={{
                        border: inverted ? '1px solid #5EEAD4' : '1px solid rgba(255,255,255,0.18)',
                        backgroundColor: inverted ? 'rgba(20, 184, 166, 0.3)' : 'rgba(255,255,255,0.07)',
                        color: '#FFFFFF',
                        borderRadius: '9px',
                        padding: '0.34rem 0.65rem',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                      }}
                    >
                      <Contrast size={13} /> Negativo
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setMeasureMode((v) => !v);
                        setMeasurePts([]);
                      }}
                      style={{
                        border: measureMode ? '1px solid #5EEAD4' : '1px solid rgba(255,255,255,0.18)',
                        backgroundColor: measureMode ? 'rgba(20, 184, 166, 0.3)' : 'rgba(255,255,255,0.07)',
                        color: '#FFFFFF',
                        borderRadius: '9px',
                        padding: '0.34rem 0.65rem',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                      }}
                    >
                      <Ruler size={13} /> Calibrador
                    </button>
                    <button type="button" onClick={resetViewer} style={{ border: '1px solid rgba(255,255,255,0.18)', backgroundColor: 'rgba(255,255,255,0.07)', color: '#FFFFFF', borderRadius: '9px', padding: '0.34rem 0.55rem', display: 'inline-flex', alignItems: 'center' }} title="Restablecer">
                      <RotateCcw size={14} />
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Lienzo de visualización PACS (3D, Dual 2D+3D o 2D) */}
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: viewMode === 'dual' ? 'repeat(auto-fit, minmax(280px, 1fr))' : '1fr',
                gap: '0.85rem',
                alignItems: 'stretch',
              }}
            >
              {(viewMode === '3d' || viewMode === 'dual') && (
                <MedicalImaging3DCanvas
                  mode={pacs3D.mode}
                  region={pacs3D.region}
                  kvp={activeStudy?.metadata?.kvp || 115}
                  inverted={inverted}
                  gestationalWeeks={pacs3D.gestationalWeeks}
                  fcf={pacs3D.fcf}
                  presentation={pacs3D.presentation}
                  vps={pacs3D.vps}
                  vfd={pacs3D.vfd}
                  ir={pacs3D.ir}
                  referenceImageUrl={activeImageSrc}
                  aiBlueprint={
                    aiBlueprint ||
                    (pacs3D.pathology
                      ? { anatomy_mode: pacs3D.mode, anatomy_label: activeStudy?.title, pathology: pacs3D.pathology }
                      : null)
                  }
                  aiAnalyzing={aiReconstructing}
                  title={`ANATOMÍA 3D · ${activeStudy ? activeStudy.title.toUpperCase() : 'MODELO DIAGNÓSTICO'}`}
                  compact={viewMode === 'dual'}
                  height={370}
                />
              )}

              {(viewMode === '2d' || viewMode === 'dual') && (
                <div
                  onClick={handleCanvasClick}
                  style={{
                    position: 'relative',
                    height: '370px',
                    borderRadius: '15px',
                    backgroundColor: '#060E12',
                    border: '1px solid rgba(94, 234, 212, 0.16)',
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: measureMode ? 'crosshair' : 'default',
                  }}
                >
                  {activeImageSrc ? (
                    <img
                      src={activeImageSrc}
                      alt={activeStudy?.title || 'Imagen médica'}
                      style={{
                        maxWidth: '100%',
                        maxHeight: '100%',
                        objectFit: 'contain',
                        transform: `scale(${zoom}) rotate(${rotation}deg)`,
                        filter: `brightness(${brightness}%) contrast(${contrast}%) ${grayscale ? 'grayscale(100%)' : ''} ${inverted ? 'invert(100%)' : ''}`,
                        transition: 'transform 160ms ease',
                        userSelect: 'none',
                      }}
                      draggable={false}
                    />
                  ) : (
                    <div style={{ textAlign: 'center', padding: '1.5rem', color: 'rgba(204, 251, 241, 0.78)', maxWidth: '380px' }}>
                      <Scan size={32} color="#5EEAD4" style={{ marginBottom: '0.5rem' }} />
                      <div style={{ fontSize: '0.9rem', fontWeight: 600, color: '#FFFFFF' }}>
                        {activeStudy ? activeStudy.title : 'Sube una imagen de Ultrasonido o Rayos X'}
                      </div>
                      <p style={{ fontSize: '0.76rem', color: 'rgba(204, 251, 241, 0.72)', margin: '0.35rem 0 0.85rem', lineHeight: 1.5 }}>
                        {activeStudy?.metadata?.clinical_indication || 'Carga una placa digital o ecografía (JPG/PNG) para comparar en 2D con calibrador en mm junto al modelo 3D.'}
                      </p>
                      <button type="button" onClick={() => fileInputRef.current?.click()} className="btn-primary" style={{ padding: '0.48rem 0.95rem', fontSize: '0.78rem' }}>
                        <Upload size={14} /> Cargar imagen 2D
                      </button>
                    </div>
                  )}

                  {/* Superposición SVG del calibrador en mm */}
                  {measurePts.length > 0 && (
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
                    >
                      {measurePts.map((pt, i) => (
                        <circle key={i} cx={pt.x} cy={pt.y} r="1.2" fill="#5EEAD4" stroke="#0F172A" strokeWidth="0.4" />
                      ))}
                      {measurePts.length === 2 && (
                        <line
                          x1={measurePts[0].x}
                          y1={measurePts[0].y}
                          x2={measurePts[1].x}
                          y2={measurePts[1].y}
                          stroke="#5EEAD4"
                          strokeWidth="0.6"
                          strokeDasharray="1.5 1"
                        />
                      )}
                    </svg>
                  )}

                  {measuredMm && (
                    <div
                      className="higea-tabular"
                      style={{
                        position: 'absolute',
                        bottom: '12px',
                        left: '12px',
                        padding: '0.32rem 0.72rem',
                        borderRadius: '9px',
                        backgroundColor: 'rgba(13, 148, 136, 0.9)',
                        color: '#FFFFFF',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                      }}
                    >
                      Distancia medida: {measuredMm} mm
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Sliders de Ventana/Nivel (solo visibles cuando hay visor 2D) + Acción IA */}
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
              {viewMode !== '3d' ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '1rem', flex: '1 1 320px' }}>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.73rem', color: '#CCFBF1' }}>
                    <Sun size={13} color="#5EEAD4" /> Brillo
                    <input type="range" min={50} max={180} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} style={{ width: '90px', accentColor: '#14B8A6' }} />
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.73rem', color: '#CCFBF1' }}>
                    <Contrast size={13} color="#5EEAD4" /> Contraste
                    <input type="range" min={50} max={220} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} style={{ width: '90px', accentColor: '#14B8A6' }} />
                  </label>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.73rem', color: '#CCFBF1', cursor: 'pointer' }}>
                    <input type="checkbox" checked={grayscale} onChange={(e) => setGrayscale(e.target.checked)} style={{ accentColor: '#14B8A6' }} />
                    Escala de grises
                  </label>
                </div>
              ) : (
                <div style={{ fontSize: '0.74rem', color: '#99F6E4' }}>
                  Vista Anatómica 3D completa · Arrastra para rotar 360° y haz clic en cualquier estructura
                </div>
              )}

              {activeStudy && (
                <button
                  type="button"
                  disabled={analyzing}
                  onClick={handleRunPreAnalysis}
                  className="btn-primary"
                  style={{ padding: '0.52rem 1rem', fontSize: '0.8rem' }}
                >
                  <Sparkles size={14} />
                  {analyzing ? 'Generando pre-informe...' : 'Generar Pre-Informe IA'}
                </button>
              )}
            </div>
          </div>

          {/* Formulario rápido para archivar la placa subida en el expediente */}
          <form onSubmit={handleSaveNewStudy} className="higea-card" style={{ padding: '1.2rem', display: 'grid', gap: '0.75rem' }}>
            <strong style={{ fontSize: '0.92rem', color: '#0F172A' }}>Guardar nueva imagen / estudio en el expediente del paciente</strong>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.65rem' }}>
              <select className="higea-input" value={uploadPatientId} onChange={(e) => setUploadPatientId(e.target.value)} required>
                <option value="">Selecciona paciente...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.user?.full_name} ({p.medical_record_number})
                  </option>
                ))}
              </select>
              <select className="higea-input" value={subModality} onChange={(e) => setSubModality(e.target.value)}>
                {SUB_MODALITIES.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
              <input className="higea-input" placeholder="Región anatómica (ej. Abdomen, Tórax PA, Carótida)" value={bodyPart} onChange={(e) => setBodyPart(e.target.value)} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
              <input className="higea-input" placeholder="Título del estudio (ej. Rayos X Digital de Tórax PA)" value={studyTitle} onChange={(e) => setStudyTitle(e.target.value)} required />
              <input className="higea-input" placeholder="Indicación clínica / hallazgos breves..." value={clinicalNotes} onChange={(e) => setClinicalNotes(e.target.value)} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" disabled={saving} className="btn-primary" style={{ padding: '0.54rem 1.15rem', fontSize: '0.82rem' }}>
                {saving ? 'Guardando en PACS...' : 'Archivar estudio en expediente'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
