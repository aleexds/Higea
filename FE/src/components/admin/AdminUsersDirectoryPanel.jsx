import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Link2,
  Mail,
  Phone,
  Plus,
  Search,
  ShieldCheck,
  Stethoscope,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import { adminApi } from '../../services/adminApi';

const ROLE_LABELS = {
  admin: { label: 'Gerente / Admin', bg: 'rgba(124, 58, 237, 0.12)', color: '#6D28D9' },
  doctor: { label: 'Doctor', bg: 'rgba(13, 148, 136, 0.12)', color: '#0F766E' },
  patient: { label: 'Paciente', bg: 'rgba(2, 132, 199, 0.12)', color: '#0369A1' },
  auditor: { label: 'Auditor', bg: 'rgba(217, 119, 6, 0.14)', color: '#B45309' },
};

const ALL_ROLES = ['admin', 'doctor', 'patient', 'auditor'];

export default function AdminUsersDirectoryPanel({
  users = [],
  patients = [],
  onDataChanged,
  onFeedback,
}) {
  const [roleFilter, setRoleFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showAssign, setShowAssign] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const [createForm, setCreateForm] = useState({
    full_name: '',
    email: '',
    password: '',
    cedula: '',
    phone: '',
    specialty: '',
    license_number: '',
    roles: ['doctor'],
  });

  const [editForm, setEditForm] = useState({
    full_name: '',
    email: '',
    cedula: '',
    phone: '',
    specialty: '',
    license_number: '',
    roles: [],
  });

  const [assignForm, setAssignForm] = useState({
    doctor_id: '',
    patient_id: '',
  });

  const doctorsList = useMemo(
    () => users.filter((u) => (u.roles || []).some((r) => r.name === 'doctor') && u.status === 'active'),
    [users]
  );

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const roleNames = (u.roles || []).map((r) => r.name);
      if (roleFilter !== 'all' && !roleNames.includes(roleFilter)) return false;
      if (!q) return true;
      return (
        String(u.full_name || '').toLowerCase().includes(q) ||
        String(u.email || '').toLowerCase().includes(q) ||
        String(u.cedula || '').toLowerCase().includes(q) ||
        String(u.specialty || '').toLowerCase().includes(q)
      );
    });
  }, [users, roleFilter, search]);

  const roleCounts = useMemo(() => {
    const counts = { all: users.length, doctor: 0, patient: 0, admin: 0, auditor: 0 };
    users.forEach((u) => {
      (u.roles || []).forEach((r) => {
        if (counts[r.name] !== undefined) counts[r.name] += 1;
      });
    });
    return counts;
  }, [users]);

  const toggleCreateRole = (r) => {
    setCreateForm((prev) => {
      const exists = prev.roles.includes(r);
      const next = exists ? prev.roles.filter((x) => x !== r) : [...prev.roles, r];
      return { ...prev, roles: next.length ? next : prev.roles };
    });
  };

  const toggleEditRole = (r) => {
    setEditForm((prev) => {
      const exists = prev.roles.includes(r);
      const next = exists ? prev.roles.filter((x) => x !== r) : [...prev.roles, r];
      return { ...prev, roles: next.length ? next : prev.roles };
    });
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setError('');
    setBusyId('create');
    try {
      await adminApi.createUser({
        full_name: createForm.full_name.trim(),
        email: createForm.email.trim(),
        password: createForm.password,
        ...(createForm.cedula.trim() ? { cedula: createForm.cedula.trim() } : {}),
        ...(createForm.phone.trim() ? { phone: createForm.phone.trim() } : {}),
        ...(createForm.specialty.trim() ? { specialty: createForm.specialty.trim() } : {}),
        ...(createForm.license_number.trim() ? { license_number: createForm.license_number.trim() } : {}),
        roles: createForm.roles,
      });
      setCreateForm({
        full_name: '',
        email: '',
        password: '',
        cedula: '',
        phone: '',
        specialty: '',
        license_number: '',
        roles: ['doctor'],
      });
      setShowCreate(false);
      onFeedback?.('Cuenta creada y activada correctamente.');
      await onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'No se pudo crear el usuario. Verifica contraseña segura (8+ caracteres, mayúscula, número y símbolo).');
    } finally {
      setBusyId(null);
    }
  };

  const openEdit = (u) => {
    setEditingUser(u);
    setEditForm({
      full_name: u.full_name || '',
      email: u.email || '',
      cedula: u.cedula || '',
      phone: u.phone || '',
      specialty: u.specialty || '',
      license_number: u.license_number || '',
      roles: (u.roles || []).map((r) => r.name),
    });
    setError('');
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingUser) return;
    setError('');
    setBusyId(`edit-${editingUser.id}`);
    try {
      await adminApi.updateUserProfile(editingUser.id, {
        full_name: editForm.full_name,
        email: editForm.email,
        cedula: editForm.cedula,
        phone: editForm.phone,
        specialty: editForm.specialty,
        license_number: editForm.license_number,
      });
      if (editForm.roles.length > 0) {
        await adminApi.updateUserRoles(editingUser.id, editForm.roles);
      }
      setEditingUser(null);
      onFeedback?.('Perfil y roles actualizados correctamente.');
      await onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'No se pudo actualizar el usuario.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleStatus = async (u) => {
    const nextStatus = u.status === 'active' ? 'inactive' : 'active';
    setBusyId(`status-${u.id}`);
    setError('');
    try {
      await adminApi.updateUserStatus(u.id, nextStatus);
      onFeedback?.(`Usuario ${u.full_name} marcado como ${nextStatus === 'active' ? 'Activo' : 'Inactivo'}.`);
      await onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'No se pudo cambiar el estado del usuario.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAssignDoctor = async (e) => {
    e.preventDefault();
    if (!assignForm.doctor_id || !assignForm.patient_id) return;
    setBusyId('assign');
    setError('');
    try {
      await adminApi.assignDoctorToPatient(assignForm);
      setShowAssign(false);
      setAssignForm({ doctor_id: '', patient_id: '' });
      onFeedback?.('Médico vinculado correctamente al expediente del paciente.');
      await onDataChanged?.();
    } catch (err) {
      setError(err?.message || 'No se pudo vincular el médico con el paciente.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {error && (
        <div style={{ padding: '0.8rem 1rem', borderRadius: '12px', backgroundColor: '#FEF2F2', border: '1px solid rgba(239, 68, 68, 0.25)', color: '#B91C1C', fontSize: '0.84rem' }}>
          {error}
        </div>
      )}

      {/* Barra superior de control de perfiles */}
      <div className="higea-card" style={{ padding: '1.15rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '420px' }}>
            <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar usuario, doctor, correo, cédula o especialidad..."
              className="higea-input"
              style={{ paddingLeft: '2.4rem', fontSize: '0.84rem' }}
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            <button
              type="button"
              onClick={() => {
                setShowAssign((v) => !v);
                setShowCreate(false);
              }}
              className="btn-ghost-light"
              style={{ padding: '0.56rem 0.9rem', fontSize: '0.8rem' }}
            >
              <Link2 size={14} /> Vincular Doctor ↔ Paciente
            </button>
            <button
              type="button"
              onClick={() => {
                setShowCreate((v) => !v);
                setShowAssign(false);
              }}
              className="btn-primary"
              style={{ padding: '0.56rem 0.95rem', fontSize: '0.8rem' }}
            >
              <Plus size={15} /> Nuevo Usuario / Doctor
            </button>
          </div>
        </div>

        {/* Filtros por rol */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
          {[
            { id: 'all', label: `Todos (${roleCounts.all})` },
            { id: 'doctor', label: `Doctores (${roleCounts.doctor})` },
            { id: 'patient', label: `Pacientes (${roleCounts.patient})` },
            { id: 'admin', label: `Gerencia / Admin (${roleCounts.admin})` },
            { id: 'auditor', label: `Auditores (${roleCounts.auditor})` },
          ].map((tab) => {
            const active = roleFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setRoleFilter(tab.id)}
                style={{
                  border: active ? '1px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.1)',
                  backgroundColor: active ? '#F0FDFA' : '#FFFFFF',
                  color: active ? '#0F766E' : '#475569',
                  borderRadius: '999px',
                  padding: '0.32rem 0.78rem',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Formulario crear nuevo usuario / doctor */}
      {showCreate && (
        <form onSubmit={handleCreateUser} className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem', borderColor: 'rgba(13, 148, 136, 0.3)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '0.96rem', color: '#0F172A' }}>Crear nuevo perfil (Doctor, Paciente, Admin o Auditor)</strong>
            <button type="button" onClick={() => setShowCreate(false)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748B' }}>
              <X size={16} />
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem' }}>
            <input required className="higea-input" placeholder="Nombre completo *" value={createForm.full_name} onChange={(e) => setCreateForm((p) => ({ ...p, full_name: e.target.value }))} />
            <input required type="email" className="higea-input" placeholder="Correo electrónico *" value={createForm.email} onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))} />
            <input required type="password" className="higea-input" placeholder="Contraseña segura (Ej: Higea2026!) *" value={createForm.password} onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))} />
            <input className="higea-input" placeholder="Cédula (Ej: 1-1234-5678)" value={createForm.cedula} onChange={(e) => setCreateForm((p) => ({ ...p, cedula: e.target.value }))} />
            <input className="higea-input" placeholder="Teléfono" value={createForm.phone} onChange={(e) => setCreateForm((p) => ({ ...p, phone: e.target.value }))} />
            <input className="higea-input" placeholder="Especialidad (si es doctor)" value={createForm.specialty} onChange={(e) => setCreateForm((p) => ({ ...p, specialty: e.target.value }))} />
            <input className="higea-input" placeholder="Código / Licencia médica" value={createForm.license_number} onChange={(e) => setCreateForm((p) => ({ ...p, license_number: e.target.value }))} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#475569' }}>Roles asignados:</span>
            {ALL_ROLES.map((r) => {
              const active = createForm.roles.includes(r);
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => toggleCreateRole(r)}
                  style={{
                    padding: '0.3rem 0.7rem',
                    borderRadius: '999px',
                    border: active ? '1.5px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.14)',
                    backgroundColor: active ? '#F0FDFA' : '#FFFFFF',
                    color: active ? '#0F766E' : '#475569',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {ROLE_LABELS[r].label}
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" onClick={() => setShowCreate(false)} className="btn-ghost-light" style={{ padding: '0.55rem 0.9rem', fontSize: '0.8rem' }}>
              Cancelar
            </button>
            <button type="submit" disabled={busyId === 'create'} className="btn-primary" style={{ padding: '0.55rem 1.1rem', fontSize: '0.8rem' }}>
              <CheckCircle2 size={15} /> {busyId === 'create' ? 'Creando...' : 'Crear Cuenta'}
            </button>
          </div>
        </form>
      )}

      {/* Formulario vincular Doctor <-> Paciente */}
      {showAssign && (
        <form onSubmit={handleAssignDoctor} className="higea-card" style={{ padding: '1.2rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
          <strong style={{ width: '100%', fontSize: '0.9rem', color: '#0F172A' }}>Vincular Médico Especialista con Paciente</strong>
          <select required className="higea-input" style={{ flex: '1 1 240px' }} value={assignForm.doctor_id} onChange={(e) => setAssignForm((p) => ({ ...p, doctor_id: e.target.value }))}>
            <option value="">Selecciona un médico...</option>
            {doctorsList.map((d) => (
              <option key={d.id} value={d.id}>{d.full_name} {d.specialty ? `(${d.specialty})` : ''}</option>
            ))}
          </select>
          <select required className="higea-input" style={{ flex: '1 1 240px' }} value={assignForm.patient_id} onChange={(e) => setAssignForm((p) => ({ ...p, patient_id: e.target.value }))}>
            <option value="">Selecciona un paciente...</option>
            {patients.map((p) => (
              <option key={p.id} value={p.id}>{p.user?.full_name || 'Paciente'} · {p.medical_record_number}</option>
            ))}
          </select>
          <button type="submit" disabled={busyId === 'assign'} className="btn-primary" style={{ padding: '0.6rem 1.05rem', fontSize: '0.8rem' }}>
            <Link2 size={14} /> {busyId === 'assign' ? 'Vinculando...' : 'Vincular'}
          </button>
        </form>
      )}

      {/* Modal inline de edición de perfil */}
      {editingUser && (
        <form onSubmit={handleSaveEdit} className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem', borderColor: 'rgba(2, 132, 199, 0.35)', backgroundColor: '#F8FAFC' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <strong style={{ fontSize: '0.94rem', color: '#0F172A' }}>Editando perfil: {editingUser.full_name}</strong>
            <button type="button" onClick={() => setEditingUser(null)} style={{ border: 'none', background: 'none', cursor: 'pointer', color: '#64748B' }}>
              <X size={16} />
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.7rem' }}>
            <input required className="higea-input" placeholder="Nombre completo" value={editForm.full_name} onChange={(e) => setEditForm((p) => ({ ...p, full_name: e.target.value }))} />
            <input required type="email" className="higea-input" placeholder="Correo electrónico" value={editForm.email} onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))} />
            <input className="higea-input" placeholder="Cédula" value={editForm.cedula} onChange={(e) => setEditForm((p) => ({ ...p, cedula: e.target.value }))} />
            <input className="higea-input" placeholder="Teléfono" value={editForm.phone} onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))} />
            <input className="higea-input" placeholder="Especialidad" value={editForm.specialty} onChange={(e) => setEditForm((p) => ({ ...p, specialty: e.target.value }))} />
            <input className="higea-input" placeholder="Licencia médica" value={editForm.license_number} onChange={(e) => setEditForm((p) => ({ ...p, license_number: e.target.value }))} />
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
            <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#475569' }}>Roles:</span>
            {ALL_ROLES.map((r) => {
              const active = editForm.roles.includes(r);
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => toggleEditRole(r)}
                  style={{
                    padding: '0.28rem 0.68rem',
                    borderRadius: '999px',
                    border: active ? '1.5px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.14)',
                    backgroundColor: active ? '#F0FDFA' : '#FFFFFF',
                    color: active ? '#0F766E' : '#475569',
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {ROLE_LABELS[r].label}
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" onClick={() => setEditingUser(null)} className="btn-ghost-light" style={{ padding: '0.5rem 0.9rem', fontSize: '0.8rem' }}>Cancelar</button>
            <button type="submit" disabled={Boolean(busyId)} className="btn-primary" style={{ padding: '0.5rem 1.05rem', fontSize: '0.8rem' }}>
              <CheckCircle2 size={14} /> Guardar Cambios
            </button>
          </div>
        </form>
      )}

      {/* Listado de todos los perfiles */}
      <div className="higea-card" style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        {filteredUsers.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B', fontSize: '0.86rem' }}>
            No hay perfiles que coincidan con el filtro actual.
          </div>
        ) : (
          filteredUsers.map((u) => {
            const isActive = u.status === 'active';
            const roleNames = (u.roles || []).map((r) => r.name);
            return (
              <div
                key={u.id}
                style={{
                  padding: '0.95rem 1.05rem',
                  borderRadius: '15px',
                  backgroundColor: isActive ? '#F8FAFC' : '#FEF2F2',
                  border: isActive ? '1px solid rgba(15, 23, 42, 0.07)' : '1px solid rgba(239, 68, 68, 0.22)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                }}
              >
                <div style={{ flex: '1 1 280px', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.92rem', color: '#0F172A' }}>{u.full_name}</strong>
                    {roleNames.map((r) => {
                      const meta = ROLE_LABELS[r] || { label: r, bg: '#E2E8F0', color: '#334155' };
                      return (
                        <span key={r} style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.14rem 0.52rem', borderRadius: '999px', backgroundColor: meta.bg, color: meta.color }}>
                          {meta.label}
                        </span>
                      );
                    })}
                    <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.14rem 0.5rem', borderRadius: '999px', backgroundColor: isActive ? 'rgba(5, 150, 105, 0.12)' : 'rgba(239, 68, 68, 0.14)', color: isActive ? '#047857' : '#B91C1C' }}>
                      {isActive ? 'Activo' : 'Inactivo'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem', marginTop: '0.28rem', fontSize: '0.76rem', color: '#475569' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}><Mail size={12} color="#0D9488" /> {u.email}</span>
                    {u.phone && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}><Phone size={12} color="#0D9488" /> {u.phone}</span>}
                    {u.cedula && <span>Cédula: <strong>{u.cedula}</strong></span>}
                    {u.specialty && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', color: '#0F766E', fontWeight: 600 }}><Stethoscope size={12} /> {u.specialty}</span>}
                    {u.license_number && <span>Lic: {u.license_number}</span>}
                  </div>
                </div>

                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => openEdit(u)}
                    className="btn-ghost-light"
                    style={{ padding: '0.42rem 0.72rem', fontSize: '0.75rem' }}
                  >
                    <Edit3 size={13} /> Editar
                  </button>
                  <button
                    type="button"
                    disabled={busyId === `status-${u.id}`}
                    onClick={() => handleToggleStatus(u)}
                    className="btn-ghost-light"
                    style={{
                      padding: '0.42rem 0.72rem',
                      fontSize: '0.75rem',
                      color: isActive ? '#B91C1C' : '#0F766E',
                      borderColor: isActive ? 'rgba(239, 68, 68, 0.25)' : 'rgba(13, 148, 136, 0.28)',
                    }}
                  >
                    {isActive ? <UserX size={13} /> : <UserCheck size={13} />}
                    {isActive ? 'Desactivar' : 'Activar'}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
