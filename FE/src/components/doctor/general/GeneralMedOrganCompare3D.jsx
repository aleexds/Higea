import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Loader2, Sparkles, CheckCircle2, Activity, X } from 'lucide-react';

const ORGAN_GLB_CONFIG = {
  cardiovascular: {
    urls: ['/models/realistic-heart.glb'],
    preserveTextures: true,
    baseColor: 0xc83748,
    stressColor: 0xdc2626,
    healthyColor: 0xd94862,
    motion: 'heart',
  },
  respiratory: {
    urls: ['/models/lung.glb', '/models/trachea.glb'],
    baseColor: 0xd68490,
    stressColor: 0x3b82f6,
    healthyColor: 0xe297a2,
    motion: 'lungs',
  },
  gastrointestinal: {
    urls: ['/models/liver.glb', '/models/pancreas.glb'],
    baseColor: 0x8f3a2e,
    stressColor: 0xf59e0b,
    healthyColor: 0x9b4638,
    motion: 'metabolic',
  },
  renal_metabolic: {
    urls: ['/models/kidney-l.glb', '/models/kidney-r.glb'],
    baseColor: 0x9b4536,
    stressColor: 0xf59e0b,
    healthyColor: 0xae5646,
    motion: 'metabolic',
  },
  neurological: {
    urls: ['/models/atlas/brain.glb'],
    baseColor: 0xd9a726,
    stressColor: 0xf43f5e,
    healthyColor: 0xe2b74a,
    motion: 'neural',
  },
  musculoskeletal: {
    urls: ['/models/atlas/disks.glb'],
    baseColor: 0xb8c7d4,
    stressColor: 0xf59e0b,
    healthyColor: 0xcbd5e1,
    motion: 'metabolic',
  },
};

function SingleOrganViewport3D({
  organKey = 'cardiovascular',
  mode = 'patient', // 'patient' | 'natural'
  sim = {},
  title = '',
  badge = '',
  subtitle = '',
  height = 310,
}) {
  const mountRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const simRef = useRef({ organKey, mode, sim });

  useEffect(() => {
    simRef.current = { organKey, mode, sim };
  }, [organKey, mode, sim]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const cfg = ORGAN_GLB_CONFIG[organKey] || ORGAN_GLB_CONFIG.cardiovascular;
    const w = container.clientWidth || 360;
    const h = container.clientHeight || height;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x061922);

    const camera = new THREE.PerspectiveCamera(34, w / h, 0.05, 20);
    camera.position.set(0.25, 0.25, 2.35);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.1;

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.7));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.7);
    keyLight.position.set(2.2, 3.0, 2.6);
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(mode === 'natural' ? 0x2dd4bf : 0xf59e0b, 1.0);
    rimLight.position.set(-2.4, 1.8, -2.0);
    scene.add(rimLight);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.71, 64),
      new THREE.MeshBasicMaterial({
        color: mode === 'natural' ? 0x14b8a6 : (sim?.stress_level || 0) >= 0.35 ? 0xf43f5e : 0xf59e0b,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.68;
    scene.add(ring);

    const organPivot = new THREE.Group();
    scene.add(organPivot);

    const meshes = [];
    const loader = new GLTFLoader();
    let disposed = false;

    setLoading(true);
    Promise.all(
      cfg.urls.map(
        (url) =>
          new Promise((resolve, reject) => {
            loader.load(url, (gltf) => resolve(gltf.scene), undefined, reject);
          })
      )
    )
      .then((scenes) => {
        if (disposed) return;
        const containerGroup = new THREE.Group();
        scenes.forEach((sc) => {
          sc.traverse((child) => {
            if (!child.isMesh) return;
            if (cfg.preserveTextures && child.material) {
              const mat = child.material.clone();
              mat.emissive = new THREE.Color(mode === 'natural' ? 0x0d9488 : cfg.stressColor);
              mat.emissiveIntensity = mode === 'natural' ? 0.03 : 0.08;
              mat.roughness = Math.min(0.45, mat.roughness ?? 0.35);
              mat.needsUpdate = true;
              child.material = mat;
            } else {
              child.material = new THREE.MeshPhysicalMaterial({
                color: mode === 'natural' ? cfg.healthyColor : cfg.baseColor,
                emissive: new THREE.Color(mode === 'natural' ? 0x0d9488 : cfg.stressColor),
                emissiveIntensity: mode === 'natural' ? 0.08 : 0.12,
                roughness: 0.32,
                metalness: 0.04,
                clearcoat: 0.48,
              });
            }
            meshes.push(child);
          });
          containerGroup.add(sc);
        });

        // Centrar y normalizar el órgano real para que ocupe el centro del visor con proporción óptima
        const box = new THREE.Box3().setFromObject(containerGroup);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const maxDim = Math.max(size.x, size.y, size.z, 0.01);
        const normScale = (cfg.preserveTextures ? 1.34 : 1.15) / maxDim;
        containerGroup.scale.setScalar(normScale);
        containerGroup.position.set(-center.x * normScale, -center.y * normScale, -center.z * normScale);
        organPivot.add(containerGroup);
        setLoading(false);
      })
      .catch(() => {
        if (!disposed) setLoading(false);
      });

    const startMs = performance.now();
    let rafId = null;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = (performance.now() - startMs) * 0.001;
      const cur = simRef.current;
      const s = cur.sim || {};
      const isNatural = cur.mode === 'natural';
      const stress = isNatural ? 0 : Math.max(0, Math.min(1, Number(s.stress_level) || 0));

      if (cfg.motion === 'heart') {
        const bpm = THREE.MathUtils.clamp(Number(s.bpm) || (isNatural ? 68 : 78), 45, 175);
        const phase = (t * (bpm / 60)) % 1;
        const sys = Math.exp(-Math.pow((phase - 0.14) / 0.052, 2)) * (isNatural ? 0.095 : 0.11 + stress * 0.07);
        const dia = Math.exp(-Math.pow((phase - 0.31) / 0.075, 2)) * 0.045;
        organPivot.scale.setScalar(1 + sys + dia);
        meshes.forEach((m) => {
          m.material.emissiveIntensity = cfg.preserveTextures
            ? (isNatural ? 0.02 + sys * 0.45 : 0.05 + stress * 0.24 + sys * 1.1)
            : (isNatural ? 0.06 + sys * 1.1 : 0.15 + stress * 0.45 + sys * 2.8);
        });
      } else if (cfg.motion === 'lungs') {
        const rpm = THREE.MathUtils.clamp(Number(s.rpm) || (isNatural ? 14 : 18), 8, 38);
        const depth = isNatural ? 0.062 : Math.max(0.028, 0.055 - stress * 0.025);
        const breath = Math.sin(t * (rpm / 60) * Math.PI * 2) * depth;
        organPivot.scale.set(1 + breath, 1 + breath * 0.55, 1 + breath * 0.9);
        meshes.forEach((m) => {
          m.material.emissiveIntensity = isNatural ? 0.06 + Math.abs(breath) * 1.4 : 0.12 + stress * 0.5 + Math.abs(breath) * 2.4;
        });
      } else {
        const wave = Math.sin(t * (isNatural ? 1.5 : 2.8 + stress * 2.5)) * (isNatural ? 0.015 : 0.025 + stress * 0.02);
        organPivot.scale.setScalar(1 + wave);
        meshes.forEach((m) => {
          m.material.emissiveIntensity = isNatural ? 0.07 : 0.15 + stress * 0.52 + Math.abs(wave) * 3.0;
        });
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 360;
      const nh = container.clientHeight || height;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      if (rafId) cancelAnimationFrame(rafId);
      envTex.dispose();
      pmrem.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, [organKey, mode, height]);

  const isNat = mode === 'natural';
  const pillColor = isNat ? '#5EEAD4' : (sim?.stress_level || 0) >= 0.4 ? '#FDA4AF' : '#FCD34D';
  const pillBg = isNat ? 'rgba(13, 148, 136, 0.34)' : (sim?.stress_level || 0) >= 0.4 ? 'rgba(225, 29, 72, 0.34)' : 'rgba(217, 119, 6, 0.34)';

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: `${height}px`,
        borderRadius: '16px',
        overflow: 'hidden',
        backgroundColor: '#061922',
        border: `1px solid ${isNat ? 'rgba(45, 212, 191, 0.35)' : 'rgba(245, 158, 11, 0.35)'}`,
      }}
    >
      <div ref={mountRef} style={{ width: '100%', height: '100%', cursor: 'grab' }} />
      {loading && (
        <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', color: '#5EEAD4', fontSize: '0.78rem', fontWeight: 600 }}>
          <Loader2 size={16} className="animate-spin" /> Cargando órgano 3D...
        </div>
      )}

      <div style={{ position: 'absolute', top: '0.65rem', left: '0.7rem', right: '0.7rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap', pointerEvents: 'none' }}>
        <span style={{ fontSize: '0.66rem', fontWeight: 800, letterSpacing: '0.07em', color: '#FFFFFF', backgroundColor: 'rgba(6, 25, 34, 0.85)', padding: '0.24rem 0.62rem', borderRadius: '999px', border: '1px solid rgba(255,255,255,0.16)' }}>
          {title}
        </span>
        <span style={{ fontSize: '0.66rem', fontWeight: 700, color: pillColor, backgroundColor: pillBg, padding: '0.22rem 0.6rem', borderRadius: '999px' }}>
          {badge}
        </span>
      </div>

      <div style={{ position: 'absolute', left: '0.7rem', right: '0.7rem', bottom: '0.65rem', padding: '0.48rem 0.72rem', borderRadius: '10px', backgroundColor: 'rgba(6, 25, 34, 0.86)', border: '1px solid rgba(94, 234, 212, 0.16)', fontSize: '0.72rem', color: '#E2E8F0', lineHeight: 1.4, pointerEvents: 'none' }}>
        {subtitle}
      </div>
    </div>
  );
}

/**
 * Comparador Fisiológico 3D Lado a Lado:
 * Contrasta el órgano 3D del paciente (animado con sus signos vitales reales) frente al mismo órgano 3D
 * en su acción fisiológica natural óptima calculada por DeepSeek IA según edad y sexo.
 */
export default function GeneralMedOrganCompare3D({ comparison, onClose }) {
  if (!comparison) return null;

  const pSim = comparison.patient_sim || {};
  const nSim = comparison.natural_sim || {};

  return (
    <div
      className="higea-card"
      style={{
        padding: '1.25rem 1.35rem',
        borderColor: 'rgba(13, 148, 136, 0.34)',
        display: 'flex',
        flexDirection: 'column',
        gap: '1rem',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.65rem' }}>
        <div>
          <span style={{ fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#0D9488', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <Sparkles size={13} /> Comparador Fisiológico 3D con IA ({comparison.ai_model || 'DeepSeek'})
          </span>
          <h3 style={{ margin: '0.18rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.12rem', fontWeight: 600, color: '#0F172A' }}>
            {comparison.organ_name}: Estado Actual del Paciente vs. Acción Fisiológica Natural
          </h3>
        </div>
        {onClose && (
          <button type="button" onClick={onClose} className="btn-ghost-light" style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}>
            <X size={14} /> Cerrar comparador
          </button>
        )}
      </div>

      {/* Dos visores 3D sincronizados lado a lado */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
        <SingleOrganViewport3D
          organKey={comparison.organ_key}
          mode="patient"
          sim={pSim}
          title="ÓRGANO DEL PACIENTE (ACTUAL)"
          badge={comparison.patient_state_label || 'Estado Actual'}
          subtitle={`FC ${pSim.bpm} lpm · PA ${pSim.systolic_bp}/${pSim.diastolic_bp} mmHg · FR ${pSim.rpm} rpm · SpO2 ${pSim.spo2_pct}% · Glucemia ${pSim.blood_glucose} mg/dL`}
          height={325}
        />
        <SingleOrganViewport3D
          organKey={comparison.organ_key}
          mode="natural"
          sim={nSim}
          title="ÓRGANO NATURAL IDEAL (REFERENCIA IA)"
          badge="Fisiología Óptima"
          subtitle={`FC ${nSim.bpm} lpm · PA ${nSim.systolic_bp}/${nSim.diastolic_bp} mmHg · FR ${nSim.rpm} rpm · SpO2 ${nSim.spo2_pct}% · Glucemia ${nSim.blood_glucose} mg/dL`}
          height={325}
        />
      </div>

      {/* Comparación textual clara de movimiento/acción fisiológica */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.85rem' }}>
        <div style={{ padding: '0.85rem 1rem', borderRadius: '12px', backgroundColor: '#FFFBEB', border: '1px solid rgba(245, 158, 11, 0.3)' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#B45309', marginBottom: '0.25rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <Activity size={14} /> Dinámica Actual del Paciente
          </div>
          <p style={{ margin: 0, fontSize: '0.8rem', color: '#78350F', lineHeight: 1.5 }}>{comparison.patient_motion_summary}</p>
        </div>

        <div style={{ padding: '0.85rem 1rem', borderRadius: '12px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.28)' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0F766E', marginBottom: '0.25rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
            <CheckCircle2 size={14} /> Acción Fisiológica Natural Esperada (IA)
          </div>
          <p style={{ margin: 0, fontSize: '0.8rem', color: '#134E4A', lineHeight: 1.5 }}>{comparison.natural_motion_summary}</p>
        </div>
      </div>

      {Array.isArray(comparison.visual_differences) && comparison.visual_differences.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.38rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#0F172A' }}>Diferencias visuales y fisiológicas detectadas:</div>
          {comparison.visual_differences.map((diff, idx) => (
            <div key={idx} style={{ padding: '0.52rem 0.78rem', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15,23,42,0.08)', fontSize: '0.78rem', color: '#334155' }}>
              {diff}
            </div>
          ))}
        </div>
      )}

      {comparison.clinical_recommendation && (
        <div style={{ padding: '0.72rem 0.92rem', borderRadius: '11px', backgroundColor: '#F4FAF9', border: '1px solid rgba(13,148,136,0.24)', fontSize: '0.8rem', color: '#0F766E', lineHeight: 1.5 }}>
          <strong>Recomendación clínica:</strong> {comparison.clinical_recommendation}
        </div>
      )}
    </div>
  );
}
