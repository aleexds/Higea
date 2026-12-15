import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  AlertTriangle,
  BellRing,
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Droplets,
  Dumbbell,
  Flame,
  Pill,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldAlert,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import { patientApi } from '../../services/patientApi';
import {
  cancelMedicationClockAlarm,
  getTrackedMedAlarmMap,
  scheduleNativeReminder,
  setMedicationClockAlarm,
  shareClinicalText,
  showNativeNotification,
  syncAndCleanupExpiredMedicationAlarms,
  triggerHaptic,
} from '../../utils/nativeAndroid';
import NutritionPlate3DCanvas from '../doctor/nutrition/NutritionPlate3DCanvas';
import PhysioAnatomy3DCanvas from '../doctor/physio/PhysioAnatomy3DCanvas';
import PatientMobilePoseCamera from './PatientMobilePoseCamera';
import PatientMobileCameraScanner from './PatientMobileCameraScanner';

function formatMedicalArea(specialty = '') {
  const s = String(specialty || '');
  if (/odontolog|ortodon|dent/i.test(s)) return 'Odontología';
  if (/im[aá]genes|radiolog|ultrasonid|rayos\s*x/i.test(s)) return 'Imágenes Médicas';
  if (/fisioterap|rehabilitaci[oó]n|kinesiol|terapia\s+f[ií]sica/i.test(s)) return 'Fisioterapia';
  if (/nutrici[oó]n|diet[eé]t|metabolis/i.test(s)) return 'Nutrición Clínica';
  if (/medicina\s+general|atenci[oó]n\s+primaria|medicina\s+familiar/i.test(s)) return 'Medicina General';
  return s.trim() || 'Medicina General';
}

export default function PatientMobileCarePlan({
  overview,
  loading = false,
  onRefresh,
}) {
  const [section, setSection] = useState('meds'); // 'meds' | 'nutrition' | 'physio'

  const patient = overview?.patient || null;
  const rawMedications = Array.isArray(overview?.active_medications) ? overview.active_medications : [];
  const vitals = overview?.general_vitals || null;
  const nutrition = overview?.nutrition_summary || null;
  const physio = overview?.physio_summary || null;

  const todayKey = new Date().toISOString().slice(0, 10);
  const medStorageKey = `higea_patient_meds_${patient?.id || 'me'}_${todayKey}`;
  const waterStorageKey = `higea_patient_water_${patient?.id || 'me'}_${todayKey}`;
  const exStorageKey = `higea_patient_ex_${patient?.id || 'me'}_${todayKey}`;
  const aiHydrationCacheKey = `higea_ai_hydration_v1_${patient?.id || 'me'}`;

  const [takenMedIds, setTakenMedIds] = useState({});
  const [waterMl, setWaterMl] = useState(0);
  const [waterReminderFeedback, setWaterReminderFeedback] = useState('');
  const [medAlarmsMap, setMedAlarmsMap] = useState(() => getTrackedMedAlarmMap());
  const [medAlarmToast, setMedAlarmToast] = useState('');
  const [aiHydration, setAiHydration] = useState(null);
  const [loadingHydrationAi, setLoadingHydrationAi] = useState(false);
  const [showHydrationToast, setShowHydrationToast] = useState(false);
  const [doneExIds, setDoneExIds] = useState({});
  const [activeMealIdx, setActiveMealIdx] = useState(0);
  const [activeExIdx, setActiveExIdx] = useState(0);
  const [showPrecautions, setShowPrecautions] = useState(false);
  const [cameraMode, setCameraMode] = useState(false);
  const [aiScannerMode, setAiScannerMode] = useState(null);

  const waterTarget = useMemo(() => {
    const raw = Number(aiHydration?.daily_goal_ml || nutrition?.water_ml_target) || 2500;
    return Math.max(1500, Math.min(3500, Math.round(raw / 250) * 250));
  }, [aiHydration?.daily_goal_ml, nutrition?.water_ml_target]);

  // Calcular automáticamente el límite personalizado de hidratación con IA para el perfil del paciente
  useEffect(() => {
    if (!patient?.id) return undefined;
    let active = true;
    try {
      const cached = localStorage.getItem(aiHydrationCacheKey);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed?.daily_goal_ml) {
          setAiHydration(parsed);
          return undefined;
        }
      }
    } catch {
      // ignore
    }

    setLoadingHydrationAi(true);
    patientApi
      .getAiHydrationGoal()
      .then((res) => {
        if (!active) return;
        const envelope = res?.data || {};
        const data = envelope?.data || envelope;
        if (data?.daily_goal_ml) {
          setAiHydration(data);
          try {
            localStorage.setItem(aiHydrationCacheKey, JSON.stringify(data));
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingHydrationAi(false);
      });

    return () => {
      active = false;
    };
  }, [patient?.id, aiHydrationCacheKey]);

  useEffect(() => {
    try {
      setTakenMedIds(JSON.parse(localStorage.getItem(medStorageKey) || '{}'));
      const savedWater = Number(localStorage.getItem(waterStorageKey) || 0);
      setWaterMl(Math.max(0, Math.min(waterTarget, savedWater)));
      setDoneExIds(JSON.parse(localStorage.getItem(exStorageKey) || '{}'));
    } catch {
      setTakenMedIds({});
      setWaterMl(0);
      setDoneExIds({});
    }
  }, [medStorageKey, waterStorageKey, exStorageKey, waterTarget]);

  // Auto-ocultar aviso animado de meta cumplida tras 7 segundos
  useEffect(() => {
    if (!showHydrationToast) return undefined;
    const t = setTimeout(() => setShowHydrationToast(false), 7000);
    return () => clearTimeout(t);
  }, [showHydrationToast]);

  const toggleMedTaken = (id) => {
    setTakenMedIds((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(medStorageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const addWater = (delta) => {
    setWaterMl((prev) => {
      if (prev >= waterTarget && delta > 0) return waterTarget;
      const next = Math.max(0, Math.min(waterTarget, prev + delta));
      try {
        localStorage.setItem(waterStorageKey, String(next));
      } catch {
        // ignore
      }
      if (prev < waterTarget && next >= waterTarget) {
        setShowHydrationToast(true);
        triggerHaptic(55);
        showNativeNotification({
          title: '¡Meta de hidratación alcanzada! · Higea',
          body: `Completaste tu objetivo personalizado de ${waterTarget} ml hoy. Sigue hidratándote con pequeños sorbos.`,
          id: 8001,
        });
      }
      return next;
    });
  };

  const resetWater = () => {
    setWaterMl(0);
    setShowHydrationToast(false);
    try {
      localStorage.setItem(waterStorageKey, '0');
    } catch {
      // ignore
    }
  };

  const toggleExDone = (id) => {
    setDoneExIds((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(exStorageKey, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  // Unificar medicación activa de la tabla `medications` + recetas de Medicina General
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
        instructions: m.instructions || '',
        foodWarnings: m.food_warnings || '',
        doctorName: m.doctor?.full_name || 'Médico Higea',
        medicalArea: formatMedicalArea(m.doctor?.specialty),
        schedules: Array.isArray(m.schedules) ? m.schedules : [],
        endDateIso: m.end_date ? new Date(`${String(m.end_date).slice(0, 10)}T23:59:59`).toISOString() : null,
      });
    });

    const gmRx = Array.isArray(vitals?.prescriptions) ? vitals.prescriptions : [];
    gmRx.forEach((rx, idx) => {
      const name = rx.medication_name || rx.medication || rx.name;
      if (!name) return;
      const key = `${String(name).toLowerCase().trim()}_${String(rx.dosage || '').toLowerCase().trim()}`;
      if (seen.has(key)) return;
      seen.add(key);
      let computedEndIso = null;
      const daysMatch = String(rx.duration || '').match(/(\d+)\s*d[ií]a/i);
      if (daysMatch) {
        const base = rx.date ? new Date(`${String(rx.date).slice(0, 10)}T23:59:59`) : new Date();
        if (!Number.isNaN(base.getTime())) {
          base.setDate(base.getDate() + Number(daysMatch[1]));
          computedEndIso = base.toISOString();
        }
      }
      list.push({
        id: `gmrx-${rx.id || idx}`,
        name,
        dosage: rx.dosage || '',
        instructions: [rx.frequency, rx.duration, rx.instructions || rx.indication].filter(Boolean).join(' · '),
        foodWarnings: rx.safety_summary || '',
        doctorName: 'Dra. Valeria Méndez Rojas',
        medicalArea: 'Medicina General',
        schedules: [],
        endDateIso: computedEndIso,
      });
    });

    return list;
  }, [rawMedications, vitals?.prescriptions]);

  // Limpieza automática de alarmas cuando una receta vence o es finalizada por el doctor
  useEffect(() => {
    const removed = syncAndCleanupExpiredMedicationAlarms(unifiedMedications);
    if (removed.length > 0) {
      setMedAlarmsMap(getTrackedMedAlarmMap());
      setMedAlarmToast(`Receta finalizada: se desactivó automáticamente la alarma de ${removed[0].name}.`);
      window.setTimeout(() => setMedAlarmToast(''), 5000);
    }
  }, [unifiedMedications]);

  const mealPlan = Array.isArray(nutrition?.meal_plan) ? nutrition.meal_plan : [];
  const activeMeal = mealPlan[activeMealIdx] || mealPlan[0] || null;

  const exercisePlan = Array.isArray(physio?.exercise_plan) ? physio.exercise_plan : [];
  const activeExercise = exercisePlan[activeExIdx] || exercisePlan[0] || null;

  const medsDoneCount = unifiedMedications.filter((m) => takenMedIds[m.id]).length;
  const exDoneCount = exercisePlan.filter((ex, i) => doneExIds[ex.id || `ex-${i}`]).length;
  const waterPct = Math.min(100, Math.round((waterMl / Math.max(1, waterTarget)) * 100));
  const waterGoalReached = waterMl >= waterTarget;

  return (
    <div style={{ padding: '1rem 1.1rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Aviso animado flotante cuando se completa el objetivo diario de hidratación */}
      {showHydrationToast && (
        <div className="pm-hydration-toast" role="status" aria-live="polite">
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.7rem' }}>
            <div
              className="pm-droplet-bounce"
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '13px',
                backgroundColor: 'rgba(255, 255, 255, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Droplets size={20} color="#FFFFFF" />
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '0.84rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '0.32rem' }}>
                <CheckCircle2 size={15} /> ¡Objetivo diario completado!
              </div>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.75rem', color: 'rgba(240, 253, 250, 0.95)', lineHeight: 1.42 }}>
                {aiHydration?.completion_message ||
                  `Alcanzaste tu límite personalizado de ${waterTarget} ml hoy. Sigue tomando pequeños sorbos si tienes sed y no olvides tu meta mañana.`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowHydrationToast(false)}
              aria-label="Cerrar aviso"
              style={{
                border: 'none',
                background: 'rgba(255, 255, 255, 0.16)',
                color: '#FFFFFF',
                width: '26px',
                height: '26px',
                borderRadius: '9px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                cursor: 'pointer',
              }}
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Cabecera */}
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem' }}>
        <div>
          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            Planes sincronizados
          </span>
          <h1 style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 700, color: '#0F172A' }}>
            Mi Plan de Salud
          </h1>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          <button
            type="button"
            onClick={() => setAiScannerMode(section === 'meds' ? 'medication' : 'meal')}
            aria-label="Abrir escáner IA"
            style={{
              height: '38px',
              padding: '0 0.72rem',
              borderRadius: '13px',
              border: '1px solid rgba(13, 148, 136, 0.24)',
              backgroundColor: '#F0FDFA',
              color: '#0F766E',
              fontSize: '0.72rem',
              fontWeight: 700,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.32rem',
              cursor: 'pointer',
            }}
          >
            <Camera size={14} /> Escáner IA
          </button>
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Sincronizar planes"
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
        </div>
      </header>

      {/* Selector segmentado de 3 sub-áreas */}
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
          { id: 'meds', label: 'Medicación', icon: Pill },
          { id: 'nutrition', label: 'Nutrición 3D', icon: Utensils },
          { id: 'physio', label: 'Ejercicios 3D', icon: Dumbbell },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              style={{
                border: 'none',
                borderRadius: '12px',
                padding: '0.5rem 0.3rem',
                fontSize: '0.72rem',
                fontWeight: 700,
                backgroundColor: active ? '#FFFFFF' : 'transparent',
                color: active ? '#0F766E' : '#64748B',
                boxShadow: active ? '0 4px 12px -6px rgba(15, 23, 42, 0.22)' : 'none',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.28rem',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              <Icon size={13} /> {tab.label}
            </button>
          );
        })}
      </div>

      {/* ================== SUB-SECCIÓN 1: MEDICACIÓN ================== */}
      {section === 'meds' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '18px',
              padding: '0.9rem 1rem',
              border: '1px solid rgba(13, 148, 136, 0.16)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.48rem',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0F172A' }}>Progreso de tomas hoy</span>
              <span className="higea-tabular" style={{ fontSize: '0.76rem', fontWeight: 700, color: '#0D9488' }}>
                {medsDoneCount} / {unifiedMedications.length}
              </span>
            </div>
            <div style={{ height: '7px', borderRadius: '999px', backgroundColor: '#F1F5F9', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${unifiedMedications.length ? Math.round((medsDoneCount / unifiedMedications.length) * 100) : 0}%`,
                  height: '100%',
                  borderRadius: '999px',
                  background: 'linear-gradient(90deg, #0D9488 0%, #14B8A6 100%)',
                  transition: 'width 0.35s ease',
                }}
              />
            </div>
          </div>

          {medAlarmToast && (
            <div
              role="status"
              style={{
                padding: '0.68rem 0.85rem',
                borderRadius: '14px',
                backgroundColor: 'rgba(13, 148, 136, 0.1)',
                border: '1px solid rgba(13, 148, 136, 0.25)',
                color: '#0F766E',
                fontSize: '0.75rem',
                fontWeight: 600,
              }}
            >
              {medAlarmToast}
            </div>
          )}

          {unifiedMedications.length === 0 ? (
            <div
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: '20px',
                padding: '1.8rem 1.2rem',
                textAlign: 'center',
                border: '1px solid rgba(15, 23, 42, 0.06)',
                color: '#64748B',
                fontSize: '0.82rem',
              }}
            >
              No tienes medicamentos activos prescritos actualmente.
            </div>
          ) : (
            unifiedMedications.map((med) => {
              const taken = Boolean(takenMedIds[med.id]);
              return (
                <article
                  key={med.id}
                  onClick={() => toggleMedTaken(med.id)}
                  role="button"
                  tabIndex={0}
                  className="pm-tap-card"
                  style={{
                    backgroundColor: taken ? '#F0FDFA' : '#FFFFFF',
                    borderRadius: '20px',
                    padding: '0.95rem',
                    border: taken ? '1.5px solid rgba(13, 148, 136, 0.4)' : '1px solid rgba(15, 23, 42, 0.08)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '12px',
                        backgroundColor: taken ? '#0D9488' : '#F1F5F9',
                        color: taken ? '#FFFFFF' : '#64748B',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      {taken ? <Check size={18} strokeWidth={2.6} /> : <Pill size={17} />}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap', marginBottom: '0.12rem' }}>
                        <span
                          style={{
                            fontSize: '0.63rem',
                            fontWeight: 700,
                            padding: '0.12rem 0.48rem',
                            borderRadius: '999px',
                            backgroundColor: 'rgba(13, 148, 136, 0.12)',
                            color: '#0F766E',
                            textTransform: 'uppercase',
                            letterSpacing: '0.04em',
                          }}
                        >
                          {med.medicalArea}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.9rem', fontWeight: 700, color: taken ? '#0F766E' : '#0F172A', textDecoration: taken ? 'line-through' : 'none' }}>
                        {med.name} {med.dosage}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Asignado por {med.doctorName}</div>
                    </div>
                    <span
                      style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '0.18rem 0.54rem',
                        borderRadius: '999px',
                        backgroundColor: taken ? '#0D9488' : '#F8FAFC',
                        color: taken ? '#FFFFFF' : '#475569',
                      }}
                    >
                      {taken ? 'Tomado' : 'Marcar'}
                    </span>
                  </div>

                  {med.instructions && (
                    <p style={{ margin: 0, fontSize: '0.77rem', color: '#334155', lineHeight: 1.45 }}>
                      {med.instructions}
                    </p>
                  )}

                  {med.schedules.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {med.schedules.map((sc) => (
                        <span
                          key={sc.id}
                          className="higea-tabular"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.24rem',
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            padding: '0.16rem 0.52rem',
                            borderRadius: '999px',
                            backgroundColor: '#FFFFFF',
                            border: '1px solid rgba(13, 148, 136, 0.24)',
                            color: '#0F766E',
                          }}
                        >
                          <Clock size={10} /> {sc.scheduled_time?.slice(0, 5)} · {sc.dose_amount || '1 toma'}
                        </span>
                      ))}
                    </div>
                  )}

                  {med.foodWarnings && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem', color: '#B45309', fontWeight: 600 }}>
                      <AlertTriangle size={12} /> {med.foodWarnings}
                    </div>
                  )}

                  <div
                    style={{ display: 'flex', gap: '0.45rem', marginTop: '0.2rem', paddingTop: '0.45rem', borderTop: '1px solid rgba(15, 23, 42, 0.06)' }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const existingAlarm = medAlarmsMap[med.id];
                        if (existingAlarm) {
                          cancelMedicationClockAlarm(med.id);
                          setMedAlarmsMap(getTrackedMedAlarmMap());
                          setMedAlarmToast(`Alarma de ${med.name} desactivada.`);
                          window.setTimeout(() => setMedAlarmToast(''), 4000);
                          return;
                        }
                        const schedTime = med.schedules?.[0]?.scheduled_time || '';
                        const [hRaw, mRaw] = String(schedTime).split(':');
                        const hour = Number.isFinite(Number(hRaw)) && hRaw !== '' ? Number(hRaw) : 8;
                        const minute = Number.isFinite(Number(mRaw)) && mRaw !== '' ? Number(mRaw) : 0;
                        setMedicationClockAlarm({
                          medId: med.id,
                          name: med.name,
                          dosage: med.dosage,
                          hour,
                          minute,
                          daily: true,
                          endDateIso: med.endDateIso,
                        });
                        setMedAlarmsMap(getTrackedMedAlarmMap());
                        const hh = String(hour).padStart(2, '0');
                        const mm = String(minute).padStart(2, '0');
                        showNativeNotification({
                          title: 'Alarma creada en tu Reloj · Higea',
                          body: `${med.name} ${med.dosage || ''} a las ${hh}:${mm}. Se desactivará automáticamente al finalizar la receta.`,
                          id: 7001,
                        });
                        setMedAlarmToast(
                          `Alarma programada en el Reloj de Android (${hh}:${mm}). Se desactivará al terminar la receta.`
                        );
                        window.setTimeout(() => setMedAlarmToast(''), 5000);
                      }}
                      className={medAlarmsMap[med.id] ? 'btn-primary' : 'btn-ghost-light'}
                      style={{
                        flex: 1,
                        padding: '0.4rem 0.55rem',
                        fontSize: '0.72rem',
                        borderRadius: '10px',
                        color: medAlarmsMap[med.id] ? '#FFFFFF' : '#0F766E',
                      }}
                    >
                      <AlarmClock size={13} />{' '}
                      {medAlarmsMap[med.id]
                        ? `Alarma ${String(medAlarmsMap[med.id].hour).padStart(2, '0')}:${String(
                            medAlarmsMap[med.id].minute
                          ).padStart(2, '0')}`
                        : 'Alarma Reloj'}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        shareClinicalText({
                          title: `Receta Médica Higea · ${med.name}`,
                          text: [
                            `Receta Médica · Clínica Higea (${med.medicalArea})`,
                            `Medicamento: ${med.name} ${med.dosage || ''}`.trim(),
                            `Prescrito por: ${med.doctorName}`,
                            med.instructions ? `Indicaciones: ${med.instructions}` : null,
                            med.foodWarnings ? `Advertencia: ${med.foodWarnings}` : null,
                          ]
                            .filter(Boolean)
                            .join('\n'),
                        });
                      }}
                      className="btn-ghost-light"
                      style={{ flex: 1, padding: '0.4rem 0.55rem', fontSize: '0.72rem', borderRadius: '10px' }}
                    >
                      <Share2 size={13} /> Compartir receta
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {/* ================== SUB-SECCIÓN 2: NUTRICIÓN 3D ================== */}
      {section === 'nutrition' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {!nutrition ? (
            <div
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: '20px',
                padding: '2rem 1.2rem',
                textAlign: 'center',
                border: '1px solid rgba(15, 23, 42, 0.06)',
                color: '#64748B',
                fontSize: '0.82rem',
              }}
            >
              Aún no tienes un plan nutricional 3D asignado por tu nutricionista.
            </div>
          ) : (
            <>
              {/* Metas diarias de macros */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '20px',
                  padding: '0.95rem',
                  border: '1px solid rgba(13, 148, 136, 0.16)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.65rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <div>
                    <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>
                      {nutrition.dietary_pattern || 'Plan clínico'}
                    </div>
                    <strong style={{ fontSize: '0.86rem', color: '#0F172A' }}>
                      {nutrition.primary_goal || 'Control metabólico y balance nutricional'}
                    </strong>
                  </div>
                  <span className="higea-tabular" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.24rem', fontSize: '0.8rem', fontWeight: 800, color: '#0F766E', backgroundColor: '#F0FDFA', padding: '0.28rem 0.62rem', borderRadius: '999px' }}>
                    <Flame size={13} /> {nutrition.kcal_target} kcal
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.4rem' }}>
                  {[
                    { lbl: 'Prot.', val: `${nutrition.protein_g ?? 0}g`, color: '#E11D48' },
                    { lbl: 'Carbs', val: `${nutrition.carbs_g ?? 0}g`, color: '#D97706' },
                    { lbl: 'Grasas', val: `${nutrition.fat_g ?? 0}g`, color: '#65A30D' },
                    { lbl: 'Fibra', val: `${nutrition.fiber_g ?? 0}g`, color: '#0D9488' },
                  ].map((m) => (
                    <div key={m.lbl} style={{ padding: '0.45rem 0.35rem', borderRadius: '11px', backgroundColor: '#F8FAFC', textAlign: 'center' }}>
                      <div style={{ fontSize: '0.62rem', fontWeight: 600, color: '#64748B' }}>{m.lbl}</div>
                      <div className="higea-tabular" style={{ fontSize: '0.82rem', fontWeight: 800, color: m.color }}>{m.val}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Hidratación diaria interactiva con límite personalizado por IA */}
              <div
                style={{
                  backgroundColor: waterGoalReached ? '#F0FDFA' : '#FFFFFF',
                  borderRadius: '18px',
                  padding: '0.9rem 0.95rem',
                  border: waterGoalReached ? '1.5px solid rgba(13, 148, 136, 0.4)' : '1px solid rgba(2, 132, 199, 0.18)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                  transition: 'all 0.25s ease',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.1rem' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', fontWeight: 700, color: waterGoalReached ? '#0F766E' : '#0369A1' }}>
                      <Droplets size={15} /> Hidratación de hoy
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.24rem', fontSize: '0.64rem', fontWeight: 700, color: '#0D9488' }}>
                      <Sparkles size={10} /> {loadingHydrationAi ? 'Calculando límite IA...' : `Límite personalizado IA: ${waterTarget} ml`}
                    </span>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.38rem' }}>
                    <span className="higea-tabular" style={{ fontSize: '0.76rem', fontWeight: 800, color: '#0F172A' }}>
                      {waterMl} / {waterTarget} ml
                    </span>
                    {waterGoalReached ? (
                      <span
                        style={{
                          borderRadius: '999px',
                          backgroundColor: '#0D9488',
                          color: '#FFFFFF',
                          padding: '0.24rem 0.62rem',
                          fontSize: '0.69rem',
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.22rem',
                        }}
                      >
                        <Check size={12} strokeWidth={2.8} /> Completado
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addWater(250)}
                        style={{
                          border: 'none',
                          borderRadius: '999px',
                          backgroundColor: '#0284C7',
                          color: '#FFFFFF',
                          padding: '0.26rem 0.62rem',
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.18rem',
                          cursor: 'pointer',
                        }}
                      >
                        <Plus size={11} /> 250 ml
                      </button>
                    )}
                    {waterMl > 0 && (
                      <button
                        type="button"
                        onClick={resetWater}
                        aria-label="Reiniciar agua de hoy"
                        style={{
                          border: '1px solid rgba(15, 23, 42, 0.1)',
                          backgroundColor: '#FFFFFF',
                          color: '#64748B',
                          width: '26px',
                          height: '26px',
                          borderRadius: '999px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                        }}
                      >
                        <RotateCcw size={11} />
                      </button>
                    )}
                  </div>
                </div>

                <div style={{ height: '7px', borderRadius: '999px', backgroundColor: waterGoalReached ? 'rgba(13, 148, 136, 0.18)' : '#E0F2FE', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${waterPct}%`,
                      height: '100%',
                      borderRadius: '999px',
                      background: waterGoalReached ? 'linear-gradient(90deg, #0D9488 0%, #14B8A6 100%)' : '#0284C7',
                      transition: 'width 0.35s ease',
                    }}
                  />
                </div>

                {waterGoalReached ? (
                  <div style={{ fontSize: '0.71rem', color: '#0F766E', fontWeight: 600, lineHeight: 1.4 }}>
                    ¡Objetivo diario alcanzado! Sigue tomando agua a pequeños sorbos si tienes sed y no lo olvides mañana.
                  </div>
                ) : aiHydration?.rationale ? (
                  <div style={{ fontSize: '0.7rem', color: '#64748B', lineHeight: 1.38 }}>
                    {aiHydration.rationale}
                  </div>
                ) : null}

                {/* Recordatorio nativo de hidratación en Android */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    paddingTop: '0.42rem',
                    borderTop: '1px solid rgba(2, 132, 199, 0.12)',
                    flexWrap: 'wrap',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      const remaining = Math.max(0, waterTarget - waterMl);
                      scheduleNativeReminder({
                        title: 'Hora de tomar agua · Higea',
                        body:
                          remaining > 0
                            ? `Toma un vaso de 250 ml. Te faltan ${remaining} ml para tu meta de hoy (${waterTarget} ml).`
                            : `Mantén tu hidratación con un pequeño sorbo de agua.`,
                        triggerAtMs: Date.now() + 2 * 60 * 60 * 1000,
                        requestCode: 8102,
                      });
                      showNativeNotification({
                        title: 'Recordatorio de agua activado',
                        body: 'Te avisaremos en 2 horas desde tu dispositivo Android para tu próximo vaso de agua.',
                        id: 8103,
                      });
                      setWaterReminderFeedback('Recordatorio de agua programado en 2 horas.');
                      window.setTimeout(() => setWaterReminderFeedback(''), 4000);
                    }}
                    className="btn-ghost-light"
                    style={{ flex: 1, padding: '0.4rem 0.58rem', fontSize: '0.71rem', borderRadius: '10px', color: '#0369A1' }}
                  >
                    <BellRing size={12} /> Recordar en 2h
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const remaining = Math.max(0, waterTarget - waterMl);
                      scheduleNativeReminder({
                        title: 'Hora de tomar agua · Higea',
                        body:
                          remaining > 0
                            ? `Toma un vaso de 250 ml ahora. Llevas ${waterMl} de ${waterTarget} ml hoy.`
                            : `¡Excelente hidratación hoy! Recuerda dar un sorbo de agua si tienes sed.`,
                        triggerAtMs: Date.now() + 6000,
                        requestCode: 8104,
                      });
                      setWaterReminderFeedback('Alerta de agua programada: sonará en 6 segundos.');
                      window.setTimeout(() => setWaterReminderFeedback(''), 5000);
                    }}
                    className="btn-ghost-light"
                    style={{ padding: '0.4rem 0.62rem', fontSize: '0.71rem', borderRadius: '10px', color: '#0F766E' }}
                  >
                    <Droplets size={12} /> Probar (6s)
                  </button>
                </div>
                {waterReminderFeedback && (
                  <div style={{ fontSize: '0.69rem', fontWeight: 600, color: '#0F766E' }}>
                    {waterReminderFeedback}
                  </div>
                )}
              </div>

              {/* Plato 3D Interactivo + selector de tiempos de comida */}
              {mealPlan.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                  <div
                    data-no-tab-swipe="true"
                    style={{ display: 'flex', gap: '0.4rem', overflowX: 'auto', scrollbarWidth: 'none', paddingBottom: '0.1rem' }}
                  >
                    {mealPlan.map((meal, idx) => {
                      const active = idx === activeMealIdx;
                      return (
                        <button
                          key={meal.id || idx}
                          type="button"
                          onClick={() => setActiveMealIdx(idx)}
                          style={{
                            flexShrink: 0,
                            border: active ? '1.5px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.1)',
                            backgroundColor: active ? '#F0FDFA' : '#FFFFFF',
                            color: active ? '#0F766E' : '#475569',
                            borderRadius: '999px',
                            padding: '0.36rem 0.78rem',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          {meal.slot || meal.meal_slot || `Tiempo ${idx + 1}`}
                        </button>
                      );
                    })}
                  </div>

                  <div data-no-tab-swipe="true" style={{ borderRadius: '20px', overflow: 'hidden' }}>
                    <NutritionPlate3DCanvas
                      plateSplit={activeMeal?.plate_split || { vegetables: 42, protein: 30, carbs: 20, fats: 8 }}
                      waterMlTarget={waterTarget}
                      kcal={activeMeal?.kcal || Math.round((nutrition.kcal_target || 1800) / Math.max(1, mealPlan.length))}
                      mealLabel={activeMeal?.slot || activeMeal?.meal_slot || 'Plato Clínico'}
                      mealTitle={activeMeal?.title || ''}
                      mealFoods={Array.isArray(activeMeal?.foods) ? activeMeal.foods.join(', ') : activeMeal?.foods || ''}
                      height={275}
                    />
                  </div>

                  {activeMeal && (
                    <div
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: '18px',
                        padding: '0.9rem 1rem',
                        border: '1px solid rgba(13, 148, 136, 0.16)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '0.3rem',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '0.86rem', color: '#0F172A' }}>{activeMeal.title || activeMeal.slot}</strong>
                        {activeMeal.kcal && (
                          <span className="higea-tabular" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0D9488' }}>
                            {activeMeal.kcal} kcal
                          </span>
                        )}
                      </div>
                      <p style={{ margin: 0, fontSize: '0.78rem', color: '#475569', lineHeight: 1.48 }}>
                        {Array.isArray(activeMeal.foods) ? activeMeal.foods.join(' · ') : activeMeal.foods || activeMeal.description}
                      </p>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ================== SUB-SECCIÓN 3: EJERCICIOS 3D (FISIOTERAPIA) ================== */}
      {section === 'physio' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {!physio || exercisePlan.length === 0 ? (
            <div
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: '20px',
                padding: '2rem 1.2rem',
                textAlign: 'center',
                border: '1px solid rgba(15, 23, 42, 0.06)',
                color: '#64748B',
                fontSize: '0.82rem',
              }}
            >
              Aún no tienes una rutina de ejercicios 3D asignada por tu fisioterapeuta.
            </div>
          ) : (
            <>
              {/* Resumen compacto de rehabilitación */}
              <div
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '18px',
                  padding: '0.82rem 0.95rem',
                  border: '1px solid rgba(13, 148, 136, 0.16)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.45rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <strong style={{ fontSize: '0.84rem', color: '#0F172A', lineHeight: 1.3 }}>
                    {activeExercise?.name || physio.primary_diagnosis || 'Rutina 3D'}
                  </strong>
                  <span className="higea-tabular" style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0F766E', backgroundColor: '#F0FDFA', padding: '0.16rem 0.52rem', borderRadius: '999px', flexShrink: 0 }}>
                    {exDoneCount}/{exercisePlan.length} hoy
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '0.72rem', color: '#64748B' }}>
                    {activeExercise ? `${activeExercise.sets || 3} series × ${activeExercise.reps || 10} reps` : ''} · Sesiones {physio.sessions_completed || 0}/{physio.sessions_planned || 12}
                  </span>
                  {physio.precautions && (
                    <button
                      type="button"
                      onClick={() => setShowPrecautions((v) => !v)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#B45309',
                        fontSize: '0.71rem',
                        fontWeight: 700,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.2rem',
                        cursor: 'pointer',
                        padding: 0,
                      }}
                    >
                      <ShieldAlert size={12} />
                      Precauciones
                      {showPrecautions ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                    </button>
                  )}
                </div>

                {physio.precautions && showPrecautions && (
                  <div style={{ padding: '0.55rem 0.68rem', borderRadius: '10px', backgroundColor: '#FFFBEB', border: '1px solid rgba(245, 158, 11, 0.25)', fontSize: '0.72rem', color: '#92400E', lineHeight: 1.45 }}>
                    {physio.precautions}
                  </div>
                )}
              </div>

              {/* Alternador limpio: Modelo 3D vs. Cámara IA */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                <button
                  type="button"
                  onClick={() => setCameraMode(false)}
                  className={!cameraMode ? 'btn-primary' : 'btn-ghost-light'}
                  style={{ padding: '0.5rem 0.6rem', fontSize: '0.76rem', borderRadius: '13px' }}
                >
                  <Dumbbell size={14} /> Modelo 3D
                </button>
                <button
                  type="button"
                  onClick={() => setCameraMode(true)}
                  className={cameraMode ? 'btn-primary' : 'btn-ghost-light'}
                  style={{ padding: '0.5rem 0.6rem', fontSize: '0.76rem', borderRadius: '13px' }}
                >
                  <Camera size={14} /> Cámara IA
                </button>
              </div>

              {/* Visor 3D Limpio O Entrenador con Cámara IA */}
              {cameraMode && activeExercise ? (
                <PatientMobilePoseCamera
                  exercise={activeExercise}
                  defaultSide={physio.affected_side || 'Derecho'}
                  hasNextExercise={activeExIdx < exercisePlan.length - 1}
                  onCompleteExercise={() => {
                    const exId = activeExercise.id || `ex-${activeExIdx}`;
                    if (!doneExIds[exId]) toggleExDone(exId);
                  }}
                  onNextExercise={() => {
                    setActiveExIdx((prev) => Math.min(exercisePlan.length - 1, prev + 1));
                  }}
                  onClose={() => setCameraMode(false)}
                />
              ) : activeExercise ? (
                <div data-no-tab-swipe="true" style={{ borderRadius: '20px', overflow: 'hidden' }}>
                  <PhysioAnatomy3DCanvas
                    mode="exercise"
                    exerciseKey={activeExercise.animation_key || activeExercise.exercise_key || 'shoulder_flexion'}
                    exerciseSide={/izquierd/i.test(activeExercise.side || physio.affected_side || '') ? 'left' : 'right'}
                    exerciseMotionSpec={activeExercise.motion_spec || null}
                    height={330}
                    compact
                  />
                </div>
              ) : null}

              {/* Lista interactiva de ejercicios */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                {exercisePlan.map((ex, idx) => {
                  const exId = ex.id || `ex-${idx}`;
                  const done = Boolean(doneExIds[exId]);
                  const selected = idx === activeExIdx;
                  return (
                    <article
                      key={exId}
                      style={{
                        backgroundColor: selected ? '#F0FDFA' : '#FFFFFF',
                        borderRadius: '18px',
                        padding: '0.85rem 0.95rem',
                        border: selected ? '1.5px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.08)',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.72rem',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => setActiveExIdx(idx)}
                        aria-label={`Ver ${ex.name} en 3D`}
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '12px',
                          border: 'none',
                          backgroundColor: selected ? '#0D9488' : '#F1F5F9',
                          color: selected ? '#FFFFFF' : '#0F766E',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          cursor: 'pointer',
                        }}
                      >
                        <Play size={15} />
                      </button>

                      <div style={{ flex: 1, minWidth: 0 }} onClick={() => setActiveExIdx(idx)} role="button" tabIndex={0}>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A', textDecoration: done ? 'line-through' : 'none' }}>
                          {ex.name}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#475569' }}>
                          {ex.sets || 3} series × {ex.reps || 10} reps {ex.frequency ? `· ${ex.frequency}` : ''}
                        </div>
                        {ex.instructions && (
                          <div style={{ fontSize: '0.71rem', color: '#64748B', marginTop: '0.15rem', lineHeight: 1.38 }}>
                            {ex.instructions}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleExDone(exId)}
                        aria-label="Marcar ejercicio completado"
                        style={{
                          width: '32px',
                          height: '32px',
                          borderRadius: '10px',
                          border: done ? 'none' : '1.5px solid rgba(13, 148, 136, 0.35)',
                          backgroundColor: done ? '#0D9488' : '#FFFFFF',
                          color: done ? '#FFFFFF' : '#0D9488',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                          cursor: 'pointer',
                        }}
                      >
                        <Check size={16} strokeWidth={2.6} />
                      </button>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {aiScannerMode && (
        <PatientMobileCameraScanner
          initialMode={aiScannerMode}
          onClose={() => setAiScannerMode(null)}
        />
      )}
    </div>
  );
}
