import { apiRequest } from './api';

export const clinicalApi = {
  // Pacientes
  getPatients: (status) =>
    apiRequest(`/clinical/patients${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  getPatientDetail: (id) => apiRequest(`/clinical/patients/${id}`),

  // Reportes y Validación Médica
  getReports: (status) =>
    apiRequest(`/clinical/reports${status ? `?status=${encodeURIComponent(status)}` : ''}`),
  validateReport: (reportId, payload) =>
    apiRequest(`/clinical/reports/${reportId}/validate`, {
      method: 'PATCH',
      body: payload,
    }),

  // Órdenes, Estudios y Medicamentos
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
  updateAppointmentStatus: (id, status) =>
    apiRequest(`/clinical/appointments/${id}/status`, {
      method: 'PATCH',
      body: { status },
    }),

  // Protocolos clínicos
  getDocuments: (category) =>
    apiRequest(`/clinical/documents${category ? `?category=${encodeURIComponent(category)}` : ''}`),
  createDocument: (payload) =>
    apiRequest('/clinical/documents', { method: 'POST', body: payload }),

  // Agentes IA Clínicos (auditados en backend)
  runRadiologyPreAnalysis: ({ study_id, clinical_notes }) =>
    apiRequest('/agents/radiology-pre-analysis', {
      method: 'POST',
      body: { study_id: Number(study_id), clinical_notes: clinical_notes || undefined },
    }),
  runMedicationInteraction: ({ patient_id, additional_substances = [] }) =>
    apiRequest('/agents/medication-interaction', {
      method: 'POST',
      body: {
        patient_id: patient_id ? Number(patient_id) : undefined,
        additional_substances,
      },
    }),
  runClinicalRag: ({ query, category, patient_id }) =>
    apiRequest('/agents/clinical-rag', {
      method: 'POST',
      body: {
        query,
        category: category || undefined,
        patient_id: patient_id ? Number(patient_id) : undefined,
      },
    }),
  runTriageAutomation: ({ patient_id, task_type = 'triage_orders' } = {}) =>
    apiRequest('/agents/triage-automation', {
      method: 'POST',
      body: {
        patient_id: patient_id ? Number(patient_id) : undefined,
        task_type,
      },
    }),
};
