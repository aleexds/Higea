'use strict';

const express = require('express');
const router = express.Router();
const agentController = require('../controllers/agent.controller');
const { authenticateJWT } = require('../middlewares/auth.middleware');
const { authorizeRoles } = require('../middlewares/role.middleware');
const { validateBody } = require('../middlewares/validate.middleware');

router.use(authenticateJWT);

// Agente 1: Pre-Análisis de Radiología e Imágenes (Médico)
router.post(
  '/radiology-pre-analysis',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    study_id: { required: true, type: 'number' },
    clinical_notes: { required: false, type: 'string', maxLength: 2000 },
  }),
  agentController.radiologyPreAnalysis
);

// Agente 2: Guía e Interacción de Medicamentos (Médico / Paciente)
router.post(
  '/medication-interaction',
  authorizeRoles('doctor', 'patient', 'admin'),
  validateBody({
    patient_id: { required: false, type: 'number' },
    additional_substances: { required: false, type: 'array' },
  }),
  agentController.medicationInteraction
);

// Agente 3: Explicador de Exámenes y Laboratorio (Paciente / Médico)
router.post(
  '/lab-explainer',
  authorizeRoles('patient', 'doctor', 'admin'),
  validateBody({
    report_id: { required: true, type: 'number' },
  }),
  agentController.labExamExplainer
);

// Agente 4: Asistente Conversacional y de Voz (Paciente)
router.post(
  '/patient-assistant',
  authorizeRoles('patient'),
  validateBody({
    message: { required: true, type: 'string', minLength: 2, maxLength: 1500 },
    channel: { required: false, type: 'string', enum: ['text', 'voice'] },
    history: { required: false, type: 'array' },
  }),
  agentController.patientAssistant
);

router.post(
  '/patient-hydration-goal',
  authorizeRoles('patient', 'doctor', 'admin'),
  agentController.patientHydrationGoal
);

router.post(
  '/teles-tts',
  authorizeRoles('patient', 'doctor', 'admin'),
  validateBody({
    text: { required: true, type: 'string', minLength: 1, maxLength: 2000 },
  }),
  agentController.telesTts
);

router.post(
  '/patient-camera-scanner',
  authorizeRoles('patient', 'doctor', 'admin'),
  validateBody({
    mode: { required: true, type: 'string', enum: ['meal', 'medication'] },
    image_data_url: { required: false, type: 'string', maxLength: 6000000 },
    description: { required: false, type: 'string', maxLength: 600 },
    visual_context: { required: false, type: 'object' },
  }),
  agentController.patientCameraScanner
);

// Agente 5: Consulta Documental y Protocolos RAG (Médico)
router.post(
  '/clinical-rag',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    query: { required: true, type: 'string', minLength: 3, maxLength: 1500 },
    category: {
      required: false,
      type: 'string',
      enum: ['radiology', 'pharmacology', 'laboratory', 'triage', 'governance', 'general'],
    },
    patient_id: { required: false, type: 'number' },
  }),
  agentController.clinicalRag
);

// Agente 6: Triaje y Automatización de Tareas (Médico)
router.post(
  '/triage-automation',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: false, type: 'number' },
    task_type: { required: false, type: 'string', maxLength: 80 },
  }),
  agentController.triageAutomation
);

// Agente 7: Analista de Métricas y Reportes (Admin / Médico)
router.post(
  '/metrics-analyst',
  authorizeRoles('admin', 'doctor'),
  validateBody({
    focus: { required: false, type: 'string', maxLength: 100 },
  }),
  agentController.metricsAnalyst
);

// Agente 8: Asistente de Cumplimiento y Gobernanza (Admin / Auditor)
router.post(
  '/compliance-governance',
  authorizeRoles('admin', 'auditor'),
  validateBody({
    scope: { required: false, type: 'string', maxLength: 100 },
  }),
  agentController.complianceGovernance
);

// === AGENTES EXCLUSIVOS DE ODONTOLOGÍA (Especialidad Dental) ===
router.post(
  '/dental-3d-analysis',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    images: { required: false, type: 'array' },
    clinical_notes: { required: false, type: 'string', maxLength: 2000 },
  }),
  agentController.dental3DAnalysis
);

router.post(
  '/dental-treatment-planner',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    teeth_findings: { required: false, type: 'array' },
    budget_mode: { required: false, type: 'string', enum: ['standard', 'phased', 'aesthetic'] },
  }),
  agentController.dentalTreatmentPlanner
);

router.post(
  '/dental-periodontal-risk',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    planned_procedure: { required: false, type: 'string', maxLength: 180 },
    probing_notes: { required: false, type: 'string', maxLength: 1500 },
  }),
  agentController.dentalPeriodontalRisk
);

router.post(
  '/dental-voice-soap',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: false, type: 'number' },
    dictation_text: { required: true, type: 'string', minLength: 8, maxLength: 2500 },
  }),
  agentController.dentalVoiceSoap
);

router.post(
  '/dental-pdf-extractor',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    pdf_name: { required: false, type: 'string', maxLength: 200 },
    pdf_size_kb: { required: false, type: 'number' },
    page_count: { required: false, type: 'number' },
    extracted_text: { required: false, type: 'string', maxLength: 10000 },
    extracted_pages: { required: false, type: 'array' },
    clinical_notes: { required: false, type: 'string', maxLength: 2000 },
  }),
  agentController.dentalPdfExtractor
);

// === AGENTE ESPECIALISTA MULTIDISCIPLINARIO (DeepSeek · Todas las áreas médicas) ===
router.post(
  '/multidisciplinary-advisor',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    specialty_focus: { required: false, type: 'string', maxLength: 140 },
    clinical_question: { required: false, type: 'string', maxLength: 2000 },
    teeth_findings: { required: false, type: 'array' },
    planned_procedures: { required: false, type: 'array' },
  }),
  agentController.multidisciplinaryAdvisor
);

// === AGENTE DE RECONSTRUCCIÓN VOLUMÉTRICA 3D PARA IMÁGENES MÉDICAS ===
router.post(
  '/imaging-3d-reconstruct',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: false, type: 'number' },
    filename: { required: false, type: 'string', maxLength: 260 },
    extracted_text: { required: false, type: 'string', maxLength: 10000 },
    modality_hint: { required: false, type: 'string', maxLength: 60 },
    image_data_url: { required: false, type: 'string', maxLength: 5000000 },
  }),
  agentController.imaging3DReconstruct
);

// === AGENTE DE COMPARACIÓN LONGITUDINAL 3D (ANTES VS. YESO / RECUPERACIÓN) ===
router.post(
  '/imaging-longitudinal-compare',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    baseline_study_id: { required: true, type: 'number' },
    followup_study_id: { required: true, type: 'number' },
    clinical_notes: { required: false, type: 'string', maxLength: 2000 },
  }),
  agentController.imagingLongitudinalCompare
);

// === AGENTE IA SIMULADOR DE RECUPERACIÓN 3D (ANALIZA CUALQUIER FRACTURA/LESIÓN Y PROYECTA MODELO RECUPERADO) ===
router.post(
  '/imaging-recovery-simulator',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    study_id: { required: true, type: 'number' },
    clinical_notes: { required: false, type: 'string', maxLength: 2000 },
  }),
  agentController.imagingRecoverySimulator
);

// === AGENTES IA DE FISIOTERAPIA Y REHABILITACIÓN FUNCIONAL ===
router.post(
  '/physio-rehab-planner',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    diagnosis: { required: false, type: 'string', maxLength: 300 },
    affected_side: { required: false, type: 'string', maxLength: 40 },
    eva_rest: { required: false, type: 'number' },
    eva_load: { required: false, type: 'number' },
    rom_records: { required: false, type: 'array' },
    pain_zones: { required: false, type: 'array' },
    clinical_notes: { required: false, type: 'string', maxLength: 2000 },
  }),
  agentController.physioRehabPlanner
);

router.post(
  '/physio-soap-assistant',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    diagnosis: { required: false, type: 'string', maxLength: 300 },
    eva_rest: { required: false, type: 'number' },
    eva_load: { required: false, type: 'number' },
    modalities: { required: false, type: 'array' },
    hep_adherence: { required: false, type: 'number' },
    therapist_notes: { required: false, type: 'string', maxLength: 2000 },
  }),
  agentController.physioSoapAssistant
);

router.post(
  '/physio-eva-diagnosis',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    pain_zones: { required: true, type: 'array' },
    eva_rest: { required: false, type: 'number' },
    eva_load: { required: false, type: 'number' },
  }),
  agentController.physioEvaDiagnosis
);

router.post(
  '/physio-voice-eva',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    dictation_text: { required: true, type: 'string', minLength: 6, maxLength: 3000 },
    existing_pain_zones: { required: false, type: 'array' },
  }),
  agentController.physioVoiceEva
);

router.post(
  '/physio-recovery-prognosis',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
  }),
  agentController.physioRecoveryPrognosis
);

// === AGENTES IA DE NUTRICIÓN CLÍNICA Y METABOLISMO ===
router.post(
  '/nutrition-meal-planner',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    primary_goal: { required: false, type: 'string', maxLength: 300 },
    dietary_pattern: { required: false, type: 'string', maxLength: 120 },
    kcal_target: { required: false, type: 'number' },
    protein_g: { required: false, type: 'number' },
    carbs_g: { required: false, type: 'number' },
    fat_g: { required: false, type: 'number' },
    fiber_g: { required: false, type: 'number' },
    water_ml_target: { required: false, type: 'number' },
    allergies_intolerances: { required: false, type: 'string', maxLength: 600 },
    clinical_notes: { required: false, type: 'string', maxLength: 2000 },
  }),
  agentController.nutritionMealPlanner
);

router.post(
  '/nutrition-plate-analyzer',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    meal_description: { required: true, type: 'string', minLength: 4, maxLength: 2000 },
    meal_slot: { required: false, type: 'string', maxLength: 60 },
  }),
  agentController.nutritionPlateAnalyzer
);

router.post(
  '/nutrition-metabolic-prognosis',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
  }),
  agentController.nutritionMetabolicPrognosis
);

// === AGENTES IA DE MEDICINA GENERAL Y ATENCIÓN PRIMARIA ===
router.post(
  '/general-med-triage-dx',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    chief_complaint: { required: false, type: 'string', maxLength: 600 },
    vitals: { required: false, type: 'object' },
    system_findings: { required: false, type: 'object' },
  }),
  agentController.generalMedTriageDx
);

router.post(
  '/general-med-rx-check',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    medication_name: { required: true, type: 'string', minLength: 2, maxLength: 200 },
    dosage: { required: false, type: 'string', maxLength: 120 },
    frequency: { required: false, type: 'string', maxLength: 120 },
    duration: { required: false, type: 'string', maxLength: 120 },
    indication: { required: false, type: 'string', maxLength: 300 },
  }),
  agentController.generalMedRxCheck
);

router.post(
  '/general-med-voice-soap',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    dictation_text: { required: true, type: 'string', minLength: 6, maxLength: 4000 },
    vitals: { required: false, type: 'object' },
  }),
  agentController.generalMedVoiceSoap
);

router.post(
  '/general-med-organ-compare',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    organ_key: { required: false, type: 'string', maxLength: 50 },
    vitals: { required: false, type: 'object' },
    system_findings: { required: false, type: 'object' },
  }),
  agentController.generalMedOrganCompare
);

router.post(
  '/general-med-cardiometabolic-sim',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    vitals: { required: false, type: 'object' },
  }),
  agentController.generalMedCardiometabolicSim
);

router.post(
  '/general-med-ambient-consult',
  authorizeRoles('doctor', 'admin'),
  validateBody({
    patient_id: { required: true, type: 'number' },
    dictation_text: { required: true, type: 'string', minLength: 6, maxLength: 4000 },
    vitals: { required: false, type: 'object' },
  }),
  agentController.generalMedAmbientConsult
);

module.exports = router;
