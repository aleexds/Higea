import { apiRequest } from './api';

export const patientApi = {
  getOverview: () => apiRequest('/patient/overview'),
  getApprovedReports: () => apiRequest('/patient/reports'),
  getMyMedications: () => apiRequest('/patient/medications'),
  getMyAppointments: () => apiRequest('/patient/appointments'),
  getAvailableDoctors: () => apiRequest('/patient/doctors'),
};
