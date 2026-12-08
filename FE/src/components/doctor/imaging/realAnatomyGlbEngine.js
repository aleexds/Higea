import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createXrayFresnelMaterial } from './anatomyBuilders3D';

/**
 * Motor Paramétrico de Reconstrucción Anatómica 3D Real (.glb) — Higea v3.0 (Precisión Milimétrica)
 *
 * - Todas las transformaciones de fracturas/hundimientos/cifosis operan sobre el PIVOTE ANATÓMICO
 *   EXACTO (centroide del hueso, plano de fractura o esquina posterosuperior vertebral), nunca sobre
 *   el origen global (0,0,0), eliminando por completo deformaciones en muñeca, cráneo y columna.
 * - Antebrazo: la mano y el carpo se trasladan/rotan como cuerpo rígido unido a las epífisis distales
 *   de radio y cúbito -> muñeca 100% congruente e intacta.
 * - Pierna: trazo oblicuo diafisario tibial con desplazamiento lateral + posterior y peroné intacto.
 * - Columna: pivote de cifosis en la esquina posterosuperior de la vértebra comprimida -> muro
 *   posterior 100% alineado sin retropulsión ni vértebras desfasadas.
 * - Cráneo/Senos: hundimiento focal exacto cigomático-maxilar + hemosinus ajustado dentro del antro.
 * - Tórax: fractura costal segmentaria con desplazamiento hacia el interior (o exterior) + pulmones reales.
 * - Abdomen Simple: reconstrucción 3D de obstrucción/íleo con asas dilatadas en pila de monedas y
 *   múltiples niveles hidroaéreos escalonados, además de litiasis y fractura pélvica.
 * - Ultrasonido General / TAC: vesícula biliar anatómica 3D con lito impactado (~18 mm) y sombra
 *   acústica posterior, y quistes hepatorrenales (hepático anterior derecho, cortical exofítico
 *   posterior derecho y quistes intraparenquimatosos izquierdos).
 */

const loader = new GLTFLoader();
const glbCache = new Map();

function loadGlbCached(url) {
  if (!glbCache.has(url)) {
    const p = new Promise((resolve, reject) => {
      loader.load(
        url,
        (gltf) => resolve(gltf.scene),
        undefined,
        (err) => {
          glbCache.delete(url);
          reject(err);
        }
      );
    });
    glbCache.set(url, p);
  }
  return glbCache.get(url).then((scene) => scene.clone(true));
}

const SPANISH_NAME_MAP = [
  [/frontal-bone/i, 'Hueso Frontal (Seno Frontal)'],
  [/parietal-bone/i, 'Hueso Parietal'],
  [/occipital-bone/i, 'Hueso Occipital'],
  [/temporal-bone/i, 'Hueso Temporal'],
  [/sphenoid-bone/i, 'Hueso Esfenoides (Seno Esfenoidal)'],
  [/ethmoid-bone/i, 'Hueso Etmoides (Celdillas Etmoidales)'],
  [/maxilla/i, 'Maxilar Superior (Seno Maxilar)'],
  [/zygomatic/i, 'Hueso Cigomático (Arco Malar)'],
  [/nasal-bone|vomer/i, 'Tabique y Huesos Nasales'],
  [/mandible/i, 'Mandíbula'],
  [/manubrium|sternum|xiphoid/i, 'Esternón'],
  [/clavicle/i, 'Clavícula'],
  [/scapula/i, 'Escápula (Omóplato)'],
  [/costal-cartilage/i, 'Cartílago Costal'],
  [/rib/i, 'Arco Costal (Costilla)'],
  [/thoracic-vertebra.*-(t\d+)/i, (_, v) => `Vértebra Torácica ${v.toUpperCase()}`],
  [/thoracic-vertebra/i, 'Vértebra Torácica'],
  [/lumbar-vertebra-l(\d)/i, (_, n) => `Vértebra Lumbar L${n}`],
  [/cervical-vertebra-c(\d)/i, (_, n) => `Vértebra Cervical C${n}`],
  [/atlas-c1/i, 'Vértebra Cervical C1 (Atlas)'],
  [/axis-c2/i, 'Vértebra Cervical C2 (Axis)'],
  [/intervertebral-disc-([a-z0-9-]+)/i, (_, seg) => `Disco Intervertebral ${seg.toUpperCase()}`],
  [/sacrum/i, 'Hueso Sacro'],
  [/hip-bone/i, 'Hueso Coxal (Ala Ilíaca y Pelvis)'],
  [/humerus/i, 'Húmero'],
  [/radius/i, 'Radio (Antebrazo)'],
  [/ulna/i, 'Cúbito (Antebrazo)'],
  [/scaphoid|lunate|triquetral|pisiform|trapez|capitate|hamate/i, 'Hueso del Carpo (Muñeca)'],
  [/metacarpal/i, 'Hueso Metacarpiano (Mano)'],
  [/phalanx/i, 'Falange Digital'],
  [/femur/i, 'Fémur'],
  [/patella/i, 'Rótula (Patela)'],
  [/tibia/i, 'Tibia'],
  [/fibula/i, 'Peroné (Fíbula)'],
  [/talus/i, 'Astrágalo (Tobillo)'],
  [/calcaneus/i, 'Calcáneo (Talón)'],
  [/navicular|cuboid|cuneiform|metatarsal|toe/i, 'Estructura Ósea del Pie'],
  [/liver|couinaud|porta_hepatis|caudate_lobe/i, 'Hígado (Segmentos Hepáticos)'],
  [/lung|bronchopulmonary|hilum|lingula/i, 'Pulmón (Parénquima Pulmonar)'],
  [/heart|ventricle|atrium|valve|septum/i, 'Corazón y Cámaras Cardíacas'],
  [/kidney|renal/i, 'Riñón'],
  [/pancreas/i, 'Páncreas'],
  [/spleen/i, 'Bazo'],
  [/colon|intestine|cecum|rectum/i, 'Marco Cólico (Intestino Grueso)'],
  [/uterus|cervix|fundus/i, 'Útero'],
  [/bladder/i, 'Vejiga Urinaria'],
  [/trachea|larynx/i, 'Tráquea y Laringe'],
  [/cartilage_of_knee/i, 'Cartílago Articular y Menisco de Rodilla'],
  [/cruciate/i, 'Ligamento Cruzado de Rodilla'],
];

export function translateAnatomyName(rawName = '') {
  const clean = String(rawName || '').trim();
  const sideTag = clean.startsWith('left-') ? ' Izquierdo' : clean.startsWith('right-') ? ' Derecho' : '';
  for (const [rx, replacement] of SPANISH_NAME_MAP) {
    if (rx.test(clean)) {
      const base = typeof replacement === 'function' ? clean.replace(rx, replacement) : replacement;
      return sideTag && !/derech|izquierd/i.test(base) ? `${base}${sideTag}` : base;
    }
  }
  return clean
    .replace(/^VH_[MF]_/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

function styleMesh(mesh, { colorHex, xrayMode, kvpFactor = 1, inverted = false, opacity = 1, roughness = 0.42 }) {
  if (xrayMode) {
    mesh.material = createXrayFresnelMaterial({
      edgeColor: inverted ? 0x38bdf8 : colorHex === 0xece4d3 ? 0xf0f9ff : colorHex,
      coreColor: inverted ? 0x082f49 : 0x0d263b,
      opacity: Math.min(0.92, opacity * 0.78 * kvpFactor),
      power: 1.85,
      intensity: 1.05 * kvpFactor,
    });
  } else {
    mesh.material = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness,
      metalness: 0.02,
      clearcoat: colorHex === 0xece4d3 ? 0.14 : 0.36,
      clearcoatRoughness: 0.28,
      transparent: opacity < 0.98,
      opacity,
      side: THREE.DoubleSide,
    });
  }
}

/**
 * Aplica una transformación rígida (rotación Euler + traslación) DIRECTAMENTE SOBRE LOS VÉRTICES
 * de un mesh alrededor de un punto pivote anatómico exacto (evita que rotar alrededor de (0,0,0)
 * desplace huesos distantes fuera de su sitio).
 */
function transformMeshVerticesAboutPivot(mesh, pivot, { rotX = 0, rotY = 0, rotZ = 0, dx = 0, dy = 0, dz = 0 } = {}) {
  if (!mesh?.geometry?.attributes?.position) return;
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const euler = new THREE.Euler(rotX, rotY, rotZ, 'XYZ');
  const quat = new THREE.Quaternion().setFromEuler(euler);
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.set(pos.getX(i), pos.getY(i), pos.getZ(i));
    v.sub(pivot).applyQuaternion(quat).add(pivot);
    pos.setXYZ(i, v.x + dx, v.y + dy, v.z + dz);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  geo.computeBoundingBox();
}

function resolveLimbSide(pathology, fallbackSide = 'right') {
  if (pathology?.side === 'left') return 'left';
  if (pathology?.side === 'right') return 'right';
  const bones = Array.isArray(pathology?.target_bones) ? pathology.target_bones : [];
  if (bones.some((b) => String(b).startsWith('left-'))) return 'left';
  if (bones.some((b) => String(b).startsWith('right-'))) return 'right';
  const fxList = Array.isArray(pathology?.bone_fractures) ? pathology.bone_fractures : [];
  if (fxList.some((f) => String(f?.bone || '').startsWith('left-'))) return 'left';
  if (fxList.some((f) => String(f?.bone || '').startsWith('right-'))) return 'right';
  return fallbackSide;
}

function getBoneFractureSpec(pathology, boneName, defaults = {}) {
  const list = Array.isArray(pathology?.bone_fractures) ? pathology.bone_fractures : [];
  const exact = list.find((f) => String(f?.bone || '').toLowerCase() === boneName.toLowerCase());
  const src = exact || pathology || {};
  return {
    fractureRatio: THREE.MathUtils.clamp(Number(src.fracture_y_norm ?? defaults.fractureRatio ?? 0.5), 0.16, 0.84),
    displacementX: THREE.MathUtils.clamp(Number(src.displacement_x ?? defaults.displacementX ?? 0.03), -0.06, 0.06),
    displacementZ: THREE.MathUtils.clamp(Number(src.displacement_z ?? defaults.displacementZ ?? 0.018), -0.045, 0.045),
    angulationDeg: THREE.MathUtils.clamp(Number(src.angulation_deg ?? defaults.angulationDeg ?? 9), -18, 18),
    obliqueSlope: THREE.MathUtils.clamp(Number(src.oblique_slope ?? defaults.obliqueSlope ?? 0.3), -0.68, 0.68),
    overrideY: THREE.MathUtils.clamp(Number(src.override_y ?? defaults.overrideY ?? 0.012), 0.004, 0.024),
    gapThickness: THREE.MathUtils.clamp(Number(src.gap_ratio ?? defaults.gapThickness ?? 0.014), 0.008, 0.026),
    hasSplinters: Boolean(src.has_splinters ?? defaults.hasSplinters ?? false),
  };
}

function getMeshWorldCenterAndSize(mesh) {
  if (!mesh || !mesh.geometry) return null;
  mesh.geometry.computeBoundingBox();
  const bb = mesh.geometry.boundingBox;
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  bb.getCenter(center);
  bb.getSize(size);
  const worldMin = bb.min.clone().applyQuaternion(mesh.quaternion).multiply(mesh.scale).add(mesh.position);
  const worldMax = bb.max.clone().applyQuaternion(mesh.quaternion).multiply(mesh.scale).add(mesh.position);
  const worldCenter = center.clone().applyQuaternion(mesh.quaternion).multiply(mesh.scale).add(mesh.position);
  const worldSize = new THREE.Vector3(
    Math.abs(worldMax.x - worldMin.x),
    Math.abs(worldMax.y - worldMin.y),
    Math.abs(worldMax.z - worldMin.z)
  );
  return {
    center: worldCenter,
    size: worldSize,
    min: new THREE.Vector3(Math.min(worldMin.x, worldMax.x), Math.min(worldMin.y, worldMax.y), Math.min(worldMin.z, worldMax.z)),
    max: new THREE.Vector3(Math.max(worldMin.x, worldMax.x), Math.max(worldMin.y, worldMax.y), Math.max(worldMin.z, worldMax.z)),
  };
}

function addFxBeacon(group, pulses, pt, ringRadius = 0.044, orientation = 'horizontal', colorHex = 0xf43f5e) {
  if (!pt) return;
  const halo = new THREE.Mesh(
    new THREE.SphereGeometry(ringRadius * 0.65, 16, 16),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.18, depthWrite: false })
  );
  halo.position.copy(pt);
  group.add(halo);

  const fxRing = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius, ringRadius * 0.095, 10, 32),
    new THREE.MeshBasicMaterial({ color: colorHex === 0xf43f5e ? 0xfb7185 : colorHex, transparent: true, opacity: 0.92 })
  );
  if (orientation === 'horizontal') fxRing.rotation.x = Math.PI / 2;
  else if (orientation === 'sagittal') fxRing.rotation.y = Math.PI / 2;
  fxRing.position.copy(pt);
  group.add(fxRing);
  pulses.push(fxRing);
}

/**
 * Construye un manguito de yeso ortopédico translúcido (fibra de vidrio / yeso circular)
 * alrededor de la extremidad en fase de control con yeso, permitiendo ver los huesos reducidos en su interior.
 */
function buildOrthopedicCastSleeve(group, hotspots, limbInfo, label = 'Yeso Ortopédico Circular (Inmovilización)') {
  if (!limbInfo) return;
  const h = limbInfo.size.y * 0.82;
  const rTop = Math.max(limbInfo.size.x, limbInfo.size.z) * 0.64;
  const rBot = Math.max(limbInfo.size.x, limbInfo.size.z) * 0.48;

  const castMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e8f0,
    emissive: 0x0ea5e9,
    emissiveIntensity: 0.08,
    roughness: 0.72,
    metalness: 0.02,
    transparent: true,
    opacity: 0.28,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const castMesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 32, 8, true), castMat);
  castMesh.position.set(limbInfo.center.x, limbInfo.center.y - limbInfo.size.y * 0.03, limbInfo.center.z);
  castMesh.userData = {
    hotspotId: 'orthopedic_cast',
    label,
    detail: 'Inmovilización ortopédica translúcida en control longitudinal; permite verificar alineación cortical interna.',
  };
  group.add(castMesh);
  hotspots.push(castMesh);

  // Bordes superior e inferior del yeso (anillos de acabado clínico)
  const rimMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55 });
  const topRim = new THREE.Mesh(new THREE.TorusGeometry(rTop, rTop * 0.04, 8, 32), rimMat);
  topRim.rotation.x = Math.PI / 2;
  topRim.position.set(limbInfo.center.x, limbInfo.center.y - limbInfo.size.y * 0.03 + h * 0.5, limbInfo.center.z);
  group.add(topRim);

  const botRim = new THREE.Mesh(new THREE.TorusGeometry(rBot, rBot * 0.045, 8, 32), rimMat);
  botRim.rotation.x = Math.PI / 2;
  botRim.position.set(limbInfo.center.x, limbInfo.center.y - limbInfo.size.y * 0.03 - h * 0.5, limbInfo.center.z);
  group.add(botRim);
}

/**
 * Construye el manguito de callo óseo (callo blando en control con yeso, o callo cortical remodelado en consolidación).
 */
function buildHealingCallusSleeve(group, hotspots, boneInfo, fractureRatio = 0.48, stage = 'cast_control') {
  if (!boneInfo) return null;
  const isConsolidated = stage === 'consolidated';
  const yCenter = THREE.MathUtils.lerp(boneInfo.min.y, boneInfo.max.y, fractureRatio);
  const rCore = Math.max(0.012, Math.min(boneInfo.size.x, boneInfo.size.z) * (isConsolidated ? 0.42 : 0.48));
  const halfH = boneInfo.size.y * (isConsolidated ? 0.095 : 0.08);

  const profile = [
    new THREE.Vector2(rCore * 0.72, -halfH),
    new THREE.Vector2(rCore * 1.08, -halfH * 0.55),
    new THREE.Vector2(rCore * (isConsolidated ? 1.22 : 1.32), 0),
    new THREE.Vector2(rCore * 1.08, halfH * 0.55),
    new THREE.Vector2(rCore * 0.72, halfH),
  ];

  const mat = isConsolidated
    ? new THREE.MeshPhysicalMaterial({
        color: 0xe6e0c8,
        emissive: 0x10b981,
        emissiveIntensity: 0.22,
        roughness: 0.36,
        clearcoat: 0.25,
        transparent: true,
        opacity: 0.86,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xfbbf24,
        emissive: 0xd97706,
        emissiveIntensity: 0.28,
        roughness: 0.42,
        transparent: true,
        opacity: 0.54,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

  const callus = new THREE.Mesh(new THREE.LatheGeometry(profile, 24), mat);
  callus.position.set(boneInfo.center.x, yCenter, boneInfo.center.z);
  callus.userData = {
    hotspotId: `callus_${stage}`,
    label: isConsolidated ? 'Callo Óseo Cortical Remodelado (Consolidado)' : 'Callo Blando Fibrocartilaginoso en Formación',
    detail: isConsolidated
      ? 'Puente óseo mineralizado continuo en las 4 corticales con restauración completa del eje diafisario.'
      : 'Formación inicial de callo óseo en foco de fractura reducido bajo inmovilización con yeso.',
  };
  group.add(callus);
  hotspots.push(callus);
  return new THREE.Vector3(boneInfo.center.x, yCenter, boneInfo.center.z);
}

function addCorticalSplinters(group, fxPt, scaleFactor = 1.0) {
  if (!fxPt) return;
  const offsets = [
    [0.032, 0.015, 0.022],
    [-0.028, -0.018, 0.022],
    [0.018, -0.024, -0.018],
  ];
  offsets.forEach(([ox, oy, oz], idx) => {
    const sp = new THREE.Mesh(
      new THREE.DodecahedronGeometry((0.015 - idx * 0.002) * scaleFactor, 0),
      new THREE.MeshPhysicalMaterial({ color: 0xf4e8d4, roughness: 0.42 })
    );
    sp.scale.set(1.45, 0.62, 0.78);
    sp.position.set(fxPt.x + ox * scaleFactor, fxPt.y + oy * scaleFactor, fxPt.z + oz * scaleFactor);
    sp.rotation.set(idx, idx * 0.8, 0.4);
    group.add(sp);
  });
}

/**
 * Clipping exacto de un triángulo contra un plano definido por una función de distancia firmada `distFn(x,y,z)`.
 * Garantiza CERO picos/espinas estiradas y bordes de fractura oblicuos milimétricamente limpios.
 */
function clipTriangleBySignedDistance(v0, v1, v2, d0, d1, d2, partA, partB, cutSegments) {
  const EPS = 1e-6;
  const a0 = d0 >= -EPS;
  const a1 = d1 >= -EPS;
  const a2 = d2 >= -EPS;

  if (a0 && a1 && a2) {
    partA.push(v0[0], v0[1], v0[2], v1[0], v1[1], v1[2], v2[0], v2[1], v2[2]);
    return;
  }
  if (!a0 && !a1 && !a2) {
    partB.push(v0[0], v0[1], v0[2], v1[0], v1[1], v1[2], v2[0], v2[1], v2[2]);
    return;
  }

  const lerpPt = (p, q, dp, dq) => {
    const denom = dp - dq;
    const t = Math.abs(denom) > 1e-9 ? THREE.MathUtils.clamp(dp / denom, 0, 1) : 0.5;
    return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  };

  // Rotar vértices para que `s` sea el vértice solitario preservando orientación (winding)
  const verts = [v0, v1, v2];
  const dists = [d0, d1, d2];
  const flags = [a0, a1, a2];
  const aCount = (a0 ? 1 : 0) + (a1 ? 1 : 0) + (a2 ? 1 : 0);
  const loneFlag = aCount === 1;
  const loneIdx = flags.findIndex((f) => f === loneFlag);
  const s = verts[loneIdx];
  const o1 = verts[(loneIdx + 1) % 3];
  const o2 = verts[(loneIdx + 2) % 3];
  const ds = dists[loneIdx];
  const do1 = dists[(loneIdx + 1) % 3];
  const do2 = dists[(loneIdx + 2) % 3];

  const p1 = lerpPt(s, o1, ds, do1);
  const p2 = lerpPt(s, o2, ds, do2);
  cutSegments.push([p1, p2]);

  const loneDest = loneFlag ? partA : partB;
  const pairDest = loneFlag ? partB : partA;

  loneDest.push(s[0], s[1], s[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
  pairDest.push(p1[0], p1[1], p1[2], o1[0], o1[1], o1[2], o2[0], o2[1], o2[2]);
  pairDest.push(p1[0], p1[1], p1[2], o2[0], o2[1], o2[2], p2[0], p2[1], p2[2]);
}

/**
 * CORTADOR REAL DE MALLA 3D EN 2 FRAGMENTOS SÓLIDOS CON CLIPPING EXACTO DE TRIÁNGULOS.
 * - Corta cada triángulo que cruza el plano oblicuo con interpolación lineal exacta -> CERO picos/espinas.
 * - Genera tapas medulares corticales exactas sobre el contorno real del corte en ambos fragmentos.
 * - Soporta `sharedPivot` para transformar dos huesos paralelos + muñeca/mano como un solo cuerpo rígido.
 */
function splitBoneIntoFracturedFragments(
  mesh,
  group,
  {
    axis = 'y',
    fractureRatio = 0.5,
    displacementX = 0.03,
    displacementZ = 0.018,
    angulationDeg = 8,
    angulationXDeg = 0,
    obliqueSlope = 0.28,
    overrideY = 0.012,
    sharedPivot = null,
  } = {}
) {
  const srcGeo = mesh.geometry?.index ? mesh.geometry.toNonIndexed() : mesh.geometry?.clone();
  if (!srcGeo || !srcGeo.attributes?.position) return null;

  srcGeo.computeBoundingBox();
  const bb = srcGeo.boundingBox;
  const height = Math.max(0.01, bb.max.y - bb.min.y);
  const width = Math.max(0.01, bb.max.x - bb.min.x);
  const centerX = (bb.min.x + bb.max.x) * 0.5;
  const centerY = (bb.min.y + bb.max.y) * 0.5;
  const centerZ = (bb.min.z + bb.max.z) * 0.5;
  const cutCoord =
    axis === 'x'
      ? bb.min.x + width * THREE.MathUtils.clamp(fractureRatio, 0.2, 0.8)
      : bb.min.y + height * THREE.MathUtils.clamp(fractureRatio, 0.16, 0.84);

  const distFn =
    axis === 'x'
      ? (x, y) => x - (cutCoord + (y - centerY) * obliqueSlope)
      : (x, y) => y - (cutCoord + (x - centerX) * obliqueSlope);

  const pos = srcGeo.attributes.position;
  const partA = [];
  const partB = [];
  const cutSegments = [];

  for (let i = 0; i < pos.count; i += 3) {
    const v0 = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const v1 = [pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)];
    const v2 = [pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)];
    clipTriangleBySignedDistance(
      v0,
      v1,
      v2,
      distFn(v0[0], v0[1]),
      distFn(v1[0], v1[1]),
      distFn(v2[0], v2[1]),
      partA,
      partB,
      cutSegments
    );
  }

  if (partA.length < 9 || partB.length < 9) return null;

  // Centroide exacto del anillo cortical cortado
  let cutCx = centerX;
  let cutCy = cutCoord;
  let cutCz = centerZ;
  if (cutSegments.length > 0) {
    let sx = 0, sy = 0, sz = 0;
    for (const [p1, p2] of cutSegments) {
      sx += p1[0] + p2[0];
      sy += p1[1] + p2[1];
      sz += p1[2] + p2[2];
    }
    const n = cutSegments.length * 2;
    cutCx = sx / n;
    cutCy = sy / n;
    cutCz = sz / n;
  }

  const geoA = new THREE.BufferGeometry();
  geoA.setAttribute('position', new THREE.Float32BufferAttribute(partA, 3));
  geoA.computeVertexNormals();
  mesh.geometry = geoA;

  const pivot = sharedPivot
    ? sharedPivot.clone()
    : new THREE.Vector3(cutCx, cutCy, cutCz);

  const quat = new THREE.Quaternion().setFromEuler(
    new THREE.Euler((angulationXDeg * Math.PI) / 180, 0, (angulationDeg * Math.PI) / 180, 'XYZ')
  );
  const tmpV = new THREE.Vector3();

  const transformPointArr = (arr) => {
    for (let i = 0; i < arr.length; i += 3) {
      tmpV.set(arr[i], arr[i + 1], arr[i + 2]);
      tmpV.sub(pivot).applyQuaternion(quat).add(pivot);
      if (axis === 'x') {
        arr[i] = tmpV.x + overrideY;
        arr[i + 1] = tmpV.y + displacementX;
        arr[i + 2] = tmpV.z + displacementZ;
      } else {
        arr[i] = tmpV.x + displacementX;
        arr[i + 1] = tmpV.y + overrideY;
        arr[i + 2] = tmpV.z + displacementZ;
      }
    }
  };

  transformPointArr(partB);

  const geoB = new THREE.BufferGeometry();
  geoB.setAttribute('position', new THREE.Float32BufferAttribute(partB, 3));
  geoB.computeVertexNormals();

  const lowerMesh = new THREE.Mesh(geoB, mesh.material);
  lowerMesh.position.copy(mesh.position);
  lowerMesh.quaternion.copy(mesh.quaternion);
  lowerMesh.scale.copy(mesh.scale);
  lowerMesh.userData = { ...mesh.userData };
  group.add(lowerMesh);

  // Tapas medulares anatómicas exactas construidas directamente desde el contorno real del corte (cero sobresalientes!)
  const marrowMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    emissive: 0x991b1b,
    emissiveIntensity: 0.48,
    roughness: 0.5,
    side: THREE.DoubleSide,
  });

  if (cutSegments.length >= 3) {
    const capAPos = [];
    const capBPos = [];
    for (const [p1, p2] of cutSegments) {
      capAPos.push(cutCx, cutCy, cutCz, p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
      capBPos.push(cutCx, cutCy, cutCz, p2[0], p2[1], p2[2], p1[0], p1[1], p1[2]);
    }
    transformPointArr(capBPos);

    const capAGeo = new THREE.BufferGeometry();
    capAGeo.setAttribute('position', new THREE.Float32BufferAttribute(capAPos, 3));
    capAGeo.computeVertexNormals();
    const capAMesh = new THREE.Mesh(capAGeo, marrowMat);
    capAMesh.position.copy(mesh.position);
    capAMesh.quaternion.copy(mesh.quaternion);
    capAMesh.scale.copy(mesh.scale);
    group.add(capAMesh);

    const capBGeo = new THREE.BufferGeometry();
    capBGeo.setAttribute('position', new THREE.Float32BufferAttribute(capBPos, 3));
    capBGeo.computeVertexNormals();
    const capBMesh = new THREE.Mesh(capBGeo, marrowMat);
    capBMesh.position.copy(mesh.position);
    capBMesh.quaternion.copy(mesh.quaternion);
    capBMesh.scale.copy(mesh.scale);
    group.add(capBMesh);
  }

  const cutPtA = new THREE.Vector3(cutCx, cutCy, cutCz);
  const cutPtB = cutPtA.clone().sub(pivot).applyQuaternion(quat).add(pivot);
  if (axis === 'x') {
    cutPtB.x += overrideY;
    cutPtB.y += displacementX;
    cutPtB.z += displacementZ;
  } else {
    cutPtB.x += displacementX;
    cutPtB.y += overrideY;
    cutPtB.z += displacementZ;
  }
  const localPt = cutPtA.clone().add(cutPtB).multiplyScalar(0.5);

  return {
    fxPoint: localPt.applyQuaternion(mesh.quaternion).multiply(mesh.scale).add(mesh.position),
    lowerMesh,
    pivot,
    cutCoord,
  };
}

/**
 * Fractura segmentaria lateral real en un arco costal con clipping exacto de triángulos
 * (soporta desplazamiento HACIA EL INTERIOR intratorácico o hacia el exterior).
 */
function applyRibSegmentalFracture(mesh, group, inward = true) {
  const srcGeo = mesh.geometry?.index ? mesh.geometry.toNonIndexed() : mesh.geometry?.clone();
  if (!srcGeo || !srcGeo.attributes?.position) return null;
  srcGeo.computeBoundingBox();
  const bb = srcGeo.boundingBox;
  const cutZ = (bb.min.z + bb.max.z) * 0.54;
  const pos = srcGeo.attributes.position;

  const isLeftRib = (mesh.userData?.boneName || '').startsWith('left-');
  // Lado derecho tiene X < 0; desplazamiento hacia el interior = +X en lado derecho, -X en lado izquierdo
  const inwardDir = isLeftRib ? -1 : 1;
  const shiftX = (inward ? inwardDir : -inwardDir) * 0.024;
  const shiftY = -0.011;
  const shiftZ = inward ? -0.008 : 0.008;

  const backPos = [];
  const frontPos = [];
  const cutSegments = [];

  for (let i = 0; i < pos.count; i += 3) {
    const v0 = [pos.getX(i), pos.getY(i), pos.getZ(i)];
    const v1 = [pos.getX(i + 1), pos.getY(i + 1), pos.getZ(i + 1)];
    const v2 = [pos.getX(i + 2), pos.getY(i + 2), pos.getZ(i + 2)];
    clipTriangleBySignedDistance(
      v0,
      v1,
      v2,
      cutZ - v0[2],
      cutZ - v1[2],
      cutZ - v2[2],
      backPos,
      frontPos,
      cutSegments
    );
  }

  if (backPos.length < 9 || frontPos.length < 9) return null;

  for (let i = 0; i < frontPos.length; i += 3) {
    frontPos[i] += shiftX;
    frontPos[i + 1] += shiftY;
    frontPos[i + 2] += shiftZ;
  }

  const backGeo = new THREE.BufferGeometry();
  backGeo.setAttribute('position', new THREE.Float32BufferAttribute(backPos, 3));
  backGeo.computeVertexNormals();
  mesh.geometry = backGeo;

  const frontGeo = new THREE.BufferGeometry();
  frontGeo.setAttribute('position', new THREE.Float32BufferAttribute(frontPos, 3));
  frontGeo.computeVertexNormals();
  const frontMesh = new THREE.Mesh(frontGeo, mesh.material);
  frontMesh.position.copy(mesh.position);
  frontMesh.quaternion.copy(mesh.quaternion);
  frontMesh.scale.copy(mesh.scale);
  frontMesh.userData = { ...mesh.userData };
  group.add(frontMesh);

  let fxX = (bb.min.x + bb.max.x) * 0.5;
  let fxY = (bb.min.y + bb.max.y) * 0.5;
  let fxZ = cutZ;
  if (cutSegments.length > 0) {
    let sx = 0, sy = 0, sz = 0;
    for (const [p1, p2] of cutSegments) {
      sx += p1[0] + p2[0];
      sy += p1[1] + p2[1];
      sz += p1[2] + p2[2];
    }
    const n = cutSegments.length * 2;
    fxX = sx / n;
    fxY = sy / n;
    fxZ = sz / n;
  }

  const localPt = new THREE.Vector3(fxX + shiftX * 0.5, fxY + shiftY * 0.5, fxZ + shiftZ * 0.5);
  return {
    fxPoint: localPt.applyQuaternion(mesh.quaternion).multiply(mesh.scale).add(mesh.position),
    frontMesh,
  };
}

/**
 * Fractura por compresión en cuña anterior paramétrica:
 * - Comprime EXCLUSIVAMENTE el cuerpo vertebral anterior (z >= 48% de la profundidad).
 * - Preserva 100% íntegros el muro posterior, pedículos, láminas y apófisis espinosa.
 * - Pinta por vértice en rojo carmesí SOLO el cuerpo vertebral anterior impactado, dejando el arco posterior en marfil sano.
 */
function applyVertebralWedgeFracture(mesh, compressionPct = 45, xrayMode = false) {
  const geo = mesh.geometry?.index ? mesh.geometry.toNonIndexed() : mesh.geometry?.clone();
  if (!geo || !geo.attributes?.position) return null;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const zSpan = Math.max(0.01, bb.max.z - bb.min.z);
  const yBase = bb.min.y;
  const pos = geo.attributes.position;
  const lossFrac = THREE.MathUtils.clamp((Number(compressionPct) || 45) / 100, 0.2, 0.62);

  // El muro posterior vertebral está aproximadamente al 48% de profundidad desde la punta espinosa
  const postWallZ = bb.min.z + zSpan * 0.48;
  const bodySpanZ = Math.max(0.005, bb.max.z - postWallZ);
  const colors = new Float32Array(pos.count * 3);
  const boneCol = new THREE.Color(0xece4d3);
  const fxCol = new THREE.Color(0xf43f5e);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const bodyFrac = THREE.MathUtils.clamp((z - postWallZ) / bodySpanZ, 0, 1);

    // Muro posterior y arco neural (bodyFrac === 0) quedan 100% intactos; cuña progresiva hacia el muro anterior
    const wedgeCurve = Math.pow(bodyFrac, 1.35);
    const compressFactor = 1 - wedgeCurve * lossFrac;
    const newY = yBase + (y - yBase) * compressFactor;
    pos.setXYZ(i, x * (1 + wedgeCurve * 0.045), newY, z + wedgeCurve * 0.006);

    const tint = THREE.MathUtils.smoothstep(bodyFrac, 0.04, 0.35);
    tmpCol.copy(boneCol).lerp(fxCol, tint);
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  pos.needsUpdate = true;
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  geo.computeBoundingBox();
  mesh.geometry = geo;

  if (!xrayMode) {
    mesh.material = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.36,
      metalness: 0.02,
      clearcoat: 0.16,
      clearcoatRoughness: 0.28,
      side: THREE.DoubleSide,
    });
  }

  const newBb = geo.boundingBox;
  const c = new THREE.Vector3();
  newBb.getCenter(c);
  const anteriorPt = new THREE.Vector3(c.x, (newBb.min.y + newBb.max.y) * 0.5, newBb.max.z - bodySpanZ * 0.22);
  return {
    fxPoint: anteriorPt.applyQuaternion(mesh.quaternion).multiply(mesh.scale).add(mesh.position),
    posteriorTopPivot: new THREE.Vector3(c.x, newBb.max.y, postWallZ),
    anteriorDropY: (bb.max.y - bb.min.y) * lossFrac * 0.38,
  };
}

function extractSkeletonSubset(skeletonScene, predicate, styleCfg) {
  const subset = new THREE.Group();
  const hotspots = [];

  skeletonScene.updateMatrixWorld(true);
  skeletonScene.traverse((obj) => {
    if (!obj.isMesh) return;
    const name = obj.name || obj.parent?.name || '';
    if (!predicate(name)) return;

    const cloned = obj.clone();
    cloned.geometry = obj.geometry.clone();
    cloned.matrixAutoUpdate = true;
    obj.matrixWorld.decompose(cloned.position, cloned.quaternion, cloned.scale);

    const isDisc = /disc/i.test(name);
    const isCartilage = /cartilage/i.test(name);

    styleMesh(cloned, {
      colorHex: isDisc ? 0x38bdf8 : isCartilage ? 0x94b8c4 : styleCfg.boneColor || 0xece4d3,
      xrayMode: styleCfg.xrayMode,
      kvpFactor: styleCfg.kvpFactor,
      inverted: styleCfg.inverted,
      opacity: styleCfg.boneOpacity ?? 1,
      roughness: isDisc ? 0.28 : 0.44,
    });

    cloned.userData = {
      boneName: name,
      hotspotId: name,
      label: translateAnatomyName(name),
      detail: styleCfg.defaultDetail || 'Estructura ósea anatómica 3D real (BodyParts3D) · Clic para inspeccionar',
    };
    subset.add(cloned);
    hotspots.push(cloned);
  });

  return { group: subset, hotspots };
}

function normalizeGroupToStudio(group, targetSize = 3.05, flipY = false) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) return { wrapper: group, scale: 1, center: new THREE.Vector3() };

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const scale = targetSize / maxDim;

  const wrapper = new THREE.Group();
  group.position.sub(center);
  wrapper.add(group);
  wrapper.scale.setScalar(scale);
  if (flipY) {
    wrapper.rotation.z = Math.PI;
  }
  return { wrapper, scale, center };
}

function buildSinusCavityVolume(group, hotspots, { pos, rx, ry, rz, state, id, label, detail }) {
  if (!pos) return;

  if (state === 'fluid_level') {
    const upperGeo = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const upper = new THREE.Mesh(
      upperGeo,
      new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.45 })
    );
    upper.scale.set(rx, ry, rz);
    upper.position.copy(pos);
    upper.userData = { hotspotId: `${id}_air`, label, detail };
    group.add(upper);

    const lowerGeo = new THREE.SphereGeometry(1, 18, 12, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
    const lower = new THREE.Mesh(
      lowerGeo,
      new THREE.MeshPhysicalMaterial({
        color: 0xea580c,
        emissive: 0x9a3412,
        emissiveIntensity: 0.42,
        transparent: true,
        opacity: 0.88,
      })
    );
    lower.scale.set(rx, ry, rz);
    lower.position.copy(pos);
    lower.userData = { hotspotId: id, label, detail };
    group.add(lower);
    hotspots.push(lower);
    return;
  }

  const isHemo = state === 'hemosinus';
  const isOpac = state === 'opacified';
  const isThick = state === 'mucosal_thickening';

  const mat = isHemo
    ? new THREE.MeshPhysicalMaterial({
        color: 0xdc2626,
        emissive: 0x991b1b,
        emissiveIntensity: 0.42,
        transparent: true,
        opacity: 0.84,
        roughness: 0.3,
      })
    : isOpac
    ? new THREE.MeshPhysicalMaterial({
        color: 0xea580c,
        emissive: 0x9a3412,
        emissiveIntensity: 0.35,
        transparent: true,
        opacity: 0.82,
        roughness: 0.35,
      })
    : isThick
    ? new THREE.MeshPhysicalMaterial({
        color: 0xf59e0b,
        emissive: 0xb45309,
        emissiveIntensity: 0.25,
        transparent: true,
        opacity: 0.62,
        roughness: 0.4,
      })
    : new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.42,
      });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 20), mat);
  mesh.scale.set(rx, ry, rz);
  mesh.position.copy(pos);
  mesh.userData = { hotspotId: id, label, detail };
  group.add(mesh);
  hotspots.push(mesh);
}

/**
 * Construye las asas intestinales centrales dilatadas (> 3 cm) con pliegues en pila de monedas
 * y múltiples niveles hidroaéreos horizontales escalonados — escalado 100% proporcional a la pelvis
 * y colocado estrictamente ANTERIOR a la columna lumbar en la cavidad peritoneal central.
 */
function buildIleusSteppedBowelLoops(parentGroup, hotspots, pulses, pBox, pCenter, pSize) {
  const ileusGroup = new THREE.Group();
  const frontZ = pBox.max.z + pSize.z * 0.06;
  const loopConfigs = [
    { x: pCenter.x - pSize.x * 0.14, y: pCenter.y + pSize.y * 0.56, z: frontZ, span: pSize.x * 0.38, archH: pSize.y * 0.15, r: pSize.x * 0.064 },
    { x: pCenter.x + pSize.x * 0.13, y: pCenter.y + pSize.y * 0.44, z: frontZ + pSize.z * 0.05, span: pSize.x * 0.42, archH: pSize.y * 0.16, r: pSize.x * 0.068 },
    { x: pCenter.x - pSize.x * 0.12, y: pCenter.y + pSize.y * 0.31, z: frontZ + pSize.z * 0.08, span: pSize.x * 0.44, archH: pSize.y * 0.165, r: pSize.x * 0.072 },
    { x: pCenter.x + pSize.x * 0.14, y: pCenter.y + pSize.y * 0.19, z: frontZ + pSize.z * 0.04, span: pSize.x * 0.38, archH: pSize.y * 0.145, r: pSize.x * 0.064 },
    { x: pCenter.x - pSize.x * 0.03, y: pCenter.y + pSize.y * 0.07, z: frontZ + pSize.z * 0.02, span: pSize.x * 0.36, archH: pSize.y * 0.135, r: pSize.x * 0.06 },
  ];

  const gasWallMat = new THREE.MeshPhysicalMaterial({
    color: 0x67e8f9,
    emissive: 0x0891b2,
    emissiveIntensity: 0.24,
    transparent: true,
    opacity: 0.42,
    roughness: 0.22,
    clearcoat: 0.45,
    side: THREE.DoubleSide,
  });

  const fluidMat = new THREE.MeshPhysicalMaterial({
    color: 0xf59e0b,
    emissive: 0xb45309,
    emissiveIntensity: 0.42,
    transparent: true,
    opacity: 0.88,
    roughness: 0.2,
  });

  const meniscusMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.98,
  });

  const foldMat = new THREE.MeshBasicMaterial({
    color: 0xcffafe,
    transparent: true,
    opacity: 0.68,
  });

  loopConfigs.forEach((cfg, idx) => {
    const pts = [];
    for (let k = 0; k <= 18; k++) {
      const t = k / 18;
      const angle = Math.PI * (1 - t); // arco invertido en U (cúpula aérea arriba)
      const lx = cfg.x + Math.cos(angle) * (cfg.span * 0.5);
      const ly = cfg.y + Math.sin(angle) * cfg.archH;
      const lz = cfg.z + Math.sin(angle) * (pSize.z * 0.05);
      pts.push(new THREE.Vector3(lx, ly, lz));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 32, cfg.r, 18, false);
    const loopMesh = new THREE.Mesh(tubeGeo, gasWallMat);
    loopMesh.userData = {
      hotspotId: `ileus_loop_${idx + 1}`,
      label: `Asa Dilatada #${idx + 1} · Nivel Hidroaéreo Escalonado`,
      detail: 'Dilatación luminal (> 3 cm) con pliegues conniventes en pila de monedas e interfase horizontal aire-líquido.',
    };
    ileusGroup.add(loopMesh);
    hotspots.push(loopMesh);

    // Pliegues conniventes (pila de monedas) nítidos a lo largo de cada asa dilatada
    for (let k = 2; k <= 16; k += 2) {
      const pt = curve.getPointAt(k / 18);
      const tan = curve.getTangentAt(k / 18);
      const fold = new THREE.Mesh(new THREE.TorusGeometry(cfg.r * 1.02, cfg.r * 0.09, 6, 18), foldMat);
      fold.position.copy(pt);
      fold.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tan);
      ileusGroup.add(fold);
    }

    // Niveles hidroaéreos horizontales escalonados (distinta altura en cada rama del asa)
    [
      { ox: -cfg.span * 0.44, hFrac: 0.44 },
      { ox: cfg.span * 0.44, hFrac: 0.56 },
    ].forEach(({ ox, hFrac }) => {
      const fluidH = cfg.archH * hFrac;
      const fluidCyl = new THREE.Mesh(new THREE.CylinderGeometry(cfg.r * 0.84, cfg.r * 0.84, fluidH, 16), fluidMat);
      fluidCyl.position.set(cfg.x + ox, cfg.y + fluidH * 0.42, cfg.z + pSize.z * 0.015);
      ileusGroup.add(fluidCyl);

      // Menisco horizontal brillante aire-líquido
      const meniscus = new THREE.Mesh(new THREE.CylinderGeometry(cfg.r * 0.9, cfg.r * 0.9, cfg.r * 0.16, 18), meniscusMat);
      meniscus.position.set(cfg.x + ox, cfg.y + fluidH * 0.92, cfg.z + pSize.z * 0.015);
      ileusGroup.add(meniscus);
    });

    if (idx === 1 || idx === 2) {
      addFxBeacon(ileusGroup, pulses, new THREE.Vector3(cfg.x, cfg.y + cfg.archH * 0.52, cfg.z + cfg.r * 1.2), pSize.x * 0.085, 'frontal');
    }
  });

  parentGroup.add(ileusGroup);
}

/**
 * Construye una vesícula biliar anatómica 3D en la fosa cística bajo el margen inferior del lóbulo hepático derecho,
 * con cálculo calcificado (~18 mm) impactado en el cuello/bacinete y sombra acústica posterior nítida.
 */
function buildGallbladderWithStone(organGroup, hotspots, pulses, pathology) {
  const gbGroup = new THREE.Group();
  // Coordenadas exactas en espacio NIH Visible Human bajo la cara visceral inferior del lóbulo hepático derecho
  // (despejando limpiamente el polo superior del riñón derecho!)
  gbGroup.position.set(-0.056, 0.318, 0.068);
  gbGroup.rotation.set(0.28, -0.22, -0.44);

  const gbProfile = [
    new THREE.Vector2(0.001, -0.038),
    new THREE.Vector2(0.015, -0.032),
    new THREE.Vector2(0.023, -0.018),
    new THREE.Vector2(0.024, -0.002),
    new THREE.Vector2(0.018, 0.015),
    new THREE.Vector2(0.012, 0.028), // bacinete / infundíbulo
    new THREE.Vector2(0.006, 0.040), // cuello / conducto cístico
    new THREE.Vector2(0.004, 0.050),
  ];

  // Pared externa translúcida verde-esmeralda cristalina para revelar claramente el lito calcificado intraluminal
  const gbWall = new THREE.Mesh(
    new THREE.LatheGeometry(gbProfile, 28),
    new THREE.MeshPhysicalMaterial({
      color: 0x10b981,
      emissive: 0x047857,
      emissiveIntensity: 0.18,
      roughness: 0.2,
      clearcoat: 0.65,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  gbWall.userData = {
    hotspotId: 'gallbladder_sac',
    label: 'Vesícula Biliar Distendida (Pared Engrosada)',
    detail: 'Distensión vesicular moderada con pared ligeramente engrosada y lito impactado en bacinete.',
  };
  gbGroup.add(gbWall);
  hotspots.push(gbWall);

  // Cálculo biliar calcificado (~18 mm) brillante e inconfundible en el cuello/bacinete
  const stoneMm = Number(pathology?.stone_mm) || 18;
  const stoneRadius = THREE.MathUtils.clamp((stoneMm / 1000) * 0.72, 0.009, 0.015);
  const stone = new THREE.Mesh(
    new THREE.DodecahedronGeometry(stoneRadius, 1),
    new THREE.MeshPhysicalMaterial({
      color: 0xfef9c3,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.52,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.6,
    })
  );
  stone.scale.set(1.06, 0.94, 1.0);
  stone.position.set(0, 0.018, 0.002);
  stone.userData = {
    hotspotId: 'gallstone_18mm',
    label: `Cálculo Biliar Calcificado (~${stoneMm} mm) en Bacinete`,
    detail: 'Lito ecogénico único impactado en el cuello de la vesícula biliar con sombra acústica posterior nítida.',
  };
  gbGroup.add(stone);
  hotspots.push(stone);

  // Sombra acústica posterior nítida proyectada detrás del cálculo
  if (pathology?.has_acoustic_shadow !== false) {
    const shadowCone = new THREE.Mesh(
      new THREE.ConeGeometry(stoneRadius * 2.1, 0.075, 22, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x020617,
        transparent: true,
        opacity: 0.54,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    shadowCone.rotation.x = -Math.PI / 2;
    shadowCone.position.set(0, 0.018, -0.044);
    gbGroup.add(shadowCone);
  }

  addFxBeacon(gbGroup, pulses, new THREE.Vector3(0, 0.018, 0.012), stoneRadius * 1.75, 'frontal');
  organGroup.add(gbGroup);
}

/**
 * Coloca los quistes hepáticos y renales en sus coordenadas anatómicas exactas sobre los modelos NIH.
 */
function buildHepatorenalCysts(organGroup, hotspots, pulses, cysts = []) {
  const cystMat = new THREE.MeshPhysicalMaterial({
    color: 0x22d3ee,
    emissive: 0x0284c7,
    emissiveIntensity: 0.52,
    roughness: 0.12,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.88,
  });

  const coordMap = {
    anterior_right_lobe: { pos: new THREE.Vector3(-0.072, 0.378, 0.058), r: 0.032 },
    posterior_exophytic: { pos: new THREE.Vector3(-0.086, 0.268, -0.036), r: 0.023 },
    intraparenchymal_upper: { pos: new THREE.Vector3(0.070, 0.324, -0.010), r: 0.017 },
    intraparenchymal_lower: { pos: new THREE.Vector3(0.082, 0.276, -0.014), r: 0.016 },
  };

  cysts.forEach((c, idx) => {
    const preset = coordMap[c.position] || {
      pos: c.organ === 'liver'
        ? new THREE.Vector3(-0.07, 0.37, 0.05)
        : c.organ === 'kidney-r'
        ? new THREE.Vector3(-0.074, 0.27, -0.038)
        : new THREE.Vector3(0.074, 0.30, -0.015),
      r: THREE.MathUtils.clamp(((Number(c.radius_mm) || 22) / 1000) * 0.72, 0.012, 0.034),
    };

    const sphere = new THREE.Mesh(new THREE.SphereGeometry(preset.r, 24, 24), cystMat);
    sphere.position.copy(preset.pos);
    sphere.userData = {
      hotspotId: `cyst_${idx}_${c.organ}`,
      label: c.label || `Quiste en ${c.organ}`,
      detail: c.detail || 'Lesión quística hipodensa de bordes bien definidos sin realce interno.',
    };
    organGroup.add(sphere);
    hotspots.push(sphere);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(preset.r * 1.18, preset.r * 0.075, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.9 })
    );
    rim.position.copy(preset.pos);
    if (c.position === 'posterior_exophytic') rim.rotation.y = Math.PI * 0.2;
    organGroup.add(rim);
    pulses.push(rim);
  });
}

/**
 * Construye la escena 3D real con modelos .glb hospitalarios según la modalidad y las mediciones calculadas.
 */
export async function buildRealGlbAnatomyScene(
  parentRoot,
  {
    mode = 'xray_thorax',
    region = 'Abdomen Completo',
    xrayMode = false,
    kvpFactor = 1.0,
    inverted = false,
    pathology = null,
  }
) {
  const hotspots = [];
  const pulses = [];
  const hasPathology = Boolean(pathology?.has_pathology);
  const hasFracture = hasPathology && pathology?.pathology_type === 'fracture';
  const side = resolveLimbSide(pathology, 'right');

  // =========================================================================
  // 1. ANTEBRAZO, MUÑECA Y MANO (Cuerpo rígido distal -> CERO deformación de muñeca!)
  // =========================================================================
  if (mode === 'xray_forearm' || mode === 'xray_hand') {
    const skel = await loadGlbCached('/models/skeleton.glb');
    const isHandOnly = mode === 'xray_hand';
    const prefix = `${side}-`;

    const { group, hotspots: hs } = extractSkeletonSubset(
      skel,
      (n) => {
        if (!n.startsWith(prefix)) return false;
        if (/toe/i.test(n)) return false;
        if (isHandOnly) {
          return /scaphoid|lunate|triquetral|pisiform|trapez|capitate|hamate|metacarpal|finger.*phalanx|thumb.*phalanx/i.test(n);
        }
        return /radius|ulna|scaphoid|lunate|triquetral|pisiform|trapez|capitate|hamate|metacarpal|finger.*phalanx|thumb.*phalanx/i.test(n);
      },
      { xrayMode, kvpFactor, inverted }
    );

    const forearmStage = pathology?.healing_stage || 'acute';

    if (hasFracture || forearmStage === 'cast_control' || forearmStage === 'consolidated') {
      const targets =
        Array.isArray(pathology?.target_bones) && pathology.target_bones.length
          ? pathology.target_bones
          : [`${prefix}radius`];
      const bothForearm = targets.includes(`${prefix}radius`) && targets.includes(`${prefix}ulna`);
      const radialOutwardSign = side === 'left' ? 1 : -1;

      const radiusMesh = hs.find((m) => m.userData.boneName === `${prefix}radius`);
      const ulnaMesh = hs.find((m) => m.userData.boneName === `${prefix}ulna`);
      const handMeshes = hs.filter((m) => !/radius|ulna/i.test(m.userData.boneName || ''));

      if (forearmStage === 'consolidated') {
        const rInfo = getMeshWorldCenterAndSize(radiusMesh);
        const uInfo = getMeshWorldCenterAndSize(ulnaMesh);
        if (radiusMesh && rInfo && targets.includes(`${prefix}radius`)) {
          const pt = buildHealingCallusSleeve(group, hs, rInfo, Number(pathology?.fracture_y_norm) || 0.5, 'consolidated');
          radiusMesh.userData.label = `${translateAnatomyName(`${prefix}radius`)} · Consolidación Ósea Completa`;
          addFxBeacon(group, pulses, pt, rInfo.size.y * 0.09, 'horizontal', 0x10b981);
        }
        if (ulnaMesh && uInfo && targets.includes(`${prefix}ulna`)) {
          const pt = buildHealingCallusSleeve(group, hs, uInfo, Number(pathology?.fracture_y_norm) || 0.47, 'consolidated');
          ulnaMesh.userData.label = `${translateAnatomyName(`${prefix}ulna`)} · Consolidación Ósea Completa`;
          addFxBeacon(group, pulses, pt, uInfo.size.y * 0.085, 'horizontal', 0x10b981);
        }
      } else if (bothForearm && radiusMesh && ulnaMesh) {
        const isCast = forearmStage === 'cast_control';
        const scaleF = isCast ? 0.24 : 1.0;
        // Calcular un pivote compartido exacto entre radio y cúbito a la altura de la fractura
        const rInfo = getMeshWorldCenterAndSize(radiusMesh);
        const uInfo = getMeshWorldCenterAndSize(ulnaMesh);
        const rSpec = getBoneFractureSpec(pathology, `${prefix}radius`, {
          fractureRatio: 0.5,
          displacementX: radialOutwardSign * 0.024,
          displacementZ: 0.018,
          angulationDeg: 8,
          obliqueSlope: 0.28,
          overrideY: 0.016,
        });
        const uSpec = getBoneFractureSpec(pathology, `${prefix}ulna`, {
          fractureRatio: 0.47,
          displacementX: radialOutwardSign * 0.024,
          displacementZ: 0.018,
          angulationDeg: 8,
          obliqueSlope: 0.24,
          overrideY: 0.016,
        });

        // Transformación rígida compartida proporcional a la longitud diafisaria para LOS DOS fragmentos distales + TODA la muñeca y mano (cero deformación!)
        const shaftLen = rInfo ? Math.max(0.18, rInfo.size.y) : 0.28;
        const sharedDispX = radialOutwardSign * THREE.MathUtils.clamp(shaftLen * 0.088, 0.018, 0.036) * scaleF;
        const sharedDispZ = THREE.MathUtils.clamp(shaftLen * 0.062, 0.012, 0.026) * scaleF;
        const sharedOverrideY = THREE.MathUtils.clamp(shaftLen * 0.052, 0.01, 0.022) * scaleF;
        const sharedAngZ = radialOutwardSign * THREE.MathUtils.clamp(Math.abs(rSpec.angulationDeg), 6, 10) * scaleF;
        const sharedAngX = 6 * scaleF;

        const cutYMid = rInfo && uInfo
          ? THREE.MathUtils.lerp(rInfo.min.y, rInfo.max.y, rSpec.fractureRatio)
          : 0.28;
        const sharedPivot = new THREE.Vector3(
          rInfo && uInfo ? (rInfo.center.x + uInfo.center.x) * 0.5 : -0.59,
          cutYMid,
          rInfo && uInfo ? (rInfo.center.z + uInfo.center.z) * 0.5 : -0.06
        );

        const resR = splitBoneIntoFracturedFragments(radiusMesh, group, {
          axis: 'y',
          fractureRatio: rSpec.fractureRatio,
          displacementX: sharedDispX,
          displacementZ: sharedDispZ,
          angulationDeg: sharedAngZ,
          angulationXDeg: sharedAngX,
          obliqueSlope: 0.34,
          overrideY: sharedOverrideY,
          sharedPivot,
        });
        const resU = splitBoneIntoFracturedFragments(ulnaMesh, group, {
          axis: 'y',
          fractureRatio: uSpec.fractureRatio,
          displacementX: sharedDispX,
          displacementZ: sharedDispZ,
          angulationDeg: sharedAngZ,
          angulationXDeg: sharedAngX,
          obliqueSlope: 0.28,
          overrideY: sharedOverrideY,
          sharedPivot,
        });

        // Mover TODOS los huesos del carpo, metacarpo y falanges con LA MISMA transformación rígida -> muñeca 100% intacta!
        handMeshes.forEach((hm) => {
          transformMeshVerticesAboutPivot(hm, sharedPivot, {
            rotX: (sharedAngX * Math.PI) / 180,
            rotZ: (sharedAngZ * Math.PI) / 180,
            dx: sharedDispX,
            dy: sharedOverrideY,
            dz: sharedDispZ,
          });
        });

        if (isCast && rInfo && uInfo) {
          buildHealingCallusSleeve(group, hs, rInfo, rSpec.fractureRatio, 'cast_control');
          buildHealingCallusSleeve(group, hs, uInfo, uSpec.fractureRatio, 'cast_control');
          const armBox = new THREE.Box3();
          armBox.expandByObject(radiusMesh);
          armBox.expandByObject(ulnaMesh);
          const armC = new THREE.Vector3();
          const armS = new THREE.Vector3();
          armBox.getCenter(armC);
          armBox.getSize(armS);
          buildOrthopedicCastSleeve(group, hs, { center: armC, size: armS }, 'Yeso Braquiopalmar Translúcido (Control)');
        }

        radiusMesh.userData.label = isCast
          ? `${translateAnatomyName(`${prefix}radius`)} · Control en Yeso`
          : `${translateAnatomyName(`${prefix}radius`)} · Fractura Diafisaria`;
        ulnaMesh.userData.label = isCast
          ? `${translateAnatomyName(`${prefix}ulna`)} · Control en Yeso`
          : `${translateAnatomyName(`${prefix}ulna`)} · Fractura Diafisaria`;
        if (resR?.lowerMesh) hs.push(resR.lowerMesh);
        if (resU?.lowerMesh) hs.push(resU.lowerMesh);
        addFxBeacon(group, pulses, resR?.fxPoint, shaftLen * 0.095, 'horizontal', isCast ? 0xf59e0b : 0xf43f5e);
        addFxBeacon(group, pulses, resU?.fxPoint, shaftLen * 0.088, 'horizontal', isCast ? 0xf59e0b : 0xf43f5e);
      } else {
        // Fractura aislada de un solo hueso (radio o cúbito o carpo)
        for (const boneName of targets) {
          const boneMesh = hs.find((m) => m.userData.boneName === boneName);
          if (!boneMesh) continue;
          if (/radius|ulna/i.test(boneName)) {
            const isRadius = boneName.includes('radius');
            const outward = isRadius ? radialOutwardSign : -radialOutwardSign;
            const spec = getBoneFractureSpec(pathology, boneName, {
              fractureRatio: 0.26,
              displacementX: outward * 0.02,
              displacementZ: 0.016,
              angulationDeg: 7,
            });
            const dispX = outward * THREE.MathUtils.clamp(Math.abs(spec.displacementX), 0.014, 0.024);
            const angZ = outward * THREE.MathUtils.clamp(Math.abs(spec.angulationDeg), 4, 8);
            const res = splitBoneIntoFracturedFragments(boneMesh, group, {
              axis: 'y',
              fractureRatio: spec.fractureRatio,
              displacementX: dispX,
              displacementZ: THREE.MathUtils.clamp(spec.displacementZ, -0.018, 0.018),
              angulationDeg: angZ,
              obliqueSlope: -spec.obliqueSlope,
              overrideY: 0.008,
              gapThickness: spec.gapThickness,
            });
            // Desplazar suavemente la muñeca con el radio distal en fracturas de Colles para mantener congruencia
            if (isRadius && spec.fractureRatio <= 0.35 && res?.pivot) {
              handMeshes.forEach((hm) => {
                transformMeshVerticesAboutPivot(hm, res.pivot, {
                  rotZ: (angZ * 0.75 * Math.PI) / 180,
                  dx: dispX * 0.85,
                  dy: 0.006,
                  dz: THREE.MathUtils.clamp(spec.displacementZ, -0.018, 0.018) * 0.85,
                });
              });
            }
            boneMesh.userData.label = `${translateAnatomyName(boneName)} · Fractura Detectada`;
            if (res?.lowerMesh) hs.push(res.lowerMesh);
            addFxBeacon(group, pulses, res?.fxPoint, 0.036, 'horizontal');
          } else {
            styleMesh(boneMesh, { colorHex: 0xf43f5e, xrayMode, kvpFactor, inverted, opacity: 0.96, roughness: 0.32 });
            const info = getMeshWorldCenterAndSize(boneMesh);
            addFxBeacon(group, pulses, info?.center, 0.024, 'frontal');
          }
        }
      }
    }

    // Mantener orientación anatómica erguida (codo proximal arriba, muñeca/mano distal abajo, coincidiendo con la placa AP/Lat!)
    const { wrapper } = normalizeGroupToStudio(group, 3.2, false);
    parentRoot.add(wrapper);
    hotspots.push(...hs);
    return { hotspots, pulses };
  }

  // =========================================================================
  // 1B. PIERNA (Tibia con trazo oblicuo lateral + posterior · Peroné íntegro sin colisión)
  // =========================================================================
  if (mode === 'xray_leg') {
    const skel = await loadGlbCached('/models/skeleton.glb');
    const prefix = `${side}-`;
    const { group, hotspots: hs } = extractSkeletonSubset(
      skel,
      (n) => new RegExp(`^${prefix}(tibia|fibula|patella)$`, 'i').test(n),
      { xrayMode, kvpFactor, inverted }
    );

    const healingStage = pathology?.healing_stage || 'acute';

    if (hasFracture || healingStage === 'cast_control' || healingStage === 'consolidated') {
      const targets =
        Array.isArray(pathology?.target_bones) && pathology.target_bones.length
          ? pathology.target_bones
          : [`${prefix}tibia`];
      const bothBroken = targets.includes(`${prefix}tibia`) && targets.includes(`${prefix}fibula`);
      const fibulaMesh = hs.find((m) => m.userData.boneName === `${prefix}fibula`);
      const tibiaMesh = hs.find((m) => m.userData.boneName === `${prefix}tibia`);
      const fibInfo = getMeshWorldCenterAndSize(fibulaMesh);
      const tibInfo = getMeshWorldCenterAndSize(tibiaMesh);
      // Lado derecho: peroné es lateral (-X); lado izquierdo: peroné es lateral (+X)
      const lateralSign = side === 'left' ? 1 : -1;
      const awayFromFibulaSign = -lateralSign;

      if (healingStage === 'consolidated') {
        // Fase 3: Consolidación ósea completa -> eje tibial restaurado y continuo con callo cortical remodelado
        if (tibiaMesh && tibInfo) {
          const callusPt = buildHealingCallusSleeve(group, hs, tibInfo, Number(pathology?.fracture_y_norm) || 0.48, 'consolidated');
          tibiaMesh.userData.label = `${translateAnatomyName(`${prefix}tibia`)} · Consolidación Ósea Completa`;
          tibiaMesh.userData.detail = pathology?.clinical_summary || 'Puente cortical continuo con callo óseo remodelado y eje anatómico restaurado.';
          addFxBeacon(group, pulses, callusPt, tibInfo.size.y * 0.105, 'horizontal', 0x10b981);
        }
      } else {
        const isCast = healingStage === 'cast_control';
        for (const boneName of targets) {
          const boneMesh = hs.find((m) => m.userData.boneName === boneName);
          if (!boneMesh) continue;
          const isTibia = boneName.includes('tibia');
          const boneInfo = getMeshWorldCenterAndSize(boneMesh);
          const boneLen = boneInfo ? Math.max(0.28, boneInfo.size.y) : 0.4;
          const spec = getBoneFractureSpec(pathology, boneName, {
            fractureRatio: 0.48,
            displacementX: isTibia ? lateralSign * boneLen * 0.045 : lateralSign * boneLen * 0.04,
            displacementZ: -boneLen * 0.055,
            angulationDeg: 3.5,
            obliqueSlope: 0.52,
          });

          let safeDispX = THREE.MathUtils.clamp(spec.displacementX, -boneLen * 0.06, boneLen * 0.06);
          let safeDispZ = THREE.MathUtils.clamp(spec.displacementZ, -boneLen * 0.065, boneLen * 0.05);
          let safeAng = THREE.MathUtils.clamp(spec.angulationDeg, -5, 5);

          if (isTibia && !bothBroken) {
            const gapToFib =
              fibInfo && tibInfo ? Math.max(0.018, Math.abs(fibInfo.center.x - tibInfo.center.x) - (fibInfo.size.x + tibInfo.size.x) * 0.22) : 0.028;
            safeDispX = lateralSign * Math.min(boneLen * 0.044, gapToFib * 0.85);
            safeDispZ = -Math.max(Math.abs(safeDispZ), boneLen * 0.058);
            safeAng = awayFromFibulaSign * 3.8;
          } else if (bothBroken) {
            safeDispX = awayFromFibulaSign * THREE.MathUtils.clamp(Math.abs(safeDispX), boneLen * 0.045, boneLen * 0.07);
            safeAng = awayFromFibulaSign * THREE.MathUtils.clamp(Math.abs(safeAng), 4, 7);
          }

          // En fase de control con yeso: reducción ortopédica del ~72% del desplazamiento + callo blando inicial
          const scaleFactor = isCast ? 0.26 : 1.0;

          const res = splitBoneIntoFracturedFragments(boneMesh, group, {
            axis: 'y',
            fractureRatio: spec.fractureRatio,
            displacementX: safeDispX * scaleFactor,
            displacementZ: safeDispZ * scaleFactor,
            angulationDeg: safeAng * scaleFactor,
            angulationXDeg: isTibia ? -4.0 * scaleFactor : 0,
            obliqueSlope: isTibia ? 0.56 * awayFromFibulaSign : spec.obliqueSlope,
            overrideY: boneLen * (isCast ? 0.002 : 0.006),
          });

          boneMesh.userData.label = isCast
            ? `${translateAnatomyName(boneName)} · Control en Yeso (Reducción Estable)`
            : `${translateAnatomyName(boneName)} · Fractura Diafisaria Oblicua`;
          boneMesh.userData.detail = pathology?.clinical_summary || 'Trazo oblicuo cortical con peroné lateral íntegro.';
          if (res?.lowerMesh) hs.push(res.lowerMesh);
          if (!isCast && spec.hasSplinters && res?.fxPoint) addCorticalSplinters(group, res.fxPoint, 0.85);
          if (isCast && boneInfo) {
            buildHealingCallusSleeve(group, hs, boneInfo, spec.fractureRatio, 'cast_control');
          }
          addFxBeacon(
            group,
            pulses,
            res?.fxPoint,
            isTibia ? boneLen * 0.115 : boneLen * 0.08,
            'horizontal',
            isCast ? 0xf59e0b : 0xf43f5e
          );
        }

        if (isCast) {
          group.updateMatrixWorld(true);
          const legBox = new THREE.Box3().setFromObject(group);
          const legCenter = new THREE.Vector3();
          const legSize = new THREE.Vector3();
          legBox.getCenter(legCenter);
          legBox.getSize(legSize);
          buildOrthopedicCastSleeve(group, hs, { center: legCenter, size: legSize }, 'Yeso Ortopédico Suropédico / Inguinopédico (Control)');
        }
      }
    }

    const { wrapper } = normalizeGroupToStudio(group, 3.25);
    parentRoot.add(wrapper);
    hotspots.push(...hs);
    return { hotspots, pulses };
  }

  // =========================================================================
  // 2. HÚMERO, HOMBRO Y CLAVÍCULA
  // =========================================================================
  if (mode === 'xray_humerus') {
    const skel = await loadGlbCached('/models/skeleton.glb');
    const prefix = `${side}-`;
    const { group, hotspots: hs } = extractSkeletonSubset(
      skel,
      (n) => new RegExp(`^${prefix}(humerus|clavicle|scapula)$`, 'i').test(n),
      { xrayMode, kvpFactor, inverted }
    );

    if (hasFracture) {
      const targets =
        Array.isArray(pathology?.target_bones) && pathology.target_bones.length
          ? pathology.target_bones
          : [`${prefix}humerus`];

      for (const boneName of targets) {
        const boneMesh = hs.find((m) => m.userData.boneName === boneName);
        if (!boneMesh) continue;
        const isClav = boneName.includes('clavicle');
        const spec = getBoneFractureSpec(pathology, boneName, {
          fractureRatio: 0.5,
          displacementX: isClav ? 0.02 : 0.032,
          angulationDeg: 9,
        });

        const res = splitBoneIntoFracturedFragments(boneMesh, group, {
          axis: isClav ? 'x' : 'y',
          fractureRatio: spec.fractureRatio,
          displacementX: THREE.MathUtils.clamp(spec.displacementX, -0.035, 0.035),
          displacementZ: THREE.MathUtils.clamp(spec.displacementZ, -0.022, 0.022),
          angulationDeg: THREE.MathUtils.clamp(spec.angulationDeg, -10, 10),
          obliqueSlope: spec.obliqueSlope,
          overrideY: 0.01,
          gapThickness: spec.gapThickness,
        });
        boneMesh.userData.label = `${translateAnatomyName(boneName)} · Fractura Detectada`;
        if (res?.lowerMesh) hs.push(res.lowerMesh);
        if (spec.hasSplinters && res?.fxPoint) addCorticalSplinters(group, res.fxPoint, 0.85);
        addFxBeacon(group, pulses, res?.fxPoint, isClav ? 0.038 : 0.06, isClav ? 'frontal' : 'horizontal');
      }
    }

    const { wrapper } = normalizeGroupToStudio(group, 3.1);
    parentRoot.add(wrapper);
    hotspots.push(...hs);
    return { hotspots, pulses };
  }

  // =========================================================================
  // 3. RODILLA / FÉMUR
  // =========================================================================
  if (mode === 'xray_limb') {
    if (hasFracture || side === 'left') {
      const skel = await loadGlbCached('/models/skeleton.glb');
      const prefix = `${side}-`;
      const { group, hotspots: hs } = extractSkeletonSubset(
        skel,
        (n) => new RegExp(`^${prefix}(femur|patella|tibia|fibula)$`, 'i').test(n),
        { xrayMode, kvpFactor, inverted }
      );

      if (hasFracture) {
        const targets =
          Array.isArray(pathology?.target_bones) && pathology.target_bones.length
            ? pathology.target_bones
            : [`${prefix}femur`];

        for (const boneName of targets) {
          const boneMesh = hs.find((m) => m.userData.boneName === boneName);
          if (!boneMesh) continue;
          if (boneName.includes('patella')) {
            styleMesh(boneMesh, { colorHex: 0xf43f5e, xrayMode, kvpFactor, inverted, opacity: 0.96, roughness: 0.3 });
            const info = getMeshWorldCenterAndSize(boneMesh);
            addFxBeacon(group, pulses, info?.center, 0.05, 'frontal');
          } else {
            const spec = getBoneFractureSpec(pathology, boneName, {
              fractureRatio: boneName.includes('tibia') ? 0.82 : 0.25,
              displacementX: 0.032,
              angulationDeg: 8,
            });
            const res = splitBoneIntoFracturedFragments(boneMesh, group, {
              axis: 'y',
              fractureRatio: spec.fractureRatio,
              displacementX: THREE.MathUtils.clamp(spec.displacementX, -0.036, 0.036),
              displacementZ: THREE.MathUtils.clamp(spec.displacementZ, -0.022, 0.022),
              angulationDeg: THREE.MathUtils.clamp(spec.angulationDeg, -9, 9),
              obliqueSlope: spec.obliqueSlope,
              overrideY: 0.012,
              gapThickness: spec.gapThickness,
            });
            boneMesh.userData.label = `${translateAnatomyName(boneName)} · Fractura Detectada`;
            if (res?.lowerMesh) hs.push(res.lowerMesh);
            addFxBeacon(group, pulses, res?.fxPoint, 0.065, 'horizontal');
          }
        }
      }

      const { wrapper } = normalizeGroupToStudio(group, 3.2);
      parentRoot.add(wrapper);
      hotspots.push(...hs);
      return { hotspots, pulses };
    }

    const knee = await loadGlbCached('/models/knee-r.glb');
    knee.traverse((obj) => {
      if (!obj.isMesh) return;
      const n = obj.name || obj.parent?.name || '';
      const isCart = /cartilage|cruciate|menisc/i.test(n);
      styleMesh(obj, {
        colorHex: isCart ? 0x5eead4 : 0xece4d3,
        xrayMode,
        kvpFactor,
        inverted,
        opacity: isCart ? 0.88 : 1,
        roughness: isCart ? 0.25 : 0.42,
      });
      obj.userData = {
        hotspotId: n,
        label: translateAnatomyName(n),
        detail: 'Articulación de rodilla anatómica real (NIH Visible Human) · Cortical e interlínea conservadas',
      };
      hotspots.push(obj);
    });
    const { wrapper } = normalizeGroupToStudio(knee, 3.15);
    parentRoot.add(wrapper);
    return { hotspots, pulses };
  }

  // =========================================================================
  // 4. TOBILLO Y PIE
  // =========================================================================
  if (mode === 'xray_ankle') {
    const skel = await loadGlbCached('/models/skeleton.glb');
    const prefix = `${side}-`;
    const { group, hotspots: hs } = extractSkeletonSubset(
      skel,
      (n) => new RegExp(`^${prefix}(tibia|fibula|talus|calcaneus|navicular|cuboid|.*cuneiform|.*metatarsal|.*toe)`, 'i').test(n),
      { xrayMode, kvpFactor, inverted }
    );

    if (hasFracture) {
      const targets =
        Array.isArray(pathology?.target_bones) && pathology.target_bones.length
          ? pathology.target_bones
          : [`${prefix}fibula`];

      for (const boneName of targets) {
        const boneMesh = hs.find((m) => m.userData.boneName === boneName);
        if (!boneMesh) continue;
        if (/tibia|fibula/i.test(boneName)) {
          const spec = getBoneFractureSpec(pathology, boneName, {
            fractureRatio: 0.16,
            displacementX: boneName.includes('fibula') ? -0.02 : 0.02,
            angulationDeg: 6,
          });
          const res = splitBoneIntoFracturedFragments(boneMesh, group, {
            axis: 'y',
            fractureRatio: THREE.MathUtils.clamp(spec.fractureRatio, 0.12, 0.28),
            displacementX: THREE.MathUtils.clamp(spec.displacementX, -0.026, 0.026),
            displacementZ: THREE.MathUtils.clamp(spec.displacementZ, -0.018, 0.018),
            angulationDeg: THREE.MathUtils.clamp(spec.angulationDeg, -8, 8),
            obliqueSlope: spec.obliqueSlope,
            overrideY: 0.008,
            gapThickness: spec.gapThickness,
          });
          boneMesh.userData.label = `${translateAnatomyName(boneName)} · Fractura Maleolar`;
          if (res?.lowerMesh) hs.push(res.lowerMesh);
          addFxBeacon(group, pulses, res?.fxPoint, 0.044, 'horizontal');
        } else {
          styleMesh(boneMesh, { colorHex: 0xf43f5e, xrayMode, kvpFactor, inverted, opacity: 0.96, roughness: 0.32 });
          const info = getMeshWorldCenterAndSize(boneMesh);
          addFxBeacon(group, pulses, info?.center, 0.038, 'frontal');
        }
      }
    }

    const { wrapper } = normalizeGroupToStudio(group, 3.15);
    parentRoot.add(wrapper);
    hotspots.push(...hs);
    return { hotspots, pulses };
  }

  // =========================================================================
  // 5. TÓRAX PA Y LATERAL (Desplazamiento costal hacia el interior + pulmones reales)
  // =========================================================================
  if (mode === 'xray_thorax') {
    const [skel, lungScene, heartScene] = await Promise.all([
      loadGlbCached('/models/skeleton.glb'),
      loadGlbCached('/models/lung.glb'),
      loadGlbCached('/models/heart.glb'),
    ]);

    const { group: cageGroup, hotspots: cageHs } = extractSkeletonSubset(
      skel,
      (n) => /thoracic-vertebra|sternum|xiphoid|rib|costal-cartilage|clavicle|scapula/i.test(n),
      { xrayMode, kvpFactor, inverted, boneOpacity: xrayMode ? 0.85 : 0.92 }
    );

    const thoraxStage = pathology?.healing_stage || 'acute';
    if ((hasFracture || thoraxStage === 'cast_control' || thoraxStage === 'consolidated') && Array.isArray(pathology?.target_bones) && pathology.target_bones.length) {
      const targets = pathology.target_bones;
      const inward = pathology?.inward_displacement !== false;
      cageHs.forEach((m) => {
        const bName = m.userData.boneName || '';
        if (!targets.includes(bName)) return;

        if (thoraxStage === 'consolidated') {
          styleMesh(m, { colorHex: 0xd1fae5, xrayMode, kvpFactor, inverted, opacity: 0.96, roughness: 0.36 });
          m.userData.label = `${translateAnatomyName(bName)} · Consolidación Costal Completa`;
          const info = getMeshWorldCenterAndSize(m);
          addFxBeacon(cageGroup, pulses, info?.center, 0.026, 'sagittal', 0x10b981);
        } else if (/rib/i.test(bName)) {
          const ribRes = applyRibSegmentalFracture(m, cageGroup, inward);
          const col = thoraxStage === 'cast_control' ? 0xf59e0b : 0xf43f5e;
          styleMesh(m, { colorHex: col, xrayMode, kvpFactor, inverted, opacity: 0.96, roughness: 0.3 });
          if (ribRes?.frontMesh) {
            styleMesh(ribRes.frontMesh, { colorHex: col, xrayMode, kvpFactor, inverted, opacity: 0.96, roughness: 0.3 });
            cageHs.push(ribRes.frontMesh);
          }
          m.userData.label = `${translateAnatomyName(bName)} · ${thoraxStage === 'cast_control' ? 'Callo Costal en Evolución' : 'Fractura Costal Segmentaria'}`;
          m.userData.detail = pathology?.clinical_summary || 'Solución de continuidad cortical oblicua con escalón y desplazamiento hacia el interior.';
          addFxBeacon(cageGroup, pulses, ribRes?.fxPoint, 0.03, 'sagittal', col);
        } else if (/clavicle/i.test(bName)) {
          const spec = getBoneFractureSpec(pathology, bName, { fractureRatio: 0.5, displacementX: 0.02, angulationDeg: 10 });
          const res = splitBoneIntoFracturedFragments(m, cageGroup, {
            axis: 'x',
            fractureRatio: spec.fractureRatio,
            displacementX: spec.displacementX,
            displacementZ: spec.displacementZ,
            angulationDeg: spec.angulationDeg,
            obliqueSlope: spec.obliqueSlope,
          });
          styleMesh(m, { colorHex: 0xf43f5e, xrayMode, kvpFactor, inverted, opacity: 0.96, roughness: 0.3 });
          if (res?.lowerMesh) cageHs.push(res.lowerMesh);
          addFxBeacon(cageGroup, pulses, res?.fxPoint, 0.036, 'frontal');
        } else {
          styleMesh(m, { colorHex: 0xf43f5e, xrayMode, kvpFactor, inverted, opacity: 0.96, roughness: 0.3 });
          const info = getMeshWorldCenterAndSize(m);
          addFxBeacon(cageGroup, pulses, info?.center, 0.04, 'frontal');
        }
      });
    }

    cageGroup.updateMatrixWorld(true);
    const cageBox = new THREE.Box3().setFromObject(cageGroup);
    const cageSize = new THREE.Vector3();
    const cageCenter = new THREE.Vector3();
    cageBox.getSize(cageSize);
    cageBox.getCenter(cageCenter);

    const lungState = pathology?.lung_state || null;
    const visceraGroup = new THREE.Group();
    lungScene.traverse((o) => {
      if (!o.isMesh) return;
      const nLower = (o.name || '').toLowerCase();
      const isRightLung = nLower.includes('right') || nLower.includes('_r_');
      const isLeftLung = nLower.includes('left') || nLower.includes('_l_');

      let lungColor = 0xd98a84;
      let lungOp = xrayMode ? 0.42 : 0.72;
      let lungDetail = 'Parénquima pulmonar real (NIH Visible Human) · Ventilación conservada';

      if (hasPathology && lungState) {
        const consRight = lungState.consolidation_side === 'right' || lungState.consolidation_side === 'bilateral';
        const consLeft = lungState.consolidation_side === 'left' || lungState.consolidation_side === 'bilateral';
        if ((isRightLung && consRight) || (isLeftLung && consLeft)) {
          lungColor = 0xf59e0b;
          lungOp = 0.86;
          lungDetail = pathology?.clinical_summary || 'Opacidad / consolidación parenquimatosa medida en la placa.';
        }
        if ((isRightLung && lungState.pneumothorax_side === 'right') || (isLeftLung && lungState.pneumothorax_side === 'left')) {
          lungColor = 0x38bdf8;
          lungOp = 0.36;
          o.scale.multiplyScalar(0.76);
          lungDetail = 'Colapso pulmonar parcial compatible con neumotórax.';
        }
      }

      styleMesh(o, { colorHex: lungColor, xrayMode, kvpFactor, inverted, opacity: lungOp, roughness: 0.36 });
      o.userData = { hotspotId: o.name, label: translateAnatomyName(o.name), detail: lungDetail };
      hotspots.push(o);
    });

    heartScene.traverse((o) => {
      if (!o.isMesh) return;
      styleMesh(o, { colorHex: 0xa61d2e, xrayMode, kvpFactor, inverted, opacity: xrayMode ? 0.65 : 0.96, roughness: 0.3 });
      o.userData = { hotspotId: o.name, label: translateAnatomyName(o.name), detail: 'Corazón anatómico real (NIH Visible Human)' };
      hotspots.push(o);
    });
    visceraGroup.add(lungScene);
    visceraGroup.add(heartScene);

    visceraGroup.updateMatrixWorld(true);
    const vBox = new THREE.Box3().setFromObject(visceraGroup);
    const vSize = new THREE.Vector3();
    const vCenter = new THREE.Vector3();
    vBox.getSize(vSize);
    vBox.getCenter(vCenter);
    const vScale = (cageSize.x * 0.68) / Math.max(0.001, vSize.x);
    visceraGroup.scale.setScalar(vScale);
    visceraGroup.position.set(
      cageCenter.x - vCenter.x * vScale,
      cageCenter.y - vCenter.y * vScale - cageSize.y * 0.04,
      cageCenter.z - vCenter.z * vScale + cageSize.z * 0.04
    );

    if (hasPathology && lungState) {
      const addEffusion = (effSide) => {
        const effMesh = new THREE.Mesh(
          new THREE.CylinderGeometry(cageSize.x * 0.16, cageSize.x * 0.2, cageSize.y * 0.14, 24),
          new THREE.MeshPhysicalMaterial({
            color: 0x0ea5e9,
            emissive: 0x0369a1,
            emissiveIntensity: 0.35,
            transparent: true,
            opacity: 0.72,
            roughness: 0.2,
          })
        );
        effMesh.position.set(
          cageCenter.x + (effSide === 'left' ? cageSize.x * 0.22 : -cageSize.x * 0.22),
          cageCenter.y - cageSize.y * 0.28,
          cageCenter.z
        );
        effMesh.userData = {
          hotspotId: `effusion_${effSide}`,
          label: `Derrame Pleural Basal ${effSide === 'left' ? 'Izquierdo' : 'Derecho'}`,
          detail: 'Borramiento del ángulo costofrénico por ocupación líquida pleural.',
        };
        cageGroup.add(effMesh);
        hotspots.push(effMesh);
      };
      if (lungState.right_effusion) addEffusion('right');
      if (lungState.left_effusion) addEffusion('left');
    }

    const combined = new THREE.Group();
    combined.add(cageGroup);
    combined.add(visceraGroup);
    const { wrapper } = normalizeGroupToStudio(combined, 3.15);
    parentRoot.add(wrapper);
    hotspots.push(...cageHs);
    return { hotspots, pulses };
  }

  // =========================================================================
  // 6. COLUMNA CERVICAL, TORÁCICA O LUMBAR (Pivote exacto en muro posterior de L2!)
  // =========================================================================
  if (mode === 'xray_spine') {
    const skel = await loadGlbCached('/models/skeleton.glb');
    const levelRaw = String(pathology?.vertebra_level || '').toUpperCase();
    const spineRegion = levelRaw.startsWith('C')
      ? 'cervical'
      : levelRaw.startsWith('L') || levelRaw === 'T12'
      ? 'lumbar'
      : levelRaw.startsWith('T')
      ? 'thoracic'
      : pathology?.spine_region || 'lumbar';

    const spinePredicate =
      spineRegion === 'cervical'
        ? (n) => /atlas-c1|axis-c2|cervical-vertebra|first-thoracic-vertebra-t1|intervertebral-disc-(c\d|c7-t1)/i.test(n)
        : spineRegion === 'thoracic'
        ? (n) => /thoracic-vertebra|intervertebral-disc-t\d/i.test(n)
        : (n) => /lumbar-vertebra|twelfth-thoracic|eleventh-thoracic|sacrum|intervertebral-disc-(t11-t12|t12-l1|l\d)/i.test(n);

    const { group, hotspots: hs } = extractSkeletonSubset(skel, spinePredicate, { xrayMode, kvpFactor, inverted });

    if (hasPathology) {
      const level = (levelRaw || (spineRegion === 'cervical' ? 'C5' : spineRegion === 'thoracic' ? 'T8' : 'L2')).toLowerCase();
      const targetVert = hs.find((m) => (m.userData.boneName || '').toLowerCase().endsWith(`-${level}`));

      const scolDeg = Number(pathology?.scoliosis_deg) || 0;
      if (Math.abs(scolDeg) >= 5 && hs.length > 2) {
        const infos = hs.map((m) => ({ m, info: getMeshWorldCenterAndSize(m) })).filter((it) => it.info);
        const ys = infos.map((it) => it.info.center.y);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys);
        const spanY = Math.max(0.05, maxY - minY);
        const amp = THREE.MathUtils.clamp((scolDeg / 30) * 0.06, -0.08, 0.08);
        infos.forEach(({ m, info }) => {
          const t = (info.center.y - minY) / spanY;
          transformMeshVerticesAboutPivot(m, info.center, {
            rotZ: Math.cos(t * Math.PI) * amp * 1.8,
            dx: Math.sin(t * Math.PI) * amp,
          });
        });
      }

      const spineStage = pathology?.healing_stage || 'acute';

      if (targetVert && spineStage === 'consolidated') {
        // Columna consolidada y estabilizada: morfología trabecular remodelada sin cifosis progresiva
        const targetInfo = getMeshWorldCenterAndSize(targetVert);
        styleMesh(targetVert, { colorHex: 0xd1fae5, xrayMode, kvpFactor, inverted, opacity: 0.96, roughness: 0.36 });
        targetVert.userData.label = `${translateAnatomyName(targetVert.userData.boneName)} · Consolidación Vertebral Estable`;
        targetVert.userData.detail = 'Cuerpo vertebral consolidado y estable sin progresión cifótica ni compromiso del canal raquídeo.';
        addFxBeacon(group, pulses, targetInfo?.center, spineRegion === 'cervical' ? 0.044 : 0.056, 'horizontal', 0x10b981);
      } else if (targetVert) {
        const isBrace = spineStage === 'cast_control';
        const targetInfo = getMeshWorldCenterAndSize(targetVert);
        const targetY = targetInfo?.center?.y ?? 0.5;
        const compPct = (Number(pathology?.compression_pct) || (hasFracture ? 45 : 0)) * (isBrace ? 0.45 : 1.0);
        const kyphDeg = (Number(pathology?.kyphosis_deg) || Math.round(compPct * 0.34)) * (isBrace ? 0.45 : 1.0);
        const listhesisMm = Number(pathology?.listhesis_mm) || 0;

        let wedgeRes = null;
        if (compPct >= 15 || hasFracture) {
          wedgeRes = applyVertebralWedgeFracture(targetVert, compPct, xrayMode);
        }

        if (xrayMode) {
          styleMesh(targetVert, { colorHex: isBrace ? 0xf59e0b : 0xf43f5e, xrayMode, kvpFactor, inverted, opacity: 0.96, roughness: 0.32 });
        }
        targetVert.userData.label = isBrace
          ? `${translateAnatomyName(targetVert.userData.boneName)} · Estabilización con Corsé`
          : pathology?.title || `${translateAnatomyName(targetVert.userData.boneName)} · Acuñamiento Anterior`;
        targetVert.userData.detail = pathology?.clinical_summary || 'Acuñamiento anterior con muro posterior preservado.';

        // Inclinar todas las vértebras y discos estrictamente por encima alrededor de LA ESQUINA POSTEROSUPERIOR de L2!
        const pivot = wedgeRes?.posteriorTopPivot || new THREE.Vector3(targetInfo.center.x, targetInfo.max.y, targetInfo.min.z + targetInfo.size.z * 0.48);
        const kyphRad = THREE.MathUtils.clamp((Math.max(kyphDeg, !isBrace && compPct >= 35 ? 14 : kyphDeg) * Math.PI) / 180, 0, 0.28);
        const shiftZ = THREE.MathUtils.clamp(listhesisMm * 0.004, -0.03, 0.03);
        const dropY = wedgeRes ? -wedgeRes.anteriorDropY * 0.24 : 0;

        hs.forEach((m) => {
          if (m === targetVert) return;
          const mInfo = getMeshWorldCenterAndSize(m);
          const my = mInfo?.center?.y ?? 0;
          if (my > targetY + 0.012) {
            transformMeshVerticesAboutPivot(m, pivot, {
              rotX: compPct >= 15 || hasFracture ? kyphRad : 0,
              dy: dropY,
              dz: shiftZ,
            });
          }
        });

        if (isBrace) {
          group.updateMatrixWorld(true);
          const spBox = new THREE.Box3().setFromObject(group);
          const spC = new THREE.Vector3();
          const spS = new THREE.Vector3();
          spBox.getCenter(spC);
          spBox.getSize(spS);
          buildOrthopedicCastSleeve(group, hs, { center: spC, size: spS }, 'Corsé Toracolumbar TLSO (Estabilización)');
        }

        addFxBeacon(group, pulses, wedgeRes?.fxPoint || targetInfo?.center, spineRegion === 'cervical' ? 0.044 : 0.056, 'horizontal', isBrace ? 0xf59e0b : 0xf43f5e);
      }
    }

    const { wrapper } = normalizeGroupToStudio(group, 3.2);
    parentRoot.add(wrapper);
    hotspots.push(...hs);
    return { hotspots, pulses };
  }

  // =========================================================================
  // 7. SENOS PARANASALES Y CRÁNEO (Pivote exacto en centroide del cigomático-maxilar!)
  // =========================================================================
  if (mode === 'xray_sinus') {
    const skel = await loadGlbCached('/models/skeleton.glb');
    const { group, hotspots: hs } = extractSkeletonSubset(
      skel,
      (n) => /frontal|parietal|occipital|temporal|sphenoid|ethmoid|nasal|lacrimal|zygomatic|maxilla|palatine|concha|vomer|mandible/i.test(n),
      { xrayMode, kvpFactor, inverted, boneOpacity: hasPathology ? 0.72 : 0.64 }
    );

    const findBone = (name) => hs.find((m) => m.userData.boneName === name);
    const rightMax = findBone('right-maxilla');
    const leftMax = findBone('left-maxilla');
    const frontalBone = findBone('frontal-bone');

    const rMaxBox = getMeshWorldCenterAndSize(rightMax);
    const lMaxBox = getMeshWorldCenterAndSize(leftMax);
    const fBox = getMeshWorldCenterAndSize(frontalBone);

    const sState = pathology?.sinus_state || null;
    const defaultSideSinus = hasPathology && pathology?.has_hemosinus ? 'hemosinus' : 'clear';
    const rightMaxState =
      sState?.right_maxillary ||
      (defaultSideSinus !== 'clear' && (side === 'right' || pathology?.side === 'bilateral') ? defaultSideSinus : 'clear');
    const leftMaxState =
      sState?.left_maxillary ||
      (defaultSideSinus !== 'clear' && (side === 'left' || pathology?.side === 'bilateral') ? defaultSideSinus : 'clear');
    const rightFrontState = sState?.right_frontal || 'clear';
    const leftFrontState = sState?.left_frontal || 'clear';

    const stateLabel = (st) =>
      st === 'hemosinus'
        ? 'Hemosinus (Ocupación Hemática)'
        : st === 'fluid_level'
        ? 'Nivel Hidroaéreo'
        : st === 'opacified'
        ? 'Velamiento / Opacificación Completa'
        : st === 'mucosal_thickening'
        ? 'Engrosamiento Mucoso'
        : 'Aireado Normal';

    if (rMaxBox) {
      const pos = new THREE.Vector3(
        THREE.MathUtils.lerp(rMaxBox.min.x, rMaxBox.max.x, 0.52),
        THREE.MathUtils.lerp(rMaxBox.min.y, rMaxBox.max.y, 0.48),
        THREE.MathUtils.lerp(rMaxBox.min.z, rMaxBox.max.z, 0.52)
      );
      buildSinusCavityVolume(group, hotspots, {
        pos,
        rx: rMaxBox.size.x * (rightMaxState === 'hemosinus' ? 0.3 : 0.25),
        ry: rMaxBox.size.y * (rightMaxState === 'hemosinus' ? 0.27 : 0.22),
        rz: rMaxBox.size.z * (rightMaxState === 'hemosinus' ? 0.28 : 0.24),
        state: rightMaxState,
        id: 'sinus_max_r',
        label: `Seno Maxilar Derecho · ${stateLabel(rightMaxState)}`,
        detail:
          sState?.right_opacification != null
            ? `Opacificación medida en placa: ${Math.round(sState.right_opacification * 100)}%.`
            : stateLabel(rightMaxState),
      });
    }
    if (lMaxBox) {
      const pos = new THREE.Vector3(
        THREE.MathUtils.lerp(lMaxBox.min.x, lMaxBox.max.x, 0.48),
        THREE.MathUtils.lerp(lMaxBox.min.y, lMaxBox.max.y, 0.48),
        THREE.MathUtils.lerp(lMaxBox.min.z, lMaxBox.max.z, 0.52)
      );
      buildSinusCavityVolume(group, hotspots, {
        pos,
        rx: lMaxBox.size.x * (leftMaxState === 'hemosinus' ? 0.3 : 0.25),
        ry: lMaxBox.size.y * (leftMaxState === 'hemosinus' ? 0.27 : 0.22),
        rz: lMaxBox.size.z * (leftMaxState === 'hemosinus' ? 0.28 : 0.24),
        state: leftMaxState,
        id: 'sinus_max_l',
        label: `Seno Maxilar Izquierdo · ${stateLabel(leftMaxState)}`,
        detail:
          sState?.left_opacification != null
            ? `Opacificación medida en placa: ${Math.round(sState.left_opacification * 100)}%.`
            : stateLabel(leftMaxState),
      });
    }
    if (fBox && (rightFrontState !== 'clear' || leftFrontState !== 'clear')) {
      const fY = fBox.min.y + fBox.size.y * 0.22;
      const fZ = fBox.max.z - fBox.size.z * 0.22;
      if (rightFrontState !== 'clear') {
        buildSinusCavityVolume(group, hotspots, {
          pos: new THREE.Vector3(fBox.center.x - 0.022, fY, fZ),
          rx: 0.017,
          ry: 0.015,
          rz: 0.012,
          state: rightFrontState,
          id: 'sinus_front_r',
          label: `Seno Frontal Derecho · ${stateLabel(rightFrontState)}`,
          detail: 'Compromiso del seno frontal derecho medido en la placa.',
        });
      }
      if (leftFrontState !== 'clear') {
        buildSinusCavityVolume(group, hotspots, {
          pos: new THREE.Vector3(fBox.center.x + 0.022, fY, fZ),
          rx: 0.017,
          ry: 0.015,
          rz: 0.012,
          state: leftFrontState,
          id: 'sinus_front_l',
          label: `Seno Frontal Izquierdo · ${stateLabel(leftFrontState)}`,
          detail: 'Compromiso del seno frontal izquierdo medido en la placa.',
        });
      }
    }

    const targetBones = Array.isArray(pathology?.target_bones) ? pathology.target_bones : [];
    if (hasFracture && targetBones.length > 0) {
      const beaconCenters = [];
      for (const boneName of targetBones) {
        const m = findBone(boneName);
        if (!m) continue;
        const info = getMeshWorldCenterAndSize(m);
        const isLeftBone = boneName.startsWith('left-');
        const isRightBone = boneName.startsWith('right-');

        // Transformar SIEMPRE con precisión focal anatómica:
        // - Cigomático: hundimiento posterior-inferior sutil alrededor de su propio centroide.
        // - Maxilar: hundimiento SOLO en el reborde orbitario inferior y pared lateral del antro (preservando la arcada dental superior 100% nivelada!).
        if (/zygomatic/i.test(boneName) && info) {
          transformMeshVerticesAboutPivot(m, info.center, {
            rotY: isLeftBone ? -0.05 : isRightBone ? 0.05 : 0,
            dx: isLeftBone ? -0.0025 : isRightBone ? 0.0025 : 0,
            dy: -0.0038,
            dz: -0.008,
          });
          styleMesh(m, { colorHex: 0xf43f5e, xrayMode, kvpFactor, inverted, opacity: 0.88, roughness: 0.34 });
        } else if (/maxilla/i.test(boneName) && info) {
          const geo = m.geometry?.index ? m.geometry.toNonIndexed() : m.geometry?.clone();
          if (geo?.attributes?.position) {
            geo.computeBoundingBox();
            const mbb = geo.boundingBox;
            const ySpan = Math.max(0.01, mbb.max.y - mbb.min.y);
            const pos = geo.attributes.position;
            const colors = new Float32Array(pos.count * 3);
            const boneCol = new THREE.Color(0xece4d3);
            const fxCol = new THREE.Color(0xfb7185);
            const tmpCol = new THREE.Color();
            for (let i = 0; i < pos.count; i++) {
              const vx = pos.getX(i);
              const vy = pos.getY(i);
              const vz = pos.getZ(i);
              // Peso 0 en la arcada alveolar inferior (dientes nivelados!) -> peso 1 en piso orbitario y pared lateral
              const yNorm = THREE.MathUtils.clamp((vy - mbb.min.y) / ySpan, 0, 1);
              const w = THREE.MathUtils.smoothstep(yNorm, 0.36, 0.78);
              pos.setXYZ(i, vx + (isRightBone ? 0.002 : -0.002) * w, vy - 0.0032 * w, vz - 0.0065 * w);
              tmpCol.copy(boneCol).lerp(fxCol, w * 0.82);
              colors[i * 3] = tmpCol.r;
              colors[i * 3 + 1] = tmpCol.g;
              colors[i * 3 + 2] = tmpCol.b;
            }
            pos.needsUpdate = true;
            geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            geo.computeVertexNormals();
            geo.computeBoundingBox();
            m.geometry = geo;
            if (!xrayMode) {
              // Translúcido suave en la pared maxilar para que el hemosinus rojo dentro del antro sea 100% visible!
              m.material = new THREE.MeshPhysicalMaterial({
                color: 0xffffff,
                vertexColors: true,
                roughness: 0.34,
                transparent: true,
                opacity: 0.56,
                side: THREE.DoubleSide,
              });
            }
          }
        } else if (/nasal/i.test(boneName) && info) {
          transformMeshVerticesAboutPivot(m, info.center, {
            dx: isLeftBone ? -0.003 : 0.003,
            dz: -0.005,
          });
          styleMesh(m, { colorHex: 0xf43f5e, xrayMode, kvpFactor, inverted, opacity: 0.9, roughness: 0.34 });
        } else if (/mandible/i.test(boneName)) {
          const spec = getBoneFractureSpec(pathology, boneName, { fractureRatio: 0.38, displacementX: 0.01, angulationDeg: 6 });
          const res = splitBoneIntoFracturedFragments(m, group, {
            axis: 'x',
            fractureRatio: spec.fractureRatio,
            displacementX: spec.displacementX,
            displacementZ: 0.008,
            angulationDeg: spec.angulationDeg,
          });
          styleMesh(m, { colorHex: 0xf43f5e, xrayMode, kvpFactor, inverted, opacity: 0.9, roughness: 0.34 });
          if (res?.lowerMesh) hs.push(res.lowerMesh);
          if (res?.fxPoint) beaconCenters.push(res.fxPoint);
        } else {
          styleMesh(m, { colorHex: 0xf43f5e, xrayMode, kvpFactor, inverted, opacity: 0.88, roughness: 0.34 });
        }

        m.userData.label = `${translateAnatomyName(boneName)} · Hundimiento / Escalón Cortical`;
        m.userData.detail = pathology?.clinical_summary || 'Alteración ósea facial medida en la radiografía.';

        const updatedInfo = getMeshWorldCenterAndSize(m);
        if (updatedInfo?.center && !/mandible/i.test(boneName)) {
          beaconCenters.push(updatedInfo.center.clone().add(new THREE.Vector3(0, 0.008, updatedInfo.size.z * 0.45)));
        }
      }

      if (beaconCenters.length > 0) {
        const leftPts = beaconCenters.filter((p) => p.x > 0.01);
        const rightPts = beaconCenters.filter((p) => p.x < -0.01);
        const midPts = beaconCenters.filter((p) => Math.abs(p.x) <= 0.01);
        const avgPt = (arr) => arr.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / arr.length);
        if (rightPts.length) addFxBeacon(group, pulses, avgPt(rightPts), 0.032, 'frontal');
        if (leftPts.length) addFxBeacon(group, pulses, avgPt(leftPts), 0.032, 'frontal');
        if (midPts.length) addFxBeacon(group, pulses, avgPt(midPts), 0.03, 'frontal');
      }
    }

    const { wrapper } = normalizeGroupToStudio(group, 3.05);
    parentRoot.add(wrapper);
    hotspots.push(...hs);
    return { hotspots, pulses };
  }

  // =========================================================================
  // 8. ABDOMEN SIMPLE KUB / PELVIS (Obstrucción/Íleo con niveles hidroaéreos, litiasis o fractura!)
  // =========================================================================
  if (mode === 'xray_abdomen') {
    const [skel, colonScene] = await Promise.all([
      loadGlbCached('/models/skeleton.glb'),
      loadGlbCached('/models/colon.glb'),
    ]);
    const { group: pelvisGroup, hotspots: hs } = extractSkeletonSubset(
      skel,
      (n) => /lumbar-vertebra|intervertebral-disc-l|sacrum|hip-bone/i.test(n),
      { xrayMode, kvpFactor, inverted }
    );

    if (hasFracture && Array.isArray(pathology?.target_bones)) {
      hs.forEach((m) => {
        if (pathology.target_bones.includes(m.userData.boneName)) {
          styleMesh(m, { colorHex: 0xf43f5e, xrayMode, kvpFactor, inverted, opacity: 0.94, roughness: 0.34 });
          const info = getMeshWorldCenterAndSize(m);
          addFxBeacon(pelvisGroup, pulses, info?.center, 0.08, 'frontal');
        }
      });
    }

    pelvisGroup.updateMatrixWorld(true);
    const pBox = new THREE.Box3().setFromObject(pelvisGroup);
    const pSize = new THREE.Vector3();
    const pCenter = new THREE.Vector3();
    pBox.getSize(pSize);
    pBox.getCenter(pCenter);

    const isIleus = hasPathology && pathology?.pathology_type === 'ileus';

    if (isIleus) {
      buildIleusSteppedBowelLoops(pelvisGroup, hotspots, pulses, pBox, pCenter, pSize);
    } else if (hasPathology && pathology?.pathology_type === 'calculus') {
      const stoneX = pathology.side === 'left' ? pCenter.x + pSize.x * 0.24 : pCenter.x - pSize.x * 0.24;
      const stonePos = new THREE.Vector3(stoneX, pCenter.y + pSize.y * 0.22, pCenter.z + 0.04);
      const stone = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.02, 1),
        new THREE.MeshPhysicalMaterial({ color: 0xfbbf24, emissive: 0xd97706, emissiveIntensity: 0.4, roughness: 0.25 })
      );
      stone.position.copy(stonePos);
      stone.userData = {
        hotspotId: 'calculus_abdomen',
        label: `Imagen Litiásica ${pathology.side === 'left' ? 'Izquierda' : 'Derecha'}`,
        detail: pathology.clinical_summary || 'Foco cálcico radiopaco detectado en la placa abdominal.',
      };
      pelvisGroup.add(stone);
      hotspots.push(stone);
      addFxBeacon(pelvisGroup, pulses, stonePos, 0.04, 'frontal');
    }

    colonScene.traverse((o) => {
      if (!o.isMesh) return;
      styleMesh(o, {
        colorHex: isIleus ? 0x94a3b8 : 0xc88a7a,
        xrayMode,
        kvpFactor,
        inverted,
        opacity: isIleus ? 0.14 : xrayMode ? 0.5 : 0.82,
        roughness: 0.38,
      });
      o.userData = {
        hotspotId: o.name,
        label: isIleus ? 'Marco Cólico Distal (Escasez Relativa de Gas)' : 'Marco Cólico (Intestino Grueso)',
        detail: isIleus
          ? 'Colapso distal relativo en pelvis menor secundario a obstrucción de asas delgadas centrales.'
          : 'Distribución fisiológica de gas intestinal.',
      };
      hotspots.push(o);
    });
    const cBox = new THREE.Box3().setFromObject(colonScene);
    const cSize = new THREE.Vector3();
    const cCenter = new THREE.Vector3();
    cBox.getSize(cSize);
    cBox.getCenter(cCenter);
    const cScale = (pSize.x * 0.84) / Math.max(0.001, cSize.x);
    colonScene.scale.setScalar(cScale);
    colonScene.position.set(
      pCenter.x - cCenter.x * cScale,
      pCenter.y - cCenter.y * cScale + pSize.y * 0.24,
      pCenter.z - cCenter.z * cScale + pSize.z * 0.14
    );

    const combined = new THREE.Group();
    combined.add(pelvisGroup);
    combined.add(colonScene);
    const { wrapper } = normalizeGroupToStudio(combined, 3.15);
    parentRoot.add(wrapper);
    hotspots.push(...hs);
    return { hotspots, pulses };
  }

  // =========================================================================
  // 9. ULTRASONIDO GENERAL (Colelitiasis) Y TOMOGRAFÍA ABDOMINAL CT (Quistes Hepatorrenales)
  // =========================================================================
  if (mode === 'ultrasound_general' || mode === 'ct_abdomen') {
    const rLower = String(region || '').toLowerCase();
    const organGroup = new THREE.Group();

    const isCholelithiasis = hasPathology && pathology?.pathology_type === 'cholelithiasis';
    const isCysts = hasPathology && pathology?.pathology_type === 'cysts' && Array.isArray(pathology?.cysts) && pathology.cysts.length > 0;

    const loadList = rLower.includes('tiroid') && !isCholelithiasis && !isCysts
      ? [
          { url: '/models/larynx.glb', color: 0xcbd5e1, label: 'Laringe y Cartílago Tiroides' },
          { url: '/models/trachea.glb', color: 0xb0c4d4, label: 'Tráquea Cervical' },
        ]
      : (rLower.includes('pélv') || rLower.includes('pelv')) && !isCholelithiasis && !isCysts
      ? [
          { url: '/models/uterus.glb', color: 0xb84a5a, label: 'Útero (Cuerpo, Fondo y Cérvix)' },
          { url: '/models/bladder.glb', color: 0xd4a574, label: 'Vejiga Urinaria' },
        ]
      : rLower.includes('renal') && !isCholelithiasis && !isCysts
      ? [
          { url: '/models/kidney-r.glb', color: 0x8f2936, label: 'Riñón Derecho', side: 'right' },
          { url: '/models/kidney-l.glb', color: 0x8f2936, label: 'Riñón Izquierdo', side: 'left' },
          { url: '/models/bladder.glb', color: 0xd4a574, label: 'Vejiga Urinaria' },
        ]
      : [
          {
            url: '/models/liver.glb',
            color: 0x7e2922,
            label: 'Hígado (Segmentos de Couinaud)',
            side: 'right',
            opacity: isCholelithiasis ? 0.62 : isCysts ? 0.44 : 0.96,
          },
          {
            url: '/models/kidney-r.glb',
            color: 0x932a38,
            label: 'Riñón Derecho',
            side: 'right',
            opacity: isCysts ? 0.54 : 0.96,
          },
          {
            url: '/models/kidney-l.glb',
            color: 0x932a38,
            label: 'Riñón Izquierdo',
            side: 'left',
            opacity: isCysts ? 0.5 : 0.96,
          },
          { url: '/models/pancreas.glb', color: 0xd4a359, label: 'Páncreas', opacity: isCholelithiasis || isCysts ? 0.85 : 0.96 },
          { url: '/models/spleen.glb', color: 0x6b2139, label: 'Bazo Posterolateral', side: 'left', opacity: 0.94 },
          {
            url: '/models/colon.glb',
            color: 0xc48a7b,
            label: 'Marco Cólico',
            opacity: isCholelithiasis || isCysts ? 0.22 : 0.48,
          },
        ];

    const loaded = await Promise.all(
      loadList.map(async (item) => ({ item, scene: await loadGlbCached(item.url) }))
    );

    for (const { item, scene } of loaded) {
      scene.traverse((o) => {
        if (!o.isMesh) return;
        styleMesh(o, {
          colorHex: item.color,
          xrayMode,
          kvpFactor,
          inverted,
          opacity: item.opacity ?? 0.96,
          roughness: 0.34,
        });
        o.userData = {
          hotspotId: `${item.url}_${o.name}`,
          label: item.label || translateAnatomyName(o.name),
          detail: 'Órgano anatómico 3D real (NIH Human Reference Atlas · Visible Human)',
        };
        hotspots.push(o);
      });
      organGroup.add(scene);
    }

    if (isCholelithiasis) {
      buildGallbladderWithStone(organGroup, hotspots, pulses, pathology);
    } else if (isCysts) {
      buildHepatorenalCysts(organGroup, hotspots, pulses, pathology.cysts);
    } else if (hasPathology && pathology?.side) {
      const targetLoaded = loaded.find((l) => l.item.side === pathology.side);
      if (targetLoaded) {
        const oBox = new THREE.Box3().setFromObject(targetLoaded.scene);
        if (!oBox.isEmpty()) {
          const c = new THREE.Vector3();
          const sz = new THREE.Vector3();
          oBox.getCenter(c);
          oBox.getSize(sz);
          const marker = new THREE.Mesh(
            new THREE.SphereGeometry(Math.max(0.015, Math.min(sz.x, sz.y) * 0.14), 16, 16),
            new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.45, roughness: 0.25 })
          );
          marker.position.copy(c);
          marker.userData = {
            hotspotId: 'focal_organ',
            label: pathology.title || 'Hallazgo Focal',
            detail: pathology.clinical_summary || 'Hallazgo focal detectado.',
          };
          organGroup.add(marker);
          hotspots.push(marker);
        }
      }
    }

    const { wrapper } = normalizeGroupToStudio(organGroup, 3.05);
    parentRoot.add(wrapper);

    if (mode === 'ct_abdomen') {
      const ctRing = new THREE.Mesh(
        new THREE.RingGeometry(1.38, 1.62, 56),
        new THREE.MeshBasicMaterial({
          color: 0x2dd4bf,
          transparent: true,
          opacity: 0.3,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      ctRing.rotation.x = Math.PI / 2;
      parentRoot.add(ctRing);
    }

    return { hotspots, pulses };
  }

  return null;
}
