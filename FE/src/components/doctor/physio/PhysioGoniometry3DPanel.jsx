import React, { useMemo, useState } from 'react';
import { Compass, Plus, TrendingUp, CheckCircle2 } from 'lucide-react';
import PhysioAnatomy3DCanvas from './PhysioAnatomy3DCanvas';

const JOINTS = [
  { id: 'knee', label: 'Rodilla (Flexión)', normalTarget: 135 },
  { id: 'shoulder', label: 'Hombro (Abducción / Flexión)', normalTarget: 170 },
  { id: 'elbow', label: 'Codo (Flexión)', normalTarget: 140 },
  { id: 'hip', label: 'Cadera (Flexión)', normalTarget: 120 },
  { id: 'ankle', label: 'Tobillo (Dorsiflexión)', normalTarget: 20 },
  { id: 'lumbar', label: 'Columna Lumbar (Flexión)', normalTarget: 60 },
];

const END_FEELS = ['Firme', 'Blando', 'Duro', 'Espasmo', 'Vacío'];

export default function PhysioGoniometry3DPanel({
  patients = [],
  selectedPatientId,
  onSelectPatient,
  physioRecord,
  onSaveRecord,
  saving = false,
}) {
  const romRecords = physioRecord?.rom_records || [];
  const latest = romRecords[romRecords.length - 1] || null;

  const [joint, setJoint] = useState(latest?.joint || 'knee');
  const [side, setSide] = useState(latest?.side || physioRecord?.affected_side || 'Derecho');
  const [aromDeg, setAromDeg] = useState(latest?.arom_deg ?? 115);
  const [promDeg, setPromDeg] = useState(latest?.prom_deg ?? 124);
  const [endFeel, setEndFeel] = useState(latest?.end_feel || 'Firme');
  const [mmtGrade, setMmtGrade] = useState(latest?.mmt_grade ?? 4);
  const [painDuringRom, setPainDuringRom] = useState(Boolean(latest?.pain_during_rom));
  const [savedMsg, setSavedMsg] = useState('');

  const jointCfg = useMemo(() => JOINTS.find((j) => j.id === joint) || JOINTS[0], [joint]);
  const pctAchieved = Math.min(100, Math.round((aromDeg / Math.max(1, jointCfg.normalTarget)) * 100));

  const jointHistory = useMemo(
    () => romRecords.filter((r) => r.joint === joint || romRecords.length <= 4),
    [romRecords, joint]
  );

  const deltaFromFirst = useMemo(() => {
    if (jointHistory.length < 2) return null;
    return Number(jointHistory[jointHistory.length - 1].arom_deg) - Number(jointHistory[0].arom_deg);
  }, [jointHistory]);

  const handleAddMeasurement = async (e) => {
    e.preventDefault();
    if (!physioRecord) return;
    setSavedMsg('');
    const nextEntry = {
      id: `rom-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      joint,
      side,
      arom_deg: Number(aromDeg),
      prom_deg: Number(promDeg),
      target_deg: jointCfg.normalTarget,
      end_feel: endFeel,
      mmt_grade: Number(mmtGrade),
      pain_during_rom: Boolean(painDuringRom),
    };
    const ok = await onSaveRecord({ ...physioRecord, rom_records: [...romRecords, nextEntry] }, true);
    if (ok) setSavedMsg(`Medición registrada: ${jointCfg.label} (${side}) · AROM ${aromDeg}° / PROM ${promDeg}°.`);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Barra superior de paciente */}
      <div className="higea-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label htmlFor="physio-gonio-patient" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
            Paciente activo:
          </label>
          <select
            id="physio-gonio-patient"
            value={selectedPatientId || ''}
            onChange={(e) => onSelectPatient(Number(e.target.value))}
            className="higea-input"
            style={{ width: 'auto', minWidth: '240px', padding: '0.48rem 0.85rem', fontSize: '0.84rem' }}
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.user?.full_name || `Paciente #${p.id}`}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <span style={{ padding: '0.32rem 0.72rem', borderRadius: '999px', backgroundColor: 'rgba(13,148,136,0.12)', color: '#0F766E', fontSize: '0.78rem', fontWeight: 700 }}>
            Logro funcional: {pctAchieved}% ({aromDeg}° / {jointCfg.normalTarget}°)
          </span>
          {deltaFromFirst !== null && (
            <span style={{ padding: '0.32rem 0.72rem', borderRadius: '999px', backgroundColor: 'rgba(16,185,129,0.14)', color: '#047857', fontSize: '0.78rem', fontWeight: 700 }}>
              Evolución: {deltaFromFirst >= 0 ? `+${deltaFromFirst}°` : `${deltaFromFirst}°`}
            </span>
          )}
        </div>
      </div>

      {savedMsg && (
        <div role="status" style={{ padding: '0.8rem 1rem', borderRadius: '13px', backgroundColor: 'rgba(13,148,136,0.1)', border: '1px solid rgba(13,148,136,0.24)', color: '#0F766E', fontSize: '0.83rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckCircle2 size={16} /> <span>{savedMsg}</span>
        </div>
      )}

      {/* Goniómetro 3D en vivo + Formulario goniométrico */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        <PhysioAnatomy3DCanvas
          mode="goniometry"
          joint={joint}
          side={side}
          aromDeg={aromDeg}
          targetDeg={jointCfg.normalTarget}
          height={490}
          title={`GONIÓMETRO 3D EN VIVO · ${jointCfg.label.toUpperCase()} (${side.toUpperCase()})`}
        />

        <form onSubmit={handleAddMeasurement} className="higea-card" style={{ padding: '1.3rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Compass size={18} color="#0D9488" />
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.06rem', fontWeight: 600, color: '#0F172A' }}>
              Registro Goniométrico y Fuerza Muscular (Daniels)
            </h3>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.7rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.28rem' }}>
                Articulación / Movimiento
              </label>
              <select
                value={joint}
                onChange={(e) => {
                  const nextJ = JOINTS.find((x) => x.id === e.target.value);
                  setJoint(e.target.value);
                  if (nextJ) {
                    setAromDeg(Math.round(nextJ.normalTarget * 0.8));
                    setPromDeg(Math.round(nextJ.normalTarget * 0.88));
                  }
                }}
                className="higea-input"
                style={{ padding: '0.54rem 0.78rem', fontSize: '0.83rem' }}
              >
                {JOINTS.map((j) => <option key={j.id} value={j.id}>{j.label} (Meta {j.normalTarget}°)</option>)}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.28rem' }}>
                Lateralidad
              </label>
              <select value={side} onChange={(e) => setSide(e.target.value)} className="higea-input" style={{ padding: '0.54rem 0.78rem', fontSize: '0.83rem' }}>
                <option value="Derecho">Derecho</option>
                <option value="Izquierdo">Izquierdo</option>
                <option value="Bilateral">Bilateral</option>
              </select>
            </div>
          </div>

          {/* Sliders interactivos que mueven el Goniómetro 3D en tiempo real */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 600, color: '#0F172A' }}>
              <span>Rango Activo (AROM) — mueve el modelo 3D</span>
              <strong style={{ color: '#0D9488' }}>{aromDeg}° / {jointCfg.normalTarget}°</strong>
            </div>
            <input
              type="range"
              min={0}
              max={180}
              value={aromDeg}
              onChange={(e) => setAromDeg(Number(e.target.value))}
              style={{ width: '100%', accentColor: '#0D9488' }}
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 600, color: '#0F172A' }}>
              <span>Rango Pasivo (PROM)</span>
              <strong style={{ color: '#0F766E' }}>{promDeg}°</strong>
            </div>
            <input
              type="range"
              min={0}
              max={180}
              value={promDeg}
              onChange={(e) => setPromDeg(Number(e.target.value))}
              style={{ width: '100%', accentColor: '#14B8A6' }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.28rem' }}>
                Sensación Final (End-Feel)
              </label>
              <select value={endFeel} onChange={(e) => setEndFeel(e.target.value)} className="higea-input" style={{ padding: '0.54rem 0.78rem', fontSize: '0.83rem' }}>
                {END_FEELS.map((ef) => <option key={ef} value={ef}>{ef}</option>)}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 600, color: '#334155', marginBottom: '0.28rem' }}>
                Fuerza Muscular Daniels (0–5)
              </label>
              <select value={mmtGrade} onChange={(e) => setMmtGrade(Number(e.target.value))} className="higea-input" style={{ padding: '0.54rem 0.78rem', fontSize: '0.83rem' }}>
                {[0, 1, 2, 3, 4, 5].map((g) => (
                  <option key={g} value={g}>{g}/5 — {g === 5 ? 'Normal' : g === 4 ? 'Buena' : g === 3 ? 'Regular' : g === 2 ? 'Pobre' : g === 1 ? 'Vestigio' : 'Nula'}</option>
                ))}
              </select>
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem', color: '#334155', cursor: 'pointer' }}>
            <input type="checkbox" checked={painDuringRom} onChange={(e) => setPainDuringRom(e.target.checked)} style={{ accentColor: '#0D9488', width: '16px', height: '16px' }} />
            <span>Presentó dolor al final del arco de movimiento</span>
          </label>

          <button type="submit" disabled={saving || !physioRecord} className="btn-primary" style={{ padding: '0.72rem 1.2rem', fontSize: '0.84rem' }}>
            <Plus size={16} />
            {saving ? 'Guardando...' : 'Registrar medición en historial longitudinal'}
          </button>
        </form>
      </div>

      {/* Curva longitudinal de progreso ROM */}
      <section className="higea-card" style={{ padding: '1.25rem 1.35rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.85rem' }}>
          <TrendingUp size={18} color="#0D9488" />
          <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1rem', fontWeight: 600, color: '#0F172A' }}>
            Evolución Longitudinal de Rango Articular (ROM)
          </h3>
        </div>

        {romRecords.length === 0 ? (
          <p style={{ margin: 0, fontSize: '0.84rem', color: '#64748B' }}>Aún no hay mediciones goniométricas registradas para este paciente.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.75rem' }}>
            {romRecords.map((rec, idx) => {
              const pct = Math.min(100, Math.round((Number(rec.arom_deg) / Math.max(1, Number(rec.target_deg) || 135)) * 100));
              const jLabel = JOINTS.find((j) => j.id === rec.joint)?.label || rec.joint;
              return (
                <div
                  key={rec.id || idx}
                  style={{
                    padding: '0.9rem 1rem',
                    borderRadius: '14px',
                    backgroundColor: '#F8FAFC',
                    border: '1px solid rgba(13, 148, 136, 0.16)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#64748B', fontWeight: 600 }}>
                    <span>Sesión #{idx + 1} · {rec.date}</span>
                    <span style={{ color: '#0D9488' }}>{pct}%</span>
                  </div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 600, color: '#0F172A', marginTop: '0.2rem' }}>
                    {jLabel} ({rec.side})
                  </div>
                  <div style={{ fontSize: '0.79rem', color: '#334155', marginTop: '0.25rem' }}>
                    AROM: <strong>{rec.arom_deg}°</strong> · PROM: <strong>{rec.prom_deg}°</strong> · Daniels <strong>{rec.mmt_grade}/5</strong>
                  </div>
                  <div style={{ height: '6px', borderRadius: '999px', backgroundColor: '#E2E8F0', marginTop: '0.5rem', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: 'linear-gradient(90deg, #0D9488, #14B8A6)' }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
