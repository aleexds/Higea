import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Calendar,
  Check,
  ChevronRight,
  Clock,
  Droplets,
  Dumbbell,
  FileCheck2,
  Flame,
  HeartPulse,
  LogOut,
  Pill,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
  Video,
  Building2,
} from 'lucide-react';

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Buenos días';
  if (hour < 18) return 'Buenas tardes';
  return 'Buenas noches';
}

function getInitials(name = '') {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'PA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatShortDate(iso) {
  if (!iso) return { day: '--', month: '---', time: '--:--' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { day: '--', month: '---', time: '--:--' };
  const day = String(d.getDate()).padStart(2, '0');
  const month = d.toLocaleDateString('es-CR', { month: 'short' }).replace('.', '').toUpperCase();
  const time = d.toLocaleTimeString('es-CR', { hour: '2-digit', minute: '2-digit' });
  return { day, month, time };
}

export default function PatientMobileHome({
  user,
  overview,
  loading = false,
  onRefresh,
  onNavigateTab,
  onLogout,
}) {
  const patient = overview?.patient || null;
  const appointments = Array.isArray(overview?.appointments) ? overview.appointments : [];
  const rawMedications = Array.isArray(overview?.active_medications) ? overview.active_medications : [];
  const reports = Array.isArray(overview?.approved_reports) ? overview.approved_reports : [];
  const vitals = overview?.general_vitals || null;
  const nutrition = overview?.nutrition_summary || null;
  const physio = overview?.physio_summary || null;
  const dental = overview?.dental_summary || null;
  const imaging = overview?.imaging_summary || null;

  // Persistencia diaria local de tomas marcadas por paciente + fecha
  const storageKey = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return `higea_patient_meds_${patient?.id || 'me'}_${today}`;
  }, [patient?.id]);

  const [takenMedIds, setTakenMedIds] = useState({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      setTakenMedIds(saved ? JSON.parse(saved) : {});
    } catch {
      setTakenMedIds({});
    }
  }, [storageKey]);

  const toggleMedTaken = (id) => {
    setTakenMedIds((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  // Unificar medicación activa de la tabla `medications` + recetas de Medicina General (sin duplicados)
  const unifiedMedications = useMemo(() => {
    const list = [];
    const seen = new Set();

    rawMedications.forEach((m) => {
      const key = `${String(m.name || '').toLowerCase().trim()}_${String(m.dosage || '').toLowerCase().trim()}`;
      seen.add(key);
      list.push({
        id: `med-${m.id}`,
        name: m.name,
        dosage: m.dosage || '',
        instructions: m.instructions || (m.doctor?.full_name ? `Prescrito por ${m.doctor.full_name}` : ''),
        time: m.schedules?.[0]?.scheduled_time?.slice(0, 5) || null,
      });
    });

    const gmRx = Array.isArray(vitals?.prescriptions) ? vitals.prescriptions : [];
    gmRx.forEach((rx, idx) => {
      const name = rx.medication_name || rx.name;
      if (!name) return;
      const key = `${String(name).toLowerCase().trim()}_${String(rx.dosage || '').toLowerCase().trim()}`;
      if (seen.has(key)) return;
      seen.add(key);
      list.push({
        id: `gmrx-${rx.id || idx}`,
        name,
        dosage: rx.dosage || '',
        instructions: [rx.frequency, rx.duration, rx.indication].filter(Boolean).join(' · '),
        time: null,
      });
    });

    return list;
  }, [rawMedications, vitals?.prescriptions]);

  const firstName = useMemo(() => {
    const full = user?.full_name || 'Paciente';
    return full.trim().split(/\s+/)[0] || 'Paciente';
  }, [user?.full_name]);

  // Próxima cita real programada/confirmada desde los dashboards de doctores
  const nextAppointment = useMemo(() => {
    const now = Date.now() - 2 * 60 * 60 * 1000;
    const upcoming = appointments
      .filter((a) => a.status !== 'cancelled' && a.status !== 'completed')
      .filter((a) => new Date(a.scheduled_at).getTime() >= now)
      .sort((a, b) => new Date(a.scheduled_at).getTime() - new Date(b.scheduled_at).getTime());
    return upcoming[0] || appointments.find((a) => a.status !== 'cancelled') || null;
  }, [appointments]);

  // Índice real de adherencia / seguimiento hoy (calculado 100% desde datos reales)
  const { ringValue, ringCaption } = useMemo(() => {
    if (unifiedMedications.length > 0) {
      const takenCount = unifiedMedications.filter((m) => takenMedIds[m.id]).length;
      const pct = Math.round((takenCount / unifiedMedications.length) * 100);
      return { ringValue: pct, ringCaption: `${takenCount}/${unifiedMedications.length} tomas` };
    }
    if (physio?.sessions_planned > 0) {
      const pct = Math.min(100, Math.round(((physio.sessions_completed || 0) / physio.sessions_planned) * 100));
      return { ringValue: pct, ringCaption: 'Rehab' };
    }
    if (dental?.oral_health_score != null) {
      return { ringValue: Math.min(100, Math.max(0, Number(dental.oral_health_score))), ringCaption: 'Salud bucal' };
    }
    return { ringValue: 100, ringCaption: 'Al día' };
  }, [unifiedMedications, takenMedIds, physio, dental]);

  const ringRadius = 28;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - ringValue / 100);

  // Tarjetas del carrusel horizontal: SOLO datos reales guardados por los doctores (cero valores inventados)
  const vitalCards = useMemo(() => {
    const cards = [];
    if (vitals?.systolic_bp != null && vitals?.diastolic_bp != null) {
      cards.push({
        id: 'bp',
        label: 'Presión Arterial',
        value: `${vitals.systolic_bp}/${vitals.diastolic_bp}`,
        unit: 'mmHg',
        source: 'Medicina General',
        icon: HeartPulse,
        accent: '#E11D48',
        bg: 'rgba(225, 29, 72, 0.1)',
      });
    }
    if (vitals?.heart_rate_bpm != null) {
      cards.push({
        id: 'hr',
        label: 'Pulso Cardíaco',
        value: `${vitals.heart_rate_bpm}`,
        unit: 'lpm',
        source: 'Medicina General',
        icon: Activity,
        accent: '#0D9488',
        bg: 'rgba(13, 148, 136, 0.11)',
      });
    }
    if (vitals?.spo2_pct != null) {
      cards.push({
        id: 'spo2',
        label: 'Oxigenación',
        value: `${vitals.spo2_pct}%`,
        unit: 'SpO₂',
        source: 'Medicina General',
        icon: Droplets,
        accent: '#0284C7',
        bg: 'rgba(2, 132, 199, 0.11)',
      });
    }
    if (vitals?.blood_glucose_mg_dl != null) {
      cards.push({
        id: 'glu',
        label: 'Glucemia',
        value: `${vitals.blood_glucose_mg_dl}`,
        unit: 'mg/dL',
        source: 'Medicina General',
        icon: Sparkles,
        accent: '#D97706',
        bg: 'rgba(217, 119, 6, 0.12)',
      });
    }
    if (nutrition?.kcal_target != null) {
      cards.push({
        id: 'nutri',
        label: 'Meta Calórica',
        value: `${nutrition.kcal_target}`,
        unit: 'kcal',
        source: 'Nutrición',
        icon: Flame,
        accent: '#059669',
        bg: 'rgba(5, 150, 105, 0.11)',
      });
    }
    if (physio) {
      cards.push({
        id: 'physio',
        label: 'Ejercicios 3D',
        value: `${physio.exercise_count || 0}`,
        unit: `EVA ${physio.eva_rest ?? 0}/10`,
        source: 'Fisioterapia',
        icon: Dumbbell,
        accent: '#7C3AED',
        bg: 'rgba(124, 58, 237, 0.11)',
      });
    }
    if (dental?.oral_health_score != null) {
      cards.push({
        id: 'dental',
        label: 'Salud Bucal',
        value: `${dental.oral_health_score}`,
        unit: '/100',
        source: 'Odontología',
        icon: Smile,
        accent: '#0891B2',
        bg: 'rgba(8, 145, 178, 0.11)',
      });
    }
    if (imaging?.studies_count > 0) {
      cards.push({
        id: 'img',
        label: 'Imágenes Médicas',
        value: `${imaging.studies_count}`,
        unit: 'estudios',
        source: 'Radiología',
        icon: ScanSearch,
        accent: '#2563EB',
        bg: 'rgba(37, 99, 235, 0.1)',
      });
    }
    return cards;
  }, [vitals, nutrition, physio, dental, imaging]);

  // Resumen conectado en vivo con cada dashboard de especialista
  const specialistFeeds = useMemo(() => {
    const items = [];
    if (vitals) {
      const bmi =
        vitals.weight_kg && vitals.height_cm
          ? (Number(vitals.weight_kg) / Math.pow(Number(vitals.height_cm) / 100, 2)).toFixed(1)
          : null;
      items.push({
        id: 'gm',
        area: 'Medicina General',
        detail: vitals.primary_diagnosis || 'Control de signos vitales registrado',
        meta: [
          vitals.weight_kg ? `${vitals.weight_kg} kg` : null,
          bmi ? `IMC ${bmi}` : null,
          vitals.cie10_code ? `CIE-10 ${vitals.cie10_code}` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        tab: 'records',
      });
    }
    if (nutrition) {
      items.push({
        id: 'nutri',
        area: 'Nutrición Clínica',
        detail: nutrition.primary_goal || nutrition.dietary_pattern || 'Plan nutricional activo',
        meta: `${nutrition.kcal_target} kcal/día · Agua ${nutrition.water_ml_target} ml`,
        tab: 'care',
      });
    }
    if (physio) {
      items.push({
        id: 'physio',
        area: 'Fisioterapia 3D',
        detail: physio.primary_diagnosis || 'Plan de rehabilitación funcional',
        meta: `${physio.exercise_count || 0} ejercicio(s) 3D · ${physio.sessions_completed || 0}/${physio.sessions_planned || 12} sesiones`,
        tab: 'care',
      });
    }
    if (dental) {
      items.push({
        id: 'dental',
        area: 'Odontología 3D',
        detail: dental.occlusion_class ? `Oclusión: ${dental.occlusion_class}` : 'Expediente odontológico 3D',
        meta: `Salud bucal ${dental.oral_health_score}/100`,
        tab: 'records',
      });
    }
    if (imaging && (imaging.studies_count > 0 || imaging.approved_reports_count > 0)) {
      items.push({
        id: 'imaging',
        area: 'Imágenes Médicas',
        detail: `${imaging.studies_count} estudio(s) diagnóstico(s) registrados`,
        meta: `${imaging.approved_reports_count} reporte(s) firmado(s) disponibles`,
        tab: 'records',
      });
    }
    return items;
  }, [vitals, nutrition, physio, dental, imaging]);

  const statusMeta =
    patient?.clinical_status === 'critical'
      ? { label: 'Seguimiento prioritario', bg: 'rgba(254, 226, 226, 0.25)', color: '#FEF2F2' }
      : patient?.clinical_status === 'observation'
        ? { label: 'En observación', bg: 'rgba(254, 243, 199, 0.24)', color: '#FEF3C7' }
        : { label: 'Estado estable', bg: 'rgba(204, 251, 241, 0.22)', color: '#CCFBF1' };

  const assignedAreas = Array.isArray(patient?.assigned_areas) ? patient.assigned_areas : [];
  const nextApptDate = nextAppointment ? formatShortDate(nextAppointment.scheduled_at) : null;
  const latestReport = reports[0] || null;

  return (
    <div style={{ padding: '1rem 1.1rem 1.4rem', display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* 1. CABECERA MÓVIL NATIVA */}
      <header
        className="pm-stagger pm-stagger-1"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.72rem', minWidth: 0 }}>
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '15px',
              background: 'linear-gradient(135deg, #0D9488 0%, #14B8A6 100%)',
              color: '#FFFFFF',
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: '0.95rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              boxShadow: '0 10px 22px -10px rgba(13, 148, 136, 0.65)',
            }}
          >
            {getInitials(user?.full_name)}
          </div>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#0D9488' }}>
              {getGreeting()}
            </div>
            <h1
              style={{
                margin: 0,
                fontFamily: 'var(--font-display)',
                fontSize: '1.22rem',
                fontWeight: 700,
                color: '#0F172A',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {firstName}
            </h1>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Sincronizar con expedientes médicos"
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
            onClick={onLogout}
            aria-label="Cerrar sesión"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '13px',
              border: '1px solid rgba(15, 23, 42, 0.08)',
              backgroundColor: '#FFFFFF',
              color: '#475569',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <LogOut size={16} />
          </button>
        </div>
      </header>

      {/* 2. TARJETA HERO DE BIENESTAR CLÍNICO (SINCRONIZADA AL EXPEDIENTE REAL) */}
      <section
        className="pm-stagger pm-stagger-2"
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: '24px',
          padding: '1.25rem',
          background: 'linear-gradient(140deg, #064E4A 0%, #0D9488 58%, #14B8A6 100%)',
          color: '#FFFFFF',
          boxShadow: '0 22px 44px -18px rgba(13, 148, 136, 0.58)',
        }}
      >
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: '-38px',
            right: '-30px',
            width: '150px',
            height: '150px',
            borderRadius: '999px',
            background: 'radial-gradient(circle, rgba(255,255,255,0.22) 0%, transparent 70%)',
            pointerEvents: 'none',
          }}
        />

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.9rem' }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                fontSize: '0.68rem',
                fontWeight: 700,
                padding: '0.2rem 0.6rem',
                borderRadius: '999px',
                backgroundColor: statusMeta.bg,
                color: statusMeta.color,
              }}
            >
              <ShieldCheck size={12} /> {statusMeta.label}
            </span>

            <h2
              style={{
                margin: '0.55rem 0 0.25rem',
                fontFamily: 'var(--font-display)',
                fontSize: '1.14rem',
                fontWeight: 700,
                lineHeight: 1.25,
              }}
            >
              Tu expediente en vivo
            </h2>
            <p style={{ margin: 0, fontSize: '0.76rem', color: 'rgba(240, 253, 250, 0.88)', lineHeight: 1.45 }}>
              {patient?.medical_record_number ? `Exp. ${patient.medical_record_number}` : 'Sincronizando...'}
              {patient?.blood_type ? ` · Sangre ${patient.blood_type}` : ''}
            </p>
          </div>

          {/* Anillo animado calculado desde datos reales */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.2rem', flexShrink: 0 }}>
            <div style={{ position: 'relative', width: '70px', height: '70px' }}>
              <svg width="70" height="70" viewBox="0 0 70 70" style={{ transform: 'rotate(-90deg)' }}>
                <circle cx="35" cy="35" r={ringRadius} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="6" />
                <circle
                  cx="35"
                  cy="35"
                  r={ringRadius}
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  style={{ transition: 'stroke-dashoffset 0.6s cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
              </svg>
              <div
                className="higea-tabular"
                style={{
                  position: 'absolute',
                  inset: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 700,
                  fontSize: '0.88rem',
                }}
              >
                {ringValue}%
              </div>
            </div>
            <span style={{ fontSize: '0.62rem', fontWeight: 600, color: 'rgba(240,253,250,0.9)' }}>
              {ringCaption}
            </span>
          </div>
        </div>

        {assignedAreas.length > 0 && (
          <div
            data-no-tab-swipe="true"
            style={{
              display: 'flex',
              gap: '0.38rem',
              overflowX: 'auto',
              marginTop: '0.85rem',
              paddingBottom: '0.1rem',
              scrollbarWidth: 'none',
            }}
          >
            {assignedAreas.map((area) => (
              <span
                key={area}
                style={{
                  flexShrink: 0,
                  fontSize: '0.67rem',
                  fontWeight: 600,
                  padding: '0.2rem 0.58rem',
                  borderRadius: '999px',
                  backgroundColor: 'rgba(255, 255, 255, 0.16)',
                  border: '1px solid rgba(255, 255, 255, 0.24)',
                  color: '#FFFFFF',
                }}
              >
                {area}
              </span>
            ))}
          </div>
        )}
      </section>

      {/* 3. PRÓXIMA CITA DESTACADA (DESDE AGENDA DE DOCTORES) */}
      <section className="pm-stagger pm-stagger-3">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.52rem' }}>
          <h3 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: '#0F172A' }}>
            Próxima cita
          </h3>
          <button
            type="button"
            onClick={() => onNavigateTab?.('appointments')}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#0D9488',
              fontSize: '0.76rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.15rem',
              cursor: 'pointer',
              padding: 0,
            }}
          >
            Ver todas ({appointments.length}) <ChevronRight size={14} />
          </button>
        </div>

        {nextAppointment ? (
          <div
            onClick={() => onNavigateTab?.('appointments')}
            role="button"
            tabIndex={0}
            className="pm-tap-card"
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '20px',
              padding: '0.95rem',
              border: '1px solid rgba(13, 148, 136, 0.16)',
              boxShadow: '0 10px 26px -16px rgba(15, 23, 42, 0.2)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.85rem',
              cursor: 'pointer',
            }}
          >
            <div
              style={{
                width: '54px',
                height: '60px',
                borderRadius: '16px',
                backgroundColor: '#F0FDFA',
                border: '1px solid rgba(13, 148, 136, 0.22)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <span className="higea-tabular" style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0F766E', lineHeight: 1 }}>
                {nextApptDate.day}
              </span>
              <span style={{ fontSize: '0.64rem', fontWeight: 700, color: '#0D9488', marginTop: '0.18rem' }}>
                {nextApptDate.month}
              </span>
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.22rem',
                    fontSize: '0.67rem',
                    fontWeight: 700,
                    color: '#0F766E',
                    backgroundColor: 'rgba(13, 148, 136, 0.1)',
                    padding: '0.12rem 0.48rem',
                    borderRadius: '999px',
                  }}
                >
                  {nextAppointment.modality === 'telehealth' ? <Video size={11} /> : <Building2 size={11} />}
                  {nextAppointment.modality === 'telehealth' ? 'Teleconsulta' : 'Presencial'}
                </span>
                <span className="higea-tabular" style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748B', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                  <Clock size={11} /> {nextApptDate.time}
                </span>
              </div>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0F172A', marginTop: '0.26rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {nextAppointment.doctor?.full_name || 'Especialista Higea'}
              </div>
              <div style={{ fontSize: '0.74rem', color: '#475569', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {nextAppointment.medical_area || nextAppointment.doctor?.specialty || nextAppointment.reason}
              </div>
            </div>

            <ChevronRight size={18} color="#94A3B8" style={{ flexShrink: 0 }} />
          </div>
        ) : (
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '20px',
              padding: '1rem',
              border: '1px dashed rgba(13, 148, 136, 0.28)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <Calendar size={20} color="#0D9488" />
              <span style={{ fontSize: '0.8rem', color: '#475569' }}>Sin citas programadas por tus doctores aún.</span>
            </div>
          </div>
        )}
      </section>

      {/* 4. CARRUSEL HORIZONTAL DESLIZABLE DE SIGNOS Y METAS REALES */}
      <section className="pm-stagger pm-stagger-4">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.52rem' }}>
          <h3 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: '#0F172A' }}>
            Tus signos y métricas clínicas
          </h3>
          {vitalCards.length > 2 && <span style={{ fontSize: '0.71rem', color: '#64748B' }}>Desliza →</span>}
        </div>

        {vitalCards.length === 0 ? (
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '18px',
              padding: '0.95rem',
              border: '1px solid rgba(15, 23, 42, 0.06)',
              fontSize: '0.8rem',
              color: '#64748B',
            }}
          >
            Tus signos vitales y metas aparecerán aquí automáticamente en cuanto tu médico los registre en tu expediente.
          </div>
        ) : (
          <div className="pm-h-carousel" data-no-tab-swipe="true">
            {vitalCards.map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.id} className="pm-carousel-card">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.3rem' }}>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '10px',
                        backgroundColor: card.bg,
                        color: card.accent,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Icon size={16} />
                    </div>
                    <span style={{ fontSize: '0.6rem', fontWeight: 600, color: '#94A3B8' }}>{card.source}</span>
                  </div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748B', marginTop: '0.15rem' }}>
                    {card.label}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.28rem' }}>
                    <span className="higea-tabular" style={{ fontSize: '1.12rem', fontWeight: 800, color: '#0F172A' }}>
                      {card.value}
                    </span>
                    <span style={{ fontSize: '0.67rem', fontWeight: 600, color: '#64748B' }}>{card.unit}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. MEDICACIÓN ACTIVA (TABLA MEDICATIONS + RECETARIO DE MEDICINA GENERAL) */}
      <section className="pm-stagger pm-stagger-5">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.52rem' }}>
          <h3 style={{ margin: 0, fontSize: '0.88rem', fontWeight: 700, color: '#0F172A' }}>
            Medicación activa ({unifiedMedications.length})
          </h3>
          <button
            type="button"
            onClick={() => onNavigateTab?.('care')}
            style={{
              border: 'none',
              background: 'transparent',
              color: '#0D9488',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer',
              padding: 0,
            }}
          >
            Mi plan
          </button>
        </div>

        {unifiedMedications.length === 0 ? (
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '18px',
              padding: '0.95rem',
              border: '1px solid rgba(15, 23, 42, 0.06)',
              fontSize: '0.8rem',
              color: '#64748B',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
            }}
          >
            <Pill size={17} color="#0D9488" /> Sin medicamentos activos prescritos actualmente.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            {unifiedMedications.slice(0, 4).map((med) => {
              const taken = Boolean(takenMedIds[med.id]);
              return (
                <div
                  key={med.id}
                  onClick={() => toggleMedTaken(med.id)}
                  role="button"
                  tabIndex={0}
                  className="pm-tap-card"
                  style={{
                    backgroundColor: taken ? '#F0FDFA' : '#FFFFFF',
                    borderRadius: '18px',
                    padding: '0.82rem 0.95rem',
                    border: taken ? '1px solid rgba(13, 148, 136, 0.35)' : '1px solid rgba(15, 23, 42, 0.07)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    cursor: 'pointer',
                    transition: 'background-color 0.22s ease, border-color 0.22s ease',
                  }}
                >
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '11px',
                      backgroundColor: taken ? '#0D9488' : '#F1F5F9',
                      color: taken ? '#FFFFFF' : '#64748B',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      transition: 'all 0.2s ease',
                    }}
                  >
                    {taken ? <Check size={16} strokeWidth={2.6} /> : <Pill size={15} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '0.84rem',
                        fontWeight: 700,
                        color: taken ? '#0F766E' : '#0F172A',
                        textDecoration: taken ? 'line-through' : 'none',
                      }}
                    >
                      {med.name} {med.dosage}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748B', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {med.instructions || 'Indicación médica activa'}
                    </div>
                  </div>
                  <span
                    className="higea-tabular"
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      color: taken ? '#0F766E' : '#475569',
                      backgroundColor: taken ? 'rgba(13, 148, 136, 0.14)' : '#F8FAFC',
                      padding: '0.18rem 0.52rem',
                      borderRadius: '999px',
                    }}
                  >
                    {taken ? 'Tomado' : med.time || 'Activo'}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 6. SEGUIMIENTO CONECTADO CON TUS ESPECIALISTAS */}
      {specialistFeeds.length > 0 && (
        <section className="pm-stagger pm-stagger-5">
          <h3 style={{ margin: '0 0 0.52rem', fontSize: '0.88rem', fontWeight: 700, color: '#0F172A' }}>
            Seguimiento por especialidad
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.52rem' }}>
            {specialistFeeds.map((item) => (
              <div
                key={item.id}
                onClick={() => onNavigateTab?.(item.tab)}
                role="button"
                tabIndex={0}
                className="pm-tap-card"
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '17px',
                  padding: '0.8rem 0.95rem',
                  border: '1px solid rgba(13, 148, 136, 0.14)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.7rem',
                  cursor: 'pointer',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    {item.area}
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0F172A', marginTop: '0.12rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {item.detail}
                  </div>
                  {item.meta && (
                    <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '0.1rem' }}>{item.meta}</div>
                  )}
                </div>
                <ChevronRight size={16} color="#94A3B8" style={{ flexShrink: 0 }} />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 7. ÚLTIMO REPORTE MÉDICO FIRMADO */}
      {latestReport && (
        <section
          onClick={() => onNavigateTab?.('records')}
          role="button"
          tabIndex={0}
          className="pm-tap-card pm-stagger pm-stagger-5"
          style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '20px',
            padding: '0.95rem',
            border: '1px solid rgba(13, 148, 136, 0.16)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            cursor: 'pointer',
          }}
        >
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '13px',
              backgroundColor: '#F0FDFA',
              color: '#0D9488',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <FileCheck2 size={19} />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Último reporte firmado
            </div>
            <div style={{ fontSize: '0.83rem', fontWeight: 700, color: '#0F172A', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {latestReport.study?.title || 'Reporte clínico validado'}
            </div>
            <div style={{ fontSize: '0.72rem', color: '#64748B', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
              <Stethoscope size={11} /> {latestReport.validator?.full_name || 'Médico Higea'}
            </div>
          </div>
          <ChevronRight size={17} color="#94A3B8" />
        </section>
      )}
    </div>
  );
}
