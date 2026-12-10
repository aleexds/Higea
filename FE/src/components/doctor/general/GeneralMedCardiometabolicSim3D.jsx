import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  HeartPulse,
  ShieldCheck,
  Sparkles,
  TrendingDown,
  TrendingUp,
  X,
  Clock,
  Loader2,
} from 'lucide-react';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function interpolateScenario(points = [], yearVal = 0) {
  if (!Array.isArray(points) || points.length === 0) {
    return {
      year: yearVal,
      systolic_bp: 120,
      diastolic_bp: 78,
      heart_rate_bpm: 72,
      blood_glucose: 96,
      hba1c_est: 5.3,
      bmi: 24.5,
      cv_risk_pct: 5.0,
      vascular_stiffness: 0.15,
      cardiac_stress: 0.15,
      clinical_note: '',
    };
  }
  const sorted = [...points].sort((a, b) => a.year - b.year);
  if (yearVal <= sorted[0].year) return sorted[0];
  if (yearVal >= sorted[sorted.length - 1].year) return sorted[sorted.length - 1];

  let prev = sorted[0];
  let next = sorted[sorted.length - 1];
  for (let i = 0; i < sorted.length - 1; i += 1) {
    if (yearVal >= sorted[i].year && yearVal <= sorted[i + 1].year) {
      prev = sorted[i];
      next = sorted[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, next.year - prev.year);
  const t = (yearVal - prev.year) / span;
  return {
    year: yearVal,
    systolic_bp: Math.round(lerp(prev.systolic_bp, next.systolic_bp, t)),
    diastolic_bp: Math.round(lerp(prev.diastolic_bp, next.diastolic_bp, t)),
    heart_rate_bpm: Math.round(lerp(prev.heart_rate_bpm, next.heart_rate_bpm, t)),
    blood_glucose: Math.round(lerp(prev.blood_glucose, next.blood_glucose, t)),
    hba1c_est: Number(lerp(prev.hba1c_est, next.hba1c_est, t).toFixed(1)),
    bmi: Number(lerp(prev.bmi, next.bmi, t).toFixed(1)),
    cv_risk_pct: Number(lerp(prev.cv_risk_pct, next.cv_risk_pct, t).toFixed(1)),
    vascular_stiffness: Number(lerp(prev.vascular_stiffness, next.vascular_stiffness, t).toFixed(2)),
    cardiac_stress: Number(lerp(prev.cardiac_stress, next.cardiac_stress, t).toFixed(2)),
    clinical_note: t < 0.5 ? prev.clinical_note : next.clinical_note,
  };
}

/**
 * Visor 3D fotorrealista de Corazón Humano (modelo anatómico ZBrush PBR `/models/realistic-heart.glb`)
 * sincronizado en tiempo real al estrés miocárdico, frecuencia cardíaca y rigidez vascular
 */
function CardioVesselViewport3D({ metrics, mode = 'without' }) {
  const mountRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const metricsRef = useRef(metrics);
  metricsRef.current = metrics;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return undefined;

    const width = el.clientWidth || 340;
    const height = el.clientHeight || 270;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#061922');

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.05, 30);
    camera.position.set(0.18, 0.15, 2.35);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    el.innerHTML = '';
    el.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.05;

    // Iluminación médica de estudio para realzar textura PBR del miocardio y coronarias
    scene.add(new THREE.AmbientLight('#dbeafe', 0.72));
    const keyLight = new THREE.DirectionalLight('#ffffff', 1.65);
    keyLight.position.set(2.4, 3.2, 2.8);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(mode === 'with' ? '#2dd4bf' : '#f97316', 1.05);
    rimLight.position.set(-2.6, 1.6, -2.2);
    scene.add(rimLight);
    const fillLight = new THREE.PointLight('#38bdf8', 0.45, 10);
    fillLight.position.set(0, -1.8, 2.2);
    scene.add(fillLight);

    // Pedestal y onda de pulso hemodinámico
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.71, 64),
      new THREE.MeshBasicMaterial({
        color: mode === 'with' ? '#14B8A6' : '#EF4444',
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.4,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.72;
    scene.add(ring);

    const pulseWaveMat = new THREE.MeshBasicMaterial({
      color: mode === 'with' ? '#14B8A6' : '#EF4444',
      transparent: true,
      opacity: 0.35,
    });
    const pulseWave = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.009, 12, 56), pulseWaveMat);
    pulseWave.rotation.x = Math.PI / 2;
    pulseWave.position.y = -0.72;
    scene.add(pulseWave);

    const heartPivot = new THREE.Group();
    scene.add(heartPivot);

    const meshes = [];
    const loader = new GLTFLoader();
    let disposed = false;

    setLoading(true);
    loader.load(
      '/models/realistic-heart.glb',
      (gltf) => {
        if (disposed) return;
        const model = gltf.scene;
        model.traverse((child) => {
          if (!child.isMesh || !child.material) return;
          const mat = child.material.clone();
          mat.emissive = new THREE.Color(mode === 'with' ? '#0d9488' : '#dc2626');
          mat.emissiveIntensity = mode === 'with' ? 0.02 : 0.06;
          mat.roughness = Math.min(0.42, mat.roughness ?? 0.35);
          mat.needsUpdate = true;
          child.material = mat;
          meshes.push(child);
        });

        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(size.x, size.y, size.z, 0.01);
        const normScale = 1.36 / maxDim;
        model.scale.setScalar(normScale);
        model.position.set(-center.x * normScale, -center.y * normScale, -center.z * normScale);
        heartPivot.add(model);
        setLoading(false);
      },
      undefined,
      () => {
        if (!disposed) setLoading(false);
      }
    );

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const cur = metricsRef.current || {};
      const bpm = Math.max(50, Math.min(140, Number(cur.heart_rate_bpm) || 72));
      const stress = Math.max(0, Math.min(1, Number(cur.cardiac_stress) || 0.15));
      const stiffness = Math.max(0, Math.min(1, Number(cur.vascular_stiffness) || 0.15));

      // Latido doble fisiológico (sístole + diástole)
      const freq = bpm / 60;
      const phase = (t * freq) % 1;
      const lub = Math.exp(-Math.pow((phase - 0.14) / 0.055, 2));
      const dub = 0.52 * Math.exp(-Math.pow((phase - 0.33) / 0.072, 2));
      const beatAmp = 0.055 + stress * 0.065;
      const s = 1 + (lub + dub) * beatAmp;
      // Ligera hipertrofia ventricular en sobrecarga crónica sin intervención
      const hypertrophy = mode === 'without' ? 1 + stress * 0.09 : 1.0;
      heartPivot.scale.set(s * hypertrophy, s * (1 + (mode === 'without' ? stress * 0.05 : 0)), s * hypertrophy);

      meshes.forEach((m) => {
        if (mode === 'without') {
          m.material.emissive.setRGB(0.82, 0.14 + stiffness * 0.25, 0.08);
          m.material.emissiveIntensity = 0.04 + stress * 0.26 + lub * 0.14;
        } else {
          m.material.emissive.setRGB(0.05, 0.45, 0.42);
          m.material.emissiveIntensity = 0.02 + lub * 0.05;
        }
      });

      const waveScale = 0.85 + phase * 0.65;
      pulseWave.scale.set(waveScale, waveScale, 1);
      pulseWaveMat.opacity = Math.max(0, (1 - phase) * (0.28 + stress * 0.28));

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const handleResize = () => {
      if (!el) return;
      const w = el.clientWidth || 340;
      const h = el.clientHeight || 270;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      envTex.dispose();
      pmrem.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, [mode]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '270px' }}>
      <div
        ref={mountRef}
        style={{
          width: '100%',
          height: '100%',
          borderRadius: '14px',
          overflow: 'hidden',
          cursor: 'grab',
          border: mode === 'with' ? '1px solid rgba(20, 184, 166, 0.35)' : '1px solid rgba(239, 68, 68, 0.32)',
        }}
      />
      {loading && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.45rem',
            color: '#99F6E4',
            fontSize: '0.78rem',
            fontWeight: 600,
            pointerEvents: 'none',
          }}
        >
          <Loader2 size={16} className="animate-spin" /> Cargando corazón anatómico 3D...
        </div>
      )}
    </div>
  );
}

export default function GeneralMedCardiometabolicSim3D({ simulation, onClose }) {
  const [horizonYear, setHorizonYear] = useState(5);

  const withoutCur = useMemo(
    () => interpolateScenario(simulation?.without_intervention, horizonYear),
    [simulation, horizonYear]
  );
  const withCur = useMemo(
    () => interpolateScenario(simulation?.with_intervention, horizonYear),
    [simulation, horizonYear]
  );

  if (!simulation) return null;

  const yearLabel = horizonYear === 0 ? 'Hoy (Basal)' : horizonYear === 1 ? 'En 1 año' : `En ${horizonYear} años`;

  return (
    <section
      className="higea-card higea-card-swap"
      style={{
        padding: '1.3rem',
        borderColor: 'rgba(13, 148, 136, 0.32)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1.05rem',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '3.5px',
          background: 'linear-gradient(90deg, #DC2626 0%, #0D9488 55%, #14B8A6 100%)',
        }}
      />

      {/* Cabecera */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.8rem', flexWrap: 'wrap' }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.73rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#0D9488' }}>
            <Sparkles size={14} />
            Simulador Predictivo Cardiometabólico 3D · {simulation.ai_model || 'DeepSeek'}
          </div>
          <h3 style={{ margin: '0.2rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.08rem', fontWeight: 600, color: '#0F172A' }}>
            Proyección Clínica: Hoy vs. 5–10 Años ({simulation.patient_name || 'Paciente'})
          </h3>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.26rem 0.7rem', borderRadius: '999px', backgroundColor: 'rgba(13, 148, 136, 0.12)', color: '#0F766E' }}>
            -{simulation.risk_reduction_pct}% riesgo CV a 10 años
          </span>
          <span style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.26rem 0.7rem', borderRadius: '999px', backgroundColor: '#F0FDF4', color: '#15803D', border: '1px solid rgba(22, 163, 74, 0.25)' }}>
            +{simulation.healthy_years_gained} años saludables est.
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="btn-ghost-light"
              style={{ padding: '0.32rem 0.55rem', fontSize: '0.74rem', borderRadius: '9px' }}
              title="Cerrar simulador"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* Control deslizante temporal */}
      <div
        style={{
          padding: '0.85rem 1rem',
          borderRadius: '13px',
          backgroundColor: '#F8FAFC',
          border: '1px solid rgba(15, 23, 42, 0.08)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.55rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem', fontWeight: 700, color: '#0F172A' }}>
            <Clock size={15} color="#0D9488" />
            Horizonte de simulación: <span style={{ color: '#0D9488' }}>{yearLabel}</span>
          </span>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {[
              { y: 0, lbl: 'Hoy' },
              { y: 1, lbl: '1 año' },
              { y: 5, lbl: '5 años' },
              { y: 10, lbl: '10 años' },
            ].map((btn) => (
              <button
                key={btn.y}
                type="button"
                onClick={() => setHorizonYear(btn.y)}
                className={horizonYear === btn.y ? 'btn-primary' : 'btn-ghost-light'}
                style={{ padding: '0.26rem 0.68rem', fontSize: '0.73rem', borderRadius: '8px' }}
              >
                {btn.lbl}
              </button>
            ))}
          </div>
        </div>
        <input
          type="range"
          min={0}
          max={10}
          step={0.5}
          value={horizonYear}
          onChange={(e) => setHorizonYear(Number(e.target.value))}
          style={{ width: '100%', accentColor: '#0D9488', cursor: 'pointer' }}
        />
      </div>

      {/* Comparador 3D lado a lado */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: '1rem' }}>
        {/* Escenario A: Sin Intervención */}
        <div
          style={{
            padding: '1rem',
            borderRadius: '15px',
            backgroundColor: '#FEF2F2',
            border: '1px solid rgba(239, 68, 68, 0.24)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.38rem', fontSize: '0.84rem', fontWeight: 700, color: '#991B1B' }}>
              <TrendingUp size={15} /> Sin Intervención ({yearLabel})
            </span>
            <span className="higea-tabular" style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.18rem 0.55rem', borderRadius: '999px', backgroundColor: '#DC2626', color: '#FFFFFF' }}>
              Riesgo CV: {withoutCur.cv_risk_pct}%
            </span>
          </div>

          <CardioVesselViewport3D metrics={withoutCur} mode="without" />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.45rem' }}>
            {[
              { lbl: 'Presión Arterial', val: `${withoutCur.systolic_bp}/${withoutCur.diastolic_bp} mmHg` },
              { lbl: 'Frec. Cardíaca', val: `${withoutCur.heart_rate_bpm} lpm` },
              { lbl: 'Glucemia / HbA1c', val: `${withoutCur.blood_glucose} mg/dL · ${withoutCur.hba1c_est}%` },
              { lbl: 'IMC / Rigidez', val: `${withoutCur.bmi} · ${Math.round(withoutCur.vascular_stiffness * 100)}%` },
            ].map((m) => (
              <div key={m.lbl} style={{ padding: '0.48rem 0.62rem', borderRadius: '9px', backgroundColor: '#FFFFFF', border: '1px solid rgba(239, 68, 68, 0.18)' }}>
                <div style={{ fontSize: '0.66rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase' }}>{m.lbl}</div>
                <div className="higea-tabular" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#991B1B' }}>{m.val}</div>
              </div>
            ))}
          </div>

          <p style={{ margin: 0, fontSize: '0.77rem', color: '#7F1D1D', lineHeight: 1.45 }}>
            {withoutCur.clinical_note}
          </p>
        </div>

        {/* Escenario B: Con Tratamiento Integral */}
        <div
          style={{
            padding: '1rem',
            borderRadius: '15px',
            backgroundColor: '#F0FDFA',
            border: '1px solid rgba(13, 148, 136, 0.28)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.38rem', fontSize: '0.84rem', fontWeight: 700, color: '#0F766E' }}>
              <TrendingDown size={15} /> Con Plan Integral Higea ({yearLabel})
            </span>
            <span className="higea-tabular" style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.18rem 0.55rem', borderRadius: '999px', backgroundColor: '#0D9488', color: '#FFFFFF' }}>
              Riesgo CV: {withCur.cv_risk_pct}%
            </span>
          </div>

          <CardioVesselViewport3D metrics={withCur} mode="with" />

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0.45rem' }}>
            {[
              { lbl: 'Presión Arterial', val: `${withCur.systolic_bp}/${withCur.diastolic_bp} mmHg` },
              { lbl: 'Frec. Cardíaca', val: `${withCur.heart_rate_bpm} lpm` },
              { lbl: 'Glucemia / HbA1c', val: `${withCur.blood_glucose} mg/dL · ${withCur.hba1c_est}%` },
              { lbl: 'IMC / Rigidez', val: `${withCur.bmi} · ${Math.round(withCur.vascular_stiffness * 100)}%` },
            ].map((m) => (
              <div key={m.lbl} style={{ padding: '0.48rem 0.62rem', borderRadius: '9px', backgroundColor: '#FFFFFF', border: '1px solid rgba(13, 148, 136, 0.2)' }}>
                <div style={{ fontSize: '0.66rem', fontWeight: 600, color: '#64748B', textTransform: 'uppercase' }}>{m.lbl}</div>
                <div className="higea-tabular" style={{ fontSize: '0.8rem', fontWeight: 700, color: '#0F766E' }}>{m.val}</div>
              </div>
            ))}
          </div>

          <p style={{ margin: 0, fontSize: '0.77rem', color: '#115E59', lineHeight: 1.45 }}>
            {withCur.clinical_note}
          </p>
        </div>
      </div>

      {/* Narrativa ejecutiva IA + Intervenciones clave */}
      <div style={{ padding: '0.9rem 1rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.08)', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.76rem', fontWeight: 700, color: '#0F766E' }}>
          <HeartPulse size={14} /> Interpretación Predictiva IA
        </div>
        <p style={{ margin: 0, fontSize: '0.82rem', color: '#1E293B', lineHeight: 1.55 }}>
          {simulation.executive_narrative}
        </p>
        {Array.isArray(simulation.key_interventions) && simulation.key_interventions.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.48rem' }}>
            {simulation.key_interventions.map((item, idx) => (
              <div
                key={idx}
                style={{
                  padding: '0.52rem 0.7rem',
                  borderRadius: '10px',
                  backgroundColor: '#FFFFFF',
                  border: '1px solid rgba(13, 148, 136, 0.18)',
                  fontSize: '0.76rem',
                  color: '#334155',
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.4rem',
                  lineHeight: 1.4,
                }}
              >
                <ShieldCheck size={14} color="#0D9488" style={{ flexShrink: 0, marginTop: '0.1rem' }} />
                <span>{item}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
