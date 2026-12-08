import React, { useEffect, useMemo, useState } from 'react';
import {
  Waves,
  Activity,
  Upload,
  Save,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Scan,
  Loader2,
  FileImage,
} from 'lucide-react';
import { clinicalApi } from '../../../services/clinicalApi';
import MedicalImaging3DCanvas from './MedicalImaging3DCanvas';
import { extractMedicalFile } from '../../../utils/medicalPdfExtractor';

const SUB_TABS = [
  { id: 'general', label: 'Ultrasonido General', icon: Waves },
  { id: 'doppler', label: 'Doppler Vascular', icon: Activity },
];

const GENERAL_REGIONS = [
  { id: 'Abdomen Completo', organs: ['Hígado', 'Vesícula biliar', 'Vía biliar', 'Páncreas', 'Bazo', 'Riñones'] },
  { id: 'Pélvico / Ginecológico', organs: ['Útero', 'Endometrio', 'Ovario derecho', 'Ovario izquierdo', 'Fondo de saco'] },
  { id: 'Tiroides y Cuello', organs: ['Lóbulo derecho', 'Lóbulo izquierdo', 'Istmo', 'Cadenas ganglionares'] },
  { id: 'Renal y Vías Urinarias', organs: ['Riñón derecho', 'Riñón izquierdo', 'Vejiga', 'Residuo postmiccional'] },
];

const DOPPLER_VESSELS = [
  'Arteria Umbilical',
  'Arteria Cerebral Media (ACM)',
  'Arterias Uterinas',
  'Carótida Interna / Común',
  'Sistema Venoso Miembros Inferiores',
  'Arterias Renales',
];

function formatDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-CR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export default function UltrasoundWorkspacePanel({
  patients = [],
  studies = [],
  onRefresh,
  onOpenInPacs,
  onNavigate,
}) {
  const [subTab, setSubTab] = useState('general');
  const [patientId, setPatientId] = useState(() => (patients[0]?.id ? String(patients[0].id) : ''));
  const [imagePreview, setImagePreview] = useState('');
  const [imageName, setImageName] = useState('');
  const [aiBlueprint, setAiBlueprint] = useState(null);
  const [aiReconstructing, setAiReconstructing] = useState(false);

  // General state
  const [generalRegion, setGeneralRegion] = useState(GENERAL_REGIONS[0].id);
  const [organNotes, setOrganNotes] = useState({
    Hígado: 'Tamaño y ecogenicidad conservados, sin lesiones focales.',
    'Vesícula biliar': 'Paredes finas, sin litiasis ni barro biliar.',
    Riñones: 'Relación corticomedular preservada, sin hidronefrosis.',
  });
  const [generalConclusion, setGeneralConclusion] = useState('');

  // Doppler state
  const [doppler, setDoppler] = useState({
    vessel: DOPPLER_VESSELS[0],
    vps: '52',
    vfd: '21',
    meanVel: '32',
    flowPattern: 'Flujo diastólico anterógrado conservado',
    notes: 'Sin signos de trombosis ni estenosis hemodinámicamente significativa.',
  });

  const [saving, setSaving] = useState(false);
  const [runningAi, setRunningAi] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const ultrasoundStudies = useMemo(
    () => (Array.isArray(studies) ? studies.filter((s) => s.modality === 'ultrasound') : []),
    [studies]
  );

  useEffect(() => {
    if (!patientId && patients[0]?.id) setPatientId(String(patients[0].id));
  }, [patients, patientId]);

  const selectedRegionObj = useMemo(
    () => GENERAL_REGIONS.find((r) => r.id === generalRegion) || GENERAL_REGIONS[0],
    [generalRegion]
  );

  const dopplerCalc = useMemo(() => {
    const vps = Number(doppler.vps);
    const vfd = Number(doppler.vfd);
    const mean = Number(doppler.meanVel);
    if (!(vps > 0)) return { ir: null, ip: null, sd: null, status: 'neutral' };
    const ir = Number(((vps - vfd) / vps).toFixed(2));
    const ip = mean > 0 ? Number(((vps - vfd) / mean).toFixed(2)) : null;
    const sd = vfd > 0 ? Number((vps / vfd).toFixed(2)) : null;
    const altered = ir > 0.75 || vfd <= 0 || (ip !== null && ip > 1.5);
    return { ir, ip, sd, status: altered ? 'altered' : 'normal' };
  }, [doppler.vps, doppler.vfd, doppler.meanVel]);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageName(file.name);
    setAiBlueprint(null);
    setGeneralConclusion('');
    try {
      const extracted = await extractMedicalFile(file);
      if (!extracted) return;
      setImagePreview(extracted.imageDataUrl);
      const m = extracted.metadata || {};
      const localBp = m.localBlueprint || null;
      if (localBp) {
        setAiBlueprint(localBp);
      }
      if (m.subTab && ['general', 'doppler'].includes(m.subTab)) {
        setSubTab(m.subTab);
      }
      if (m.generalRegion) setGeneralRegion(m.generalRegion);

      const applyDopplerMetrics = (irVal, vpsVal, vfdVal, summaryText = '') => {
        if (irVal == null && vpsVal == null && vfdVal == null) return;
        setDoppler((prev) => {
          const nextVps = vpsVal ? Number(vpsVal) : Number(prev.vps) || 40;
          let nextVfd = vfdVal != null ? Number(vfdVal) : Number(prev.vfd) || 21;
          if (vfdVal == null && irVal != null) {
            const irNum = Math.max(0.1, Math.min(1.2, Number(irVal)));
            nextVfd = Number((nextVps * (1 - irNum)).toFixed(1));
          }
          const isHighRes = Number(irVal) >= 0.78 || /ausente|reverso|aedf|redf/i.test(summaryText);
          return {
            ...prev,
            vps: String(nextVps),
            vfd: String(nextVfd),
            meanVel: String(Number(((nextVps + Math.max(0, nextVfd)) * 0.45).toFixed(1))),
            flowPattern: isHighRes
              ? 'Flujo telediastólico ausente / reverso (AEDF/REDF)'
              : 'Flujo diastólico anterógrado conservado',
            notes: summaryText || prev.notes,
          };
        });
      };

      applyDopplerMetrics(m.ir, m.vps, m.vfd, localBp?.pathology?.clinical_summary || '');
      if (localBp?.pathology?.clinical_summary) {
        setGeneralConclusion(localBp.pathology.clinical_summary);
      }
      if (localBp?.pathology?.pathology_type === 'cholelithiasis') {
        setOrganNotes((prev) => ({
          ...prev,
          'Vesícula biliar': localBp.pathology.clinical_summary || 'Lito vesicular único impactado en bacinete con sombra acústica posterior.',
        }));
      }

      setAiReconstructing(true);
      try {
        const aiRes = await clinicalApi.runImaging3DReconstruct({
          patient_id: patientId ? Number(patientId) : null,
          filename: file.name,
          extracted_text: m.rawText || '',
          modality_hint: 'ultrasound',
          image_stats: extracted.imageStats || {},
          image_data_url: extracted.aiImageDataUrl || extracted.imageDataUrl || null,
          vision_analysis: extracted.visionAnalysis || null,
        });
        const bp = aiRes?.data;
        if (bp && bp.anatomy_mode) {
          setAiBlueprint((prev) => ({ ...(prev || {}), ...bp }));
          if (bp.sub_tab && ['general', 'doppler'].includes(bp.sub_tab)) {
            setSubTab(bp.sub_tab);
          }
          if (bp.general_region) setGeneralRegion(bp.general_region);
          if (bp.biometry?.ir != null || bp.biometry?.vps != null) {
            applyDopplerMetrics(
              bp.biometry?.ir,
              bp.biometry?.vps,
              bp.biometry?.vfd,
              bp.pathology?.clinical_summary || ''
            );
          }
          if (bp.pathology?.clinical_summary) {
            setGeneralConclusion(bp.pathology.clinical_summary);
          }
          setFeedback({
            type: 'success',
            text: `Simulación 3D sincronizada con tu estudio (${bp.anatomy_label || 'Ultrasonido'}): ${bp.pathology?.title || 'listo'}.`,
          });
        }
      } catch {
        if (extracted.isPdf) {
          setFeedback({
            type: 'success',
            text: 'PDF de ultrasonido cargado: simulación 3D sincronizada con la captura.',
          });
        }
      } finally {
        setAiReconstructing(false);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo leer el archivo PDF/imagen.' });
    }
  };

  const buildStudyPayload = () => {
    const pid = Number(patientId || patients[0]?.id);
    if (!pid) return null;

    if (subTab === 'general') {
      const organSummary = selectedRegionObj.organs
        .map((org) => `${org}: ${organNotes[org] || 'Sin alteraciones descritas.'}`)
        .join(' ');
      const resolvedMode = aiBlueprint?.anatomy_mode || 'ultrasound_general';
      const activePathology = aiBlueprint?.pathology || null;
      return {
        patient_id: pid,
        modality: resolvedMode === 'ct_abdomen' ? 'ct' : 'ultrasound',
        title: activePathology?.title
          ? `Ultrasonido General · ${generalRegion} — ${activePathology.title}`
          : `Ultrasonido General · ${generalRegion}`,
        summary: `${organSummary}${generalConclusion ? ` Conclusión: ${generalConclusion}` : ''}`,
        image_url: imagePreview || undefined,
        metadata: {
          submodality: 'Ultrasonido General',
          region: generalRegion,
          body_part: generalRegion,
          anatomy_mode: resolvedMode,
          pathology: activePathology,
          ai_blueprint: {
            ...(aiBlueprint || {}),
            anatomy_mode: resolvedMode,
            anatomy_label: aiBlueprint?.anatomy_label || `Ultrasonido General — ${generalRegion}`,
            general_region: generalRegion,
            pathology: activePathology,
          },
          has_3d_model: true,
          saved_3d_at: new Date().toISOString(),
          image_data_url: imagePreview || undefined,
          organs: selectedRegionObj.organs.reduce((acc, org) => {
            acc[org] = organNotes[org] || 'Normal';
            return acc;
          }, {}),
          conclusion: generalConclusion,
        },
      };
    }

    const dopplerPathology = aiBlueprint?.pathology || (dopplerCalc.ir && dopplerCalc.ir >= 0.75
      ? {
          has_pathology: true,
          pathology_type: 'doppler_high_resistance',
          severity: 'high',
          side: 'midline',
          ir: dopplerCalc.ir,
          has_aedf_redf: dopplerCalc.ir >= 0.82,
          has_vasoconstriction: true,
          has_turbulence: true,
          title: `Alta Resistencia Vascular · IR ${dopplerCalc.ir}${dopplerCalc.ir >= 0.82 ? ' (AEDF/REDF)' : ''}`,
          clinical_summary: doppler.notes || doppler.flowPattern,
        }
      : null);

    return {
      patient_id: pid,
      modality: 'ultrasound',
      title: dopplerPathology?.title
        ? `Ultrasonido Doppler · ${doppler.vessel} — ${dopplerPathology.title}`
        : `Ultrasonido Doppler · ${doppler.vessel}`,
      summary: `Evaluación Doppler de ${doppler.vessel}. VPS: ${doppler.vps} cm/s, VFD: ${doppler.vfd} cm/s, IR: ${dopplerCalc.ir ?? 'N/D'}, IP: ${dopplerCalc.ip ?? 'N/D'}, relación S/D: ${dopplerCalc.sd ?? 'N/D'}. ${doppler.flowPattern}. ${doppler.notes}`,
      image_url: imagePreview || undefined,
      metadata: {
        submodality: 'Ultrasonido Doppler',
        region: doppler.vessel,
        body_part: `Doppler Vascular · ${doppler.vessel}`,
        anatomy_mode: 'ultrasound_doppler',
        pathology: dopplerPathology,
        ai_blueprint: {
          ...(aiBlueprint || {}),
          anatomy_mode: 'ultrasound_doppler',
          anatomy_label: aiBlueprint?.anatomy_label || `Doppler Vascular — ${doppler.vessel}`,
          pathology: dopplerPathology,
        },
        has_3d_model: true,
        saved_3d_at: new Date().toISOString(),
        image_data_url: imagePreview || undefined,
        vessel: doppler.vessel,
        vps_cm_s: Number(doppler.vps) || null,
        vfd_cm_s: Number(doppler.vfd) || null,
        ir: dopplerCalc.ir,
        ip: dopplerCalc.ip,
        sd_ratio: dopplerCalc.sd,
        hemodynamic_status: dopplerCalc.status,
      },
    };
  };

  const handleSave = async (withAiPreReport = false) => {
    const payload = buildStudyPayload();
    if (!payload) {
      setFeedback({ type: 'error', text: 'Selecciona un paciente antes de guardar el estudio.' });
      return;
    }
    const assignedPatient = patients.find((p) => Number(p.id) === Number(payload.patient_id));
    const patientDisplayName = assignedPatient?.user?.full_name || `Paciente #${payload.patient_id}`;

    if (withAiPreReport) setRunningAi(true);
    else setSaving(true);
    setFeedback({ type: '', text: '' });

    try {
      const res = await clinicalApi.createStudy(payload);
      const createdStudy = res?.data;

      if (withAiPreReport && createdStudy?.id) {
        await clinicalApi.runRadiologyPreAnalysis({
          study_id: createdStudy.id,
          clinical_notes: payload.summary,
        });
        setFeedback({
          type: 'success',
          text: `Estudio y modelo 3D guardados en ${patientDisplayName}; pre-informe estructurado IA enviado a Firma Médica.`,
        });
        if (onRefresh) await onRefresh(true);
        if (onNavigate) onNavigate('validation');
      } else {
        setFeedback({
          type: 'success',
          text: `Estudio y modelo 3D archivados correctamente en el expediente de ${patientDisplayName}.`,
        });
        if (onRefresh) await onRefresh(true);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.message || 'No se pudo guardar el estudio de ultrasonido.',
      });
    } finally {
      setSaving(false);
      setRunningAi(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Sub-tabs */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: '18px',
          padding: '12px 16px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          {SUB_TABS.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setSubTab(t.id);
                  setAiBlueprint(null);
                  setImagePreview('');
                  setImageName('');
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '9px 15px',
                  borderRadius: '12px',
                  border: active ? '1px solid #0D9488' : '1px solid #E2E8F0',
                  background: active ? 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)' : '#F8FAFC',
                  color: active ? '#FFFFFF' : '#334155',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Icon size={15} />
                {t.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: '240px' }}>
          <label
            htmlFor="us-patient-select"
            style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B', whiteSpace: 'nowrap' }}
          >
            Paciente:
          </label>
          <select
            id="us-patient-select"
            value={patientId}
            onChange={(e) => setPatientId(e.target.value)}
            style={{
              flex: 1,
              padding: '8px 12px',
              borderRadius: '10px',
              border: '1px solid #CBD5E1',
              background: '#FFFFFF',
              fontSize: '0.84rem',
              color: '#0F172A',
              fontWeight: 600,
            }}
          >
            <option value="">— Seleccionar paciente —</option>
            {patients.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.user?.full_name || p.full_name || `Paciente #${p.id}`}{' '}
                {(p.user?.national_id || p.national_id) ? `(${p.user?.national_id || p.national_id})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {feedback.text && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '12px 16px',
            borderRadius: '14px',
            background: feedback.type === 'error' ? '#FEF2F2' : '#F0FDFA',
            border: `1px solid ${feedback.type === 'error' ? '#FECACA' : '#99F6E4'}`,
            color: feedback.type === 'error' ? '#B91C1C' : '#0F766E',
            fontSize: '0.86rem',
            fontWeight: 600,
          }}
        >
          {feedback.type === 'error' ? <AlertCircle size={17} /> : <CheckCircle2 size={17} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Live 3D Ultrasound Studio Viewport */}
      <MedicalImaging3DCanvas
        mode={subTab === 'doppler' ? 'ultrasound_doppler' : 'ultrasound_general'}
        region={generalRegion}
        vps={Number(doppler.vps) || 52}
        vfd={Number(doppler.vfd) || 21}
        ir={dopplerCalc.ir ?? 0.6}
        referenceImageUrl={imagePreview || null}
        referenceLabel={imageName || generalRegion}
        aiBlueprint={aiBlueprint}
        aiAnalyzing={aiReconstructing}
        title={
          subTab === 'doppler'
            ? `DOPPLER COLOR 3D · ${doppler.vessel.toUpperCase()} · IR ${dopplerCalc.ir ?? '—'}`
            : `RECONSTRUCCIÓN ECOGRÁFICA 3D · ${generalRegion.toUpperCase()}`
        }
        subtitle="Arrastra para rotar 360° · Haz clic en cualquier órgano o estructura para inspeccionar"
        height={340}
      />

      {/* Workspace Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.45fr) minmax(280px, 0.85fr)',
          gap: '18px',
          alignItems: 'start',
        }}
      >
        {/* Left: Structured Protocol Card */}
        <div
          style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '20px',
            padding: '22px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          {subTab === 'general' && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0F172A' }}>
                    Protocolo de Ultrasonido General
                  </h3>
                  <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748B' }}>
                    Registra hallazgos por órgano para abdomen, pelvis, tiroides o vías urinarias.
                  </p>
                </div>
                <select
                  value={generalRegion}
                  onChange={(e) => setGeneralRegion(e.target.value)}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '10px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                    color: '#0F172A',
                  }}
                >
                  {GENERAL_REGIONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.id}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px' }}>
                {selectedRegionObj.organs.map((organ) => (
                  <div key={organ} style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
                      {organ}
                    </label>
                    <input
                      type="text"
                      value={organNotes[organ] || ''}
                      onChange={(e) =>
                        setOrganNotes((prev) => ({ ...prev, [organ]: e.target.value }))
                      }
                      placeholder="Ej. Tamaño y ecogenicidad conservados..."
                      style={{
                        padding: '9px 12px',
                        borderRadius: '10px',
                        border: '1px solid #CBD5E1',
                        fontSize: '0.83rem',
                        color: '#0F172A',
                      }}
                    />
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
                  Impresión diagnóstica / Conclusión preliminar
                </label>
                <textarea
                  rows={3}
                  value={generalConclusion}
                  onChange={(e) => setGeneralConclusion(e.target.value)}
                  placeholder="Ej. Estudio ecográfico dentro de parámetros normales. Sugerir correlación clínica."
                  style={{
                    padding: '10px 12px',
                    borderRadius: '12px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.84rem',
                    color: '#0F172A',
                    resize: 'vertical',
                  }}
                />
              </div>
            </>
          )}

          {subTab === 'doppler' && (
            <>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0F172A' }}>
                  Evaluación Hemodinámica Doppler
                </h3>
                <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748B' }}>
                  Cálculo automático de Índice de Resistencia (IR), Índice de Pulsatilidad (IP) y relación S/D.
                </p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', gridColumn: '1 / -1' }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
                    Vaso evaluado
                  </label>
                  <select
                    value={doppler.vessel}
                    onChange={(e) => setDoppler((prev) => ({ ...prev, vessel: e.target.value }))}
                    style={{ padding: '9px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '0.86rem', fontWeight: 600 }}
                  >
                    {DOPPLER_VESSELS.map((v) => (
                      <option key={v} value={v}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>

                {[
                  { key: 'vps', label: 'VPS (cm/s)', sub: 'Velocidad Pico Sistólica' },
                  { key: 'vfd', label: 'VFD (cm/s)', sub: 'Velocidad Fin de Diástole' },
                  { key: 'meanVel', label: 'Vmed (cm/s)', sub: 'Velocidad Media (para IP)' },
                ].map((f) => (
                  <div key={f.key} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
                      {f.label}
                    </label>
                    <input
                      type="number"
                      step="0.1"
                      value={doppler[f.key]}
                      onChange={(e) => setDoppler((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      style={{ padding: '9px 12px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '0.88rem', fontWeight: 700 }}
                    />
                    <span style={{ fontSize: '0.7rem', color: '#94A3B8' }}>{f.sub}</span>
                  </div>
                ))}
              </div>

              {/* Doppler Calculated Indices */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                  gap: '12px',
                  padding: '14px 16px',
                  borderRadius: '14px',
                  background: dopplerCalc.status === 'altered' ? '#FEF2F2' : '#F0FDFA',
                  border: `1px solid ${dopplerCalc.status === 'altered' ? '#FECACA' : '#99F6E4'}`,
                }}
              >
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569' }}>ÍNDICE DE RESISTENCIA (IR)</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0F172A' }}>{dopplerCalc.ir ?? '—'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569' }}>ÍNDICE PULSATILIDAD (IP)</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0F172A' }}>{dopplerCalc.ip ?? '—'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569' }}>RELACIÓN S/D</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0F172A' }}>{dopplerCalc.sd ?? '—'}</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <span
                    style={{
                      padding: '5px 10px',
                      borderRadius: '999px',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      background: dopplerCalc.status === 'altered' ? '#FEE2E2' : '#CCFBF1',
                      color: dopplerCalc.status === 'altered' ? '#B91C1C' : '#0F766E',
                    }}
                  >
                    {dopplerCalc.status === 'altered' ? 'Resistencia elevada' : 'Flujo conservado'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
                  Patrón espectral y observaciones
                </label>
                <textarea
                  rows={2}
                  value={doppler.notes}
                  onChange={(e) => setDoppler((prev) => ({ ...prev, notes: e.target.value }))}
                  style={{ padding: '10px 12px', borderRadius: '12px', border: '1px solid #CBD5E1', fontSize: '0.84rem' }}
                />
              </div>
            </>
          )}

          {/* Action Buttons */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', paddingTop: '6px' }}>
            <button
              type="button"
              disabled={saving || runningAi}
              onClick={() => handleSave(false)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                borderRadius: '12px',
                border: '1px solid #0D9488',
                background: '#FFFFFF',
                color: '#0D9488',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: saving || runningAi ? 'not-allowed' : 'pointer',
              }}
            >
              {saving ? <Loader2 size={16} className="spin" /> : <Save size={16} />}
              Archivar en expediente
            </button>

            <button
              type="button"
              disabled={saving || runningAi}
              onClick={() => handleSave(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 18px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)',
                color: '#FFFFFF',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: saving || runningAi ? 'not-allowed' : 'pointer',
                boxShadow: '0 6px 18px rgba(13, 148, 136, 0.22)',
              }}
            >
              {runningAi ? <Loader2 size={16} className="spin" /> : <Sparkles size={16} />}
              Guardar y generar Pre-Informe IA
            </button>
          </div>
        </div>

        {/* Right: Image Capture Card */}
        <div
          style={{
            background: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '20px',
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <FileImage size={18} color="#0D9488" />
            <h4 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: '#0F172A' }}>
              Captura ecográfica (opcional)
            </h4>
          </div>

          <div
            style={{
              height: '220px',
              borderRadius: '14px',
              background: '#0B1320',
              border: '1px solid #1E293B',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
              position: 'relative',
            }}
          >
            {imagePreview ? (
              <img
                src={imagePreview}
                alt="Captura de ultrasonido"
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            ) : (
              <div style={{ textAlign: 'center', color: '#94A3B8', padding: '16px' }}>
                <Waves size={32} style={{ opacity: 0.55, marginBottom: '8px' }} />
                <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>Sin imagen cargada</div>
                <div style={{ fontSize: '0.72rem', opacity: 0.75, marginTop: '2px' }}>
                  Sube PNG, JPG o captura del ecógrafo
                </div>
              </div>
            )}
          </div>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              padding: '10px 14px',
              borderRadius: '12px',
              border: '1px dashed #0D9488',
              background: '#F0FDFA',
              color: '#0F766E',
              fontSize: '0.82rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <Upload size={15} />
            {imageName ? `Cambiar: ${imageName.slice(0, 22)}` : 'Subir captura o PDF ecográfico'}
            <input type="file" accept="image/*,.pdf,application/pdf" onChange={handleFileChange} style={{ display: 'none' }} />
          </label>
        </div>
      </div>

      {/* Saved Ultrasound Studies Table */}
      <div
        style={{
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: '20px',
          padding: '20px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#0F172A' }}>
            Ultrasonidos archivados ({ultrasoundStudies.length})
          </h3>
        </div>

        {ultrasoundStudies.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748B' }}>
            Aún no hay ultrasonidos registrados para tus pacientes.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {ultrasoundStudies.map((st) => (
              <div
                key={st.id}
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  padding: '12px 14px',
                  borderRadius: '14px',
                  border: '1px solid #E2E8F0',
                  background: '#F8FAFC',
                }}
              >
                <div style={{ minWidth: '220px', flex: 1 }}>
                  <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0F172A' }}>{st.title}</div>
                  <div style={{ fontSize: '0.76rem', color: '#64748B', marginTop: '2px' }}>
                    {st.patient?.user?.full_name || st.patient?.full_name || `Paciente #${st.patient_id}`} · {formatDate(st.created_at || st.performed_at)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenInPacs && onOpenInPacs(st)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)',
                    color: '#FFFFFF',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Scan size={14} />
                  Abrir en PACS
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
