import React, { useEffect, useMemo, useState } from 'react';
import {
  Save,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Calculator,
  FlaskConical,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import NutritionBody3DCanvas from './NutritionBody3DCanvas';
import { clinicalApi } from '../../../services/clinicalApi';

const ACTIVITY_OPTIONS = [
  { value: 'sedentary', label: 'Sedentario (×1.2)', factor: 1.2 },
  { value: 'light', label: 'Ligera · 1–3 días/sem (×1.375)', factor: 1.375 },
  { value: 'moderate', label: 'Moderada · 3–5 días/sem (×1.55)', factor: 1.55 },
  { value: 'active', label: 'Activa · 6–7 días/sem (×1.725)', factor: 1.725 },
  { value: 'athlete', label: 'Atleta / Doble sesión (×1.9)', factor: 1.9 },
];

const DIETARY_PATTERNS = [
  'Mediterránea balanceada',
  'Bajo índice glucémico mediterráneo',
  'Mediterránea rica en omega-3 y proteína',
  'Alta en proteína (recomposición)',
  'DASH (control cardiovascular)',
  'Vegetariana clínica',
  'Baja en FODMAP / digestiva',
];

function calcAgeYears(dob) {
  if (!dob) return 35;
  const d = new Date(dob);
  if (Number.isNaN(d.getTime())) return 35;
  return Math.max(15, Math.min(95, Math.floor((Date.now() - d.getTime()) / (365.25 * 24 * 60 * 60 * 1000))));
}

export default function NutritionBodyScanner3DPanel({
  patients = [],
  selectedPatientId,
  selectedPatient,
  onSelectPatient,
  nutritionRecord,
  onSaveRecord,
  saving = false,
}) {
  const [projectionWeeks, setProjectionWeeks] = useState(0); // 0 = Hoy, 12 = Proyección 12 semanas
  const [prognosis, setPrognosis] = useState(null);
  const [loadingPrognosis, setLoadingPrognosis] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    setProjectionWeeks(0);
    setPrognosis(null);
    setFeedback(null);
  }, [selectedPatientId]);

  const weight = Number(nutritionRecord?.weight_kg) || 70;
  const heightCm = Number(nutritionRecord?.height_cm) || 170;
  const waist = Number(nutritionRecord?.waist_cm) || 84;
  const hip = Number(nutritionRecord?.hip_cm) || 96;
  const bodyFat = Number(nutritionRecord?.body_fat_pct) || 24;
  const muscle = Number(nutritionRecord?.muscle_mass_pct) || 38;
  const visceral = Number(nutritionRecord?.visceral_fat_level) || 7;
  const waterPct = Number(nutritionRecord?.water_pct) || 55;
  const labs = nutritionRecord?.biochemical_markers || {};

  // Cálculos clínicos en vivo (Mifflin-St Jeor, IMC, ICC, Agua)
  const computed = useMemo(() => {
    const hm = Math.max(1.2, heightCm / 100);
    const bmi = Number((weight / (hm * hm)).toFixed(1));
    const whr = Number((waist / Math.max(50, hip)).toFixed(2));
    const age = calcAgeYears(selectedPatient?.date_of_birth);
    const isFemale = selectedPatient?.gender === 'F';
    const bmr = Math.round(10 * weight + 6.25 * heightCm - 5 * age + (isFemale ? -161 : 5));
    const act = ACTIVITY_OPTIONS.find((a) => a.value === (nutritionRecord?.activity_level || 'moderate')) || ACTIVITY_OPTIONS[2];
    const tdee = Math.round(bmr * act.factor);
    const waterRec = Math.round((weight * 35) / 50) * 50;

    let bmiCat = 'Normopeso';
    if (bmi < 18.5) bmiCat = 'Bajo peso';
    else if (bmi >= 30) bmiCat = 'Obesidad';
    else if (bmi >= 25) bmiCat = 'Sobrepeso';

    return { bmi, bmiCat, whr, bmr, tdee, waterRec, age };
  }, [weight, heightCm, waist, hip, selectedPatient, nutritionRecord?.activity_level]);

  // Proyección 3D interpolada (si el usuario mueve el slider de 0 a 12 semanas)
  const target12w = useMemo(() => {
    if (prognosis?.projected_12w) return prognosis.projected_12w;
    const isGain = /ganancia|aument|hipertrof/i.test(nutritionRecord?.primary_goal || '');
    return {
      weight_kg: Number((isGain ? weight + 2.4 : Math.max(46, weight - 4.0)).toFixed(1)),
      body_fat_pct: Number((isGain ? Math.max(10, bodyFat - 0.5) : Math.max(11, bodyFat - 3.5)).toFixed(1)),
      muscle_mass_pct: Number(Math.min(54, muscle + (isGain ? 2.2 : 1.2)).toFixed(1)),
      waist_cm: Number((isGain ? waist : Math.max(60, waist - 5.0)).toFixed(1)),
      visceral_fat_level: Math.max(2, isGain ? visceral : visceral - 2),
    };
  }, [prognosis, nutritionRecord?.primary_goal, weight, bodyFat, muscle, waist, visceral]);

  const morphRatio = projectionWeeks / 12;
  const displayMetrics = useMemo(
    () => ({
      weightKg: Number((weight + (target12w.weight_kg - weight) * morphRatio).toFixed(1)),
      heightCm,
      waistCm: Number((waist + (target12w.waist_cm - waist) * morphRatio).toFixed(1)),
      hipCm: Number((hip + ((target12w.waist_cm - waist) * 0.45) * morphRatio).toFixed(1)),
      bodyFatPct: Number((bodyFat + (target12w.body_fat_pct - bodyFat) * morphRatio).toFixed(1)),
      muscleMassPct: Number((muscle + (target12w.muscle_mass_pct - muscle) * morphRatio).toFixed(1)),
      visceralFatLevel: Math.round(visceral + (target12w.visceral_fat_level - visceral) * morphRatio),
      waterPct: Number((waterPct + morphRatio * 2.2).toFixed(1)),
    }),
    [weight, heightCm, waist, hip, bodyFat, muscle, visceral, waterPct, target12w, morphRatio]
  );

  const patchField = (patch) => {
    if (!nutritionRecord) return;
    onSaveRecord({ ...nutritionRecord, ...patch }, false);
  };

  const patchLab = (key, val) => {
    if (!nutritionRecord) return;
    onSaveRecord(
      {
        ...nutritionRecord,
        biochemical_markers: {
          ...labs,
          [key]: val === '' ? '' : Number(val),
          updated_at: new Date().toISOString().slice(0, 10),
        },
      },
      false
    );
  };

  const handleApplyMifflinToTargets = () => {
    if (!nutritionRecord) return;
    const isLoss = /p[eé]rdida|visceral|reducci[oó]n|gluc/i.test(nutritionRecord.primary_goal || '');
    const isGain = /ganancia|hipertrof|aument/i.test(nutritionRecord.primary_goal || '');
    const targetKcal = Math.max(1250, Math.round((isLoss ? computed.tdee - 380 : isGain ? computed.tdee + 260 : computed.tdee) / 10) * 10);
    const protG = Math.round(weight * (isGain ? 2.0 : 1.65));
    const fatG = Math.round((targetKcal * 0.28) / 9);
    const carbsG = Math.max(90, Math.round((targetKcal - protG * 4 - fatG * 9) / 4));
    patchField({
      kcal_target: targetKcal,
      protein_g: protG,
      carbs_g: carbsG,
      fat_g: fatG,
      water_ml_target: computed.waterRec,
    });
    setFeedback({
      type: 'success',
      text: `Metas recalculadas por Mifflin-St Jeor: ${targetKcal} kcal (P ${protG}g · C ${carbsG}g · G ${fatG}g · Agua ${computed.waterRec} ml). Guarda para persistir en MySQL.`,
    });
  };

  const handleRunMetabolicPrognosis = async () => {
    if (!selectedPatientId) return;
    setLoadingPrognosis(true);
    setFeedback(null);
    try {
      const res = await clinicalApi.runNutritionMetabolicPrognosis({ patient_id: selectedPatientId });
      const data = res?.data || res || null;
      setPrognosis(data);
      setProjectionWeeks(12);
      setFeedback({
        type: 'success',
        text: `Proyección metabólica 3D a 12 semanas calculada con IA (${data?.ai_model || 'DeepSeek'}). Desliza el control para ver la transformación corporal 3D.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo calcular la proyección metabólica IA.' });
    } finally {
      setLoadingPrognosis(false);
    }
  };

  const handleSaveAnthropometry = async () => {
    if (!nutritionRecord) return;
    setFeedback(null);
    const history = Array.isArray(nutritionRecord.anthropometry_history) ? nutritionRecord.anthropometry_history : [];
    const today = new Date().toISOString().slice(0, 10);
    const snapshot = {
      id: `ant-${Date.now()}`,
      date: today,
      weight_kg: weight,
      body_fat_pct: bodyFat,
      muscle_mass_pct: muscle,
      waist_cm: waist,
      visceral_fat_level: visceral,
      bmi: computed.bmi,
    };
    const filtered = history.filter((h) => h.date !== today);
    const ok = await onSaveRecord(
      {
        ...nutritionRecord,
        anthropometry_history: [...filtered, snapshot],
      },
      true
    );
    setFeedback(
      ok
        ? { type: 'success', text: 'Evaluación antropométrica, biomarcadores y escaneo 3D guardados en MySQL.' }
        : { type: 'error', text: 'No se pudo guardar la evaluación nutricional.' }
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Barra superior */}
      <div className="higea-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label htmlFor="nut-body-patient" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
            Paciente activo:
          </label>
          <select
            id="nut-body-patient"
            value={selectedPatientId || ''}
            onChange={(e) => onSelectPatient(Number(e.target.value))}
            className="higea-input"
            style={{ width: 'auto', minWidth: '240px', padding: '0.48rem 0.85rem', fontSize: '0.84rem' }}
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.user?.full_name || `Paciente #${p.id}`} · {p.medical_record_number || ''}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={loadingPrognosis || !selectedPatientId}
            onClick={handleRunMetabolicPrognosis}
            className="btn-ghost-light"
            style={{ padding: '0.54rem 0.98rem', fontSize: '0.8rem', color: '#0F766E', borderColor: 'rgba(13,148,136,0.35)' }}
          >
            <Sparkles size={15} />
            {loadingPrognosis ? 'Proyectando 12 sem...' : 'Proyector IA 12 Semanas'}
          </button>
          <button
            type="button"
            disabled={saving || !nutritionRecord}
            onClick={handleSaveAnthropometry}
            className="btn-primary"
            style={{ padding: '0.56rem 1.15rem', fontSize: '0.82rem' }}
          >
            <Save size={15} />
            {saving ? 'Guardando...' : 'Guardar Antropometría en MySQL'}
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          style={{
            padding: '0.8rem 1rem',
            borderRadius: '13px',
            backgroundColor: feedback.type === 'error' ? 'rgba(239,68,68,0.08)' : 'rgba(13,148,136,0.1)',
            border: feedback.type === 'error' ? '1px solid rgba(239,68,68,0.25)' : '1px solid rgba(13,148,136,0.24)',
            color: feedback.type === 'error' ? '#B91C1C' : '#0F766E',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
          }}
        >
          {feedback.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Grid principal: Escáner 3D + Proyector 12 semanas | Formulario Antropometría + Biomarcadores */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(380px, 1fr))', gap: '1.2rem', alignItems: 'start' }}>
        {/* Columna izquierda: Holograma Corporal 3D con Morphing en tiempo real */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <NutritionBody3DCanvas
            weightKg={displayMetrics.weightKg}
            heightCm={displayMetrics.heightCm}
            waistCm={displayMetrics.waistCm}
            hipCm={displayMetrics.hipCm}
            bodyFatPct={displayMetrics.bodyFatPct}
            muscleMassPct={displayMetrics.muscleMassPct}
            visceralFatLevel={displayMetrics.visceralFatLevel}
            waterPct={displayMetrics.waterPct}
            height={480}
            title="ESCÁNER CORPORAL METABÓLICO 3D"
            badgeText={projectionWeeks === 0 ? 'ESTADO ACTUAL (HOY)' : `PROYECCIÓN SEMANA ${projectionWeeks}`}
          />

          {/* Slider Morphing Temporal 3D (Hoy -> Semana 12) */}
          <div className="higea-card" style={{ padding: '1rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <SlidersHorizontal size={14} color="#0D9488" /> Simulador de Transformación Corporal 3D
              </span>
              <span style={{ fontSize: '0.76rem', fontWeight: 700, color: '#0D9488' }}>
                {projectionWeeks === 0 ? 'Hoy (Semana 0)' : `Proyección Semana ${projectionWeeks} / 12`}
              </span>
            </div>

            <input
              type="range"
              min={0}
              max={12}
              step={1}
              value={projectionWeeks}
              onChange={(e) => setProjectionWeeks(Number(e.target.value))}
              style={{ width: '100%', accentColor: '#0D9488' }}
            />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.45rem', textAlign: 'center' }}>
              {[
                { lbl: 'Peso', val: `${displayMetrics.weightKg} kg` },
                { lbl: 'Grasa', val: `${displayMetrics.bodyFatPct}%` },
                { lbl: 'Músculo', val: `${displayMetrics.muscleMassPct}%` },
                { lbl: 'Cintura', val: `${displayMetrics.waistCm} cm` },
              ].map((m) => (
                <div key={m.lbl} style={{ padding: '0.42rem', borderRadius: '9px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.07)' }}>
                  <div style={{ fontSize: '0.66rem', color: '#64748B', fontWeight: 600 }}>{m.lbl}</div>
                  <div className="higea-tabular" style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A' }}>{m.val}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Tarjeta de Pronóstico IA si se ejecutó */}
          {prognosis && (
            <div className="higea-card" style={{ padding: '1.05rem 1.15rem', borderColor: 'rgba(13,148,136,0.3)', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.07em', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Sparkles size={14} /> Proyección Metabólica IA (12 Semanas)
                </span>
                <span style={{ fontSize: '0.73rem', fontWeight: 700, color: '#0F766E', backgroundColor: 'rgba(13,148,136,0.12)', padding: '0.18rem 0.55rem', borderRadius: '999px' }}>
                  Índice Metabólico: {prognosis.metabolic_score}/100
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#1E293B', lineHeight: 1.55 }}>{prognosis.prognosis_summary}</p>
              {Array.isArray(prognosis.drug_nutrient_alerts) && prognosis.drug_nutrient_alerts.length > 0 && (
                <div style={{ padding: '0.62rem 0.78rem', borderRadius: '10px', backgroundColor: '#FFFBEB', border: '1px solid rgba(245,158,11,0.3)', fontSize: '0.76rem', color: '#92400E', display: 'flex', alignItems: 'flex-start', gap: '0.4rem' }}>
                  <ShieldAlert size={14} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                  <span>{prognosis.drug_nutrient_alerts[0]}</span>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Columna derecha: Calculadora Mifflin-St Jeor + Bioimpedancia + Biomarcadores */}
        <div className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Tira Mifflin-St Jeor automática */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.55rem' }}>
            {[
              { label: 'IMC', val: computed.bmi, sub: computed.bmiCat },
              { label: 'TMB Mifflin', val: `${computed.bmr}`, sub: 'kcal/día basal' },
              { label: 'GET (TDEE)', val: `${computed.tdee}`, sub: 'kcal mantenimiento' },
              { label: 'ICC', val: computed.whr, sub: 'Cintura / Cadera' },
            ].map((k) => (
              <div key={k.label} style={{ padding: '0.62rem 0.7rem', borderRadius: '11px', backgroundColor: '#F4FAF9', border: '1px solid rgba(13,148,136,0.18)' }}>
                <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#0F766E', textTransform: 'uppercase' }}>{k.label}</div>
                <div className="higea-tabular" style={{ fontSize: '1.08rem', fontWeight: 700, color: '#0F172A' }}>{k.val}</div>
                <div style={{ fontSize: '0.66rem', color: '#64748B' }}>{k.sub}</div>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0F172A' }}>Antropometría y Bioimpedancia</span>
            <button type="button" onClick={handleApplyMifflinToTargets} className="btn-ghost-light" style={{ padding: '0.35rem 0.72rem', fontSize: '0.73rem', color: '#0F766E' }}>
              <Calculator size={13} /> Autocalcular Kcal/Macros (Mifflin-St Jeor)
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.65rem' }}>
            {[
              { lbl: 'Peso (kg)', key: 'weight_kg', val: weight, step: '0.1' },
              { lbl: 'Estatura (cm)', key: 'height_cm', val: heightCm, step: '0.5' },
              { lbl: 'Cintura (cm)', key: 'waist_cm', val: waist, step: '0.5' },
              { lbl: 'Cadera (cm)', key: 'hip_cm', val: hip, step: '0.5' },
              { lbl: '% Grasa Corp.', key: 'body_fat_pct', val: bodyFat, step: '0.1' },
              { lbl: '% Masa Musc.', key: 'muscle_mass_pct', val: muscle, step: '0.1' },
              { lbl: 'Grasa Visceral', key: 'visceral_fat_level', val: visceral, step: '1' },
              { lbl: '% Agua Corp.', key: 'water_pct', val: waterPct, step: '0.1' },
            ].map((f) => (
              <div key={f.key}>
                <label style={{ display: 'block', fontSize: '0.71rem', fontWeight: 600, color: '#475569', marginBottom: '0.22rem' }}>
                  {f.lbl}
                </label>
                <input
                  type="number"
                  step={f.step}
                  value={f.val}
                  onChange={(e) => patchField({ [f.key]: Number(e.target.value) })}
                  className="higea-input"
                  style={{ padding: '0.45rem 0.6rem', fontSize: '0.82rem' }}
                />
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.7rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: '#334155', marginBottom: '0.24rem' }}>
                Nivel de actividad física
              </label>
              <select
                value={nutritionRecord?.activity_level || 'moderate'}
                onChange={(e) => patchField({ activity_level: e.target.value })}
                className="higea-input"
                style={{ padding: '0.48rem 0.7rem', fontSize: '0.8rem' }}
              >
                {ACTIVITY_OPTIONS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: '#334155', marginBottom: '0.24rem' }}>
                Patrón dietario clínico
              </label>
              <select
                value={nutritionRecord?.dietary_pattern || DIETARY_PATTERNS[0]}
                onChange={(e) => patchField({ dietary_pattern: e.target.value })}
                className="higea-input"
                style={{ padding: '0.48rem 0.7rem', fontSize: '0.8rem' }}
              >
                {DIETARY_PATTERNS.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: '#334155', marginBottom: '0.24rem' }}>
              Objetivo clínico nutricional principal
            </label>
            <input
              type="text"
              value={nutritionRecord?.primary_goal || ''}
              onChange={(e) => patchField({ primary_goal: e.target.value })}
              placeholder="Ej. Control glucémico y reducción de grasa visceral preservando masa magra"
              className="higea-input"
              style={{ padding: '0.52rem 0.78rem', fontSize: '0.82rem' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.74rem', fontWeight: 600, color: '#334155', marginBottom: '0.24rem' }}>
              Alergias e intolerancias alimentarias
            </label>
            <input
              type="text"
              value={nutritionRecord?.allergies_intolerances || ''}
              onChange={(e) => patchField({ allergies_intolerances: e.target.value })}
              placeholder="Ej. Intolerancia a la lactosa, alergia a mariscos, sensibilidad al gluten..."
              className="higea-input"
              style={{ padding: '0.52rem 0.78rem', fontSize: '0.82rem' }}
            />
          </div>

          {/* Biomarcadores Nutricionales */}
          <div style={{ borderTop: '1px solid rgba(15,23,42,0.08)', paddingTop: '0.85rem' }}>
            <div style={{ fontSize: '0.78rem', fontWeight: 700, color: '#0F172A', marginBottom: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <FlaskConical size={14} color="#0D9488" /> Biomarcadores Metabólicos y Nutricionales
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.55rem' }}>
              {[
                { key: 'glucose_mg_dl', lbl: 'Glucosa (mg/dL)' },
                { key: 'hba1c_pct', lbl: 'HbA1c (%)' },
                { key: 'ldl', lbl: 'LDL (mg/dL)' },
                { key: 'hdl', lbl: 'HDL (mg/dL)' },
                { key: 'triglycerides', lbl: 'Triglicéridos' },
                { key: 'total_cholesterol', lbl: 'Colesterol Tot.' },
                { key: 'vitamin_d', lbl: 'Vit. D (ng/mL)' },
                { key: 'ferritin', lbl: 'Ferritina' },
              ].map((b) => (
                <div key={b.key}>
                  <label style={{ display: 'block', fontSize: '0.68rem', fontWeight: 600, color: '#64748B', marginBottom: '0.18rem' }}>
                    {b.lbl}
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={labs[b.key] ?? ''}
                    onChange={(e) => patchLab(b.key, e.target.value)}
                    placeholder="—"
                    className="higea-input"
                    style={{ padding: '0.4rem 0.55rem', fontSize: '0.79rem' }}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
