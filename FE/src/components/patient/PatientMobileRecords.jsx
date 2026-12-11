import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronUp,
  Dumbbell,
  FileCheck2,
  Flame,
  RefreshCw,
  ScanSearch,
  ShieldCheck,
  Smile,
  Sparkles,
  Stethoscope,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { patientApi } from '../../services/patientApi';
import MedicalImaging3DCanvas from '../doctor/imaging/MedicalImaging3DCanvas';
import DentalArch3DCanvas from '../doctor/dental/DentalArch3DCanvas';

const MODALITY_LABELS = {
  xray: 'Rayos X Digital',
  ultrasound: 'Ultrasonido',
  ct: 'Tomografía (TAC)',
  mri: 'Resonancia Magnética',
  lab: 'Laboratorio',
  other: 'Estudio Clínico',
};

function formatDateCR(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('es-CR', { day: '2-digit', month: 'short', year: 'numeric' });
}

const ZERO_ALIGN = { rotY: 0, tiltZ: 0, tiltX: 0, offsetZ: 0, offsetY: 0, scale: 1 };
const isWisdomFdi = (fdi) => [18, 28, 38, 48].includes(Number(fdi));

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(edge1 - edge0, 1e-4)));
  return t * t * (3 - 2 * t);
}

function easeInOutSine(t) {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

function isCrookedTooth(t) {
  if (!t || t.present === false || t.status === 'missing') return false;
  return (
    t.status === 'malocclusion' ||
    Math.abs(t.alignment?.rotY || 0) > 0.08 ||
    Math.abs(t.alignment?.tiltZ || 0) > 0.07 ||
    Math.abs(t.alignment?.tiltX || 0) > 0.07 ||
    Math.abs(t.alignment?.offsetZ || 0) > 0.05
  );
}

function isCariousTooth(t) {
  if (!t || t.present === false || t.status === 'missing') return false;
  return ['caries_deep', 'caries_incipient', 'endodontics', 'fracture', 'gingivitis'].includes(t.status);
}

function isMissingClinicalTooth(t) {
  if (!t || isWisdomFdi(t.fdi)) return false;
  return t.present === false || t.status === 'missing';
}

/**
 * Coreografía fluida en 3 fases idéntica al dashboard de Odontología (Caries -> Ortodoncia -> Implantes)
 */
function buildSimulatedTeeth(teeth = [], progressPct = 0) {
  if (!Array.isArray(teeth) || teeth.length === 0) return [];
  const p = Math.max(0, Math.min(1, progressPct / 100));
  const cariesOrder = teeth.filter(isCariousTooth).map((x) => x.fdi);
  const crookedOrder = teeth.filter(isCrookedTooth).map((x) => x.fdi);
  const missingOrder = teeth.filter(isMissingClinicalTooth).map((x) => x.fdi);

  return teeth.map((t) => {
    const next = {
      ...t,
      alignment: { ...(t.alignment || ZERO_ALIGN) },
      caries_scale: 1,
      sim_emerge: 1,
    };

    // Fase 1 (8% -> 46%): Difuminación suave de caries pieza por pieza
    if (isCariousTooth(t)) {
      const idx = Math.max(0, cariesOrder.indexOf(t.fdi));
      const stagger = Math.min(0.12, idx * 0.035);
      const heal = smoothstep(0.08 + stagger, 0.38 + stagger, p);
      next.caries_scale = 1 - heal;
      if (heal >= 0.98) {
        next.status = 'healthy';
        next.cavity_surface = null;
        next.cavity_uv = null;
        next.caries_scale = 0;
        next.pocket_mm = 2;
      }
    }

    // Fase 2 (16% -> 88%): Alineación ortodóntica fluida estilo ClinCheck
    if (next.present !== false && isCrookedTooth(t)) {
      const idx = Math.max(0, crookedOrder.indexOf(t.fdi));
      const stagger = Math.min(0.16, idx * 0.028);
      const alignT = smoothstep(0.16 + stagger, 0.76 + stagger, p);
      const remain = 1 - alignT;
      next.alignment = {
        rotY: (t.alignment?.rotY || 0) * remain,
        tiltZ: (t.alignment?.tiltZ || 0) * remain,
        tiltX: (t.alignment?.tiltX || 0) * remain,
        offsetZ: (t.alignment?.offsetZ || 0) * remain,
        offsetY: (t.alignment?.offsetY || 0) * remain,
        scale: t.alignment?.scale || 1,
      };
      if (alignT >= 0.85 && next.status === 'malocclusion') {
        next.status = 'healthy';
      }
    }

    // Fase 3 (52% -> 98%): Emersión suave de piezas ausentes desde la encía
    if (isMissingClinicalTooth(t)) {
      const idx = Math.max(0, missingOrder.indexOf(t.fdi));
      const stagger = Math.min(0.16, idx * 0.06);
      const emergeT = smoothstep(0.52 + stagger, 0.84 + stagger, p);
      if (emergeT > 0.02) {
        next.present = true;
        next.status = 'healthy';
        next.alignment = { ...ZERO_ALIGN };
        next.sim_emerge = emergeT;
      }
    }

    return next;
  });
}

export default function PatientMobileRecords({
  overview,
  loading = false,
  onRefresh,
}) {
  const [section, setSection] = useState('progress'); // 'progress' | 'reports' | 'dental'
  const [expandedId, setExpandedId] = useState(null);
  const [viewer3DId, setViewer3DId] = useState(null);
  const [explainingId, setExplainingId] = useState(null);
  const [explanations, setExplanations] = useState({});

  // Controles de simulación 3D fluida de sonrisa (idéntica a Odontología)
  const [smileProgress, setSmileProgress] = useState(0); // 0 = actual, 100 = sonrisa final simulada
  const [openBite, setOpenBite] = useState(false);
  const smileAnimRef = useRef(null);
  const smileProgressRef = useRef(smileProgress);
  smileProgressRef.current = smileProgress;

  const stopSmileAnim = () => {
    if (smileAnimRef.current) {
      cancelAnimationFrame(smileAnimRef.current);
      smileAnimRef.current = null;
    }
  };

  const animateSmileTo = (target, durationMs = 2200) => {
    stopSmileAnim();
    const startVal = smileProgressRef.current;
    const clamped = Math.max(0, Math.min(100, target));
    if (Math.abs(clamped - startVal) < 0.2) {
      setSmileProgress(clamped);
      return;
    }
    let startTs = null;
    const step = (ts) => {
      if (startTs === null) startTs = ts;
      const t = Math.min(1, (ts - startTs) / durationMs);
      const eased = easeInOutSine(t);
      setSmileProgress(startVal + (clamped - startVal) * eased);
      if (t < 1) {
        smileAnimRef.current = requestAnimationFrame(step);
      } else {
        setSmileProgress(clamped);
        smileAnimRef.current = null;
      }
    };
    smileAnimRef.current = requestAnimationFrame(step);
  };

  useEffect(() => () => stopSmileAnim(), []);

  const reports = Array.isArray(overview?.approved_reports) ? overview.approved_reports : [];
  const vitals = overview?.general_vitals || null;
  const nutrition = overview?.nutrition_summary || null;
  const physio = overview?.physio_summary || null;
  const dental = overview?.dental_summary || null;
  const imaging = overview?.imaging_summary || null;

  const hasDental3D = Boolean(dental && Array.isArray(dental.teeth_json) && dental.teeth_json.length > 0);
  const simulatedTeeth = useMemo(
    () => (hasDental3D ? buildSimulatedTeeth(dental.teeth_json, smileProgress) : []),
    [hasDental3D, dental?.teeth_json, smileProgress]
  );

  const projectedDentalScore = useMemo(() => {
    if (!dental) return 100;
    const base = Number(dental.oral_health_score) || 80;
    const target = Math.max(base, 98);
    return Math.round(base + ((target - base) * smileProgress) / 100);
  }, [dental, smileProgress]);

  const handleExplainReport = async (reportId) => {
    setExplainingId(reportId);
    try {
      const res = await patientApi.explainReport(reportId);
      const envelope = res?.data || {};
      const payload = envelope?.data || envelope;
      const text =
        payload.patient_friendly_summary ||
        payload.plain_language_explanation ||
        payload.summary ||
        payload.explanation ||
        (typeof payload === 'string' ? payload : 'Explicación generada correctamente.');
      setExplanations((prev) => ({
        ...prev,
        [reportId]: {
          summary: text,
          nextSteps: Array.isArray(payload.next_steps)
            ? payload.next_steps
            : Array.isArray(payload.key_takeaways)
              ? payload.key_takeaways
              : [],
        },
      }));
    } catch (err) {
      setExplanations((prev) => ({
        ...prev,
        [reportId]: {
          error: err?.message || 'No se pudo generar la explicación con IA en este momento.',
        },
      }));
    } finally {
      setExplainingId(null);
    }
  };

  // Cálculos de evolución / cambio por área médica
  const gmHistory = Array.isArray(vitals?.vitals_history) ? vitals.vitals_history : [];
  const gmFirst = gmHistory.length >= 2 ? gmHistory[0] : null;
  const sbpDelta = gmFirst && vitals?.systolic_bp ? Number(vitals.systolic_bp) - Number(gmFirst.systolic_bp) : null;
  const gluDelta =
    gmFirst && vitals?.blood_glucose_mg_dl && gmFirst.blood_glucose_mg_dl
      ? Number(vitals.blood_glucose_mg_dl) - Number(gmFirst.blood_glucose_mg_dl)
      : null;

  const nutriHistory = Array.isArray(nutrition?.anthropometry_history) ? nutrition.anthropometry_history : [];
  const nutriFirst = nutriHistory.length >= 2 ? nutriHistory[0] : null;
  const weightDelta =
    nutriFirst && nutrition?.weight_kg && nutriFirst.weight_kg
      ? Number((Number(nutrition.weight_kg) - Number(nutriFirst.weight_kg)).toFixed(1))
      : null;
  const fatDelta =
    nutriFirst && nutrition?.body_fat_pct && nutriFirst.body_fat_pct
      ? Number((Number(nutrition.body_fat_pct) - Number(nutriFirst.body_fat_pct)).toFixed(1))
      : null;

  const physioPct = physio?.sessions_planned
    ? Math.min(100, Math.round(((physio.sessions_completed || 0) / physio.sessions_planned) * 100))
    : 0;

  return (
    <div style={{ padding: '1rem 1.1rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Cabecera */}
      <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem' }}>
        <div>
          <span style={{ fontSize: '0.7rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
            Evolución y resultados
          </span>
          <h1 style={{ margin: '0.1rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 700, color: '#0F172A' }}>
            Expediente y Avance
          </h1>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          aria-label="Sincronizar expediente"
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
      </header>

      {/* Selector segmentado */}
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
          { id: 'progress', label: 'Mi Avance' },
          { id: 'dental', label: 'Dental 3D' },
          { id: 'reports', label: `Reportes (${reports.length})` },
        ].map((tab) => {
          const active = section === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              style={{
                border: 'none',
                borderRadius: '12px',
                padding: '0.48rem 0.3rem',
                fontSize: '0.72rem',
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

      {/* ================== SUB-SECCIÓN 1: MI AVANCE EN TODAS LAS ÁREAS MÉDICAS ================== */}
      {section === 'progress' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          {/* Medicina General */}
          {vitals && (
            <article style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', padding: '1rem', border: '1px solid rgba(13, 148, 136, 0.16)', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>
                  <Stethoscope size={14} /> Medicina General
                </span>
                {vitals.cie10_code && (
                  <span style={{ fontSize: '0.66rem', fontWeight: 700, padding: '0.14rem 0.5rem', borderRadius: '999px', backgroundColor: '#F0FDFA', color: '#0F766E' }}>
                    CIE-10: {vitals.cie10_code}
                  </span>
                )}
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0F172A' }}>
                {vitals.primary_diagnosis || 'Control clínico activo'}
              </div>
              <div className="higea-tabular" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                <div style={{ padding: '0.5rem 0.62rem', borderRadius: '12px', backgroundColor: '#F8FAFC' }}>
                  <div style={{ fontSize: '0.62rem', color: '#64748B', fontWeight: 600 }}>Presión Arterial</div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0F172A' }}>
                    {vitals.systolic_bp}/{vitals.diastolic_bp} mmHg
                  </div>
                  {sbpDelta != null && sbpDelta !== 0 && (
                    <span style={{ fontSize: '0.66rem', fontWeight: 700, color: sbpDelta < 0 ? '#0D9488' : '#D97706', display: 'inline-flex', alignItems: 'center', gap: '0.15rem' }}>
                      {sbpDelta < 0 ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                      {sbpDelta > 0 ? `+${sbpDelta}` : sbpDelta} mmHg vs. inicio
                    </span>
                  )}
                </div>
                <div style={{ padding: '0.5rem 0.62rem', borderRadius: '12px', backgroundColor: '#F8FAFC' }}>
                  <div style={{ fontSize: '0.62rem', color: '#64748B', fontWeight: 600 }}>Glucemia · SpO₂</div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0F172A' }}>
                    {vitals.blood_glucose_mg_dl} mg/dL · {vitals.spo2_pct}%
                  </div>
                  {gluDelta != null && gluDelta !== 0 && (
                    <span style={{ fontSize: '0.66rem', fontWeight: 700, color: gluDelta < 0 ? '#0D9488' : '#D97706', display: 'inline-flex', alignItems: 'center', gap: '0.15rem' }}>
                      {gluDelta < 0 ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                      {gluDelta > 0 ? `+${gluDelta}` : gluDelta} mg/dL vs. inicio
                    </span>
                  )}
                </div>
              </div>
              {gmHistory.length > 0 && (
                <div style={{ fontSize: '0.7rem', color: '#64748B' }}>
                  {gmHistory.length} control(es) de signos vitales registrados en tu historial.
                </div>
              )}
            </article>
          )}

          {/* Fisioterapia y Rehabilitación */}
          {physio && (
            <article style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', padding: '1rem', border: '1px solid rgba(13, 148, 136, 0.16)', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem', fontWeight: 700, color: '#7C3AED', textTransform: 'uppercase' }}>
                  <Dumbbell size={14} /> Fisioterapia y Recuperación
                </span>
                <span className="higea-tabular" style={{ fontSize: '0.72rem', fontWeight: 800, color: '#7C3AED' }}>
                  {physioPct}% completado
                </span>
              </div>
              <div style={{ fontSize: '0.85rem', fontWeight: 700, color: '#0F172A' }}>
                {physio.primary_diagnosis || 'Plan de rehabilitación'}
              </div>
              <div style={{ height: '7px', borderRadius: '999px', backgroundColor: '#F3E8FF', overflow: 'hidden' }}>
                <div style={{ width: `${physioPct}%`, height: '100%', borderRadius: '999px', backgroundColor: '#7C3AED', transition: 'width 0.4s ease' }} />
              </div>
              <div className="higea-tabular" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: '#475569' }}>
                <span>Sesiones: <strong>{physio.sessions_completed || 0}/{physio.sessions_planned || 12}</strong></span>
                <span>Dolor EVA: <strong>{physio.eva_rest ?? 0}/10</strong> reposo · <strong>{physio.eva_load ?? 0}/10</strong> carga</span>
              </div>
              {Array.isArray(physio.rom_records) && physio.rom_records.length > 0 && (
                <div style={{ fontSize: '0.71rem', color: '#0F766E', backgroundColor: '#F0FDFA', padding: '0.45rem 0.65rem', borderRadius: '10px' }}>
                  {physio.rom_records.length} medición(es) de movilidad articular (ROM) registradas en tu evolución.
                </div>
              )}
            </article>
          )}

          {/* Nutrición Clínica */}
          {nutrition && (
            <article style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', padding: '1rem', border: '1px solid rgba(13, 148, 136, 0.16)', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem', fontWeight: 700, color: '#059669', textTransform: 'uppercase' }}>
                  <Flame size={14} /> Nutrición y Composición Corporal
                </span>
                <span className="higea-tabular" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#059669' }}>
                  {nutrition.kcal_target} kcal/día
                </span>
              </div>
              <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0F172A' }}>
                {nutrition.primary_goal || nutrition.dietary_pattern}
              </div>
              <div className="higea-tabular" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.4rem' }}>
                <div style={{ padding: '0.48rem 0.4rem', borderRadius: '11px', backgroundColor: '#F8FAFC', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.62rem', color: '#64748B' }}>Peso</div>
                  <strong style={{ fontSize: '0.84rem', color: '#0F172A' }}>{nutrition.weight_kg} kg</strong>
                  {weightDelta != null && weightDelta !== 0 && (
                    <div style={{ fontSize: '0.64rem', fontWeight: 700, color: weightDelta < 0 ? '#059669' : '#D97706' }}>
                      {weightDelta > 0 ? `+${weightDelta}` : weightDelta} kg
                    </div>
                  )}
                </div>
                <div style={{ padding: '0.48rem 0.4rem', borderRadius: '11px', backgroundColor: '#F8FAFC', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.62rem', color: '#64748B' }}>Grasa</div>
                  <strong style={{ fontSize: '0.84rem', color: '#0F172A' }}>{nutrition.body_fat_pct}%</strong>
                  {fatDelta != null && fatDelta !== 0 && (
                    <div style={{ fontSize: '0.64rem', fontWeight: 700, color: fatDelta < 0 ? '#059669' : '#D97706' }}>
                      {fatDelta > 0 ? `+${fatDelta}` : fatDelta}%
                    </div>
                  )}
                </div>
                <div style={{ padding: '0.48rem 0.4rem', borderRadius: '11px', backgroundColor: '#F8FAFC', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.62rem', color: '#64748B' }}>Músculo</div>
                  <strong style={{ fontSize: '0.84rem', color: '#059669' }}>{nutrition.muscle_mass_pct}%</strong>
                </div>
              </div>
            </article>
          )}

          {/* Odontología 3D */}
          {dental && (
            <article style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', padding: '1rem', border: '1px solid rgba(13, 148, 136, 0.16)', display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem', fontWeight: 700, color: '#0891B2', textTransform: 'uppercase' }}>
                  <Smile size={14} /> Odontología y Ortodoncia 3D
                </span>
                <span className="higea-tabular" style={{ fontSize: '0.74rem', fontWeight: 800, color: '#0F766E' }}>
                  {dental.oral_health_score}/100 → Meta 98/100
                </span>
              </div>
              <div style={{ height: '7px', borderRadius: '999px', backgroundColor: '#ECFEFF', overflow: 'hidden' }}>
                <div style={{ width: `${Math.min(100, Number(dental.oral_health_score) || 0)}%`, height: '100%', borderRadius: '999px', backgroundColor: '#0891B2' }} />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.73rem', color: '#475569' }}>
                  {dental.caries_count || 0} caries · {dental.crooked_count || 0} maloclusiones
                </span>
                {hasDental3D && (
                  <button
                    type="button"
                    onClick={() => {
                      setSection('dental');
                      setTimeout(() => animateSmileTo(100, 2400), 120);
                    }}
                    className="btn-ghost-light"
                    style={{ padding: '0.32rem 0.68rem', fontSize: '0.71rem', borderRadius: '10px', color: '#0F766E' }}
                  >
                    <Sparkles size={12} /> Ver sonrisa final 3D
                  </button>
                )}
              </div>
            </article>
          )}

          {/* Imágenes Médicas */}
          {imaging && (imaging.studies_count > 0 || imaging.approved_reports_count > 0) && (
            <article style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', padding: '1rem', border: '1px solid rgba(13, 148, 136, 0.16)', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.72rem', fontWeight: 700, color: '#2563EB', textTransform: 'uppercase' }}>
                  <ScanSearch size={14} /> Imágenes Médicas
                </span>
                <button
                  type="button"
                  onClick={() => setSection('reports')}
                  style={{ border: 'none', background: 'transparent', color: '#0D9488', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', padding: 0 }}
                >
                  Ver reportes →
                </button>
              </div>
              <div className="higea-tabular" style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0F172A' }}>
                {imaging.studies_count} estudio(s) registrados · {imaging.approved_reports_count} reporte(s) firmados
              </div>
            </article>
          )}

          {!vitals && !nutrition && !physio && !dental && !(imaging?.studies_count > 0) && (
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', padding: '1.8rem 1.2rem', textAlign: 'center', fontSize: '0.82rem', color: '#64748B' }}>
              Tu evolución aparecerá aquí conforme tus especialistas registren controles y avances.
            </div>
          )}
        </div>
      )}

      {/* ================== SUB-SECCIÓN 2: ODONTOLOGÍA 3D + SIMULACIÓN DE SONRISA FINAL ================== */}
      {section === 'dental' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {!dental ? (
            <div style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', padding: '2rem 1.2rem', textAlign: 'center', fontSize: '0.82rem', color: '#64748B', border: '1px solid rgba(15,23,42,0.06)' }}>
              Aún no tienes un modelo 3D odontológico registrado en tu expediente.
            </div>
          ) : (
            <>
              {/* Tarjeta de puntaje e indicadores */}
              <div style={{ backgroundColor: '#FFFFFF', borderRadius: '20px', padding: '0.95rem 1.05rem', border: '1px solid rgba(13, 148, 136, 0.18)', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                  <div>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.67rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase' }}>
                      <Smile size={13} /> Odontología 3D Interactiva
                    </span>
                    <h3 style={{ margin: '0.2rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.02rem', color: '#0F172A' }}>
                      {smileProgress <= 1
                        ? 'Tu Sonrisa Actual'
                        : smileProgress >= 99
                          ? 'Simulación: Sonrisa Final'
                          : `Avance Simulado (${Math.round(smileProgress)}%)`}
                    </h3>
                    <div style={{ fontSize: '0.73rem', color: '#475569', marginTop: '0.1rem' }}>
                      Oclusión: <strong>{dental.occlusion_class || 'Evaluada'}</strong>
                    </div>
                  </div>
                  <div
                    className="higea-tabular"
                    style={{
                      width: '60px',
                      height: '60px',
                      borderRadius: '16px',
                      backgroundColor: '#F0FDFA',
                      border: '2px solid #0D9488',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <strong style={{ fontSize: '1.1rem', color: '#0F766E', lineHeight: 1 }}>{projectedDentalScore}</strong>
                    <span style={{ fontSize: '0.58rem', fontWeight: 700, color: '#0D9488' }}>/100</span>
                  </div>
                </div>

                {/* Alternador Actual vs. Simulación Sonrisa Final + Slider */}
                {hasDental3D && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.45rem' }}>
                      <button
                        type="button"
                        onClick={() => animateSmileTo(0, 2000)}
                        className={smileProgress <= 1 ? 'btn-primary' : 'btn-ghost-light'}
                        style={{ padding: '0.46rem 0.5rem', fontSize: '0.74rem', borderRadius: '11px' }}
                      >
                        Sonrisa Actual
                      </button>
                      <button
                        type="button"
                        onClick={() => animateSmileTo(100, 2400)}
                        className={smileProgress >= 99 ? 'btn-primary' : 'btn-ghost-light'}
                        style={{ padding: '0.46rem 0.5rem', fontSize: '0.74rem', borderRadius: '11px' }}
                      >
                        <Sparkles size={13} /> Sonrisa Final
                      </button>
                    </div>

                    <div data-no-tab-swipe="true" style={{ padding: '0.55rem 0.72rem', borderRadius: '12px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.06)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', fontWeight: 700, color: '#475569', marginBottom: '0.28rem' }}>
                        <span>Hoy (0%)</span>
                        <span style={{ color: '#0D9488' }}>Progreso: {Math.round(smileProgress)}%</span>
                        <span>Final (100%)</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        step={1}
                        value={smileProgress}
                        onChange={(e) => {
                          stopSmileAnim();
                          setSmileProgress(Number(e.target.value));
                        }}
                        style={{ width: '100%', accentColor: '#0D9488', cursor: 'pointer' }}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Visor 3D Real de la Arcada Dental */}
              {hasDental3D ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  <div
                    data-no-tab-swipe="true"
                    style={{
                      borderRadius: '20px',
                      overflow: 'hidden',
                      border: '1px solid rgba(13, 148, 136, 0.25)',
                    }}
                  >
                    <DentalArch3DCanvas
                      teeth={simulatedTeeth}
                      viewPreset="front"
                      openBite={openBite}
                      renderMode="realistic"
                      height={350}
                    />
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 0.2rem' }}>
                    <span style={{ fontSize: '0.7rem', color: '#64748B' }}>Arrastra para rotar tu modelo dental 3D</span>
                    <button
                      type="button"
                      onClick={() => setOpenBite((v) => !v)}
                      className="btn-ghost-light"
                      style={{ padding: '0.28rem 0.65rem', fontSize: '0.7rem', borderRadius: '9px' }}
                    >
                      {openBite ? 'Cerrar mordida' : 'Abrir mordida'}
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ backgroundColor: '#FFFFFF', borderRadius: '18px', padding: '1rem', fontSize: '0.79rem', color: '#64748B', textAlign: 'center' }}>
                  Tu odontólogo aún no ha guardado el escaneo 3D completo de tus dientes.
                </div>
              )}

              {/* Contadores actuales */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.45rem' }}>
                {[
                  { lbl: 'Caries', val: smileProgress >= 55 ? 0 : dental.caries_count ?? 0, color: '#DC2626' },
                  { lbl: 'Ausencias', val: smileProgress >= 80 ? 0 : dental.missing_count ?? 0, color: '#D97706' },
                  { lbl: 'Maloclusión', val: smileProgress >= 70 ? 0 : dental.crooked_count ?? 0, color: '#0284C7' },
                ].map((d) => (
                  <div key={d.lbl} style={{ padding: '0.55rem 0.4rem', borderRadius: '12px', backgroundColor: '#FFFFFF', border: '1px solid rgba(15, 23, 42, 0.06)', textAlign: 'center' }}>
                    <div className="higea-tabular" style={{ fontSize: '1.05rem', fontWeight: 800, color: d.val === 0 ? '#0D9488' : d.color }}>{d.val}</div>
                    <div style={{ fontSize: '0.66rem', fontWeight: 600, color: '#64748B' }}>{d.lbl}</div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ================== SUB-SECCIÓN 3: REPORTES FIRMADOS ================== */}
      {section === 'reports' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.78rem' }}>
          {reports.length === 0 ? (
            <div
              style={{
                backgroundColor: '#FFFFFF',
                borderRadius: '20px',
                padding: '2rem 1.2rem',
                textAlign: 'center',
                border: '1px solid rgba(13, 148, 136, 0.14)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '0.6rem',
              }}
            >
              <div style={{ width: '46px', height: '46px', borderRadius: '15px', backgroundColor: '#F0FDFA', color: '#0D9488', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <FileCheck2 size={22} />
              </div>
              <strong style={{ fontSize: '0.9rem', color: '#0F172A' }}>Sin reportes firmados aún</strong>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748B', maxWidth: '260px', lineHeight: 1.45 }}>
                Por seguridad clínica, tus resultados aparecen aquí únicamente cuando tu médico especialista los revisa y firma.
              </p>
            </div>
          ) : (
            reports.map((rep) => {
              const isOpen = expandedId === rep.id;
              const model3d = rep.study?.metadata?.reconstruction_3d || rep.study?.metadata?.model3d || null;
              const show3d = viewer3DId === rep.id;
              const aiExp = explanations[rep.id];
              const isExplaining = explainingId === rep.id;

              return (
                <article
                  key={rep.id}
                  style={{
                    backgroundColor: '#FFFFFF',
                    borderRadius: '20px',
                    padding: '0.95rem',
                    border: '1px solid rgba(13, 148, 136, 0.16)',
                    boxShadow: '0 10px 26px -18px rgba(15, 23, 42, 0.2)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.65rem',
                  }}
                >
                  <div
                    onClick={() => setExpandedId(isOpen ? null : rep.id)}
                    role="button"
                    tabIndex={0}
                    style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '0.65rem', cursor: 'pointer' }}
                  >
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '0.64rem', fontWeight: 700, padding: '0.14rem 0.5rem', borderRadius: '999px', backgroundColor: 'rgba(13, 148, 136, 0.12)', color: '#0F766E' }}>
                          {MODALITY_LABELS[rep.study?.modality] || 'Reporte Firmado'}
                        </span>
                        <span className="higea-tabular" style={{ fontSize: '0.68rem', color: '#64748B' }}>
                          {formatDateCR(rep.validated_at || rep.created_at)}
                        </span>
                      </div>
                      <h3 style={{ margin: '0.28rem 0 0.16rem', fontSize: '0.88rem', fontWeight: 700, color: '#0F172A', lineHeight: 1.32 }}>
                        {rep.study?.title || `Reporte clínico #${rep.id}`}
                      </h3>
                      <div style={{ fontSize: '0.72rem', color: '#475569', display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
                        <ShieldCheck size={12} color="#0D9488" />
                        Firmado por {rep.validator?.full_name || 'Especialista Higea'}
                      </div>
                    </div>
                    <div style={{ color: '#64748B', paddingTop: '0.2rem' }}>
                      {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </div>
                  </div>

                  {isOpen && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', paddingTop: '0.55rem', borderTop: '1px solid rgba(15, 23, 42, 0.06)' }}>
                      {rep.conclusion && (
                        <div>
                          <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#0F766E', textTransform: 'uppercase' }}>Conclusión médica</div>
                          <p style={{ margin: '0.18rem 0 0', fontSize: '0.79rem', color: '#0F172A', lineHeight: 1.5, whiteSpace: 'pre-line' }}>
                            {rep.conclusion}
                          </p>
                        </div>
                      )}
                      {rep.findings && (
                        <div>
                          <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>Hallazgos</div>
                          <p style={{ margin: '0.18rem 0 0', fontSize: '0.77rem', color: '#334155', lineHeight: 1.5, whiteSpace: 'pre-line' }}>
                            {rep.findings}
                          </p>
                        </div>
                      )}
                      {rep.recommendations && (
                        <div style={{ padding: '0.55rem 0.72rem', borderRadius: '11px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.2)', fontSize: '0.76rem', color: '#115E59', lineHeight: 1.48 }}>
                          <strong>Recomendaciones:</strong> {rep.recommendations}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          disabled={isExplaining}
                          onClick={() => handleExplainReport(rep.id)}
                          className="btn-primary"
                          style={{ flex: 1, padding: '0.46rem 0.75rem', fontSize: '0.74rem', borderRadius: '11px' }}
                        >
                          <Sparkles size={13} /> {isExplaining ? 'Traduciendo con IA...' : 'Explicar fácil (IA)'}
                        </button>
                        {model3d && (
                          <button
                            type="button"
                            onClick={() => setViewer3DId(show3d ? null : rep.id)}
                            className="btn-ghost-light"
                            style={{ padding: '0.46rem 0.78rem', fontSize: '0.74rem', borderRadius: '11px' }}
                          >
                            <Box size={13} /> {show3d ? 'Ocultar 3D' : 'Ver en 3D'}
                          </button>
                        )}
                      </div>

                      {aiExp && (
                        <div
                          style={{
                            padding: '0.7rem 0.82rem',
                            borderRadius: '13px',
                            backgroundColor: aiExp.error ? '#FEF2F2' : '#F8FAFC',
                            border: aiExp.error ? '1px solid rgba(239,68,68,0.24)' : '1px solid rgba(13,148,136,0.25)',
                            fontSize: '0.76rem',
                            color: aiExp.error ? '#991B1B' : '#1E293B',
                            lineHeight: 1.5,
                          }}
                        >
                          {aiExp.error ? (
                            aiExp.error
                          ) : (
                            <>
                              <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', marginBottom: '0.2rem' }}>
                                Explicación clara IA Higea
                              </div>
                              <p style={{ margin: 0, whiteSpace: 'pre-line' }}>{aiExp.summary}</p>
                              {aiExp.nextSteps?.length > 0 && (
                                <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.1rem', color: '#334155' }}>
                                  {aiExp.nextSteps.map((step, i) => (
                                    <li key={i}>{step}</li>
                                  ))}
                                </ul>
                              )}
                            </>
                          )}
                        </div>
                      )}

                      {show3d && model3d && (
                        <div data-no-tab-swipe="true" style={{ borderRadius: '14px', overflow: 'hidden' }}>
                          <MedicalImaging3DCanvas
                            region={model3d.region || model3d.anatomical_region || 'radius_ulna'}
                            findings={model3d.findings || []}
                            title={rep.study?.title || 'Estudio 3D'}
                            height={250}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
