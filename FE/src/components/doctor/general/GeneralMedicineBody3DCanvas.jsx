import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  Loader2,
  RotateCcw,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  ATLAS_SYSTEMS,
  ATLAS_PRESETS,
  ORGAN_SYSTEMS,
  formatAnatomyLabel,
} from './humanAtlasConfig';

export { ORGAN_SYSTEMS };

// ============================================================================
// CONSTRUCTORES PROCEDURALES COMPLEMENTARIOS (SENSORIAL, ENDOCRINO, LINFÁTICO, ESTÓMAGO)
// ============================================================================
function buildSensoryGroup() {
  const g = new THREE.Group();
  g.name = 'sensory_procedural';
  const scleraMat = new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.14, clearcoat: 0.9 });
  const irisMat = new THREE.MeshPhysicalMaterial({ color: 0x0284c7, roughness: 0.2, clearcoat: 0.85 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const nerveMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 });
  const earMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 });

  [-1, 1].forEach((side) => {
    const eye = new THREE.Group();
    eye.position.set(side * 0.034, 0.81, 0.082);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.0125, 20, 16), scleraMat);
    globe.name = side === 1 ? 'Globo ocular (Izq.)' : 'Globo ocular (Der.)';
    const iris = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0058, 0.002, 16), irisMat);
    iris.rotation.x = Math.PI / 2;
    iris.position.z = 0.0118;
    iris.name = side === 1 ? 'Iris y córnea (Izq.)' : 'Iris y córnea (Der.)';
    const pupil = new THREE.Mesh(new THREE.CylinderGeometry(0.0028, 0.0028, 0.0024, 14), pupilMat);
    pupil.rotation.x = Math.PI / 2;
    pupil.position.z = 0.0122;
    pupil.name = side === 1 ? 'Pupila (Izq.)' : 'Pupila (Der.)';

    const opticCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, -0.012),
      new THREE.Vector3(-side * 0.014, -0.004, -0.048),
      new THREE.Vector3(-side * 0.032, -0.006, -0.068),
    ]);
    const optic = new THREE.Mesh(new THREE.TubeGeometry(opticCurve, 12, 0.0026, 8, false), nerveMat);
    optic.name = side === 1 ? 'Nervio óptico (Izq.)' : 'Nervio óptico (Der.)';
    eye.add(globe, iris, pupil, optic);
    g.add(eye);

    // Cóclea y vestíbulo del oído interno
    const cochlea = new THREE.Mesh(new THREE.TorusKnotGeometry(0.0075, 0.0022, 32, 8, 2, 3), earMat);
    cochlea.position.set(side * 0.066, 0.785, -0.004);
    cochlea.name = side === 1 ? 'Cóclea y oído interno (Izq.)' : 'Cóclea y oído interno (Der.)';
    g.add(cochlea);
  });
  return g;
}

function buildEndocrineExtrasGroup() {
  const g = new THREE.Group();
  g.name = 'endocrine_procedural';
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x9333ea, roughness: 0.35, clearcoat: 0.35 });

  // Glándula tiroides (mariposa en cuello anterior)
  [-1, 1].forEach((side) => {
    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.016, 18, 14), mat);
    lobe.scale.set(0.75, 1.45, 0.72);
    lobe.position.set(side * 0.019, 0.625, 0.044);
    lobe.name = side === 1 ? 'Lóbulo tiroideo (Izq.)' : 'Lóbulo tiroideo (Der.)';
    g.add(lobe);
  });
  const isthmus = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.01), mat);
  isthmus.position.set(0, 0.618, 0.048);
  isthmus.name = 'Istmo de la glándula tiroides';
  g.add(isthmus);

  // Glándulas suprarrenales sobre ambos riñones
  const adrL = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.022, 12), mat);
  adrL.position.set(0.064, 0.365, -0.028);
  adrL.name = 'Glándula suprarrenal (Izq.)';
  const adrR = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.022, 12), mat);
  adrR.position.set(-0.062, 0.352, -0.018);
  adrR.name = 'Glándula suprarrenal (Der.)';
  g.add(adrL, adrR);

  // Hipófisis (glándula pituitaria)
  const pit = new THREE.Mesh(new THREE.SphereGeometry(0.008, 14, 12), mat);
  pit.position.set(0, 0.79, 0.012);
  pit.name = 'Glándula hipófisis (Pituitaria)';
  g.add(pit);

  return g;
}

function buildLymphNodesGroup() {
  const g = new THREE.Group();
  g.name = 'lymph_nodes_procedural';
  const nodeMat = new THREE.MeshPhysicalMaterial({ color: 0x2e9e6b, roughness: 0.38, clearcoat: 0.25 });
  const vesselMat = new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.45 });

  // Conducto torácico linfático
  const ductCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.008, 0.26, -0.025),
    new THREE.Vector3(0.006, 0.42, -0.028),
    new THREE.Vector3(-0.012, 0.56, -0.018),
    new THREE.Vector3(0.028, 0.61, 0.002),
  ]);
  const duct = new THREE.Mesh(new THREE.TubeGeometry(ductCurve, 22, 0.0032, 8, false), vesselMat);
  duct.name = 'Conducto torácico linfático';
  g.add(duct);

  // Cadenas ganglionares cervicales, axilares e inguinales
  const chains = [
    { label: 'Ganglio cervical', pts: [[0.048, 0.68, 0.012], [-0.048, 0.68, 0.012], [0.052, 0.64, 0.015], [-0.052, 0.64, 0.015]] },
    { label: 'Ganglio axilar', pts: [[0.17, 0.52, -0.01], [-0.17, 0.52, -0.01], [0.185, 0.49, -0.015], [-0.185, 0.49, -0.015]] },
    { label: 'Ganglio inguinal', pts: [[0.088, 0.02, 0.055], [-0.088, 0.02, 0.055], [0.075, -0.015, 0.052], [-0.075, -0.015, 0.052]] },
  ];
  chains.forEach((c) => {
    c.pts.forEach(([x, y, z], idx) => {
      const n = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 12, 10), nodeMat);
      n.scale.set(0.85, 1.3, 0.8);
      n.position.set(x, y, z);
      n.name = `${c.label} ${idx % 2 === 0 ? '(Izq.)' : '(Der.)'}`;
      g.add(n);
    });
  });
  return g;
}

function buildStomachAndEsophagusGroup() {
  const g = new THREE.Group();
  g.name = 'stomach_procedural';
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xc98268, roughness: 0.42, clearcoat: 0.28 });

  const esoCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.65, 0.008),
    new THREE.Vector3(0.005, 0.52, -0.004),
    new THREE.Vector3(0.022, 0.39, 0.016),
  ]);
  const eso = new THREE.Mesh(new THREE.TubeGeometry(esoCurve, 18, 0.011, 10, false), mat);
  eso.name = 'Esófago torácico';

  const stCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.022, 0.39, 0.016),
    new THREE.Vector3(0.074, 0.38, 0.032),
    new THREE.Vector3(0.076, 0.315, 0.044),
    new THREE.Vector3(0.026, 0.285, 0.038),
    new THREE.Vector3(-0.012, 0.302, 0.026),
  ]);
  const stomach = new THREE.Mesh(new THREE.TubeGeometry(stCurve, 24, 0.028, 14, false), mat);
  stomach.name = 'Estómago (Fondo y cuerpo gástrico)';
  g.add(eso, stomach);
  return g;
}

function buildPeripheralNervesGroup() {
  const g = new THREE.Group();
  g.name = 'peripheral_nerves_procedural';
  const mat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.45 });
  [-1, 1].forEach((side) => {
    // Plexo braquial -> nervio mediano/radial
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.018, 0.60, -0.03),
      new THREE.Vector3(side * 0.14, 0.55, -0.02),
      new THREE.Vector3(side * 0.23, 0.36, -0.01),
      new THREE.Vector3(side * 0.29, 0.12, 0.01),
      new THREE.Vector3(side * 0.34, -0.04, 0.02),
    ]);
    const armN = new THREE.Mesh(new THREE.TubeGeometry(armCurve, 22, 0.0038, 8, false), mat);
    armN.name = side === 1 ? 'Plexo braquial y nervio mediano (Izq.)' : 'Plexo braquial y nervio mediano (Der.)';
    g.add(armN);

    // Nervio ciático -> tibial
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.028, 0.16, -0.05),
      new THREE.Vector3(side * 0.095, 0.02, -0.04),
      new THREE.Vector3(side * 0.11, -0.34, -0.025),
      new THREE.Vector3(side * 0.095, -0.74, -0.02),
    ]);
    const legN = new THREE.Mesh(new THREE.TubeGeometry(legCurve, 22, 0.0046, 8, false), mat);
    legN.name = side === 1 ? 'Nervio ciático (Izq.)' : 'Nervio ciático (Der.)';
    g.add(legN);
  });
  return g;
}

function buildMajorVesselsComplement(isArtery) {
  const g = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({
    color: isArtery ? 0xdc2626 : 0x2563eb,
    roughness: 0.34,
    clearcoat: 0.35,
  });
  const xOff = isArtery ? 0.01 : -0.014;
  // Aorta descendente o Vena Cava
  const trunkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(xOff, 0.54, -0.012),
    new THREE.Vector3(xOff, 0.32, -0.024),
    new THREE.Vector3(xOff, 0.12, -0.02),
  ]);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(trunkCurve, 20, isArtery ? 0.012 : 0.013, 10, false), mat);
  trunk.name = isArtery ? 'Arteria aorta descendente' : 'Vena cava inferior';
  g.add(trunk);

  [-1, 1].forEach((side) => {
    // Carótida / Yugular
    const neck = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.025, 0.54, 0.005),
          new THREE.Vector3(side * 0.036, 0.67, 0.008),
          new THREE.Vector3(side * 0.038, 0.78, 0.005),
        ]),
        14,
        0.005,
        8,
        false
      ),
      mat
    );
    neck.name = isArtery
      ? `Arteria carótida común (${side === 1 ? 'Izq.' : 'Der.'})`
      : `Vena yugular interna (${side === 1 ? 'Izq.' : 'Der.'})`;
    g.add(neck);

    // Subclavia -> Braquial
    const arm = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * 0.03, 0.54, 0.0),
          new THREE.Vector3(side * 0.16, 0.54, -0.01),
          new THREE.Vector3(side * 0.24, 0.34, 0.005),
          new THREE.Vector3(side * 0.30, 0.08, 0.018),
        ]),
        18,
        0.0046,
        8,
        false
      ),
      mat
    );
    arm.name = isArtery
      ? `Arteria braquial (${side === 1 ? 'Izq.' : 'Der.'})`
      : `Vena basílica y braquial (${side === 1 ? 'Izq.' : 'Der.'})`;
    g.add(arm);

    // Ilíaca -> Femoral -> Tibial
    const leg = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(xOff, 0.12, -0.02),
          new THREE.Vector3(side * 0.09, -0.02, 0.015),
          new THREE.Vector3(side * 0.10, -0.38, 0.012),
          new THREE.Vector3(side * 0.09, -0.78, 0.005),
        ]),
        20,
        0.0058,
        8,
        false
      ),
      mat
    );
    leg.name = isArtery
      ? `Arteria femoral y tibial (${side === 1 ? 'Izq.' : 'Der.'})`
      : `Vena safena y femoral (${side === 1 ? 'Izq.' : 'Der.'})`;
    g.add(leg);
  });
  return g;
}

// ============================================================================
// COMPONENTE PRINCIPAL: ATLAS HUMANO 3D CLÍNICO INTERACTIVO (15 SISTEMAS M/F)
// ============================================================================
export default function GeneralMedicineBody3DCanvas({
  systolicBp = 120,
  diastolicBp = 78,
  heartRateBpm = 74,
  respiratoryRate = 16,
  temperatureC = 36.6,
  spo2Pct = 98,
  bloodGlucose = 98,
  patientGender = 'M',
  systemFindings = {},
  selectedSystem = 'cardiovascular',
  onSelectSystem,
  height = 610,
}) {
  const mountRef = useRef(null);

  const [sex, setSex] = useState(patientGender === 'F' ? 'female' : 'male');
  const [visibleSystems, setVisibleSystems] = useState(() => ({ ...ATLAS_PRESETS.clinical }));
  const [activePreset, setActivePreset] = useState('clinical');
  const [explodePct, setExplodePct] = useState(0);
  const [autoRotate, setAutoRotate] = useState(false);
  const [loadingMap, setLoadingMap] = useState({});
  const [inspectedPart, setInspectedPart] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [expanded, setExpanded] = useState(false);

  // Permitir salir de pantalla completa con la tecla Escape
  useEffect(() => {
    if (!expanded) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [expanded]);

  // Sincronizar sexo automáticamente al cambiar de paciente (Masculino vs Femenino)
  useEffect(() => {
    if (patientGender === 'F') setSex('female');
    else if (patientGender === 'M') setSex('male');
  }, [patientGender]);

  const propsRef = useRef({});
  useEffect(() => {
    propsRef.current = {
      systolicBp,
      diastolicBp,
      heartRateBpm,
      respiratoryRate,
      temperatureC,
      spo2Pct,
      bloodGlucose,
      sex,
      visibleSystems,
      explodePct,
      autoRotate,
      systemFindings,
      selectedSystem,
      onSelectSystem,
    };
  }, [
    systolicBp,
    diastolicBp,
    heartRateBpm,
    respiratoryRate,
    temperatureC,
    spo2Pct,
    bloodGlucose,
    sex,
    visibleSystems,
    explodePct,
    autoRotate,
    systemFindings,
    selectedSystem,
    onSelectSystem,
  ]);

  const cameraPresetRef = useRef(null);
  const loadedSystemsRef = useRef({});
  const systemGroupsRef = useRef({});
  const explodableMeshesRef = useRef([]);
  const allMeshesRef = useRef([]);
  const pulseTargetsRef = useRef({ heart: null, lungs: null, arteries: [], urinary: [], endocrine: [] });

  const toggleSystem = (id) => {
    setActivePreset('custom');
    setVisibleSystems((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const applyPreset = (key) => {
    setActivePreset(key);
    if (key === 'none') {
      setVisibleSystems(ATLAS_SYSTEMS.reduce((acc, s) => ({ ...acc, [s.id]: false }), {}));
    } else if (ATLAS_PRESETS[key]) {
      setVisibleSystems({ ...ATLAS_PRESETS[key] });
    }
  };

  const visiblePiecesCount = useMemo(
    () => ATLAS_SYSTEMS.reduce((acc, s) => acc + (visibleSystems[s.id] ? s.pieces : 0), 0),
    [visibleSystems]
  );

  // Inicialización de escena Three.js y carga perezosa (lazy-load + caché) de todos los GLB médicos reales
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const w = container.clientWidth || 720;
    const h = container.clientHeight || height;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x061922);
    scene.fog = new THREE.Fog(0x061922, 8, 18);

    const camera = new THREE.PerspectiveCamera(34, w / h, 0.05, 30);
    camera.position.set(0.52, 1.02, 3.35);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.65;
    controls.maxDistance = 5.4;
    controls.target.set(0, 0.92, 0);

    // Iluminación de estudio médico Higea (idéntica a los demás visores 3D)
    scene.add(new THREE.AmbientLight(0xdbeafe, 0.72));
    const keyLight = new THREE.DirectionalLight(0xfffcf5, 1.65);
    keyLight.position.set(2.5, 4.2, 3.2);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0x5eead4, 0.75);
    fillLight.position.set(-3.0, 2.2, 1.5);
    scene.add(fillLight);
    const backLight = new THREE.DirectionalLight(0x38bdf8, 0.72);
    backLight.position.set(0, 2.6, -3.2);
    scene.add(backLight);

    // Pedestal circular luminoso institucional Higea
    const floorRing = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.58, 72),
      new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    floorRing.rotation.x = -Math.PI / 2;
    floorRing.position.y = 0.005;
    scene.add(floorRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.392, 72),
      new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.007;
    scene.add(innerRing);

    const floorDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.56, 72),
      new THREE.MeshBasicMaterial({ color: 0x0d9488, transparent: true, opacity: 0.1, side: THREE.DoubleSide })
    );
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = 0.002;
    scene.add(floorDisc);

    // Raíz maestra del Atlas (desplazada +0.915 en Y para que los pies apoyen en y = 0)
    const atlasRoot = new THREE.Group();
    atlasRoot.position.y = 0.915;
    scene.add(atlasRoot);

    // Crear un contenedor por cada uno de los 15 sistemas anatómicos
    const sysGroups = {};
    ATLAS_SYSTEMS.forEach((sys) => {
      const grp = new THREE.Group();
      grp.name = `system_${sys.id}`;
      grp.visible = Boolean(propsRef.current.visibleSystems?.[sys.id]);
      atlasRoot.add(grp);
      sysGroups[sys.id] = grp;
    });
    systemGroupsRef.current = sysGroups;
    loadedSystemsRef.current = {};
    explodableMeshesRef.current = [];
    allMeshesRef.current = [];
    pulseTargetsRef.current = { heart: null, lungs: null, arteries: [], urinary: [], endocrine: [] };

    const loader = new GLTFLoader();
    const glbCache = {};
    let disposed = false;

    const loadGlbCached = (url) => {
      if (glbCache[url]) return glbCache[url];
      glbCache[url] = new Promise((resolve, reject) => {
        loader.load(url, (gltf) => resolve(gltf.scene), undefined, reject);
      });
      return glbCache[url];
    };

    const registerExplodableTree = (rootObj, sysDef, materialResolver, filterFn = null) => {
      rootObj.updateMatrixWorld(true);
      rootObj.traverse((child) => {
        if (!child.isMesh) return;
        if (filterFn && !filterFn(child)) {
          child.visible = false;
          return;
        }
        const mat = materialResolver ? materialResolver(child) : child.material;
        if (mat) child.material = mat;

        // Calcular vector de explosión radial único para cada pieza individual
        child.geometry.computeBoundingBox();
        const box = child.geometry.boundingBox;
        const center = new THREE.Vector3();
        if (box) box.getCenter(center);

        const radial = new THREE.Vector3(center.x, (center.y - 0.15) * 0.28, center.z);
        if (radial.lengthSq() < 1e-5) radial.set((Math.random() - 0.5) * 0.2, 0.08, 0.35);
        radial.normalize();
        const explodeVec = new THREE.Vector3(
          radial.x * sysDef.explodeRadial,
          radial.y * sysDef.explodeRadial * 0.45,
          radial.z * sysDef.explodeRadial + sysDef.explodeZ
        );

        child.userData.basePos = child.position.clone();
        child.userData.explodeVec = explodeVec;
        child.userData.systemId = sysDef.id;
        child.userData.clinicalKey = sysDef.clinicalKey;
        child.userData.prettyName = formatAnatomyLabel(child.name || child.parent?.name || sysDef.label);
        child.userData.origEmissive = child.material?.emissive ? child.material.emissive.clone() : new THREE.Color(0x000000);
        child.userData.origOpacity = child.material?.opacity ?? 1;

        explodableMeshesRef.current.push(child);
        allMeshesRef.current.push(child);
      });
    };

    const loadSystemAssets = async (sysId, currentSex) => {
      const cacheKey = sysId === 'surface' || sysId === 'reproductive' ? `${sysId}_${currentSex}` : sysId;
      if (loadedSystemsRef.current[cacheKey]) {
        // Si es surface o reproductive, mostrar solo la variante de sexo actual
        if (sysId === 'surface' || sysId === 'reproductive') {
          const grp = sysGroups[sysId];
          grp.children.forEach((ch) => {
            ch.visible = ch.userData.sexVariant === currentSex;
          });
        }
        return;
      }

      loadedSystemsRef.current[cacheKey] = 'loading';
      setLoadingMap((prev) => ({ ...prev, [sysId]: true }));

      const sysDef = ATLAS_SYSTEMS.find((s) => s.id === sysId);
      const grp = sysGroups[sysId];

      try {
        if (sysId === 'skeleton') {
          const raw = (await loadGlbCached('/models/skeleton.glb')).clone(true);
          raw.scale.setScalar(0.44);
          const boneMat = new THREE.MeshStandardMaterial({ color: 0xebe4d3, roughness: 0.56, metalness: 0.04 });
          const cartMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.45, metalness: 0.05 });
          registerExplodableTree(raw, sysDef, (m) =>
            /cartilage|disc|disk/i.test(m.name) ? cartMat.clone() : boneMat.clone()
          );
          if (!disposed) grp.add(raw);
        } else if (sysId === 'muscles') {
          const raw = (await loadGlbCached('/models/muscles.glb')).clone(true);
          raw.scale.setScalar(0.2788);
          registerExplodableTree(raw, sysDef, (m) => {
            const isTendon = /tendon|aponeurosis|fascia|retinaculum|ligament|iliotibial/i.test(m.name);
            return new THREE.MeshPhysicalMaterial({
              color: isTendon ? 0xe7dfd1 : 0xb95042,
              roughness: isTendon ? 0.52 : 0.48,
              metalness: 0.02,
              clearcoat: isTendon ? 0.1 : 0.16,
            });
          });
          if (!disposed) grp.add(raw);
        } else if (sysId === 'heart') {
          const raw = (await loadGlbCached('/models/heart.glb')).clone(true);
          const heartHolder = new THREE.Group();
          heartHolder.position.set(0.02, 0.475, 0.035);
          raw.position.set(-0.02, -0.475, -0.035);
          heartHolder.add(raw);
          registerExplodableTree(
            raw,
            sysDef,
            () => new THREE.MeshPhysicalMaterial({ color: 0xc12d42, roughness: 0.3, clearcoat: 0.45 })
          );
          pulseTargetsRef.current.heart = heartHolder;
          if (!disposed) grp.add(heartHolder);
        } else if (sysId === 'arteries' || sysId === 'veins') {
          const isArt = sysId === 'arteries';
          const raw = (await loadGlbCached('/models/atlas/blood-vasculature.glb')).clone(true);
          const vMat = () =>
            new THREE.MeshPhysicalMaterial({
              color: isArt ? 0xdc2626 : 0x2563eb,
              roughness: 0.34,
              clearcoat: 0.35,
            });
          registerExplodableTree(raw, sysDef, vMat, (m) => {
            const name = `${m.name} ${m.parent?.name || ''}`;
            return isArt ? !/vein|vena|jugular|sinus|saphenous/i.test(name) : /vein|vena|jugular|sinus|saphenous/i.test(name);
          });
          const comp = buildMajorVesselsComplement(isArt);
          registerExplodableTree(comp, sysDef, vMat);
          if (isArt) {
            raw.traverse((c) => { if (c.isMesh && c.visible) pulseTargetsRef.current.arteries.push(c); });
            comp.traverse((c) => { if (c.isMesh) pulseTargetsRef.current.arteries.push(c); });
          }
          if (!disposed) grp.add(raw, comp);
        } else if (sysId === 'nervous') {
          const [brainRaw, cordRaw] = await Promise.all([
            loadGlbCached('/models/atlas/brain.glb'),
            loadGlbCached('/models/atlas/spinal-cord.glb'),
          ]);
          const brain = brainRaw.clone(true);
          const cord = cordRaw.clone(true);
          const periph = buildPeripheralNervesGroup();
          const nMat = () => new THREE.MeshStandardMaterial({ color: 0xd9a726, roughness: 0.44, metalness: 0.04 });
          registerExplodableTree(brain, sysDef, nMat);
          registerExplodableTree(cord, sysDef, nMat);
          registerExplodableTree(periph, sysDef, nMat);
          if (!disposed) grp.add(brain, cord, periph);
        } else if (sysId === 'respiratory') {
          const [lungRaw, trachRaw, larRaw] = await Promise.all([
            loadGlbCached('/models/lung.glb'),
            loadGlbCached('/models/trachea.glb'),
            loadGlbCached('/models/larynx.glb'),
          ]);
          const lungsHolder = new THREE.Group();
          lungsHolder.position.set(0, 0.50, 0);
          const lung = lungRaw.clone(true);
          lung.position.set(0, -0.50, 0);
          lungsHolder.add(lung);

          const trach = trachRaw.clone(true);
          const lar = larRaw.clone(true);
          registerExplodableTree(lung, sysDef, () => new THREE.MeshPhysicalMaterial({ color: 0xd68490, roughness: 0.42, clearcoat: 0.22 }));
          registerExplodableTree(trach, sysDef, () => new THREE.MeshStandardMaterial({ color: 0xdec4c8, roughness: 0.5 }));
          registerExplodableTree(lar, sysDef, () => new THREE.MeshStandardMaterial({ color: 0xd4b6bc, roughness: 0.5 }));
          pulseTargetsRef.current.lungs = lungsHolder;
          if (!disposed) grp.add(lungsHolder, trach, lar);
        } else if (sysId === 'digestive') {
          const [livRaw, panRaw, smallRaw, colRaw] = await Promise.all([
            loadGlbCached('/models/liver.glb'),
            loadGlbCached('/models/pancreas.glb'),
            loadGlbCached('/models/atlas/small-intestine.glb'),
            loadGlbCached('/models/colon.glb'),
          ]);
          const liv = livRaw.clone(true);
          const pan = panRaw.clone(true);
          const small = smallRaw.clone(true);
          const col = colRaw.clone(true);
          const stomach = buildStomachAndEsophagusGroup();
          registerExplodableTree(liv, sysDef, () => new THREE.MeshPhysicalMaterial({ color: 0x8f3a2e, roughness: 0.34, clearcoat: 0.35 }));
          registerExplodableTree(pan, sysDef, () => new THREE.MeshStandardMaterial({ color: 0xd99b52, roughness: 0.5 }));
          registerExplodableTree(small, sysDef, () => new THREE.MeshStandardMaterial({ color: 0xdcb491, roughness: 0.48 }));
          registerExplodableTree(col, sysDef, () => new THREE.MeshStandardMaterial({ color: 0xc9936d, roughness: 0.5 }));
          registerExplodableTree(stomach, sysDef, null);
          if (!disposed) grp.add(liv, pan, small, col, stomach);
        } else if (sysId === 'urinary') {
          const [kLRaw, kRRaw, uLRaw, uRRaw, blRaw] = await Promise.all([
            loadGlbCached('/models/kidney-l.glb'),
            loadGlbCached('/models/kidney-r.glb'),
            loadGlbCached('/models/atlas/ureter-l.glb'),
            loadGlbCached('/models/atlas/ureter-r.glb'),
            loadGlbCached('/models/bladder.glb'),
          ]);
          const kL = kLRaw.clone(true);
          const kR = kRRaw.clone(true);
          const uL = uLRaw.clone(true);
          const uR = uRRaw.clone(true);
          const bl = blRaw.clone(true);
          const kMat = () => new THREE.MeshPhysicalMaterial({ color: 0x9b4536, roughness: 0.36, clearcoat: 0.28 });
          const uMat = () => new THREE.MeshStandardMaterial({ color: 0xd8a888, roughness: 0.48 });
          registerExplodableTree(kL, sysDef, kMat);
          registerExplodableTree(kR, sysDef, kMat);
          registerExplodableTree(uL, sysDef, uMat);
          registerExplodableTree(uR, sysDef, uMat);
          registerExplodableTree(bl, sysDef, () => new THREE.MeshPhysicalMaterial({ color: 0xc87d6b, roughness: 0.42, clearcoat: 0.2 }));
          [kL, kR].forEach((obj) => obj.traverse((c) => { if (c.isMesh) pulseTargetsRef.current.urinary.push(c); }));
          if (!disposed) grp.add(kL, kR, uL, uR, bl);
        } else if (sysId === 'lymphatic') {
          const [splRaw, thyRaw] = await Promise.all([
            loadGlbCached('/models/spleen.glb'),
            loadGlbCached('/models/atlas/thymus.glb'),
          ]);
          const spl = splRaw.clone(true);
          const thy = thyRaw.clone(true);
          const nodes = buildLymphNodesGroup();
          const lMat = () => new THREE.MeshPhysicalMaterial({ color: 0x2e9e6b, roughness: 0.38, clearcoat: 0.25 });
          registerExplodableTree(spl, sysDef, lMat);
          registerExplodableTree(thy, sysDef, lMat);
          registerExplodableTree(nodes, sysDef, null);
          if (!disposed) grp.add(spl, thy, nodes);
        } else if (sysId === 'endocrine') {
          const [panRaw, thyRaw] = await Promise.all([
            loadGlbCached('/models/pancreas.glb'),
            loadGlbCached('/models/atlas/thymus.glb'),
          ]);
          const pan = panRaw.clone(true);
          const thy = thyRaw.clone(true);
          const extras = buildEndocrineExtrasGroup();
          const eMat = () => new THREE.MeshPhysicalMaterial({ color: 0x9333ea, roughness: 0.36, clearcoat: 0.32 });
          registerExplodableTree(pan, sysDef, eMat);
          registerExplodableTree(thy, sysDef, eMat);
          registerExplodableTree(extras, sysDef, null);
          [pan, extras].forEach((obj) => obj.traverse((c) => { if (c.isMesh) pulseTargetsRef.current.endocrine.push(c); }));
          if (!disposed) grp.add(pan, thy, extras);
        } else if (sysId === 'reproductive') {
          const variantGroup = new THREE.Group();
          variantGroup.userData.sexVariant = currentSex;
          const rMat = () => new THREE.MeshPhysicalMaterial({ color: 0xc9527a, roughness: 0.38, clearcoat: 0.3 });
          if (currentSex === 'female') {
            const [utRaw, oLRaw, oRRaw, fLRaw, fRRaw] = await Promise.all([
              loadGlbCached('/models/uterus.glb'),
              loadGlbCached('/models/atlas/ovary-l.glb'),
              loadGlbCached('/models/atlas/ovary-r.glb'),
              loadGlbCached('/models/atlas/fallopian-l.glb'),
              loadGlbCached('/models/atlas/fallopian-r.glb'),
            ]);
            [utRaw, oLRaw, oRRaw, fLRaw, fRRaw].forEach((src) => {
              const cl = src.clone(true);
              registerExplodableTree(cl, sysDef, rMat);
              variantGroup.add(cl);
            });
          } else {
            const pros = (await loadGlbCached('/models/atlas/prostate.glb')).clone(true);
            registerExplodableTree(pros, sysDef, rMat);
            variantGroup.add(pros);
          }
          if (!disposed) {
            grp.children.forEach((ch) => { ch.visible = false; });
            grp.add(variantGroup);
          }
        } else if (sysId === 'sensory') {
          const sens = buildSensoryGroup();
          registerExplodableTree(sens, sysDef, null);
          if (!disposed) grp.add(sens);
        } else if (sysId === 'connective') {
          const disks = (await loadGlbCached('/models/atlas/disks.glb')).clone(true);
          const ligGroup = new THREE.Group();
          const cMat = () => new THREE.MeshPhysicalMaterial({ color: 0xb8c7d4, roughness: 0.4, clearcoat: 0.25 });
          // Ligamentos rotulianos, meniscos y tendones de Aquiles alineados bilateralmente al esqueleto
          [-1, 1].forEach((side) => {
            const patLig = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.055, 8, 12), cMat());
            patLig.position.set(side * 0.092, -0.45, 0.018);
            patLig.name = `Ligamento rotuliano (${side === 1 ? 'Izq.' : 'Der.'})`;
            const achilles = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.14, 8, 12), cMat());
            achilles.position.set(side * 0.082, -0.78, -0.052);
            achilles.name = `Tendón de Aquiles (${side === 1 ? 'Izq.' : 'Der.'})`;
            ligGroup.add(patLig, achilles);
          });
          registerExplodableTree(disks, sysDef, cMat);
          registerExplodableTree(ligGroup, sysDef, null);
          if (!disposed) grp.add(disks, ligGroup);
        } else if (sysId === 'surface') {
          const url = currentSex === 'female' ? '/models/atlas/skin-female.glb' : '/models/atlas/skin-male.glb';
          const skin = (await loadGlbCached(url)).clone(true);
          const holder = new THREE.Group();
          holder.userData.sexVariant = currentSex;
          if (currentSex === 'female') {
            // Compensar escala uniforme de atlasRoot (0.91/0.92) porque skin-female.glb ya tiene estatura femenina nativa (1.66 m)
            skin.scale.set(1 / 0.91, 1 / 0.92, 1 / 0.92);
            skin.position.set(0, -0.03, 0.01);
          }
          holder.add(skin);
          registerExplodableTree(
            skin,
            sysDef,
            () =>
              new THREE.MeshPhysicalMaterial({
                color: 0xe6c4ac,
                roughness: 0.42,
                metalness: 0.0,
                transparent: true,
                opacity: 0.30,
                depthWrite: false,
                side: THREE.FrontSide,
              })
          );
          if (!disposed) {
            grp.children.forEach((ch) => { ch.visible = false; });
            grp.add(holder);
          }
        }
        loadedSystemsRef.current[cacheKey] = 'loaded';
      } catch {
        delete loadedSystemsRef.current[cacheKey];
      } finally {
        if (!disposed) setLoadingMap((prev) => ({ ...prev, [sysId]: false }));
      }
    };

    // Exponer disparador de carga para el efecto de visibilidad/sexo
    atlasRoot.userData.syncVisibleSystems = (vis, currentSex) => {
      // Escalar TODO atlasRoot como una sola unidad en modo Femenino para que huesos, músculos y TODOS los órganos internos permanezcan 100 % calzados
      const isFem = currentSex === 'female';
      atlasRoot.scale.set(isFem ? 0.91 : 1.0, isFem ? 0.92 : 1.0, isFem ? 0.92 : 1.0);
      atlasRoot.position.y = isFem ? 0.842 : 0.915;

      ATLAS_SYSTEMS.forEach((sys) => {
        const isOn = Boolean(vis[sys.id]);
        if (sysGroups[sys.id]) sysGroups[sys.id].visible = isOn;
        if (isOn) loadSystemAssets(sys.id, currentSex);
      });
    };

    atlasRoot.userData.syncVisibleSystems(propsRef.current.visibleSystems, propsRef.current.sex);

    // Raycasting para inspeccionar cualquier estructura anatómica al hacer clic
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    const onPointerDown = (e) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const visibleMeshes = allMeshesRef.current.filter((m) => {
        let cur = m;
        while (cur) {
          if (!cur.visible) return false;
          cur = cur.parent;
        }
        return true;
      });
      const hits = raycaster.intersectObjects(visibleMeshes, false);
      if (hits.length > 0) {
        const hit = hits[0].object;
        const sysDef = ATLAS_SYSTEMS.find((s) => s.id === hit.userData.systemId);
        setInspectedPart({
          name: hit.userData.prettyName || 'Estructura anatómica',
          systemLabel: sysDef?.label || 'Anatomía',
          color: sysDef?.dot || '#0D9488',
          clinicalKey: hit.userData.clinicalKey,
        });
        if (hit.userData.clinicalKey) {
          propsRef.current.onSelectSystem?.(hit.userData.clinicalKey);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Presets suaves de cámara (3/4, Frontal, Lateral, Posterior)
    let camTargetPos = null;
    cameraPresetRef.current = (mode) => {
      if (mode === '3/4') camTargetPos = new THREE.Vector3(0.52, 1.02, 3.35);
      else if (mode === 'F') camTargetPos = new THREE.Vector3(0, 0.98, 3.4);
      else if (mode === 'S') camTargetPos = new THREE.Vector3(3.4, 0.98, 0);
      else if (mode === 'B') camTargetPos = new THREE.Vector3(0, 0.98, -3.4);
      else if (mode === 'reset') {
        camTargetPos = new THREE.Vector3(0.52, 1.02, 3.35);
        controls.target.set(0, 0.92, 0);
      }
    };

    const startMs = performance.now();
    let curExplode = 0;
    let rafId = null;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = (performance.now() - startMs) * 0.001;
      const p = propsRef.current;

      // 1. Transición suave de cámara cuando se elige un preset
      if (camTargetPos) {
        camera.position.lerp(camTargetPos, 0.12);
        if (camera.position.distanceTo(camTargetPos) < 0.015) camTargetPos = null;
      }

      // 2. Anatomía de Explosión (0% ensamblado -> 100% desfragmentado pieza por pieza)
      const targetExplode = (Number(p.explodePct) || 0) / 100;
      if (Math.abs(curExplode - targetExplode) > 0.0008) {
        curExplode = THREE.MathUtils.lerp(curExplode, targetExplode, 0.14);
        const list = explodableMeshesRef.current;
        for (let i = 0; i < list.length; i++) {
          const m = list[i];
          const bp = m.userData.basePos;
          const ev = m.userData.explodeVec;
          if (bp && ev) {
            m.position.set(
              bp.x + ev.x * curExplode,
              bp.y + ev.y * curExplode,
              bp.z + ev.z * curExplode
            );
          }
        }
      }

      // 3. FISIOLOGÍA EN TIEMPO REAL SINCRONIZADA A LOS SIGNOS VITALES DEL FORMULARIO
      // A) Corazón 3D latiendo exactamente a heartRateBpm + tono según PA Sistólica
      const bpm = THREE.MathUtils.clamp(Number(p.heartRateBpm) || 74, 40, 175);
      const beatPhase = (t * (bpm / 60)) % 1;
      const systole = Math.exp(-Math.pow((beatPhase - 0.14) / 0.055, 2)) * 0.085;
      const diastole = Math.exp(-Math.pow((beatPhase - 0.30) / 0.075, 2)) * 0.04;
      const bpStress = THREE.MathUtils.clamp(((Number(p.systolicBp) || 120) - 125) / 55, 0, 1);
      const cvFinding = p.systemFindings?.cardiovascular?.status;
      if (pulseTargetsRef.current.heart) {
        pulseTargetsRef.current.heart.scale.setScalar(1 + (systole + diastole) * (1 + bpStress * 0.45));
        pulseTargetsRef.current.heart.traverse((c) => {
          if (c.isMesh && c.material?.emissive) {
            const alertLevel = cvFinding === 'alert' || bpStress > 0.55 ? 0.55 : cvFinding === 'watch' || bpStress > 0.18 ? 0.25 : 0.04;
            c.material.emissive.setHex(cvFinding === 'alert' || bpStress > 0.55 ? 0xf43f5e : 0xf59e0b);
            c.material.emissiveIntensity = alertLevel + systole * 2.2;
          }
        });
      }

      // B) Pulmones 3D respirando exactamente a respiratoryRate + saturación SpO2
      const rpm = THREE.MathUtils.clamp(Number(p.respiratoryRate) || 16, 8, 38);
      const breath = Math.sin(t * (rpm / 60) * Math.PI * 2) * 0.042;
      const spo2Low = THREE.MathUtils.clamp((96 - (Number(p.spo2Pct) || 98)) / 8, 0, 1);
      const respFinding = p.systemFindings?.respiratory?.status;
      if (pulseTargetsRef.current.lungs) {
        pulseTargetsRef.current.lungs.scale.set(1 + breath, 1 + breath * 0.45, 1 + breath * 0.9);
        pulseTargetsRef.current.lungs.traverse((c) => {
          if (c.isMesh && c.material?.emissive) {
            if (spo2Low > 0.15 || respFinding === 'alert' || respFinding === 'watch') {
              c.material.emissive.setHex(spo2Low > 0.45 || respFinding === 'alert' ? 0x3b82f6 : 0xf59e0b);
              c.material.emissiveIntensity = 0.22 + Math.abs(breath) * 3.5;
            } else {
              c.material.emissiveIntensity = 0.02;
            }
          }
        });
      }

      // C) Arterias pulsando con presión sistólica
      if (pulseTargetsRef.current.arteries.length > 0) {
        const artPulse = systole * (1.6 + bpStress * 2.4);
        for (let i = 0; i < pulseTargetsRef.current.arteries.length; i++) {
          const m = pulseTargetsRef.current.arteries[i];
          if (m.material?.emissive) {
            m.material.emissive.setHex(0xdc2626);
            m.material.emissiveIntensity = artPulse;
          }
        }
      }

      // D) Riñones y Endocrino reaccionando a glucemia (bloodGlucose >= 126 mg/dL)
      const gluStress = THREE.MathUtils.clamp(((Number(p.bloodGlucose) || 96) - 120) / 100, 0, 1);
      const renFinding = p.systemFindings?.renal_metabolic?.status;
      const metPulse = gluStress > 0.1 || renFinding === 'watch' || renFinding === 'alert'
        ? (0.2 + 0.15 * Math.sin(t * 3.4)) * Math.max(0.4, gluStress)
        : 0;
      pulseTargetsRef.current.urinary.forEach((m) => {
        if (m.material?.emissive) {
          m.material.emissive.setHex(renFinding === 'alert' || gluStress > 0.7 ? 0xf43f5e : 0xf59e0b);
          m.material.emissiveIntensity = metPulse;
        }
      });

      controls.autoRotate = Boolean(p.autoRotate);
      controls.autoRotateSpeed = 0.85;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 720;
      const nh = container.clientHeight || height;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      if (rafId) cancelAnimationFrame(rafId);
      envTex.dispose();
      pmrem.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, [height, expanded]);

  // Sincronizar toggles de sistemas y cambio Masculino/Femenino sin reconstruir la escena WebGL
  useEffect(() => {
    const groups = systemGroupsRef.current;
    const anyGroup = Object.values(groups)[0];
    const atlasRoot = anyGroup?.parent;
    if (atlasRoot?.userData?.syncVisibleSystems) {
      atlasRoot.userData.syncVisibleSystems(visibleSystems, sex);
    }
  }, [visibleSystems, sex]);

  const anyLoading = Object.values(loadingMap).some(Boolean);
  const viewerHeight = expanded ? 'calc(100vh - 24px)' : `${height}px`;

  return (
    <div
      style={{
        position: expanded ? 'fixed' : 'relative',
        inset: expanded ? '12px' : undefined,
        zIndex: expanded ? 9999 : 1,
        width: expanded ? 'calc(100vw - 24px)' : '100%',
        height: viewerHeight,
        borderRadius: '20px',
        overflow: 'hidden',
        backgroundColor: '#061922',
        border: '1px solid rgba(45, 212, 191, 0.28)',
        boxShadow: expanded ? '0 24px 64px rgba(2, 12, 18, 0.72)' : '0 10px 28px rgba(6, 25, 34, 0.18)',
      }}
    >
      <div ref={mountRef} style={{ width: '100%', height: '100%', cursor: 'grab' }} />

      {/* CABECERA SUPERIOR: Título Atlas + Switch Masculino/Femenino + Signos Vitales en Vivo + Buscador */}
      <div
        style={{
          position: 'absolute',
          top: '0.75rem',
          left: '0.8rem',
          right: '0.8rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.55rem',
          flexWrap: 'wrap',
          pointerEvents: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap', pointerEvents: 'auto' }}>
          <button
            type="button"
            onClick={() => setSidebarOpen((o) => !o)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.32rem 0.72rem',
              borderRadius: '999px',
              backgroundColor: 'rgba(6, 25, 34, 0.86)',
              border: '1px solid rgba(94, 234, 212, 0.28)',
              color: '#E2E8F0',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            <SlidersHorizontal size={13} color="#5EEAD4" />
            Sistemas ({ATLAS_SYSTEMS.filter((s) => visibleSystems[s.id]).length}/15)
          </button>

          {/* Selector Masculino / Femenino */}
          <div
            style={{
              display: 'inline-flex',
              padding: '2px',
              borderRadius: '999px',
              backgroundColor: 'rgba(6, 25, 34, 0.86)',
              border: '1px solid rgba(94, 234, 212, 0.24)',
            }}
          >
            {[
              { id: 'male', label: 'Masculino' },
              { id: 'female', label: 'Femenino' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSex(opt.id)}
                style={{
                  padding: '0.24rem 0.68rem',
                  borderRadius: '999px',
                  border: 'none',
                  fontSize: '0.71rem',
                  fontWeight: 700,
                  backgroundColor: sex === opt.id ? '#0D9488' : 'transparent',
                  color: sex === opt.id ? '#FFFFFF' : '#94A3B8',
                  cursor: 'pointer',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Telemetría viva de signos vitales */}
          <span
            className="higea-tabular"
            style={{
              fontSize: '0.7rem',
              fontWeight: 700,
              color: '#5EEAD4',
              backgroundColor: 'rgba(6, 25, 34, 0.86)',
              padding: '0.28rem 0.68rem',
              borderRadius: '999px',
              border: '1px solid rgba(94, 234, 212, 0.25)',
            }}
          >
            FC {heartRateBpm} lpm · FR {respiratoryRate} rpm · PA {systolicBp}/{diastolicBp} · SpO2 {spo2Pct}%
          </span>
        </div>

        {/* Botón pantalla completa / salir */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', pointerEvents: 'auto' }}>
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            title={expanded ? 'Salir de pantalla completa (Esc)' : 'Expandir Atlas 3D'}
            style={{
              height: '32px',
              padding: expanded ? '0 0.78rem' : '0 0.52rem',
              borderRadius: '999px',
              border: expanded ? '1px solid rgba(244, 63, 94, 0.45)' : '1px solid rgba(94, 234, 212, 0.24)',
              backgroundColor: expanded ? 'rgba(225, 29, 72, 0.85)' : 'rgba(6, 25, 34, 0.86)',
              color: expanded ? '#FFFFFF' : '#5EEAD4',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.35rem',
              fontSize: '0.72rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {expanded ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
            {expanded && <span>Salir (Esc)</span>}
          </button>
        </div>
      </div>

      {/* PANEL LATERAL IZQUIERDO DE 15 SISTEMAS (ESTILO HIGEA DARK GLASS) */}
      {sidebarOpen && (
        <aside
          style={{
            position: 'absolute',
            top: '3.5rem',
            left: '0.8rem',
            bottom: '4.6rem',
            width: '234px',
            borderRadius: '16px',
            backgroundColor: 'rgba(6, 25, 34, 0.86)',
            backdropFilter: 'blur(12px)',
            border: '1px solid rgba(94, 234, 212, 0.22)',
            boxShadow: '0 10px 30px rgba(2, 12, 18, 0.35)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <div style={{ padding: '0.7rem 0.8rem 0.55rem', borderBottom: '1px solid rgba(94, 234, 212, 0.14)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.45rem' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#F8FAFC' }}>Sistemas Anatómicos</span>
              <span style={{ fontSize: '0.67rem', fontWeight: 700, color: '#5EEAD4', backgroundColor: 'rgba(20, 184, 166, 0.18)', padding: '0.12rem 0.45rem', borderRadius: '999px' }}>
                15
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.24rem' }}>
              {[
                { id: 'all', lbl: 'Todos' },
                { id: 'skeleton', lbl: 'Huesos' },
                { id: 'organs', lbl: 'Órganos' },
                { id: 'vascular', lbl: 'Vasc.' },
              ].map((pr) => (
                <button
                  key={pr.id}
                  type="button"
                  onClick={() => applyPreset(pr.id)}
                  style={{
                    padding: '0.22rem 0.15rem',
                    borderRadius: '8px',
                    border: activePreset === pr.id ? '1px solid #14B8A6' : '1px solid rgba(255,255,255,0.12)',
                    backgroundColor: activePreset === pr.id ? '#0D9488' : 'rgba(255,255,255,0.06)',
                    color: activePreset === pr.id ? '#FFFFFF' : '#CBD5E1',
                    fontSize: '0.64rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {pr.lbl}
                </button>
              ))}
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '0.4rem 0.55rem', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
            {ATLAS_SYSTEMS.map((sys) => {
              const isOn = Boolean(visibleSystems[sys.id]);
              const isLoad = Boolean(loadingMap[sys.id]);
              return (
                <button
                  key={sys.id}
                  type="button"
                  onClick={() => toggleSystem(sys.id)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.35rem',
                    padding: '0.36rem 0.48rem',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: isOn ? 'rgba(20, 184, 166, 0.16)' : 'transparent',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.42rem', minWidth: 0 }}>
                    <span style={{ width: '7px', height: '7px', borderRadius: '999px', backgroundColor: sys.dot, flexShrink: 0 }} />
                    <span style={{ fontSize: '0.73rem', fontWeight: isOn ? 700 : 500, color: isOn ? '#FFFFFF' : '#94A3B8', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {sys.label}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                    {isLoad ? (
                      <Loader2 size={11} color="#5EEAD4" className="animate-spin" />
                    ) : (
                      <span className="higea-tabular" style={{ fontSize: '0.63rem', color: '#64748B', fontWeight: 600 }}>
                        {sys.pieces}
                      </span>
                    )}
                    <span
                      style={{
                        width: '26px',
                        height: '14px',
                        borderRadius: '999px',
                        backgroundColor: isOn ? '#14B8A6' : 'rgba(148, 163, 184, 0.35)',
                        position: 'relative',
                        display: 'inline-block',
                        transition: 'background-color 0.16s',
                      }}
                    >
                      <span
                        style={{
                          position: 'absolute',
                          top: '2px',
                          left: isOn ? '14px' : '2px',
                          width: '10px',
                          height: '10px',
                          borderRadius: '999px',
                          backgroundColor: '#FFFFFF',
                          transition: 'left 0.16s',
                        }}
                      />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          <div
            style={{
              padding: '0.48rem 0.72rem',
              borderTop: '1px solid rgba(94, 234, 212, 0.14)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontSize: '0.67rem',
              color: '#94A3B8',
            }}
          >
            <span className="higea-tabular">{visiblePiecesCount} piezas visibles</span>
            <button
              type="button"
              onClick={() => applyPreset('none')}
              style={{ border: 'none', background: 'transparent', color: '#5EEAD4', fontWeight: 700, fontSize: '0.68rem', cursor: 'pointer', padding: 0 }}
            >
              Ocultar todo
            </button>
          </div>
        </aside>
      )}

      {/* BARRA DERECHA DE CÁMARA (3/4, F, S, B, 360°) */}
      <div
        style={{
          position: 'absolute',
          right: '0.8rem',
          top: '50%',
          transform: 'translateY(-50%)',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.28rem',
          padding: '0.32rem',
          borderRadius: '14px',
          backgroundColor: 'rgba(6, 25, 34, 0.86)',
          border: '1px solid rgba(94, 234, 212, 0.22)',
        }}
      >
        {[
          { id: '3/4', lbl: '3/4' },
          { id: 'F', lbl: 'F' },
          { id: 'S', lbl: 'S' },
          { id: 'B', lbl: 'B' },
        ].map((v) => (
          <button
            key={v.id}
            type="button"
            onClick={() => cameraPresetRef.current?.(v.id)}
            style={{
              width: '30px',
              height: '28px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: 'transparent',
              color: '#CBD5E1',
              fontSize: '0.69rem',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {v.lbl}
          </button>
        ))}
        <div style={{ height: '1px', backgroundColor: 'rgba(94, 234, 212, 0.16)', margin: '0.1rem 0.2rem' }} />
        <button
          type="button"
          onClick={() => setAutoRotate((r) => !r)}
          title="Auto-rotar 360°"
          style={{
            width: '30px',
            height: '28px',
            borderRadius: '8px',
            border: 'none',
            backgroundColor: autoRotate ? '#0D9488' : 'transparent',
            color: autoRotate ? '#FFFFFF' : '#CBD5E1',
            fontSize: '0.64rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          360°
        </button>
        <button
          type="button"
          onClick={() => {
            setExplodePct(0);
            setInspectedPart(null);
            cameraPresetRef.current?.('reset');
          }}
          title="Restablecer vista"
          style={{
            width: '30px',
            height: '28px',
            borderRadius: '8px',
            border: 'none',
            backgroundColor: 'transparent',
            color: '#5EEAD4',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <RotateCcw size={13} />
        </button>
      </div>

      {/* ETIQUETA DE PIEZA INSPECCIONADA AL HACER CLIC */}
      {inspectedPart && (
        <div
          style={{
            position: 'absolute',
            top: '3.6rem',
            right: '0.85rem',
            padding: '0.52rem 0.78rem',
            borderRadius: '12px',
            backgroundColor: 'rgba(6, 25, 34, 0.94)',
            border: '1px solid rgba(94, 234, 212, 0.35)',
            color: '#FFFFFF',
            fontSize: '0.75rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.45rem',
            boxShadow: '0 8px 20px rgba(2, 12, 18, 0.4)',
            maxWidth: '260px',
          }}
        >
          <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: inspectedPart.color, flexShrink: 0 }} />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {inspectedPart.name}
            </div>
            <div style={{ fontSize: '0.66rem', color: '#5EEAD4' }}>{inspectedPart.systemLabel}</div>
          </div>
          <button type="button" onClick={() => setInspectedPart(null)} style={{ border: 'none', background: 'transparent', color: '#94A3B8', cursor: 'pointer', padding: 0 }}>
            <X size={13} />
          </button>
        </div>
      )}

      {/* INDICADOR DE CARGA DE CAPAS 3D */}
      {anyLoading && (
        <div
          style={{
            position: 'absolute',
            bottom: '4.8rem',
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '0.32rem 0.75rem',
            borderRadius: '999px',
            backgroundColor: 'rgba(6, 25, 34, 0.9)',
            border: '1px solid rgba(94, 234, 212, 0.25)',
            color: '#5EEAD4',
            fontSize: '0.71rem',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <Loader2 size={13} className="animate-spin" /> Cargando mallas anatómicas 3D...
        </div>
      )}

      {/* SLIDER INFERIOR DE ANATOMÍA DE EXPLOSIÓN (0% ENSAMBLADO -> 100% CADA PIEZA) */}
      <div
        style={{
          position: 'absolute',
          left: '50%',
          bottom: '0.72rem',
          transform: 'translateX(-50%)',
          width: 'min(370px, calc(100% - 1.6rem))',
          padding: '0.58rem 0.9rem',
          borderRadius: '15px',
          backgroundColor: 'rgba(6, 25, 34, 0.88)',
          backdropFilter: 'blur(12px)',
          border: '1px solid rgba(94, 234, 212, 0.24)',
          boxShadow: '0 10px 28px rgba(2, 12, 18, 0.42)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
        }}
      >
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.2rem' }}>
            <span style={{ fontSize: '0.73rem', fontWeight: 700, color: '#F8FAFC' }}>
              Anatomía de explosión
            </span>
            <span className="higea-tabular" style={{ fontSize: '0.71rem', fontWeight: 700, color: '#5EEAD4', backgroundColor: 'rgba(20, 184, 166, 0.18)', padding: '0.08rem 0.45rem', borderRadius: '6px' }}>
              {explodePct}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={explodePct}
            onChange={(e) => setExplodePct(Number(e.target.value))}
            style={{ width: '100%', accentColor: '#14B8A6', cursor: 'pointer', margin: 0 }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.62rem', color: '#94A3B8', marginTop: '0.06rem' }}>
            <span>Ensamblado</span>
            <span>Cada pieza</span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setExplodePct(0);
            cameraPresetRef.current?.('reset');
          }}
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '0.15rem',
            padding: '0.35rem 0.5rem',
            borderRadius: '10px',
            border: '1px solid rgba(94, 234, 212, 0.22)',
            backgroundColor: 'rgba(255,255,255,0.06)',
            color: '#CCFBF1',
            fontSize: '0.63rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <RotateCcw size={13} />
          Restablecer
        </button>
      </div>
    </div>
  );
}
