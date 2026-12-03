import React, { useRef, useState } from 'react';
import {
  FileText,
  Upload,
  Download,
  ShieldAlert,
  Mic,
  MicOff,
  BookOpenCheck,
  Sparkles,
  Send,
  CheckCircle2,
  AlertTriangle,
  ScanSearch,
  ArrowRight,
  Stethoscope,
} from 'lucide-react';
import { clinicalApi } from '../../../services/clinicalApi';
import { extractDentalPdf } from '../../../utils/dentalPdfExtractor';
import { analyzeDentalPhotos } from '../../../utils/dentalVisionAnalyzer';

const SPECIALTY_FOCUSES = [
  'Ortodoncia y Ortopedia Maxilar',
  'Rehabilitación Oral y Estética Dental',
  'Periodoncia e Implantología',
  'Endodoncia y Conservación Dental',
  'Cirugía Oral y Manejo Pre-Anestésico',
  'Farmacología y Seguridad Odontológica',
];

const SPECIALIST_QUICK_PROMPTS = [
  'Evalúa interacciones de sus medicamentos y alergias antes de prescribir antibiótico o analgésico odontológico',
  '¿Qué precauciones de anestesia local y cicatrización debo tomar en sillón con este paciente?',
  'Resume los riesgos odontológicos y ortodónticos prioritarios según su escáner 3D y ficha',
];

const DENTAL_PROCEDURES = [
  'Restauración en resina profunda (#26)',
  'Implante dental unitario (#22 / #46)',
  'Tratamiento de conductos (Endodoncia)',
  'Extracción dental simple / quirúrgica',
  'Raspado y alisado radicular (Periodoncia)',
];

const DENTAL_RAG_PROMPTS = [
  'Protocolo de profilaxis antibiótica odontológica en alérgicos a penicilina',
  'Manejo periodontal y cicatrización en pacientes con Diabetes Tipo 2',
  'Estándar de registro en Odontograma FDI y sondaje de 6 puntos',
];

export default function DentalAiToolsPanel({
  patients = [],
  documents = [],
  selectedPatientId = '',
  onSelectPatient,
  onPdfAppliedTo3D,
}) {
  const [activeTool, setActiveTool] = useState('specialist'); // 'specialist' | 'pdf' | 'preop' | 'soap' | 'guides'
  const [localPatientId, setLocalPatientId] = useState('');
  const patientId = selectedPatientId || localPatientId;
  const setPatientId = (val) => {
    const next = val ? Number(val) : '';
    setLocalPatientId(next);
    onSelectPatient?.(next);
  };
  const [specialtyFocus, setSpecialtyFocus] = useState(SPECIALTY_FOCUSES[0]);
  const [specialistQuestion, setSpecialistQuestion] = useState('');
  const [procedure, setProcedure] = useState(DENTAL_PROCEDURES[0]);
  const [probingNotes, setProbingNotes] = useState('');
  const [dictation, setDictation] = useState('');
  const [isRecording, setIsRecording] = useState(false);
  const [ragQuery, setRagQuery] = useState('');
  const [pdfNotes, setPdfNotes] = useState('');
  const [extractedPreview, setExtractedPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const recognitionRef = useRef(null);
  const pdfInputRef = useRef(null);

  const handleProcessPdf = async (fileOrBuffer, fileName) => {
    if (!patientId) {
      setErrorMsg('Selecciona un paciente antes de procesar el PDF del escáner.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    setResult(null);
    try {
      const extracted = await extractDentalPdf(fileOrBuffer, { fileName });
      if (!extracted.pages.length) {
        setErrorMsg('El PDF no contiene páginas legibles.');
        return;
      }
      setExtractedPreview(extracted);

      const { visionAnalysis, compressedImages } = await analyzeDentalPhotos(extracted.pages);

      const res = await clinicalApi.runDentalPdfExtractor({
        patient_id: Number(patientId),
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
        clinical_notes: pdfNotes.trim(),
      });

      setResult({ kind: 'pdf', data: res?.data || {}, extracted });
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo leer o analizar el PDF dental.');
    } finally {
      setLoading(false);
    }
  };

  const runDemoPdf = async () => {
    setErrorMsg('');
    try {
      const resp = await fetch('/samples/escaneo-dental-higea-demo.pdf');
      if (!resp.ok) throw new Error('No se encontró el PDF clínico de prueba.');
      const buf = await resp.arrayBuffer();
      await handleProcessPdf(buf, 'escaneo-dental-higea-demo.pdf');
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo cargar el PDF clínico de prueba.');
    }
  };

  const toggleVoiceDictation = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setErrorMsg('Tu navegador no soporta dictado directo por micrófono; puedes escribir o usar el ejemplo rápido.');
      return;
    }

    if (isRecording && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsRecording(false);
      return;
    }

    const rec = new SpeechRec();
    rec.lang = 'es-CR';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (event) => {
      let chunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        chunk += `${event.results[i][0].transcript} `;
      }
      setDictation((prev) => `${prev} ${chunk}`.trim());
    };
    rec.onerror = () => setIsRecording(false);
    rec.onend = () => setIsRecording(false);
    recognitionRef.current = rec;
    setIsRecording(true);
    setErrorMsg('');
    rec.start();
  };

  const runPreop = async (e) => {
    e.preventDefault();
    if (!patientId) return;
    setLoading(true);
    setErrorMsg('');
    setResult(null);
    try {
      const res = await clinicalApi.runDentalPeriodontalRisk({
        patient_id: Number(patientId),
        planned_procedure: procedure,
        probing_notes: probingNotes,
      });
      setResult({ kind: 'preop', data: res?.data || {} });
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo completar la evaluación pre-anestésica.');
    } finally {
      setLoading(false);
    }
  };

  const runSoap = async (e) => {
    e.preventDefault();
    if (dictation.trim().length < 8) {
      setErrorMsg('Dicta o escribe al menos una frase clínica para estructurar la Nota SOAP.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    setResult(null);
    try {
      const res = await clinicalApi.runDentalVoiceSoap({
        patient_id: patientId ? Number(patientId) : undefined,
        dictation_text: dictation.trim(),
      });
      setResult({ kind: 'soap', data: res?.data || {} });
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo estructurar la nota SOAP.');
    } finally {
      setLoading(false);
    }
  };

  const runSpecialist = async (customQ) => {
    if (!patientId) {
      setErrorMsg('Selecciona un paciente primero para consultar su expediente odontológico con IA.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    setResult(null);
    try {
      const res = await clinicalApi.runMultidisciplinaryAdvisor({
        patient_id: Number(patientId),
        specialty_focus: specialtyFocus,
        clinical_question: (customQ ?? specialistQuestion).trim(),
      });
      setResult({ kind: 'specialist', data: res?.data || {} });
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo completar la interconsulta con el Agente Especialista IA.');
    } finally {
      setLoading(false);
    }
  };

  const runGuides = async (customQ) => {
    const q = (customQ ?? ragQuery).trim();
    if (q.length < 3) return;
    setLoading(true);
    setErrorMsg('');
    setResult(null);
    try {
      const res = await clinicalApi.runClinicalRag({
        query: q,
        patient_id: patientId ? Number(patientId) : undefined,
      });
      setResult({ kind: 'guides', data: res?.data || {} });
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo consultar las guías odontológicas.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Selector de herramientas IA clínicas */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem' }}>
        {[
          {
            id: 'specialist',
            icon: Stethoscope,
            title: 'Especialista Ortodoncia IA',
            desc: 'Analiza el expediente dental, alergias y medicación del paciente para dar criterios odontológicos personalizados.',
          },
          {
            id: 'pdf',
            icon: FileText,
            title: 'Extractor PDF de Escáner IA',
            desc: 'Sube el PDF del escáner dental, extrae las fotos de cada página y genera el modelo 3D.',
          },
          {
            id: 'preop',
            icon: ShieldAlert,
            title: 'Seguridad Pre-Anestésica IA',
            desc: 'Valida vasoconstrictor, alergia a penicilina y riesgo periodontal antes de atender.',
          },
          {
            id: 'soap',
            icon: Mic,
            title: 'Voz a Nota SOAP Dental',
            desc: 'Dicta hallazgos del sillón por micrófono y genera una nota clínica FDI al instante.',
          },
          {
            id: 'guides',
            icon: BookOpenCheck,
            title: 'Protocolos Odontológicos',
            desc: 'Consulta guías del consultorio y normativa CCDCR con fuentes citadas.',
          },
        ].map((item) => {
          const Icon = item.icon;
          const active = activeTool === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTool(item.id);
                setResult(null);
                setErrorMsg('');
              }}
              className="higea-card"
              style={{
                textAlign: 'left',
                padding: '1.1rem',
                borderColor: active ? '#0D9488' : 'rgba(15, 23, 42, 0.08)',
                backgroundColor: active ? 'rgba(13, 148, 136, 0.06)' : '#FFFFFF',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#0D9488', marginBottom: '0.35rem' }}>
                <Icon size={18} />
                <strong style={{ fontSize: '0.9rem', color: '#0F172A' }}>{item.title}</strong>
              </div>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748B', lineHeight: 1.45 }}>{item.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Área de trabajo de la herramienta activa */}
      <div className="higea-card" style={{ padding: '1.45rem' }}>
        {errorMsg && (
          <div style={{ padding: '0.8rem 1rem', borderRadius: '12px', backgroundColor: 'rgba(239, 68, 68, 0.08)', color: '#B91C1C', fontSize: '0.84rem', marginBottom: '1rem' }}>
            {errorMsg}
          </div>
        )}

        {/* HERRAMIENTA 0: Especialista Odontológico y Ortodóntico IA */}
        {activeTool === 'specialist' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              runSpecialist();
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}
          >
            <div>
              <strong style={{ fontSize: '1rem', color: '#0F172A' }}>
                Asistente Especialista en Ortodoncia y Odontología IA
              </strong>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#64748B' }}>
                Analiza exclusivamente la ficha dental, escáner 3D, alergias y seguridad farmacológica del paciente para orientar tu plan ortodóntico.
              </p>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.3rem' }}>Paciente</label>
                <select className="higea-input" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
                  <option value="">— Selecciona un paciente —</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.user?.full_name} ({p.medical_record_number})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.3rem' }}>Enfoque de especialidad</label>
                <select className="higea-input" value={specialtyFocus} onChange={(e) => setSpecialtyFocus(e.target.value)}>
                  {SPECIALTY_FOCUSES.map((sp) => (
                    <option key={sp} value={sp}>{sp}</option>
                  ))}
                </select>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {SPECIALIST_QUICK_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => {
                    setSpecialistQuestion(qp);
                    runSpecialist(qp);
                  }}
                  style={{
                    border: '1px solid rgba(13,148,136,0.25)',
                    backgroundColor: 'rgba(13,148,136,0.06)',
                    color: '#0F766E',
                    borderRadius: '999px',
                    padding: '0.34rem 0.78rem',
                    fontSize: '0.75rem',
                    fontWeight: 500,
                  }}
                >
                  {qp}
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              value={specialistQuestion}
              onChange={(e) => setSpecialistQuestion(e.target.value)}
              placeholder="Consulta clínica opcional (ej. ¿Qué antibiótico y analgésico son más seguros para este paciente considerando sus alergias y medicamentos?) — o déjalo vacío para una evaluación integral completa..."
              className="higea-input"
            />

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" disabled={loading || !patientId} className="btn-primary" style={{ padding: '0.72rem 1.3rem' }}>
                <Stethoscope size={16} />
                {loading ? 'Analizando expediente dental...' : 'Consultar Especialista IA'}
              </button>
            </div>
          </form>
        )}

        {/* HERRAMIENTA 1: Extractor IA de PDF de Escáner Dental */}
        {activeTool === 'pdf' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
              <div>
                <strong style={{ fontSize: '1rem', color: '#0F172A' }}>
                  Importar Reporte PDF de Escáner Intraoral / Radiología
                </strong>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#64748B' }}>
                  Extrae automáticamente las imágenes de cada página, interpreta piezas FDI mencionadas y reconstruye la boca 3D.
                </p>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                <select
                  className="higea-input"
                  style={{ width: 'auto', minWidth: '215px', padding: '0.5rem 0.85rem', fontSize: '0.83rem' }}
                  value={patientId}
                  onChange={(e) => setPatientId(e.target.value)}
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.user?.full_name} ({p.medical_record_number})
                    </option>
                  ))}
                </select>
                <a
                  href="/samples/escaneo-dental-higea-demo.pdf"
                  download="escaneo-dental-higea-demo.pdf"
                  className="btn-ghost-light"
                  style={{ padding: '0.5rem 0.85rem', fontSize: '0.78rem' }}
                >
                  <Download size={14} /> Descargar PDF demo
                </a>
              </div>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = Array.from(e.dataTransfer.files || []).find(
                  (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
                );
                if (file) handleProcessPdf(file, file.name);
                else setErrorMsg('Arrastra un archivo en formato .PDF.');
              }}
              style={{
                borderRadius: '18px',
                border: '1.5px dashed rgba(13, 148, 136, 0.38)',
                backgroundColor: 'rgba(13, 148, 136, 0.035)',
                padding: '1.35rem',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                gap: '0.8rem',
              }}
            >
              <div style={{ width: '48px', height: '48px', borderRadius: '14px', backgroundColor: '#FFFFFF', border: '1px solid rgba(13,148,136,0.2)', color: '#0D9488', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Upload size={22} />
              </div>
              <div>
                <strong style={{ fontSize: '0.94rem', color: '#0F172A' }}>
                  Arrastra aquí el archivo PDF de tu escáner dental
                </strong>
                <div style={{ fontSize: '0.79rem', color: '#64748B', marginTop: '0.2rem' }}>
                  Compatible con reportes PDF exportados de escáneres intraorales (iTero, 3Shape, Carestream) y centros radiológicos.
                </div>
              </div>

              <input
                ref={pdfInputRef}
                type="file"
                accept="application/pdf,.pdf"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) handleProcessPdf(file, file.name);
                  e.target.value = '';
                }}
              />

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', justifyContent: 'center' }}>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => pdfInputRef.current?.click()}
                  className="btn-primary"
                  style={{ padding: '0.64rem 1.25rem', fontSize: '0.84rem' }}
                >
                  <FileText size={16} />
                  {loading ? 'Extrayendo PDF con IA...' : 'Seleccionar archivo PDF'}
                </button>
                <button
                  type="button"
                  disabled={loading}
                  onClick={runDemoPdf}
                  className="btn-ghost-light"
                  style={{ padding: '0.64rem 1.1rem', fontSize: '0.82rem' }}
                >
                  <Sparkles size={15} />
                  Probar con PDF clínico de ejemplo
                </button>
              </div>
            </div>

            <input
              type="text"
              value={pdfNotes}
              onChange={(e) => setPdfNotes(e.target.value)}
              placeholder="Notas adicionales opcionales para el análisis del PDF..."
              className="higea-input"
              style={{ fontSize: '0.84rem' }}
            />

            {/* Galería de páginas extraídas del PDF */}
            {extractedPreview?.pages?.length > 0 && (
              <div className="higea-card-swap" style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#0F172A' }}>
                  Imágenes extraídas de «{extractedPreview.pdfName}» ({extractedPreview.pages.length} pág.):
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(195px, 1fr))', gap: '0.75rem' }}>
                  {extractedPreview.pages.map((pg) => (
                    <div
                      key={pg.id}
                      style={{
                        borderRadius: '14px',
                        overflow: 'hidden',
                        border: '1px solid rgba(15, 23, 42, 0.09)',
                        backgroundColor: '#F8FAFC',
                      }}
                    >
                      <img
                        src={pg.previewUrl}
                        alt={pg.label}
                        style={{ width: '100%', height: '135px', objectFit: 'cover', display: 'block' }}
                      />
                      <div style={{ padding: '0.55rem 0.7rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                        <span style={{ fontSize: '0.74rem', fontWeight: 600, color: '#0F172A' }}>{pg.label}</span>
                        <a
                          href={pg.previewUrl}
                          download={pg.file_name}
                          title="Descargar imagen extraída"
                          style={{ color: '#0D9488', display: 'inline-flex' }}
                        >
                          <Download size={14} />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {activeTool === 'preop' && (
          <form onSubmit={runPreop} style={{ display: 'grid', gap: '0.9rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.3rem' }}>Paciente</label>
                <select className="higea-input" value={patientId} onChange={(e) => setPatientId(e.target.value)}>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.user?.full_name} ({p.medical_record_number})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.3rem' }}>Procedimiento odontológico</label>
                <select className="higea-input" value={procedure} onChange={(e) => setProcedure(e.target.value)}>
                  {DENTAL_PROCEDURES.map((proc) => (
                    <option key={proc} value={proc}>{proc}</option>
                  ))}
                </select>
              </div>
            </div>
            <input
              className="higea-input"
              value={probingNotes}
              onChange={(e) => setProbingNotes(e.target.value)}
              placeholder="Notas periodontales opcionales (ej. bolsa 5 mm en #26, sangrado en anteroinferiores)..."
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" disabled={loading} className="btn-primary" style={{ padding: '0.72rem 1.3rem' }}>
                <ShieldAlert size={16} />
                {loading ? 'Verificando seguridad...' : 'Evaluar Seguridad Pre-Anestésica'}
              </button>
            </div>
          </form>
        )}

        {activeTool === 'soap' && (
          <form onSubmit={runSoap} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.6rem' }}>
              <select className="higea-input" style={{ width: 'auto', minWidth: '220px', padding: '0.5rem 0.85rem', fontSize: '0.84rem' }} value={patientId} onChange={(e) => setPatientId(e.target.value)}>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.user?.full_name}</option>
                ))}
              </select>

              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() =>
                    setDictation(
                      'Paciente refiere sensibilidad al frío en pieza 26. Al examen se observa caries oclusal profunda, ausencia previa en pieza 22 y 46, y apiñamiento en incisivos inferiores 31 y 41. Se indica resina profunda y profilaxis ultrasónica.'
                    )
                  }
                  className="btn-ghost-light"
                  style={{ padding: '0.48rem 0.85rem', fontSize: '0.78rem' }}
                >
                  Cargar ejemplo de dictado
                </button>
                <button
                  type="button"
                  onClick={toggleVoiceDictation}
                  style={{
                    border: isRecording ? '1px solid #EF4444' : '1px solid rgba(13,148,136,0.35)',
                    backgroundColor: isRecording ? 'rgba(239,68,68,0.12)' : 'rgba(13,148,136,0.08)',
                    color: isRecording ? '#B91C1C' : '#0F766E',
                    borderRadius: '999px',
                    padding: '0.48rem 0.9rem',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                  }}
                >
                  {isRecording ? <MicOff size={15} /> : <Mic size={15} />}
                  {isRecording ? 'Detener micrófono' : 'Dictar por voz'}
                </button>
              </div>
            </div>

            <textarea
              rows={4}
              value={dictation}
              onChange={(e) => setDictation(e.target.value)}
              placeholder="Habla con el micrófono o escribe tus hallazgos del sillón (incluyendo números FDI como 22, 26, 31)..."
              className="higea-input"
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" disabled={loading} className="btn-primary" style={{ padding: '0.72rem 1.3rem' }}>
                <Sparkles size={15} />
                {loading ? 'Estructurando Nota SOAP...' : 'Convertir a Nota SOAP Odontológica'}
              </button>
            </div>
          </form>
        )}

        {activeTool === 'guides' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {DENTAL_RAG_PROMPTS.map((qp) => (
                <button
                  key={qp}
                  type="button"
                  onClick={() => {
                    setRagQuery(qp);
                    runGuides(qp);
                  }}
                  style={{
                    border: '1px solid rgba(13,148,136,0.25)',
                    backgroundColor: 'rgba(13,148,136,0.06)',
                    color: '#0F766E',
                    borderRadius: '999px',
                    padding: '0.34rem 0.78rem',
                    fontSize: '0.76rem',
                    fontWeight: 500,
                  }}
                >
                  {qp}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runGuides();
              }}
              style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}
            >
              <input className="higea-input" style={{ flex: '1 1 260px' }} value={ragQuery} onChange={(e) => setRagQuery(e.target.value)} placeholder="Consulta un protocolo odontológico, dosis segura o normativa..." />
              <button type="submit" disabled={loading} className="btn-primary" style={{ padding: '0.7rem 1.2rem' }}>
                <Send size={15} />
                {loading ? 'Consultando...' : 'Consultar'}
              </button>
            </form>
          </div>
        )}

        {/* Render de resultados IA */}
        {result && (
          <div
            className="higea-card-swap"
            style={{
              marginTop: '1.25rem',
              padding: '1.35rem',
              borderRadius: '18px',
              background: 'linear-gradient(145deg, #0F172A 0%, #10323a 100%)',
              color: '#F8FAFC',
              border: '1px solid rgba(94, 234, 212, 0.22)',
            }}
          >
            {result.kind === 'specialist' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#5EEAD4', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                    Interconsulta Especialista IA · {result.data.patient_name}
                  </span>
                  <span style={{ fontSize: '0.73rem', color: '#CCFBF1', padding: '0.2rem 0.6rem', borderRadius: '999px', backgroundColor: 'rgba(20,184,166,0.2)' }}>
                    {result.data.used_fallback ? 'Motor clínico local' : 'Asistente Clínico IA Higea'}
                  </span>
                </div>

                <p style={{ margin: 0, fontSize: '0.88rem', color: 'rgba(248,250,252,0.92)', lineHeight: 1.65 }}>
                  {result.data.direct_answer || result.data.general_multidisciplinary_advice}
                </p>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.7rem' }}>
                  <div style={{ padding: '0.85rem', borderRadius: '13px', backgroundColor: 'rgba(239,68,68,0.14)', border: '1px solid rgba(239,68,68,0.34)' }}>
                    <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#FCA5A5', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Alergias</div>
                    <div style={{ fontSize: '0.81rem', color: 'rgba(248,250,252,0.9)', lineHeight: 1.5 }}>{result.data.allergy_advice}</div>
                  </div>
                  <div style={{ padding: '0.85rem', borderRadius: '13px', backgroundColor: 'rgba(245,158,11,0.13)', border: '1px solid rgba(245,158,11,0.34)' }}>
                    <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#FDE68A', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Condiciones Crónicas</div>
                    <div style={{ fontSize: '0.81rem', color: 'rgba(248,250,252,0.9)', lineHeight: 1.5 }}>{result.data.chronic_advice}</div>
                  </div>
                  <div style={{ padding: '0.85rem', borderRadius: '13px', backgroundColor: 'rgba(20,184,166,0.14)', border: '1px solid rgba(94,234,212,0.28)' }}>
                    <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#5EEAD4', textTransform: 'uppercase', marginBottom: '0.25rem' }}>Medicación e Interacciones</div>
                    <div style={{ fontSize: '0.81rem', color: 'rgba(248,250,252,0.9)', lineHeight: 1.5 }}>{result.data.medication_advice}</div>
                  </div>
                </div>

                {Array.isArray(result.data.specialist_recommendations) && result.data.specialist_recommendations.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#5EEAD4', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                      Recomendaciones por Especialidad
                    </div>
                    {result.data.specialist_recommendations.map((rec, idx) => (
                      <div key={idx} style={{ padding: '0.72rem 0.9rem', borderRadius: '12px', backgroundColor: 'rgba(248,250,252,0.06)', border: '1px solid rgba(248,250,252,0.1)', fontSize: '0.82rem', lineHeight: 1.5 }}>
                        <strong style={{ color: '#CCFBF1' }}>{rec.specialty}</strong>{' '}
                        <span style={{ fontSize: '0.7rem', textTransform: 'uppercase', color: rec.priority === 'alta' ? '#FCA5A5' : '#FDE68A', marginLeft: '0.35rem' }}>
                          ({rec.priority})
                        </span>
                        <div style={{ color: 'rgba(248,250,252,0.88)', marginTop: '0.18rem' }}>{rec.recommendation}</div>
                      </div>
                    ))}
                  </div>
                )}

                {Array.isArray(result.data.red_flags) && result.data.red_flags.length > 0 && (
                  <div style={{ padding: '0.75rem 0.95rem', borderRadius: '12px', backgroundColor: 'rgba(239,68,68,0.16)', border: '1px solid rgba(239,68,68,0.38)', fontSize: '0.8rem', color: '#FECACA' }}>
                    <strong>Alertas prioritarias: </strong>
                    {result.data.red_flags.join(' · ')}
                  </div>
                )}
              </div>
            )}

            {result.kind === 'pdf' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#5EEAD4', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                    Análisis PDF Completado · Reporte #{result.data.report_id} (Por firmar)
                  </span>
                  <span style={{ fontSize: '0.76rem', color: '#CCFBF1', fontWeight: 600 }}>
                    Salud Bucal: {result.data.oral_health_score}/100 · {result.data.missing_count} ausencias · {result.data.crooked_count} torcidos
                  </span>
                </div>

                <p style={{ margin: 0, fontSize: '0.88rem', color: 'rgba(248,250,252,0.9)', lineHeight: 1.6 }}>
                  {result.data.ai_summary}
                </p>

                {Array.isArray(result.data.source_pdf?.detected_mentions) && result.data.source_pdf.detected_mentions.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                    {result.data.source_pdf.detected_mentions.map((m, idx) => (
                      <span
                        key={idx}
                        style={{
                          fontSize: '0.73rem',
                          padding: '0.24rem 0.65rem',
                          borderRadius: '999px',
                          backgroundColor: 'rgba(20, 184, 166, 0.18)',
                          border: '1px solid rgba(94, 234, 212, 0.3)',
                          color: '#CCFBF1',
                        }}
                      >
                        Pieza #{m.fdi} · {m.tag}
                      </span>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', paddingTop: '0.25rem' }}>
                  <button
                    type="button"
                    onClick={() => onPdfAppliedTo3D?.(result.data, result.extracted?.pages || [], patientId)}
                    className="btn-primary"
                    style={{ padding: '0.64rem 1.2rem', fontSize: '0.84rem' }}
                  >
                    <ScanSearch size={16} />
                    Abrir reconstrucción en Visor 3D
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            )}

            {result.kind === 'preop' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#5EEAD4', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                    Checklist Pre-Anestésico · {result.data.patient_name}
                  </span>
                  <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#FDE68A' }}>
                    Riesgo: {result.data.risk_level}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '0.86rem', color: 'rgba(248,250,252,0.85)' }}>{result.data.summary}</p>
                <div style={{ display: 'grid', gap: '0.6rem' }}>
                  {(result.data.checklist || []).map((item, idx) => (
                    <div
                      key={idx}
                      style={{
                        padding: '0.8rem 0.95rem',
                        borderRadius: '13px',
                        backgroundColor: item.status === 'alert' ? 'rgba(239,68,68,0.16)' : item.status === 'precaution' ? 'rgba(245,158,11,0.14)' : 'rgba(20,184,166,0.12)',
                        border: item.status === 'alert' ? '1px solid rgba(239,68,68,0.4)' : item.status === 'precaution' ? '1px solid rgba(245,158,11,0.35)' : '1px solid rgba(94,234,212,0.25)',
                        fontSize: '0.83rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 600, marginBottom: '0.2rem', color: item.status === 'alert' ? '#FCA5A5' : item.status === 'precaution' ? '#FDE68A' : '#5EEAD4' }}>
                        {item.status === 'ok' ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}
                        {item.category}
                      </div>
                      <div style={{ color: 'rgba(248,250,252,0.88)', lineHeight: 1.5 }}>{item.guidance}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {result.kind === 'soap' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#5EEAD4', textTransform: 'uppercase', letterSpacing: '0.1em' }}>
                    Nota SOAP Odontológica · {result.data.patient_name}
                  </span>
                  {result.data.detected_fdi?.length > 0 && (
                    <span style={{ fontSize: '0.74rem', color: '#CCFBF1' }}>
                      Piezas detectadas: <strong>{result.data.detected_fdi.join(', ')}</strong>
                    </span>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.7rem' }}>
                  {[
                    { k: 'S · Subjetivo', v: result.data.soap?.subjective },
                    { k: 'O · Objetivo', v: result.data.soap?.objective },
                    { k: 'A · Análisis FDI', v: result.data.soap?.assessment },
                    { k: 'P · Plan Clínico', v: result.data.soap?.plan },
                  ].map((b) => (
                    <div key={b.k} style={{ padding: '0.8rem', borderRadius: '13px', backgroundColor: 'rgba(248,250,252,0.06)', border: '1px solid rgba(248,250,252,0.1)' }}>
                      <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#5EEAD4', marginBottom: '0.25rem' }}>{b.k}</div>
                      <div style={{ fontSize: '0.82rem', color: 'rgba(248,250,252,0.88)', lineHeight: 1.5 }}>{b.v}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {result.kind === 'guides' && (
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 600, color: '#5EEAD4', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: '0.5rem' }}>
                  Guía Clínica Citada
                </div>
                <p style={{ margin: 0, fontSize: '0.88rem', color: 'rgba(248,250,252,0.9)', lineHeight: 1.65, whiteSpace: 'pre-line' }}>
                  {result.data.answer || result.data.summary}
                </p>
                {Array.isArray(result.data.sources) && result.data.sources.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginTop: '0.85rem' }}>
                    {result.data.sources.map((s, idx) => (
                      <span key={idx} style={{ fontSize: '0.74rem', padding: '0.24rem 0.65rem', borderRadius: '999px', backgroundColor: 'rgba(20,184,166,0.18)', color: '#CCFBF1' }}>
                        {s.title || s.source}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Protocolos odontológicos disponibles */}
      {documents.length > 0 && (
        <div className="higea-card" style={{ padding: '1.25rem' }}>
          <h3 style={{ margin: '0 0 0.8rem', fontSize: '0.96rem', fontWeight: 600, color: '#0F172A' }}>
            Protocolos Institucionales Cargados ({documents.length})
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '0.75rem' }}>
            {documents.map((doc) => (
              <div key={doc.id} style={{ padding: '0.85rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.07)' }}>
                <div style={{ fontSize: '0.69rem', fontWeight: 600, color: '#0D9488', textTransform: 'uppercase' }}>{doc.source || doc.category}</div>
                <div style={{ fontSize: '0.86rem', fontWeight: 600, color: '#0F172A', marginTop: '0.15rem' }}>{doc.title}</div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
