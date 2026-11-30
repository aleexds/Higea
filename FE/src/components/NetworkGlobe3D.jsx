import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MapPin, KeyRound, RefreshCw, Shield, Building2 } from 'lucide-react';
import RevealOnScroll from './RevealOnScroll';

/**
 * Contorno geográfico fiel de Costa Rica en [longitud, latitud] (sentido horario):
 * Incluye Bahía Salinas, frontera norte, Barra del Colorado, Limón, Sixaola,
 * Punta Burica, Golfo Dulce, Península de Osa, Golfo de Nicoya, Península de Nicoya
 * y Península de Santa Elena.
 */
const COSTA_RICA_COORDS = [
  [-85.69, 11.08], // Bahía Salinas
  [-85.62, 11.21], // Peñas Blancas
  [-85.36, 11.06], // Upala
  [-84.72, 11.09], // Los Chiles
  [-84.42, 11.02], // San Carlos / Río San Juan
  [-84.18, 10.78], // Sarapiquí
  [-83.88, 10.80], // Delta San Juan
  [-83.68, 10.94], // Barra del Colorado
  [-83.52, 10.55], // Tortuguero
  [-83.33, 10.22], // Parismina
  [-83.02, 9.99],  // Puerto Limón
  [-82.82, 9.73],  // Cahuita
  [-82.75, 9.65],  // Puerto Viejo
  [-82.56, 9.63],  // Manzanillo / Sixaola
  [-82.86, 9.48],  // Valle de Talamanca
  [-82.93, 9.18],  // Cordillera de Talamanca
  [-82.83, 8.92],  // Coto Brus
  [-82.86, 8.58],  // Paso Canoas
  [-82.94, 8.28],  // Río Claro
  [-82.90, 8.03],  // Punta Burica
  [-83.02, 8.20],  // Pavones
  [-83.17, 8.64],  // Golfito (Golfo Dulce)
  [-83.34, 8.56],  // Puerto Jiménez
  [-83.31, 8.38],  // Cabo Matapalo (Osa)
  [-83.54, 8.46],  // Corcovado
  [-83.72, 8.66],  // Bahía Drake
  [-83.63, 8.85],  // Sierpe
  [-83.85, 9.24],  // Dominical / Uvita
  [-84.16, 9.43],  // Quepos / Manuel Antonio
  [-84.33, 9.52],  // Parrita
  [-84.63, 9.61],  // Jacó
  [-84.69, 9.79],  // Caldera
  [-84.84, 9.98],  // Puntarenas
  [-85.08, 10.22], // Desembocadura Tempisque (Golfo de Nicoya)
  [-85.22, 10.06], // Playa Naranjo
  [-84.98, 9.80],  // Paquera / Tambor
  [-85.11, 9.56],  // Cabo Blanco (Nicoya)
  [-85.42, 9.78],  // Sámara
  [-85.68, 9.98],  // Nosara
  [-85.85, 10.32], // Tamarindo / Cabo Velas
  [-85.76, 10.56], // Playas del Coco
  [-85.65, 10.64], // Golfo de Papagayo
  [-85.92, 10.89], // Península de Santa Elena
];

/**
 * Hospitales y clínicas reales en Costa Rica distribuidos a lo largo del país
 * (coinciden con ClinicPartnersMarquee.jsx) para mostrar cobertura nacional sin amontonar pines.
 */
const REGISTERED_ZONES = [
  {
    id: 'sanjose',
    city: 'San José',
    clinic: 'Hospital Clínica Bíblica · CIMA',
    area: 'Hospital Privado & Radiología',
    lon: -84.18,
    lat: 9.92,
    isHub: true,
  },
  {
    id: 'liberia',
    city: 'Liberia',
    clinic: 'Hospital San Rafael Arcángel',
    area: 'Urgencias 24/7 & Imágenes',
    lon: -85.44,
    lat: 10.64,
  },
  {
    id: 'alajuela',
    city: 'Alajuela',
    clinic: 'Blue Medical Alajuela',
    area: 'Atención Ambulatoria & Exámenes',
    lon: -84.58,
    lat: 10.28,
  },
  {
    id: 'heredia',
    city: 'Heredia',
    clinic: 'Blue Medical Cariari',
    area: 'Especialidades & Laboratorio',
    lon: -84.04,
    lat: 10.36,
  },
  {
    id: 'cartago',
    city: 'Cartago',
    clinic: 'Hospital Clínica Los Ángeles',
    area: 'Cirugía, Laboratorio & TAC',
    lon: -83.68,
    lat: 9.86,
  },
  {
    id: 'limon',
    city: 'Limón',
    clinic: 'Laboratorios San José · Limón',
    area: 'Análisis Clínicos & Resultados',
    lon: -83.12,
    lat: 9.96,
  },
  {
    id: 'quepos',
    city: 'Quepos',
    clinic: 'Hospital Metropolitano Quepos',
    area: 'Urgencias & Teleconsulta',
    lon: -84.20,
    lat: 9.52,
  },
  {
    id: 'perezzeledon',
    city: 'Pérez Zeledón',
    clinic: 'Hospital Las Américas',
    area: 'Resonancia & 30+ Especialidades',
    lon: -83.52,
    lat: 9.22,
  },
];

// Conexiones limpias a lo largo del territorio nacional
const CONNECTION_PAIRS = [
  [0, 1], // San José - Liberia
  [0, 2], // San José - Alajuela
  [0, 3], // San José - Heredia
  [0, 4], // San José - Cartago
  [4, 5], // Cartago - Limón
  [0, 6], // San José - Quepos
  [6, 7], // Quepos - Pérez Zeledón
  [4, 7], // Cartago - Pérez Zeledón
  [1, 2], // Liberia - Alajuela
];

const LON_CENTER = -84.22;
const LAT_CENTER = 9.64;
const SCALE_X = 1.38;
const SCALE_Y = 1.42;
const MAP_DEPTH = 0.18;

function projectLonLat(lon, lat) {
  return [(lon - LON_CENTER) * SCALE_X, (lat - LAT_CENTER) * SCALE_Y];
}

/**
 * Escultura 3D interactiva del mapa de Costa Rica en WebGL:
 * - Relieve cristalino extruido en duotono oficial Higea (#0F172A -> #0D9488 -> #5EEAD4)
 * - Pines luminosos 3D interactivos para cada zona registrada en la landing
 * - Arcos curvos de conexión y pulsos en vivo entre clínicas
 * - Etiqueta proyectada en 2D siguiendo suavemente el pin activo (pausa fuera del viewport)
 */
function CostaRicaMap3DCanvas({ activeIdx, onSelectZone }) {
  const mountRef = useRef(null);
  const activeIdxRef = useRef(activeIdx);
  const labelRef = useRef(null);
  const hitRefs = useRef([]);

  useEffect(() => {
    activeIdxRef.current = activeIdx;
  }, [activeIdx]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const prefersReduced =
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

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      34,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      40
    );
    camera.position.set(0.05, 0.55, 6.45);
    camera.lookAt(0, -0.04, 0);

    // Iluminación limpia acorde al Libro de Marca
    scene.add(new THREE.AmbientLight(0xd8faf4, 0.8));

    const keyLight = new THREE.DirectionalLight(0x5eead4, 2.2);
    keyLight.position.set(4, 5, 6);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x14b8a6, 1.3);
    rimLight.position.set(-5, -2, 3);
    scene.add(rimLight);

    const mapGroup = new THREE.Group();
    // Inclinación isométrica elegante (Norte arriba-fondo, Sur abajo-frente, pines hacia arriba)
    mapGroup.rotation.x = -0.86;
    mapGroup.rotation.z = 0.04;
    mapGroup.position.y = -0.14;
    scene.add(mapGroup);

    // 1. Forma 2D de Costa Rica + Extrusión 3D con bisel suave
    const shape = new THREE.Shape();
    COSTA_RICA_COORDS.forEach(([lon, lat], idx) => {
      const [x, y] = projectLonLat(lon, lat);
      if (idx === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    });
    shape.closePath();

    const extrudeGeo = new THREE.ExtrudeGeometry(shape, {
      depth: MAP_DEPTH,
      bevelEnabled: true,
      bevelSegments: 3,
      steps: 1,
      bevelSize: 0.028,
      bevelThickness: 0.032,
    });

    const topMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#0c2f38'),
      emissive: new THREE.Color('#0d9488'),
      emissiveIntensity: 0.24,
      roughness: 0.26,
      metalness: 0.14,
      clearcoat: 0.55,
      clearcoatRoughness: 0.25,
      transparent: true,
      opacity: 0.94,
    });

    const sideMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color('#0d9488'),
      emissive: new THREE.Color('#14b8a6'),
      emissiveIntensity: 0.36,
      roughness: 0.32,
      metalness: 0.2,
    });

    const mapMesh = new THREE.Mesh(extrudeGeo, [topMat, sideMat]);
    mapGroup.add(mapMesh);

    // 2. Contorno luminoso superior + eco holográfico inferior
    const borderPts = COSTA_RICA_COORDS.map(([lon, lat]) => {
      const [x, y] = projectLonLat(lon, lat);
      return new THREE.Vector3(x, y, MAP_DEPTH + 0.04);
    });
    const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts);
    const borderMat = new THREE.LineBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.9,
    });
    mapGroup.add(new THREE.LineLoop(borderGeo, borderMat));

    const echoPts = COSTA_RICA_COORDS.map(([lon, lat]) => {
      const [x, y] = projectLonLat(lon, lat);
      return new THREE.Vector3(x, y, -0.14);
    });
    const echoGeo = new THREE.BufferGeometry().setFromPoints(echoPts);
    const echoMat = new THREE.LineBasicMaterial({
      color: 0x14b8a6,
      transparent: true,
      opacity: 0.25,
    });
    mapGroup.add(new THREE.LineLoop(echoGeo, echoMat));

    // 3. Base orbital sutil bajo el mapa (guiño geométrico al Libro de Marca)
    const gridRingDisposables = [];
    [1.65, 2.35].forEach((radius, idx) => {
      const rGeo = new THREE.RingGeometry(radius - 0.008, radius, 84);
      const rMat = new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: idx === 0 ? 0.16 : 0.09,
      });
      const ring = new THREE.Mesh(rGeo, rMat);
      ring.position.z = -0.18;
      mapGroup.add(ring);
      gridRingDisposables.push(rGeo, rMat);
    });

    // 4. Pines 3D luminosos para cada zona registrada
    const pinTopZ = MAP_DEPTH + 0.04;
    const pinObjects = [];
    const pinDisposables = [];

    const stemGeo = new THREE.CylinderGeometry(0.009, 0.009, 1, 10);
    stemGeo.rotateX(Math.PI / 2); // alinear a lo largo del eje +Z
    const headGeo = new THREE.SphereGeometry(0.046, 16, 16);
    const haloGeo = new THREE.RingGeometry(0.055, 0.082, 28);
    pinDisposables.push(stemGeo, headGeo, haloGeo);

    const zonePositions = REGISTERED_ZONES.map((z) => {
      const [x, y] = projectLonLat(z.lon, z.lat);
      return new THREE.Vector3(x, y, pinTopZ);
    });

    REGISTERED_ZONES.forEach((zone, idx) => {
      const pos = zonePositions[idx];
      const baseHeight = zone.isHub ? 0.28 : 0.17;

      const stemMat = new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        transparent: true,
        opacity: 0.75,
      });
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.scale.set(1, 1, baseHeight);
      stem.position.set(pos.x, pos.y, pos.z + baseHeight * 0.5);
      mapGroup.add(stem);

      const headMat = new THREE.MeshBasicMaterial({
        color: zone.isHub ? 0xffffff : 0x99f6e4,
      });
      const head = new THREE.Mesh(headGeo, headMat);
      head.position.set(pos.x, pos.y, pos.z + baseHeight);
      mapGroup.add(head);

      const haloMat = new THREE.MeshBasicMaterial({
        color: 0x5eead4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      });
      const halo = new THREE.Mesh(haloGeo, haloMat);
      halo.position.set(pos.x, pos.y, pos.z + 0.008);
      mapGroup.add(halo);

      pinDisposables.push(stemMat, headMat, haloMat);
      pinObjects.push({ stem, stemMat, head, headMat, halo, haloMat, basePos: pos, baseHeight });
    });

    // 5. Arcos curvos 3D conectando las clínicas + pulsos luminosos en tránsito
    const arcCurves = [];
    const arcDisposables = [];

    CONNECTION_PAIRS.forEach(([aIdx, bIdx], i) => {
      const a = zonePositions[aIdx];
      const b = zonePositions[bIdx];
      const dist = a.distanceTo(b);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      mid.z = pinTopZ + Math.min(0.65, 0.22 + dist * 0.38);

      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      arcCurves.push({
        curve,
        speed: 0.26 + (i % 3) * 0.09,
        offset: (i * 0.17) % 1,
      });

      const pts = curve.getPoints(28);
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
      const lineMat = new THREE.LineBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.48,
      });
      mapGroup.add(new THREE.Line(lineGeo, lineMat));
      arcDisposables.push(lineGeo, lineMat);
    });

    const pulsePos = new Float32Array(arcCurves.length * 3);
    const pulseGeo = new THREE.BufferGeometry();
    pulseGeo.setAttribute('position', new THREE.BufferAttribute(pulsePos, 3));
    const pulseMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.09,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    mapGroup.add(new THREE.Points(pulseGeo, pulseMat));

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let isVisible = true;
    const obs = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
      },
      { threshold: 0.05 }
    );
    obs.observe(container);

    let animId = 0;
    const clock = new THREE.Clock();
    const tmp = new THREE.Vector3();
    const worldPos = new THREE.Vector3();
    let currentRotY = 0;

    const animate = () => {
      animId = window.requestAnimationFrame(animate);
      if (!isVisible) return;

      const t = clock.getElapsedTime();
      const active = activeIdxRef.current;
      const activeZonePos = zonePositions[active] || zonePositions[0];

      if (!prefersReduced) {
        // Balanceo orgánico + enfoque sutil hacia la zona seleccionada
        const targetRotY = -activeZonePos.x * 0.08 + Math.sin(t * 0.45) * 0.1;
        currentRotY += (targetRotY - currentRotY) * 0.045;
        mapGroup.rotation.y = currentRotY;
        mapGroup.rotation.x = -0.84 + Math.cos(t * 0.35) * 0.035;

        // Actualizar pulsos viajando por cada arco entre clínicas
        const arr = pulseGeo.attributes.position.array;
        for (let i = 0; i < arcCurves.length; i++) {
          const item = arcCurves[i];
          const u = (t * item.speed + item.offset) % 1;
          item.curve.getPoint(u, tmp);
          arr[i * 3] = tmp.x;
          arr[i * 3 + 1] = tmp.y;
          arr[i * 3 + 2] = tmp.z;
        }
        pulseGeo.attributes.position.needsUpdate = true;
      }

      // Animar pines y destacar la zona activa
      pinObjects.forEach((p, idx) => {
        const isSelected = idx === active;
        const targetH = isSelected ? p.baseHeight + 0.18 : p.baseHeight;
        p.stem.scale.z += (targetH - p.stem.scale.z) * 0.12;
        p.stem.position.z = p.basePos.z + p.stem.scale.z * 0.5;
        p.head.position.z = p.basePos.z + p.stem.scale.z;

        const targetScale = isSelected ? 1.48 : 0.92;
        const s = p.head.scale.x + (targetScale - p.head.scale.x) * 0.14;
        p.head.scale.setScalar(s);
        p.headMat.color.setHex(isSelected ? 0xffffff : 0x5eead4);
        p.stemMat.opacity = isSelected ? 1 : 0.55;

        // Onda expansiva en la base del pin activo
        if (isSelected && !prefersReduced) {
          const wave = (t * 1.15) % 1;
          p.halo.scale.setScalar(0.9 + wave * 2.2);
          p.haloMat.opacity = (1 - wave) * 0.85;
        } else {
          p.halo.scale.setScalar(isSelected ? 1.5 : 0.9);
          p.haloMat.opacity = isSelected ? 0.7 : 0.28;
        }
      });

      renderer.render(scene, camera);

      // Proyectar coordenadas 3D -> 2D para los botones interactivos y la etiqueta activa
      const cw = container.clientWidth;
      const ch = container.clientHeight;

      pinObjects.forEach((p, idx) => {
        p.head.getWorldPosition(worldPos);
        worldPos.project(camera);
        const sx = (worldPos.x * 0.5 + 0.5) * cw;
        const sy = (-worldPos.y * 0.5 + 0.5) * ch;

        const hitEl = hitRefs.current[idx];
        if (hitEl) {
          hitEl.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -50%)`;
        }

        if (idx === active && labelRef.current) {
          const clampedX = Math.max(88, Math.min(cw - 88, sx));
          const clampedY = Math.max(54, sy - 22);
          labelRef.current.style.transform = `translate3d(${clampedX}px, ${clampedY}px, 0) translate(-50%, -100%)`;
        }
      });
    };

    animate();

    return () => {
      window.cancelAnimationFrame(animId);
      obs.disconnect();
      window.removeEventListener('resize', onResize);
      extrudeGeo.dispose();
      topMat.dispose();
      sideMat.dispose();
      borderGeo.dispose();
      borderMat.dispose();
      echoGeo.dispose();
      echoMat.dispose();
      pulseGeo.dispose();
      pulseMat.dispose();
      gridRingDisposables.forEach((d) => d.dispose());
      pinDisposables.forEach((d) => d.dispose());
      arcDisposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const currentZone = REGISTERED_ZONES[activeIdx] || REGISTERED_ZONES[0];

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '380px',
      }}
      aria-label="Mapa 3D interactivo de Costa Rica con clínicas conectadas a Higea"
    >
      <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

      {/* Zonas interactivas invisibles sincronizadas sobre cada pin 3D */}
      {REGISTERED_ZONES.map((zone, idx) => (
        <button
          key={zone.id}
          ref={(el) => {
            hitRefs.current[idx] = el;
          }}
          type="button"
          aria-label={`Ver clínica en ${zone.city}`}
          onClick={() => onSelectZone(idx)}
          onMouseEnter={() => onSelectZone(idx)}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '28px',
            height: '28px',
            borderRadius: '50%',
            border: 'none',
            background: 'transparent',
            cursor: 'pointer',
            zIndex: 5,
            padding: 0,
          }}
        />
      ))}

      {/* Etiqueta flotante nítida siguiendo en tiempo real al pin 3D seleccionado */}
      <div
        ref={labelRef}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          pointerEvents: 'none',
          zIndex: 6,
          backgroundColor: 'rgba(15, 23, 42, 0.88)',
          backdropFilter: 'blur(10px)',
          WebkitBackdropFilter: 'blur(10px)',
          border: '1px solid rgba(94, 234, 212, 0.45)',
          borderRadius: '12px',
          padding: '0.45rem 0.75rem',
          boxShadow: '0 10px 26px -10px rgba(0, 0, 0, 0.55)',
          whiteSpace: 'nowrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <span
            style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              backgroundColor: '#5EEAD4',
              boxShadow: '0 0 8px #5EEAD4',
            }}
          />
          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: '#FFFFFF' }}>
            {currentZone.city}
          </span>
        </div>
        <div style={{ fontSize: '0.68rem', color: '#99F6E4', marginTop: '0.1rem' }}>
          {currentZone.clinic}
        </div>
      </div>
    </div>
  );
}

const FEATURES = [
  {
    icon: MapPin,
    title: 'Presencia en Todo el País',
    text: 'Conecta consultorios, clínicas y centros de diagnóstico desde el Valle Central hasta las costas de Costa Rica.',
  },
  {
    icon: KeyRound,
    title: 'Conexión con tus Equipos Actuales',
    text: 'Integra tus sistemas de imágenes, laboratorio o expediente existente sin detener la atención diaria.',
  },
  {
    icon: RefreshCw,
    title: 'Tarifas Actualizadas al Día',
    text: 'Tipo de cambio oficial del Banco Central de Costa Rica siempre sincronizado para cotizaciones y presupuestos.',
  },
  {
    icon: Shield,
    title: 'Respaldo Legal Ley N.º 8968',
    text: 'Protección estricta de expedientes clínicos, consentimientos claros y tranquilidad ante inspecciones locales.',
  },
];

export default function NetworkGlobe3D() {
  const [activeIdx, setActiveIdx] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  // Recorrido automático suave por las zonas registradas en Costa Rica
  useEffect(() => {
    if (isPaused) return undefined;
    const timer = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % REGISTERED_ZONES.length);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  const currentZone = REGISTERED_ZONES[activeIdx];

  return (
    <section
      style={{
        paddingBlock: 'clamp(4.5rem, 9vw, 7rem)',
        backgroundColor: '#F8FAFC',
        overflow: 'hidden',
      }}
    >
      <div className="higea-container">
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
            gap: 'clamp(2rem, 5vw, 4rem)',
            alignItems: 'center',
          }}
        >
          {/* Izquierda: Mapa 3D estilizado de Costa Rica con pines interactivos */}
          <RevealOnScroll direction="left">
            <div
              onMouseEnter={() => setIsPaused(true)}
              onMouseLeave={() => setIsPaused(false)}
              style={{
                borderRadius: '28px',
                background: 'radial-gradient(circle at 50% 42%, #11343d 0%, #0f172a 76%)',
                border: '1px solid rgba(20, 184, 166, 0.24)',
                padding: '1.25rem',
                position: 'relative',
                overflow: 'hidden',
                boxShadow: '0 26px 60px -28px rgba(15, 23, 42, 0.42)',
              }}
            >
              {/* Cabecera del mapa */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                  paddingInline: '0.25rem',
                  marginBottom: '0.25rem',
                  position: 'relative',
                  zIndex: 7,
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    letterSpacing: '0.14em',
                    textTransform: 'uppercase',
                    color: '#5EEAD4',
                  }}
                >
                  <span
                    style={{
                      width: '7px',
                      height: '7px',
                      borderRadius: '50%',
                      backgroundColor: '#14B8A6',
                      boxShadow: '0 0 8px #5EEAD4',
                    }}
                  />
                  Red Clínica · Costa Rica
                </span>
                <span
                  style={{
                    fontSize: '0.72rem',
                    color: 'rgba(204, 251, 241, 0.72)',
                    fontWeight: 500,
                  }}
                >
                  {REGISTERED_ZONES.length} zonas conectadas
                </span>
              </div>

              {/* Escena WebGL 3D de Costa Rica */}
              <CostaRicaMap3DCanvas activeIdx={activeIdx} onSelectZone={setActiveIdx} />

              {/* Tarjeta resumen de la clínica seleccionada */}
              <div
                key={currentZone.id}
                className="higea-card-swap"
                style={{
                  marginTop: '0.25rem',
                  padding: '0.85rem 1rem',
                  borderRadius: '16px',
                  backgroundColor: 'rgba(248, 250, 252, 0.06)',
                  border: '1px solid rgba(94, 234, 212, 0.18)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.75rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', minWidth: 0 }}>
                  <div
                    style={{
                      width: '34px',
                      height: '34px',
                      borderRadius: '10px',
                      backgroundColor: 'rgba(20, 184, 166, 0.18)',
                      color: '#5EEAD4',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Building2 size={16} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '0.84rem',
                        fontWeight: 600,
                        color: '#FFFFFF',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {currentZone.clinic}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: '#99F6E4' }}>
                      {currentZone.area} · {currentZone.city}
                    </div>
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 600,
                    padding: '0.24rem 0.6rem',
                    borderRadius: '999px',
                    backgroundColor: 'rgba(20, 184, 166, 0.18)',
                    color: '#5EEAD4',
                    whiteSpace: 'nowrap',
                  }}
                >
                  Activa
                </span>
              </div>

              {/* Chips interactivos de zonas registradas */}
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: '0.4rem',
                  marginTop: '0.85rem',
                }}
              >
                {REGISTERED_ZONES.map((z, idx) => {
                  const selected = idx === activeIdx;
                  return (
                    <button
                      key={z.id}
                      type="button"
                      onClick={() => setActiveIdx(idx)}
                      style={{
                        border: selected
                          ? '1px solid rgba(94, 234, 212, 0.65)'
                          : '1px solid rgba(248, 250, 252, 0.12)',
                        backgroundColor: selected
                          ? 'rgba(20, 184, 166, 0.22)'
                          : 'rgba(248, 250, 252, 0.04)',
                        color: selected ? '#FFFFFF' : 'rgba(204, 251, 241, 0.72)',
                        borderRadius: '999px',
                        padding: '0.32rem 0.7rem',
                        fontSize: '0.73rem',
                        fontWeight: selected ? 600 : 500,
                        cursor: 'pointer',
                        transition: 'background-color 180ms ease, border-color 180ms ease, color 180ms ease',
                      }}
                    >
                      {z.city}
                    </button>
                  );
                })}
              </div>
            </div>
          </RevealOnScroll>

          {/* Derecha: enfoque gerencial para dueños de clínicas en Costa Rica */}
          <RevealOnScroll direction="right" delay={80}>
            <span
              style={{
                display: 'inline-block',
                fontSize: '0.74rem',
                fontWeight: 600,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: '#0D9488',
                marginBottom: '0.7rem',
              }}
            >
              Cobertura Nacional · Costa Rica
            </span>
            <h2
              style={{
                margin: '0 0 1rem',
                fontFamily: 'var(--font-display)',
                fontWeight: 300,
                fontSize: 'clamp(1.85rem, 3.8vw, 2.7rem)',
                lineHeight: 1.15,
                color: '#0F172A',
                letterSpacing: '-0.02em',
              }}
            >
              Conecta sedes, laboratorios y especialistas en todo Costa Rica.
            </h2>
            <p style={{ margin: '0 0 2rem', color: '#475569', fontSize: '0.98rem', lineHeight: 1.65 }}>
              Hecho para el ecosistema de salud costarricense: ya sea un centro de imágenes o una
              red de clínicas privadas, Higea acompaña tu crecimiento sin instalaciones complejas ni
              equipos costosos.
            </p>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                gap: '1.15rem',
              }}
            >
              {FEATURES.map((f) => {
                const Icon = f.icon;
                return (
                  <div
                    key={f.title}
                    style={{
                      padding: '1.15rem',
                      borderRadius: '16px',
                      backgroundColor: '#FFFFFF',
                      border: '1px solid rgba(15, 23, 42, 0.07)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        color: '#0D9488',
                        marginBottom: '0.45rem',
                      }}
                    >
                      <Icon size={17} />
                      <strong
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontWeight: 500,
                          fontSize: '0.94rem',
                          color: '#0F172A',
                        }}
                      >
                        {f.title}
                      </strong>
                    </div>
                    <p style={{ margin: 0, fontSize: '0.83rem', color: '#64748B', lineHeight: 1.5 }}>
                      {f.text}
                    </p>
                  </div>
                );
              })}
            </div>
          </RevealOnScroll>
        </div>
      </div>
    </section>
  );
}
