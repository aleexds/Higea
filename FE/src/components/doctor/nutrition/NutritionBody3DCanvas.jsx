import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Loader2, RotateCcw } from 'lucide-react';

/**
 * Interpolación cúbica suave (Catmull-Rom con protección contra sobreimpulso / Fritsch-Carlson)
 * evaluada EXACTAMENTE en la coordenada real `y` (NO por índice de slice).
 */
function evalSlicePropAtY(slices, key, y, defVal = 0) {
  const n = slices.length;
  if (n === 0) return defVal;
  if (y <= slices[0].y) return slices[0][key] ?? defVal;
  if (y >= slices[n - 1].y) return slices[n - 1][key] ?? defVal;

  let i = 0;
  while (i < n - 2 && y > slices[i + 1].y) i++;

  const y0 = slices[i].y;
  const y1 = slices[i + 1].y;
  const h = Math.max(1e-6, y1 - y0);
  const t = (y - y0) / h;

  const v0 = slices[i][key] ?? defVal;
  const v1 = slices[i + 1][key] ?? defVal;

  // Pendientes monótonas suaves para evitar abultamientos artificiales entre cortes
  const slope = (idx) => {
    if (idx <= 0) return ((slices[1][key] ?? defVal) - (slices[0][key] ?? defVal)) / Math.max(1e-6, slices[1].y - slices[0].y);
    if (idx >= n - 1) return ((slices[n - 1][key] ?? defVal) - (slices[n - 2][key] ?? defVal)) / Math.max(1e-6, slices[n - 1].y - slices[n - 2].y);
    const dL = ((slices[idx][key] ?? defVal) - (slices[idx - 1][key] ?? defVal)) / Math.max(1e-6, slices[idx].y - slices[idx - 1].y);
    const dR = ((slices[idx + 1][key] ?? defVal) - (slices[idx][key] ?? defVal)) / Math.max(1e-6, slices[idx + 1].y - slices[idx].y);
    if (dL * dR <= 0) return 0;
    return (2 * dL * dR) / (dL + dR);
  };

  const m0 = slope(i) * h;
  const m1 = slope(i + 1) * h;
  const t2 = t * t;
  const t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * v0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * v1 + (t3 - t2) * m1;
}

/**
 * Construye una malla anatómica esculpida cerrada usando interpolación exacta por altura real `y`
 * y guarda metadatos de deformación por vértice para morphing fluido a 60 FPS.
 */
function createMorphableAnatomicalLoft(slices, radialSegs = 36, verticalSamples = 32, capEnds = true) {
  const yMin = slices[0].y;
  const yMax = slices[slices.length - 1].y;

  const positions = [];
  const uvs = [];
  const indices = [];
  const meta = []; // { cx, cz, y, px, pz, u, cosT, sinT, isCap }

  for (let iy = 0; iy <= verticalSamples; iy++) {
    const u = iy / verticalSamples;
    const y = yMin + (yMax - yMin) * u;
    const rx = Math.max(0.002, evalSlicePropAtY(slices, 'rx', y, 0.06));
    const rz = Math.max(0.002, evalSlicePropAtY(slices, 'rz', y, 0.06));
    const cx = evalSlicePropAtY(slices, 'cx', y, 0);
    const cz = evalSlicePropAtY(slices, 'cz', y, 0);
    const chest = evalSlicePropAtY(slices, 'chest', y, 0);
    const back = evalSlicePropAtY(slices, 'back', y, 0);

    for (let ir = 0; ir <= radialSegs; ir++) {
      const v = ir / radialSegs;
      const theta = v * Math.PI * 2;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      let px = cosT * rx;
      let pz = sinT * rz;

      if (chest > 0 && sinT > 0) {
        const pecLobes = Math.pow(Math.sin(Math.min(1, Math.abs(cosT)) * Math.PI), 1.35);
        pz += chest * sinT * (0.42 + 0.58 * pecLobes);
      }
      if (back > 0 && sinT < 0) {
        const spineGroove = Math.exp(-Math.pow(cosT / 0.25, 2));
        pz += back * Math.abs(sinT) * spineGroove;
      }

      positions.push(cx + px, y, cz + pz);
      uvs.push(v, u);
      meta.push({ cx, cz, y, px, pz, u, cosT, sinT, isCap: false });
    }
  }

  const stride = radialSegs + 1;
  for (let iy = 0; iy < verticalSamples; iy++) {
    for (let ir = 0; ir < radialSegs; ir++) {
      const a = iy * stride + ir;
      const b = a + 1;
      const c = (iy + 1) * stride + ir;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  if (capEnds) {
    const botCenterIdx = positions.length / 3;
    const bx = evalSlicePropAtY(slices, 'cx', yMin, 0);
    const bz = evalSlicePropAtY(slices, 'cz', yMin, 0);
    positions.push(bx, yMin, bz);
    uvs.push(0.5, 0);
    meta.push({ cx: bx, cz: bz, y: yMin, px: 0, pz: 0, u: 0, cosT: 0, sinT: 0, isCap: true });
    for (let ir = 0; ir < radialSegs; ir++) {
      indices.push(botCenterIdx, ir, ir + 1);
    }
    const topRingStart = verticalSamples * stride;
    const topCenterIdx = positions.length / 3;
    const tx = evalSlicePropAtY(slices, 'cx', yMax, 0);
    const tz = evalSlicePropAtY(slices, 'cz', yMax, 0);
    positions.push(tx, yMax, tz);
    uvs.push(0.5, 1);
    meta.push({ cx: tx, cz: tz, y: yMax, px: 0, pz: 0, u: 1, cosT: 0, sinT: 0, isCap: true });
    for (let ir = 0; ir < radialSegs; ir++) {
      indices.push(topCenterIdx, topRingStart + ir + 1, topRingStart + ir);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.userData.morphMeta = meta;
  return geo;
}

function addSeamlessHoloMesh(parent, geometry, depthMat, holoMat) {
  const depthMesh = new THREE.Mesh(geometry, depthMat);
  depthMesh.renderOrder = 1;
  const visMesh = new THREE.Mesh(geometry, holoMat);
  visMesh.renderOrder = 2;
  parent.add(depthMesh, visMesh);
  return { depthMesh, visMesh };
}

/**
 * Shaders oficiales Higea de piel de cristal esculpido (idénticos al modelo de Fisioterapia)
 * con tintado metabólico suave según la capa visual activa (Visceral / Músculo / Agua).
 */
function createHigeaNutritionHoloShaders() {
  const uniforms = {
    uTime: { value: 0 },
    uBlink: { value: 0 },
    uLayerMode: { value: 0 }, // 0 = Visceral, 1 = Músculo, 2 = Hidratación
    uWaterHeight: { value: 0.95 },
  };

  const bodyVertexShader = `
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;
    void main() {
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorldPos = worldPos.xyz;
      vNormal = normalize(mat3(modelMatrix) * normal);
      vViewDir = normalize(cameraPosition - worldPos.xyz);
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `;

  const headVertexShader = `
    uniform float uBlink;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;
    void main() {
      vec3 pos = position;
      vec3 norm = normal;

      float dxR = (pos.x - 0.0305) / 0.017;
      float dxL = (pos.x + 0.0305) / 0.017;
      float eyeXMask = exp(-dxR * dxR) + exp(-dxL * dxL);
      float frontEyeMask = smoothstep(0.088, 0.104, pos.z);
      float upperLidY = (pos.y - 1.734) / 0.0085;
      float upperLidMask = eyeXMask * exp(-upperLidY * upperLidY) * frontEyeMask;

      pos.y -= upperLidMask * uBlink * 0.0145;
      pos.z += upperLidMask * uBlink * 0.0032;
      norm = normalize(norm + vec3(0.0, upperLidMask * uBlink * 0.25, 0.0));

      vec4 worldPos = modelMatrix * vec4(pos, 1.0);
      vWorldPos = worldPos.xyz;
      vNormal = normalize(mat3(modelMatrix) * norm);
      vViewDir = normalize(cameraPosition - worldPos.xyz);
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `;

  const sharedFragmentShader = `
    uniform float uTime;
    uniform float uLayerMode;
    uniform float uWaterHeight;
    varying vec3 vNormal;
    varying vec3 vViewDir;
    varying vec3 vWorldPos;

    void main() {
      vec3 N = normalize(vNormal);
      vec3 V = normalize(vViewDir);

      float ndv = clamp(dot(N, V), 0.0, 1.0);
      float fresnel = pow(1.0 - ndv, 2.05);
      float sharpRim = pow(1.0 - ndv, 4.0);

      vec3 L1 = normalize(vec3(0.46, 0.68, 0.84));
      vec3 L2 = normalize(vec3(-0.78, 0.26, 0.44));
      vec3 L3 = normalize(vec3(0.0, 0.45, -0.92));

      float diff1 = max(dot(N, L1), 0.0);
      float diff2 = max(dot(N, L2), 0.0);
      float wrap1 = clamp((dot(N, L1) + 0.36) / 1.36, 0.0, 1.0);
      float backTrans = pow(clamp(dot(-V, L3) * 0.5 + 0.5, 0.0, 1.0), 2.0) * fresnel;

      vec3 H1 = normalize(L1 + V);
      vec3 H2 = normalize(L2 + V);
      vec3 H3 = normalize(L3 + V);

      float specSoft = pow(max(dot(N, H1), 0.0), 18.0) * 0.32;
      float specCrisp = pow(max(dot(N, H1), 0.0), 105.0) * 0.92;
      float specFill = pow(max(dot(N, H2), 0.0), 36.0) * 0.34;
      float specRim = pow(max(dot(N, H3), 0.0), 28.0) * 0.46;

      float scanFine = 0.5 + 0.5 * sin(vWorldPos.y * 135.0 - uTime * 2.0);
      float scanSweep = exp(-pow((fract(vWorldPos.y * 0.45 - uTime * 0.14) - 0.5) * 9.0, 2.0));

      vec3 shadowTeal = vec3(0.035, 0.35, 0.38);
      vec3 midTeal = vec3(0.078, 0.62, 0.58);
      vec3 crystalSkin = vec3(0.60, 0.91, 0.89);
      vec3 highlightIce = vec3(0.93, 0.99, 0.99);
      vec3 pureWhite = vec3(1.0, 1.0, 1.0);

      vec3 col = mix(shadowTeal, midTeal, smoothstep(0.05, 0.64, wrap1));
      col = mix(col, crystalSkin, smoothstep(0.32, 0.94, diff1 * 0.84 + diff2 * 0.28));
      col = mix(col, vec3(0.045, 0.54, 0.51), fresnel * 0.66);
      col += vec3(0.18, 0.78, 0.72) * backTrans * 0.40;

      // Modo Músculo: acento atlético cian-esmeralda
      if (uLayerMode > 0.5 && uLayerMode < 1.5) {
        col = mix(col, vec3(0.06, 0.74, 0.84), 0.22 + fresnel * 0.18);
      }
      // Modo Agua: línea de nivel hídrico corporal luminosa
      if (uLayerMode > 1.5) {
        float wave = sin(vWorldPos.x * 16.0 + uTime * 3.0) * 0.015;
        float belowWater = 1.0 - smoothstep(uWaterHeight + wave - 0.03, uWaterHeight + wave + 0.03, vWorldPos.y);
        col = mix(col, vec3(0.12, 0.68, 0.96), belowWater * 0.48);
      }

      col += highlightIce * (specSoft + specFill * 0.65);
      col += pureWhite * specCrisp;
      col += vec3(0.64, 0.98, 0.94) * (sharpRim * 0.54 + specRim * 0.55 + scanSweep * 0.15 + scanFine * 0.022);

      float alpha = clamp(0.84 + fresnel * 0.13 + specCrisp * 0.12, 0.82, 0.97);
      gl_FragColor = vec4(col, alpha);
    }
  `;

  const depthFrag = `void main() { gl_FragColor = vec4(0.0); }`;

  const bodyDepthMat = new THREE.ShaderMaterial({
    uniforms,
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    side: THREE.FrontSide,
    vertexShader: bodyVertexShader,
    fragmentShader: depthFrag,
  });

  const bodyHoloMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    side: THREE.FrontSide,
    vertexShader: bodyVertexShader,
    fragmentShader: sharedFragmentShader,
  });

  const headDepthMat = new THREE.ShaderMaterial({
    uniforms,
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    side: THREE.FrontSide,
    vertexShader: headVertexShader,
    fragmentShader: depthFrag,
  });

  const headHoloMat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    side: THREE.FrontSide,
    vertexShader: headVertexShader,
    fragmentShader: sharedFragmentShader,
  });

  const eyeMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.FrontSide,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        vec3 L1 = normalize(vec3(0.46, 0.68, 0.84));
        vec3 H1 = normalize(L1 + V);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.0);
        float irisRing = smoothstep(0.76, 0.96, ndv);
        float catchlight = pow(max(dot(N, H1), 0.0), 120.0) * 1.1;

        vec3 scleraCrystal = vec3(0.68, 0.94, 0.92);
        vec3 irisTurquoise = vec3(0.24, 0.78, 0.74);
        vec3 rimTeal = vec3(0.08, 0.62, 0.58);

        vec3 col = mix(scleraCrystal, irisTurquoise, irisRing * 0.65);
        col = mix(col, rimTeal, fresnel * 0.55);
        col += vec3(1.0) * catchlight;
        gl_FragColor = vec4(col, 0.92);
      }
    `,
  });

  return { uniforms, bodyDepthMat, bodyHoloMat, headDepthMat, headHoloMat, eyeMat };
}

function buildSymmetricHand(parent, sideName, depthMat, holoMat) {
  const anteriorSign = sideName === 'Right' ? 1 : -1;
  const palmGeo = createMorphableAnatomicalLoft(
    [
      { y: -0.008, rx: 0.029, rz: 0.017 },
      { y: 0.03, rx: 0.039, rz: 0.017 },
      { y: 0.07, rx: 0.041, rz: 0.015 },
      { y: 0.092, rx: 0.037, rz: 0.012 },
    ],
    20,
    12,
    true
  );
  addSeamlessHoloMesh(parent, palmGeo, depthMat, holoMat);

  const fingerSpecs = [
    { x: anteriorSign * 0.026, len: 0.068, r: 0.0084 },
    { x: anteriorSign * 0.008, len: 0.076, r: 0.0087 },
    { x: -anteriorSign * 0.01, len: 0.07, r: 0.0083 },
    { x: -anteriorSign * 0.027, len: 0.056, r: 0.0074 },
  ];
  fingerSpecs.forEach((f) => {
    const fGeo = new THREE.CapsuleGeometry(f.r, f.len - f.r * 2, 6, 12);
    const holder = new THREE.Group();
    holder.position.set(f.x, 0.088 + f.len * 0.44, 0.005);
    holder.rotation.x = 0.06;
    addSeamlessHoloMesh(holder, fGeo, depthMat, holoMat);
    parent.add(holder);
  });

  const thumbGeo = new THREE.CapsuleGeometry(0.0095, 0.04, 6, 12);
  const thumbHolder = new THREE.Group();
  thumbHolder.position.set(anteriorSign * 0.042, 0.048, 0.012);
  thumbHolder.rotation.z = -anteriorSign * 0.56;
  thumbHolder.rotation.x = 0.14;
  addSeamlessHoloMesh(thumbHolder, thumbGeo, depthMat, holoMat);
  parent.add(thumbHolder);
}

function buildExactBareFoot(footBone, toeBone, depthMat, holoMat) {
  if (footBone) {
    const heelGeo = new THREE.SphereGeometry(0.038, 18, 16);
    heelGeo.scale(0.92, 1.05, 1.15);
    const heelHolder = new THREE.Group();
    heelHolder.position.set(0, 0.015, -0.02);
    addSeamlessHoloMesh(heelHolder, heelGeo, depthMat, holoMat);
    footBone.add(heelHolder);

    const instepGeo = createMorphableAnatomicalLoft(
      [
        { y: -0.01, rx: 0.036, rz: 0.036, cz: -0.008 },
        { y: 0.055, rx: 0.038, rz: 0.036, cz: 0.004 },
        { y: 0.125, rx: 0.042, rz: 0.027, cz: 0.006 },
        { y: 0.155, rx: 0.043, rz: 0.022, cz: 0.004 },
      ],
      22,
      14,
      true
    );
    addSeamlessHoloMesh(footBone, instepGeo, depthMat, holoMat);
  }

  if (toeBone) {
    const forefootGeo = createMorphableAnatomicalLoft(
      [
        { y: -0.015, rx: 0.043, rz: 0.021, cz: -0.008 },
        { y: 0.035, rx: 0.044, rz: 0.018, cz: -0.014 },
        { y: 0.075, rx: 0.04, rz: 0.015, cz: -0.016 },
        { y: 0.095, rx: 0.028, rz: 0.011, cz: -0.017 },
      ],
      22,
      12,
      true
    );
    addSeamlessHoloMesh(toeBone, forefootGeo, depthMat, holoMat);
  }
}

/**
 * Estadiómetro clínico 3D (regla de altura 140 cm – 200 cm) colocado discretamente detrás del holograma
 * para que los cambios de estatura sean visualmente exactos e inmediatos.
 */
function createStadiometerRuler() {
  const group = new THREE.Group();
  group.position.set(-0.56, 0, -0.22);

  // Poste vertical principal (0 a 2.05 m)
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 2.05, 10),
    new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.42 })
  );
  post.position.y = 1.025;
  group.add(post);

  // Marcas horizontales cada 10 cm (de 0.20 m a 2.00 m)
  for (let cm = 20; cm <= 200; cm += 10) {
    const y = cm / 100;
    const isMajor = cm % 20 === 0;
    const tickLen = isMajor ? 0.08 : 0.04;
    const tick = new THREE.Mesh(
      new THREE.BoxGeometry(tickLen, 0.004, 0.004),
      new THREE.MeshBasicMaterial({
        color: isMajor ? 0x5eead4 : 0x14b8a6,
        transparent: true,
        opacity: isMajor ? 0.65 : 0.32,
      })
    );
    tick.position.set(tickLen / 2, y, 0);
    group.add(tick);
  }

  // Línea láser horizontal de estatura actual del paciente
  const laserLine = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.004, 0.004),
    new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.78 })
  );
  laserLine.position.set(0.31, 1.72, 0.11);
  group.add(laserLine);

  return { group, laserLine };
}

/**
 * Aplica deformación anatómica paramétrica a cualquier geometría creada con `createMorphableAnatomicalLoft`.
 */
function applyVertexMorph(geo, deformFn) {
  if (!geo || !geo.userData?.morphMeta) return;
  const pos = geo.attributes.position;
  const meta = geo.userData.morphMeta;
  for (let i = 0; i < meta.length; i++) {
    const m = meta[i];
    const [nx, ny, nz] = deformFn(m);
    pos.setXYZ(i, nx, ny, nz);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
}

const _qWorldAxis = new THREE.Quaternion();
const _vAxisLocal = new THREE.Vector3();
const _qTarget = new THREE.Quaternion();

function setBoneAvatarRotation(bones, restQuats, restWorldQuats, name, ax, ay, az, rad, lerpAlpha = 0.14) {
  const b = bones[name];
  const rq = restQuats[name];
  const rwq = restWorldQuats[name];
  if (!b || !rq || !rwq) return;
  _qTarget.copy(rq);
  if (Math.abs(rad) > 1e-4) {
    const invWorld = rwq.clone().invert();
    _vAxisLocal.set(ax, ay, az).normalize().applyQuaternion(invWorld);
    _qWorldAxis.setFromAxisAngle(_vAxisLocal, rad);
    _qTarget.multiply(_qWorldAxis);
  }
  b.quaternion.slerp(_qTarget, lerpAlpha);
}

/**
 * Escáner Corporal Metabólico 3D Oficial de Higea Nutrición:
 * Usa el MISMO modelo humano esculpido de alta precisión de Fisioterapia (/models/rpm-head.glb + piel de cristal),
 * pero con deformación anatómica total en tiempo real según TODOS los datos antropométricos:
 * Peso, Estatura, Cintura, Cadera, % Grasa Corporal, % Masa Muscular, Grasa Visceral y % Agua.
 */
export default function NutritionBody3DCanvas({
  weightKg = 75,
  heightCm = 170,
  waistCm = 86,
  hipCm = 96,
  bodyFatPct = 24,
  muscleMassPct = 38,
  visceralFatLevel = 8,
  waterPct = 55,
  height = 480,
  title = 'ESCÁNER CORPORAL METABÓLICO 3D',
  badgeText = '',
}) {
  const mountRef = useRef(null);
  const [loadingModel, setLoadingModel] = useState(true);
  const [layer, setLayer] = useState('metabolic'); // 'metabolic' | 'muscle' | 'hydration'
  const [autoRotate, setAutoRotate] = useState(false);
  const [viewResetTick, setViewResetTick] = useState(0);

  const metricsRef = useRef({
    weightKg,
    heightCm,
    waistCm,
    hipCm,
    bodyFatPct,
    muscleMassPct,
    visceralFatLevel,
    waterPct,
    layer,
    autoRotate,
  });
  metricsRef.current = {
    weightKg,
    heightCm,
    waistCm,
    hipCm,
    bodyFatPct,
    muscleMassPct,
    visceralFatLevel,
    waterPct,
    layer,
    autoRotate,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return undefined;
    }

    const w = Math.max(container.clientWidth, 280);
    const h = Math.max(container.clientHeight || height, 280);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, w / h, 0.05, 45);
    camera.position.set(0.24, 1.0, 3.78);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.enablePan = true;
    controls.minDistance = 1.35;
    controls.maxDistance = 5.8;
    controls.minPolarAngle = 0.16;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.target.set(0, 0.96, 0);
    controls.update();

    // Pedestal circular de bioimpedancia 3D
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.64, 72),
      new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.46, side: THREE.DoubleSide })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.004;
    scene.add(outerRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.395, 64),
      new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.3, side: THREE.DoubleSide })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.006;
    scene.add(innerRing);

    const floorDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.63, 64),
      new THREE.MeshBasicMaterial({ color: 0x0d9488, transparent: true, opacity: 0.08, side: THREE.DoubleSide })
    );
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = 0.002;
    scene.add(floorDisc);

    // Estadiómetro 3D (regla de altura real en cm)
    const stadiometer = createStadiometerRuler();
    scene.add(stadiometer.group);

    // Contenedor maestro del avatar (escala estatura real desde el piso y=0)
    const avatarMasterGroup = new THREE.Group();
    scene.add(avatarMasterGroup);

    const shaders = createHigeaNutritionHoloShaders();

    // Núcleo interno de grasa visceral + aro de cintura paramétrico
    const visceralMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const visceralCore = new THREE.Mesh(new THREE.SphereGeometry(0.082, 24, 20), visceralMat);
    visceralCore.renderOrder = 3;

    const waistRingMat = new THREE.MeshBasicMaterial({
      color: 0x5eead4,
      transparent: true,
      opacity: 0.24,
    });
    const waistRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.0024, 10, 64), waistRingMat);
    waistRing.rotation.x = Math.PI / 2;
    waistRing.renderOrder = 4;

    let disposed = false;
    const bones = {};
    const restQuats = {};
    const restWorldQuats = {};
    const restPos = {};
    const morphParts = {}; // Referencias a todas las geometrías/grupos deformables

    const loader = new GLTFLoader();
    loader.load(
      '/models/rpm-head.glb',
      (gltf) => {
        if (disposed) return;
        const avatar = gltf.scene;

        let headGeo = null;
        let leftEyeGeo = null;
        let rightEyeGeo = null;

        avatar.updateMatrixWorld(true);
        avatar.traverse((obj) => {
          const lname = (obj.name || '').toLowerCase();
          if (obj.isBone) {
            bones[obj.name] = obj;
            restQuats[obj.name] = obj.quaternion.clone();
            const wq = new THREE.Quaternion();
            obj.getWorldQuaternion(wq);
            restWorldQuats[obj.name] = wq;
            restPos[obj.name] = obj.position.clone();
          }
          if (obj.isMesh) {
            if (lname === 'wolf3d_head') headGeo = obj.geometry.clone();
            else if (lname === 'eyeleft') leftEyeGeo = obj.geometry.clone();
            else if (lname === 'eyeright') rightEyeGeo = obj.geometry.clone();
            obj.visible = false;
          }
        });

        // 0. CABEZA ESCULPIDA REALISTA (Wolf3D_Head + ojos + parpadeo)
        if (headGeo && bones.Head) {
          const smileAttr = headGeo.morphAttributes?.position?.[1];
          if (smileAttr) {
            const pos = headGeo.attributes.position;
            for (let i = 0; i < pos.count; i++) {
              pos.setXYZ(
                i,
                pos.getX(i) + smileAttr.getX(i) * 0.14,
                pos.getY(i) + smileAttr.getY(i) * 0.14,
                pos.getZ(i) + smileAttr.getZ(i) * 0.14
              );
            }
            pos.needsUpdate = true;
          }
          headGeo.deleteAttribute('skinIndex');
          headGeo.deleteAttribute('skinWeight');
          headGeo.morphAttributes = {};
          headGeo.computeVertexNormals();

          avatar.updateMatrixWorld(true);
          const headWorldInv = new THREE.Matrix4().copy(bones.Head.matrixWorld).invert();
          const headHolder = new THREE.Group();
          headHolder.applyMatrix4(headWorldInv);

          addSeamlessHoloMesh(headHolder, headGeo, shaders.headDepthMat, shaders.headHoloMat);

          [leftEyeGeo, rightEyeGeo].forEach((eGeo) => {
            if (!eGeo) return;
            eGeo.deleteAttribute('skinIndex');
            eGeo.deleteAttribute('skinWeight');
            eGeo.morphAttributes = {};
            eGeo.computeVertexNormals();
            const eyeMesh = new THREE.Mesh(eGeo, shaders.eyeMat);
            eyeMesh.renderOrder = 2;
            headHolder.add(eyeMesh);
          });

          bones.Head.add(headHolder);
        }

        // 1. TRONCO HUMANO CONTINUO EN UNA SOLA PIEZA (Pelvis -> Abdomen -> Pecho -> Hombros -> Cuello)
        // Calibrado al décimo de milímetro contra las coordenadas reales de rpm-head.glb:
        // Hips (0, 0, 0) | LeftArm (±0.1659, 0.4838, -0.0485) | Neck (0, 0.5034, -0.0427)
        // Collar real de Wolf3D_Head: y=0.501..0.551, rx=0.075..0.068, rz=0.063, cz=-0.033..-0.025
        if (bones.Hips) {
          avatar.updateMatrixWorld(true);
          const getLocalInHips = (bone, fallback) => {
            if (!bone) return fallback.clone();
            const wp = new THREE.Vector3().setFromMatrixPosition(bone.matrixWorld);
            return bones.Hips.worldToLocal(wp);
          };
          const spine2Local = getLocalInHips(bones.Spine2, new THREE.Vector3(0, 0.348, -0.031));
          const leftArmLocal = getLocalInHips(bones.LeftArm, new THREE.Vector3(0.166, 0.484, -0.048));
          const neckLocal = getLocalInHips(bones.Neck, new THREE.Vector3(0, 0.503, -0.043));

          const shY = leftArmLocal.y; // ~0.484
          const shX = Math.abs(leftArmLocal.x); // ~0.166
          const shZ = leftArmLocal.z; // ~-0.048
          const neckY = neckLocal.y; // ~0.503

          const trunkGeo = createMorphableAnatomicalLoft(
            [
              // Base pélvica inferior suave
              { y: -0.098, rx: 0.082, rz: 0.07, cz: -0.005 },
              // Transición cadera baja / glúteos
              { y: -0.032, rx: 0.142, rz: 0.098, cz: -0.004, back: 0.011 },
              // Cresta de cadera y glúteos (centrado sobre LeftUpLeg/RightUpLeg)
              { y: 0.03, rx: 0.156, rz: 0.104, cz: -0.003, back: 0.014 },
              // Abdomen bajo / oblicuos
              { y: 0.105, rx: 0.145, rz: 0.098, cz: -0.002, back: 0.012 },
              // Cintura natural / ombligo
              { y: 0.185, rx: 0.138, rz: 0.095, cz: -0.004, back: 0.015 },
              // Costillas inferiores
              { y: 0.27, rx: 0.154, rz: 0.105, cz: -0.014, back: 0.016 },
              // Base pectoral / caja torácica
              { y: spine2Local.y, rx: 0.172, rz: 0.113, cz: spine2Local.z * 0.72, chest: 0.02, back: 0.017 },
              // Pecho medio / pectorales completos
              { y: 0.422, rx: 0.182, rz: 0.108, cz: spine2Local.z * 0.94, chest: 0.022, back: 0.015 },
              // Clavículas / transición suave al deltoides (sin escalón horizontal)
              { y: shY - 0.014, rx: shX + 0.002, rz: 0.088, cz: shZ * 0.88, chest: 0.008, back: 0.01 },
              // Pendiente natural del trapecio desde el hombro al cuello
              { y: neckY - 0.004, rx: 0.118, rz: 0.072, cz: -0.039 },
              { y: neckY + 0.018, rx: 0.078, rz: 0.064, cz: -0.032 },
              // Inserción limpia dentro del collar real de Wolf3D_Head
              { y: neckY + 0.044, rx: 0.064, rz: 0.059, cz: -0.026 },
              { y: neckY + 0.062, rx: 0.058, rz: 0.056, cz: -0.021 },
            ],
            52,
            76,
            true
          );
          addSeamlessHoloMesh(bones.Hips, trunkGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
          morphParts.trunkGeo = trunkGeo;
          morphParts.trunkBounds = { shY, shX, shZ, neckY };

          // Núcleo interno de grasa visceral y aro sutil de cintura anclados al abdomen
          visceralCore.position.set(0, 0.175, 0.018);
          bones.Hips.add(visceralCore);
          waistRing.position.set(0, 0.18, -0.004);
          bones.Hips.add(waistRing);

          // Guardar posiciones base de anclaje de hombros y caderas para mantener extremidades 100 % calzadas
          morphParts.shoulderAnchors = {};
          ['Left', 'Right'].forEach((s) => {
            const shBone = bones[`${s}Shoulder`];
            const armBone = bones[`${s}Arm`];
            const upLeg = bones[`${s}UpLeg`];
            if (shBone && shBone.parent) {
              morphParts.shoulderAnchors[s] = {
                bone: shBone,
                restLocalPos: shBone.position.clone(),
                restWorldPos: new THREE.Vector3().setFromMatrixPosition(shBone.matrixWorld),
              };
            }
            if (armBone) {
              morphParts[`${s}ArmRestPos`] = armBone.position.clone();
            }
            if (upLeg) {
              morphParts[`${s}UpLegRestPos`] = upLeg.position.clone();
            }
          });
        }

        // 5. BRAZOS 100 % SIMÉTRICOS Y CONTINUOS (deltoides esculpido en la misma pieza del brazo, cero escalón de esfera)
        morphParts.deltoids = [];
        morphParts.upperArms = [];
        morphParts.forearms = [];

        const buildSymmetricArm = (sideName) => {
          const upper = bones[`${sideName}Arm`];
          const fore = bones[`${sideName}ForeArm`];
          const hand = bones[`${sideName}Hand`];

          if (upper) {
            const upperArmGeo = createMorphableAnatomicalLoft(
              [
                { y: -0.044, rx: 0.018, rz: 0.018 },
                { y: -0.022, rx: 0.046, rz: 0.044 },
                { y: 0.012, rx: 0.057, rz: 0.055 },
                { y: 0.075, rx: 0.052, rz: 0.051 },
                { y: 0.155, rx: 0.047, rz: 0.046 },
                { y: 0.235, rx: 0.041, rz: 0.04 },
                { y: 0.292, rx: 0.037, rz: 0.036 },
              ],
              28,
              26
            );
            addSeamlessHoloMesh(upper, upperArmGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
            morphParts.upperArms.push(upperArmGeo);
          }
          if (fore) {
            const forearmGeo = createMorphableAnatomicalLoft(
              [
                { y: -0.024, rx: 0.034, rz: 0.033 },
                { y: 0.005, rx: 0.04, rz: 0.039 },
                { y: 0.068, rx: 0.044, rz: 0.041 },
                { y: 0.145, rx: 0.037, rz: 0.034 },
                { y: 0.22, rx: 0.03, rz: 0.025 },
                { y: 0.255, rx: 0.028, rz: 0.021 },
              ],
              26,
              20
            );
            addSeamlessHoloMesh(fore, forearmGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
            morphParts.forearms.push(forearmGeo);
          }
          if (hand) {
            buildSymmetricHand(hand, sideName, shaders.bodyDepthMat, shaders.bodyHoloMat);
          }
        };
        buildSymmetricArm('Right');
        buildSymmetricArm('Left');

        // 6. PIERNAS 100 % SIMÉTRICAS Y SUAVES (domo redondeado en cadera y rodilla integrada sin cortes planos)
        morphParts.thighs = [];
        morphParts.calves = [];
        morphParts.hipCaps = [];

        const buildSymmetricLeg = (sideName) => {
          const upLeg = bones[`${sideName}UpLeg`];
          const leg = bones[`${sideName}Leg`];
          const foot = bones[`${sideName}Foot`];
          const toe = bones[`${sideName}ToeBase`];

          if (upLeg) {
            const thighGeo = createMorphableAnatomicalLoft(
              [
                { y: -0.068, rx: 0.026, rz: 0.028, cz: -0.002 },
                { y: -0.032, rx: 0.066, rz: 0.068, cz: -0.002 },
                { y: 0.025, rx: 0.08, rz: 0.082, cz: 0.002 },
                { y: 0.125, rx: 0.078, rz: 0.081, cz: 0.004 },
                { y: 0.25, rx: 0.069, rz: 0.072, cz: 0.005 },
                { y: 0.375, rx: 0.057, rz: 0.059, cz: 0.003 },
                { y: 0.468, rx: 0.05, rz: 0.052, cz: 0.001 },
              ],
              32,
              28
            );
            addSeamlessHoloMesh(upLeg, thighGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
            morphParts.thighs.push(thighGeo);
          }
          if (leg) {
            const calfGeo = createMorphableAnatomicalLoft(
              [
                { y: -0.032, rx: 0.044, rz: 0.045, cz: 0.002 },
                { y: 0.01, rx: 0.052, rz: 0.053, cz: 0.0 },
                { y: 0.098, rx: 0.057, rz: 0.06, cz: -0.009 },
                { y: 0.178, rx: 0.06, rz: 0.064, cz: -0.013 },
                { y: 0.31, rx: 0.043, rz: 0.045, cz: -0.005 },
                { y: 0.42, rx: 0.036, rz: 0.039, cz: -0.002 },
                { y: 0.448, rx: 0.037, rz: 0.04, cz: 0.0 },
              ],
              28,
              24
            );
            addSeamlessHoloMesh(leg, calfGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
            morphParts.calves.push(calfGeo);
          }
          buildExactBareFoot(foot, toe, shaders.bodyDepthMat, shaders.bodyHoloMat);
        };
        buildSymmetricLeg('Right');
        buildSymmetricLeg('Left');

        // Alinear los pies exactamente en y = 0 dentro de avatarMasterGroup
        avatar.updateMatrixWorld(true);
        const bbox = new THREE.Box3().setFromObject(avatar);
        if (Number.isFinite(bbox.min.y)) {
          avatar.position.y -= bbox.min.y;
        }
        avatarMasterGroup.add(avatar);
        setLoadingModel(false);
      },
      undefined,
      () => {
        if (!disposed) setLoadingModel(false);
      }
    );

    // Estado interpolado suave para morphing a 60 FPS sin saltos
    const cur = {
      heightScale: 1.0,
      fatIndex: 0.0,     // -1.0 (muy delgado) .. 0 (normal) .. +2.2 (obesidad severa)
      waistIndex: 0.0,   // -0.8 (cintura muy fina) .. +2.0 (cintura muy ancha)
      hipIndex: 0.0,     // -0.6 .. +1.6
      muscleIndex: 0.0,  // -0.7 (poca masa) .. +1.6 (muy musculoso/atlético)
      visceralLevel: 7,
      waterPct: 55,
      dirty: true,
    };

    const clock = new THREE.Clock();
    let rafId = null;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const m = metricsRef.current;

      shaders.uniforms.uTime.value = t;
      // Parpadeo natural cada ~4.2 s
      const blinkCycle = t % 4.3;
      shaders.uniforms.uBlink.value = blinkCycle < 0.14 ? Math.sin((blinkCycle / 0.14) * Math.PI) : 0;
      shaders.uniforms.uLayerMode.value = m.layer === 'muscle' ? 1.0 : m.layer === 'hydration' ? 2.0 : 0.0;

      // 1. Calcular factores fisiológicos objetivos a partir de TODOS los datos reales
      const safeHeightCm = THREE.MathUtils.clamp(Number(m.heightCm) || 170, 130, 215);
      const safeWeightKg = THREE.MathUtils.clamp(Number(m.weightKg) || 70, 35, 195);
      const safeWaistCm = THREE.MathUtils.clamp(Number(m.waistCm) || 84, 52, 165);
      const safeHipCm = THREE.MathUtils.clamp(Number(m.hipCm) || 96, 68, 165);
      const safeFatPct = THREE.MathUtils.clamp(Number(m.bodyFatPct) || 24, 6, 55);
      const safeMusclePct = THREE.MathUtils.clamp(Number(m.muscleMassPct) || 38, 18, 60);
      const safeVisceral = THREE.MathUtils.clamp(Number(m.visceralFatLevel) || 7, 1, 20);
      const safeWater = THREE.MathUtils.clamp(Number(m.waterPct) || 55, 35, 75);

      const hm = safeHeightCm / 100;
      const bmi = safeWeightKg / (hm * hm);

      // Factor estatura real (172 cm = 1.00)
      const targetHeight = THREE.MathUtils.clamp(safeHeightCm / 172, 0.78, 1.2);
      // Factor adiposidad general (equilibrado y realista: IMC 22 = 0, IMC 28 = +0.42, IMC 38 = +1.15, IMC 17 = -0.45)
      const bmiContrib = (bmi - 22.0) / 14.0;
      const fatContrib = (safeFatPct - 21.0) / 17.0;
      const targetFat = THREE.MathUtils.clamp(bmiContrib * 0.55 + fatContrib * 0.45, -0.75, 1.65);
      // Factor cintura (82 cm = 0)
      const targetWaist = THREE.MathUtils.clamp((safeWaistCm - 82) / 34, -0.65, 1.75);
      // Factor cadera (95 cm = 0)
      const targetHip = THREE.MathUtils.clamp((safeHipCm - 95) / 32, -0.6, 1.55);
      // Factor musculatura (36 % = 0; 50 % = +1.0; 24 % = -0.8)
      const targetMuscle = THREE.MathUtils.clamp((safeMusclePct - 36) / 14.0, -0.75, 1.4);

      // Interpolación suave
      const prevSum = cur.heightScale + cur.fatIndex + cur.waistIndex + cur.hipIndex + cur.muscleIndex;
      cur.heightScale = THREE.MathUtils.lerp(cur.heightScale, targetHeight, 0.1);
      cur.fatIndex = THREE.MathUtils.lerp(cur.fatIndex, targetFat, 0.1);
      cur.waistIndex = THREE.MathUtils.lerp(cur.waistIndex, targetWaist, 0.1);
      cur.hipIndex = THREE.MathUtils.lerp(cur.hipIndex, targetHip, 0.1);
      cur.muscleIndex = THREE.MathUtils.lerp(cur.muscleIndex, targetMuscle, 0.1);
      cur.visceralLevel = THREE.MathUtils.lerp(cur.visceralLevel, safeVisceral, 0.1);
      cur.waterPct = THREE.MathUtils.lerp(cur.waterPct, safeWater, 0.1);
      const nextSum = cur.heightScale + cur.fatIndex + cur.waistIndex + cur.hipIndex + cur.muscleIndex;

      // Escalar altura real del cuerpo entero uniformemente desde los pies (y = 0)
      avatarMasterGroup.scale.setScalar(cur.heightScale);

      // Actualizar línea láser del estadiómetro 3D a la estatura real del paciente
      stadiometer.laserLine.position.y = safeHeightCm / 100;
      shaders.uniforms.uWaterHeight.value = ((cur.waterPct - 30) / 45) * (safeHeightCm / 100) * 0.92;

      // Deformar mallas solo cuando hay cambio activo (ahorra CPU en reposo)
      if (cur.dirty || Math.abs(nextSum - prevSum) > 0.00035) {
        cur.dirty = false;

        const fat = cur.fatIndex;
        const waist = cur.waistIndex;
        const hip = cur.hipIndex;
        const musc = cur.muscleIndex;
        const bellyFactor = Math.max(fat * 0.5 + waist * 0.6, -0.6);
        const slimTight = Math.max(0, -bellyFactor);

        // Factores exactos en los anclajes de hombros y caderas para mover huesos en sincronía perfecta
        const shoulderScaleX = THREE.MathUtils.clamp(1.0 + musc * 0.22 + fat * 0.16, 0.8, 1.44);
        const hipScaleX = THREE.MathUtils.clamp(1.0 + hip * 0.24 + fat * 0.16 + musc * 0.06, 0.78, 1.48);

        // A. TRONCO HUMANO CONTINUO (Pelvis + Abdomen + Pecho + Hombros + Cuello en 1 sola pieza)
        // IMPORTANTE: En la unión del cuello (y >= neckY) la escala converge suavemente a 1.0 para calzar
        // 100 % hermético con el collar real de Wolf3D_Head sin importar qué tan obeso o delgado sea el paciente.
        if (morphParts.trunkGeo && morphParts.trunkBounds) {
          const { shY, neckY } = morphParts.trunkBounds;
          applyVertexMorph(morphParts.trunkGeo, (v) => {
            const y = v.y;

            const hipBand = Math.exp(-Math.pow((y - 0.02) / 0.12, 2));
            const waistBand = Math.exp(-Math.pow((y - 0.18) / 0.125, 2));
            const chestBand = Math.exp(-Math.pow((y - 0.39) / 0.12, 2));
            const shoulderBand = Math.exp(-Math.pow((y - (shY - 0.01)) / 0.055, 2));
            // Convergencia suave a 1.0 al entrar al cuello de la cabeza (evita descalce cuello/cabeza)
            const headCollarBlend = THREE.MathUtils.smoothstep(y, neckY - 0.012, neckY + 0.034);
            const bodyMask = 1.0 - headCollarBlend;

            const rawScaleX =
              1.0 +
              hip * 0.24 * hipBand +
              waist * 0.26 * waistBand +
              fat * (0.16 * hipBand + 0.20 * waistBand + 0.18 * chestBand + 0.12 * shoulderBand) +
              musc * (0.06 * hipBand + 0.04 * waistBand + 0.24 * chestBand + 0.16 * shoulderBand);

            const rawScaleZ =
              1.0 +
              hip * 0.18 * hipBand +
              bellyFactor * 0.24 * waistBand +
              fat * (0.16 * hipBand + 0.20 * chestBand + 0.10 * shoulderBand) +
              musc * (0.08 * hipBand + 0.04 * waistBand + 0.20 * chestBand);

            const scaleX = THREE.MathUtils.clamp(THREE.MathUtils.lerp(rawScaleX, 1.0, headCollarBlend), 0.74, 1.65);
            const scaleZ = THREE.MathUtils.clamp(THREE.MathUtils.lerp(rawScaleZ, 1.0, headCollarBlend), 0.74, 1.65);

            let nx = v.cx + v.px * scaleX;
            let nz = v.cz + v.pz * scaleZ;

            // 1) Relieve pectoral anatómico (2 lóbulos con surco esternal central)
            if (v.sinT > 0) {
              const pecBell = Math.exp(-Math.pow((y - 0.39) / 0.068, 2)) * bodyMask;
              const pecLobe = Math.pow(Math.sin(Math.min(1, Math.abs(v.cosT)) * Math.PI), 1.35);
              const sternumDip = Math.exp(-Math.pow(v.cosT / 0.22, 2));
              const pecStrength = Math.max(0, 0.25 + musc * 0.8 + Math.max(0, fat) * 0.28);
              nz += pecStrength * 0.016 * v.sinT * pecBell * (0.3 + 0.7 * pecLobe - 0.25 * sternumDip);
            }

            // 2) Abdomen realista: curva suave al subir peso/cintura/grasa o definición magra al bajar
            if (v.sinT > 0) {
              const bellyBell = Math.exp(-Math.pow((y - 0.175) / 0.12, 2)) * bodyMask;
              const frontCurve = Math.pow(v.sinT, 1.3);
              if (bellyFactor > 0) {
                nz += bellyFactor * 0.078 * frontCurve * bellyBell;
              } else {
                const lineaAlba = Math.exp(-Math.pow(v.cosT / 0.14, 2));
                const abPads = Math.exp(-Math.pow((Math.abs(v.cosT) - 0.34) / 0.2, 2));
                const tone = Math.min(1.1, slimTight * 0.65 + Math.max(0, musc) * 0.7);
                nz -= slimTight * 0.018 * frontCurve * bellyBell;
                nz += tone * 0.006 * (abPads - 0.65 * lineaAlba) * v.sinT * bellyBell;
              }
            }

            // 3) Glúteos y espalda proporcionales
            if (v.sinT < 0) {
              const gluteBell = Math.exp(-Math.pow((y - 0.005) / 0.075, 2)) * bodyMask;
              const gluteBoost = Math.max(-0.2, hip * 0.32 + musc * 0.28 + fat * 0.22);
              nz -= gluteBoost * 0.026 * Math.abs(v.sinT) * gluteBell;
            }

            return [nx, y, nz];
          });
        }

        // B. SINCRONIZAR ANCLAJES ÓSEOS DE HOMBROS Y CADERAS CON EL ANCHO REAL DEL TRONCO
        // Calculamos la escala exacta que tuvo el tronco en y = shY - 0.004 para que el hombro
        // se mueva AL MILÍMETRO con el borde del pecho/clavícula (nunca separado ni hundido).
        if (morphParts.trunkBounds && bones.Hips) {
          const { shY, shX, neckY } = morphParts.trunkBounds;
          const ySh = shY - 0.004;
          const chestAtSh = Math.exp(-Math.pow((ySh - 0.39) / 0.12, 2));
          const shBandAtSh = Math.exp(-Math.pow((ySh - (shY - 0.01)) / 0.055, 2));
          const collarAtSh = THREE.MathUtils.smoothstep(ySh, neckY - 0.012, neckY + 0.034);
          const rawShScale = 1.0 + fat * (0.18 * chestAtSh + 0.12 * shBandAtSh) + musc * (0.24 * chestAtSh + 0.16 * shBandAtSh);
          const exactShScale = THREE.MathUtils.clamp(THREE.MathUtils.lerp(rawShScale, 1.0, collarAtSh), 0.78, 1.48);
          const shDeltaX = shX * (exactShScale - 1.0);

          ['Left', 'Right'].forEach((s) => {
            const sign = s === 'Left' ? 1 : -1;
            const anchor = morphParts.shoulderAnchors?.[s];
            if (anchor && anchor.bone.parent) {
              const parentWorldQuat = new THREE.Quaternion();
              anchor.bone.parent.getWorldQuaternion(parentWorldQuat);
              const invParent = parentWorldQuat.clone().invert();
              const shiftLocal = new THREE.Vector3(sign * shDeltaX, 0, 0).applyQuaternion(invParent);
              anchor.bone.position.copy(anchor.restLocalPos).add(shiftLocal);
            }
            const upLeg = bones[`${s}UpLeg`];
            const upLegRest = morphParts[`${s}UpLegRestPos`];
            if (upLeg && upLegRest) {
              upLeg.position.x = upLegRest.x * THREE.MathUtils.lerp(1.0, hipScaleX, 0.72);
            }
          });
        }

        // E. BRAZOS (Deltoides, Bíceps/Tríceps, Antebrazos) — proporcionados y siempre unidos al hombro
        const armThick = THREE.MathUtils.clamp(1.0 + musc * 0.28 + fat * 0.22, 0.72, 1.56);
        const foreThick = THREE.MathUtils.clamp(1.0 + musc * 0.22 + fat * 0.14, 0.76, 1.42);
        const deltScale = THREE.MathUtils.clamp(1.0 + musc * 0.24 + fat * 0.14, 0.78, 1.42);

        (morphParts.deltoids || []).forEach((d) => d.scale.set(deltScale, 0.96 + musc * 0.08, deltScale));
        (morphParts.upperArms || []).forEach((g) => {
          applyVertexMorph(g, (v) => {
            const bicepBell = 0.6 + 0.4 * Math.sin(v.u * Math.PI);
            const s = 1.0 + (armThick - 1.0) * bicepBell;
            return [v.cx + v.px * s, v.y, v.cz + v.pz * s];
          });
        });
        (morphParts.forearms || []).forEach((g) => {
          applyVertexMorph(g, (v) => {
            const taper = 1.0 - v.u * 0.5;
            const s = 1.0 + (foreThick - 1.0) * taper;
            return [v.cx + v.px * s, v.y, v.cz + v.pz * s];
          });
        });

        // F. PIERNAS (Muslos / Cuádriceps y Pantorrillas)
        const thighThick = THREE.MathUtils.clamp(1.0 + musc * 0.24 + fat * 0.24 + hip * 0.12, 0.72, 1.56);
        const calfThick = THREE.MathUtils.clamp(1.0 + musc * 0.22 + fat * 0.14, 0.76, 1.42);

        (morphParts.hipCaps || []).forEach((c) => c.scale.set(thighThick * 0.94, 1.0, thighThick * 0.94));
        (morphParts.thighs || []).forEach((g) => {
          applyVertexMorph(g, (v) => {
            const upperWeight = 1.0 - v.u * 0.42;
            const s = 1.0 + (thighThick - 1.0) * upperWeight;
            return [v.cx + v.px * s, v.y, v.cz + v.pz * s];
          });
        });
        (morphParts.calves || []).forEach((g) => {
          applyVertexMorph(g, (v) => {
            const gastroc = Math.exp(-Math.pow((v.u - 0.34) / 0.26, 2));
            const s = 1.0 + (calfThick - 1.0) * (0.35 + 0.65 * gastroc);
            return [v.cx + v.px * s, v.y, v.cz + v.pz * s];
          });
        });
      }

      // 2. Postura anatómica natural de brazos (SIGNO CORRECTO: +0.28 en RightArm y -0.28 en LeftArm los baja junto a los costados,
      // abriendo suavemente solo lo necesario si aumenta mucho la cintura/grasa para nunca atravesar el abdomen)
      const waistClearance = THREE.MathUtils.clamp(Math.max(0, cur.fatIndex * 0.45 + cur.waistIndex * 0.45) * 0.14, 0, 0.20);
      const naturalAdduction = 0.29 - waistClearance; // ~10° relajado normal, abre suavemente en obesidad severa
      setBoneAvatarRotation(bones, restQuats, restWorldQuats, 'RightArm', 0, 0, 1, naturalAdduction, 0.14);
      setBoneAvatarRotation(bones, restQuats, restWorldQuats, 'LeftArm', 0, 0, 1, -naturalAdduction, 0.14);

      // Respiración sutil realista (en Hips para mantener la unión continua con el tronco)
      if (bones.Head && restQuats.Head) {
        const nod = Math.sin(t * 1.4) * 0.015;
        setBoneAvatarRotation(bones, restQuats, restWorldQuats, 'Head', 1, 0, 0, nod, 0.12);
      }

      // 3. Núcleo de grasa visceral SIEMPRE estrictamente contenido dentro del contorno real de la cintura
      const actualWaistRx = 0.138 * THREE.MathUtils.clamp(1.0 + cur.waistIndex * 0.26 + cur.fatIndex * 0.2, 0.74, 1.65);
      const actualWaistRz = 0.095 * THREE.MathUtils.clamp(1.0 + Math.max(cur.fatIndex * 0.5 + cur.waistIndex * 0.6, -0.6) * 0.24, 0.74, 1.65);
      const maxSafeViscX = (actualWaistRx * 0.72) / 0.082;
      const maxSafeViscZ = (actualWaistRz * 0.72) / 0.082;
      const viscScale = THREE.MathUtils.clamp(0.45 + (cur.visceralLevel / 18) * 1.1, 0.38, 1.55);
      const pulse = 1 + Math.sin(t * 2.8) * 0.035;
      visceralCore.scale.set(
        Math.min(viscScale * 1.05, maxSafeViscX) * pulse,
        Math.min(viscScale * 0.75, maxSafeViscX * 0.85) * pulse,
        Math.min(viscScale * 0.88, maxSafeViscZ) * pulse
      );
      const vColor = cur.visceralLevel >= 13 ? 0xef4444 : cur.visceralLevel >= 9 ? 0xf59e0b : 0x10b981;
      visceralMat.color.lerp(new THREE.Color(vColor), 0.1);
      visceralMat.opacity = m.layer === 'metabolic' ? 0.52 : 0.08;

      const ringScaleX = THREE.MathUtils.clamp(1.0 + cur.waistIndex * 0.27 + cur.fatIndex * 0.2, 0.74, 1.66);
      const ringScaleZ = THREE.MathUtils.clamp(0.75 + cur.waistIndex * 0.26 + cur.fatIndex * 0.2, 0.56, 1.48);
      waistRing.scale.set(ringScaleX, ringScaleZ, 1);
      waistRing.position.z = -0.004 + Math.max(0, (cur.fatIndex * 0.45 + cur.waistIndex * 0.55) * 0.032);
      waistRingMat.color.lerp(new THREE.Color(vColor), 0.1);
      waistRingMat.opacity = m.layer === 'metabolic' ? 0.26 : 0.08;

      controls.autoRotate = m.autoRotate;
      controls.autoRotateSpeed = 1.15;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const nw = Math.max(container.clientWidth, 280);
      const nh = Math.max(container.clientHeight || height, 280);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      disposed = true;
      window.removeEventListener('resize', onResize);
      if (rafId) cancelAnimationFrame(rafId);
      controls.dispose();
      renderer.dispose();
    };
  }, [height, viewResetTick]);

  const visceralBadge =
    visceralFatLevel >= 13
      ? { label: `Grasa Visceral Alta (Nivel ${visceralFatLevel})`, bg: 'rgba(239,68,68,0.22)', color: '#FCA5A5' }
      : visceralFatLevel >= 9
        ? { label: `Grasa Visceral Moderada (Nivel ${visceralFatLevel})`, bg: 'rgba(245,158,11,0.22)', color: '#FDE68A' }
        : { label: `Grasa Visceral Saludable (Nivel ${visceralFatLevel})`, bg: 'rgba(16,185,129,0.22)', color: '#6EE7B7' };

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: `${height}px`,
        borderRadius: '18px',
        overflow: 'hidden',
        background: 'radial-gradient(ellipse at 50% 25%, #0D2F3B 0%, #061822 72%, #041018 100%)',
        border: '1px solid rgba(45, 212, 191, 0.24)',
      }}
    >
      <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

      {loadingModel && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.5rem',
            color: '#5EEAD4',
            fontSize: '0.82rem',
            fontWeight: 600,
            pointerEvents: 'none',
          }}
        >
          <Loader2 size={18} className="animate-spin" /> Cargando modelo anatómico 3D...
        </div>
      )}

      {/* Cabecera flotante */}
      <div
        style={{
          position: 'absolute',
          top: '0.75rem',
          left: '0.8rem',
          right: '0.8rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          flexWrap: 'wrap',
          pointerEvents: 'none',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              letterSpacing: '0.09em',
              color: '#5EEAD4',
              backgroundColor: 'rgba(6, 25, 35, 0.78)',
              padding: '0.26rem 0.62rem',
              borderRadius: '999px',
              border: '1px solid rgba(94, 234, 212, 0.25)',
            }}
          >
            {title}
          </span>
          {badgeText && (
            <span
              style={{
                fontSize: '0.68rem',
                fontWeight: 700,
                color: '#FFFFFF',
                backgroundColor: 'rgba(13, 148, 136, 0.85)',
                padding: '0.26rem 0.62rem',
                borderRadius: '999px',
              }}
            >
              {badgeText}
            </span>
          )}
        </div>

        {/* Selector de capas metabólicas 3D */}
        <div style={{ display: 'flex', gap: '0.28rem', pointerEvents: 'auto' }}>
          {[
            { id: 'metabolic', label: 'Visceral' },
            { id: 'muscle', label: 'Músculo' },
            { id: 'hydration', label: 'Agua' },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setLayer(btn.id)}
              style={{
                padding: '0.24rem 0.56rem',
                borderRadius: '999px',
                fontSize: '0.68rem',
                fontWeight: 700,
                border: layer === btn.id ? '1px solid #2DD4BF' : '1px solid rgba(255,255,255,0.16)',
                backgroundColor: layer === btn.id ? '#0D9488' : 'rgba(6, 25, 35, 0.76)',
                color: '#FFFFFF',
              }}
            >
              {btn.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setAutoRotate((r) => !r)}
            style={{
              padding: '0.24rem 0.54rem',
              borderRadius: '999px',
              fontSize: '0.68rem',
              fontWeight: 700,
              border: '1px solid rgba(255,255,255,0.16)',
              backgroundColor: autoRotate ? 'rgba(20, 184, 166, 0.35)' : 'rgba(6, 25, 35, 0.76)',
              color: '#CCFBF1',
            }}
          >
            360°
          </button>
          <button
            type="button"
            onClick={() => setViewResetTick((v) => v + 1)}
            title="Centrar vista"
            style={{
              padding: '0.24rem 0.44rem',
              borderRadius: '999px',
              border: '1px solid rgba(255,255,255,0.16)',
              backgroundColor: 'rgba(6, 25, 35, 0.76)',
              color: '#CCFBF1',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <RotateCcw size={12} />
          </button>
        </div>
      </div>

      {/* Etiqueta de estatura sobre el estadiómetro */}
      <div
        style={{
          position: 'absolute',
          left: '0.8rem',
          top: '3.1rem',
          padding: '0.22rem 0.56rem',
          borderRadius: '8px',
          backgroundColor: 'rgba(6, 25, 35, 0.78)',
          border: '1px solid rgba(94, 234, 212, 0.22)',
          color: '#CCFBF1',
          fontSize: '0.68rem',
          fontWeight: 700,
          pointerEvents: 'none',
        }}
      >
        Estatura: {heightCm} cm · Cintura: {waistCm} cm · Cadera: {hipCm} cm
      </div>

      {/* Pie flotante */}
      <div
        style={{
          position: 'absolute',
          left: '0.8rem',
          right: '0.8rem',
          bottom: '0.72rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
          flexWrap: 'wrap',
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            fontSize: '0.7rem',
            fontWeight: 700,
            padding: '0.24rem 0.62rem',
            borderRadius: '999px',
            backgroundColor: visceralBadge.bg,
            color: visceralBadge.color,
          }}
        >
          {visceralBadge.label}
        </span>
        <span style={{ fontSize: '0.68rem', color: '#94A3B8' }}>
          Arrastra libremente en 3D · Rueda para zoom
        </span>
      </div>
    </div>
  );
}
