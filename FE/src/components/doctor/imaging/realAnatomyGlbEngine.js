import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createXrayFresnelMaterial } from './anatomyBuilders3D';

/**
 * Motor de Carga y Segmentación de Modelos Médicos 3D Reales (.glb)
 * Fuentes abiertas con licencia CC-BY 4.0:
 * - NIH Human Reference Atlas (HuBMAP / Visible Human Male & Female): hígado, pulmones, corazón,
 *   riñones, páncreas, bazo, colon, rodilla, tráquea, laringe, vejiga y útero.
 * - BodyParts3D / OrganUI (skeleton.glb): 242 huesos anatómicos individuales nombrados.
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
  [/thoracic-vertebra/i, 'Vértebra Torácica'],
  [/lumbar-vertebra-l(\d)/i, (_, n) => `Vértebra Lumbar L${n}`],
  [/cervical-vertebra-c(\d)|atlas-c1|axis-c2/i, 'Vértebra Cervical'],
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
  [/talus|calcaneus|navicular|cuboid|cuneiform|metatarsal|toe/i, 'Estructura Ósea de Tobillo y Pie'],
  [/liver|couinaud|porta_hepatis|caudate_lobe/i, 'Hígado (Parénquima y Segmentos Hepáticos)'],
  [/lung|bronchopulmonary|hilum|lingula/i, 'Pulmón (Segmento Broncopulmonar)'],
  [/heart|ventricle|atrium|valve|septum/i, 'Corazón y Cámaras Cardíacas'],
  [/kidney|renal/i, 'Riñón (Corteza y Médula Renal)'],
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
  for (const [rx, replacement] of SPANISH_NAME_MAP) {
    if (rx.test(clean)) {
      return typeof replacement === 'function' ? clean.replace(rx, replacement) : replacement;
    }
  }
  return clean
    .replace(/^VH_[MF]_/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (m) => m.toUpperCase());
}

/**
 * Aplica material realista o de Rayos X Fresnel a un mesh real de GLB.
 */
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
 * CORTADOR REAL DE MALLA 3D EN 2 FRAGMENTOS SÓLIDOS (SIN ESTIRAR TRIÁNGULOS):
 * Separa los triángulos de un hueso real de `skeleton.glb` en 2 mallas independientes (superior e inferior)
 * con brecha cortical real, desplazamiento lateral/oblicuo, angulación, cabalgamiento leve y tapas de médula ósea.
 */
function splitBoneIntoFracturedFragments(
  mesh,
  group,
  {
    fractureRatio = 0.5,
    displacementX = 0.055,
    displacementZ = 0.032,
    angulationDeg = 14,
    obliqueSlope = 0.35,
    overrideY = 0.015,
    gapThickness = 0.018,
  } = {}
) {
  const srcGeo = mesh.geometry?.index ? mesh.geometry.toNonIndexed() : mesh.geometry?.clone();
  if (!srcGeo || !srcGeo.attributes?.position) return null;

  srcGeo.computeBoundingBox();
  const bb = srcGeo.boundingBox;
  const height = Math.max(0.01, bb.max.y - bb.min.y);
  const width = Math.max(0.01, bb.max.x - bb.min.x);
  const cutY = bb.min.y + height * THREE.MathUtils.clamp(fractureRatio, 0.2, 0.8);
  const centerX = (bb.min.x + bb.max.x) * 0.5;
  const centerZ = (bb.min.z + bb.max.z) * 0.5;

  const pos = srcGeo.attributes.position;
  const upperPos = [];
  const lowerPos = [];
  const halfGap = gapThickness * 0.5;

  for (let i = 0; i < pos.count; i += 3) {
    const x0 = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i);
    const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
    const x2 = pos.getX(i + 2), y2 = pos.getY(i + 2), z2 = pos.getZ(i + 2);
    const cx = (x0 + x1 + x2) / 3;
    const cy = (y0 + y1 + y2) / 3;
    const planeY = cutY + (cx - centerX) * obliqueSlope;
    const dist = cy - planeY;

    if (dist >= halfGap) {
      upperPos.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
    } else if (dist <= -halfGap) {
      lowerPos.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
    }
  }

  if (upperPos.length < 9 || lowerPos.length < 9) return null;

  // Fragmento superior (proximal o distal según eje)
  const upperGeo = new THREE.BufferGeometry();
  upperGeo.setAttribute('position', new THREE.Float32BufferAttribute(upperPos, 3));
  upperGeo.computeVertexNormals();
  mesh.geometry = upperGeo;

  // Fragmento inferior como MALLA INDEPENDIENTE con desplazamiento y angulación reales!
  const lowerGeo = new THREE.BufferGeometry();
  const angRad = (angulationDeg * Math.PI) / 180;
  const cosA = Math.cos(angRad);
  const sinA = Math.sin(angRad);
  for (let i = 0; i < lowerPos.length; i += 3) {
    const dx = lowerPos[i] - centerX;
    const dy = lowerPos[i + 1] - cutY;
    const dz = lowerPos[i + 2] - centerZ;
    lowerPos[i] = centerX + (dx * cosA - dy * sinA) + displacementX;
    lowerPos[i + 1] = cutY + (dx * sinA + dy * cosA) + overrideY;
    lowerPos[i + 2] = centerZ + dz + displacementZ;
  }
  lowerGeo.setAttribute('position', new THREE.Float32BufferAttribute(lowerPos, 3));
  lowerGeo.computeVertexNormals();

  const lowerMesh = new THREE.Mesh(lowerGeo, mesh.material);
  lowerMesh.position.copy(mesh.position);
  lowerMesh.quaternion.copy(mesh.quaternion);
  lowerMesh.scale.copy(mesh.scale);
  lowerMesh.userData = { ...mesh.userData };
  group.add(lowerMesh);

  // Tapas de médula cortical rojiza en ambos bordes fracturados para máxima claridad visual
  const capRadius = Math.max(0.016, Math.min(0.048, width * 0.24));
  const marrowMat = new THREE.MeshPhysicalMaterial({
    color: 0xb91c1c,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.45,
    roughness: 0.55,
  });
  const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(capRadius, capRadius * 0.9, 0.016, 18), marrowMat);
  cap1.position.set(centerX, cutY + halfGap + 0.004, centerZ);
  cap1.rotation.z = Math.atan(obliqueSlope);
  group.add(cap1);

  const cap2 = new THREE.Mesh(new THREE.CylinderGeometry(capRadius, capRadius * 0.9, 0.016, 18), marrowMat);
  cap2.position.set(centerX + displacementX, cutY - halfGap + overrideY - 0.004, centerZ + displacementZ);
  cap2.rotation.z = Math.atan(obliqueSlope) + angRad;
  group.add(cap2);

  const localPt = new THREE.Vector3(
    centerX + displacementX * 0.5,
    cutY,
    centerZ + displacementZ * 0.5
  );
  return {
    fxPoint: localPt.applyQuaternion(mesh.quaternion).multiply(mesh.scale).add(mesh.position),
    lowerMesh,
  };
}

/**
 * Aplica fractura segmentaria lateral real en un arco costal (separa el arco lateral en 2 fragmentos).
 */
function applyRibSegmentalFracture(mesh, group) {
  const srcGeo = mesh.geometry?.index ? mesh.geometry.toNonIndexed() : mesh.geometry?.clone();
  if (!srcGeo || !srcGeo.attributes?.position) return null;
  srcGeo.computeBoundingBox();
  const bb = srcGeo.boundingBox;
  const cutZ = (bb.min.z + bb.max.z) * 0.52;
  const pos = srcGeo.attributes.position;

  const backPos = [];
  const frontPos = [];
  let fxX = 0, fxY = 0, fxZ = 0, fxCount = 0;

  for (let i = 0; i < pos.count; i += 3) {
    const x0 = pos.getX(i), y0 = pos.getY(i), z0 = pos.getZ(i);
    const x1 = pos.getX(i + 1), y1 = pos.getY(i + 1), z1 = pos.getZ(i + 1);
    const x2 = pos.getX(i + 2), y2 = pos.getY(i + 2), z2 = pos.getZ(i + 2);
    const cz = (z0 + z1 + z2) / 3;
    if (cz < cutZ - 0.008) {
      backPos.push(x0, y0, z0, x1, y1, z1, x2, y2, z2);
    } else if (cz > cutZ + 0.008) {
      // Escalón cortical claro hacia afuera y abajo en el arco lateral derecho (escala skeleton.glb)
      frontPos.push(
        x0 - 0.032, y0 - 0.022, z0 + 0.012,
        x1 - 0.032, y1 - 0.022, z1 + 0.012,
        x2 - 0.032, y2 - 0.022, z2 + 0.012
      );
    } else {
      fxX += (x0 + x1 + x2) / 3;
      fxY += (y0 + y1 + y2) / 3;
      fxZ += cz;
      fxCount++;
    }
  }

  if (backPos.length >= 9 && frontPos.length >= 9) {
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
  }

  if (fxCount === 0) return null;
  const localPt = new THREE.Vector3(fxX / fxCount - 0.014, fxY / fxCount - 0.008, fxZ / fxCount);
  return localPt.applyQuaternion(mesh.quaternion).multiply(mesh.scale).add(mesh.position);
}

/**
 * Aplica fractura por compresión en cuña anterior (~48% pérdida de altura anterior)
 * directamente en la vértebra lumbar objetivo (ej. L2), preservando el muro posterior.
 */
function applyVertebralWedgeFracture(mesh) {
  const geo = mesh.geometry?.clone();
  if (!geo || !geo.attributes?.position) return null;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const zSpan = Math.max(0.01, bb.max.z - bb.min.z);
  const yBase = bb.min.y;
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const anteriorFrac = THREE.MathUtils.clamp((z - bb.min.z) / zSpan, 0, 1);
    const compressFactor = 1 - anteriorFrac * anteriorFrac * 0.52;
    const newY = yBase + (y - yBase) * compressFactor;
    pos.setXYZ(i, x * (1 + anteriorFrac * 0.1), newY, z + anteriorFrac * 0.014);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  mesh.geometry = geo;

  const c = new THREE.Vector3();
  bb.getCenter(c);
  c.z = bb.max.z - zSpan * 0.16;
  return c.applyQuaternion(mesh.quaternion).multiply(mesh.scale).add(mesh.position);
}

/**
 * Filtra y clona huesos específicos de `skeleton.glb` en un Group limpio.
 */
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
    // Preservar su transform mundial exacto del esqueleto completo
    cloned.matrixAutoUpdate = true;
    obj.matrixWorld.decompose(cloned.position, cloned.quaternion, cloned.scale);

    const isDisc = /disc/i.test(name);
    const isCartilage = /cartilage/i.test(name);
    const isSinusHighlight = styleCfg.highlightSinuses && /frontal|ethmoid|maxilla/i.test(name);

    styleMesh(cloned, {
      colorHex: isSinusHighlight
        ? 0x2dd4bf
        : isDisc
        ? 0x38bdf8
        : isCartilage
        ? 0x94b8c4
        : styleCfg.boneColor || 0xece4d3,
      xrayMode: styleCfg.xrayMode || (styleCfg.highlightSinuses && !isSinusHighlight),
      kvpFactor: styleCfg.kvpFactor,
      inverted: styleCfg.inverted,
      opacity: isSinusHighlight ? 0.85 : styleCfg.highlightSinuses ? 0.52 : styleCfg.boneOpacity ?? 1,
      roughness: isDisc ? 0.28 : 0.44,
    });

    const esLabel = translateAnatomyName(name);
    cloned.userData = {
      boneName: name,
      hotspotId: name,
      label: esLabel,
      detail: styleCfg.defaultDetail || 'Estructura ósea anatómica 3D real (BodyParts3D) · Haz clic en otra pieza para inspeccionar',
    };
    subset.add(cloned);
    hotspots.push(cloned);
  });

  return { group: subset, hotspots };
}

/**
 * Centra y escala cualquier Group anatómico al tamaño ideal de nuestra cámara 3D.
 */
function normalizeGroupToStudio(group, targetSize = 3.05, flipY = false) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (box.isEmpty()) return { scale: 1, center: new THREE.Vector3() };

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

/**
 * Construye la escena 3D real con modelos .glb hospitalarios según la modalidad solicitada.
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
  const hasFracture = pathology?.pathology_type === 'fracture' || Boolean(pathology?.has_pathology);

  // 1. ANTEBRAZO, MUÑECA Y MANO (Fractura exacta en Radio, o Radio + Cúbito tercio medio = 4 fragmentos!)
  if (mode === 'xray_forearm' || mode === 'xray_hand') {
    const skel = await loadGlbCached('/models/skeleton.glb');
    const isHandOnly = mode === 'xray_hand';
    const { group, hotspots: hs } = extractSkeletonSubset(
      skel,
      (n) => {
        if (!n.startsWith('right-')) return false;
        if (/toe/i.test(n)) return false;
        if (isHandOnly) {
          return /scaphoid|lunate|triquetral|pisiform|trapez|capitate|hamate|metacarpal|finger.*phalanx|thumb.*phalanx/i.test(n);
        }
        return /radius|ulna|scaphoid|lunate|triquetral|pisiform|trapez|capitate|hamate|metacarpal|finger.*phalanx|thumb.*phalanx/i.test(n);
      },
      { xrayMode, kvpFactor, inverted }
    );

    if (hasFracture) {
      const targets = Array.isArray(pathology?.target_bones) && pathology.target_bones.length
        ? pathology.target_bones
        : ['right-radius', 'right-ulna'];
      const fxRatio = Number(pathology?.fracture_y_norm) || 0.5;
      const angDeg = Number(pathology?.angulation_deg) || 14;

      const addFxBeacon = (pt, ringRadius = 0.058) => {
        if (!pt) return;
        const halo = new THREE.Mesh(
          new THREE.SphereGeometry(ringRadius * 0.95, 18, 18),
          new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.24, depthWrite: false })
        );
        halo.position.copy(pt);
        group.add(halo);
        const fxRing = new THREE.Mesh(
          new THREE.TorusGeometry(ringRadius, ringRadius * 0.11, 10, 32),
          new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.95 })
        );
        fxRing.rotation.x = Math.PI / 2;
        fxRing.position.copy(pt);
        group.add(fxRing);
        pulses.push(fxRing);
      };

      const radiusMesh = hs.find((m) => m.userData.boneName === 'right-radius');
      const ulnaMesh = hs.find((m) => m.userData.boneName === 'right-ulna');

      if (radiusMesh && targets.includes('right-radius')) {
        const res = splitBoneIntoFracturedFragments(radiusMesh, group, {
          fractureRatio: fxRatio,
          displacementX: -0.052,
          displacementZ: 0.028,
          angulationDeg: angDeg,
          obliqueSlope: 0.28,
          overrideY: 0.016,
          gapThickness: 0.018,
        });
        radiusMesh.userData.label = pathology?.title || 'Fractura Diafisaria de Radio Derecho';
        radiusMesh.userData.detail = pathology?.clinical_summary || 'Solución de continuidad cortical con desplazamiento.';
        if (res?.lowerMesh) hs.push(res.lowerMesh);
        addFxBeacon(res?.fxPoint, 0.052);
      }

      if (ulnaMesh && targets.includes('right-ulna')) {
        const resU = splitBoneIntoFracturedFragments(ulnaMesh, group, {
          fractureRatio: Math.max(0.24, fxRatio - 0.06),
          displacementX: 0.046,
          displacementZ: -0.022,
          angulationDeg: -angDeg * 0.78,
          obliqueSlope: -0.24,
          overrideY: 0.014,
          gapThickness: 0.018,
        });
        ulnaMesh.userData.label = 'Fractura Diafisaria de Cúbito Derecho';
        ulnaMesh.userData.detail = pathology?.clinical_summary || 'Fractura completa de cúbito con desplazamiento angulado.';
        if (resU?.lowerMesh) hs.push(resU.lowerMesh);
        addFxBeacon(resU?.fxPoint, 0.048);
      }
    }

    // Orientar con la mano hacia arriba igual que en la radiografía AP de antebrazo/muñeca
    const { wrapper } = normalizeGroupToStudio(group, 3.2, true);
    parentRoot.add(wrapper);
    hotspots.push(...hs);
    return { hotspots, pulses };
  }

  // 1B. PIERNA (TIBIA Y PERONÉ — DX_EXT_03: Fractura Diafisaria Oblicua de Tibia Tercio Medio + Esquirlas, Peroné Íntegro!)
  if (mode === 'xray_leg') {
    const skel = await loadGlbCached('/models/skeleton.glb');
    const { group, hotspots: hs } = extractSkeletonSubset(
      skel,
      (n) => /^right-(tibia|fibula|patella|talus|calcaneus)$/i.test(n),
      { xrayMode, kvpFactor, inverted }
    );

    if (hasFracture) {
      const tibiaMesh = hs.find((m) => m.userData.boneName === 'right-tibia');
      const fibulaMesh = hs.find((m) => m.userData.boneName === 'right-fibula');
      const targets = Array.isArray(pathology?.target_bones) && pathology.target_bones.length
        ? pathology.target_bones
        : ['right-tibia'];
      const fxRatio = Number(pathology?.fracture_y_norm) || 0.48;

      if (tibiaMesh && targets.includes('right-tibia')) {
        const resT = splitBoneIntoFracturedFragments(tibiaMesh, group, {
          fractureRatio: fxRatio,
          displacementX: 0.068,
          displacementZ: 0.036,
          angulationDeg: Number(pathology?.angulation_deg) || 11,
          obliqueSlope: 0.52,
          overrideY: 0.018,
          gapThickness: 0.022,
        });
        tibiaMesh.userData.label = pathology?.title || 'Fractura Diafisaria Oblicua de Tibia Derecha';
        tibiaMesh.userData.detail =
          pathology?.clinical_summary ||
          'Solución de continuidad cortical oblicua en tercio medio tibial con desplazamiento lateral y esquirlas óseas.';
        if (resT?.lowerMesh) hs.push(resT.lowerMesh);

        if (resT?.fxPoint) {
          const fxPt = resT.fxPoint;
          // Esquirlas óseas libres (escala real skeleton.glb) en el foco de fractura tibial
          const splinterOffsets = [
            [0.052, 0.022, 0.032],
            [-0.048, -0.026, 0.036],
            [0.028, -0.038, -0.028],
          ];
          splinterOffsets.forEach(([ox, oy, oz], idx) => {
            const sp = new THREE.Mesh(
              new THREE.DodecahedronGeometry(0.022 - idx * 0.003, 0),
              new THREE.MeshPhysicalMaterial({ color: 0xf4e8d4, roughness: 0.42 })
            );
            sp.scale.set(1.6, 0.65, 0.8);
            sp.position.set(fxPt.x + ox, fxPt.y + oy, fxPt.z + oz);
            sp.rotation.set(idx, idx * 0.8, 0.4);
            group.add(sp);
          });

          const halo = new THREE.Mesh(
            new THREE.SphereGeometry(0.088, 18, 18),
            new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.24, depthWrite: false })
          );
          halo.position.copy(fxPt);
          group.add(halo);

          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.086, 0.009, 10, 32),
            new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.95 })
          );
          ring.rotation.x = Math.PI / 2.2;
          ring.position.copy(fxPt);
          group.add(ring);
          pulses.push(ring);
        }
      }

      if (fibulaMesh) {
        if (targets.includes('right-fibula')) {
          splitBoneIntoFracturedFragments(fibulaMesh, group, {
            fractureRatio: fxRatio,
            displacementX: 0.04,
            displacementZ: 0.02,
            angulationDeg: 10,
          });
          fibulaMesh.userData.label = 'Peroné Derecho (Fracturado)';
        } else {
          fibulaMesh.userData.label = 'Peroné Derecho (Íntegro · Férula Anatómica)';
          fibulaMesh.userData.detail = 'Cortical y eje peroneo continuos sin trazo de fractura.';
        }
      }
    }

    const { wrapper } = normalizeGroupToStudio(group, 3.25);
    parentRoot.add(wrapper);
    hotspots.push(...hs);
    return { hotspots, pulses };
  }

  // 2. HÚMERO Y HOMBRO
  if (mode === 'xray_humerus') {
    const skel = await loadGlbCached('/models/skeleton.glb');
    const { group, hotspots: hs } = extractSkeletonSubset(
      skel,
      (n) => /right-(humerus|clavicle|scapula)/i.test(n),
      { xrayMode, kvpFactor, inverted }
    );
    if (hasFracture) {
      const hum = hs.find((m) => m.userData.boneName === 'right-humerus');
      if (hum) {
        const res = splitBoneIntoFracturedFragments(hum, group, {
          fractureRatio: 0.48,
          displacementX: 0.055,
          displacementZ: 0.025,
          angulationDeg: 14,
        });
        hum.userData.label = pathology?.title || 'Fractura Diafisaria de Húmero Derecho';
        if (res?.fxPoint) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.075, 0.008, 10, 32),
            new THREE.MeshBasicMaterial({ color: 0xfb7185 })
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.copy(res.fxPoint);
          group.add(ring);
          pulses.push(ring);
        }
      }
    }
    const { wrapper } = normalizeGroupToStudio(group, 3.1);
    parentRoot.add(wrapper);
    hotspots.push(...hs);
    return { hotspots, pulses };
  }

  // 3. RODILLA (Modelo NIH Visible Human `knee-r.glb` con fémur, tibia, peroné, rótula y cartílago)
  if (mode === 'xray_limb') {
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

  // 4. TOBILLO Y PIE
  if (mode === 'xray_ankle') {
    const skel = await loadGlbCached('/models/skeleton.glb');
    const { group, hotspots: hs } = extractSkeletonSubset(
      skel,
      (n) => /^right-(tibia|fibula|talus|calcaneus|navicular|cuboid|.*cuneiform|.*metatarsal|.*toe)/i.test(n),
      { xrayMode, kvpFactor, inverted }
    );
    if (hasFracture) {
      const fib = hs.find((m) => m.userData.boneName === 'right-fibula');
      if (fib) {
        const res = splitBoneIntoFracturedFragments(fib, group, {
          fractureRatio: 0.18,
          displacementX: 0.042,
          displacementZ: 0.02,
          angulationDeg: 14,
        });
        fib.userData.label = pathology?.title || 'Fractura Maleolar de Peroné';
        if (res?.fxPoint) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.058, 0.007, 10, 28),
            new THREE.MeshBasicMaterial({ color: 0xfb7185 })
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.copy(res.fxPoint);
          group.add(ring);
          pulses.push(ring);
        }
      }
    }
    const { wrapper } = normalizeGroupToStudio(group, 3.15);
    parentRoot.add(wrapper);
    hotspots.push(...hs);
    return { hotspots, pulses };
  }

  // 5. TÓRAX PA Y LATERAL (Caja torácica real de `skeleton.glb` + Pulmones & Corazón reales NIH!)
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

    // Si la IA/PDF detecta fracturas costales (DX_TORAX_FX: 5.º, 6.º y 7.º arcos derechos), aplicar escalón cortical real en 3D
    if (hasFracture) {
      const targetRibs =
        Array.isArray(pathology?.target_bones) && pathology.target_bones.length
          ? pathology.target_bones
          : ['right-fifth-rib', 'right-sixth-rib', 'right-seventh-rib'];

      cageHs.forEach((m) => {
        if (targetRibs.includes(m.userData.boneName)) {
          const fxPt = applyRibSegmentalFracture(m, cageGroup);
          styleMesh(m, {
            colorHex: 0xf43f5e,
            xrayMode,
            kvpFactor,
            inverted,
            opacity: 0.96,
            roughness: 0.3,
          });
          m.userData.label = `${m.userData.label} · Fractura Segmentaria Desplazada`;
          m.userData.detail =
            pathology?.clinical_summary ||
            'Trazo oblicuo en arco lateral derecho con escalón cortical y desplazamiento; parénquima pulmonar íntegro.';
          if (fxPt) {
            const ring = new THREE.Mesh(
              new THREE.TorusGeometry(0.044, 0.006, 10, 28),
              new THREE.MeshBasicMaterial({ color: 0xfda4af, transparent: true, opacity: 0.95 })
            );
            ring.rotation.y = Math.PI / 2;
            ring.position.copy(fxPt);
            cageGroup.add(ring);
            pulses.push(ring);
          }
        }
      });
    }

    // Calcular caja de la cavidad torácica para encajar exactamente pulmones + corazón NIH dentro
    cageGroup.updateMatrixWorld(true);
    const cageBox = new THREE.Box3().setFromObject(cageGroup);
    const cageSize = new THREE.Vector3();
    const cageCenter = new THREE.Vector3();
    cageBox.getSize(cageSize);
    cageBox.getCenter(cageCenter);

    const visceraGroup = new THREE.Group();
    lungScene.traverse((o) => {
      if (!o.isMesh) return;
      styleMesh(o, { colorHex: 0xd98a84, xrayMode, kvpFactor, inverted, opacity: xrayMode ? 0.42 : 0.72, roughness: 0.36 });
      o.userData = { hotspotId: o.name, label: translateAnatomyName(o.name), detail: 'Parénquima pulmonar real (NIH Visible Human) · Ventilación conservada' };
      hotspots.push(o);
    });
    heartScene.traverse((o) => {
      if (!o.isMesh) return;
      styleMesh(o, { colorHex: 0xa61d2e, xrayMode, kvpFactor, inverted, opacity: xrayMode ? 0.65 : 0.96, roughness: 0.3 });
      o.userData = { hotspotId: o.name, label: translateAnatomyName(o.name), detail: 'Corazón anatómico real (NIH Visible Human) · ICT < 0.50' };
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

    const combined = new THREE.Group();
    combined.add(cageGroup);
    combined.add(visceraGroup);
    const { wrapper } = normalizeGroupToStudio(combined, 3.15);
    parentRoot.add(wrapper);
    hotspots.push(...cageHs);
    return { hotspots, pulses };
  }

  // 6. COLUMNA LUMBAR L1-L5 + SACRO + DISCOS (Con fractura real por compresión en cuña anterior en L2!)
  if (mode === 'xray_spine') {
    const skel = await loadGlbCached('/models/skeleton.glb');
    const { group, hotspots: hs } = extractSkeletonSubset(
      skel,
      (n) => /lumbar-vertebra|twelfth-thoracic|sacrum|intervertebral-disc-(t12-l1|l\d)/i.test(n),
      { xrayMode, kvpFactor, inverted }
    );

    if (hasFracture) {
      const level = (pathology?.vertebra_level || 'L2').toLowerCase();
      const targetVert =
        hs.find((m) => (m.userData.boneName || '').toLowerCase().endsWith(`-${level}`)) ||
        hs.find((m) => /second-lumbar-vertebra-l2/i.test(m.userData.boneName || ''));

      if (targetVert) {
        const fxPt = applyVertebralWedgeFracture(targetVert);
        styleMesh(targetVert, {
          colorHex: 0xf43f5e,
          xrayMode,
          kvpFactor,
          inverted,
          opacity: 0.96,
          roughness: 0.32,
        });
        targetVert.userData.label =
          pathology?.title || `Fractura por Compresión en Cuña Anterior (${level.toUpperCase()})`;
        targetVert.userData.detail =
          pathology?.clinical_summary ||
          'Acuñamiento anterior (~40% pérdida de altura) con cifosis segmentaria focal y muro posterior íntegro.';

        // Inclinar ligeramente L1 y T12 por cifosis segmentaria focal sobre la cuña L2 (escala real skeleton.glb)
        if (level === 'l2') {
          hs.forEach((m) => {
            if (/first-lumbar-vertebra-l1|twelfth-thoracic|disc-t12-l1|disc-l1-l2/i.test(m.userData.boneName || '')) {
              m.position.y -= 0.036;
              m.position.z += 0.022;
              m.rotation.x += 0.16;
            }
          });
        }

        if (fxPt) {
          const ring = new THREE.Mesh(
            new THREE.TorusGeometry(0.11, 0.009, 10, 36),
            new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.95 })
          );
          ring.rotation.x = Math.PI / 2;
          ring.position.copy(fxPt);
          group.add(ring);
          pulses.push(ring);
        }
      }
    }

    const { wrapper } = normalizeGroupToStudio(group, 3.2);
    parentRoot.add(wrapper);
    hotspots.push(...hs);
    return { hotspots, pulses };
  }

  // 7. SENOS PARANASALES (Cráneo real + cavidades sinusales + Fractura Cigomático-Maxilar Derecha y Hemosinus!)
  if (mode === 'xray_sinus') {
    const skel = await loadGlbCached('/models/skeleton.glb');
    const { group, hotspots: hs } = extractSkeletonSubset(
      skel,
      (n) => /frontal|parietal|occipital|temporal|sphenoid|ethmoid|nasal|lacrimal|zygomatic|maxilla|palatine|concha|vomer|mandible/i.test(n),
      { xrayMode, kvpFactor, inverted, boneOpacity: hasFracture ? 0.74 : 0.65 }
    );

    // Ubicar cavidades sinusales reales dentro del cráneo
    const rightMaxilla = hs.find((m) => m.userData.boneName === 'right-maxilla');
    const leftMaxilla = hs.find((m) => m.userData.boneName === 'left-maxilla');
    const rightZygoma = hs.find((m) => m.userData.boneName === 'right-zygomatic-bone');

    const getWorldCenter = (m) => {
      if (!m) return null;
      m.geometry.computeBoundingBox();
      const c = new THREE.Vector3();
      m.geometry.boundingBox.getCenter(c);
      return c.applyQuaternion(m.quaternion).multiply(m.scale).add(m.position);
    };

    const rMaxCenter = getWorldCenter(rightMaxilla);
    const lMaxCenter = getWorldCenter(leftMaxilla);

    if (hasFracture) {
      // Hundimiento focal del complejo cigomático-maxilar derecho (DX_SPN_FX, escala real skeleton.glb)
      [rightZygoma, rightMaxilla].filter(Boolean).forEach((m) => {
        m.position.z -= 0.028;
        m.position.y -= 0.018;
        m.rotation.y += 0.18;
        styleMesh(m, {
          colorHex: 0xf43f5e,
          xrayMode,
          kvpFactor,
          inverted,
          opacity: 0.92,
          roughness: 0.34,
        });
        m.userData.label =
          m === rightZygoma
            ? 'Complejo Cigomático Derecho · Fractura con Hundimiento'
            : 'Maxilar Derecho · Fractura de Reborde Orbitario y Hemosinus';
        m.userData.detail =
          pathology?.clinical_summary ||
          'Escalón cortical en reborde orbitario inferior derecho con ocupación líquida (hemosinus) del seno maxilar derecho.';
      });

      // Hemosinus derecho (ocupación líquida rojo-ámbar en seno maxilar derecho) vs seno izquierdo aireado (teal)
      if (rMaxCenter) {
        const hemo = new THREE.Mesh(
          new THREE.SphereGeometry(0.052, 20, 20),
          new THREE.MeshPhysicalMaterial({
            color: 0xdc2626,
            emissive: 0x991b1b,
            emissiveIntensity: 0.45,
            transparent: true,
            opacity: 0.86,
          })
        );
        hemo.position.copy(rMaxCenter);
        hemo.userData = {
          hotspotId: 'hemosinus_r',
          label: 'Seno Maxilar Derecho (Hemosinus · Nivel Hidroaéreo)',
          detail: 'Velamiento / ocupación líquida unilateral del antro maxilar derecho secundaria a fractura.',
        };
        group.add(hemo);
        hotspots.push(hemo);

        const fxRing = new THREE.Mesh(
          new THREE.TorusGeometry(0.072, 0.008, 10, 32),
          new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.95 })
        );
        fxRing.position.set(rMaxCenter.x - 0.024, rMaxCenter.y + 0.028, rMaxCenter.z + 0.036);
        group.add(fxRing);
        pulses.push(fxRing);
      }
      if (lMaxCenter) {
        const clearLeft = new THREE.Mesh(
          new THREE.SphereGeometry(0.046, 18, 18),
          new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.5 })
        );
        clearLeft.position.copy(lMaxCenter);
        clearLeft.userData = {
          hotspotId: 'sinus_l',
          label: 'Seno Maxilar Izquierdo (Aireado Normal)',
          detail: 'Transparencia aérea conservada sin niveles hidroaéreos.',
        };
        group.add(clearLeft);
        hotspots.push(clearLeft);
      }
    } else {
      // Estado sano: ambos senos maxilares aireados en teal translúcido limpio dentro del cráneo marfil
      [
        { pt: rMaxCenter, label: 'Seno Maxilar Derecho (Aireado)' },
        { pt: lMaxCenter, label: 'Seno Maxilar Izquierdo (Aireado)' },
      ].forEach(({ pt, label }, idx) => {
        if (!pt) return;
        const cavity = new THREE.Mesh(
          new THREE.SphereGeometry(0.046, 18, 18),
          new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.55 })
        );
        cavity.position.copy(pt);
        cavity.userData = { hotspotId: `max_sinus_${idx}`, label, detail: 'Neumatización normal simétrica.' };
        group.add(cavity);
        hotspots.push(cavity);
      });
    }

    const { wrapper } = normalizeGroupToStudio(group, 3.05);
    parentRoot.add(wrapper);
    hotspots.push(...hs);
    return { hotspots, pulses };
  }

  // 8. ABDOMEN SIMPLE KUB (Pelvis ósea completa + columna lumbar + fémures proximales + colon NIH)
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

    pelvisGroup.updateMatrixWorld(true);
    const pBox = new THREE.Box3().setFromObject(pelvisGroup);
    const pSize = new THREE.Vector3();
    const pCenter = new THREE.Vector3();
    pBox.getSize(pSize);
    pBox.getCenter(pCenter);

    colonScene.traverse((o) => {
      if (!o.isMesh) return;
      styleMesh(o, { colorHex: 0xc88a7a, xrayMode, kvpFactor, inverted, opacity: xrayMode ? 0.5 : 0.82, roughness: 0.38 });
      o.userData = { hotspotId: o.name, label: 'Marco Cólico (Intestino Grueso)', detail: 'Distribución fisiológica de gas intestinal · Sin niveles hidroaéreos' };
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

  // 9. ULTRASONIDO GENERAL / TOMOGRAFÍA ABDOMINAL CT (Órganos NIH Visible Human reales alineados!)
  if (mode === 'ultrasound_general' || mode === 'ct_abdomen') {
    const rLower = String(region || '').toLowerCase();
    const organGroup = new THREE.Group();

    const loadList = rLower.includes('tiroid')
      ? [
          { url: '/models/larynx.glb', color: 0xcbd5e1, label: 'Laringe y Cartílago Tiroides' },
          { url: '/models/trachea.glb', color: 0xb0c4d4, label: 'Tráquea Cervical' },
        ]
      : rLower.includes('pélv') || rLower.includes('pelv')
      ? [
          { url: '/models/uterus.glb', color: 0xb84a5a, label: 'Útero (Cuerpo, Fondo y Cérvix)' },
          { url: '/models/bladder.glb', color: 0xd4a574, label: 'Vejiga Urinaria' },
        ]
      : rLower.includes('renal')
      ? [
          { url: '/models/kidney-r.glb', color: 0x8f2936, label: 'Riñón Derecho' },
          { url: '/models/kidney-l.glb', color: 0x8f2936, label: 'Riñón Izquierdo' },
          { url: '/models/bladder.glb', color: 0xd4a574, label: 'Vejiga Urinaria' },
        ]
      : [
          { url: '/models/liver.glb', color: 0x7e2922, label: 'Hígado (Segmentos de Couinaud)' },
          { url: '/models/kidney-r.glb', color: 0x932a38, label: 'Riñón Derecho' },
          { url: '/models/kidney-l.glb', color: 0x932a38, label: 'Riñón Izquierdo' },
          { url: '/models/pancreas.glb', color: 0xd4a359, label: 'Páncreas' },
          { url: '/models/spleen.glb', color: 0x6b2139, label: 'Bazo Posterolateral' },
          { url: '/models/colon.glb', color: 0xc48a7b, label: 'Marco Cólico', opacity: 0.52 },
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
