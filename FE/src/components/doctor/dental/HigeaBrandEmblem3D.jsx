import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Emblema Oficial de Higea esculpido en 3D real (WebGL / Three.js):
 * Bastón de Esculapio + espiral fluida en turquesa luminoso + doble aro geométrico orbital
 * + micro-nodos clínicos. Interactivo al pasar el cursor.
 */
export default function HigeaBrandEmblem3D({ size = 190, theme = 'light' }) {
  const hostRef = useRef(null);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return undefined;

    const isLight = theme === 'light';

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      return undefined;
    }

    const w = container.clientWidth || size;
    const h = container.clientHeight || size;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.setClearColor(0x000000, 0);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, w / Math.max(h, 1), 0.1, 50);
    camera.position.set(0, 0, 5.4);

    // Iluminación de marca Higea (teal + menta cristalina + blanco frío)
    const amb = new THREE.AmbientLight(0xdffbf8, 0.95);
    const key = new THREE.DirectionalLight(0xffffff, 2.1);
    key.position.set(3.5, 4.5, 5.5);
    const tealGlow = new THREE.PointLight(0x14b8a6, 5.2, 16);
    tealGlow.position.set(-2.5, 1.2, 2.8);
    const mintRim = new THREE.PointLight(0x5eead4, 3.6, 14);
    mintRim.position.set(2.8, -2.0, 2.4);
    scene.add(amb, key, tealGlow, mintRim);

    const emblem = new THREE.Group();
    scene.add(emblem);
    const disposables = [];

    // 1. Aro geométrico principal del isotipo Higea
    const outerRingGeo = new THREE.TorusGeometry(1.42, 0.036, 20, 128);
    const outerRingMat = new THREE.MeshPhysicalMaterial({
      color: isLight ? 0x0d9488 : 0x5eead4,
      emissive: isLight ? 0x0f766e : 0x0d9488,
      emissiveIntensity: isLight ? 0.22 : 0.45,
      roughness: 0.18,
      metalness: 0.55,
      clearcoat: 1.0,
    });
    const outerRing = new THREE.Mesh(outerRingGeo, outerRingMat);
    emblem.add(outerRing);

    // 2. Segundo anillo orbital inclinado (efecto giroscópico clínico)
    const innerRingGeo = new THREE.TorusGeometry(1.18, 0.02, 16, 100);
    const innerRingMat = new THREE.MeshStandardMaterial({
      color: isLight ? 0x14b8a6 : 0xccfbf1,
      emissive: 0x0d9488,
      emissiveIntensity: isLight ? 0.25 : 0.55,
      roughness: 0.22,
      metalness: 0.45,
      transparent: true,
      opacity: isLight ? 0.78 : 0.72,
    });
    const innerRing = new THREE.Mesh(innerRingGeo, innerRingMat);
    innerRing.rotation.set(0.65, 0.4, 0.2);
    emblem.add(innerRing);

    // 3. Bastón vertical de Esculapio
    const staffGeo = new THREE.CylinderGeometry(0.055, 0.044, 1.95, 24);
    const staffMat = new THREE.MeshPhysicalMaterial({
      color: isLight ? 0x0f766e : 0xf8fafc,
      emissive: 0x0d9488,
      emissiveIntensity: 0.16,
      roughness: 0.18,
      metalness: 0.65,
      clearcoat: 1.0,
    });
    const staff = new THREE.Mesh(staffGeo, staffMat);
    emblem.add(staff);

    // Remate superior luminoso
    const capGeo = new THREE.SphereGeometry(0.115, 20, 20);
    const capMat = new THREE.MeshPhysicalMaterial({
      color: isLight ? 0x14b8a6 : 0x99f6e4,
      emissive: isLight ? 0x0d9488 : 0x14b8a6,
      emissiveIntensity: isLight ? 0.45 : 0.8,
      roughness: 0.12,
      metalness: 0.35,
    });
    const cap = new THREE.Mesh(capGeo, capMat);
    cap.position.y = 1.04;
    emblem.add(cap);

    // 4. Serpiente fluida en espiral 3D envolviendo el bastón
    const snakePts = [];
    const segs = 48;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const angle = u * Math.PI * 3.4 - Math.PI * 0.4;
      const y = -0.78 + u * 1.56;
      const radius = 0.34 * Math.sin(u * Math.PI * 0.85 + 0.2) + 0.11;
      snakePts.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
    }
    const snakeCurve = new THREE.CatmullRomCurve3(snakePts);
    const snakeGeo = new THREE.TubeGeometry(snakeCurve, 96, 0.072, 16, false);
    const snakeMat = new THREE.MeshPhysicalMaterial({
      color: 0x14b8a6,
      emissive: 0x0d9488,
      emissiveIntensity: isLight ? 0.3 : 0.55,
      roughness: 0.16,
      metalness: 0.35,
      clearcoat: 1.0,
    });
    const snake = new THREE.Mesh(snakeGeo, snakeMat);
    emblem.add(snake);

    // 5. Micro-satélites luminosos orbitando
    const orbDotGeo = new THREE.SphereGeometry(0.06, 14, 14);
    const orbDotMat = new THREE.MeshBasicMaterial({ color: isLight ? 0x0d9488 : 0x99f6e4 });
    const sat1 = new THREE.Mesh(orbDotGeo, orbDotMat);
    const sat2 = new THREE.Mesh(orbDotGeo, orbDotMat);
    emblem.add(sat1, sat2);

    disposables.push(
      outerRingGeo, outerRingMat,
      innerRingGeo, innerRingMat,
      staffGeo, staffMat,
      capGeo, capMat,
      snakeGeo, snakeMat,
      orbDotGeo, orbDotMat
    );

    const hover = { x: 0, y: 0 };
    const onMove = (e) => {
      const rect = container.getBoundingClientRect();
      hover.x = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
      hover.y = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
    };
    const onLeave = () => {
      hover.x = 0;
      hover.y = 0;
    };
    container.addEventListener('pointermove', onMove);
    container.addEventListener('pointerleave', onLeave);

    let rafId = null;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;
      const t = clock.getElapsedTime();

      emblem.rotation.y += (t * 0.42 + hover.x * 0.65 - emblem.rotation.y) * 0.08;
      emblem.rotation.x += (-hover.y * 0.35 + Math.sin(t * 0.7) * 0.08 - emblem.rotation.x) * 0.08;
      emblem.position.y = Math.sin(t * 1.4) * 0.07;

      innerRing.rotation.x = 0.65 + t * 0.55;
      innerRing.rotation.y = 0.4 - t * 0.35;

      sat1.position.set(Math.cos(t * 1.25) * 1.42, Math.sin(t * 1.25) * 1.42, Math.sin(t * 1.25) * 0.25);
      sat2.position.set(Math.cos(-t * 0.95 + 1.8) * 1.18, Math.sin(-t * 0.95 + 1.8) * 0.72, Math.cos(-t * 0.95) * 0.9);

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerleave', onLeave);
      disposables.forEach((d) => d.dispose?.());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [size, theme]);

  return (
    <div
      ref={hostRef}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        flexShrink: 0,
        cursor: 'grab',
        filter: theme === 'light'
          ? 'drop-shadow(0 10px 22px rgba(13, 148, 136, 0.24))'
          : 'drop-shadow(0 10px 26px rgba(20, 184, 166, 0.38))',
      }}
      title="Emblema 3D Higea"
    />
  );
}
