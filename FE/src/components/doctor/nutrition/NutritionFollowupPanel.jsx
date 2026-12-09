import React, { useEffect, useMemo, useState } from 'react';
import {
  TrendingUp,
  Mic,
  MicOff,
  Save,
  CheckCircle2,
  AlertCircle,
  Trash2,
  ClipboardCheck,
  Sparkles,
  ArrowRight,
  Layers,
} from 'lucide-react';
import { useVoiceDictation } from '../../../hooks/useVoiceDictation';
import NutritionBody3DCanvas from './NutritionBody3DCanvas';
import { clinicalApi } from '../../../services/clinicalApi';

function SimpleSvgChart({ title, subtitle, series = [], yUnit = '' }) {
  const width = 500;
  const height = 205;
  const padL = 42;
  const padR = 18;
  const padT = 18;
  const padB = 30;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const allVals = series.flatMap((s) => s.points.map((p) => Number(p.value) || 0));
  const minVal = allVals.length ? Math.floor(Math.min(...allVals) - 3) : 0;
  const maxVal = allVals.length ? Math.ceil(Math.max(...allVals) + 3) : 100;
  const labels = series[0]?.points?.map((p) => p.label) || [];
  const count = Math.max(1, labels.length);

  const xPos = (i) => (count === 1 ? padL + plotW / 2 : padL + (i / (count - 1)) * plotW);
  const yPos = (v) => padT + plotH - ((Number(v) - minVal) / Math.max(1, maxVal - minVal)) * plotH;
  const yTicks = [0, 0.5, 1].map((r) => Number((minVal + r * (maxVal - minVal)).toFixed(1)));

  return (
    <div className="higea-card" style={{ padding: '1.1rem 1.2rem', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.45rem' }}>
        <div>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '0.96rem', fontWeight: 600, color: '#0F172A' }}>{title}</h3>
          {subtitle && <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{subtitle}</div>}
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          {series.map((s) => (
            <span key={s.name} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem', fontSize: '0.7rem', fontWeight: 600, color: '#334155' }}>
              <span style={{ width: '9px', height: '9px', borderRadius: '999px', backgroundColor: s.color }} />
              {s.name}
            </span>
          ))}
        </div>
      </div>

      <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }}>
        {yTicks.map((tk) => (
          <g key={tk}>
            <line x1={padL} y1={yPos(tk)} x2={width - padR} y2={yPos(tk)} stroke="rgba(15,23,42,0.08)" strokeDasharray="3 3" />
            <text x={padL - 7} y={yPos(tk) + 4} textAnchor="end" fontSize="10" fill="#64748B">
              {tk}{yUnit}
            </text>
          </g>
        ))}

        {series.map((s) => {
          if (!s.points.length) return null;
          const d = s.points.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${xPos(idx).toFixed(1)} ${yPos(p.value).toFixed(1)}`).join(' ');
          return (
            <g key={s.name}>
              <path d={d} fill="none" stroke={s.color} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
              {s.points.map((p, idx) => (
                <g key={idx}>
                  <circle cx={xPos(idx)} cy={yPos(p.value)} r="4.3" fill="#FFFFFF" stroke={s.color} strokeWidth="2.4" />
                  <text x={xPos(idx)} y={yPos(p.value) - 8} textAnchor="middle" fontSize="10" fontWeight="700" fill={s.color}>
                    {p.value}{yUnit}
                  </text>
                </g>
              ))}
            </g>
          );
        })}

        {labels.map((lbl, idx) => (
          <text key={`${lbl}-${idx}`} x={xPos(idx)} y={height - 8} textAnchor="middle" fontSize="10" fill="#475569">
            {lbl}
          </text>
        ))}
      </svg>
    </div>
  );
}

export default function NutritionFollowupPanel({
  patients = [],
  selectedPatientId,
  onSelectPatient,
  nutritionRecord,
  onSaveRecord,
  saving = false,
}) {
  const history = nutritionRecord?.anthropometry_history || [];
  const notes = nutritionRecord?.food_diary_notes || [];

  const [adherence, setAdherence] = useState(85);
  const [hydration, setHydration] = useState(85);
  const [tolerance, setTolerance] = useState('Excelente');
  const [summary, setSummary] = useState('');
  const [adjustments, setAdjustments] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [compareMode, setCompareMode] = useState('today'); // 'today' | 'target12w'
  const [aiPrognosis, setAiPrognosis] = useState(null);
  const [loadingPrognosis, setLoadingPrognosis] = useState(false);

  useEffect(() => {
    setAiPrognosis(null);
    setCompareMode('today');
  }, [selectedPatientId]);

  const heightCm = Number(nutritionRecord?.height_cm) || 170;
  const hipCm = Number(nutritionRecord?.hip_cm) || 98;
  const waterPct = Number(nutritionRecord?.body_water_pct) || 55;

  const initialSnapshot = useMemo(() => {
    if (history.length > 0) {
      const first = history[0];
      return {
        date: first.date || 'Inicio',
        weight_kg: Number(first.weight_kg) || Number(nutritionRecord?.weight_kg) || 75,
        body_fat_pct: Number(first.body_fat_pct) || Number(nutritionRecord?.body_fat_pct) || 24,
        muscle_mass_pct: Number(first.muscle_mass_pct) || Number(nutritionRecord?.muscle_mass_pct) || 38,
        waist_cm: Number(first.waist_cm) || Number(nutritionRecord?.waist_cm) || 88,
        visceral_fat_level: Number(first.visceral_fat_level) || Number(nutritionRecord?.visceral_fat_level) || 9,
      };
    }
    return {
      date: 'Base',
      weight_kg: Number(nutritionRecord?.weight_kg) || 75,
      body_fat_pct: Number(nutritionRecord?.body_fat_pct) || 24,
      muscle_mass_pct: Number(nutritionRecord?.muscle_mass_pct) || 38,
      waist_cm: Number(nutritionRecord?.waist_cm) || 88,
      visceral_fat_level: Number(nutritionRecord?.visceral_fat_level) || 8,
    };
  }, [history, nutritionRecord]);

  const todaySnapshot = useMemo(
    () => ({
      date: history.length > 0 ? history[history.length - 1]?.date || 'Hoy' : 'Hoy',
      weight_kg: Number(nutritionRecord?.weight_kg) || initialSnapshot.weight_kg,
      body_fat_pct: Number(nutritionRecord?.body_fat_pct) || initialSnapshot.body_fat_pct,
      muscle_mass_pct: Number(nutritionRecord?.muscle_mass_pct) || initialSnapshot.muscle_mass_pct,
      waist_cm: Number(nutritionRecord?.waist_cm) || initialSnapshot.waist_cm,
      visceral_fat_level: Number(nutritionRecord?.visceral_fat_level) || initialSnapshot.visceral_fat_level,
    }),
    [history, nutritionRecord, initialSnapshot]
  );

  const target12wSnapshot = useMemo(() => {
    if (aiPrognosis?.projected_12w) {
      const p = aiPrognosis.projected_12w;
      return {
        date: 'Meta 12 Sem (IA)',
        weight_kg: Number(p.weight_kg) || todaySnapshot.weight_kg,
        body_fat_pct: Number(p.body_fat_pct) || todaySnapshot.body_fat_pct,
        muscle_mass_pct: Number(p.muscle_mass_pct) || todaySnapshot.muscle_mass_pct,
        waist_cm: Number(p.waist_cm) || todaySnapshot.waist_cm,
        visceral_fat_level: Number(p.visceral_fat_level) || todaySnapshot.visceral_fat_level,
      };
    }
    const goal = String(nutritionRecord?.primary_goal || '').toLowerCase();
    const isGain = /ganancia|aument|hipertrof|subir/.test(goal);
    return {
      date: 'Meta 12 Sem',
      weight_kg: Number((isGain ? todaySnapshot.weight_kg + 2.5 : Math.max(46, todaySnapshot.weight_kg - 4.2)).toFixed(1)),
      body_fat_pct: Number((isGain ? Math.max(10, todaySnapshot.body_fat_pct - 0.6) : Math.max(11, todaySnapshot.body_fat_pct - 3.5)).toFixed(1)),
      muscle_mass_pct: Number(Math.min(54, todaySnapshot.muscle_mass_pct + (isGain ? 2.4 : 1.4)).toFixed(1)),
      waist_cm: Number((isGain ? todaySnapshot.waist_cm : Math.max(60, todaySnapshot.waist_cm - 5.0)).toFixed(1)),
      visceral_fat_level: Math.max(2, isGain ? todaySnapshot.visceral_fat_level : todaySnapshot.visceral_fat_level - 2),
    };
  }, [aiPrognosis, nutritionRecord, todaySnapshot]);

  const rightSnapshot = compareMode === 'target12w' ? target12wSnapshot : todaySnapshot;

  const handleFetchAi12w = async () => {
    if (!selectedPatientId) return;
    setLoadingPrognosis(true);
    setCompareMode('target12w');
    try {
      const res = await clinicalApi.runNutritionMetabolicPrognosis({ patient_id: selectedPatientId });
      setAiPrognosis(res?.data || res || null);
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo calcular la proyección metabólica IA.' });
    } finally {
      setLoadingPrognosis(false);
    }
  };

  const deltas = useMemo(() => {
    const dWeight = Number((rightSnapshot.weight_kg - initialSnapshot.weight_kg).toFixed(1));
    const dFat = Number((rightSnapshot.body_fat_pct - initialSnapshot.body_fat_pct).toFixed(1));
    const dMuscle = Number((rightSnapshot.muscle_mass_pct - initialSnapshot.muscle_mass_pct).toFixed(1));
    const dWaist = Number((rightSnapshot.waist_cm - initialSnapshot.waist_cm).toFixed(1));
    const dVisceral = Math.round(rightSnapshot.visceral_fat_level - initialSnapshot.visceral_fat_level);
    return [
      { label: 'Peso Corporal', before: `${initialSnapshot.weight_kg} kg`, after: `${rightSnapshot.weight_kg} kg`, delta: dWeight, unit: 'kg', good: dWeight <= 0 },
      { label: '% Grasa Corporal', before: `${initialSnapshot.body_fat_pct}%`, after: `${rightSnapshot.body_fat_pct}%`, delta: dFat, unit: '%', good: dFat <= 0 },
      { label: '% Masa Muscular', before: `${initialSnapshot.muscle_mass_pct}%`, after: `${rightSnapshot.muscle_mass_pct}%`, delta: dMuscle, unit: '%', good: dMuscle >= 0 },
      { label: 'Cintura', before: `${initialSnapshot.waist_cm} cm`, after: `${rightSnapshot.waist_cm} cm`, delta: dWaist, unit: 'cm', good: dWaist <= 0 },
      { label: 'Grasa Visceral', before: `Nv. ${initialSnapshot.visceral_fat_level}`, after: `Nv. ${rightSnapshot.visceral_fat_level}`, delta: dVisceral, unit: 'nv', good: dVisceral <= 0 },
    ];
  }, [initialSnapshot, rightSnapshot]);

  const voice = useVoiceDictation({
    lang: 'es-CR',
    onFinalTranscript: (chunk) => {
      setSummary((prev) => (prev ? `${prev} ${chunk}` : chunk));
    },
  });

  const weightSeries = useMemo(
    () => [
      {
        name: 'Peso (kg)',
        color: '#0D9488',
        points: history.map((h) => ({ label: (h.date || '').slice(5), value: Number(h.weight_kg) || 0 })),
      },
      {
        name: 'Cintura (cm)',
        color: '#F59E0B',
        points: history.map((h) => ({ label: (h.date || '').slice(5), value: Number(h.waist_cm) || 0 })),
      },
    ],
    [history]
  );

  const compositionSeries = useMemo(
    () => [
      {
        name: '% Masa Muscular',
        color: '#0D9488',
        points: history.map((h) => ({ label: (h.date || '').slice(5), value: Number(h.muscle_mass_pct) || 0 })),
      },
      {
        name: '% Grasa Corporal',
        color: '#F43F5E',
        points: history.map((h) => ({ label: (h.date || '').slice(5), value: Number(h.body_fat_pct) || 0 })),
      },
    ],
    [history]
  );

  const handleSaveNote = async (e) => {
    e.preventDefault();
    if (!nutritionRecord || !summary.trim()) {
      setFeedback({ type: 'error', text: 'Completa o dicta el resumen clínico de la consulta antes de guardar.' });
      return;
    }
    if (voice.isListening) voice.stop();
    const entry = {
      id: `nut-note-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      session_number: notes.length + 1,
      adherence_pct: Number(adherence),
      hydration_pct: Number(hydration),
      digestive_tolerance: tolerance,
      summary: summary.trim(),
      adjustments: adjustments.trim(),
    };
    const ok = await onSaveRecord(
      { ...nutritionRecord, food_diary_notes: [entry, ...notes] },
      true
    );
    if (ok) {
      setSummary('');
      setAdjustments('');
      voice.reset();
      setFeedback({ type: 'success', text: `Control nutricional #${entry.session_number} guardado en MySQL.` });
    } else {
      setFeedback({ type: 'error', text: 'No se pudo guardar el control nutricional.' });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Barra superior */}
      <div className="higea-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label htmlFor="nut-fol-patient" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
            Paciente activo:
          </label>
          <select
            id="nut-fol-patient"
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
        <span style={{ fontSize: '0.76rem', fontWeight: 600, color: '#0F766E' }}>
          {history.length} control(es) antropométrico(s) · {notes.length} nota(s) de seguimiento
        </span>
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

      {/* Comparador Corporal 3D Lado a Lado (Inicio vs. Hoy / Meta 12 Semanas) */}
      {nutritionRecord && (
        <div className="higea-card" style={{ padding: '1.15rem 1.25rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.65rem' }}>
            <div>
              <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.05rem', fontWeight: 600, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.45rem' }}>
                <Layers size={17} color="#0D9488" /> Comparador Corporal 3D Lado a Lado
              </h3>
              <p style={{ margin: '0.14rem 0 0 0', fontSize: '0.76rem', color: '#64748B' }}>
                Contraste anatómico en vivo entre el control inicial y la evolución real actual o la meta proyectada a 12 semanas.
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setCompareMode('today')}
                style={{
                  padding: '0.42rem 0.85rem',
                  borderRadius: '999px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  border: compareMode === 'today' ? '1px solid #0D9488' : '1px solid rgba(15,23,42,0.12)',
                  backgroundColor: compareMode === 'today' ? '#0D9488' : '#F8FAFC',
                  color: compareMode === 'today' ? '#FFFFFF' : '#475569',
                  cursor: 'pointer',
                }}
              >
                Inicio vs. Hoy (Real)
              </button>
              <button
                type="button"
                onClick={handleFetchAi12w}
                disabled={loadingPrognosis}
                style={{
                  padding: '0.42rem 0.88rem',
                  borderRadius: '999px',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  border: compareMode === 'target12w' ? '1px solid #0D9488' : '1px solid rgba(13,148,136,0.32)',
                  backgroundColor: compareMode === 'target12w' ? '#0F766E' : '#F4FAF9',
                  color: compareMode === 'target12w' ? '#FFFFFF' : '#0F766E',
                  cursor: 'pointer',
                }}
              >
                <Sparkles size={13} />
                {loadingPrognosis ? 'Proyectando IA...' : 'Inicio vs. Meta 12 Sem (IA)'}
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
            <NutritionBody3DCanvas
              weightKg={initialSnapshot.weight_kg}
              heightCm={heightCm}
              waistCm={initialSnapshot.waist_cm}
              hipCm={hipCm + (initialSnapshot.waist_cm - todaySnapshot.waist_cm) * 0.45}
              bodyFatPct={initialSnapshot.body_fat_pct}
              muscleMassPct={initialSnapshot.muscle_mass_pct}
              visceralFatLevel={initialSnapshot.visceral_fat_level}
              waterPct={waterPct}
              height={370}
              title="CONTROL INICIAL"
              badgeText={`${initialSnapshot.date} · ${initialSnapshot.weight_kg} kg`}
            />
            <NutritionBody3DCanvas
              weightKg={rightSnapshot.weight_kg}
              heightCm={heightCm}
              waistCm={rightSnapshot.waist_cm}
              hipCm={hipCm + (rightSnapshot.waist_cm - todaySnapshot.waist_cm) * 0.45}
              bodyFatPct={rightSnapshot.body_fat_pct}
              muscleMassPct={rightSnapshot.muscle_mass_pct}
              visceralFatLevel={rightSnapshot.visceral_fat_level}
              waterPct={waterPct}
              height={370}
              title={compareMode === 'target12w' ? 'META PROYECTADA 12 SEM' : 'ESTADO ACTUAL (HOY)'}
              badgeText={`${rightSnapshot.date} · ${rightSnapshot.weight_kg} kg`}
            />
          </div>

          {/* Tira de Deltas Clínicos */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem' }}>
            {deltas.map((d) => {
              const sign = d.delta > 0 ? '+' : '';
              const badgeColor = d.delta === 0 ? '#475569' : d.good ? '#047857' : '#B45309';
              const badgeBg = d.delta === 0 ? '#F1F5F9' : d.good ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.15)';
              return (
                <div
                  key={d.label}
                  style={{
                    padding: '0.68rem 0.78rem',
                    borderRadius: '11px',
                    backgroundColor: '#F8FAFC',
                    border: '1px solid rgba(15,23,42,0.08)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.25rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.35rem' }}>
                    <span style={{ fontSize: '0.69rem', fontWeight: 700, color: '#64748B' }}>{d.label}</span>
                    <span className="higea-tabular" style={{ fontSize: '0.72rem', fontWeight: 700, color: badgeColor, backgroundColor: badgeBg, padding: '0.12rem 0.45rem', borderRadius: '999px' }}>
                      {sign}{d.delta} {d.unit}
                    </span>
                  </div>
                  <div className="higea-tabular" style={{ fontSize: '0.8rem', fontWeight: 600, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.32rem' }}>
                    <span style={{ color: '#64748B' }}>{d.before}</span>
                    <ArrowRight size={12} color="#0D9488" />
                    <span>{d.after}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {compareMode === 'target12w' && aiPrognosis?.prognosis_summary && (
            <div style={{ padding: '0.75rem 0.95rem', borderRadius: '11px', backgroundColor: '#F4FAF9', border: '1px solid rgba(13,148,136,0.22)', fontSize: '0.8rem', color: '#0F766E', lineHeight: 1.5 }}>
              <strong>Proyección metabólica IA ({aiPrognosis.ai_model || 'DeepSeek'}):</strong> {aiPrognosis.prognosis_summary}
            </div>
          )}
        </div>
      )}

      {/* Curvas metabólicas reales */}
      {history.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.15rem' }}>
          <SimpleSvgChart
            title="Evolución de Peso y Cintura"
            subtitle="Registro histórico antropométrico guardado en MySQL"
            series={weightSeries}
          />
          <SimpleSvgChart
            title="Recomposición Corporal (% Músculo vs. % Grasa)"
            subtitle="Seguimiento longitudinal de bioimpedancia clínica"
            series={compositionSeries}
            yUnit="%"
          />
        </div>
      )}

      {/* Bitácora con Dictado por Voz + Historial */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.2rem', alignItems: 'start' }}>
        <form onSubmit={handleSaveNote} className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.02rem', fontWeight: 600, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
              <ClipboardCheck size={17} color="#0D9488" /> Nuevo Control Nutricional (Con Voz)
            </h3>
            <div style={{ display: 'flex', gap: '0.4rem' }}>
              <button
                type="button"
                onClick={voice.isListening ? voice.stop : voice.start}
                className={voice.isListening ? 'btn-ghost-light' : 'btn-primary'}
                style={{
                  padding: '0.38rem 0.8rem',
                  fontSize: '0.75rem',
                  ...(voice.isListening ? { color: '#B91C1C', borderColor: 'rgba(239,68,68,0.35)' } : {}),
                }}
              >
                {voice.isListening ? <MicOff size={14} /> : <Mic size={14} />}
                {voice.isListening ? 'Detener voz' : 'Dictar resumen'}
              </button>
              {summary && (
                <button type="button" onClick={() => { setSummary(''); voice.reset(); }} className="btn-ghost-light" style={{ padding: '0.38rem 0.52rem', color: '#64748B' }}>
                  <Trash2 size={13} />
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: 600, color: '#334155' }}>
                <span>Adherencia al plan</span>
                <strong style={{ color: '#0D9488' }}>{adherence}%</strong>
              </div>
              <input type="range" min={0} max={100} step={5} value={adherence} onChange={(e) => setAdherence(Number(e.target.value))} style={{ width: '100%', accentColor: '#0D9488' }} />
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: 600, color: '#334155' }}>
                <span>Cumplimiento de hidratación</span>
                <strong style={{ color: '#0284C7' }}>{hydration}%</strong>
              </div>
              <input type="range" min={0} max={100} step={5} value={hydration} onChange={(e) => setHydration(Number(e.target.value))} style={{ width: '100%', accentColor: '#0284C7' }} />
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#334155', marginBottom: '0.24rem' }}>
              Tolerancia digestiva y saciedad
            </label>
            <select value={tolerance} onChange={(e) => setTolerance(e.target.value)} className="higea-input" style={{ padding: '0.48rem 0.72rem', fontSize: '0.82rem' }}>
              <option value="Excelente">Excelente · Buena saciedad y sin molestias</option>
              <option value="Buena">Buena · Adaptación gradual al aumento de fibra</option>
              <option value="Distensión leve">Distensión abdominal leve (evaluar FODMAP/lácteos)</option>
              <option value="Hambre vespertina">Refiere hambre vespertina (ajustar merienda PM)</option>
            </select>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#334155', marginBottom: '0.24rem' }}>
              Evolución y hallazgos de consulta {voice.isListening ? '(escuchando...)' : ''}
            </label>
            <textarea
              rows={3}
              value={voice.interimText ? `${summary}${summary ? ' ' : ''}${voice.interimText}` : summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Dicta o escribe la evolución de apetito, energía, glucemias capilares o tolerancia..."
              className="higea-input"
              style={{ padding: '0.56rem 0.8rem', fontSize: '0.82rem', resize: 'vertical' }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 600, color: '#334155', marginBottom: '0.24rem' }}>
              Ajustes acordados para el próximo control
            </label>
            <textarea
              rows={2}
              value={adjustments}
              onChange={(e) => setAdjustments(e.target.value)}
              placeholder="Ej. Mantener 1850 kcal, rotar meriendas y revisar perfil lipídico en 4 semanas..."
              className="higea-input"
              style={{ padding: '0.56rem 0.8rem', fontSize: '0.82rem', resize: 'vertical' }}
            />
          </div>

          {voice.error && (
            <div style={{ fontSize: '0.75rem', color: '#B91C1C', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <AlertCircle size={13} /> {voice.error}
            </div>
          )}

          <button type="submit" disabled={saving || !nutritionRecord} className="btn-primary" style={{ padding: '0.68rem 1.2rem', fontSize: '0.83rem' }}>
            <Save size={15} /> {saving ? 'Guardando...' : 'Guardar Control Nutricional'}
          </button>
        </form>

        <div className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.02rem', fontWeight: 600, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
            <TrendingUp size={17} color="#0D9488" /> Historial de Controles ({notes.length})
          </h3>
          {notes.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.82rem', color: '#64748B' }}>Aún no hay controles nutricionales archivados.</p>
          ) : (
            notes.map((n) => (
              <article key={n.id} style={{ padding: '0.9rem 1rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.08)', display: 'flex', flexDirection: 'column', gap: '0.38rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0D9488' }}>
                    Control #{n.session_number} · {n.date}
                  </span>
                  <span style={{ fontSize: '0.71rem', fontWeight: 600, color: '#0F766E', backgroundColor: 'rgba(13,148,136,0.1)', padding: '0.14rem 0.52rem', borderRadius: '999px' }}>
                    Adherencia {n.adherence_pct}% · Agua {n.hydration_pct}%
                  </span>
                </div>
                <div style={{ fontSize: '0.74rem', color: '#64748B', fontWeight: 600 }}>Tolerancia: {n.digestive_tolerance}</div>
                <div style={{ fontSize: '0.81rem', color: '#1E293B', lineHeight: 1.5 }}>{n.summary}</div>
                {n.adjustments && (
                  <div style={{ fontSize: '0.78rem', color: '#0F766E', lineHeight: 1.45 }}>
                    <strong>Ajustes:</strong> {n.adjustments}
                  </div>
                )}
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
