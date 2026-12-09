import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  UserPlus,
  X,
  Building2,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  UserCheck,
} from 'lucide-react';
import { clinicalApi } from '../../services/clinicalApi';

const CLINICAL_AREAS = [
  'Odontología y Rehabilitación Oral',
  'Ortodoncia',
  'Imágenes Médicas',
  'Fisioterapia y Rehabilitación Funcional',
  'Nutrición Clínica y Metabolismo',
  'Radiología',
  'Periodoncia',
  'Endodoncia',
  'Cirugía Maxilofacial',
  'Medicina General',
  'Medicina Interna',
  'Cardiología',
  'Pediatría',
  'Dermatología',
  'Otra área...',
];

const BLOOD_TYPES = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

function normalizeAreaKey(v) {
  return String(v || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export default function AddRegisteredPatientModal({
  open,
  onClose,
  doctorSpecialty = '',
  doctors = [],
  preselectedPatient = null,
  onAssigned,
}) {
  const defaultArea = useMemo(() => {
    if (doctorSpecialty && CLINICAL_AREAS.includes(doctorSpecialty)) return doctorSpecialty;
    if (/fisioterap|rehabilitaci[oó]n\s+(?:f[ií]sica|funcional)|kinesiol/i.test(doctorSpecialty || '')) return 'Fisioterapia y Rehabilitación Funcional';
    if (/im[aá]genes|radiolog|ultrasonid|rayos\s*x/i.test(doctorSpecialty || '')) return 'Imágenes Médicas';
    if (/odontolog|ortodon|dent/i.test(doctorSpecialty || '')) return 'Odontología y Rehabilitación Oral';
    return doctorSpecialty || 'Odontología y Rehabilitación Oral';
  }, [doctorSpecialty]);

  const [query, setQuery] = useState('');
  const [candidates, setCandidates] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);

  const [areaChoice, setAreaChoice] = useState(defaultArea);
  const [customArea, setCustomArea] = useState('');
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [form, setForm] = useState({
    date_of_birth: '',
    gender: 'unspecified',
    blood_type: '',
    clinical_status: 'stable',
    phone: '',
    insurance_info: '',
    emergency_contact: '',
    allergies: '',
    chronic_conditions: '',
  });
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const populateFromCandidate = (cand) => {
    setSelectedUser(cand);
    setForm({
      date_of_birth: cand.date_of_birth || '',
      gender: cand.gender || 'unspecified',
      blood_type: cand.blood_type || '',
      clinical_status: cand.clinical_status || 'stable',
      phone: cand.phone || '',
      insurance_info: cand.insurance_info || '',
      emergency_contact: cand.emergency_contact || '',
      allergies: cand.allergies || '',
      chronic_conditions: cand.chronic_conditions || '',
    });
    setErrorMsg('');
  };

  useEffect(() => {
    if (!open) return;
    setErrorMsg('');
    setAreaChoice(CLINICAL_AREAS.includes(defaultArea) ? defaultArea : 'Otra área...');
    setCustomArea(CLINICAL_AREAS.includes(defaultArea) ? '' : defaultArea);

    if (preselectedPatient) {
      populateFromCandidate({
        user_id: preselectedPatient.user?.id || preselectedPatient.user_id,
        full_name: preselectedPatient.user?.full_name || 'Paciente',
        cedula: preselectedPatient.user?.cedula || '',
        email: preselectedPatient.user?.email || '',
        phone: preselectedPatient.user?.phone || '',
        patient_id: preselectedPatient.id,
        medical_record_number: preselectedPatient.medical_record_number || '',
        date_of_birth: preselectedPatient.date_of_birth || '',
        gender: preselectedPatient.gender || 'unspecified',
        blood_type: preselectedPatient.blood_type || '',
        allergies: preselectedPatient.allergies || '',
        chronic_conditions: preselectedPatient.chronic_conditions || '',
        clinical_status: preselectedPatient.clinical_status || 'stable',
        insurance_info: preselectedPatient.insurance_info || '',
        emergency_contact: preselectedPatient.emergency_contact || '',
        assigned_areas: Array.isArray(preselectedPatient.assigned_areas) ? preselectedPatient.assigned_areas : [],
        already_assigned_to_me: true,
      });
    } else {
      setSelectedUser(null);
      setQuery('');
    }
  }, [open, preselectedPatient, defaultArea]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await clinicalApi.lookupRegisteredPatients(query);
        if (active) setCandidates(Array.isArray(res?.data) ? res.data : []);
      } catch (err) {
        if (active) setErrorMsg(err?.message || 'No se pudieron consultar los usuarios registrados.');
      } finally {
        if (active) setSearching(false);
      }
    }, 220);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [open, query]);

  if (!open) return null;

  const effectiveArea = areaChoice === 'Otra área...' ? customArea.trim() : areaChoice;
  const currentAreas = selectedUser?.assigned_areas || [];
  const previewAreas = (() => {
    if (!effectiveArea) return currentAreas;
    const exists = currentAreas.some((a) => normalizeAreaKey(a) === normalizeAreaKey(effectiveArea));
    return exists ? currentAreas : [...currentAreas, effectiveArea];
  })();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedUser) {
      setErrorMsg('Primero selecciona un paciente registrado en la lista.');
      return;
    }
    if (!effectiveArea || effectiveArea.length < 2) {
      setErrorMsg('Indica el área clínica donde se agregará este paciente.');
      return;
    }
    if (!form.date_of_birth) {
      setErrorMsg('Ingresa la fecha de nacimiento del paciente.');
      return;
    }
    if (!form.blood_type) {
      setErrorMsg('Selecciona el tipo de sangre del paciente.');
      return;
    }
    if (!form.emergency_contact.trim()) {
      setErrorMsg('Ingresa un contacto de emergencia para el expediente.');
      return;
    }

    setSaving(true);
    setErrorMsg('');
    try {
      const res = await clinicalApi.assignRegisteredPatient({
        user_id: Number(selectedUser.user_id),
        doctor_id: selectedDoctorId ? Number(selectedDoctorId) : undefined,
        area: effectiveArea,
        date_of_birth: form.date_of_birth,
        gender: form.gender,
        blood_type: form.blood_type,
        clinical_status: form.clinical_status,
        phone: form.phone.trim() || undefined,
        insurance_info: form.insurance_info.trim() || 'CCSS / Particular',
        emergency_contact: form.emergency_contact.trim(),
        allergies: form.allergies.trim() || 'Ninguna',
        chronic_conditions: form.chronic_conditions.trim() || 'Ninguna',
      });
      onAssigned?.(res?.data, res?.message);
      onClose?.();
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo asignar el paciente.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Añadir paciente registrado"
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 120,
        backgroundColor: 'rgba(15, 23, 42, 0.62)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
      }}
    >
      <div
        className="higea-card-swap"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '780px',
          maxHeight: '90dvh',
          overflowY: 'auto',
          borderRadius: '24px',
          backgroundColor: '#FFFFFF',
          border: '1px solid rgba(15, 23, 42, 0.1)',
          boxShadow: '0 30px 70px -20px rgba(15, 23, 42, 0.45)',
          padding: '1.5rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.15rem',
        }}
      >
        {/* Cabecera */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem' }}>
          <div>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#0D9488' }}>
              Vinculación de Paciente y Área Clínica
            </span>
            <h2 style={{ margin: '0.15rem 0 0', fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '1.35rem', color: '#0F172A' }}>
              {preselectedPatient ? 'Agregar Área Clínica y Actualizar Datos' : 'Añadir Paciente Registrado'}
            </h2>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#64748B' }}>
              Los usuarios nuevos se registran sin área asignada. Al añadirlo aquí, se guarda su área clínica en la base de datos (acumulando nuevas áreas sin borrar las anteriores).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            style={{
              width: '36px',
              height: '36px',
              borderRadius: '50%',
              border: '1px solid rgba(15, 23, 42, 0.12)',
              backgroundColor: '#F8FAFC',
              color: '#475569',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <X size={17} />
          </button>
        </div>

        {errorMsg && (
          <div
            role="alert"
            style={{
              padding: '0.8rem 1rem',
              borderRadius: '13px',
              backgroundColor: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              color: '#B91C1C',
              fontSize: '0.84rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
            }}
          >
            <AlertCircle size={16} style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Paso 1: Buscar y elegir usuario registrado */}
        {!preselectedPatient && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 600, color: '#0F172A' }}>
              1. Busca el usuario ya registrado en Higea (por cédula, nombre o correo)
            </label>
            <div style={{ position: 'relative' }}>
              <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ej. 1-1425-0892 o nombre del paciente registrado..."
                className="higea-input"
                style={{ paddingLeft: '2.4rem', fontSize: '0.86rem' }}
              />
            </div>

            <div
              style={{
                maxHeight: '190px',
                overflowY: 'auto',
                borderRadius: '14px',
                border: '1px solid rgba(15, 23, 42, 0.09)',
                backgroundColor: '#F8FAFC',
                padding: '0.45rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.35rem',
              }}
            >
              {searching ? (
                <div style={{ padding: '1rem', textAlign: 'center', fontSize: '0.82rem', color: '#64748B' }}>
                  Buscando usuarios registrados...
                </div>
              ) : candidates.length === 0 ? (
                <div style={{ padding: '1rem', textAlign: 'center', fontSize: '0.82rem', color: '#64748B' }}>
                  No se encontraron cuentas de paciente registradas con ese criterio.
                </div>
              ) : (
                candidates.map((c) => {
                  const isSel = selectedUser?.user_id === c.user_id;
                  return (
                    <button
                      key={c.user_id}
                      type="button"
                      onClick={() => populateFromCandidate(c)}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '0.7rem 0.85rem',
                        borderRadius: '11px',
                        border: isSel ? '1.5px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.07)',
                        backgroundColor: isSel ? 'rgba(13, 148, 136, 0.08)' : '#FFFFFF',
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.5rem',
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '0.86rem', fontWeight: 600, color: '#0F172A' }}>
                          {c.full_name}
                        </div>
                        <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                          Céd. {c.cedula || '—'} {c.email ? `· ${c.email}` : ''} {c.medical_record_number ? `· ${c.medical_record_number}` : ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem', alignItems: 'center' }}>
                        {c.assigned_areas?.length > 0 ? (
                          c.assigned_areas.map((a) => (
                            <span
                              key={a}
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 600,
                                padding: '0.16rem 0.5rem',
                                borderRadius: '999px',
                                backgroundColor: 'rgba(13, 148, 136, 0.12)',
                                color: '#0F766E',
                              }}
                            >
                              {a}
                            </span>
                          ))
                        ) : (
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 600,
                              padding: '0.16rem 0.5rem',
                              borderRadius: '999px',
                              backgroundColor: 'rgba(100, 116, 139, 0.12)',
                              color: '#475569',
                            }}
                          >
                            Sin área asignada
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Paso 2: Área clínica + Todos los datos clínicos del paciente */}
        {selectedUser && (
          <form onSubmit={handleSubmit} className="higea-card-swap" style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
            <div
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '14px',
                backgroundColor: 'rgba(13, 148, 136, 0.06)',
                border: '1px solid rgba(13, 148, 136, 0.22)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.35rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.86rem', fontWeight: 600, color: '#0F172A' }}>
                <UserCheck size={16} color="#0D9488" />
                <span>{selectedUser.full_name}</span>
                <span style={{ fontSize: '0.76rem', color: '#475569', fontWeight: 500 }}>
                  (Céd. {selectedUser.cedula || '—'})
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', color: '#0F766E' }}>
                <Building2 size={14} />
                <span>Áreas actuales:</span>
                <strong>{currentAreas.length > 0 ? currentAreas.join(', ') : 'Ninguna (recién registrado)'}</strong>
                <ArrowRight size={13} />
                <span>Quedará en BD:</span>
                <strong style={{ color: '#0F172A' }}>{previewAreas.join(', ') || '—'}</strong>
              </div>
            </div>

            {/* Selección de área clínica */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                  Área clínica a asignar *
                </label>
                <select
                  className="higea-input"
                  value={areaChoice}
                  onChange={(e) => setAreaChoice(e.target.value)}
                  required
                >
                  {CLINICAL_AREAS.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              {areaChoice === 'Otra área...' && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                    Nombre de la nueva área *
                  </label>
                  <input
                    type="text"
                    className="higea-input"
                    value={customArea}
                    onChange={(e) => setCustomArea(e.target.value)}
                    placeholder="Ej. Rehabilitación Oral, Neurología..."
                    required
                  />
                </div>
              )}

              {doctors.length > 0 && (
                <div>
                  <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                    Especialista asignado
                  </label>
                  <select
                    className="higea-input"
                    value={selectedDoctorId}
                    onChange={(e) => setSelectedDoctorId(e.target.value)}
                  >
                    <option value="">Automático según el área clínica</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.full_name} {d.specialty ? `(${d.specialty})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                  Estado clínico *
                </label>
                <select
                  className="higea-input"
                  value={form.clinical_status}
                  onChange={(e) => setForm({ ...form, clinical_status: e.target.value })}
                  required
                >
                  <option value="stable">Estable</option>
                  <option value="observation">En observación</option>
                  <option value="critical">Prioritario / Crítico</option>
                </select>
              </div>
            </div>

            {/* Datos demográficos y médicos obligatorios */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                  Fecha de nacimiento *
                </label>
                <input
                  type="date"
                  className="higea-input"
                  value={form.date_of_birth}
                  onChange={(e) => setForm({ ...form, date_of_birth: e.target.value })}
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                  Sexo / Género *
                </label>
                <select
                  className="higea-input"
                  value={form.gender}
                  onChange={(e) => setForm({ ...form, gender: e.target.value })}
                  required
                >
                  <option value="M">Masculino</option>
                  <option value="F">Femenino</option>
                  <option value="other">Otro</option>
                  <option value="unspecified">Prefiere no indicar</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                  Tipo de sangre *
                </label>
                <select
                  className="higea-input"
                  value={form.blood_type}
                  onChange={(e) => setForm({ ...form, blood_type: e.target.value })}
                  required
                >
                  <option value="">Seleccionar...</option>
                  {BLOOD_TYPES.map((bt) => (
                    <option key={bt} value={bt}>
                      {bt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                  Teléfono
                </label>
                <input
                  type="tel"
                  className="higea-input"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="+506 8888-0000"
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#B91C1C', marginBottom: '0.3rem' }}>
                  Alergias conocidas *
                </label>
                <input
                  type="text"
                  className="higea-input"
                  value={form.allergies}
                  onChange={(e) => setForm({ ...form, allergies: e.target.value })}
                  placeholder="Ej. Alergia a sulfas (urticaria), Penicilina, o Ninguna"
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                  Condiciones crónicas / Antecedentes *
                </label>
                <input
                  type="text"
                  className="higea-input"
                  value={form.chronic_conditions}
                  onChange={(e) => setForm({ ...form, chronic_conditions: e.target.value })}
                  placeholder="Ej. Hipertensión controlada, Diabetes Tipo 2, o Ninguna"
                  required
                />
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.75rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                  Seguro médico *
                </label>
                <input
                  type="text"
                  className="higea-input"
                  value={form.insurance_info}
                  onChange={(e) => setForm({ ...form, insurance_info: e.target.value })}
                  placeholder="Ej. CCSS / INS / Seguro Privado Higea"
                  required
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#0F172A', marginBottom: '0.3rem' }}>
                  Contacto de emergencia *
                </label>
                <input
                  type="text"
                  className="higea-input"
                  value={form.emergency_contact}
                  onChange={(e) => setForm({ ...form, emergency_contact: e.target.value })}
                  placeholder="Ej. María Rojas (Esposa) +506 8888-9999"
                  required
                />
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', paddingTop: '0.4rem' }}>
              <button type="button" onClick={onClose} className="btn-ghost-light" style={{ padding: '0.62rem 1.15rem' }}>
                Cancelar
              </button>
              <button type="submit" disabled={saving} className="btn-primary" style={{ padding: '0.62rem 1.3rem' }}>
                {saving ? (
                  'Guardando en BD...'
                ) : (
                  <>
                    <CheckCircle2 size={16} />
                    {preselectedPatient ? `Guardar área (${effectiveArea})` : `Añadir paciente a ${effectiveArea}`}
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
