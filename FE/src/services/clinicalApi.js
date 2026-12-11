import { apiRequest } from './api';

/**
 * Desenvuelve la respuesta estándar de executeAuditedAgent ({ run_id, provider, model, data })
 * para que todos los componentes reciban directamente los campos del agente junto a sus metadatos.
 */
function unwrapAgentResponse(res) {
  const envelope = res?.data;
  if (envelope && typeof envelope === 'object' && envelope.data && typeof envelope.data === 'object') {
    return {
      ...res,
      data: {
        ...envelope.data,
        run_id: envelope.run_id,
        provider: envelope.provider,
        model: envelope.model,
        latency_ms: envelope.latency_ms,
      },
    };
  }
  return res;
}

export const clinicalApi = {
  // Pacientes y especialistas
  getPatientAlerts: () => apiRequest('/clinical/patient-alerts'),
  getClinicDoctors: () => apiRequest('/clinical/doctors'),
  getPatients: (status) =>
    apiRequest(`/clinical/patients${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  lookupRegisteredPatients: (query = '') =>
    apiRequest(`/clinical/patients/lookup${query ? `?q=${encodeURIComponent(query)}` : ''}`),
  assignRegisteredPatient: (payload) =>
    apiRequest('/clinical/patients/assign', {
      method: 'POST',
      body: payload,
    }),
  getPatientDetail: (id) => apiRequest(`/clinical/patients/${id}`),
  updatePatientClinicalProfile: (id, payload) =>
    apiRequest(`/clinical/patients/${id}/clinical-profile`, {
      method: 'PATCH',
      body: payload,
    }),
  getPatientDentalRecord: (patientId) =>
    apiRequest(`/clinical/patients/${patientId}/dental-record`),
  savePatientDentalRecord: (patientId, payload) =>
    apiRequest(`/clinical/patients/${patientId}/dental-record`, {
      method: 'PUT',
      body: payload,
    }),

  // Reportes y Validación Médica
  getReports: (status) =>
    apiRequest(`/clinical/reports${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  validateReport: (reportId, payload) =>
    apiRequest(`/clinical/reports/${reportId}/validate`, {
      method: 'PATCH',
      body: payload,
    }),

  // Órdenes, Estudios y Medicamentos
  getStudies: (modality) =>
    apiRequest(`/clinical/studies${modality ? `?modality=${encodeURIComponent(modality)}` : ''}`),
  createOrder: (payload) =>
    apiRequest('/clinical/orders', { method: 'POST', body: payload }),
  createStudy: (payload) =>
    apiRequest('/clinical/studies', { method: 'POST', body: payload }),
  prescribeMedication: (payload) =>
    apiRequest('/clinical/medications', { method: 'POST', body: payload }),

  // Citas
  getAppointments: (status) =>
    apiRequest(`/clinical/appointments${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  createAppointment: (payload) =>
    apiRequest('/clinical/appointments', { method: 'POST', body: payload }),
  updateAppointmentStatus: (id, statusOrPayload) =>
    apiRequest(`/clinical/appointments/${id}/status`, {
      method: 'PATCH',
      body: typeof statusOrPayload === 'string' ? { status: statusOrPayload } : statusOrPayload,
    }),
  deleteAppointment: (id) =>
    apiRequest(`/clinical/appointments/${id}`, {
      method: 'DELETE',
    }),

  // Protocolos clínicos
  getDocuments: (category) =>
    apiRequest(`/clinical/documents${category ? `?category=${encodeURIComponent(category)}` : ''}`),
  createDocument: (payload) =>
    apiRequest('/clinical/documents', { method: 'POST', body: payload }),

  // Agentes IA Clínicos (auditados en backend)
  runRadiologyPreAnalysis: async ({ study_id, clinical_notes }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/radiology-pre-analysis', {
        method: 'POST',
        body: { study_id: Number(study_id), clinical_notes: clinical_notes || undefined },
      })
    ),
  runMedicationInteraction: async ({ patient_id, additional_substances = [] }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/medication-interaction', {
        method: 'POST',
        body: {
          patient_id: patient_id ? Number(patient_id) : undefined,
          additional_substances,
        },
      })
    ),
  runClinicalRag: async ({ query, category, patient_id }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/clinical-rag', {
        method: 'POST',
        body: {
          query,
          category: category || undefined,
          patient_id: patient_id ? Number(patient_id) : undefined,
        },
      })
    ),
  runTriageAutomation: async ({ patient_id, task_type = 'triage_orders' } = {}) =>
    unwrapAgentResponse(
      await apiRequest('/agents/triage-automation', {
        method: 'POST',
        body: {
          patient_id: patient_id ? Number(patient_id) : undefined,
          task_type,
        },
      })
    ),

  // Agentes IA exclusivos de Odontología
  runDental3DAnalysis: async ({ patient_id, images = [], clinical_notes = '', vision_analysis = null }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/dental-3d-analysis', {
        method: 'POST',
        body: {
          patient_id: Number(patient_id),
          images,
          clinical_notes: clinical_notes || undefined,
          vision_analysis: vision_analysis || undefined,
        },
      })
    ),
  runDentalTreatmentPlanner: async ({ patient_id, teeth_findings = [], budget_mode = 'phased' }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/dental-treatment-planner', {
        method: 'POST',
        body: {
          patient_id: Number(patient_id),
          teeth_findings,
          budget_mode,
        },
      })
    ),
  runDentalPeriodontalRisk: async ({ patient_id, planned_procedure, probing_notes }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/dental-periodontal-risk', {
        method: 'POST',
        body: {
          patient_id: Number(patient_id),
          planned_procedure,
          probing_notes: probing_notes || undefined,
        },
      })
    ),
  runDentalVoiceSoap: async ({ patient_id, dictation_text }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/dental-voice-soap', {
        method: 'POST',
        body: {
          patient_id: patient_id ? Number(patient_id) : undefined,
          dictation_text,
        },
      })
    ),
  runDentalPdfExtractor: async ({
    patient_id,
    pdf_name,
    pdf_size_kb,
    page_count,
    extracted_text,
    extracted_pages = [],
    clinical_notes = '',
    vision_analysis = null,
  }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/dental-pdf-extractor', {
        method: 'POST',
        body: {
          patient_id: Number(patient_id),
          pdf_name,
          pdf_size_kb,
          page_count,
          extracted_text: extracted_text || undefined,
          extracted_pages,
          clinical_notes: clinical_notes || undefined,
          vision_analysis: vision_analysis || undefined,
        },
      })
    ),

  // Agente Especialista Clínico IA Higea
  runMultidisciplinaryAdvisor: async ({
    patient_id,
    specialty_focus = 'Medicina Integral Multidisciplinaria',
    clinical_question = '',
    teeth_findings = [],
    planned_procedures = [],
  }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/multidisciplinary-advisor', {
        method: 'POST',
        body: {
          patient_id: Number(patient_id),
          specialty_focus,
          clinical_question: clinical_question || undefined,
          teeth_findings,
          planned_procedures,
        },
      })
    ),

  // Agente IA de Reconstrucción Volumétrica 3D para Imágenes Médicas (Multimodal + Visión CV)
  runImaging3DReconstruct: async ({
    patient_id = null,
    filename = '',
    extracted_text = '',
    modality_hint = '',
    image_stats = {},
    image_data_url = null,
    vision_analysis = null,
  }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/imaging-3d-reconstruct', {
        method: 'POST',
        body: {
          patient_id: patient_id ? Number(patient_id) : undefined,
          filename,
          extracted_text: extracted_text || undefined,
          modality_hint: modality_hint || undefined,
          image_stats,
          image_data_url: image_data_url || undefined,
          vision_analysis: vision_analysis || undefined,
        },
      })
    ),

  // Agente IA de Comparación Longitudinal 3D (Fractura Inicial vs. Yeso / Recuperación)
  runImagingLongitudinalCompare: async ({ baseline_study_id, followup_study_id, clinical_notes = '' }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/imaging-longitudinal-compare', {
        method: 'POST',
        body: {
          baseline_study_id: Number(baseline_study_id),
          followup_study_id: Number(followup_study_id),
          clinical_notes: clinical_notes || undefined,
        },
      })
    ),
  // Agente IA Simulador de Recuperación 3D (calcula tiempo, fases y modelo 3D recuperado para cualquier estudio)
  runImagingRecoverySimulator: async ({ study_id, clinical_notes = '' }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/imaging-recovery-simulator', {
        method: 'POST',
        body: {
          study_id: Number(study_id),
          clinical_notes: clinical_notes || undefined,
        },
      })
    ),

  // Expediente y Agentes IA de Fisioterapia y Rehabilitación Funcional
  getPatientPhysioRecord: (patientId) => apiRequest(`/clinical/patients/${patientId}/physio-record`),
  savePatientPhysioRecord: (patientId, payload) =>
    apiRequest(`/clinical/patients/${patientId}/physio-record`, {
      method: 'PUT',
      body: payload,
    }),
  runPhysioRehabPlanner: async (payload) =>
    unwrapAgentResponse(
      await apiRequest('/agents/physio-rehab-planner', {
        method: 'POST',
        body: {
          ...payload,
          patient_id: Number(payload.patient_id),
        },
      })
    ),
  runPhysioSoapAssistant: async (payload) =>
    unwrapAgentResponse(
      await apiRequest('/agents/physio-soap-assistant', {
        method: 'POST',
        body: {
          ...payload,
          patient_id: Number(payload.patient_id),
        },
      })
    ),
  runPhysioEvaDiagnosis: async (payload) =>
    unwrapAgentResponse(
      await apiRequest('/agents/physio-eva-diagnosis', {
        method: 'POST',
        body: {
          ...payload,
          patient_id: Number(payload.patient_id),
        },
      })
    ),
  runPhysioVoiceEva: async (payload) =>
    unwrapAgentResponse(
      await apiRequest('/agents/physio-voice-eva', {
        method: 'POST',
        body: {
          ...payload,
          patient_id: Number(payload.patient_id),
        },
      })
    ),
  runPhysioRecoveryPrognosis: async ({ patient_id }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/physio-recovery-prognosis', {
        method: 'POST',
        body: { patient_id: Number(patient_id) },
      })
    ),

  // Expediente y Agentes IA de Nutrición Clínica y Metabolismo
  getPatientNutritionRecord: (patientId) => apiRequest(`/clinical/patients/${patientId}/nutrition-record`),
  savePatientNutritionRecord: (patientId, payload) =>
    apiRequest(`/clinical/patients/${patientId}/nutrition-record`, {
      method: 'PUT',
      body: payload,
    }),
  runNutritionMealPlanner: async (payload) =>
    unwrapAgentResponse(
      await apiRequest('/agents/nutrition-meal-planner', {
        method: 'POST',
        body: { ...payload, patient_id: Number(payload.patient_id) },
      })
    ),
  runNutritionPlateAnalyzer: async (payload) =>
    unwrapAgentResponse(
      await apiRequest('/agents/nutrition-plate-analyzer', {
        method: 'POST',
        body: { ...payload, patient_id: Number(payload.patient_id) },
      })
    ),
  runNutritionMetabolicPrognosis: async ({ patient_id }) =>
    unwrapAgentResponse(
      await apiRequest('/agents/nutrition-metabolic-prognosis', {
        method: 'POST',
        body: { patient_id: Number(patient_id) },
      })
    ),

  // Expediente y Agentes IA de Medicina General y Atención Primaria
  getPatientGeneralMedicineRecord: (patientId) =>
    apiRequest(`/clinical/patients/${patientId}/general-medicine-record`),
  savePatientGeneralMedicineRecord: (patientId, payload) =>
    apiRequest(`/clinical/patients/${patientId}/general-medicine-record`, {
      method: 'PUT',
      body: payload,
    }),
  runGeneralMedTriageDx: async (payload) =>
    unwrapAgentResponse(
      await apiRequest('/agents/general-med-triage-dx', {
        method: 'POST',
        body: { ...payload, patient_id: Number(payload.patient_id) },
      })
    ),
  runGeneralMedRxCheck: async (payload) =>
    unwrapAgentResponse(
      await apiRequest('/agents/general-med-rx-check', {
        method: 'POST',
        body: { ...payload, patient_id: Number(payload.patient_id) },
      })
    ),
  runGeneralMedVoiceSoap: async (payload) =>
    unwrapAgentResponse(
      await apiRequest('/agents/general-med-voice-soap', {
        method: 'POST',
        body: { ...payload, patient_id: Number(payload.patient_id) },
      })
    ),
  runGeneralMedOrganCompare: async (payload) =>
    unwrapAgentResponse(
      await apiRequest('/agents/general-med-organ-compare', {
        method: 'POST',
        body: { ...payload, patient_id: Number(payload.patient_id) },
      })
    ),
  runGeneralMedCardiometabolicSim: async (payload) =>
    unwrapAgentResponse(
      await apiRequest('/agents/general-med-cardiometabolic-sim', {
        method: 'POST',
        body: { ...payload, patient_id: Number(payload.patient_id) },
      })
    ),
  runGeneralMedAmbientConsult: async (payload) =>
    unwrapAgentResponse(
      await apiRequest('/agents/general-med-ambient-consult', {
        method: 'POST',
        body: { ...payload, patient_id: Number(payload.patient_id) },
      })
    ),
};
