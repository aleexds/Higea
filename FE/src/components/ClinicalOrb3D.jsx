import { useEffect, useRef } from 'react';
import * as THREE from 'three';

/**
 * Escultura 3D WebGL minimalista en cristal turquesa + anillos orbitales del Libro de Marca.
 * Pausa automáticamente cuando sale del viewport (IntersectionObserver) para 0% costo fuera de pantalla.
 */
export default function ClinicalOrb3D({ accentColor = '#14b8a6', height = 340 }) {
  const mountRef = useRef(null);
  const accentRef = useRef(accentColor);
  accentRef.current = accentColor;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      36,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      30
    );
    camera.position.set(0, 0, 5.2);

    // Iluminación limpia de estudio
    scene.add(new THREE.AmbientLight(0xffffff, 0.8));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(3, 4, 5);
    scene.add(key);
    const rim = new THREE.PointLight(0x14b8a6, 6, 14);
    rim.position.set(-3, -2, 2);
    scene.add(rim);

    const root = new THREE.Group();
    scene.add(root);

    // 1. Núcleo cristalino geométrico (icosaedro pulido + malla geodésica fina)
    const coreGeo = new THREE.IcosahedronGeometry(0.92, 3);
    const coreMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#0d9488'),
      emissive: new THREE.Color('#0a4d4c'),
      emissiveIntensity: 0.28,
      roughness: 0.16,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: 0.88,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    root.add(coreMesh);

    const wireGeo = new THREE.IcosahedronGeometry(1.06, 1);
    const wireMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#5eead4'),
      wireframe: true,
      transparent: true,
      opacity: 0.34,
    });
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    root.add(wireMesh);

    // 2. Tres anillos orbitales minimalistas (inspirados en el sistema gráfico del Libro de Marca)
    const ringConfigs = [
      { radius: 1.52, tube: 0.014, tiltX: 1.15, tiltY: 0.35, speed: 0.32, opacity: 0.65 },
      { radius: 1.78, tube: 0.01, tiltX: -0.78, tiltY: 0.9, speed: -0.24, opacity: 0.42 },
      { radius: 2.02, tube: 0.008, tiltX: 0.45, tiltY: -1.1, speed: 0.18, opacity: 0.28 },
    ];

    const rings = ringConfigs.map((cfg) => {
      const geo = new THREE.TorusGeometry(cfg.radius, cfg.tube, 16, 100);
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color('#14b8a6'),
        transparent: true,
        opacity: cfg.opacity,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.set(cfg.tiltX, cfg.tiltY, 0);

      // Nodo orbital luminoso en cada aro
      const nodeGeo = new THREE.SphereGeometry(0.055, 16, 16);
      const nodeMat = new THREE.MeshBasicMaterial({ color: 0x99f6e4 });
      const node = new THREE.Mesh(nodeGeo, nodeMat);
      node.position.set(cfg.radius, 0, 0);
      mesh.add(node);

      root.add(mesh);
      return { mesh, geo, mat, nodeGeo, nodeMat, speed: cfg.speed };
    });

    // Interacción sutil con el puntero dentro del contenedor
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e) => {
      const rect = container.getBoundingClientRect();
      pointer.tx = ((e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5) * 2;
      pointer.ty = ((e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5) * 2;
    };
    const onLeave = () => {
      pointer.tx = 0;
      pointer.ty = 0;
    };
    container.addEventListener('pointermove', onMove, { passive: true });
    container.addEventListener('pointerleave', onLeave, { passive: true });

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Pausar render cuando no está en pantalla (animation-performance)
    let isVisible = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    observer.observe(container);

    let animId = 0;
    const clock = new THREE.Clock();
    const targetColor = new THREE.Color();

    const animate = () => {
      animId = window.requestAnimationFrame(animate);
      if (!isVisible) return;

      const t = clock.getElapsedTime();
      pointer.x += (pointer.tx - pointer.x) * 0.06;
      pointer.y += (pointer.ty - pointer.y) * 0.06;

      targetColor.set(accentRef.current || '#14b8a6');
      coreMat.color.lerp(targetColor, 0.06);
      rim.color.lerp(targetColor, 0.06);

      if (!prefersReducedMotion) {
        coreMesh.rotation.y = t * 0.24;
        coreMesh.rotation.x = Math.sin(t * 0.4) * 0.14;
        wireMesh.rotation.y = -t * 0.16;
        wireMesh.rotation.z = t * 0.1;

        rings.forEach((r) => {
          r.mesh.rotation.z += r.speed * 0.012;
        });
      }

      root.rotation.y = pointer.x * 0.32;
      root.rotation.x = pointer.y * 0.22;

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(animId);
      observer.disconnect();
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerleave', onLeave);
      window.removeEventListener('resize', onResize);
      coreGeo.dispose();
      coreMat.dispose();
      wireGeo.dispose();
      wireMat.dispose();
      rings.forEach((r) => {
        r.geo.dispose();
        r.mat.dispose();
        r.nodeGeo.dispose();
        r.nodeMat.dispose();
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
      aria-label="Escultura 3D orbital del núcleo Higea"
      style={{
        width: '100%',
        height: `${height}px`,
        position: 'relative',
      }}
    />
  );
}
