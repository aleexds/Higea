import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FileCheck2, Users, Calendar, Sparkles, AlertCircle } from 'lucide-react';
import DashboardShell from '../components/DashboardShell';
import DoctorValidationPanel from '../components/doctor/DoctorValidationPanel';
import DoctorPatientsPanel from '../components/doctor/DoctorPatientsPanel';
import DoctorAppointmentsPanel from '../components/doctor/DoctorAppointmentsPanel';
import DoctorAiConsolePanel from '../components/doctor/DoctorAiConsolePanel';
import { clinicalApi } from '../services/clinicalApi';

const TAB_HEADERS = {
  validation: {
    title: 'Validación y Firma Médica',
    subtitle: 'Revisa los borradores diagnósticos y autoriza su entrega al Portal del Paciente.',
  },
  patients: {
    title: 'Pacientes y Expediente Clínico',
    subtitle: 'Gestiona órdenes, estudios diagnósticos, pre-informes IA y recetas.',
  },
  appointments: {
    title: 'Agenda de Citas',
    subtitle: 'Controla tus consultas presenciales y teleconsultas activas.',
  },
  ai: {
    title: 'Asistentes IA y Protocolos',
    subtitle: 'Consulta guías clínicas citadas, verifica alertas de medicamentos y ejecuta triaje.',
  },
};

export default function DoctorDashboardPage() {
  const [activeTab, setActiveTab] = useState('validation');
  const [patients, setPatients] = useState([]);
  const [reports, setReports] = useState([]);
  const [appointments, setAppointments] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const loadAll = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');

    try {
      const [patientsRes, reportsRes, apptsRes, docsRes] = await Promise.all([
        clinicalApi.getPatients(),
        clinicalApi.getReports(),
        clinicalApi.getAppointments(),
        clinicalApi.getDocuments(),
      ]);
      setPatients(Array.isArray(patientsRes?.data) ? patientsRes.data : []);
      setReports(Array.isArray(reportsRes?.data) ? reportsRes.data : []);
      setAppointments(Array.isArray(apptsRes?.data) ? apptsRes.data : []);
      setDocuments(Array.isArray(docsRes?.data) ? docsRes.data : []);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudieron cargar los datos clínicos.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  const pendingReportsCount = useMemo(
    () => reports.filter((r) => r.status === 'pending_validation').length,
    [reports]
  );

  const navItems = useMemo(
    () => [
      {
        id: 'validation',
        label: 'Validación Médica',
        icon: FileCheck2,
        badge: pendingReportsCount,
        badgeTone: 'amber',
      },
      {
        id: 'patients',
        label: 'Mis Pacientes',
        icon: Users,
        badge: patients.length,
      },
      {
        id: 'appointments',
        label: 'Agenda de Citas',
        icon: Calendar,
        badge: appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed').length,
      },
      {
        id: 'ai',
        label: 'Asistentes IA',
        icon: Sparkles,
      },
    ],
    [pendingReportsCount, patients.length, appointments]
  );

  const header = TAB_HEADERS[activeTab] || TAB_HEADERS.validation;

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
          Cargando panel médico y expedientes...
        </div>
      ) : (
        <>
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
              onDataChanged={() => loadAll(true)}
              onJumpToValidation={() => setActiveTab('validation')}
            />
          )}

          {activeTab === 'appointments' && (
            <DoctorAppointmentsPanel
              appointments={appointments}
              patients={patients}
              onDataChanged={() => loadAll(true)}
            />
          )}

          {activeTab === 'ai' && (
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
