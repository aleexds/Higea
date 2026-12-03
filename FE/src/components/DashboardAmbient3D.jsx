import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Fondo 3D WebGL ambiental oficial de Higea para los paneles autenticados.
 * Renderiza anillos orbitales en teal/turquesa, poliedro cristalino clínico,
 * hélice biomolecular y micro-nodos flotantes que reaccionan suavemente al cursor.
 */
export default function DashboardAmbient3D() {
  const hostRef = useRef(null);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return undefined;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(width, height);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, width / Math.max(height, 1), 0.1, 100);
    camera.position.set(0, 0, 14);

    // Iluminación de estudio clínico Higea
    const amb = new THREE.AmbientLight(0xffffff, 1.25);
    const key = new THREE.DirectionalLight(0x14b8a6, 2.2);
    key.position.set(8, 10, 9);
    const rim = new THREE.PointLight(0x0d9488, 3.0, 30);
    rim.position.set(-7, -5, 6);
    const cool = new THREE.PointLight(0x0f172a, 1.4, 24);
    cool.position.set(4, -7, 4);
    scene.add(amb, key, rim, cool);

    const world = new THREE.Group();
    scene.add(world);

    const disposables = [];

    // 1. Escultura orbital cristalina superior derecha (identidad geométrica Higea)
    const orbGroup = new THREE.Group();
    orbGroup.position.set(6.4, 2.9, -2.5);
    world.add(orbGroup);

    const icoGeo = new THREE.IcosahedronGeometry(1.75, 1);
    const icoSolidMat = new THREE.MeshPhysicalMaterial({
      color: 0x0d9488,
      emissive: 0x0f766e,
      emissiveIntensity: 0.14,
      roughness: 0.22,
      metalness: 0.12,
      transparent: true,
      opacity: 0.14,
      flatShading: true,
    });
    const icoMesh = new THREE.Mesh(icoGeo, icoSolidMat);
    orbGroup.add(icoMesh);

    const icoWireGeo = new THREE.WireframeGeometry(icoGeo);
    const icoWireMat = new THREE.LineBasicMaterial({
      color: 0x0d9488,
      transparent: true,
      opacity: 0.26,
    });
    const icoWire = new THREE.LineSegments(icoWireGeo, icoWireMat);
    icoWire.scale.setScalar(1.015);
    orbGroup.add(icoWire);

    const ringGeo1 = new THREE.TorusGeometry(2.65, 0.024, 16, 120);
    const ringMat1 = new THREE.MeshStandardMaterial({
      color: 0x14b8a6,
      emissive: 0x0d9488,
      emissiveIntensity: 0.35,
      roughness: 0.25,
      metalness: 0.4,
      transparent: true,
      opacity: 0.42,
    });
    const ring1 = new THREE.Mesh(ringGeo1, ringMat1);
    ring1.rotation.set(Math.PI * 0.36, 0.3, 0.2);
    orbGroup.add(ring1);

    const ringGeo2 = new THREE.TorusGeometry(3.25, 0.014, 12, 120);
    const ringMat2 = new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.16,
    });
    const ring2 = new THREE.Mesh(ringGeo2, ringMat2);
    ring2.rotation.set(-Math.PI * 0.28, -0.5, 0.4);
    orbGroup.add(ring2);

    disposables.push(icoGeo, icoSolidMat, icoWireGeo, icoWireMat, ringGeo1, ringMat1, ringGeo2, ringMat2);

    // 2. Doble hélice bio-clínica sutil en zona inferior izquierda
    const helixGroup = new THREE.Group();
    helixGroup.position.set(-6.1, -3.1, -3.2);
    helixGroup.rotation.z = -0.35;
    world.add(helixGroup);

    const strandPtsA = [];
    const strandPtsB = [];
    const nodeGeo = new THREE.SphereGeometry(0.085, 12, 12);
    const nodeMatTeal = new THREE.MeshStandardMaterial({
      color: 0x14b8a6,
      emissive: 0x0d9488,
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.55,
    });
    const nodeMatNavy = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.35,
      metalness: 0.3,
      transparent: true,
      opacity: 0.32,
    });
    const rungMat = new THREE.LineBasicMaterial({ color: 0x0d9488, transparent: true, opacity: 0.2 });

    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 3.2;
      const y = (i / steps - 0.5) * 6.8;
      const r = 0.85;
      const pA = new THREE.Vector3(Math.cos(t) * r, y, Math.sin(t) * r);
      const pB = new THREE.Vector3(Math.cos(t + Math.PI) * r, y, Math.sin(t + Math.PI) * r);
      strandPtsA.push(pA);
      strandPtsB.push(pB);

      if (i % 2 === 0) {
        const nA = new THREE.Mesh(nodeGeo, nodeMatTeal);
        nA.position.copy(pA);
        const nB = new THREE.Mesh(nodeGeo, nodeMatNavy);
        nB.position.copy(pB);
        helixGroup.add(nA, nB);

        const rungGeo = new THREE.BufferGeometry().setFromPoints([pA, pB]);
        helixGroup.add(new THREE.Line(rungGeo, rungMat));
        disposables.push(rungGeo);
      }
    }

    const curveA = new THREE.CatmullRomCurve3(strandPtsA);
    const curveB = new THREE.CatmullRomCurve3(strandPtsB);
    const tubeGeoA = new THREE.TubeGeometry(curveA, 72, 0.022, 8, false);
    const tubeGeoB = new THREE.TubeGeometry(curveB, 72, 0.02, 8, false);
    const tubeMatA = new THREE.MeshBasicMaterial({ color: 0x0d9488, transparent: true, opacity: 0.32 });
    const tubeMatB = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.18 });
    helixGroup.add(new THREE.Mesh(tubeGeoA, tubeMatA), new THREE.Mesh(tubeGeoB, tubeMatB));
    disposables.push(nodeGeo, nodeMatTeal, nodeMatNavy, rungMat, tubeGeoA, tubeGeoB, tubeMatA, tubeMatB);

    // 3. Red flotante de micro-nodos clínicos (partículas suaves)
    const particleCount = 54;
    const posArr = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      posArr[i * 3] = (Math.random() - 0.5) * 19;
      posArr[i * 3 + 1] = (Math.random() - 0.5) * 11;
      posArr[i * 3 + 2] = -2 - Math.random() * 5;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
    const pMat = new THREE.PointsMaterial({
      color: 0x0d9488,
      size: 0.095,
      transparent: true,
      opacity: 0.42,
    });
    const particles = new THREE.Points(pGeo, pMat);
    world.add(particles);
    disposables.push(pGeo, pMat);

    // 4. Anillo flotante extra sutil centro-derecha inferior
    const accentTorusGeo = new THREE.TorusGeometry(1.15, 0.022, 12, 80);
    const accentTorusMat = new THREE.MeshStandardMaterial({
      color: 0x5eead4,
      emissive: 0x14b8a6,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.36,
    });
    const accentTorus = new THREE.Mesh(accentTorusGeo, accentTorusMat);
    accentTorus.position.set(5.1, -3.5, -3.6);
    world.add(accentTorus);
    disposables.push(accentTorusGeo, accentTorusMat);

    // Paralaje sutil con mouse
    const mouse = { x: 0, y: 0 };
    const onMouseMove = (e) => {
      mouse.x = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.y = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('mousemove', onMouseMove, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(container.clientHeight || window.innerHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = null;
    const clock = new THREE.Clock();

    const renderFrame = () => {
      rafId = requestAnimationFrame(renderFrame);
      if (document.hidden) return;
      const t = clock.getElapsedTime();

      if (!prefersReduced) {
        orbGroup.rotation.y = t * 0.14;
        orbGroup.rotation.x = Math.sin(t * 0.25) * 0.12;
        ring1.rotation.z = t * 0.22;
        ring2.rotation.z = -t * 0.14;

        helixGroup.rotation.y = t * 0.24;
        helixGroup.position.y = -3.1 + Math.sin(t * 0.55) * 0.22;

        accentTorus.rotation.x = t * 0.3;
        accentTorus.rotation.y = t * 0.22;

        particles.rotation.y = t * 0.03;
        particles.rotation.x = Math.sin(t * 0.08) * 0.04;

        world.rotation.y += (mouse.x * 0.075 - world.rotation.y) * 0.035;
        world.rotation.x += (mouse.y * 0.045 - world.rotation.x) * 0.035;
      }

      renderer.render(scene, camera);
    };

    renderFrame();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('resize', onResize);
      disposables.forEach((d) => d.dispose?.());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 0,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    />
  );
}
