import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  UserPlus,
  Building2,
  Search,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Users,
  Stethoscope,
  ShieldCheck,
  Plus,
} from 'lucide-react';
import DashboardShell from '../components/DashboardShell';
import AddRegisteredPatientModal from '../components/doctor/AddRegisteredPatientModal';
import { clinicalApi } from '../services/clinicalApi';

const STATUS_BADGE = {
  stable: { label: 'Estable', bg: 'rgba(13, 148, 136, 0.12)', color: '#0F766E' },
  observation: { label: 'En observación', bg: 'rgba(245, 158, 11, 0.16)', color: '#B45309' },
  critical: { label: 'Prioritario', bg: 'rgba(239, 68, 68, 0.14)', color: '#B91C1C' },
};

export default function AdminClinicPage() {
  const [activeTab, setActiveTab] = useState('reception');
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [search, setSearch] = useState('');
  const [areaFilter, setAreaFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPatient, setEditingPatient] = useState(null);

  const loadAll = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMsg('');
    try {
      const [patRes, docRes] = await Promise.all([
        clinicalApi.getPatients(),
        clinicalApi.getClinicDoctors(),
      ]);
      setPatients(Array.isArray(patRes?.data) ? patRes.data : []);
      setDoctors(Array.isArray(docRes?.data) ? docRes.data : []);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudieron cargar los datos de recepción clínica.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  const allAreas = useMemo(() => {
    const set = new Set();
    patients.forEach((p) => {
      (p.assigned_areas || []).forEach((a) => set.add(a));
    });
    return Array.from(set).sort();
  }, [patients]);

  const filteredPatients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients.filter((p) => {
      const areas = Array.isArray(p.assigned_areas) ? p.assigned_areas : [];
      if (areaFilter === 'none' && areas.length > 0) return false;
      if (areaFilter !== 'all' && areaFilter !== 'none' && !areas.includes(areaFilter)) return false;
      if (!q) return true;
      const name = (p.user?.full_name || '').toLowerCase();
      const cedula = (p.user?.cedula || '').toLowerCase();
      const mrn = (p.medical_record_number || '').toLowerCase();
      return name.includes(q) || cedula.includes(q) || mrn.includes(q);
    });
  }, [patients, search, areaFilter]);

  const navItems = [
    { id: 'reception', label: 'Recepción y Áreas', icon: UserPlus, badge: patients.length, section: 'Gestión de Clínica' },
    { id: 'specialists', label: 'Especialistas', icon: Stethoscope, badge: doctors.length, section: 'Gestión de Clínica' },
  ];

  const header =
    activeTab === 'specialists'
      ? {
          title: 'Directorio de Especialistas de la Clínica',
          subtitle: 'Médicos y odontólogos activos disponibles para asignación de pacientes por área clínica.',
        }
      : {
          title: 'Recepción y Admisión de Clínica',
          subtitle: 'Admite usuarios registrados, completa sus datos clínicos y asígnalos a áreas (Ortodoncia, Radiología, etc.) sin mezclar recepción con el consultorio.',
        };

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
        <div className="higea-card" style={{ padding: '2.8rem', textAlign: 'center', color: '#64748B' }}>
          Cargando recepción y padrón clínico...
        </div>
      ) : activeTab === 'reception' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
          {/* Métricas rápidas de recepción */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.9rem' }}>
            <div className="higea-card" style={{ padding: '1.1rem' }}>
              <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase' }}>Pacientes en Clínica</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.75rem', color: '#0F172A', marginTop: '0.15rem' }}>{patients.length}</div>
            </div>
            <div className="higea-card" style={{ padding: '1.1rem' }}>
              <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase' }}>Áreas Activas</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.75rem', color: '#0D9488', marginTop: '0.15rem' }}>{allAreas.length}</div>
            </div>
            <div className="higea-card" style={{ padding: '1.1rem' }}>
              <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase' }}>Especialistas Activos</div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.75rem', color: '#0F172A', marginTop: '0.15rem' }}>{doctors.length}</div>
            </div>
            <div className="higea-card" style={{ padding: '1.1rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={() => {
                  setEditingPatient(null);
                  setModalOpen(true);
                }}
                className="btn-primary"
                style={{ width: '100%', justifyContent: 'center', padding: '0.72rem 1rem', fontSize: '0.84rem' }}
              >
                <UserPlus size={16} /> Admitir Paciente Registrado
              </button>
            </div>
          </div>

          {/* Barra de búsqueda y filtro por área */}
          <div className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '420px' }}>
                <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nombre, cédula o expediente..."
                  className="higea-input"
                  style={{ paddingLeft: '2.4rem', fontSize: '0.85rem' }}
                />
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
                <select
                  className="higea-input"
                  style={{ width: 'auto', minWidth: '210px', padding: '0.52rem 0.85rem', fontSize: '0.83rem' }}
                  value={areaFilter}
                  onChange={(e) => setAreaFilter(e.target.value)}
                >
                  <option value="all">Todas las áreas ({patients.length})</option>
                  <option value="none">Sin área asignada</option>
                  {allAreas.map((a) => (
                    <option key={a} value={a}>{a}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Tabla de pacientes y sus áreas */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {filteredPatients.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B', fontSize: '0.88rem' }}>
                  No hay pacientes que coincidan con el filtro actual.
                </div>
              ) : (
                filteredPatients.map((p) => {
                  const badge = STATUS_BADGE[p.clinical_status] || STATUS_BADGE.stable;
                  const areas = Array.isArray(p.assigned_areas) ? p.assigned_areas : [];
                  return (
                    <div
                      key={p.id}
                      style={{
                        padding: '1rem 1.1rem',
                        borderRadius: '15px',
                        backgroundColor: '#F8FAFC',
                        border: '1px solid rgba(15, 23, 42, 0.08)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.85rem',
                      }}
                    >
                      <div style={{ minWidth: '240px', flex: '1 1 300px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '0.94rem', color: '#0F172A' }}>{p.user?.full_name || 'Paciente'}</strong>
                          <span style={{ fontSize: '0.7rem', fontWeight: 600, padding: '0.16rem 0.55rem', borderRadius: '999px', backgroundColor: badge.bg, color: badge.color }}>
                            {badge.label}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.77rem', color: '#475569', marginTop: '0.2rem' }}>
                          {p.medical_record_number} · Céd. {p.user?.cedula || '—'} · Sangre: <strong>{p.blood_type || '—'}</strong>
                          {p.user?.phone ? ` · Tel. ${p.user.phone}` : ''}
                        </div>
                        {p.allergies && (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.73rem', color: '#DC2626', marginTop: '0.28rem', fontWeight: 600 }}>
                            <AlertTriangle size={12} /> Alergia: {p.allergies}
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem', flex: '1 1 240px' }}>
                        {areas.length > 0 ? (
                          areas.map((area) => (
                            <span
                              key={area}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.25rem',
                                fontSize: '0.73rem',
                                fontWeight: 600,
                                padding: '0.22rem 0.62rem',
                                borderRadius: '999px',
                                backgroundColor: 'rgba(13, 148, 136, 0.12)',
                                border: '1px solid rgba(13, 148, 136, 0.26)',
                                color: '#0F766E',
                              }}
                            >
                              <Building2 size={11} /> {area}
                            </span>
                          ))
                        ) : (
                          <span style={{ fontSize: '0.74rem', color: '#94A3B8', fontStyle: 'italic' }}>Sin área asignada</span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingPatient(p);
                          setModalOpen(true);
                        }}
                        className="btn-ghost-light"
                        style={{ padding: '0.46rem 0.85rem', fontSize: '0.77rem', whiteSpace: 'nowrap' }}
                      >
                        <Plus size={13} /> Asignar área / editar datos
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="higea-card" style={{ padding: '1.35rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#0F172A' }}>
            <Users size={18} color="#0D9488" />
            <strong style={{ fontSize: '1rem' }}>Especialistas activos ({doctors.length})</strong>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.85rem' }}>
            {doctors.map((doc) => (
              <div key={doc.id} style={{ padding: '1rem', borderRadius: '15px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)' }}>
                <div style={{ fontWeight: 600, fontSize: '0.93rem', color: '#0F172A' }}>{doc.full_name}</div>
                <div style={{ fontSize: '0.78rem', color: '#0D9488', fontWeight: 600, marginTop: '0.18rem' }}>
                  {doc.specialty || 'Medicina General'}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '0.3rem' }}>{doc.email}</div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.71rem', color: '#0F766E', marginTop: '0.45rem' }}>
                  <ShieldCheck size={12} /> Disponible para derivación automática desde Recepción
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <AddRegisteredPatientModal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingPatient(null);
        }}
        doctors={doctors}
        doctorSpecialty="Ortodoncia"
        preselectedPatient={editingPatient}
        onAssigned={async (data, msg) => {
          setFeedback(
            msg ||
              `Paciente actualizado en Recepción. Áreas activas: ${(data?.assigned_areas || []).join(', ')}.`
          );
          await loadAll(true);
        }}
      />
    </DashboardShell>
  );
}
