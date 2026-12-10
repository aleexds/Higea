import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowRightCircle,
  Calendar,
  CheckCircle2,
  HeartPulse,
  Layers,
  Save,
  Send,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { clinicalApi } from '../../../services/clinicalApi';

const DEFAULT_VITALS = {
  height_cm: '',
  weight_kg: '',
  heart_rate_bpm: '',
  systolic_bp: '',
  diastolic_bp: '',
  respiratory_rate: '',
  temperature_c: '',
  spo2_pct: '',
  blood_glucose_mg_dl: '',
  chief_complaint: '',
};

function getTomorrowIsoDate() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().slice(0, 10);
}

function deriveMedicalAreaFromSpecialty(specialty = '') {
  const s = String(specialty || '');
  if (/odontolog|ortodon|dent/i.test(s)) return 'Odontología';
  if (/im[aá]genes|radiolog|ultrasonid|rayos\s*x/i.test(s)) return 'Imágenes Médicas';
  if (/fisioterap|rehabilitaci[oó]n|kinesiol|terapia\s+f[ií]sica/i.test(s)) return 'Fisioterapia y Rehabilitación Funcional';
  if (/nutrici[oó]n|diet[eé]t|metabolis/i.test(s)) return 'Nutrición Clínica y Metabolismo';
  if (/medicina\s+general|atenci[oó]n\s+primaria|medicina\s+familiar/i.test(s)) return 'Medicina General';
  return s.trim() || 'Consulta Especializada';
}

function classifyBmi(bmi) {
  if (!bmi || !Number.isFinite(bmi)) return null;
  if (bmi < 18.5) return { label: 'Bajo peso', color: '#0284C7', bg: 'rgba(2, 132, 199, 0.1)' };
  if (bmi < 25) return { label: 'Normopeso', color: '#0D9488', bg: 'rgba(13, 148, 136, 0.12)' };
  if (bmi < 30) return { label: 'Sobrepeso', color: '#D97706', bg: 'rgba(217, 119, 6, 0.12)' };
  return { label: 'Obesidad', color: '#DC2626', bg: 'rgba(220, 38, 38, 0.1)' };
}

export default function GeneralMedPrimaryControlCard({
  detail,
  onRefreshPatient,
  onRunAiSummary,
  aiBusy = false,
}) {
  const [vitals, setVitals] = useState(DEFAULT_VITALS);
  const [loadingVitals, setLoadingVitals] = useState(false);
  const [savingVitals, setSavingVitals] = useState(false);
  const [vitalsFeedback, setVitalsFeedback] = useState(null);
  const [recordMeta, setRecordMeta] = useState(null);

  const [doctors, setDoctors] = useState([]);
  const [referralForm, setReferralForm] = useState({
    doctor_id: '',
    date: getTomorrowIsoDate(),
    time: '09:30',
    modality: 'in_person',
    reason: '',
  });
  const [submittingReferral, setSubmittingReferral] = useState(false);
  const [referralFeedback, setReferralFeedback] = useState(null);

  // Cargar especialistas disponibles para derivación (excluye Medicina General)
  useEffect(() => {
    let active = true;
    clinicalApi
      .getClinicDoctors()
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : [];
        const targetSpecs = list.filter(
          (doc) => !/medicina\s+general|atenci[oó]n\s+primaria|medicina\s+familiar/i.test(doc.specialty || '')
        );
        setDoctors(targetSpecs);
        if (targetSpecs.length > 0) {
          setReferralForm((prev) => (prev.doctor_id ? prev : { ...prev, doctor_id: String(targetSpecs[0].id) }));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Cargar signos vitales guardados del paciente activo
  useEffect(() => {
    if (!detail?.id) return;
    let active = true;
    setLoadingVitals(true);
    setVitalsFeedback(null);
    setReferralFeedback(null);
    clinicalApi
      .getPatientGeneralMedicineRecord(detail.id)
      .then((res) => {
        if (!active) return;
        const rec = res?.data?.record || (res?.data?.height_cm != null || res?.data?.weight_kg != null ? res.data : null);
        setRecordMeta(rec || null);
        if (rec) {
          setVitals({
            height_cm: rec.height_cm ?? '',
            weight_kg: rec.weight_kg ?? '',
            heart_rate_bpm: rec.heart_rate_bpm ?? '',
            systolic_bp: rec.systolic_bp ?? '',
            diastolic_bp: rec.diastolic_bp ?? '',
            respiratory_rate: rec.respiratory_rate ?? '',
            temperature_c: rec.temperature_c ?? '',
            spo2_pct: rec.spo2_pct ?? '',
            blood_glucose_mg_dl: rec.blood_glucose_mg_dl ?? '',
            chief_complaint: rec.chief_complaint || '',
          });
        } else {
          setVitals(DEFAULT_VITALS);
        }
      })
      .catch(() => {
        if (active) setVitals(DEFAULT_VITALS);
      })
      .finally(() => {
        if (active) setLoadingVitals(false);
      });
    return () => {
      active = false;
    };
  }, [detail?.id]);

  // Cálculo de IMC en tiempo real
  const computedBmi = useMemo(() => {
    const h = Number(vitals.height_cm);
    const w = Number(vitals.weight_kg);
    if (!h || !w || h < 40 || w < 5) return null;
    const m = h / 100;
    return Number((w / (m * m)).toFixed(1));
  }, [vitals.height_cm, vitals.weight_kg]);

  const bmiBadge = useMemo(() => classifyBmi(computedBmi), [computedBmi]);

  // Procesos activos del paciente por área médica
  const activeAreasSummary = useMemo(() => {
    const assigned = Array.isArray(detail?.assigned_areas) ? detail.assigned_areas : [];
    const appts = Array.isArray(detail?.appointments) ? detail.appointments : [];
    const studies = Array.isArray(detail?.diagnosticStudies) ? detail.diagnosticStudies : [];
    const orders = Array.isArray(detail?.clinicalOrders) ? detail.clinicalOrders : [];

    const areaMap = new Map();
    assigned.forEach((area) => {
      const clean = String(area || '').trim();
      if (!clean) return;
      areaMap.set(clean.toLowerCase(), {
        name: clean,
        activeAppointments: 0,
        completedAppointments: 0,
        latestReason: null,
        processTag: 'Expediente activo',
      });
    });

    appts.forEach((a) => {
      const areaName = String(a.medical_area || 'Medicina General').trim();
      const key = areaName.toLowerCase();
      if (!areaMap.has(key)) {
        areaMap.set(key, {
          name: areaName,
          activeAppointments: 0,
          completedAppointments: 0,
          latestReason: null,
          processTag: 'Cita programada',
        });
      }
      const entry = areaMap.get(key);
      if (a.status === 'scheduled' || a.status === 'confirmed') {
        entry.activeAppointments += 1;
        entry.processTag = `${entry.activeAppointments} cita(s) activa(s)`;
      } else if (a.status === 'completed') {
        entry.completedAppointments += 1;
      }
      if (!entry.latestReason && a.reason) {
        entry.latestReason = a.reason;
      }
    });

    // Enriquecer Imágenes Médicas con conteo de estudios si existe
    areaMap.forEach((entry) => {
      if (/im[aá]genes|radiolog/i.test(entry.name) && studies.length > 0) {
        entry.extraMeta = `${studies.length} estudio(s) de imagen`;
      }
      if (/medicina\s+general/i.test(entry.name) && orders.length > 0) {
        entry.extraMeta = `${orders.length} orden(es) clínica(s)`;
      }
    });

    return Array.from(areaMap.values());
  }, [detail]);

  const buildVitalsPayload = () => {
    const numOrUndef = (val) => (val === '' || val == null ? undefined : Number(val));
    return {
      height_cm: numOrUndef(vitals.height_cm),
      weight_kg: numOrUndef(vitals.weight_kg),
      bmi: computedBmi ?? undefined,
      heart_rate_bpm: numOrUndef(vitals.heart_rate_bpm),
      systolic_bp: numOrUndef(vitals.systolic_bp),
      diastolic_bp: numOrUndef(vitals.diastolic_bp),
      respiratory_rate: numOrUndef(vitals.respiratory_rate),
      temperature_c: numOrUndef(vitals.temperature_c),
      spo2_pct: numOrUndef(vitals.spo2_pct),
      blood_glucose_mg_dl: numOrUndef(vitals.blood_glucose_mg_dl),
      chief_complaint: vitals.chief_complaint?.trim() || recordMeta?.chief_complaint || 'Primer control de medicina general',
    };
  };

  const persistVitals = async () => {
    const payload = buildVitalsPayload();
    const res = await clinicalApi.savePatientGeneralMedicineRecord(detail.id, payload);
    const saved = res?.data?.record || res?.data || null;
    if (saved) setRecordMeta(saved);
    return saved;
  };

  const handleSaveVitals = async (runAiAfter = false) => {
    if (!detail?.id) return;
    setSavingVitals(true);
    setVitalsFeedback(null);
    try {
      await persistVitals();
      setVitalsFeedback({
        type: 'success',
        text: runAiAfter
          ? 'Signos vitales y datos antropométricos guardados. Generando recomendaciones clínicas con IA...'
          : 'Signos vitales y datos antropométricos guardados correctamente en el expediente.',
      });
      await onRefreshPatient?.();
      if (runAiAfter && onRunAiSummary) {
        await onRunAiSummary();
      }
    } catch (err) {
      setVitalsFeedback({
        type: 'error',
        text: err?.message || 'No se pudieron guardar los signos vitales del paciente.',
      });
    } finally {
      setSavingVitals(false);
    }
  };

  // Construye el resumen estructurado de signos vitales + datos de registro para la cita de referencia
  const buildReferralPreparationNotes = () => {
    const lines = ['[PRIMER CONTROL MEDICINA GENERAL — DATOS CLÍNICOS ADJUNTOS]'];
    const parts = [];
    if (vitals.height_cm) parts.push(`Estatura: ${vitals.height_cm} cm`);
    if (vitals.weight_kg) parts.push(`Peso: ${vitals.weight_kg} kg`);
    if (computedBmi) parts.push(`IMC: ${computedBmi} kg/m²${bmiBadge ? ` (${bmiBadge.label})` : ''}`);
    if (vitals.heart_rate_bpm) parts.push(`Pulso cardíaco: ${vitals.heart_rate_bpm} lpm`);
    if (vitals.systolic_bp && vitals.diastolic_bp) parts.push(`Presión arterial: ${vitals.systolic_bp}/${vitals.diastolic_bp} mmHg`);
    if (vitals.respiratory_rate) parts.push(`Frec. respiratoria: ${vitals.respiratory_rate} rpm`);
    if (vitals.temperature_c) parts.push(`Temperatura: ${vitals.temperature_c} °C`);
    if (vitals.spo2_pct) parts.push(`SpO₂: ${vitals.spo2_pct}%`);
    if (vitals.blood_glucose_mg_dl) parts.push(`Glucemia: ${vitals.blood_glucose_mg_dl} mg/dL`);

    if (parts.length > 0) {
      lines.push(`Signos vitales y antropometría: ${parts.join(' · ')}`);
    } else {
      lines.push('Signos vitales: Pendiente de registro complementario.');
    }

    const profileParts = [];
    if (detail?.blood_type) profileParts.push(`Tipo de sangre: ${detail.blood_type}`);
    if (detail?.allergies) profileParts.push(`Alergias: ${detail.allergies}`);
    if (detail?.chronic_conditions) profileParts.push(`Condiciones crónicas: ${detail.chronic_conditions}`);
    if (profileParts.length > 0) {
      lines.push(`Antecedentes de registro: ${profileParts.join(' · ')}`);
    }
    if (vitals.chief_complaint?.trim()) {
      lines.push(`Observaciones de Medicina General: ${vitals.chief_complaint.trim()}`);
    }
    return lines.join('\n');
  };

  const selectedDoctor = useMemo(
    () => doctors.find((d) => String(d.id) === String(referralForm.doctor_id)) || null,
    [doctors, referralForm.doctor_id]
  );

  const handleReferPatient = async (e) => {
    e.preventDefault();
    if (!detail?.id || !selectedDoctor) return;
    setSubmittingReferral(true);
    setReferralFeedback(null);
    try {
      // Guardar signos vitales si hay al menos un campo lleno para mantener sincronía total
      const hasAnyVital = Boolean(
        vitals.height_cm ||
          vitals.weight_kg ||
          vitals.heart_rate_bpm ||
          vitals.systolic_bp ||
          vitals.diastolic_bp ||
          vitals.temperature_c ||
          vitals.spo2_pct ||
          vitals.blood_glucose_mg_dl
      );
      if (hasAnyVital) {
        await persistVitals();
      }

      const targetArea = deriveMedicalAreaFromSpecialty(selectedDoctor.specialty);
      const customReason = referralForm.reason.trim();
      const fullReason = customReason
        ? `Primer control medicina general — ${customReason}`
        : `Primer control medicina general — Valoración inicial en ${targetArea}`;

      const scheduledAt = new Date(`${referralForm.date}T${referralForm.time}:00`).toISOString();
      const preparationNotes = buildReferralPreparationNotes();

      await clinicalApi.createAppointment({
        patient_id: detail.id,
        doctor_id: Number(selectedDoctor.id),
        medical_area: targetArea,
        scheduled_at: scheduledAt,
        duration_minutes: 30,
        modality: referralForm.modality,
        reason: fullReason,
        preparation_notes: preparationNotes,
      });

      setReferralFeedback({
        type: 'success',
        text: `Paciente referido a ${targetArea} (${selectedDoctor.full_name}) con especificación "Primer control medicina general" y todos sus datos clínicos adjuntos.`,
      });
      setReferralForm((prev) => ({ ...prev, reason: '' }));
      await onRefreshPatient?.();
    } catch (err) {
      setReferralFeedback({
        type: 'error',
        text: err?.message || 'No se pudo programar la cita de derivación.',
      });
    } finally {
      setSubmittingReferral(false);
    }
  };

  if (!detail) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* 1. ÁREAS MÉDICAS Y PROCESOS ACTIVOS DEL PACIENTE */}
      <section className="higea-card" style={{ padding: '1.2rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.6rem',
            flexWrap: 'wrap',
            marginBottom: '0.85rem',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
            <Layers size={16} color="#0D9488" />
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '0.96rem', color: '#0F172A' }}>
              Áreas Médicas y Procesos Activos del Paciente
            </h3>
          </div>
          <span
            style={{
              fontSize: '0.72rem',
              fontWeight: 600,
              padding: '0.2rem 0.65rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(13, 148, 136, 0.1)',
              color: '#0F766E',
            }}
          >
            {activeAreasSummary.length} área(s) activa(s)
          </span>
        </div>

        {activeAreasSummary.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.83rem', color: '#64748B' }}>
            Este paciente todavía no está asignado a otras áreas clínicas. Puedes referirlo desde el módulo inferior.
          </p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.65rem' }}>
            {activeAreasSummary.map((area) => (
              <div
                key={area.name}
                style={{
                  padding: '0.78rem 0.9rem',
                  borderRadius: '12px',
                  backgroundColor: '#F8FAFC',
                  border: '1px solid rgba(13, 148, 136, 0.18)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.25rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.4rem' }}>
                  <strong style={{ fontSize: '0.83rem', color: '#0F172A' }}>{area.name}</strong>
                  <span
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      padding: '0.14rem 0.48rem',
                      borderRadius: '999px',
                      backgroundColor: area.activeAppointments > 0 ? 'rgba(13, 148, 136, 0.14)' : 'rgba(100, 116, 139, 0.12)',
                      color: area.activeAppointments > 0 ? '#0F766E' : '#475569',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {area.processTag}
                  </span>
                </div>
                {area.extraMeta && (
                  <span style={{ fontSize: '0.74rem', color: '#0D9488', fontWeight: 600 }}>{area.extraMeta}</span>
                )}
                {area.latestReason ? (
                  <span style={{ fontSize: '0.75rem', color: '#475569', lineHeight: 1.38 }}>
                    Último proceso: {area.latestReason}
                  </span>
                ) : (
                  <span style={{ fontSize: '0.74rem', color: '#64748B' }}>
                    En cartera activa de {area.name}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. FORMULARIO DE EVALUACIÓN BASE / SIGNOS VITALES + IA */}
      <section className="higea-card" style={{ padding: '1.25rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
            marginBottom: '0.9rem',
          }}
        >
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
              <HeartPulse size={16} color="#0D9488" />
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '0.96rem', color: '#0F172A' }}>
                Evaluación Base y Signos Vitales (Primer Control)
              </h3>
            </div>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#64748B' }}>
              Registra estatura, peso, pulso cardíaco y signos vitales. Se guardan en el expediente, alimentan las recomendaciones IA y se adjuntan automáticamente al referir al paciente.
            </p>
          </div>
          {computedBmi && (
            <div
              className="higea-tabular"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.32rem 0.72rem',
                borderRadius: '999px',
                backgroundColor: bmiBadge?.bg || '#F1F5F9',
                color: bmiBadge?.color || '#0F172A',
                fontSize: '0.78rem',
                fontWeight: 700,
              }}
            >
              <Activity size={14} />
              IMC: {computedBmi} kg/m² · {bmiBadge?.label}
            </div>
          )}
        </div>

        {vitalsFeedback && (
          <div
            style={{
              marginBottom: '0.85rem',
              padding: '0.68rem 0.9rem',
              borderRadius: '11px',
              fontSize: '0.8rem',
              fontWeight: 500,
              backgroundColor: vitalsFeedback.type === 'error' ? '#FEF2F2' : '#F0FDFA',
              border: `1px solid ${vitalsFeedback.type === 'error' ? 'rgba(239, 68, 68, 0.28)' : 'rgba(13, 148, 136, 0.3)'}`,
              color: vitalsFeedback.type === 'error' ? '#991B1B' : '#0F766E',
            }}
          >
            {vitalsFeedback.text}
          </div>
        )}

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '0.7rem',
            opacity: loadingVitals ? 0.6 : 1,
          }}
        >
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
              Estatura (cm)
            </label>
            <input
              type="number"
              step="0.1"
              className="higea-input"
              placeholder="Ej. 172"
              value={vitals.height_cm}
              onChange={(e) => setVitals({ ...vitals, height_cm: e.target.value })}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
              Peso (kg)
            </label>
            <input
              type="number"
              step="0.1"
              className="higea-input"
              placeholder="Ej. 74.5"
              value={vitals.weight_kg}
              onChange={(e) => setVitals({ ...vitals, weight_kg: e.target.value })}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
              Pulso cardíaco (lpm)
            </label>
            <input
              type="number"
              className="higea-input"
              placeholder="Ej. 76"
              value={vitals.heart_rate_bpm}
              onChange={(e) => setVitals({ ...vitals, heart_rate_bpm: e.target.value })}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
              PA Sistólica (mmHg)
            </label>
            <input
              type="number"
              className="higea-input"
              placeholder="Ej. 122"
              value={vitals.systolic_bp}
              onChange={(e) => setVitals({ ...vitals, systolic_bp: e.target.value })}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
              PA Diastólica (mmHg)
            </label>
            <input
              type="number"
              className="higea-input"
              placeholder="Ej. 78"
              value={vitals.diastolic_bp}
              onChange={(e) => setVitals({ ...vitals, diastolic_bp: e.target.value })}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
              Frec. Resp. (rpm)
            </label>
            <input
              type="number"
              className="higea-input"
              placeholder="Ej. 16"
              value={vitals.respiratory_rate}
              onChange={(e) => setVitals({ ...vitals, respiratory_rate: e.target.value })}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
              Temperatura (°C)
            </label>
            <input
              type="number"
              step="0.1"
              className="higea-input"
              placeholder="Ej. 36.6"
              value={vitals.temperature_c}
              onChange={(e) => setVitals({ ...vitals, temperature_c: e.target.value })}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
              Saturación SpO₂ (%)
            </label>
            <input
              type="number"
              className="higea-input"
              placeholder="Ej. 98"
              value={vitals.spo2_pct}
              onChange={(e) => setVitals({ ...vitals, spo2_pct: e.target.value })}
            />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
              Glucemia (mg/dL)
            </label>
            <input
              type="number"
              className="higea-input"
              placeholder="Ej. 104"
              value={vitals.blood_glucose_mg_dl}
              onChange={(e) => setVitals({ ...vitals, blood_glucose_mg_dl: e.target.value })}
            />
          </div>
        </div>

        <div style={{ marginTop: '0.75rem' }}>
          <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
            Observaciones clínicas y motivo de valoración
          </label>
          <input
            className="higea-input"
            placeholder="Ej. Control preventivo inicial, fatiga vespertina leve, se deriva a especialidad para valoración complementaria"
            value={vitals.chief_complaint}
            onChange={(e) => setVitals({ ...vitals, chief_complaint: e.target.value })}
          />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.55rem', flexWrap: 'wrap', marginTop: '0.9rem' }}>
          <button
            type="button"
            disabled={savingVitals || aiBusy}
            onClick={() => handleSaveVitals(false)}
            className="btn-ghost-light"
            style={{ padding: '0.52rem 0.95rem', fontSize: '0.8rem', borderRadius: '11px' }}
          >
            <Save size={14} />
            <span>{savingVitals ? 'Guardando...' : 'Guardar datos'}</span>
          </button>
          <button
            type="button"
            disabled={savingVitals || aiBusy}
            onClick={() => handleSaveVitals(true)}
            className="btn-primary"
            style={{ padding: '0.52rem 1.05rem', fontSize: '0.8rem', borderRadius: '11px' }}
          >
            <Sparkles size={14} />
            <span>
              {savingVitals || aiBusy ? 'Analizando expediente...' : 'Guardar y generar recomendaciones IA'}
            </span>
          </button>
        </div>
      </section>

      {/* 3. REDIRIGIR / REFERIR PACIENTE A OTRA ÁREA MÉDICA */}
      <section
        className="higea-card"
        style={{
          padding: '1.25rem',
          borderColor: 'rgba(13, 148, 136, 0.25)',
          background: 'linear-gradient(180deg, rgba(240, 253, 250, 0.45) 0%, #FFFFFF 36%)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.75rem',
            flexWrap: 'wrap',
            marginBottom: '0.85rem',
          }}
        >
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
              <ArrowRightCircle size={16} color="#0D9488" />
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '0.96rem', color: '#0F172A' }}>
                Redirigir Paciente a Otra Área Médica
              </h3>
            </div>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.78rem', color: '#64748B' }}>
              Programa una cita directa en otra especialidad. Se etiquetará automáticamente como{' '}
              <strong style={{ color: '#0F766E' }}>"Primer control medicina general"</strong> e incluirá los signos vitales y antecedentes del paciente.
            </p>
          </div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.71rem',
              fontWeight: 700,
              padding: '0.24rem 0.65rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(13, 148, 136, 0.14)',
              color: '#0F766E',
            }}
          >
            <Stethoscope size={13} />
            Primer control medicina general
          </span>
        </div>

        {referralFeedback && (
          <div
            style={{
              marginBottom: '0.85rem',
              padding: '0.72rem 0.92rem',
              borderRadius: '11px',
              fontSize: '0.8rem',
              fontWeight: 500,
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              backgroundColor: referralFeedback.type === 'error' ? '#FEF2F2' : '#F0FDFA',
              border: `1px solid ${referralFeedback.type === 'error' ? 'rgba(239, 68, 68, 0.28)' : 'rgba(13, 148, 136, 0.3)'}`,
              color: referralFeedback.type === 'error' ? '#991B1B' : '#0F766E',
            }}
          >
            {referralFeedback.type === 'success' && <CheckCircle2 size={15} />}
            <span>{referralFeedback.text}</span>
          </div>
        )}

        <form onSubmit={handleReferPatient} style={{ display: 'grid', gap: '0.75rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '0.7rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
                Área y especialista destino
              </label>
              <select
                className="higea-input"
                value={referralForm.doctor_id}
                onChange={(e) => setReferralForm({ ...referralForm, doctor_id: e.target.value })}
                required
              >
                {doctors.length === 0 && <option value="">Cargando especialistas...</option>}
                {doctors.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {deriveMedicalAreaFromSpecialty(doc.specialty)} — {doc.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
                Fecha de la cita
              </label>
              <input
                type="date"
                className="higea-input"
                value={referralForm.date}
                onChange={(e) => setReferralForm({ ...referralForm, date: e.target.value })}
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
                Hora
              </label>
              <input
                type="time"
                className="higea-input"
                value={referralForm.time}
                onChange={(e) => setReferralForm({ ...referralForm, time: e.target.value })}
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
                Modalidad
              </label>
              <select
                className="higea-input"
                value={referralForm.modality}
                onChange={(e) => setReferralForm({ ...referralForm, modality: e.target.value })}
              >
                <option value="in_person">Presencial</option>
                <option value="telehealth">Teleconsulta</option>
              </select>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.72rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
              Motivo clínico de referencia (se antepone "Primer control medicina general")
            </label>
            <input
              className="higea-input"
              placeholder="Ej. Valoración nutricional para control glucémico / Evaluación osteomuscular de hombro"
              value={referralForm.reason}
              onChange={(e) => setReferralForm({ ...referralForm, reason: e.target.value })}
            />
          </div>

          <div
            style={{
              padding: '0.7rem 0.85rem',
              borderRadius: '10px',
              backgroundColor: '#F8FAFC',
              border: '1px dashed rgba(13, 148, 136, 0.3)',
              fontSize: '0.75rem',
              color: '#334155',
              lineHeight: 1.5,
            }}
          >
            <div style={{ fontWeight: 700, color: '#0F766E', marginBottom: '0.18rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <Calendar size={13} />
              Datos que se reflejarán automáticamente en la cita del especialista:
            </div>
            <div style={{ whiteSpace: 'pre-line' }}>{buildReferralPreparationNotes()}</div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="submit"
              disabled={submittingReferral || !selectedDoctor}
              className="btn-primary"
              style={{ padding: '0.55rem 1.15rem', fontSize: '0.82rem', borderRadius: '11px' }}
            >
              <Send size={14} />
              <span>
                {submittingReferral ? 'Programando referencia...' : 'Programar cita y referir paciente'}
              </span>
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
