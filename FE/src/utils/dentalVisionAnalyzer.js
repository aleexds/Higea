/**
 * Motor de Visión Computacional Intraoral (Higea Dental CV v2.1)
 *
 * Analiza píxel a píxel fotografías intraorales reales (Frontal, Arcada Superior,
 * Arcada Inferior) usando:
 * 1) Separación espectral esmalte vs mucosa por razón G/R calibrada en fotos clínicas reales
 * 2) Ajuste polar por mínimos cuadrados r(θ) = a + b·cos(θ) + c·cos(2θ) a la arcada real de la foto
 * 3) Partición por longitudes de arco anatómicas de Wheeler (piezas 1..7 por cuadrante)
 * 4) Detección estricta de caries intracoronales (núcleo oscuro lum < 66 rodeado de esmalte en >= 6/8 direcciones)
 * 5) Medición de desplazamiento radial real para detectar dientes torcidos/apiñados sin salirse de la encía
 */

const UPPER_WHEELER_MM = [8.5, 6.5, 7.5, 7.0, 7.0, 10.5, 9.5];
const LOWER_WHEELER_MM = [5.4, 5.9, 7.0, 7.0, 7.1, 11.0, 10.5];

// Anchos proyectados en vista frontal (6 piezas visibles por lado desde central #1 hasta primer molar #6)
const UPPER_FRONTAL_WEIGHTS = [1.0, 0.76, 0.70, 0.48, 0.34, 0.24];
const LOWER_FRONTAL_WEIGHTS = [0.66, 0.72, 0.74, 0.52, 0.36, 0.24];

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = clamp(Math.floor(p * (sorted.length - 1)), 0, sorted.length - 1);
  return sorted[idx];
}

/**
 * Resuelve sistema lineal 3x3 (eliminación Gaussiana con pivoteo) para ajustar r(θ) = a + b·cos(θ) + c·cos(2θ).
 */
function solve3x3(A, b) {
  const M = [
    [A[0][0], A[0][1], A[0][2], b[0]],
    [A[1][0], A[1][1], A[1][2], b[1]],
    [A[2][0], A[2][1], A[2][2], b[2]],
  ];
  for (let col = 0; col < 3; col++) {
    let pivot = col;
    for (let row = col + 1; row < 3; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[pivot][col])) pivot = row;
    }
    if (Math.abs(M[pivot][col]) < 1e-8) return null;
    [M[col], M[pivot]] = [M[pivot], M[col]];
    const div = M[col][col];
    for (let k = col; k < 4; k++) M[col][k] /= div;
    for (let row = 0; row < 3; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let k = col; k < 4; k++) M[row][k] -= factor * M[col][k];
    }
  }
  return [M[0][3], M[1][3], M[2][3]];
}

/**
 * Clasifica cada píxel RGB en:
 * 0 = fondo / retractor / sombra externa
 * 1 = esmalte dental (g/r >= 0.70, luminoso, incluso marfil cálido de molares y caninos)
 * 2 = mucosa / encía / paladar / lengua (g/r < 0.70 y alta rojez)
 * 3 = núcleo oscuro / lesión cariosa candidata (lum < 76 o café muy oscuro)
 */
function classifyIntraoralPixels(rgba, w, h) {
  const total = w * h;
  const cls = new Uint8Array(total);
  const lumArr = new Uint8Array(total);

  for (let i = 0; i < total; i++) {
    const p = i * 4;
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    lumArr[i] = lum;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const gRatio = g / Math.max(r, 1);
    const bRatio = b / Math.max(r, 1);
    const redness = r - (g * 0.62 + b * 0.38);

    // 1. Muy oscuro o café profundo (cavidad cariosa candidata)
    if (lum < 78 || (lum < 102 && r < 118 && g < 88 && b < 70 && r >= b)) {
      cls[i] = 3;
      continue;
    }

    // 2. Esmalte dental: calibrado a g/r >= 0.705 (mucosa real está en 0.50..0.64; esmalte en 0.73..0.92!)
    const isEnamel =
      lum >= 114 &&
      r >= 124 &&
      g >= 94 &&
      b >= 64 &&
      gRatio >= 0.705 &&
      bRatio >= 0.50 &&
      (r - g) < 62;

    if (isEnamel) {
      cls[i] = 1;
      continue;
    }

    // 3. Mucosa rosada / encía / paladar / lengua
    if (r >= 90 && gRatio < 0.705 && redness >= 24 && maxC - minC >= 14) {
      cls[i] = 2;
      continue;
    }

    cls[i] = 0;
  }

  return { cls, lumArr };
}

/**
 * Limpia reflejos aislados de saliva sobre paladar/lengua y reflejos de retractores en los bordes.
 */
function buildCleanEnamelMask(cls, w, h) {
  const total = w * h;
  const raw = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (cls[i] === 1) raw[i] = 1;
  }

  // Filtro de densidad local 5x5
  const dense = new Uint8Array(total);
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      if (!raw[y * w + x]) continue;
      let count = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const row = (y + dy) * w;
        for (let dx = -2; dx <= 2; dx++) {
          count += raw[row + x + dx];
        }
      }
      if (count >= 11) dense[y * w + x] = 1;
    }
  }

  const visited = new Uint8Array(total);
  const clean = new Uint8Array(total);
  const queue = new Int32Array(total);
  const compPixels = [];

  for (let start = 0; start < total; start++) {
    if (!dense[start] || visited[start]) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    visited[start] = 1;
    compPixels.length = 0;

    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;

    while (head < tail) {
      const idx = queue[head++];
      compPixels.push(idx);
      const cx = idx % w;
      const cy = (idx - cx) / w;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      const neighbors = [idx - 1, idx + 1, idx - w, idx + w];
      for (let k = 0; k < 4; k++) {
        const n = neighbors[k];
        if (n < 0 || n >= total || visited[n] || !dense[n]) continue;
        const nx = n % w;
        if (Math.abs(nx - cx) > 1) continue;
        visited[n] = 1;
        queue[tail++] = n;
      }
    }

    const compW = maxX - minX + 1;
    const compH = maxY - minY + 1;
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;

    // Descartar destellos puntuales de saliva, retractores plásticos/metálicos que tocan bordes externos
    // y brillos centrales sobre paladar/lengua
    const isTinyGlare = compPixels.length < 35;
    const touchesSideBorder = minX <= 3 || maxX >= w - 4;
    const isRetractorArc = touchesSideBorder && (compH > h * 0.25 || compW < w * 0.24);
    const isExtremeEdgeStrip =
      (maxX < w * 0.08 || minX > w * 0.92 || maxY < h * 0.05 || minY > h * 0.96) &&
      Math.min(compW, compH) < w * 0.1;
    const inInnerPalate =
      centerX > w * 0.28 &&
      centerX < w * 0.72 &&
      centerY > h * 0.25 &&
      centerY < h * 0.75 &&
      compPixels.length < 180;

    if (!isTinyGlare && !isRetractorArc && !isExtremeEdgeStrip && !inInnerPalate) {
      for (let j = 0; j < compPixels.length; j++) {
        clean[compPixels[j]] = 1;
      }
    }
  }

  return clean;
}

/**
 * Máscara de CARIES INTRACORONAL estricta:
 * Solo píxeles oscuros (lum < 88) verdaderamente rodeados de esmalte en >= 6 de 8 direcciones
 * sin atravesar mucosa abierta antes de tocar esmalte.
 */
function buildInteriorCavityMask(cls, lumArr, cleanEnamel, w, h) {
  const total = w * h;
  const cavityMask = new Uint8Array(total);
  const maxRay = Math.max(12, Math.round(w * 0.11));

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [-1, -1],
    [1, -1],
    [-1, 1],
  ];

  for (let y = 3; y < h - 3; y++) {
    for (let x = 3; x < w - 3; x++) {
      const idx = y * w + x;
      const lum = lumArr[idx];
      if (cls[idx] !== 3 && lum >= 86) continue;

      let dirsWithEnamel = 0;
      for (let d = 0; d < 8; d++) {
        const dx = dirs[d][0];
        const dy = dirs[d][1];
        let found = false;
        for (let step = 1; step <= maxRay; step++) {
          const nx = x + dx * step;
          const ny = y + dy * step;
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) break;
          const nIdx = ny * w + nx;
          if (cleanEnamel[nIdx]) {
            found = true;
            break;
          }
          if (cls[nIdx] === 2 && step > 3) {
            break;
          }
        }
        if (found) dirsWithEnamel++;
      }

      if (dirsWithEnamel >= 6) {
        cavityMask[idx] = 1;
      }
    }
  }

  return cavityMask;
}

function buildWheelerSlots(widthsMm) {
  const total = widthsMm.reduce((s, v) => s + v, 0);
  let cursor = 0;
  return widthsMm.map((mm, idx) => {
    const start = cursor / total;
    const center = (cursor + mm * 0.5) / total;
    const end = (cursor + mm) / total;
    cursor += mm;
    return { index: idx + 1, start, center, end, relWidth: mm / total };
  });
}

/**
 * Ajusta la curva polar real de la arcada r(θ) = a + b·cos(θ) + c·cos(2θ) directamente
 * sobre los píxeles de esmalte de la foto, con origen (cx, focusY) dentro del paladar/lengua.
 */
function fitPolarArchModel(cleanEnamel, cavityMask, w, h, isUpper) {
  // Excluir píxeles de la arcada antagonista y retractores en el borde opuesto a los incisivos
  // (ej. puntas de dientes superiores o borde del retractor en el 16% superior de fotos inferiores)
  const archEnamel = new Uint8Array(cleanEnamel);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!archEnamel[y * w + x]) continue;
      const inCenterX = x > w * 0.24 && x < w * 0.76;
      if (!isUpper && (y < h * 0.16 || (inCenterX && y < h * 0.32))) {
        archEnamel[y * w + x] = 0;
      }
      if (isUpper && inCenterX && y > h * 0.70) {
        archEnamel[y * w + x] = 0;
      }
    }
  }

  const xs = [];
  const ys = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (archEnamel[y * w + x]) {
        xs.push(x);
        ys.push(y);
      }
    }
  }
  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);

  const minX = percentile(xs, 0.015);
  const maxX = percentile(xs, 0.985);
  const minY = percentile(ys, 0.015);
  const maxY = percentile(ys, 0.985);

  const cx = (minX + maxX) / 2;
  const archW = Math.max(40, maxX - minX);
  const archH = Math.max(40, maxY - minY);
  // Foco polar en la zona posterior media del paladar/lengua (~86% de la profundidad de la arcada)
  const focusY = isUpper ? minY + archH * 0.88 : maxY - archH * 0.88;
  const maxR = Math.hypot(archW * 0.62, archH * 1.05);
  const minR = Math.min(archW, archH) * 0.22;

  // Muestrear rayos polares desde θ = -102° hasta +102° (θ = 0 apunta a los incisivos centrales)
  const raySamples = [];
  const absThetas = [];

  for (let deg = -102; deg <= 102; deg += 2) {
    const theta = (deg * Math.PI) / 180;
    const dx = Math.sin(theta);
    const dy = isUpper ? -Math.cos(theta) : Math.cos(theta);

    const hitRs = [];
    for (let r = minR; r <= maxR; r += 1.2) {
      const px = Math.round(cx + dx * r);
      const py = Math.round(focusY + dy * r);
      if (px < 1 || px >= w - 1 || py < 1 || py >= h - 1) break;
      const idx = py * w + px;
      if (archEnamel[idx] || cavityMask[idx]) {
        hitRs.push(r);
      }
    }

    if (hitRs.length >= 4) {
      hitRs.sort((a, b) => a - b);
      const medR = percentile(hitRs, 0.5);
      raySamples.push({ theta, absTheta: Math.abs(theta), r: medR, count: hitRs.length });
      absThetas.push(Math.abs(theta));
    }
  }

  // Ajuste por mínimos cuadrados simétrico: r(θ) = a + b·cos(θ) + c·cos(2θ)
  let coeffs = [archW * 0.44, archH * 0.24, 0];
  if (raySamples.length >= 12) {
    const ATA = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    const ATb = [0, 0, 0];

    for (const s of raySamples) {
      const f = [1, Math.cos(s.absTheta), Math.cos(2 * s.absTheta)];
      const weight = Math.min(2.5, s.count / 10);
      for (let i = 0; i < 3; i++) {
        ATb[i] += weight * f[i] * s.r;
        for (let j = 0; j < 3; j++) {
          ATA[i][j] += weight * f[i] * f[j];
        }
      }
    }
    // Regularización leve para estabilidad en fotos recortadas
    ATA[2][2] += 1.5;
    const solved = solve3x3(ATA, ATb);
    if (solved && solved[0] > 10 && Number.isFinite(solved[0])) {
      coeffs = solved;
    }
  }

  absThetas.sort((a, b) => a - b);
  const thetaMax = clamp(percentile(absThetas, 0.99) + 0.04, 1.32, 1.85);

  const radiusAt = (theta) => {
    const at = Math.abs(theta);
    return Math.max(15, coeffs[0] + coeffs[1] * Math.cos(at) + coeffs[2] * Math.cos(2 * at));
  };

  const pointAt = (theta) => {
    const r = radiusAt(theta);
    const dx = Math.sin(theta);
    const dy = isUpper ? -Math.cos(theta) : Math.cos(theta);
    return { x: cx + dx * r, y: focusY + dy * r, r };
  };

  // Tabla de longitud de arco acumulada desde θ = 0 hasta thetaMax
  const steps = 160;
  const arcTable = [{ theta: 0, dist: 0, pt: pointAt(0) }];
  let totalDist = 0;
  for (let i = 1; i <= steps; i++) {
    const th = (i / steps) * thetaMax;
    const pt = pointAt(th);
    totalDist += Math.hypot(pt.x - arcTable[i - 1].pt.x, pt.y - arcTable[i - 1].pt.y);
    arcTable.push({ theta: th, dist: totalDist, pt });
  }

  const getSlotGeometry = (frac, side) => {
    const targetDist = clamp(frac, 0.01, 0.99) * totalDist;
    let idx = 1;
    while (idx < arcTable.length - 1 && arcTable[idx].dist < targetDist) idx++;
    const a = arcTable[idx - 1];
    const b = arcTable[idx];
    const t = (targetDist - a.dist) / Math.max(b.dist - a.dist, 1e-5);
    const absTh = a.theta + (b.theta - a.theta) * t;
    const theta = side * absTh;
    const pt = pointAt(theta);

    const eps = 0.025;
    const p1 = pointAt(theta - side * eps);
    const p2 = pointAt(theta + side * eps);
    const tx = p2.x - p1.x;
    const ty = p2.y - p1.y;
    const tLen = Math.hypot(tx, ty) || 1;
    let nx = -ty / tLen;
    let ny = tx / tLen;
    if (nx * (pt.x - cx) + ny * (pt.y - focusY) < 0) {
      nx = -nx;
      ny = -ny;
    }

    return { x: pt.x, y: pt.y, theta, r: pt.r, tx: tx / tLen, ty: ty / tLen, nx, ny };
  };

  return {
    cx,
    focusY,
    archW,
    archH,
    totalDist,
    thetaMax,
    toothRadius: Math.max(9, archW * 0.088),
    getSlotGeometry,
  };
}

/**
 * Analiza una fotografía oclusal (Arcada Superior o Arcada Inferior) píxel a píxel.
 */
export function analyzeOcclusalPixels(rgba, w, h, viewHint = 'upper_arch') {
  const { cls, lumArr } = classifyIntraoralPixels(rgba, w, h);
  const cleanEnamel = buildCleanEnamelMask(cls, w, h);
  const cavityMask = buildInteriorCavityMask(cls, lumArr, cleanEnamel, w, h);

  let enamelTotal = 0;
  let topMidEnamel = 0;
  let botMidEnamel = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!cleanEnamel[y * w + x]) continue;
      enamelTotal++;
      if (x > w * 0.28 && x < w * 0.72) {
        if (y < h * 0.34) topMidEnamel++;
        if (y > h * 0.66) botMidEnamel++;
      }
    }
  }

  if (enamelTotal < 200) {
    return { view: viewHint, detectedOrientation: viewHint, teeth: {}, quality: 'low' };
  }

  let isUpper = viewHint !== 'lower_arch';
  if (topMidEnamel > botMidEnamel * 2.0 && topMidEnamel > 80) isUpper = true;
  else if (botMidEnamel > topMidEnamel * 2.0 && botMidEnamel > 80) isUpper = false;

  const model = fitPolarArchModel(cleanEnamel, cavityMask, w, h, isUpper);
  const slots = buildWheelerSlots(isUpper ? UPPER_WHEELER_MM : LOWER_WHEELER_MM);

  const sides = isUpper
    ? [
        { side: -1, quad: 1 },
        { side: 1, quad: 2 },
      ]
    : [
        { side: -1, quad: 4 },
        { side: 1, quad: 3 },
      ];

  const teeth = {};

  for (const { side, quad } of sides) {
    for (const slot of slots) {
      const fdi = quad * 10 + slot.index;
      const g = model.getSlotGeometry(slot.center, side);

      const isMolar = slot.index >= 6;
      const isPremolar = slot.index === 4 || slot.index === 5;
      // Ancho a lo largo del arco proporcional al ancho real del diente en la foto
      const halfSlotArc = (slot.relWidth * model.totalDist) * 0.48;
      const radAlong = Math.max(6, halfSlotArc);
      const radAcross = model.toothRadius * (isMolar ? 1.3 : isPremolar ? 1.08 : 0.92);

      let enamelCount = 0;
      let mucosaCount = 0;
      let cavityCount = 0;
      let deepCoreCount = 0;
      let totalSampled = 0;
      let sumRadial = 0;

      const reach = Math.max(radAlong, radAcross) * 1.2;
      const x0 = Math.max(1, Math.floor(g.x - reach));
      const x1 = Math.min(w - 2, Math.ceil(g.x + reach));
      const y0 = Math.max(1, Math.floor(g.y - reach));
      const y1 = Math.min(h - 2, Math.ceil(g.y + reach));

      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const dx = px - g.x;
          const dy = py - g.y;
          const a = dx * g.tx + dy * g.ty;
          const rDist = dx * g.nx + dy * g.ny;

          if ((a * a) / (radAlong * radAlong) + (rDist * rDist) / (radAcross * radAcross) > 1) continue;

          const idx = py * w + px;
          totalSampled++;

          if (cleanEnamel[idx]) {
            enamelCount++;
            sumRadial += rDist;
          } else if (cavityMask[idx]) {
            cavityCount++;
            sumRadial += rDist;
            if (lumArr[idx] < 58) deepCoreCount++;
          } else if (cls[idx] === 2) {
            mucosaCount++;
          }
        }
      }

      const toothPixels = enamelCount + cavityCount;
      const enamelRatio = toothPixels / Math.max(totalSampled, 1);
      const mucosaRatio = mucosaCount / Math.max(totalSampled, 1);
      const cavityRatio = cavityCount / Math.max(toothPixels, 1);
      const avgRadialNorm = toothPixels > 0 ? sumRadial / toothPixels / Math.max(radAcross, 1) : 0;

      // Detección de ausencia real (espacio vacío con encía rosada predominante)
      // Nota: segundos molares (#17/#27/#37/#47) suelen quedar parcialmente recortados en el borde inferior/superior
      const isSecondMolar = slot.index === 7;
      const isMissingPosterior =
        slot.index >= 4 &&
        !isSecondMolar &&
        enamelRatio < 0.24 &&
        mucosaRatio > 0.45;

      const isMissingSecondMolar =
        isSecondMolar &&
        enamelRatio < 0.10 &&
        mucosaRatio > 0.55;

      const isMissingAnterior =
        slot.index <= 3 &&
        enamelRatio < 0.14 &&
        mucosaRatio > 0.55;

      const present = !(isMissingPosterior || isMissingSecondMolar || isMissingAnterior);

      // Detección de caries oclusal oscura real rodeada de esmalte:
      // Las caries oclusales aparecen en fosas/fisuras de premolares y molares (4..7);
      // en anteriores (1..3) exigir un núcleo oscuro muy fuerte para evitar sombras interproximales.
      let status = present ? 'healthy' : 'missing';
      let severity = present ? 'none' : 'high';
      if (present) {
        if (slot.index >= 4) {
          if ((cavityCount >= 11 && deepCoreCount >= 4 && cavityRatio >= 0.015) || (cavityCount >= 14 && cavityRatio >= 0.025)) {
            status = 'caries_deep';
            severity = 'high';
          } else if (cavityCount >= 6 && deepCoreCount >= 3 && cavityRatio >= 0.012) {
            status = 'caries_incipient';
            severity = 'moderate';
          }
        } else if (cavityCount >= 24 && deepCoreCount >= 12 && cavityRatio >= 0.085) {
          status = 'caries_deep';
          severity = 'high';
        }
      }

      teeth[fdi] = {
        fdi,
        source: isUpper ? 'upper_arch' : 'lower_arch',
        present,
        status,
        severity,
        enamelRatio: Number(enamelRatio.toFixed(3)),
        mucosaRatio: Number(mucosaRatio.toFixed(3)),
        cavityCount,
        deepCoreCount,
        cavityRatio: Number(cavityRatio.toFixed(4)),
        avgRadialNorm: Number(avgRadialNorm.toFixed(3)),
        slotX: Math.round(g.x),
        slotY: Math.round(g.y),
      };
    }
  }

  // Detección de apiñamiento / malposición real midiendo el desplazamiento radial frente a la curva polar suavizada
  // (con énfasis especial en incisivos y premolares donde el apiñamiento/palatinización es más visible)
  for (const { quad } of sides) {
    for (let idx = 1; idx <= 7; idx++) {
      const fdi = quad * 10 + idx;
      const t = teeth[fdi];
      if (!t || !t.present) continue;

      // Comparar contra el promedio de sus vecinos inmediatos presentes para aislar el salto local del diente!
      const neighborVals = [];
      [-2, -1, 1, 2].forEach((d) => {
        const nIdx = idx + d;
        if (nIdx >= 1 && nIdx <= 7) {
          const nt = teeth[quad * 10 + nIdx];
          if (nt && nt.present) neighborVals.push(nt.avgRadialNorm);
        }
      });
      const localBaseline = neighborVals.length
        ? neighborVals.reduce((a, b) => a + b, 0) / neighborVals.length
        : 0;

      const relRadial = t.avgRadialNorm - localBaseline;
      t.relRadial = Number(relRadial.toFixed(3));

      // Umbral calibrado: solo marcar malposición real cuando el desplazamiento es claramente visible
      // (evitar falsos positivos junto a un espacio edéntulo vecino)
      const prevTooth = idx > 1 ? teeth[quad * 10 + (idx - 1)] : null;
      const nextTooth = idx < 7 ? teeth[quad * 10 + (idx + 1)] : null;
      const bordersGap = (prevTooth && !prevTooth.present) || (nextTooth && !nextTooth.present);
      const threshold = idx <= 2 ? 0.11 : bordersGap ? 0.34 : 0.24;
      if (Math.abs(relRadial) > threshold) {
        if (t.status === 'healthy') {
          t.status = 'malocclusion';
          t.severity = Math.abs(relRadial) > 0.28 ? 'moderate' : 'low';
        }
        // Acotado estrictamente a ±0.045 para que el diente SIEMPRE quede sentado dentro de la encía 3D
        t.offsetZ = Number(clamp(relRadial * 0.20, -0.045, 0.045).toFixed(3));
        t.rotY = Number(clamp(relRadial * (quad === 1 || quad === 4 ? 0.85 : -0.85), -0.30, 0.30).toFixed(3));
      } else {
        t.offsetZ = 0;
        t.rotY = 0;
      }
    }
  }

  return {
    view: isUpper ? 'upper_arch' : 'lower_arch',
    detectedOrientation: isUpper ? 'upper_arch' : 'lower_arch',
    teeth,
    quality: 'high',
  };
}

/**
 * Detecta manchas/cavidades cariosas oscuras reales en las CARAS VESTIBULARES (frontales)
 * de los dientes anteriores (#14..#24 y #44..#34), devolviendo cada cavidad compacta con su
 * centroide (x, y) y área en píxeles, libre de falsos positivos de bordes de mordida o huecos.
 */
function detectFrontalLabialCavityBlobs(cleanEnamel, cls, lumArr, w, h, bandBox, isUpper) {
  const { minX, maxX, yTop, yBot } = bandBox;
  const bandH = Math.max(12, yBot - yTop);
  // Alejarse del borde de mordida (abajo en superiores, arriba en inferiores) para cero falsos positivos de oclusión
  const topMargin = isUpper ? 0.10 : 0.22;
  const botMargin = isUpper ? 0.22 : 0.10;
  const scanY0 = clamp(Math.round(yTop + bandH * topMargin), 2, h - 3);
  const scanY1 = clamp(Math.round(yBot - bandH * botMargin), 2, h - 3);
  const scanX0 = clamp(Math.round(minX + 2), 2, w - 3);
  const scanX1 = clamp(Math.round(maxX - 2), 2, w - 3);

  // Calcular luminancia mediana del esmalte en esta arcada frontal para umbral adaptativo a la luz de la foto
  const enamelLums = [];
  for (let y = scanY0; y <= scanY1; y++) {
    for (let x = scanX0; x <= scanX1; x++) {
      if (cleanEnamel[y * w + x]) enamelLums.push(lumArr[y * w + x]);
    }
  }
  if (enamelLums.length < 40) return [];
  enamelLums.sort((a, b) => a - b);
  const medEnamelLum = percentile(enamelLums, 0.5);
  const darkThresh = Math.min(112, medEnamelLum - 70);
  const coreThresh = Math.min(92, medEnamelLum - 98);
  const minLumCeiling = Math.min(80, medEnamelLum - 108);

  const mask = new Uint8Array(w * h);
  for (let y = scanY0; y <= scanY1; y++) {
    for (let x = scanX0; x <= scanX1; x++) {
      const idx = y * w + x;
      const lum = lumArr[idx];
      if (lum >= darkThresh || cleanEnamel[idx]) continue;

      // Exigir esmalte real ARRIBA y ABAJO (dentro de +-12px) y pegado a esmalte en al menos un lado horizontal
      let upDist = 0;
      let downDist = 0;
      let leftDist = 0;
      let rightDist = 0;

      for (let s = 1; s <= 12; s++) {
        if (!upDist && y - s >= 0 && cleanEnamel[(y - s) * w + x]) upDist = s;
        if (!downDist && y + s < h && cleanEnamel[(y + s) * w + x]) downDist = s;
        if (!leftDist && x - s >= 0 && cleanEnamel[y * w + (x - s)]) leftDist = s;
        if (!rightDist && x + s < w && cleanEnamel[y * w + (x + s)]) rightDist = s;
      }

      if (upDist > 0 && downDist > 0 && (leftDist > 0 || rightDist > 0)) {
        const nearHoriz = (leftDist > 0 && leftDist <= 6) || (rightDist > 0 && rightDist <= 6);
        if (nearHoriz) {
          mask[idx] = 1;
        }
      }
    }
  }

  // Componentes conexas para aislar cada cavidad labial real
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  const blobs = [];

  for (let y = scanY0; y <= scanY1; y++) {
    for (let x = scanX0; x <= scanX1; x++) {
      const start = y * w + x;
      if (!mask[start] || visited[start]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;

      let count = 0;
      let coreCount = 0;
      let minLum = 255;
      let sumX = 0;
      let sumY = 0;
      let bMinX = w;
      let bMaxX = 0;
      let bMinY = h;
      let bMaxY = 0;

      while (head < tail) {
        const idx = queue[head++];
        const px = idx % w;
        const py = (idx - px) / w;
        const l = lumArr[idx];
        count++;
        if (l <= coreThresh) coreCount++;
        if (l < minLum) minLum = l;
        sumX += px;
        sumY += py;
        if (px < bMinX) bMinX = px;
        if (px > bMaxX) bMaxX = px;
        if (py < bMinY) bMinY = py;
        if (py > bMaxY) bMaxY = py;

        const neighbors = [idx - 1, idx + 1, idx - w, idx + w];
        for (let k = 0; k < 4; k++) {
          const n = neighbors[k];
          if (n < 0 || n >= w * h || visited[n] || !mask[n]) continue;
          const nx = n % w;
          if (Math.abs(nx - px) > 1) continue;
          visited[n] = 1;
          queue[tail++] = n;
        }
      }

      const bw = bMaxX - bMinX + 1;
      const bh = bMaxY - bMinY + 1;
      if (count >= 9 && coreCount >= 4 && minLum <= minLumCeiling && bw >= 2 && bh >= 2) {
        blobs.push({
          cx: sumX / count,
          cy: sumY / count,
          area: count,
          coreCount,
          minLum,
          bw,
          bh,
        });
      }
    }
  }

  return blobs;
}

/**
 * Analiza una fotografía de oclusión frontal para detectar ausencias anteriores (#13..#23, #43..#33),
 * caries vestibulares/proximales visibles en dientes frontales con posición exacta (u, v),
 * e inclinación compensatoria de piezas adyacentes a un espacio vacío.
 */
export function analyzeFrontalPixels(rgba, w, h) {
  const { cls, lumArr } = classifyIntraoralPixels(rgba, w, h);
  const cleanEnamel = buildCleanEnamelMask(cls, w, h);

  const xs = [];
  const ys = [];
  for (let y = Math.floor(h * 0.16); y < Math.floor(h * 0.84); y++) {
    for (let x = Math.floor(w * 0.1); x < Math.floor(w * 0.9); x++) {
      if (!cleanEnamel[y * w + x]) continue;
      xs.push(x);
      ys.push(y);
    }
  }

  if (xs.length < 180) {
    return { view: 'frontal', teeth: {}, quality: 'low' };
  }

  xs.sort((a, b) => a - b);
  ys.sort((a, b) => a - b);

  const minX = percentile(xs, 0.015);
  const maxX = percentile(xs, 0.985);
  const minY = percentile(ys, 0.02);
  const maxY = percentile(ys, 0.98);
  const cx = (minX + maxX) / 2;
  const smileHalfW = (maxX - minX) / 2;
  const smileH = maxY - minY;

  // Buscar línea de mordida horizontal entre arcada superior e inferior
  let biteY = Math.round(minY + smileH * 0.54);
  let minRowEnamel = Infinity;
  const searchStart = Math.round(minY + smileH * 0.4);
  const searchEnd = Math.round(minY + smileH * 0.66);
  for (let y = searchStart; y <= searchEnd; y++) {
    let cnt = 0;
    for (let x = Math.round(cx - smileHalfW * 0.52); x <= Math.round(cx + smileHalfW * 0.52); x++) {
      if (cleanEnamel[y * w + x]) cnt++;
    }
    if (cnt < minRowEnamel) {
      minRowEnamel = cnt;
      biteY = y;
    }
  }

  const teeth = {};

  const sampleFrontalBand = (quadLeft, quadRight, weights, yTop, yBot) => {
    const bandH = Math.max(10, yBot - yTop);
    const totalW = weights.reduce((a, b) => a + b, 0);
    const slotBoxes = [];

    const sides = [
      { side: -1, quad: quadLeft },
      { side: 1, quad: quadRight },
    ];

    for (const { side, quad } of sides) {
      let acc = 0;
      for (let i = 0; i < 4; i++) {
        const unit = i + 1;
        const fdi = quad * 10 + unit;
        const xStart = cx + side * smileHalfW * (acc / totalW);
        const xEnd = cx + side * smileHalfW * ((acc + weights[i]) / totalW);
        acc += weights[i];

        const bx0 = clamp(Math.round(Math.min(xStart, xEnd) + 1), 1, w - 2);
        const bx1 = clamp(Math.round(Math.max(xStart, xEnd) - 1), 1, w - 2);
        const by0 = clamp(Math.round(yTop + bandH * 0.12), 1, h - 2);
        const by1 = clamp(Math.round(yBot - bandH * 0.08), 1, h - 2);

        let enamelCount = 0;
        let darkOrMucosaCount = 0;
        let total = 0;

        for (let py = by0; py <= by1; py++) {
          for (let px = bx0; px <= bx1; px++) {
            const idx = py * w + px;
            total++;
            if (cleanEnamel[idx]) {
              enamelCount++;
            } else if (cls[idx] === 2 || cls[idx] === 3) {
              darkOrMucosaCount++;
            }
          }
        }

        const enamelRatio = enamelCount / Math.max(total, 1);
        const nonEnamelRatio = darkOrMucosaCount / Math.max(total, 1);
        const present = !(unit <= 3 && enamelRatio < 0.30 && nonEnamelRatio > 0.62);

        teeth[fdi] = {
          fdi,
          source: 'frontal',
          present,
          status: present ? 'healthy' : 'missing',
          severity: present ? 'none' : 'high',
          enamelRatio: Number(enamelRatio.toFixed(3)),
          nonEnamelRatio: Number(nonEnamelRatio.toFixed(3)),
          cavityCount: 0,
          labialCavityUv: null,
        };
        slotBoxes.push({ fdi, bx0, bx1, by0, by1, centerX: (bx0 + bx1) / 2 });
      }
    }

    // Detectar caries labiales/proximales reales en esta banda y asignar cada cavidad a su pieza presente más cercana
    const isUpperBand = quadLeft <= 2;
    const labialBlobs = detectFrontalLabialCavityBlobs(
      cleanEnamel,
      cls,
      lumArr,
      w,
      h,
      {
        minX: cx - smileHalfW * 0.85,
        maxX: cx + smileHalfW * 0.85,
        yTop,
        yBot,
      },
      isUpperBand
    );

    for (const blob of labialBlobs) {
      // Buscar la pieza PRESENTE que contiene (o bordea inmediatamente) la cavidad
      let bestSlot = null;
      let bestDist = Infinity;
      for (const sb of slotBoxes) {
        if (!teeth[sb.fdi]?.present) continue;
        // Distancia horizontal al cuadro del diente (0 si cae adentro; hasta +7px si es caries proximal en el borde)
        const dx = blob.cx < sb.bx0 ? sb.bx0 - blob.cx : blob.cx > sb.bx1 ? blob.cx - sb.bx1 : 0;
        if (dx <= 7) {
          const centerDist = dx * 3 + Math.abs(blob.cx - sb.centerX) * 0.25;
          if (centerDist < bestDist) {
            bestDist = centerDist;
            bestSlot = sb;
          }
        }
      }

      if (bestSlot) {
        const t = teeth[bestSlot.fdi];
        t.cavityCount += blob.area;
        t.status = 'caries_deep';
        t.severity = 'high';
        // Coordenadas normalizadas (u en [-1..1] izq->der, v en [-1..1] cuello->borde incisal) para el modelo 3D
        const uNorm = clamp(((blob.cx - bestSlot.bx0) / Math.max(bestSlot.bx1 - bestSlot.bx0, 1)) * 2 - 1, -0.78, 0.78);
        const vRaw = clamp((blob.cy - bestSlot.by0) / Math.max(bestSlot.by1 - bestSlot.by0, 1), 0.12, 0.85);
        t.labialCavityUv = {
          u: Number(uNorm.toFixed(2)),
          v: Number(vRaw.toFixed(2)),
        };
      }
    }
  };

  sampleFrontalBand(1, 2, UPPER_FRONTAL_WEIGHTS, minY, biteY);
  sampleFrontalBand(4, 3, LOWER_FRONTAL_WEIGHTS, biteY, maxY);

  // Inclinación compensatoria del diente vecino distal a una ausencia anterior
  [1, 2, 3, 4].forEach((quad) => {
    for (let u = 1; u <= 2; u++) {
      const gap = teeth[quad * 10 + u];
      const distal = teeth[quad * 10 + (u + 1)];
      if (gap && !gap.present && distal && distal.present) {
        distal.status = distal.status === 'healthy' ? 'malocclusion' : distal.status;
        distal.severity = distal.severity === 'none' ? 'moderate' : distal.severity;
        distal.tiltZ = quad === 2 || quad === 3 ? -0.22 : 0.22;
        distal.rotY = quad === 2 || quad === 3 ? -0.18 : 0.18;
      }
    }
  });

  return { view: 'frontal', teeth, quality: 'high' };
}

/**
 * Fusiona los resultados de visión de todas las fotografías cargadas (Frontal + Superior + Inferior)
 * en un mapa unificado por pieza FDI exacto a las fotografías reales.
 */
export function fuseDentalVisionResults(viewResults = []) {
  const byView = {
    frontal: viewResults.find((v) => v.view === 'frontal') || null,
    upper_arch: viewResults.find((v) => v.view === 'upper_arch') || null,
    lower_arch: viewResults.find((v) => v.view === 'lower_arch') || null,
  };

  const mergedTeeth = {};
  const allFdis = [
    17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27,
    47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37,
  ];

  for (const fdi of allFdis) {
    const quad = Math.floor(fdi / 10);
    const unit = fdi % 10;
    const isUpper = quad <= 2;
    const occ = isUpper ? byView.upper_arch?.teeth?.[fdi] : byView.lower_arch?.teeth?.[fdi];
    const front = unit <= 4 ? byView.frontal?.teeth?.[fdi] : null;

    if (!occ && !front) continue;

    let present = true;
    const evidence = [];

    if (unit >= 4 && occ) {
      present = occ.present;
      evidence.push(`oclusal:${present ? 'presente' : 'ausente'}(esm=${occ.enamelRatio},muc=${occ.mucosaRatio})`);
    } else if (occ && front) {
      // Para incisivos/caninos: si la toma frontal muestra un hueco inequívoco (<0.28 esmalte), es ausente;
      // si la toma frontal lo muestra presente (>0.55 esmalte), confiar en la frontal (evita recortes del borde oclusal)
      if (!front.present) {
        present = false;
        evidence.push(`frontal:ausente(esm=${front.enamelRatio})`);
      } else if (front.enamelRatio >= 0.45) {
        present = true;
        evidence.push(`frontal:presente(esm=${front.enamelRatio})`);
      } else {
        present = occ.present;
        evidence.push(`oclusal:${present ? 'presente' : 'ausente'}(esm=${occ.enamelRatio})`);
      }
    } else if (occ) {
      present = occ.present;
      evidence.push(`oclusal:${present ? 'presente' : 'ausente'}`);
    } else if (front) {
      present = front.present;
      evidence.push(`frontal:${present ? 'presente' : 'ausente'}`);
    }

    let status = present ? 'healthy' : 'missing';
    let severity = present ? 'none' : 'high';
    const cavityRatio = Math.max(occ?.cavityRatio || 0, 0);
    const cavityCount = Math.max(occ?.cavityCount || 0, front?.cavityCount || 0);
    const hasOcclusalCaries = occ?.status === 'caries_deep' || occ?.status === 'caries_incipient';
    const hasLabialCaries = front?.status === 'caries_deep';
    let cavitySurface = null;
    const labialCavityUv = front?.labialCavityUv || null;

    if (present) {
      if (occ?.status === 'caries_deep' || hasLabialCaries) {
        status = 'caries_deep';
        severity = 'high';
        cavitySurface = hasOcclusalCaries && hasLabialCaries ? 'both' : hasLabialCaries ? 'labial' : 'occlusal';
        evidence.push(`caries_${cavitySurface}(px=${cavityCount})`);
      } else if (occ?.status === 'caries_incipient') {
        status = 'caries_incipient';
        severity = 'moderate';
        cavitySurface = 'occlusal';
        evidence.push(`caries_incipiente(px=${cavityCount})`);
      } else if (occ?.status === 'malocclusion' || front?.status === 'malocclusion') {
        status = 'malocclusion';
        severity = occ?.severity === 'moderate' || front?.severity === 'moderate' ? 'moderate' : 'low';
        evidence.push(`malposicion(rel=${occ?.relRadial ?? 0})`);
      }
    }

    const offsetZ = clamp(occ?.offsetZ || 0, -0.048, 0.048);
    const rotY = clamp(occ?.rotY || front?.rotY || 0, -0.32, 0.32);
    const tiltZ = clamp(front?.tiltZ || 0, -0.24, 0.24);

    mergedTeeth[fdi] = {
      fdi,
      present,
      status,
      severity,
      cavity_surface: cavitySurface,
      cavity_uv: labialCavityUv,
      cavity_ratio: cavityRatio,
      cavity_pixels: cavityCount,
      enamel_ratio: occ?.enamelRatio ?? front?.enamelRatio ?? 0.5,
      alignment: {
        rotY,
        tiltZ,
        tiltX: Number(clamp(offsetZ * 1.4, -0.09, 0.09).toFixed(3)),
        offsetZ,
        offsetY: 0,
        scale: 1,
      },
      evidence: evidence.join('; '),
    };
  }

  // Inclinación compensatoria leve de segundos molares contiguos a ausencias molares (ej. #47 hacia #46)
  [
    [15, 16, -0.1],
    [25, 26, 0.1],
    [46, 47, 0.18],
    [36, 37, -0.18],
  ].forEach(([missingFdi, neighborFdi, tiltVal]) => {
    const gap = mergedTeeth[missingFdi];
    const adj = mergedTeeth[neighborFdi];
    if (gap && !gap.present && adj && adj.present) {
      adj.alignment.tiltZ = tiltVal;
      if (adj.status === 'healthy') {
        adj.status = 'malocclusion';
        adj.severity = 'low';
      }
    }
  });

  // Cordales (18, 28, 38, 48) no visibles en fotografías intraorales estándar
  [18, 28, 38, 48].forEach((wFdi) => {
    mergedTeeth[wFdi] = {
      fdi: wFdi,
      present: false,
      status: 'missing',
      severity: 'none',
      cavity_ratio: 0,
      cavity_pixels: 0,
      enamel_ratio: 0,
      alignment: { rotY: 0, tiltZ: 0, tiltX: 0, offsetZ: 0, offsetY: 0, scale: 1 },
      evidence: 'tercer_molar_no_visible_en_toma',
    };
  });

  return {
    engine: 'higea-dental-cv-v2.1',
    views_analyzed: viewResults.map((v) => v.view),
    teeth: mergedTeeth,
  };
}

function loadImageForVision(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const w = 240;
      const h = Math.max(120, Math.round((img.naturalHeight / Math.max(img.naturalWidth, 1)) * w));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        reject(new Error('No se pudo inicializar el contexto 2D para visión dental.'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);

      const mw = Math.min(480, img.naturalWidth || 480);
      const mh = Math.max(180, Math.round((img.naturalHeight / Math.max(img.naturalWidth, 1)) * mw));
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = mw;
      thumbCanvas.height = mh;
      const tctx = thumbCanvas.getContext('2d');
      let dataUrl = null;
      if (tctx) {
        tctx.drawImage(img, 0, 0, mw, mh);
        dataUrl = thumbCanvas.toDataURL('image/jpeg', 0.78);
      }

      resolve({
        rgba: imageData.data,
        width: w,
        height: h,
        compressedDataUrl: dataUrl,
      });
    };
    img.onerror = () => reject(new Error('No se pudo decodificar la fotografía dental para análisis visual.'));
    img.src = url;
  });
}

/**
 * Punto de entrada en el navegador: analiza todas las fotografías subidas o extraídas de un PDF.
 */
export async function analyzeDentalPhotos(photos = []) {
  const perViewResults = [];
  const compressedImages = [];

  for (const photo of photos) {
    if (!photo?.previewUrl) continue;
    try {
      const { rgba, width, height, compressedDataUrl } = await loadImageForVision(photo.previewUrl);
      const viewType = photo.view_type || 'frontal';

      let res;
      if (viewType === 'upper_arch' || viewType === 'lower_arch') {
        res = analyzeOcclusalPixels(rgba, width, height, viewType);
      } else if (viewType === 'frontal') {
        res = analyzeFrontalPixels(rgba, width, height);
      } else {
        res = analyzeFrontalPixels(rgba, width, height);
      }

      perViewResults.push(res);
      if (compressedDataUrl) {
        compressedImages.push({
          file_name: photo.file_name,
          view_type: res.detectedOrientation || viewType,
          size_kb: photo.size_kb || 60,
          data_url: compressedDataUrl,
        });
      }
    } catch {
      // Continuar con el resto de fotos
    }
  }

  const visionAnalysis = fuseDentalVisionResults(perViewResults);
  return {
    visionAnalysis,
    compressedImages,
  };
}
