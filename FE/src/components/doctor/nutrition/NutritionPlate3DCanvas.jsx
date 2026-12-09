import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const QUADRANT_META = [
  { key: 'vegetables', label: 'Vegetales y Fibra', hex: '#10B981', colorInt: 0x10b981 },
  { key: 'protein', label: 'Proteína Magra', hex: '#F43F5E', colorInt: 0xf43f5e },
  { key: 'carbs', label: 'Carbohidratos', hex: '#F59E0B', colorInt: 0xf59e0b },
  { key: 'fats', label: 'Grasas Saludables', hex: '#84CC16', colorInt: 0x84cc16 },
];

// Radio útil interior del plato clínico estándar de 25 cm (11 cm de pozo interior ≈ 0.78 u)
const PLATE_WELL_RADIUS = 0.78;
const TOTAL_FOOD_AREA = Math.PI * PLATE_WELL_RADIUS * PLATE_WELL_RADIUS * 0.76; // ~1.45 u²

// ============================================================================
// UTILIDADES DE TEXTURAS PBR PROCEDURALES (COLOR + BUMP + SOMBRA DE CONTACTO)
// ============================================================================
function makeCanvasTexture(size, drawFn, repeat = 1, isSRGB = true) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  drawFn(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  if (repeat !== 1) tex.repeat.set(repeat, repeat);
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Proyección UV planar superior (eje Y) para evitar el remolino polar de SphereGeometry.
 */
function applyPlanarTopUVs(geo, halfX, halfZ) {
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const invX = 1 / Math.max(0.001, halfX * 2);
  const invZ = 1 / Math.max(0.001, halfZ * 2);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * invX + 0.5, pos.getZ(i) * invZ + 0.5);
  }
  uv.needsUpdate = true;
}

/**
 * Normaliza los porcentajes de plateSplit para que sumen exactamente 1.0
 */
function normalizePlateSplit(split = {}) {
  const raw = {
    vegetables: Math.max(0, Number(split.vegetables ?? 40)),
    protein: Math.max(0, Number(split.protein ?? 30)),
    carbs: Math.max(0, Number(split.carbs ?? 20)),
    fats: Math.max(0, Number(split.fats ?? 10)),
  };
  const sum = raw.vegetables + raw.protein + raw.carbs + raw.fats;
  if (sum <= 0) return { vegetables: 0.4, protein: 0.3, carbs: 0.2, fats: 0.1 };
  return {
    vegetables: raw.vegetables / sum,
    protein: raw.protein / sum,
    carbs: raw.carbs / sum,
    fats: raw.fats / sum,
  };
}

/**
 * Calcula la escala horizontal exacta (sXZ = sqrt(A_objetivo / A_base)) y vertical suavizada
 * para que la huella 2D del alimento sobre el plato de 25 cm corresponda exactamente al % indicado.
 */
function exactAreaScale(fraction, baseArea) {
  if (fraction <= 0.005) return { sXZ: 0, sY: 0 };
  const targetArea = fraction * TOTAL_FOOD_AREA;
  const sXZ = THREE.MathUtils.clamp(Math.sqrt(targetArea / baseArea), 0.42, 1.48);
  const sY = THREE.MathUtils.clamp(0.76 + 0.24 * sXZ, 0.72, 1.18);
  return { sXZ, sY };
}

function createFoodTextures() {
  const shadowTex = makeCanvasTexture(128, (ctx, s) => {
    const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.08, s / 2, s / 2, s * 0.5);
    g.addColorStop(0, 'rgba(15, 23, 28, 0.54)');
    g.addColorStop(0.58, 'rgba(15, 23, 28, 0.24)');
    g.addColorStop(1, 'rgba(15, 23, 28, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }, 1, false);

  const stonewareTex = makeCanvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#ece7dd';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1200; i++) {
      const a = 0.04 + Math.random() * 0.09;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(120, 110, 96, ${a})` : `rgba(255, 252, 245, ${a})`;
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 0.6 + Math.random() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 1);

  const pintoTex = makeCanvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#6e5644';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1500; i++) {
      const x = Math.random() * s;
      const y = Math.random() * s;
      const r = Math.random();
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.random() * Math.PI);
      if (r < 0.55) {
        ctx.fillStyle = 'rgba(35, 22, 14, 0.35)';
        ctx.beginPath();
        ctx.ellipse(1.5, 1.5, 9.5, 4.0, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = r < 0.24 ? '#f2e8d8' : r < 0.42 ? '#dcc7ab' : '#c6ab89';
        ctx.beginPath();
        ctx.ellipse(0, 0, 9.0, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (r < 0.90) {
        ctx.fillStyle = '#18100d';
        ctx.beginPath();
        ctx.ellipse(0, 0, 10.5, 6.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(130, 100, 88, 0.45)';
        ctx.beginPath();
        ctx.ellipse(-2.5, -2.0, 4.5, 2.0, -0.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (r < 0.965) {
        ctx.fillStyle = '#237530';
        ctx.fillRect(-5, -3, 10, 6);
      } else {
        ctx.fillStyle = '#cf2e22';
        ctx.fillRect(-4.5, -4, 9, 8);
      }
      ctx.restore();
    }
  }, 1);

  const grainBump = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#606060';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1100; i++) {
      ctx.save();
      ctx.translate(Math.random() * s, Math.random() * s);
      ctx.rotate(Math.random() * Math.PI);
      ctx.fillStyle = Math.random() > 0.3 ? '#d8d8d8' : '#2a2a2a';
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.5, 2.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }, 2, false);

  const grainTex = makeCanvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#bca076';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1800; i++) {
      ctx.save();
      ctx.translate(Math.random() * s, Math.random() * s);
      ctx.rotate(Math.random() * Math.PI);
      ctx.fillStyle = 'rgba(70, 50, 25, 0.28)';
      ctx.beginPath();
      ctx.ellipse(1.2, 1.2, 8.2, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      const pick = Math.random();
      ctx.fillStyle = pick > 0.55 ? '#f2e6cf' : pick > 0.2 ? '#dfcaa5' : '#c6a77a';
      ctx.beginPath();
      ctx.ellipse(0, 0, 7.8, 3.3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = '#2d7a36';
      ctx.fillRect(Math.random() * s, Math.random() * s, 6, 3);
    }
  }, 1);

  const chickenTex = makeCanvasTexture(512, (ctx, s) => {
    const grad = ctx.createRadialGradient(s * 0.45, s * 0.45, s * 0.05, s * 0.5, s * 0.5, s * 0.62);
    grad.addColorStop(0, '#d89248');
    grad.addColorStop(0.55, '#bd6e2a');
    grad.addColorStop(1, '#8c4416');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 550; i++) {
      ctx.fillStyle = Math.random() > 0.5
        ? `rgba(250, 200, 130, ${0.06 + Math.random() * 0.1})`
        : `rgba(85, 32, 8, ${0.08 + Math.random() * 0.14})`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 26, 4);
    }
    for (let d = -s; d < s * 2; d += 76) {
      ctx.strokeStyle = 'rgba(54, 21, 7, 0.82)';
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + s * 0.52, s);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(32, 11, 3, 0.65)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + s * 0.52, s);
      ctx.stroke();
    }
    for (let i = 0; i < 95; i++) {
      ctx.fillStyle = i % 3 === 0 ? '#1f2937' : '#26692e';
      ctx.fillRect(Math.random() * s, Math.random() * s, 5 + Math.random() * 4, 2.5);
    }
  }, 1);

  const searBump = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#a0a0a0';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 500; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#c4c4c4' : '#787878';
      ctx.fillRect(Math.random() * s, Math.random() * s, 14, 3);
    }
    ctx.strokeStyle = '#383838';
    ctx.lineWidth = 9;
    for (let d = -s; d < s * 2; d += 38) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + s * 0.52, s);
      ctx.stroke();
    }
  }, 1, false);

  const salmonTex = makeCanvasTexture(512, (ctx, s) => {
    const grad = ctx.createLinearGradient(0, 0, s, s);
    grad.addColorStop(0, '#ee734b');
    grad.addColorStop(0.55, '#db5c36');
    grad.addColorStop(1, '#b94422');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(255, 226, 208, 0.58)';
    ctx.lineWidth = 5;
    for (let y = 18; y < s; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.3, y - 10, s * 0.7, y + 10, s, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(84, 28, 12, 0.68)';
    ctx.lineWidth = 14;
    for (let d = -s; d < s * 2; d += 88) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + s * 0.45, s);
      ctx.stroke();
    }
    for (let i = 0; i < 75; i++) {
      ctx.fillStyle = '#256c2e';
      ctx.fillRect(Math.random() * s, Math.random() * s, 6, 3);
    }
  }, 1);

  const whiteFishTex = makeCanvasTexture(512, (ctx, s) => {
    const grad = ctx.createRadialGradient(s * 0.48, s * 0.48, s * 0.08, s * 0.5, s * 0.5, s * 0.62);
    grad.addColorStop(0, '#edd4a2');
    grad.addColorStop(0.55, '#d5a864');
    grad.addColorStop(1, '#a97434');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(255, 245, 224, 0.45)';
    ctx.lineWidth = 4;
    for (let y = 20; y < s; y += 28) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(s * 0.35, y - 8, s * 0.65, y + 8, s, y);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(118, 66, 20, 0.68)';
    ctx.lineWidth = 13;
    for (let d = -s; d < s * 2; d += 82) {
      ctx.beginPath();
      ctx.moveTo(d, 0);
      ctx.lineTo(d + s * 0.48, s);
      ctx.stroke();
    }
    for (let i = 0; i < 110; i++) {
      ctx.fillStyle = i % 5 === 0 ? '#b93815' : '#246b2f';
      ctx.fillRect(Math.random() * s, Math.random() * s, 6, 3.5);
    }
  }, 1);

  const scrambledEggTex = makeCanvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#eab322';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 420; i++) {
      const pick = Math.random();
      ctx.fillStyle = pick > 0.55 ? '#fcd856' : pick > 0.2 ? '#df9916' : '#c67c0e';
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 10 + Math.random() * 22, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 85; i++) {
      ctx.fillStyle = i % 4 === 0 ? '#cc2b1e' : '#1e6b2d';
      ctx.save();
      ctx.translate(Math.random() * s, Math.random() * s);
      ctx.rotate(Math.random() * Math.PI);
      ctx.fillRect(-6, -3.5, 12, 7);
      ctx.restore();
    }
  }, 1);

  const sweetPotatoTex = makeCanvasTexture(256, (ctx, s) => {
    const g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, '#ea6c1a');
    g.addColorStop(0.6, '#cf5210');
    g.addColorStop(1, '#8c2d08');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = Math.random() > 0.4 ? 'rgba(65, 22, 5, 0.35)' : 'rgba(255, 175, 80, 0.28)';
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 4 + Math.random() * 10, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = '#25662d';
      ctx.fillRect(Math.random() * s, Math.random() * s, 5, 2);
    }
  }, 1);

  const yogurtTex = makeCanvasTexture(512, (ctx, s) => {
    ctx.fillStyle = '#f8f4ec';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(210, 48, 72, 0.28)';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.arc(s * 0.5, s * 0.5, s * 0.24, 0.4, Math.PI * 1.65);
    ctx.stroke();
    for (let i = 0; i < 360; i++) {
      ctx.fillStyle = Math.random() > 0.35 ? '#201e1c' : '#57534e';
      ctx.beginPath();
      ctx.ellipse(Math.random() * s, Math.random() * s, 3.8, 2.2, Math.random() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 1);

  const cucumberTex = makeCanvasTexture(256, (ctx, s) => {
    const cx = s / 2;
    ctx.fillStyle = '#185923';
    ctx.beginPath(); ctx.arc(cx, cx, s * 0.49, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c4e8ae';
    ctx.beginPath(); ctx.arc(cx, cx, s * 0.43, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9fd681';
    ctx.beginPath(); ctx.arc(cx, cx, s * 0.25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#eefae4';
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(cx + Math.cos(a) * s * 0.14, cx + Math.sin(a) * s * 0.14, 9, 4.5, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 1);

  const tableTex = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#12242e';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1600; i++) {
      ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.028})`;
      ctx.fillRect(Math.random() * s, Math.random() * s, 3, 2);
    }
  }, 3);

  // 11. Galleta horneada crujiente (cracker / galleta integral o soda con perforaciones y bordes dorados)
  const crackerTex = makeCanvasTexture(256, (ctx, s) => {
    const g = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.1, s * 0.5, s * 0.5, s * 0.65);
    g.addColorStop(0, '#e9c88c');
    g.addColorStop(0.7, '#d9ab62');
    g.addColorStop(1, '#b57b32');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    // Motitas de grano / horneado / sal marina
    for (let i = 0; i < 360; i++) {
      ctx.fillStyle = i % 5 === 0 ? 'rgba(255, 250, 238, 0.55)' : `rgba(128, 76, 24, ${0.12 + Math.random() * 0.16})`;
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 1 + Math.random() * 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // 9 perforaciones clásicas de galleta horneada
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const px = s * (0.26 + c * 0.24);
        const py = s * (0.26 + r * 0.24);
        ctx.fillStyle = '#7c4a18';
        ctx.beginPath();
        ctx.arc(px, py, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 232, 185, 0.45)';
        ctx.beginPath();
        ctx.arc(px - 2, py - 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, 1);

  // 12. Pan / Tostada artesanal dorada
  const breadTex = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#dcb575';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 480; i++) {
      ctx.fillStyle = Math.random() > 0.45 ? 'rgba(130, 78, 28, 0.24)' : 'rgba(248, 230, 194, 0.32)';
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 2 + Math.random() * 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 1);

  // 13. Carne / Bistec a la parrilla sellado
  const steakTex = makeCanvasTexture(256, (ctx, s) => {
    const g = ctx.createRadialGradient(s * 0.5, s * 0.5, s * 0.08, s * 0.5, s * 0.5, s * 0.65);
    g.addColorStop(0, '#6b341e');
    g.addColorStop(0.65, '#4d2212');
    g.addColorStop(1, '#2f1208');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = 'rgba(22, 8, 3, 0.8)';
    ctx.lineWidth = 10;
    for (let d = -s; d < s * 2; d += 44) {
      ctx.beginPath(); ctx.moveTo(d, 0); ctx.lineTo(d + s * 0.6, s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(d, s); ctx.lineTo(d + s * 0.6, 0); ctx.stroke();
    }
  }, 1);

  // 14. Tortilla de maíz tostada
  const tortillaTex = makeCanvasTexture(256, (ctx, s) => {
    ctx.fillStyle = '#ecd088';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 120; i++) {
      ctx.fillStyle = Math.random() > 0.25 ? 'rgba(145, 92, 28, 0.22)' : 'rgba(72, 38, 12, 0.45)';
      ctx.beginPath();
      ctx.arc(Math.random() * s, Math.random() * s, 4 + Math.random() * 14, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 1);

  return {
    shadowTex,
    stonewareTex,
    pintoTex,
    grainBump,
    grainTex,
    chickenTex,
    searBump,
    salmonTex,
    whiteFishTex,
    scrambledEggTex,
    sweetPotatoTex,
    yogurtTex,
    cucumberTex,
    tableTex,
    crackerTex,
    breadTex,
    steakTex,
    tortillaTex,
  };
}

// ============================================================================
// CONSTRUCTORES DE ALIMENTOS 3D CALIBRADOS POR ÁREA REAL (PLATO 25 CM)
// ============================================================================
function addContactShadow(parent, shadowTex, rx, rz, x, z, opacity = 0.4) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(rx * 2, rz * 2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.0022, z);
  parent.add(mesh);
}

/**
 * Montículo de arroz / gallo pinto / quinoa.
 * Huella base: π × 0.34² ≈ 0.363 u²
 */
function buildMound(tex, bumpTex, radius = 0.34, height = 0.155, roughness = 0.74) {
  const geo = new THREE.SphereGeometry(radius, 40, 24, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const edgeFactor = Math.min(1, y / (radius * 0.35));
    const organic = (Math.sin(x * 26) * Math.cos(z * 26) + Math.sin((x - z) * 19)) * 0.01 * edgeFactor;
    const ny = Math.max(0, y * (height / radius) + organic);
    const rimRipple = 1 + Math.sin(Math.atan2(z, x) * 5) * 0.04;
    pos.setXYZ(i, x * rimRipple, ny, z * rimRipple);
  }
  applyPlanarTopUVs(geo, radius * 1.05, radius * 1.05);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    bumpMap: bumpTex,
    bumpScale: 0.018,
    roughness,
    metalness: 0.02,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Filete sellado a la parrilla (pollo, corvina o salmón).
 * Huella base: π × (0.31) × (0.19) ≈ 0.185 u² (calibrado para crecer según % exacto de proteína)
 */
function buildSearedFillet(tex, bumpTex, length = 0.62, width = 0.38, thickness = 0.11, isFish = false) {
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 40, 24);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * (length * 0.5);
    let y = pos.getY(i) * (thickness * 0.5);
    let z = pos.getZ(i) * (width * 0.5);
    const nx = x / (length * 0.5);
    if (isFish) {
      const taper = 1.0 - Math.max(0, nx) * 0.3;
      z *= taper;
    } else {
      const taper = 1.0 - Math.max(0, nx) * 0.22;
      z *= taper;
      z += Math.sin(nx * 1.4) * 0.02;
    }
    if (y < 0) y *= 0.3;
    else y += Math.sin(x * 16) * Math.cos(z * 16) * 0.005;
    pos.setXYZ(i, x, y + thickness * 0.18, z);
  }
  applyPlanarTopUVs(geo, length * 0.52, width * 0.54);
  geo.computeVertexNormals();

  const mat = new THREE.MeshPhysicalMaterial({
    map: tex,
    bumpMap: bumpTex,
    bumpScale: 0.014,
    roughness: 0.34,
    metalness: 0.02,
    clearcoat: 0.35,
    clearcoatRoughness: 0.32,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);

  const herbMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.55 });
  const sprig = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const needle = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.032, 4, 6), herbMat);
    needle.position.set((i - 2.5) * 0.024, 0, (i % 2 ? 1 : -1) * 0.016);
    needle.rotation.set(Math.PI / 2, 0, (i % 2 ? 0.65 : -0.65));
    sprig.add(needle);
  }
  sprig.position.set(-0.02, thickness * 0.68, 0.01);
  sprig.rotation.y = 0.4;
  group.add(sprig);

  return group;
}

function buildLemonWedge() {
  const g = new THREE.Group();
  const rind = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.095, 0.032, 24, 1, false, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.52 })
  );
  const pith = new THREE.Mesh(
    new THREE.CylinderGeometry(0.086, 0.086, 0.034, 24, 1, false, 0, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.55 })
  );
  const pulp = new THREE.Mesh(
    new THREE.CylinderGeometry(0.077, 0.077, 0.036, 24, 1, false, 0, Math.PI),
    new THREE.MeshPhysicalMaterial({ color: 0xfde047, roughness: 0.16, clearcoat: 0.65 })
  );
  g.add(rind, pith, pulp);
  g.rotation.z = Math.PI / 2;
  g.rotation.y = 0.55;
  return g;
}

/**
 * Abanico de aguacate Hass con número exacto de láminas proporcional al % de grasas saludables.
 * Huella base (para 4 láminas): ~0.125 u²
 */
function buildAvocadoFan(sliceCount = 4) {
  const group = new THREE.Group();
  const fleshMat = new THREE.MeshPhysicalMaterial({ color: 0x94c935, roughness: 0.34, clearcoat: 0.28 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0x223b16, roughness: 0.72 });

  const count = THREE.MathUtils.clamp(Math.round(sliceCount), 2, 7);
  const halfSpan = (count - 1) * 0.5;

  for (let i = 0; i < count; i++) {
    const offset = i - halfSpan;
    const slice = new THREE.Group();

    const shape = new THREE.Shape();
    shape.absarc(0, 0, 0.145, -0.35, Math.PI * 0.76, false);
    shape.absarc(0.014, 0.014, 0.064, Math.PI * 0.76, -0.35, true);
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.025,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    const mesh = new THREE.Mesh(geo, fleshMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = true;
    slice.add(mesh);

    const peelShape = new THREE.Shape();
    peelShape.absarc(0, 0, 0.156, -0.35, Math.PI * 0.76, false);
    peelShape.absarc(0, 0, 0.142, Math.PI * 0.76, -0.35, true);
    const peelMesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(peelShape, { depth: 0.027, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1 }),
      skinMat
    );
    peelMesh.rotation.x = -Math.PI / 2;
    peelMesh.position.y = -0.001;
    slice.add(peelMesh);

    slice.position.set(offset * 0.044, 0.005 + i * 0.005, offset * 0.014);
    slice.rotation.y = offset * 0.14;
    slice.rotation.z = -0.13;
    group.add(slice);
  }
  return group;
}

/**
 * Ensalada y vegetales al vapor con densidad proporcional al % exacto de vegetales.
 * Huella base: ~0.46 u²
 */
function buildSaladAndVeggies(cucumberTex, hasBroccoli = true, vegFraction = 0.42) {
  const group = new THREE.Group();

  const leafColors = [0x15803d, 0x16a34a, 0x22c55e, 0x166534, 0x4d7c0f];
  const leafCount = Math.round(THREE.MathUtils.clamp(vegFraction * 58, 12, 32));
  for (let i = 0; i < leafCount; i++) {
    const a = (i / leafCount) * Math.PI * 2 + (i % 3) * 0.25;
    const r = 0.04 + (((i * 37) % 100) / 100) * 0.25;
    const leafGeo = new THREE.SphereGeometry(0.092, 16, 12);
    const lpos = leafGeo.attributes.position;
    for (let v = 0; v < lpos.count; v++) {
      const lx = lpos.getX(v) * 1.26;
      const lz = lpos.getZ(v) * 0.82;
      const curl = Math.sin(lx * 32) * 0.01 + (lx * lx + lz * lz) * 1.6;
      const ly = lpos.getY(v) * 0.14 + curl;
      lpos.setXYZ(v, lx, ly, lz);
    }
    leafGeo.computeVertexNormals();
    const leaf = new THREE.Mesh(
      leafGeo,
      new THREE.MeshPhysicalMaterial({ color: leafColors[i % leafColors.length], roughness: 0.38, clearcoat: 0.28 })
    );
    leaf.position.set(Math.cos(a) * r, 0.02 + (i % 4) * 0.011, Math.sin(a) * r);
    leaf.rotation.set(((i % 5) - 2) * 0.14, a, (((i + 2) % 5) - 2) * 0.14);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    group.add(leaf);
  }

  if (hasBroccoli) {
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.62 });
    const budMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.85 });
    const budHighlight = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.78 });
    const brocCount = Math.round(THREE.MathUtils.clamp(vegFraction * 13, 3, 7));
    for (let idx = 0; idx < brocCount; idx++) {
      const a = (idx / brocCount) * Math.PI * 2 + 0.35;
      const r = idx === 0 ? 0.04 : 0.16;
      const broc = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.068, 10), stemMat);
      stem.position.y = 0.034;
      broc.add(stem);
      for (let k = 0; k < 7; k++) {
        const ka = (k / 7) * Math.PI * 2;
        const rad = k === 0 ? 0 : 0.028;
        const bud = new THREE.Mesh(
          new THREE.DodecahedronGeometry(k === 0 ? 0.04 : 0.034, 1),
          k % 2 === 0 ? budMat : budHighlight
        );
        bud.position.set(Math.cos(ka) * rad, 0.072 + (k === 0 ? 0.015 : (k % 2) * 0.01), Math.sin(ka) * rad);
        bud.castShadow = true;
        broc.add(bud);
      }
      broc.position.set(Math.cos(a) * r, 0.014, Math.sin(a) * r);
      broc.rotation.set(0.2 * (idx % 2 ? 1 : -1), idx * 1.1, 0.18);
      group.add(broc);
    }
  }

  const tomatoMat = new THREE.MeshPhysicalMaterial({ color: 0xdc2626, roughness: 0.14, clearcoat: 0.9, clearcoatRoughness: 0.1 });
  const tomCount = Math.round(THREE.MathUtils.clamp(vegFraction * 11, 2, 6));
  for (let i = 0; i < tomCount; i++) {
    const a = (i / tomCount) * Math.PI * 2 + 0.9;
    const r = 0.14 + (i % 2) * 0.07;
    const tom = new THREE.Mesh(new THREE.SphereGeometry(0.042, 20, 16), tomatoMat);
    tom.scale.set(1, 0.86, 1);
    tom.position.set(Math.cos(a) * r, 0.074, Math.sin(a) * r);
    tom.castShadow = true;
    group.add(tom);
  }

  const cucMat = new THREE.MeshStandardMaterial({ map: cucumberTex, roughness: 0.32 });
  const cucSide = new THREE.MeshStandardMaterial({ color: 0x185923, roughness: 0.48 });
  const cucCount = Math.round(THREE.MathUtils.clamp(vegFraction * 8, 2, 4));
  for (let i = 0; i < cucCount; i++) {
    const a = (i / cucCount) * Math.PI * 2 + 1.4;
    const r = 0.12 + (i % 2) * 0.08;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.014, 24), [cucSide, cucMat, cucMat]);
    disc.position.set(Math.cos(a) * r, 0.066, Math.sin(a) * r);
    disc.rotation.set(0.22, i * 1.3, -0.18);
    disc.castShadow = true;
    group.add(disc);
  }

  return group;
}

/**
 * Huevos revueltos con espinaca y tomate.
 * Huella base: ~0.27 u²
 */
function buildScrambledEggs(scrambledEggTex, bumpTex, protFraction = 0.30) {
  const group = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({
    map: scrambledEggTex,
    bumpMap: bumpTex,
    bumpScale: 0.012,
    roughness: 0.36,
    clearcoat: 0.28,
  });
  const count = Math.round(THREE.MathUtils.clamp(protFraction * 52, 10, 22));
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = i < 4 ? i * 0.045 : 0.115 + (i % 3) * 0.048;
    const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.072 + (i % 3) * 0.012, 2), mat);
    puff.scale.set(1.26, 0.65, 1.08);
    puff.position.set(Math.cos(a) * r, 0.036 + (i < 4 ? 0.032 : (i % 2) * 0.014), Math.sin(a) * r);
    puff.rotation.set((i % 3) * 0.25, a, ((i + 1) % 3) * 0.22);
    puff.castShadow = true;
    puff.receiveShadow = true;
    group.add(puff);
  }
  return group;
}

/**
 * Gajos de camote asado caramelizado con cantidad proporcional al % exacto de carbohidratos.
 * Huella base: ~0.19 u²
 */
function buildSweetPotatoWedges(sweetPotatoTex, bumpTex, carbFraction = 0.15) {
  const group = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({
    map: sweetPotatoTex,
    bumpMap: bumpTex,
    bumpScale: 0.01,
    roughness: 0.42,
    clearcoat: 0.24,
  });

  const wedgeShape = new THREE.Shape();
  wedgeShape.moveTo(0, 0);
  wedgeShape.lineTo(0.082, 0.012);
  wedgeShape.quadraticCurveTo(0.058, 0.072, 0.012, 0.066);
  wedgeShape.closePath();

  const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, {
    depth: 0.21,
    bevelEnabled: true,
    bevelThickness: 0.009,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  wedgeGeo.center();

  const count = Math.round(THREE.MathUtils.clamp(carbFraction * 32, 3, 8));
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = i === 0 ? 0.02 : 0.095 + (i % 2) * 0.04;
    const w = new THREE.Mesh(wedgeGeo, mat);
    w.position.set(Math.cos(a) * r, 0.034 + (i === 0 ? 0.035 : (i % 2) * 0.008), Math.sin(a) * r);
    w.rotation.set(((i % 3) - 1) * 0.14, a + 0.55, ((i + 1) % 3 - 1) * 0.14);
    w.castShadow = true;
    w.receiveShadow = true;
    group.add(w);
  }
  return group;
}

/**
 * Tazón de yogur griego calibrado según % de proteína (yogur), carbohidratos (frutos rojos) y grasas (almendras/chía).
 */
function buildYogurtFruitBowl(yogurtTex, norm) {
  const group = new THREE.Group();
  const bowlProfile = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.38, 0),
    new THREE.Vector2(0.54, 0.10),
    new THREE.Vector2(0.66, 0.29),
    new THREE.Vector2(0.62, 0.305),
    new THREE.Vector2(0.51, 0.12),
    new THREE.Vector2(0, 0.048),
  ];
  const bowl = new THREE.Mesh(
    new THREE.LatheGeometry(bowlProfile, 56),
    new THREE.MeshPhysicalMaterial({ color: 0xf4f0e8, roughness: 0.16, clearcoat: 0.85 })
  );
  bowl.castShadow = true;
  bowl.receiveShadow = true;
  group.add(bowl);

  const yogurtFill = THREE.MathUtils.clamp(0.15 + norm.protein * 0.12, 0.14, 0.22);
  const yogurt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.44, yogurtFill, 44),
    new THREE.MeshPhysicalMaterial({ map: yogurtTex, roughness: 0.25, clearcoat: 0.38 })
  );
  yogurt.position.y = 0.06 + yogurtFill * 0.5;
  yogurt.receiveShadow = true;
  group.add(yogurt);

  const topY = 0.06 + yogurtFill + 0.02;

  // Fresas y arándanos proporcionales a carbohidratos + vegetales/fibra
  const fruitShare = norm.carbs + norm.vegetables * 0.5;
  const berryCount = Math.round(THREE.MathUtils.clamp(fruitShare * 14, 3, 9));
  const berryMat = new THREE.MeshPhysicalMaterial({ color: 0xdc2626, roughness: 0.22, clearcoat: 0.68 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.58 });
  for (let i = 0; i < berryCount; i++) {
    const a = (i / berryCount) * Math.PI * 2;
    const r = i === 0 ? 0.03 : 0.18 + (i % 2) * 0.09;
    const berry = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.064, 0.12, 18), berryMat);
    cone.rotation.x = Math.PI;
    berry.add(cone);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.012, 0.014, 6), leafMat);
    crown.position.y = 0.06;
    berry.add(crown);
    berry.position.set(Math.cos(a) * r, topY, Math.sin(a) * r);
    berry.rotation.set(0.36, a, 0.24);
    berry.castShadow = true;
    group.add(berry);
  }

  const blueMat = new THREE.MeshPhysicalMaterial({ color: 0x1e3a8a, roughness: 0.32, clearcoat: 0.45 });
  const blueCount = Math.round(THREE.MathUtils.clamp(fruitShare * 22, 5, 14));
  for (let i = 0; i < blueCount; i++) {
    const a = (i / blueCount) * Math.PI * 2 + 0.3;
    const r = 0.22 + (i % 3) * 0.08;
    const bb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 14, 12), blueMat);
    bb.position.set(Math.cos(a) * r, topY - 0.005, Math.sin(a) * r);
    bb.castShadow = true;
    group.add(bb);
  }

  // Almendras proporcionales a grasas saludables
  const almondCount = Math.round(THREE.MathUtils.clamp(norm.fats * 38, 4, 14));
  const almondMat = new THREE.MeshStandardMaterial({ color: 0x854d27, roughness: 0.52 });
  for (let i = 0; i < almondCount; i++) {
    const a = (i / almondCount) * Math.PI * 2;
    const alm = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), almondMat);
    alm.scale.set(1.42, 0.55, 0.8);
    alm.position.set(Math.cos(a) * 0.32, topY - 0.004, Math.sin(a) * 0.32);
    alm.rotation.y = a + 0.5;
    group.add(alm);
  }

  return group;
}

/**
 * Merienda de gajos de manzana verde + almendras calibrados exactamente a carbs vs fats.
 */
function buildSnackFruitAlmonds(norm) {
  const group = new THREE.Group();
  const fleshMat = new THREE.MeshPhysicalMaterial({ color: 0xf7fee7, roughness: 0.28, clearcoat: 0.38 });
  const skinMat = new THREE.MeshPhysicalMaterial({ color: 0x4d7c0f, roughness: 0.2, clearcoat: 0.72 });

  const appleCount = Math.round(THREE.MathUtils.clamp((norm.carbs + norm.vegetables) * 10, 3, 7));
  for (let i = 0; i < appleCount; i++) {
    const gajo = new THREE.Group();
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 0.23, -0.18, Math.PI * 0.72, false);
    shape.lineTo(0, 0);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.036, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005 });
    const mesh = new THREE.Mesh(geo, fleshMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = true;
    gajo.add(mesh);

    const peelShape = new THREE.Shape();
    peelShape.absarc(0, 0, 0.242, -0.18, Math.PI * 0.72, false);
    peelShape.absarc(0, 0, 0.226, Math.PI * 0.72, -0.18, true);
    const peelMesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(peelShape, { depth: 0.038, bevelEnabled: false }),
      skinMat
    );
    peelMesh.rotation.x = -Math.PI / 2;
    peelMesh.position.y = -0.001;
    gajo.add(peelMesh);

    const offset = i - (appleCount - 1) * 0.5;
    gajo.position.set(-0.22 + offset * 0.055, 0.012 + i * 0.005, offset * 0.045);
    gajo.rotation.y = -0.35 + offset * 0.24;
    group.add(gajo);
  }

  const almondCount = Math.round(THREE.MathUtils.clamp((norm.fats + norm.protein) * 42, 8, 26));
  const almondMat = new THREE.MeshStandardMaterial({ color: 0x7c431f, roughness: 0.5 });
  for (let i = 0; i < almondCount; i++) {
    const a = (i / almondCount) * Math.PI * 2;
    const r = 0.04 + (i % 4) * 0.058;
    const alm = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 10), almondMat);
    alm.scale.set(1.48, 0.56, 0.82);
    alm.position.set(0.28 + Math.cos(a) * r, 0.022 + (i % 3) * 0.016, 0.04 + Math.sin(a) * r);
    alm.rotation.set(0.22, a, 0.16);
    alm.castShadow = true;
    group.add(alm);
  }
  return group;
}

/**
 * Galletas horneadas crujientes (soda / integral / crackers) en abanico realista.
 * Huella base: ~0.24 u²
 */
function buildCrackers(crackerTex, bumpTex, shareFraction = 0.5) {
  const group = new THREE.Group();
  const topMat = new THREE.MeshStandardMaterial({
    map: crackerTex,
    bumpMap: bumpTex,
    bumpScale: 0.008,
    roughness: 0.68,
    metalness: 0.02,
  });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0xb9823c, roughness: 0.78 });

  const count = Math.round(THREE.MathUtils.clamp(shareFraction * 10, 3, 6));
  const half = (count - 1) * 0.5;
  for (let i = 0; i < count; i++) {
    const off = i - half;
    const cracker = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.022, 0.24),
      [edgeMat, edgeMat, topMat, edgeMat, edgeMat, edgeMat]
    );
    cracker.position.set(off * 0.075, 0.014 + i * 0.011, (i % 2 ? 0.03 : -0.03));
    cracker.rotation.set(0.05 * (i % 2 ? 1 : -1), off * 0.22, -0.08);
    cracker.castShadow = true;
    cracker.receiveShadow = true;
    group.add(cracker);
  }
  return group;
}

/**
 * Rebanadas de pan / tostada artesanal con corteza dorada.
 * Huella base: ~0.26 u²
 */
function buildToastBread(breadTex, bumpTex, shareFraction = 0.35) {
  const group = new THREE.Group();
  const crumbMat = new THREE.MeshStandardMaterial({ map: breadTex, bumpMap: bumpTex, bumpScale: 0.01, roughness: 0.78 });
  const crustMat = new THREE.MeshStandardMaterial({ color: 0x854d1e, roughness: 0.72 });

  const shape = new THREE.Shape();
  shape.moveTo(-0.15, -0.14);
  shape.lineTo(0.15, -0.14);
  shape.lineTo(0.15, 0.07);
  shape.quadraticCurveTo(0.16, 0.16, 0, 0.16);
  shape.quadraticCurveTo(-0.16, 0.16, -0.15, 0.07);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004 });
  applyPlanarTopUVs(geo, 0.17, 0.17);

  const slices = shareFraction >= 0.35 ? 2 : 1;
  for (let i = 0; i < slices; i++) {
    const mesh = new THREE.Mesh(geo, [crumbMat, crustMat]);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set((i - (slices - 1) * 0.5) * 0.12, 0.01 + i * 0.034, (i - (slices - 1) * 0.5) * 0.04);
    mesh.rotation.z = -0.18 + i * 0.28;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/**
 * Porciones realistas de pizza de pepperoni con borde dorado, salsa, queso y albahaca.
 * Huella base: ~0.34 u²
 */
function buildPizzaSlices(shareFraction = 0.5) {
  const group = new THREE.Group();
  const crustMat = new THREE.MeshStandardMaterial({ color: 0xd49448, roughness: 0.68 });
  const cheeseMat = new THREE.MeshPhysicalMaterial({ color: 0xfacc15, roughness: 0.28, clearcoat: 0.42 });
  const sauceMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.35 });
  const pepMat = new THREE.MeshPhysicalMaterial({ color: 0x991b1b, roughness: 0.22, clearcoat: 0.5 });
  const basilMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.55 });

  const count = shareFraction >= 0.65 ? 2 : 1;
  for (let s = 0; s < count; s++) {
    const slice = new THREE.Group();
    const tri = new THREE.Shape();
    tri.moveTo(0, 0.26);
    tri.lineTo(-0.22, -0.20);
    tri.quadraticCurveTo(0, -0.26, 0.22, -0.20);
    tri.closePath();

    const base = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.028, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004 }), crustMat);
    base.rotation.x = -Math.PI / 2;
    base.castShadow = true;
    slice.add(base);

    const sauce = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.006, bevelEnabled: false }), sauceMat);
    sauce.scale.set(0.88, 0.88, 1);
    sauce.rotation.x = -Math.PI / 2;
    sauce.position.y = 0.03;
    slice.add(sauce);

    const cheese = new THREE.Mesh(new THREE.ExtrudeGeometry(tri, { depth: 0.009, bevelEnabled: false }), cheeseMat);
    cheese.scale.set(0.84, 0.84, 1);
    cheese.rotation.x = -Math.PI / 2;
    cheese.position.y = 0.034;
    slice.add(cheese);

    // Borde esponjoso
    const rim = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.38, 8, 14), crustMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(0, 0.032, 0.21);
    rim.castShadow = true;
    slice.add(rim);

    // Rodajas de pepperoni + hojitas de albahaca
    [[0, -0.09], [-0.075, 0.06], [0.075, 0.07], [0, 0.01]].forEach(([px, pz]) => {
      const pep = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.01, 18), pepMat);
      pep.position.set(px, 0.046, pz);
      slice.add(pep);
    });
    const basil = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), basilMat);
    basil.scale.set(1.4, 0.25, 0.8);
    basil.position.set(0.02, 0.052, -0.02);
    slice.add(basil);

    if (count === 2) {
      slice.position.set(s === 0 ? -0.19 : 0.19, 0.004, s === 0 ? -0.04 : 0.05);
      slice.rotation.y = s === 0 ? -0.35 : 0.42;
    }
    group.add(slice);
  }
  return group;
}

/**
 * Hamburguesa realista (pan brioche con ajonjolí, carne, queso cheddar, lechuga y tomate).
 * Huella base: ~0.26 u²
 */
function buildBurger() {
  const group = new THREE.Group();
  const bunMat = new THREE.MeshStandardMaterial({ color: 0xd99b4e, roughness: 0.58 });
  const pattyMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.72 });
  const cheeseMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32 });
  const lettMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.5 });
  const tomMat = new THREE.MeshPhysicalMaterial({ color: 0xdc2626, roughness: 0.2, clearcoat: 0.6 });

  const bottomBun = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.055, 32), bunMat);
  bottomBun.position.y = 0.028;
  const patty = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.06, 32), pattyMat);
  patty.position.y = 0.085;
  const cheese = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.015, 0.38), cheeseMat);
  cheese.position.y = 0.12;
  cheese.rotation.y = 0.4;
  const lettuce = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.25, 0.02, 24), lettMat);
  lettuce.position.y = 0.136;
  const tomato = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.022, 24), tomMat);
  tomato.position.y = 0.156;
  const topBun = new THREE.Mesh(new THREE.SphereGeometry(0.245, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.52), bunMat);
  topBun.scale.set(1, 0.65, 1);
  topBun.position.y = 0.165;

  [bottomBun, patty, cheese, lettuce, tomato, topBun].forEach((m) => {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  });
  return group;
}

/**
 * Pasta / Espagueti con salsa marinara y albahaca.
 * Huella base: ~0.30 u²
 */
function buildPasta() {
  const group = new THREE.Group();
  const noodleMat = new THREE.MeshPhysicalMaterial({ color: 0xf3d078, roughness: 0.34, clearcoat: 0.28 });
  const sauceMat = new THREE.MeshPhysicalMaterial({ color: 0xb91c1c, roughness: 0.26, clearcoat: 0.55 });
  const basilMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.5 });

  for (let i = 0; i < 6; i++) {
    const r = 0.22 - i * 0.024;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.026, 10, 28), noodleMat);
    ring.rotation.x = Math.PI / 2 + ((i % 2) - 0.5) * 0.18;
    ring.position.set(((i % 3) - 1) * 0.02, 0.03 + i * 0.022, ((i % 2) - 0.5) * 0.02);
    ring.castShadow = true;
    group.add(ring);
  }
  const sauce = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), sauceMat);
  sauce.scale.set(1.2, 0.45, 1.1);
  sauce.position.y = 0.11;
  group.add(sauce);

  for (let i = 0; i < 2; i++) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 8), basilMat);
    leaf.scale.set(1.4, 0.22, 0.8);
    leaf.position.set(i === 0 ? -0.03 : 0.04, 0.175, i === 0 ? 0.02 : -0.02);
    leaf.rotation.y = i * 1.4;
    group.add(leaf);
  }
  return group;
}

/**
 * Tortillas de maíz tostadas.
 * Huella base: ~0.26 u²
 */
function buildTortillas(tortillaTex) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ map: tortillaTex, roughness: 0.72 });
  for (let i = 0; i < 2; i++) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.014, 32), mat);
    t.position.set((i - 0.5) * 0.09, 0.01 + i * 0.016, (i - 0.5) * 0.05);
    t.rotation.z = i * 0.04;
    t.castShadow = true;
    t.receiveShadow = true;
    group.add(t);
  }
  return group;
}

/**
 * Queso blanco / cheddar o porción de natilla.
 * Huella base: ~0.18 u²
 */
function buildCheeseWedges() {
  const group = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xfef3c7, roughness: 0.36, clearcoat: 0.22 });
  for (let i = 0; i < 3; i++) {
    const piece = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.11), mat);
    piece.position.set((i - 1) * 0.07, 0.02 + i * 0.01, (i % 2 ? 0.04 : -0.04));
    piece.rotation.y = -0.3 + i * 0.35;
    piece.castShadow = true;
    group.add(piece);
  }
  return group;
}

/**
 * Huevos fritos estrellados realistas (clara blanca brillante + yema dorada jugosa).
 * Huella base: ~0.26 u²
 */
function buildFriedEggs(shareFraction = 0.3) {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshPhysicalMaterial({ color: 0xfefce8, roughness: 0.18, clearcoat: 0.65 });
  const yolkMat = new THREE.MeshPhysicalMaterial({ color: 0xf59e0b, roughness: 0.12, clearcoat: 0.9 });
  const count = shareFraction >= 0.22 ? 2 : 1;
  for (let i = 0; i < count; i++) {
    const egg = new THREE.Group();
    const whiteGeo = new THREE.CylinderGeometry(0.18, 0.19, 0.018, 28);
    whiteGeo.scale(1.12, 1, 0.92);
    const white = new THREE.Mesh(whiteGeo, whiteMat);
    white.position.y = 0.01;
    white.castShadow = true;
    egg.add(white);

    const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.068, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55), yolkMat);
    yolk.scale.set(1, 0.68, 1);
    yolk.position.set(0.01, 0.016, 0);
    yolk.castShadow = true;
    egg.add(yolk);

    if (count === 2) {
      egg.position.set(i === 0 ? -0.11 : 0.11, i * 0.008, i === 0 ? -0.05 : 0.06);
    }
    group.add(egg);
  }
  return group;
}

/**
 * Tajadas de plátano maduro caramelizado.
 * Huella base: ~0.20 u²
 */
function buildPlantainSlices() {
  const group = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xd97706, roughness: 0.24, clearcoat: 0.68 });
  const edgeMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.48 });
  for (let i = 0; i < 4; i++) {
    const slice = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.022, 20), [edgeMat, mat, mat]);
    slice.scale.set(1.7, 1, 0.78);
    slice.position.set((i - 1.5) * 0.065, 0.014 + (i % 2) * 0.012, (i % 2 ? 0.05 : -0.05));
    slice.rotation.y = 0.35 + i * 0.25;
    slice.castShadow = true;
    group.add(slice);
  }
  return group;
}

/**
 * Rodajas de banano fresco.
 * Huella base: ~0.18 u²
 */
function buildBananaSlices() {
  const group = new THREE.Group();
  const fleshMat = new THREE.MeshPhysicalMaterial({ color: 0xfef9c3, roughness: 0.35, clearcoat: 0.25 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.55 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.11;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.022, 20), [rimMat, fleshMat, fleshMat]);
    disc.position.set(Math.cos(a) * r, 0.014 + (i === 0 ? 0.018 : 0), Math.sin(a) * r);
    disc.rotation.set(0.1, a, 0.08);
    disc.castShadow = true;
    group.add(disc);
  }
  return group;
}

/**
 * Montoncito de almendras / nueces / semillas.
 * Huella base: ~0.16 u²
 */
function buildNutsCluster(shareFraction = 0.2) {
  const group = new THREE.Group();
  const count = Math.round(THREE.MathUtils.clamp(shareFraction * 45, 7, 22));
  const almondMat = new THREE.MeshStandardMaterial({ color: 0x7c431f, roughness: 0.5 });
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = 0.03 + (i % 4) * 0.045;
    const alm = new THREE.Mesh(new THREE.SphereGeometry(0.04, 14, 10), almondMat);
    alm.scale.set(1.48, 0.56, 0.82);
    alm.position.set(Math.cos(a) * r, 0.02 + (i % 3) * 0.015, Math.sin(a) * r);
    alm.rotation.set(0.22, a, 0.16);
    alm.castShadow = true;
    group.add(alm);
  }
  return group;
}

/**
 * Gajos de fruta fresca (manzana verde / fresas).
 * Huella base: ~0.22 u²
 */
function buildFruitWedges(shareFraction = 0.3) {
  const group = new THREE.Group();
  const fleshMat = new THREE.MeshPhysicalMaterial({ color: 0xf7fee7, roughness: 0.28, clearcoat: 0.38 });
  const skinMat = new THREE.MeshPhysicalMaterial({ color: 0x4d7c0f, roughness: 0.2, clearcoat: 0.72 });
  const count = Math.round(THREE.MathUtils.clamp(shareFraction * 12, 3, 6));
  for (let i = 0; i < count; i++) {
    const gajo = new THREE.Group();
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 0.19, -0.18, Math.PI * 0.72, false);
    shape.lineTo(0, 0);
    const mesh = new THREE.Mesh(
      new THREE.ExtrudeGeometry(shape, { depth: 0.032, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.004 }),
      fleshMat
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.castShadow = true;
    gajo.add(mesh);

    const peelShape = new THREE.Shape();
    peelShape.absarc(0, 0, 0.20, -0.18, Math.PI * 0.72, false);
    peelShape.absarc(0, 0, 0.186, Math.PI * 0.72, -0.18, true);
    const peelMesh = new THREE.Mesh(new THREE.ExtrudeGeometry(peelShape, { depth: 0.034, bevelEnabled: false }), skinMat);
    peelMesh.rotation.x = -Math.PI / 2;
    peelMesh.position.y = -0.001;
    gajo.add(peelMesh);

    const off = i - (count - 1) * 0.5;
    gajo.position.set(off * 0.048, 0.01 + i * 0.005, off * 0.032);
    gajo.rotation.y = -0.35 + off * 0.24;
    group.add(gajo);
  }
  return group;
}

/**
 * Fábrica unificada que construye el modelo 3D realista exacto para cualquier visual_type devuelto por la IA.
 */
function buildFoodByVisualType(visualType, textures, shareFraction = 0.25) {
  switch (visualType) {
    case 'cracker':
      return { mesh: buildCrackers(textures.crackerTex, textures.grainBump, shareFraction), baseArea: 0.24, shadowR: 0.28 };
    case 'bread':
      return { mesh: buildToastBread(textures.breadTex, textures.grainBump, shareFraction), baseArea: 0.25, shadowR: 0.28 };
    case 'pizza':
      return { mesh: buildPizzaSlices(shareFraction), baseArea: 0.34, shadowR: 0.34 };
    case 'burger':
      return { mesh: buildBurger(), baseArea: 0.24, shadowR: 0.28 };
    case 'pasta':
      return { mesh: buildPasta(), baseArea: 0.28, shadowR: 0.30 };
    case 'tortilla':
      return { mesh: buildTortillas(textures.tortillaTex), baseArea: 0.25, shadowR: 0.28 };
    case 'cheese':
      return { mesh: buildCheeseWedges(), baseArea: 0.17, shadowR: 0.22 };
    case 'meat':
      return { mesh: buildSearedFillet(textures.steakTex, textures.searBump, 0.58, 0.34, 0.11, false), baseArea: 0.24, shadowR: 0.32, orientTangent: true };
    case 'chicken':
      return { mesh: buildSearedFillet(textures.chickenTex, textures.searBump, 0.58, 0.34, 0.11, false), baseArea: 0.24, shadowR: 0.32, orientTangent: true };
    case 'salmon':
      return { mesh: buildSearedFillet(textures.salmonTex, textures.searBump, 0.58, 0.34, 0.105, true), baseArea: 0.24, shadowR: 0.32, orientTangent: true, isFish: true };
    case 'fish':
      return { mesh: buildSearedFillet(textures.whiteFishTex, textures.searBump, 0.58, 0.34, 0.105, true), baseArea: 0.24, shadowR: 0.32, orientTangent: true, isFish: true };
    case 'egg_fried':
      return { mesh: buildFriedEggs(shareFraction), baseArea: 0.25, shadowR: 0.28 };
    case 'egg_scrambled':
      return { mesh: buildScrambledEggs(textures.scrambledEggTex, textures.grainBump, shareFraction), baseArea: 0.27, shadowR: 0.29 };
    case 'pinto':
      return { mesh: buildMound(textures.pintoTex, textures.grainBump, 0.34, 0.155, 0.74), baseArea: 0.36, shadowR: 0.34 };
    case 'rice':
      return { mesh: buildMound(textures.grainTex, textures.grainBump, 0.34, 0.155, 0.74), baseArea: 0.36, shadowR: 0.34 };
    case 'sweet_potato':
      return { mesh: buildSweetPotatoWedges(textures.sweetPotatoTex, textures.grainBump, shareFraction), baseArea: 0.19, shadowR: 0.25 };
    case 'plantain':
      return { mesh: buildPlantainSlices(), baseArea: 0.20, shadowR: 0.25 };
    case 'avocado': {
      const slices = Math.round(THREE.MathUtils.clamp(shareFraction * 22, 3, 7));
      return { mesh: buildAvocadoFan(slices), baseArea: 0.18, shadowR: 0.26, orientTangent: true };
    }
    case 'salad':
      return { mesh: buildSaladAndVeggies(textures.cucumberTex, true, shareFraction), baseArea: 0.44, shadowR: 0.35 };
    case 'banana':
      return { mesh: buildBananaSlices(), baseArea: 0.18, shadowR: 0.23 };
    case 'nuts':
      return { mesh: buildNutsCluster(shareFraction), baseArea: 0.16, shadowR: 0.22 };
    case 'fruit':
      return { mesh: buildFruitWedges(shareFraction), baseArea: 0.22, shadowR: 0.26 };
    case 'yogurt':
      return { mesh: buildYogurtFruitBowl(textures.yogurtTex, { vegetables: 0.1, protein: 0.4, carbs: 0.35, fats: 0.15 }), baseArea: 0.55, shadowR: 0.45, centerBowl: true };
    default:
      return { mesh: buildCrackers(textures.crackerTex, textures.grainBump, shareFraction), baseArea: 0.24, shadowR: 0.28 };
  }
}

/**
 * Anillo clínico calibrado sutil sobre el borde interior del plato de 25 cm
 * que demarca los sectores angulares exactos (2π × %) de cada grupo de alimentos.
 */
function buildCalibratedSectorGuide(sectors) {
  const guide = new THREE.Group();
  guide.position.y = 0.003;

  sectors.forEach((sec) => {
    if (sec.fraction <= 0.005) return;
    const gap = 0.035;
    const span = Math.max(0.04, sec.span - gap);
    const start = sec.start + gap * 0.5;

    // Arco perimetral fino en el borde del pozo interior del plato
    const ringGeo = new THREE.RingGeometry(PLATE_WELL_RADIUS - 0.032, PLATE_WELL_RADIUS - 0.004, 48, 1, start, span);
    const ringMat = new THREE.MeshBasicMaterial({
      color: sec.colorInt,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    guide.add(ring);

    // Línea divisoria radial ultrasutil sobre la cerámica
    const lineGeo = new THREE.PlaneGeometry(PLATE_WELL_RADIUS - 0.04, 0.007);
    const lineMat = new THREE.MeshBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const divider = new THREE.Mesh(lineGeo, lineMat);
    divider.rotation.x = -Math.PI / 2;
    divider.rotation.z = sec.start;
    divider.position.set(
      Math.cos(sec.start) * ((PLATE_WELL_RADIUS - 0.04) * 0.5),
      0.0005,
      -Math.sin(sec.start) * ((PLATE_WELL_RADIUS - 0.04) * 0.5)
    );
    guide.add(divider);
  });

  return guide;
}

function buildCutlery(steelMat) {
  const group = new THREE.Group();
  const fork = new THREE.Group();
  fork.position.set(-1.38, 0.018, 0.08);
  const fHandle = new THREE.Mesh(new THREE.CapsuleGeometry(0.019, 0.64, 8, 14), steelMat);
  fHandle.rotation.x = Math.PI / 2;
  fHandle.position.z = 0.18;
  fHandle.scale.set(1.2, 0.45, 1);
  fork.add(fHandle);
  for (let i = -1.5; i <= 1.5; i += 1) {
    const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.006, 0.22, 8), steelMat);
    tine.rotation.x = Math.PI / 2;
    tine.position.set(i * 0.02, 0, -0.25);
    fork.add(tine);
  }
  const fBridge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.06), steelMat);
  fBridge.position.z = -0.14;
  fork.add(fBridge);
  group.add(fork);

  const knife = new THREE.Group();
  knife.position.set(0.95, 0.018, 0.14);
  const kHandle = new THREE.Mesh(new THREE.CapsuleGeometry(0.021, 0.54, 8, 14), steelMat);
  kHandle.rotation.x = Math.PI / 2;
  kHandle.position.z = 0.22;
  kHandle.scale.set(1.1, 0.55, 1);
  knife.add(kHandle);
  const kBlade = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.008, 0.46), steelMat);
  kBlade.position.set(0.008, 0, -0.22);
  knife.add(kBlade);
  group.add(knife);

  return group;
}

/**
 * Plato Clínico 3D Fotorrealista Calibrado (25 cm) de Higea Nutrición:
 * Cada alimento ocupa exactamente el área superficial (√%) y el sector angular (2π × %)
 * prescrito por la IA en plateSplit, con modelos 3D PBR realistas y guía clínica opcional.
 */
export default function NutritionPlate3DCanvas({
  plateSplit = { vegetables: 42, protein: 30, carbs: 20, fats: 8 },
  detectedItems = null,
  waterMlTarget = 2400,
  kcal = 520,
  mealLabel = 'Plato Clínico Balanceado',
  mealTitle = '',
  mealFoods = '',
  height = 415,
}) {
  const mountRef = useRef(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [showGuide, setShowGuide] = useState(true);

  const propsRef = useRef({ plateSplit, detectedItems, waterMlTarget, mealLabel, mealTitle, mealFoods, autoRotate, showGuide });
  useEffect(() => {
    propsRef.current = { plateSplit, detectedItems, waterMlTarget, mealLabel, mealTitle, mealFoods, autoRotate, showGuide };
  }, [plateSplit, detectedItems, waterMlTarget, mealLabel, mealTitle, mealFoods, autoRotate, showGuide]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return undefined;

    const w = container.clientWidth || 440;
    const h = container.clientHeight || height;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1b24);

    const camera = new THREE.PerspectiveCamera(34, w / h, 0.1, 30);
    camera.position.set(0.05, 2.55, 3.05);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.enablePan = false;
    controls.minDistance = 1.95;
    controls.maxDistance = 5.2;
    controls.maxPolarAngle = Math.PI / 2.15;
    controls.target.set(0.02, 0.08, 0.04);

    scene.add(new THREE.AmbientLight(0xfff7ed, 0.42));
    const keyLight = new THREE.DirectionalLight(0xfff8e7, 1.95);
    keyLight.position.set(2.6, 4.8, 2.4);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xbae6fd, 0.55);
    fillLight.position.set(-3.0, 2.4, -1.8);
    scene.add(fillLight);

    const textures = createFoodTextures();
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const matDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(1.82, 1.88, 0.04, 64),
      new THREE.MeshStandardMaterial({ map: textures.tableTex, roughness: 0.78, metalness: 0.08 })
    );
    matDisc.position.y = -0.025;
    matDisc.receiveShadow = true;
    stageGroup.add(matDisc);

    const rimGlow = new THREE.Mesh(
      new THREE.RingGeometry(1.79, 1.82, 64),
      new THREE.MeshBasicMaterial({ color: 0x14b8a6, transparent: true, opacity: 0.35, side: THREE.DoubleSide })
    );
    rimGlow.rotation.x = -Math.PI / 2;
    rimGlow.position.y = -0.002;
    stageGroup.add(rimGlow);

    const plateGroup = new THREE.Group();
    plateGroup.position.set(-0.20, 0.0, 0.04);
    stageGroup.add(plateGroup);

    const porcelainMat = new THREE.MeshPhysicalMaterial({
      map: textures.stonewareTex,
      color: 0xf4f0e8,
      roughness: 0.2,
      metalness: 0.02,
      clearcoat: 0.78,
      clearcoatRoughness: 0.14,
    });
    const plateProfile = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.76, 0.0),
      new THREE.Vector2(0.88, 0.042),
      new THREE.Vector2(1.09, 0.125),
      new THREE.Vector2(1.12, 0.135),
      new THREE.Vector2(1.08, 0.146),
      new THREE.Vector2(0.86, 0.068),
      new THREE.Vector2(0.78, 0.052),
      new THREE.Vector2(0, 0.046),
    ];
    const plateMesh = new THREE.Mesh(new THREE.LatheGeometry(plateProfile, 72), porcelainMat);
    plateMesh.castShadow = true;
    plateMesh.receiveShadow = true;
    plateGroup.add(plateMesh);

    const plateAccent = new THREE.Mesh(
      new THREE.TorusGeometry(0.98, 0.0045, 8, 72),
      new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.32, metalness: 0.45 })
    );
    plateAccent.rotation.x = Math.PI / 2;
    plateAccent.position.y = 0.114;
    plateGroup.add(plateAccent);

    const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.22, metalness: 0.92 });
    stageGroup.add(buildCutlery(steelMat));

    const glassGroup = new THREE.Group();
    glassGroup.position.set(1.30, 0.0, -0.08);
    stageGroup.add(glassGroup);

    const glassWall = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.16, 0.58, 36, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.26,
        roughness: 0.06,
        metalness: 0.05,
        clearcoat: 1.0,
        side: THREE.DoubleSide,
      })
    );
    glassWall.position.y = 0.29;
    glassGroup.add(glassWall);

    const glassBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.03, 32),
      new THREE.MeshPhysicalMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.45, roughness: 0.1 })
    );
    glassBase.position.y = 0.015;
    glassGroup.add(glassBase);

    const waterMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.188, 0.152, 0.44, 32),
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.52,
        roughness: 0.08,
        clearcoat: 0.9,
      })
    );
    waterMesh.position.y = 0.24;
    glassGroup.add(waterMesh);

    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0xf0f9ff,
      transparent: true,
      opacity: 0.72,
      roughness: 0.12,
      clearcoat: 0.85,
    });
    const ice1 = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.07, 0.09), iceMat);
    ice1.position.set(-0.04, 0.39, 0.02);
    ice1.rotation.set(0.3, 0.5, 0.2);
    const ice2 = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.065, 0.08), iceMat);
    ice2.position.set(0.05, 0.37, -0.04);
    ice2.rotation.set(-0.2, 1.1, 0.35);
    glassGroup.add(ice1, ice2);

    const foodGroup = new THREE.Group();
    foodGroup.position.y = 0.05;
    plateGroup.add(foodGroup);

    const guideContainer = new THREE.Group();
    guideContainer.position.y = 0.05;
    plateGroup.add(guideContainer);

    let lastSig = '';
    const rebuildRealisticMeal = (p) => {
      const desc = `${p.mealLabel || ''} ${p.mealTitle || ''} ${p.mealFoods || ''}`.toLowerCase();
      const norm = normalizePlateSplit(p.plateSplit);
      const itemsSig = Array.isArray(p.detectedItems) && p.detectedItems.length
        ? p.detectedItems.map((it) => `${it.visual_type}:${it.category}:${it.share_pct}`).join(',')
        : '';
      const sig = `${itemsSig}|${desc}|${norm.vegetables.toFixed(3)}-${norm.protein.toFixed(3)}-${norm.carbs.toFixed(3)}-${norm.fats.toFixed(3)}`;
      if (sig === lastSig) return;
      lastSig = sig;

      while (foodGroup.children.length > 0) foodGroup.remove(foodGroup.children[0]);
      while (guideContainer.children.length > 0) guideContainer.remove(guideContainer.children[0]);

      // MODO 0: Alimentos exactos detectados por el Escáner IA (renderiza ÚNICAMENTE lo que el usuario pidió)
      if (Array.isArray(p.detectedItems) && p.detectedItems.length > 0) {
        const catColor = { vegetables: 0x10b981, protein: 0xf43f5e, carbs: 0xf59e0b, fats: 0x84cc16 };
        const totalShare = p.detectedItems.reduce((acc, it) => acc + Math.max(1, Number(it.share_pct) || 0), 0) || 100;
        let cursor = Math.PI * 0.5;

        const itemSectors = p.detectedItems.map((it) => {
          const fraction = Math.max(1, Number(it.share_pct) || 0) / totalShare;
          const span = fraction * Math.PI * 2;
          const start = cursor;
          const mid = start + span * 0.5;
          cursor += span;
          const centroidR =
            p.detectedItems.length === 1
              ? 0
              : p.detectedItems.length === 2
                ? PLATE_WELL_RADIUS * 0.42
                : PLATE_WELL_RADIUS * THREE.MathUtils.clamp(0.56 - fraction * 0.42, 0.28, 0.52);
          return {
            ...it,
            fraction,
            start,
            span,
            mid,
            colorInt: catColor[it.category] || 0xf59e0b,
            cx: Math.cos(mid) * centroidR,
            cz: -Math.sin(mid) * centroidR,
          };
        });

        guideContainer.add(buildCalibratedSectorGuide(itemSectors));

        itemSectors.forEach((sec) => {
          const built = buildFoodByVisualType(sec.visual_type, textures, sec.fraction);
          if (built.centerBowl && itemSectors.length === 1) {
            addContactShadow(foodGroup, textures.shadowTex, 0.54, 0.54, 0, 0, 0.45);
            built.mesh.position.set(0, -0.01, 0);
            foodGroup.add(built.mesh);
            return;
          }
          const { sXZ, sY } = exactAreaScale(sec.fraction, built.baseArea);
          addContactShadow(foodGroup, textures.shadowTex, built.shadowR * sXZ, built.shadowR * sXZ, sec.cx, sec.cz, 0.4);
          built.mesh.scale.set(sXZ, sY, sXZ);
          built.mesh.position.set(sec.cx, 0.005, sec.cz);
          if (built.orientTangent && itemSectors.length > 1) {
            built.mesh.rotation.y = sec.mid - Math.PI * 0.5;
          }
          foodGroup.add(built.mesh);

          if (built.isFish) {
            const lemon = buildLemonWedge();
            const lAngle = sec.start + sec.span * 0.22;
            lemon.position.set(Math.cos(lAngle) * 0.5, 0.05, -Math.sin(lAngle) * 0.5);
            foodGroup.add(lemon);
          }
        });
        return;
      }

      // 1. Tazón de Yogur Griego / Batido / Frutos Rojos
      if (/yogur|batido|smoothie|ch[ií]a|avena/.test(desc)) {
        addContactShadow(foodGroup, textures.shadowTex, 0.54, 0.54, 0, 0, 0.45);
        const bowl = buildYogurtFruitBowl(textures.yogurtTex, norm);
        bowl.position.set(0, -0.01, 0);
        foodGroup.add(bowl);
        return;
      }

      // 2. Merienda de Manzana / Fruta + Almendras
      if (/manzana|almendra|nueces|papaya/.test(desc) && !/pollo|pescado|corvina|salm[oó]n|pinto|huevo/.test(desc)) {
        addContactShadow(foodGroup, textures.shadowTex, 0.58, 0.46, 0.02, 0.02, 0.35);
        const snack = buildSnackFruitAlmonds(norm);
        foodGroup.add(snack);
        return;
      }

      // 3. Calcular sectores angulares exactos sobre el plato de 25 cm (2π × fracción exacta)
      // Nota: En Three.js RingGeometry rotado -Math.PI/2 en X, un ángulo θ corresponde a (x = cos θ, z = -sin θ).
      let cursor = Math.PI * 0.58; // Vegetales arrancan en la mitad izquierda
      const sectorOrder = [
        { key: 'vegetables', fraction: norm.vegetables, colorInt: 0x10b981 },
        { key: 'fats', fraction: norm.fats, colorInt: 0x84cc16 },
        { key: 'carbs', fraction: norm.carbs, colorInt: 0xf59e0b },
        { key: 'protein', fraction: norm.protein, colorInt: 0xf43f5e },
      ];
      const sectors = sectorOrder.map((s) => {
        const span = s.fraction * Math.PI * 2;
        const start = cursor;
        const mid = start + span * 0.5;
        cursor += span;
        // Centroide geométrico ajustado: sectores grandes se acercan al centro, sectores pequeños se acoplan hacia el borde
        const centroidR = PLATE_WELL_RADIUS * THREE.MathUtils.clamp(0.56 - s.fraction * 0.42, 0.28, 0.53);
        return {
          ...s,
          start,
          span,
          mid,
          cx: Math.cos(mid) * centroidR,
          cz: -Math.sin(mid) * centroidR,
        };
      });

      guideContainer.add(buildCalibratedSectorGuide(sectors));

      const secByKey = Object.fromEntries(sectors.map((s) => [s.key, s]));
      const isBreakfast = /pinto|huevo|tostada/.test(desc);
      const isSalmon = /salm[oó]n/.test(desc);
      const isFish = isSalmon || /corvina|tilapia|pescado|at[uú]n|trucha/.test(desc);
      const isSweetPotato = /camote|papa|yuca/.test(desc);
      const isPintoOrBeans = /frijol|pinto|casado/.test(desc);

      // A) VEGETALES Y FIBRA (área calibrada exactamente a norm.vegetables)
      if (norm.vegetables > 0.01) {
        const sec = secByKey.vegetables;
        const { sXZ, sY } = exactAreaScale(norm.vegetables, 0.46);
        addContactShadow(foodGroup, textures.shadowTex, 0.36 * sXZ, 0.36 * sXZ, sec.cx, sec.cz, 0.38);
        const salad = buildSaladAndVeggies(textures.cucumberTex, !isBreakfast, norm.vegetables);
        salad.scale.set(sXZ, sY, sXZ);
        salad.position.set(sec.cx, 0, sec.cz);
        foodGroup.add(salad);
      }

      // B) PROTEÍNA MAGRA (área calibrada exactamente a norm.protein)
      if (norm.protein > 0.01) {
        const sec = secByKey.protein;
        if (isBreakfast) {
          const { sXZ, sY } = exactAreaScale(norm.protein, 0.27);
          addContactShadow(foodGroup, textures.shadowTex, 0.30 * sXZ, 0.28 * sXZ, sec.cx, sec.cz, 0.42);
          const eggs = buildScrambledEggs(textures.scrambledEggTex, textures.grainBump, norm.protein);
          eggs.scale.set(sXZ, sY, sXZ);
          eggs.position.set(sec.cx, 0, sec.cz);
          foodGroup.add(eggs);
        } else {
          const { sXZ, sY } = exactAreaScale(norm.protein, 0.24);
          addContactShadow(foodGroup, textures.shadowTex, 0.35 * sXZ, 0.24 * sXZ, sec.cx, sec.cz, 0.48);
          const proteinTex = isSalmon ? textures.salmonTex : isFish ? textures.whiteFishTex : textures.chickenTex;
          const fillet = buildSearedFillet(proteinTex, textures.searBump, 0.60, 0.36, 0.11, isFish);
          fillet.scale.set(sXZ, sY, sXZ);
          fillet.position.set(sec.cx, 0.004, sec.cz);
          // Orientar el filete tangente a su sector para que nunca invada al vecino
          fillet.rotation.y = sec.mid - Math.PI * 0.5;
          foodGroup.add(fillet);

          if (isFish) {
            const lemon = buildLemonWedge();
            const lAngle = sec.start + sec.span * 0.2;
            lemon.position.set(Math.cos(lAngle) * 0.52, 0.05, -Math.sin(lAngle) * 0.52);
            foodGroup.add(lemon);
          }
        }
      }

      // C) CARBOHIDRATOS COMPLEJOS (área calibrada exactamente a norm.carbs)
      if (norm.carbs > 0.01) {
        const sec = secByKey.carbs;
        if (isSweetPotato && !isBreakfast) {
          const { sXZ, sY } = exactAreaScale(norm.carbs, 0.19);
          addContactShadow(foodGroup, textures.shadowTex, 0.26 * sXZ, 0.24 * sXZ, sec.cx, sec.cz, 0.42);
          const wedges = buildSweetPotatoWedges(textures.sweetPotatoTex, textures.grainBump, norm.carbs);
          wedges.scale.set(sXZ, sY, sXZ);
          wedges.position.set(sec.cx, 0.004, sec.cz);
          foodGroup.add(wedges);
        } else {
          const { sXZ, sY } = exactAreaScale(norm.carbs, 0.36);
          addContactShadow(foodGroup, textures.shadowTex, 0.34 * sXZ, 0.34 * sXZ, sec.cx, sec.cz, 0.45);
          const carbMound = buildMound(
            isBreakfast || isPintoOrBeans ? textures.pintoTex : textures.grainTex,
            textures.grainBump,
            0.34,
            0.155,
            0.74
          );
          carbMound.scale.set(sXZ, sY, sXZ);
          carbMound.position.set(sec.cx, 0, sec.cz);
          foodGroup.add(carbMound);
        }
      }

      // D) GRASAS SALUDABLES (láminas de aguacate calibradas exactamente a norm.fats)
      if (norm.fats > 0.01) {
        const sec = secByKey.fats;
        const sliceCount = Math.round(THREE.MathUtils.clamp(norm.fats * 34, 2, 7));
        const { sXZ, sY } = exactAreaScale(norm.fats, 0.135);
        addContactShadow(foodGroup, textures.shadowTex, 0.24 * sXZ, 0.18 * sXZ, sec.cx, sec.cz, 0.36);
        const avo = buildAvocadoFan(sliceCount);
        avo.scale.set(sXZ, sY, sXZ);
        avo.position.set(sec.cx, 0.008, sec.cz);
        avo.rotation.y = sec.mid + Math.PI * 0.5;
        foodGroup.add(avo);
      }
    };

    const startMs = performance.now();
    let rafId = null;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = (performance.now() - startMs) * 0.001;
      const p = propsRef.current;

      rebuildRealisticMeal(p);
      guideContainer.visible = Boolean(p.showGuide);

      const waterLevel = THREE.MathUtils.clamp((Number(p.waterMlTarget) - 1200) / 2200, 0.25, 1.0);
      waterMesh.scale.y = THREE.MathUtils.lerp(waterMesh.scale.y, waterLevel, 0.08);
      waterMesh.position.y = 0.03 + waterMesh.scale.y * 0.22 + Math.sin(t * 2.0) * 0.0025;
      const surfaceY = waterMesh.position.y + waterMesh.scale.y * 0.21;
      ice1.position.y = surfaceY - 0.025 + Math.sin(t * 1.8) * 0.004;
      ice2.position.y = surfaceY - 0.03 + Math.cos(t * 1.6) * 0.004;

      controls.autoRotate = p.autoRotate;
      controls.autoRotateSpeed = 0.75;
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const onResize = () => {
      if (!container) return;
      const nw = container.clientWidth || 440;
      const nh = container.clientHeight || height;
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      if (rafId) cancelAnimationFrame(rafId);
      envTex.dispose();
      pmrem.dispose();
      controls.dispose();
      renderer.dispose();
    };
  }, [height]);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: `${height}px`,
        borderRadius: '18px',
        overflow: 'hidden',
        backgroundColor: '#0B1B24',
        border: '1px solid rgba(45, 212, 191, 0.24)',
      }}
    >
      <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

      {/* Cabecera flotante */}
      <div
        style={{
          position: 'absolute',
          top: '0.72rem',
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
              letterSpacing: '0.08em',
              color: '#5EEAD4',
              backgroundColor: 'rgba(11, 27, 36, 0.82)',
              padding: '0.26rem 0.65rem',
              borderRadius: '999px',
              border: '1px solid rgba(94, 234, 212, 0.25)',
            }}
          >
            PLATO 25 CM · {String(mealLabel || '').toUpperCase().slice(0, 30)}
          </span>
          {kcal > 0 && (
            <span
              style={{
                fontSize: '0.69rem',
                fontWeight: 700,
                color: '#FFFFFF',
                backgroundColor: 'rgba(13, 148, 136, 0.88)',
                padding: '0.25rem 0.62rem',
                borderRadius: '999px',
              }}
            >
              {kcal} kcal · Agua {(waterMlTarget / 1000).toFixed(1)} L/día
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', pointerEvents: 'auto' }}>
          <button
            type="button"
            onClick={() => setShowGuide((g) => !g)}
            title="Mostrar/ocultar sectores calibrados exactos en el plato de 25 cm"
            style={{
              padding: '0.24rem 0.58rem',
              borderRadius: '999px',
              fontSize: '0.68rem',
              fontWeight: 700,
              border: '1px solid rgba(255,255,255,0.18)',
              backgroundColor: showGuide ? 'rgba(20, 184, 166, 0.4)' : 'rgba(11, 27, 36, 0.78)',
              color: '#CCFBF1',
              cursor: 'pointer',
            }}
          >
            Guía %
          </button>
          <button
            type="button"
            onClick={() => setAutoRotate((r) => !r)}
            style={{
              padding: '0.24rem 0.58rem',
              borderRadius: '999px',
              fontSize: '0.68rem',
              fontWeight: 700,
              border: '1px solid rgba(255,255,255,0.18)',
              backgroundColor: autoRotate ? 'rgba(20, 184, 166, 0.4)' : 'rgba(11, 27, 36, 0.78)',
              color: '#CCFBF1',
              cursor: 'pointer',
            }}
          >
            360°
          </button>
        </div>
      </div>

      {/* Leyenda inferior de proporciones exactas */}
      <div
        style={{
          position: 'absolute',
          left: '0.75rem',
          right: '0.75rem',
          bottom: '0.68rem',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.4rem',
          padding: '0.45rem 0.7rem',
          borderRadius: '11px',
          backgroundColor: 'rgba(11, 27, 36, 0.82)',
          backdropFilter: 'blur(8px)',
          pointerEvents: 'none',
        }}
      >
        {QUADRANT_META.map((q) => (
          <span key={q.key} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.32rem', fontSize: '0.69rem', fontWeight: 600, color: '#E2E8F0' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '999px', backgroundColor: q.hex }} />
            {q.label}: <strong style={{ color: '#FFFFFF' }}>{plateSplit?.[q.key] ?? 0}%</strong>
          </span>
        ))}
      </div>
    </div>
  );
}
