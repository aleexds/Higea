import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RotateCcw, Play, Pause, Eye, Loader2 } from 'lucide-react';

export const BODY_MAP_ZONES = [
  { id: 'cervical', label: 'Columna Cervical', bone: 'Neck', offset: [0, 0.04, 0.03] },
  { id: 'right_shoulder', label: 'Hombro Derecho', bone: 'RightArm', offset: [-0.03, 0.02, 0.045] },
  { id: 'left_shoulder', label: 'Hombro Izquierdo', bone: 'LeftArm', offset: [0.03, 0.02, 0.045] },
  { id: 'right_elbow', label: 'Codo y Antebrazo Derecho', bone: 'RightForeArm', offset: [-0.02, 0.01, 0.045] },
  { id: 'left_elbow', label: 'Codo y Antebrazo Izquierdo', bone: 'LeftForeArm', offset: [0.02, 0.01, 0.045] },
  { id: 'right_wrist', label: 'Muñeca Derecha', bone: 'RightHand', offset: [0, 0.01, 0.035] },
  { id: 'left_wrist', label: 'Muñeca Izquierda', bone: 'LeftHand', offset: [0, 0.01, 0.035] },
  { id: 'lumbar', label: 'Columna Lumbar', bone: 'Spine', offset: [0, 0.05, -0.11] },
  { id: 'right_hip', label: 'Cadera Derecha', bone: 'RightUpLeg', offset: [-0.05, 0.02, 0.065] },
  { id: 'left_hip', label: 'Cadera Izquierda', bone: 'LeftUpLeg', offset: [0.05, 0.02, 0.065] },
  { id: 'right_knee', label: 'Rodilla Derecha', bone: 'RightLeg', offset: [0, 0.01, 0.075] },
  { id: 'left_knee', label: 'Rodilla Izquierda', bone: 'LeftLeg', offset: [0, 0.01, 0.075] },
  { id: 'right_ankle', label: 'Tobillo Derecho', bone: 'RightFoot', offset: [0, 0.02, 0.05] },
  { id: 'left_ankle', label: 'Tobillo Izquierdo', bone: 'LeftFoot', offset: [0, 0.02, 0.05] },
];

const FLOOR_EXERCISES = new Set(['lumbar_bridge', 'knee_flexion', 'ankle_dorsiflexion', 'straight_leg_raise', 'knee_to_chest']);

function getEvaColorHex(eva) {
  if (eva >= 7) return 0xef4444;
  if (eva >= 4) return 0xf59e0b;
  if (eva >= 1) return 0x14b8a6;
  return 0x5eead4;
}

/**
 * Construye una malla anatómica esculpida cerrada y suave por lofting de secciones transversales.
 */
function createAnatomicalLoft(slices, radialSegs = 36, verticalSamples = 32, capEnds = true) {
  const ys = slices.map((s) => s.y);
  const yMin = ys[0];
  const yMax = ys[ys.length - 1];

  const sampleProp = (key, defVal) =>
    new THREE.SplineCurve(slices.map((s) => new THREE.Vector2(s.y, s[key] ?? defVal)));

  const rxCurve = sampleProp('rx', 0.06);
  const rzCurve = sampleProp('rz', 0.06);
  const cxCurve = sampleProp('cx', 0);
  const czCurve = sampleProp('cz', 0);
  const chestCurve = sampleProp('chest', 0);
  const backCurve = sampleProp('back', 0);

  const evalAtY = (curve, u) => curve.getPoint(Math.max(0, Math.min(1, u))).y;

  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iy = 0; iy <= verticalSamples; iy++) {
    const u = iy / verticalSamples;
    const y = yMin + (yMax - yMin) * u;
    const rx = Math.max(0.002, evalAtY(rxCurve, u));
    const rz = Math.max(0.002, evalAtY(rzCurve, u));
    const cx = evalAtY(cxCurve, u);
    const cz = evalAtY(czCurve, u);
    const chest = evalAtY(chestCurve, u);
    const back = evalAtY(backCurve, u);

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
    positions.push(evalAtY(cxCurve, 0), yMin, evalAtY(czCurve, 0));
    uvs.push(0.5, 0);
    for (let ir = 0; ir < radialSegs; ir++) {
      indices.push(botCenterIdx, ir, ir + 1);
    }
    const topRingStart = verticalSamples * stride;
    const topCenterIdx = positions.length / 3;
    positions.push(evalAtY(cxCurve, 1), yMax, evalAtY(czCurve, 1));
    uvs.push(0.5, 1);
    for (let ir = 0; ir < radialSegs; ir++) {
      indices.push(topCenterIdx, topRingStart + ir + 1, topRingStart + ir);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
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
 * Shaders oficiales de piel de cristal esculpido Higea con Depth Pre-Pass unificado.
 */
function createHigeaSeamlessHoloShaders() {
  const uniforms = {
    uTime: { value: 0 },
    uBlink: { value: 0 },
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

      col += highlightIce * (specSoft + specFill * 0.65);
      col += pureWhite * specCrisp;
      col += vec3(0.64, 0.98, 0.94) * (sharpRim * 0.54 + specRim * 0.55 + scanSweep * 0.15 + scanFine * 0.022);

      float alpha = clamp(0.85 + fresnel * 0.13 + specCrisp * 0.12, 0.83, 0.98);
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

/**
 * Mano anatómica 100% simétrica en espejo real:
 * En ReadyPlayerMe, RightHand tiene +X hacia adelante (+Z mundo) y LeftHand tiene +X hacia atrás (-Z mundo).
 * Usando anteriorSign = sideName === 'Right' ? 1 : -1 garantizamos pulgar e índice SIEMPRE hacia adelante.
 */
function buildSymmetricHand(parent, sideName, depthMat, holoMat) {
  const anteriorSign = sideName === 'Right' ? 1 : -1;

  const palmGeo = createAnatomicalLoft(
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

  // 4 dedos ordenados de índice (anterior) a meñique (posterior)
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

  // Pulgar siempre hacia el frente anatómico
  const thumbGeo = new THREE.CapsuleGeometry(0.0095, 0.04, 6, 12);
  const thumbHolder = new THREE.Group();
  thumbHolder.position.set(anteriorSign * 0.042, 0.048, 0.012);
  thumbHolder.rotation.z = -anteriorSign * 0.56;
  thumbHolder.rotation.x = 0.14;
  addSeamlessHoloMesh(thumbHolder, thumbGeo, depthMat, holoMat);
  parent.add(thumbHolder);
}

/**
 * Pie anatómico descalzo 100% plano sobre el suelo usando los ejes exactos de Foot y ToeBase:
 * - Foot (pos y=0.13, z=-0.04) -> ToeBase (pos y=0.04, z=+0.08): empeine/talón puente natural
 * - ToeBase (+Y = adelante horizontal, +Z = arriba vertical): antepié y punta planos en y=0
 */
function buildExactBareFoot(footBone, toeBone, depthMat, holoMat) {
  if (footBone) {
    // Tobillo + talón redondeado
    const heelGeo = new THREE.SphereGeometry(0.038, 18, 16);
    heelGeo.scale(0.92, 1.05, 1.15);
    const heelHolder = new THREE.Group();
    heelHolder.position.set(0, 0.015, -0.02);
    addSeamlessHoloMesh(heelHolder, heelGeo, depthMat, holoMat);
    footBone.add(heelHolder);

    // Puente del empeine desde Foot (y=0) hasta ToeBase (y=0.15)
    const instepGeo = createAnatomicalLoft(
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
    // Antepié horizontal apoyado plano sobre el piso/colchoneta (+Y de ToeBase apunta hacia adelante)
    const forefootGeo = createAnatomicalLoft(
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
 * Construye una colchoneta clínica holográfica 3D en el piso para ejercicios en decúbito supino.
 */
function createPhysioFloorMat() {
  const matGroup = new THREE.Group();

  const surface = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.036, 2.25),
    new THREE.MeshBasicMaterial({
      color: 0x0d9488,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
    })
  );
  surface.position.set(0, 0.018, 0.02);
  matGroup.add(surface);

  const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(0.92, 0.036, 2.25));
  const border = new THREE.LineSegments(
    edgeGeo,
    new THREE.LineBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.65 })
  );
  border.position.copy(surface.position);
  matGroup.add(border);

  // Líneas suaves de referencia postural sobre la colchoneta
  const gridLines = [];
  for (let z = -0.9; z <= 0.91; z += 0.3) {
    gridLines.push(-0.44, 0.038, z, 0.44, 0.038, z);
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(gridLines, 3));
  matGroup.add(
    new THREE.LineSegments(
      lineGeo,
      new THREE.LineBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.22 })
    )
  );

  return matGroup;
}

// Utilidad exacta: rotar un hueso alrededor de un eje definido en el espacio del AVATAR (X=flexión sagital, Z=abducción frontal, Y=rotación axial)
// evitando cualquier inversión de ejes internos del esqueleto ReadyPlayerMe.
const _qWorldAxis = new THREE.Quaternion();
const _qLocalAxis = new THREE.Quaternion();
const _vAxisLocal = new THREE.Vector3();
const _qTarget = new THREE.Quaternion();

function setBoneAvatarRotations(bones, restQuats, restWorldQuats, name, rotations = [], lerpAlpha = 0.16) {
  const b = bones[name];
  const rq = restQuats[name];
  const rwq = restWorldQuats[name];
  if (!b || !rq || !rwq) return;

  _qTarget.copy(rq);
  const invWorld = rwq.clone().invert();

  for (let i = 0; i < rotations.length; i++) {
    const [ax, ay, az, rad, isLocal] = rotations[i];
    if (!rad) continue;
    if (isLocal) {
      _vAxisLocal.set(ax, ay, az).normalize();
      _qLocalAxis.setFromAxisAngle(_vAxisLocal, rad);
      _qTarget.multiply(_qLocalAxis);
    } else {
      _vAxisLocal.set(ax, ay, az).normalize().applyQuaternion(invWorld);
      _qWorldAxis.setFromAxisAngle(_vAxisLocal, rad);
      _qTarget.multiply(_qWorldAxis);
    }
  }
  b.quaternion.slerp(_qTarget, lerpAlpha);
}

const _vWorld = new THREE.Vector3();

/**
 * Holograma Humano Anatómico 3D de Precisión para Higea Fisioterapia:
 * - Calce exacto cabeza-cuello-hombros-extremidades-manos-pies sobre el esqueleto real /models/rpm-head.glb
 * - Soporta postura DE PIE y ACOSTADO EN PISO (decúbito supino sobre colchoneta clínica 3D)
 * - Biomecánica matemáticamente exacta en ejes anatómicos para los 6 ejercicios + goniómetro + mapa corporal
 */
export default function PhysioAnatomy3DCanvas({
  mode = 'bodymap',
  painZones = [],
  selectedZoneId = null,
  onSelectZone,
  joint = 'knee',
  side = 'Derecho',
  aromDeg = 115,
  targetDeg = 135,
  exerciseKey = 'knee_flexion',
  exerciseSide = 'right',
  exerciseMotionSpec = null,
  height = 490,
  title = 'HOLOGRAMA ANATÓMICO 3D · HIGEA FISIOTERAPIA',
  compact = false,
  hideControls = false,
}) {
  const mountRef = useRef(null);
  const [loadingModel, setLoadingModel] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [isPlaying, setIsPlaying] = useState(true);
  const [postureOverride, setPostureOverride] = useState(null); // null = auto según ejercicio | 'standing' | 'supine'
  const [presetRequest, setPresetRequest] = useState(null);

  // Reiniciar override de postura al cambiar de ejercicio para que los de piso acuesten automáticamente al modelo
  useEffect(() => {
    setPostureOverride(null);
  }, [exerciseKey, exerciseMotionSpec?.posture, mode]);

  const effectivePosture =
    postureOverride ||
    (mode === 'exercise'
      ? exerciseMotionSpec?.posture || (FLOOR_EXERCISES.has(exerciseKey) ? 'supine' : 'standing')
      : 'standing');

  const propsRef = useRef({
    mode,
    painZones,
    selectedZoneId,
    onSelectZone,
    joint,
    side,
    aromDeg,
    targetDeg,
    exerciseKey,
    exerciseSide,
    exerciseMotionSpec,
    autoRotate,
    isPlaying,
    effectivePosture,
    presetRequest,
  });
  propsRef.current = {
    mode,
    painZones,
    selectedZoneId,
    onSelectZone,
    joint,
    side,
    aromDeg,
    targetDeg,
    exerciseKey,
    exerciseSide,
    exerciseMotionSpec,
    autoRotate,
    isPlaying,
    effectivePosture,
    presetRequest,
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

    const w = Math.max(container.clientWidth || height, 80);
    const h = Math.max(container.clientHeight || height, 80);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const isNarrowPip = w < 180;
    const camera = new THREE.PerspectiveCamera(isNarrowPip ? 38 : 34, w / h, 0.05, 45);
    camera.position.set(
      mode === 'goniometry' ? 1.85 : isNarrowPip ? 0.12 : 0.28,
      isNarrowPip ? 0.96 : 1.02,
      mode === 'goniometry' ? 1.55 : isNarrowPip ? 3.55 : 2.95
    );

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.065;
    controls.enablePan = true;
    controls.enableRotate = true;
    controls.enableZoom = true;
    controls.minDistance = 0.95;
    controls.maxDistance = 5.5;
    controls.minPolarAngle = 0.16;
    controls.maxPolarAngle = Math.PI * 0.49; // evita pasar por debajo del piso/colchoneta
    controls.target.set(0, 0.94, 0);
    controls.update();

    let activePresetTween = null;
    const onControlStart = () => {
      activePresetTween = null;
    };
    controls.addEventListener('start', onControlStart);

    // Pedestal circular (modo de pie)
    const pedestalGroup = new THREE.Group();
    scene.add(pedestalGroup);
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.64, 72),
      new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.44, side: THREE.DoubleSide })
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.004;
    pedestalGroup.add(outerRing);

    const innerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.395, 64),
      new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.28, side: THREE.DoubleSide })
    );
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.006;
    pedestalGroup.add(innerRing);

    const floorDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.63, 64),
      new THREE.MeshBasicMaterial({ color: 0x0d9488, transparent: true, opacity: 0.08, side: THREE.DoubleSide })
    );
    floorDisc.rotation.x = -Math.PI / 2;
    floorDisc.position.y = 0.002;
    pedestalGroup.add(floorDisc);

    // Colchoneta clínica holográfica 3D (modo acostado en el piso)
    const floorMatGroup = createPhysioFloorMat();
    floorMatGroup.visible = false;
    scene.add(floorMatGroup);

    // Contenedor maestro del avatar (permite acostarlo suavemente en decúbito supino)
    const avatarMasterGroup = new THREE.Group();
    scene.add(avatarMasterGroup);

    const shaders = createHigeaSeamlessHoloShaders();

    // Hotspots 3D interactivos de dolor EVA
    const clickableMeshes = [];
    const hotspotRefs = {};
    const hotspotGroup = new THREE.Group();
    scene.add(hotspotGroup);

    if (mode === 'bodymap') {
      BODY_MAP_ZONES.forEach((z) => {
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(0.032, 18, 18),
          new THREE.MeshBasicMaterial({ color: 0x5eead4 })
        );
        core.userData = { zoneId: z.id };
        core.renderOrder = 10;
        hotspotGroup.add(core);
        clickableMeshes.push(core);

        const halo = new THREE.Mesh(
          new THREE.SphereGeometry(0.062, 16, 16),
          new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.24, depthWrite: false })
        );
        halo.renderOrder = 9;
        hotspotGroup.add(halo);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(0.058, 0.072, 32),
          new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
        );
        ring.renderOrder = 11;
        hotspotGroup.add(ring);

        hotspotRefs[z.id] = { core, halo, ring, def: z };
      });
    }

    // Goniómetro holográfico 3D
    let gonioHudGroup = null;
    let gonioArcMesh = null;
    let gonioTargetArcMesh = null;
    if (mode === 'goniometry') {
      gonioHudGroup = new THREE.Group();
      scene.add(gonioHudGroup);

      const protractor = new THREE.Mesh(
        new THREE.TorusGeometry(0.3, 0.005, 12, 80),
        new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0.55 })
      );
      protractor.renderOrder = 8;
      gonioHudGroup.add(protractor);

      const pivotDot = new THREE.Mesh(
        new THREE.SphereGeometry(0.025, 16, 16),
        new THREE.MeshBasicMaterial({ color: 0x5eead4 })
      );
      pivotDot.renderOrder = 9;
      gonioHudGroup.add(pivotDot);

      gonioArcMesh = new THREE.Mesh(
        new THREE.CircleGeometry(0.28, 40, -Math.PI / 2, Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false })
      );
      gonioArcMesh.renderOrder = 7;
      gonioHudGroup.add(gonioArcMesh);

      gonioTargetArcMesh = new THREE.Mesh(
        new THREE.RingGeometry(0.265, 0.298, 40, 1, -Math.PI / 2, Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false })
      );
      gonioTargetArcMesh.renderOrder = 8;
      gonioHudGroup.add(gonioTargetArcMesh);
    }

    let exerciseGlowSphere = null;
    if (mode === 'exercise') {
      exerciseGlowSphere = new THREE.Mesh(
        new THREE.SphereGeometry(0.088, 20, 20),
        new THREE.MeshBasicMaterial({ color: 0x2dd4bf, transparent: true, opacity: 0.3, depthWrite: false })
      );
      exerciseGlowSphere.renderOrder = 8;
      scene.add(exerciseGlowSphere);
    }

    // =========================================================================
    // CARGA DEL ESQUELETO REAL + ENSAMBLE MILIMÉTRICO CABEZA-CUERPO-EXTREMIDADES
    // =========================================================================
    let disposed = false;
    const bones = {};
    const restQuats = {};
    const restWorldQuats = {};
    const restPos = {};
    let loadedRoot = null;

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

        // 0. CABEZA ESCULPIDA DE LA LANDING (calzada exactamente al hueso Head)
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

        // 1. CUELLO + TRAPECIOS (une Spine2 [y=1.37] -> Neck [y=1.52] -> base de Wolf3D_Head [y=1.56])
        if (bones.Neck) {
          const neckGeo = createAnatomicalLoft(
            [
              { y: -0.055, rx: 0.095, rz: 0.072, cz: -0.004 },
              { y: -0.005, rx: 0.057, rz: 0.055, cz: 0.0 },
              { y: 0.055, rx: 0.052, rz: 0.052, cz: 0.002 },
              { y: 0.092, rx: 0.051, rz: 0.051, cz: 0.004 },
            ],
            28,
            16
          );
          addSeamlessHoloMesh(bones.Neck, neckGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
        }

        // 2. PELVIS ANATÓMICA NEUTRAL (Hips en y=1.02, caderas en x=±0.10, y=1.02)
        if (bones.Hips) {
          const pelvisGeo = createAnatomicalLoft(
            [
              { y: -0.105, rx: 0.088, rz: 0.072, cz: -0.006 },
              { y: -0.04, rx: 0.148, rz: 0.098, cz: -0.004, back: 0.01 },
              { y: 0.02, rx: 0.162, rz: 0.104, cz: -0.003, back: 0.012 },
              { y: 0.085, rx: 0.148, rz: 0.096, cz: -0.002, back: 0.01 },
              { y: 0.135, rx: 0.136, rz: 0.092, cz: 0.0 },
            ],
            36,
            24
          );
          addSeamlessHoloMesh(bones.Hips, pelvisGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
        }

        // 3. ABDOMEN / ZONA LUMBAR (Spine en y=1.12 -> Spine2 en y=1.37)
        if (bones.Spine) {
          const lumbarGeo = createAnatomicalLoft(
            [
              { y: -0.02, rx: 0.14, rz: 0.094, cz: -0.002, back: 0.012 },
              { y: 0.06, rx: 0.134, rz: 0.092, cz: 0.002, back: 0.016 },
              { y: 0.14, rx: 0.148, rz: 0.102, cz: 0.004, back: 0.016 },
              { y: 0.21, rx: 0.168, rz: 0.11, cz: 0.004, back: 0.014 },
            ],
            36,
            22
          );
          addSeamlessHoloMesh(bones.Spine, lumbarGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
        }

        // 4. TÓRAX + CLAVÍCULAS (Spine2 en y=1.37, z=-0.02; hombros en x=±0.17, y=1.50, z=-0.04)
        if (bones.Spine2) {
          const chestGeo = createAnatomicalLoft(
            [
              { y: -0.08, rx: 0.156, rz: 0.106, cz: 0.004, back: 0.015 },
              { y: 0.0, rx: 0.176, rz: 0.114, cz: 0.002, chest: 0.022, back: 0.018 },
              { y: 0.08, rx: 0.19, rz: 0.11, cz: -0.006, chest: 0.024, back: 0.016 },
              { y: 0.135, rx: 0.176, rz: 0.088, cz: -0.014, chest: 0.008, back: 0.01 },
              { y: 0.175, rx: 0.092, rz: 0.066, cz: -0.012 },
            ],
            40,
            26
          );
          addSeamlessHoloMesh(bones.Spine2, chestGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
        }

        // 5. BRAZOS 100% SIMÉTRICOS Y CALZADOS AL HOMBRO Y MUÑECA
        const buildSymmetricArm = (sideName) => {
          const upper = bones[`${sideName}Arm`];
          const fore = bones[`${sideName}ForeArm`];
          const hand = bones[`${sideName}Hand`];

          if (upper) {
            // Hombro/deltoide bien centrado en la articulación glenohumeral
            const deltoidGeo = new THREE.SphereGeometry(0.062, 22, 20);
            deltoidGeo.scale(0.95, 1.1, 0.94);
            const deltHolder = new THREE.Group();
            deltHolder.position.set(0, 0.01, 0);
            addSeamlessHoloMesh(deltHolder, deltoidGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
            upper.add(deltHolder);

            const upperArmGeo = createAnatomicalLoft(
              [
                { y: -0.01, rx: 0.056, rz: 0.054 },
                { y: 0.075, rx: 0.052, rz: 0.051 },
                { y: 0.155, rx: 0.048, rz: 0.047 },
                { y: 0.235, rx: 0.042, rz: 0.041 },
                { y: 0.285, rx: 0.04, rz: 0.039 },
              ],
              26,
              20
            );
            addSeamlessHoloMesh(upper, upperArmGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
          }
          if (fore) {
            const elbowGeo = new THREE.SphereGeometry(0.04, 18, 16);
            addSeamlessHoloMesh(fore, elbowGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);

            const forearmGeo = createAnatomicalLoft(
              [
                { y: -0.008, rx: 0.04, rz: 0.039 },
                { y: 0.065, rx: 0.044, rz: 0.041 },
                { y: 0.145, rx: 0.037, rz: 0.034 },
                { y: 0.22, rx: 0.03, rz: 0.025 },
                { y: 0.255, rx: 0.028, rz: 0.021 },
              ],
              24,
              18
            );
            addSeamlessHoloMesh(fore, forearmGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
          }
          if (hand) {
            buildSymmetricHand(hand, sideName, shaders.bodyDepthMat, shaders.bodyHoloMat);
          }
        };
        buildSymmetricArm('Right');
        buildSymmetricArm('Left');

        // 6. PIERNAS 100% SIMÉTRICAS + PIES EXACTOS SOBRE FOOT Y TOEBASE
        const buildSymmetricLeg = (sideName) => {
          const upLeg = bones[`${sideName}UpLeg`];
          const leg = bones[`${sideName}Leg`];
          const foot = bones[`${sideName}Foot`];
          const toe = bones[`${sideName}ToeBase`];

          if (upLeg) {
            const hipCapGeo = new THREE.SphereGeometry(0.082, 22, 20);
            hipCapGeo.scale(0.95, 1.05, 0.94);
            addSeamlessHoloMesh(upLeg, hipCapGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);

            const thighGeo = createAnatomicalLoft(
              [
                { y: -0.01, rx: 0.08, rz: 0.082, cz: -0.002 },
                { y: 0.11, rx: 0.079, rz: 0.082, cz: 0.004 },
                { y: 0.24, rx: 0.071, rz: 0.074, cz: 0.005 },
                { y: 0.37, rx: 0.059, rz: 0.061, cz: 0.003 },
                { y: 0.458, rx: 0.054, rz: 0.056, cz: 0.002 },
              ],
              30,
              24
            );
            addSeamlessHoloMesh(upLeg, thighGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
          }
          if (leg) {
            const kneeCapGeo = new THREE.SphereGeometry(0.054, 20, 18);
            addSeamlessHoloMesh(leg, kneeCapGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);

            const calfGeo = createAnatomicalLoft(
              [
                { y: -0.008, rx: 0.053, rz: 0.054, cz: 0.0 },
                { y: 0.095, rx: 0.057, rz: 0.06, cz: -0.009 },
                { y: 0.175, rx: 0.06, rz: 0.064, cz: -0.013 },
                { y: 0.31, rx: 0.043, rz: 0.045, cz: -0.005 },
                { y: 0.42, rx: 0.036, rz: 0.039, cz: -0.002 },
                { y: 0.448, rx: 0.037, rz: 0.04, cz: 0.0 },
              ],
              28,
              22
            );
            addSeamlessHoloMesh(leg, calfGeo, shaders.bodyDepthMat, shaders.bodyHoloMat);
          }
          buildExactBareFoot(foot, toe, shaders.bodyDepthMat, shaders.bodyHoloMat);
        };
        buildSymmetricLeg('Right');
        buildSymmetricLeg('Left');

        loadedRoot = avatar;
        avatarMasterGroup.add(avatar);
        setLoadingModel(false);
      },
      undefined,
      () => {
        if (!disposed) setLoadingModel(false);
      }
    );

    // Raycaster de clic (sin bloquear OrbitControls)
    let downX = 0;
    let downY = 0;
    const raycaster = new THREE.Raycaster();
    const mouse = new THREE.Vector2();

    const onDown = (e) => {
      downX = e.clientX;
      downY = e.clientY;
    };
    const onUp = (e) => {
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (dist < 5 && propsRef.current.mode === 'bodymap' && clickableMeshes.length > 0) {
        const rect = renderer.domElement.getBoundingClientRect();
        mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const hits = raycaster.intersectObjects(clickableMeshes, false);
        if (hits.length > 0) {
          const zid = hits[0].object.userData?.zoneId;
          if (zid) propsRef.current.onSelectZone?.(zid);
        }
      }
    };

    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const onResize = () => {
      if (!container) return;
      const nw = Math.max(container.clientWidth || height, 80);
      const nh = Math.max(container.clientHeight || height, 80);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let animId = 0;
    let lastArom = -1;
    let lastTarget = -1;
    let lastPresetNonce = null;
    let lastJointKey = `${joint}:${side}`;
    let lastPosture = null;

    const resetAllKeyBones = () => {
      const keys = [
        'Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head',
        'LeftArm', 'LeftForeArm', 'LeftHand', 'RightArm', 'RightForeArm', 'RightHand',
        'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot',
      ];
      keys.forEach((k) => {
        if (bones[k] && restQuats[k]) {
          bones[k].quaternion.slerp(restQuats[k], 0.14);
        }
      });
      if (bones.Hips && restPos.Hips) {
        bones.Hips.position.lerp(restPos.Hips, 0.14);
      }
    };

    const targetMasterPos = new THREE.Vector3(0, 0, 0);
    const targetMasterQuat = new THREE.Quaternion();
    const supineQuat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
    const standingQuat = new THREE.Quaternion();

    const animate = () => {
      animId = window.requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const st = propsRef.current;

      shaders.uniforms.uTime.value = t;
      const blinkCycle = t % 4.2;
      shaders.uniforms.uBlink.value = blinkCycle < 0.14 ? Math.sin((blinkCycle / 0.14) * Math.PI) : 0;

      // Alternar suavemente entre pedestal (de pie) y colchoneta clínica 3D (acostado boca arriba)
      const isSupine = st.effectivePosture === 'supine';
      pedestalGroup.visible = !isSupine;
      floorMatGroup.visible = isSupine;
      pedestalGroup.rotation.y = -t * 0.15;

      // Posición y rotación maestra del cuerpo (de pie vs acostado boca arriba sobre colchoneta)
      if (isSupine) {
        targetMasterPos.set(0, 0.145, 0.92);
        targetMasterQuat.copy(supineQuat);
      } else {
        targetMasterPos.set(0, 0, 0);
        targetMasterQuat.copy(standingQuat);
      }
      avatarMasterGroup.position.x += (targetMasterPos.x - avatarMasterGroup.position.x) * 0.14;
      avatarMasterGroup.position.z += (targetMasterPos.z - avatarMasterGroup.position.z) * 0.14;
      if (st.mode !== 'exercise') {
        avatarMasterGroup.position.y += (targetMasterPos.y - avatarMasterGroup.position.y) * 0.14;
      }
      avatarMasterGroup.quaternion.slerp(targetMasterQuat, 0.14);

      // Re-encuadrar cámara UNA SOLA VEZ al cambiar entre De pie <-> Acostado (sin bloquear el mouse)
      if (lastPosture !== st.effectivePosture) {
        lastPosture = st.effectivePosture;
        if (isSupine) {
          activePresetTween = {
            targetPos: new THREE.Vector3(1.95, 1.25, 1.35),
            targetLook: new THREE.Vector3(0, 0.22, 0.02),
          };
        } else if (st.mode !== 'goniometry') {
          activePresetTween = {
            targetPos: new THREE.Vector3(0.28, 1.02, 2.95),
            targetLook: new THREE.Vector3(0, 0.94, 0),
          };
        }
      }

      controls.autoRotate = Boolean(st.autoRotate);
      controls.autoRotateSpeed = 1.65;

      if (st.presetRequest && st.presetRequest.nonce !== lastPresetNonce) {
        lastPresetNonce = st.presetRequest.nonce;
        const dist = camera.position.distanceTo(controls.target);
        const y = controls.target.y;
        const v = st.presetRequest.view;
        const targetPos = new THREE.Vector3(
          v === 'side' ? (st.side === 'Izquierdo' ? -dist : dist) : 0,
          isSupine ? Math.max(0.85, y + 0.65) : y + 0.08,
          v === 'front' ? dist : v === 'back' ? -dist : 0.15
        );
        activePresetTween = { targetPos, targetLook: controls.target.clone() };
      }

      if (activePresetTween) {
        camera.position.lerp(activePresetTween.targetPos, 0.12);
        controls.target.lerp(activePresetTween.targetLook, 0.12);
        if (camera.position.distanceTo(activePresetTween.targetPos) < 0.03) {
          activePresetTween = null;
        }
      }

      // =======================================================================
      // BIOMECÁNICA EXACTA EN EJES ANATÓMICOS DEL AVATAR
      // =======================================================================
      if (loadedRoot && Object.keys(bones).length > 0) {
        const breath = Math.sin(t * 1.65) * 0.015;
        const rot = (name, list, a = 0.18) => setBoneAvatarRotations(bones, restQuats, restWorldQuats, name, list, a);

        if (st.mode === 'bodymap') {
          resetAllKeyBones();
          rot('Spine1', [[1, 0, 0, breath]], 0.12);
          rot('Head', [[1, 0, 0, Math.sin(t * 0.7) * 0.016], [0, 1, 0, Math.sin(t * 0.45) * 0.025]], 0.08);
          // Brazos simétricos relajados junto a los costados (~12° del torso)
          rot('RightArm', [[0, 0, 1, 0.28]], 0.15);
          rot('LeftArm', [[0, 0, 1, -0.28]], 0.15);
        } else if (st.mode === 'goniometry') {
          resetAllKeyBones();
          const rad = THREE.MathUtils.degToRad(Math.max(0, Math.min(180, Number(st.aromDeg) || 0)));
          const doRight = st.side === 'Derecho' || st.side === 'Bilateral';
          const doLeft = st.side === 'Izquierdo' || st.side === 'Bilateral';

          if (st.joint !== 'shoulder' && st.joint !== 'elbow') {
            rot('RightArm', [[0, 0, 1, 0.28]], 0.15);
            rot('LeftArm', [[0, 0, 1, -0.28]], 0.15);
          }

          let focusBoneName = 'RightLeg';
          if (st.joint === 'knee') {
            if (doRight) {
              rot('RightUpLeg', [[1, 0, 0, -rad * 0.22]]);
              rot('RightLeg', [[1, 0, 0, rad]]);
            }
            if (doLeft) {
              rot('LeftUpLeg', [[1, 0, 0, -rad * 0.22]]);
              rot('LeftLeg', [[1, 0, 0, rad]]);
            }
            focusBoneName = st.side === 'Izquierdo' ? 'LeftLeg' : 'RightLeg';
          } else if (st.joint === 'shoulder') {
            // Desde A-pose (~30°), abducción real en el plano frontal (eje Z mundo)
            if (doRight) rot('RightArm', [[0, 0, 1, 0.38 - rad]]);
            if (doLeft) rot('LeftArm', [[0, 0, 1, -0.38 + rad]]);
            focusBoneName = st.side === 'Izquierdo' ? 'LeftArm' : 'RightArm';
          } else if (st.joint === 'elbow') {
            if (doRight) {
              rot('RightArm', [[0, 0, 1, 0.34]]);
              rot('RightForeArm', [[1, 0, 0, -rad]]);
            }
            if (doLeft) {
              rot('LeftArm', [[0, 0, 1, -0.34]]);
              rot('LeftForeArm', [[1, 0, 0, -rad]]);
            }
            focusBoneName = st.side === 'Izquierdo' ? 'LeftForeArm' : 'RightForeArm';
          } else if (st.joint === 'hip') {
            if (doRight) rot('RightUpLeg', [[1, 0, 0, -rad]]);
            if (doLeft) rot('LeftUpLeg', [[1, 0, 0, -rad]]);
            focusBoneName = st.side === 'Izquierdo' ? 'LeftUpLeg' : 'RightUpLeg';
          } else if (st.joint === 'ankle') {
            if (doRight) {
              rot('RightUpLeg', [[1, 0, 0, -0.25]]);
              rot('RightFoot', [[1, 0, 0, -rad]]);
            }
            if (doLeft) {
              rot('LeftUpLeg', [[1, 0, 0, -0.25]]);
              rot('LeftFoot', [[1, 0, 0, -rad]]);
            }
            focusBoneName = st.side === 'Izquierdo' ? 'LeftFoot' : 'RightFoot';
          } else if (st.joint === 'lumbar') {
            rot('Spine', [[1, 0, 0, rad * 0.52]]);
            rot('Spine1', [[1, 0, 0, rad * 0.48]]);
            focusBoneName = 'Spine';
          }

          avatarMasterGroup.updateMatrixWorld(true);
          const focusBone = bones[focusBoneName];
          if (focusBone && gonioHudGroup) {
            focusBone.getWorldPosition(_vWorld);
            gonioHudGroup.position.lerp(_vWorld, 0.2);
            gonioHudGroup.lookAt(camera.position);

            const curJointKey = `${st.joint}:${st.side}`;
            if (curJointKey !== lastJointKey) {
              lastJointKey = curJointKey;
              activePresetTween = {
                targetLook: new THREE.Vector3(0, _vWorld.y, 0),
                targetPos: new THREE.Vector3(st.side === 'Izquierdo' ? -1.8 : 1.8, _vWorld.y + 0.08, 1.4),
              };
            }
          }

          const deg = Math.max(0, Math.min(180, Number(st.aromDeg) || 0));
          const targ = Math.max(10, Math.min(180, Number(st.targetDeg) || 135));
          if ((deg !== lastArom || targ !== lastTarget) && gonioArcMesh && gonioTargetArcMesh) {
            lastArom = deg;
            lastTarget = targ;
            gonioArcMesh.geometry.dispose();
            gonioArcMesh.geometry = new THREE.CircleGeometry(0.28, 40, -Math.PI / 2, Math.max(0.04, THREE.MathUtils.degToRad(deg)));
            gonioTargetArcMesh.geometry.dispose();
            gonioTargetArcMesh.geometry = new THREE.RingGeometry(0.265, 0.298, 40, 1, -Math.PI / 2, Math.max(0.06, THREE.MathUtils.degToRad(targ)));
          }
        } else if (st.mode === 'exercise') {
          resetAllKeyBones();
          // Tempo real dictado por la IA (motion_spec.tempo_sec)
          const tempoSec = Math.max(2.0, Math.min(6.5, Number(st.exerciseMotionSpec?.tempo_sec) || 3.6));
          const omega = (Math.PI * 2) / tempoSec;
          const rawSin = st.isPlaying ? Math.sin(t * omega) : 0.7;
          const wave = Math.max(0, Math.min(1, (rawSin + 1) * 0.5));
          const smoothWave = wave * wave * (3 - 2 * wave);

          const exSide = st.exerciseMotionSpec?.side || st.exerciseSide || 'right';
          const doR = exSide === 'right' || exSide === 'bilateral';
          const doL = exSide === 'left' || exSide === 'bilateral';
          const sidePref = exSide === 'left' ? 'Left' : 'Right';
          let glowBoneName = `${sidePref}Leg`;

          // Brazos relajados por defecto (cada ejercicio los sobrescribe si trabaja miembro superior)
          rot('RightArm', [[0, 0, 1, 0.34]]);
          rot('LeftArm', [[0, 0, 1, -0.34]]);

          if (st.exerciseKey === 'lumbar_bridge') {
            // PUENTE GLÚTEO EN COLCHONETA CON CONTACTO REAL (hombros Y pies anclados a la colchoneta):
            // 1. Inclinamos Hips hacia atrás (+X) para levantar la pelvis mientras Spine/Spine1 compensan
            //    dejando la espalda alta (Spine2) y la cabeza apoyadas planas sobre la colchoneta.
            // 2. Aplicamos trigonometría exacta de 2 huesos (L1=0.458, L2=0.444) para mantener ambos pies
            //    firmemente apoyados sobre la colchoneta durante toda la elevación y descenso.
            const lift = smoothWave;
            const bridgeTilt = THREE.MathUtils.degToRad(24 * lift); // inclinación pélvica-torácica del puente
            const hipFlex = THREE.MathUtils.degToRad(58 - 34 * lift); // muslo pasa de 58° doblado a alineado
            const kneeFlex = THREE.MathUtils.degToRad(104 - 20 * lift); // rodilla mantiene los pies firmes en el piso

            rot('Hips', [[1, 0, 0, -bridgeTilt]]);
            rot('Spine', [[1, 0, 0, bridgeTilt * 0.55]]);
            rot('Spine1', [[1, 0, 0, bridgeTilt * 0.45]]);
            rot('Neck', [[1, 0, 0, -bridgeTilt * 0.25]]);
            rot('RightUpLeg', [[1, 0, 0, -hipFlex]]);
            rot('LeftUpLeg', [[1, 0, 0, -hipFlex]]);
            rot('RightLeg', [[1, 0, 0, kneeFlex]]);
            rot('LeftLeg', [[1, 0, 0, kneeFlex]]);
            rot('RightFoot', [[1, 0, 0, THREE.MathUtils.degToRad(44 - 14 * lift)]]);
            rot('LeftFoot', [[1, 0, 0, THREE.MathUtils.degToRad(44 - 14 * lift)]]);
            // Brazos apoyados firmemente a los costados sobre la colchoneta
            rot('RightArm', [[0, 0, 1, 0.36], [1, 0, 0, -bridgeTilt * 0.5]]);
            rot('LeftArm', [[0, 0, 1, -0.36], [1, 0, 0, -bridgeTilt * 0.5]]);
            glowBoneName = 'Spine';
          } else if (st.exerciseKey === 'knee_flexion') {
            // FLEXO-EXTENSIÓN DE RODILLA EN SUPINO (Heel Slide con trigonometría exacta de 2 huesos):
            // L1 (muslo) = 0.458, L2 (pierna) = 0.444 -> para que el talón deslice SIEMPRE tocando la colchoneta,
            // beta = alpha + asin((L1 * sin(alpha)) / L2).
            const alpha = THREE.MathUtils.degToRad(54 * smoothWave);
            const sinRatio = Math.min(0.98, (0.458 * Math.sin(alpha)) / 0.444);
            const beta = alpha + Math.asin(sinRatio);
            const footComp = THREE.MathUtils.degToRad(32 * smoothWave);
            if (doR) {
              rot('RightUpLeg', [[1, 0, 0, -alpha]]);
              rot('RightLeg', [[1, 0, 0, beta]]);
              rot('RightFoot', [[1, 0, 0, footComp]]);
            }
            if (doL) {
              rot('LeftUpLeg', [[1, 0, 0, -alpha]]);
              rot('LeftLeg', [[1, 0, 0, beta]]);
              rot('LeftFoot', [[1, 0, 0, footComp]]);
            }
            glowBoneName = `${sidePref}Leg`;
          } else if (st.exerciseKey === 'straight_leg_raise') {
            // Elevación de pierna recta en supino (pierna contralateral doblada con pie apoyado en la colchoneta)
            const liftRad = THREE.MathUtils.degToRad(52 * smoothWave);
            const bentAlpha = THREE.MathUtils.degToRad(48);
            const bentBeta = bentAlpha + Math.asin(Math.min(0.98, (0.458 * Math.sin(bentAlpha)) / 0.444));
            if (doR && !doL) {
              rot('RightUpLeg', [[1, 0, 0, -liftRad]]);
              rot('LeftUpLeg', [[1, 0, 0, -bentAlpha]]);
              rot('LeftLeg', [[1, 0, 0, bentBeta]]);
              rot('LeftFoot', [[1, 0, 0, THREE.MathUtils.degToRad(30)]]);
            } else if (doL && !doR) {
              rot('LeftUpLeg', [[1, 0, 0, -liftRad]]);
              rot('RightUpLeg', [[1, 0, 0, -bentAlpha]]);
              rot('RightLeg', [[1, 0, 0, bentBeta]]);
              rot('RightFoot', [[1, 0, 0, THREE.MathUtils.degToRad(30)]]);
            } else {
              rot('RightUpLeg', [[1, 0, 0, -liftRad]]);
              rot('LeftUpLeg', [[1, 0, 0, -liftRad]]);
            }
            glowBoneName = `${sidePref}UpLeg`;
          } else if (st.exerciseKey === 'knee_to_chest') {
            // Rodilla al pecho en colchoneta (espalda y cabeza firmes en el piso)
            const pull = smoothWave;
            if (doR) {
              rot('RightUpLeg', [[1, 0, 0, -THREE.MathUtils.degToRad(20 + 92 * pull)]]);
              rot('RightLeg', [[1, 0, 0, THREE.MathUtils.degToRad(24 + 98 * pull)]]);
              rot('RightArm', [[0, 0, 1, 0.28], [1, 0, 0, -THREE.MathUtils.degToRad(58 * pull)]]);
              rot('RightForeArm', [[1, 0, 0, -THREE.MathUtils.degToRad(45 * pull)]]);
            }
            if (doL) {
              rot('LeftUpLeg', [[1, 0, 0, -THREE.MathUtils.degToRad(20 + 92 * pull)]]);
              rot('LeftLeg', [[1, 0, 0, THREE.MathUtils.degToRad(24 + 98 * pull)]]);
              rot('LeftArm', [[0, 0, 1, -0.28], [1, 0, 0, -THREE.MathUtils.degToRad(58 * pull)]]);
              rot('LeftForeArm', [[1, 0, 0, -THREE.MathUtils.degToRad(45 * pull)]]);
            }
            glowBoneName = 'Spine';
          } else if (st.exerciseKey === 'ankle_dorsiflexion') {
            // Bombeo de tobillo acostado en colchoneta con piernas descansando apoyadas sobre el piso
            const ankleAngle = THREE.MathUtils.degToRad(-26 + 48 * smoothWave);
            if (doR) {
              rot('RightUpLeg', [[1, 0, 0, -THREE.MathUtils.degToRad(6)]]);
              rot('RightLeg', [[1, 0, 0, THREE.MathUtils.degToRad(10)]]);
              rot('RightFoot', [[1, 0, 0, ankleAngle]]);
            }
            if (doL) {
              rot('LeftUpLeg', [[1, 0, 0, -THREE.MathUtils.degToRad(6)]]);
              rot('LeftLeg', [[1, 0, 0, THREE.MathUtils.degToRad(10)]]);
              rot('LeftFoot', [[1, 0, 0, ankleAngle]]);
            }
            glowBoneName = `${sidePref}Foot`;
          } else if (st.exerciseKey === 'calf_raise') {
            // Elevación de talones de pie (puntas de los pies permanecen fijadas al suelo por el solver)
            const rise = smoothWave;
            rot('RightFoot', [[1, 0, 0, THREE.MathUtils.degToRad(34 * rise)]]);
            rot('LeftFoot', [[1, 0, 0, THREE.MathUtils.degToRad(34 * rise)]]);
            glowBoneName = `${sidePref}Foot`;
          } else if (st.exerciseKey === 'hip_abduction') {
            const abd = THREE.MathUtils.degToRad(40 * smoothWave);
            if (doR) rot('RightUpLeg', [[0, 0, 1, -abd]]);
            if (doL && !doR) rot('LeftUpLeg', [[0, 0, 1, abd]]);
            glowBoneName = `${sidePref}UpLeg`;
          } else if (st.exerciseKey === 'cervical_mobility') {
            const yaw = THREE.MathUtils.degToRad(-38 + 76 * smoothWave);
            const tilt = THREE.MathUtils.degToRad(-12 + 24 * smoothWave);
            rot('Neck', [[0, 1, 0, yaw * 0.45], [0, 0, 1, tilt * 0.45]]);
            rot('Head', [[0, 1, 0, yaw * 0.55], [0, 0, 1, tilt * 0.55]]);
            glowBoneName = 'Neck';
          } else if (st.exerciseKey === 'shoulder_abduction') {
            const abd = THREE.MathUtils.degToRad(135 * smoothWave);
            if (doR) rot('RightArm', [[0, 0, 1, 0.36 - abd]]);
            if (doL) rot('LeftArm', [[0, 0, 1, -0.36 + abd]]);
            glowBoneName = `${sidePref}Arm`;
          } else if (st.exerciseKey === 'shoulder_flexion') {
            const flex = THREE.MathUtils.degToRad(148 * smoothWave);
            if (doR) rot('RightArm', [[0, 0, 1, 0.36], [1, 0, 0, -flex]]);
            if (doL) rot('LeftArm', [[0, 0, 1, -0.36], [1, 0, 0, -flex]]);
            glowBoneName = `${sidePref}Arm`;
          } else if (st.exerciseKey === 'elbow_flexion') {
            const flex = THREE.MathUtils.degToRad(128 * smoothWave);
            if (doR) {
              rot('RightArm', [[0, 0, 1, 0.38]]);
              rot('RightForeArm', [[1, 0, 0, -flex]]);
            }
            if (doL) {
              rot('LeftArm', [[0, 0, 1, -0.38]]);
              rot('LeftForeArm', [[1, 0, 0, -flex]]);
            }
            glowBoneName = `${sidePref}ForeArm`;
          } else if (st.exerciseKey === 'forearm_pronosupination') {
            const twist = THREE.MathUtils.degToRad(-75 + 150 * smoothWave);
            if (doR) {
              rot('RightArm', [[0, 0, 1, 0.38]]);
              rot('RightForeArm', [[1, 0, 0, -THREE.MathUtils.degToRad(90)], [0, 1, 0, twist, true]]);
            }
            if (doL) {
              rot('LeftArm', [[0, 0, 1, -0.38]]);
              rot('LeftForeArm', [[1, 0, 0, -THREE.MathUtils.degToRad(90)], [0, 1, 0, -twist, true]]);
            }
            glowBoneName = `${sidePref}ForeArm`;
          } else if (st.exerciseKey === 'wrist_flexion') {
            const wFlex = THREE.MathUtils.degToRad(-55 + 110 * smoothWave);
            if (doR) {
              rot('RightArm', [[0, 0, 1, 0.38]]);
              rot('RightForeArm', [[1, 0, 0, -THREE.MathUtils.degToRad(90)]]);
              rot('RightHand', [[1, 0, 0, wFlex]]);
            }
            if (doL) {
              rot('LeftArm', [[0, 0, 1, -0.38]]);
              rot('LeftForeArm', [[1, 0, 0, -THREE.MathUtils.degToRad(90)]]);
              rot('LeftHand', [[1, 0, 0, wFlex]]);
            }
            glowBoneName = `${sidePref}Hand`;
          } else if (st.exerciseKey === 'functional_squat') {
            // Sentadilla funcional exacta: el solver de contacto al suelo mantiene ambos pies pegados a y=0
            const s = smoothWave;
            rot('RightUpLeg', [[1, 0, 0, -THREE.MathUtils.degToRad(66 * s)]]);
            rot('LeftUpLeg', [[1, 0, 0, -THREE.MathUtils.degToRad(66 * s)]]);
            rot('RightLeg', [[1, 0, 0, THREE.MathUtils.degToRad(98 * s)]]);
            rot('LeftLeg', [[1, 0, 0, THREE.MathUtils.degToRad(98 * s)]]);
            rot('RightFoot', [[1, 0, 0, -THREE.MathUtils.degToRad(32 * s)]]);
            rot('LeftFoot', [[1, 0, 0, -THREE.MathUtils.degToRad(32 * s)]]);
            rot('Spine', [[1, 0, 0, THREE.MathUtils.degToRad(20 * s)]]);
            rot('RightArm', [[0, 0, 1, 0.34], [1, 0, 0, -THREE.MathUtils.degToRad(76 * s)]]);
            rot('LeftArm', [[0, 0, 1, -0.34], [1, 0, 0, -THREE.MathUtils.degToRad(76 * s)]]);
            glowBoneName = 'RightLeg';
          }

          // ===================================================================
          // SOLVER ANALÍTICO DE CONTACTO AL PISO / COLCHONETA (CERO FLOTACIÓN)
          // ===================================================================
          avatarMasterGroup.updateMatrixWorld(true);
          if (isSupine) {
            // En decúbito supino: los hombros (Spine2) permanecen apoyados sobre la colchoneta (y = 0.145)
            const sp2 = bones.Spine2;
            if (sp2) {
              sp2.getWorldPosition(_vWorld);
              const targetShoulderY = 0.142; // superficie de colchoneta (0.036) + radio posterior torácico (0.106)
              const dy = targetShoulderY - _vWorld.y;
              avatarMasterGroup.position.y += dy * 0.45;
            }
          } else {
            // De pie: el punto más bajo de los pies (ToeBase) permanece exactamente pegado al piso (y = 0.036)
            const rt = bones.RightToeBase || bones.RightFoot;
            const lt = bones.LeftToeBase || bones.LeftFoot;
            if (rt && lt) {
              const pR = new THREE.Vector3();
              const pL = new THREE.Vector3();
              rt.getWorldPosition(pR);
              lt.getWorldPosition(pL);
              const minFootY = Math.min(pR.y, pL.y);
              const dy = 0.036 - minFootY;
              avatarMasterGroup.position.y += dy * 0.5;
            }
          }

          avatarMasterGroup.updateMatrixWorld(true);
          if (exerciseGlowSphere && bones[glowBoneName]) {
            bones[glowBoneName].getWorldPosition(_vWorld);
            exerciseGlowSphere.position.lerp(_vWorld, 0.25);
            exerciseGlowSphere.scale.setScalar(0.85 + Math.sin(t * 4.0) * 0.22);
          }
        }

        if (st.mode === 'bodymap') {
          avatarMasterGroup.updateMatrixWorld(true);
          const zoneMap = new Map((st.painZones || []).map((z) => [z.zone_id, z]));

          Object.entries(hotspotRefs).forEach(([zid, ref]) => {
            const b = bones[ref.def.bone];
            if (b) {
              b.getWorldPosition(_vWorld);
              const off = ref.def.offset || [0, 0, 0];
              const vOff = new THREE.Vector3(off[0], off[1], off[2]).applyQuaternion(avatarMasterGroup.quaternion);
              ref.core.position.copy(_vWorld).add(vOff);
              ref.halo.position.copy(ref.core.position);
              ref.ring.position.copy(ref.core.position);
              ref.ring.lookAt(camera.position);
            }

            const zData = zoneMap.get(zid);
            const eva = zData ? Number(zData.eva) || 0 : 0;
            const isSel = st.selectedZoneId === zid;
            const hex = getEvaColorHex(eva);

            ref.core.material.color.setHex(hex);
            ref.halo.material.color.setHex(hex);

            const baseScale = isSel ? 1.32 : eva >= 7 ? 1.18 : eva >= 4 ? 1.02 : eva >= 1 ? 0.88 : 0.58;
            const pulse = eva >= 4 || isSel ? 1 + Math.sin(t * (eva >= 7 ? 5.2 : 3.2)) * 0.2 : 1;
            ref.core.scale.setScalar(baseScale);
            ref.halo.scale.setScalar(baseScale * pulse);
            ref.halo.material.opacity = isSel ? 0.44 : eva > 0 ? 0.28 : 0.08;
            ref.ring.material.opacity = isSel ? 0.88 : 0;
            ref.ring.scale.setScalar(isSel ? 1 + Math.sin(t * 3.5) * 0.12 : 1);
          });
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(animId);
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', onResize);
      shaders.bodyDepthMat.dispose();
      shaders.bodyHoloMat.dispose();
      shaders.headDepthMat.dispose();
      shaders.headHoloMat.dispose();
      shaders.eyeMat.dispose();
      renderer.dispose();
      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [mode, height]);

  return (
    <div
      style={{
        position: 'relative',
        borderRadius: '18px',
        overflow: 'hidden',
        background: 'radial-gradient(ellipse at 50% 30%, #10323e 0%, #091d27 65%, #061219 100%)',
        border: '1px solid rgba(20, 184, 166, 0.28)',
        boxShadow: '0 18px 42px -24px rgba(15, 23, 42, 0.45)',
      }}
    >
      {/* Cabecera flotante (oculta en modo compacto móvil para visión 100% limpia del modelo 3D) */}
      {!compact && (
      <div
        style={{
          position: 'absolute',
          top: '12px',
          left: '14px',
          right: '14px',
          zIndex: 4,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            fontSize: '0.69rem',
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: '#5EEAD4',
            background: 'rgba(6, 17, 24, 0.72)',
            backdropFilter: 'blur(10px)',
            padding: '0.32rem 0.72rem',
            borderRadius: '999px',
            border: '1px solid rgba(94, 234, 212, 0.24)',
          }}
        >
          {title}
        </span>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', pointerEvents: 'auto' }}>
          {mode !== 'goniometry' && (
            <button
              type="button"
              onClick={() => setPostureOverride(effectivePosture === 'supine' ? 'standing' : 'supine')}
              style={{
                border: '1px solid rgba(94, 234, 212, 0.35)',
                background: effectivePosture === 'supine' ? 'rgba(13, 148, 136, 0.88)' : 'rgba(6, 17, 24, 0.74)',
                color: '#FFFFFF',
                borderRadius: '999px',
                padding: '0.3rem 0.68rem',
                fontSize: '0.71rem',
                fontWeight: 600,
              }}
            >
              {effectivePosture === 'supine' ? 'Colchoneta (Piso)' : 'De pie'}
            </button>
          )}
          {mode === 'exercise' && (
            <button
              type="button"
              onClick={() => setIsPlaying((v) => !v)}
              style={{
                border: '1px solid rgba(94, 234, 212, 0.35)',
                background: isPlaying ? 'rgba(13, 148, 136, 0.88)' : 'rgba(6, 17, 24, 0.74)',
                color: '#FFFFFF',
                borderRadius: '999px',
                padding: '0.3rem 0.68rem',
                fontSize: '0.71rem',
                fontWeight: 600,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
              }}
            >
              {isPlaying ? <Pause size={12} /> : <Play size={12} />}
              {isPlaying ? 'Pausar' : 'Reproducir'}
            </button>
          )}
          {['front', 'side', 'back'].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => {
                setAutoRotate(false);
                setPresetRequest({ view: v, nonce: Date.now() });
              }}
              style={{
                border: '1px solid rgba(94, 234, 212, 0.24)',
                background: 'rgba(6, 17, 24, 0.74)',
                color: '#E2E8F0',
                borderRadius: '999px',
                padding: '0.28rem 0.62rem',
                fontSize: '0.7rem',
                fontWeight: 600,
              }}
            >
              {v === 'front' ? 'Frontal' : v === 'side' ? 'Perfil' : 'Posterior'}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setAutoRotate((a) => !a)}
            style={{
              border: '1px solid rgba(94, 234, 212, 0.28)',
              background: autoRotate ? '#0D9488' : 'rgba(6, 17, 24, 0.74)',
              color: '#FFFFFF',
              borderRadius: '999px',
              padding: '0.28rem 0.62rem',
              fontSize: '0.7rem',
              fontWeight: 600,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.26rem',
            }}
          >
            <RotateCcw size={11} /> 360°
          </button>
        </div>
      </div>
      )}

      {compact && !hideControls && mode === 'exercise' && (
        <button
          type="button"
          onClick={() => setIsPlaying((v) => !v)}
          aria-label={isPlaying ? 'Pausar animación' : 'Reproducir animación'}
          style={{
            position: 'absolute',
            bottom: '12px',
            right: '12px',
            zIndex: 4,
            width: '36px',
            height: '36px',
            borderRadius: '12px',
            border: '1px solid rgba(94, 234, 212, 0.35)',
            background: 'rgba(6, 17, 24, 0.72)',
            backdropFilter: 'blur(8px)',
            color: '#5EEAD4',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          {isPlaying ? <Pause size={15} /> : <Play size={15} />}
        </button>
      )}

      {loadingModel && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 5,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.6rem',
            background: 'rgba(6, 18, 25, 0.65)',
            color: '#99F6E4',
            fontSize: '0.8rem',
            fontWeight: 600,
          }}
        >
          <Loader2 size={24} style={{ animation: 'spin 1s linear infinite' }} />
          <span>Cargando holograma anatómico 3D Higea...</span>
        </div>
      )}

      <div ref={mountRef} style={{ width: '100%', height: `${height}px`, cursor: 'grab' }} />

      {!compact && (
      <div
        style={{
          position: 'absolute',
          bottom: '10px',
          left: '14px',
          right: '14px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          fontSize: '0.71rem',
          color: 'rgba(226, 232, 240, 0.82)',
          pointerEvents: 'none',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
          <Eye size={12} color="#5EEAD4" />
          {mode === 'bodymap'
            ? 'Arrastra libremente en 3D · Rueda para zoom · Alterna De pie / Colchoneta'
            : mode === 'goniometry'
              ? `AROM activo: ${aromDeg}° (turquesa) · Objetivo funcional: ${targetDeg}° (ámbar) · Órbita 3D libre`
              : effectivePosture === 'supine'
                ? 'Ejercicio en colchoneta clínica 3D (decúbito supino) · Arrastra 360°'
                : 'Ejercicio de pie · Arrastra 360° y acerca con la rueda para ver la técnica'}
        </span>
        {mode === 'bodymap' && (
          <div style={{ display: 'inline-flex', gap: '10px', fontSize: '0.68rem' }}>
            <span><strong style={{ color: '#14B8A6' }}>●</strong> EVA 1–3</span>
            <span><strong style={{ color: '#F59E0B' }}>●</strong> EVA 4–6</span>
            <span><strong style={{ color: '#EF4444' }}>●</strong> EVA 7–10</span>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
