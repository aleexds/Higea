import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flame,
  HeartPulse,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { patientApi } from '../../services/patientApi';

const MOOD_OPTIONS = [
  { id: 'excelente', label: 'Excelente' },
  { id: 'bien', label: 'Bien' },
  { id: 'cansado', label: 'Cansado' },
  { id: 'malestar', label: 'Con malestar' },
];

const SYMPTOM_CHIPS = [
  { label: 'Dolor de cabeza', urgent: false },
  { label: 'Fatiga', urgent: false },
  { label: 'Molestia estomacal', urgent: false },
  { label: 'Dolor muscular', urgent: false },
  { label: 'Fiebre alta', urgent: true },
  { label: 'Mareo intenso', urgent: true },
  { label: 'Falta de aire', urgent: true },
  { label: 'Dolor de pecho', urgent: true },
];

export default function PatientDailyCheckinCard({ takenMedIds = {}, totalMeds = 0 }) {
  const [expanded, setExpanded] = useState(false);
  const [streakDays, setStreakDays] = useState(0);
  const [savedToday, setSavedToday] = useState(null);
  const [mood, setMood] = useState('bien');
  const [painLevel, setPainLevel] = useState(0);
  const [energyLevel, setEnergyLevel] = useState(4);
  const [symptoms, setSymptoms] = useState([]);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let active = true;
    patientApi
      .getCheckins()
      .then((res) => {
        if (!active) return;
        const data = res?.data || {};
        setStreakDays(Number(data.streak_days) || 0);
        if (data.today) {
          setSavedToday(data.today);
          setMood(data.today.mood || 'bien');
          setPainLevel(Number(data.today.pain_level) || 0);
          setEnergyLevel(Number(data.today.energy_level) || 4);
          setSymptoms(Array.isArray(data.today.symptoms_json) ? data.today.symptoms_json : []);
          setNotes(data.today.notes || '');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const takenList = Object.entries(takenMedIds)
    .filter(([, val]) => Boolean(val))
    .map(([id]) => id);
  const liveAdherence = totalMeds > 0 ? Math.min(100, Math.round((takenList.length / totalMeds) * 100)) : 100;

  const toggleSymptom = (label) => {
    setSymptoms((prev) => (prev.includes(label) ? prev.filter((s) => s !== label) : [...prev, label]));
  };

  const handleSave = async () => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await patientApi.saveTodayCheckin({
        meds_taken_ids: takenList,
        total_meds: totalMeds,
        pain_level: painLevel,
        energy_level: energyLevel,
        mood,
        symptoms,
        notes: notes.trim(),
      });
      const rec = res?.data || null;
      if (rec) setSavedToday(rec);
      setStreakDays((prev) => Math.max(1, prev));
      setFeedback({
        type: rec?.alert_level === 'urgent' ? 'urgent' : 'ok',
        text: res?.message || 'Check-in diario guardado y sincronizado con tus médicos.',
      });
      setExpanded(false);
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo guardar el check-in.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '20px',
        padding: '0.95rem 1rem',
        border: savedToday?.alert_level === 'urgent'
          ? '1px solid rgba(239, 68, 68, 0.35)'
          : '1px solid rgba(13, 148, 136, 0.18)',
        boxShadow: '0 10px 26px -18px rgba(15, 23, 42, 0.2)',
        display: 'flex',
        flexDirection: 'column',
        gap: '0.7rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '11px',
              backgroundColor: savedToday ? 'rgba(13, 148, 136, 0.12)' : 'rgba(245, 158, 11, 0.12)',
              color: savedToday ? '#0D9488' : '#D97706',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <HeartPulse size={17} />
          </div>
          <div>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A' }}>
              Check-in diario de salud
            </div>
            <div style={{ fontSize: '0.7rem', color: '#64748B', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.18rem', color: '#EA580C', fontWeight: 700 }}>
                <Flame size={11} className="pm-flame-pulse" /> Racha: {streakDays}d
              </span>
              <span>·</span>
              <span className="higea-tabular">Adherencia hoy: <strong>{liveAdherence}%</strong></span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          style={{
            border: '1px solid rgba(13, 148, 136, 0.25)',
            backgroundColor: expanded ? '#F8FAFC' : '#F0FDFA',
            color: '#0F766E',
            borderRadius: '10px',
            padding: '0.36rem 0.68rem',
            fontSize: '0.72rem',
            fontWeight: 700,
            cursor: 'pointer',
            flexShrink: 0,
          }}
        >
          {expanded ? 'Ocultar' : savedToday ? 'Actualizar' : 'Registrar'}
        </button>
      </div>

      {feedback && (
        <div
          style={{
            fontSize: '0.73rem',
            fontWeight: 600,
            padding: '0.5rem 0.7rem',
            borderRadius: '11px',
            backgroundColor: feedback.type === 'urgent' ? '#FEF2F2' : feedback.type === 'error' ? '#FEF2F2' : '#F0FDFA',
            color: feedback.type === 'urgent' || feedback.type === 'error' ? '#B91C1C' : '#0F766E',
            border: feedback.type === 'urgent' || feedback.type === 'error'
              ? '1px solid rgba(239, 68, 68, 0.25)'
              : '1px solid rgba(13, 148, 136, 0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          {feedback.type === 'urgent' ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
          <span>{feedback.text}</span>
        </div>
      )}

      {!expanded && savedToday && !feedback && (
        <div style={{ fontSize: '0.72rem', color: '#475569', display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
          <span style={{ padding: '0.16rem 0.5rem', borderRadius: '999px', backgroundColor: '#F0FDFA', color: '#0F766E', fontWeight: 700 }}>
            Ánimo: {savedToday.mood}
          </span>
          <span className="higea-tabular" style={{ padding: '0.16rem 0.5rem', borderRadius: '999px', backgroundColor: '#F8FAFC', color: '#334155', fontWeight: 600 }}>
            Dolor EVA {savedToday.pain_level}/10
          </span>
          {savedToday.alert_level !== 'none' && (
            <span style={{ padding: '0.16rem 0.5rem', borderRadius: '999px', backgroundColor: '#FEF2F2', color: '#B91C1C', fontWeight: 700 }}>
              Enviado a tu doctor
            </span>
          )}
        </div>
      )}

      {expanded && (
        <div className="pm-expand-reveal" style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', paddingTop: '0.2rem' }}>
          {/* Ánimo */}
          <div>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569', marginBottom: '0.32rem' }}>
              ¿Cómo te sientes hoy?
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.32rem' }}>
              {MOOD_OPTIONS.map((opt) => {
                const active = mood === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMood(opt.id)}
                    style={{
                      padding: '0.4rem 0.25rem',
                      borderRadius: '10px',
                      border: active ? '1.5px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.08)',
                      backgroundColor: active ? '#F0FDFA' : '#F8FAFC',
                      color: active ? '#0F766E' : '#475569',
                      fontSize: '0.69rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Sliders dolor + energía */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', fontWeight: 700, color: '#475569' }}>
                <span>Dolor (EVA)</span>
                <span className="higea-tabular" style={{ color: painLevel >= 7 ? '#DC2626' : '#0F766E' }}>{painLevel}/10</span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                value={painLevel}
                onChange={(e) => setPainLevel(Number(e.target.value))}
                style={{ width: '100%', accentColor: painLevel >= 7 ? '#DC2626' : '#0D9488' }}
              />
            </div>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', fontWeight: 700, color: '#475569' }}>
                <span>Energía</span>
                <span className="higea-tabular" style={{ color: '#0F766E' }}>{energyLevel}/5</span>
              </div>
              <input
                type="range"
                min={1}
                max={5}
                value={energyLevel}
                onChange={(e) => setEnergyLevel(Number(e.target.value))}
                style={{ width: '100%', accentColor: '#0D9488' }}
              />
            </div>
          </div>

          {/* Chips de síntomas */}
          <div>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569', marginBottom: '0.32rem' }}>
              ¿Algún síntoma hoy? (si marcas alerta, se notifica a tu médico)
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
              {SYMPTOM_CHIPS.map((chip) => {
                const selected = symptoms.includes(chip.label);
                return (
                  <button
                    key={chip.label}
                    type="button"
                    onClick={() => toggleSymptom(chip.label)}
                    style={{
                      padding: '0.28rem 0.58rem',
                      borderRadius: '999px',
                      border: selected
                        ? chip.urgent
                          ? '1.5px solid #DC2626'
                          : '1.5px solid #0D9488'
                        : '1px solid rgba(15, 23, 42, 0.1)',
                      backgroundColor: selected
                        ? chip.urgent
                          ? '#FEF2F2'
                          : '#F0FDFA'
                        : '#FFFFFF',
                      color: selected
                        ? chip.urgent
                          ? '#B91C1C'
                          : '#0F766E'
                        : '#475569',
                      fontSize: '0.7rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    {chip.label}
                  </button>
                );
              })}
            </div>
          </div>

          <input
            type="text"
            className="higea-input"
            style={{ width: '100%', padding: '0.52rem 0.72rem', fontSize: '0.76rem' }}
            placeholder="Nota breve para tu doctor (opcional)..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />

          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="btn-primary"
            style={{ width: '100%', padding: '0.62rem', borderRadius: '13px', fontSize: '0.8rem' }}
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={14} />}
            {saving ? 'Sincronizando con tus médicos...' : 'Guardar check-in de hoy'}
          </button>
        </div>
      )}
    </section>
  );
}
