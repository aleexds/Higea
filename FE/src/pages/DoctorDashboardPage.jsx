import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  ScanSearch,
  Smile,
  ClipboardList,
  Calculator,
  FileCheck2,
  Users,
  Calendar,
  Sparkles,
  AlertCircle,
  Scan,
  Waves,
  Radio,
  GitCompareArrows,
  HeartPulse,
  Compass,
  Dumbbell,
  ClipboardCheck,
  Camera,
  TrendingUp,
  ScanLine,
  Utensils,
  Mic,
  Pill,
  Stethoscope,
} from 'lucide-react';
import DashboardShell from '../components/DashboardShell';
import DoctorValidationPanel from '../components/doctor/DoctorValidationPanel';
import DoctorPatientsPanel from '../components/doctor/DoctorPatientsPanel';
import DoctorAppointmentsPanel from '../components/doctor/DoctorAppointmentsPanel';
import DoctorAiConsolePanel from '../components/doctor/DoctorAiConsolePanel';
import DentalCommandCenter from '../components/doctor/dental/DentalCommandCenter';
import Dental3DScannerPanel from '../components/doctor/dental/Dental3DScannerPanel';
import DentalSmileSimulatorPanel from '../components/doctor/dental/DentalSmileSimulatorPanel';
import DentalOdontogramPanel from '../components/doctor/dental/DentalOdontogramPanel';
import DentalTreatmentPlanPanel from '../components/doctor/dental/DentalTreatmentPlanPanel';
import ImagingCommandCenter from '../components/doctor/imaging/ImagingCommandCenter';
import ImagingPacsViewerPanel from '../components/doctor/imaging/ImagingPacsViewerPanel';
import UltrasoundWorkspacePanel from '../components/doctor/imaging/UltrasoundWorkspacePanel';
import DigitalXrayPanel from '../components/doctor/imaging/DigitalXrayPanel';
import ImagingLongitudinalComparePanel from '../components/doctor/imaging/ImagingLongitudinalComparePanel';
import PhysioCommandCenter from '../components/doctor/physio/PhysioCommandCenter';
import PhysioBodyMap3DPanel from '../components/doctor/physio/PhysioBodyMap3DPanel';
import PhysioGoniometry3DPanel from '../components/doctor/physio/PhysioGoniometry3DPanel';
import PhysioExercises3DPanel from '../components/doctor/physio/PhysioExercises3DPanel';
import PhysioMotionCapturePanel from '../components/doctor/physio/PhysioMotionCapturePanel';
import PhysioEvolutionComparePanel from '../components/doctor/physio/PhysioEvolutionComparePanel';
import PhysioSoapPanel from '../components/doctor/physio/PhysioSoapPanel';
import NutritionCommandCenter from '../components/doctor/nutrition/NutritionCommandCenter';
import NutritionBodyScanner3DPanel from '../components/doctor/nutrition/NutritionBodyScanner3DPanel';
import NutritionMealPlan3DPanel from '../components/doctor/nutrition/NutritionMealPlan3DPanel';
import NutritionFoodAnalyzerPanel from '../components/doctor/nutrition/NutritionFoodAnalyzerPanel';
import NutritionFollowupPanel from '../components/doctor/nutrition/NutritionFollowupPanel';
import GeneralMedCommandCenter from '../components/doctor/general/GeneralMedCommandCenter';
import GeneralMedVitals3DPanel from '../components/doctor/general/GeneralMedVitals3DPanel';
import GeneralMedSoapPanel from '../components/doctor/general/GeneralMedSoapPanel';
import GeneralMedRxLabPanel from '../components/doctor/general/GeneralMedRxLabPanel';
import { clinicalApi } from '../services/clinicalApi';
import { useAuth } from '../context/AuthContext';

// Modelo anatómico base por defecto: 32 piezas sanas y perfectamente alineadas hasta subir fotos o PDF
const ZERO_ALIGN = { rotY: 0, tiltZ: 0, tiltX: 0, offsetZ: 0, offsetY: 0, scale: 1 };

const TOOTH_NAMES = {
  11: 'Incisivo Central Superior Derecho',
  12: 'Incisivo Lateral Superior Derecho',
  13: 'Canino Superior Derecho',
  14: 'Primer Premolar Superior Derecho',
  15: 'Segundo Premolar Superior Derecho',
  16: 'Primer Molar Superior Derecho',
  17: 'Segundo Molar Superior Derecho',
  18: 'Tercer Molar Superior Derecho',
  21: 'Incisivo Central Superior Izquierdo',
  22: 'Incisivo Lateral Superior Izquierdo',
  23: 'Canino Superior Izquierdo',
  24: 'Primer Premolar Superior Izquierdo',
  25: 'Segundo Premolar Superior Izquierdo',
  26: 'Primer Molar Superior Izquierdo',
  27: 'Segundo Molar Superior Izquierdo',
  28: 'Tercer Molar Superior Izquierdo',
  31: 'Incisivo Central Inferior Izquierdo',
  32: 'Incisivo Lateral Inferior Izquierdo',
  33: 'Canino Inferior Izquierdo',
  34: 'Primer Premolar Inferior Izquierdo',
  35: 'Segundo Premolar Inferior Izquierdo',
  36: 'Primer Molar Inferior Izquierdo',
  37: 'Segundo Molar Inferior Izquierdo',
  38: 'Tercer Molar Inferior Izquierdo',
  41: 'Incisivo Central Inferior Derecho',
  42: 'Incisivo Lateral Inferior Derecho',
  43: 'Canino Inferior Derecho',
  44: 'Primer Premolar Inferior Derecho',
  45: 'Segundo Premolar Inferior Derecho',
  46: 'Primer Molar Inferior Derecho',
  47: 'Segundo Molar Inferior Derecho',
  48: 'Tercer Molar Inferior Derecho',
};

const INITIAL_FDI_TEETH = [
  18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28,
  48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38,
].map((fdi) => {
  const unit = fdi % 10;
  const quad = Math.floor(fdi / 10);
  const arch = quad <= 2 ? 'upper' : 'lower';
  const type = unit >= 6 ? 'molar' : unit >= 4 ? 'premolar' : unit === 3 ? 'canine' : 'incisor';
  return {
    fdi,
    arch,
    type,
    present: true,
    alignment: { ...ZERO_ALIGN },
    alignment_note: 'Alineación anatómica normal.',
    name: TOOTH_NAMES[fdi] || `Pieza Dental FDI #${fdi}`,
    status: 'healthy',
    severity: 'none',
    surfaces: [],
    pocket_mm: 2,
    bleeding: false,
    confidence: 100,
    finding: 'Modelo anatómico base sin hallazgos cargados. Sube un PDF de escáner o fotografías para analizar al paciente.',
    recommended_procedure: 'Mantenimiento preventivo semestral',
    estimated_cost_crc: 0,
  };
});

const DENTAL_HEADERS = {
  overview: { title: 'Consultorio Odontológico · Centro de Mando', subtitle: 'Estado de sillones, casos de laboratorio protésico y prioridades del día.' },
  scanner3d: { title: 'Escáner Dental 3D', subtitle: 'Sube imágenes de la boca del paciente y obtén el diagnóstico 3D de las 32 piezas FDI.' },
  smile_sim: { title: 'Simular Sonrisa Final 3D', subtitle: 'Compara en tiempo real el estado actual vs. el resultado final proyectado de ortodoncia, caries e implantes.' },
  odontogram: { title: 'Odontograma FDI & Periodontograma', subtitle: 'Registro interactivo de las 32 piezas, bolsas periodontales (mm) y sangrado (BOP).' },
  treatment: { title: 'Planes de Tratamiento y Presupuestos', subtitle: 'Fases clínicas, costos estimados en colones (₡) y precauciones por alergias.' },
  validation: { title: 'Validación y Firma Odontológica', subtitle: 'Revisa y firma los reportes generados antes de liberarlos al Portal del Paciente.' },
  patients: { title: 'Pacientes y Expediente Clínico', subtitle: 'Antecedentes médicos, alergias, órdenes, estudios y recetas.' },
  appointments: { title: 'Agenda de Sillón', subtitle: 'Controla tus citas presenciales y teleconsultas odontológicas.' },
};

const IMAGING_HEADERS = {
  overview: { title: 'Imágenes Médicas · Centro de Mando', subtitle: 'Control de salas de ultrasonido, rayos X digitales y reportes pendientes de firma.' },
  pacs: { title: 'Visor PACS Diagnóstico', subtitle: 'Inspección de placas y ecografías con brillo, contraste, negativo, zoom y medición en mm.' },
  ultrasound: { title: 'Ultrasonido (General y Doppler Vascular)', subtitle: 'Protocolos ecográficos estructurados de órganos abdominales e índices hemodinámicos Doppler.' },
  xray: { title: 'Rayos X Digitales', subtitle: 'Adquisición digital, parámetros kVp/mAs, lectura sistemática y pre-informe radiológico.' },
  longitudinal: { title: 'Comparador Longitudinal 3D', subtitle: 'Evolución de fracturas y lesiones lado a lado: fractura inicial, control en yeso y consolidación ósea con análisis IA.' },
  validation: { title: 'Firma Médica de Informes', subtitle: 'Revisa y autoriza los informes de ultrasonido y rayos X antes de liberarlos al paciente.' },
  patients: { title: 'Pacientes y Expediente de Imágenes', subtitle: 'Historial de estudios ecográficos, radiográficos, citas del área y antecedentes clave.' },
  appointments: { title: 'Agenda de Salas de Imágenes', subtitle: 'Gestiona citas presenciales de ultrasonido y rayos X digitales.' },
};

const PHYSIO_HEADERS = {
  overview: { title: 'Fisioterapia · Centro de Mando', subtitle: 'Control de cabinas, evolución funcional EVA/ROM y sesiones de rehabilitación.' },
  bodymap: { title: 'Mapa Corporal 3D y Dolor EVA', subtitle: 'Evaluación interactiva en 3D de zonas dolorosas, cualidad del dolor y banderas rojas.' },
  goniometry: { title: 'Goniómetro Biomecánico 3D y Fuerza', subtitle: 'Medición articular AROM/PROM en tiempo real, fuerza Daniels (0/5–5/5) y curva evolutiva.' },
  exercises: { title: 'Ejercicios Terapéuticos 3D y Plan IA', subtitle: 'Demostración anatómica 3D en 360° y prescripción inteligente personalizada con IA.' },
  biocam: { title: 'Bio-Cámara IA · Goniometría y Postura en Vivo', subtitle: 'Seguimiento biomecánico de 33 puntos en tiempo real desde cámara web, medición ROM y contador de repeticiones.' },
  evolution: { title: 'Comparador Evolutivo 3D y Progreso', subtitle: 'Evolución Antes vs. Hoy en mapa corporal 3D, curvas de dolor EVA, ganancia articular ROM y pronóstico IA de alta.' },
  soap: { title: 'Notas SOAP y Escalas Funcionales', subtitle: 'Registro clínico estructurado (S-O-A-P), agentes físicos aplicados y escalas WOMAC / DASH / ODI.' },
  patients: { title: 'Pacientes de Fisioterapia', subtitle: 'Cartera de rehabilitación, antecedentes médicos y adición de nuevos pacientes al área.' },
  appointments: { title: 'Agenda de Cabinas de Fisioterapia', subtitle: 'Gestiona sesiones presenciales de terapia manual, gimnasio terapéutico y controles.' },
};

const NUTRITION_HEADERS = {
  overview: { title: 'Nutrición Clínica · Centro de Mando', subtitle: 'Composición corporal 3D, dietoterapia personalizada, biomarcadores y consultas metabólicas.' },
  body3d: { title: 'Escáner Corporal Metabólico 3D y Bioimpedancia', subtitle: 'Morphing corporal 3D en vivo, grasa visceral, cálculo Mifflin-St Jeor y proyector IA a 12 semanas.' },
  mealplan: { title: 'Plato Clínico 3D y Plan Alimentario IA', subtitle: 'Plato saludable 3D interactivo, metas de macronutrientes y menú clínico de 5 tiempos con DeepSeek.' },
  foodscan: { title: 'Escáner de Comidas IA (Recordatorio 24h por Voz)', subtitle: 'Dicta o escribe comidas reales para estimar kcal, carga glucémica, Plato 3D e intercambios saludables.' },
  followup: { title: 'Evolución Metabólica y Controles con Voz', subtitle: 'Curvas de peso, cintura, grasa corporal y masa muscular junto a bitácora clínica manos libres.' },
  patients: { title: 'Pacientes de Nutrición Clínica', subtitle: 'Cartera nutricional, alergias/intolerancias, adición de pacientes y Resumen Clínico IA aislado.' },
  appointments: { title: 'Agenda de Consultas de Nutrición', subtitle: 'Gestiona controles antropométricos presenciales y seguimientos por teleconsulta.' },
};

const GENERAL_MED_HEADERS = {
  overview: { title: 'Centro de Mando · Medicina General', subtitle: 'Atención primaria integral, signos vitales en vivo, alertas clínicas y agenda del día.' },
  vitals3d: { title: 'Gemelo Anatómico 3D y Signos Vitales', subtitle: 'Corazón y pulmones 3D sincronizados a vitales reales, escala NEWS2 y Copiloto Diagnóstico CIE-10 con DeepSeek.' },
  soap: { title: 'Consulta SOAP por Voz e Historia Clínica', subtitle: 'Dictado clínico en tiempo real estructurado por Escriba IA en Subjetivo, Objetivo, Análisis CIE-10 y Plan.' },
  rx: { title: 'Receta Electrónica IA y Órdenes de Laboratorio', subtitle: 'Validador farmacológico de alergias e interacciones, receta médica PDF y gestión de laboratorios.' },
  patients: { title: 'Pacientes de Medicina General', subtitle: 'Expediente aislado de atención primaria, alta de pacientes y Resumen Clínico IA.' },
  appointments: { title: 'Agenda de Medicina General', subtitle: 'Consultas presenciales, controles crónicos y teleconsultas activas.' },
};

const GENERAL_HEADERS = {
  validation: { title: 'Validación y Firma Médica', subtitle: 'Revisa los borradores diagnósticos y autoriza su entrega al Portal del Paciente.' },
  patients: { title: 'Pacientes y Expediente Clínico', subtitle: 'Gestiona órdenes, estudios diagnósticos, pre-informes IA y recetas.' },
  appointments: { title: 'Agenda de Citas', subtitle: 'Controla tus consultas presenciales y teleconsultas activas.' },
  ai: { title: 'Asistentes IA y Protocolos', subtitle: 'Consulta guías clínicas citadas, verifica alertas de medicamentos y ejecuta triaje.' },
};

function createDefaultDentalScan(patientName = null) {
  return {
    oral_health_score: 100,
    present_count: 32,
    missing_count: 0,
    crooked_count: 0,
    caries_count: 0,
    plaque_index_pct: 0,
    bop_index_pct: 0,
    occlusion_class: patientName
      ? `Sin escaneo 3D guardado para ${patientName} (dentición base)`
      : 'Selecciona un paciente para ver su modelo 3D o subir un escaneo',
    ai_summary: patientName
      ? `${patientName} aún no tiene un escaneo 3D guardado en la base de datos. Sube un PDF del escáner o fotografías intraorales para crear y guardar su modelo 3D.`
      : 'Selecciona o asigna un paciente en el selector superior para cargar su modelo dental 3D guardado en la base de datos o crear un nuevo análisis.',
    clinical_notes: '',
    teeth: INITIAL_FDI_TEETH.map((t) => ({ ...t, alignment: { ...ZERO_ALIGN } })),
  };
}

function recomputeLocalMetrics(teeth = []) {
  const isWisdom = (fdi) => [18, 28, 38, 48].includes(fdi);
  const presentCount = teeth.filter((t) => t.present !== false && t.status !== 'missing').length;
  const missingCount = teeth.filter((t) => (t.present === false || t.status === 'missing') && !isWisdom(t.fdi)).length;
  const cariesDeep = teeth.filter((t) => t.present !== false && (t.status === 'caries_deep' || t.status === 'endodontics')).length;
  const cariesIncip = teeth.filter((t) => t.present !== false && t.status === 'caries_incipient').length;
  const cariesCount = cariesDeep + cariesIncip;
  const crookedCount = teeth.filter(
    (t) =>
      t.present !== false &&
      (t.status === 'malocclusion' ||
        Math.abs(t.alignment?.rotY || 0) > 0.12 ||
        Math.abs(t.alignment?.tiltZ || 0) > 0.1 ||
        Math.abs(t.alignment?.offsetZ || 0) > 0.028)
  ).length;
  const oralHealthScore = Math.max(
    42,
    Math.min(100, 100 - missingCount * 6 - cariesDeep * 9 - cariesIncip * 4 - Math.round(crookedCount * 2))
  );
  return {
    present_count: presentCount,
    missing_count: missingCount,
    caries_count: cariesCount,
    crooked_count: crookedCount,
    oral_health_score: oralHealthScore,
  };
}

export default function DoctorDashboardPage() {
  const { user } = useAuth();
  const isDentist = useMemo(() => /odontolog|ortodon|dent/i.test(user?.specialty || ''), [user?.specialty]);
  const isImaging = useMemo(() => /im[aá]genes|radiolog|ultrasonid|rayos\s*x/i.test(user?.specialty || ''), [user?.specialty]);
  const isPhysio = useMemo(() => /fisioterap|rehabilitaci[oó]n\s+(?:f[ií]sica|funcional)|kinesiol/i.test(user?.specialty || ''), [user?.specialty]);
  const isNutrition = useMemo(() => /nutrici[oó]n|diet[eé]t|metabolis/i.test(user?.specialty || ''), [user?.specialty]);
  const isGeneralMed = useMemo(() => /medicina\s+general|atenci[oó]n\s+primaria|medicina\s+familiar/i.test(user?.specialty || ''), [user?.specialty]);

  const [activeTab, setActiveTab] = useState(isDentist || isImaging || isPhysio || isNutrition || isGeneralMed ? 'overview' : 'validation');
  const [patients, setPatients] = useState([]);
  const [reports, setReports] = useState([]);
  const [studies, setStudies] = useState([]);
  const [selectedPacsStudy, setSelectedPacsStudy] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Estado de Fisioterapia sincronizado contra MySQL
  const [physioRecord, setPhysioRecord] = useState(null);
  const [savingPhysio, setSavingPhysio] = useState(false);

  // Estado de Nutrición Clínica sincronizado contra MySQL
  const [nutritionRecord, setNutritionRecord] = useState(null);
  const [savingNutrition, setSavingNutrition] = useState(false);

  // Estado de Medicina General sincronizado contra MySQL
  const [generalRecord, setGeneralRecord] = useState(null);
  const [savingGeneral, setSavingGeneral] = useState(false);

  // Estado sincronizado por paciente contra MySQL (inicia sin paciente asignado para exigir selección previa)
  const [selectedPatientId, setSelectedPatientId] = useState('');
  const [loadingDentalRecord, setLoadingDentalRecord] = useState(false);
  const [hasSavedRecord, setHasSavedRecord] = useState(false);
  const [dentalSyncStatus, setDentalSyncStatus] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const [referencePhotos, setReferencePhotos] = useState([]);
  const [dentalScan, setDentalScan] = useState(() => createDefaultDentalScan());
  const [treatmentPlan, setTreatmentPlan] = useState(null);
  const saveTimerRef = useRef(null);

  useEffect(() => {
    setActiveTab(isDentist || isImaging || isPhysio || isNutrition || isGeneralMed ? 'overview' : 'validation');
  }, [isDentist, isImaging, isPhysio, isNutrition, isGeneralMed]);

  const selectedPatientObj = useMemo(
    () => patients.find((p) => Number(p.id) === Number(selectedPatientId)) || null,
    [patients, selectedPatientId]
  );

  const loadAll = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');

    try {
      const [patientsRes, reportsRes, apptsRes, docsRes, studiesRes] = await Promise.all([
        clinicalApi.getPatients(),
        clinicalApi.getReports(),
        clinicalApi.getAppointments(),
        clinicalApi.getDocuments(),
        isImaging ? clinicalApi.getStudies() : Promise.resolve({ data: [] }),
      ]);
      const pList = Array.isArray(patientsRes?.data) ? patientsRes.data : [];
      setPatients(pList);
      if ((isPhysio || isNutrition || isGeneralMed) && pList.length > 0) {
        setSelectedPatientId((prev) => prev || pList[0].id);
      }
      setReports(Array.isArray(reportsRes?.data) ? reportsRes.data : []);
      setAppointments(Array.isArray(apptsRes?.data) ? apptsRes.data : []);
      setDocuments(Array.isArray(docsRes?.data) ? docsRes.data : []);
      setStudies(Array.isArray(studiesRes?.data) ? studiesRes.data : []);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudieron cargar los datos clínicos.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isImaging, isPhysio, isNutrition, isGeneralMed]);

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  // Cargar expediente de Fisioterapia desde MySQL cuando cambia el paciente seleccionado
  const loadPatientPhysioRecord = useCallback(async (patientId) => {
    if (!patientId) {
      setPhysioRecord(null);
      return;
    }
    try {
      const res = await clinicalApi.getPatientPhysioRecord(Number(patientId));
      const rec = res?.data?.record;
      setPhysioRecord(
        rec || {
          patient_id: Number(patientId),
          primary_diagnosis: '',
          affected_side: 'Derecho',
          sessions_completed: 0,
          sessions_planned: 12,
          eva_rest: 0,
          eva_load: 0,
          functional_scale_name: 'WOMAC',
          functional_score: 0,
          precautions: '',
          ai_rehab_summary: '',
          pain_zones: [],
          rom_records: [],
          exercise_plan: [],
          soap_notes: [],
        }
      );
    } catch {
      setPhysioRecord(null);
    }
  }, []);

  useEffect(() => {
    if (isPhysio && selectedPatientId) {
      loadPatientPhysioRecord(selectedPatientId);
    }
  }, [isPhysio, selectedPatientId, loadPatientPhysioRecord]);

  const handleSavePhysioRecord = useCallback(
    async (nextRecord, persistToDb = true) => {
      setPhysioRecord(nextRecord);
      if (!persistToDb || !selectedPatientId) return true;
      setSavingPhysio(true);
      try {
        const res = await clinicalApi.savePatientPhysioRecord(Number(selectedPatientId), nextRecord);
        if (res?.data?.record) setPhysioRecord(res.data.record);
        return true;
      } catch {
        return false;
      } finally {
        setSavingPhysio(false);
      }
    },
    [selectedPatientId]
  );

  // Cargar y guardar expediente de Nutrición Clínica contra MySQL
  const loadPatientNutritionRecord = useCallback(async (patientId) => {
    if (!patientId) {
      setNutritionRecord(null);
      return;
    }
    try {
      const res = await clinicalApi.getPatientNutritionRecord(Number(patientId));
      const rec = res?.data?.record;
      setNutritionRecord(
        rec || {
          patient_id: Number(patientId),
          primary_goal: '',
          dietary_pattern: 'Mediterránea balanceada',
          activity_level: 'moderate',
          weight_kg: 70,
          height_cm: 170,
          waist_cm: 84,
          hip_cm: 96,
          body_fat_pct: 24,
          muscle_mass_pct: 38,
          visceral_fat_level: 7,
          water_pct: 55,
          kcal_target: 1950,
          protein_g: 120,
          carbs_g: 200,
          fat_g: 65,
          fiber_g: 30,
          water_ml_target: 2400,
          allergies_intolerances: '',
          clinical_precautions: '',
          ai_nutrition_summary: '',
          anthropometry_history: [],
          biochemical_markers: {},
          meal_plan: [],
          food_diary_notes: [],
        }
      );
    } catch {
      setNutritionRecord(null);
    }
  }, []);

  useEffect(() => {
    if (isNutrition && selectedPatientId) {
      loadPatientNutritionRecord(selectedPatientId);
    }
  }, [isNutrition, selectedPatientId, loadPatientNutritionRecord]);

  const handleSaveNutritionRecord = useCallback(
    async (nextRecord, persistToDb = true) => {
      setNutritionRecord(nextRecord);
      if (!persistToDb || !selectedPatientId) return true;
      setSavingNutrition(true);
      try {
        const res = await clinicalApi.savePatientNutritionRecord(Number(selectedPatientId), nextRecord);
        if (res?.data?.record) setNutritionRecord(res.data.record);
        return true;
      } catch {
        return false;
      } finally {
        setSavingNutrition(false);
      }
    },
    [selectedPatientId]
  );

  // Cargar y guardar expediente de Medicina General contra MySQL
  const loadPatientGeneralRecord = useCallback(async (patientId) => {
    if (!patientId) {
      setGeneralRecord(null);
      return;
    }
    const defaultRec = {
      patient_id: Number(patientId),
      systolic_bp: 120,
      diastolic_bp: 78,
      heart_rate_bpm: 72,
      respiratory_rate: 16,
      temperature_c: 36.6,
      spo2_pct: 98,
      blood_glucose_mg_dl: 96,
      weight_kg: 72,
      height_cm: 170,
      chief_complaint: '',
      primary_diagnosis: '',
      cie10_code: '',
      cardiovascular_risk_pct: 4.5,
      clinical_alerts: '',
      ai_clinical_summary: '',
      system_findings: {},
      prescriptions: [],
      lab_orders: [],
      vitals_history: [],
      soap_consultations: [],
    };
    try {
      const res = await clinicalApi.getPatientGeneralMedicineRecord(Number(patientId));
      setGeneralRecord(res?.data?.record || defaultRec);
    } catch {
      setGeneralRecord(defaultRec);
    }
  }, []);

  useEffect(() => {
    if (isGeneralMed && selectedPatientId) {
      loadPatientGeneralRecord(selectedPatientId);
    }
  }, [isGeneralMed, selectedPatientId, loadPatientGeneralRecord]);

  const handleSaveGeneralRecord = useCallback(
    async (nextRecord, persistToDb = true) => {
      setGeneralRecord(nextRecord);
      if (!persistToDb || !selectedPatientId) return true;
      setSavingGeneral(true);
      try {
        const res = await clinicalApi.savePatientGeneralMedicineRecord(Number(selectedPatientId), nextRecord);
        if (res?.data?.record) setGeneralRecord(res.data.record);
        return true;
      } catch {
        return false;
      } finally {
        setSavingGeneral(false);
      }
    },
    [selectedPatientId]
  );

  // Cargar desde MySQL el modelo 3D, odontograma, fotos y plan de costos del paciente seleccionado
  const loadPatientDentalRecord = useCallback(
    async (patientId) => {
      if (!patientId) {
        setHasSavedRecord(false);
        setDentalSyncStatus('idle');
        setReferencePhotos([]);
        setTreatmentPlan(null);
        setDentalScan(createDefaultDentalScan());
        return;
      }

      setLoadingDentalRecord(true);
      setDentalSyncStatus('idle');
      try {
        const res = await clinicalApi.getPatientDentalRecord(Number(patientId));
        const payload = res?.data;
        const pName =
          payload?.patient_name ||
          patients.find((p) => Number(p.id) === Number(patientId))?.user?.full_name ||
          null;

        if (payload?.has_record && payload?.record) {
          const rec = payload.record;
          const savedTeeth = Array.isArray(rec.teeth) && rec.teeth.length > 0 ? rec.teeth : INITIAL_FDI_TEETH;
          setDentalScan({
            study_id: rec.study_id,
            report_id: rec.report_id,
            oral_health_score: rec.oral_health_score ?? 100,
            present_count: rec.present_count ?? 32,
            missing_count: rec.missing_count ?? 0,
            crooked_count: rec.crooked_count ?? 0,
            caries_count: rec.caries_count ?? 0,
            occlusion_class: rec.occlusion_class || `Modelo 3D guardado · ${pName || 'Paciente'}`,
            ai_summary: rec.ai_summary || '',
            clinical_notes: rec.clinical_notes || '',
            teeth: savedTeeth,
            updated_at: rec.updated_at,
          });
          setReferencePhotos(Array.isArray(rec.reference_photos) ? rec.reference_photos : []);
          setTreatmentPlan(rec.treatment_plan || null);
          setHasSavedRecord(true);
        } else {
          setDentalScan(createDefaultDentalScan(pName));
          setReferencePhotos([]);
          setTreatmentPlan(null);
          setHasSavedRecord(false);
        }
      } catch (err) {
        setErrorMsg(err?.message || 'No se pudo cargar el expediente dental del paciente.');
      } finally {
        setLoadingDentalRecord(false);
      }
    },
    [patients]
  );

  useEffect(() => {
    if (!isDentist) return;
    loadPatientDentalRecord(selectedPatientId);
  }, [isDentist, selectedPatientId, loadPatientDentalRecord]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Persistencia debounced en MySQL cada vez que se edita un diente en 3D o en el Odontograma FDI
  const scheduleSaveDentalState = useCallback(
    (patientId, nextScan, nextPhotos) => {
      if (!patientId) return;
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
      setDentalSyncStatus('saving');
      saveTimerRef.current = setTimeout(async () => {
        try {
          await clinicalApi.savePatientDentalRecord(Number(patientId), {
            study_id: nextScan.study_id ?? null,
            report_id: nextScan.report_id ?? null,
            oral_health_score: nextScan.oral_health_score,
            occlusion_class: nextScan.occlusion_class,
            ai_summary: nextScan.ai_summary,
            clinical_notes: nextScan.clinical_notes || '',
            teeth: nextScan.teeth || [],
            ...(nextPhotos !== undefined ? { reference_photos: nextPhotos } : {}),
          });
          setHasSavedRecord(true);
          setDentalSyncStatus('saved');
        } catch {
          setDentalSyncStatus('error');
        }
      }, 450);
    },
    []
  );

  const pendingReportsCount = useMemo(
    () => reports.filter((r) => r.status === 'pending_validation').length,
    [reports]
  );

  const handleUpdateToothStatus = (fdi, newStatus) => {
    if (!selectedPatientId) return;
    const severityMap = {
      healthy: 'none',
      missing: 'high',
      restoration: 'low',
      crown: 'low',
      implant: 'low',
      malocclusion: 'moderate',
      caries_incipient: 'moderate',
      gingivitis: 'moderate',
      fracture: 'moderate',
      caries_deep: 'high',
      endodontics: 'high',
    };
    const procMap = {
      healthy: 'Mantenimiento preventivo semestral',
      missing: 'Valoración para implante unitario o rehabilitación protésica',
      caries_deep: 'Remoción de caries y restauración en resina compuesta profunda',
      caries_incipient: 'Sellante o resina mínimamente invasiva',
      endodontics: 'Tratamiento de conductos (Endodoncia) + reconstrucción',
      malocclusion: 'Valoración ortodóntica / alineadores',
      gingivitis: 'Destartraje ultrasónico y control periodontal',
      fracture: 'Reconstrucción estética o incrustación cerámica',
      restoration: 'Control y pulido de restauración',
      crown: 'Control de corona protésica',
      implant: 'Mantenimiento periimplantario',
    };
    const costMap = {
      healthy: 0,
      missing: 395000,
      caries_deep: 75000,
      caries_incipient: 45000,
      endodontics: 185000,
      malocclusion: 95000,
      gingivitis: 38000,
      fracture: 85000,
      restoration: 18000,
      crown: 240000,
      implant: 420000,
    };

    setDentalScan((prev) => {
      const nextTeeth = (prev.teeth || []).map((t) =>
        t.fdi === fdi
          ? {
              ...t,
              present: newStatus !== 'missing',
              status: newStatus,
              severity: severityMap[newStatus] || 'low',
              pocket_mm: newStatus === 'missing' ? 0 : t.pocket_mm || 2,
              recommended_procedure: procMap[newStatus] || t.recommended_procedure,
              estimated_cost_crc: costMap[newStatus] ?? t.estimated_cost_crc ?? 0,
            }
          : t
      );
      const metrics = recomputeLocalMetrics(nextTeeth);
      const nextScan = { ...prev, ...metrics, teeth: nextTeeth };
      scheduleSaveDentalState(selectedPatientId, nextScan);
      return nextScan;
    });
  };

  const handleUpdateToothAlignment = (fdi, partialAlign) => {
    if (!selectedPatientId) return;
    setDentalScan((prev) => {
      const nextTeeth = (prev.teeth || []).map((t) =>
        t.fdi === fdi
          ? {
              ...t,
              alignment: { ...(t.alignment || ZERO_ALIGN), ...partialAlign },
            }
          : t
      );
      const metrics = recomputeLocalMetrics(nextTeeth);
      const nextScan = { ...prev, ...metrics, teeth: nextTeeth };
      scheduleSaveDentalState(selectedPatientId, nextScan);
      return nextScan;
    });
  };

  const handleUpdatePocket = (fdi, pocketMm, bleeding) => {
    if (!selectedPatientId) return;
    setDentalScan((prev) => {
      const nextTeeth = (prev.teeth || []).map((t) =>
        t.fdi === fdi ? { ...t, pocket_mm: pocketMm, bleeding } : t
      );
      const nextScan = { ...prev, teeth: nextTeeth };
      scheduleSaveDentalState(selectedPatientId, nextScan);
      return nextScan;
    });
  };

  const navItems = useMemo(() => {
    if (isDentist) {
      return [
        { id: 'overview', label: 'Centro de Mando', icon: LayoutDashboard, section: 'Resumen' },
        { id: 'scanner3d', label: 'Escáner 3D', icon: ScanSearch, section: 'Clínica Digital 3D' },
        { id: 'smile_sim', label: 'Simular Sonrisa', icon: Smile, section: 'Clínica Digital 3D' },
        { id: 'odontogram', label: 'Odontograma FDI', icon: ClipboardList, section: 'Clínica Digital 3D' },
        { id: 'treatment', label: 'Planes y Costos', icon: Calculator, section: 'Clínica Digital 3D' },
        { id: 'validation', label: 'Firma Médica', icon: FileCheck2, badge: pendingReportsCount, badgeTone: 'amber', section: 'Operación Clínica' },
        { id: 'patients', label: 'Mis Pacientes', icon: Users, badge: patients.length, section: 'Operación Clínica' },
        { id: 'appointments', label: 'Agenda Sillón', icon: Calendar, badge: appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed').length, section: 'Operación Clínica' },
      ];
    }
    if (isImaging) {
      return [
        { id: 'overview', label: 'Centro de Mando', icon: LayoutDashboard, section: 'Imágenes Médicas' },
        { id: 'pacs', label: 'Visor PACS', icon: Scan, badge: studies.length, section: 'Estaciones Diagnósticas' },
        { id: 'ultrasound', label: 'Ultrasonido', icon: Waves, section: 'Estaciones Diagnósticas' },
        { id: 'xray', label: 'Rayos X Digitales', icon: Radio, section: 'Estaciones Diagnósticas' },
        { id: 'longitudinal', label: 'Comparador Longitudinal', icon: GitCompareArrows, section: 'Estaciones Diagnósticas' },
        { id: 'validation', label: 'Firma Médica', icon: FileCheck2, badge: pendingReportsCount, badgeTone: 'amber', section: 'Operación Clínica' },
        { id: 'patients', label: 'Mis Pacientes', icon: Users, badge: patients.length, section: 'Operación Clínica' },
        { id: 'appointments', label: 'Agenda Salas', icon: Calendar, badge: appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed').length, section: 'Operación Clínica' },
      ];
    }
    if (isPhysio) {
      return [
        { id: 'overview', label: 'Centro de Mando', icon: LayoutDashboard, section: 'Fisioterapia' },
        { id: 'bodymap', label: 'Mapa Corporal 3D', icon: HeartPulse, section: 'Rehabilitación 3D' },
        { id: 'goniometry', label: 'Goniómetro 3D', icon: Compass, section: 'Rehabilitación 3D' },
        { id: 'exercises', label: 'Ejercicios 3D', icon: Dumbbell, section: 'Rehabilitación 3D' },
        { id: 'biocam', label: 'Bio-Cámara IA', icon: Camera, section: 'Rehabilitación 3D' },
        { id: 'evolution', label: 'Evolución 3D', icon: TrendingUp, section: 'Evolución Clínica' },
        { id: 'soap', label: 'Notas SOAP', icon: ClipboardCheck, section: 'Evolución Clínica' },
        { id: 'patients', label: 'Mis Pacientes', icon: Users, badge: patients.length, section: 'Operación Clínica' },
        { id: 'appointments', label: 'Agenda Cabinas', icon: Calendar, badge: appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed').length, section: 'Operación Clínica' },
      ];
    }
    if (isNutrition) {
      return [
        { id: 'overview', label: 'Centro de Mando', icon: LayoutDashboard, section: 'Nutrición Clínica' },
        { id: 'body3d', label: 'Escáner Corporal 3D', icon: ScanLine, section: 'Metabolismo 3D' },
        { id: 'mealplan', label: 'Plato 3D y Plan IA', icon: Utensils, section: 'Metabolismo 3D' },
        { id: 'foodscan', label: 'Escáner Comidas IA', icon: Mic, section: 'Metabolismo 3D' },
        { id: 'followup', label: 'Evolución y Voz', icon: TrendingUp, section: 'Seguimiento Clínico' },
        { id: 'patients', label: 'Mis Pacientes', icon: Users, badge: patients.length, section: 'Operación Clínica' },
        { id: 'appointments', label: 'Agenda Nutrición', icon: Calendar, badge: appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed').length, section: 'Operación Clínica' },
      ];
    }
    if (isGeneralMed) {
      return [
        { id: 'overview', label: 'Centro de Mando', icon: LayoutDashboard, section: 'Medicina General' },
        { id: 'vitals3d', label: 'Gemelo 3D y Vitales', icon: HeartPulse, section: 'Clínica 3D · IA' },
        { id: 'soap', label: 'Consulta SOAP Voz', icon: Stethoscope, section: 'Clínica 3D · IA' },
        { id: 'rx', label: 'Receta y Labs IA', icon: Pill, section: 'Clínica 3D · IA' },
        { id: 'patients', label: 'Mis Pacientes', icon: Users, badge: patients.length, section: 'Operación Clínica' },
        { id: 'appointments', label: 'Agenda Consulta', icon: Calendar, badge: appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed').length, section: 'Operación Clínica' },
      ];
    }
    return [
      { id: 'validation', label: 'Validación Médica', icon: FileCheck2, badge: pendingReportsCount, badgeTone: 'amber', section: 'Operación Clínica' },
      { id: 'patients', label: 'Mis Pacientes', icon: Users, badge: patients.length, section: 'Operación Clínica' },
      { id: 'appointments', label: 'Agenda de Citas', icon: Calendar, badge: appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed').length, section: 'Operación Clínica' },
      { id: 'ai', label: 'Asistentes IA', icon: Sparkles, section: 'Apoyo Clínico' },
    ];
  }, [isDentist, isImaging, isPhysio, isNutrition, isGeneralMed, pendingReportsCount, patients.length, appointments, studies.length]);

  const header = (isDentist ? DENTAL_HEADERS : isImaging ? IMAGING_HEADERS : isPhysio ? PHYSIO_HEADERS : isNutrition ? NUTRITION_HEADERS : isGeneralMed ? GENERAL_MED_HEADERS : GENERAL_HEADERS)[activeTab] ||
    (isGeneralMed ? GENERAL_MED_HEADERS.overview : isNutrition ? NUTRITION_HEADERS.overview : isPhysio ? PHYSIO_HEADERS.overview : isImaging ? IMAGING_HEADERS.overview : DENTAL_HEADERS.overview);

  return (
    <DashboardShell
      role="doctor"
      navItems={navItems}
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      title={header.title}
      subtitle={header.subtitle}
      onRefresh={() => loadAll(true)}
      refreshing={refreshing}
    >
      {errorMsg && (
        <div
          role="alert"
          style={{
            padding: '0.9rem 1.1rem',
            borderRadius: '14px',
            backgroundColor: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.25)',
            color: '#B91C1C',
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.55rem',
            fontSize: '0.88rem',
          }}
        >
          <AlertCircle size={17} />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading ? (
        <div className="higea-card" style={{ padding: '3rem', textAlign: 'center', color: '#64748B' }}>
          Cargando consultorio y expedientes clínicos...
        </div>
      ) : (
        <>
          {isDentist && activeTab === 'overview' && (
            <DentalCommandCenter
              patients={patients}
              reports={reports}
              appointments={appointments}
              oralScore={dentalScan?.oral_health_score ?? 100}
              onNavigate={setActiveTab}
            />
          )}

          {isDentist && activeTab === 'scanner3d' && (
            <Dental3DScannerPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              selectedPatient={selectedPatientObj}
              selectedPatientName={selectedPatientObj?.user?.full_name || null}
              onSelectPatient={(id) => setSelectedPatientId(id ? Number(id) : '')}
              loadingRecord={loadingDentalRecord}
              hasSavedRecord={hasSavedRecord}
              syncStatus={dentalSyncStatus}
              scanResult={dentalScan}
              referencePhotos={referencePhotos}
              onChangeReferencePhotos={setReferencePhotos}
              onScanComplete={(data) => {
                setDentalScan(data);
                setHasSavedRecord(true);
                setDentalSyncStatus('saved');
                loadAll(true);
              }}
              onUpdateToothStatus={handleUpdateToothStatus}
              onUpdateToothAlignment={handleUpdateToothAlignment}
              onBuildPlanFromScan={() => setActiveTab('treatment')}
              onJumpToValidation={() => setActiveTab('validation')}
            />
          )}

          {isDentist && activeTab === 'smile_sim' && (
            <DentalSmileSimulatorPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              selectedPatient={selectedPatientObj}
              selectedPatientName={selectedPatientObj?.user?.full_name || null}
              onSelectPatient={(id) => setSelectedPatientId(id ? Number(id) : '')}
              loadingRecord={loadingDentalRecord}
              hasSavedRecord={hasSavedRecord}
              scanResult={dentalScan}
              onOpenScanner3D={() => setActiveTab('scanner3d')}
              onOpenTreatmentPlan={() => setActiveTab('treatment')}
            />
          )}

          {isDentist && activeTab === 'odontogram' && (
            <DentalOdontogramPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              selectedPatient={selectedPatientObj}
              selectedPatientName={selectedPatientObj?.user?.full_name || null}
              onSelectPatient={(id) => setSelectedPatientId(id ? Number(id) : '')}
              loadingRecord={loadingDentalRecord}
              hasSavedRecord={hasSavedRecord}
              syncStatus={dentalSyncStatus}
              teeth={dentalScan?.teeth || []}
              onUpdateToothStatus={handleUpdateToothStatus}
              onUpdatePocket={handleUpdatePocket}
              onOpenScanner3D={() => setActiveTab('scanner3d')}
            />
          )}

          {isDentist && activeTab === 'treatment' && (
            <DentalTreatmentPlanPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              selectedPatient={selectedPatientObj}
              selectedPatientName={selectedPatientObj?.user?.full_name || null}
              onSelectPatient={(id) => setSelectedPatientId(id ? Number(id) : '')}
              loadingRecord={loadingDentalRecord}
              hasSavedRecord={hasSavedRecord}
              teeth={dentalScan?.teeth || []}
              planResult={treatmentPlan}
              onPlanGenerated={(plan) => {
                setTreatmentPlan(plan);
                setHasSavedRecord(true);
                setDentalSyncStatus('saved');
              }}
              onOpenScanner3D={() => setActiveTab('scanner3d')}
            />
          )}

          {isImaging && activeTab === 'overview' && (
            <ImagingCommandCenter
              patients={patients}
              studies={studies}
              reports={reports}
              appointments={appointments}
              onNavigate={setActiveTab}
              onSelectStudy={(st) => {
                setSelectedPacsStudy(st);
                setActiveTab('pacs');
              }}
            />
          )}

          {isImaging && activeTab === 'pacs' && (
            <ImagingPacsViewerPanel
              patients={patients}
              studies={studies}
              initialStudy={selectedPacsStudy}
              onDataChanged={() => loadAll(true)}
              onJumpToValidation={() => setActiveTab('validation')}
            />
          )}

          {isImaging && activeTab === 'ultrasound' && (
            <UltrasoundWorkspacePanel
              patients={patients}
              studies={studies}
              onRefresh={loadAll}
              onOpenInPacs={(st) => {
                setSelectedPacsStudy(st);
                setActiveTab('pacs');
              }}
              onNavigate={setActiveTab}
            />
          )}

          {isImaging && activeTab === 'xray' && (
            <DigitalXrayPanel
              patients={patients}
              studies={studies}
              onRefresh={loadAll}
              onOpenInPacs={(st) => {
                setSelectedPacsStudy(st);
                setActiveTab('pacs');
              }}
              onNavigate={setActiveTab}
            />
          )}

          {isImaging && activeTab === 'longitudinal' && (
            <ImagingLongitudinalComparePanel patients={patients} studies={studies} />
          )}

          {isPhysio && activeTab === 'overview' && (
            <PhysioCommandCenter
              patients={patients}
              appointments={appointments}
              physioRecord={physioRecord}
              selectedPatient={selectedPatientObj}
              onNavigate={setActiveTab}
            />
          )}

          {isPhysio && activeTab === 'bodymap' && (
            <PhysioBodyMap3DPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={(id) => setSelectedPatientId(Number(id))}
              physioRecord={physioRecord}
              onSaveRecord={handleSavePhysioRecord}
              saving={savingPhysio}
            />
          )}

          {isPhysio && activeTab === 'goniometry' && (
            <PhysioGoniometry3DPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={(id) => setSelectedPatientId(Number(id))}
              physioRecord={physioRecord}
              onSaveRecord={handleSavePhysioRecord}
              saving={savingPhysio}
            />
          )}

          {isPhysio && activeTab === 'exercises' && (
            <PhysioExercises3DPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={(id) => setSelectedPatientId(Number(id))}
              physioRecord={physioRecord}
              onSaveRecord={handleSavePhysioRecord}
            />
          )}

          {isPhysio && activeTab === 'biocam' && (
            <PhysioMotionCapturePanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={(id) => setSelectedPatientId(Number(id))}
              physioRecord={physioRecord}
              onSaveRecord={handleSavePhysioRecord}
              saving={savingPhysio}
              onNavigate={setActiveTab}
            />
          )}

          {isPhysio && activeTab === 'evolution' && (
            <PhysioEvolutionComparePanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={(id) => setSelectedPatientId(Number(id))}
              physioRecord={physioRecord}
            />
          )}

          {isPhysio && activeTab === 'soap' && (
            <PhysioSoapPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={(id) => setSelectedPatientId(Number(id))}
              physioRecord={physioRecord}
              onSaveRecord={handleSavePhysioRecord}
              saving={savingPhysio}
            />
          )}

          {isNutrition && activeTab === 'overview' && (
            <NutritionCommandCenter
              patients={patients}
              appointments={appointments}
              nutritionRecord={nutritionRecord}
              selectedPatient={selectedPatientObj}
              onNavigate={setActiveTab}
            />
          )}

          {isNutrition && activeTab === 'body3d' && (
            <NutritionBodyScanner3DPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              selectedPatient={selectedPatientObj}
              onSelectPatient={(id) => setSelectedPatientId(Number(id))}
              nutritionRecord={nutritionRecord}
              onSaveRecord={handleSaveNutritionRecord}
              saving={savingNutrition}
            />
          )}

          {isNutrition && activeTab === 'mealplan' && (
            <NutritionMealPlan3DPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={(id) => setSelectedPatientId(Number(id))}
              nutritionRecord={nutritionRecord}
              onSaveRecord={handleSaveNutritionRecord}
              saving={savingNutrition}
              doctorName={user?.full_name || 'Especialista en Nutrición Clínica'}
            />
          )}

          {isNutrition && activeTab === 'foodscan' && (
            <NutritionFoodAnalyzerPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={(id) => setSelectedPatientId(Number(id))}
              nutritionRecord={nutritionRecord}
            />
          )}

          {isNutrition && activeTab === 'followup' && (
            <NutritionFollowupPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={(id) => setSelectedPatientId(Number(id))}
              nutritionRecord={nutritionRecord}
              onSaveRecord={handleSaveNutritionRecord}
              saving={savingNutrition}
            />
          )}

          {isGeneralMed && activeTab === 'overview' && (
            <GeneralMedCommandCenter
              patients={patients}
              appointments={appointments}
              generalRecord={generalRecord}
              selectedPatient={selectedPatientObj}
              onNavigate={setActiveTab}
            />
          )}

          {isGeneralMed && activeTab === 'vitals3d' && (
            <GeneralMedVitals3DPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={(id) => setSelectedPatientId(Number(id))}
              generalRecord={generalRecord}
              onSaveRecord={handleSaveGeneralRecord}
              saving={savingGeneral}
            />
          )}

          {isGeneralMed && activeTab === 'soap' && (
            <GeneralMedSoapPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={(id) => setSelectedPatientId(Number(id))}
              generalRecord={generalRecord}
              onSaveRecord={handleSaveGeneralRecord}
              saving={savingGeneral}
            />
          )}

          {isGeneralMed && activeTab === 'rx' && (
            <GeneralMedRxLabPanel
              patients={patients}
              selectedPatientId={selectedPatientId}
              onSelectPatient={(id) => setSelectedPatientId(Number(id))}
              generalRecord={generalRecord}
              onSaveRecord={handleSaveGeneralRecord}
              saving={savingGeneral}
              doctorName={user?.full_name || 'Medicina General · Higea'}
            />
          )}

          {activeTab === 'validation' && (
            <DoctorValidationPanel
              reports={reports}
              patientsCount={patients.length}
              appointmentsCount={appointments.length}
              onDataChanged={() => loadAll(true)}
            />
          )}

          {activeTab === 'patients' && (
            <DoctorPatientsPanel
              patients={patients}
              doctorSpecialty={user?.specialty || ''}
              allowReceptionActions
              onDataChanged={() => loadAll(true)}
              onJumpToValidation={() => setActiveTab('validation')}
              onOpenPatientScanner3D={
                isDentist
                  ? (pid) => {
                      setSelectedPatientId(Number(pid));
                      setActiveTab('scanner3d');
                    }
                  : undefined
              }
            />
          )}

          {activeTab === 'appointments' && (
            <DoctorAppointmentsPanel
              appointments={appointments}
              patients={patients}
              onDataChanged={() => loadAll(true)}
            />
          )}

          {!isDentist && !isImaging && activeTab === 'ai' && (
            <DoctorAiConsolePanel
              patients={patients}
              documents={documents}
              onDataChanged={() => loadAll(true)}
            />
          )}
        </>
      )}
    </DashboardShell>
  );
}
