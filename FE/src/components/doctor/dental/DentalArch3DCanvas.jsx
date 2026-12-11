import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const UPPER_ORDER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
const LOWER_ORDER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];

/**
 * Proporciones anatómicas reales por pieza FDI (ISO 3950) calibradas a dentición humana adulta.
 */
const TOOTH_SPECS = {
  // Arcada Superior
  11: { kind: 'central_incisor', w: 0.25, h: 0.34, d: 0.16 },
  21: { kind: 'central_incisor', w: 0.25, h: 0.34, d: 0.16 },
  12: { kind: 'lateral_incisor', w: 0.20, h: 0.30, d: 0.15 },
  22: { kind: 'lateral_incisor', w: 0.20, h: 0.30, d: 0.15 },
  13: { kind: 'canine', w: 0.22, h: 0.33, d: 0.19 },
  23: { kind: 'canine', w: 0.22, h: 0.33, d: 0.19 },
  14: { kind: 'premolar', w: 0.21, h: 0.28, d: 0.235 },
  24: { kind: 'premolar', w: 0.21, h: 0.28, d: 0.235 },
  15: { kind: 'premolar', w: 0.205, h: 0.27, d: 0.23 },
  25: { kind: 'premolar', w: 0.205, h: 0.27, d: 0.23 },
  16: { kind: 'molar', w: 0.30, h: 0.265, d: 0.30 },
  26: { kind: 'molar', w: 0.30, h: 0.265, d: 0.30 },
  17: { kind: 'molar', w: 0.275, h: 0.25, d: 0.275 },
  27: { kind: 'molar', w: 0.275, h: 0.25, d: 0.275 },
  18: { kind: 'molar', w: 0.235, h: 0.225, d: 0.235 },
  28: { kind: 'molar', w: 0.235, h: 0.225, d: 0.235 },
  // Arcada Inferior
  41: { kind: 'lower_incisor', w: 0.166, h: 0.285, d: 0.145 },
  31: { kind: 'lower_incisor', w: 0.166, h: 0.285, d: 0.145 },
  42: { kind: 'lower_incisor', w: 0.18, h: 0.295, d: 0.15 },
  32: { kind: 'lower_incisor', w: 0.18, h: 0.295, d: 0.15 },
  43: { kind: 'canine', w: 0.205, h: 0.32, d: 0.18 },
  33: { kind: 'canine', w: 0.205, h: 0.32, d: 0.18 },
  44: { kind: 'premolar', w: 0.205, h: 0.275, d: 0.215 },
  34: { kind: 'premolar', w: 0.205, h: 0.275, d: 0.215 },
  45: { kind: 'premolar', w: 0.21, h: 0.27, d: 0.22 },
  35: { kind: 'premolar', w: 0.21, h: 0.27, d: 0.22 },
  46: { kind: 'molar', w: 0.31, h: 0.26, d: 0.28 },
  36: { kind: 'molar', w: 0.31, h: 0.26, d: 0.28 },
  47: { kind: 'molar', w: 0.285, h: 0.245, d: 0.265 },
  37: { kind: 'molar', w: 0.285, h: 0.245, d: 0.265 },
  48: { kind: 'molar', w: 0.24, h: 0.225, d: 0.235 },
  38: { kind: 'molar', w: 0.24, h: 0.225, d: 0.235 },
};

// Colores sRGB de alto contraste para Mapa Clínico IA
const CLINICAL_PALETTE = {
  healthy: { color: '#cbd5e1', emissive: '#000000', emissiveIntensity: 0.0 },
  caries_deep: { color: '#ef4444', emissive: '#dc2626', emissiveIntensity: 0.48 },
  endodontics: { color: '#dc2626', emissive: '#b91c1c', emissiveIntensity: 0.52 },
  caries_incipient: { color: '#f59e0b', emissive: '#d97706', emissiveIntensity: 0.38 },
  fracture: { color: '#fb923c', emissive: '#ea580c', emissiveIntensity: 0.38 },
  malocclusion: { color: '#fbbf24', emissive: '#d97706', emissiveIntensity: 0.34 },
  gingivitis: { color: '#f97316', emissive: '#c2410c', emissiveIntensity: 0.32 },
  restoration: { color: '#14b8a6', emissive: '#0d9488', emissiveIntensity: 0.38 },
  crown: { color: '#2dd4bf', emissive: '#0d9488', emissiveIntensity: 0.42 },
  implant: { color: '#38bdf8', emissive: '#0284c7', emissiveIntensity: 0.42 },
};

const VIEW_PRESETS = {
  front: { rotX: 0.05, rotY: 0.0 },
  upper: { rotX: -1.44, rotY: 0.0 },
  lower: { rotX: 1.44, rotY: 0.0 },
  side: { rotX: 0.07, rotY: 0.96 },
};

function setLinearSRGB(targetArr, idx, rSrgb, gSrgb, bSrgb) {
  const c = new THREE.Color().setRGB(
    THREE.MathUtils.clamp(rSrgb, 0, 1),
    THREE.MathUtils.clamp(gSrgb, 0, 1),
    THREE.MathUtils.clamp(bSrgb, 0, 1),
    THREE.SRGBColorSpace
  );
  targetArr[idx * 3] = c.r;
  targetArr[idx * 3 + 1] = c.g;
  targetArr[idx * 3 + 2] = c.b;
}

/**
 * Genera mapas procedurales orgánicos (punteado gingival tipo "cáscara de naranja"
 * y textura aterciopelada de papilas linguales) sin dependencias externas.
 */
function createOrganicBumpTexture(kind = 'gum') {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  // Semilla determinística rápida (LCG) para resultados consistentes y suaves
  let seed = kind === 'tongue' ? 48271 : 16807;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  if (kind === 'tongue') {
    // Papilas filiformes y fungiformes finas
    for (let i = 0; i < 2400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.8 + rand() * 1.9;
      const shade = Math.round(108 + rand() * 58);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.45)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Punteado sutil de encía adherida y micro-ondulaciones vasculares
    for (let i = 0; i < 950; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 1.2 + rand() * 3.2;
      const shade = Math.round(114 + rand() * 34);
      ctx.fillStyle = `rgba(${shade},${shade},${shade},0.28)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(kind === 'tongue' ? 5 : 4, kind === 'tongue' ? 5 : 2);
  return tex;
}

/**
 * Esculpe una corona dental humana hiper-definida estilo modelo anatómico clínico:
 * - Esmalte perlado limpio (#f8f7f3) con transición natural cálida hacia cuello cervical (#e8decb)
 * - Incisivos rectangulares-trapezoidales con cara labial tersa y fosa lingual anatómica
 * - Caninos con arista vestibular y cúspide roma natural
 * - Premolares bicúspides y molares con 4 cúspides marcadas, crestas marginales y surcos oclusales nítidos
 */
function buildAnatomicalToothGeometry(spec, isUpper) {
  const geo = new THREE.SphereGeometry(1, 36, 28);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const { kind, w, h, d } = spec;
  const hw = w * 0.53;
  const hh = h * 0.60;
  const hd = d * 0.53;

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i); // -1 raíz/cuello en encía -> +1 borde incisal / cara oclusal
    let z = pos.getZ(i); // +1 vestibular (frente), -1 lingual/palatino

    // Superelipse horizontal marcada para coronas anatómicas definidas (menos "bola")
    const pExp = kind === 'molar' ? 3.8 : kind === 'premolar' ? 2.8 : kind === 'canine' ? 2.4 : 3.5;
    const rHoriz = Math.hypot(x, z);
    if (rHoriz > 1e-4) {
      const superR = Math.pow(Math.pow(Math.abs(x), pExp) + Math.pow(Math.abs(z), pExp), 1 / pExp);
      const blend = kind === 'molar' ? 0.68 : kind.includes('incisor') ? 0.65 : 0.58;
      const factor = 1 + (rHoriz / Math.max(superR, 1e-4) - 1) * blend;
      x *= factor;
      z *= factor;
    }

    // Estrechamiento cervical suave donde la corona se ancla dentro del collar gingival
    const cervicalTaper = y < -0.05 ? 1 - Math.pow((-y - 0.05) / 0.95, 1.55) * 0.24 : 1;
    x *= cervicalTaper;
    z *= cervicalTaper;

    let fissureShade = 0;

    if (kind === 'central_incisor' || kind === 'lateral_incisor' || kind === 'lower_incisor') {
      // Perfil en pala nítido con borde incisal plano-suave y lóbulos vestibulares
      const incisalThin = y > -0.2 ? 1 - Math.pow((y + 0.2) / 1.2, 1.25) * 0.62 : 1;
      z *= incisalThin;
      // Aplanar ligeramente la cara vestibular para aspecto escultórico profesional
      if (z > 0.25) {
        z = 0.25 + (z - 0.25) * 0.78 + Math.cos(x * Math.PI * 2.2) * 0.025;
      }
      // Concavidad lingual/palatina (fosa lingual + cíngulo cervical)
      if (z < 0 && y > -0.25 && y < 0.85) {
        const scoop = Math.max(0, 1 - x * x * 1.45) * Math.sin(((y + 0.25) / 1.1) * Math.PI);
        z += scoop * 0.24;
      }
      // Borde incisal recto y limpio con esquinas sutilmente redondeadas
      if (y > 0.56) {
        const cornerRound = Math.pow(Math.abs(x), 3.4) * 0.09;
        y = 0.56 + (y - 0.56) * 0.44 - cornerRound;
      }
    } else if (kind === 'canine') {
      const tipTaper = y > 0.25 ? 1 - Math.pow((y - 0.25) / 0.75, 1.65) * 0.25 : 1;
      x *= tipTaper;
      z *= y > 0.15 ? 1 - ((y - 0.15) / 0.85) * 0.36 : 1;
      // Arista vestibular vertical clásica del canino humano
      if (z > 0) z += Math.exp(-x * x * 4.5) * 0.14 * (1 - Math.abs(y) * 0.25);
      if (y > 0.52) {
        y = 0.52 + (y - 0.52) * 0.5 + Math.exp(-x * x * 3.6) * 0.095 * ((y - 0.52) / 0.48);
      }
    } else if (kind === 'premolar') {
      if (y > 0.32) {
        const occlMask = (y - 0.32) / 0.68;
        const buccalCusp = Math.exp(-Math.pow(z - 0.48, 2) * 8.5 - x * x * 1.35) * 0.21;
        const lingualCusp = Math.exp(-Math.pow(z + 0.46, 2) * 9.0 - x * x * 1.45) * 0.17;
        const marginalRidges = Math.exp(-Math.pow(Math.abs(x) - 0.75, 2) * 14) * 0.06;
        const centralGroove = Math.exp(-z * z * 18.0) * 0.17 * (1 - x * x * 0.45);
        y = 0.32 + (y - 0.32) * 0.56 + (buccalCusp + lingualCusp + marginalRidges - centralGroove) * occlMask;
        fissureShade = Math.min(1, centralGroove * occlMask * 5.4);
      }
    } else if (kind === 'molar') {
      if (y > 0.28) {
        const occlMask = (y - 0.28) / 0.72;
        const c1 = Math.exp(-((x - 0.48) ** 2 + (z - 0.46) ** 2) * 5.6);
        const c2 = Math.exp(-((x + 0.48) ** 2 + (z - 0.46) ** 2) * 5.6);
        const c3 = Math.exp(-((x - 0.45) ** 2 + (z + 0.45) ** 2) * 5.8);
        const c4 = Math.exp(-((x + 0.45) ** 2 + (z + 0.45) ** 2) * 5.8);
        const cusps = (c1 + c2 + c3 + c4) * 0.22;
        const centralPit = Math.exp(-(x * x + z * z) * 8.5) * 0.22;
        const crossGroove = (Math.exp(-x * x * 24) + Math.exp(-z * z * 24)) * 0.095;
        y = 0.28 + (y - 0.28) * 0.52 + (cusps - centralPit - crossGroove) * occlMask;
        fissureShade = Math.min(1, (centralPit + crossGroove) * occlMask * 5.6);
      }
    }

    pos.setXYZ(i, x * hw, y * hh, z * hd);

    // Esmalte clínico perlado natural (limpio y luminoso como referencia Sketchfab, con sutil calidez cervical)
    const enamelT = THREE.MathUtils.clamp((y + 0.85) / 1.75, 0, 1);
    const rS = THREE.MathUtils.lerp(0.90, 0.99, enamelT) - fissureShade * 0.24;
    const gS = THREE.MathUtils.lerp(0.86, 0.985, enamelT) - fissureShade * 0.26;
    const bS = THREE.MathUtils.lerp(0.77, 0.965, enamelT) - fissureShade * 0.29;
    setLinearSRGB(colors, i, rS, gS, bS);
  }

  // Rotación rígida 180° en Z para dientes superiores: normales 100% hacia afuera (sin efecto hueco!)
  if (isUpper) {
    geo.rotateZ(Math.PI);
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('baseColor', new THREE.BufferAttribute(new Float32Array(colors), 3));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Pinta caries localizada realista en la fosa oclusal y/o cara vestibular frontal (según detección).
 */
function applyLocalizedLesionColors(mesh, status, isUpper, spec, cavitySurface = 'occlusal', cavityUv = null, cariesIntensity = 1) {
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const base = geo.attributes.baseColor;
  const col = geo.attributes.color;
  if (!base || !col) return;

  const intensity = THREE.MathUtils.clamp(cariesIntensity, 0, 1);

  const darkCaries = new THREE.Color('#140703');
  const amberHalo = new THREE.Color('#5a2910');
  const compositeFill = new THREE.Color('#f7f4ec');
  const plaqueTint = new THREE.Color('#c29958');

  const crownW = spec?.w || 0.24;
  const crownH = spec?.h || 0.28;
  const crownD = spec?.d || 0.22;
  const deepRadius = Math.max(0.085, Math.min(crownW, crownD) * 0.44);
  const incipRadius = Math.max(0.065, Math.min(crownW, crownD) * 0.34);

  const paintOcclusal = cavitySurface === 'occlusal' || cavitySurface === 'both';
  const paintLabial = cavitySurface === 'labial' || cavitySurface === 'both';
  const uPos = cavityUv?.u ?? 0;
  const vPos = cavityUv?.v ?? 0.45;
  const labCenterX = uPos * crownW * 0.34;
  const labCenterY = (0.5 - vPos) * crownH * 0.72;
  const labRadius = Math.max(0.068, crownW * 0.34);

  for (let i = 0; i < pos.count; i++) {
    let r = base.getX(i);
    let g = base.getY(i);
    let b = base.getZ(i);

    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const isOcclusalZone = isUpper ? y < -0.025 : y > 0.025;
    const radialDist = Math.hypot(x, z);

    if ((status === 'caries_deep' || status === 'endodontics') && intensity > 0.01) {
      if (paintOcclusal && isOcclusalZone && radialDist < deepRadius) {
        const k = Math.max(0, 1 - radialDist / deepRadius) * intensity;
        const inner = Math.pow(k, 1.35);
        const halo = Math.pow(k, 0.72);
        r = THREE.MathUtils.lerp(THREE.MathUtils.lerp(r, amberHalo.r, halo * 0.85), darkCaries.r, inner);
        g = THREE.MathUtils.lerp(THREE.MathUtils.lerp(g, amberHalo.g, halo * 0.85), darkCaries.g, inner);
        b = THREE.MathUtils.lerp(THREE.MathUtils.lerp(b, amberHalo.b, halo * 0.85), darkCaries.b, inner);
      }
      if (paintLabial && z > 0.015) {
        const dLab = Math.hypot(x - labCenterX, y - labCenterY);
        if (dLab < labRadius) {
          const k = Math.max(0, 1 - dLab / labRadius) * intensity;
          const inner = Math.pow(k, 1.4);
          const halo = Math.pow(k, 0.75);
          r = THREE.MathUtils.lerp(THREE.MathUtils.lerp(r, amberHalo.r, halo * 0.85), darkCaries.r, inner);
          g = THREE.MathUtils.lerp(THREE.MathUtils.lerp(g, amberHalo.g, halo * 0.85), darkCaries.g, inner);
          b = THREE.MathUtils.lerp(THREE.MathUtils.lerp(b, amberHalo.b, halo * 0.85), darkCaries.b, inner);
        }
      }
    } else if (status === 'caries_incipient' && intensity > 0.01) {
      if (paintOcclusal && isOcclusalZone && radialDist < incipRadius) {
        const k = Math.max(0, 1 - radialDist / incipRadius) * intensity;
        r = THREE.MathUtils.lerp(r, amberHalo.r, k * 0.82);
        g = THREE.MathUtils.lerp(g, amberHalo.g, k * 0.82);
        b = THREE.MathUtils.lerp(b, amberHalo.b, k * 0.82);
      }
      if (paintLabial && z > 0.015) {
        const dLab = Math.hypot(x - labCenterX, y - labCenterY);
        const incipLabR = labRadius * 0.85;
        if (dLab < incipLabR) {
          const k = Math.max(0, 1 - dLab / incipLabR) * intensity;
          r = THREE.MathUtils.lerp(r, amberHalo.r, k * 0.82);
          g = THREE.MathUtils.lerp(g, amberHalo.g, k * 0.82);
          b = THREE.MathUtils.lerp(b, amberHalo.b, k * 0.82);
        }
      }
    } else if (status === 'restoration' && isOcclusalZone && radialDist < deepRadius * 0.9) {
      const k = Math.max(0, 1 - radialDist / (deepRadius * 0.9));
      r = THREE.MathUtils.lerp(r, compositeFill.r, k * 0.8);
      g = THREE.MathUtils.lerp(g, compositeFill.g, k * 0.8);
      b = THREE.MathUtils.lerp(b, compositeFill.b, k * 0.8);
    } else if (status === 'gingivitis') {
      const isCervical = isUpper ? y > 0.05 : y < -0.05;
      if (isCervical) {
        r = THREE.MathUtils.lerp(r, plaqueTint.r, 0.4);
        g = THREE.MathUtils.lerp(g, plaqueTint.g, 0.4);
        b = THREE.MathUtils.lerp(b, plaqueTint.b, 0.4);
      }
    }

    col.setXYZ(i, r, g, b);
  }
  col.needsUpdate = true;
}

/**
 * Geometría orgánica natural de cavidad cariosa oscura en fosa oclusal
 * (contorno irregular realista, no estrella geométrica, mate para evitar reflejo blanco).
 */
function buildOrganicCavityGeometry(spec) {
  const geo = new THREE.SphereGeometry(1, 20, 14);
  const pos = geo.attributes.position;
  const rx = Math.max(0.036, (spec?.w || 0.24) * 0.205);
  const rz = Math.max(0.036, (spec?.d || 0.22) * 0.205);
  const ry = 0.015;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    // Irregularidad orgánica sutil siguiendo la fosa central sin forma artificial de trébol
    const organicOutline = 1 + 0.11 * Math.cos(ang * 3 + 0.7) + 0.07 * Math.sin(ang * 2 - 0.5) + 0.04 * Math.cos(ang * 5);
    pos.setXYZ(i, x * rx * organicOutline, y * ry, z * rz * organicOutline);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Curva parabólica anatómica humana en herradura compacta con sutil Curva de Spee.
 */
function computeArchPlacements(order, isUpper) {
  const halfLeft = order.slice(8);
  const halfRight = order.slice(0, 8).reverse();

  const curveWidth = isUpper ? 1.15 : 1.06;
  const curveDepth = isUpper ? 1.58 : 1.48;
  const zShift = isUpper ? -0.34 : -0.36;

  const sampleCurve = (s) => {
    const absS = Math.abs(s);
    const sign = s < 0 ? -1 : 1;
    const x = sign * curveWidth * Math.sin(absS * Math.PI * 0.56) * (1 - 0.04 * Math.pow(absS, 3));
    const z = curveDepth * Math.cos(absS * Math.PI * 0.57) + zShift - Math.pow(absS, 2.15) * 0.50;
    const speeY = (isUpper ? 1 : -1) * Math.pow(absS, 2) * 0.055;
    return new THREE.Vector3(x, speeY, z);
  };

  const samples = 260;
  const arcTable = [{ s: 0, dist: 0, pt: sampleCurve(0) }];
  let totalDist = 0;
  for (let i = 1; i <= samples; i++) {
    const s = i / samples;
    const pt = sampleCurve(s);
    totalDist += pt.distanceTo(arcTable[i - 1].pt);
    arcTable.push({ s, dist: totalDist, pt });
  }

  const getPointAtDist = (targetDist, sign) => {
    const clamped = Math.min(targetDist, totalDist - 0.001);
    let idx = 1;
    while (idx < arcTable.length - 1 && arcTable[idx].dist < clamped) idx++;
    const a = arcTable[idx - 1];
    const b = arcTable[idx];
    const frac = (clamped - a.dist) / Math.max(b.dist - a.dist, 1e-5);
    const s = THREE.MathUtils.lerp(a.s, b.s, frac) * sign;

    const p0 = sampleCurve(s);
    const pNext = sampleCurve(Math.min(1, s + 0.01));
    const pPrev = sampleCurve(Math.max(-1, s - 0.01));
    const tangent = pNext.clone().sub(pPrev).setY(0).normalize();
    const outward = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
    if (outward.dot(new THREE.Vector3(p0.x, 0, p0.z - zShift)) < 0) outward.negate();
    const rotY = Math.atan2(outward.x, outward.z);
    return { x: p0.x, y: p0.y, z: p0.z, rotY, outward, s };
  };

  const placements = new Map();
  const buildHalf = (list, sign) => {
    let cursor = 0.006;
    list.forEach((fdi) => {
      const spec = TOOTH_SPECS[fdi];
      const halfW = spec.w * 0.485;
      cursor += halfW;
      const p = getPointAtDist(cursor, sign);
      placements.set(fdi, { ...p, spec, halfSpanS: (spec.w / totalDist) * 0.5 });
      cursor += halfW + 0.004;
    });
  };

  buildHalf(halfLeft, 1);
  buildHalf(halfRight, -1);
  return { placements, sampleCurve, curveWidth, curveDepth, zShift };
}

/**
 * Construye una encía y reborde alveolar humano de altura completa (estilo Sketchfab):
 * - Cúpula labial/vestibular redondeada (sin corte recto plano!)
 * - Festoneado gingival profundo alrededor del cuello de cada pieza + papilas triangulares
 * - Eminencias radiculares verticales (juga alveolaria) sobre cada raíz presente
 * - Función `updateEdentulous(missingSet)` para aplanar en vivo el reborde donde falten piezas!
 */
function buildSculptedAlveolarJaw(isUpper, arch, gumBumpTex) {
  const { sampleCurve, placements } = arch;
  const uSteps = 120; // Alta resolución horizontal para festoneado y papilas súper nítidas
  const vSteps = 30;  // Alta resolución vertical para el volumen alveolar + collar cervical
  const dirY = isUpper ? 1 : -1;

  const toothSlots = Array.from(placements.entries()).map(([fdi, p]) => ({
    fdi,
    s: p.s,
    halfS: Math.max(0.028, p.halfSpanS),
    isCanineOrCentral: [11, 21, 13, 23, 33, 43].includes(fdi),
  }));

  const vertexCount = (uSteps + 1) * (vSteps + 1);
  const positions = new Float32Array(vertexCount * 3);
  const colors = new Float32Array(vertexCount * 3);
  const uvs = new Float32Array(vertexCount * 2);
  const indices = [];

  for (let i = 0; i < uSteps; i++) {
    for (let j = 0; j < vSteps; j++) {
      const a = i * (vSteps + 1) + j;
      const b = (i + 1) * (vSteps + 1) + j;
      const c = (i + 1) * (vSteps + 1) + (j + 1);
      const d = i * (vSteps + 1) + (j + 1);
      if (isUpper) {
        indices.push(a, d, b, b, d, c);
      } else {
        indices.push(a, b, d, b, c, d);
      }
    }
  }

  // Precalcular frames de la curva para recalcular rápido si cambian piezas ausentes
  const sliceFrames = [];
  for (let i = 0; i <= uSteps; i++) {
    const uFrac = i / uSteps;
    const s = (uFrac * 2 - 1) * 0.94;
    const absS = Math.abs(s);
    const center = sampleCurve(s);
    const next = sampleCurve(Math.min(1, s + 0.01));
    const prev = sampleCurve(Math.max(-1, s - 0.01));
    const tangent = next.clone().sub(prev).setY(0).normalize();
    const outward = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
    if (outward.dot(new THREE.Vector3(center.x, 0, center.z + 0.34)) < 0) outward.negate();
    sliceFrames.push({ uFrac, s, absS, center, outward });
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  const rebuildGeometry = (missingFdiSet = new Set()) => {
    const posAttr = geo.attributes.position;
    const colAttr = geo.attributes.color;
    const uvAttr = geo.attributes.uv;

    // Si los terceros molares (cordales 18/28 o 48/38) están ausentes, acortar suavemente la encía
    // justo detrás de los segundos molares (#17/#27 o #47/#37) para eliminar "cuernos" rosados vacíos
    const wisdomLeftMissing = isUpper ? missingFdiSet.has(28) : missingFdiSet.has(38);
    const wisdomRightMissing = isUpper ? missingFdiSet.has(18) : missingFdiSet.has(48);
    const maxPosS = wisdomLeftMissing ? 0.80 : 0.94;
    const maxNegS = wisdomRightMissing ? 0.80 : 0.94;

    let ptr = 0;
    for (let i = 0; i <= uSteps; i++) {
      const uFrac = i / uSteps;
      const rawS = uFrac * 2 - 1; // -1..+1
      const s = rawS < 0 ? rawS * maxNegS : rawS * maxPosS;
      const absS = Math.abs(s);
      const localMaxS = s < 0 ? maxNegS : maxPosS;
      const center = sampleCurve(s);
      const next = sampleCurve(Math.min(1, s + 0.01));
      const prev = sampleCurve(Math.max(-1, s - 0.01));
      const tangent = next.clone().sub(prev).setY(0).normalize();
      const outward = new THREE.Vector3(tangent.z, 0, -tangent.x).normalize();
      if (outward.dot(new THREE.Vector3(center.x, 0, center.z + 0.34)) < 0) outward.negate();

      // Evaluar influencia de cada pieza dental en esta posición 's' (festoneado, papila y eminencia radicular)
      let toothPeak = 0;
      let rootProminence = 0;
      let missingInfluence = 0;

      for (let t = 0; t < toothSlots.length; t++) {
        const slot = toothSlots[t];
        const dist = Math.abs(s - slot.s) / slot.halfS;
        if (dist > 1.35) continue;
        const bell = Math.exp(-dist * dist * 2.1);
        if (missingFdiSet.has(slot.fdi)) {
          missingInfluence = Math.max(missingInfluence, bell);
        } else {
          toothPeak = Math.max(toothPeak, bell);
          rootProminence = Math.max(rootProminence, bell * (slot.isCanineOrCentral ? 1.28 : 0.92));
        }
      }

      // Papila interdental = zona entre dos dientes presentes (donde toothPeak baja en los bordes del diente)
      const isMissingZone = missingInfluence > 0.45 && toothPeak < 0.35;
      const papillaBoost = isMissingZone ? 0 : Math.pow(1 - toothPeak, 1.8) * 0.058;
      // Collar cervical arqueado en U sobre cada diente presente
      const cervicalScallop = isMissingZone ? -0.025 : toothPeak * 0.052 - papillaBoost;

      // Suavizado redondeado de almohadilla retromolar justo detrás del último molar presente
      const distFromEnd = Math.max(0, localMaxS - absS);
      const endTaper = distFromEnd < 0.11 ? Math.max(0.28, 1 - Math.pow((0.11 - distFromEnd) / 0.11, 1.7) * 0.72) : 1;
      const baseHeight = (0.74 - absS * 0.14) * (0.72 + 0.28 * endTaper);
      const outerThickness = (0.205 + absS * 0.045) * endTaper;
      const innerThickness = (0.175 + absS * 0.04) * endTaper;

      for (let j = 0; j <= vSteps; j++) {
        const v = j / vSteps;
        // Perfil transversal anatómico continuo:
        // v = 0.00 -> borde superior/inferior interno de la base alveolar (cerrado y curvo hacia adentro)
        // v = 0.18..0.46 -> pared labial/vestibular con eminencias radiculares y mucosa alveolar
        // v = 0.50 -> cresta gingival / cuello dental con festoneado y papilas
        // v = 0.56..1.00 -> pared palatina / lingual que baja suavemente hacia paladar o piso de boca
        let lateral = 0;
        let heightFromCrest = 0; // >= 0 hacia la raíz (arriba en superior, abajo en inferior)
        let rootRidge = 0;

        if (v < 0.16) {
          // Cúpula superior/inferior redondeada del maxilar/mandíbula (evita borde plano cortado!)
          const k = v / 0.16; // 0 = atrás/arriba -> 1 = frente de la pared alveolar
          lateral = THREE.MathUtils.lerp(-0.18, outerThickness * 0.92, Math.sin(k * Math.PI * 0.5));
          heightFromCrest = baseHeight * (0.86 + 0.14 * Math.cos(k * Math.PI * 0.5));
        } else if (v <= 0.50) {
          // Pared vestibular principal desde el fondo del surco hasta el margen gingival
          const k = (v - 0.16) / 0.34; // 0 = base alta/baja -> 1 = margen del diente
          const bulge = Math.sin(k * Math.PI) * 0.055;
          // Eminencias radiculares verticales (juga alveolaria) más fuertes en el tercio medio-cervical
          const rootEnvelope = Math.sin(Math.pow(k, 0.85) * Math.PI);
          rootRidge = rootProminence * rootEnvelope * 0.036;
          // Reborde marginal grueso (collar gingival realista alrededor del diente)
          const collarBump = Math.exp(-Math.pow((k - 0.88) / 0.13, 2)) * (isMissingZone ? 0.005 : 0.026);
          lateral = outerThickness * (0.92 + bulge - Math.pow(k, 3.2) * 0.42) + rootRidge + collarBump;
          heightFromCrest =
            baseHeight * 0.86 * (1 - Math.pow(k, 1.08)) +
            cervicalScallop * Math.pow(k, 2.2) +
            (isMissingZone ? 0.032 * Math.pow(k, 2.0) : 0);
        } else if (v <= 0.58) {
          // Cresta gingival (pasa justo por debajo/encima de la base de la corona)
          const k = (v - 0.50) / 0.08;
          lateral = THREE.MathUtils.lerp(outerThickness * 0.52, -innerThickness * 0.52, k);
          heightFromCrest =
            (isMissingZone ? 0.042 : cervicalScallop * (1 - Math.sin(k * Math.PI) * 0.25)) +
            Math.sin(k * Math.PI) * (isMissingZone ? 0.015 : 0.028);
        } else {
          // Pared interna palatina / lingual descendiendo hacia bóveda del paladar o piso lingual
          const k = (v - 0.58) / 0.42;
          lateral = -innerThickness * (0.52 + Math.sin(k * Math.PI * 0.5) * 0.56);
          heightFromCrest = (isMissingZone ? 0.035 : cervicalScallop * (1 - k)) + Math.pow(k, 1.15) * (isUpper ? 0.24 : 0.26);
        }

        // Posición final en 3D
        const crestY = center.y + dirY * 0.115;
        const px = center.x + outward.x * lateral;
        const pz = center.z + outward.z * lateral;
        const py = crestY + dirY * heightFromCrest;

        posAttr.setXYZ(ptr, px, py, pz);
        uvAttr.setXY(ptr, uFrac * 3.5, v);

        // Coloración mucosa realista estilo Sketchfab (sRGB -> lineal):
        // Collar gingival salmón-coral luminoso (#f2868c) -> encía adherida (#e46670) -> mucosa alveolar rica (#c2424f)
        const collarZone = Math.exp(-Math.pow((v - 0.48) / 0.14, 2));
        const ridgeHighlight = rootRidge * 1.45;
        const vascularWave = Math.sin(s * 34 + v * 9) * 0.016;
        const innerShade = v > 0.62 ? (v - 0.62) * 0.34 : 0;

        const rS = THREE.MathUtils.lerp(0.79, 0.94, collarZone) + ridgeHighlight + vascularWave - innerShade * 0.35;
        const gS = THREE.MathUtils.lerp(0.28, 0.51, collarZone) + ridgeHighlight * 0.9 - innerShade * 0.24;
        const bS = THREE.MathUtils.lerp(0.33, 0.55, collarZone) + ridgeHighlight * 0.85 - innerShade * 0.24;
        setLinearSRGB(colAttr.array, ptr, rS, gS, bS);
        ptr++;
      }
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    geo.computeVertexNormals();
  };

  rebuildGeometry(new Set());

  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.24,
    metalness: 0.0,
    clearcoat: 0.92,
    clearcoatRoughness: 0.14,
    bumpMap: gumBumpTex || null,
    bumpScale: 0.008,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(geo, mat);
  return {
    mesh,
    rebuildGeometry,
    disposables: [geo, mat],
  };
}

/**
 * Construye el cierre interno suave de la encía inferior (piso sublingual limpio).
 */
function buildLowerMouthFloor(lowerArch, gumBumpTex) {
  const { sampleCurve } = lowerArch;
  const depthSteps = 22;
  const crossSteps = 20;
  const pos = [];
  const col = [];
  const idx = [];

  for (let id = 0; id <= depthSteps; id++) {
    const t = 0.04 + (id / depthSteps) * 0.74;
    const leftEdge = sampleCurve(-t);
    const rightEdge = sampleCurve(t);
    const avgY = (leftEdge.y + rightEdge.y) * 0.5;
    const avgZ = (leftEdge.z + rightEdge.z) * 0.5;
    const halfSpan = Math.abs(rightEdge.x) * 0.92;

    for (let ic = 0; ic <= crossSteps; ic++) {
      const k = (ic / crossSteps) * 2 - 1;
      const innerX = k * halfSpan;
      const bowZ = (1 - k * k) * (1 - t) * 0.11;
      const innerZ = avgZ + bowZ;
      const py = avgY - 0.34 + (1 - k * k) * 0.04;
      pos.push(innerX, py, innerZ);

      const c = new THREE.Color().setRGB(0.68, 0.25, 0.30, THREE.SRGBColorSpace);
      col.push(c.r, c.g, c.b);
    }
  }

  for (let id = 0; id < depthSteps; id++) {
    for (let ic = 0; ic < crossSteps; ic++) {
      const a = id * (crossSteps + 1) + ic;
      const b = (id + 1) * (crossSteps + 1) + ic;
      const c = (id + 1) * (crossSteps + 1) + (ic + 1);
      const d = id * (crossSteps + 1) + (ic + 1);
      idx.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const mat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.28,
    clearcoat: 0.78,
    clearcoatRoughness: 0.16,
    bumpMap: gumBumpTex || null,
    bumpScale: 0.006,
    side: THREE.DoubleSide,
  });

  return { mesh: new THREE.Mesh(geo, mat), disposables: [geo, mat] };
}

/**
 * Construye el paladar duro abovedado con rugas palatinas (siempre visible con arcada superior)
 * MÁS el velo del paladar, pilares amigdalinos, úvula 3D y cavidad orofaríngea oscura brillante
 * (estilo Sketchfab, oculta automáticamente en vistas espejo Superior/Inferior).
 */
function buildPalateAndOralCavity(upperArch, gumBumpTex) {
  const { sampleCurve } = upperArch;
  const hardPalateGroup = new THREE.Group();
  const disposables = [];

  // 1. Paladar duro transversal con bóveda realista, rafe medio y rugas palatinas
  const depthSteps = 28;
  const crossSteps = 26;
  const palPos = [];
  const palCol = [];
  const palIdx = [];

  for (let id = 0; id <= depthSteps; id++) {
    const t = 0.04 + (id / depthSteps) * 0.76;
    const leftEdge = sampleCurve(-t);
    const rightEdge = sampleCurve(t);
    const avgY = (leftEdge.y + rightEdge.y) * 0.5;
    const avgZ = (leftEdge.z + rightEdge.z) * 0.5;
    const halfSpan = Math.abs(rightEdge.x) * 0.93;

    for (let ic = 0; ic <= crossSteps; ic++) {
      const k = (ic / crossSteps) * 2 - 1;
      const innerX = k * halfSpan;
      const bowZ = (1 - k * k) * (1 - t) * 0.12;
      const innerZ = avgZ + bowZ;
      const centerWeight = Math.max(0, 1 - k * k);

      const vault = centerWeight * (0.10 + Math.sin(t * Math.PI * 0.85) * 0.24);
      const rugae =
        t > 0.10 && t < 0.54
          ? Math.sin(t * Math.PI * 12) * 0.015 * centerWeight * (1 - Math.exp(-k * k * 25) * 0.5)
          : 0;
      const py = avgY + 0.22 + vault + rugae;
      palPos.push(innerX, py, innerZ);

      const shade = 0.88 - t * 0.14 - centerWeight * 0.08;
      const c = new THREE.Color().setRGB(
        THREE.MathUtils.clamp(shade * 0.94, 0, 1),
        THREE.MathUtils.clamp(shade * 0.42, 0, 1),
        THREE.MathUtils.clamp(shade * 0.47, 0, 1),
        THREE.SRGBColorSpace
      );
      palCol.push(c.r, c.g, c.b);
    }
  }

  for (let id = 0; id < depthSteps; id++) {
    for (let ic = 0; ic < crossSteps; ic++) {
      const a = id * (crossSteps + 1) + ic;
      const b = (id + 1) * (crossSteps + 1) + ic;
      const c = (id + 1) * (crossSteps + 1) + (ic + 1);
      const d = id * (crossSteps + 1) + (ic + 1);
      palIdx.push(a, b, d, b, c, d);
    }
  }

  const palGeo = new THREE.BufferGeometry();
  palGeo.setAttribute('position', new THREE.Float32BufferAttribute(palPos, 3));
  palGeo.setAttribute('color', new THREE.Float32BufferAttribute(palCol, 3));
  palGeo.setIndex(palIdx);
  palGeo.computeVertexNormals();

  const palMat = new THREE.MeshPhysicalMaterial({
    vertexColors: true,
    roughness: 0.22,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
    bumpMap: gumBumpTex || null,
    bumpScale: 0.007,
    side: THREE.DoubleSide,
  });

  hardPalateGroup.add(new THREE.Mesh(palGeo, palMat));
  disposables.push(palGeo, palMat);

  return { hardPalateGroup, disposables };
}

/**
 * Visor 3D Anatómico Realista de la Boca Humana (WebGL Three.js · Estilo Sketchfab Clínico):
 * - Encías alveolares de altura completa con festoneado gingival, papilas y eminencias radiculares
 * - Lengua 3D carnosa, bóveda palatina con rugas, pilares fauciales, úvula y garganta brillante
 * - Articulación mandibular con bisagra ATM realista (Abrir mordida revela toda la cavidad oral!)
 * - 32 piezas FDI individuales interactivas: ausencias reales, apiñamiento 3D, caries y Mapa Clínico IA
 */
export default function DentalArch3DCanvas({
  teeth = [],
  selectedFdi = null,
  onSelectFdi,
  allowClearSelection = false,
  viewPreset = 'front',
  openBite = false,
  renderMode = 'realistic',
  scanning = false,
  height = 440,
}) {
  const mountRef = useRef(null);
  const labelRef = useRef(null);
  const teethRef = useRef(teeth);
  const selectedRef = useRef(selectedFdi);
  const viewPresetRef = useRef(viewPreset);
  const openBiteRef = useRef(openBite);
  const renderModeRef = useRef(renderMode);
  const scanningRef = useRef(scanning);
  const onSelectRef = useRef(onSelectFdi);
  const allowClearRef = useRef(allowClearSelection);
  const targetRotRef = useRef({ ...VIEW_PRESETS.front });

  useEffect(() => {
    teethRef.current = teeth;
  }, [teeth]);

  useEffect(() => {
    selectedRef.current = selectedFdi;
  }, [selectedFdi]);

  useEffect(() => {
    viewPresetRef.current = viewPreset;
    const preset = VIEW_PRESETS[viewPreset] || VIEW_PRESETS.front;
    targetRotRef.current = { ...preset };
  }, [viewPreset]);

  useEffect(() => {
    openBiteRef.current = openBite;
  }, [openBite]);

  useEffect(() => {
    renderModeRef.current = renderMode;
  }, [renderMode]);

  useEffect(() => {
    scanningRef.current = scanning;
  }, [scanning]);

  useEffect(() => {
    onSelectRef.current = onSelectFdi;
  }, [onSelectFdi]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return undefined;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.62;

    const camera = new THREE.PerspectiveCamera(
      32,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      40
    );
    camera.position.set(0, 0.04, 5.75);

    // Iluminación de estudio odontológico (luz principal cálida + relleno suave + luz intraoral frontal)
    scene.add(new THREE.AmbientLight(0xfff5f0, 0.5));

    const keyLight = new THREE.DirectionalLight(0xfffaf6, 1.55);
    keyLight.position.set(2.4, 3.6, 5.8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xffeef0, 0.65);
    fillLight.position.set(-3.8, -1.6, 4.4);
    scene.add(fillLight);

    const intraoralLight = new THREE.PointLight(0xfff6f2, 1.15, 7.5, 1.4);
    intraoralLight.position.set(0, 0.0, 2.35);
    scene.add(intraoralLight);

    const disposables = [];
    const gumBumpTex = createOrganicBumpTexture('gum');
    if (gumBumpTex) disposables.push(gumBumpTex);

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // Maxilar superior (solo encía + paladar interno + dientes)
    const upperGroup = new THREE.Group();
    rootGroup.add(upperGroup);

    // Mandíbula articulada con bisagra ATM realista detrás de los molares
    const jawPivot = new THREE.Group();
    jawPivot.position.set(0, 0.24, -1.85);
    rootGroup.add(jawPivot);

    const lowerGroup = new THREE.Group();
    lowerGroup.position.set(0, -0.24, 1.85);
    jawPivot.add(lowerGroup);

    const upperArch = computeArchPlacements(UPPER_ORDER, true);
    const lowerArch = computeArchPlacements(LOWER_ORDER, false);

    // Encías alveolares esculpidas con festoneado + eminencias radiculares dinámicas
    const upperJaw = buildSculptedAlveolarJaw(true, upperArch, gumBumpTex);
    const lowerJaw = buildSculptedAlveolarJaw(false, lowerArch, gumBumpTex);
    upperGroup.add(upperJaw.mesh);
    lowerGroup.add(lowerJaw.mesh);
    disposables.push(...upperJaw.disposables, ...lowerJaw.disposables);

    // Cierre interno limpio del paladar superior y base inferior (sin garganta, úvula ni lengua)
    const oralCavity = buildPalateAndOralCavity(upperArch, gumBumpTex);
    upperGroup.add(oralCavity.hardPalateGroup);
    disposables.push(...oralCavity.disposables);

    const lowerFloor = buildLowerMouthFloor(lowerArch, gumBumpTex);
    lowerGroup.add(lowerFloor.mesh);
    disposables.push(...lowerFloor.disposables);

    const toothEntries = new Map();
    const pickables = [];

    const gapHitGeo = new THREE.SphereGeometry(0.115, 10, 10);
    const lesionMarkerGeo = new THREE.SphereGeometry(0.05, 14, 14);
    const gumRingGeo = new THREE.TorusGeometry(0.115, 0.015, 10, 28);
    disposables.push(gapHitGeo, lesionMarkerGeo, gumRingGeo);

    const buildArchTeeth = (order, isUpper, parentGroup, placements) => {
      order.forEach((fdi) => {
        const place = placements.get(fdi);
        if (!place) return;

        const geo = buildAnatomicalToothGeometry(place.spec, isUpper);
        const mat = new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          color: 0xffffff,
          emissive: 0x000000,
          emissiveIntensity: 0,
          roughness: 0.14,
          metalness: 0.0,
          clearcoat: 0.92,
          clearcoatRoughness: 0.10,
          reflectivity: 0.85,
        });
        disposables.push(geo, mat);

        const pivot = new THREE.Group();
        const baseY = place.y + (isUpper ? 0.045 : -0.045);
        pivot.position.set(place.x, baseY, place.z);
        pivot.rotation.y = place.rotY;

        const mesh = new THREE.Mesh(geo, mat);
        mesh.userData = { fdi, isUpper };
        pivot.add(mesh);

        // Cavidad cariosa orgánica mate en la cara oclusal (Anatomía Realista)
        const cavityGeo = buildOrganicCavityGeometry(place.spec);
        const cavityMat = new THREE.MeshStandardMaterial({
          color: 0x1a0903,
          roughness: 0.94,
          metalness: 0.0,
        });
        const cavityMesh = new THREE.Mesh(cavityGeo, cavityMat);
        cavityMesh.position.y = isUpper ? -place.spec.h * 0.48 : place.spec.h * 0.48;
        cavityMesh.visible = false;
        mesh.add(cavityMesh);

        // Cavidad cariosa orgánica mate en la cara VESTIBULAR / FRONTAL (+Z) para incisivos y caninos
        const labialCavityMesh = new THREE.Mesh(cavityGeo, cavityMat);
        labialCavityMesh.rotation.order = 'YXZ';
        labialCavityMesh.rotation.x = Math.PI / 2;
        labialCavityMesh.position.set(0, 0, place.spec.d * 0.47);
        labialCavityMesh.visible = false;
        mesh.add(labialCavityMesh);
        disposables.push(cavityGeo, cavityMat);

        // Silueta guía de pieza ausente (solo en Mapa Clínico IA)
        const ghostMat = new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          wireframe: true,
          transparent: true,
          opacity: 0,
        });
        const ghostMesh = new THREE.Mesh(geo, ghostMat);
        ghostMesh.scale.setScalar(0.92);
        ghostMesh.visible = false;
        pivot.add(ghostMesh);

        // Marcador 3D pulsante de lesión cariosa (Mapa Clínico IA)
        const lesionMat = new THREE.MeshBasicMaterial({
          color: 0xff2e2e,
          transparent: true,
          opacity: 0,
        });
        const lesionDot = new THREE.Mesh(lesionMarkerGeo, lesionMat);
        lesionDot.position.y = isUpper ? -place.spec.h * 0.58 : place.spec.h * 0.58;
        lesionDot.visible = false;
        mesh.add(lesionDot);

        // Aro periodontal cervical (Mapa Clínico IA)
        const gumRingMat = new THREE.MeshBasicMaterial({
          color: 0xf97316,
          transparent: true,
          opacity: 0,
        });
        const gumRing = new THREE.Mesh(gumRingGeo, gumRingMat);
        gumRing.rotation.x = Math.PI / 2;
        gumRing.position.y = isUpper ? place.spec.h * 0.28 : -place.spec.h * 0.28;
        gumRing.visible = false;
        mesh.add(gumRing);

        // Hitbox invisible para inspeccionar espacios vacíos con clic
        const gapHitMat = new THREE.MeshBasicMaterial({ visible: false });
        const gapHit = new THREE.Mesh(gapHitGeo, gapHitMat);
        gapHit.position.y = isUpper ? 0.06 : -0.06;
        gapHit.userData = { fdi, isUpper, isGapHit: true };
        pivot.add(gapHit);

        disposables.push(ghostMat, lesionMat, gumRingMat, gapHitMat);
        parentGroup.add(pivot);

        toothEntries.set(fdi, {
          fdi,
          isUpper,
          spec: place.spec,
          pivot,
          mesh,
          cavityMesh,
          labialCavityMesh,
          cavityMat,
          ghostMesh,
          ghostMat,
          lesionDot,
          lesionMat,
          gumRing,
          gumRingMat,
          basePos: new THREE.Vector3(place.x, baseY, place.z),
          baseRotY: place.rotY,
          outward: place.outward,
          lastStatusKey: null,
        });
        pickables.push(mesh, gapHit);
      });
    };

    buildArchTeeth(UPPER_ORDER, true, upperGroup, upperArch.placements);
    buildArchTeeth(LOWER_ORDER, false, lowerGroup, lowerArch.placements);

    // Anillo láser sutil de escaneo intraoral
    const scanRingGeo = new THREE.TorusGeometry(1.92, 0.013, 12, 96);
    const scanRingMat = new THREE.MeshBasicMaterial({ color: 0x5eead4, transparent: true, opacity: 0 });
    const scanRing = new THREE.Mesh(scanRingGeo, scanRingMat);
    scanRing.rotation.x = Math.PI / 2;
    rootGroup.add(scanRing);
    disposables.push(scanRingGeo, scanRingMat);

    // Controles de órbita 360° + Raycaster respetando arcada oculta en Superior / Inferior
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const drag = { down: false, moved: false, lastX: 0, lastY: 0 };

    const onPointerDown = (e) => {
      drag.down = true;
      drag.moved = false;
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
    };

    const onPointerMove = (e) => {
      if (!drag.down) return;
      const dx = e.clientX - drag.lastX;
      const dy = e.clientY - drag.lastY;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) drag.moved = true;
      targetRotRef.current.rotY += dx * 0.008;
      targetRotRef.current.rotX = Math.max(-1.52, Math.min(1.52, targetRotRef.current.rotX + dy * 0.006));
      drag.lastX = e.clientX;
      drag.lastY = e.clientY;
    };

    const onPointerUp = (e) => {
      if (drag.down && !drag.moved) {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(pickables, false).filter((h) => {
          const entry = toothEntries.get(h.object.userData.fdi);
          if (!entry) return false;
          if (entry.isUpper && !upperGroup.visible) return false;
          if (!entry.isUpper && !jawPivot.visible) return false;
          if (h.object.userData.isGapHit) return !entry.mesh.visible;
          return entry.mesh.visible;
        });
        if (hits.length > 0 && typeof onSelectRef.current === 'function') {
          onSelectRef.current(hits[0].object.userData.fdi);
        } else if (allowClearRef.current && typeof onSelectRef.current === 'function') {
          onSelectRef.current(null);
        }
      }
      drag.down = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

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
    let lastMissingSignature = '';
    const clock = new THREE.Clock();
    const worldPos = new THREE.Vector3();

    const animate = () => {
      animId = window.requestAnimationFrame(animate);
      if (!isVisible) return;

      const t = clock.getElapsedTime();
      const teethList = teethRef.current || [];
      const teethMap = new Map(teethList.map((item) => [item.fdi, item]));
      const activeFdi = selectedRef.current;
      const isClinicalMode = renderModeRef.current === 'clinical';
      const preset = viewPresetRef.current;

      // Adaptar en vivo el festoneado y las eminencias radiculares de las encías si cambiaron las piezas ausentes
      const missingUpper = new Set();
      const missingLower = new Set();
      teethList.forEach((item) => {
        if (item.present === false || item.status === 'missing') {
          if (item.arch === 'upper') missingUpper.add(item.fdi);
          else missingLower.add(item.fdi);
        }
      });
      const sig = `${Array.from(missingUpper).sort().join(',')}|${Array.from(missingLower).sort().join(',')}`;
      if (sig !== lastMissingSignature) {
        lastMissingSignature = sig;
        upperJaw.rebuildGeometry(missingUpper);
        lowerJaw.rebuildGeometry(missingLower);
      }

      // Mostrar SOLO arcada superior en vista Superior y SOLO inferior en vista Inferior (como espejo dental)
      upperGroup.visible = preset !== 'lower';
      jawPivot.visible = preset !== 'upper';

      if (scanningRef.current) {
        targetRotRef.current.rotY += 0.014;
      }
      rootGroup.rotation.y += (targetRotRef.current.rotY - rootGroup.rotation.y) * 0.1;
      rootGroup.rotation.x += (targetRotRef.current.rotX - rootGroup.rotation.x) * 0.1;

      // Articulación mandibular realista en bisagra ATM:
      // - Mordida cerrada / reposo: leve separación natural (0.06 rad) que deja ver dientes superiores e inferiores
      // - Abrir mordida: apertura amplia realista (0.34 rad) estilo Sketchfab revelando lengua, paladar y úvula!
      let targetJawAngle = 0.06;
      let targetUpperY = 0.14;
      let targetUpperRotX = 0;
      let targetRootY = 0;
      let targetRootZ = 0;

      if (preset === 'upper') {
        targetJawAngle = 0;
        targetUpperY = -0.14;
        targetUpperRotX = 0;
        targetRootY = -0.16;
        targetRootZ = 0.06;
      } else if (preset === 'lower') {
        targetJawAngle = 0;
        targetUpperY = 0.14;
        targetUpperRotX = 0;
        targetRootY = 0.20;
        targetRootZ = 0.06;
      } else if (openBiteRef.current) {
        targetJawAngle = 0.30;
        targetUpperY = 0.18;
        targetUpperRotX = -0.06;
        targetRootY = 0.14;
        targetRootZ = -0.16;
      }

      jawPivot.rotation.x += (targetJawAngle - jawPivot.rotation.x) * 0.11;
      upperGroup.position.y += (targetUpperY - upperGroup.position.y) * 0.11;
      upperGroup.rotation.x += (targetUpperRotX - upperGroup.rotation.x) * 0.11;
      rootGroup.position.y += (targetRootY - rootGroup.position.y) * 0.11;
      rootGroup.position.z += (targetRootZ - rootGroup.position.z) * 0.11;
      lowerGroup.position.y = preset === 'lower' ? -0.12 : -0.34;
      lowerGroup.position.z = preset === 'lower' ? 1.85 : 1.79; // resalte natural superior sobre inferior

      if (scanningRef.current) {
        scanRing.position.y = Math.sin(t * 3.4) * 0.72;
        scanRingMat.opacity = 0.85;
      } else {
        scanRingMat.opacity += (0 - scanRingMat.opacity) * 0.12;
      }

      toothEntries.forEach((entry, fdi) => {
        const info = teethMap.get(fdi);
        const isPresent = info ? info.present !== false && info.status !== 'missing' : true;
        const isSelected = fdi === activeFdi;
        const isWisdom = [18, 28, 38, 48].includes(fdi);

        entry.mesh.visible = isPresent;

        const showGhost = !isPresent && !isWisdom && isClinicalMode;
        entry.ghostMesh.visible = showGhost;
        if (showGhost) {
          entry.ghostMat.opacity = isSelected ? 0.55 : 0.25;
          entry.ghostMat.color.setHex(isSelected ? 0x5eead4 : 0xf59e0b);
        }

        if (!isPresent) {
          entry.cavityMesh.visible = false;
          entry.labialCavityMesh.visible = false;
          entry.lesionDot.visible = false;
          entry.gumRing.visible = false;
          return;
        }

        const status = info?.status || 'healthy';
        const isAnterior = (fdi % 10) <= 3;
        const cavitySurface = info?.cavity_surface || (isAnterior ? 'labial' : 'occlusal');
        const cavityUv = info?.cavity_uv || null;
        const cariesScale = info?.caries_scale !== undefined ? THREE.MathUtils.clamp(info.caries_scale, 0, 1) : 1;
        const cariesQuant = Math.round(cariesScale * 14) / 14;
        const statusKey = `${status}|${cavitySurface}|${cavityUv?.u ?? 0}|${cavityUv?.v ?? 0}|${cariesQuant}`;
        if (entry.lastStatusKey !== statusKey) {
          applyLocalizedLesionColors(entry.mesh, status, entry.isUpper, entry.spec, cavitySurface, cavityUv, cariesQuant);
          entry.lastStatusKey = statusKey;
        }

        // Cavidad cariosa mate visible en Anatomía Realista (escala suave 1 -> 0 al simular restauración)
        const hasDeepCaries = status === 'caries_deep' || status === 'endodontics';
        const hasIncipCaries = status === 'caries_incipient';
        const showOcclusal = !isClinicalMode && cariesScale > 0.02 && (hasDeepCaries || hasIncipCaries) && (cavitySurface === 'occlusal' || cavitySurface === 'both');
        const showLabial = !isClinicalMode && cariesScale > 0.02 && (hasDeepCaries || hasIncipCaries) && (cavitySurface === 'labial' || cavitySurface === 'both');

        entry.cavityMesh.visible = showOcclusal;
        entry.labialCavityMesh.visible = showLabial;
        if (showOcclusal || showLabial) {
          entry.cavityMat.color.setHex(hasDeepCaries ? 0x1a0903 : 0x5c2f14);
        }
        if (showOcclusal) {
          const targetOccScale = (hasDeepCaries ? 1.04 : 0.68) * cariesScale;
          const nextOcc = entry.cavityMesh.scale.x + (targetOccScale - entry.cavityMesh.scale.x) * 0.14;
          entry.cavityMesh.scale.setScalar(nextOcc);
        }
        // Coordenadas exactas de cavidad labial/vestibular para modo realista y Mapa Clínico IA
        const labU = THREE.MathUtils.clamp(cavityUv?.u ?? 0, -0.78, 0.78);
        const labV = THREE.MathUtils.clamp(cavityUv?.v ?? 0.45, 0.14, 0.82);
        const lx = labU * entry.spec.w * 0.34;
        const ly = (0.5 - labV) * entry.spec.h * 0.72;
        const curvePull = Math.sqrt(Math.max(0.28, 1 - labU * labU * 0.65));
        const incisalFrac = entry.isUpper ? labV : 1 - labV;
        const thinFactor = entry.spec.kind.includes('incisor') ? 1 - incisalFrac * 0.32 : 1 - incisalFrac * 0.16;
        const lz = entry.spec.d * 0.49 * curvePull * thinFactor;

        if (showLabial) {
          entry.labialCavityMesh.position.set(lx, ly, lz);
          entry.labialCavityMesh.rotation.set(Math.PI / 2, labU * 0.42, 0);
          const targetLabScale = (hasDeepCaries ? 0.88 : 0.62) * cariesScale;
          const nextLab = entry.labialCavityMesh.scale.x + (targetLabScale - entry.labialCavityMesh.scale.x) * 0.14;
          entry.labialCavityMesh.scale.setScalar(nextLab);
        }

        // Alineación 3D real anclada firmemente dentro del reborde gingival + emersión suave de implantes en simulación
        const al = info?.alignment || {};
        const offZ = THREE.MathUtils.clamp(al.offsetZ || 0, -0.052, 0.052);
        const offY = THREE.MathUtils.clamp(al.offsetY || 0, -0.03, 0.03);
        const simEmerge = info?.sim_emerge !== undefined ? THREE.MathUtils.clamp(info.sim_emerge, 0, 1) : 1;
        const emergeLift = (1 - simEmerge) * 0.24;
        const targetX = entry.basePos.x + entry.outward.x * offZ;
        const targetZ = entry.basePos.z + entry.outward.z * offZ;
        const targetY = entry.basePos.y + (offY - emergeLift) * (entry.isUpper ? -1 : 1);

        entry.pivot.position.x += (targetX - entry.pivot.position.x) * 0.085;
        entry.pivot.position.y += (targetY - entry.pivot.position.y) * 0.085;
        entry.pivot.position.z += (targetZ - entry.pivot.position.z) * 0.085;

        entry.pivot.rotation.y += (entry.baseRotY + (al.rotY || 0) - entry.pivot.rotation.y) * 0.085;
        entry.mesh.rotation.z += ((al.tiltZ || 0) - entry.mesh.rotation.z) * 0.085;
        entry.mesh.rotation.x += ((al.tiltX || 0) - entry.mesh.rotation.x) * 0.085;

        const baseScale = (al.scale || 1) * (0.48 + simEmerge * 0.52);
        const targetScale = isSelected ? baseScale * 1.09 : baseScale;
        const s = entry.mesh.scale.x + (targetScale - entry.mesh.scale.x) * 0.095;
        entry.mesh.scale.setScalar(s);

        if (isClinicalMode) {
          const pal = CLINICAL_PALETTE[status] || CLINICAL_PALETTE.healthy;
          entry.mesh.material.color.set(pal.color);
          entry.mesh.material.emissive.set(isSelected ? '#14b8a6' : pal.emissive);
          const pulse = info?.severity === 'high' ? 0.16 * Math.sin(t * 4.5) : 0;
          entry.mesh.material.emissiveIntensity = (isSelected ? 0.55 : pal.emissiveIntensity) + pulse;

          const showLesion = status === 'caries_deep' || status === 'endodontics' || status === 'caries_incipient';
          entry.lesionDot.visible = showLesion;
          if (showLesion) {
            if (cavitySurface === 'labial') {
              entry.lesionDot.position.set(lx, ly, lz + 0.028);
            } else {
              entry.lesionDot.position.set(0, entry.isUpper ? -entry.spec.h * 0.58 : entry.spec.h * 0.58, 0);
            }
            entry.lesionMat.color.setHex(status === 'caries_incipient' ? 0xf59e0b : 0xff2e2e);
            entry.lesionMat.opacity = 0.85 + 0.15 * Math.sin(t * 5);
            entry.lesionDot.scale.setScalar(1 + 0.18 * Math.sin(t * 5));
          }

          const showGumRing = status === 'gingivitis' || (info?.pocket_mm || 0) >= 4;
          entry.gumRing.visible = showGumRing;
          if (showGumRing) {
            entry.gumRingMat.color.setHex(info?.bleeding ? 0xef4444 : 0xf59e0b);
            entry.gumRingMat.opacity = 0.88;
          }
        } else {
          entry.mesh.material.color.setHex(0xffffff);
          entry.mesh.material.emissive.setHex(isSelected ? 0x14b8a6 : 0x000000);
          entry.mesh.material.emissiveIntensity = isSelected ? 0.18 : 0;
          entry.lesionDot.visible = false;
          entry.gumRing.visible = false;
        }
      });

      // Posicionar etiqueta flotante limpia (oculta si pertenece a la arcada escondida)
      const activeEntry = toothEntries.get(activeFdi);
      if (activeEntry && labelRef.current) {
        const archVisible = activeEntry.isUpper ? upperGroup.visible : jawPivot.visible;
        labelRef.current.style.opacity = archVisible ? '1' : '0';
        if (archVisible) {
          activeEntry.pivot.getWorldPosition(worldPos);
          worldPos.project(camera);
          const cw = container.clientWidth;
          const ch = container.clientHeight;
          const sx = Math.max(92, Math.min(cw - 92, (worldPos.x * 0.5 + 0.5) * cw));
          const sy = Math.max(52, Math.min(ch - 36, (-worldPos.y * 0.5 + 0.5) * ch - 26));
          labelRef.current.style.transform = `translate3d(${sx}px, ${sy}px, 0) translate(-50%, -100%)`;
        }
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      window.cancelAnimationFrame(animId);
      obs.disconnect();
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      disposables.forEach((d) => d.dispose());
      envTex.dispose();
      pmrem.dispose();
      renderer.dispose();
      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const selectedTooth = (teeth || []).find((t) => t.fdi === selectedFdi);

  return (
    <div style={{ position: 'relative', width: '100%', height: `${height}px`, cursor: 'grab' }}>
      <div
        ref={mountRef}
        style={{ width: '100%', height: '100%' }}
        aria-label="Reconstrucción 3D anatómica de boca, encías, lengua y dientes del paciente"
      />

      {selectedTooth && (
        <div
          ref={labelRef}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            pointerEvents: 'none',
            zIndex: 6,
            backgroundColor: 'rgba(15, 23, 42, 0.9)',
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            border:
              selectedTooth.present === false
                ? '1px solid rgba(245, 158, 11, 0.7)'
                : selectedTooth.status === 'caries_deep'
                  ? '1px solid rgba(239, 68, 68, 0.75)'
                  : '1px solid rgba(94, 234, 212, 0.5)',
            borderRadius: '11px',
            padding: '0.38rem 0.72rem',
            whiteSpace: 'nowrap',
            boxShadow: '0 10px 26px -10px rgba(0, 0, 0, 0.55)',
            transition: 'opacity 180ms ease',
          }}
        >
          <div style={{ fontSize: '0.76rem', fontWeight: 600, color: '#FFFFFF' }}>
            Pieza #{selectedTooth.fdi} {selectedTooth.present === false ? '· Ausente' : ''}
          </div>
          <div
            style={{
              fontSize: '0.66rem',
              color:
                selectedTooth.present === false
                  ? '#FDE68A'
                  : selectedTooth.status === 'caries_deep'
                    ? '#FCA5A5'
                    : '#99F6E4',
            }}
          >
            {selectedTooth.name}
          </div>
        </div>
      )}
    </div>
  );
}
