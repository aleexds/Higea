import React, { useState } from 'react';
import { Calendar, Clock, Video, Building2, Plus, CheckCircle2, XCircle } from 'lucide-react';
import { clinicalApi } from '../../services/clinicalApi';

const APPT_STATUS = {
  scheduled: { label: 'Programada', bg: 'rgba(13, 148, 136, 0.12)', color: '#0F766E' },
  confirmed: { label: 'Confirmada', bg: 'rgba(20, 184, 166, 0.18)', color: '#0F766E' },
  completed: { label: 'Completada', bg: 'rgba(15, 23, 42, 0.08)', color: '#334155' },
  cancelled: { label: 'Cancelada', bg: 'rgba(239, 68, 68, 0.12)', color: '#B91C1C' },
  no_show: { label: 'No asistió', bg: 'rgba(245, 158, 11, 0.15)', color: '#B45309' },
};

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

export default function DoctorAppointmentsPanel({ appointments = [], patients = [], onDataChanged }) {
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
    try {
      await clinicalApi.updateAppointmentStatus(id, status);
      setFeedback({ type: 'success', text: 'Estado de la cita actualizado.' });
      onDataChanged?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo actualizar la cita.' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 500, fontSize: '1.15rem', color: '#0F172A' }}>
            Agenda Clínica ({appointments.length})
          </h2>
          <p style={{ margin: '0.15rem 0 0', fontSize: '0.84rem', color: '#64748B' }}>
            Administra consultas presenciales y teleconsultas sincronizadas con el portal del paciente.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNew((prev) => !prev)}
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
          <input className="higea-input" placeholder="Motivo de consulta (ej. Control de resultados TAC y ajuste de tratamiento)" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} required />
          <input className="higea-input" placeholder="Indicaciones previas opcionales (ej. Ayuno de 8 horas)" value={form.preparation_notes} onChange={(e) => setForm({ ...form, preparation_notes: e.target.value })} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="btn-ghost-light" onClick={() => setShowNew(false)} style={{ padding: '0.52rem 1rem', fontSize: '0.82rem' }}>Cancelar</button>
            <button type="submit" disabled={submitting} className="btn-primary" style={{ padding: '0.52rem 1.1rem', fontSize: '0.82rem' }}>
              {submitting ? 'Agendando...' : 'Guardar cita'}
            </button>
          </div>
        </form>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
        {appointments.length === 0 ? (
          <div className="higea-card" style={{ padding: '2rem', textAlign: 'center', color: '#64748B' }}>
            No tienes citas registradas todavía.
          </div>
        ) : (
          appointments.map((appt) => {
            const st = APPT_STATUS[appt.status] || APPT_STATUS.scheduled;
            const isTele = appt.modality === 'telehealth';
            return (
              <div key={appt.id} className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem', fontWeight: 600, color: '#0D9488' }}>
                    {isTele ? <Video size={14} /> : <Building2 size={14} />}
                    {isTele ? 'Teleconsulta' : 'Presencial'}
                  </span>
                  <span style={{ fontSize: '0.7rem', fontWeight: 600, padding: '0.2rem 0.58rem', borderRadius: '999px', backgroundColor: st.bg, color: st.color }}>
                    {st.label}
                  </span>
                </div>

                <div>
                  <strong style={{ fontSize: '0.96rem', color: '#0F172A' }}>
                    {appt.patient?.user?.full_name || `Paciente #${appt.patient_id}`}
                  </strong>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: '#475569', lineHeight: 1.45 }}>
                    {appt.reason}
                  </p>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: '#64748B' }}>
                  <Calendar size={14} color="#0D9488" />
                  <span>{formatDateTime(appt.scheduled_at)}</span>
                  <Clock size={14} style={{ marginLeft: '0.35rem' }} />
                  <span>{appt.duration_minutes || 30} min</span>
                </div>

                {(appt.status === 'scheduled' || appt.status === 'confirmed') && (
                  <div style={{ display: 'flex', gap: '0.45rem', marginTop: 'auto', paddingTop: '0.4rem', borderTop: '1px solid rgba(15, 23, 42, 0.06)' }}>
                    {appt.status === 'scheduled' && (
                      <button type="button" onClick={() => handleStatus(appt.id, 'confirmed')} className="btn-ghost-light" style={{ flex: 1, padding: '0.42rem 0.6rem', fontSize: '0.76rem' }}>
                        Confirmar
                      </button>
                    )}
                    <button type="button" onClick={() => handleStatus(appt.id, 'completed')} className="btn-primary" style={{ flex: 1, padding: '0.42rem 0.6rem', fontSize: '0.76rem' }}>
                      <CheckCircle2 size={13} /> Completar
                    </button>
                    <button type="button" onClick={() => handleStatus(appt.id, 'cancelled')} style={{ border: '1px solid rgba(239, 68, 68, 0.28)', backgroundColor: 'rgba(239, 68, 68, 0.06)', color: '#B91C1C', borderRadius: '999px', padding: '0.42rem 0.65rem', fontSize: '0.76rem', display: 'inline-flex', alignItems: 'center' }} aria-label="Cancelar cita">
                      <XCircle size={14} />
                    </button>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
