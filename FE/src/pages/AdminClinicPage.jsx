import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Box,
  Calendar,
  CheckCircle2,
  Cpu,
  LayoutDashboard,
  ShieldCheck,
  TrendingUp,
  Users,
  UserCog,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import DashboardShell from '../components/DashboardShell';
import AddRegisteredPatientModal from '../components/doctor/AddRegisteredPatientModal';
import DoctorPatientsPanel from '../components/doctor/DoctorPatientsPanel';
import AdminCommandCenter from '../components/admin/AdminCommandCenter';
import AdminClinicDigitalTwin3D from '../components/admin/AdminClinicDigitalTwin3D';
import AdminUsersDirectoryPanel from '../components/admin/AdminUsersDirectoryPanel';
import AdminAppointmentsPanel from '../components/admin/AdminAppointmentsPanel';
import AdminGovernanceAiPanel from '../components/admin/AdminGovernanceAiPanel';
import AdminFinanceHealthPanel from '../components/admin/AdminFinanceHealthPanel';
import { clinicalApi } from '../services/clinicalApi';
import { adminApi } from '../services/adminApi';

const TAB_HEADERS = {
  command: {
    title: 'Centro de Mando · Gerencia General',
    subtitle: 'Supervisión ejecutiva en tiempo real de pacientes, especialistas, citas, alertas clínicas e inteligencia artificial.',
  },
  digital_twin: {
    title: 'Administración 3D',
    subtitle: 'Visualización arquitectónica interactiva en tiempo real: ocupación por consultorio, alertas clínicas, mapa de calor y flujo de datos hacia el Núcleo IA.',
  },
  patients: {
    title: 'Expedientes y Cartera Global de Pacientes',
    subtitle: 'Acceso total a todos los clientes de la clínica, admisión, asignación de áreas, recetas y resúmenes clínicos IA.',
  },
  users: {
    title: 'Administración Total de Perfiles, Doctores y Roles',
    subtitle: 'Crea, edita, activa o desactiva cuentas de médicos, pacientes, administradores y auditores, y vincula especialistas.',
  },
  appointments: {
    title: 'Agenda Global de la Clínica',
    subtitle: 'Control operativo de todas las citas presenciales y teleconsultas en todas las especialidades médicas.',
  },
  ai_governance: {
    title: 'IA Ejecutiva, Auditoría, Sedes y API Keys',
    subtitle: 'Analista gerencial IA, auditoría de cumplimiento Ley 8968, telemetría de agentes y administración de integraciones.',
  },
  finance_health: {
    title: 'Finanzas USD/CRC, Informes PDF y Salud SLA',
    subtitle: 'Simulador financiero conectado a Hacienda CR, exportación ejecutiva PDF/CSV y monitor en vivo de todos los servicios de Higea.',
  },
};

export default function AdminClinicPage() {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('command');
  const [dashboard, setDashboard] = useState(null);
  const [patients, setPatients] = useState([]);
  const [users, setUsers] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [patientAlerts, setPatientAlerts] = useState([]);
  const [tenants, setTenants] = useState([]);
  const [apiKeys, setApiKeys] = useState([]);
  const [aiRuns, setAiRuns] = useState([]);
  const [aiAnalytics, setAiAnalytics] = useState(null);
  const [systemHealth, setSystemHealth] = useState(null);
  const [refreshingHealth, setRefreshingHealth] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedback, setFeedback] = useState('');
  const [admitModalOpen, setAdmitModalOpen] = useState(false);

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');
    try {
      const [
        dashRes,
        patRes,
        usersRes,
        apptRes,
        alertsRes,
        tenantsRes,
        keysRes,
        runsRes,
        analyticsRes,
        healthRes,
      ] = await Promise.all([
        adminApi.getDashboard().catch(() => null),
        clinicalApi.getPatients().catch(() => null),
        adminApi.getUsers().catch(() => null),
        adminApi.getAppointments().catch(() => null),
        clinicalApi.getPatientAlerts().catch(() => null),
        adminApi.getTenants().catch(() => null),
        adminApi.getApiKeys().catch(() => null),
        adminApi.getAiRuns(40).catch(() => null),
        adminApi.getAiAnalytics().catch(() => null),
        adminApi.getSystemHealth().catch(() => null),
      ]);

      setDashboard(dashRes?.data || null);
      setPatients(Array.isArray(patRes?.data) ? patRes.data : []);
      setUsers(Array.isArray(usersRes?.data) ? usersRes.data : []);
      setAppointments(Array.isArray(apptRes?.data) ? apptRes.data : []);
      setPatientAlerts(Array.isArray(alertsRes?.data) ? alertsRes.data : []);
      setTenants(Array.isArray(tenantsRes?.data) ? tenantsRes.data : []);
      setApiKeys(Array.isArray(keysRes?.data) ? keysRes.data : []);
      setAiRuns(Array.isArray(runsRes?.data) ? runsRes.data : []);
      setAiAnalytics(analyticsRes?.data || null);
      setSystemHealth(healthRes?.data || null);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudieron cargar los datos de gerencia.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  const showToast = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(''), 5500);
  };

  const upcomingCount = appointments.filter(
    (a) => a.status === 'scheduled' || a.status === 'confirmed'
  ).length;

  const refreshHealthOnly = async () => {
    setRefreshingHealth(true);
    try {
      const res = await adminApi.getSystemHealth();
      setSystemHealth(res?.data || null);
    } catch {
      // ignore
    } finally {
      setRefreshingHealth(false);
    }
  };

  const navItems = [
    { id: 'command', label: 'Centro de Mando', icon: LayoutDashboard, section: 'Dirección General' },
    { id: 'digital_twin', label: 'Gemelo Digital 3D', icon: Box, section: 'Dirección General' },
    { id: 'finance_health', label: 'Finanzas y Salud SLA', icon: TrendingUp, section: 'Dirección General' },
    { id: 'patients', label: 'Pacientes y Expedientes', icon: Users, badge: patients.length, section: 'Operación Clínica' },
    { id: 'users', label: 'Doctores y Perfiles', icon: UserCog, badge: users.length, section: 'Operación Clínica' },
    { id: 'appointments', label: 'Agenda Global', icon: Calendar, badge: upcomingCount || null, section: 'Operación Clínica' },
    { id: 'ai_governance', label: 'IA, Auditoría y Sedes', icon: Cpu, section: 'Gobernanza y Control' },
  ];

  const header = TAB_HEADERS[activeTab] || TAB_HEADERS.command;

  return (
    <DashboardShell
      role="admin"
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
            marginBottom: '1.15rem',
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

      {feedback && (
        <div
          role="status"
          className="higea-card-swap"
          style={{
            padding: '0.9rem 1.1rem',
            borderRadius: '14px',
            backgroundColor: 'rgba(13, 148, 136, 0.09)',
            border: '1px solid rgba(13, 148, 136, 0.28)',
            color: '#0F766E',
            marginBottom: '1.15rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.55rem',
            fontSize: '0.86rem',
          }}
        >
          <CheckCircle2 size={17} />
          <span>{feedback}</span>
        </div>
      )}

      {loading ? (
        <div className="higea-card" style={{ padding: '2.8rem', textAlign: 'center', color: '#64748B', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.55rem' }}>
          <ShieldCheck size={28} color="#0D9488" />
          <span>Cargando panel ejecutivo de Clínica Higea...</span>
        </div>
      ) : activeTab === 'command' ? (
        <AdminCommandCenter
          user={user}
          dashboard={dashboard}
          patients={patients}
          users={users}
          appointments={appointments}
          patientAlerts={patientAlerts}
          systemHealth={systemHealth}
          onSelectTab={setActiveTab}
          onOpenAdmitPatient={() => setAdmitModalOpen(true)}
        />
      ) : activeTab === 'digital_twin' ? (
        <AdminClinicDigitalTwin3D
          dashboard={dashboard}
          patients={patients}
          users={users}
          appointments={appointments}
          patientAlerts={patientAlerts}
          onSelectTab={setActiveTab}
        />
      ) : activeTab === 'finance_health' ? (
        <AdminFinanceHealthPanel
          user={user}
          dashboard={dashboard}
          patients={patients}
          appointments={appointments}
          aiRuns={aiRuns}
          systemHealth={systemHealth}
          onRefreshHealth={refreshHealthOnly}
          refreshingHealth={refreshingHealth}
        />
      ) : activeTab === 'patients' ? (
        <DoctorPatientsPanel
          patients={patients}
          doctorSpecialty="Gerencia General"
          allowReceptionActions
          onDataChanged={() => loadAll(true)}
        />
      ) : activeTab === 'users' ? (
        <AdminUsersDirectoryPanel
          users={users}
          patients={patients}
          onDataChanged={() => loadAll(true)}
          onFeedback={showToast}
        />
      ) : activeTab === 'appointments' ? (
        <AdminAppointmentsPanel
          appointments={appointments}
          onDataChanged={() => loadAll(true)}
          onFeedback={showToast}
        />
      ) : (
        <AdminGovernanceAiPanel
          tenants={tenants}
          apiKeys={apiKeys}
          aiRuns={aiRuns}
          aiAnalytics={aiAnalytics}
          onDataChanged={() => loadAll(true)}
          onFeedback={showToast}
        />
      )}

      <AddRegisteredPatientModal
        open={admitModalOpen}
        defaultArea="Medicina General"
        editingPatient={null}
        onClose={() => setAdmitModalOpen(false)}
        onAssigned={(msg) => {
          setAdmitModalOpen(false);
          showToast(msg || 'Paciente admitido y asignado correctamente.');
          loadAll(true);
        }}
      />
    </DashboardShell>
  );
}
