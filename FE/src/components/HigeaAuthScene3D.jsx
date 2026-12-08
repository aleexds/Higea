import { useEffect, useRef } from 'react';
import * as THREE from 'three';

function createSoftGlowTexture() {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(13, 148, 136, 0.85)');
  grad.addColorStop(0.35, 'rgba(20, 184, 166, 0.42)');
  grad.addColorStop(0.7, 'rgba(94, 234, 212, 0.14)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Escenario 3D interactivo a pantalla completa (Three.js WebGL) exclusivo del Portal de Acceso Higea:
 * - Doble hélice molecular luminosa (ala izquierda en profundidad)
 * - Núcleo cristalino orbital Higea con anillos giroscópicos + onda de escaneo biométrico (ala derecha)
 * - Constelación clínica volumétrica con paralaje suave al cursor
 * - Reacción física en tiempo real al cambio Login <-> Registro, fortaleza de contraseña, envío y alertas
 */
export default function HigeaAuthScene3D({
  mode = 'login',
  strengthProgress = 0,
  isSubmitting = false,
  hasError = false,
  pulseTrigger = 0,
}) {
  const mountRef = useRef(null);
  const stateRef = useRef({
    mode,
    strengthProgress,
    isSubmitting,
    hasError,
    pulseTrigger,
  });

  stateRef.current = {
    mode,
    strengthProgress,
    isSubmitting,
    hasError,
    pulseTrigger,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      return undefined;
    }

    const getSize = () => ({
      w: Math.max(container.clientWidth || window.innerWidth, 1),
      h: Math.max(container.clientHeight || window.innerHeight, 1),
    });

    const initial = getSize();
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initial.w, initial.h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0xf2faf8, 0.036);

    const camera = new THREE.PerspectiveCamera(42, initial.w / initial.h, 0.1, 60);
    // Inicia ligeramente alejada para animación cinematográfica de entrada al cargar
    camera.position.set(0, 0.55, 13.8);

    // Iluminación luminosa de estudio clínico claro
    const ambient = new THREE.AmbientLight(0xffffff, 1.35);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(5, 8, 9);
    scene.add(keyLight);

    const tealRim = new THREE.PointLight(0x0d9488, 12, 28, 1.4);
    tealRim.position.set(-5.5, 2.5, 4);
    scene.add(tealRim);

    const coreGlow = new THREE.PointLight(0x14b8a6, 11, 24, 1.5);
    coreGlow.position.set(4.8, -0.8, 3.5);
    scene.add(coreGlow);

    const disposables = [];
    const track = (obj) => {
      disposables.push(obj);
      return obj;
    };

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    // =========================================================================
    // 1. ALA IZQUIERDA: DOBLE HÉLICE MOLECULAR CLÍNICA EN CRISTAL TURQUESA
    // =========================================================================
    const helixGroup = new THREE.Group();
    helixGroup.position.set(-5.3, 0.1, -1.6);
    helixGroup.rotation.z = 0.24;
    worldGroup.add(helixGroup);

    const helixTurns = 2.6;
    const helixHeight = 9.4;
    const helixRadius = 1.15;
    const strandPtsA = [];
    const strandPtsB = [];
    const sampleCount = 72;

    for (let i = 0; i <= sampleCount; i++) {
      const u = i / sampleCount;
      const angle = u * Math.PI * 2 * helixTurns;
      const y = (u - 0.5) * helixHeight;
      strandPtsA.push(new THREE.Vector3(Math.cos(angle) * helixRadius, y, Math.sin(angle) * helixRadius));
      strandPtsB.push(new THREE.Vector3(Math.cos(angle + Math.PI) * helixRadius, y, Math.sin(angle + Math.PI) * helixRadius));
    }

    const curveA = new THREE.CatmullRomCurve3(strandPtsA);
    const curveB = new THREE.CatmullRomCurve3(strandPtsB);

    const strandMatA = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x0d9488,
        emissive: 0x0f766e,
        emissiveIntensity: 0.16,
        roughness: 0.14,
        metalness: 0.08,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.86,
      })
    );
    const strandMatB = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x2dd4bf,
        emissive: 0x14b8a6,
        emissiveIntensity: 0.12,
        roughness: 0.14,
        metalness: 0.06,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.82,
      })
    );

    const tubeGeoA = track(new THREE.TubeGeometry(curveA, 110, 0.068, 12, false));
    const tubeGeoB = track(new THREE.TubeGeometry(curveB, 110, 0.068, 12, false));
    helixGroup.add(new THREE.Mesh(tubeGeoA, strandMatA));
    helixGroup.add(new THREE.Mesh(tubeGeoB, strandMatB));

    // Peldaños luminosos + nodos esféricos de base
    const rungCount = 19;
    const rungGeo = track(new THREE.CylinderGeometry(0.022, 0.022, helixRadius * 1.94, 8));
    rungGeo.rotateZ(Math.PI / 2);
    const nodeGeo = track(new THREE.SphereGeometry(0.115, 16, 16));
    const rungMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x0d9488,
        transparent: true,
        opacity: 0.28,
      })
    );
    const nodeMatA = track(
      new THREE.MeshStandardMaterial({
        color: 0x14b8a6,
        emissive: 0x0d9488,
        emissiveIntensity: 0.22,
        roughness: 0.18,
      })
    );
    const nodeMatB = track(
      new THREE.MeshStandardMaterial({
        color: 0x99f6e4,
        emissive: 0x14b8a6,
        emissiveIntensity: 0.18,
        roughness: 0.18,
      })
    );

    const helixNodes = [];
    for (let i = 0; i < rungCount; i++) {
      const u = (i + 0.5) / rungCount;
      const angle = u * Math.PI * 2 * helixTurns;
      const y = (u - 0.5) * helixHeight;

      const rung = new THREE.Mesh(rungGeo, rungMat);
      rung.position.set(0, y, 0);
      rung.rotation.y = -angle;
      helixGroup.add(rung);

      const nA = new THREE.Mesh(nodeGeo, nodeMatA);
      nA.position.set(Math.cos(angle) * helixRadius, y, Math.sin(angle) * helixRadius);
      helixGroup.add(nA);

      const nB = new THREE.Mesh(nodeGeo, nodeMatB);
      nB.position.set(Math.cos(angle + Math.PI) * helixRadius, y, Math.sin(angle + Math.PI) * helixRadius);
      helixGroup.add(nB);

      helixNodes.push({ nA, nB, phase: i * 0.45 });
    }

    // =========================================================================
    // 2. ALA DERECHA: NÚCLEO CRISTALINO HIGEA + ANILLOS GIROSCÓPICOS + ESCANEO
    // =========================================================================
    const coreGroup = new THREE.Group();
    coreGroup.position.set(5.1, 0.2, -1.2);
    worldGroup.add(coreGroup);

    const crystalGeo = track(new THREE.IcosahedronGeometry(1.22, 2));
    const crystalMat = track(
      new THREE.MeshPhysicalMaterial({
        color: 0x14b8a6,
        emissive: 0x0d9488,
        emissiveIntensity: 0.18,
        roughness: 0.12,
        metalness: 0.1,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        transparent: true,
        opacity: 0.78,
      })
    );
    const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
    coreGroup.add(crystalMesh);

    const cageGeo = track(new THREE.IcosahedronGeometry(1.48, 1));
    const cageMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x0d9488,
        wireframe: true,
        transparent: true,
        opacity: 0.28,
      })
    );
    const cageMesh = new THREE.Mesh(cageGeo, cageMat);
    coreGroup.add(cageMesh);

    // Anillos orbitales giroscópicos con nodos de telemetría
    const ringDefs = [
      { r: 2.08, tube: 0.024, rx: 1.12, ry: 0.32, speed: 0.42, opacity: 0.56, color: 0x0d9488 },
      { r: 2.48, tube: 0.016, rx: -0.78, ry: 0.94, speed: -0.31, opacity: 0.38, color: 0x14b8a6 },
      { r: 2.92, tube: 0.012, rx: 0.46, ry: -1.16, speed: 0.22, opacity: 0.26, color: 0x0f766e },
    ];
    const orbNodeGeo = track(new THREE.SphereGeometry(0.088, 16, 16));
    const orbNodeMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x0d9488,
      })
    );

    const gyroRings = ringDefs.map((cfg) => {
      const geo = track(new THREE.TorusGeometry(cfg.r, cfg.tube, 18, 110));
      const mat = track(
        new THREE.MeshBasicMaterial({
          color: cfg.color,
          transparent: true,
          opacity: cfg.opacity,
        })
      );
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(cfg.rx, cfg.ry, 0);

      const dotA = new THREE.Mesh(orbNodeGeo, orbNodeMat);
      dotA.position.set(cfg.r, 0, 0);
      mesh.add(dotA);

      const dotB = new THREE.Mesh(orbNodeGeo, orbNodeMat);
      dotB.position.set(-cfg.r, 0, 0);
      dotB.scale.setScalar(0.65);
      mesh.add(dotB);

      coreGroup.add(mesh);
      return { mesh, speed: cfg.speed, mat };
    });

    // Onda expansiva de pulso biométrico al interactuar
    const pulseGeo = track(new THREE.RingGeometry(1.3, 1.44, 64));
    const pulseMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
      })
    );
    const pulseRing = new THREE.Mesh(pulseGeo, pulseMat);
    coreGroup.add(pulseRing);

    // =========================================================================
    // 3. PLANO DE ONDA TELEMÉTRICA INFERIOR + CONSTELACIÓN VOLUMÉTRICA
    // =========================================================================
    const waveCols = 42;
    const waveRows = 18;
    const waveGeo = track(new THREE.PlaneGeometry(30, 14, waveCols, waveRows));
    waveGeo.rotateX(-Math.PI / 2.22);
    const waveMat = track(
      new THREE.MeshBasicMaterial({
        color: 0x14b8a6,
        wireframe: true,
        transparent: true,
        opacity: 0.11,
      })
    );
    const waveMesh = new THREE.Mesh(waveGeo, waveMat);
    waveMesh.position.set(0, -4.35, -3.5);
    worldGroup.add(waveMesh);
    const waveBaseY = Float32Array.from(waveGeo.attributes.position.array);

    // Partículas luminosas flotantes en profundidad
    const glowTex = track(createSoftGlowTexture());
    const particleCount = 170;
    const positions = new Float32Array(particleCount * 3);
    const seeds = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 24;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 13;
      positions[i * 3 + 2] = -1.5 - Math.random() * 10;
      seeds[i] = Math.random() * Math.PI * 2;
    }
    const particleGeo = track(new THREE.BufferGeometry());
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = track(
      new THREE.PointsMaterial({
        size: 0.3,
        map: glowTex,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    const particles = new THREE.Points(particleGeo, particleMat);
    worldGroup.add(particles);

    // Paralaje suave al cursor en toda la ventana
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onPointerMove = (e) => {
      pointer.tx = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      pointer.ty = (e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      const { w, h } = getSize();
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);

      // En pantallas angostas acercar levemente las alas 3D para que sigan asomándose
      const compact = w < 1050;
      helixGroup.position.x = compact ? -3.4 : -5.3;
      coreGroup.position.x = compact ? 3.4 : 5.1;
    };
    onResize();
    window.addEventListener('resize', onResize);

    // Variables de transición reactiva
    let lastPulseTrigger = stateRef.current.pulseTrigger;
    let pulseProgress = 1;
    let errorFlash = 0;
    let lastHadError = false;

    const targetCoreColor = new THREE.Color('#0d9488');
    const loginColor = new THREE.Color('#0d9488');
    const registerColor = new THREE.Color('#10b981');
    const errorColor = new THREE.Color('#f43f5e');
    const loginRimColor = new THREE.Color('#14b8a6');
    const registerRimColor = new THREE.Color('#2dd4bf');

    const clock = new THREE.Clock();
    let animId = 0;

    const animate = () => {
      animId = window.requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.getElapsedTime();
      const st = stateRef.current;
      const isReg = st.mode === 'register';

      // Detectar nuevos pulsos de interacción o errores
      if (st.pulseTrigger !== lastPulseTrigger) {
        lastPulseTrigger = st.pulseTrigger;
        pulseProgress = 0;
      }
      if (st.hasError && !lastHadError) {
        errorFlash = 1;
      }
      lastHadError = Boolean(st.hasError);
      if (errorFlash > 0) errorFlash = Math.max(0, errorFlash - dt * 1.4);

      // Paralaje y coreografía suave de cámara entre Login y Registro
      pointer.x += (pointer.tx - pointer.x) * 0.045;
      pointer.y += (pointer.ty - pointer.y) * 0.045;

      const desiredCamX = (isReg ? -0.75 : 0.45) + pointer.x * 0.55;
      const desiredCamY = (isReg ? 0.35 : 0.15) - pointer.y * 0.38;
      const desiredCamZ = isReg ? 10.9 : 11.4;
      camera.position.x += (desiredCamX - camera.position.x) * 0.04;
      camera.position.y += (desiredCamY - camera.position.y) * 0.04;
      camera.position.z += (desiredCamZ - camera.position.z) * 0.04;
      camera.lookAt(0, 0, -1.2);

      // Intercambio elegante de protagonismo en profundidad entre hélice y núcleo
      const targetHelixZ = isReg ? -0.45 : -1.85;
      const targetCoreZ = isReg ? -1.85 : -0.6;
      helixGroup.position.z += (targetHelixZ - helixGroup.position.z) * 0.045;
      coreGroup.position.z += (targetCoreZ - coreGroup.position.z) * 0.045;

      // Color reactivo del núcleo y luces
      const baseColor = isReg ? registerColor : loginColor;
      targetCoreColor.copy(baseColor).lerp(errorColor, errorFlash * 0.72);
      crystalMat.color.lerp(targetCoreColor, 0.08);
      coreGlow.color.lerp(errorFlash > 0.1 ? errorColor : isReg ? registerRimColor : loginRimColor, 0.08);
      tealRim.color.lerp(isReg ? registerRimColor : loginRimColor, 0.05);

      const strengthBoost = Math.max(0, Math.min(1, st.strengthProgress || 0));
      crystalMat.emissiveIntensity = 0.42 + strengthBoost * 0.55 + Math.sin(t * 2.1) * 0.08;

      if (!prefersReducedMotion) {
        const spinMult = st.isSubmitting ? 3.8 : 1 + strengthBoost * 0.45;

        // Doble hélice rotando y flotando
        helixGroup.rotation.y += dt * (isReg ? 0.46 : 0.28) * (st.isSubmitting ? 2.2 : 1);
        helixGroup.position.y = 0.1 + Math.sin(t * 0.75) * 0.26;
        helixNodes.forEach(({ nA, nB, phase }) => {
          const s = 0.88 + Math.sin(t * 2.2 + phase) * 0.22;
          nA.scale.setScalar(s);
          nB.scale.setScalar(1.76 - s);
        });

        // Núcleo cristalino + anillos giroscópicos
        crystalMesh.rotation.y += dt * 0.34 * spinMult;
        crystalMesh.rotation.x = Math.sin(t * 0.55) * 0.22;
        cageMesh.rotation.y -= dt * 0.22 * spinMult;
        cageMesh.rotation.z += dt * 0.14 * spinMult;
        coreGroup.position.y = 0.2 + Math.cos(t * 0.85) * 0.24;

        gyroRings.forEach((ring, idx) => {
          ring.mesh.rotation.z += dt * ring.speed * spinMult;
          ring.mesh.rotation.x += dt * 0.07 * (idx % 2 === 0 ? 1 : -1);
        });

        // Pulso biométrico expansivo
        if (pulseProgress < 1) {
          pulseProgress = Math.min(1, pulseProgress + dt * 1.45);
          const eased = 1 - Math.pow(1 - pulseProgress, 3);
          const sc = 1 + eased * 2.45;
          pulseRing.scale.set(sc, sc, 1);
          pulseMat.opacity = (1 - pulseProgress) * 0.58;
        } else {
          pulseMat.opacity = 0;
        }

        // Onda telemétrica suave en el piso
        const posAttr = waveGeo.attributes.position;
        for (let i = 0; i < posAttr.count; i++) {
          const bx = waveBaseY[i * 3];
          const by = waveBaseY[i * 3 + 1];
          const bz = waveBaseY[i * 3 + 2];
          const ripple = Math.sin(bx * 0.42 + t * 0.85) * 0.28 + Math.cos(bz * 0.55 + t * 0.65) * 0.22;
          posAttr.setY(i, by + ripple);
        }
        posAttr.needsUpdate = true;

        // Deriva lenta de partículas
        particles.rotation.y = t * 0.025 + pointer.x * 0.08;
        particles.rotation.x = pointer.y * 0.05;
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(animId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      disposables.forEach((item) => {
        if (item && typeof item.dispose === 'function') item.dispose();
      });
      renderer.dispose();
      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        filter: 'blur(2.4px)',
        transform: 'scale(1.02)',
        background:
          'radial-gradient(ellipse 75% 70% at 15% 24%, rgba(20, 184, 166, 0.16) 0%, transparent 62%), radial-gradient(ellipse 70% 65% at 85% 74%, rgba(13, 148, 136, 0.14) 0%, transparent 62%), linear-gradient(155deg, #f8fcfb 0%, #eef8f6 52%, #f4faf9 100%)',
      }}
    />
  );
}
