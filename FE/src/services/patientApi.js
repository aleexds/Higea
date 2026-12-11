import { apiRequest } from './api';

export const patientApi = {
  getOverview: () => apiRequest('/patient/overview'),
  getApprovedReports: () => apiRequest('/patient/reports'),
  getMyMedications: () => apiRequest('/patient/medications'),
  getMyAppointments: () => apiRequest('/patient/appointments'),
  getAvailableDoctors: () => apiRequest('/patient/doctors'),
  requestAppointment: (payload) =>
    apiRequest('/patient/appointments', {
      method: 'POST',
      body: {
        ...payload,
        doctor_id: Number(payload.doctor_id),
      },
    }),
  updateAppointment: (id, payload) =>
    apiRequest(`/patient/appointments/${id}`, {
      method: 'PATCH',
      body: payload,
    }),
  explainReport: (reportId) =>
    apiRequest('/agents/lab-explainer', {
      method: 'POST',
      body: { report_id: Number(reportId) },
    }),
  getAiHydrationGoal: () =>
    apiRequest('/agents/patient-hydration-goal', {
      method: 'POST',
      body: {},
    }),
  askAssistant: ({ message, channel = 'text', history = [] }) =>
    apiRequest('/agents/patient-assistant', {
      method: 'POST',
      body: { message, channel, history },
    }),
  scanWithCamera: ({ mode = 'meal', image_data_url = null, description = '', visual_context = null }) =>
    apiRequest('/agents/patient-camera-scanner', {
      method: 'POST',
      body: { mode, image_data_url, description, visual_context },
    }),
  getEmergencyCard: () => apiRequest('/patient/emergency-card'),
  getLegalConsents: () => apiRequest('/patient/legal-consents'),
  saveLegalConsent: ({ consent_key, accepted }) =>
    apiRequest('/patient/legal-consents', {
      method: 'POST',
      body: { consent_key, accepted: Boolean(accepted) },
    }),
  getPublicEmergencyCard: (token) =>
    apiRequest(`/emergency/${encodeURIComponent(token)}`, { skipAuthRedirect: true }),
  getCheckins: () => apiRequest('/patient/checkins'),
  saveTodayCheckin: (payload) =>
    apiRequest('/patient/checkins', {
      method: 'POST',
      body: payload,
    }),
};
