import { apiRequest } from './api';

export const adminApi = {
  getDashboard: () => apiRequest('/admin/dashboard'),
  getUsers: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.status) qs.set('status', params.status);
    if (params.tenant_id) qs.set('tenant_id', params.tenant_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest(`/admin/users${suffix}`);
  },
  getRoles: () => apiRequest('/admin/roles'),
  createUser: (payload) =>
    apiRequest('/admin/users', {
      method: 'POST',
      body: payload,
    }),
  updateUserProfile: (id, payload) =>
    apiRequest(`/admin/users/${id}`, {
      method: 'PATCH',
      body: payload,
    }),
  updateUserRoles: (id, roles) =>
    apiRequest(`/admin/users/${id}/roles`, {
      method: 'PATCH',
      body: { roles },
    }),
  updateUserStatus: (id, status) =>
    apiRequest(`/admin/users/${id}/status`, {
      method: 'PATCH',
      body: { status },
    }),
  assignDoctorToPatient: (payload) =>
    apiRequest('/admin/doctor-patients', {
      method: 'POST',
      body: {
        doctor_id: Number(payload.doctor_id),
        patient_id: Number(payload.patient_id),
        is_primary: payload.is_primary ?? true,
      },
    }),
  getAppointments: (status = 'all') =>
    apiRequest(`/admin/appointments${status && status !== 'all' ? `?status=${encodeURIComponent(status)}` : ''}`),
  updateAppointmentStatus: (id, payload) =>
    apiRequest(`/admin/appointments/${id}/status`, {
      method: 'PATCH',
      body: payload,
    }),
  getTenants: () => apiRequest('/admin/tenants'),
  createTenant: (payload) =>
    apiRequest('/admin/tenants', {
      method: 'POST',
      body: payload,
    }),
  updateTenantStatus: (id, status) =>
    apiRequest(`/admin/tenants/${id}/status`, {
      method: 'PATCH',
      body: { status },
    }),
  getApiKeys: () => apiRequest('/admin/api-keys'),
  createApiKey: (payload) =>
    apiRequest('/admin/api-keys', {
      method: 'POST',
      body: { ...payload, tenant_id: Number(payload.tenant_id) },
    }),
  revokeApiKey: (id) =>
    apiRequest(`/admin/api-keys/${id}/revoke`, {
      method: 'PATCH',
    }),
  getAiRuns: (limit = 40) => apiRequest(`/admin/ai-runs?limit=${limit}`),
  getAiAnalytics: () => apiRequest('/admin/ai-analytics'),
  getSystemHealth: () => apiRequest('/admin/system-health'),
  getLiveFinance: () => apiRequest('/admin/finance/live'),
  createFinancialTransaction: (payload) =>
    apiRequest('/admin/finance/transactions', {
      method: 'POST',
      body: payload,
    }),
  updateFinancialTransactionStatus: (id, status) =>
    apiRequest(`/admin/finance/transactions/${id}/status`, {
      method: 'PATCH',
      body: { status },
    }),
  runMetricsAnalyst: (focus = 'executive_summary') =>
    apiRequest('/agents/metrics-analyst', {
      method: 'POST',
      body: { focus },
    }),
  runComplianceGovernance: (scope = 'full_audit') =>
    apiRequest('/agents/compliance-governance', {
      method: 'POST',
      body: { scope },
    }),
};
