import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  Activity,
  AlertTriangle,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  Cpu,
  Crosshair,
  DollarSign,
  Eye,
  Flame,
  Layers,
  Maximize2,
  RotateCw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Thermometer,
  Users,
  Wrench,
} from 'lucide-react';

const ROOM_IOT_SPECS = {
  general: { temp: '21.4 °C', humidity: '47%', air: 'HEPA · 99.9%', equipment: 'Monitor Multiparámetro + ECG' },
  dental: { temp: '20.8 °C', humidity: '44%', air: 'Succión HEPA + UV-C', equipment: 'Escáner Intraoral 3D + Sillón' },
  imaging: { temp: '19.5 °C', humidity: '42%', air: 'Blindaje Plomado + Aire Frío', equipment: 'TAC / Rayos X Digital + Ultrasonido' },
  physio: { temp: '22.2 °C', humidity: '50%', air: 'Renovación 12x/h', equipment: 'Captura Movimiento IA + Rehab' },
  nutrition: { temp: '21.8 °C', humidity: '48%', air: 'Ventilación Clínica', equipment: 'Bioimpedancia 3D + Antropometría' },
  ai_hub: { temp: '18.9 °C', humidity: '40%', air: 'Rack Refrigerado', equipment: 'Núcleo Higea IA + API Hacienda CR' },
};

const ROOM_STATUS_META = {
  operational: { label: 'Operativa', color: '#059669', bg: 'rgba(16, 185, 129, 0.14)', hex: 0x10b981 },
  sanitizing: { label: 'Sanitización UV-C', color: '#7C3AED', bg: 'rgba(124, 58, 237, 0.14)', hex: 0x8b5cf6 },
  maintenance: { label: 'Mantenimiento', color: '#D97706', bg: 'rgba(245, 158, 11, 0.16)', hex: 0xf59e0b },
};

const WINGS_CONFIG = [
  {
    id: 'general',
    name: 'Medicina General',
    short: 'Med. General',
    regex: /medicina\s+general|atenci[oó]n\s+primaria|medicina\s+familiar/i,
    pos: [-4.4, 0, -2.6],
    size: [3.6, 1.9, 3.0],
    color: 0x0d9488,
    accentHex: '#0D9488',
    equip: 'bed',
  },
  {
    id: 'dental',
    name: 'Odontología 3D',
    short: 'Odontología',
    regex: /odontolog|ortodon|dent/i,
    pos: [0, 0, -2.6],
    size: [3.6, 1.9, 3.0],
    color: 0x0891b2,
    accentHex: '#0891B2',
    equip: 'dental',
  },
  {
    id: 'imaging',
    name: 'Imágenes Médicas',
    short: 'Imágenes',
    regex: /im[aá]genes|radiolog|ultrasonid|rayos/i,
    pos: [4.4, 0, -2.6],
    size: [3.6, 1.9, 3.0],
    color: 0x2563eb,
    accentHex: '#2563EB',
    equip: 'scanner',
  },
  {
    id: 'physio',
    name: 'Fisioterapia y Rehab',
    short: 'Fisioterapia',
    regex: /fisioterap|rehabilitaci[oó]n|kinesiol|terapia\s+f[ií]sica/i,
    pos: [-4.4, 0, 2.8],
    size: [3.6, 1.9, 3.0],
    color: 0x7c3aed,
    accentHex: '#7C3AED',
    equip: 'rehab',
  },
  {
    id: 'nutrition',
    name: 'Nutrición Clínica',
    short: 'Nutrición',
    regex: /nutrici[oó]n|diet[eé]t|metabolis/i,
    pos: [4.4, 0, 2.8],
    size: [3.6, 1.9, 3.0],
    color: 0x059669,
    accentHex: '#059669',
    equip: 'desk',
  },
  {
    id: 'ai_hub',
    name: 'Núcleo IA y Recepción',
    short: 'Núcleo IA',
    regex: null,
    pos: [0, 0, 2.8],
    size: [3.6, 2.2, 3.0],
    color: 0x14b8a6,
    accentHex: '#14B8A6',
    equip: 'core',
  },
];

function buildRoomEquipment(equipType, accentColor) {
  const grp = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.1 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.35 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.3,
    metalness: 0.2,
    emissive: accentColor,
    emissiveIntensity: 0.18,
  });

  if (equipType === 'scanner') {
    // Escáner TAC / RM en anillo 3D
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.18, 16, 32), whiteMat);
    ring.position.set(0, 0.78, -0.2);
    grp.add(ring);
    const innerGlow = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.03, 12, 32), accentMat);
    innerGlow.position.set(0, 0.78, -0.05);
    grp.add(innerGlow);
    const table = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.12, 1.65), darkMat);
    table.position.set(0, 0.45, 0.25);
    grp.add(table);
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.7), whiteMat);
    base.position.set(0, 0.2, 0.45);
    grp.add(base);
  } else if (equipType === 'dental') {
    // Sillón odontológico ergonómico
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 0.18, 20), darkMat);
    base.position.set(0, 0.09, 0.1);
    grp.add(base);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 1.15), accentMat);
    seat.position.set(0, 0.38, 0.1);
    grp.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.7, 0.14), accentMat);
    back.position.set(0, 0.72, -0.45);
    back.rotation.x = -0.35;
    grp.add(back);
    const lampArm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.25, 10), whiteMat);
    lampArm.position.set(0.55, 0.65, -0.35);
    grp.add(lampArm);
  } else if (equipType === 'rehab') {
    // Camilla de fisioterapia + barras paralelas
    const mat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.9), accentMat);
    mat.position.set(-0.35, 0.05, 0.15);
    grp.add(mat);
    const railGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.5, 10);
    [-0.5, 0.5].forEach((zOff) => {
      const rail = new THREE.Mesh(railGeo, darkMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0.3, 0.62, zOff * 0.65);
      grp.add(rail);
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 20), whiteMat);
    ball.position.set(0.85, 0.28, -0.55);
    grp.add(ball);
  } else if (equipType === 'core') {
    // Núcleo Holográfico Central Higea IA
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.85, 0.22, 28), darkMat);
    pedestal.position.set(0, 0.11, 0);
    grp.add(pedestal);
    const holo = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.48, 1),
      new THREE.MeshStandardMaterial({
        color: 0x14b8a6,
        emissive: 0x0d9488,
        emissiveIntensity: 0.55,
        wireframe: true,
      })
    );
    holo.position.set(0, 1.05, 0);
    holo.name = 'ai_core_orb';
    grp.add(holo);
    const innerOrb = new THREE.Mesh(
      new THREE.SphereGeometry(0.26, 20, 20),
      new THREE.MeshStandardMaterial({
        color: 0x5eead4,
        emissive: 0x14b8a6,
        emissiveIntensity: 0.75,
        roughness: 0.15,
      })
    );
    innerOrb.position.set(0, 1.05, 0);
    grp.add(innerOrb);
  } else {
    // Consultorio clínico (camilla / escritorio médico + monitor)
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.65), whiteMat);
    desk.position.set(-0.35, 0.56, -0.4);
    grp.add(desk);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.34, 0.04), accentMat);
    screen.position.set(-0.35, 0.82, -0.55);
    grp.add(screen);
    const bed = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.16, 0.68), darkMat);
    bed.position.set(0.3, 0.42, 0.55);
    grp.add(bed);
  }

  return grp;
}

export default function AdminClinicDigitalTwin3D({
  dashboard,
  patients = [],
  users = [],
  appointments = [],
  patientAlerts = [],
  onSelectTab,
}) {
  const mountRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const rendererRef = useRef(null);
  const cameraGoalRef = useRef(null);
  const targetGoalRef = useRef(null);
  const autoRotateRef = useRef(true);
  const heatmapRef = useRef(false);
  const xrayRef = useRef(false);
  const selectedWingIdRef = useRef('ai_hub');
  const demandBoostRef = useRef(0);
  const roomStatusRef = useRef({});

  const [selectedWingId, setSelectedWingId] = useState('ai_hub');
  const [autoRotate, setAutoRotate] = useState(true);
  const [heatmapMode, setHeatmapMode] = useState(false);
  const [xrayMode, setXrayMode] = useState(false);
  const [demandBoostPct, setDemandBoostPct] = useState(0);
  const [roomStatusMap, setRoomStatusMap] = useState({
    general: 'operational',
    dental: 'operational',
    imaging: 'operational',
    physio: 'operational',
    nutrition: 'operational',
    ai_hub: 'operational',
  });

  autoRotateRef.current = autoRotate;
  heatmapRef.current = heatmapMode;
  xrayRef.current = xrayMode;
  selectedWingIdRef.current = selectedWingId;
  demandBoostRef.current = demandBoostPct;
  roomStatusRef.current = roomStatusMap;

  // Calcular métricas reales por consultorio desde BD
  const wingMetrics = useMemo(() => {
    const doctors = users.filter((u) => (u.roles || []).some((r) => r.name === 'doctor') && u.status === 'active');
    const upcomingAppts = appointments.filter((a) => a.status === 'scheduled' || a.status === 'confirmed');
    const urgentAlerts = patientAlerts.filter((a) => a.alert_level === 'urgent' || a.alert_level === 'watch');

    return WINGS_CONFIG.map((w) => {
      if (w.id === 'ai_hub') {
        const aiRuns = Number(dashboard?.ai_agent_runs) || 0;
        return {
          ...w,
          patientCount: patients.length,
          doctorCount: doctors.length,
          upcomingCount: upcomingAppts.length,
          alertCount: urgentAlerts.length,
          doctorsList: doctors.slice(0, 5),
          upcomingList: upcomingAppts.slice(0, 3),
          loadPct: Math.min(100, Math.max(25, Math.round((upcomingAppts.length / Math.max(1, doctors.length * 3)) * 100))),
          extraLabel: `${aiRuns} ejecuciones IA`,
        };
      }

      const areaPatients = patients.filter((p) =>
        (Array.isArray(p.assigned_areas) ? p.assigned_areas : []).some((a) => w.regex.test(a))
      );
      const areaDoctors = doctors.filter((d) => w.regex.test(d.specialty || ''));
      const areaAppts = upcomingAppts.filter((a) =>
        w.regex.test(a.medical_area || a.doctor?.specialty || '')
      );
      const areaPatientIds = new Set(areaPatients.map((p) => p.id));
      const areaAlerts = urgentAlerts.filter((al) => areaPatientIds.has(al.patient_id));
      const priorityCount = areaPatients.filter((p) => p.clinical_status !== 'stable').length;
      const loadPct = Math.min(
        100,
        Math.round(((areaPatients.length * 14 + areaAppts.length * 18) / Math.max(1, Math.max(1, areaDoctors.length) * 65)) * 100)
      );

      return {
        ...w,
        patientCount: areaPatients.length,
        doctorCount: areaDoctors.length,
        upcomingCount: areaAppts.length,
        alertCount: areaAlerts.length + priorityCount,
        doctorsList: areaDoctors,
        upcomingList: areaAppts.slice(0, 3),
        loadPct: Math.max(10, loadPct),
        extraLabel: `${areaDoctors.length} especialista(s)`,
      };
    });
  }, [dashboard, patients, users, appointments, patientAlerts]);

  const selectedWing = useMemo(
    () => wingMetrics.find((w) => w.id === selectedWingId) || wingMetrics[0],
    [wingMetrics, selectedWingId]
  );

  // Escena Three.js del Gemelo Digital 3D
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 440);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x071a21);
    scene.fog = new THREE.FogExp2(0x071a21, 0.022);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
    camera.position.set(11.5, 9.8, 12.2);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: true });
    rendererRef.current = renderer;
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.minDistance = 4.2;
    controls.maxDistance = 26;
    controls.target.set(0, 0.6, 0);
    controlsRef.current = controls;

    // Iluminación arquitectónica clínica
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.65));
    const hemi = new THREE.HemisphereLight(0x5eead4, 0x0f172a, 0.55);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.35);
    dirLight.position.set(10, 16, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    scene.add(dirLight);

    const rimLight = new THREE.PointLight(0x14b8a6, 2.2, 28);
    rimLight.position.set(-8, 6, -6);
    scene.add(rimLight);

    // Base arquitectónica + rejilla holográfica
    const basePlatform = new THREE.Mesh(
      new THREE.BoxGeometry(15.2, 0.36, 10.6),
      new THREE.MeshStandardMaterial({ color: 0x0f2933, roughness: 0.6, metalness: 0.25 })
    );
    basePlatform.position.set(0, -0.2, 0.1);
    basePlatform.receiveShadow = true;
    scene.add(basePlatform);

    const grid = new THREE.GridHelper(28, 28, 0x14b8a6, 0x113640);
    grid.position.y = -0.39;
    scene.add(grid);

    // Pasillo central luminoso
    const corridor = new THREE.Mesh(
      new THREE.PlaneGeometry(13.6, 1.65),
      new THREE.MeshStandardMaterial({
        color: 0x134e4a,
        emissive: 0x0d9488,
        emissiveIntensity: 0.2,
        roughness: 0.4,
      })
    );
    corridor.rotation.x = -Math.PI / 2;
    corridor.position.set(0, 0.005, 0.1);
    scene.add(corridor);

    // Construir los 6 módulos clínicos 3D interactivos
    const hitTargets = [];
    const roomRefs = {};
    const pulseOrbs = [];

    wingMetrics.forEach((wing) => {
      const roomGroup = new THREE.Group();
      roomGroup.position.set(wing.pos[0], 0, wing.pos[2]);
      const [rw, rh, rd] = wing.size;

      // Piso del consultorio (cambia color en modo mapa de calor)
      const floorMat = new THREE.MeshStandardMaterial({
        color: 0x133844,
        emissive: wing.color,
        emissiveIntensity: 0.12,
        roughness: 0.45,
        metalness: 0.15,
      });
      const floor = new THREE.Mesh(new THREE.BoxGeometry(rw, 0.08, rd), floorMat);
      floor.position.y = 0.04;
      floor.receiveShadow = true;
      floor.userData = { wingId: wing.id };
      roomGroup.add(floor);
      hitTargets.push(floor);

      // Paredes de cristal clínico translúcido
      const glassMat = new THREE.MeshPhysicalMaterial({
        color: wing.color,
        transparent: true,
        opacity: 0.18,
        roughness: 0.15,
        metalness: 0.1,
        transmission: 0.35,
      });
      const glassBox = new THREE.Mesh(new THREE.BoxGeometry(rw - 0.08, rh, rd - 0.08), glassMat);
      glassBox.position.y = rh / 2 + 0.08;
      glassBox.userData = { wingId: wing.id };
      roomGroup.add(glassBox);
      hitTargets.push(glassBox);

      // Marco LED superior del consultorio
      const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(rw - 0.06, rh, rd - 0.06));
      const lineMat = new THREE.LineBasicMaterial({ color: wing.color, transparent: true, opacity: 0.85 });
      const wireframe = new THREE.LineSegments(edges, lineMat);
      wireframe.position.y = rh / 2 + 0.08;
      roomGroup.add(wireframe);

      // Mobiliario médico 3D interior
      const equip = buildRoomEquipment(wing.equip, wing.color);
      equip.position.y = 0.08;
      roomGroup.add(equip);

      // Columna holográfica de carga/ocupación en esquina del consultorio
      const barHeight = Math.max(0.45, (wing.loadPct / 100) * 2.1);
      const barMat = new THREE.MeshStandardMaterial({
        color: wing.alertCount > 0 ? 0xf59e0b : wing.color,
        emissive: wing.alertCount > 0 ? 0xef4444 : wing.color,
        emissiveIntensity: 0.65,
        transparent: true,
        opacity: 0.88,
      });
      const metricBar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, barHeight, 16), barMat);
      metricBar.position.set(rw / 2 - 0.35, 0.08 + barHeight / 2, -rd / 2 + 0.35);
      roomGroup.add(metricBar);

      // Baliza flotante sobre el techo
      const beacon = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshStandardMaterial({
          color: wing.alertCount > 0 ? 0xf43f5e : 0x5eead4,
          emissive: wing.alertCount > 0 ? 0xe11d48 : wing.color,
          emissiveIntensity: 0.85,
        })
      );
      beacon.position.set(0, rh + 0.55, 0);
      roomGroup.add(beacon);

      // Línea de flujo de datos hacia el Núcleo IA central (0, 0.08, 2.8)
      if (wing.id !== 'ai_hub') {
        const start = new THREE.Vector3(wing.pos[0], 0.09, wing.pos[2]);
        const end = new THREE.Vector3(0, 0.09, 2.8);
        const pulse = new THREE.Mesh(
          new THREE.SphereGeometry(0.09, 12, 12),
          new THREE.MeshBasicMaterial({ color: 0x5eead4 })
        );
        scene.add(pulse);
        pulseOrbs.push({ mesh: pulse, start, end, phase: Math.random() });
      }

      scene.add(roomGroup);
      roomRefs[wing.id] = { roomGroup, floorMat, glassMat, lineMat, beacon, wing };
    });

    // Raycaster para seleccionar consultorios haciendo clic en el modelo 3D
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const onPointerDown = (ev) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(hitTargets, false);
      if (hits.length > 0) {
        const hitId = hits[0].object?.userData?.wingId;
        if (hitId) setSelectedWingId(hitId);
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onResize = () => {
      if (!container) return;
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 440);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      controls.autoRotate = autoRotateRef.current && !cameraGoalRef.current;
      controls.autoRotateSpeed = 0.65;

      // Vuelo suave de cámara al enfocar una sala o preset
      if (cameraGoalRef.current && targetGoalRef.current) {
        camera.position.lerp(cameraGoalRef.current, 0.08);
        controls.target.lerp(targetGoalRef.current, 0.08);
        if (camera.position.distanceTo(cameraGoalRef.current) < 0.08) {
          cameraGoalRef.current = null;
          targetGoalRef.current = null;
        }
      }
      controls.update();

      // Animar balizas, núcleo IA, modo Rayos-X, estado de sala y mapa de calor con simulador de pico
      const simMultiplier = 1 + demandBoostRef.current / 100;
      Object.values(roomRefs).forEach(({ roomGroup, floorMat, glassMat, beacon, wing }) => {
        const isSelected = selectedWingIdRef.current === wing.id;
        const roomState = roomStatusRef.current[wing.id] || 'operational';
        const effectiveLoad = Math.min(100, Math.round(wing.loadPct * simMultiplier));

        beacon.rotation.y = t * (isSelected ? 2.6 : 1.4);
        beacon.position.y = wing.size[1] + 0.52 + Math.sin(t * 2.4 + wing.pos[0]) * 0.1;
        const beaconScale = isSelected ? 1.28 : 1;
        beacon.scale.set(beaconScale, beaconScale, beaconScale);

        if (beacon.material) {
          const stateHex = ROOM_STATUS_META[roomState]?.hex || wing.color;
          beacon.material.color.setHex(roomState === 'operational' ? wing.color : stateHex);
          beacon.material.emissive.setHex(roomState === 'operational' ? wing.color : stateHex);
        }

        const aiOrb = roomGroup.getObjectByName('ai_core_orb');
        if (aiOrb) {
          aiOrb.rotation.y = t * 0.85;
          aiOrb.rotation.x = t * 0.45;
        }

        glassMat.wireframe = Boolean(xrayRef.current);

        if (roomState !== 'operational') {
          const stateHex = ROOM_STATUS_META[roomState]?.hex || 0xf59e0b;
          floorMat.emissive.setHex(stateHex);
          floorMat.emissiveIntensity = 0.42;
          glassMat.opacity = xrayRef.current ? 0.55 : 0.22;
        } else if (heatmapRef.current || demandBoostRef.current > 0) {
          const heatColor =
            effectiveLoad >= 75 ? 0xef4444 : effectiveLoad >= 45 ? 0xf59e0b : 0x10b981;
          floorMat.emissive.setHex(heatColor);
          floorMat.emissiveIntensity = isSelected ? 0.68 : 0.5;
          glassMat.opacity = xrayRef.current ? 0.55 : 0.24;
        } else {
          floorMat.emissive.setHex(wing.color);
          floorMat.emissiveIntensity = isSelected ? 0.42 : 0.14;
          glassMat.opacity = xrayRef.current ? 0.55 : 0.18;
        }
      });

      // Animar pulsos de datos fluyendo hacia el Núcleo IA (aceleran con demanda pico)
      const pulseSpeed = 0.42 * (1 + demandBoostRef.current / 140);
      pulseOrbs.forEach((p) => {
        const prog = (t * pulseSpeed + p.phase) % 1;
        p.mesh.position.lerpVectors(p.start, p.end, prog);
      });

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      controls.dispose();
      renderer.dispose();
    };
  }, [wingMetrics]);

  const setCameraPreset = (preset) => {
    if (preset === 'top') {
      cameraGoalRef.current = new THREE.Vector3(0, 17.5, 0.01);
      targetGoalRef.current = new THREE.Vector3(0, 0, 0);
    } else if (preset === 'iso') {
      cameraGoalRef.current = new THREE.Vector3(11.5, 9.8, 12.2);
      targetGoalRef.current = new THREE.Vector3(0, 0.6, 0);
    }
  };

  const focusSelectedWing = (wingObj = selectedWing) => {
    if (!wingObj) return;
    setAutoRotate(false);
    const [wx, , wz] = wingObj.pos;
    cameraGoalRef.current = new THREE.Vector3(wx + 3.6, 4.4, wz + 4.4);
    targetGoalRef.current = new THREE.Vector3(wx, 0.75, wz);
  };

  const handleCaptureSnapshot = () => {
    const renderer = rendererRef.current;
    if (!renderer?.domElement) return;
    try {
      const dataUrl = renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `higea-gemelo-3d-${selectedWing.id}-${new Date().toISOString().slice(0, 10)}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch {
      // ignore
    }
  };

  const selectedRoomStatus = roomStatusMap[selectedWing.id] || 'operational';
  const selectedStatusMeta = ROOM_STATUS_META[selectedRoomStatus] || ROOM_STATUS_META.operational;
  const selectedIot = ROOM_IOT_SPECS[selectedWing.id] || ROOM_IOT_SPECS.general;
  const effectiveSelectedLoad = Math.min(100, Math.round(selectedWing.loadPct * (1 + demandBoostPct / 100)));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
      {/* Barra superior de controles del Gemelo Digital */}
      <div className="higea-card" style={{ padding: '1rem 1.2rem', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
          {wingMetrics.map((w) => {
            const active = selectedWingId === w.id;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => setSelectedWingId(w.id)}
                style={{
                  border: active ? `1.5px solid ${w.accentHex}` : '1px solid rgba(15, 23, 42, 0.1)',
                  backgroundColor: active ? '#F0FDFA' : '#FFFFFF',
                  color: active ? '#0F766E' : '#475569',
                  borderRadius: '999px',
                  padding: '0.34rem 0.78rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.32rem',
                }}
              >
                <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: w.accentHex }} />
                {w.short}
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.42rem' }}>
          <button
            type="button"
            onClick={() => focusSelectedWing(selectedWing)}
            className="btn-primary"
            style={{ padding: '0.42rem 0.78rem', fontSize: '0.75rem' }}
          >
            <Crosshair size={14} /> Enfocar Sala
          </button>
          <button
            type="button"
            onClick={() => setHeatmapMode((v) => !v)}
            className="btn-ghost-light"
            style={{
              padding: '0.42rem 0.78rem',
              fontSize: '0.75rem',
              backgroundColor: heatmapMode ? '#FEF3C7' : undefined,
              color: heatmapMode ? '#B45309' : undefined,
              borderColor: heatmapMode ? 'rgba(245, 158, 11, 0.4)' : undefined,
            }}
          >
            <Flame size={14} /> {heatmapMode ? 'Mapa Calor: ON' : 'Mapa Calor'}
          </button>
          <button
            type="button"
            onClick={() => setXrayMode((v) => !v)}
            className="btn-ghost-light"
            style={{
              padding: '0.42rem 0.78rem',
              fontSize: '0.75rem',
              backgroundColor: xrayMode ? '#E0F2FE' : undefined,
              color: xrayMode ? '#0369A1' : undefined,
              borderColor: xrayMode ? 'rgba(2, 132, 199, 0.4)' : undefined,
            }}
          >
            <Layers size={14} /> {xrayMode ? 'Rayos-X: ON' : 'Planos / Rayos-X'}
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className="btn-ghost-light"
            style={{ padding: '0.42rem 0.74rem', fontSize: '0.75rem' }}
          >
            <RotateCw size={14} /> {autoRotate ? 'Pausar' : 'Girar'}
          </button>
          <button
            type="button"
            onClick={() => setCameraPreset('iso')}
            className="btn-ghost-light"
            style={{ padding: '0.42rem 0.7rem', fontSize: '0.75rem' }}
          >
            <Eye size={14} /> Global
          </button>
          <button
            type="button"
            onClick={() => setCameraPreset('top')}
            className="btn-ghost-light"
            style={{ padding: '0.42rem 0.7rem', fontSize: '0.75rem' }}
          >
            <Maximize2 size={14} /> Planta
          </button>
          <button
            type="button"
            onClick={handleCaptureSnapshot}
            className="btn-ghost-light"
            style={{ padding: '0.42rem 0.74rem', fontSize: '0.75rem', color: '#0F766E' }}
          >
            <Camera size={14} /> Captura HD
          </button>
        </div>

        {/* Simulador en tiempo real de saturación / hora pico en el Gemelo 3D */}
        <div
          style={{
            width: '100%',
            paddingTop: '0.6rem',
            borderTop: '1px solid rgba(15, 23, 42, 0.07)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.85rem',
            flexWrap: 'wrap',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem', fontSize: '0.74rem', fontWeight: 700, color: '#0F172A' }}>
            <Sparkles size={14} color="#0D9488" /> Simulador de Demanda Pico 3D:
          </span>
          <input
            type="range"
            min={0}
            max={100}
            step={10}
            value={demandBoostPct}
            onChange={(e) => setDemandBoostPct(Number(e.target.value))}
            style={{ flex: 1, minWidth: '160px', accentColor: '#0D9488' }}
          />
          <span
            className="higea-tabular"
            style={{
              fontSize: '0.74rem',
              fontWeight: 800,
              padding: '0.18rem 0.58rem',
              borderRadius: '999px',
              backgroundColor: demandBoostPct >= 60 ? 'rgba(239, 68, 68, 0.14)' : 'rgba(13, 148, 136, 0.12)',
              color: demandBoostPct >= 60 ? '#B91C1C' : '#0F766E',
            }}
          >
            +{demandBoostPct}% carga proyectada
          </span>
        </div>
      </div>

      {/* Layout Principal: Visor 3D + Inspector Ejecutivo del Consultorio */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.75fr) minmax(290px, 1fr)', gap: '1.1rem', alignItems: 'start' }}>
        {/* Canvas 3D */}
        <section
          className="higea-card"
          style={{
            padding: 0,
            overflow: 'hidden',
            position: 'relative',
            minHeight: '470px',
            backgroundColor: '#071A21',
            border: '1px solid rgba(20, 184, 166, 0.25)',
          }}
        >
          <div ref={mountRef} style={{ width: '100%', height: '470px', cursor: 'grab' }} />
          <div
            style={{
              position: 'absolute',
              top: '14px',
              left: '14px',
              padding: '0.42rem 0.78rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(7, 26, 33, 0.78)',
              border: '1px solid rgba(94, 234, 212, 0.28)',
              color: '#CCFBF1',
              fontSize: '0.72rem',
              fontWeight: 700,
              backdropFilter: 'blur(8px)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
            }}
          >
            <Building2 size={13} color="#2DD4BF" /> Gemelo Digital 3D · Haz clic en un consultorio para inspeccionar
          </div>
        </section>

        {/* Inspector en tiempo real del ala seleccionada */}
        <aside className="higea-card" style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem', fontSize: '0.7rem', fontWeight: 700, color: selectedWing.accentHex, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              <Activity size={13} /> Telemetría en Vivo
            </div>
            <h3 style={{ margin: '0.18rem 0 0', fontFamily: 'var(--font-display)', fontSize: '1.18rem', color: '#0F172A' }}>
              {selectedWing.name}
            </h3>
            <div style={{ fontSize: '0.76rem', color: '#64748B', marginTop: '0.15rem' }}>
              {selectedWing.extraLabel}
            </div>
          </div>

          {/* Barra de ocupación con simulación en vivo */}
          <div style={{ padding: '0.8rem', borderRadius: '14px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.06)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', fontWeight: 700, marginBottom: '0.38rem' }}>
              <span style={{ color: '#475569' }}>
                Carga Operativa {demandBoostPct > 0 ? `(Pico +${demandBoostPct}%)` : 'Actual'}
              </span>
              <span className="higea-tabular" style={{ color: effectiveSelectedLoad >= 75 ? '#DC2626' : selectedWing.accentHex }}>
                {effectiveSelectedLoad}%
              </span>
            </div>
            <div style={{ height: '9px', borderRadius: '999px', backgroundColor: '#E2E8F0', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${effectiveSelectedLoad}%`,
                  height: '100%',
                  borderRadius: '999px',
                  backgroundColor: effectiveSelectedLoad >= 75 ? '#EF4444' : effectiveSelectedLoad >= 45 ? '#F59E0B' : selectedWing.accentHex,
                  transition: 'width 0.35s ease',
                }}
              />
            </div>
          </div>

          {/* Control Gerencial de Estado Operativo de la Sala (reflejado en el 3D al instante) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.38rem' }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
              Control Operativo de Sala (En Vivo en 3D)
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.35rem' }}>
              {Object.entries(ROOM_STATUS_META).map(([key, meta]) => {
                const active = selectedRoomStatus === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setRoomStatusMap((prev) => ({ ...prev, [selectedWing.id]: key }))}
                    style={{
                      border: active ? `1.5px solid ${meta.color}` : '1px solid rgba(15, 23, 42, 0.1)',
                      backgroundColor: active ? meta.bg : '#FFFFFF',
                      color: active ? meta.color : '#475569',
                      borderRadius: '10px',
                      padding: '0.38rem 0.3rem',
                      fontSize: '0.69rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.22rem',
                    }}
                  >
                    {key === 'operational' ? <CheckCircle2 size={11} /> : key === 'maintenance' ? <Wrench size={11} /> : <ShieldCheck size={11} />}
                    {key === 'sanitizing' ? 'UV-C' : meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Telemetría IoT y Equipamiento Biomédico */}
          <div style={{ padding: '0.75rem 0.85rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.07)', display: 'flex', flexDirection: 'column', gap: '0.32rem', fontSize: '0.73rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 700, color: '#0F172A' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.28rem' }}>
                <Thermometer size={13} color="#0D9488" /> Telemetría IoT de Sala
              </span>
              <span style={{ fontSize: '0.67rem', padding: '0.12rem 0.45rem', borderRadius: '999px', backgroundColor: selectedStatusMeta.bg, color: selectedStatusMeta.color }}>
                {selectedStatusMeta.label}
              </span>
            </div>
            <div style={{ color: '#475569' }}>
              Clima: <strong>{selectedIot.temp}</strong> · Humedad: <strong>{selectedIot.humidity}</strong> · Aire: <strong>{selectedIot.air}</strong>
            </div>
            <div style={{ color: '#0F766E', fontWeight: 600 }}>Equipo: {selectedIot.equipment}</div>
          </div>

          {/* Métricas del área */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
            <div style={{ padding: '0.75rem', borderRadius: '13px', backgroundColor: '#F0FDFA', border: '1px solid rgba(13, 148, 136, 0.16)' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.67rem', fontWeight: 700, color: '#0F766E', textTransform: 'uppercase' }}>
                <Users size={12} /> Pacientes
              </div>
              <div className="higea-tabular" style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0F172A', marginTop: '0.12rem' }}>
                {selectedWing.patientCount}
              </div>
            </div>
            <div style={{ padding: '0.75rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.07)' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.67rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                <Stethoscope size={12} /> Doctores
              </div>
              <div className="higea-tabular" style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0F172A', marginTop: '0.12rem' }}>
                {selectedWing.doctorCount}
              </div>
            </div>
            <div style={{ padding: '0.75rem', borderRadius: '13px', backgroundColor: '#F8FAFC', border: '1px solid rgba(15, 23, 42, 0.07)' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.67rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
                <Calendar size={12} /> Citas Activas
              </div>
              <div className="higea-tabular" style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0F172A', marginTop: '0.12rem' }}>
                {selectedWing.upcomingCount}
              </div>
            </div>
            <div style={{ padding: '0.75rem', borderRadius: '13px', backgroundColor: selectedWing.alertCount > 0 ? '#FEF2F2' : '#F8FAFC', border: selectedWing.alertCount > 0 ? '1px solid rgba(239, 68, 68, 0.25)' : '1px solid rgba(15, 23, 42, 0.07)' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem', fontSize: '0.67rem', fontWeight: 700, color: selectedWing.alertCount > 0 ? '#B91C1C' : '#475569', textTransform: 'uppercase' }}>
                <AlertTriangle size={12} /> Alertas
              </div>
              <div className="higea-tabular" style={{ fontSize: '1.35rem', fontWeight: 800, color: selectedWing.alertCount > 0 ? '#B91C1C' : '#0F172A', marginTop: '0.12rem' }}>
                {selectedWing.alertCount}
              </div>
            </div>
          </div>

          {/* Especialistas y próximas citas reales de la sala */}
          {Array.isArray(selectedWing.doctorsList) && selectedWing.doctorsList.length > 0 && (
            <div style={{ fontSize: '0.74rem', color: '#475569', display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
              <strong style={{ fontSize: '0.68rem', textTransform: 'uppercase', color: '#64748B' }}>
                Especialistas asignados
              </strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3rem' }}>
                {selectedWing.doctorsList.map((doc) => (
                  <span
                    key={doc.id}
                    style={{
                      fontSize: '0.71rem',
                      fontWeight: 600,
                      padding: '0.18rem 0.52rem',
                      borderRadius: '999px',
                      backgroundColor: '#F0FDFA',
                      color: '#0F766E',
                      border: '1px solid rgba(13, 148, 136, 0.2)',
                    }}
                  >
                    {doc.full_name}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', paddingTop: '0.2rem' }}>
            <button
              type="button"
              onClick={() => onSelectTab?.('patients')}
              className="btn-primary"
              style={{ width: '100%', justifyContent: 'center', padding: '0.58rem', fontSize: '0.8rem' }}
            >
              <Users size={14} /> Gestionar Pacientes del Área
            </button>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.4rem' }}>
              <button
                type="button"
                onClick={() => onSelectTab?.(selectedWing.id === 'ai_hub' ? 'ai_governance' : 'appointments')}
                className="btn-ghost-light"
                style={{ justifyContent: 'center', padding: '0.52rem', fontSize: '0.75rem' }}
              >
                {selectedWing.id === 'ai_hub' ? <Cpu size={13} /> : <Calendar size={13} />}
                {selectedWing.id === 'ai_hub' ? 'Gobernanza IA' : 'Agenda'}
              </button>
              <button
                type="button"
                onClick={() => onSelectTab?.('finance_health')}
                className="btn-ghost-light"
                style={{ justifyContent: 'center', padding: '0.52rem', fontSize: '0.75rem', color: '#0F766E' }}
              >
                <DollarSign size={13} /> Finanzas
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
