import React, { useState } from 'react';
import {
  Mic,
  MicOff,
  Sparkles,
  Trash2,
  AlertCircle,
  CheckCircle2,
  ShieldAlert,
  ArrowRightLeft,
  Flame,
} from 'lucide-react';
import NutritionPlate3DCanvas from './NutritionPlate3DCanvas';
import { clinicalApi } from '../../../services/clinicalApi';
import { useVoiceDictation } from '../../../hooks/useVoiceDictation';

const MEAL_SLOTS = ['Desayuno', 'Merienda AM', 'Almuerzo', 'Merienda PM', 'Cena'];

const QUICK_EXAMPLES = [
  {
    slot: 'Desayuno',
    text: 'Gallo pinto con 2 huevos fritos, 2 cucharadas de natilla, 1 plátano maduro frito y café con 2 cucharaditas de azúcar',
  },
  {
    slot: 'Almuerzo',
    text: 'Casado con pechuga a la plancha, arroz blanco, frijoles negros, ensalada verde con tomate y fresco natural de cas sin azúcar',
  },
  {
    slot: 'Cena',
    text: 'Dos porciones de pizza de pepperoni con gaseosa regular',
  },
];

export default function NutritionFoodAnalyzerPanel({
  patients = [],
  selectedPatientId,
  onSelectPatient,
  nutritionRecord,
}) {
  const [mealSlot, setMealSlot] = useState('Almuerzo');
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const voice = useVoiceDictation({ lang: 'es-CR' });

  const formatTimer = (sec) => {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleAnalyze = async () => {
    if (!selectedPatientId) return;
    if (voice.isListening) voice.stop();
    const desc = voice.transcript.trim();
    if (desc.length < 4) {
      setErrorMsg('Dicta o escribe los alimentos consumidos para analizar el plato con IA.');
      return;
    }
    setAnalyzing(true);
    setErrorMsg('');
    try {
      const res = await clinicalApi.runNutritionPlateAnalyzer({
        patient_id: selectedPatientId,
        meal_slot: mealSlot,
        meal_description: desc,
      });
      setResult(res?.data || res || null);
    } catch (err) {
      setErrorMsg(err?.message || 'No se pudo analizar la comida con IA.');
    } finally {
      setAnalyzing(false);
    }
  };

  const scoreTone =
    !result
      ? { bg: '#F1F5F9', color: '#475569' }
      : result.meal_score >= 78
        ? { bg: 'rgba(16,185,129,0.14)', color: '#047857' }
        : result.meal_score >= 55
          ? { bg: 'rgba(245,158,11,0.16)', color: '#B45309' }
          : { bg: 'rgba(239,68,68,0.14)', color: '#B91C1C' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Barra superior */}
      <div className="higea-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label htmlFor="nut-scan-patient" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
            Paciente activo:
          </label>
          <select
            id="nut-scan-patient"
            value={selectedPatientId || ''}
            onChange={(e) => {
              onSelectPatient(Number(e.target.value));
              setResult(null);
            }}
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

        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
          {MEAL_SLOTS.map((slot) => (
            <button
              key={slot}
              type="button"
              onClick={() => setMealSlot(slot)}
              style={{
                padding: '0.34rem 0.72rem',
                borderRadius: '999px',
                fontSize: '0.75rem',
                fontWeight: 600,
                border: mealSlot === slot ? '1px solid #0D9488' : '1px solid rgba(15,23,42,0.1)',
                backgroundColor: mealSlot === slot ? '#0D9488' : '#F8FAFC',
                color: mealSlot === slot ? '#FFFFFF' : '#475569',
              }}
            >
              {slot}
            </button>
          ))}
        </div>
      </div>

      {/* Tarjeta de Dictado por Voz / Texto */}
      <div
        className="higea-card"
        style={{
          padding: '1.1rem 1.25rem',
          borderColor: voice.isListening ? 'rgba(239,68,68,0.38)' : 'rgba(13,148,136,0.24)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.7rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.55rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <span
              style={{
                width: '9px',
                height: '9px',
                borderRadius: '999px',
                backgroundColor: voice.isListening ? '#EF4444' : '#0D9488',
                boxShadow: voice.isListening ? '0 0 10px #EF4444' : 'none',
              }}
            />
            <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A' }}>
              Recordatorio 24h por Voz o Texto {voice.isListening ? `· Grabando ${formatTimer(voice.elapsedSec)}` : ''}
            </span>
          </div>

          <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={voice.isListening ? voice.stop : voice.start}
              className={voice.isListening ? 'btn-ghost-light' : 'btn-primary'}
              style={{
                padding: '0.44rem 0.9rem',
                fontSize: '0.78rem',
                ...(voice.isListening ? { color: '#B91C1C', borderColor: 'rgba(239,68,68,0.35)' } : {}),
              }}
            >
              {voice.isListening ? <MicOff size={14} /> : <Mic size={14} />}
              {voice.isListening ? 'Detener micrófono' : 'Dictar comida por voz'}
            </button>
            <button
              type="button"
              disabled={analyzing || !voice.transcript.trim()}
              onClick={handleAnalyze}
              className="btn-primary"
              style={{ padding: '0.44rem 1rem', fontSize: '0.79rem' }}
            >
              <Sparkles size={14} />
              {analyzing ? 'Analizando plato...' : 'Analizar Plato en 3D con IA'}
            </button>
            {voice.transcript && (
              <button type="button" onClick={voice.reset} className="btn-ghost-light" style={{ padding: '0.44rem 0.58rem', color: '#64748B' }}>
                <Trash2 size={14} />
              </button>
            )}
          </div>
        </div>

        <textarea
          rows={2}
          value={voice.interimText ? `${voice.transcript}${voice.transcript ? ' ' : ''}${voice.interimText}` : voice.transcript}
          onChange={(e) => voice.setTranscript(e.target.value)}
          placeholder='Dicta o escribe lo que comió el paciente (ej. "Gallo pinto con 2 huevos, natilla, plátano maduro y café con azúcar")...'
          className="higea-input"
          style={{ padding: '0.6rem 0.85rem', fontSize: '0.83rem', resize: 'vertical' }}
        />

        {/* Ejemplos clínicos rápidos */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
          <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748B' }}>Ejemplos rápidos:</span>
          {QUICK_EXAMPLES.map((ex, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                setMealSlot(ex.slot);
                voice.setTranscript(ex.text);
              }}
              style={{
                padding: '0.24rem 0.62rem',
                borderRadius: '999px',
                border: '1px solid rgba(15,23,42,0.1)',
                backgroundColor: '#F8FAFC',
                fontSize: '0.71rem',
                color: '#334155',
              }}
            >
              {ex.slot}: {ex.text.slice(0, 38)}…
            </button>
          ))}
        </div>

        {(voice.error || errorMsg) && (
          <div style={{ fontSize: '0.78rem', color: '#B91C1C', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            <AlertCircle size={14} /> {voice.error || errorMsg}
          </div>
        )}
      </div>

      {/* Resultado lado a lado: Plato 3D reconstruido + Veredicto Bromatológico e Intercambios */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.2rem', alignItems: 'start' }}>
        <NutritionPlate3DCanvas
          plateSplit={result?.plate_split || { vegetables: 40, protein: 30, carbs: 20, fats: 10 }}
          detectedItems={result?.detected_items || null}
          waterMlTarget={nutritionRecord?.water_ml_target || 2400}
          kcal={result?.kcal || 0}
          mealLabel={result ? `${result.meal_slot} Analizado` : `Vista Previa · ${mealSlot}`}
          mealTitle={mealSlot}
          mealFoods={voice.transcript || ''}
          height={410}
        />

        <div className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          {!result ? (
            <div style={{ padding: '2rem 1rem', textAlign: 'center', color: '#64748B', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.6rem' }}>
              <Flame size={30} color="#0D9488" />
              <strong style={{ color: '#0F172A', fontSize: '0.95rem' }}>Escáner Bromatológico IA Listo</strong>
              <p style={{ margin: 0, fontSize: '0.81rem', maxWidth: '340px', lineHeight: 1.55 }}>
                Dicta o elige un ejemplo arriba y presiona «Analizar Plato en 3D con IA» para estimar calorías, macronutrientes, carga glucémica e intercambios saludables.
              </p>
            </div>
          ) : (
            <>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#0D9488' }}>
                  Resultado Clínico IA ({result.ai_model || 'DeepSeek'})
                </span>
                <span style={{ padding: '0.28rem 0.72rem', borderRadius: '999px', fontSize: '0.82rem', fontWeight: 700, backgroundColor: scoreTone.bg, color: scoreTone.color }}>
                  Puntaje: {result.meal_score} / 100
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.55rem' }}>
                {[
                  { lbl: 'Calorías', val: `${result.kcal} kcal` },
                  { lbl: 'Proteína', val: `${result.protein_g} g` },
                  { lbl: 'Carbohidratos', val: `${result.carbs_g} g` },
                  { lbl: 'Grasas', val: `${result.fat_g} g` },
                  { lbl: 'Fibra', val: `${result.fiber_g} g` },
                  { lbl: 'Impacto Glucémico', val: result.glycemic_impact },
                ].map((k) => (
                  <div key={k.lbl} style={{ padding: '0.62rem 0.72rem', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.08)' }}>
                    <div style={{ fontSize: '0.68rem', color: '#64748B', fontWeight: 600 }}>{k.lbl}</div>
                    <div className="higea-tabular" style={{ fontSize: '0.96rem', fontWeight: 700, color: '#0F172A' }}>{k.val}</div>
                  </div>
                ))}
              </div>

              {Array.isArray(result.detected_items) && result.detected_items.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#475569' }}>Alimentos en el plato 3D:</span>
                  {result.detected_items.map((item, idx) => (
                    <span
                      key={`${item.name}-${idx}`}
                      style={{
                        padding: '0.2rem 0.62rem',
                        borderRadius: '999px',
                        fontSize: '0.73rem',
                        fontWeight: 600,
                        backgroundColor: 'rgba(13, 148, 136, 0.1)',
                        color: '#0F766E',
                        border: '1px solid rgba(13, 148, 136, 0.22)',
                      }}
                    >
                      {item.name} · {item.share_pct}%
                    </span>
                  ))}
                </div>
              )}

              <p style={{ margin: 0, fontSize: '0.83rem', color: '#1E293B', lineHeight: 1.58 }}>
                {result.clinical_verdict}
              </p>

              {result.condition_alert && (
                <div style={{ padding: '0.7rem 0.85rem', borderRadius: '11px', backgroundColor: '#FFFBEB', border: '1px solid rgba(245,158,11,0.3)', fontSize: '0.78rem', color: '#92400E', display: 'flex', gap: '0.45rem', alignItems: 'flex-start' }}>
                  <ShieldAlert size={15} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                  <span>{result.condition_alert}</span>
                </div>
              )}

              {Array.isArray(result.healthy_swaps) && result.healthy_swaps.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#0F766E', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                    <ArrowRightLeft size={14} /> Intercambios Saludables Recomendados
                  </div>
                  {result.healthy_swaps.map((sw, idx) => (
                    <div key={idx} style={{ padding: '0.58rem 0.78rem', borderRadius: '10px', backgroundColor: '#F4FAF9', border: '1px solid rgba(13,148,136,0.2)', fontSize: '0.79rem', color: '#1E293B', display: 'flex', gap: '0.45rem', alignItems: 'flex-start' }}>
                      <CheckCircle2 size={14} color="#0D9488" style={{ flexShrink: 0, marginTop: '0.14rem' }} />
                      <span>{sw}</span>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
