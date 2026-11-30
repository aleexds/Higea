import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Esculpe un hemisferio cerebral anatómico con surcos y circunvoluciones orgánicas (gyri/sulci).
 */
function createHemisphereGeometry(side) {
  const geo = new THREE.SphereGeometry(0.4, 64, 48);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    let x = v.x * 0.7;
    let y = v.y * 0.84;
    let z = v.z * 1.18;

    if (side < 0 && x > 0) x *= 0.22;
    if (side > 0 && x < 0) x *= 0.22;

    if (z > 0) {
      x *= 1 - clamp(z / 0.65, 0, 1) * 0.16;
      y *= 1 - clamp(z / 0.75, 0, 1) * 0.08;
    }

    const fold1 = Math.sin(x * 17.0 + Math.cos(z * 11.0) * 1.8) * Math.cos(y * 15.0 + z * 8.0);
    const fold2 = Math.sin(z * 20.0 - y * 13.0 + side * 1.3) * Math.sin(x * 14.0 + y * 9.0);
    const fold3 = Math.cos((x + y + z) * 25.0);
    const displacement = fold1 * 0.022 + fold2 * 0.014 + fold3 * 0.006;

    const dir = new THREE.Vector3(x, y, z).normalize();
    x += dir.x * displacement;
    y += dir.y * displacement;
    z += dir.z * displacement;

    pos.setXYZ(i, x, y, z);
  }

  geo.computeVertexNormals();
  return geo;
}

/**
 * Complejo cerebral 3D completo dentro de la bóveda craneal (2 hemisferios compactos,
 * cerebelo, tallo encefálico, 96 nodos neuronales, axones sinápticos e impulsos eléctricos).
 */
function createNeuralBrainGroup() {
  const brainGroup = new THREE.Group();

  const cortexUniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0.16 },
    uGlowBoost: { value: 0.0 },
  };

  const cortexMaterial = new THREE.ShaderMaterial({
    uniforms: cortexUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform float uGlowBoost;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 1.9);

        float wave = 0.5 + 0.5 * sin(vLocalPos.z * 11.0 - uTime * 2.2 + vLocalPos.y * 6.0);
        float sulcusHighlight = pow(wave, 3.0) * (0.35 + uGlowBoost * 0.7);

        vec3 deepTeal = vec3(0.03, 0.32, 0.35);
        vec3 midTurquoise = vec3(0.08, 0.72, 0.65);
        vec3 neonAqua = vec3(0.58, 0.97, 0.92);

        vec3 col = mix(deepTeal, midTurquoise, fresnel * 0.85 + 0.25);
        col = mix(col, neonAqua, clamp(fresnel * 0.6 + sulcusHighlight * 0.55, 0.0, 1.0));

        float alpha = clamp((0.3 + fresnel * 0.62 + sulcusHighlight * 0.2) * uOpacity, 0.0, 0.95);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });

  const cortexWireMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#5eead4'),
    wireframe: true,
    transparent: true,
    opacity: 0.06,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const leftGeo = createHemisphereGeometry(-1);
  const rightGeo = createHemisphereGeometry(1);

  const leftHemi = new THREE.Mesh(leftGeo, cortexMaterial);
  leftHemi.position.set(-0.115, 0.04, -0.02);
  const leftWire = new THREE.Mesh(leftGeo, cortexWireMat);
  leftWire.position.copy(leftHemi.position);
  leftWire.scale.setScalar(1.008);

  const rightHemi = new THREE.Mesh(rightGeo, cortexMaterial);
  rightHemi.position.set(0.115, 0.04, -0.02);
  const rightWire = new THREE.Mesh(rightGeo, cortexWireMat);
  rightWire.position.copy(rightHemi.position);
  rightWire.scale.setScalar(1.008);

  brainGroup.add(leftHemi, rightHemi, leftWire, rightWire);

  // Cerebelo posterior
  const cerebellumGeo = new THREE.SphereGeometry(0.18, 32, 24);
  const cPos = cerebellumGeo.attributes.position;
  for (let i = 0; i < cPos.count; i++) {
    const x = cPos.getX(i) * 1.45;
    const y = cPos.getY(i) * 0.7 + Math.sin(cPos.getY(i) * 42.0) * 0.008;
    const z = cPos.getZ(i) * 0.92;
    cPos.setXYZ(i, x, y, z);
  }
  cerebellumGeo.computeVertexNormals();
  const cerebellum = new THREE.Mesh(cerebellumGeo, cortexMaterial);
  cerebellum.position.set(0, -0.24, -0.28);
  brainGroup.add(cerebellum);

  // Tallo encefálico
  const stemCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.1, -0.08),
    new THREE.Vector3(0, -0.32, -0.13),
    new THREE.Vector3(0, -0.56, -0.11),
  ]);
  const stemGeo = new THREE.TubeGeometry(stemCurve, 20, 0.068, 14, false);
  brainGroup.add(new THREE.Mesh(stemGeo, cortexMaterial));

  // Red sináptica de 96 neuronas + axones + impulsos eléctricos
  const neuronNodes = [];
  const nodeCount = 96;
  const nodePositions = new Float32Array(nodeCount * 3);
  for (let i = 0; i < nodeCount; i++) {
    const hemi = i % 2 === 0 ? -1 : 1;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    const r = 0.12 + Math.cbrt(Math.random()) * 0.27;

    const nx = hemi * (0.05 + Math.abs(r * Math.sin(phi) * Math.cos(theta)) * 0.8);
    const ny = 0.04 + r * Math.cos(phi) * 0.84;
    const nz = -0.02 + r * Math.sin(phi) * Math.sin(theta) * 1.1;

    neuronNodes.push(new THREE.Vector3(nx, ny, nz));
    nodePositions[i * 3] = nx;
    nodePositions[i * 3 + 1] = ny;
    nodePositions[i * 3 + 2] = nz;
  }

  const nodeGeo = new THREE.BufferGeometry();
  nodeGeo.setAttribute('position', new THREE.BufferAttribute(nodePositions, 3));
  const nodeMat = new THREE.PointsMaterial({
    color: new THREE.Color('#99f6e4'),
    size: 0.036,
    transparent: true,
    opacity: 0.25,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  brainGroup.add(new THREE.Points(nodeGeo, nodeMat));

  const edgePositions = [];
  const impulsePairs = [];
  for (let i = 0; i < nodeCount; i++) {
    let links = 0;
    for (let j = i + 1; j < nodeCount && links < 3; j++) {
      if (neuronNodes[i].distanceTo(neuronNodes[j]) < 0.22) {
        edgePositions.push(
          neuronNodes[i].x, neuronNodes[i].y, neuronNodes[i].z,
          neuronNodes[j].x, neuronNodes[j].y, neuronNodes[j].z
        );
        if (impulsePairs.length < 32) {
          impulsePairs.push({
            a: neuronNodes[i],
            b: neuronNodes[j],
            speed: 0.45 + Math.random() * 0.8,
            phase: Math.random(),
          });
        }
        links++;
      }
    }
  }

  const synapseGeo = new THREE.BufferGeometry();
  synapseGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
  const synapseMat = new THREE.LineBasicMaterial({
    color: new THREE.Color('#2dd4bf'),
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  brainGroup.add(new THREE.LineSegments(synapseGeo, synapseMat));

  const impulsePositions = new Float32Array(impulsePairs.length * 3);
  const impulseGeo = new THREE.BufferGeometry();
  impulseGeo.setAttribute('position', new THREE.BufferAttribute(impulsePositions, 3));
  const impulseMat = new THREE.PointsMaterial({
    color: new THREE.Color('#ffffff'),
    size: 0.056,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  brainGroup.add(new THREE.Points(impulseGeo, impulseMat));

  return {
    brainGroup,
    cortexUniforms,
    cortexWireMat,
    nodeMat,
    synapseMat,
    impulseMat,
    impulsePairs,
    impulseGeo,
    disposables: [
      leftGeo, rightGeo, cerebellumGeo, stemGeo, nodeGeo, synapseGeo, impulseGeo,
      cortexMaterial, cortexWireMat, nodeMat, synapseMat, impulseMat,
    ],
  };
}

/**
 * Shader de piel de cristal esculpido para Wolf3D_Head (cabeza 360° limpia, sin hombros ni papada):
 * - Piel turquesa-cristal sólida, pulida y tridimensional con brillos especulares blancos.
 * - Parpadeo orgánico real sobre los párpados superiores (coordenadas exactas de Wolf3D_Head:
 *   ojos en x = ±0.0305, y = 1.726, z > 0.095).
 * - Base del cuello con desvanecido limpio y pulido (y ∈ [1.521, 1.565]).
 */
function createCrystallineSkinShader() {
  const uniforms = {
    uOpacity: { value: 1.0 },
    uTime: { value: 0.0 },
    uBlink: { value: 0.0 },
  };

  const vertexShader = `
      uniform float uBlink;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 pos = position;
        vec3 norm = normal;

        // Parpadeo natural sobre los párpados superiores de Wolf3D_Head (ojos en x = ±0.0305, y = 1.726)
        float dxR = (pos.x - 0.0305) / 0.017;
        float dxL = (pos.x + 0.0305) / 0.017;
        float eyeXMask = exp(-dxR * dxR) + exp(-dxL * dxL);
        float frontEyeMask = smoothstep(0.088, 0.104, pos.z);

        // Solo el párpado superior desciende suavemente para cubrir el ojo durante uBlink
        float upperLidY = (pos.y - 1.734) / 0.0085;
        float upperLidMask = eyeXMask * exp(-upperLidY * upperLidY) * frontEyeMask;

        pos.y -= upperLidMask * uBlink * 0.0145;
        pos.z += upperLidMask * uBlink * 0.0032;
        norm = normalize(norm + vec3(0.0, upperLidMask * uBlink * 0.25, 0.0));

        vLocalPos = pos;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        vNormal = normalize(mat3(modelMatrix) * norm);
        vViewDir = normalize(cameraPosition - worldPos.xyz);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `;

  // Depth Pre-Pass: escribe únicamente la superficie frontal más cercana al Z-buffer
  // para ocluir al 100% la lengua/cavidad bucal y los globos oculares desde perfil o espalda.
  const depthMaterial = new THREE.ShaderMaterial({
    uniforms,
    colorWrite: false,
    depthWrite: true,
    depthTest: true,
    side: THREE.FrontSide,
    vertexShader,
    fragmentShader: `
      void main() {
        gl_FragColor = vec4(0.0);
      }
    `,
  });

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    depthFunc: THREE.LessEqualDepth,
    side: THREE.FrontSide,
    vertexShader,
    fragmentShader: `
      uniform float uOpacity;
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);

        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 2.05);
        float sharpRim = pow(1.0 - ndv, 4.0);

        // Iluminación de estudio de 3 puntos para modelar pómulos, mandíbula, nariz y labios
        vec3 L1 = normalize(vec3(0.46, 0.68, 0.84));
        vec3 L2 = normalize(vec3(-0.78, 0.26, 0.44));
        vec3 L3 = normalize(vec3(0.0, 0.45, -0.92));

        float diff1 = max(dot(N, L1), 0.0);
        float diff2 = max(dot(N, L2), 0.0);
        float wrap1 = clamp((dot(N, L1) + 0.34) / 1.34, 0.0, 1.0);
        float backTrans = pow(clamp(dot(-V, L3) * 0.5 + 0.5, 0.0, 1.0), 2.0) * fresnel;

        // Especulares de vidrio esculpido pulido
        vec3 H1 = normalize(L1 + V);
        vec3 H2 = normalize(L2 + V);
        vec3 H3 = normalize(L3 + V);

        float specSoft = pow(max(dot(N, H1), 0.0), 18.0) * 0.36;
        float specCrisp = pow(max(dot(N, H1), 0.0), 115.0) * 1.15;
        float specFill = pow(max(dot(N, H2), 0.0), 38.0) * 0.40;
        float specRim = pow(max(dot(N, H3), 0.0), 30.0) * 0.52;

        // Reflejos cristalinos fluidos en sienes y perfil del cuello (estilo referencia)
        float glassFlow = 0.5 + 0.5 * sin(vLocalPos.y * 65.0 + vLocalPos.z * 48.0 + uTime * 0.4);
        float sideSculpt = smoothstep(0.032, 0.088, abs(vLocalPos.x));

        // Paleta oficial Higea en piel de cristal pulido
        vec3 shadowTeal = vec3(0.032, 0.35, 0.37);
        vec3 midTeal = vec3(0.072, 0.61, 0.57);
        vec3 crystalSkin = vec3(0.60, 0.91, 0.89);
        vec3 highlightIce = vec3(0.93, 0.99, 0.99);
        vec3 pureWhite = vec3(1.0, 1.0, 1.0);

        vec3 col = mix(shadowTeal, midTeal, smoothstep(0.04, 0.62, wrap1));
        col = mix(col, crystalSkin, smoothstep(0.34, 0.95, diff1 * 0.85 + diff2 * 0.28));
        col = mix(col, vec3(0.045, 0.53, 0.50), fresnel * 0.72);
        col += vec3(0.06, 0.34, 0.32) * glassFlow * sideSculpt * 0.24;
        col += vec3(0.18, 0.78, 0.72) * backTrans * 0.44;

        col += highlightIce * (specSoft + specFill * 0.7);
        col += pureWhite * specCrisp;
        col += vec3(0.65, 0.98, 0.94) * (sharpRim * 0.52 + specRim * 0.65);

        // Desvanecido limpio en la base inferior del cuello
        float bottomFade = smoothstep(1.521, 1.568, vLocalPos.y);

        float skinAlpha = clamp((0.82 + fresnel * 0.16 + specCrisp * 0.15) * bottomFade * uOpacity, 0.0, 0.98);
        gl_FragColor = vec4(col, skinAlpha);
      }
    `,
  });

  return { material, depthMaterial, uniforms };
}

/**
 * Shader cristalino limpio para los ojos abiertos (EyeLeft / EyeRight):
 * Misma gama cristalina turquesa del resto del modelo (sin pupilas negras) y brillo especular limpio.
 */
function createCrystalEyeShader() {
  const uniforms = {
    uOpacity: { value: 1.0 },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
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
      uniform float uOpacity;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        vec3 N = normalize(vNormal);
        vec3 V = normalize(vViewDir);
        vec3 L1 = normalize(vec3(0.46, 0.68, 0.84));
        vec3 L2 = normalize(vec3(-0.78, 0.26, 0.44));
        vec3 H1 = normalize(L1 + V);

        float ndv = clamp(dot(N, V), 0.0, 1.0);
        float diff1 = max(dot(N, L1), 0.0);
        float diff2 = max(dot(N, L2), 0.0);
        float fresnel = pow(1.0 - ndv, 2.0);
        float irisRing = smoothstep(0.76, 0.96, ndv);
        float catchlight = pow(max(dot(N, H1), 0.0), 120.0) * 1.15;

        // Misma paleta cristalina turquesa luminosa del rostro (cero negro)
        vec3 scleraCrystal = vec3(0.68, 0.94, 0.92);
        vec3 irisTurquoise = vec3(0.24, 0.78, 0.74);
        vec3 rimTeal = vec3(0.08, 0.62, 0.58);

        vec3 col = mix(scleraCrystal, irisTurquoise, irisRing * 0.65);
        col = mix(col, rimTeal, fresnel * 0.55);
        col += vec3(0.14, 0.24, 0.24) * (diff1 * 0.45 + diff2 * 0.2);
        col += vec3(1.0, 1.0, 1.0) * catchlight;

        gl_FragColor = vec4(col, 0.92 * uOpacity);
      }
    `,
  });

  return { material, uniforms };
}

/**
 * Escena 3D principal:
 * - Modelo humanoide 360° limpio (Wolf3D_Head + EyeLeft + EyeRight): sin hombros, sin papada,
 *   sin cavidades internas raras, ojos abiertos cristalinos y parpadeo orgánico real.
 * - Cerebro 3D anatómico con hemisferios, cerebelo, sinapsis e impulsos eléctricos dentro.
 * - Coreografía lenta y cinematográfica sincronizada al scroll.
 */
export default function GlassHeadScene({ progressRef, onModelReady }) {
  const mountRef = useRef(null);
  const onModelReadyRef = useRef(onModelReady);
  onModelReadyRef.current = onModelReady;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const prefersReducedMotion =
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
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      34,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.03,
      60
    );
    camera.position.set(0, 0.06, 4.4);

    const headGroup = new THREE.Group();
    scene.add(headGroup);

    // 1. Cerebro 3D ubicado anatómicamente en la bóveda craneal superior
    const brain = createNeuralBrainGroup();
    brain.brainGroup.position.set(0, 0.34, -0.06);
    brain.brainGroup.scale.setScalar(0.76);
    headGroup.add(brain.brainGroup);

    // 2. Micro-partículas neurales internas (se revelan al entrar en la cabeza)
    const dustCount = 110;
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      const r = 0.18 + Math.random() * 0.9;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      dustPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      dustPos[i * 3 + 1] = 0.3 + r * Math.cos(phi) * 0.78;
      dustPos[i * 3 + 2] = -0.06 + r * Math.sin(phi) * Math.sin(theta);
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    const dustMat = new THREE.PointsMaterial({
      color: new THREE.Color('#5eead4'),
      size: 0.022,
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const dustPoints = new THREE.Points(dustGeo, dustMat);
    headGroup.add(dustPoints);

    // 3. Shaders de piel cristalina + ojos cristalinos abiertos
    const skinGlass = createCrystallineSkinShader();
    const eyeGlass = createCrystalEyeShader();

    let disposed = false;
    let headDepthMesh = null;
    const eyeMeshes = [];
    const clonedGeometries = [];
    const loader = new GLTFLoader();

    loader.load(
      '/models/rpm-head.glb',
      (gltf) => {
        if (disposed) return;

        let headGeo = null;
        let leftEyeGeo = null;
        let rightEyeGeo = null;

        // Extraer únicamente la geometría estática limpia de cabeza + ojos (ignorando torso, ropa, barba y dientes)
        gltf.scene.traverse((child) => {
          if (!child.isMesh) return;
          const name = (child.name || '').toLowerCase();
          if (name === 'wolf3d_head') {
            headGeo = child.geometry.clone();
          } else if (name === 'eyeleft') {
            leftEyeGeo = child.geometry.clone();
          } else if (name === 'eyeright') {
            rightEyeGeo = child.geometry.clone();
          }
        });

        if (!headGeo) return;

        // Aplicar una ligera sonrisa serena desde el morph target original si existe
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
        // Limpiar atributos de skinning/morph no usados para render estático ultra limpio
        headGeo.deleteAttribute('skinIndex');
        headGeo.deleteAttribute('skinWeight');
        headGeo.morphAttributes = {};
        if (!headGeo.attributes.normal) headGeo.computeVertexNormals();
        clonedGeometries.push(headGeo);

        const box = new THREE.Box3().setFromBufferAttribute(headGeo.attributes.position);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const maxDim = Math.max(size.x, size.y, size.z) || 1;
        const targetHeight = 2.24;
        const scale = targetHeight / maxDim;

        const shellPivot = new THREE.Group();
        shellPivot.scale.setScalar(scale);
        shellPivot.position.set(-center.x * scale, -center.y * scale + 0.04, -center.z * scale);

        // 1. Depth Pre-Pass (renderOrder 1): ocluye lengua/cavidad bucal y ojos traseros por Z-buffer
        headDepthMesh = new THREE.Mesh(headGeo, skinGlass.depthMaterial);
        headDepthMesh.renderOrder = 1;
        shellPivot.add(headDepthMesh);

        // 2. Piel cristalina visible (renderOrder 2)
        const headMesh = new THREE.Mesh(headGeo, skinGlass.material);
        headMesh.renderOrder = 2;
        shellPivot.add(headMesh);

        // 3. Ojos abiertos cristalinos (renderOrder 2, ocluidos por el depth pre-pass desde perfil/espalda)
        [leftEyeGeo, rightEyeGeo].forEach((eyeGeo) => {
          if (!eyeGeo) return;
          eyeGeo.deleteAttribute('skinIndex');
          eyeGeo.deleteAttribute('skinWeight');
          eyeGeo.morphAttributes = {};
          if (!eyeGeo.attributes.normal) eyeGeo.computeVertexNormals();
          clonedGeometries.push(eyeGeo);
          const eyeMesh = new THREE.Mesh(eyeGeo, eyeGlass.material);
          eyeMesh.renderOrder = 2;
          eyeMeshes.push(eyeMesh);
          shellPivot.add(eyeMesh);
        });

        // Cerebro se renderiza después al abrirse el cráneo (renderOrder 3)
        brain.brainGroup.renderOrder = 3;
        headGroup.add(shellPivot);
        if (typeof onModelReadyRef.current === 'function') {
          onModelReadyRef.current();
        }
      },
      undefined,
      () => {
        if (typeof onModelReadyRef.current === 'function') {
          onModelReadyRef.current();
        }
      }
    );

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    let animId = 0;
    let smoothedProgress = progressRef.current || 0;
    const clock = new THREE.Clock();
    const tmpVec = new THREE.Vector3();

    const animate = () => {
      animId = window.requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const targetProgress = progressRef.current || 0;

      // Seguimiento suave de la línea de tiempo automática (sin seguimiento al cursor)
      smoothedProgress += (targetProgress - smoothedProgress) * (prefersReducedMotion ? 0.4 : 0.11);

      // Parpadeo orgánico real cada ~4.4 segundos
      let blinkAmount = 0;
      if (!prefersReducedMotion) {
        const cycle = t % 4.4;
        if (cycle > 4.14) {
          blinkAmount = Math.sin(((cycle - 4.14) / 0.26) * Math.PI);
        }
      }
      skinGlass.uniforms.uBlink.value = blinkAmount;
      skinGlass.uniforms.uTime.value = t;
      brain.cortexUniforms.uTime.value = t;

      // Impulsos sinápticos animados en el cerebro
      if (!prefersReducedMotion) {
        const impArr = brain.impulseGeo.attributes.position.array;
        for (let i = 0; i < brain.impulsePairs.length; i++) {
          const pair = brain.impulsePairs[i];
          const u = (t * pair.speed * 0.55 + pair.phase) % 1;
          tmpVec.lerpVectors(pair.a, pair.b, u);
          impArr[i * 3] = tmpVec.x;
          impArr[i * 3 + 1] = tmpVec.y;
          impArr[i * 3 + 2] = tmpVec.z;
        }
        brain.impulseGeo.attributes.position.needsUpdate = true;
      }

      // === COREOGRAFÍA LENTA EN 4 FASES ===
      const rotateT = smoothstep(0.0, 0.38, smoothedProgress);
      const baseRotY = rotateT * Math.PI;

      const enterSkullT = smoothstep(0.38, 0.62, smoothedProgress);
      const flyBrainT = smoothstep(0.58, 0.80, smoothedProgress);
      const finalFadeOut = smoothstep(0.74, 0.84, smoothedProgress);

      const idleFloat = prefersReducedMotion ? 0 : Math.sin(t * 0.8) * 0.025;
      headGroup.position.y = idleFloat - enterSkullT * 0.05;
      headGroup.rotation.y = baseRotY;
      headGroup.rotation.x = 0.02;

      // Cámara lenta: frente (4.4) -> nuca (1.2) -> travesía por el cerebro (-0.65)
      camera.position.z = 4.4 - enterSkullT * 3.2 - flyBrainT * 1.85;
      camera.position.y = 0.06 + enterSkullT * 0.26;
      camera.fov = 34 + enterSkullT * 14 + flyBrainT * 22;
      camera.updateProjectionMatrix();

      // Piel y ojos cristalinos sólidos afuera -> se aclaran suavemente al cruzar hacia el cerebro
      const glassFade = 1 - smoothstep(0.45, 0.60, smoothedProgress);
      skinGlass.uniforms.uOpacity.value = glassFade;
      // Ocultar ojos limpiamente al girar hacia atrás para garantizar cero transparencias por la nuca
      const facingFront = smoothstep(-0.15, 0.35, Math.cos(headGroup.rotation.y));
      eyeGlass.uniforms.uOpacity.value = glassFade * facingFront;
      eyeMeshes.forEach((em) => {
        em.visible = glassFade * facingFront > 0.02;
      });
      if (headDepthMesh) {
        headDepthMesh.visible = glassFade > 0.72;
      }

      // Cerebro: aparece con protagonismo real al cruzar hacia el interior de la cabeza
      const brainPresence = 1 - finalFadeOut;
      const brainReveal = smoothstep(0.40, 0.56, smoothedProgress);
      brain.brainGroup.visible = brainReveal * brainPresence > 0.01;
      brain.cortexUniforms.uOpacity.value = brainReveal * brainPresence;
      brain.cortexUniforms.uGlowBoost.value = enterSkullT * 0.9 + flyBrainT * 0.4;
      brain.cortexWireMat.opacity = (0.04 + enterSkullT * 0.24) * brainReveal * brainPresence;
      brain.nodeMat.opacity = (0.2 + enterSkullT * 0.8) * brainReveal * brainPresence;
      brain.synapseMat.opacity = (0.1 + enterSkullT * 0.66) * brainReveal * brainPresence;
      brain.impulseMat.opacity = (0.25 + enterSkullT * 0.75) * brainReveal * brainPresence;

      const brainPulse = prefersReducedMotion ? 1 : 1 + Math.sin(t * 1.4) * 0.015;
      brain.brainGroup.scale.setScalar((0.76 + enterSkullT * 0.28 + flyBrainT * 0.48) * brainPulse);
      dustPoints.rotation.y = t * 0.06;
      dustMat.opacity = (0.06 + enterSkullT * 0.65) * brainPresence;

      container.style.opacity = String(brainPresence);
      headGroup.visible = brainPresence > 0.005;

      if (brainPresence > 0.005) {
        renderer.render(scene, camera);
      }
    };

    animate();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      clonedGeometries.forEach((g) => g.dispose());
      brain.disposables.forEach((d) => d.dispose());
      dustGeo.dispose();
      dustMat.dispose();
      skinGlass.material.dispose();
      skinGlass.depthMaterial.dispose();
      eyeGlass.material.dispose();
      renderer.dispose();
      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [progressRef]);

  return (
    <div
      ref={mountRef}
      aria-label="Cabeza humana cristalina 3D con cerebro neural de Higea"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      }}
    />
  );
}
