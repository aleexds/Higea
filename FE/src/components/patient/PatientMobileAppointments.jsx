import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Plus,
  RefreshCw,
  Stethoscope,
  Video,
  X,
  XCircle,
  AlertCircle,
  BellRing,
  CalendarPlus,
} from 'lucide-react';
import { patientApi } from '../../services/patientApi';
import {
  addAppointmentToNativeCalendar,
  scheduleNativeReminder,
  showNativeNotification,
} from '../../utils/nativeAndroid';

const STATUS_STYLE = {
  scheduled: { label: 'Programada', bg: 'rgba(13, 148, 136, 0.12)', color: '#0F766E' },
  confirmed: { label: 'Confirmada', bg: 'rgba(20, 184, 166, 0.18)', color: '#0F766E' },
  completed: { label: 'Completada', bg: 'rgba(15, 23, 42, 0.08)', color: '#334155' },
  cancelled: { label: 'Cancelada', bg: 'rgba(239, 68, 68, 0.12)', color: '#B91C1C' },
  no_show: { label: 'Ausente', bg: 'rgba(245, 158, 11, 0.14)', color: '#B45309' },
};

function getTomorrowDate() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function formatApptDate(iso) {
  if (!iso) return { day: '--', month: '---', time: '--:--', dateInput: getTomorrowDate(), timeInput: '09:00' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { day: '--', month: '---', time: '--:--', dateInput: getTomorrowDate(), timeInput: '09:00' };
  }
  const day = String(d.getDate()).padStart(2, '0');
  const month = d.toLocaleDateString('es-CR', { month: 'short' }).replace('.', '').toUpperCase();
  const time = d.toLocaleTimeString('es-CR', { hour: '2-digit', minute: '2-digit' });
  const pad = (n) => String(n).padStart(2, '0');
  const dateInput = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const timeInput = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  return { day, month, time, dateInput, timeInput };
}

export default function PatientMobileAppointments({
  appointments = [],
  loading = false,
  onRefresh,
}) {
  const [filter, setFilter] = useState('upcoming'); // 'upcoming' | 'history' | 'cancelled'
  const [doctors, setDoctors] = useState([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [bookingForm, setBookingForm] = useState({
    doctor_id: '',
    date: getTomorrowDate(),
    time: '09:30',
    modality: 'in_person',
    reason: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const [expandedNotesId, setExpandedNotesId] = useState(null);
  const [rescheduleId, setRescheduleId] = useState(null);
  const [rescheduleForm, setRescheduleForm] = useState({ date: getTomorrowDate(), time: '10:00', modality: 'in_person' });
  const [confirmCancelId, setConfirmCancelId] = useState(null);
  const [busyApptId, setBusyApptId] = useState(null);

  useEffect(() => {
    let active = true;
    patientApi
      .getAvailableDoctors()
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        setDoctors(list);
        if (list.length > 0) {
          setBookingForm((prev) => (prev.doctor_id ? prev : { ...prev, doctor_id: String(list[0].id) }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const counts = useMemo(() => {
    const upcoming = appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed').length;
    const history = appointments.filter((a) => a.status === 'completed').length;
    const cancelled = appointments.filter((a) => a.status === 'cancelled' || a.status === 'no_show').length;
    return { upcoming, history, cancelled };
  }, [appointments]);

  const visibleAppointments = useMemo(() => {
    const list = appointments.filter((a) => {
      if (filter === 'upcoming') return a.status === 'scheduled' || a.status === 'confirmed';
      if (filter === 'history') return a.status === 'completed';
      return a.status === 'cancelled' || a.status === 'no_show';
    });
    return [...list].sort((a, b) => {
      const ta = new Date(a.scheduled_at).getTime();
      const tb = new Date(b.scheduled_at).getTime();
      return filter === 'upcoming' ? ta - tb : tb - ta;
    });
  }, [appointments, filter]);

  const handleBookAppointment = async (e) => {
    e.preventDefault();
    if (!bookingForm.doctor_id || !bookingForm.reason.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const scheduledAt = new Date(`${bookingForm.date}T${bookingForm.time}:00`).toISOString();
      await patientApi.requestAppointment({
        doctor_id: Number(bookingForm.doctor_id),
        scheduled_at: scheduledAt,
        modality: bookingForm.modality,
        reason: bookingForm.reason.trim(),
      });
      setSheetOpen(false);
      setBookingForm((prev) => ({ ...prev, reason: '' }));
      setFilter('upcoming');
      setFeedback({ type: 'success', text: 'Cita agendada y sincronizada en tiempo real con el especialista.' });
      await onRefresh?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo agendar la cita.' });
    } finally {
      setSubmitting(false);
    }
  };

  const openReschedule = (appt) => {
    const dt = formatApptDate(appt.scheduled_at);
    setRescheduleId(appt.id);
    setConfirmCancelId(null);
    setRescheduleForm({
      date: dt.dateInput,
      time: dt.timeInput,
      modality: appt.modality || 'in_person',
    });
  };

  const handleSaveReschedule = async (apptId) => {
    setBusyApptId(apptId);
    setFeedback(null);
    try {
      const scheduledAt = new Date(`${rescheduleForm.date}T${rescheduleForm.time}:00`).toISOString();
      await patientApi.updateAppointment(apptId, {
        scheduled_at: scheduledAt,
        modality: rescheduleForm.modality,
      });
      setRescheduleId(null);
      setFeedback({ type: 'success', text: 'Cita reprogramada correctamente en la agenda del especialista.' });
      await onRefresh?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo reprogramar la cita.' });
    } finally {
      setBusyApptId(null);
    }
  };

  const handleCancelAppointment = async (apptId) => {
    setBusyApptId(apptId);
    setFeedback(null);
    try {
      await patientApi.updateAppointment(apptId, { status: 'cancelled' });
      setConfirmCancelId(null);
      setFeedback({ type: 'success', text: 'Cita cancelada y actualizada en la agenda médica.' });
      await onRefresh?.();
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo cancelar la cita.' });
    } finally {
      setBusyApptId(null);
    }
  };

  return (
    <div style={{ padding: '1rem 1.1rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Cabecera */}
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem' }}>
        <div>
          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            Agenda sincronizada
          </span>
          <h1 style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 700, color: '#0F172A' }}>
            Mis Citas
          </h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Sincronizar citas"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '13px',
              border: '1px solid rgba(13, 148, 136, 0.16)',
              backgroundColor: '#FFFFFF',
              color: '#0F766E',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          </button>
          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setSheetOpen(true);
            }}
            className="btn-primary"
            style={{ padding: '0.52rem 0.9rem', fontSize: '0.78rem', borderRadius: '13px' }}
          >
            <Plus size={15} /> Agendar
          </button>
        </div>
      </header>

      {/* Filtros segmentados */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '0.35rem',
          padding: '0.28rem',
          borderRadius: '15px',
          backgroundColor: 'rgba(15, 23, 42, 0.05)',
        }}
      >
        {[
          { id: 'upcoming', label: `Próximas (${counts.upcoming})` },
          { id: 'history', label: `Historial (${counts.history})` },
          { id: 'cancelled', label: `Canceladas (${counts.cancelled})` },
        ].map((tab) => {
          const active = filter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              style={{
                border: 'none',
                borderRadius: '12px',
                padding: '0.48rem 0.35rem',
                fontSize: '0.73rem',
                fontWeight: 700,
                backgroundColor: active ? '#FFFFFF' : 'transparent',
                color: active ? '#0F766E' : '#64748B',
                boxShadow: active ? '0 4px 12px -6px rgba(15, 23, 42, 0.22)' : 'none',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          role="status"
          style={{
            padding: '0.72rem 0.88rem',
            borderRadius: '14px',
            fontSize: '0.78rem',
            fontWeight: 500,
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            backgroundColor: feedback.type === 'error' ? '#FEF2F2' : '#F0FDFA',
            border: `1px solid ${feedback.type === 'error' ? 'rgba(239, 68, 68, 0.25)' : 'rgba(13, 148, 136, 0.28)'}`,
            color: feedback.type === 'error' ? '#B91C1C' : '#0F766E',
          }}
        >
          {feedback.type === 'error' ? <AlertCircle size={15} /> : <CheckCircle2 size={15} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Lista de citas */}
      {visibleAppointments.length === 0 ? (
        <div
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '22px',
            padding: '2rem 1.25rem',
            textAlign: 'center',
            border: '1px solid rgba(13, 148, 136, 0.14)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.65rem',
          }}
        >
          <div style={{ width: '48px', height: '48px', borderRadius: '16px', backgroundColor: '#F0FDFA', color: '#0D9488', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Calendar size={22} />
          </div>
          <strong style={{ fontSize: '0.92rem', color: '#0F172A' }}>
            {filter === 'upcoming'
              ? 'No tienes citas próximas'
              : filter === 'history'
                ? 'Sin citas completadas todavía'
                : 'Sin citas canceladas'}
          </strong>
          <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748B', maxWidth: '250px', lineHeight: 1.45 }}>
            {filter === 'upcoming'
              ? 'Puedes agendar directamente con cualquiera de nuestros especialistas y aparecerá al instante en su agenda.'
              : 'Las actualizaciones que realicen tus doctores se sincronizan aquí automáticamente.'}
          </p>
          {filter === 'upcoming' && (
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              className="btn-primary"
              style={{ marginTop: '0.2rem', padding: '0.52rem 1rem', fontSize: '0.78rem', borderRadius: '12px' }}
            >
              <Plus size={14} /> Solicitar cita ahora
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {visibleAppointments.map((appt) => {
            const dt = formatApptDate(appt.scheduled_at);
            const st = STATUS_STYLE[appt.status] || STATUS_STYLE.scheduled;
            const isTele = appt.modality === 'telehealth';
            const isActive = appt.status === 'scheduled' || appt.status === 'confirmed';
            const isReferral = /primer\s+control\s+medicina\s+general/i.test(
              `${appt.reason || ''} ${appt.preparation_notes || ''}`
            );
            const notesExpanded = expandedNotesId === appt.id;
            const isRescheduling = rescheduleId === appt.id;
            const isCancelling = confirmCancelId === appt.id;
            const busy = busyApptId === appt.id;

            return (
              <article
                key={appt.id}
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '20px',
                  padding: '0.95rem',
                  border: '1px solid rgba(13, 148, 136, 0.16)',
                  boxShadow: '0 10px 26px -18px rgba(15, 23, 42, 0.22)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.7rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.8rem' }}>
                  <div
                    style={{
                      width: '50px',
                      height: '56px',
                      borderRadius: '15px',
                      backgroundColor: '#F0FDFA',
                      border: '1px solid rgba(13, 148, 136, 0.22)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <span className="higea-tabular" style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0F766E', lineHeight: 1 }}>
                      {dt.day}
                    </span>
                    <span style={{ fontSize: '0.62rem', fontWeight: 700, color: '#0D9488', marginTop: '0.16rem' }}>
                      {dt.month}
                    </span>
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.24rem', fontSize: '0.68rem', fontWeight: 700, color: '#0D9488' }}>
                        {isTele ? <Video size={12} /> : <Building2 size={12} />}
                        {isTele ? 'Teleconsulta' : 'Presencial'}
                        <span className="higea-tabular" style={{ color: '#64748B', fontWeight: 600 }}>· {dt.time}</span>
                      </span>
                      <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '0.16rem 0.52rem', borderRadius: '999px', backgroundColor: st.bg, color: st.color }}>
                        {appt.attendance_status === 'present'
                          ? 'Presente'
                          : appt.attendance_status === 'absent'
                            ? 'Ausente'
                            : st.label}
                      </span>
                    </div>

                    <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A', marginTop: '0.24rem' }}>
                      {appt.doctor?.full_name || 'Especialista Higea'}
                    </div>
                    <div style={{ fontSize: '0.73rem', fontWeight: 600, color: '#0F766E' }}>
                      {appt.medical_area || appt.doctor?.specialty || 'Consulta médica'}
                    </div>
                    <p style={{ margin: '0.22rem 0 0', fontSize: '0.76rem', color: '#475569', lineHeight: 1.42 }}>
                      {appt.reason}
                    </p>
                  </div>
                </div>

                {isReferral && (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.28rem',
                        fontSize: '0.66rem',
                        fontWeight: 700,
                        padding: '0.18rem 0.56rem',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(13, 148, 136, 0.12)',
                        color: '#0F766E',
                      }}
                    >
                      <Stethoscope size={11} /> Primer control medicina general
                    </span>
                    {appt.preparation_notes && (
                      <button
                        type="button"
                        onClick={() => setExpandedNotesId(notesExpanded ? null : appt.id)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: '#0D9488',
                          fontSize: '0.71rem',
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.18rem',
                          cursor: 'pointer',
                          padding: 0,
                        }}
                      >
                        {notesExpanded ? 'Ocultar datos' : 'Ver datos adjuntos'}
                        {notesExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                      </button>
                    )}
                  </div>
                )}

                {appt.preparation_notes && (!isReferral || notesExpanded) && (
                  <div
                    style={{
                      padding: '0.6rem 0.75rem',
                      borderRadius: '12px',
                      backgroundColor: '#F0FDFA',
                      border: '1px solid rgba(13, 148, 136, 0.2)',
                      fontSize: '0.72rem',
                      color: '#1E293B',
                      lineHeight: 1.45,
                      whiteSpace: 'pre-line',
                    }}
                  >
                    {appt.preparation_notes}
                  </div>
                )}

                {/* Reprogramación inline */}
                {isRescheduling && (
                  <div
                    style={{
                      padding: '0.75rem',
                      borderRadius: '14px',
                      backgroundColor: '#F8FAFC',
                      border: '1px solid rgba(13, 148, 136, 0.24)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.55rem',
                    }}
                  >
                    <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0F172A' }}>Nueva fecha y modalidad</div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                      <input
                        type="date"
                        className="higea-input"
                        style={{ padding: '0.44rem 0.6rem', fontSize: '0.78rem' }}
                        value={rescheduleForm.date}
                        onChange={(e) => setRescheduleForm({ ...rescheduleForm, date: e.target.value })}
                      />
                      <input
                        type="time"
                        className="higea-input"
                        style={{ padding: '0.44rem 0.6rem', fontSize: '0.78rem' }}
                        value={rescheduleForm.time}
                        onChange={(e) => setRescheduleForm({ ...rescheduleForm, time: e.target.value })}
                      />
                    </div>
                    <select
                      className="higea-input"
                      style={{ padding: '0.44rem 0.6rem', fontSize: '0.78rem' }}
                      value={rescheduleForm.modality}
                      onChange={(e) => setRescheduleForm({ ...rescheduleForm, modality: e.target.value })}
                    >
                      <option value="in_person">Presencial</option>
                      <option value="telehealth">Teleconsulta</option>
                    </select>
                    <div style={{ display: 'flex', gap: '0.45rem' }}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveReschedule(appt.id)}
                        className="btn-primary"
                        style={{ flex: 1, padding: '0.46rem', fontSize: '0.75rem', borderRadius: '10px' }}
                      >
                        {busy ? 'Guardando...' : 'Guardar cambio'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRescheduleId(null)}
                        className="btn-ghost-light"
                        style={{ padding: '0.46rem 0.75rem', fontSize: '0.75rem', borderRadius: '10px' }}
                      >
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}

                {/* Acciones para citas activas */}
                {isActive && !isRescheduling && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', paddingTop: '0.45rem', borderTop: '1px solid rgba(15, 23, 42, 0.06)' }}>
                    {isCancelling ? (
                      <>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleCancelAppointment(appt.id)}
                          style={{
                            flex: 1,
                            border: 'none',
                            borderRadius: '10px',
                            backgroundColor: '#DC2626',
                            color: '#FFFFFF',
                            padding: '0.46rem 0.65rem',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {busy ? 'Cancelando...' : 'Confirmar cancelación'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(null)}
                          className="btn-ghost-light"
                          style={{ padding: '0.46rem 0.75rem', fontSize: '0.74rem', borderRadius: '10px' }}
                        >
                          Volver
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => openReschedule(appt)}
                          className="btn-ghost-light"
                          style={{ flex: 1, padding: '0.44rem 0.6rem', fontSize: '0.74rem', borderRadius: '10px' }}
                        >
                          <CalendarClock size={13} /> Reprogramar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const ok = addAppointmentToNativeCalendar(appt);
                            setFeedback({
                              type: ok ? 'ok' : 'error',
                              text: ok
                                ? 'Abriendo el Calendario de tu dispositivo con los datos de tu cita.'
                                : 'No se pudo abrir el calendario del dispositivo.',
                            });
                          }}
                          className="btn-ghost-light"
                          style={{ flex: 1, padding: '0.44rem 0.6rem', fontSize: '0.74rem', borderRadius: '10px', color: '#0F766E' }}
                        >
                          <CalendarPlus size={13} /> Calendario
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const apptTime = new Date(appt.scheduled_at).getTime();
                            const oneHourBefore = apptTime - 60 * 60 * 1000;
                            const triggerAt = oneHourBefore > Date.now() + 10000 ? oneHourBefore : Date.now() + 6000;
                            const area = appt.medical_area || appt.doctor?.specialty || 'Consulta';
                            const docName = appt.doctor?.full_name || 'tu especialista';
                            scheduleNativeReminder({
                              title: `Recordatorio de cita · ${area}`,
                              body: `Tienes cita con ${docName} el ${dt.day} ${dt.month} a las ${dt.time}.`,
                              triggerAtMs: triggerAt,
                              requestCode: Number(appt.id) || 101,
                            });
                            showNativeNotification({
                              title: 'Recordatorio activado · Higea',
                              body: `Te avisaremos antes de tu cita de ${area} (${dt.day} ${dt.month} · ${dt.time}).`,
                              id: (Number(appt.id) || 100) + 5000,
                            });
                            setFeedback({
                              type: 'ok',
                              text:
                                oneHourBefore > Date.now() + 10000
                                  ? 'Recordatorio nativo programado en Android 1 hora antes de tu cita.'
                                  : 'Recordatorio nativo programado en Android (llegará en unos segundos).',
                            });
                          }}
                          className="btn-ghost-light"
                          style={{ flex: 1, padding: '0.44rem 0.6rem', fontSize: '0.74rem', borderRadius: '10px', color: '#0D9488' }}
                        >
                          <BellRing size={13} /> Recordar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(appt.id)}
                          style={{
                            border: '1px solid rgba(239, 68, 68, 0.25)',
                            backgroundColor: '#FEF2F2',
                            color: '#B91C1C',
                            borderRadius: '10px',
                            padding: '0.44rem 0.65rem',
                            fontSize: '0.74rem',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '0.3rem',
                            cursor: 'pointer',
                          }}
                        >
                          <XCircle size={13} /> Cancelar
                        </button>
                      </>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Hoja inferior (Bottom Sheet) para Agendar Nueva Cita */}
      {sheetOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1100,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
          }}
          onClick={() => setSheetOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '480px',
              backgroundColor: '#FFFFFF',
              borderRadius: '26px 26px 0 0',
              padding: '1.25rem 1.15rem calc(1.35rem + env(safe-area-inset-bottom, 0px))',
              boxShadow: '0 -18px 44px -16px rgba(15, 23, 42, 0.3)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem',
              animation: 'pmCardUp 0.28s cubic-bezier(0.22, 1, 0.36, 1) forwards',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                  Nueva solicitud
                </div>
                <h2 style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.12rem', fontWeight: 700, color: '#0F172A' }}>
                  Agendar cita médica
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                aria-label="Cerrar"
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '11px',
                  border: '1px solid rgba(15, 23, 42, 0.08)',
                  backgroundColor: '#F8FAFC',
                  color: '#475569',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleBookAppointment} style={{ display: 'flex', flexDirection: 'column', gap: '0.72rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#334155', marginBottom: '0.24rem' }}>
                  Especialista / Área médica
                </label>
                <select
                  className="higea-input"
                  style={{ padding: '0.54rem 0.72rem', fontSize: '0.82rem' }}
                  value={bookingForm.doctor_id}
                  onChange={(e) => setBookingForm({ ...bookingForm, doctor_id: e.target.value })}
                  required
                >
                  {doctors.length === 0 && <option value="">Cargando especialistas...</option>}
                  {doctors.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.full_name} — {doc.specialty || 'Medicina General'}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.55rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#334155', marginBottom: '0.24rem' }}>
                    Fecha
                  </label>
                  <input
                    type="date"
                    className="higea-input"
                    style={{ padding: '0.52rem 0.68rem', fontSize: '0.81rem' }}
                    value={bookingForm.date}
                    onChange={(e) => setBookingForm({ ...bookingForm, date: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#334155', marginBottom: '0.24rem' }}>
                    Hora
                  </label>
                  <input
                    type="time"
                    className="higea-input"
                    style={{ padding: '0.52rem 0.68rem', fontSize: '0.81rem' }}
                    value={bookingForm.time}
                    onChange={(e) => setBookingForm({ ...bookingForm, time: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#334155', marginBottom: '0.24rem' }}>
                  Modalidad
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem' }}>
                  {[
                    { id: 'in_person', label: 'Presencial', icon: Building2 },
                    { id: 'telehealth', label: 'Teleconsulta', icon: Video },
                  ].map((m) => {
                    const Icon = m.icon;
                    const active = bookingForm.modality === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setBookingForm({ ...bookingForm, modality: m.id })}
                        style={{
                          padding: '0.54rem',
                          borderRadius: '12px',
                          border: active ? '1.5px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.1)',
                          backgroundColor: active ? '#F0FDFA' : '#FFFFFF',
                          color: active ? '#0F766E' : '#475569',
                          fontSize: '0.78rem',
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.35rem',
                          cursor: 'pointer',
                        }}
                      >
                        <Icon size={14} /> {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 700, color: '#334155', marginBottom: '0.24rem' }}>
                  Motivo de la consulta
                </label>
                <input
                  type="text"
                  className="higea-input"
                  style={{ padding: '0.54rem 0.75rem', fontSize: '0.82rem' }}
                  placeholder="Ej. Control general, revisión de resultados, dolor lumbar..."
                  value={bookingForm.reason}
                  onChange={(e) => setBookingForm({ ...bookingForm, reason: e.target.value })}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting || !bookingForm.doctor_id}
                className="btn-primary"
                style={{ marginTop: '0.2rem', padding: '0.68rem', fontSize: '0.84rem', borderRadius: '14px' }}
              >
                <Clock size={15} /> {submitting ? 'Agendando...' : 'Confirmar y agendar cita'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
