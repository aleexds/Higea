import React, { useMemo, useState } from 'react';
import {
  Save,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  HeartPulse,
  ShieldAlert,
  Stethoscope,
  Activity,
  GitCompareArrows,
  TrendingUp,
} from 'lucide-react';
import GeneralMedicineBody3DCanvas, { ORGAN_SYSTEMS } from './GeneralMedicineBody3DCanvas';
import GeneralMedOrganCompare3D from './GeneralMedOrganCompare3D';
import GeneralMedCardiometabolicSim3D from './GeneralMedCardiometabolicSim3D';
import { clinicalApi } from '../../../services/clinicalApi';

function computeNews2Score(rec) {
  let score = 0;
  const rr = Number(rec?.respiratory_rate) || 16;
  const spo2 = Number(rec?.spo2_pct) || 98;
  const sbp = Number(rec?.systolic_bp) || 120;
  const hr = Number(rec?.heart_rate_bpm) || 72;
  const temp = Number(rec?.temperature_c) || 36.6;

  if (rr <= 8 || rr >= 25) score += 3;
  else if (rr >= 21) score += 2;
  else if (rr <= 11) score += 1;

  if (spo2 <= 91) score += 3;
  else if (spo2 <= 93) score += 2;
  else if (spo2 <= 95) score += 1;

  if (sbp <= 90 || sbp >= 220) score += 3;
  else if (sbp <= 100) score += 2;
  else if (sbp <= 110) score += 1;

  if (hr <= 40 || hr >= 131) score += 3;
  else if (hr >= 111) score += 2;
  else if (hr <= 50 || hr >= 91) score += 1;

  if (temp <= 35.0) score += 3;
  else if (temp >= 39.1) score += 2;
  else if (temp <= 36.0 || temp >= 38.1) score += 1;

  return score;
}

export default function GeneralMedVitals3DPanel({
  patients = [],
  selectedPatientId,
  onSelectPatient,
  generalRecord,
  onSaveRecord,
  saving = false,
}) {
  const [selectedSystem, setSelectedSystem] = useState('cardiovascular');
  const [analyzingAi, setAnalyzingAi] = useState(false);
  const [aiResult, setAiResult] = useState(null);
  const [comparingOrgan, setComparingOrgan] = useState(false);
  const [organComparison, setOrganComparison] = useState(null);
  const [simulatingCardio, setSimulatingCardio] = useState(false);
  const [cardioSim, setCardioSim] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const patchField = (patch) => {
    if (!generalRecord) return;
    onSaveRecord({ ...generalRecord, ...patch }, false);
  };

  const patchSystemFinding = (sysKey, patch) => {
    if (!generalRecord) return;
    const prev = generalRecord.system_findings || {};
    const next = {
      ...prev,
      [sysKey]: { status: prev[sysKey]?.status || 'normal', note: prev[sysKey]?.note || '', ...patch },
    };
    onSaveRecord({ ...generalRecord, system_findings: next }, false);
  };

  const news2 = useMemo(() => computeNews2Score(generalRecord), [generalRecord]);
  const bmi = useMemo(() => {
    const w = Number(generalRecord?.weight_kg) || 72;
    const h = (Number(generalRecord?.height_cm) || 170) / 100;
    return h > 0 ? (w / (h * h)).toFixed(1) : '0.0';
  }, [generalRecord]);

  const activePatient = useMemo(
    () => patients.find((p) => Number(p.id) === Number(selectedPatientId)) || null,
    [patients, selectedPatientId]
  );

  const activeSystemObj = ORGAN_SYSTEMS.find((s) => s.key === selectedSystem) || ORGAN_SYSTEMS[0];
  const currentFinding = generalRecord?.system_findings?.[selectedSystem] || { status: 'normal', note: '' };

  const handleSave = async () => {
    if (!generalRecord) return;
    const today = new Date().toISOString().slice(0, 10);
    const snap = {
      date: today,
      systolic_bp: Number(generalRecord.systolic_bp) || 120,
      diastolic_bp: Number(generalRecord.diastolic_bp) || 78,
      heart_rate_bpm: Number(generalRecord.heart_rate_bpm) || 72,
      blood_glucose_mg_dl: Number(generalRecord.blood_glucose_mg_dl) || 96,
      spo2_pct: Number(generalRecord.spo2_pct) || 98,
    };
    const prevHist = Array.isArray(generalRecord.vitals_history) ? generalRecord.vitals_history : [];
    const nextHist = prevHist.some((h) => h.date === today)
      ? prevHist.map((h) => (h.date === today ? snap : h))
      : [...prevHist, snap];

    const ok = await onSaveRecord({ ...generalRecord, vitals_history: nextHist }, true);
    setFeedback(
      ok
        ? { type: 'success', text: 'Signos vitales, hallazgos del Gemelo 3D y diagnóstico guardados en MySQL.' }
        : { type: 'error', text: 'No se pudo guardar el expediente de Medicina General.' }
    );
  };

  const handleRunCopilotDx = async () => {
    if (!selectedPatientId || !generalRecord) return;
    setAnalyzingAi(true);
    setFeedback(null);
    try {
      const res = await clinicalApi.runGeneralMedTriageDx({
        patient_id: selectedPatientId,
        chief_complaint: generalRecord.chief_complaint || '',
        vitals: {
          systolic_bp: generalRecord.systolic_bp,
          diastolic_bp: generalRecord.diastolic_bp,
          heart_rate_bpm: generalRecord.heart_rate_bpm,
          respiratory_rate: generalRecord.respiratory_rate,
          temperature_c: generalRecord.temperature_c,
          spo2_pct: generalRecord.spo2_pct,
          blood_glucose_mg_dl: generalRecord.blood_glucose_mg_dl,
        },
        system_findings: generalRecord.system_findings || {},
      });
      const out = res?.data || res || {};
      setAiResult(out);
      patchField({
        primary_diagnosis: out.primary_diagnosis || generalRecord.primary_diagnosis,
        cie10_code: out.cie10_code || generalRecord.cie10_code,
        cardiovascular_risk_pct: out.cardiovascular_risk_pct ?? generalRecord.cardiovascular_risk_pct,
        ai_clinical_summary: out.clinical_summary || generalRecord.ai_clinical_summary,
      });
      setFeedback({
        type: 'success',
        text: `Copiloto Diagnóstico IA (${out.ai_model || 'DeepSeek'}) completado. Revisa el código CIE-10 y guarda cuando confirmes.`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo ejecutar el Copiloto Diagnóstico IA.' });
    } finally {
      setAnalyzingAi(false);
    }
  };

  const handleCompareOrganAi = async () => {
    if (!selectedPatientId || !generalRecord) return;
    setComparingOrgan(true);
    setFeedback(null);
    try {
      const res = await clinicalApi.runGeneralMedOrganCompare({
        patient_id: selectedPatientId,
        organ_key: selectedSystem,
        vitals: {
          systolic_bp: generalRecord.systolic_bp,
          diastolic_bp: generalRecord.diastolic_bp,
          heart_rate_bpm: generalRecord.heart_rate_bpm,
          respiratory_rate: generalRecord.respiratory_rate,
          temperature_c: generalRecord.temperature_c,
          spo2_pct: generalRecord.spo2_pct,
          blood_glucose_mg_dl: generalRecord.blood_glucose_mg_dl,
        },
        system_findings: generalRecord.system_findings || {},
      });
      setOrganComparison(res?.data || res || null);
      setFeedback({
        type: 'success',
        text: `Comparación 3D generada para ${activeSystemObj.label} (Actual vs. Fisiología Natural IA).`,
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo generar la comparación 3D del órgano.' });
    } finally {
      setComparingOrgan(false);
    }
  };

  const handleRunCardioSim = async () => {
    if (!selectedPatientId || !generalRecord) return;
    setSimulatingCardio(true);
    setFeedback(null);
    try {
      const res = await clinicalApi.runGeneralMedCardiometabolicSim({
        patient_id: selectedPatientId,
        vitals: {
          systolic_bp: generalRecord.systolic_bp,
          diastolic_bp: generalRecord.diastolic_bp,
          heart_rate_bpm: generalRecord.heart_rate_bpm,
          blood_glucose_mg_dl: generalRecord.blood_glucose_mg_dl,
          weight_kg: generalRecord.weight_kg,
          height_cm: generalRecord.height_cm,
          spo2_pct: generalRecord.spo2_pct,
        },
      });
      setCardioSim(res?.data || res || null);
      setFeedback({
        type: 'success',
        text: 'Simulador Predictivo Cardiometabólico 3D (Hoy vs. 5–10 años) generado con IA.',
      });
    } catch (err) {
      setFeedback({ type: 'error', text: err?.message || 'No se pudo generar la simulación cardiometabólica 3D.' });
    } finally {
      setSimulatingCardio(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Barra superior */}
      <div className="higea-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.85rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
          <label htmlFor="gm-vitals-patient" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F172A' }}>
            Paciente activo:
          </label>
          <select
            id="gm-vitals-patient"
            value={selectedPatientId || ''}
            onChange={(e) => {
              setAiResult(null);
              setOrganComparison(null);
              setCardioSim(null);
              setFeedback(null);
              onSelectPatient(Number(e.target.value));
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

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={simulatingCardio || !generalRecord}
            onClick={handleRunCardioSim}
            className="btn-ghost-light"
            style={{ padding: '0.54rem 0.95rem', fontSize: '0.8rem', borderColor: 'rgba(220,38,38,0.32)', color: '#B91C1C', backgroundColor: '#FEF2F2' }}
          >
            <TrendingUp size={14} /> {simulatingCardio ? 'Proyectando 5–10 años...' : 'Simulador Cardiometabólico 5–10 Años (3D)'}
          </button>
          <button
            type="button"
            disabled={comparingOrgan || !generalRecord}
            onClick={handleCompareOrganAi}
            className="btn-ghost-light"
            style={{ padding: '0.54rem 0.95rem', fontSize: '0.8rem', borderColor: 'rgba(13,148,136,0.4)', color: '#0F766E', backgroundColor: '#F0FDFA' }}
          >
            <GitCompareArrows size={14} /> {comparingOrgan ? 'Simulando órgano natural IA...' : `Comparar ${activeSystemObj.label} vs. Natural (IA)`}
          </button>
          <button type="button" disabled={analyzingAi || !generalRecord} onClick={handleRunCopilotDx} className="btn-ghost-light" style={{ padding: '0.54rem 0.95rem', fontSize: '0.8rem', borderColor: 'rgba(13,148,136,0.35)', color: '#0F766E' }}>
            <Sparkles size={14} /> {analyzingAi ? 'Analizando con IA...' : 'Copiloto Diagnóstico CIE-10 (IA)'}
          </button>
          <button type="button" disabled={saving || !generalRecord} onClick={handleSave} className="btn-primary" style={{ padding: '0.56rem 1.15rem', fontSize: '0.82rem' }}>
            <Save size={15} /> {saving ? 'Guardando...' : 'Guardar Signos y Gemelo 3D'}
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

      {cardioSim && (
        <GeneralMedCardiometabolicSim3D
          simulation={cardioSim}
          onClose={() => setCardioSim(null)}
        />
      )}

      {organComparison && (
        <GeneralMedOrganCompare3D
          comparison={organComparison}
          onClose={() => setOrganComparison(null)}
        />
      )}

      {/* Grid Principal: Atlas Humano 3D Completo (15 Sistemas M/F) + Panel de Signos Vitales y Sistemas */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(460px, 1fr))', gap: '1.2rem', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <GeneralMedicineBody3DCanvas
            systolicBp={generalRecord?.systolic_bp || 120}
            diastolicBp={generalRecord?.diastolic_bp || 78}
            heartRateBpm={generalRecord?.heart_rate_bpm || 72}
            respiratoryRate={generalRecord?.respiratory_rate || 16}
            temperatureC={generalRecord?.temperature_c || 36.6}
            spo2Pct={generalRecord?.spo2_pct || 98}
            bloodGlucose={generalRecord?.blood_glucose_mg_dl || 96}
            patientGender={activePatient?.gender || 'M'}
            systemFindings={generalRecord?.system_findings || {}}
            selectedSystem={selectedSystem}
            onSelectSystem={setSelectedSystem}
            height={620}
          />

          {/* Selector rápido + Editor de hallazgo del sistema orgánico activo */}
          <div className="higea-card" style={{ padding: '1.05rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.32rem' }}>
              {ORGAN_SYSTEMS.map((sys) => {
                const isSel = selectedSystem === sys.key;
                const st = generalRecord?.system_findings?.[sys.key]?.status || 'normal';
                const dot = st === 'alert' ? '#E11D48' : st === 'watch' ? '#D97706' : '#0D9488';
                return (
                  <button
                    key={sys.key}
                    type="button"
                    onClick={() => setSelectedSystem(sys.key)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.3rem',
                      padding: '0.24rem 0.62rem',
                      borderRadius: '999px',
                      fontSize: '0.71rem',
                      fontWeight: 700,
                      border: isSel ? '1.5px solid #0D9488' : '1px solid rgba(15,23,42,0.1)',
                      backgroundColor: isSel ? '#F0FDFA' : '#F8FAFC',
                      color: isSel ? '#0F766E' : '#475569',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ width: '7px', height: '7px', borderRadius: '999px', backgroundColor: dot }} />
                    {sys.label}
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem' }}>
              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                <Stethoscope size={15} color="#0D9488" /> Hallazgo en {activeSystemObj.label} ({activeSystemObj.organ})
              </span>
              <div style={{ display: 'flex', gap: '0.3rem' }}>
                {[
                  { id: 'normal', lbl: 'Normal', color: '#047857' },
                  { id: 'watch', lbl: 'Vigilancia', color: '#B45309' },
                  { id: 'alert', lbl: 'Alerta', color: '#BE123C' },
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => patchSystemFinding(selectedSystem, { status: st.id })}
                    style={{
                      padding: '0.22rem 0.58rem',
                      borderRadius: '999px',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      border: currentFinding.status === st.id ? `1.5px solid ${st.color}` : '1px solid #CBD5E1',
                      backgroundColor: currentFinding.status === st.id ? `${st.color}18` : '#FFFFFF',
                      color: currentFinding.status === st.id ? st.color : '#64748B',
                      cursor: 'pointer',
                    }}
                  >
                    {st.lbl}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={2}
              value={currentFinding.note || ''}
              onChange={(e) => patchSystemFinding(selectedSystem, { note: e.target.value })}
              placeholder={`Registra auscultación, palpación o hallazgos clínicos de ${activeSystemObj.label}...`}
              className="higea-input"
              style={{ padding: '0.52rem 0.75rem', fontSize: '0.8rem', resize: 'vertical' }}
            />
          </div>
        </div>

        {/* Columna derecha: KPIs de Triaje (NEWS2 / IMC / Riesgo CV) + Signos Vitales + Diagnóstico CIE-10 */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.65rem' }}>
            <div className="higea-card" style={{ padding: '0.82rem 0.9rem' }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748B' }}>ESCALA NEWS2</div>
              <div className="higea-tabular" style={{ fontSize: '1.35rem', fontWeight: 800, color: news2 >= 5 ? '#BE123C' : news2 >= 2 ? '#B45309' : '#047857' }}>
                {news2} pts
              </div>
              <div style={{ fontSize: '0.69rem', color: '#64748B' }}>{news2 >= 5 ? 'Riesgo alto' : news2 >= 2 ? 'Vigilancia' : 'Bajo riesgo'}</div>
            </div>
            <div className="higea-card" style={{ padding: '0.82rem 0.9rem' }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748B' }}>RIESGO CV (10A)</div>
              <div className="higea-tabular" style={{ fontSize: '1.35rem', fontWeight: 800, color: (generalRecord?.cardiovascular_risk_pct || 0) >= 10 ? '#B45309' : '#0F766E' }}>
                {generalRecord?.cardiovascular_risk_pct ?? 4.5}%
              </div>
              <div style={{ fontSize: '0.69rem', color: '#64748B' }}>Estimación clínica</div>
            </div>
            <div className="higea-card" style={{ padding: '0.82rem 0.9rem' }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748B' }}>IMC CLÍNICO</div>
              <div className="higea-tabular" style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0F172A' }}>
                {bmi}
              </div>
              <div style={{ fontSize: '0.69rem', color: '#64748B' }}>kg/m²</div>
            </div>
          </div>

          <div className="higea-card" style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <HeartPulse size={15} color="#E11D48" /> Signos Vitales en Tiempo Real (Sincronizados al 3D)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.58rem' }}>
              {[
                { key: 'systolic_bp', lbl: 'PA Sistólica (mmHg)' },
                { key: 'diastolic_bp', lbl: 'PA Diastólica (mmHg)' },
                { key: 'heart_rate_bpm', lbl: 'Frec. Cardíaca (lpm)' },
                { key: 'respiratory_rate', lbl: 'Frec. Resp. (rpm)' },
                { key: 'temperature_c', lbl: 'Temperatura (°C)', step: '0.1' },
                { key: 'spo2_pct', lbl: 'Saturación SpO2 (%)' },
                { key: 'blood_glucose_mg_dl', lbl: 'Glucemia (mg/dL)' },
                { key: 'weight_kg', lbl: 'Peso (kg)', step: '0.1' },
                { key: 'height_cm', lbl: 'Estatura (cm)' },
              ].map((f) => (
                <div key={f.key}>
                  <label style={{ display: 'block', fontSize: '0.69rem', fontWeight: 600, color: '#475569', marginBottom: '0.18rem' }}>
                    {f.lbl}
                  </label>
                  <input
                    type="number"
                    step={f.step || '1'}
                    value={generalRecord?.[f.key] ?? ''}
                    onChange={(e) => patchField({ [f.key]: Number(e.target.value) })}
                    className="higea-input"
                    style={{ padding: '0.42rem 0.6rem', fontSize: '0.82rem' }}
                  />
                </div>
              ))}
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: '#475569', marginBottom: '0.2rem' }}>
                Motivo de consulta actual
              </label>
              <input
                type="text"
                value={generalRecord?.chief_complaint || ''}
                onChange={(e) => patchField({ chief_complaint: e.target.value })}
                placeholder="Ej. Cefalea occipital de 3 días, control tensional, tos productiva..."
                className="higea-input"
                style={{ padding: '0.48rem 0.75rem', fontSize: '0.81rem' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '0.58rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: '#475569', marginBottom: '0.2rem' }}>
                  Diagnóstico principal
                </label>
                <input
                  type="text"
                  value={generalRecord?.primary_diagnosis || ''}
                  onChange={(e) => patchField({ primary_diagnosis: e.target.value })}
                  className="higea-input"
                  style={{ padding: '0.46rem 0.72rem', fontSize: '0.81rem' }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '0.73rem', fontWeight: 600, color: '#475569', marginBottom: '0.2rem' }}>
                  Código CIE-10
                </label>
                <input
                  type="text"
                  value={generalRecord?.cie10_code || ''}
                  onChange={(e) => patchField({ cie10_code: e.target.value })}
                  placeholder="Ej. I10"
                  className="higea-input"
                  style={{ padding: '0.46rem 0.72rem', fontSize: '0.81rem', fontWeight: 700 }}
                />
              </div>
            </div>
          </div>

          {/* Resultado del Copiloto Diagnóstico CIE-10 IA */}
          {aiResult && (
            <div className="higea-card" style={{ padding: '1.1rem', borderColor: 'rgba(13,148,136,0.32)', backgroundColor: '#F4FAF9', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.4rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0F766E', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Activity size={14} /> Copiloto Diagnóstico CIE-10 ({aiResult.ai_model || 'DeepSeek'})
                </span>
                <span style={{ fontSize: '0.72rem', fontWeight: 700, padding: '0.18rem 0.58rem', borderRadius: '999px', backgroundColor: '#FFFFFF', color: '#0F766E', border: '1px solid rgba(13,148,136,0.25)' }}>
                  Triaje: {aiResult.triage_level}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#1E293B', lineHeight: 1.5 }}>{aiResult.clinical_summary}</p>
              {Array.isArray(aiResult.differential_diagnoses) && aiResult.differential_diagnoses.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                  {aiResult.differential_diagnoses.map((d, idx) => (
                    <span key={idx} style={{ fontSize: '0.72rem', padding: '0.22rem 0.58rem', borderRadius: '8px', backgroundColor: '#FFFFFF', border: '1px solid #CBD5E1', color: '#334155' }}>
                      <strong>{d.cie10}</strong> · {d.diagnosis} ({d.probability})
                    </span>
                  ))}
                </div>
              )}
              {Array.isArray(aiResult.red_flags) && aiResult.red_flags.length > 0 && (
                <div style={{ fontSize: '0.76rem', color: '#92400E', backgroundColor: '#FFFBEB', padding: '0.55rem 0.72rem', borderRadius: '9px', border: '1px solid #FDE68A', display: 'flex', gap: '0.4rem' }}>
                  <ShieldAlert size={14} style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                  <span>{aiResult.red_flags.join(' ')}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
