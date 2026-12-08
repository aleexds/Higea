import * as THREE from 'three';

/**
 * Motor Escultórico Anatómico 3D de Alta Fidelidad para Higea (estilo Complete Anatomy / BioDigital).
 * - Usa colores por vértice en espacio lineal sRGB (como el escáner dental 3D), micro-relieves orgánicos,
 *   siluetas anatómicas humanas translúcidas de contexto (torso, brazo/mano, pierna, cabeza, útero)
 *   y simulación dinámica de patologías detectadas por IA (fracturas con desplazamiento, litiasis, etc.).
 */

function setLinearSRGB(arr, idx, r, g, b) {
  const c = new THREE.Color().setRGB(
    THREE.MathUtils.clamp(r, 0, 1),
    THREE.MathUtils.clamp(g, 0, 1),
    THREE.MathUtils.clamp(b, 0, 1),
    THREE.SRGBColorSpace
  );
  arr[idx * 3] = c.r;
  arr[idx * 3 + 1] = c.g;
  arr[idx * 3 + 2] = c.b;
}

export function createMicroTexture(kind = 'bone') {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let seed = kind === 'bone' ? 16807 : 48271;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const count = kind === 'bone' ? 1600 : 1100;
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = kind === 'bone' ? 0.6 + rand() * 2.0 : 1.4 + rand() * 4.2;
    const v = Math.floor(104 + rand() * 52);
    ctx.fillStyle = `rgba(${v},${v},${v},${kind === 'bone' ? 0.24 : 0.16})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

export function createXrayFresnelMaterial({
  edgeColor = 0xe0f2fe,
  coreColor = 0x0c2438,
  opacity = 0.72,
  power = 2.0,
  intensity = 1.0,
} = {}) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uEdgeColor: { value: new THREE.Color(edgeColor) },
      uCoreColor: { value: new THREE.Color(coreColor) },
      uOpacity: { value: opacity },
      uPower: { value: power },
      uIntensity: { value: intensity },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 uEdgeColor;
      uniform vec3 uCoreColor;
      uniform float uOpacity;
      uniform float uPower;
      uniform float uIntensity;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        float ndotv = abs(dot(normalize(vNormal), normalize(vViewDir)));
        float fresnel = pow(1.0 - ndotv, uPower);
        vec3 col = mix(uCoreColor, uEdgeColor, clamp(fresnel * 1.4 + 0.14, 0.0, 1.0)) * uIntensity;
        float alpha = clamp((0.15 + fresnel * 0.88) * uOpacity, 0.06, 0.94);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

export function createMaterials({ xrayMode = false, kvpFactor = 1, inverted = false, boneBump, tissueBump }) {
  // Silueta de cristal anatómico humano (permite al paciente reconocer de inmediato su cuerpo)
  const bodyGlassMat = createXrayFresnelMaterial({
    edgeColor: 0x7dd3fc,
    coreColor: 0x081c2e,
    opacity: 0.24,
    power: 2.5,
    intensity: 0.95,
  });

  const boneMat = xrayMode
    ? createXrayFresnelMaterial({
        edgeColor: inverted ? 0x38bdf8 : 0xf0f9ff,
        coreColor: inverted ? 0x082f49 : 0x1e3a5f,
        opacity: Math.min(0.92, 0.78 * kvpFactor),
        power: 1.8,
        intensity: 1.08 * kvpFactor,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xede5d4,
        roughness: 0.44,
        metalness: 0.02,
        clearcoat: 0.16,
        clearcoatRoughness: 0.38,
        bumpMap: boneBump,
        bumpScale: 0.015,
      });

  const cartilageMat = xrayMode
    ? createXrayFresnelMaterial({
        edgeColor: 0x5eead4,
        coreColor: 0x0f3b3e,
        opacity: 0.62,
        power: 2.0,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xc2dce0,
        roughness: 0.28,
        metalness: 0.02,
        clearcoat: 0.35,
        transparent: true,
        opacity: 0.9,
      });

  const organMat = (hex, darkHex, op = 0.96, clearcoat = 0.42) =>
    xrayMode
      ? createXrayFresnelMaterial({
          edgeColor: hex,
          coreColor: darkHex,
          opacity: Math.min(0.72, op * 0.56),
          power: 2.2,
          intensity: 1.05,
        })
      : new THREE.MeshPhysicalMaterial({
          color: hex,
          emissive: darkHex,
          emissiveIntensity: 0.08,
          roughness: 0.32,
          metalness: 0.01,
          clearcoat,
          clearcoatRoughness: 0.24,
          bumpMap: tissueBump,
          bumpScale: 0.016,
          transparent: op < 0.98,
          opacity: op,
        });

  return { bodyGlassMat, boneMat, cartilageMat, organMat, tissueBump, boneBump, xrayMode };
}

function buildSculptedLathe(points2D, segments = 32, mat) {
  const pts = points2D.map(([r, y]) => new THREE.Vector2(Math.max(0.001, r), y));
  const geo = new THREE.LatheGeometry(pts, segments);
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function buildOrganicOrgan(radius, wSeg, hSeg, deformFn, mat, colorFn = null) {
  const geo = new THREE.SphereGeometry(radius, wSeg, hSeg);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const colors = colorFn ? new Float32Array(pos.count * 3) : null;

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    deformFn(v);
    pos.setXYZ(i, v.x, v.y, v.z);
    if (colorFn) {
      const [r, g, b] = colorFn(v);
      setLinearSRGB(colors, i, r, g, b);
    }
  }
  if (colors) {
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

/**
 * Silueta translúcida de torso humano anatómico (hombros, pecho, cintura, caderas)
 * para dar contexto visual inmediato al paciente.
 */
function addHumanTorsoShell(root, mat, { yOffset = 0, scaleY = 1.0 } = {}) {
  const shell = buildSculptedLathe(
    [
      [1.22, -1.78],
      [1.36, -1.35],
      [1.28, -0.82],
      [1.15, -0.25],
      [1.24, 0.35],
      [1.46, 0.95],
      [1.56, 1.32],
      [1.12, 1.56],
      [0.44, 1.66],
      [0.42, 1.92],
    ],
    40,
    mat
  );
  shell.scale.set(1.12, scaleY, 0.68);
  shell.position.y = yOffset;
  root.add(shell);
}

/**
 * Silueta translúcida de antebrazo + muñeca + palma para contextualizar fracturas del brazo.
 */
function addForearmSkinShell(root, mat) {
  const forearm = buildSculptedLathe(
    [
      [0.54, -1.75],
      [0.5, -1.15],
      [0.42, -0.4],
      [0.35, 0.35],
      [0.34, 0.85],
      [0.44, 1.25],
      [0.46, 1.55],
    ],
    32,
    mat
  );
  forearm.scale.set(1.15, 1, 0.68);
  root.add(forearm);
}

/**
 * 1. ANTEBRAZO, MUÑECA Y MANO COMPLETA (5 dedos + carpo + radio + cúbito)
 *    Simulación 3D realista de fractura desplazada (Colles / diafisaria / cúbito) con hematoma sutil.
 */
export function buildRealisticForearm(root, mats, { pathology = null } = {}) {
  const { bodyGlassMat, boneMat, cartilageMat, organMat } = mats;
  const hotspots = [];
  const pulses = [];

  addForearmSkinShell(root, bodyGlassMat);

  const hasFracture =
    pathology?.pathology_type === 'fracture' || Boolean(pathology?.has_pathology);
  const angRad = hasFracture ? ((Number(pathology?.angulation_deg) || 18) * Math.PI) / 180 : 0;
  const dispX = hasFracture ? Number(pathology?.displacement_x) || 0.16 : 0;
  const breakY = hasFracture ? 0.56 - (Number(pathology?.fracture_y_norm) || 0.34) * 1.15 : 0.45;
  const clampedBreakY = THREE.MathUtils.clamp(breakY, -0.65, 0.62);

  // Cúbito (medial, +x) con cabeza cubital distal y estiloides
  const ulna = buildSculptedLathe(
    [
      [0.16, -1.68],
      [0.125, -1.25],
      [0.092, -0.45],
      [0.084, 0.35],
      [0.115, 0.88],
      [0.088, 1.03],
      [0.032, 1.11],
    ],
    28,
    boneMat
  );
  ulna.position.set(0.24, 0, 0);
  ulna.userData = {
    hotspotId: 'ulna',
    label: 'Cúbito (Diáfisis y Apófisis Estiloides)',
    detail: 'Eje cubital conservado · Evaluar articulación radiocubital distal',
  };
  root.add(ulna);
  hotspots.push(ulna);

  const distalOffset = new THREE.Group();

  if (hasFracture) {
    // Segmento proximal del radio (hasta la línea de fractura)
    const radProx = buildSculptedLathe(
      [
        [0.135, -1.68],
        [0.1, -1.3],
        [0.108, -0.55],
        [0.122, clampedBreakY - 0.16],
        [0.138, clampedBreakY - 0.03],
        [0.08, clampedBreakY + 0.02],
      ],
      28,
      boneMat
    );
    radProx.position.set(-0.24, 0, 0);
    root.add(radProx);

    // Médula ósea expuesta en el trazo de fractura (realismo traumatológico)
    const marrowMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.45,
      roughness: 0.6,
    });
    const breakCap = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.04, 18), marrowMat);
    breakCap.position.set(-0.24, clampedBreakY - 0.01, 0);
    breakCap.rotation.z = 0.22;
    root.add(breakCap);

    // Fragmento distal del radio desplazado y angulado (deformidad en dorso de tenedor / Colles)
    distalOffset.position.set(-0.24 - dispX, clampedBreakY + 0.07, dispX * 0.7);
    distalOffset.rotation.z = angRad;
    distalOffset.rotation.x = -angRad * 0.65;

    const topSpan = Math.max(0.32, 1.05 - clampedBreakY);
    const radDist = buildSculptedLathe(
      [
        [0.09, -0.02],
        [0.145, 0.06],
        [0.195, topSpan * 0.58],
        [0.245, topSpan * 0.88],
        [0.21, topSpan],
      ],
      28,
      boneMat
    );
    radDist.userData = {
      hotspotId: 'radius_fx',
      label: pathology?.title || 'Fractura Distal de Radio (Desplazada)',
      detail:
        pathology?.clinical_summary ||
        'Trazo cortical transverso-oblicuo con desplazamiento dorsal y angulación del segmento distal.',
    };
    distalOffset.add(radDist);
    hotspots.push(radDist);
    root.add(distalOffset);

    // Halo translúcido de edema/hematoma local + anillo indicador de foco de fractura
    const edema = new THREE.Mesh(
      new THREE.SphereGeometry(0.36, 22, 22),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    );
    edema.scale.set(1.1, 0.85, 0.9);
    edema.position.set(-0.24 - dispX * 0.5, clampedBreakY + 0.04, 0.03);
    root.add(edema);

    const fxRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.27, 0.018, 12, 36),
      new THREE.MeshBasicMaterial({ color: 0xfb7185, transparent: true, opacity: 0.92 })
    );
    fxRing.rotation.x = Math.PI / 2.3;
    fxRing.position.set(-0.24 - dispX * 0.45, clampedBreakY + 0.03, 0.04);
    root.add(fxRing);
    pulses.push(fxRing);
  } else {
    const radius = buildSculptedLathe(
      [
        [0.135, -1.68],
        [0.1, -1.3],
        [0.108, -0.55],
        [0.13, 0.25],
        [0.2, 0.78],
        [0.24, 1.04],
      ],
      28,
      boneMat
    );
    radius.position.set(-0.24, 0, 0);
    radius.userData = {
      hotspotId: 'radius',
      label: 'Radio (Diáfisis y Epífisis Distal)',
      detail: 'Cortical ósea continua sin trazos de fractura · Articulación radiocarpiana íntegra',
    };
    root.add(radius);
    hotspots.push(radius);
  }

  // Mano y muñeca completa (8 huesos carpianos + 5 metacarpianos + falanges articuladas)
  const handGroup = new THREE.Group();
  handGroup.position.set(hasFracture ? -dispX * 0.55 : 0, 1.15, hasFracture ? dispX * 0.35 : 0);
  if (hasFracture) {
    handGroup.rotation.z = angRad * 0.45;
    handGroup.rotation.x = -angRad * 0.35;
  }

  const carpals = [
    [-0.28, 0.04, 0.02],
    [-0.1, 0.08, 0.01],
    [0.09, 0.07, 0.0],
    [0.26, 0.03, 0.01],
    [-0.24, 0.21, 0.02],
    [-0.06, 0.24, 0.01],
    [0.11, 0.23, 0.0],
    [0.26, 0.19, 0.01],
  ];
  carpals.forEach(([x, y, z]) => {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.088, 14, 14), cartilageMat);
    c.scale.set(1.06, 0.85, 0.76);
    c.position.set(x, y, z);
    handGroup.add(c);
  });

  // 4 dedos largos + pulgar
  const fingers = [
    { x: -0.44, y: 0.22, rotZ: 0.48, len: 0.44, segs: 2 }, // Pulgar
    { x: -0.25, y: 0.32, rotZ: 0.08, len: 0.76, segs: 3 }, // Índice
    { x: -0.07, y: 0.34, rotZ: 0.02, len: 0.84, segs: 3 }, // Medio
    { x: 0.11, y: 0.33, rotZ: -0.04, len: 0.78, segs: 3 }, // Anular
    { x: 0.27, y: 0.3, rotZ: -0.1, len: 0.64, segs: 3 },   // Meñique
  ];
  fingers.forEach((f) => {
    const fg = new THREE.Group();
    fg.position.set(f.x, f.y, 0.01);
    fg.rotation.z = f.rotZ;
    // Metacarpiano
    const mc = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.36, 12), boneMat);
    mc.position.y = 0.18;
    fg.add(mc);
    // Falanges
    let curY = 0.38;
    for (let s = 0; s < f.segs; s++) {
      const segLen = (f.len - 0.32) / f.segs;
      const r = 0.042 - s * 0.008;
      const ph = new THREE.Mesh(new THREE.CapsuleGeometry(r, segLen * 0.65, 6, 10), boneMat);
      ph.position.y = curY + segLen * 0.5;
      fg.add(ph);
      curY += segLen + 0.025;
    }
    handGroup.add(fg);
  });

  root.add(handGroup);
  return { hotspots, pulses };
}

/**
 * 2. ECOGRAFÍA OBSTÉTRICA 3D/4D — SIMULACIÓN FETAL ANATÓMICA COMPLETA
 *    Bebé esculpido en 3D realista (cabeza, perfil facial suave, torso, brazos, manos, piernas, pies
 *    y cordón umbilical) dentro de cavidad uterina translúcida + placenta.
 */
export function buildRealisticObstetric4D(
  root,
  { gestationalWeeks = 28, fcf = 146, presentation = 'Cefálica', tissueBump }
) {
  const hotspots = [];
  const scaleFactor = Math.max(0.72, Math.min(1.18, (Number(gestationalWeeks) || 28) / 28));

  // Cavidad amniótica uterina translúcida (suave tono rosa-cian clínico)
  const uterusShell = new THREE.Mesh(
    new THREE.SphereGeometry(1.78, 40, 36),
    createXrayFresnelMaterial({
      edgeColor: 0xfda4af,
      coreColor: 0x1e1b2e,
      opacity: 0.22,
      power: 2.7,
    })
  );
  uterusShell.scale.set(0.95, 1.08, 0.88);
  root.add(uterusShell);

  // Placenta posterior/superior suave
  const placenta = buildOrganicOrgan(
    1.15,
    24,
    20,
    (v) => {
      v.z *= 0.28;
      v.y *= 0.78;
    },
    new THREE.MeshPhysicalMaterial({
      color: 0x9f3444,
      emissive: 0x4c101b,
      emissiveIntensity: 0.2,
      roughness: 0.6,
      transparent: true,
      opacity: 0.42,
    })
  );
  placenta.position.set(-0.35, 0.88, -1.15);
  placenta.rotation.x = 0.45;
  root.add(placenta);

  // Material piel fetal realista 4D HD-Live con vertex colors sRGB para sombras faciales suaves
  const skinMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.42,
    metalness: 0.0,
    clearcoat: 0.14,
    clearcoatRoughness: 0.45,
    bumpMap: tissueBump,
    bumpScale: 0.008,
  });

  const uniformSkinMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6ad83,
    emissive: 0x6b2f15,
    emissiveIntensity: 0.16,
    roughness: 0.42,
    metalness: 0.0,
    clearcoat: 0.14,
    bumpMap: tissueBump,
    bumpScale: 0.008,
  });

  const fetus = new THREE.Group();

  // 1) CABEZA Y ROSTRO FETAL ESCULPIDO DE ALTA RESOLUCIÓN
  const head = buildOrganicOrgan(
    0.5,
    48,
    40,
    (v) => {
      v.x *= 0.88;
      v.y *= 1.06;
      v.z *= 1.05;
      // Cráneo occipital suavemente redondeado y frente abombada
      if (v.z > 0.18 && v.y > 0.12) v.z += 0.065;
      // Cuencas oculares delicadas (párpados cerrados dormidos)
      const eyeMask =
        v.z > 0.28 && v.y > -0.03 && v.y < 0.15 && Math.abs(v.x) > 0.11 && Math.abs(v.x) < 0.3;
      if (eyeMask) {
        const dx = (Math.abs(v.x) - 0.2) / 0.1;
        const dy = (v.y - 0.06) / 0.09;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1) v.z -= (1 - d2) * 0.055;
      }
      // Mejillas llenitas de bebé
      if (v.z > 0.22 && v.y < 0.02 && v.y > -0.26 && Math.abs(v.x) > 0.14) {
        v.z += 0.065;
        v.x *= 1.06;
      }
      // Surco nasolabial y mentón suave
      if (v.y < -0.3 && v.z > 0.1 && Math.abs(v.x) < 0.24) {
        v.z += 0.05;
      }
    },
    skinMat,
    (v) => {
      // Sombreado facial cálido natural: mejillas rosaditas, párpados suavemente sombreados
      let r = 0.91;
      let g = 0.69;
      let b = 0.53;
      if (v.z > 0.24 && v.y < 0.02 && v.y > -0.24 && Math.abs(v.x) > 0.16) {
        r += 0.05;
        g -= 0.04;
        b -= 0.03;
      }
      if (v.z > 0.28 && v.y > 0.0 && v.y < 0.13 && Math.abs(v.x) > 0.12 && Math.abs(v.x) < 0.28) {
        r -= 0.09;
        g -= 0.09;
        b -= 0.08;
      }
      if (v.y < -0.28) {
        r -= 0.05;
        g -= 0.05;
        b -= 0.04;
      }
      return [r, g, b];
    }
  );
  head.position.set(0.08, 0.52, 0.12);
  head.userData = {
    hotspotId: 'fetal_head',
    label: 'Perfil Facial y Cráneo Fetal (DBP / CC)',
    detail: `Edad gestacional estimada ${gestationalWeeks || 28} sem · Frente, puente nasal, labios y mentón íntegros`,
  };
  fetus.add(head);
  hotspots.push(head);

  // Párpados cerrados curvos, nariz delicada, labios con arco de Cupido y orejitas
  const eyelidMat = new THREE.MeshStandardMaterial({ color: 0xb97a56, roughness: 0.6 });
  [-1, 1].forEach((s) => {
    const lidCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.08 + s * 0.11, 0.58, 0.55),
      new THREE.Vector3(0.08 + s * 0.19, 0.56, 0.58),
      new THREE.Vector3(0.08 + s * 0.27, 0.58, 0.52),
    ]);
    fetus.add(new THREE.Mesh(new THREE.TubeGeometry(lidCurve, 12, 0.011, 8, false), eyelidMat));

    const ear = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.025, 10, 18), uniformSkinMat);
    ear.rotation.y = Math.PI / 2;
    ear.position.set(0.08 + s * 0.43, 0.49, 0.08);
    fetus.add(ear);
  });

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.078, 18, 18), uniformSkinMat);
  nose.scale.set(0.95, 1.05, 1.25);
  nose.position.set(0.08, 0.49, 0.62);
  fetus.add(nose);

  const lipMat = new THREE.MeshPhysicalMaterial({ color: 0xd98773, roughness: 0.35, clearcoat: 0.2 });
  const upperLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.11, 8, 12), lipMat);
  upperLip.rotation.z = Math.PI / 2;
  upperLip.position.set(0.08, 0.37, 0.59);
  fetus.add(upperLip);

  const lowerLip = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.09, 8, 12), lipMat);
  lowerLip.rotation.z = Math.PI / 2;
  lowerLip.position.set(0.08, 0.32, 0.57);
  fetus.add(lowerLip);

  // 2) CUELLO, ESPALDA CURVADA Y TORSO FETAL (en flexión fisiológica)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.22, 18), uniformSkinMat);
  neck.position.set(0.03, 0.06, 0.04);
  fetus.add(neck);

  const torso = buildOrganicOrgan(
    0.45,
    32,
    28,
    (v) => {
      v.x *= 0.88;
      v.y *= 1.38;
      v.z *= 0.94;
      if (v.z < 0) v.z *= 1.18; // Dorso fetal suavemente curvado
      if (v.z > 0 && v.y < 0.1) v.z += 0.08; // Barriguita fetal redondeada
    },
    uniformSkinMat
  );
  torso.position.set(-0.08, -0.44, -0.06);
  torso.rotation.z = 0.22;
  torso.userData = {
    hotspotId: 'fetal_abdomen',
    label: 'Torso y Abdomen Fetal (CA)',
    detail: 'Crecimiento fetal armónico · Vitalidad y movimientos activos',
  };
  fetus.add(torso);
  hotspots.push(torso);

  // 3) BRAZOS FLEXIONADOS CON MANITAS Y 5 DEDITOS CERCA DEL ROSTRO
  [-1, 1].forEach((side) => {
    const armCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.02 + side * 0.33, -0.08, -0.02),
      new THREE.Vector3(0.02 + side * 0.38, -0.32, 0.34),
      new THREE.Vector3(0.07 + side * 0.2, 0.22, 0.54),
    ]);
    fetus.add(new THREE.Mesh(new THREE.TubeGeometry(armCurve, 26, 0.088, 16, false), uniformSkinMat));

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.088, 16, 16), uniformSkinMat);
    hand.scale.set(0.88, 1.05, 0.56);
    hand.position.set(0.07 + side * 0.19, 0.26, 0.56);
    fetus.add(hand);

    for (let f = 0; f < 4; f++) {
      const finger = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.068, 6, 8), uniformSkinMat);
      finger.position.set(0.07 + side * (0.14 + f * 0.03), 0.34, 0.57);
      finger.rotation.z = side * 0.14;
      fetus.add(finger);
    }
  });

  // 4) PIERNAS FLEXIONADAS Y PIES PEQUEÑOS EN POSICIÓN FETAL
  [-1, 1].forEach((side) => {
    const legCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.18 + side * 0.24, -0.88, -0.04),
      new THREE.Vector3(0.08 + side * 0.32, -0.78, 0.44),
      new THREE.Vector3(-0.04 + side * 0.16, -1.16, 0.28),
    ]);
    fetus.add(new THREE.Mesh(new THREE.TubeGeometry(legCurve, 26, 0.108, 16, false), uniformSkinMat));

    const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.14, 8, 12), uniformSkinMat);
    foot.rotation.x = Math.PI / 2.2;
    foot.position.set(-0.04 + side * 0.15, -1.2, 0.34);
    fetus.add(foot);
  });

  // 5) CORDÓN UMBILICAL EN ESPIRAL HACIA LA PLACENTA
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.02, -0.58, 0.36),
    new THREE.Vector3(0.38, -0.42, 0.42),
    new THREE.Vector3(0.45, 0.12, -0.15),
    new THREE.Vector3(-0.15, 0.65, -0.92),
  ]);
  fetus.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(cordCurve, 36, 0.045, 12, false),
      new THREE.MeshPhysicalMaterial({
        color: 0xf4a9a8,
        roughness: 0.3,
        clearcoat: 0.5,
        transparent: true,
        opacity: 0.85,
      })
    )
  );

  // Corazón fetal pulsante visible sutilmente en el pecho
  const heartGlow = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 16, 16),
    new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.85 })
  );
  heartGlow.position.set(0.04, -0.22, 0.34);
  fetus.add(heartGlow);

  // Anillos biométricos finos
  const headRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.01, 10, 48),
    new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.65 })
  );
  headRing.position.copy(head.position);
  headRing.rotation.x = Math.PI / 2.1;
  fetus.add(headRing);

  // Orientación por presentación fetal
  if (/pélv|podál/i.test(presentation)) {
    fetus.rotation.z = Math.PI * 0.86;
  } else if (/transv/i.test(presentation)) {
    fetus.rotation.z = Math.PI * 0.5;
  } else {
    fetus.rotation.z = 0.12;
  }

  fetus.scale.setScalar(scaleFactor);
  root.add(fetus);

  return { hotspots, heartGlow, fcf: Number(fcf) || 146 };
}

/**
 * 3. ABDOMEN SUPERIOR / ULTRASONIDO GENERAL / TOMOGRAFÍA CT
 *    Anatomía visceral realista dentro de una silueta humana de cristal (sin colores caricaturescos).
 */
export function buildRealisticAbdomenOrgans(root, mats, { region = 'Abdomen Completo', isCt = false }) {
  const { bodyGlassMat, boneMat, organMat } = mats;
  const hotspots = [];
  const rLower = String(region || '').toLowerCase();

  if (rLower.includes('tiroid')) {
    const neckShell = buildSculptedLathe(
      [
        [1.15, -1.55],
        [0.68, -1.0],
        [0.58, 0.0],
        [0.64, 0.95],
        [0.82, 1.45],
      ],
      32,
      bodyGlassMat
    );
    root.add(neckShell);

    const tracheaMat = organMat(0xcbd5e1, 0x334155, 0.82, 0.25);
    root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 2.3, 24), tracheaMat));
    for (let i = -5; i <= 5; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.026, 8, 24), boneMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = i * 0.2;
      root.add(ring);
    }

    const thyroidMat = organMat(0xb8404e, 0x5c1824, 0.94, 0.35);
    [-1, 1].forEach((side, idx) => {
      const lobe = buildOrganicOrgan(
        0.38,
        28,
        24,
        (v) => {
          v.x *= 0.72;
          v.y *= 1.62;
          v.z *= 0.66;
          if (v.y > 0) v.x *= 1 - v.y * 0.34;
        },
        thyroidMat
      );
      lobe.position.set(side * 0.42, 0.08, 0.22);
      lobe.rotation.z = side * 0.14;
      lobe.userData = {
        hotspotId: `thyroid_${idx}`,
        label: idx === 0 ? 'Lóbulo Tiroideo Derecho' : 'Lóbulo Tiroideo Izquierdo',
        detail: 'Ecoestructura homogénea · Sin nódulos sospechosos TI-RADS',
      };
      root.add(lobe);
      hotspots.push(lobe);
    });
    const isthmus = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.54, 8, 16), thyroidMat);
    isthmus.rotation.z = Math.PI / 2;
    isthmus.position.set(0, -0.08, 0.31);
    root.add(isthmus);
    return { hotspots };
  }

  // Silueta de torso humano anatómico alrededor de los órganos
  addHumanTorsoShell(root, bodyGlassMat, { yOffset: -0.05, scaleY: 1.05 });

  // Columna T11-L3 + Aorta (rojo oscuro) + Vena Cava Inferior (azul venoso profundo)
  for (let i = 0; i < 5; i++) {
    const vert = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.24, 20), boneMat);
    vert.position.set(0, 0.85 - i * 0.38, -0.56);
    root.add(vert);
  }
  const aorta = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.085, 2.25, 20),
    organMat(0xb91c1c, 0x450a0a, 0.94, 0.35)
  );
  aorta.position.set(0.11, -0.05, -0.28);
  root.add(aorta);

  const ivc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.115, 0.105, 2.25, 20),
    organMat(0x1d4ed8, 0x172554, 0.9, 0.35)
  );
  ivc.position.set(-0.14, -0.05, -0.24);
  root.add(ivc);

  if (!rLower.includes('renal') && !rLower.includes('pélv') && !rLower.includes('pelv')) {
    // HÍGADO ANATÓMICO REALISTA (caoba hepático brillante con fisura falciforme)
    const liverMat = organMat(0x7e2922, 0x3b0f0c, 0.96, 0.48);
    const liver = buildOrganicOrgan(
      0.8,
      40,
      34,
      (v) => {
        v.x *= 1.38;
        v.y *= 0.72;
        v.z *= 0.82;
        if (v.x > 0) {
          const k = Math.max(0.24, 1 - v.x * 0.56);
          v.y *= k;
          v.z *= Math.max(0.42, k);
          v.y += v.x * 0.22;
        }
        // Fisura del ligamento falciforme
        if (Math.abs(v.x - 0.15) < 0.09 && v.z > 0.1) {
          v.z -= 0.06;
        }
        if (v.y < -0.1) {
          v.y += Math.max(0, 0.2 - Math.abs(v.x + 0.32) * 0.22);
        }
      },
      liverMat
    );
    liver.position.set(-0.36, 0.64, 0.18);
    liver.userData = {
      hotspotId: 'liver',
      label: 'Hígado (Lóbulos Derecho e Izquierdo)',
      detail: 'Parénquima hepático homogéneo · Bordes lisos y vasos portales permeables',
    };
    root.add(liver);
    hotspots.push(liver);

    // Vesícula biliar piriforme verde-oliva clínico
    const gb = buildSculptedLathe(
      [
        [0.018, 0.25],
        [0.055, 0.16],
        [0.13, 0.02],
        [0.165, -0.12],
        [0.125, -0.24],
        [0.01, -0.29],
      ],
      26,
      organMat(0x2d6a4f, 0x0f3b28, 0.92, 0.55)
    );
    gb.position.set(-0.5, 0.18, 0.48);
    gb.rotation.set(0.42, 0, -0.3);
    gb.userData = {
      hotspotId: 'gallbladder',
      label: 'Vesícula Biliar (Fondo Piriforme)',
      detail: 'Anecoica, pared fina (< 3 mm), sin litiasis ni barro biliar',
    };
    root.add(gb);
    hotspots.push(gb);

    // Estómago en J anatómico (tono salmón muscular suave)
    const stomachCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.18, 0.72, 0.16),
      new THREE.Vector3(0.56, 0.52, 0.22),
      new THREE.Vector3(0.46, 0.14, 0.28),
      new THREE.Vector3(0.06, 0.12, 0.24),
    ]);
    const stomach = new THREE.Mesh(
      new THREE.TubeGeometry(stomachCurve, 26, 0.19, 18, false),
      organMat(0xc97b70, 0x6b2f28, 0.84, 0.35)
    );
    root.add(stomach);

    // Páncreas lobulado retroperitoneal
    const pancreasCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.2, 0.12, 0.04),
      new THREE.Vector3(0.16, 0.2, 0.06),
      new THREE.Vector3(0.62, 0.28, -0.1),
    ]);
    root.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(pancreasCurve, 22, 0.105, 14, false),
        organMat(0xd4a359, 0x6e4a18, 0.9, 0.25)
      )
    );

    // Bazo posterolateral ciruela-rojizo anatómico (NO violeta neón)
    const spleen = buildOrganicOrgan(
      0.38,
      24,
      22,
      (v) => {
        v.x *= 0.62;
        v.y *= 1.15;
        v.z *= 0.82;
        if (v.x < 0) v.x *= 0.58;
      },
      organMat(0x6b2139, 0x300b17, 0.94, 0.45)
    );
    spleen.position.set(0.92, 0.52, -0.18);
    spleen.rotation.z = -0.24;
    spleen.userData = {
      hotspotId: 'spleen',
      label: 'Bazo Posterolateral',
      detail: 'Parénquima esplénico homogéneo y contornos regulares',
    };
    root.add(spleen);
    hotspots.push(spleen);
  }

  // Riñones bilaterales reniformes + pelvis renal + uréteres descendentes
  const kidneyMat = organMat(0x8b2635, 0x3b0c14, 0.95, 0.42);
  const pelvisMat = organMat(0xe7d6b5, 0x7c6844, 0.92, 0.25);
  [-1, 1].forEach((side, idx) => {
    const kGroup = new THREE.Group();
    const kidney = buildOrganicOrgan(
      0.31,
      28,
      24,
      (v) => {
        v.x *= 0.72;
        v.y *= 1.38;
        v.z *= 0.68;
        const medial = side < 0 ? v.x > 0 : v.x < 0;
        if (medial && Math.abs(v.y) < 0.24) v.x -= side * 0.11;
      },
      kidneyMat
    );
    kidney.userData = {
      hotspotId: `kidney_${idx}`,
      label: idx === 0 ? 'Riñón Derecho' : 'Riñón Izquierdo',
      detail: 'Relación corticomedular conservada · Pelvis intrarrenal sin hidronefrosis',
    };
    kGroup.add(kidney);
    hotspots.push(kidney);

    const rPelvis = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 14), pelvisMat);
    rPelvis.position.set(side * -0.12, 0, 0);
    kGroup.add(rPelvis);

    const ureterCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * -0.12, -0.02, 0),
      new THREE.Vector3(side * -0.22, -0.55, 0.04),
      new THREE.Vector3(side * -0.34, -1.05, 0.12),
    ]);
    kGroup.add(new THREE.Mesh(new THREE.TubeGeometry(ureterCurve, 16, 0.022, 8, false), pelvisMat));

    kGroup.position.set(side * 0.64, idx === 0 ? -0.3 : -0.16, -0.26);
    kGroup.rotation.z = side * -0.14;
    root.add(kGroup);
  });

  // En Tomografía CT, mostrar plano axial translúcido indicador de corte seccional
  if (isCt) {
    const ctRing = new THREE.Mesh(
      new THREE.RingGeometry(1.18, 1.48, 48),
      new THREE.MeshBasicMaterial({
        color: 0x2dd4bf,
        transparent: true,
        opacity: 0.28,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ctRing.rotation.x = Math.PI / 2;
    ctRing.position.y = 0.25;
    root.add(ctRing);
  }

  return { hotspots };
}

/**
 * 4. TÓRAX PA Y LATERAL (Caja torácica, pulmones anatómicos con fisuras, corazón y silueta torso)
 */
export function buildRealisticThorax(root, mats) {
  const { bodyGlassMat, boneMat, cartilageMat, organMat } = mats;
  const hotspots = [];

  addHumanTorsoShell(root, bodyGlassMat, { yOffset: 0.02, scaleY: 1.04 });

  // Columna T1-T12
  for (let i = 0; i < 12; i++) {
    const t = i / 11;
    const y = 1.48 - i * 0.24;
    const z = -0.58 - Math.sin(t * Math.PI) * 0.2;
    const r = 0.135 + t * 0.042;
    const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.04, 0.17, 18), boneMat);
    body.scale.set(1.1, 1, 0.9);
    body.position.set(0, y, z);
    root.add(body);
  }

  // Esternón esculpido
  const sternumShape = new THREE.Shape();
  sternumShape.moveTo(-0.2, 0.8);
  sternumShape.lineTo(0.2, 0.8);
  sternumShape.lineTo(0.13, 0.48);
  sternumShape.lineTo(0.14, -0.44);
  sternumShape.lineTo(0.035, -0.74);
  sternumShape.lineTo(0, -0.88);
  sternumShape.lineTo(-0.035, -0.74);
  sternumShape.lineTo(-0.14, -0.44);
  sternumShape.lineTo(-0.13, 0.48);
  sternumShape.closePath();
  const sternum = new THREE.Mesh(
    new THREE.ExtrudeGeometry(sternumShape, {
      depth: 0.075,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.022,
      bevelSegments: 3,
    }),
    boneMat
  );
  sternum.position.set(0, 0.4, 0.66);
  sternum.rotation.x = -0.1;
  root.add(sternum);

  // Clavículas + Escápulas + 10 arcos costales
  [-1, 1].forEach((side) => {
    const clavCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.15, 1.26, 0.68),
      new THREE.Vector3(side * 0.56, 1.33, 0.72),
      new THREE.Vector3(side * 1.0, 1.32, 0.38),
      new THREE.Vector3(side * 1.36, 1.27, 0.02),
    ]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(clavCurve, 26, 0.048, 12, false), boneMat));

    const scapShape = new THREE.Shape();
    scapShape.moveTo(0, 0);
    scapShape.lineTo(side * 0.6, 0.12);
    scapShape.lineTo(side * 0.44, -0.78);
    scapShape.lineTo(side * 0.06, -0.88);
    scapShape.closePath();
    const scap = new THREE.Mesh(
      new THREE.ExtrudeGeometry(scapShape, { depth: 0.03, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012 }),
      boneMat
    );
    scap.position.set(side * 0.48, 1.1, -0.78);
    scap.rotation.y = side * -0.26;
    root.add(scap);
  });

  for (let r = 0; r < 10; r++) {
    const f = r / 9;
    const yBack = 1.28 - r * 0.24;
    const width = 0.8 + Math.sin(f * Math.PI * 0.88 + 0.22) * 0.62;
    const depth = 0.58 + Math.sin(f * Math.PI * 0.9) * 0.22;
    const isFloating = r >= 8;

    [-1, 1].forEach((side) => {
      const pts = [];
      const maxAngle = isFloating ? Math.PI * 0.68 : Math.PI * 0.96;
      for (let s = 0; s <= 16; s++) {
        const u = s / 16;
        const a = u * maxAngle;
        const x = side * Math.sin(a) * width;
        const z = -Math.cos(a) * depth - 0.04;
        const drop = -Math.sin(u * Math.PI * 0.85) * (0.26 + f * 0.12);
        const lift = !isFloating && u > 0.78 ? (u - 0.78) * (r > 5 ? 0.88 : 0.2) : 0;
        pts.push(new THREE.Vector3(x, yBack + drop + lift, z));
      }
      const ribGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 28, 0.032, 8, false);
      ribGeo.scale(1, 1.32, 1);
      root.add(new THREE.Mesh(ribGeo, r > 6 && !isFloating ? cartilageMat : boneMat));
    });
  }

  // Tráquea con anillos + bronquios
  const tracheaMat = organMat(0xc7d2d9, 0x334155, 0.88, 0.3);
  const trachea = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.082, 0.9, 18), tracheaMat);
  trachea.position.set(0, 1.22, -0.04);
  root.add(trachea);

  // Pulmones anatómicos rosa-salmón translúcidos
  const lungMat = organMat(0xd98880, 0x7b332f, 0.72, 0.35);
  [-1, 1].forEach((side) => {
    const lung = buildOrganicOrgan(
      0.62,
      32,
      26,
      (v) => {
        v.x *= 0.82;
        v.y *= 1.62;
        v.z *= 0.76;
        if (v.y > 0.25) {
          const k = 1 - (v.y - 0.25) * 0.35;
          v.x *= Math.max(0.42, k);
          v.z *= Math.max(0.45, k);
        }
        if (v.y < -0.72) v.y += Math.exp(-(v.x * v.x + v.z * v.z) * 2.5) * 0.2;
        if (side > 0 && v.x < -0.1 && v.y < 0.14 && v.y > -0.68) v.x += 0.2;
      },
      lungMat
    );
    lung.position.set(side * 0.62, 0.22, -0.04);
    lung.userData = {
      hotspotId: side > 0 ? 'lung_left' : 'lung_right',
      label: side > 0 ? 'Pulmón Izquierdo' : 'Pulmón Derecho',
      detail: 'Campos pulmonares bien ventilados · Trama broncovascular simétrica',
    };
    root.add(lung);
    hotspots.push(lung);
  });

  // Corazón muscular + cayado aórtico
  const heartMat = organMat(0x9f1d2c, 0x4c0913, 0.96, 0.45);
  const heart = buildOrganicOrgan(
    0.38,
    28,
    24,
    (v) => {
      v.x *= 0.92;
      v.y *= 1.18;
      v.z *= 0.82;
      if (v.y < 0) {
        v.x += -v.y * 0.38;
        v.z += -v.y * 0.16;
        const taper = 1 + v.y * 0.46;
        v.x *= Math.max(0.45, taper);
        v.z *= Math.max(0.45, taper);
      }
    },
    heartMat
  );
  heart.position.set(0.16, -0.14, 0.18);
  heart.userData = {
    hotspotId: 'heart',
    label: 'Corazón y Cayado Aórtico',
    detail: 'Índice cardiotorácico < 0.50 · Silueta cardiomediastínica conservada',
  };
  root.add(heart);
  hotspots.push(heart);

  const aortaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.08, 0.16, 0.16),
    new THREE.Vector3(0.02, 0.62, 0.12),
    new THREE.Vector3(0.16, 0.74, -0.05),
    new THREE.Vector3(0.12, 0.46, -0.34),
    new THREE.Vector3(0.08, -0.82, -0.36),
  ]);
  root.add(new THREE.Mesh(new THREE.TubeGeometry(aortaCurve, 30, 0.078, 14, false), heartMat));

  // Cúpulas diafragmáticas musculares
  const diaphMat = organMat(0xb84a48, 0x5c1a1a, 0.55, 0.3);
  [-0.58, 0.58].forEach((x, idx) => {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.64, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.42),
      diaphMat
    );
    dome.scale.set(1.05, 0.52, 0.88);
    dome.position.set(x, idx === 0 ? -0.92 : -1.0, -0.02);
    root.add(dome);
  });

  return { hotspots };
}

/**
 * 5. COLUMNA LUMBAR L1-L5 + SACRO + MÉDULA ESPINAL (con silueta lumbar de cristal)
 */
export function buildRealisticSpine(root, mats) {
  const { bodyGlassMat, boneMat, cartilageMat, organMat } = mats;
  const hotspots = [];

  addHumanTorsoShell(root, bodyGlassMat, { yOffset: -0.1, scaleY: 1.0 });

  const createReniformBody = (scale) => {
    const shape = new THREE.Shape();
    shape.moveTo(-0.3 * scale, -0.1 * scale);
    shape.bezierCurveTo(-0.4 * scale, 0.22 * scale, 0.4 * scale, 0.22 * scale, 0.3 * scale, -0.1 * scale);
    shape.bezierCurveTo(0.22 * scale, -0.26 * scale, 0.08 * scale, -0.15 * scale, 0, -0.14 * scale);
    shape.bezierCurveTo(-0.08 * scale, -0.15 * scale, -0.22 * scale, -0.26 * scale, -0.3 * scale, -0.1 * scale);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.23 * scale,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.025,
      bevelSegments: 4,
    });
    geo.rotateX(Math.PI / 2);
    geo.translate(0, 0.11 * scale, 0);
    return geo;
  };

  // Médula espinal y raíces nerviosas doradas dentro del canal raquídeo
  const cordMat = organMat(0xfde68a, 0x92400e, 0.9, 0.25);
  const cordCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.5, -0.22),
    new THREE.Vector3(0, 0.5, 0.02),
    new THREE.Vector3(0, -0.5, -0.02),
    new THREE.Vector3(0, -1.4, -0.32),
  ]);
  root.add(new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 28, 0.072, 12, false), cordMat));

  const labels = ['L1', 'L2', 'L3', 'L4', 'L5'];
  for (let i = 0; i < 5; i++) {
    const t = i / 4;
    const y = 1.28 - i * 0.46;
    const zLordosis = Math.sin(t * Math.PI * 0.95) * 0.28;
    const tiltX = (t - 0.45) * 0.3;
    const scale = 0.92 + t * 0.22;

    const vGroup = new THREE.Group();
    vGroup.position.set(0, y, zLordosis);
    vGroup.rotation.x = tiltX;

    const body = new THREE.Mesh(createReniformBody(scale), boneMat);
    body.userData = {
      hotspotId: `lumbar_${labels[i]}`,
      label: `Vértebra Lumbar ${labels[i]}`,
      detail: 'Altura cortical preservada · Muros anterior y posterior alineados',
    };
    vGroup.add(body);
    hotspots.push(body);

    [-1, 1].forEach((side) => {
      const pedicle = new THREE.Mesh(new THREE.CylinderGeometry(0.065 * scale, 0.07 * scale, 0.26 * scale, 12), boneMat);
      pedicle.rotation.x = Math.PI / 2;
      pedicle.position.set(side * 0.19 * scale, 0.03, -0.25 * scale);
      vGroup.add(pedicle);

      const tp = new THREE.Mesh(new THREE.CapsuleGeometry(0.044 * scale, 0.32 * scale, 6, 12), boneMat);
      tp.rotation.z = Math.PI / 2;
      tp.rotation.y = side * -0.2;
      tp.position.set(side * 0.42 * scale, 0.04, -0.28 * scale);
      vGroup.add(tp);
    });

    const spinous = new THREE.Mesh(new THREE.BoxGeometry(0.075 * scale, 0.17 * scale, 0.42 * scale), boneMat);
    spinous.position.set(0, -0.04, -0.58 * scale);
    spinous.rotation.x = 0.2;
    vGroup.add(spinous);

    const disc = new THREE.Mesh(createReniformBody(scale * 0.98), cartilageMat);
    disc.scale.set(1, 0.44, 1);
    disc.position.set(0, -0.23, 0);
    vGroup.add(disc);

    root.add(vGroup);
  }

  const sacrumShape = new THREE.Shape();
  sacrumShape.moveTo(-0.58, 0.38);
  sacrumShape.quadraticCurveTo(0, 0.48, 0.58, 0.38);
  sacrumShape.quadraticCurveTo(0.44, -0.14, 0.13, -0.58);
  sacrumShape.lineTo(0, -0.74);
  sacrumShape.lineTo(-0.13, -0.58);
  sacrumShape.quadraticCurveTo(-0.44, -0.14, -0.58, 0.38);
  const sacrum = new THREE.Mesh(
    new THREE.ExtrudeGeometry(sacrumShape, { depth: 0.22, bevelEnabled: true, bevelThickness: 0.045, bevelSize: 0.035 }),
    boneMat
  );
  sacrum.position.set(0, -1.35, -0.18);
  sacrum.rotation.x = 0.44;
  sacrum.userData = {
    hotspotId: 'sacrum',
    label: 'Sacro y Charnela Lumbosacra',
    detail: 'Articulación sacroilíaca simétrica · Sin espondilolistesis',
  };
  root.add(sacrum);
  hotspots.push(sacrum);

  return { hotspots };
}

/**
 * 6. ARTICULACIÓN DE RODILLA AP (con silueta de pierna, meniscos y ligamentos cruzados)
 */
export function buildRealisticKnee(root, mats) {
  const { bodyGlassMat, boneMat, cartilageMat, organMat } = mats;
  const hotspots = [];

  const legShell = buildSculptedLathe(
    [
      [0.64, -1.85],
      [0.72, -1.0],
      [0.7, -0.2],
      [0.74, 0.25],
      [0.84, 1.0],
      [0.94, 1.85],
    ],
    32,
    bodyGlassMat
  );
  root.add(legShell);

  const femurShaft = buildSculptedLathe(
    [
      [0.35, 0.22],
      [0.32, 0.45],
      [0.25, 0.72],
      [0.2, 1.05],
      [0.19, 1.55],
      [0.2, 1.85],
    ],
    32,
    boneMat
  );
  femurShaft.scale.set(1.12, 1, 0.88);
  root.add(femurShaft);

  [
    { x: -0.25, sx: 0.98, sy: 1.08, sz: 1.24 },
    { x: 0.24, sx: 0.92, sy: 1.0, sz: 1.18 },
  ].forEach((c, idx) => {
    const condyle = buildOrganicOrgan(
      0.29,
      24,
      22,
      (v) => {
        v.x *= c.sx;
        v.y *= c.sy;
        v.z *= c.sz;
      },
      boneMat
    );
    condyle.position.set(c.x, 0.27, -0.04);
    condyle.userData = {
      hotspotId: idx === 0 ? 'condyle_med' : 'condyle_lat',
      label: idx === 0 ? 'Cóndilo Femoral Medial' : 'Cóndilo Femoral Lateral',
      detail: 'Cortical ósea continua · Superficie articular íntegra',
    };
    root.add(condyle);
    if (idx === 0) hotspots.push(condyle);
  });

  const patella = buildOrganicOrgan(
    0.25,
    24,
    22,
    (v) => {
      v.x *= 1.06;
      v.y *= 1.14;
      v.z *= 0.52;
      if (v.y < 0) v.x *= 1 + v.y * 0.82;
    },
    boneMat
  );
  patella.position.set(0.02, 0.36, 0.44);
  patella.userData = {
    hotspotId: 'patella',
    label: 'Rótula (Centrada en Tróclea)',
    detail: 'Alineación femoropatelar normal · Sin signos de fractura',
  };
  root.add(patella);
  hotspots.push(patella);

  // Ligamentos cruzados ACL / PCL
  const ligMat = organMat(0xe2e8f0, 0x475569, 0.9, 0.2);
  const acl = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.34, 10), ligMat);
  acl.position.set(0.04, 0.04, 0.02);
  acl.rotation.z = -0.35;
  root.add(acl);

  [-1, 1].forEach((side) => {
    const meniscus = new THREE.Mesh(
      new THREE.TorusGeometry(0.23, 0.052, 12, 26, Math.PI * 1.45),
      cartilageMat
    );
    meniscus.rotation.x = Math.PI / 2;
    meniscus.rotation.z = side > 0 ? -Math.PI * 0.72 : Math.PI * 0.25;
    meniscus.position.set(side * 0.23, -0.06, -0.03);
    meniscus.userData = {
      hotspotId: 'interlinea',
      label: 'Interlínea Articular y Meniscos',
      detail: 'Espacio articular medial y lateral conservado · Espinas tibiales íntegras',
    };
    root.add(meniscus);
    if (side === -1) hotspots.push(meniscus);
  });

  const tibia = buildSculptedLathe(
    [
      [0.175, -1.85],
      [0.17, -1.3],
      [0.205, -0.82],
      [0.31, -0.45],
      [0.47, -0.22],
      [0.48, -0.14],
      [0.12, -0.13],
      [0.075, -0.07],
      [0.01, -0.12],
    ],
    34,
    boneMat
  );
  tibia.scale.set(1.16, 1, 0.82);
  root.add(tibia);

  const fibula = buildSculptedLathe(
    [
      [0.072, -1.85],
      [0.068, -1.1],
      [0.08, -0.58],
      [0.14, -0.42],
      [0.15, -0.3],
      [0.055, -0.22],
    ],
    22,
    boneMat
  );
  fibula.position.set(0.49, 0, -0.14);
  root.add(fibula);

  return { hotspots };
}

/**
 * 7. SENOS PARANASALES (Cráneo anatómico Waters + silueta cabeza + cavidades neumáticas)
 */
export function buildRealisticSinuses(root, mats) {
  const { bodyGlassMat, boneMat, organMat } = mats;
  const hotspots = [];

  // Silueta de cabeza y cuello translúcida
  const headShell = buildOrganicOrgan(
    1.26,
    32,
    28,
    (v) => {
      v.x *= 0.88;
      v.y *= 1.15;
      v.z *= 1.04;
    },
    bodyGlassMat
  );
  headShell.position.set(0, 0.16, 0.02);
  root.add(headShell);

  const cranium = buildOrganicOrgan(
    1.0,
    36,
    30,
    (v) => {
      v.x *= 0.88;
      v.y *= 1.05;
      v.z *= 1.06;
      if (v.z > 0.5 && v.y > -0.05 && v.y < 0.42 && Math.abs(v.x) > 0.13 && Math.abs(v.x) < 0.62) {
        v.z -= 0.2;
      }
    },
    boneMat
  );
  cranium.position.set(0, 0.34, -0.06);
  root.add(cranium);

  [-1, 1].forEach((side) => {
    const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.046, 12, 28), boneMat);
    orbit.scale.set(1.12, 0.92, 0.7);
    orbit.position.set(side * 0.36, 0.4, 0.82);
    orbit.rotation.y = side * 0.22;
    root.add(orbit);

    const zygoma = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.56, 0.2, 0.78),
      new THREE.Vector3(side * 0.84, 0.16, 0.38),
      new THREE.Vector3(side * 0.78, 0.18, -0.15),
    ]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(zygoma, 18, 0.052, 10, false), boneMat));
  });

  const septum = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.4, 0.34), boneMat);
  septum.position.set(0, 0.16, 0.78);
  root.add(septum);

  const jawCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.64, 0.08, 0.14),
    new THREE.Vector3(-0.54, -0.58, 0.42),
    new THREE.Vector3(0, -0.78, 0.8),
    new THREE.Vector3(0.54, -0.58, 0.42),
    new THREE.Vector3(0.64, 0.08, 0.14),
  ]);
  root.add(new THREE.Mesh(new THREE.TubeGeometry(jawCurve, 32, 0.105, 14, false), boneMat));

  const sinusMat = organMat(0x14b8a6, 0x0f766e, 0.82, 0.4);
  [-1, 1].forEach((side, idx) => {
    const frontal = buildOrganicOrgan(
      0.2,
      20,
      18,
      (v) => {
        v.x *= 1.1;
        v.y *= 1.24;
        v.z *= 0.5;
        v.y += Math.sin(v.x * 16) * 0.026;
      },
      sinusMat
    );
    frontal.position.set(side * 0.23, 0.78, 0.8);
    frontal.userData = {
      hotspotId: `frontal_${idx}`,
      label: idx === 0 ? 'Seno Frontal Derecho' : 'Seno Frontal Izquierdo',
      detail: 'Neumatización simétrica festoneada · Sin niveles hidroaéreos',
    };
    root.add(frontal);
    if (idx === 0) hotspots.push(frontal);

    const maxil = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.4, 4), sinusMat);
    maxil.rotation.z = side * -0.18;
    maxil.rotation.x = Math.PI;
    maxil.position.set(side * 0.34, -0.02, 0.7);
    maxil.userData = {
      hotspotId: `maxilar_${idx}`,
      label: idx === 0 ? 'Seno Maxilar Derecho (Antro)' : 'Seno Maxilar Izquierdo (Antro)',
      detail: 'Transparencia aérea bilateral · Paredes óseas nítidas',
    };
    root.add(maxil);
    if (idx === 1) hotspots.push(maxil);
  });

  return { hotspots };
}

/**
 * 8. ABDOMEN SIMPLE KUB (Pelvis ósea completa + psoas + marco cólico + silueta torso)
 */
export function buildRealisticAbdomenKub(root, mats) {
  const { bodyGlassMat, boneMat, organMat } = mats;
  const hotspots = [];

  addHumanTorsoShell(root, bodyGlassMat, { yOffset: -0.18, scaleY: 1.02 });

  for (let i = 0; i < 5; i++) {
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.17 + i * 0.012, 0.18 + i * 0.012, 0.21, 18), boneMat);
    v.position.set(0, 1.24 - i * 0.3, -0.34);
    root.add(v);
  }

  const sacrum = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.62, 6), boneMat);
  sacrum.rotation.x = Math.PI;
  sacrum.scale.set(1.1, 1, 0.45);
  sacrum.position.set(0, -0.44, -0.34);
  root.add(sacrum);

  [-1, 1].forEach((side, idx) => {
    const iliacShape = new THREE.Shape();
    iliacShape.moveTo(0, 0);
    iliacShape.bezierCurveTo(side * 0.24, 0.48, side * 0.88, 0.44, side * 0.96, 0.05);
    iliacShape.bezierCurveTo(side * 0.9, -0.4, side * 0.64, -0.74, side * 0.46, -0.88);
    iliacShape.bezierCurveTo(side * 0.2, -0.8, side * 0.12, -0.4, 0, 0);
    const iliac = new THREE.Mesh(
      new THREE.ExtrudeGeometry(iliacShape, { depth: 0.085, bevelEnabled: true, bevelThickness: 0.028, bevelSize: 0.022 }),
      boneMat
    );
    iliac.position.set(side * 0.18, -0.22, -0.26);
    iliac.rotation.y = side * -0.46;
    iliac.userData = {
      hotspotId: 'pelvis',
      label: 'Anillo Pélvico y Alas Ilíacas',
      detail: 'Cintura pélvica íntegra · Articulaciones coxofemorales congruentes',
    };
    root.add(iliac);
    if (idx === 0) hotspots.push(iliac);

    const pubis = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.68, -0.84, -0.02),
      new THREE.Vector3(side * 0.4, -1.04, 0.22),
      new THREE.Vector3(side * 0.04, -1.0, 0.26),
    ]);
    root.add(new THREE.Mesh(new THREE.TubeGeometry(pubis, 18, 0.064, 10, false), boneMat));

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 18), boneMat);
    head.position.set(side * 0.72, -0.92, 0.02);
    root.add(head);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.12, 0.32, 14), boneMat);
    neck.position.set(side * 0.88, -1.08, 0);
    neck.rotation.z = side * 0.78;
    root.add(neck);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.115, 0.62, 16), boneMat);
    shaft.position.set(side * 1.0, -1.45, 0);
    root.add(shaft);

    const psoas = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.11, 1.28, 8, 14),
      organMat(0x9f3b3b, 0x451212, 0.52, 0.2)
    );
    psoas.position.set(side * 0.36, 0.34, -0.2);
    psoas.rotation.z = side * 0.16;
    root.add(psoas);
  });

  const colonCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.74, -0.4, 0.16),
    new THREE.Vector3(-0.8, 0.52, 0.14),
    new THREE.Vector3(-0.34, 0.74, 0.26),
    new THREE.Vector3(0.36, 0.8, 0.24),
    new THREE.Vector3(0.8, 0.58, 0.12),
    new THREE.Vector3(0.72, -0.34, 0.14),
    new THREE.Vector3(0.26, -0.66, 0.08),
    new THREE.Vector3(0, -0.84, -0.05),
  ]);
  const colonMat = organMat(0xc98a7c, 0x6b3b30, 0.76, 0.32);
  for (let i = 0; i < 24; i++) {
    const pt = colonCurve.getPointAt(i / 23);
    const haustra = new THREE.Mesh(new THREE.SphereGeometry(0.138, 14, 14), colonMat);
    haustra.scale.set(1.15, 0.9, 0.94);
    haustra.position.copy(pt);
    haustra.userData = {
      hotspotId: 'colon',
      label: 'Marco Cólico Haustrado',
      detail: 'Distribución fisiológica de gas intestinal · Sin niveles hidroaéreos patológicos',
    };
    root.add(haustra);
    if (i === 10) hotspots.push(haustra);
  }

  return { hotspots };
}

/**
 * 9. DOPPLER VASCULAR 3D (Cordón umbilical helicoidal con 2 arterias + 1 vena y onda espectral 3D)
 */
/**
 * Construye un tubo vascular con radio variable para mostrar vasoconstricción luminal focal real.
 */
function buildVariableRadiusVessel(curve, tubularSegments, baseRadius, radialSegments, radiusFn) {
  const frames = curve.computeFrenetFrames(tubularSegments, false);
  const positions = [];
  const indices = [];
  const p = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i <= tubularSegments; i++) {
    const u = i / tubularSegments;
    curve.getPointAt(u, p);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    const r = radiusFn(u, baseRadius);

    for (let j = 0; j <= radialSegments; j++) {
      const v = (j / radialSegments) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      n.x = cos * N.x + sin * B.x;
      n.y = cos * N.y + sin * B.y;
      n.z = cos * N.z + sin * B.z;
      n.normalize();
      positions.push(p.x + r * n.x, p.y + r * n.y, p.z + r * n.z);
    }
  }

  const stride = radialSegments + 1;
  for (let i = 1; i <= tubularSegments; i++) {
    for (let j = 1; j <= radialSegments; j++) {
      const a = stride * (i - 1) + (j - 1);
      const b = stride * i + (j - 1);
      const c = stride * i + j;
      const d = stride * (i - 1) + j;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildRealisticDoppler(root, { vps = 52, vfd = 21, ir = 0.6, pathology = null }) {
  const hotspots = [];
  const pulses = [];
  const effectiveIr = Number(pathology?.ir ?? ir) || 0.6;
  const highRes = effectiveIr >= 0.75 || Boolean(pathology?.has_vasoconstriction || pathology?.has_aedf_redf);
  const hasReversal = effectiveIr >= 0.82 || Boolean(pathology?.has_aedf_redf) || Number(vfd) <= 0;

  const makeHelixCurve = (phase, radius, turns = 2.2) => {
    const pts = [];
    for (let i = 0; i <= 44; i++) {
      const u = i / 44;
      const x = -2.0 + u * 4.0;
      const a = u * Math.PI * 2 * turns + phase;
      pts.push(new THREE.Vector3(x, Math.sin(a) * radius + 0.34, Math.cos(a) * radius));
    }
    return new THREE.CatmullRomCurve3(pts);
  };

  const arteryCurve1 = makeHelixCurve(0, 0.28);
  const arteryCurve2 = makeHelixCurve(Math.PI, 0.28);
  const veinCurve = makeHelixCurve(Math.PI * 0.5, 0.08, 1.2);

  // Vaina de gelatina de Wharton translúcida
  const sheathCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-2.05, 0.34, 0),
    new THREE.Vector3(0, 0.34, 0),
    new THREE.Vector3(2.05, 0.34, 0),
  ]);
  root.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(sheathCurve, 32, 0.56, 24, false),
      createXrayFresnelMaterial({ edgeColor: 0xfda4af, coreColor: 0x1e1b2e, opacity: 0.2, power: 2.5 })
    )
  );

  const arteryWallMat = createXrayFresnelMaterial({
    edgeColor: highRes ? 0xfb7185 : 0xf43f5e,
    coreColor: highRes ? 0x7f1d1d : 0x4c0519,
    opacity: highRes ? 0.58 : 0.48,
    power: 1.85,
  });
  const veinWallMat = createXrayFresnelMaterial({
    edgeColor: 0x38bdf8,
    coreColor: 0x0c4a6e,
    opacity: 0.48,
    power: 1.9,
  });

  // Vasoconstricción luminal focal (~44% reducción de calibre en el segmento central cuando IR >= 0.75!)
  const radiusProfile = (u, base) => {
    if (!highRes) return base;
    const pinch = Math.exp(-Math.pow((u - 0.5) / 0.14, 2));
    return base * (1 - pinch * 0.46);
  };

  const aRad = highRes ? 0.125 : 0.138;
  const art1 = new THREE.Mesh(buildVariableRadiusVessel(arteryCurve1, 72, aRad, 18, radiusProfile), arteryWallMat);
  art1.userData = {
    hotspotId: 'umbilical_artery',
    label: highRes
      ? `Arteria Umbilical · Vasoconstricción Focal (IR ${effectiveIr.toFixed(2)})`
      : 'Arterias Umbilicales (Flujo Pulsátil Conservado)',
    detail: highRes
      ? `Alta impedancia distal con mosaico turbulento y flujo telediastólico ${hasReversal ? 'ausente/reverso (AEDF/REDF)' : 'reducido'}.`
      : `VPS ${vps} cm/s · VFD ${vfd} cm/s · IR ${effectiveIr.toFixed(2)}`,
  };
  root.add(art1);
  hotspots.push(art1);
  root.add(new THREE.Mesh(buildVariableRadiusVessel(arteryCurve2, 72, aRad, 18, radiusProfile), arteryWallMat));

  const vein = new THREE.Mesh(new THREE.TubeGeometry(veinCurve, 56, 0.185, 18, false), veinWallMat);
  vein.userData = {
    hotspotId: 'umbilical_vein',
    label: 'Vena Umbilical Central (Flujo Venoso Azul)',
    detail: 'Retorno venoso central continuo.',
  };
  root.add(vein);
  hotspots.push(vein);

  // Collar de vasoconstricción y turbulencia focal en el centro del vaso cuando hay alta resistencia
  if (highRes) {
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.022, 12, 36),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.9 })
    );
    collar.rotation.y = Math.PI / 2;
    collar.position.set(0, 0.34, 0);
    collar.userData = {
      hotspotId: 'doppler_stenosis',
      label: 'Zona de Vasoconstricción Luminal y Aliasing Turbulento',
      detail: `IR ${effectiveIr.toFixed(2)} patológico con alta impedancia placentaria y flujo telediastólico ${hasReversal ? 'ausente/reverso' : 'muy disminuido'}.`,
    };
    root.add(collar);
    hotspots.push(collar);
    pulses.push(collar);
  }

  const flowParticles = [];
  const geo = new THREE.CapsuleGeometry(0.026, 0.088, 4, 8);
  geo.rotateZ(Math.PI / 2);
  const redMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
  const amberMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
  const cyanMosaicMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee });
  const blueMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

  const particleCount = highRes ? 190 : 150;
  for (let i = 0; i < particleCount; i++) {
    const ch = i % 3;
    const isVein = ch === 2;
    const curve = ch === 0 ? arteryCurve1 : ch === 1 ? arteryCurve2 : veinCurve;
    // En alta resistencia, agregar mosaico turbulento multicolor (rojo/amarillo/cian) dentro de la arteria
    const mat = isVein
      ? blueMat
      : highRes && i % 4 === 0
      ? amberMat
      : highRes && i % 7 === 0
      ? cyanMosaicMat
      : redMat;
    const mesh = new THREE.Mesh(geo, mat);
    root.add(mesh);
    flowParticles.push({
      mesh,
      curve,
      t: Math.random(),
      dir: isVein ? -1 : 1,
      speed: (isVein ? 0.15 : highRes ? 0.32 : 0.24) * Math.max(0.55, Math.min(2.1, (Number(vps) || 45) / 48)),
      pulsatile: !isVein,
      hasReversal: !isVein && hasReversal,
    });
  }

  // Línea base de velocidad 0 cm/s para el espectro Doppler 3D
  const baseLineY = -0.92;
  root.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-2.05, baseLineY, 0.2),
        new THREE.Vector3(2.05, baseLineY, 0.2),
      ]),
      new THREE.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.55 })
    )
  );

  // Curva espectral Doppler 3D: picos sistólicos estrechos + caída bajo la línea base (REDF) cuando IR >= 0.82!
  const wavePts = [];
  for (let i = 0; i < 120; i++) {
    const u = i / 119;
    const x = -2.0 + u * 4.0;
    const phase = (u * 3.8) % 1;
    let yOffset = 0;
    if (hasReversal) {
      // Pico sistólico estrecho alto + caída abrupta y reflujo telediastólico negativo bajo línea base (REDF)
      const sys = Math.exp(-Math.pow((phase - 0.14) / 0.055, 2)) * 0.68;
      const rev = phase > 0.32 && phase < 0.88 ? -Math.sin(((phase - 0.32) / 0.56) * Math.PI) * 0.24 : 0;
      yOffset = sys + rev;
    } else {
      const sys = Math.exp(-Math.pow((phase - 0.18) / 0.09, 2)) * 0.6;
      const dias = Math.max(0.05, (1 - Math.min(0.92, effectiveIr)) * 0.42) * (1 - phase * 0.45);
      yOffset = sys + dias;
    }
    wavePts.push(new THREE.Vector3(x, baseLineY + yOffset, 0.2));
  }
  root.add(
    new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(wavePts),
      new THREE.LineBasicMaterial({ color: hasReversal ? 0xfb7185 : 0x5eead4, transparent: true, opacity: 0.95 })
    )
  );

  return { hotspots, pulses, flowParticles, highRes, hasReversal };
}

/**
 * 10. HÚMERO / HOMBRO y TOBILLO (Modelos traumatológicos con soporte de fractura IA)
 */
export function buildRealisticHumerus(root, mats, { pathology = null } = {}) {
  const { bodyGlassMat, boneMat } = mats;
  const hotspots = [];
  const pulses = [];
  const hasFracture = pathology?.pathology_type === 'fracture' || Boolean(pathology?.has_pathology);

  const armShell = buildSculptedLathe(
    [
      [0.48, -1.55],
      [0.54, -0.5],
      [0.6, 0.5],
      [0.72, 1.35],
    ],
    28,
    bodyGlassMat
  );
  root.add(armShell);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 24), boneMat);
  head.position.set(0.16, 1.25, 0);
  root.add(head);

  root.add(
    buildSculptedLathe(
      [
        [0.16, 0.05],
        [0.18, 0.65],
        [0.28, 1.08],
      ],
      24,
      boneMat
    )
  );

  const shaftBot = buildSculptedLathe(
    [
      [0.26, -1.45],
      [0.17, -1.0],
      [0.16, -0.02],
    ],
    24,
    boneMat
  );
  if (hasFracture) {
    shaftBot.position.set(0.14, -0.06, 0.04);
    shaftBot.rotation.z = -0.2;
    const fxRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.25, 0.02, 10, 32),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.92 })
    );
    fxRing.rotation.x = Math.PI / 2;
    root.add(fxRing);
    pulses.push(fxRing);
  }
  shaftBot.userData = {
    hotspotId: 'humerus',
    label: hasFracture ? pathology?.title || 'Fractura Diafisaria de Húmero' : 'Húmero y Articulación Glenohumeral',
    detail: pathology?.clinical_summary || 'Evaluar cortical diafisaria y cabeza humeral.',
  };
  root.add(shaftBot);
  hotspots.push(shaftBot);

  return { hotspots, pulses };
}

export function buildRealisticAnkle(root, mats, { pathology = null } = {}) {
  const { bodyGlassMat, boneMat, cartilageMat } = mats;
  const hotspots = [];
  const pulses = [];
  const hasFracture = pathology?.pathology_type === 'fracture' || Boolean(pathology?.has_pathology);

  const ankleShell = buildSculptedLathe(
    [
      [0.52, -0.95],
      [0.44, -0.2],
      [0.48, 0.55],
      [0.6, 1.45],
    ],
    28,
    bodyGlassMat
  );
  root.add(ankleShell);

  root.add(
    buildSculptedLathe(
      [
        [0.28, -0.2],
        [0.2, 0.45],
        [0.19, 1.45],
      ],
      24,
      boneMat
    )
  );

  const fibula = buildSculptedLathe(
    [
      [0.12, -0.35],
      [0.085, 0.3],
      [0.08, 1.45],
    ],
    18,
    boneMat
  );
  fibula.position.set(0.36, 0, -0.06);
  if (hasFracture) {
    fibula.rotation.z = -0.14;
    const fxRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.02, 10, 28),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.92 })
    );
    fxRing.position.set(0.36, -0.12, -0.06);
    root.add(fxRing);
    pulses.push(fxRing);
  }
  root.add(fibula);

  const talus = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 20), cartilageMat);
  talus.scale.set(1.15, 0.72, 1.25);
  talus.position.set(0.04, -0.48, 0.08);
  talus.userData = {
    hotspotId: 'ankle',
    label: hasFracture ? pathology?.title || 'Fractura Maleolar / Tobillo' : 'Mortaja Tibioastragalina',
    detail: pathology?.clinical_summary || 'Congruencia articular y maléolos medial/lateral.',
  };
  root.add(talus);
  hotspots.push(talus);

  const calcaneus = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.55, 8, 16), boneMat);
  calcaneus.rotation.x = Math.PI / 2;
  calcaneus.position.set(0.04, -0.82, -0.18);
  root.add(calcaneus);

  return { hotspots, pulses };
}
