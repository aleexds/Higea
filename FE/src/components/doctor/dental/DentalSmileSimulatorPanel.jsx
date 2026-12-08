import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Smile,
  Play,
  Pause,
  RotateCcw,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  ScanSearch,
  Calculator,
  UserCheck,
  SlidersHorizontal,
  ShieldAlert,
} from 'lucide-react';
import DentalArch3DCanvas from './DentalArch3DCanvas';
import { clinicalApi } from '../../../services/clinicalApi';

const ZERO_ALIGN = { rotY: 0, tiltZ: 0, tiltX: 0, offsetZ: 0, offsetY: 0, scale: 1 };
const isWisdom = (fdi) => [18, 28, 38, 48].includes(Number(fdi));

function isCrookedTooth(t) {
  if (!t || t.present === false || t.status === 'missing') return false;
  return (
    t.status === 'malocclusion' ||
    Math.abs(t.alignment?.rotY || 0) > 0.08 ||
    Math.abs(t.alignment?.tiltZ || 0) > 0.07 ||
    Math.abs(t.alignment?.tiltX || 0) > 0.07 ||
    Math.abs(t.alignment?.offsetZ || 0) > 0.02 ||
    Math.abs(t.alignment?.offsetY || 0) > 0.015
  );
}

function isCariousTooth(t) {
  return Boolean(
    t &&
      t.present !== false &&
      (t.status === 'caries_deep' || t.status === 'caries_incipient' || t.status === 'endodontics')
  );
}

function isMissingClinicalTooth(t) {
  return Boolean(t && !isWisdom(t.fdi) && (t.present === false || t.status === 'missing'));
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(edge1 - edge0, 1e-4)));
  return t * t * (3 - 2 * t);
}

function easeInOutSine(t) {
  return -(Math.cos(Math.PI * t) - 1) / 2;
}

export default function DentalSmileSimulatorPanel({
  patients = [],
  selectedPatientId = '',
  selectedPatient = null,
  selectedPatientName = null,
  onSelectPatient,
  loadingRecord = false,
  hasSavedRecord = false,
  scanResult = null,
  onOpenScanner3D,
  onOpenTreatmentPlan,
}) {
  const [progress, setProgress] = useState(0); // Inicia en Estado Actual (0%) para ver la transformación suave
  const [isPlaying, setIsPlaying] = useState(false);
  const [simOrthodontics, setSimOrthodontics] = useState(true);
  const [simCaries, setSimCaries] = useState(true);
  const [simImplants, setSimImplants] = useState(true);
  const [viewPreset, setViewPreset] = useState('front');
  const [openBite, setOpenBite] = useState(true);
  const [selectedFdi, setSelectedFdi] = useState(null);
  const [aiPitch, setAiPitch] = useState('');
  const [loadingPitch, setLoadingPitch] = useState(false);
  const animRef = useRef(null);
  const progressRef = useRef(progress);
  progressRef.current = progress;

  const hasPatient = Boolean(selectedPatientId);
  const baseTeeth = useMemo(() => scanResult?.teeth || [], [scanResult]);

  const stopAnimation = () => {
    if (animRef.current) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
    setIsPlaying(false);
  };

  // Interpola suavemente `progress` desde el valor actual hasta `target` (en ms) sin saltos bruscos
  const animateToProgress = (target, durationMs = 2400, markPlaying = false) => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
    const startVal = progressRef.current;
    const clampedTarget = Math.max(0, Math.min(100, target));
    const delta = Math.abs(clampedTarget - startVal);
    if (delta < 0.2) {
      setProgress(clampedTarget);
      setIsPlaying(false);
      return;
    }

    setIsPlaying(markPlaying);
    let startTs = null;
    const totalMs = Math.max(700, durationMs);

    const step = (ts) => {
      if (startTs === null) startTs = ts;
      const t = Math.min(1, (ts - startTs) / totalMs);
      const eased = easeInOutSine(t);
      const nextVal = startVal + (clampedTarget - startVal) * eased;
      setProgress(nextVal);
      if (t < 1) {
        animRef.current = requestAnimationFrame(step);
      } else {
        setProgress(clampedTarget);
        animRef.current = null;
        setIsPlaying(false);
      }
    };

    animRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    setAiPitch('');
  }, [selectedPatientId]);

  useEffect(() => () => {
    if (animRef.current) cancelAnimationFrame(animRef.current);
  }, []);

  const togglePlay = () => {
    if (isPlaying) {
      stopAnimation();
      return;
    }
    const startFromZero = progressRef.current >= 98.5;
    if (startFromZero) {
      progressRef.current = 0;
      setProgress(0);
    }
    const remainingFrac = (100 - (startFromZero ? 0 : progressRef.current)) / 100;
    animateToProgress(100, Math.max(1800, remainingFrac * 5400), true);
  };

  const stats = useMemo(() => {
    const crooked = baseTeeth.filter(isCrookedTooth);
    const carious = baseTeeth.filter(isCariousTooth);
    const missing = baseTeeth.filter(isMissingClinicalTooth);
    const currentScore = scanResult?.oral_health_score ?? 100;

    const factor = progress / 100;
    const orthoFactor = smoothstep(0.16, 0.86, factor);
    const cariesFactor = smoothstep(0.08, 0.44, factor);
    const implantFactor = smoothstep(0.52, 0.96, factor);

    const remainingCrooked = simOrthodontics ? Math.round(crooked.length * (1 - orthoFactor)) : crooked.length;
    const remainingCarious = simCaries ? Math.round(carious.length * (1 - cariesFactor)) : carious.length;
    const remainingMissing = simImplants ? Math.round(missing.length * (1 - implantFactor)) : missing.length;
    const simulatedScore = Math.max(
      currentScore,
      Math.min(100, 100 - remainingMissing * 6 - remainingCarious * 8 - remainingCrooked * 2)
    );

    const transformedList = [];
    crooked.forEach((t) => {
      if (simOrthodontics) {
        transformedList.push({
          fdi: t.fdi,
          name: t.name,
          before: 'Apiñamiento / malposición',
          after: 'Alineación ortodóntica ideal',
          kind: 'ortho',
        });
      }
    });
    carious.forEach((t) => {
      if (simCaries) {
        transformedList.push({
          fdi: t.fdi,
          name: t.name,
          before: t.cavity_surface === 'labial' ? 'Caries frontal vestibular' : 'Caries oclusal activa',
          after: 'Resina estética restaurada',
          kind: 'caries',
        });
      }
    });
    missing.forEach((t) => {
      if (simImplants) {
        transformedList.push({
          fdi: t.fdi,
          name: t.name,
          before: 'Ausencia dental',
          after: 'Implante / corona estética',
          kind: 'implant',
        });
      }
    });

    return {
      crookedCount: crooked.length,
      cariousCount: carious.length,
      missingCount: missing.length,
      currentScore,
      simulatedScore,
      transformedList,
    };
  }, [baseTeeth, scanResult, progress, simOrthodontics, simCaries, simImplants]);

  // Coreografía clínica fluida en 3 fases (Caries -> Ortodoncia escalonada -> Emersión de implantes)
  const simulatedTeeth = useMemo(() => {
    const p = Math.max(0, Math.min(1, progress / 100));
    const missingOrder = baseTeeth.filter(isMissingClinicalTooth).map((x) => x.fdi);
    const cariesOrder = baseTeeth.filter(isCariousTooth).map((x) => x.fdi);
    const crookedOrder = baseTeeth.filter(isCrookedTooth).map((x) => x.fdi);

    return baseTeeth.map((t) => {
      const next = {
        ...t,
        alignment: { ...(t.alignment || ZERO_ALIGN) },
        caries_scale: 1,
        sim_emerge: 1,
      };

      // Fase 1 (8% -> 46%): Difuminación y encogimiento suave de caries (pieza a pieza)
      if (simCaries && isCariousTooth(t)) {
        const idx = Math.max(0, cariesOrder.indexOf(t.fdi));
        const stagger = Math.min(0.12, idx * 0.035);
        const heal = smoothstep(0.08 + stagger, 0.38 + stagger, p);
        next.caries_scale = 1 - heal;
        if (heal >= 0.98) {
          next.status = 'healthy';
          next.cavity_surface = null;
          next.cavity_uv = null;
          next.caries_scale = 0;
          next.diagnosis = 'Proyección 3D: Lesión cariosa eliminada y restaurada con resina de alta estética.';
        }
      }

      // Fase 2 (16% -> 88%): Alineación ortodóntica fluida y progresiva (estilo ClinCheck)
      if (simOrthodontics && next.present !== false && isCrookedTooth(t)) {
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

      // Fase 3 (52% -> 98%): Emersión suave de implantes/coronas desde la encía (sin tocar cordales)
      if (simImplants && isMissingClinicalTooth(t)) {
        const idx = Math.max(0, missingOrder.indexOf(t.fdi));
        const stagger = Math.min(0.16, idx * 0.06);
        const emergeT = smoothstep(0.52 + stagger, 0.84 + stagger, p);
        if (emergeT > 0.02) {
          next.present = true;
          next.status = 'healthy';
          next.alignment = { ...ZERO_ALIGN };
          next.sim_emerge = emergeT;
          next.diagnosis = 'Proyección 3D: Pieza rehabilitada mediante implante y corona estética.';
        }
      }

      return next;
    });
  }, [baseTeeth, progress, simOrthodontics, simCaries, simImplants]);

  const applyPreset = (mode) => {
    if (mode === 'before') {
      animateToProgress(0, 2200, false);
    } else if (mode === 'ortho') {
      setSimOrthodontics(true);
      setSimCaries(false);
      setSimImplants(false);
      animateToProgress(100, 2600, false);
    } else {
      setSimOrthodontics(true);
      setSimCaries(true);
      setSimImplants(true);
      animateToProgress(100, 3400, false);
    }
  };

  const handleGenerateAiPitch = async () => {
    if (!selectedPatientId) return;
    setLoadingPitch(true);
    try {
      const summaryLines = stats.transformedList.map((i) => `#${i.fdi}: ${i.before} -> ${i.after}`);
      const res = await clinicalApi.runMultidisciplinaryAdvisor({
        patient_id: Number(selectedPatientId),
        specialty_focus: 'Ortodoncia y Rehabilitación Estética',
        clinical_question: `Redacta una explicación cálida y clara (3 frases) para mostrarle al paciente su Simulación de Sonrisa Final 3D: alineación de ${stats.crookedCount} pieza(s), restauración de ${stats.cariousCount} carie(s) y rehabilitación de ${stats.missingCount} ausencia(s), elevando su salud bucal de ${stats.currentScore}/100 a ${stats.simulatedScore}/100.`,
        planned_procedures: summaryLines,
      });
      setAiPitch(res?.data?.direct_answer || res?.data?.patient_explanation || '');
    } catch {
      setAiPitch(
        `Con este tratamiento integral proyectamos alinear ${stats.crookedCount} pieza(s), restaurar ${stats.cariousCount} lesión(es) cariosa(s) y rehabilitar ${stats.missingCount} ausencia(s), elevando tu índice de salud bucal de ${stats.currentScore}/100 a ${stats.simulatedScore}/100.`
      );
    } finally {
      setLoadingPitch(false);
    }
  };

  const pctDisplay = Math.round(progress);
  const stageLabel =
    pctDisplay === 0
      ? 'Estado Actual (Escáner 3D)'
      : pctDisplay < 42 && simCaries
        ? `Fase 1 · Restaurando caries (${pctDisplay}%)`
        : pctDisplay < 72 && simOrthodontics
          ? `Fase 2 · Alineación ortodóntica (${pctDisplay}%)`
          : pctDisplay < 100
            ? `Fase 3 · Rehabilitación final (${pctDisplay}%)`
            : simOrthodontics && simCaries && simImplants
              ? 'Sonrisa Final Completa (100%)'
              : simOrthodontics && !simCaries && !simImplants
                ? 'Proyección Solo Ortodoncia (100%)'
                : 'Simulación Personalizada (100%)';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Cabecera y selector de paciente */}
      <div className="higea-card" style={{ padding: '1.25rem 1.35rem', display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.9rem' }}>
          <div>
            <span style={{ fontSize: '0.72rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#0D9488' }}>
              Simulador Ortodóntico y Estético 3D · Antes vs. Después
            </span>
            <h2 style={{ margin: '0.15rem 0 0', fontFamily: 'var(--font-display)', fontWeight: 400, fontSize: '1.25rem', color: '#0F172A' }}>
              Simulación de Sonrisa Final
            </h2>
            <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: '#64748B' }}>
              Previsualiza en tiempo real cómo quedará la sonrisa del paciente al finalizar ortodoncia, restauraciones y rehabilitación de ausencias.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.6rem' }}>
            <select
              aria-label="Paciente para simulación de sonrisa final"
              className="higea-input"
              style={{
                width: 'auto',
                minWidth: '250px',
                padding: '0.54rem 0.85rem',
                fontSize: '0.84rem',
                borderColor: hasPatient ? 'rgba(13, 148, 136, 0.45)' : 'rgba(245, 158, 11, 0.7)',
                backgroundColor: hasPatient ? '#FFFFFF' : 'rgba(245, 158, 11, 0.06)',
                fontWeight: hasPatient ? 600 : 500,
              }}
              value={selectedPatientId || ''}
              onChange={(e) => onSelectPatient?.(e.target.value ? Number(e.target.value) : '')}
            >
              <option value="">— Selecciona un paciente primero —</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.user?.full_name} ({p.medical_record_number})
                </option>
              ))}
            </select>

            {onOpenScanner3D && (
              <button
                type="button"
                onClick={onOpenScanner3D}
                className="btn-ghost-light"
                style={{ padding: '0.52rem 0.85rem', fontSize: '0.8rem' }}
              >
                <ScanSearch size={14} /> Escáner 3D
              </button>
            )}
            {onOpenTreatmentPlan && (
              <button
                type="button"
                onClick={onOpenTreatmentPlan}
                className="btn-primary"
                style={{ padding: '0.52rem 0.95rem', fontSize: '0.8rem' }}
              >
                <Calculator size={14} /> Ver Plan y Costos
              </button>
            )}
          </div>
        </div>

        {/* Alerta de paciente sin seleccionar o sin escaneo previo */}
        {!hasPatient ? (
          <div
            style={{
              padding: '0.85rem 1rem',
              borderRadius: '13px',
              backgroundColor: 'rgba(245, 158, 11, 0.1)',
              border: '1px solid rgba(245, 158, 11, 0.35)',
              color: '#92400E',
              display: 'flex',
              alignItems: 'center',
              gap: '0.6rem',
              fontSize: '0.83rem',
            }}
          >
            <UserCheck size={17} style={{ flexShrink: 0 }} />
            <span>
              <strong>Selecciona un paciente</strong> para cargar su modelo 3D real y simular el resultado final de su sonrisa.
            </span>
          </div>
        ) : !hasSavedRecord && !loadingRecord ? (
          <div
            style={{
              padding: '0.85rem 1rem',
              borderRadius: '13px',
              backgroundColor: 'rgba(13, 148, 136, 0.08)',
              border: '1px solid rgba(13, 148, 136, 0.25)',
              color: '#0F766E',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.6rem',
              fontSize: '0.82rem',
            }}
          >
            <span>
              {selectedPatientName || 'Este paciente'} aún no tiene un escaneo 3D guardado en MySQL. Sube sus fotos o PDF en el Escáner 3D para simular su caso real.
            </span>
            {onOpenScanner3D && (
              <button type="button" onClick={onOpenScanner3D} className="btn-primary" style={{ padding: '0.42rem 0.85rem', fontSize: '0.76rem' }}>
                Ir al Escáner 3D <ArrowRight size={13} />
              </button>
            )}
          </div>
        ) : null}

        {/* Barra de controles interactivos de simulación */}
        <div
          style={{
            padding: '0.95rem 1.05rem',
            borderRadius: '15px',
            backgroundColor: '#F8FAFC',
            border: '1px solid rgba(15, 23, 42, 0.08)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.6rem' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
              <button
                type="button"
                onClick={() => applyPreset('before')}
                className={pctDisplay === 0 ? 'btn-primary' : 'btn-ghost-light'}
                style={{ padding: '0.44rem 0.9rem', borderRadius: '10px', fontSize: '0.78rem' }}
              >
                Estado Actual (0%)
              </button>
              <button
                type="button"
                onClick={() => applyPreset('ortho')}
                className={pctDisplay === 100 && simOrthodontics && !simCaries && !simImplants ? 'btn-primary' : 'btn-ghost-light'}
                style={{ padding: '0.44rem 0.9rem', borderRadius: '10px', fontSize: '0.78rem' }}
              >
                Solo Ortodoncia
              </button>
              <button
                type="button"
                onClick={() => applyPreset('full')}
                className={pctDisplay === 100 && simOrthodontics && simCaries && simImplants ? 'btn-primary' : 'btn-ghost-light'}
                style={{ padding: '0.44rem 0.9rem', borderRadius: '10px', fontSize: '0.78rem' }}
              >
                <Smile size={13} />
                Sonrisa Final Completa
              </button>
            </div>

            <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
              <button
                type="button"
                onClick={togglePlay}
                className="btn-primary"
                style={{ padding: '0.44rem 0.92rem', fontSize: '0.78rem' }}
              >
                {isPlaying ? <Pause size={13} /> : <Play size={13} />}
                {isPlaying ? 'Pausar animación' : 'Reproducir Antes → Después'}
              </button>
              <button
                type="button"
                onClick={() => animateToProgress(0, 1800, false)}
                className="btn-ghost-light"
                title="Volver suavemente a Estado Actual"
                style={{ padding: '0.44rem 0.65rem', fontSize: '0.78rem' }}
              >
                <RotateCcw size={14} />
              </button>
            </div>
          </div>

          {/* Slider continuo */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569', minWidth: '88px' }}>Antes (0%)</span>
            <input
              type="range"
              min={0}
              max={100}
              step={0.5}
              value={progress}
              onChange={(e) => {
                stopAnimation();
                setProgress(Number(e.target.value));
              }}
              aria-label="Progreso de simulación de sonrisa final"
              style={{ flex: '1 1 220px', accentColor: '#0D9488', cursor: 'pointer' }}
            />
            <span className="higea-tabular" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0D9488', minWidth: '215px', textAlign: 'right' }}>
              {stageLabel}
            </span>
          </div>

          {/* Capas independientes */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.9rem', alignItems: 'center', paddingTop: '0.35rem', borderTop: '1px solid rgba(15, 23, 42, 0.06)', fontSize: '0.78rem', color: '#334155' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, color: '#64748B' }}>
              <SlidersHorizontal size={13} /> Capas a simular:
            </span>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={simOrthodontics} onChange={(e) => setSimOrthodontics(e.target.checked)} style={{ accentColor: '#0D9488' }} />
              Alineación ortodóntica ({stats.crookedCount})
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={simCaries} onChange={(e) => setSimCaries(e.target.checked)} style={{ accentColor: '#0D9488' }} />
              Restauración de caries ({stats.cariousCount})
            </label>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer' }}>
              <input type="checkbox" checked={simImplants} onChange={(e) => setSimImplants(e.target.checked)} style={{ accentColor: '#0D9488' }} />
              Implantes / coronas en ausencias ({stats.missingCount})
            </label>
          </div>
        </div>
      </div>

      {/* Visor 3D + Panel Comparativo Antes vs. Después */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(330px, 1fr))', gap: '1.2rem', alignItems: 'start' }}>
        {/* Visor 3D en Estudio Clínico Estilizado (máximo contraste para esmalte blanco) */}
        <div
          style={{
            gridColumn: 'span 2',
            minWidth: 0,
            position: 'relative',
            overflow: 'hidden',
            borderRadius: '22px',
            padding: '1.15rem 1.25rem 1rem',
            background:
              'radial-gradient(circle at 50% 42%, #1E3D44 0%, #10252C 58%, #0A171D 100%)',
            border: '1px solid rgba(20, 184, 166, 0.28)',
            boxShadow: '0 22px 46px -24px rgba(15, 23, 42, 0.45)',
          }}
        >
          {/* Cuadrícula ortodóntica sutil de fondo */}
          <div
            aria-hidden="true"
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage:
                'linear-gradient(rgba(94, 234, 212, 0.045) 1px, transparent 1px), linear-gradient(90deg, rgba(94, 234, 212, 0.045) 1px, transparent 1px)',
              backgroundSize: '34px 34px',
              maskImage: 'radial-gradient(circle at 50% 50%, black 45%, transparent 95%)',
              WebkitMaskImage: 'radial-gradient(circle at 50% 50%, black 45%, transparent 95%)',
              pointerEvents: 'none',
            }}
          />

          {/* Cabecera del estudio 3D con vistas rápidas */}
          <div style={{ position: 'relative', zIndex: 2, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.65rem', marginBottom: '0.4rem' }}>
            <div>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.14em', textTransform: 'uppercase', color: '#5EEAD4' }}>
                ESTUDIO ORTODÓNTICO 3D · {stageLabel}
              </div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(204, 251, 241, 0.72)', marginTop: '0.1rem' }}>
                Arrastra para rotar 360° · Haz clic en cualquier diente para inspeccionarlo
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
              {[
                { id: 'front', label: 'Frontal' },
                { id: 'upper', label: 'Superior' },
                { id: 'lower', label: 'Inferior' },
                { id: 'profile', label: 'Perfil' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewPreset(v.id)}
                  style={{
                    padding: '0.32rem 0.72rem',
                    borderRadius: '999px',
                    fontSize: '0.73rem',
                    fontWeight: 600,
                    border: viewPreset === v.id ? '1px solid #5EEAD4' : '1px solid rgba(255, 255, 255, 0.14)',
                    backgroundColor: viewPreset === v.id ? 'rgba(20, 184, 166, 0.28)' : 'rgba(255, 255, 255, 0.05)',
                    color: viewPreset === v.id ? '#FFFFFF' : 'rgba(226, 242, 242, 0.8)',
                  }}
                >
                  {v.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setOpenBite((prev) => !prev)}
                style={{
                  padding: '0.32rem 0.78rem',
                  borderRadius: '999px',
                  fontSize: '0.73rem',
                  fontWeight: 600,
                  border: '1px solid rgba(94, 234, 212, 0.4)',
                  backgroundColor: openBite ? 'rgba(20, 184, 166, 0.22)' : 'rgba(255, 255, 255, 0.06)',
                  color: '#99F6E4',
                }}
              >
                {openBite ? 'Cerrar mordida' : 'Abrir mordida'}
              </button>
            </div>
          </div>

          <div style={{ position: 'relative', zIndex: 2 }}>
            <DentalArch3DCanvas
              teeth={simulatedTeeth}
              selectedFdi={selectedFdi}
              onSelectFdi={(fdi) => setSelectedFdi((prev) => (fdi == null || prev === fdi ? null : fdi))}
              allowClearSelection
              viewPreset={viewPreset}
              openBite={openBite}
              scanning={loadingRecord}
              oralHealthScore={stats.simulatedScore}
            />
          </div>

          {/* Pie del estudio con barra de progreso sutil */}
          <div
            style={{
              position: 'relative',
              zIndex: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              paddingTop: '0.55rem',
              borderTop: '1px solid rgba(94, 234, 212, 0.14)',
              fontSize: '0.73rem',
              color: 'rgba(204, 251, 241, 0.82)',
            }}
          >
            <span>Contraste clínico optimizado para visualización de esmalte y alineación</span>
            <span className="higea-tabular" style={{ fontWeight: 700, color: '#5EEAD4' }}>
              Salud Bucal: {stats.simulatedScore}/100
            </span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Tarjeta Antes vs Después (Blanco limpio con acento Teal Higea) */}
          <div
            className="higea-card"
            style={{
              position: 'relative',
              overflow: 'hidden',
              borderRadius: '20px',
              padding: '1.25rem',
              backgroundColor: 'rgba(255, 255, 255, 0.94)',
              color: '#0F172A',
              border: '1px solid rgba(13, 148, 136, 0.22)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.85rem',
            }}
          >
            <div
              aria-hidden="true"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                height: '4px',
                background: 'linear-gradient(90deg, #0D9488 0%, #14B8A6 60%, #5EEAD4 100%)',
              }}
            />
            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0D9488', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
              Proyección Antes vs. Después
            </div>

            <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '0.5rem' }}>
              <div>
                <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Salud Bucal Actual</div>
                <div className="higea-tabular" style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '1.55rem', color: '#D97706' }}>
                  {stats.currentScore}/100
                </div>
              </div>
              <ArrowRight size={20} color="#0D9488" />
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Proyectada ({pctDisplay}%)</div>
                <div className="higea-tabular" style={{ fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '1.75rem', color: '#0D9488' }}>
                  {stats.simulatedScore}/100
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
              <div style={{ padding: '0.6rem', borderRadius: '12px', backgroundColor: '#F5FBFA', border: '1px solid rgba(13, 148, 136, 0.14)', textAlign: 'center' }}>
                <div className="higea-tabular" style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0F172A' }}>{simOrthodontics ? stats.crookedCount : 0}</div>
                <div style={{ fontSize: '0.67rem', color: '#0F766E', fontWeight: 600 }}>Alineadas</div>
              </div>
              <div style={{ padding: '0.6rem', borderRadius: '12px', backgroundColor: '#F5FBFA', border: '1px solid rgba(13, 148, 136, 0.14)', textAlign: 'center' }}>
                <div className="higea-tabular" style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0F172A' }}>{simCaries ? stats.cariousCount : 0}</div>
                <div style={{ fontSize: '0.67rem', color: '#0F766E', fontWeight: 600 }}>Caries sanas</div>
              </div>
              <div style={{ padding: '0.6rem', borderRadius: '12px', backgroundColor: '#F5FBFA', border: '1px solid rgba(13, 148, 136, 0.14)', textAlign: 'center' }}>
                <div className="higea-tabular" style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0F172A' }}>{simImplants ? stats.missingCount : 0}</div>
                <div style={{ fontSize: '0.67rem', color: '#0F766E', fontWeight: 600 }}>Rehabilitadas</div>
              </div>
            </div>

            {selectedPatient?.allergies && !/^ningun/i.test(selectedPatient.allergies.trim()) && (
              <div style={{ fontSize: '0.74rem', color: '#B91C1C', display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.5rem 0.7rem', borderRadius: '10px', backgroundColor: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.24)' }}>
                <ShieldAlert size={14} style={{ flexShrink: 0 }} />
                <span>Alergia registrada: <strong>{selectedPatient.allergies}</strong></span>
              </div>
            )}

            <button
              type="button"
              disabled={!hasPatient || loadingPitch}
              onClick={handleGenerateAiPitch}
              className="btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '0.62rem 0.9rem', fontSize: '0.8rem' }}
            >
              <Sparkles size={14} />
              {loadingPitch ? 'Redactando explicación con IA...' : 'Explicación para el Paciente con IA'}
            </button>

            {aiPitch && (
              <div style={{ padding: '0.8rem', borderRadius: '12px', backgroundColor: '#F8FAFC', border: '1px solid rgba(13, 148, 136, 0.14)', fontSize: '0.8rem', color: '#334155', lineHeight: 1.55 }}>
                {aiPitch}
              </div>
            )}
          </div>

          {/* Lista de cambios pieza por pieza */}
          <div className="higea-card" style={{ padding: '1.15rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <strong style={{ fontSize: '0.9rem', color: '#0F172A' }}>
              Cambios Proyectados por Pieza ({stats.transformedList.length})
            </strong>

            {stats.transformedList.length === 0 ? (
              <p style={{ margin: 0, fontSize: '0.8rem', color: '#64748B', lineHeight: 1.5 }}>
                {hasSavedRecord
                  ? 'Activa alguna capa de simulación o el paciente ya presenta una dentición alineada y sana.'
                  : 'Selecciona un paciente con escaneo 3D guardado para ver el desglose de cada pieza.'}
              </p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '300px', overflowY: 'auto' }}>
                {stats.transformedList.map((item, idx) => (
                  <button
                    key={`${item.fdi}-${item.kind}-${idx}`}
                    type="button"
                    onClick={() => setSelectedFdi((prev) => (prev === item.fdi ? null : item.fdi))}
                    style={{
                      textAlign: 'left',
                      padding: '0.65rem 0.78rem',
                      borderRadius: '12px',
                      backgroundColor: selectedFdi === item.fdi ? 'rgba(13, 148, 136, 0.09)' : '#F8FAFC',
                      border: selectedFdi === item.fdi ? '1px solid #0D9488' : '1px solid rgba(15, 23, 42, 0.07)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.15rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8rem' }}>
                      <strong style={{ color: '#0F172A' }}>Pieza #{item.fdi}</strong>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.71rem', fontWeight: 600, color: '#0D9488' }}>
                        <CheckCircle2 size={12} /> {item.after}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.72rem', color: '#64748B' }}>Antes: {item.before}</div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
