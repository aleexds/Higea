import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  Pill,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  Utensils,
  X,
} from 'lucide-react';
import { patientApi } from '../../services/patientApi';

let cachedClassifierPromise = null;
async function getMediaPipeImageClassifier() {
  if (!cachedClassifierPromise) {
    cachedClassifierPromise = (async () => {
      const vision = await import('@mediapipe/tasks-vision');
      const fileset = await vision.FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
      );
      return vision.ImageClassifier.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath:
            'https://storage.googleapis.com/mediapipe-models/image_classifier/efficientnet_lite0/float32/1/efficientnet_lite0.tflite',
        },
        maxResults: 6,
        scoreThreshold: 0.08,
      });
    })().catch(() => {
      cachedClassifierPromise = null;
      return null;
    });
  }
  return cachedClassifierPromise;
}

function cleanFileHint(filename = '') {
  return String(filename || '')
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b(img|image|photo|dsc|pxl|whatsapp|screenshot|media|\d{4,})\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extrae etiquetas visuales reales (MediaPipe EfficientNet) + perfil cromático del plato
 * para que la IA clínica identifique exactamente qué hay en la imagen.
 */
async function analyzeImageVisually(dataUrl, fileName = '') {
  const file_hint = cleanFileHint(fileName);
  if (!dataUrl) return { labels: [], color_profile: null, file_hint };

  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = reject;
    el.src = dataUrl;
  }).catch(() => null);

  if (!img) return { labels: [], color_profile: null, file_hint };

  // 1) Perfil cromático de alimentos sobre canvas reducido (80x80)
  let color_profile = null;
  try {
    const c = document.createElement('canvas');
    c.width = 80;
    c.height = 80;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0, 80, 80);
    const { data } = ctx.getImageData(0, 0, 80, 80);
    let totalFoodPx = 0;
    let greenVeg = 0;
    let goldenGrilled = 0;
    let redTomato = 0;
    let lightCarb = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Ignorar fondo muy blanco (plato) o muy oscuro
      if (r > 235 && g > 235 && b > 235) continue;
      if (r < 25 && g < 25 && b < 25) continue;
      totalFoodPx += 1;
      if (g > r * 1.06 && g > b * 1.15 && g > 55) greenVeg += 1;
      else if (r > 155 && r > g * 1.35 && r > b * 1.5) redTomato += 1;
      else if (r > 130 && g > 75 && b < 115 && r > b * 1.35) goldenGrilled += 1;
      else if (r > 170 && g > 160 && b > 125) lightCarb += 1;
    }
    const denom = Math.max(1, totalFoodPx);
    color_profile = {
      vegetales_verdes_pct: Math.round((greenVeg / denom) * 100),
      proteina_dorada_plancha_pct: Math.round((goldenGrilled / denom) * 100),
      tomate_o_salsa_roja_pct: Math.round((redTomato / denom) * 100),
      carbohidratos_claros_pct: Math.round((lightCarb / denom) * 100),
    };
  } catch {
    color_profile = null;
  }

  // 2) Clasificación neuronal real con MediaPipe ImageClassifier
  let labels = [];
  try {
    const classifier = await getMediaPipeImageClassifier();
    if (classifier) {
      const res = classifier.classify(img);
      const cats = res?.classifications?.[0]?.categories || [];
      labels = cats
        .map((cat) => ({
          name: cat.displayName || cat.categoryName || '',
          score: Math.round((cat.score || 0) * 100),
        }))
        .filter((x) => x.name && x.score >= 8)
        .slice(0, 6);
    }
  } catch {
    labels = [];
  }

  return { labels, color_profile, file_hint };
}

export default function PatientMobileCameraScanner({
  initialMode = 'meal',
  onClose,
}) {
  const [mode, setMode] = useState(initialMode === 'medication' ? 'medication' : 'meal');
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [photoDataUrl, setPhotoDataUrl] = useState(null);
  const [photoFileName, setPhotoFileName] = useState('');
  const [detectedTags, setDetectedTags] = useState([]);
  const [description, setDescription] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => () => stopCamera(), []);

  const startCamera = async () => {
    setCameraError(null);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 960 }, height: { ideal: 720 } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      });
    } catch {
      setCameraError('No se pudo abrir la cámara en este dispositivo. Puedes subir una foto o describirlo abajo.');
    }
  };

  const captureFrame = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    const maxW = 720;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    setPhotoDataUrl(dataUrl);
    setResult(null);
    stopCamera();
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFileName(file.name || '');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPhotoDataUrl(reader.result);
        setDetectedTags([]);
        setResult(null);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async () => {
    if (!photoDataUrl && description.trim().length < 2) {
      setError(
        mode === 'meal'
          ? 'Toma una foto de tu plato o escribe brevemente qué vas a comer.'
          : 'Toma una foto de la caja o escribe el nombre del medicamento.'
      );
      return;
    }

    setAnalyzing(true);
    setError(null);
    try {
      const visualContext = photoDataUrl
        ? await analyzeImageVisually(photoDataUrl, photoFileName)
        : null;
      if (visualContext?.labels?.length) {
        setDetectedTags(visualContext.labels.slice(0, 4));
      }
      const res = await patientApi.scanWithCamera({
        mode,
        image_data_url: photoDataUrl || null,
        description: description.trim(),
        visual_context: visualContext,
      });
      const envelope = res?.data || {};
      const payload = envelope?.data || envelope;
      setResult(payload);
    } catch (err) {
      setError(err?.message || 'No se pudo completar el análisis con IA.');
    } finally {
      setAnalyzing(false);
    }
  };

  const resetAll = () => {
    stopCamera();
    setPhotoDataUrl(null);
    setPhotoFileName('');
    setDetectedTags([]);
    setDescription('');
    setResult(null);
    setError(null);
  };

  const riskUi =
    result?.risk_level === 'danger'
      ? { bg: '#FEF2F2', border: 'rgba(239, 68, 68, 0.3)', color: '#B91C1C', label: 'Alerta de seguridad / alergia', icon: ShieldAlert }
      : result?.risk_level === 'caution'
        ? { bg: '#FFFBEB', border: 'rgba(245, 158, 11, 0.32)', color: '#B45309', label: 'Usar con precaución', icon: AlertTriangle }
        : { bg: '#F0FDFA', border: 'rgba(13, 148, 136, 0.28)', color: '#0F766E', label: 'Compatible con tu perfil', icon: ShieldCheck };

  const modalContent = (
    <div
      className="pm-modal-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(15, 23, 42, 0.62)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '12px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          stopCamera();
          onClose?.();
        }
      }}
    >
      <div
        className="pm-modal-sheet"
        data-no-tab-swipe="true"
        style={{
          width: '100%',
          maxWidth: '430px',
          maxHeight: 'calc(100dvh - 24px)',
          overflowY: 'auto',
          WebkitOverflowScrolling: 'touch',
          backgroundColor: '#FFFFFF',
          borderRadius: '24px',
          padding: '1rem 1rem 1.35rem',
          boxShadow: '0 22px 54px -14px rgba(15, 23, 42, 0.42)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.8rem',
        }}
      >
        {/* Cabecera */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
          <div>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontSize: '0.67rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
              <Sparkles size={12} /> Visión Clínica IA
            </span>
            <h2 style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.12rem', fontWeight: 700, color: '#0F172A' }}>
              Escáner Inteligente
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose?.();
            }}
            aria-label="Cerrar escáner"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '11px',
              border: '1px solid rgba(15, 23, 42, 0.08)',
              backgroundColor: '#F8FAFC',
              color: '#475569',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Selector de modo: Comida vs. Medicamento */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '0.35rem',
            padding: '0.26rem',
            borderRadius: '14px',
            backgroundColor: 'rgba(15, 23, 42, 0.05)',
          }}
        >
          {[
            { id: 'meal', label: 'Plato / Comida', icon: Utensils },
            { id: 'medication', label: 'Medicamento', icon: Pill },
          ].map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setMode(item.id);
                  setResult(null);
                  setError(null);
                }}
                style={{
                  border: 'none',
                  borderRadius: '11px',
                  padding: '0.5rem 0.4rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  backgroundColor: active ? '#FFFFFF' : 'transparent',
                  color: active ? '#0F766E' : '#64748B',
                  boxShadow: active ? '0 4px 12px -6px rgba(15, 23, 42, 0.22)' : 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.35rem',
                  cursor: 'pointer',
                }}
              >
                <Icon size={14} /> {item.label}
              </button>
            );
          })}
        </div>

        {/* Visor de cámara / vista previa */}
        <div
          style={{
            position: 'relative',
            borderRadius: '18px',
            overflow: 'hidden',
            backgroundColor: '#0F172A',
            minHeight: cameraOpen || photoDataUrl ? '210px' : '138px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            border: '1px solid rgba(13, 148, 136, 0.22)',
          }}
        >
          {cameraOpen ? (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                style={{ width: '100%', height: '220px', objectFit: 'cover', display: 'block' }}
              />
              <div
                style={{
                  position: 'absolute',
                  inset: '14px',
                  border: '2px dashed rgba(94, 234, 212, 0.72)',
                  borderRadius: '14px',
                  pointerEvents: 'none',
                }}
              />
              <button
                type="button"
                onClick={captureFrame}
                style={{
                  position: 'absolute',
                  bottom: '12px',
                  padding: '0.52rem 1.15rem',
                  borderRadius: '999px',
                  border: 'none',
                  backgroundColor: '#0D9488',
                  color: '#FFFFFF',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.38rem',
                  cursor: 'pointer',
                  boxShadow: '0 8px 20px -6px rgba(13, 148, 136, 0.8)',
                }}
              >
                <Camera size={15} /> Capturar foto
              </button>
            </>
          ) : photoDataUrl ? (
            <>
              <img
                src={photoDataUrl}
                alt="Captura para escáner IA"
                style={{ width: '100%', height: '215px', objectFit: 'cover', display: 'block' }}
              />
              {analyzing && <div className="pm-scan-laser" aria-hidden="true" />}
              <button
                type="button"
                onClick={() => setPhotoDataUrl(null)}
                style={{
                  position: 'absolute',
                  top: '10px',
                  right: '10px',
                  width: '32px',
                  height: '32px',
                  borderRadius: '999px',
                  border: 'none',
                  backgroundColor: 'rgba(15, 23, 42, 0.7)',
                  color: '#FFFFFF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
                aria-label="Quitar foto"
              >
                <RotateCcw size={14} />
              </button>
            </>
          ) : (
            <div style={{ padding: '1.1rem', textAlign: 'center', color: '#E2E8F0', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.65rem' }}>
              <div style={{ fontSize: '0.76rem', color: '#CBD5E1', maxWidth: '280px', lineHeight: 1.4 }}>
                {mode === 'meal'
                  ? 'Fotografía tu plato real para estimar calorías, macros y compatibilidad con tu plan nutricional.'
                  : 'Fotografía una caja o frasco de medicamento para validar alergias e interacciones con tus recetas.'}
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  onClick={startCamera}
                  className="btn-primary"
                  style={{ padding: '0.5rem 0.9rem', borderRadius: '12px', fontSize: '0.76rem' }}
                >
                  <Camera size={14} /> Abrir cámara
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    padding: '0.5rem 0.9rem',
                    borderRadius: '12px',
                    border: '1px solid rgba(255, 255, 255, 0.25)',
                    backgroundColor: 'rgba(255, 255, 255, 0.1)',
                    color: '#FFFFFF',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.35rem',
                    cursor: 'pointer',
                  }}
                >
                  <Upload size={14} /> Subir foto
                </button>
              </div>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            style={{ display: 'none' }}
          />
        </div>

        {cameraError && (
          <div style={{ fontSize: '0.72rem', color: '#B45309', backgroundColor: '#FFFBEB', padding: '0.45rem 0.65rem', borderRadius: '10px', border: '1px solid rgba(245, 158, 11, 0.25)' }}>
            {cameraError}
          </div>
        )}

        {detectedTags.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center' }}>
            <span style={{ fontSize: '0.64rem', fontWeight: 700, color: '#0F766E' }}>Visión IA:</span>
            {detectedTags.map((t, idx) => (
              <span
                key={idx}
                style={{
                  fontSize: '0.64rem',
                  fontWeight: 600,
                  padding: '0.12rem 0.45rem',
                  borderRadius: '999px',
                  backgroundColor: '#F0FDFA',
                  color: '#0F766E',
                  border: '1px solid rgba(13, 148, 136, 0.2)',
                }}
              >
                {t.name} ({t.score}%)
              </span>
            ))}
          </div>
        )}

        {/* Campo complementario para máxima precisión */}
        <div>
          <label style={{ display: 'block', fontSize: '0.7rem', fontWeight: 700, color: '#475569', marginBottom: '0.28rem' }}>
            {mode === 'meal' ? 'Detalle del plato (opcional o sin foto)' : 'Nombre del medicamento / dosis (opcional o sin foto)'}
          </label>
          <input
            type="text"
            className="higea-input"
            style={{ width: '100%', padding: '0.58rem 0.78rem', fontSize: '0.8rem' }}
            placeholder={
              mode === 'meal'
                ? 'Ej: Casado con pollo a la plancha, arroz, frijoles y ensalada'
                : 'Ej: Ibuprofeno 400 mg o Amoxicilina 500 mg'
            }
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {error && (
          <div style={{ fontSize: '0.74rem', color: '#B91C1C', backgroundColor: '#FEF2F2', padding: '0.5rem 0.7rem', borderRadius: '10px', border: '1px solid rgba(239, 68, 68, 0.22)' }}>
            {error}
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            type="button"
            disabled={analyzing}
            onClick={handleAnalyze}
            className="btn-primary"
            style={{ flex: 1, padding: '0.68rem', borderRadius: '14px', fontSize: '0.82rem' }}
          >
            {analyzing ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={15} />}
            {analyzing ? 'Analizando con IA clínica...' : mode === 'meal' ? 'Analizar plato con IA' : 'Verificar seguridad con IA'}
          </button>
          {(photoDataUrl || result) && (
            <button
              type="button"
              onClick={resetAll}
              className="btn-ghost-light"
              style={{ width: '44px', padding: 0, borderRadius: '14px' }}
              aria-label="Reiniciar escáner"
            >
              <RotateCcw size={16} />
            </button>
          )}
        </div>

        {/* RESULTADO MODO COMIDA */}
        {result && result.mode === 'meal' && (
          <div
            className="pm-result-pop"
            style={{
              borderRadius: '18px',
              padding: '0.95rem',
              backgroundColor: '#F8FAFC',
              border: '1px solid rgba(13, 148, 136, 0.22)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.68rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem' }}>
              <div>
                <div style={{ fontSize: '0.66rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>
                  Análisis nutricional IA
                </div>
                <strong style={{ fontSize: '0.94rem', color: '#0F172A' }}>{result.meal_name}</strong>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div className="higea-tabular" style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0F766E', lineHeight: 1 }}>
                  {result.plan_alignment_score}%
                </div>
                <div style={{ fontSize: '0.62rem', fontWeight: 600, color: '#64748B' }}>Alineación</div>
              </div>
            </div>

            <div style={{ fontSize: '0.76rem', fontWeight: 600, color: '#0F766E', backgroundColor: '#F0FDFA', padding: '0.45rem 0.65rem', borderRadius: '10px', border: '1px solid rgba(13, 148, 136, 0.18)' }}>
              {result.alignment_verdict} · <strong className="higea-tabular">{result.estimated_kcal} kcal</strong> estimadas
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.38rem' }}>
              {[
                { label: 'Prot', val: `${result.macros?.protein_g ?? 0}g`, color: '#E11D48' },
                { label: 'Carbs', val: `${result.macros?.carbs_g ?? 0}g`, color: '#D97706' },
                { label: 'Grasa', val: `${result.macros?.fat_g ?? 0}g`, color: '#0284C7' },
                { label: 'Fibra', val: `${result.macros?.fiber_g ?? 0}g`, color: '#059669' },
              ].map((m) => (
                <div key={m.label} style={{ backgroundColor: '#FFFFFF', borderRadius: '10px', padding: '0.42rem', textAlign: 'center', border: '1px solid rgba(15, 23, 42, 0.06)' }}>
                  <div style={{ fontSize: '0.6rem', color: '#64748B', fontWeight: 600 }}>{m.label}</div>
                  <div className="higea-tabular" style={{ fontSize: '0.8rem', fontWeight: 800, color: m.color }}>{m.val}</div>
                </div>
              ))}
            </div>

            {result.allergy_check && (
              <div style={{ fontSize: '0.73rem', color: '#334155', display: 'flex', alignItems: 'flex-start', gap: '0.38rem' }}>
                <ShieldCheck size={14} color="#0D9488" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{result.allergy_check}</span>
              </div>
            )}

            {Array.isArray(result.suggestions) && result.suggestions.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                  Sugerencias para tu plan
                </div>
                {result.suggestions.map((s, idx) => (
                  <div key={idx} style={{ fontSize: '0.74rem', color: '#334155', display: 'flex', gap: '0.35rem', alignItems: 'flex-start' }}>
                    <CheckCircle2 size={13} color="#0D9488" style={{ flexShrink: 0, marginTop: '2px' }} />
                    <span>{s}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* RESULTADO MODO MEDICAMENTO */}
        {result && result.mode === 'medication' && (
          <div
            className="pm-result-pop"
            style={{
              borderRadius: '18px',
              padding: '0.95rem',
              backgroundColor: riskUi.bg,
              border: `1px solid ${riskUi.border}`,
              display: 'flex',
              flexDirection: 'column',
              gap: '0.6rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: riskUi.color }}>
              <riskUi.icon size={18} />
              <div>
                <div style={{ fontSize: '0.66rem', fontWeight: 800, textTransform: 'uppercase' }}>{riskUi.label}</div>
                <strong style={{ fontSize: '0.94rem', color: '#0F172A' }}>{result.detected_medication}</strong>
              </div>
            </div>

            <div style={{ fontSize: '0.75rem', color: '#1E293B', backgroundColor: 'rgba(255,255,255,0.72)', padding: '0.52rem 0.68rem', borderRadius: '10px', lineHeight: 1.45 }}>
              <strong>Alergias:</strong> {result.allergy_conflict}
            </div>

            {Array.isArray(result.interaction_findings) && result.interaction_findings.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
                {result.interaction_findings.map((f, idx) => (
                  <div key={idx} style={{ fontSize: '0.74rem', color: '#334155', lineHeight: 1.4 }}>
                    • {f}
                  </div>
                ))}
              </div>
            )}

            <div style={{ fontSize: '0.76rem', fontWeight: 700, color: riskUi.color, lineHeight: 1.42 }}>
              {result.recommendation}
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
