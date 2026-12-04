import React, { useEffect, useMemo, useState } from 'react';
import {
  Radio,
  Upload,
  Save,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Scan,
  Loader2,
  Contrast,
  SlidersHorizontal,
} from 'lucide-react';
import { clinicalApi } from '../../../services/clinicalApi';
import MedicalImaging3DCanvas from './MedicalImaging3DCanvas';
import { extractMedicalFile } from '../../../utils/medicalPdfExtractor';

function mapXrayRegionTo3DMode(regionId) {
  const r = String(regionId || '').toLowerCase();
  if (r.includes('columna')) return 'xray_spine';
  if (r.includes('extrem')) return 'xray_limb';
  if (r.includes('abdom')) return 'xray_abdomen';
  if (r.includes('senos')) return 'xray_sinus';
  return 'xray_thorax';
}

const XRAY_REGIONS = [
  {
    id: 'Tórax PA y Lateral',
    defaultKvp: 115,
    defaultMas: 4.5,
    projections: ['Posteroanterior (PA)', 'PA + Lateral Izquierda', 'Anteroposterior (AP) portátil'],
    checklist: [
      'Campos pulmonares bien ventilados, sin infiltrados ni consolidaciones',
      'Silueta cardiomediastínica de tamaño y morfología conservados (ICT < 0.5)',
      'Ángulos costofrénicos y cardiofrénicos libres',
      'Estructuras óseas torácicas y partes blandas sin alteraciones agudas',
    ],
  },
  {
    id: 'Columna Cervical / Lumbar',
    defaultKvp: 82,
    defaultMas: 28,
    projections: ['AP + Lateral', 'AP + Lateral + Oblicuas', 'Dinámicas en flexión y extensión'],
    checklist: [
      'Alineación vertebral conservada sin listesis significativa',
      'Altura de cuerpos vertebrales preservada, sin fracturas por compresión',
      'Espacios intervertebrales de amplitud conservada',
      'Pedículos y elementos posteriores íntegros',
    ],
  },
  {
    id: 'Extremidades / Traumatología',
    defaultKvp: 60,
    defaultMas: 6,
    projections: ['AP + Lateral', 'AP + Oblicua', 'Comparativa bilateral'],
    checklist: [
      'Cortical ósea continua, sin trazos de fractura agudos visibles',
      'Relaciones articulares congruentes, sin luxación ni subluxación',
      'Densidad mineral ósea conservada para la edad',
      'Partes blandas sin cuerpos extraños radiopacos ni derrame evidente',
    ],
  },
  {
    id: 'Abdomen Simple',
    defaultKvp: 78,
    defaultMas: 24,
    projections: ['Decúbito supino', 'Bipedestación + Supino'],
    checklist: [
      'Distribución de gas intestinal dentro de límites habituales',
      'Ausencia de niveles hidroaéreos patológicos o neumoperitoneo',
      'Líneas del psoas y siluetas renales parcialmente identificables',
      'Sin imágenes cálcicas proyectadas en trayecto ureteral o vesicular',
    ],
  },
  {
    id: 'Senos Paranasales',
    defaultKvp: 74,
    defaultMas: 14,
    projections: ['Waters (mentonasoplaca)', 'Caldwell + Waters'],
    checklist: [
      'Senos maxilares y frontales adecuadamente neumatizados',
      'Sin niveles hidroaéreos ni engrosamiento mucoso significativo',
      'Tabique nasal centrado, sin fractura evidente',
    ],
  },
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

export default function DigitalXrayPanel({
  patients = [],
  studies = [],
  onRefresh,
  onOpenInPacs,
  onNavigate,
}) {
  const [patientId, setPatientId] = useState(() => (patients[0]?.id ? String(patients[0].id) : ''));
  const [regionId, setRegionId] = useState(XRAY_REGIONS[0].id);
  const [projection, setProjection] = useState(XRAY_REGIONS[0].projections[0]);
  const [laterality, setLaterality] = useState('Bilateral / No aplica');
  const [kvp, setKvp] = useState(String(XRAY_REGIONS[0].defaultKvp));
  const [mas, setMas] = useState(String(XRAY_REGIONS[0].defaultMas));
  const [checkedItems, setCheckedItems] = useState(() =>
    XRAY_REGIONS[0].checklist.reduce((acc, item) => ({ ...acc, [item]: true }), {})
  );
  const [additionalFindings, setAdditionalFindings] = useState('');
  const [imagePreview, setImagePreview] = useState('');
  const [imageName, setImageName] = useState('');
  const [aiBlueprint, setAiBlueprint] = useState(null);
  const [aiReconstructing, setAiReconstructing] = useState(false);
  const [limbSubpart, setLimbSubpart] = useState('xray_limb'); // 'xray_limb' | 'xray_forearm' | 'xray_leg' | 'xray_humerus' | 'xray_ankle'
  const [simulateFracture, setSimulateFracture] = useState(false);
  const [negativePreview, setNegativePreview] = useState(false);
  const [contrastBoost, setContrastBoost] = useState(115);

  const [saving, setSaving] = useState(false);
  const [runningAi, setRunningAi] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  const regionObj = useMemo(
    () => XRAY_REGIONS.find((r) => r.id === regionId) || XRAY_REGIONS[0],
    [regionId]
  );

  const xrayStudies = useMemo(
    () => (Array.isArray(studies) ? studies.filter((s) => s.modality === 'xray') : []),
    [studies]
  );

  useEffect(() => {
    if (!patientId && patients[0]?.id) setPatientId(String(patients[0].id));
  }, [patients, patientId]);

  const syncChecklistForPathology = (regionDef, hasFracture) => {
    const next = {};
    for (const item of regionDef.checklist) {
      const contradictsFracture =
        hasFracture &&
        /sin trazos de fractura|sin fracturas por compresi|sin fractura evidente|sin alteraciones agudas|sin niveles hidroa/i.test(
          item
        );
      next[item] = !contradictsFracture;
    }
    setCheckedItems(next);
  };

  const handleRegionChange = (newRegionId) => {
    const next = XRAY_REGIONS.find((r) => r.id === newRegionId) || XRAY_REGIONS[0];
    setRegionId(next.id);
    setProjection(next.projections[0]);
    setKvp(String(next.defaultKvp));
    setMas(String(next.defaultMas));
    setCheckedItems(next.checklist.reduce((acc, item) => ({ ...acc, [item]: true }), {}));
    setAiBlueprint(null);
    setSimulateFracture(false);
    setImagePreview('');
    setImageName('');
  };

  const buildRegionDefaultPathology = (targetMode) => {
    if (targetMode === 'xray_thorax') {
      return {
        has_pathology: true,
        pathology_type: 'fracture',
        severity: 'high',
        target_bones: ['right-fifth-rib', 'right-sixth-rib', 'right-seventh-rib'],
        title: 'Fracturas Costales Arcos Medios Derechos (5.º–7.º)',
        clinical_summary: 'Trazo de fractura oblicuo segmentario en 5.º, 6.º y 7.º arcos costales derechos con escalón cortical.',
      };
    }
    if (targetMode === 'xray_spine') {
      return {
        has_pathology: true,
        pathology_type: 'fracture',
        severity: 'high',
        target_bones: ['L2'],
        vertebra_level: 'L2',
        title: 'Fractura por Compresión en Cuña Anterior de L2',
        clinical_summary: 'Acuñamiento anterior (~40%) del cuerpo vertebral L2 con cifosis segmentaria focal y muro posterior íntegro.',
      };
    }
    if (targetMode === 'xray_sinus') {
      return {
        has_pathology: true,
        pathology_type: 'fracture',
        severity: 'high',
        target_bones: ['right-zygomatic-bone', 'right-maxilla'],
        has_hemosinus: true,
        title: 'Fractura Cigomático-Maxilar Derecha y Hemosinus',
        clinical_summary: 'Hundimiento focal del complejo cigomático-maxilar derecho y ocupación líquida del seno maxilar derecho.',
      };
    }
    if (targetMode === 'xray_forearm') {
      return {
        has_pathology: true,
        pathology_type: 'fracture',
        severity: 'high',
        target_bones: ['right-radius', 'right-ulna'],
        fracture_y_norm: 0.5,
        displacement_x: 0.15,
        angulation_deg: 16,
        title: 'Fractura Diafisaria Completa de Radio y Cúbito (Tercio Medio)',
        clinical_summary: 'Solución de continuidad cortical transversal/oblicua en tercio medio de radio y cúbito derechos (4 fragmentos).',
      };
    }
    if (targetMode === 'xray_leg') {
      return {
        has_pathology: true,
        pathology_type: 'fracture',
        severity: 'high',
        target_bones: ['right-tibia'],
        has_splinters: true,
        fracture_y_norm: 0.5,
        displacement_x: 0.18,
        angulation_deg: 12,
        title: 'Fractura Diafisaria Oblicua de Tibia Derecha (Peroné Íntegro)',
        clinical_summary: 'Trazo oblicuo en tercio medio tibial con desplazamiento lateral y esquirlas; peroné continuo como férula.',
      };
    }
    return {
      has_pathology: true,
      pathology_type: 'fracture',
      severity: 'high',
      fracture_y_norm: 0.45,
      displacement_x: 0.16,
      angulation_deg: 15,
      title: 'Fractura Ósea Desplazada (Simulación 3D)',
      clinical_summary: 'Vista educativa 3D del trazo de fractura y desplazamiento cortical para el paciente.',
    };
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageName(file.name);
    setAiBlueprint(null);
    setSimulateFracture(false);
    try {
      const extracted = await extractMedicalFile(file);
      if (!extracted) return;
      setImagePreview(extracted.imageDataUrl);
      const m = extracted.metadata || {};
      const localBp = m.localBlueprint || null;
      if (localBp) {
        setAiBlueprint(localBp);
        if (['xray_forearm', 'xray_leg', 'xray_humerus', 'xray_ankle', 'xray_limb'].includes(localBp.anatomy_mode)) {
          setLimbSubpart(localBp.anatomy_mode);
        }
        if (localBp.pathology?.has_pathology) {
          setSimulateFracture(true);
        }
      }
      if (m.xrayRegionId) {
        const next = XRAY_REGIONS.find((r) => r.id === m.xrayRegionId);
        if (next) {
          setRegionId(next.id);
          setProjection(next.projections[0]);
          syncChecklistForPathology(next, Boolean(localBp?.pathology?.has_pathology));
        }
      } else if (localBp?.pathology?.has_pathology) {
        syncChecklistForPathology(regionObj, true);
      }
      if (m.kvp) setKvp(String(m.kvp));
      if (m.mas) setMas(String(m.mas));

      // Invocar IA Higea y fusionar sin perder nunca el hallazgo/fractura detectado del PDF
      setAiReconstructing(true);
      try {
        const aiRes = await clinicalApi.runImaging3DReconstruct({
          patient_id: patientId ? Number(patientId) : null,
          filename: file.name,
          extracted_text: m.rawText || '',
          modality_hint: 'xray',
          image_stats: extracted.imageStats || {},
        });
        const bp = aiRes?.data;
        if (bp && bp.anatomy_mode) {
          // Conservar el segmento exacto del PDF (ej. xray_leg para Fractura de Pierna) si el local ya lo detectó con precisión
          const lockedLocalMode =
            localBp?.anatomy_mode &&
            ['xray_leg', 'xray_forearm', 'xray_thorax', 'xray_spine', 'xray_sinus'].includes(localBp.anatomy_mode)
              ? localBp.anatomy_mode
              : bp.anatomy_mode;

          const mergedBp = {
            ...(localBp || {}),
            ...bp,
            anatomy_mode: lockedLocalMode,
            anatomy_label:
              lockedLocalMode === 'xray_leg'
                ? localBp?.anatomy_label || 'Pierna Derecha (Tibia y Peroné)'
                : bp.anatomy_label || localBp?.anatomy_label || m.title || 'Estudio Radiográfico',
            pathology:
              localBp?.pathology?.has_pathology && !bp.pathology?.has_pathology
                ? localBp.pathology
                : {
                    ...(localBp?.pathology || {}),
                    ...(bp.pathology || {}),
                    target_bones:
                      Array.isArray(localBp?.pathology?.target_bones) && localBp.pathology.target_bones.length
                        ? localBp.pathology.target_bones
                        : bp.pathology?.target_bones || [],
                  },
          };
          setAiBlueprint(mergedBp);
          if (['xray_forearm', 'xray_leg', 'xray_humerus', 'xray_ankle', 'xray_limb'].includes(mergedBp.anatomy_mode)) {
            setLimbSubpart(mergedBp.anatomy_mode);
          }
          if (mergedBp.pathology?.has_pathology) {
            setSimulateFracture(true);
          }
          if (mergedBp.xray_region_id) {
            const matched = XRAY_REGIONS.find((r) => r.id === mergedBp.xray_region_id);
            if (matched) {
              setRegionId(matched.id);
              syncChecklistForPathology(matched, Boolean(mergedBp.pathology?.has_pathology));
            }
          } else if (mergedBp.pathology?.has_pathology) {
            syncChecklistForPathology(regionObj, true);
          }
          if (mergedBp.kvp) setKvp(String(mergedBp.kvp));
          if (mergedBp.mas) setMas(String(mergedBp.mas));
          if (mergedBp.laterality) setLaterality(mergedBp.laterality);
          if (mergedBp.pathology?.clinical_summary) {
            setAdditionalFindings(mergedBp.pathology.clinical_summary);
          }
          setFeedback({
            type: 'success',
            text: `IA Higea analizó el documento (${mergedBp.anatomy_label}): ${mergedBp.pathology?.title || 'Modelo 3D sincronizado'}.`,
          });
        } else if (localBp) {
          setFeedback({
            type: 'success',
            text: `Estudio cargado (${localBp.anatomy_label}): ${localBp.pathology?.title || 'Modelo 3D sincronizado'}.`,
          });
        }
      } catch {
        if (extracted.isPdf) {
          setFeedback({
            type: 'success',
            text: `PDF de Rayos X cargado (${localBp?.anatomy_label || 'Estudio'}): ${localBp?.pathology?.title || 'Modelo 3D sincronizado'}.`,
          });
        }
      } finally {
        setAiReconstructing(false);
      }
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo procesar el PDF o imagen.' });
    }
  };

  const handleSave = async (withAiPreReport = false) => {
    const pid = Number(patientId || patients[0]?.id);
    if (!pid) {
      setFeedback({ type: 'error', text: 'Selecciona un paciente antes de archivar la radiografía.' });
      return;
    }

    const activeFindings = regionObj.checklist.filter((item) => checkedItems[item]);
    const summaryText = [
      `Radiografía digital de ${regionObj.id} (${projection}, ${laterality}).`,
      `Técnica: ${kvp} kVp · ${mas} mAs.`,
      activeFindings.length ? `Hallazgos estructurados: ${activeFindings.join('. ')}.` : '',
      additionalFindings.trim() ? `Observaciones adicionales: ${additionalFindings.trim()}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const payload = {
      patient_id: pid,
      modality: 'xray',
      title: `Rayos X Digital · ${regionObj.id} (${projection})`,
      summary: summaryText,
      image_url: imagePreview || undefined,
      metadata: {
        region: regionObj.id,
        body_part: regionObj.id,
        projection,
        laterality,
        kvp: Number(kvp) || null,
        mas: Number(mas) || null,
        checklist: activeFindings,
        clinical_indication: summaryText,
        anatomy_mode: aiBlueprint?.anatomy_mode || (regionId === 'Extremidades / Traumatología' ? limbSubpart : mapXrayRegionTo3DMode(regionId)),
        pathology: simulateFracture ? aiBlueprint?.pathology || null : null,
        image_data_url: imagePreview || undefined,
      },
    };

    if (withAiPreReport) setRunningAi(true);
    else setSaving(true);
    setFeedback({ type: '', text: '' });

    try {
      const res = await clinicalApi.createStudy(payload);
      const createdStudy = res?.data;

      if (withAiPreReport && createdStudy?.id) {
        await clinicalApi.runRadiologyPreAnalysis({
          study_id: createdStudy.id,
          clinical_notes: summaryText,
        });
        setFeedback({
          type: 'success',
          text: 'Placa digital archivada y pre-informe radiológico enviado a Firma Médica.',
        });
        if (onRefresh) await onRefresh(true);
        if (onNavigate) onNavigate('validation');
      } else {
        setFeedback({
          type: 'success',
          text: 'Placa de Rayos X Digital archivada correctamente.',
        });
        if (onRefresh) await onRefresh(true);
      }
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err?.message || 'No se pudo guardar el estudio de Rayos X.',
      });
    } finally {
      setSaving(false);
      setRunningAi(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Region & Patient Bar */}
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
          {XRAY_REGIONS.map((r) => {
            const active = regionId === r.id;
            return (
              <button
                key={r.id}
                type="button"
                onClick={() => handleRegionChange(r.id)}
                style={{
                  padding: '8px 13px',
                  borderRadius: '12px',
                  border: active ? '1px solid #0D9488' : '1px solid #E2E8F0',
                  background: active ? 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)' : '#F8FAFC',
                  color: active ? '#FFFFFF' : '#334155',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {r.id}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: '240px' }}>
          <label
            htmlFor="xray-patient-select"
            style={{ fontSize: '0.78rem', fontWeight: 700, color: '#64748B', whiteSpace: 'nowrap' }}
          >
            Paciente:
          </label>
          <select
            id="xray-patient-select"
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

      {/* Barra persistente de control de simulación 3D (Segmentos + Fractura/Patología en TODAS las regiones) */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: '14px',
          padding: '10px 14px',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px' }}>
          {regionId === 'Extremidades / Traumatología' ? (
            <>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', marginRight: '4px' }}>
                Segmento 3D:
              </span>
              {[
                { id: 'xray_limb', label: 'Rodilla' },
                { id: 'xray_forearm', label: 'Antebrazo / Muñeca' },
                { id: 'xray_leg', label: 'Pierna (Tibia / Peroné)' },
                { id: 'xray_humerus', label: 'Húmero / Hombro' },
                { id: 'xray_ankle', label: 'Tobillo / Pie' },
              ].map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => {
                    setLimbSubpart(seg.id);
                    setAiBlueprint((prev) => ({
                      ...(prev || {}),
                      anatomy_mode: seg.id,
                      anatomy_label: seg.label,
                      pathology: simulateFracture
                        ? buildRegionDefaultPathology(seg.id)
                        : { has_pathology: false, pathology_type: 'normal', severity: 'normal' },
                    }));
                  }}
                  style={{
                    padding: '6px 11px',
                    borderRadius: '10px',
                    border: limbSubpart === seg.id ? '1px solid #0D9488' : '1px solid #E2E8F0',
                    background: limbSubpart === seg.id ? '#F0FDFA' : '#F8FAFC',
                    color: limbSubpart === seg.id ? '#0F766E' : '#334155',
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {seg.label}
                </button>
              ))}
            </>
          ) : (
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
              Simulación 3D · {regionObj.id}
              {simulateFracture && aiBlueprint?.pathology?.title ? ` — ${aiBlueprint.pathology.title}` : ''}
            </span>
          )}
        </div>

        {regionId !== 'Abdomen Simple' && (
          <button
            type="button"
            onClick={() => {
              const targetMode =
                regionId === 'Extremidades / Traumatología' ? limbSubpart : mapXrayRegionTo3DMode(regionId);
              const nextFx = !simulateFracture;
              setSimulateFracture(nextFx);
              syncChecklistForPathology(regionObj, nextFx);
              setAiBlueprint((prev) => ({
                ...(prev || {}),
                anatomy_mode: prev?.anatomy_mode || targetMode,
                anatomy_label: prev?.anatomy_label || regionObj.id,
                pathology: nextFx
                  ? prev?.pathology?.has_pathology
                    ? prev.pathology
                    : buildRegionDefaultPathology(targetMode)
                  : { has_pathology: false, pathology_type: 'normal', severity: 'normal' },
              }));
            }}
            style={{
              padding: '6px 13px',
              borderRadius: '10px',
              border: simulateFracture ? '1px solid #E11D48' : '1px solid #CBD5E1',
              background: simulateFracture ? '#FFF1F2' : '#FFFFFF',
              color: simulateFracture ? '#BE123C' : '#334155',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {simulateFracture ? 'Fractura / Lesión Activa en 3D' : 'Activar Simulación de Fractura 3D'}
          </button>
        )}
      </div>

      {/* Live 3D Radiographic Studio Viewport */}
      <MedicalImaging3DCanvas
        mode={regionId === 'Extremidades / Traumatología' ? limbSubpart : mapXrayRegionTo3DMode(regionId)}
        kvp={Number(kvp) || 115}
        inverted={negativePreview}
        referenceImageUrl={imagePreview || null}
        referenceLabel={imageName || regionObj.id}
        aiBlueprint={aiBlueprint}
        aiAnalyzing={aiReconstructing}
        title={`SIMULACIÓN ANATÓMICA 3D · ${regionObj.id.toUpperCase()} · ${kvp} kVp / ${mas} mAs`}
        subtitle="Arrastra para rotar 360° · Alterna entre Anatomía Realista y Modo Rayos X · Clic en cualquier estructura"
        height={350}
      />

      {/* Main Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.35fr) minmax(300px, 0.95fr)',
          gap: '18px',
          alignItems: 'start',
        }}
      >
        {/* Left: Technical Params + Checklist */}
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
          <div>
            <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0F172A' }}>
              Parámetros Técnicos y Lectura Radiográfica
            </h3>
            <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748B' }}>
              Registra técnica de exposición (kVp / mAs), proyección y hallazgos sistemáticos.
            </p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <label style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155' }}>Proyección</label>
              <select
                value={projection}
                onChange={(e) => setProjection(e.target.value)}
                style={{ padding: '9px 10px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '0.83rem' }}
              >
                {regionObj.projections.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <label style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155' }}>Lateralidad</label>
              <select
                value={laterality}
                onChange={(e) => setLaterality(e.target.value)}
                style={{ padding: '9px 10px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '0.83rem' }}
              >
                <option value="Bilateral / No aplica">Bilateral / No aplica</option>
                <option value="Derecha">Derecha</option>
                <option value="Izquierda">Izquierda</option>
              </select>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <label style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155' }}>Voltaje (kVp)</label>
              <input
                type="number"
                value={kvp}
                onChange={(e) => setKvp(e.target.value)}
                style={{ padding: '9px 10px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '0.85rem', fontWeight: 700 }}
              />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
              <label style={{ fontSize: '0.76rem', fontWeight: 700, color: '#334155' }}>Exposición (mAs)</label>
              <input
                type="number"
                step="0.5"
                value={mas}
                onChange={(e) => setMas(e.target.value)}
                style={{ padding: '9px 10px', borderRadius: '10px', border: '1px solid #CBD5E1', fontSize: '0.85rem', fontWeight: 700 }}
              />
            </div>
          </div>

          {/* Checklist */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
              Lista de verificación radiográfica ({regionObj.id})
            </div>
            {regionObj.checklist.map((item) => (
              <label
                key={item}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '10px',
                  padding: '9px 12px',
                  borderRadius: '12px',
                  border: '1px solid #E2E8F0',
                  background: checkedItems[item] ? '#F0FDFA' : '#F8FAFC',
                  cursor: 'pointer',
                  fontSize: '0.83rem',
                  color: '#0F172A',
                }}
              >
                <input
                  type="checkbox"
                  checked={Boolean(checkedItems[item])}
                  onChange={(e) =>
                    setCheckedItems((prev) => ({ ...prev, [item]: e.target.checked }))
                  }
                  style={{ marginTop: '3px', accentColor: '#0D9488' }}
                />
                <span>{item}</span>
              </label>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <label style={{ fontSize: '0.78rem', fontWeight: 700, color: '#334155' }}>
              Hallazgos adicionales / Impresión clínica
            </label>
            <textarea
              rows={3}
              value={additionalFindings}
              onChange={(e) => setAdditionalFindings(e.target.value)}
              placeholder="Describe opacidades, trazos de fractura, cambios degenerativos o recomendaciones..."
              style={{
                padding: '10px 12px',
                borderRadius: '12px',
                border: '1px solid #CBD5E1',
                fontSize: '0.84rem',
                color: '#0F172A',
              }}
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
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
              Archivar placa digital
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

        {/* Right: Quick Radiographic Preview */}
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
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Radio size={18} color="#0D9488" />
              <h4 style={{ margin: 0, fontSize: '0.94rem', fontWeight: 800, color: '#0F172A' }}>
                Previsualización de Placa
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setNegativePreview((v) => !v)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '5px 10px',
                borderRadius: '8px',
                border: '1px solid #CBD5E1',
                background: negativePreview ? '#0F172A' : '#F8FAFC',
                color: negativePreview ? '#FFFFFF' : '#334155',
                fontSize: '0.74rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Contrast size={13} />
              Negativo
            </button>
          </div>

          <div
            style={{
              height: '250px',
              borderRadius: '14px',
              background: '#070D17',
              border: '1px solid #1E293B',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            {imagePreview ? (
              <img
                src={imagePreview}
                alt="Placa de Rayos X"
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  filter: `grayscale(100%) contrast(${contrastBoost}%) ${negativePreview ? 'invert(1)' : ''}`,
                }}
              />
            ) : (
              <div style={{ textAlign: 'center', color: '#94A3B8', padding: '16px' }}>
                <Radio size={32} style={{ opacity: 0.55, marginBottom: '8px' }} />
                <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>Sin placa cargada</div>
                <div style={{ fontSize: '0.72rem', opacity: 0.75, marginTop: '2px' }}>
                  Carga una radiografía digital (PNG / JPG)
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <SlidersHorizontal size={14} color="#64748B" />
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B' }}>Contraste</span>
            <input
              type="range"
              min={70}
              max={180}
              value={contrastBoost}
              onChange={(e) => setContrastBoost(Number(e.target.value))}
              style={{ flex: 1, accentColor: '#0D9488' }}
            />
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0F172A', width: '38px', textAlign: 'right' }}>
              {contrastBoost}%
            </span>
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
            {imageName ? `Cambiar: ${imageName.slice(0, 22)}` : 'Subir placa o PDF de Rayos X'}
            <input type="file" accept="image/*,.pdf,application/pdf" onChange={handleFileChange} style={{ display: 'none' }} />
          </label>
        </div>
      </div>

      {/* Archived X-Ray Studies */}
      <div
        style={{
          background: '#FFFFFF',
          border: '1px solid #E2E8F0',
          borderRadius: '20px',
          padding: '20px',
        }}
      >
        <h3 style={{ margin: '0 0 14px', fontSize: '0.98rem', fontWeight: 800, color: '#0F172A' }}>
          Placas de Rayos X archivadas ({xrayStudies.length})
        </h3>
        {xrayStudies.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748B' }}>
            Aún no hay radiografías registradas para tus pacientes.
          </p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {xrayStudies.map((st) => (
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
