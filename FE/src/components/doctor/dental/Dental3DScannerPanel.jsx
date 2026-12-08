import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  Sparkles,
  Camera,
  CheckCircle2,
  Trash2,
  ClipboardCheck,
  Maximize2,
  Download,
  ChevronLeft,
  ChevronRight,
  Eye,
  X,
  SlidersHorizontal,
  FileText,
  UserCheck,
  Database,
} from 'lucide-react';
import DentalArch3DCanvas from './DentalArch3DCanvas';
import { clinicalApi } from '../../../services/clinicalApi';
import { extractDentalPdf } from '../../../utils/dentalPdfExtractor';
import { analyzeDentalPhotos } from '../../../utils/dentalVisionAnalyzer';

const STATUS_META = {
  healthy: { label: 'Sano', bg: 'rgba(13, 148, 136, 0.12)', color: '#0F766E' },
  missing: { label: 'Pieza ausente', bg: 'rgba(15, 23, 42, 0.1)', color: '#475569' },
  malocclusion: { label: 'Torcido / Apiñado', bg: 'rgba(245, 158, 11, 0.16)', color: '#B45309' },
  caries_incipient: { label: 'Caries incipiente', bg: 'rgba(245, 158, 11, 0.16)', color: '#B45309' },
  gingivitis: { label: 'Gingivitis / Cálculo', bg: 'rgba(245, 158, 11, 0.16)', color: '#B45309' },
  fracture: { label: 'Fractura / Desgaste', bg: 'rgba(245, 158, 11, 0.16)', color: '#C2410C' },
  caries_deep: { label: 'Caries profunda', bg: 'rgba(239, 68, 68, 0.15)', color: '#B91C1C' },
  endodontics: { label: 'Valorar Endodoncia', bg: 'rgba(239, 68, 68, 0.16)', color: '#B91C1C' },
  restoration: { label: 'Restauración', bg: 'rgba(20, 184, 166, 0.16)', color: '#0F766E' },
  crown: { label: 'Corona protésica', bg: 'rgba(20, 184, 166, 0.18)', color: '#0F766E' },
  implant: { label: 'Implante', bg: 'rgba(14, 165, 233, 0.16)', color: '#0369A1' },
};

const VIEW_TYPES = [
  { value: 'frontal', label: 'Oclusión Frontal' },
  { value: 'upper_arch', label: 'Arcada Superior' },
  { value: 'lower_arch', label: 'Arcada Inferior' },
  { value: 'panoramic', label: 'Radiografía / Otra' },
];

export const DEFAULT_REFERENCE_PHOTOS = [
  {
    id: 'ref-frontal',
    file_name: 'dental-ref-frontal.jpg',
    size_kb: 711,
    view_type: 'frontal',
    label: 'Vista Frontal Real',
    previewUrl: '/images/dental-ref-frontal.jpg',
  },
  {
    id: 'ref-upper',
    file_name: 'dental-ref-upper.jpg',
    size_kb: 666,
    view_type: 'upper_arch',
    label: 'Arcada Superior Real',
    previewUrl: '/images/dental-ref-upper.jpg',
  },
  {
    id: 'ref-lower',
    file_name: 'dental-ref-lower.jpg',
    size_kb: 723,
    view_type: 'lower_arch',
    label: 'Arcada Inferior Real',
    previewUrl: '/images/dental-ref-lower.jpg',
  },
];

export default function Dental3DScannerPanel({
  patients = [],
  selectedPatientId,
  selectedPatient,
  selectedPatientName,
  onSelectPatient,
  loadingRecord = false,
  hasSavedRecord = false,
  syncStatus = 'idle',
  scanResult,
  referencePhotos,
  onChangeReferencePhotos,
  onScanComplete,
  onUpdateToothStatus,
  onUpdateToothAlignment,
  onBuildPlanFromScan,
  onJumpToValidation,
}) {
  const fileInputRef = useRef(null);
  const [localPhotos, setLocalPhotos] = useState([]);
  const uploadedPhotos = referencePhotos || localPhotos;
  const setUploadedPhotos = (updater) => {
    const next = typeof updater === 'function' ? updater(uploadedPhotos) : updater;
    if (onChangeReferencePhotos) onChangeReferencePhotos(next);
    else setLocalPhotos(next);
  };
  const [activeRefIdx, setActiveRefIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [pdfNotice, setPdfNotice] = useState(null);
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [scanning, setScanning] = useState(false);
  const [selectedFdi, setSelectedFdi] = useState(11);
  const [viewPreset, setViewPreset] = useState('front');
  const [openBite, setOpenBite] = useState(true);
  const [renderMode, setRenderMode] = useState('realistic'); // 'realistic' | 'clinical'
  const [errorMsg, setErrorMsg] = useState('');

  const hasPatient = Boolean(selectedPatientId);

  // Al cambiar de paciente, limpiar avisos de la sesión anterior y sincronizar notas/selección
  useEffect(() => {
    setActiveRefIdx(0);
    setPdfNotice(null);
    setErrorMsg('');
    setClinicalNotes(scanResult?.clinical_notes || '');
  }, [selectedPatientId, scanResult?.clinical_notes]);

  const processPdfSource = async (fileOrBuffer, fileName, downloadUrl = null) => {
    if (!selectedPatientId) {
      setErrorMsg('Selecciona un paciente antes de importar un PDF del escáner.');
      return;
    }
    setScanning(true);
    setErrorMsg('');
    setPdfNotice(null);
    try {
      const extracted = await extractDentalPdf(fileOrBuffer, { fileName });
      if (!extracted.pages.length) {
        setErrorMsg('El archivo PDF no contiene páginas legibles.');
        return;
      }

      const pdfUrl =
        downloadUrl || (fileOrBuffer instanceof File ? URL.createObjectURL(fileOrBuffer) : null);

      setUploadedPhotos(extracted.pages);
      setActiveRefIdx(0);
      if (extracted.extractedText) {
        setClinicalNotes(extracted.extractedText.slice(0, 320));
      }

      // Visión computacional real píxel a píxel sobre cada fotografía extraída del PDF
      const { visionAnalysis, compressedImages } = await analyzeDentalPhotos(extracted.pages);

      const res = await clinicalApi.runDentalPdfExtractor({
        patient_id: Number(selectedPatientId),
        pdf_name: extracted.pdfName,
        pdf_size_kb: extracted.pdfSizeKb,
        page_count: extracted.pageCount,
        extracted_text: extracted.extractedText,
        extracted_pages: extracted.pages.map((p, idx) => ({
          page_number: p.page_number,
          file_name: p.file_name,
          view_type: compressedImages[idx]?.view_type || p.view_type,
          size_kb: p.size_kb,
          data_url: compressedImages[idx]?.data_url || null,
        })),
        vision_analysis: visionAnalysis,
        clinical_notes: clinicalNotes.trim(),
      });

      const data = res?.data || null;
      if (data) {
        onScanComplete?.(data);
        const isClinical = (t) => ![18, 28, 38, 48].includes(t.fdi);
        const firstFlag =
          (data.teeth || []).find((t) => isClinical(t) && (t.status === 'caries_deep' || t.status === 'endodontics')) ||
          (data.teeth || []).find((t) => isClinical(t) && t.present === false) ||
          (data.teeth || []).find((t) => isClinical(t) && t.severity === 'high');
        if (firstFlag) setSelectedFdi(firstFlag.fdi);
        setPdfNotice({
          name: extracted.pdfName,
          pages: extracted.pageCount,
          imagesCount: extracted.pages.length,
          mentions: data.source_pdf?.detected_mentions?.length || 0,
          downloadUrl: pdfUrl,
        });
      }
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo extraer y analizar el archivo PDF.');
    } finally {
      setScanning(false);
    }
  };

  const handleFilesSelected = async (fileList) => {
    const allFiles = Array.from(fileList || []);
    const pdfFile = allFiles.find(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (pdfFile) {
      await processPdfSource(pdfFile, pdfFile.name);
      return;
    }

    const files = allFiles.filter((f) => f.type.startsWith('image/')).slice(0, 6);
    if (files.length === 0) return;

    const nextItems = files.map((file, idx) => ({
      id: `${Date.now()}-${idx}`,
      file_name: file.name,
      size_kb: Math.max(1, Math.round(file.size / 1024)),
      view_type: VIEW_TYPES[idx % VIEW_TYPES.length].value,
      label: file.name,
      previewUrl: URL.createObjectURL(file),
    }));
    const merged = [...uploadedPhotos, ...nextItems].slice(0, 6);
    setUploadedPhotos(merged);
    setActiveRefIdx(merged.length - 1);
    setPdfNotice(null);
    setErrorMsg('');
  };

  const handleRunDemoPdf = async () => {
    setErrorMsg('');
    try {
      const resp = await fetch('/samples/escaneo-dental-higea-demo.pdf');
      if (!resp.ok) throw new Error('No se encontró el PDF de prueba.');
      const buf = await resp.arrayBuffer();
      await processPdfSource(buf, 'escaneo-dental-higea-demo.pdf', '/samples/escaneo-dental-higea-demo.pdf');
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo cargar el PDF de escáner de prueba.');
    }
  };

  const loadReferencePhotoSet = () => {
    setUploadedPhotos(DEFAULT_REFERENCE_PHOTOS);
    setActiveRefIdx(0);
    setClinicalNotes('Ausencias visibles en #22, #15 y #46; apiñamiento en incisivos inferiores y caries oclusal en #26.');
    setErrorMsg('');
  };

  const removePhoto = (id) => {
    setUploadedPhotos((prev) => {
      const next = prev.filter((p) => p.id !== id);
      setActiveRefIdx((curr) => Math.max(0, Math.min(curr, next.length - 1)));
      return next;
    });
  };

  const handleSelectViewPreset = (presetId) => {
    setViewPreset(presetId);
    // Sincronizar automáticamente la miniatura de referencia y la pieza destacada con la vista 3D elegida
    const targetViewType =
      presetId === 'front' ? 'frontal' : presetId === 'upper' ? 'upper_arch' : presetId === 'lower' ? 'lower_arch' : null;
    if (targetViewType) {
      const matchIdx = uploadedPhotos.findIndex((p) => p.view_type === targetViewType);
      if (matchIdx >= 0) setActiveRefIdx(matchIdx);
    }
    const list = (scanResult?.teeth || []).filter((t) => ![18, 28, 38, 48].includes(t.fdi));
    if (presetId === 'front') {
      const flaggedFront =
        list.find((t) => [13, 12, 11, 21, 22, 23, 33, 32, 31, 41, 42, 43].includes(t.fdi) && t.present === false) ||
        list.find((t) => [13, 12, 11, 21, 22, 23, 33, 32, 31, 41, 42, 43].includes(t.fdi) && t.status !== 'healthy');
      setSelectedFdi(flaggedFront ? flaggedFront.fdi : 11);
    } else if (presetId === 'upper') {
      const flaggedUpper =
        list.find((t) => t.arch === 'upper' && (t.status === 'caries_deep' || t.status === 'endodontics')) ||
        list.find((t) => t.arch === 'upper' && (t.present === false || t.status !== 'healthy'));
      setSelectedFdi(flaggedUpper ? flaggedUpper.fdi : 16);
    } else if (presetId === 'lower') {
      const flaggedLower =
        list.find((t) => t.arch === 'lower' && (t.status === 'caries_deep' || t.status === 'endodontics')) ||
        list.find((t) => t.arch === 'lower' && (t.present === false || t.status === 'malocclusion' || t.status !== 'healthy'));
      setSelectedFdi(flaggedLower ? flaggedLower.fdi : 41);
    }
  };

  const handleRunAnalysis = async () => {
    if (!selectedPatientId) {
      setErrorMsg('Selecciona un paciente antes de ejecutar el análisis 3D.');
      return;
    }
    if (uploadedPhotos.length === 0) {
      setErrorMsg('Sube al menos una foto de los dientes/boca o carga las imágenes clínicas de referencia.');
      return;
    }

    setScanning(true);
    setErrorMsg('');
    try {
      // Visión computacional real píxel a píxel sobre las fotografías cargadas
      const { visionAnalysis, compressedImages } = await analyzeDentalPhotos(uploadedPhotos);

      const payloadImages = uploadedPhotos.map((p, idx) => ({
        file_name: p.file_name,
        size_kb: p.size_kb,
        view_type: compressedImages[idx]?.view_type || p.view_type,
        data_url: compressedImages[idx]?.data_url || null,
      }));
      const res = await clinicalApi.runDental3DAnalysis({
        patient_id: Number(selectedPatientId),
        images: payloadImages,
        vision_analysis: visionAnalysis,
        clinical_notes: clinicalNotes.trim(),
      });
      const data = res?.data || null;
      if (data) {
        onScanComplete?.(data);
        const isClinical = (t) => ![18, 28, 38, 48].includes(t.fdi);
        const firstUrgent =
          (data.teeth || []).find((t) => isClinical(t) && t.status === 'caries_deep') ||
          (data.teeth || []).find((t) => isClinical(t) && t.present === false) ||
          (data.teeth || []).find((t) => isClinical(t) && t.severity === 'high');
        if (firstUrgent) setSelectedFdi(firstUrgent.fdi);
      }
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo completar el análisis dental 3D.');
    } finally {
      setScanning(false);
    }
  };

  const teeth = scanResult?.teeth || [];
  const activeTooth = teeth.find((t) => t.fdi === selectedFdi) || teeth[0] || null;
  const activeMeta = STATUS_META[activeTooth?.status] || STATUS_META.healthy;
  const activeRefPhoto = uploadedPhotos[activeRefIdx] || uploadedPhotos[0] || null;

  const cariesFdis = teeth
    .filter((t) => t.present !== false && (t.status === 'caries_deep' || t.status === 'endodontics' || t.status === 'caries_incipient'))
    .map((t) => `#${t.fdi}`);
  const restorationFdis = teeth
    .filter((t) => t.present !== false && ['restoration', 'crown', 'implant'].includes(t.status))
    .map((t) => `#${t.fdi}`);
  const missingClinicalFdis = teeth
    .filter((t) => (t.present === false || t.status === 'missing') && ![18, 28, 38, 48].includes(t.fdi))
    .map((t) => `#${t.fdi}`);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Panel superior: Selección de paciente y carga de fotografías de la boca */}
      <div className="higea-card" style={{ padding: '1.35rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.85rem', marginBottom: '1rem' }}>
          <div>
            <span style={{ fontSize: '0.72rem', fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#0D9488' }}>
              Reconstrucción Anatómica 3D con IA
            </span>
            <h2 style={{ margin: '0.15rem 0 0', fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: '1.25rem', color: '#0F172A' }}>
              Fotografías Intraorales de Referencia y Análisis 3D
            </h2>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            <select
              aria-label="Paciente para escaneo dental 3D"
              className="higea-input"
              style={{
                width: 'auto',
                minWidth: '260px',
                padding: '0.54rem 0.9rem',
                fontSize: '0.84rem',
                borderColor: hasPatient ? 'rgba(13, 148, 136, 0.45)' : 'rgba(245, 158, 11, 0.7)',
                backgroundColor: hasPatient ? '#FFFFFF' : 'rgba(245, 158, 11, 0.06)',
                fontWeight: hasPatient ? 600 : 500,
              }}
              value={selectedPatientId || ''}
              onChange={(e) => onSelectPatient?.(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">— Selecciona un paciente primero —</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.user?.full_name} ({p.medical_record_number})
                </option>
              ))}
            </select>

            {hasPatient && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  fontSize: '0.74rem',
                  fontWeight: 600,
                  padding: '0.32rem 0.72rem',
                  borderRadius: '999px',
                  backgroundColor: loadingRecord
                    ? 'rgba(15, 23, 42, 0.06)'
                    : syncStatus === 'saving'
                      ? 'rgba(245, 158, 11, 0.14)'
                      : hasSavedRecord
                        ? 'rgba(13, 148, 136, 0.12)'
                        : 'rgba(100, 116, 139, 0.1)',
                  color: loadingRecord
                    ? '#475569'
                    : syncStatus === 'saving'
                      ? '#B45309'
                      : hasSavedRecord
                        ? '#0F766E'
                        : '#475569',
                }}
              >
                <Database size={13} />
                {loadingRecord
                  ? 'Cargando modelo 3D...'
                  : syncStatus === 'saving'
                    ? 'Guardando cambios en BD...'
                    : hasSavedRecord
                      ? `Modelo guardado · ${selectedPatientName || 'Paciente'}`
                      : 'Sin análisis guardado · base sana'}
              </span>
            )}

            {hasPatient && selectedPatient?.allergies && !['ninguna', 'no refiere', 'sin alergias'].includes(selectedPatient.allergies.trim().toLowerCase()) && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.32rem',
                  fontSize: '0.73rem',
                  fontWeight: 700,
                  padding: '0.32rem 0.72rem',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(239, 68, 68, 0.12)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: '#B91C1C',
                }}
              >
                Alergia: {selectedPatient.allergies}
              </span>
            )}

            <button
              type="button"
              onClick={handleRunDemoPdf}
              disabled={scanning || !hasPatient || loadingRecord}
              className="btn-ghost-light"
              style={{
                padding: '0.54rem 0.9rem',
                fontSize: '0.8rem',
                borderColor: 'rgba(13,148,136,0.35)',
                color: '#0F766E',
                opacity: !hasPatient ? 0.5 : 1,
              }}
            >
              <FileText size={14} /> Probar con PDF de escáner
            </button>

            <a
              href="/samples/escaneo-dental-higea-demo.pdf"
              download="escaneo-dental-higea-demo.pdf"
              className="btn-ghost-light"
              style={{ padding: '0.54rem 0.85rem', fontSize: '0.8rem' }}
            >
              <Download size={14} /> Descargar PDF prueba
            </a>

            <button
              type="button"
              onClick={loadReferencePhotoSet}
              disabled={!hasPatient || loadingRecord}
              className="btn-ghost-light"
              style={{ padding: '0.54rem 0.9rem', fontSize: '0.8rem', opacity: !hasPatient ? 0.5 : 1 }}
            >
              <Camera size={14} /> Fotos de prueba
            </button>
          </div>
        </div>

        {/* Aviso obligatorio antes de subir o analizar si no hay paciente seleccionado */}
        {!hasPatient && (
          <div
            style={{
              marginBottom: '0.95rem',
              padding: '0.9rem 1.05rem',
              borderRadius: '14px',
              backgroundColor: 'rgba(245, 158, 11, 0.1)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              color: '#92400E',
              display: 'flex',
              alignItems: 'center',
              gap: '0.65rem',
              fontSize: '0.84rem',
            }}
          >
            <UserCheck size={18} style={{ flexShrink: 0 }} />
            <div>
              <strong>Asigna un paciente antes de continuar:</strong> selecciona un paciente arriba para consultar su modelo 3D guardado en la base de datos o subir un nuevo PDF / fotografías intraorales.
            </div>
          </div>
        )}

        {/* Zona de carga y miniaturas de fotos subidas */}
        <div
          onDragOver={(e) => {
            if (!hasPatient) return;
            e.preventDefault();
          }}
          onDrop={(e) => {
            e.preventDefault();
            if (!hasPatient) {
              setErrorMsg('Selecciona un paciente primero antes de subir archivos o PDF.');
              return;
            }
            handleFilesSelected(e.dataTransfer.files);
          }}
          style={{
            borderRadius: '18px',
            border: '1.5px dashed rgba(13, 148, 136, 0.36)',
            backgroundColor: 'rgba(13, 148, 136, 0.035)',
            padding: '1.05rem',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem',
            opacity: hasPatient ? 1 : 0.62,
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.8rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '12px', backgroundColor: '#FFFFFF', border: '1px solid rgba(13,148,136,0.2)', color: '#0D9488', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Upload size={18} />
              </div>
              <div>
                <strong style={{ fontSize: '0.88rem', color: '#0F172A' }}>
                  {hasPatient
                    ? `Sube un PDF de escáner dental o fotos intraorales para ${selectedPatientName || 'el paciente'} (${uploadedPhotos.length} toma(s) activas)`
                    : 'Selecciona un paciente para habilitar la carga de PDF o fotos intraorales'}
                </strong>
                <div style={{ fontSize: '0.76rem', color: '#64748B' }}>
                  Acepta reportes <strong>.PDF</strong> de escáneres intraorales/radiología (extrae cada imagen y guarda el modelo 3D en el expediente del paciente) o imágenes JPG/PNG.
                </div>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,application/pdf,.pdf"
              multiple
              disabled={!hasPatient || loadingRecord}
              style={{ display: 'none' }}
              onChange={(e) => {
                handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={!hasPatient || loadingRecord}
              onClick={() => fileInputRef.current?.click()}
              className="btn-ghost-light"
              style={{ padding: '0.52rem 0.95rem', fontSize: '0.8rem' }}
            >
              Subir PDF o fotos
            </button>
          </div>

          {uploadedPhotos.length > 0 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '0.65rem' }}>
              {uploadedPhotos.map((img, idx) => (
                <div
                  key={img.id}
                  onClick={() => setActiveRefIdx(idx)}
                  style={{
                    borderRadius: '13px',
                    backgroundColor: '#FFFFFF',
                    border: idx === activeRefIdx ? '1.5px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.08)',
                    padding: '0.55rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.45rem',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.45rem' }}>
                    <img
                      src={img.previewUrl}
                      alt={img.file_name}
                      style={{ width: '48px', height: '38px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0 }}
                    />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {img.label || img.file_name}
                      </div>
                      <div style={{ fontSize: '0.67rem', color: '#64748B' }}>{img.size_kb} KB</div>
                    </div>
                    <a
                      href={img.previewUrl}
                      download={img.file_name}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Descargar ${img.file_name}`}
                      title="Descargar imagen de referencia"
                      style={{ color: '#0D9488', padding: '0.2rem', display: 'inline-flex' }}
                    >
                      <Download size={14} />
                    </a>
                    <button
                      type="button"
                      aria-label="Quitar imagen"
                      onClick={(e) => {
                        e.stopPropagation();
                        removePhoto(img.id);
                      }}
                      style={{ border: 'none', background: 'transparent', color: '#94A3B8', padding: '0.2rem' }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <select
                    value={img.view_type}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) =>
                      setUploadedPhotos((prev) =>
                        prev.map((item) => (item.id === img.id ? { ...item, view_type: e.target.value } : item))
                      )
                    }
                    className="higea-input"
                    style={{ padding: '0.28rem 0.5rem', fontSize: '0.72rem' }}
                  >
                    {VIEW_TYPES.map((vt) => (
                      <option key={vt.value} value={vt.value}>
                        {vt.label}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
            <input
              type="text"
              disabled={!hasPatient || loadingRecord}
              value={clinicalNotes}
              onChange={(e) => setClinicalNotes(e.target.value)}
              placeholder={
                hasPatient
                  ? 'Notas clínicas opcionales (ej. ausencia en #22, sensibilidad en #26)...'
                  : 'Selecciona un paciente para escribir notas clínicas...'
              }
              className="higea-input"
              style={{ flex: '1 1 260px', fontSize: '0.84rem' }}
            />
            <button
              type="button"
              disabled={scanning || !hasPatient || loadingRecord}
              onClick={handleRunAnalysis}
              className="btn-primary"
              style={{ padding: '0.7rem 1.3rem', fontSize: '0.85rem', opacity: !hasPatient ? 0.55 : 1 }}
            >
              <Sparkles size={16} />
              {scanning ? 'Analizando anatomía 3D...' : 'Ejecutar Análisis Dental 3D IA'}
            </button>
          </div>
        </div>

        {pdfNotice && (
          <div
            className="higea-card-swap"
            style={{
              marginTop: '0.75rem',
              padding: '0.78rem 1rem',
              borderRadius: '13px',
              backgroundColor: 'rgba(13, 148, 136, 0.08)',
              border: '1px solid rgba(13, 148, 136, 0.25)',
              color: '#0F766E',
              fontSize: '0.83rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.6rem',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
              <FileText size={16} />
              <strong>PDF extraído:</strong> {pdfNotice.name} ({pdfNotice.imagesCount || pdfNotice.pages} fotografía(s) extraídas de {pdfNotice.pages} pág.
              {pdfNotice.mentions > 0 ? ` · ${pdfNotice.mentions} hallazgos FDI leídos` : ''}).
            </span>
            {pdfNotice.downloadUrl && (
              <a
                href={pdfNotice.downloadUrl}
                download={pdfNotice.name}
                style={{ fontWeight: 600, color: '#0D9488', display: 'inline-flex', alignItems: 'center', gap: '0.3rem', textDecoration: 'underline' }}
              >
                <Download size={14} /> Descargar PDF original
              </a>
            )}
          </div>
        )}

        {errorMsg && (
          <div style={{ marginTop: '0.75rem', padding: '0.75rem 0.95rem', borderRadius: '12px', backgroundColor: 'rgba(239, 68, 68, 0.08)', color: '#B91C1C', fontSize: '0.84rem' }}>
            {errorMsg}
          </div>
        )}
      </div>

      {/* Escena 3D anatómica realista + Vista de Referencia en Esquina + Inspector */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem', alignItems: 'stretch' }}>
        {/* Visor WebGL 3D — Estudio Clínico Estilizado sincronizado con el Simulador */}
        <div
          style={{
            gridColumn: 'span 2',
            position: 'relative',
            overflow: 'hidden',
            borderRadius: '22px',
            background: 'radial-gradient(circle at 50% 42%, #1E3D44 0%, #10252C 58%, #0A171D 100%)',
            border: '1px solid rgba(20, 184, 166, 0.28)',
            padding: '1.2rem',
            color: '#F8FAFC',
            boxShadow: '0 22px 46px -24px rgba(15, 23, 42, 0.45)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          {/* Cuadrícula ortodóntica sutil de fondo */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage:
                'linear-gradient(rgba(94, 234, 212, 0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(94, 234, 212, 0.045) 1px, transparent 1px)',
              backgroundSize: '34px 34px',
              maskImage: 'radial-gradient(circle at 50% 50%, black 45%, transparent 95%)',
              WebkitMaskImage: 'radial-gradient(circle at 50% 50%, black 45%, transparent 95%)',
              pointerEvents: 'none',
            }}
          />

          {/* Barra superior de controles del modelo 3D */}
          <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
            <div>
              <span style={{ fontSize: '0.7rem', fontWeight: 600, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#5EEAD4' }}>
                Modelo Anatómico 3D · {scanResult?.present_count ?? 32} Piezas en Boca ({scanResult?.missing_count ?? 0} Ausencias)
              </span>
              <div style={{ fontSize: '0.75rem', color: 'rgba(204, 251, 241, 0.72)' }}>
                Arrastra para rotar 360° · Haz clic en cualquier diente o espacio vacío para inspeccionarlo
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', alignItems: 'center' }}>
              {[
                { id: 'front', label: 'Frontal' },
                { id: 'upper', label: 'Superior' },
                { id: 'lower', label: 'Inferior' },
                { id: 'side', label: 'Perfil' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => handleSelectViewPreset(v.id)}
                  style={{
                    border: viewPreset === v.id ? '1px solid #5EEAD4' : '1px solid rgba(248, 250, 252, 0.16)',
                    backgroundColor: viewPreset === v.id ? 'rgba(20, 184, 166, 0.26)' : 'rgba(248, 250, 252, 0.05)',
                    color: '#FFFFFF',
                    borderRadius: '999px',
                    padding: '0.28rem 0.65rem',
                    fontSize: '0.72rem',
                    fontWeight: 500,
                  }}
                >
                  {v.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => setOpenBite((p) => !p)}
                style={{
                  border: openBite ? '1px solid #5EEAD4' : '1px solid rgba(248, 250, 252, 0.16)',
                  backgroundColor: openBite ? 'rgba(20, 184, 166, 0.28)' : 'rgba(248, 250, 252, 0.05)',
                  color: '#5EEAD4',
                  borderRadius: '999px',
                  padding: '0.28rem 0.68rem',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.28rem',
                }}
              >
                <Maximize2 size={11} />
                {openBite ? 'Cerrar mordida' : 'Abrir mordida'}
              </button>

              <button
                type="button"
                onClick={() => setRenderMode((m) => (m === 'realistic' ? 'clinical' : 'realistic'))}
                style={{
                  border: renderMode === 'clinical' ? '1px solid #F59E0B' : '1px solid rgba(94, 234, 212, 0.45)',
                  backgroundColor: renderMode === 'clinical' ? 'rgba(245, 158, 11, 0.2)' : 'rgba(13, 148, 136, 0.2)',
                  color: renderMode === 'clinical' ? '#FDE68A' : '#CCFBF1',
                  borderRadius: '999px',
                  padding: '0.28rem 0.72rem',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.3rem',
                }}
              >
                <Eye size={12} />
                {renderMode === 'realistic' ? 'Anatomía Realista' : 'Mapa Clínico IA'}
              </button>
            </div>
          </div>

          {/* Contenedor del canvas 3D + Tarjeta PiP de Imagen de Referencia en la esquina */}
          <div style={{ position: 'relative' }}>
            <DentalArch3DCanvas
              teeth={teeth}
              selectedFdi={selectedFdi}
              onSelectFdi={setSelectedFdi}
              viewPreset={viewPreset}
              openBite={openBite}
              renderMode={renderMode}
              scanning={scanning}
            />

            {/* Vista de Imagen de Referencia en la esquina inferior derecha (ampliable y descargable) */}
            {activeRefPhoto && (
              <div
                style={{
                  position: 'absolute',
                  right: '0.5rem',
                  bottom: '0.5rem',
                  width: '188px',
                  borderRadius: '14px',
                  overflow: 'hidden',
                  backgroundColor: 'rgba(15, 23, 42, 0.88)',
                  backdropFilter: 'blur(12px)',
                  WebkitBackdropFilter: 'blur(12px)',
                  border: '1px solid rgba(94, 234, 212, 0.35)',
                  boxShadow: '0 14px 34px -10px rgba(0, 0, 0, 0.65)',
                  zIndex: 8,
                }}
              >
                <div style={{ position: 'relative', height: '112px', backgroundColor: '#0F172A' }}>
                  <img
                    src={activeRefPhoto.previewUrl}
                    alt={activeRefPhoto.label || activeRefPhoto.file_name}
                    onClick={() => setLightboxOpen(true)}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', cursor: 'zoom-in', display: 'block' }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      top: '0.35rem',
                      left: '0.4rem',
                      fontSize: '0.62rem',
                      fontWeight: 700,
                      padding: '0.14rem 0.42rem',
                      borderRadius: '999px',
                      backgroundColor: 'rgba(15, 23, 42, 0.78)',
                      color: '#5EEAD4',
                      letterSpacing: '0.04em',
                    }}
                  >
                    REF {activeRefIdx + 1}/{uploadedPhotos.length}
                  </span>

                  <div style={{ position: 'absolute', top: '0.3rem', right: '0.3rem', display: 'flex', gap: '0.25rem' }}>
                    <button
                      type="button"
                      onClick={() => setLightboxOpen(true)}
                      aria-label="Ampliar imagen de referencia"
                      title="Ampliar foto"
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '7px',
                        border: 'none',
                        backgroundColor: 'rgba(15, 23, 42, 0.78)',
                        color: '#FFFFFF',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Maximize2 size={12} />
                    </button>
                    <a
                      href={activeRefPhoto.previewUrl}
                      download={activeRefPhoto.file_name}
                      aria-label="Descargar imagen de referencia"
                      title="Descargar imagen de referencia"
                      style={{
                        width: '24px',
                        height: '24px',
                        borderRadius: '7px',
                        backgroundColor: '#0D9488',
                        color: '#FFFFFF',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Download size={12} />
                    </a>
                  </div>
                </div>

                <div
                  style={{
                    padding: '0.4rem 0.55rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.3rem',
                  }}
                >
                  <span
                    style={{
                      fontSize: '0.68rem',
                      fontWeight: 600,
                      color: '#F8FAFC',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {VIEW_TYPES.find((v) => v.value === activeRefPhoto.view_type)?.label || activeRefPhoto.label}
                  </span>

                  {uploadedPhotos.length > 1 && (
                    <div style={{ display: 'inline-flex', gap: '0.18rem', flexShrink: 0 }}>
                      <button
                        type="button"
                        aria-label="Foto anterior"
                        onClick={() =>
                          setActiveRefIdx((curr) => (curr - 1 + uploadedPhotos.length) % uploadedPhotos.length)
                        }
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '6px',
                          border: '1px solid rgba(248,250,252,0.16)',
                          backgroundColor: 'transparent',
                          color: '#CCFBF1',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: 0,
                        }}
                      >
                        <ChevronLeft size={12} />
                      </button>
                      <button
                        type="button"
                        aria-label="Foto siguiente"
                        onClick={() => setActiveRefIdx((curr) => (curr + 1) % uploadedPhotos.length)}
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '6px',
                          border: '1px solid rgba(248,250,252,0.16)',
                          backgroundColor: 'transparent',
                          color: '#CCFBF1',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: 0,
                        }}
                      >
                        <ChevronRight size={12} />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Leyenda inferior dinámica según modo Realista vs Mapa Clínico IA */}
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', paddingTop: '0.45rem', borderTop: '1px solid rgba(248, 250, 252, 0.1)', fontSize: '0.73rem' }}>
            {renderMode === 'clinical' ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <i style={{ width: 9, height: 9, borderRadius: '50%', background: '#EF4444', display: 'inline-block', boxShadow: '0 0 6px #EF4444' }} />
                  Caries profunda{cariesFdis.length ? ` (${cariesFdis.slice(0, 3).join(', ')})` : ''}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <i style={{ width: 9, height: 9, borderRadius: '50%', background: '#FBBF24', display: 'inline-block' }} />
                  Torcido / Apiñado
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <i style={{ width: 9, height: 9, borderRadius: '50%', border: '2px solid #F97316', display: 'inline-block' }} />
                  Alerta gingival / Bolsa ≥4mm
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <i style={{ width: 9, height: 9, borderRadius: '50%', background: '#14B8A6', display: 'inline-block' }} />
                  Restauración{restorationFdis.length ? ` (${restorationFdis.slice(0, 3).join(', ')})` : ''}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <i style={{ width: 9, height: 9, borderRadius: '50%', border: '1.5px dashed #F59E0B', display: 'inline-block' }} />
                  Guía ausencia{missingClinicalFdis.length ? ` (${missingClinicalFdis.slice(0, 4).join(', ')})` : ''}
                </span>
              </div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.85rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <i style={{ width: 9, height: 9, borderRadius: '50%', background: '#EFE5D1', display: 'inline-block' }} />
                  Esmalte natural
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <i style={{ width: 9, height: 9, borderRadius: '50%', background: '#592B18', display: 'inline-block', border: '1px solid #EF4444' }} />
                  Lesión cariosa{cariesFdis.length ? ` (${cariesFdis.slice(0, 3).join(', ')})` : ''}
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <i style={{ width: 9, height: 9, borderRadius: '50%', background: '#DC7C84', display: 'inline-block' }} />
                  Encía y paladar
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <i style={{ width: 9, height: 9, borderRadius: '50%', border: '1.5px dashed #94A3B8', display: 'inline-block' }} />
                  Ausencias sin renderizar
                </span>
              </div>
            )}

            {scanResult?.oral_health_score !== undefined && (
              <span style={{ fontWeight: 600, color: '#5EEAD4' }}>
                Salud Bucal IA: {scanResult.oral_health_score}/100
              </span>
            )}
          </div>
        </div>

        {/* Inspector de la pieza seleccionada + controles 3D en vivo */}
        <div className="higea-card" style={{ padding: '1.35rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {!activeTooth ? (
            <div style={{ marginBlock: 'auto', textAlign: 'center', color: '#64748B', fontSize: '0.88rem' }}>
              Haz clic en cualquier pieza de la boca 3D para inspeccionarla.
            </div>
          ) : (
            <div key={activeTooth.fdi} className="higea-card-swap" style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem', height: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                <div>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0D9488', letterSpacing: '0.1em' }}>
                    PIEZA FDI #{activeTooth.fdi}
                  </span>
                  <h3 style={{ margin: '0.15rem 0 0', fontSize: '1.02rem', fontWeight: 600, color: '#0F172A' }}>
                    {activeTooth.name}
                  </h3>
                </div>
                <span style={{ fontSize: '0.71rem', fontWeight: 600, padding: '0.24rem 0.6rem', borderRadius: '999px', backgroundColor: activeMeta.bg, color: activeMeta.color, whiteSpace: 'nowrap' }}>
                  {activeMeta.label}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                <div style={{ padding: '0.55rem 0.72rem', borderRadius: '11px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.07)' }}>
                  <div style={{ fontSize: '0.69rem', color: '#64748B' }}>Presencia en boca</div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: activeTooth.present === false ? '#DC2626' : '#0F766E' }}>
                    {activeTooth.present === false ? 'Ausente (espacio vacío)' : 'Presente'}
                  </div>
                </div>
                <div style={{ padding: '0.55rem 0.72rem', borderRadius: '11px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.07)' }}>
                  <div style={{ fontSize: '0.69rem', color: '#64748B' }}>Sondaje / Confianza</div>
                  <div style={{ fontSize: '0.88rem', fontWeight: 600, color: '#0F172A' }}>
                    {activeTooth.present === false ? 'N/A' : `${activeTooth.pocket_mm} mm`} · {activeTooth.confidence || 95}%
                  </div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#64748B', marginBottom: '0.2rem' }}>Hallazgo clínico y alineación</div>
                <p style={{ margin: 0, fontSize: '0.82rem', color: '#334155', lineHeight: 1.5 }}>{activeTooth.finding}</p>
                {activeTooth.alignment_note && (
                  <p style={{ margin: '0.3rem 0 0', fontSize: '0.76rem', color: '#0D9488', fontWeight: 500 }}>
                    Posición: {activeTooth.alignment_note}
                  </p>
                )}
              </div>

              {/* Ajuste de presencia, condición y ángulo 3D en vivo */}
              <div style={{ padding: '0.78rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.08)', display: 'flex', flexDirection: 'column', gap: '0.6rem', opacity: hasPatient ? 1 : 0.55 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.73rem', fontWeight: 600, color: '#0F172A' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <SlidersHorizontal size={13} color="#0D9488" />
                    Ajuste clínico 3D
                  </span>
                  <button
                    type="button"
                    disabled={!hasPatient}
                    onClick={() =>
                      onUpdateToothStatus?.(
                        activeTooth.fdi,
                        activeTooth.present === false ? 'healthy' : 'missing'
                      )
                    }
                    style={{
                      border: '1px solid rgba(15,23,42,0.16)',
                      backgroundColor: activeTooth.present === false ? '#0D9488' : '#FFFFFF',
                      color: activeTooth.present === false ? '#FFFFFF' : '#B91C1C',
                      borderRadius: '999px',
                      padding: '0.18rem 0.58rem',
                      fontSize: '0.69rem',
                      fontWeight: 600,
                    }}
                  >
                    {activeTooth.present === false ? 'Restaurar diente en 3D' : 'Marcar ausente'}
                  </button>
                </div>

                {activeTooth.present !== false && (
                  <>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                      {[
                        { id: 'healthy', label: 'Sano' },
                        { id: 'malocclusion', label: 'Torcido' },
                        { id: 'caries_deep', label: 'Caries' },
                        { id: 'restoration', label: 'Resina' },
                        { id: 'crown', label: 'Corona' },
                      ].map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={!hasPatient}
                          onClick={() => onUpdateToothStatus?.(activeTooth.fdi, opt.id)}
                          style={{
                            border: activeTooth.status === opt.id ? '1px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.12)',
                            backgroundColor: activeTooth.status === opt.id ? '#0D9488' : '#FFFFFF',
                            color: activeTooth.status === opt.id ? '#FFFFFF' : '#334155',
                            borderRadius: '999px',
                            padding: '0.2rem 0.52rem',
                            fontSize: '0.7rem',
                            fontWeight: 600,
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem' }}>
                      <label style={{ fontSize: '0.7rem', color: '#475569' }}>
                        Rotación axial
                        <input
                          type="range"
                          disabled={!hasPatient}
                          min="-0.6"
                          max="0.6"
                          step="0.04"
                          value={activeTooth.alignment?.rotY || 0}
                          onChange={(e) =>
                            onUpdateToothAlignment?.(activeTooth.fdi, { rotY: Number(e.target.value) })
                          }
                          style={{ width: '100%', accentColor: '#0D9488' }}
                        />
                      </label>
                      <label style={{ fontSize: '0.7rem', color: '#475569' }}>
                        Inclinación lateral
                        <input
                          type="range"
                          disabled={!hasPatient}
                          min="-0.45"
                          max="0.45"
                          step="0.03"
                          value={activeTooth.alignment?.tiltZ || 0}
                          onChange={(e) =>
                            onUpdateToothAlignment?.(activeTooth.fdi, { tiltZ: Number(e.target.value) })
                          }
                          style={{ width: '100%', accentColor: '#0D9488' }}
                        />
                      </label>
                    </div>
                  </>
                )}
              </div>

              <div style={{ padding: '0.72rem 0.85rem', borderRadius: '13px', backgroundColor: 'rgba(13, 148, 136, 0.06)', border: '1px solid rgba(13, 148, 136, 0.18)' }}>
                <div style={{ fontSize: '0.7rem', fontWeight: 600, color: '#0D9488' }}>Procedimiento recomendado</div>
                <div style={{ fontSize: '0.81rem', fontWeight: 600, color: '#0F172A', marginTop: '0.12rem' }}>
                  {activeTooth.recommended_procedure}
                </div>
                {activeTooth.estimated_cost_crc > 0 && (
                  <div style={{ fontSize: '0.76rem', color: '#0F766E', marginTop: '0.18rem', fontWeight: 600 }}>
                    Estimado: ₡{activeTooth.estimated_cost_crc.toLocaleString('es-CR')}
                  </div>
                )}
              </div>

              <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                <button type="button" onClick={onBuildPlanFromScan} className="btn-primary" style={{ width: '100%', padding: '0.6rem 1rem', fontSize: '0.81rem' }}>
                  <ClipboardCheck size={15} />
                  Generar Plan y Presupuesto IA
                </button>
                {scanResult?.report_id && (
                  <button type="button" onClick={onJumpToValidation} className="btn-ghost-light" style={{ width: '100%', padding: '0.52rem 1rem', fontSize: '0.79rem' }}>
                    <CheckCircle2 size={14} />
                    Ir a firmar reporte #{scanResult.report_id}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Resumen IA + Tira FDI 32 piezas */}
      {scanResult && (
        <div className="higea-card higea-card-swap" style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.82rem', fontWeight: 600, color: '#0D9488' }}>
              <Sparkles size={15} />
              <span>{scanResult.occlusion_class}</span>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', fontSize: '0.76rem', color: '#475569' }}>
              <span>Ausencias clínicas: <strong>{scanResult.missing_count ?? 0}</strong></span>
              <span>Torcidos / Apiñados: <strong>{scanResult.crooked_count ?? 0}</strong></span>
              <span>Caries: <strong>{scanResult.caries_count ?? 0}</strong></span>
            </div>
          </div>

          <p style={{ margin: 0, fontSize: '0.85rem', color: '#334155', lineHeight: 1.65, whiteSpace: 'pre-line' }}>
            {String(scanResult.ai_summary || '')
              .replace(/^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?\s*$/gm, '')
              .replace(/^\s*(?:[-*_]\s*){3,}$/gm, '')
              .replace(/\s+---+\s+/g, '\n\n')
              .replace(/^\s*\|(.+)\|\s*$/gm, (_, row) => {
                const cells = row.split('|').map((c) => c.trim()).filter(Boolean);
                return cells.length > 1 ? `• ${cells[0]}: ${cells.slice(1).join(' — ')}` : cells[0] ? `• ${cells[0]}` : '';
              })
              .replace(/(?:^|\n)\s*#{1,6}\s+/g, '\n')
              .replace(/\s+#{2,6}\s+/g, '\n\n')
              .replace(/^\s*>\s*/gm, '')
              .replace(/\*\*([^*]+)\*\*/g, '$1')
              .replace(/__([^_]+)__/g, '$1')
              .replace(/\n{3,}/g, '\n\n')
              .trim()}
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
            {teeth.map((t) => {
              const isSelected = t.fdi === selectedFdi;
              const isMissing = t.present === false || t.status === 'missing';
              const isHigh = t.severity === 'high' && !isMissing;
              const isMod = (t.severity === 'moderate' || t.status === 'malocclusion') && !isMissing;
              const isRest = ['restoration', 'crown', 'implant'].includes(t.status);
              return (
                <button
                  key={t.fdi}
                  type="button"
                  onClick={() => setSelectedFdi(t.fdi)}
                  title={isMissing ? `Pieza #${t.fdi} ausente` : `Pieza #${t.fdi}`}
                  style={{
                    minWidth: '36px',
                    padding: '0.3rem 0.38rem',
                    borderRadius: '9px',
                    border: isSelected
                      ? '2px solid #0F172A'
                      : isMissing
                        ? '1px dashed rgba(100, 116, 139, 0.55)'
                        : '1px solid rgba(15, 23, 42, 0.1)',
                    backgroundColor: isMissing
                      ? '#F1F5F9'
                      : isHigh
                        ? 'rgba(239, 68, 68, 0.16)'
                        : isMod
                          ? 'rgba(245, 158, 11, 0.16)'
                          : isRest
                            ? 'rgba(20, 184, 166, 0.18)'
                            : '#FFFFFF',
                    color: isMissing ? '#94A3B8' : isHigh ? '#B91C1C' : isMod ? '#B45309' : isRest ? '#0F766E' : '#334155',
                    textDecoration: isMissing ? 'line-through' : 'none',
                    fontSize: '0.73rem',
                    fontWeight: isSelected || t.status !== 'healthy' ? 700 : 500,
                  }}
                >
                  {t.fdi}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal Lightbox ampliado para inspeccionar y descargar la imagen de referencia */}
      {lightboxOpen && activeRefPhoto && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 110,
            backgroundColor: 'rgba(15, 23, 42, 0.78)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
          }}
        >
          <div
            className="higea-card-swap"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '820px',
              width: '100%',
              borderRadius: '22px',
              overflow: 'hidden',
              backgroundColor: '#0F172A',
              border: '1px solid rgba(94, 234, 212, 0.3)',
              color: '#FFFFFF',
            }}
          >
            <div style={{ padding: '0.9rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid rgba(248,250,252,0.1)' }}>
              <div>
                <strong style={{ fontSize: '0.95rem' }}>{activeRefPhoto.label || activeRefPhoto.file_name}</strong>
                <div style={{ fontSize: '0.75rem', color: '#99F6E4' }}>
                  Imagen clínica de referencia ({activeRefIdx + 1} de {uploadedPhotos.length})
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <a
                  href={activeRefPhoto.previewUrl}
                  download={activeRefPhoto.file_name}
                  className="btn-primary"
                  style={{ padding: '0.45rem 0.95rem', fontSize: '0.8rem' }}
                >
                  <Download size={14} /> Descargar imagen
                </a>
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  aria-label="Cerrar vista ampliada"
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '50%',
                    border: '1px solid rgba(248,250,252,0.2)',
                    backgroundColor: 'transparent',
                    color: '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>
            <img
              src={activeRefPhoto.previewUrl}
              alt={activeRefPhoto.file_name}
              style={{ width: '100%', maxHeight: '72dvh', objectFit: 'contain', display: 'block', backgroundColor: '#020617' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
