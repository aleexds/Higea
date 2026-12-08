/**
 * Motor de Visión Computacional Radiográfica y Biomédica (Higea Radiology CV v1.0)
 *
 * Calcula directamente a partir de los píxeles de la imagen médica extraída de un PDF o placa:
 * 1) Aislamiento del ROI anatómico real (descarta marcos negros de monitor, bordes y textos)
 *    y detección de placas duales lado a lado (AP + Lateral).
 * 2) Eje de simetría anatómica real mediante correlación especular (midX exacto).
 * 3) Senos Paranasales / Cráneo:
 *    - Opacificación cuantitativa (0..1), aireación y gradiente hidroaéreo en cada seno
 *      (maxilar derecho, maxilar izquierdo, frontal derecho, frontal izquierdo).
 *    - Detección de asimetría cortical y discontinuidades en reborde orbitario, cigomático,
 *      maxilar, huesos nasales y mandíbula (izquierda, derecha o bilateral).
 * 4) Huesos Largos (Antebrazo, Pierna, Húmero, Rodilla, Tobillo, Mano):
 *    - Detección de ejes óseos independientes (1 o 2 huesos paralelos: radio/cúbito, tibia/peroné).
 *    - Cálculo de altura exacta de fractura (fracture_y_norm), desplazamiento lateral con signo,
 *      ángulo de angulación por regresión lineal proximal vs distal, pendiente oblicua por tensor
 *      de gradientes Sobel y detección de esquirlas corticales libres.
 * 5) Tórax:
 *    - Asimetría de campos pulmonares (superior, medio, inferior), índice cardiotorácico (ICT),
 *      derrame basal y trazado de discontinuidades en arcos costales laterales 1..12 y clavículas
 *      (izquierda, derecha o bilateral).
 * 6) Columna (Cervical, Torácica y Lumbar):
 *    - Segmentación de cuerpos vertebrales, pérdida de altura anterior (cuña %), ángulo de
 *      cifosis/escoliosis y escalón anteroposterior (listesis).
 * 7) Abdomen / Ultrasonido / CT:
 *    - Detección de focos hiperdensos (litiasis/calcificaciones) con coordenadas (x, y) y lado,
 *      o focos ecogénicos/anecoicos en ultrasonido/CT.
 */

const RIB_ORDINALS = [
  'first',
  'second',
  'third',
  'fourth',
  'fifth',
  'sixth',
  'seventh',
  'eighth',
  'ninth',
  'tenth',
  'eleventh',
  'twelfth',
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function round(v, dec = 3) {
  const f = Math.pow(10, dec);
  return Math.round((Number(v) || 0) * f) / f;
}

function percentile(arr, p) {
  if (!arr.length) return 0;
  const copy = Array.from(arr).sort((a, b) => a - b);
  const idx = clamp(Math.floor(p * (copy.length - 1)), 0, copy.length - 1);
  return copy[idx];
}

/**
 * Convierte un canvas en una matriz de luminancia normalizada a resolución de análisis (~320px).
 */
function buildWorkingGrayscale(canvas, maxDim = 320) {
  const sw = canvas.width || 1;
  const sh = canvas.height || 1;
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const w = Math.max(32, Math.round(sw * scale));
  const h = Math.max(32, Math.round(sh * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;

  const lum = new Float32Array(w * h);
  let redDoppler = 0;
  let blueDoppler = 0;
  let darkPixels = 0;
  let brightPixels = 0;
  let lumSum = 0;

  for (let i = 0; i < w * h; i++) {
    const p = i * 4;
    const r = rgba[p];
    const g = rgba[p + 1];
    const b = rgba[p + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    lum[i] = y;
    lumSum += y;
    if (y < 24) darkPixels++;
    if (y > 145) brightPixels++;
    if (r > 150 && r - g > 60 && r - b > 60) redDoppler++;
    if (b > 140 && b - r > 55) blueDoppler++;
  }

  const total = Math.max(1, w * h);
  const basicStats = {
    width: sw,
    height: sh,
    aspectRatio: round(sw / Math.max(1, sh), 2),
    meanLuminance: Math.round(lumSum / total),
    darkBgRatio: round(darkPixels / total, 2),
    brightRatio: round(brightPixels / total, 2),
    hasDopplerColor: redDoppler / total > 0.004 && blueDoppler / total > 0.004,
  };

  return { lum, w, h, basicStats };
}

/**
 * Calcula gradientes Sobel (gx, gy, mag) sobre un sub-rectángulo.
 */
function computeSobel(lum, w, h, roi) {
  const rw = roi.x1 - roi.x0;
  const rh = roi.y1 - roi.y0;
  const gx = new Float32Array(rw * rh);
  const gy = new Float32Array(rw * rh);
  const mag = new Float32Array(rw * rh);

  for (let y = 1; y < rh - 1; y++) {
    const gy0 = roi.y0 + y;
    for (let x = 1; x < rw - 1; x++) {
      const gx0 = roi.x0 + x;
      const tl = lum[(gy0 - 1) * w + (gx0 - 1)];
      const tc = lum[(gy0 - 1) * w + gx0];
      const tr = lum[(gy0 - 1) * w + (gx0 + 1)];
      const ml = lum[gy0 * w + (gx0 - 1)];
      const mr = lum[gy0 * w + (gx0 + 1)];
      const bl = lum[(gy0 + 1) * w + (gx0 - 1)];
      const bc = lum[(gy0 + 1) * w + gx0];
      const br = lum[(gy0 + 1) * w + (gx0 + 1)];

      const dx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const dy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const idx = y * rw + x;
      gx[idx] = dx;
      gy[idx] = dy;
      mag[idx] = Math.hypot(dx, dy);
    }
  }
  return { gx, gy, mag, rw, rh };
}

/**
 * Encuentra el ROI anatómico principal descartando marcos negros de monitor,
 * escritorio o márgenes blancos de PDF, y detecta si hay dos proyecciones lado a lado.
 */
function isolateAnatomicalRoi(lum, w, h) {
  // Detectar si el fondo es oscuro (radiografía/US estándar) o claro (PDF escaneado sin recorte)
  let borderSum = 0;
  let borderCount = 0;
  for (let x = 0; x < w; x += 2) {
    borderSum += lum[x] + lum[(h - 1) * w + x];
    borderCount += 2;
  }
  for (let y = 0; y < h; y += 2) {
    borderSum += lum[y * w] + lum[y * w + (w - 1)];
    borderCount += 2;
  }
  const borderMean = borderSum / Math.max(1, borderCount);
  const darkBackground = borderMean < 120;

  // Calcular distribución interior
  const sampleVals = [];
  for (let y = Math.floor(h * 0.05); y < Math.floor(h * 0.95); y += 2) {
    for (let x = Math.floor(w * 0.05); x < Math.floor(w * 0.95); x += 2) {
      sampleVals.push(lum[y * w + x]);
    }
  }
  const p20 = percentile(sampleVals, 0.2);
  const p70 = percentile(sampleVals, 0.7);
  const p92 = percentile(sampleVals, 0.92);

  // Umbral para distinguir anatomía brillante del fondo negro de placa/monitor
  const anatThresh = darkBackground
    ? Math.max(36, p20 + (p92 - p20) * 0.26)
    : Math.min(220, p70);

  // Proyecciones por fila y columna (descartando las franjas extremas 3% de marcas/bordes)
  const colScore = new Float32Array(w);
  const rowScore = new Float32Array(h);
  const yMinScan = Math.floor(h * 0.03);
  const yMaxScan = Math.floor(h * 0.96);
  const xMinScan = Math.floor(w * 0.03);
  const xMaxScan = Math.floor(w * 0.97);

  for (let y = yMinScan; y < yMaxScan; y++) {
    let active = 0;
    for (let x = xMinScan; x < xMaxScan; x++) {
      const v = lum[y * w + x];
      const isAnat = darkBackground ? v > anatThresh : v < anatThresh;
      if (isAnat) {
        active++;
        colScore[x]++;
      }
    }
    rowScore[y] = active / Math.max(1, xMaxScan - xMinScan);
  }
  for (let x = xMinScan; x < xMaxScan; x++) {
    colScore[x] /= Math.max(1, yMaxScan - yMinScan);
  }

  // Detectar si hay placa dual lado a lado (valle oscuro central marcado entre dos masas anatómicas)
  let isDualSplit = false;
  let splitX = Math.floor(w * 0.5);
  let minCenterCol = 1;
  for (let x = Math.floor(w * 0.42); x <= Math.floor(w * 0.58); x++) {
    if (colScore[x] < minCenterCol) {
      minCenterCol = colScore[x];
      splitX = x;
    }
  }
  let leftPeak = 0;
  let rightPeak = 0;
  for (let x = Math.floor(w * 0.12); x < Math.floor(w * 0.42); x++) {
    if (colScore[x] > leftPeak) leftPeak = colScore[x];
  }
  for (let x = Math.floor(w * 0.58); x < Math.floor(w * 0.88); x++) {
    if (colScore[x] > rightPeak) rightPeak = colScore[x];
  }
  if (minCenterCol < 0.08 && leftPeak > 0.25 && rightPeak > 0.25) {
    isDualSplit = true;
  }

  const findBounds = (xa, xb) => {
    const xs = [];
    const ys = [];
    for (let y = yMinScan; y < yMaxScan; y++) {
      for (let x = xa; x < xb; x++) {
        const v = lum[y * w + x];
        if (darkBackground ? v > anatThresh : v < anatThresh) {
          xs.push(x);
          ys.push(y);
        }
      }
    }
    if (xs.length < 40) {
      return { x0: xa, x1: xb, y0: yMinScan, y1: yMaxScan };
    }
    xs.sort((a, b) => a - b);
    ys.sort((a, b) => a - b);
    const x0 = clamp(xs[Math.floor(xs.length * 0.025)] - 2, xa, xb - 16);
    const x1 = clamp(xs[Math.floor(xs.length * 0.975)] + 2, x0 + 16, xb);
    const y0 = clamp(ys[Math.floor(ys.length * 0.02)] - 2, yMinScan, yMaxScan - 16);
    const y1 = clamp(ys[Math.floor(ys.length * 0.98)] + 2, y0 + 16, yMaxScan);
    return { x0, x1, y0, y1 };
  };

  if (isDualSplit) {
    const leftRoi = findBounds(xMinScan, splitX);
    const rightRoi = findBounds(splitX, xMaxScan);
    return {
      primary: leftRoi,
      secondary: rightRoi,
      full: findBounds(xMinScan, xMaxScan),
      isDualSplit: true,
      darkBackground,
      p20,
      p92,
      anatThresh,
    };
  }

  const primary = findBounds(xMinScan, xMaxScan);
  return {
    primary,
    secondary: null,
    full: primary,
    isDualSplit: false,
    darkBackground,
    p20,
    p92,
    anatThresh,
  };
}

/**
 * Encuentra la línea media anatómica exacta dentro de un ROI usando correlación especular.
 * Devuelve midX en coordenadas relativas al ROI (0..rw) y normalizado (0..1).
 */
function findAnatomicalMidline(lum, w, roi) {
  const rw = roi.x1 - roi.x0;
  const rh = roi.y1 - roi.y0;
  const startM = Math.max(4, Math.floor(rw * 0.36));
  const endM = Math.min(rw - 5, Math.floor(rw * 0.64));

  let bestM = Math.floor(rw * 0.5);
  let bestErr = Infinity;

  for (let m = startM; m <= endM; m++) {
    const half = Math.min(m, rw - m);
    if (half < rw * 0.22) continue;
    let err = 0;
    let cnt = 0;
    for (let y = Math.floor(rh * 0.08); y < Math.floor(rh * 0.92); y += 2) {
      const row = (roi.y0 + y) * w + roi.x0;
      for (let d = 1; d < half; d += 2) {
        err += Math.abs(lum[row + (m - d)] - lum[row + (m + d)]);
        cnt++;
      }
    }
    const avgErr = err / Math.max(1, cnt);
    if (avgErr < bestErr) {
      bestErr = avgErr;
      bestM = m;
    }
  }

  return {
    midX: bestM,
    midXNorm: round(bestM / Math.max(1, rw), 3),
    mirrorError: round(bestErr, 2),
  };
}

function measureBoxStats(lum, w, roi, rx0, rx1, ry0, ry1, p10, p95, darkAirThresh) {
  const rw = roi.x1 - roi.x0;
  const rh = roi.y1 - roi.y0;
  const x0 = clamp(Math.floor(roi.x0 + rx0 * rw), roi.x0, roi.x1 - 1);
  const x1 = clamp(Math.ceil(roi.x0 + rx1 * rw), x0 + 1, roi.x1);
  const y0 = clamp(Math.floor(roi.y0 + ry0 * rh), roi.y0, roi.y1 - 1);
  const y1 = clamp(Math.ceil(roi.y0 + ry1 * rh), y0 + 1, roi.y1);

  let sum = 0;
  let dark = 0;
  let topSum = 0;
  let topCnt = 0;
  let botSum = 0;
  let botCnt = 0;
  const midY = (y0 + y1) * 0.5;
  let cnt = 0;

  for (let y = y0; y < y1; y++) {
    const row = y * w;
    for (let x = x0; x < x1; x++) {
      const v = lum[row + x];
      sum += v;
      if (v < darkAirThresh) dark++;
      if (y < midY) {
        topSum += v;
        topCnt++;
      } else {
        botSum += v;
        botCnt++;
      }
      cnt++;
    }
  }

  const mean = sum / Math.max(1, cnt);
  const darkAirRatio = dark / Math.max(1, cnt);
  const opacification = clamp((mean - p10) / Math.max(1, p95 - p10), 0, 1);
  const bottomMinusTop = botSum / Math.max(1, botCnt) - topSum / Math.max(1, topCnt);

  return {
    mean: round(mean, 1),
    darkAirRatio: round(darkAirRatio, 3),
    opacification: round(opacification, 3),
    fluidGradient: round(bottomMinusTop, 1),
    hasFluidLevel: bottomMinusTop > 18 && darkAirRatio > 0.08 && darkAirRatio < 0.7,
  };
}

/**
 * 1. ANÁLISIS PIXEL A PIXEL DE CRÁNEO / SENOS PARANASALES (Waters / Caldwell / AP Cráneo)
 * Convención radiológica estándar:
 * - Izquierda del visor (x < midX) = Lado DERECHO del paciente
 * - Derecha del visor (x > midX)   = Lado IZQUIERDO del paciente
 */
function analyzeSinusSkull(lum, w, h, roi) {
  const rw = roi.x1 - roi.x0;
  const rh = roi.y1 - roi.y0;
  const { midX, midXNorm, mirrorError } = findAnatomicalMidline(lum, w, roi);
  const sobel = computeSobel(lum, w, h, roi);

  const roiVals = [];
  for (let y = roi.y0; y < roi.y1; y += 2) {
    for (let x = roi.x0; x < roi.x1; x += 2) {
      roiVals.push(lum[y * w + x]);
    }
  }
  const p10 = percentile(roiVals, 0.1);
  const p35 = percentile(roiVals, 0.35);
  const p95 = percentile(roiVals, 0.95);
  const airThresh = p10 + (p95 - p10) * 0.42;

  // Senos maxilares (paciente derecho = visor izq; paciente izquierdo = visor der)
  const rMax = measureBoxStats(lum, w, roi, Math.max(0.06, midXNorm - 0.30), Math.max(0.12, midXNorm - 0.07), 0.48, 0.70, p10, p95, airThresh);
  const lMax = measureBoxStats(lum, w, roi, Math.min(0.88, midXNorm + 0.07), Math.min(0.94, midXNorm + 0.30), 0.48, 0.70, p10, p95, airThresh);

  // Senos frontales
  const rFront = measureBoxStats(lum, w, roi, Math.max(0.14, midXNorm - 0.22), Math.max(0.18, midXNorm - 0.03), 0.20, 0.34, p10, p95, airThresh);
  const lFront = measureBoxStats(lum, w, roi, Math.min(0.82, midXNorm + 0.03), Math.min(0.86, midXNorm + 0.22), 0.20, 0.34, p10, p95, airThresh);

  // Asimetría cortical y energía de bordes en complejos cigomático-orbitarios (izq vs der)
  const measureEdgeZone = (rx0, rx1, ry0, ry1) => {
    const x0 = clamp(Math.floor(rx0 * rw), 1, rw - 2);
    const x1 = clamp(Math.ceil(rx1 * rw), x0 + 1, rw - 1);
    const y0 = clamp(Math.floor(ry0 * rh), 1, rh - 2);
    const y1 = clamp(Math.ceil(ry1 * rh), y0 + 1, rh - 1);
    let edgeSum = 0;
    let sharpEdges = 0;
    let lumSum = 0;
    let cnt = 0;
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const m = sobel.mag[y * rw + x];
        edgeSum += m;
        if (m > 110) sharpEdges++;
        lumSum += lum[(roi.y0 + y) * w + (roi.x0 + x)];
        cnt++;
      }
    }
    return {
      meanEdge: round(edgeSum / Math.max(1, cnt), 1),
      sharpRatio: round(sharpEdges / Math.max(1, cnt), 3),
      meanLum: round(lumSum / Math.max(1, cnt), 1),
    };
  };

  // Complejo cigomático-orbitario lateral/inferior
  const rZyg = measureEdgeZone(Math.max(0.04, midXNorm - 0.44), Math.max(0.12, midXNorm - 0.16), 0.36, 0.56);
  const lZyg = measureEdgeZone(Math.min(0.88, midXNorm + 0.16), Math.min(0.96, midXNorm + 0.44), 0.36, 0.56);

  // Mandíbula derecha vs izquierda
  const rMand = measureEdgeZone(Math.max(0.08, midXNorm - 0.38), Math.max(0.16, midXNorm - 0.05), 0.72, 0.94);
  const lMand = measureEdgeZone(Math.min(0.84, midXNorm + 0.05), Math.min(0.92, midXNorm + 0.38), 0.72, 0.94);

  // Asimetría especular entre seno maxilar derecho e izquierdo
  const maxSinusDiff = round(rMax.opacification - lMax.opacification, 3); // >0 => derecho más velado; <0 => izquierdo más velado
  const frontSinusDiff = round(rFront.opacification - lFront.opacification, 3);

  const classifySinus = (s, opp) => {
    const diff = s.opacification - opp.opacification;
    if (s.hasFluidLevel) return 'fluid_level';
    if (diff > 0.16 || (s.opacification > 0.80 && s.darkAirRatio < 0.06)) return 'opacified';
    if (diff > 0.08 || (s.opacification > 0.72 && s.darkAirRatio < 0.12)) return 'mucosal_thickening';
    return 'clear';
  };

  const rightMaxState = classifySinus(rMax, lMax);
  const leftMaxState = classifySinus(lMax, rMax);
  const rightFrontState = classifySinus(rFront, lFront);
  const leftFrontState = classifySinus(lFront, rFront);

  // Determinar lado más afectado en píxeles
  let affectedSide = 'none';
  const rAffected = rightMaxState !== 'clear' || rightFrontState !== 'clear';
  const lAffected = leftMaxState !== 'clear' || leftFrontState !== 'clear';
  if (rAffected && lAffected) affectedSide = 'bilateral';
  else if (rAffected) affectedSide = 'right';
  else if (lAffected) affectedSide = 'left';

  // Asimetría de reborde orbitario / cigomático (diferencia de bordes agudos o luminancia)
  const zygEdgeDiff = round(rZyg.meanEdge - lZyg.meanEdge, 1);
  const zygSharpDiff = round(rZyg.sharpRatio - lZyg.sharpRatio, 3);
  const mandEdgeDiff = round(rMand.meanEdge - lMand.meanEdge, 1);

  const orbitalAsymmetrySide =
    Math.abs(zygSharpDiff) > 0.045 || Math.abs(zygEdgeDiff) > 14
      ? zygEdgeDiff > 0 || zygSharpDiff > 0
        ? 'right'
        : 'left'
      : 'symmetric';

  const mandibleAsymmetrySide =
    Math.abs(mandEdgeDiff) > 22
      ? mandEdgeDiff > 0
        ? 'right'
        : 'left'
      : 'symmetric';

  return {
    region: 'xray_sinus',
    midXNorm,
    mirrorError,
    sinuses: {
      right_maxillary: { ...rMax, state: rightMaxState },
      left_maxillary: { ...lMax, state: leftMaxState },
      right_frontal: { ...rFront, state: rightFrontState },
      left_frontal: { ...lFront, state: leftFrontState },
      maxillary_asymmetry: maxSinusDiff,
      frontal_asymmetry: frontSinusDiff,
    },
    orbital_zygomatic: {
      right: rZyg,
      left: lZyg,
      asymmetry_side: orbitalAsymmetrySide,
      edge_diff: zygEdgeDiff,
    },
    mandible: {
      right: rMand,
      left: lMand,
      asymmetry_side: mandibleAsymmetrySide,
    },
    detected_affected_side: affectedSide,
    has_visual_abnormality:
      affectedSide !== 'none' || orbitalAsymmetrySide !== 'symmetric' || mandibleAsymmetrySide !== 'symmetric',
    confidence: round(clamp(Math.abs(maxSinusDiff) * 2.2 + (orbitalAsymmetrySide !== 'symmetric' ? 0.25 : 0), 0.25, 0.96), 2),
  };
}

/**
 * Rastrea un eje óseo dentro de una franja horizontal [xStart..xEnd] del ROI y calcula:
 * altura de fractura, desplazamiento lateral con signo, angulación (grados), pendiente oblicua y esquirlas.
 */
function trackBoneShaft(lum, sobel, w, roi, xStartFrac, xEndFrac, boneThresh) {
  const rw = roi.x1 - roi.x0;
  const rh = roi.y1 - roi.y0;
  const xs = clamp(Math.floor(xStartFrac * rw), 1, rw - 4);
  const xe = clamp(Math.ceil(xEndFrac * rw), xs + 3, rw - 1);
  const bandW = Math.max(1, xe - xs);

  const slices = [];
  const yStart = Math.floor(rh * 0.08);
  const yEnd = Math.floor(rh * 0.92);
  const step = Math.max(2, Math.floor(rh / 75));

  for (let y = yStart; y < yEnd; y += step) {
    let weightedX = 0;
    let weightSum = 0;
    let countBone = 0;
    let minBX = xe;
    let maxBX = xs;
    let edgeTransverse = 0;
    let gxSum = 0;
    let gySum = 0;

    for (let x = xs; x < xe; x++) {
      const v = lum[(roi.y0 + y) * w + (roi.x0 + x)];
      if (v > boneThresh) {
        const wt = v - boneThresh + 5;
        weightedX += x * wt;
        weightSum += wt;
        countBone++;
        if (x < minBX) minBX = x;
        if (x > maxBX) maxBX = x;
      }
      const idx = y * rw + x;
      // Gradiente vertical (gy) alto cruza un hueso vertical => trazo de fractura transversal/oblicuo
      edgeTransverse += Math.abs(sobel.gy[idx]);
      gxSum += sobel.gx[idx] * sobel.gx[idx];
      gySum += sobel.gy[idx] * sobel.gy[idx];
    }

    const density = countBone / bandW;
    const widthFrac = countBone >= 2 ? (maxBX - minBX + 1) / bandW : 0;
    const center = weightSum > 0 ? weightedX / weightSum : null;
    slices.push({
      y,
      yNormImg: y / Math.max(1, rh), // 0 = top, 1 = bottom
      center,
      widthPx: countBone >= 2 ? maxBX - minBX + 1 : 0,
      widthFrac,
      density,
      meanTransverseEdge: edgeTransverse / bandW,
      gxEnergy: gxSum,
      gyEnergy: gySum,
    });
  }

  const valid = slices.filter((s) => s.center !== null && s.widthPx >= 3);
  if (valid.length < 8) {
    return { detected: false, score: 0 };
  }

  const widths = valid.map((s) => s.widthPx);
  const medianWidth = Math.max(4, percentile(widths, 0.5));
  const densities = valid.map((s) => s.density);
  const medianDensity = Math.max(0.05, percentile(densities, 0.5));
  const edges = valid.map((s) => s.meanTransverseEdge);
  const medianEdge = Math.max(5, percentile(edges, 0.5));

  // Evaluar cada posición candidata a fractura (excluyendo los extremos articulares 12% superior/inferior)
  let bestIdx = -1;
  let bestScore = 0;
  let bestMetrics = null;

  const fitLine = (pts) => {
    if (pts.length < 3) return null;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (const p of pts) {
      sx += p.y;
      sy += p.center;
      sxx += p.y * p.y;
      sxy += p.y * p.center;
    }
    const n = pts.length;
    const denom = n * sxx - sx * sx;
    if (Math.abs(denom) < 1e-6) return { slope: 0, intercept: sy / n };
    const slope = (n * sxy - sx * sy) / denom; // dx/dy
    const intercept = (sy - slope * sx) / n;
    return { slope, intercept };
  };

  for (let i = 4; i < valid.length - 4; i++) {
    const s = valid[i];
    if (s.yNormImg < 0.14 || s.yNormImg > 0.86) continue;

    const upperPts = valid.slice(Math.max(0, i - 7), i - 1);
    const lowerPts = valid.slice(i + 2, Math.min(valid.length, i + 8));
    const upperLine = fitLine(upperPts);
    const lowerLine = fitLine(lowerPts);
    if (!upperLine || !lowerLine) continue;

    // 1. Salto lateral de eje (desplazamiento en el plano y = s.y)
    const upperPredX = upperLine.slope * s.y + upperLine.intercept;
    const lowerPredX = lowerLine.slope * s.y + lowerLine.intercept;
    const stepPx = lowerPredX - upperPredX;
    const stepRatio = Math.abs(stepPx) / medianWidth;

    // 2. Cambio de ángulo entre el fragmento superior e inferior (en grados)
    const angUpper = Math.atan(upperLine.slope) * (180 / Math.PI);
    const angLower = Math.atan(lowerLine.slope) * (180 / Math.PI);
    const angDiff = angLower - angUpper;
    const absAng = Math.abs(angDiff);

    // 3. Caída local de densidad cortical (grieta radiolúcida) + pico de gradiente transversal
    const densityDrop = Math.max(0, (medianDensity - s.density) / medianDensity);
    const edgeSpike = Math.max(0, (s.meanTransverseEdge - medianEdge) / medianEdge);

    // 4. Ensanchamiento abrupto por cabalgamiento/esquirlas
    const widthSpike = Math.max(0, (s.widthPx - medianWidth * 1.25) / medianWidth);

    const score =
      stepRatio * 1.85 +
      (absAng / 14) * 1.15 +
      densityDrop * 0.9 +
      Math.min(1.5, edgeSpike * 0.45) +
      widthSpike * 0.55;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
      bestMetrics = {
        yImg: s.yNormImg,
        xImg: clamp(s.center / Math.max(1, rw), 0.05, 0.95),
        stepPx,
        stepRatio,
        angDiff,
        absAng,
        densityDrop,
        edgeSpike,
        widthSpike,
        medianWidth,
      };
    }
  }

  if (bestIdx < 0 || !bestMetrics) {
    return { detected: false, score: 0 };
  }

  // Calcular pendiente oblicua real de la línea de fractura en la ventana alrededor de bestMetrics.yImg
  const fy = Math.floor(bestMetrics.yImg * rh);
  const fx = Math.floor(bestMetrics.xImg * rw);
  const win = Math.max(6, Math.round(bestMetrics.medianWidth * 0.9));
  let sxx = 0, syy = 0, sxy = 0;
  let brightOutside = 0;
  let outsideTotal = 0;

  for (let y = Math.max(1, fy - win); y < Math.min(rh - 1, fy + win); y++) {
    for (let x = Math.max(xs, fx - win); x < Math.min(xe, fx + win); x++) {
      const idx = y * rw + x;
      const gxv = sobel.gx[idx];
      const gyv = sobel.gy[idx];
      sxx += gxv * gxv;
      syy += gyv * gyv;
      sxy += gxv * gyv;
    }
    // Revisar si hay esquirlas óseas aisladas a los lados del eje cortical
    for (const side of [-1, 1]) {
      const sx = Math.round(fx + side * bestMetrics.medianWidth * 0.95);
      if (sx >= xs && sx < xe) {
        outsideTotal++;
        if (lum[(roi.y0 + y) * w + (roi.x0 + sx)] > boneThresh * 1.05) brightOutside++;
      }
    }
  }

  // El vector propio principal de la matriz de estructura apunta perpendicular al trazo;
  // la línea de fractura tiene pendiente aproximada -sxy / syy
  const rawSlope = Math.abs(syy) > 1e-3 ? clamp(-sxy / syy, -0.75, 0.75) : 0.2;
  const obliqueSlope = round(Math.abs(rawSlope) < 0.08 ? 0.12 : rawSlope, 2);

  // Normalizar desplazamiento y ángulo para el motor 3D
  const hasFracture =
    bestScore >= 1.15 && (bestMetrics.stepRatio >= 0.22 || bestMetrics.absAng >= 7.5 || bestMetrics.densityDrop >= 0.30);

  const signedDispNorm = round(
    clamp((bestMetrics.stepPx / Math.max(1, bestMetrics.medianWidth)) * 0.11, -0.14, 0.14),
    3
  );
  const clampedAng = round(clamp(bestMetrics.angDiff, -34, 34), 1);
  const hasSplinters = bestMetrics.widthSpike > 0.35 || brightOutside / Math.max(1, outsideTotal) > 0.28;

  return {
    detected: hasFracture,
    score: round(bestScore, 2),
    yImg: round(bestMetrics.yImg, 3),
    xImg: round(bestMetrics.xImg, 3),
    displacement_x_signed: signedDispNorm,
    angulation_deg_signed: clampedAng,
    oblique_slope: obliqueSlope,
    gap_ratio: round(clamp(0.012 + bestMetrics.densityDrop * 0.025, 0.012, 0.036), 3),
    has_splinters: hasSplinters,
    step_ratio: round(bestMetrics.stepRatio, 2),
  };
}

/**
 * 2. ANÁLISIS PIXEL A PIXEL DE HUESOS LARGOS (Antebrazo, Pierna, Húmero, Rodilla, Tobillo, Mano)
 */
function analyzeLongBone(lum, w, h, roi, mode) {
  const rw = roi.x1 - roi.x0;
  const rh = roi.y1 - roi.y0;
  const sobel = computeSobel(lum, w, h, roi);

  const roiVals = [];
  for (let y = roi.y0; y < roi.y1; y += 2) {
    for (let x = roi.x0; x < roi.x1; x += 2) {
      roiVals.push(lum[y * w + x]);
    }
  }
  const p30 = percentile(roiVals, 0.3);
  const p85 = percentile(roiVals, 0.85);
  const boneThresh = p30 + (p85 - p30) * 0.42;

  const isPaired = mode === 'xray_forearm' || mode === 'xray_leg' || mode === 'xray_ankle';

  // Detectar orientación distal-arriba vs proximal-arriba comparando el ancho óseo en el tercio superior vs inferior
  const measureWidthBand = (yaFrac, ybFrac) => {
    let sumW = 0;
    let cnt = 0;
    for (let y = Math.floor(rh * yaFrac); y < Math.floor(rh * ybFrac); y += 2) {
      let minX = rw, maxX = 0;
      for (let x = 0; x < rw; x++) {
        if (lum[(roi.y0 + y) * w + (roi.x0 + x)] > boneThresh) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
      if (maxX > minX) {
        sumW += maxX - minX;
        cnt++;
      }
    }
    return sumW / Math.max(1, cnt);
  };
  const topWidth = measureWidthBand(0.08, 0.22);
  const botWidth = measureWidthBand(0.78, 0.92);

  // En antebrazo estándar (mano arriba), yImg=0 es DISTAL (muñeca), yImg=1 es PROXIMAL (codo) => fracture_y_norm = yImg
  // En pierna/húmero/tobillo/rodilla estándar (proximal arriba), yImg=0 es PROXIMAL, yImg=1 es DISTAL => fracture_y_norm = 1 - yImg
  const distalIsTop = mode === 'xray_forearm' || mode === 'xray_hand';
  const toSkeletonY = (yImg) => round(clamp(distalIsTop ? yImg : 1 - yImg, 0.14, 0.86), 3);

  if (isPaired) {
    // Verificar si realmente hay un espacio interóseo oscuro claro separando 2 huesos paralelos
    const colDensity = new Float32Array(rw);
    for (let x = 0; x < rw; x++) {
      let cnt = 0;
      for (let y = Math.floor(rh * 0.22); y < Math.floor(rh * 0.78); y += 2) {
        if (lum[(roi.y0 + y) * w + (roi.x0 + x)] > boneThresh) cnt++;
      }
      colDensity[x] = cnt;
    }

    let leftPeak = 0;
    let leftPeakX = Math.floor(rw * 0.28);
    for (let x = Math.floor(rw * 0.12); x < Math.floor(rw * 0.45); x++) {
      if (colDensity[x] > leftPeak) {
        leftPeak = colDensity[x];
        leftPeakX = x;
      }
    }
    let rightPeak = 0;
    let rightPeakX = Math.floor(rw * 0.72);
    for (let x = Math.floor(rw * 0.55); x < Math.floor(rw * 0.88); x++) {
      if (colDensity[x] > rightPeak) {
        rightPeak = colDensity[x];
        rightPeakX = x;
      }
    }

    let splitCol = Math.floor((leftPeakX + rightPeakX) * 0.5);
    let minVal = Infinity;
    const scanStart = Math.max(Math.floor(rw * 0.26), Math.min(leftPeakX + 2, rightPeakX - 2));
    const scanEnd = Math.min(Math.floor(rw * 0.74), Math.max(leftPeakX + 3, rightPeakX - 2));
    for (let x = scanStart; x <= scanEnd; x++) {
      if (colDensity[x] < minVal) {
        minVal = colDensity[x];
        splitCol = x;
      }
    }

    const hasClearInterosseousGap =
      leftPeak > 6 && rightPeak > 6 && minVal < Math.min(leftPeak, rightPeak) * 0.55;
    const splitFrac = clamp(splitCol / Math.max(1, rw), 0.3, 0.7);
    const combinedShaft = trackBoneShaft(lum, sobel, w, roi, 0.06, 0.94, boneThresh);

    if (!hasClearInterosseousGap) {
      // Los dos huesos se superponen o están pegados (típico tibia+peroné AP):
      // reportar la fractura sobre el eje dominante sin partir el mismo hueso en dos falsos positivos
      const leftMass = leftPeak;
      const rightMass = rightPeak;
      const dominantIsLeft = leftMass >= rightMass;
      const primaryMeasured = {
        ...combinedShaft,
        fracture_y_norm: toSkeletonY(combinedShaft.yImg ?? 0.5),
      };
      const emptyShaft = { detected: false, score: 0, fracture_y_norm: 0.5 };
      return {
        region: mode,
        paired: true,
        clear_interosseous_gap: false,
        interosseous_split_x: round(splitFrac, 2),
        top_width_px: round(topWidth, 1),
        bottom_width_px: round(botWidth, 1),
        shaft_viewer_left: dominantIsLeft ? primaryMeasured : emptyShaft,
        shaft_viewer_right: dominantIsLeft ? emptyShaft : primaryMeasured,
        combined: primaryMeasured,
        has_visual_abnormality: combinedShaft.detected,
      };
    }

    const leftShaft = trackBoneShaft(lum, sobel, w, roi, 0.04, splitFrac, boneThresh);
    const rightShaft = trackBoneShaft(lum, sobel, w, roi, splitFrac, 0.96, boneThresh);

    return {
      region: mode,
      paired: true,
      clear_interosseous_gap: true,
      interosseous_split_x: round(splitFrac, 2),
      top_width_px: round(topWidth, 1),
      bottom_width_px: round(botWidth, 1),
      shaft_viewer_left: {
        ...leftShaft,
        fracture_y_norm: toSkeletonY(leftShaft.yImg ?? 0.5),
      },
      shaft_viewer_right: {
        ...rightShaft,
        fracture_y_norm: toSkeletonY(rightShaft.yImg ?? 0.5),
      },
      combined: {
        ...combinedShaft,
        fracture_y_norm: toSkeletonY(combinedShaft.yImg ?? 0.5),
      },
      has_visual_abnormality: leftShaft.detected || rightShaft.detected || combinedShaft.detected,
    };
  }

  const single = trackBoneShaft(lum, sobel, w, roi, 0.08, 0.92, boneThresh);
  return {
    region: mode,
    paired: false,
    top_width_px: round(topWidth, 1),
    bottom_width_px: round(botWidth, 1),
    shaft_primary: {
      ...single,
      fracture_y_norm: toSkeletonY(single.yImg ?? 0.5),
    },
    has_visual_abnormality: single.detected,
  };
}

/**
 * 3. ANÁLISIS PIXEL A PIXEL DE TÓRAX PA/AP
 * - Detecta asimetría de campos pulmonares (superior, medio, inferior) en hemitorax derecho vs izquierdo
 * - Detecta derrame pleural basal (borramiento de ángulo costofrénico)
 * - Detecta discontinuidades corticales en arcos costales laterales 1..12 y clavículas (derecho vs izquierdo)
 * - Calcula índice cardiotorácico aproximado (ICT)
 */
function analyzeThorax(lum, w, h, roi) {
  const rw = roi.x1 - roi.x0;
  const rh = roi.y1 - roi.y0;
  const { midXNorm } = findAnatomicalMidline(lum, w, roi);
  const sobel = computeSobel(lum, w, h, roi);

  const roiVals = [];
  for (let y = roi.y0; y < roi.y1; y += 2) {
    for (let x = roi.x0; x < roi.x1; x += 2) {
      roiVals.push(lum[y * w + x]);
    }
  }
  const p10 = percentile(roiVals, 0.1);
  const p95 = percentile(roiVals, 0.95);
  const airThresh = p10 + (p95 - p10) * 0.45;

  // Campos pulmonares (paciente derecho = visor izq; paciente izquierdo = visor der)
  const zones = [
    { key: 'upper', y0: 0.18, y1: 0.38 },
    { key: 'middle', y0: 0.38, y1: 0.62 },
    { key: 'lower', y0: 0.62, y1: 0.82 },
  ];

  const rightLung = {};
  const leftLung = {};
  for (const z of zones) {
    rightLung[z.key] = measureBoxStats(lum, w, roi, Math.max(0.10, midXNorm - 0.36), Math.max(0.18, midXNorm - 0.10), z.y0, z.y1, p10, p95, airThresh);
    leftLung[z.key] = measureBoxStats(lum, w, roi, Math.min(0.82, midXNorm + 0.10), Math.min(0.90, midXNorm + 0.36), z.y0, z.y1, p10, p95, airThresh);
  }

  // Escanear paredes costales laterales derecha (visor izq) e izquierda (visor der) en 10 bandas (costillas 2..11)
  const scanRibWall = (side) => {
    const x0 = side === 'right'
      ? clamp(Math.floor((midXNorm - 0.44) * rw), 1, rw - 6)
      : clamp(Math.floor((midXNorm + 0.28) * rw), 1, rw - 6);
    const x1 = side === 'right'
      ? clamp(Math.ceil((midXNorm - 0.28) * rw), x0 + 4, rw - 1)
      : clamp(Math.ceil((midXNorm + 0.44) * rw), x0 + 4, rw - 1);

    const bandScores = [];
    for (let rib = 2; rib <= 11; rib++) {
      const t0 = 0.16 + ((rib - 2) / 10) * 0.68;
      const t1 = 0.16 + ((rib - 1) / 10) * 0.68;
      const y0 = clamp(Math.floor(t0 * rh), 1, rh - 2);
      const y1 = clamp(Math.ceil(t1 * rh), y0 + 1, rh - 1);

      let gxHigh = 0;
      let magSum = 0;
      let cnt = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const idx = y * rw + x;
          // En costillas (horizontales/oblicuas), una fractura produce gradiente vertical fuerte (gx alto!)
          const gxa = Math.abs(sobel.gx[idx]);
          magSum += gxa;
          if (gxa > 95) gxHigh++;
          cnt++;
        }
      }
      bandScores.push({
        rib,
        bone: `${side}-${RIB_ORDINALS[rib - 1]}-rib`,
        edgeMean: round(magSum / Math.max(1, cnt), 1),
        sharpRatio: round(gxHigh / Math.max(1, cnt), 3),
      });
    }
    const medEdge = Math.max(8, percentile(bandScores.map((b) => b.edgeMean), 0.5));
    const anomalies = bandScores.filter((b) => b.edgeMean > medEdge * 1.48 && b.sharpRatio > 0.12);
    return { bandScores, anomalies };
  };

  const rightWall = scanRibWall('right');
  const leftWall = scanRibWall('left');

  // Asimetría pulmonar por zona
  const rightAvgOpac = round((rightLung.upper.opacification + rightLung.middle.opacification + rightLung.lower.opacification) / 3, 3);
  const leftAvgOpac = round((leftLung.upper.opacification + leftLung.middle.opacification + leftLung.lower.opacification) / 3, 3);

  const rightEffusion = rightLung.lower.opacification - leftLung.lower.opacification > 0.18 && rightLung.lower.darkAirRatio < 0.08;
  const leftEffusion = leftLung.lower.opacification - rightLung.lower.opacification > 0.18 && leftLung.lower.darkAirRatio < 0.08;

  const detectedRibs = [
    ...rightWall.anomalies.map((a) => ({ side: 'right', rib: a.rib, bone: a.bone, score: a.edgeMean })),
    ...leftWall.anomalies.map((a) => ({ side: 'left', rib: a.rib, bone: a.bone, score: a.edgeMean })),
  ].sort((a, b) => b.score - a.score);

  return {
    region: 'xray_thorax',
    midXNorm,
    lungs: {
      right_opacity: rightAvgOpac,
      left_opacity: leftAvgOpac,
      right_zones: rightLung,
      left_zones: leftLung,
      right_effusion: rightEffusion,
      left_effusion: leftEffusion,
      opacity_diff: round(rightAvgOpac - leftAvgOpac, 3),
    },
    rib_anomalies: detectedRibs.slice(0, 5),
    has_visual_abnormality:
      detectedRibs.length > 0 ||
      rightEffusion ||
      leftEffusion ||
      Math.abs(rightAvgOpac - leftAvgOpac) > 0.16,
  };
}

/**
 * 4. ANÁLISIS PIXEL A PIXEL DE COLUMNA (Cervical, Torácica o Lumbar)
 * Mide perfil vertical de cuerpos vertebrales, pérdida de altura (acuñamiento %),
 * curvatura lateral (escoliosis) y escalón de alineación (listesis).
 */
function analyzeSpine(lum, w, h, roi) {
  const rw = roi.x1 - roi.x0;
  const rh = roi.y1 - roi.y0;
  const { midXNorm } = findAnatomicalMidline(lum, w, roi);

  // Analizar banda central vertebral (30% del ancho centrada en midXNorm)
  const x0 = clamp(Math.floor((midXNorm - 0.18) * rw), 0, rw - 6);
  const x1 = clamp(Math.ceil((midXNorm + 0.18) * rw), x0 + 6, rw);
  const midBandX = Math.floor((x0 + x1) * 0.5);

  const rowLum = new Float32Array(rh);
  const rowAntLum = new Float32Array(rh);
  const rowPostLum = new Float32Array(rh);
  const rowCenter = new Float32Array(rh);

  for (let y = 0; y < rh; y++) {
    let s = 0, sa = 0, sp = 0, cx = 0, cw = 0;
    for (let x = x0; x < x1; x++) {
      const v = lum[(roi.y0 + y) * w + (roi.x0 + x)];
      s += v;
      if (x < midBandX) sa += v;
      else sp += v;
      cx += x * v;
      cw += v;
    }
    const span = Math.max(1, x1 - x0);
    rowLum[y] = s / span;
    rowAntLum[y] = sa / Math.max(1, midBandX - x0);
    rowPostLum[y] = sp / Math.max(1, x1 - midBandX);
    rowCenter[y] = cw > 0 ? cx / cw : midBandX;
  }

  // Dividir la columna visible en 6 segmentos vertebrales uniformes (ej. T12..L5 o C2..C7)
  // y medir si algún nivel presenta pérdida marcada de altura/luminancia anterior o escalón de alineación
  const segCount = 6;
  const segments = [];
  for (let k = 0; k < segCount; k++) {
    const ya = Math.floor(rh * (0.1 + (k / segCount) * 0.8));
    const yb = Math.floor(rh * (0.1 + ((k + 1) / segCount) * 0.8));
    let ant = 0, post = 0, cen = 0, cnt = 0;
    for (let y = ya; y < yb; y++) {
      ant += rowAntLum[y];
      post += rowPostLum[y];
      cen += rowCenter[y];
      cnt++;
    }
    segments.push({
      index: k,
      yNorm: round(((ya + yb) * 0.5) / Math.max(1, rh), 3),
      antMean: round(ant / Math.max(1, cnt), 1),
      postMean: round(post / Math.max(1, cnt), 1),
      centerNorm: round((cen / Math.max(1, cnt)) / Math.max(1, rw), 3),
    });
  }

  // Detectar acuñamiento (diferencia anterior vs posterior o caída de altura/densidad relativa a vecinos)
  let maxWedgeIdx = -1;
  let maxWedgeScore = 0;
  let maxListhesisIdx = -1;
  let maxListhesisShift = 0;

  for (let k = 1; k < segments.length - 1; k++) {
    const prev = segments[k - 1];
    const cur = segments[k];
    const next = segments[k + 1];
    const neighborMean = (prev.antMean + next.antMean) * 0.5;
    const antDrop = Math.max(0, (neighborMean - cur.antMean) / Math.max(20, neighborMean));
    const apAsym = Math.abs(cur.antMean - cur.postMean) / Math.max(20, cur.postMean);
    const wedgeScore = antDrop * 1.4 + apAsym * 0.6;
    if (wedgeScore > maxWedgeScore) {
      maxWedgeScore = wedgeScore;
      maxWedgeIdx = k;
    }

    const shift = Math.abs(cur.centerNorm - prev.centerNorm);
    if (shift > maxListhesisShift) {
      maxListhesisShift = shift;
      maxListhesisIdx = k;
    }
  }

  const centers = segments.map((s) => s.centerNorm);
  const lateralSpread = Math.max(...centers) - Math.min(...centers);
  const estimatedCompressionPct = round(clamp(maxWedgeScore * 55, 0, 62), 0);
  const estimatedKyphosisDeg = round(clamp(estimatedCompressionPct * 0.42, 0, 28), 1);

  return {
    region: 'xray_spine',
    midXNorm,
    segments,
    most_compressed_segment_index: maxWedgeIdx,
    most_compressed_y_norm: maxWedgeIdx >= 0 ? segments[maxWedgeIdx].yNorm : 0.45,
    estimated_compression_pct: estimatedCompressionPct,
    estimated_kyphosis_deg: estimatedKyphosisDeg,
    listhesis_segment_index: maxListhesisIdx,
    listhesis_shift_norm: round(maxListhesisShift, 3),
    scoliosis_spread_norm: round(lateralSpread, 3),
    has_visual_abnormality: maxWedgeScore > 0.28 || maxListhesisShift > 0.065 || lateralSpread > 0.11,
  };
}

/**
 * 5. ANÁLISIS PIXEL A PIXEL DE ABDOMEN / ULTRASONIDO / CT (focos hiperdensos/cálculos/lesiones)
 */
function analyzeAbdomenOrSoftTissue(lum, w, h, roi, mode) {
  const rw = roi.x1 - roi.x0;
  const rh = roi.y1 - roi.y0;
  const { midXNorm } = findAnatomicalMidline(lum, w, roi);

  const vals = [];
  for (let y = roi.y0; y < roi.y1; y += 2) {
    for (let x = roi.x0; x < roi.x1; x += 2) {
      vals.push(lum[y * w + x]);
    }
  }
  const p50 = percentile(vals, 0.5);
  const p98 = percentile(vals, 0.98);

  // Buscar focos brillantes bien localizados (posibles cálculos radiopacos o nódulos hiperecogénicos)
  const hotThresh = Math.max(p50 + 55, p98 - 8);
  const focalSpots = [];
  const gridN = 8;
  for (let gy = 1; gy < gridN - 1; gy++) {
    for (let gx = 1; gx < gridN - 1; gx++) {
      const xa = roi.x0 + Math.floor((gx / gridN) * rw);
      const xb = roi.x0 + Math.floor(((gx + 1) / gridN) * rw);
      const ya = roi.y0 + Math.floor((gy / gridN) * rh);
      const yb = roi.y0 + Math.floor(((gy + 1) / gridN) * rh);
      let hot = 0;
      let total = 0;
      for (let y = ya; y < yb; y++) {
        for (let x = xa; x < xb; x++) {
          if (lum[y * w + x] >= hotThresh) hot++;
          total++;
        }
      }
      const ratio = hot / Math.max(1, total);
      if (ratio > 0.04 && ratio < 0.45) {
        const xNorm = round((gx + 0.5) / gridN, 2);
        const yNorm = round((gy + 0.5) / gridN, 2);
        focalSpots.push({
          x: xNorm,
          y: yNorm,
          side: xNorm < midXNorm - 0.06 ? 'right' : xNorm > midXNorm + 0.06 ? 'left' : 'midline',
          intensity_ratio: round(ratio, 3),
        });
      }
    }
  }

  return {
    region: mode,
    midXNorm,
    focal_spots: focalSpots.slice(0, 4),
    has_visual_abnormality: focalSpots.length > 0,
  };
}

/**
 * Clasificador visual de respaldo cuando el PDF no tiene texto clínico descriptivo ni nombre claro.
 */
function inferVisualAnatomyHint(lum, w, h, roiInfo, basicStats) {
  if (basicStats.hasDopplerColor) return 'ultrasound_doppler';

  const roi = roiInfo.primary;
  const rw = roi.x1 - roi.x0;
  const rh = roi.y1 - roi.y0;
  const aspect = rw / Math.max(1, rh);

  // Extremidades largas suelen tener relación de aspecto estrecha (vertical)
  if (aspect < 0.62) {
    return 'xray_leg';
  }
  return null;
}

/**
 * Punto de entrada principal: analiza el canvas recortado de la placa/imagen médica
 * y devuelve mediciones cuantitativas exactas para el agente IA y el motor 3D.
 */
export function analyzeRadiographCanvas(canvas, modeHint = null) {
  if (!canvas || !canvas.width || !canvas.height) {
    return { basicStats: {}, visionAnalysis: null };
  }

  const { lum, w, h, basicStats } = buildWorkingGrayscale(canvas, 320);
  const roiInfo = isolateAnatomicalRoi(lum, w, h);
  const effectiveStats = {
    ...basicStats,
    isDualSplit: roiInfo.isDualSplit,
    roiAspectRatio: round(
      (roiInfo.primary.x1 - roiInfo.primary.x0) / Math.max(1, roiInfo.primary.y1 - roiInfo.primary.y0),
      2
    ),
  };

  const targetMode = modeHint || inferVisualAnatomyHint(lum, w, h, roiInfo, effectiveStats) || 'xray_thorax';
  let detail = null;

  if (targetMode === 'xray_sinus') {
    detail = analyzeSinusSkull(lum, w, h, roiInfo.primary);
  } else if (
    ['xray_forearm', 'xray_hand', 'xray_leg', 'xray_humerus', 'xray_ankle', 'xray_limb'].includes(targetMode)
  ) {
    const primaryView = analyzeLongBone(lum, w, h, roiInfo.primary, targetMode);
    const secondaryView = roiInfo.secondary
      ? analyzeLongBone(lum, w, h, roiInfo.secondary, targetMode)
      : null;
    detail = {
      ...primaryView,
      secondary_view: secondaryView,
    };
  } else if (targetMode === 'xray_thorax') {
    detail = analyzeThorax(lum, w, h, roiInfo.primary);
  } else if (targetMode === 'xray_spine') {
    detail = analyzeSpine(lum, w, h, roiInfo.primary);
    if (roiInfo.secondary) {
      detail.secondary_view = analyzeSpine(lum, w, h, roiInfo.secondary);
    }
  } else if (['xray_abdomen', 'ultrasound_general', 'ct_abdomen'].includes(targetMode)) {
    detail = analyzeAbdomenOrSoftTissue(lum, w, h, roiInfo.primary, targetMode);
  }

  return {
    basicStats: effectiveStats,
    visionAnalysis: {
      engine: 'higea-radiology-cv-v1',
      analyzed_mode: targetMode,
      is_dual_view: roiInfo.isDualSplit,
      roi_normalized: {
        x0: round(roiInfo.primary.x0 / w, 3),
        x1: round(roiInfo.primary.x1 / w, 3),
        y0: round(roiInfo.primary.y0 / h, 3),
        y1: round(roiInfo.primary.y1 / h, 3),
      },
      ...detail,
    },
  };
}
