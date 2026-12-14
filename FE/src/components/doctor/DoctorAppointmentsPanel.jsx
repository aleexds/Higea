import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Video,
  Building2,
  Plus,
  CheckCircle2,
  XCircle,
  Trash2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Stethoscope,
} from 'lucide-react';
import { clinicalApi } from '../../services/clinicalApi';

const APPT_STATUS = {
  scheduled: { label: 'Programada', bg: 'rgba(13, 148, 136, 0.12)', color: '#0F766E' },
  confirmed: { label: 'Confirmada', bg: 'rgba(20, 184, 166, 0.18)', color: '#0F766E' },
  completed: { label: 'Completada', bg: 'rgba(15, 23, 42, 0.08)', color: '#334155' },
  cancelled: { label: 'Cancelada', bg: 'rgba(239, 68, 68, 0.12)', color: '#B91C1C' },
  no_show: { label: 'No asistió', bg: 'rgba(245, 158, 11, 0.15)', color: '#B45309' },
};

const WEEKDAYS = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'];

function toLocalDateKey(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-CR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatSelectedDateLabel(dateKey) {
  if (!dateKey) return '';
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const raw = dt.toLocaleDateString('es-CR', { weekday: 'long', day: 'numeric', month: 'long' });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export default function DoctorAppointmentsPanel({ appointments = [], patients = [], onDataChanged }) {
  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDate, setSelectedDate] = useState(''); // '' = todas las fechas
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'completed' | 'cancelled'
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const [showNew, setShowNew] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);
  const [form, setForm] = useState({
    patient_id: patients[0]?.id || '',
    date: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    time: '09:30',
    modality: 'in_person',
    reason: '',
    preparation_notes: '',
  });

  // Conteo de citas por fecha (YYYY-MM-DD) para los puntos del calendario
  const countsByDate = useMemo(() => {
    const map = {};
    appointments.forEach((appt) => {
      const key = toLocalDateKey(appt.scheduled_at);
      if (key) map[key] = (map[key] || 0) + 1;
    });
    return map;
  }, [appointments]);

  // Celdas del mes actual del mini-calendario (semana inicia en Lunes)
  const calendarCells = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();
    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // 0 = Lunes ... 6 = Domingo
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let day = 1; day <= daysInMonth; day++) {
      const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      cells.push({ day, key, count: countsByDate[key] || 0 });
    }
    return cells;
  }, [calMonth, countsByDate]);

  const monthTitle = useMemo(() => {
    const raw = calMonth.toLocaleDateString('es-CR', { month: 'long', year: 'numeric' });
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }, [calMonth]);

  // Citas filtradas por fecha seleccionada + estado
  const pendingRequests = useMemo(
    () =>
      appointments
        .filter((a) => a.status === 'scheduled')
        .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime()),
    [appointments]
  );

  const filteredAppointments = useMemo(() => {
    return appointments.filter((appt) => {
      if (selectedDate && toLocalDateKey(appt.scheduled_at) !== selectedDate) return false;
      if (statusFilter === 'active' && !['scheduled', 'confirmed'].includes(appt.status)) return false;
      if (statusFilter === 'completed' && appt.status !== 'completed') return false;
      if (statusFilter === 'cancelled' && !['cancelled', 'no_show'].includes(appt.status)) return false;
      return true;
    });
  }, [appointments, selectedDate, statusFilter]);

  const handleSelectDate = (key) => {
    setSelectedDate((prev) => (prev === key ? '' : key));
    if (key) {
      setForm((prev) => ({ ...prev, date: key }));
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.patient_id || !form.reason.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await clinicalApi.createAppointment({
        patient_id: Number(form.patient_id),
        scheduled_at: `${form.date}T${form.time}:00`,
        modality: form.modality,
        reason: form.reason.trim(),
        preparation_notes: form.preparation_notes.trim() || undefined,
      });
      setShowNew(false);
      setForm((prev) => ({ ...prev, reason: '', preparation_notes: '' }));
      setFeedback({ type: 'success', text: 'Cita agendada correctamente y visible para el paciente.' });
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo agendar la cita.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatus = async (id, status) => {
    setFeedback(null);
    setConfirmDeleteId(null);
    try {
      await clinicalApi.updateAppointmentStatus(id, status);
      setFeedback({ type: 'success', text: 'Estado de la cita actualizado.' });
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo actualizar la cita.' });
    }
  };

  const handleDelete = async (id) => {
    setDeletingId(id);
    setFeedback(null);
    try {
      await clinicalApi.deleteAppointment(id);
      setConfirmDeleteId(null);
      setFeedback({ type: 'success', text: 'Cita eliminada definitivamente del registro.' });
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo eliminar la cita del registro.' });
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '1.15rem', color: '#0F172A' }}>
            Agenda Clínica ({filteredAppointments.length}
            {selectedDate || statusFilter !== 'all' ? ` de ${appointments.length}` : ''})
          </h2>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.84rem', color: '#64748B' }}>
            Filtra tus citas por fecha desde el calendario, actualiza estados o elimina registros completados.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (selectedDate) setForm((prev) => ({ ...prev, date: selectedDate }));
            setShowNew((prev) => !prev);
          }}
          className="btn-primary"
          style={{ padding: '0.58rem 1.05rem', fontSize: '0.84rem' }}
        >
          <Plus size={16} />
          Agendar nueva cita
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className="higea-card-swap"
          style={{
            padding: '0.85rem 1rem',
            borderRadius: '14px',
            backgroundColor: feedback.type === 'error' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(13, 148, 136, 0.09)',
            border: feedback.type === 'error' ? '1px solid rgba(239, 68, 68, 0.25)' : '1px solid rgba(13, 148, 136, 0.24)',
            color: feedback.type === 'error' ? '#B91C1C' : '#0F766E',
            fontSize: '0.86rem',
          }}
        >
          {feedback.text}
        </div>
      )}

      {/* Bandeja de solicitudes de citas enviadas por pacientes / Teles pendientes de confirmación médica */}
      <div
        className="higea-card"
        style={{
          padding: '1.05rem 1.2rem',
          border:
            pendingRequests.length > 0
              ? '1px solid rgba(217, 119, 6, 0.34)'
              : '1px solid rgba(15, 23, 42, 0.08)',
          backgroundColor: pendingRequests.length > 0 ? 'rgba(254, 243, 199, 0.28)' : '#FFFFFF',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <strong style={{ fontSize: '0.94rem', color: '#0F172A' }}>
              Solicitudes de citas pendientes de confirmación
            </strong>
            <span
              style={{
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '0.18rem 0.58rem',
                borderRadius: '999px',
                backgroundColor: pendingRequests.length > 0 ? '#D97706' : 'rgba(15, 23, 42, 0.08)',
                color: pendingRequests.length > 0 ? '#FFFFFF' : '#475569',
              }}
            >
              {pendingRequests.length}
            </span>
          </div>
          <span style={{ fontSize: '0.77rem', color: '#64748B' }}>
            Las solicitudes enviadas desde la App de pacientes o Teles requieren tu confirmación.
          </span>
        </div>

        {pendingRequests.length === 0 ? (
          <div style={{ fontSize: '0.82rem', color: '#64748B' }}>
            No tienes solicitudes de citas pendientes por confirmar en este momento.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '0.7rem' }}>
            {pendingRequests.map((req) => {
              const dt = new Date(req.scheduled_at);
              const dateLabel = Number.isNaN(dt.getTime())
                ? String(req.scheduled_at || '')
                : dt.toLocaleString('es-CR', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  });
              const patientName = req.patient?.user?.full_name || `Paciente #${req.patient_id}`;
              return (
                <div
                  key={`req-${req.id}`}
                  style={{
                    padding: '0.85rem 0.95rem',
                    borderRadius: '14px',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid rgba(15, 23, 42, 0.09)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <div>
                      <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0F172A' }}>{patientName}</div>
                      <div style={{ fontSize: '0.76rem', color: '#0F766E', fontWeight: 600 }}>{dateLabel}</div>
                    </div>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '0.18rem 0.5rem',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(13, 148, 136, 0.1)',
                        color: '#0F766E',
                      }}
                    >
                      {req.modality === 'telehealth' ? 'Teleconsulta' : 'Presencial'}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.79rem', color: '#475569', lineHeight: 1.4 }}>
                    {req.reason || 'Solicitud de consulta'}
                  </div>
                  <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.15rem' }}>
                    <button
                      type="button"
                      onClick={() => handleStatus(req.id, 'confirmed')}
                      className="btn-primary"
                      style={{ flex: 1, justifyContent: 'center', padding: '0.48rem 0.7rem', fontSize: '0.78rem' }}
                    >
                      Confirmar cita
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatus(req.id, 'cancelled')}
                      className="btn-ghost-light"
                      style={{
                        padding: '0.48rem 0.75rem',
                        fontSize: '0.78rem',
                        color: '#B91C1C',
                        border: '1px solid rgba(185, 28, 28, 0.22)',
                      }}
                    >
                      Rechazar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {showNew && (
        <form onSubmit={handleCreate} className="higea-card higea-card-swap" style={{ padding: '1.35rem', display: 'grid', gap: '0.85rem' }}>
          <strong style={{ fontSize: '0.95rem', color: '#0F172A' }}>Programar cita médica</strong>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '0.7rem' }}>
            <select className="higea-input" value={form.patient_id} onChange={(e) => setForm({ ...form, patient_id: e.target.value })} required>
              <option value="">Selecciona paciente...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.user?.full_name} ({p.medical_record_number})
                </option>
              ))}
            </select>
            <input type="date" className="higea-input" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
            <input type="time" className="higea-input" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} required />
            <select className="higea-input" value={form.modality} onChange={(e) => setForm({ ...form, modality: e.target.value })}>
              <option value="in_person">Presencial</option>
              <option value="telehealth">Teleconsulta</option>
            </select>
          </div>
          <input className="higea-input" placeholder="Motivo de consulta (ej. Control de ortodoncia, ajuste de alineadores o revisión dental)" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} required />
          <input className="higea-input" placeholder="Indicaciones previas opcionales (ej. Traer férula/alineadores y cepillado previo)" value={form.preparation_notes} onChange={(e) => setForm({ ...form, preparation_notes: e.target.value })} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="btn-ghost-light" onClick={() => setShowNew(false)} style={{ padding: '0.52rem 1rem', fontSize: '0.82rem' }}>Cancelar</button>
            <button type="submit" disabled={submitting} className="btn-primary" style={{ padding: '0.52rem 1.1rem', fontSize: '0.82rem' }}>
              {submitting ? 'Agendando...' : 'Guardar cita'}
            </button>
          </div>
        </form>
      )}

      {/* Layout principal: Mini-Calendario de filtro a la izquierda + Tarjetas de citas a la derecha */}
      <div className="higea-agenda-layout">
        {/* Mini-Calendario interactivo Higea */}
        <aside className="higea-card" style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
            <button
              type="button"
              aria-label="Mes anterior"
              onClick={() => setCalMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))}
              className="btn-ghost-light"
              style={{ padding: '0.36rem', borderRadius: '9px' }}
            >
              <ChevronLeft size={15} />
            </button>
            <strong style={{ fontSize: '0.88rem', color: '#0F172A', fontFamily: 'var(--font-display)' }}>
              {monthTitle}
            </strong>
            <button
              type="button"
              aria-label="Mes siguiente"
              onClick={() => setCalMonth((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))}
              className="btn-ghost-light"
              style={{ padding: '0.36rem', borderRadius: '9px' }}
            >
              <ChevronRight size={15} />
            </button>
          </div>

          {/* Encabezado días */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '0.2rem', textAlign: 'center' }}>
            {WEEKDAYS.map((wd) => (
              <div key={wd} style={{ fontSize: '0.67rem', fontWeight: 700, color: '#64748B', paddingBottom: '0.25rem' }}>
                {wd}
              </div>
            ))}

            {calendarCells.map((cell, idx) => {
              if (!cell) return <div key={`empty-${idx}`} />;
              const isSelected = selectedDate === cell.key;
              const isToday = todayKey === cell.key;
              const hasAppts = cell.count > 0;
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => handleSelectDate(cell.key)}
                  title={hasAppts ? `${cell.count} cita(s) el ${cell.key}` : `Filtrar ${cell.key}`}
                  style={{
                    position: 'relative',
                    height: '35px',
                    borderRadius: '10px',
                    border: isSelected
                      ? '1px solid #0D9488'
                      : isToday
                        ? '1px solid rgba(13, 148, 136, 0.45)'
                        : '1px solid transparent',
                    background: isSelected
                      ? 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)'
                      : hasAppts
                        ? 'rgba(13, 148, 136, 0.09)'
                        : 'transparent',
                    color: isSelected ? '#FFFFFF' : hasAppts ? '#0F766E' : '#334155',
                    fontSize: '0.77rem',
                    fontWeight: isSelected || hasAppts || isToday ? 700 : 500,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '1px',
                    transition: 'background 160ms ease, transform 140ms ease',
                  }}
                >
                  <span className="higea-tabular" style={{ lineHeight: 1 }}>{cell.day}</span>
                  {hasAppts && (
                    <span
                      style={{
                        width: '4.5px',
                        height: '4.5px',
                        borderRadius: '999px',
                        backgroundColor: isSelected ? '#FFFFFF' : '#0D9488',
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Botones rápidos de fecha */}
          <div style={{ display: 'flex', gap: '0.45rem', paddingTop: '0.55rem', borderTop: '1px solid rgba(13, 148, 136, 0.12)' }}>
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                setCalMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                setSelectedDate(todayKey);
              }}
              className="btn-ghost-light"
              style={{ flex: 1, padding: '0.42rem 0.6rem', fontSize: '0.74rem' }}
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => {
                setSelectedDate('');
                setStatusFilter('all');
              }}
              className={selectedDate ? 'btn-primary' : 'btn-ghost-light'}
              style={{ flex: 1, padding: '0.42rem 0.6rem', fontSize: '0.74rem' }}
            >
              <RotateCcw size={12} /> Todas
            </button>
          </div>

          <div style={{ fontSize: '0.71rem', color: '#64748B', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '999px', backgroundColor: '#0D9488', display: 'inline-block' }} />
            Los días marcados indican citas registradas.
          </div>
        </aside>

        {/* Columna derecha: filtros de estado + tarjetas de citas */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem', minWidth: 0 }}>
          {/* Tira de filtros de estado y etiqueta de fecha activa */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {[
                { id: 'all', label: 'Todas' },
                { id: 'active', label: 'Activas' },
                { id: 'completed', label: 'Completadas' },
                { id: 'cancelled', label: 'Canceladas' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={statusFilter === tab.id ? 'btn-primary' : 'btn-ghost-light'}
                  style={{ padding: '0.38rem 0.82rem', fontSize: '0.76rem', borderRadius: '10px' }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {selectedDate && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  fontSize: '0.76rem',
                  fontWeight: 600,
                  color: '#0F766E',
                  backgroundColor: '#F4FAF9',
                  border: '1px solid rgba(13, 148, 136, 0.22)',
                  padding: '0.32rem 0.7rem',
                  borderRadius: '10px',
                }}
              >
                <Calendar size={13} color="#0D9488" />
                <span>{formatSelectedDateLabel(selectedDate)}</span>
                <button
                  type="button"
                  onClick={() => setSelectedDate('')}
                  aria-label="Quitar filtro de fecha"
                  style={{ border: 'none', background: 'none', color: '#0D9488', padding: 0, display: 'inline-flex' }}
                >
                  <XCircle size={14} />
                </button>
              </div>
            )}
          </div>

          {/* Grid de citas */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
            {filteredAppointments.length === 0 ? (
              <div className="higea-card" style={{ padding: '2.2rem', textAlign: 'center', color: '#64748B', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.65rem' }}>
                <Calendar size={26} color="#0D9488" />
                <div style={{ fontSize: '0.92rem', fontWeight: 600, color: '#0F172A' }}>
                  {selectedDate
                    ? `No hay citas para el ${formatSelectedDateLabel(selectedDate)}`
                    : 'No hay citas con el filtro seleccionado'}
                </div>
                {(selectedDate || statusFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDate('');
                      setStatusFilter('all');
                    }}
                    className="btn-ghost-light"
                    style={{ padding: '0.44rem 0.9rem', fontSize: '0.78rem' }}
                  >
                    Mostrar todas las citas ({appointments.length})
                  </button>
                )}
              </div>
            ) : (
              filteredAppointments.map((appt) => {
                const st = APPT_STATUS[appt.status] || APPT_STATUS.scheduled;
                const isTele = appt.modality === 'telehealth';
                const isActive = appt.status === 'scheduled' || appt.status === 'confirmed';
                const isConfirming = confirmDeleteId === appt.id;
                const isGeneralMedReferral = /primer\s+control\s+medicina\s+general/i.test(
                  `${appt.reason || ''} ${appt.preparation_notes || ''}`
                );

                return (
                  <div key={appt.id} className="higea-card" style={{ padding: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', fontWeight: 600, color: '#0D9488' }}>
                        {isTele ? <Video size={14} /> : <Building2 size={14} />}
                        {isTele ? 'Teleconsulta' : 'Presencial'}
                        {appt.medical_area ? ` · ${appt.medical_area}` : ''}
                      </span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {isGeneralMedReferral && (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.28rem',
                              fontSize: '0.67rem',
                              fontWeight: 700,
                              padding: '0.18rem 0.55rem',
                              borderRadius: '999px',
                              backgroundColor: 'rgba(13, 148, 136, 0.14)',
                              color: '#0F766E',
                            }}
                          >
                            <Stethoscope size={11} />
                            Primer control medicina general
                          </span>
                        )}
                        <span style={{ fontSize: '0.7rem', fontWeight: 600, padding: '0.2rem 0.58rem', borderRadius: '999px', backgroundColor: st.bg, color: st.color }}>
                          {appt.attendance_status === 'present' ? 'Presente' : appt.attendance_status === 'absent' ? 'Ausente' : st.label}
                        </span>
                      </div>
                    </div>

                    <div>
                      <strong style={{ fontSize: '0.96rem', color: '#0F172A' }}>
                        {appt.patient?.user?.full_name || `Paciente #${appt.patient_id}`}
                      </strong>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.83rem', color: '#475569', lineHeight: 1.45 }}>
                        {appt.reason}
                      </p>
                    </div>

                    {appt.preparation_notes && (
                      <div
                        style={{
                          padding: '0.62rem 0.78rem',
                          borderRadius: '10px',
                          backgroundColor: '#F0FDFA',
                          border: '1px solid rgba(13, 148, 136, 0.22)',
                          fontSize: '0.75rem',
                          color: '#1E293B',
                          lineHeight: 1.48,
                          whiteSpace: 'pre-line',
                        }}
                      >
                        {appt.preparation_notes}
                      </div>
                    )}

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.48rem', fontSize: '0.79rem', color: '#64748B' }}>
                      <Calendar size={14} color="#0D9488" />
                      <span className="higea-tabular">{formatDateTime(appt.scheduled_at)}</span>
                      <Clock size={14} style={{ marginLeft: '0.3rem' }} />
                      <span className="higea-tabular">{appt.duration_minutes || 30} min</span>
                    </div>

                    {/* Acciones + Botón Eliminar del registro (disponible siempre, incluso en Completada/Cancelada) */}
                    <div
                      style={{
                        display: 'flex',
                        gap: '0.45rem',
                        alignItems: 'center',
                        marginTop: 'auto',
                        paddingTop: '0.55rem',
                        borderTop: '1px solid rgba(13, 148, 136, 0.1)',
                      }}
                    >
                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            disabled={deletingId === appt.id}
                            onClick={() => handleDelete(appt.id)}
                            style={{
                              flex: 1,
                              border: '1px solid #DC2626',
                              backgroundColor: '#DC2626',
                              color: '#FFFFFF',
                              borderRadius: '10px',
                              padding: '0.44rem 0.65rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '0.35rem',
                            }}
                          >
                            <Trash2 size={13} />
                            {deletingId === appt.id ? 'Eliminando...' : 'Confirmar eliminar'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="btn-ghost-light"
                            style={{ padding: '0.44rem 0.72rem', fontSize: '0.75rem', borderRadius: '10px' }}
                          >
                            Cancelar
                          </button>
                        </>
                      ) : (
                        <>
                          {isActive && appt.status === 'scheduled' && (
                            <button type="button" onClick={() => handleStatus(appt.id, 'confirmed')} className="btn-ghost-light" style={{ flex: 1, padding: '0.42rem 0.55rem', fontSize: '0.75rem', borderRadius: '10px' }}>
                              Confirmar
                            </button>
                          )}
                          {isActive && (
                            <button type="button" onClick={() => handleStatus(appt.id, 'completed')} className="btn-primary" style={{ flex: 1, padding: '0.42rem 0.55rem', fontSize: '0.75rem', borderRadius: '10px' }}>
                              <CheckCircle2 size={13} /> Presente
                            </button>
                          )}
                          {isActive && (
                            <button
                              type="button"
                              onClick={() => handleStatus(appt.id, 'no_show')}
                              title="Marcar paciente como ausente"
                              style={{
                                border: '1px solid rgba(245, 158, 11, 0.38)',
                                backgroundColor: 'rgba(245, 158, 11, 0.1)',
                                color: '#B45309',
                                borderRadius: '10px',
                                padding: '0.42rem 0.58rem',
                                fontSize: '0.74rem',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                            >
                              Ausente
                            </button>
                          )}
                          {isActive && (
                            <button
                              type="button"
                              onClick={() => handleStatus(appt.id, 'cancelled')}
                              title="Cancelar cita"
                              aria-label="Cancelar cita"
                              style={{
                                border: '1px solid rgba(239, 68, 68, 0.28)',
                                backgroundColor: 'rgba(239, 68, 68, 0.06)',
                                color: '#B91C1C',
                                borderRadius: '10px',
                                padding: '0.42rem 0.55rem',
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                            >
                              <XCircle size={14} />
                            </button>
                          )}

                          {(appt.status === 'cancelled' || appt.status === 'no_show') && (
                            <button
                              type="button"
                              onClick={() => handleStatus(appt.id, 'scheduled')}
                              className="btn-primary"
                              style={{ flex: 1, padding: '0.42rem 0.65rem', fontSize: '0.75rem', borderRadius: '10px' }}
                            >
                              <RotateCcw size={13} /> Reactivar cita
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(appt.id)}
                            title="Eliminar cita del registro"
                            aria-label="Eliminar cita del registro"
                            style={{
                              flex: isActive || appt.status === 'cancelled' || appt.status === 'no_show' ? '0 0 auto' : 1,
                              border: '1px solid rgba(239, 68, 68, 0.28)',
                              backgroundColor: 'rgba(239, 68, 68, 0.06)',
                              color: '#B91C1C',
                              borderRadius: '10px',
                              padding: '0.42rem 0.65rem',
                              fontSize: '0.75rem',
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '0.35rem',
                            }}
                          >
                            <Trash2 size={14} />
                            {appt.status === 'completed' && <span>Eliminar del registro</span>}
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
      </div>
    </div>
  );
}
