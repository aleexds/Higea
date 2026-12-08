import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RotateCw, Layers, ScanLine, Eye, Crosshair, Maximize2, X, Loader2 } from 'lucide-react';
import {
  createMicroTexture,
  createMaterials,
  buildRealisticThorax,
  buildRealisticSpine,
  buildRealisticKnee,
  buildRealisticSinuses,
  buildRealisticAbdomenKub,
  buildRealisticAbdomenOrgans,
  buildRealisticDoppler,
  buildRealisticForearm,
  buildRealisticHumerus,
  buildRealisticAnkle,
} from './anatomyBuilders3D';
import { buildRealGlbAnatomyScene } from './realAnatomyGlbEngine';

const CAMERA_PRESETS = {
  frontal: { yaw: 0, pitch: 0.08, dist: 5.0 },
  lateral: { yaw: Math.PI * 0.46, pitch: 0.06, dist: 5.1 },
  superior: { yaw: 0.14, pitch: 0.88, dist: 5.3 },
};

export default function MedicalImaging3DCanvas({
  mode = 'xray_thorax',
  region = 'Abdomen Completo',
  title = 'Simulación Anatómica 3D',
  subtitle = 'Arrastra para rotar 360° · Rueda para zoom · Clic en cualquier estructura para inspeccionar',
  kvp = 115,
  inverted = false,
  vps = 52,
  vfd = 21,
  ir = 0.6,
  referenceImageUrl = null,
  referenceLabel = 'Placa / Ecografía PDF',
  aiBlueprint = null,
  aiAnalyzing = false,
  height = 400,
  compact = false,
}) {
  const rawMode = aiBlueprint?.anatomy_mode || mode;
  const effectiveMode = rawMode === 'ultrasound_obstetric' ? 'ultrasound_general' : rawMode;
  const pathology = aiBlueprint?.pathology || null;

  return (
    <RealMedical3DViewport
      effectiveMode={effectiveMode}
      region={region}
      title={title}
      subtitle={subtitle}
      kvp={kvp}
      inverted={inverted}
      vps={vps}
      vfd={vfd}
      ir={ir}
      referenceImageUrl={referenceImageUrl}
      referenceLabel={referenceLabel}
      aiBlueprint={aiBlueprint}
      pathology={pathology}
      aiAnalyzing={aiAnalyzing}
      height={height}
      compact={compact}
    />
  );
}

function RealMedical3DViewport({
  effectiveMode,
  region,
  title,
  subtitle,
  kvp,
  inverted,
  vps,
  vfd,
  ir,
  referenceImageUrl,
  referenceLabel,
  aiBlueprint,
  pathology,
  aiAnalyzing,
  height,
  compact,
}) {
  const mountRef = useRef(null);
  const [xrayMode, setXrayMode] = useState(false);
  const [scanPlaneOn, setScanPlaneOn] = useState(false);
  const [autoRotate, setAutoRotate] = useState(true);
  const [cameraPreset, setCameraPreset] = useState('frontal');
  const [selectedHotspot, setSelectedHotspot] = useState(null);
  const [loadingGlb, setLoadingGlb] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const controlsRef = useRef({
    yaw: CAMERA_PRESETS.frontal.yaw,
    pitch: CAMERA_PRESETS.frontal.pitch,
    dist: CAMERA_PRESETS.frontal.dist,
    targetYaw: CAMERA_PRESETS.frontal.yaw,
    targetPitch: CAMERA_PRESETS.frontal.pitch,
    targetDist: CAMERA_PRESETS.frontal.dist,
    dragging: false,
    lastX: 0,
    lastY: 0,
  });

  const autoRotateRef = useRef(autoRotate);
  const scanPlaneRef = useRef(scanPlaneOn);
  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);
  useEffect(() => {
    scanPlaneRef.current = scanPlaneOn;
  }, [scanPlaneOn]);

  // Normalizar yaw al ángulo equivalente más cercano para evitar vueltas completas innecesarias
  const snapYawNear = (target) => {
    const c = controlsRef.current;
    const TWO_PI = Math.PI * 2;
    let diff = ((c.yaw - target) % TWO_PI + TWO_PI) % TWO_PI;
    if (diff > Math.PI) diff -= TWO_PI;
    c.yaw = target + diff;
    c.targetYaw = target;
  };

  // Orientar automáticamente la cámara a vista oblicua-lateral en compresión vertebral para ver la cuña anterior al instante
  useEffect(() => {
    if (effectiveMode === 'xray_spine' && pathology?.has_pathology) {
      setCameraPreset('lateral');
      snapYawNear(Math.PI * 0.36);
      controlsRef.current.targetPitch = 0.08;
      controlsRef.current.targetDist = 5.0;
    } else {
      setCameraPreset('frontal');
      snapYawNear(CAMERA_PRESETS.frontal.yaw);
      controlsRef.current.targetPitch = CAMERA_PRESETS.frontal.pitch;
      controlsRef.current.targetDist = CAMERA_PRESETS.frontal.dist;
    }
  }, [effectiveMode, pathology?.has_pathology, pathology?.vertebra_level]);

  const applyPreset = (key) => {
    const p = CAMERA_PRESETS[key];
    if (!p) return;
    setCameraPreset(key);
    snapYawNear(p.yaw);
    controlsRef.current.targetPitch = p.pitch;
    controlsRef.current.targetDist = p.dist;
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    let cancelled = false;
    const width = container.clientWidth || 560;
    const h = container.clientHeight || height;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, width / h, 0.1, 100);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

    // Estudio de iluminación hospitalaria de 3 puntos
    const keyLight = new THREE.DirectionalLight(0xf8fafc, 1.9);
    keyLight.position.set(4.5, 5.5, 6);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xbfdbfe, 0.95);
    fillLight.position.set(-5, 2, 3.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0x2dd4bf, 1.25);
    rimLight.position.set(-3, 2.5, -5.5);
    scene.add(rimLight);

    const ambient = new THREE.AmbientLight(0x94a3b8, 0.55);
    scene.add(ambient);

    const grid = new THREE.GridHelper(6.2, 20, 0x0d9488, 0x162436);
    grid.position.y = -2.0;
    grid.material.opacity = 0.24;
    grid.material.transparent = true;
    scene.add(grid);

    const scanPlane = new THREE.Mesh(
      new THREE.RingGeometry(0.15, 1.9, 56),
      new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    scanPlane.rotation.x = Math.PI / 2;
    scene.add(scanPlane);

    const boneBump = createMicroTexture('bone');
    const tissueBump = createMicroTexture('tissue');
    const kvpFactor = Math.max(0.78, Math.min(1.35, (Number(kvp) || 110) / 110));

    const anatomyRoot = new THREE.Group();
    scene.add(anatomyRoot);

    let extras = { hotspots: [], pulses: [] };

    const buildProceduralFallback = () => {
      const mats = createMaterials({ xrayMode, kvpFactor, inverted, boneBump, tissueBump });
      if (effectiveMode === 'xray_forearm' || effectiveMode === 'xray_hand') {
        return buildRealisticForearm(anatomyRoot, mats, { pathology });
      }
      if (effectiveMode === 'xray_humerus') return buildRealisticHumerus(anatomyRoot, mats, { pathology });
      if (effectiveMode === 'xray_ankle' || effectiveMode === 'xray_leg') return buildRealisticAnkle(anatomyRoot, mats, { pathology });
      if (effectiveMode === 'xray_spine') return buildRealisticSpine(anatomyRoot, mats);
      if (effectiveMode === 'xray_limb') return buildRealisticKnee(anatomyRoot, mats);
      if (effectiveMode === 'xray_sinus') return buildRealisticSinuses(anatomyRoot, mats);
      if (effectiveMode === 'xray_abdomen') return buildRealisticAbdomenKub(anatomyRoot, mats);
      if (effectiveMode === 'ultrasound_general' || effectiveMode === 'ct_abdomen') {
        return buildRealisticAbdomenOrgans(anatomyRoot, mats, {
          region,
          isCt: effectiveMode === 'ct_abdomen',
        });
      }
      return buildRealisticThorax(anatomyRoot, mats);
    };

    if (effectiveMode === 'ultrasound_doppler') {
      extras = buildRealisticDoppler(anatomyRoot, { vps, vfd, ir, pathology });
      setLoadingGlb(false);
    } else {
      setLoadingGlb(true);
      buildRealGlbAnatomyScene(anatomyRoot, {
        mode: effectiveMode,
        region,
        xrayMode,
        kvpFactor,
        inverted,
        pathology,
      })
        .then((res) => {
          if (cancelled) return;
          if (res) {
            extras = res;
          } else {
            extras = buildProceduralFallback();
          }
          setLoadingGlb(false);
        })
        .catch(() => {
          if (cancelled) return;
          extras = buildProceduralFallback();
          setLoadingGlb(false);
        });
    }

    // Raycaster para inspección anatómica por clic
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e) => {
      controlsRef.current.dragging = true;
      controlsRef.current.lastX = e.clientX;
      controlsRef.current.lastY = e.clientY;
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e) => {
      if (!controlsRef.current.dragging) return;
      const dx = e.clientX - controlsRef.current.lastX;
      const dy = e.clientY - controlsRef.current.lastY;
      controlsRef.current.lastX = e.clientX;
      controlsRef.current.lastY = e.clientY;
      controlsRef.current.targetYaw -= dx * 0.008;
      controlsRef.current.targetPitch = Math.max(
        -1.15,
        Math.min(1.15, controlsRef.current.targetPitch + dy * 0.007)
      );
    };
    const onPointerUp = (e) => {
      controlsRef.current.dragging = false;
      const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (moved < 6 && extras.hotspots?.length) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(extras.hotspots, false);
        if (hits.length > 0) {
          const ud = hits[0].object.userData;
          setSelectedHotspot({ label: ud.label, detail: ud.detail });
        } else {
          setSelectedHotspot(null);
        }
      }
    };
    const onWheel = (e) => {
      e.preventDefault();
      controlsRef.current.targetDist = Math.max(
        2.3,
        Math.min(8.2, controlsRef.current.targetDist + e.deltaY * 0.003)
      );
    };

    const dom = renderer.domElement;
    dom.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });

    const onResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 560;
      const nh = container.clientHeight || height;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    const clock = new THREE.Clock();
    const tangent = new THREE.Vector3();
    const upAxis = new THREE.Vector3(1, 0, 0);

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = clock.getDelta();
      const elapsed = clock.getElapsedTime();

      if (autoRotateRef.current && !controlsRef.current.dragging) {
        controlsRef.current.targetYaw += dt * 0.22;
      }

      const c = controlsRef.current;
      c.yaw += (c.targetYaw - c.yaw) * 0.1;
      c.pitch += (c.targetPitch - c.pitch) * 0.1;
      c.dist += (c.targetDist - c.dist) * 0.1;

      camera.position.set(
        Math.sin(c.yaw) * Math.cos(c.pitch) * c.dist,
        Math.sin(c.pitch) * c.dist,
        Math.cos(c.yaw) * Math.cos(c.pitch) * c.dist
      );
      camera.lookAt(0, 0.02, 0);

      scanPlane.visible = scanPlaneRef.current;
      if (scanPlane.visible) {
        scanPlane.position.y = Math.sin(elapsed * 1.15) * 1.45;
      }

      if (extras.pulses?.length) {
        const s = 1 + Math.sin(elapsed * 4.5) * 0.16;
        extras.pulses.forEach((ring) => ring.scale.setScalar(s));
      }
      if (extras.flowParticles) {
        const cycle = (elapsed * 1.15) % 1;
        const sysWave = 0.65 + 0.65 * Math.max(0, Math.sin(elapsed * 4.4));
        // En AEDF/REDF: pico sistólico agudo seguido de reflujo diastólico negativo (dirección inversa)
        const redfFactor =
          cycle < 0.24
            ? 1.75 * Math.sin((cycle / 0.24) * Math.PI)
            : cycle < 0.4
            ? 0.05
            : -0.48 * Math.sin(((cycle - 0.4) / 0.6) * Math.PI);
        for (const p of extras.flowParticles) {
          const factor = p.hasReversal ? redfFactor : p.pulsatile ? sysWave : 1.0;
          p.t = (p.t + dt * p.speed * factor * p.dir + 1) % 1;
          const pos = p.curve.getPointAt(p.t);
          p.curve.getTangentAt(p.t, tangent);
          p.mesh.position.copy(pos);
          p.mesh.quaternion.setFromUnitVectors(upAxis, tangent);
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      dom.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      boneBump.dispose();
      tissueBump.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, [effectiveMode, region, xrayMode, kvp, inverted, vps, vfd, ir, pathology, height]);

  const activeTitle = aiBlueprint?.anatomy_label
    ? `ANATOMÍA 3D REAL · ${aiBlueprint.anatomy_label.toUpperCase()}`
    : title;

  return (
    <div
      style={{
        position: 'relative',
        borderRadius: '20px',
        overflow: 'hidden',
        background: 'radial-gradient(circle at 50% 34%, #0E2235 0%, #06101B 68%, #030810 100%)',
        border: '1px solid #163048',
        boxShadow: '0 16px 36px rgba(4, 12, 24, 0.24)',
      }}
    >
      {/* Top HUD */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          padding: compact ? '12px 14px 6px' : '16px 20px 8px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
        }}
      >
        <div>
          <div
            style={{
              fontSize: '0.7rem',
              fontWeight: 800,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: '#2DD4BF',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <span>{activeTitle}</span>
            {(aiAnalyzing || loadingGlb) && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '0.66rem',
                  padding: '2px 8px',
                  borderRadius: '999px',
                  background: 'rgba(20, 184, 166, 0.25)',
                  color: '#99F6E4',
                }}
              >
                <Loader2 size={11} className="spin" />
                {aiAnalyzing ? 'Analizando PDF con IA...' : 'Cargando malla anatómica 3D...'}
              </span>
            )}
          </div>
          {!compact && (
            <div style={{ fontSize: '0.76rem', color: '#94A3B8', marginTop: '2px' }}>
              {subtitle}
            </div>
          )}
        </div>

        {/* Camera & Render Pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
          {[
            { id: 'frontal', label: 'Frontal' },
            { id: 'lateral', label: 'Lateral' },
            { id: 'superior', label: 'Superior' },
          ].map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              style={{
                padding: '5px 10px',
                borderRadius: '999px',
                border: cameraPreset === p.id ? '1px solid #14B8A6' : '1px solid rgba(148, 163, 184, 0.25)',
                background: cameraPreset === p.id ? 'rgba(20, 184, 166, 0.22)' : 'rgba(15, 23, 42, 0.55)',
                color: cameraPreset === p.id ? '#5EEAD4' : '#CBD5E1',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {p.label}
            </button>
          ))}

          {effectiveMode !== 'ultrasound_doppler' && (
            <button
              type="button"
              onClick={() => setXrayMode((v) => !v)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '5px 10px',
                borderRadius: '999px',
                border: '1px solid rgba(20, 184, 166, 0.45)',
                background: !xrayMode ? 'rgba(20, 184, 166, 0.22)' : 'rgba(15, 23, 42, 0.55)',
                color: '#5EEAD4',
                fontSize: '0.72rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {xrayMode ? <Layers size={12} /> : <Eye size={12} />}
              {xrayMode ? 'Modo Rayos X' : 'Anatomía Realista'}
            </button>
          )}

          <button
            type="button"
            onClick={() => setScanPlaneOn((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '5px 10px',
              borderRadius: '999px',
              border: '1px solid rgba(148, 163, 184, 0.28)',
              background: scanPlaneOn ? 'rgba(20, 184, 166, 0.18)' : 'rgba(15, 23, 42, 0.55)',
              color: scanPlaneOn ? '#5EEAD4' : '#94A3B8',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <ScanLine size={12} />
            Corte
          </button>

          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '5px 10px',
              borderRadius: '999px',
              border: '1px solid rgba(148, 163, 184, 0.28)',
              background: autoRotate ? 'rgba(20, 184, 166, 0.18)' : 'rgba(15, 23, 42, 0.55)',
              color: autoRotate ? '#5EEAD4' : '#94A3B8',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <RotateCw size={12} />
            360°
          </button>
        </div>
      </div>

      {/* Three.js Canvas Mount */}
      <div
        ref={mountRef}
        style={{
          width: '100%',
          height: `${height}px`,
          cursor: 'grab',
          touchAction: 'none',
        }}
      />

      {/* Selected Structure or AI Pathology Banner */}
      {(selectedHotspot || pathology?.has_pathology) && (
        <div
          style={{
            position: 'absolute',
            left: '16px',
            bottom: '14px',
            zIndex: 3,
            maxWidth: '360px',
            padding: '10px 14px',
            borderRadius: '14px',
            background: 'rgba(10, 20, 34, 0.92)',
            border:
              !selectedHotspot && (pathology?.severity === 'critical' || pathology?.severity === 'high')
                ? '1px solid rgba(244, 63, 94, 0.68)'
                : '1px solid rgba(45, 212, 191, 0.5)',
            backdropFilter: 'blur(10px)',
            color: '#F8FAFC',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '6px',
              fontSize: '0.77rem',
              fontWeight: 800,
              color:
                !selectedHotspot && (pathology?.severity === 'critical' || pathology?.severity === 'high')
                  ? '#FDA4AF'
                  : '#5EEAD4',
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Crosshair size={13} />
              {selectedHotspot ? selectedHotspot.label : pathology.title}
            </span>
            {!selectedHotspot && pathology?.measurements_source && (
              <span
                style={{
                  fontSize: '0.62rem',
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: '999px',
                  background: 'rgba(20, 184, 166, 0.2)',
                  color: '#99F6E4',
                  whiteSpace: 'nowrap',
                }}
              >
                {pathology.measurements_source === 'vision_llm+cv'
                  ? 'Visión IA + Píxeles'
                  : pathology.measurements_source === 'text_llm+cv'
                  ? 'IA + Píxeles CV'
                  : 'Cálculo Píxeles CV'}
              </span>
            )}
          </div>
          <div style={{ fontSize: '0.72rem', color: '#CBD5E1', marginTop: '3px', lineHeight: 1.4 }}>
            {selectedHotspot ? selectedHotspot.detail : pathology.clinical_summary}
          </div>
        </div>
      )}

      {/* Floating Reference PiP Card */}
      {referenceImageUrl && !compact ? (
        <div
          style={{
            position: 'absolute',
            right: '16px',
            bottom: '14px',
            zIndex: 3,
            width: '168px',
            borderRadius: '14px',
            overflow: 'hidden',
            background: 'rgba(6, 14, 24, 0.94)',
            border: '1px solid rgba(45, 212, 191, 0.4)',
            boxShadow: '0 10px 24px rgba(0,0,0,0.45)',
          }}
        >
          <div style={{ position: 'relative', height: '94px', background: '#030810' }}>
            <img
              src={referenceImageUrl}
              alt="Referencia clínica PDF"
              style={{ width: '100%', height: '100%', objectFit: 'contain' }}
            />
            <span
              style={{
                position: 'absolute',
                top: '6px',
                left: '6px',
                fontSize: '0.62rem',
                fontWeight: 800,
                padding: '2px 7px',
                borderRadius: '999px',
                background: 'rgba(10, 20, 34, 0.85)',
                color: '#5EEAD4',
              }}
            >
              REF PDF
            </span>
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              style={{
                position: 'absolute',
                top: '6px',
                right: '6px',
                width: '24px',
                height: '24px',
                borderRadius: '8px',
                border: '1px solid rgba(255,255,255,0.2)',
                background: 'rgba(13, 148, 136, 0.85)',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <Maximize2 size={12} />
            </button>
          </div>
          <div
            style={{
              padding: '6px 9px',
              fontSize: '0.67rem',
              fontWeight: 700,
              color: '#E2E8F0',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {referenceLabel}
          </div>
        </div>
      ) : (
        <div
          style={{
            position: 'absolute',
            right: '14px',
            bottom: '12px',
            zIndex: 2,
            fontSize: '0.68rem',
            fontWeight: 700,
            color: '#5EEAD4',
            background: 'rgba(13, 148, 136, 0.14)',
            border: '1px solid rgba(45, 212, 191, 0.25)',
            padding: '4px 10px',
            borderRadius: '999px',
          }}
        >
          Atlas Anatómico 3D Higea (NIH / BodyParts3D)
        </div>
      )}

      {/* Lightbox */}
      {lightboxOpen && referenceImageUrl && (
        <div
          onClick={() => setLightboxOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(2, 8, 16, 0.88)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              position: 'relative',
              maxWidth: '90vw',
              maxHeight: '88vh',
              background: '#07111E',
              borderRadius: '18px',
              border: '1px solid rgba(45, 212, 191, 0.4)',
              padding: '14px',
            }}
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              style={{
                position: 'absolute',
                top: '10px',
                right: '10px',
                width: '32px',
                height: '32px',
                borderRadius: '10px',
                border: 'none',
                background: '#0D9488',
                color: '#FFFFFF',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
              }}
            >
              <X size={16} />
            </button>
            <img
              src={referenceImageUrl}
              alt="Referencia clínica ampliada"
              style={{ maxWidth: '84vw', maxHeight: '80vh', objectFit: 'contain', borderRadius: '10px' }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
