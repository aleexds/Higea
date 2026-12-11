import React, { useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Search,
  Stethoscope,
  Video,
  XCircle,
} from 'lucide-react';
import { adminApi } from '../../services/adminApi';

const STATUS_META = {
  scheduled: { label: 'Programada', bg: 'rgba(2, 132, 199, 0.12)', color: '#0369A1' },
  confirmed: { label: 'Confirmada', bg: 'rgba(13, 148, 136, 0.12)', color: '#0F766E' },
  completed: { label: 'Completada', bg: 'rgba(5, 150, 105, 0.14)', color: '#047857' },
  cancelled: { label: 'Cancelada', bg: 'rgba(239, 68, 68, 0.12)', color: '#B91C1C' },
};

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-CR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminAppointmentsPanel({
  appointments = [],
  onDataChanged,
  onFeedback,
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return appointments.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        String(a.patient?.user?.full_name || '').toLowerCase().includes(q) ||
        String(a.doctor?.full_name || '').toLowerCase().includes(q) ||
        String(a.doctor?.specialty || '').toLowerCase().includes(q) ||
        String(a.medical_area || '').toLowerCase().includes(q) ||
        String(a.reason || '').toLowerCase().includes(q)
      );
    });
  }, [appointments, statusFilter, search]);

  const handleUpdate = async (id, payload, msg) => {
    setBusyId(id);
    try {
      await adminApi.updateAppointmentStatus(id, payload);
      onFeedback?.(msg);
      await onDataChanged?.();
    } catch {
      // ignore
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem' }}>
      <div className="higea-card" style={{ padding: '1.15rem 1.25rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '420px' }}>
          <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar cita por paciente, doctor, área o motivo..."
            className="higea-input"
            style={{ paddingLeft: '2.4rem', fontSize: '0.84rem' }}
          />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
          {[
            { id: 'all', label: `Todas (${appointments.length})` },
            { id: 'scheduled', label: 'Programadas' },
            { id: 'confirmed', label: 'Confirmadas' },
            { id: 'completed', label: 'Completadas' },
            { id: 'cancelled', label: 'Canceladas' },
          ].map((f) => {
            const active = statusFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                style={{
                  border: active ? '1px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.1)',
                  backgroundColor: active ? '#F0FDFA' : '#FFFFFF',
                  color: active ? '#0F766E' : '#475569',
                  borderRadius: '999px',
                  padding: '0.32rem 0.78rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="higea-card" style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.68rem' }}>
        {filtered.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B', fontSize: '0.86rem' }}>
            No hay citas registradas para este filtro.
          </div>
        ) : (
          filtered.map((a) => {
            const meta = STATUS_META[a.status] || STATUS_META.scheduled;
            return (
              <div
                key={a.id}
                style={{
                  padding: '0.95rem 1.05rem',
                  borderRadius: '15px',
                  backgroundColor: '#F8FAFC',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                }}
              >
                <div style={{ flex: '1 1 280px', minWidth: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <strong style={{ fontSize: '0.92rem', color: '#0F172A' }}>
                      {a.patient?.user?.full_name || 'Paciente'}
                    </strong>
                    <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '0.14rem 0.52rem', borderRadius: '999px', backgroundColor: meta.bg, color: meta.color }}>
                      {meta.label}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.24rem', fontSize: '0.69rem', fontWeight: 600, color: '#475569' }}>
                      {a.modality === 'telehealth' ? <Video size={12} color="#0D9488" /> : <Building2 size={12} color="#0D9488" />}
                      {a.modality === 'telehealth' ? 'Teleconsulta' : 'Presencial'}
                    </span>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.8rem', marginTop: '0.25rem', fontSize: '0.77rem', color: '#475569' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.26rem' }}>
                      <Clock size={12} color="#0D9488" /> {formatDateTime(a.scheduled_at)}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.26rem', color: '#0F766E', fontWeight: 600 }}>
                      <Stethoscope size={12} /> {a.doctor?.full_name || 'Especialista'} · {a.medical_area || a.doctor?.specialty || 'General'}
                    </span>
                  </div>

                  {a.reason && (
                    <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '0.2rem' }}>
                      Motivo: {a.reason}
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                  {a.status === 'scheduled' && (
                    <button
                      type="button"
                      disabled={busyId === a.id}
                      onClick={() => handleUpdate(a.id, { status: 'confirmed' }, 'Cita confirmada por gerencia.')}
                      className="btn-ghost-light"
                      style={{ padding: '0.38rem 0.7rem', fontSize: '0.74rem', color: '#0F766E' }}
                    >
                      <CheckCircle2 size={13} /> Confirmar
                    </button>
                  )}
                  {(a.status === 'scheduled' || a.status === 'confirmed') && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === a.id}
                        onClick={() => handleUpdate(a.id, { status: 'completed', attendance_status: 'present' }, 'Cita marcada como completada.')}
                        className="btn-ghost-light"
                        style={{ padding: '0.38rem 0.7rem', fontSize: '0.74rem' }}
                      >
                        <Calendar size={13} /> Completar
                      </button>
                      <button
                        type="button"
                        disabled={busyId === a.id}
                        onClick={() => handleUpdate(a.id, { status: 'cancelled' }, 'Cita cancelada por gerencia.')}
                        className="btn-ghost-light"
                        style={{ padding: '0.38rem 0.7rem', fontSize: '0.74rem', color: '#B91C1C', borderColor: 'rgba(239, 68, 68, 0.24)' }}
                      >
                        <XCircle size={13} /> Cancelar
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
